"""Local, opt-in end-to-end project/media reopen test.

Use an existing authorized SILENT WAV for the optional background test. The demo
PNG is an original repository-native autumn leaf, not fetched or downloaded art.
"""
from pathlib import Path
import base64,hashlib,json,sys,tempfile,time,threading,shutil
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
from http.server import ThreadingHTTPServer
import studio
from examples.build_leaf_media import build

def run(audio,destination):
    destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    def upload(path):
        path=Path(path);return {"name":path.name,"data":base64.b64encode(path.read_bytes()).decode()}
    with tempfile.TemporaryDirectory(dir=studio.WORK) as scratch:
        work=Path(scratch);projects=work/"projects";projects.mkdir()
        story=build(work/"fixture")
        image=upload(work/"fixture"/"original-autumn-leaf.png")
        bed=upload(audio)
        story["audio_rights"]="Original autumn leaf drawing built from our own vectors; existing silent recording excerpt from prior original export."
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
                data={"story":story,"assets":[{"image":image,**({"voice":bed} if i==0 else {})} for i,_ in enumerate(story["scenes"])],"bed":bed,"topic":"Autumn leaf"}
                reject("/project/save",data)
                result=post("/project/save",{**data,"audio_authorized":True});pid=result["id"]
                opened=get("/project/"+pid)
                assert "data" not in opened["media"]["assets"][0]["image"]
                assert len(list((projects/pid/"assets").glob("*.png")))==1
                refs=opened["media"]["assets"]
                direct=post("/scene-preview",{"scene":story["scenes"][1],"artwork":story["artwork"],"format":"square","age_group":"3-5","image":image,"time":4})
                restored=post("/scene-preview",{"scene":story["scenes"][1],"artwork":story["artwork"],"format":"square","age_group":"3-5","image":refs[1]["image"],"project_id":pid,"time":4})
                assert direct["image"]==restored["image"]
                other=post("/project/save",{"story":story})["id"]
                reject("/scene-preview",{"scene":story["scenes"][1],"artwork":story["artwork"],"format":"square","age_group":"3-5","image":refs[1]["image"],"project_id":other})
                query={"scene":story["scenes"][0],"artwork":story["artwork"],"age_group":"3-5","format":"square","voice":refs[0]["voice"],"project_id":pid,"notes":story["audio_rights"]}
                reject("/caption-preview",query)
                reject("/listen-saved-voice",query)
                query["authorized"]=True
                timing=post("/caption-preview",query)
                assert abs(timing["voice_seconds"]-1.25)<.01 and abs(timing["cues"][-1]["end"]-1.25)<.001
                assert post("/listen-saved-voice",query)["data"]==bed["data"]
                reject("/listen-saved-voice",dict(query,project_id=other))
                rhythm=post("/rhythm",{"audio":opened["media"]["bed"],"project_id":pid,"authorized":True,"notes":story["audio_rights"]})
                assert not rhythm["onset_markers"]
                request={"story":opened["story"],"assets":refs,"bed":opened["media"]["bed"],"project_id":pid,"burn":True,"adult_review":True}
                reject("/render",request)
                job=post("/render",{**request,"audio_authorized":True})["job"]
                end=time.monotonic()+180
                while time.monotonic()<end:
                    state=get("/job/"+job)
                    if state["status"] in ("complete","error"):break
                    time.sleep(.5)
                assert state["status"]=="complete",state
                manifest=get(state["media_manifest"]);images=[v for v in manifest["selected_inputs"] if v["role"]=="image"]
                assert len(images)==4 and len({v["sha256"] for v in images})==1
                sha=hashlib.sha256(base64.b64decode(image["data"])).hexdigest()
                assert images[0]["sha256"]==sha
                assert (projects/pid/"final-production"/job/"media-manifest.json").is_file()
                shutil.copyfile(work/"fixture"/"original-autumn-leaf.png",destination/"original-autumn-leaf.png")
                shutil.copyfile(work/"fixture"/"leaf-story.json",destination/"leaf-story.json")
                for name in ("video.mp4","captions.srt","media-manifest.json","audio-rights.json"):shutil.copyfile(work/job/name,destination/name)
                return {"reopened_project":True,"media_reuploaded_at_render":False,"four_scene_references":4,"unique_png_blobs":1,"restored_preview_matches_original":True,"saved_narration_duration":timing["voice_seconds"],"saved_voice_playback_bytes_match":True,"saved_rhythm_zero_onsets":True,"cross_project_access_rejected":True,"rights_reconfirmation_required":True,"render_complete":True}
            finally:http.shutdown();http.server_close();thread.join()
if __name__=="__main__":print(json.dumps(run(sys.argv[1],sys.argv[2]),indent=2))
