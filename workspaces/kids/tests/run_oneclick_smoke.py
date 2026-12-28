"""One-click HTTP integration, technical silence fixtures only (no generated audio/music)."""
import base64,hashlib,io,json,os,sys,tempfile,time,threading,zipfile,wave
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
from tests.mock_gateway import server
from gateway_vault import GatewayVault
from tests.test_gateway_vault import TestProtector
import studio

def silent_wav():
    b=io.BytesIO()
    with wave.open(b,"wb") as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(8000);f.writeframes(bytes(8000*2))
    return b.getvalue()

def smoke(saved=False):
    key="test-only-oneclick-credential-uG9v"
    wav=silent_wav()
    class LocalServices(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def do_GET(self):
            assert self.path.startswith("/search?")
            payload=json.dumps({"results":[{"title":"Fixture source","url":"https://example.org/facts","content":"Technical fixture only"}]}).encode()
            self.send_response(200);self.end_headers();self.wfile.write(payload)
        def do_POST(self):
            assert self.path=="/v1/audio/speech"
            data=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert data["input"] and self.headers.get("Authorization") is None
            self.send_response(200);self.end_headers();self.wfile.write(wav)
    with tempfile.TemporaryDirectory(dir=studio.WORK) as scratch,server(required_key=key) as (fixture,gateway_url),patch.dict(os.environ,{"VIDEO_LLM_KEY":"","VIDEO_SPEECH_KEY":""}):
        work=Path(scratch);projects=work/"projects";projects.mkdir();cache=work/"cache";cache.mkdir()
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler);services=ThreadingHTTPServer(("127.0.0.1",0),LocalServices)
        threads=[threading.Thread(target=h.serve_forever,daemon=True) for h in (http,services)]
        for t in threads:t.start()
        base=f"http://127.0.0.1:{http.server_port}";svc=f"http://127.0.0.1:{services.server_port}"
        def post(path,data):return json.load(urlopen(Request(base+path,json.dumps(data).encode(),headers={"Content-Type":"application/json"}),timeout=60))
        def get(path):return json.load(urlopen(base+path,timeout=10))
        def reject(data,reason):
            try:post("/generate",data)
            except HTTPError as exc:
                assert exc.code==400 and reason in json.load(exc)["error"]
            else:raise AssertionError("Invalid setup accepted")
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,CACHE=cache,JOBS={},GATEWAY_VAULT=GatewayVault("LocalVideoStudioKids",storage_root=scratch,protector=TestProtector())):
            try:
                data={"gateway":gateway_url,"gateway_key":key,"model":"fixture-json","topic":"Help Bunny match shapes","age_group":"3-5","content_mode":"learn","adult_review":True,"narration_voice":"af_bella","format":"square","production_team":True,"burn":True,"auto_research":True,"search_url":svc,"speech":{"url":svc+"/v1","model":"fixture","voice":"fixture","voice_first":True},"bed":{"name":"technical-blank.wav","data":base64.b64encode(wav).decode()},"audio_authorized":True,"audio_rights":"Test fixture: technical digital silence, no music","one_click":{"require_voice":True,"require_research":True,"soundtrack":"existing"}}
                if saved:
                    result=post("/gateway/remember",data)
                    assert result["has_saved"] and key not in json.dumps(result)
                    data["gateway_key"]=""
                reject(dict(data,adult_review=False),"adult creator")
                reject(dict(data,speech=None),"narration")
                reject(dict(data,audio_authorized=False),"Confirm rights")
                reject(dict(data,one_click={**data["one_click"],"soundtrack":"generated"}),"not connected")
                reject(dict(data,auto_research=False),"source notes")
                assert not fixture.requests and not studio.JOBS
                assert post("/production/check",data)["ready"]
                job=post("/generate",data)["job"]
                limit=time.monotonic()+240
                while time.monotonic()<limit:
                    progress=get("/job/"+job)
                    if progress["status"] in ("complete","error"):break
                    time.sleep(.4)
                assert progress["status"]=="complete" and "publishing" in progress,progress
                assert progress["publishing"]["draft"]["approval"]=="not-approved"
                assert progress["publishing"]["draft"]["upload_status"]=="not-uploaded"
                assert progress["publishing"]["draft"]["audience"]=="made-for-kids"
                assert progress["publishing"]["awaiting_adult_review"] and "download" not in progress["publishing"]
                assert len(fixture.requests)==5 and all(x[2]=="Bearer "+key for x in fixture.headers_seen)
                try:post("/publishing/package",{"job":job,"adult_review":False})
                except HTTPError as exc:assert exc.code==400
                else:raise AssertionError("Missing completed-video adult review was accepted")
                approved=post("/publishing/package",{"job":job,"adult_review":True})
                package=urlopen(base+approved["download"]).read()
                with zipfile.ZipFile(io.BytesIO(package)) as z:
                    assert z.testzip() is None
                    assert set(z.namelist())=={"video.mp4","captions.srt","audio-rights.json","media-manifest.json","thumbnail.jpg","publishing-draft.json","title-description.txt","REVIEW-FIRST.txt"}
                    draft=json.loads(z.read("publishing-draft.json"))
                    for name,digest in draft["sha256"].items():assert hashlib.sha256(z.read(name)).hexdigest()==digest
                    manifest=json.loads(z.read("audio-rights.json"))
                    assert manifest["background_mix"]["ducking"] and all(t["voice_seconds"] for t in manifest["caption_timing"])
                    assert b"-->" in z.read("captions.srt")
                    for name in z.namelist():assert key.encode() not in z.read(name)
                for f in work.rglob("*"):
                    if f.is_file():assert key.encode() not in f.read_bytes(),f.name
                assert key not in json.dumps(progress)
                return {"checks_rejected_before_generation":5,"separate_adult_review_gate":True,"research":True,"gateway_planning":5,"technical_silent_speech_fixture":True,"authorized_silent_mix":True,"captions":True,"review_zip":True,"not_uploaded":True,"key_free":True}
            finally:
                for h in (http,services):h.shutdown();h.server_close()
                for t in threads:t.join()
if __name__=="__main__":print(json.dumps(smoke(saved="--saved" in sys.argv),indent=2))
