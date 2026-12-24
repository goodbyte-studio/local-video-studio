import unittest
from unittest.mock import patch
import studio
import json, threading, os
from http.server import ThreadingHTTPServer
from urllib.request import Request,urlopen
from tests.mock_gateway import server
class PitchTests(unittest.TestCase):
    def test_requires_source(self):
        with self.assertRaisesRegex(ValueError,"source URLs"):
            studio.discover_pitches({"topic":"Space","sources":"No evidence"})
    def test_source_linked_and_reject_hallucinated_url(self):
        pitch={"title":"How sunsets work","hook":"Why red?","visual_payoff":"A light path diagram","source_urls":["https://nasa.gov/example","https://invented.example"]}
        with patch.object(studio,"llm_json",return_value={"pitches":[pitch,{"title":"Invalid","hook":"X","visual_payoff":"Y","source_urls":["https://invented.example"]}]}):
            result=studio.discover_pitches({"topic":"Space","sources":"NASA: https://nasa.gov/example."})
        self.assertEqual(len(result["pitches"]),1)
        self.assertEqual(result["pitches"][0]["source_urls"],["https://nasa.gov/example"])
    def test_reject_credentials_in_source_url(self):
        with self.assertRaisesRegex(ValueError,"source URLs"):
            studio.discover_pitches({"sources":"https://user:secret@example.com/doc"})

    def test_actual_http_route_with_mock_gateway(self):
        with server() as (fixture,gateway),patch.dict(os.environ,{"VIDEO_LLM_KEY":""}):
            studio_http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
            thread=threading.Thread(target=studio_http.serve_forever,daemon=True);thread.start()
            try:
                payload={"gateway":gateway,"model":"fixture-json","topic":"Light","sources":"NASA https://nasa.gov/fixture"}
                base=f"http://127.0.0.1:{studio_http.server_port}"
                with patch.object(studio,"PORT",studio_http.server_port):
                    result=json.load(urlopen(Request(base+"/pitches",json.dumps(payload).encode(),headers={"Content-Type":"application/json"}),timeout=20))
                self.assertEqual(result["pitches"][0]["source_urls"],["https://nasa.gov/fixture"])
                self.assertEqual(len(fixture.requests),1)
            finally:studio_http.shutdown();studio_http.server_close();thread.join()
