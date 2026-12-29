import unittest,os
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
    def data(self,model="fixture-json"):return {"gateway":self.url,"model":model,"topic":"Help Bunny match a circle, square, and triangle","format":"square","duration":24,"age_group":"3-5","content_mode":"learn"}
    def test_model_list_and_explicit_probe(self):
        d=studio.discover_models(self.data())
        self.assertEqual(d["models"],["fixture-broken","fixture-json"])
        self.assertTrue(d["selected_available"]);self.assertEqual(len(self.server.requests),0)
        self.assertTrue(studio.check_model(self.data())["ok"]);self.assertEqual(len(self.server.requests),1)
    def test_repair_and_valid_artwork(self):
        result=studio.plan(self.data())
        self.assertEqual(result["title"],"Bunny matches shapes")
        self.assertEqual(len(self.server.requests),2)
        self.assertNotIn("INVALID-FIXTURE-RESPONSE",str(self.server.requests[-1]))
        self.assertIn("circle",result["artwork"])
        self.assertEqual(result["scenes"][0]["world"]["frame_format"],"square")
    def test_full_production_team_over_http(self):
        result=studio.crew_plan(self.data())
        self.assertEqual(len(self.server.requests),5)
        self.assertIn("director",result["production"])
        self.assertEqual(result["age_group"],"3-5")
        for req in self.server.requests:
            import json
            self.assertEqual(json.loads(req["messages"][1]["content"])["age_group"],"3-5")
            self.assertIn("audience contract:",req["messages"][0]["content"].lower())
        self.assertEqual(len(result["production"]["cinematography"]["shots"]),4)
        self.assertEqual(result["scenes"][0]["shot_type"],"b-roll")
        self.assertIn("circle",result["artwork"])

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
        for url in ["https://example.com/v1","http://127.0.0.1:99999/v1","http://127.0.0.1@evil.test/v1","http://user:pass@localhost/v1","http://127.0.0.1:/v1","http://127.0.0.1:0/v1","http://localhost/v1?token=secret","http://localhost/v1#hi","http://localhost/a/../v1","http://localhost/v1/%2e%2e","http://localhost/v1//foo","http://localhost/v1\\evil","ftp://localhost/v1"]:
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

class GatewayKeyTests(unittest.TestCase):
    KEY="test-only-dummy-key-MVJ8Yx9"
    def data(self,url,model="fixture-json",key=None):
        return {"gateway":url,"gateway_key":key,"model":model,"topic":"Help Bunny match shapes","format":"square","duration":24,"age_group":"3-5","content_mode":"learn"}
    def test_base_urls_and_endpoints(self):
        with server(self.KEY) as (http,url):
            root=url.removesuffix("/v1")
            choices=[root,root+"/",root.removeprefix("http://"),url,url+"/",url+"/models",url+"/chat/completions/"]
            with patch.dict(os.environ,{"VIDEO_LLM_KEY":"old-env-key","HTTP_PROXY":"http://127.0.0.1:1","NO_PROXY":""}):
                for supplied in choices:
                    before=len(http.requests)
                    self.assertTrue(studio.discover_models(self.data(supplied,key=self.KEY))["selected_available"])
                    self.assertEqual(len(http.requests),before,"Catalogue must not generate")
                    self.assertTrue(studio.check_model(self.data(supplied,key=self.KEY))["ok"])
            self.assertTrue(all(h[2]=="Bearer "+self.KEY for h in http.headers_seen))
        self.assertEqual(gateway.normalize_url("http://[::1]:31415/v1/chat/completions","/models"),"http://[::1]:31415/v1/models")
        self.assertEqual(gateway.normalize_url("http://localhost:31415/chat/completions","/models"),"http://localhost:31415/models")
        self.assertEqual(gateway.normalize_url("http://localhost:31415/api/openai","/models"),"http://localhost:31415/api/openai/models")
    def test_fallback_key_and_explicit_override(self):
        with server(self.KEY) as (http,url),patch.dict(os.environ,{"VIDEO_LLM_KEY":self.KEY}):
            self.assertTrue(studio.discover_models(self.data(url,key=""))["selected_available"])
            self.assertTrue(studio.check_model(self.data(url))["ok"])
            with self.assertRaisesRegex(gateway.GatewayError,"authorization") as e:
                studio.discover_models(self.data(url,key="wrong-dummy-credential"))
            self.assertNotIn("wrong-dummy-credential",str(e.exception))
            self.assertEqual(http.headers_seen[-1][2],"Bearer wrong-dummy-credential")
    def test_auth_quota_malformed_http_and_redirect(self):
        with server(self.KEY) as (http,url):
            for model,reason in [("fixture-auth","authorization"),("fixture-quota","rate-limited"),("fixture-invalid-http","invalid HTTP/JSON"),("fixture-redirect","redirected")]:
                before=len(http.headers_seen)
                with self.assertRaisesRegex(gateway.GatewayError,reason) as e:
                    studio.plan(self.data(url,model,self.KEY))
                self.assertNotIn(self.KEY,str(e.exception));self.assertNotIn("private body",str(e.exception))
                self.assertEqual(len(http.headers_seen),before+1)
            before=len(http.headers_seen)
            with self.assertRaisesRegex(gateway.GatewayError,"valid gateway API key"):
                studio.discover_models(self.data(url,key="a\r\nAuthorization: bad"))
            self.assertEqual(len(http.headers_seen),before)
    def test_echo_and_no_key_in_llm_payload(self):
        with server(self.KEY) as (http,url):
            with self.assertRaisesRegex(gateway.GatewayError,"credential in content") as e:
                studio.plan(self.data(url,"fixture-echo",self.KEY))
            self.assertNotIn(self.KEY,str(e.exception))
            data=self.data(url,key=self.KEY);data["topic"]=self.KEY
            with self.assertRaisesRegex(gateway.GatewayError,"credential in content"):
                studio.plan(data)
            self.assertNotIn(self.KEY,str(http.requests))
