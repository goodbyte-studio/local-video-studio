import json,os,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
import gateway,oneclick,speech_setup,studio

class SetupTests(unittest.TestCase):
    def test_detect_fixed_no_credentials(self):
        calls=[]
        def fixture(url,payload,token,timeout):
            calls.append((url,payload,token,timeout))
            if "31415" in url:raise HTTPError(url,401,"private",{},None)
            if "4000" in url:return {"data":[{"id":"auto"}]}
            raise TimeoutError()
        with patch.dict(os.environ,{"VIDEO_LLM_KEY":"this-must-not-be-sent"}):
            found=gateway.detect_local(fixture)
        self.assertEqual([x["state"] for x in found],["needs-key","reachable","unavailable","unavailable"])
        self.assertEqual(len(calls),4)
        self.assertTrue(all(payload is None and token is None and url.endswith("/models") and timeout==2 for url,payload,token,timeout in calls))
    def test_builtin_token_scoped_and_status_filtered(self):
        with tempfile.TemporaryDirectory() as tmp:
            status=Path(tmp)/"status.json";status.write_text(json.dumps({"state":"ready","message":"PRIVATE-KEY-DO-NOT-ECHO"}))
            env={"VIDEO_BUILTIN_SPEECH_URL":"http://127.0.0.1:23456/v1","VIDEO_BUILTIN_SPEECH_KEY":"PRIVATE-KEY-DO-NOT-ECHO","VIDEO_BUILTIN_SPEECH_STATUS":str(status),"VIDEO_SPEECH_KEY":"manual-speech-key"}
            with patch.dict(os.environ,env):
                self.assertEqual(speech_setup.speech_token({"url":env["VIDEO_BUILTIN_SPEECH_URL"]+"/"}),env["VIDEO_BUILTIN_SPEECH_KEY"])
                self.assertEqual(speech_setup.speech_token({"url":"http://127.0.0.1:9999/v1"}),"manual-speech-key")
                self.assertEqual(speech_setup.speech_token({"url":"http://localhost:23456/v1"}),"manual-speech-key")
                def model_list(url,payload,token,timeout):
                    self.assertEqual(token,env["VIDEO_BUILTIN_SPEECH_KEY"])
                    self.assertIsNone(payload)
                    return {"data":[{"id":"kokoro-82m"}],"voices":["am_fenrir","af_bella"]}
                result=speech_setup.status(model_list)
                self.assertEqual(result["state"],"ready")
                self.assertEqual(result["default_voice"],"af_bella")
                self.assertNotIn(env["VIDEO_BUILTIN_SPEECH_KEY"],json.dumps(result))
                status.write_text(json.dumps({"state":"preparing","message":"PRIVATE-KEY-DO-NOT-ECHO"}))
                self.assertEqual(speech_setup.status(None)["state"],"preparing")
    def test_preflight_without_completions(self):
        data={"adult_review":True,"topic":"A garden","gateway":"127.0.0.1:31415/v1","model":"auto","gateway_key":"TEST-DUMMY-oneclick","one_click":{"require_voice":True,"require_research":True,"soundtrack":"none"},"sources":"A note"}
        with patch.object(studio,"json_request") as request:
            with self.assertRaisesRegex(ValueError,"narration"):oneclick.check(data,studio)
            data["one_click"]["require_voice"]=False
            self.assertTrue(oneclick.check(data,studio)["ready"])
            request.assert_not_called()
            data["one_click"]["soundtrack"]="generated"
            with self.assertRaisesRegex(ValueError,"not connected"):oneclick.check(data,studio)
