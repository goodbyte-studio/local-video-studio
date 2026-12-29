"""Opt-in real HTTP audio import/mix test. Supply an authorized *existing silent*
WAV extracted from a prior silent export (no synthesis or external downloads).
The test repeats that silent fixture to test rights/timing, not audible quality.
"""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
import base64,hashlib,json,tempfile,threading,time,sys,shutil
import studio

def smoke(audio,destination):
    source=Path(audio);destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    encoded={"name":source.name,"data":base64.b64encode(source.read_bytes()).decode()}
    assert .5<=studio.duration(source)<=2,"Use a short existing silent fixture"
    with tempfile.TemporaryDirectory(dir=studio.WORK) as temp:
        work=Path(temp);projects=work/"projects";projects.mkdir()
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        t=threading.Thread(target=http.serve_forever,daemon=True);t.start()
        base=f"http://127.0.0.1:{http.server_port}"
        def post(path,obj):
            return json.load(urlopen(Request(base+path,json.dumps(obj).encode(),headers={"Content-Type":"application/json"}),timeout=30))
        def reject(path,obj):
            try:post(path,obj)
            except HTTPError as e:assert e.code==400
            else:raise AssertionError("Unauthorized or invalid audio accepted")
        def get(path):return json.load(urlopen(base+path,timeout=30))
        notes="Original existing silent export; extracted test fixture. No speech or music."
        story={"title":"Timing verification","format":"square","age_group":"3-5","bookends":True,"audio_rights":notes,
               "bed_gain":.08,"scenes":[{"headline":"Estimated timing","narration":"This is a timing test.","duration":5,"layout":"card"},
                {"headline":"Manual timing","narration":"Manual cue.","duration":5,"layout":"card","captions":[{"start":.7,"end":1.8,"text":"Manual cue."}]}]}
        data={"story":story,"assets":[{"voice":encoded,"effect":encoded},{}],"bed":encoded,"adult_review":True,"burn":True}
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={}):
            try:
                reject("/render",data)
                reject("/render",{**data,"audio_authorized":True,"story":{**story,"audio_rights":""}})
                reject("/rhythm",{"audio":encoded,"authorized":True})
                rhythm=post("/rhythm",{"audio":encoded,"authorized":True,"notes":notes})
                assert rhythm["onset_markers"]==[],"Expected a silent fixture"
                expected=studio.duration(source)
                estimate=post("/caption-preview",{"scene":story["scenes"][0],"format":"square","voice":encoded,"authorized":True,"notes":notes})
                assert abs(estimate["voice_seconds"]-expected)<.001 and abs(estimate["cues"][-1]["end"]-expected)<.001
                jid=post("/project/save",{"story":story,"topic":"audio smoke"})["id"]
                j=post("/render",{**data,"audio_authorized":True,"project_id":jid})["job"]
                deadline=time.monotonic()+180
                while time.monotonic()<deadline:
                    status=get("/job/"+j)
                    if status["status"] in ("complete","error"):break
                    time.sleep(.5)
                assert status["status"]=="complete",status
                manifest=get(status["audio_rights"])
                assert len(manifest["tracks"])==3
                sha=hashlib.sha256(source.read_bytes()).hexdigest()
                assert all(x["sha256"]==sha for x in manifest["tracks"])
                assert manifest["caption_timing"][0]["voice_seconds"]==expected
                assert manifest["caption_timing"][1]["mode"]=="manual"
                srt=(work/j/"captions.srt").read_text()
                assert "00:00:06,100 --> 00:00:07,200" in srt,srt
                assert studio.srt_time(.4+expected) in srt
                assert (projects/jid/"final-production"/j/"audio-rights.json").is_file()
                for name in ("video.mp4","captions.srt","audio-rights.json"):
                    shutil.copyfile(work/j/name,destination/name)
                return {"unauthorized_upload_rejected":True,"missing_rights_notes_rejected":True,"existing_silent_fixture_seconds":expected,"onsets":0,"rights_records":3,"estimated_caption_end":round(.4+expected,3),"manual_caption_start":6.1,"manual_caption_end":7.2,"project_manifest_saved":True,"note":"Silent existing fixture only; no audible narration, music or sound was generated."}
            finally:http.shutdown();http.server_close();t.join()
if __name__=="__main__":print(json.dumps(smoke(sys.argv[1],sys.argv[2]),indent=2))
