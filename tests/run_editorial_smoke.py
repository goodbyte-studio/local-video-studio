"""Real local HTTP example → save/reopen → preview → rendered kinetic captions."""
import json,sys,tempfile,time,threading,shutil
from pathlib import Path
from urllib.request import Request,urlopen
from http.server import ThreadingHTTPServer
from unittest.mock import patch
import studio
def smoke(destination):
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
                assert story["caption_style"]=="kinetic"
                project=post("/project/save",{"story":story,"topic":story["title"],"sources":"NASA Science"})
                reopened=get("/project/"+project["id"])["story"]
                assert reopened["caption_style"]=="kinetic" and reopened["scenes"][0]["world"]["finish"]["mode"]=="editorial"
                preview=post("/scene-preview",{"scene":reopened["scenes"][0],"artwork":reopened["artwork"],"format":"short","time":2.0})
                assert preview["image"].startswith("data:image/png;base64,")
                job=post("/render",{"story":reopened,"assets":[],"burn":True,"project_id":project["id"]})["job"]
                limit=time.monotonic()+600
                while time.monotonic()<limit:
                    state=get("/job/"+job)
                    if state["status"] in ("complete","error"):break
                    time.sleep(.5)
                assert state["status"]=="complete",state
                manifest=json.loads((work/job/"audio-rights.json").read_text())
                assert all(x["word_highlights"]=="estimated within phrase" and x["voice_seconds"] is None for x in manifest["caption_timing"])
                for name in ("video.mp4","captions.srt","storyboard.json","audio-rights.json","kinetic.ass"):
                    shutil.copyfile(work/job/name,destination/name)
                print("HTTP editorial smoke verified:",state)
            finally:http.shutdown();http.server_close()
if __name__=="__main__":smoke(sys.argv[1])
