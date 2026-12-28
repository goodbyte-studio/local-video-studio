"""Real local HTTP tests with a disposable mock gateway and fake DPAPI."""
import contextlib
import io
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError

import gateway
import studio
from gateway_vault import GatewayVault
from tests.mock_gateway import server
from tests.test_gateway_vault import TestProtector, TOKEN


class VaultHTTPTests(unittest.TestCase):
    def test_remember_reopen_discovery_binding_and_forget(self):
        with tempfile.TemporaryDirectory() as tmp, server(TOKEN) as (fixture, url), server() as (other, other_url):
            root = Path(tmp)
            projects = root / "projects"
            projects.mkdir()
            vault = GatewayVault("LocalVideoStudioKids",storage_root=tmp, protector=TestProtector())
            local = ThreadingHTTPServer(("127.0.0.1", 0), studio.Handler)
            worker = threading.Thread(target=local.serve_forever, daemon=True)
            worker.start()
            base = f"http://127.0.0.1:{local.server_port}"
            log = io.StringIO()
            def call(path, body=None, headers=None, code=200):
                request = Request(base+path, None if body is None else json.dumps(body).encode(),
                                  headers=headers or {"Content-Type":"application/json"})
                try:
                    with urlopen(request, timeout=30) as res:
                        self.assertEqual(res.status, code)
                        raw=res.read()
                except HTTPError as err:
                    self.assertEqual(err.code,code)
                    raw=err.read()
                self.assertNotIn(TOKEN.encode(),raw)
                return json.loads(raw)
            data={"gateway":url,"model":"fixture-json","topic":"Help Bunny match shapes","format":"square","duration":14,"age_group":"3-5","content_mode":"learn","adult_review":True}
            try:
                with patch.dict(os.environ,{"VIDEO_LLM_KEY":""}), patch.multiple(studio,PORT=local.server_port,WORK=root,PROJECTS=projects,GATEWAY_VAULT=vault), contextlib.redirect_stdout(log),contextlib.redirect_stderr(log):
                    self.assertFalse(call("/gateway/credential")["has_saved"])
                    call("/gateway/remember",dict(data,gateway_key=TOKEN),headers={"Origin":"https://outside.invalid","Content-Type":"application/json"},code=403)
                    call("/gateway/remember",dict(data,gateway_key=TOKEN),headers={"Content-Type":"text/plain"},code=415)
                    self.assertFalse(call("/gateway/credential")["has_saved"])
                    saved=call("/gateway/remember",dict(data,gateway_key=TOKEN))
                    self.assertTrue(saved["has_saved"])
                    self.assertEqual(saved["base_url"],url+"/chat/completions")
                    self.assertEqual(saved["model"],"fixture-json")
                    # New vault instance reads the encrypted record from disk.
                    studio.GATEWAY_VAULT=GatewayVault("LocalVideoStudioKids",storage_root=tmp,protector=TestProtector())
                    self.assertTrue(call("/gateway/credential")["has_saved"])
                    original=gateway.detect_local
                    with patch.object(gateway,"detect_local",side_effect=lambda fn:original(fn,[("fixture",url)])):
                        self.assertEqual(call("/gateway/detect",{})["gateways"][0]["state"],"needs-key")
                    self.assertIsNone(fixture.headers_seen[-1][2])
                    self.assertTrue(call("/gateway/models",data)["selected_available"])
                    self.assertTrue(call("/gateway/check",data)["ok"])
                    story=call("/plan",data)
                    saved_project=call("/project/save",{"story":story,"topic":data["topic"]})
                    call("/project/"+saved_project["id"])
                    self.assertTrue(all(h[2]=="Bearer "+TOKEN for h in fixture.headers_seen[1:]))
                    self.assertNotIn(TOKEN,json.dumps(fixture.requests))
                    call("/gateway/models",dict(data,gateway=other_url))
                    self.assertIsNone(other.headers_seen[-1][2])
                    call("/gateway/models",dict(data,gateway_key="temporary-wrong"),code=400)
                    self.assertEqual(fixture.headers_seen[-1][2],"Bearer temporary-wrong")
                    self.assertFalse(call("/gateway/forget",{})["has_saved"])
                    call("/gateway/models",data,code=400)
                    self.assertIsNone(fixture.headers_seen[-1][2])
                    for f in root.rglob("*"):
                        if f.is_file():self.assertNotIn(TOKEN.encode(),f.read_bytes())
                    self.assertNotIn(TOKEN,log.getvalue())
            finally:
                local.shutdown()
                local.server_close()
                worker.join()


if __name__ == "__main__":
    unittest.main()
