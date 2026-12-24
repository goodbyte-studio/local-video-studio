"""Actual loopback HTTP → save/reopen → timing/rights/preview → rendered captions.
Use an existing authorized silent WAV; this checks timing plumbing, not speech alignment.
"""
from pathlib import Path
import base64,json,sys,tempfile,time,threading,shutil
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
from http.server import ThreadingHTTPServer
import studio

def smoke(audio,destination):
    destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    audio=Path(audio);voice={"name":audio.name,"data":base64.b64encode(audio.read_bytes()).decode()}
    story=json.loads((studio.ROOT/"examples/percentage-demo.json").read_text())
    notes="Authorized silent excerpt from our prior original preview; technical timing test only."
    story["audio_rights"]=notes
    with tempfile.TemporaryDirectory(dir=studio.WORK) as scratch:
        work=Path(scratch);projects=work/"projects";projects.mkdir()
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        th=threading.Thread(target=http.serve_forever,daemon=True);th.start()
        base=f"http://127.0.0.1:{http.server_port}"
        def post(path,obj):return json.load(urlopen(Request(base+path,json.dumps(obj).encode(),headers={"Content-Type":"application/json"}),timeout=45))
        def get(path):return json.load(urlopen(base+path,timeout=30))
        def reject(path,obj):
            try:post(path,obj)
            except HTTPError as e:assert e.code==400
            else:raise AssertionError("request should have failed")
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={}):
            try:
                data={"story":story,"assets":[{"voice":voice}],"audio_authorized":True}
                saved=post("/project/save",data);pid=saved["id"];opened=get("/project/"+pid)
                ref=opened["media"]["assets"][0]["voice"]
                assert "data" not in ref
                query={"scene":story["scenes"][0],"artwork":story["artwork"],"format":"square","voice":ref,"project_id":pid}
                reject("/caption-preview",query)
                reject("/listen-saved-voice",query)
                query.update(authorized=True,notes=notes)
                cues=post("/caption-preview",query);d=cues["voice_seconds"]
                assert 0<d<2 and abs(cues["cues"][-1]["end"]-d)<.002
                assert cues["scene_seconds"]==5
                actual=post("/listen-saved-voice",query)
                assert actual["mime"]=="audio/wav" and base64.b64decode(actual["data"])==audio.read_bytes()
                other=post("/project/save",{"story":story})["id"]
                reject("/caption-preview",dict(query,project_id=other));reject("/listen-saved-voice",dict(query,project_id=other))
                job=post("/render",{"story":opened["story"],"assets":opened["media"]["assets"],"audio_authorized":True,"project_id":pid,"burn":True})["job"]
                limit=time.monotonic()+180
                while time.monotonic()<limit:
                    state=get("/job/"+job)
                    if state["status"] in ("complete","error"):break
                    time.sleep(.5)
                assert state["status"]=="complete",state
                manifest=get(state["audio_rights"])
                assert len(manifest["caption_timing"])==4 and all(x["mode"]=="manual" for x in manifest["caption_timing"])
                assert manifest["caption_timing"][0]["voice_seconds"]==d
                srt=(work/job/"captions.srt").read_text()
                assert "00:00:00,500 --> 00:00:02,500" in srt
                assert "00:00:16,700 --> 00:00:18,100" in srt # payoff final answer: 5 + 6 + .3 + 5.4
                assert (projects/pid/"final-production"/job/"captions.srt").read_text()==srt
                for name in ("video.mp4","captions.srt","audio-rights.json","storyboard.json"):shutil.copyfile(work/job/name,destination/name)
                return {"saved_clip_duration":d,"estimated_end":cues["cues"][-1]["end"],"scene_seconds":cues["scene_seconds"],"manual_scenes":4,"project_restored":True,"saved_playback_bytes_match":True,"rights_and_cross_project_rejected":True,"manual_bookend_offset_verified":True,"silent_fixture":True}
            finally:http.shutdown();http.server_close();th.join()
if __name__=="__main__":print(json.dumps(smoke(sys.argv[1],sys.argv[2]),indent=2))
