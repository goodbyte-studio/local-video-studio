"""Local, opt-in end-to-end project/media reopen test.

Use an existing authorized SILENT WAV for the optional background test. The demo
PNG is an original repository-native pixel grid, not fetched or downloaded art.
"""
from pathlib import Path
import base64,hashlib,json,sys,tempfile,time,threading,shutil
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
from http.server import ThreadingHTTPServer
import studio
from examples.build_pixel_media_demo import build

def run(audio,destination):
    destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    def upload(path):
        path=Path(path);return {"name":path.name,"data":base64.b64encode(path.read_bytes()).decode()}
    with tempfile.TemporaryDirectory(dir=studio.WORK) as scratch:
        work=Path(scratch);projects=work/"projects";projects.mkdir()
        story=build(work/"fixture")
        image=upload(work/"fixture"/"original-pixel-grid.png")
        bed=upload(audio)
        story["audio_rights"]="Original silent recording excerpt from prior original export; technical persistence test only."
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
        base=f"http://127.0.0.1:{http.server_port}"
        def post(path,obj):return json.load(urlopen(Request(base+path,json.dumps(obj).encode(),headers={"Content-Type":"application/json"}),timeout=60))
        def get(path):return json.load(urlopen(base+path,timeout=30))
        def reject(path,obj):
            try:post(path,obj)
            except HTTPError as e:assert e.code==400
            else:raise AssertionError("Invalid private media access was accepted")
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={}):
            try:
                data={"story":story,"assets":[{"image":image} for _ in story["scenes"]],"bed":bed,"topic":"Pixel cells"}
                reject("/project/save",data)
                result=post("/project/save",{**data,"audio_authorized":True});pid=result["id"]
                opened=get("/project/"+pid)
                assert "data" not in opened["media"]["assets"][0]["image"]
                assert len(list((projects/pid/"assets").glob("*.png")))==1
                refs=opened["media"]["assets"]
                direct=post("/scene-preview",{"scene":story["scenes"][1],"artwork":story["artwork"],"format":"square","image":image,"time":4})
                restored=post("/scene-preview",{"scene":story["scenes"][1],"artwork":story["artwork"],"format":"square","image":refs[1]["image"],"project_id":pid,"time":4})
                assert direct["image"]==restored["image"]
                other=post("/project/save",{"story":story})["id"]
                reject("/scene-preview",{"scene":story["scenes"][1],"artwork":story["artwork"],"format":"square","image":refs[1]["image"],"project_id":other})
                request={"story":opened["story"],"assets":refs,"bed":opened["media"]["bed"],"project_id":pid,"burn":True}
                reject("/render",request)
                job=post("/render",{**request,"audio_authorized":True})["job"]
                end=time.monotonic()+180
                while time.monotonic()<end:
                    state=get("/job/"+job)
                    if state["status"] in ("complete","error"):break
                    time.sleep(.5)
                assert state["status"]=="complete",state
                manifest=get(state["media_manifest"]);images=[v for v in manifest["selected_inputs"] if v["role"]=="image"]
                assert len(images)==3 and len({v["sha256"] for v in images})==1
                sha=hashlib.sha256(base64.b64decode(image["data"])).hexdigest()
                assert images[0]["sha256"]==sha
                assert (projects/pid/"final-production"/job/"media-manifest.json").is_file()
                for name in ("video.mp4","captions.srt","media-manifest.json"):shutil.copyfile(work/job/name,destination/name)
                return {"reopened_project":True,"media_reuploaded_at_render":False,"three_scene_references":3,"unique_png_blobs":1,"restored_preview_matches_original":True,"cross_project_access_rejected":True,"rights_reconfirmation_required":True,"render_complete":True}
            finally:http.shutdown();http.server_close();thread.join()
if __name__=="__main__":print(json.dumps(run(sys.argv[1],sys.argv[2]),indent=2))
