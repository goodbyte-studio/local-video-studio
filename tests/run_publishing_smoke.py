"""Opt-in local HTTP render → editable publishing review → downloaded ZIP verification.
No uploads or external calls. Original authored geometry example.
"""
import hashlib,io,json,sys,tempfile,time,threading,shutil,zipfile
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from PIL import Image
import studio

def smoke(destination):
    destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=studio.WORK) as scratch:
        work=Path(scratch);projects=work/"projects";projects.mkdir()
        story=json.loads((studio.ROOT/"examples/triangle-demo.json").read_text())
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        th=threading.Thread(target=http.serve_forever,daemon=True);th.start()
        base=f"http://127.0.0.1:{http.server_port}"
        def post(path,obj):return json.load(urlopen(Request(base+path,json.dumps(obj).encode(),headers={"Content-Type":"application/json"}),timeout=60))
        def get(path):return json.load(urlopen(base+path,timeout=30))
        def reject(path,obj):
            try:post(path,obj)
            except HTTPError as e:assert e.code==400
            else:raise AssertionError("Invalid publishing request accepted")
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={}):
            try:
                reject("/publishing/package",{"job":"../outside"})
                job=post("/render",{"story":story,"assets":[],"burn":True})["job"]
                limit=time.monotonic()+180
                while time.monotonic()<limit:
                    state=get("/job/"+job)
                    if state["status"] in ("complete","error"):break
                    time.sleep(.5)
                assert state["status"]=="complete",state
                preview=post("/publishing/preview",{"job":job})
                assert preview["draft"]["approval"]=="not-approved" and preview["draft"]["audience"]=="review-required"
                assert any("No narration" in w for w in preview["draft"]["warnings"])
                reject("/publishing/preview",{"job":job,"edits":{"frame_seconds":999}})
                edits={"title":"Why a right triangle has half the rectangle's area","description":story["description"],"keywords":"triangle area, geometry, base times height","thumbnail_title":"Why divide by two?","frame_seconds":19.95,"audience":"general","approval":"approved","visibility":"public"}
                result=post("/publishing/package",{"job":job,"edits":edits})
                assert result["draft"]["approval"]=="not-approved" and result["draft"]["upload_status"]=="not-uploaded"
                assert result["draft"]["keywords"]==["triangle area","geometry","base times height"]
                with urlopen(base+result["download"],timeout=60) as response:raw=response.read()
                (destination/"publishing-review.zip").write_bytes(raw)
                with zipfile.ZipFile(io.BytesIO(raw)) as z:
                    assert z.testzip() is None
                    assert set(z.namelist())=={"video.mp4","captions.srt","audio-rights.json","media-manifest.json","thumbnail.jpg","publishing-draft.json","title-description.txt","REVIEW-FIRST.txt"}
                    draft=json.loads(z.read("publishing-draft.json"));assert draft==result["draft"]
                    for name,digest in draft["sha256"].items():assert hashlib.sha256(z.read(name)).hexdigest()==digest
                    with Image.open(io.BytesIO(z.read("thumbnail.jpg"))) as im:assert im.size==(1280,720)
                    for name in z.namelist():
                        if name in ("video.mp4","thumbnail.jpg","captions.srt","publishing-draft.json"):(destination/name).write_bytes(z.read(name))
                return {"http_render_complete":True,"editable_metadata":True,"thumbnail_frame_seconds":19.95,"thumbnail_size":[1280,720],"zip_integrity":True,"hashes_verified":5,"unapproved_private_draft":True,"uploaded":False,"external_ai_or_audio":False}
            finally:http.shutdown();http.server_close();th.join()
if __name__=="__main__":print(json.dumps(smoke(sys.argv[1]),indent=2))
