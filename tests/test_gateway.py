import unittest
from unittest.mock import patch
import gateway,studio
from tests.mock_gateway import server

class GatewayTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ctx=server();cls.server,cls.url=cls.ctx.__enter__()
    @classmethod
    def tearDownClass(cls):cls.ctx.__exit__(None,None,None)
    def setUp(self):self.server.requests.clear()
    def data(self,model="fixture-json"):return {"gateway":self.url,"model":model,"topic":"Show how binary counts to five","format":"square","duration":14}
    def test_model_list_and_explicit_probe(self):
        d=studio.discover_models(self.data())
        self.assertEqual(d["models"],["fixture-broken","fixture-json"])
        self.assertTrue(d["selected_available"]);self.assertEqual(len(self.server.requests),0)
        self.assertTrue(studio.check_model(self.data())["ok"]);self.assertEqual(len(self.server.requests),1)
    def test_repair_and_valid_artwork(self):
        result=studio.plan(self.data())
        self.assertEqual(result["title"],"Three switches can count to five")
        self.assertEqual(len(self.server.requests),2)
        self.assertNotIn("INVALID-FIXTURE-RESPONSE",str(self.server.requests[-1]))
        self.assertIn("off",result["artwork"])
        self.assertEqual(result["scenes"][0]["world"]["frame_format"],"square")
    def test_full_production_team_over_http(self):
        result=studio.crew_plan(self.data())
        self.assertEqual(len(self.server.requests),5)
        self.assertIn("director",result["production"])
        self.assertEqual(len(result["production"]["cinematography"]["shots"]),3)
        self.assertEqual(result["scenes"][0]["shot_type"],"b-roll")
        self.assertIn("off",result["artwork"])

    def test_persistent_bad_json_stops(self):
        with self.assertRaisesRegex(gateway.GatewayError,"invalid or incomplete JSON twice"):studio.plan(self.data("fixture-broken"))
        self.assertEqual(len(self.server.requests),2)
    def test_auth_and_quota_fail_without_retry(self):
        for model,message in [("fixture-auth","authorization"),("fixture-quota","rate-limited"),("missing","not found")]:
            self.server.requests.clear()
            with self.assertRaisesRegex(gateway.GatewayError,message) as e:studio.plan(self.data(model))
            self.assertNotIn("fixture private debug body",str(e.exception))
            self.assertEqual(len(self.server.requests),1)
    def test_local_url_and_response_parsing(self):
        for url in ["https://example.com/v1","http://127.0.0.1:99999/v1",self.url+"/models",self.url+"/chat/completions"]:
            with self.assertRaises(ValueError):studio.discover_models(dict(self.data(),gateway=url))
        self.assertEqual(gateway.parse_object({"choices":[{"message":{"content":'```json\n{"ok": true}\n```'}}]},"connection"),{"ok":True})
        for text in ['{"scenes":[]}',"not json",'{"scenes":[null]}','{"x":NaN}']:
            with self.assertRaises(gateway.ResponseError):gateway.parse_object({"choices":[{"message":{"content":text}}]},"storyboard")
    def test_no_redirect_and_timeout_messages(self):
        with self.assertRaisesRegex(gateway.GatewayError,"redirected"):
            gateway.request(studio.json_request,self.url.replace("/v1","/redirect"),timeout=2)
        with patch.object(studio,"json_request",side_effect=TimeoutError("secret")):
            with self.assertRaisesRegex(gateway.GatewayError,"timed out") as e:studio.discover_models(self.data())
            self.assertNotIn("secret",str(e.exception))
