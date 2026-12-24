"""Explicit opt-in real Kokoro service -> narrated editorial export."""
import json,sys,tempfile,time,threading,shutil
from pathlib import Path
from urllib.request import Request,urlopen
from http.server import ThreadingHTTPServer
from unittest.mock import patch
import studio
def smoke(destination,port=8780):
    destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=studio.WORK) as scratch:
        work=Path(scratch);projects=work/"projects";projects.mkdir()
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        threading.Thread(target=http.serve_forever,daemon=True).start()
        base=f"http://127.0.0.1:{http.server_port}"
        def post(path,obj):return json.load(urlopen(Request(base+path,json.dumps(obj).encode(),headers={"Content-Type":"application/json"}),timeout=60))
        def get(path):return json.load(urlopen(base+path,timeout=30))
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={}):
            try:
                story=get("/examples/sunset-editorial")
                story["audio_rights"]="Original script; user-selected Kokoro 82M built-in am_fenrir narration. No voice cloning, music or sound effects. Review model and voice licenses before commercial use."
                cfg={"url":f"http://127.0.0.1:{port}/v1","model":"kokoro-82m","voice":"am_fenrir","timed":True,"voice_first":True}
                job=post("/render",{"story":story,"assets":[],"speech":cfg,"burn":True})["job"]
                limit=time.monotonic()+900;previous=None
                while time.monotonic()<limit:
                    state=get("/job/"+job)
                    if state["status"]!=previous:print(state["status"],flush=True);previous=state["status"]
                    if state["status"] in ("complete","error"):break
                    time.sleep(.8)
                assert state["status"]=="complete",state
                manifest=json.loads((work/job/"audio-rights.json").read_text())
                assert all(x["mode"]=="model-predicted word durations" and x["voice_seconds"]>0 for x in manifest["caption_timing"]),manifest
                assert len(manifest["tracks"])==5 and all(x["model"]=="kokoro-82m" for x in manifest["tracks"])
                for name in ("video.mp4","captions.srt","storyboard.json","audio-rights.json","kinetic.ass"):
                    shutil.copyfile(work/job/name,destination/name)
                for i in range(5):shutil.copyfile(work/job/f"generated_voice{i}.wav",destination/f"narration-{i}.wav")
                print("Actual Kokoro HTTP synthesis & model-predicted caption timings verified.",flush=True)
            finally:http.shutdown();http.server_close()
if __name__=="__main__":smoke(sys.argv[1],int(sys.argv[2]) if len(sys.argv)>2 else 8780)
