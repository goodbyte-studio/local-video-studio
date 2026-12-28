"""Optional Chromium/Playwright test of real Studio UI + authenticated loopback fixture.
Requires locally installed Playwright and Chromium; no live model/provider calls.
Run: python -m tests.run_gateway_ui
"""
import json,os,tempfile,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from playwright.sync_api import sync_playwright,expect
import studio
from tests.mock_gateway import server
from tests.test_gateway_vault import TestProtector
from gateway_vault import GatewayVault

def main():
    key="test-only-ui-secret-9Tp7K"
    with tempfile.TemporaryDirectory(dir=studio.WORK) as tmp,server(key) as (fixture,url),patch.dict(os.environ,{"VIDEO_LLM_KEY":""}):
        work=Path(tmp);projects=work/"projects";projects.mkdir()
        http=ThreadingHTTPServer(("127.0.0.1",0),studio.Handler)
        thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
        base=f"http://127.0.0.1:{http.server_port}"
        with patch.multiple(studio,PORT=http.server_port,WORK=work,PROJECTS=projects,JOBS={},GATEWAY_VAULT=GatewayVault("LocalVideoStudioKids",storage_root=tmp,protector=TestProtector())):
            try:
                with sync_playwright() as pw:
                    launch={"headless":True,"args":["--no-sandbox"]}
                    if os.environ.get("CHROMIUM_EXECUTABLE"):launch["executable_path"]=os.environ["CHROMIUM_EXECUTABLE"]
                    browser=pw.chromium.launch(**launch)
                    page=browser.new_page(viewport={"width":1280,"height":800},accept_downloads=True)
                    page.goto(base)
                    expect(page.locator("#detectGateway")).to_be_enabled(timeout=15000)
                    expect(page.locator("#gatewayKey")).to_have_attribute("type","password")
                    expect(page.locator("#gatewayKey")).to_have_value("")
                    page.locator("#gateway").fill(url+"/chat/completions")
                    page.locator("#gatewayKey").fill("wrong-test-key")
                    page.locator("#discoverModels").click()
                    expect(page.locator("#gatewayStatus")).to_contain_text("authorization",timeout=10000)
                    assert "wrong-test-key" not in page.locator("#gatewayStatus").inner_text()
                    page.locator("#gatewayKey").fill(key)
                    page.locator("#discoverModels").click()
                    expect(page.locator("#gatewayStatus")).to_contain_text("2 model IDs available")
                    assert fixture.requests==[]
                    expect(page.locator("#model")).to_have_value("")
                    page.locator("#model").select_option("fixture-json")
                    page.locator("#checkModel").click()
                    expect(page.locator("#gatewayStatus")).to_contain_text("returned valid JSON")
                    page.locator("#topic").fill("Help Bunny match shapes")
                    page.locator("#ageGroup").select_option("3-5")
                    page.locator("#contentMode").select_option("learn")
                    page.locator("#crew").uncheck()
                    page.locator("#generate").click()
                    expect(page.locator("#planStatus")).to_contain_text("Storyboard ready",timeout=15000)
                    expect(page.locator("#title")).to_have_value("Bunny matches shapes")
                    page.locator("#saveProject").click()
                    expect(page.locator("#projectStatus")).to_contain_text("Saved",timeout=10000)
                    with page.expect_download() as pending:page.locator("#project").click()
                    assert key.encode() not in Path(pending.value.path()).read_bytes()
                    assert key not in str(fixture.requests)
                    assert all(h[2]=="Bearer "+key for h in fixture.headers_seen[1:])
                    assert key not in page.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)")
                    for f in work.rglob("*"):
                        if f.is_file():assert key.encode() not in f.read_bytes(),f.name
                    # The same controls remain reachable on a narrow phone viewport.
                    page.set_viewport_size({"width":390,"height":844})
                    expect(page.locator("#gatewayKey")).to_be_visible()
                    expect(page.locator("#discoverModels")).to_be_visible()
                    assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),"horizontal overflow"
                    page.locator("#clearGatewayKey").click()
                    expect(page.locator("#gatewayKey")).to_have_value("")
                    page.locator("#gatewayKey").fill(key)
                    page.reload()
                    expect(page.locator("#gatewayKey")).to_have_value("")
                    page.locator("#gateway").fill(url)
                    page.locator("#gatewayKey").fill(key)
                    expect(page.locator("#rememberGatewayKey")).to_be_enabled()
                    page.locator("#rememberGatewayKey").click()
                    expect(page.locator("#credentialStatus")).to_contain_text("saved securely")
                    expect(page.locator("#gatewayKey")).to_have_value("")
                    page.reload()
                    expect(page.locator("#gateway")).to_have_value(url+"/chat/completions")
                    expect(page.locator("#gatewayKey")).to_have_value("")
                    page.locator("#discoverModels").click()
                    expect(page.locator("#gatewayStatus")).to_contain_text("2 model IDs available")
                    page.locator("#forgetGatewayKey").click()
                    expect(page.locator("#credentialStatus")).to_contain_text("No key saved")
                    page.locator("#discoverModels").click()
                    expect(page.locator("#gatewayStatus")).to_contain_text("authorization")
                    assert key not in page.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)")
                    browser.close()
            finally:http.shutdown();http.server_close();thread.join()
    print("PASS — authenticated browser discovery, probe, storyboard, save, download, narrow layout and key clearing")

if __name__=="__main__":main()
