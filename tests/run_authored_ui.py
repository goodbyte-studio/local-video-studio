"""Actual UI/HTTP adapter integration; no music/voice generation or live gateway.
Requires Playwright Chromium and setup of the pinned Remotion runtime.
"""
import json, os, tempfile, threading, wave, time, zipfile, io, hashlib
from pathlib import Path
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from playwright.sync_api import sync_playwright, expect
import studio

def wait_render(page,timeout):
    page.wait_for_function("""() => {
      const s=document.getElementById('status');
      return s.textContent.startsWith('Complete') || s.classList.contains('error');
    }""",timeout=timeout)
    status=page.locator("#status").inner_text()
    assert status.startswith("Complete"),status

def main():
    with tempfile.TemporaryDirectory(dir=studio.WORK) as tmp:
        work=Path(tmp);projects=work/"projects";projects.mkdir()
        recording=work/"test-silence.wav"
        with wave.open(str(recording),"wb") as f:
            f.setnchannels(1);f.setsampwidth(2);f.setframerate(16000);f.writeframes(b"\0\0"*16000)
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={}):
            base=f"http://127.0.0.1:{http.server_port}"
            try:
                with sync_playwright() as pw:
                    launch={"headless":True,"args":["--no-sandbox"]}
                    if os.environ.get("CHROMIUM_EXECUTABLE"):launch["executable_path"]=os.environ["CHROMIUM_EXECUTABLE"]
                    browser=pw.chromium.launch(**launch)
                    page=browser.new_page(viewport={"width":1440,"height":900})
                    errors=[];page.on("pageerror",lambda exc:errors.append(str(exc)))
                    page.goto(base)
                    print('Opened authored home',flush=True)
                    expect(page.locator("h1")).to_have_text("Make the video you wrote.")
                    page.locator("#kind").select_option("compatible")
                    page.locator("#template").click()
                    expect(page.locator("#source")).not_to_have_value("")
                    page.locator('input[value="kids"]').check()
                    page.locator("#adult").check()
                    page.locator("#title").fill("Synthetic kids composition")
                    page.locator("#audio").set_input_files(str(recording))
                    expect(page.locator("#audioName")).to_contain_text("test-silence.wav")
                    page.locator("#authorized").check()
                    page.locator("#rights").fill("Synthetic silent recording fixture")
                    page.get_by_text("Use exact caption timings instead",exact=True).click()
                    page.locator("#srt").fill("1\n00:00:00,000 --> 00:00:01,000\nA little seed.")
                    page.locator("#render").click()
                    print('Started render',flush=True)
                    wait_render(page,180000)
                    print('Compatible Kids render complete',flush=True)
                    expect(page.locator("#review")).to_contain_text("made for kids")
                    mp4=page.locator("#video").get_attribute("src")
                    response=page.request.get(base+mp4,headers={"Range":"bytes=0-31"})
                    assert response.status==206 and len(response.body())==32
                    assert page.locator("#video").is_visible()
                    identity=page.locator("#projects").input_value()
                    page.reload()
                    page.locator("#projects").select_option(identity)
                    page.locator("#open").click()
                    print('Reopening saved project',flush=True)
                    expect(page.locator("#review")).to_contain_text("Previous completed render")
                    expect(page.locator("#authorized")).not_to_be_checked()
                    expect(page.locator("#adult")).not_to_be_checked()
                    expect(page.locator("#video")).to_be_visible()
                    page.get_by_text("Optional offline publishing review",exact=True).click()
                    expect(page.locator("#pubAudience")).to_have_value("made-for-kids")
                    expect(page.locator("#pubAudience")).to_be_disabled()
                    page.locator("#pubTitle").fill("A tiny seed")
                    page.locator("#pubDescription").fill("Original creator description")
                    page.locator("#pubTags").fill("seed, garden")
                    page.locator("#pubFrame").fill("1")
                    page.locator("#pubPackage").click()
                    expect(page.locator("#pubDownload a")).to_be_visible(timeout=30000)
                    data=page.request.get(base+page.locator("#pubDownload a").get_attribute("href"))
                    assert data.ok
                    with zipfile.ZipFile(io.BytesIO(data.body())) as z:
                        assert z.testzip() is None
                        draft=json.loads(z.read("publishing-draft.json"))
                        assert draft["audience"]=="made-for-kids" and draft["adult_review"] is True
                        assert draft["approval"]=="not-approved" and draft["upload_status"]=="not-uploaded"
                        assert draft["keywords"]==["seed","garden"]
                        for name,digest in draft["sha256"].items():assert hashlib.sha256(z.read(name)).hexdigest()==digest
                        assert "authored.json" not in z.namelist()
                    parts=mp4.split("/")
                    invalid=page.request.post(base+"/authored/publishing/preview",data={"project":parts[3],"job":parts[4],"edits":{"audience":"general"}})
                    assert invalid.status==400
                    page.set_viewport_size({"width":390,"height":844})
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                    page.locator("#new").click()
                    print('Starting trusted TSX mode',flush=True)
                    page.locator("#kind").select_option("remotion")
                    page.locator("#template").click()
                    expect(page.locator("#source")).not_to_have_value("")
                    page.locator("#title").fill("Actual trusted Remotion composition")
                    page.locator("#clipDuration").fill("2")
                    page.locator("#verify").click()
                    expect(page.locator("#compositionState")).to_contain_text("Confirm")
                    page.locator("#trusted").check()
                    print('Trust confirmed for reviewed TSX',flush=True)
                    page.locator("#render").click()
                    wait_render(page,300000)
                    print('Actual Remotion render complete',flush=True)
                    expect(page.locator("#compositionState")).to_have_text("Validated and rendered · remotion")
                    assert "error" not in (page.locator("#compositionState").get_attribute("class") or "")
                    expect(page.locator("#review")).to_contain_text("Silent export")
                    page.get_by_text("Render details",exact=True).click()
                    expect(page.locator("#details")).to_be_visible()
                    review=json.loads(page.locator("#details").inner_text())
                    assert review["renderer"]=="remotion",review
                    assert (review["width"],review["height"])==(720,1280),review
                    assert abs(review["final_seconds"]-2)<.1 and not review["audio_seconds"],review
                    print("Real Remotion metadata:",json.dumps(review),flush=True)
                    page.wait_for_function("() => {const v=document.getElementById('video'); return v.readyState>=2 && v.videoWidth===720 && v.videoHeight===1280;}",timeout=20000)
                    page.locator("#video").evaluate("(v) => {v.currentTime=0.9;}")
                    page.wait_for_function("() => {const v=document.getElementById('video');return !v.seeking && Math.abs(v.currentTime-.9)<.15 && !v.error;}",timeout=15000)
                    print("Browser decoded and sought actual H.264 preview",flush=True)
                    page.get_by_text("Render details",exact=True).click()
                    assert not errors,errors
                    artifacts=os.environ.get("AUTHORED_UI_ARTIFACTS")
                    if artifacts:
                        destination=Path(artifacts);destination.mkdir(parents=True,exist_ok=True)
                        page.screenshot(path=destination/"unified-authoring-mobile.png",full_page=True)
                        page.set_viewport_size({"width":1440,"height":900})
                        page.screenshot(path=destination/"unified-authoring.png",full_page=True)
                        latest=page.locator("#video").get_attribute("src").split("/")
                        saved=projects/"authored"/latest[3]/"final-production"/latest[4]/"video.mp4"
                        assert saved.is_file(),saved
                        import shutil
                        shutil.copyfile(saved,destination/"trusted-remotion-demo.mp4")
                    identity=page.locator("#projects").input_value()
                    page.reload()
                    page.locator("#projects").select_option(identity)
                    page.locator("#open").click()
                    expect(page.locator("#review")).to_contain_text("Previous completed render")
                    expect(page.locator("#trusted")).not_to_be_checked()
                    expect(page.locator("#video")).to_be_visible()
                    page.goto(base+"/storyboard")
                    expect(page.locator("#generate")).to_be_visible()
                    browser.close()
            finally:http.shutdown();http.server_close();thread.join(timeout=3)
    print("Verified authored UI, Kids rights/review, saved media/render reopen, mobile width, actual Remotion export and optional legacy workspace.")
if __name__=="__main__":main()
