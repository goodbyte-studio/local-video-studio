"""Opt-in real local HTTP → model discovery → repair → project → MP4 smoke test.
The bundled mock gateway returns a fixed authored storyboard, never calls AI or providers.
Run: python -m tests.run_gateway_smoke OUTPUT_DIR
"""
from pathlib import Path
import json,os,sys,tempfile,time,threading,shutil
from urllib.request import Request,urlopen
from unittest.mock import patch
from http.server import ThreadingHTTPServer
import studio
from tests.mock_gateway import server

def smoke(destination):
    key="test-only-dummy-key-Z42s8x"
    destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=studio.WORK) as scratch, server(required_key=key) as (fixture,gateway_url), patch.dict(os.environ,{"VIDEO_LLM_KEY":""}):
        work=Path(scratch);projects=work/"projects";projects.mkdir()
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
        base="http://127.0.0.1:"+str(http.server_port)
        def post(path,data):return json.load(urlopen(Request(base+path,json.dumps(data).encode(),headers={"Content-Type":"application/json"}),timeout=60))
        def get(path):return json.load(urlopen(base+path,timeout=10))
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={}):
            try:
                data={"gateway":gateway_url+"/chat/completions","gateway_key":key,"model":"fixture-json","topic":"Help Bunny match a circle, square, and triangle","format":"square","duration":24,"age_group":"3-5","content_mode":"learn","adult_review":True,"production_team":True,"burn":True}
                assert post("/gateway/models",data)["selected_available"]
                assert post("/gateway/check",data)["ok"]
                fixture.requests.clear()
                job=post("/generate",data)["job"]
                limit=time.monotonic()+180
                while time.monotonic()<limit:
                    progress=get("/job/"+job)
                    if progress["status"] in ("complete","error"):break
                    time.sleep(.5)
                assert progress["status"]=="complete",progress
                assert len(fixture.requests)==5,"Expected exactly one bounded repair"
                assert "INVALID-FIXTURE-RESPONSE" not in str(fixture.requests[2])
                project=get("/project/"+progress["project_id"])
                assert all(x[2]=="Bearer "+key for x in fixture.headers_seen), "Every request must include the supplied key"
                assert key not in str(fixture.requests), "Key leaked into model payload"
                assert key not in json.dumps(project) and key not in json.dumps(progress), "Key leaked into project or job"
                for f in work.rglob("*"):
                    if f.is_file():assert key.encode() not in f.read_bytes(),f"Key persisted to {f.name}"
                assert project["story"]["artwork"]["circle"] and project["story"]["production"]["director"]
                for name in ("video.mp4","captions.srt","storyboard.json"):
                    shutil.copyfile(work/job/name,destination/name)
                return {"model_discovery":True,"connection_probe":True,"planning_requests":5,"generated_job":"complete","saved_project_loaded":True,"gateway":"local deterministic authenticated fixture (not a live AI)","key_in_headers_only":True,"workspace_exports_key_free":True}
            finally:http.shutdown();http.server_close();thread.join()
if __name__=="__main__":print(json.dumps(smoke(sys.argv[1]),indent=2))
