"""Windows-only installed entrypoint QA, using synthetic requests and no provider keys."""
from pathlib import Path
import os
import socket
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
ENV = os.environ.copy()
ENV["PYTHONUTF8"] = "1"
for key in ("VIDEO_LLM_KEY", "VIDEO_SPEECH_KEY", "GEMINI_API_KEY"):
    ENV.pop(key, None)

def checked(args, **kwargs):
    return subprocess.run(args, cwd=ROOT, env=ENV, check=True, text=True,
                          encoding="utf-8", errors="replace", **kwargs)

def check_http(python, mode, port, title):
    with socket.socket() as probe:
        assert probe.connect_ex(("127.0.0.1",port)) != 0, f"Port {port} already occupied"
    child = subprocess.Popen([str(python), "launch_studio.py", "--mode", mode],
                             cwd=ROOT, env=ENV,
                             creationflags=subprocess.CREATE_NEW_PROCESS_GROUP)
    try:
        url = f"http://127.0.0.1:{port}/"
        for _ in range(90):
            if child.poll() is not None:
                raise AssertionError(f"{mode} launcher exited: {child.returncode}")
            try:
                with urlopen(url, timeout=3) as response:
                    assert response.status == 200
                    content = response.read().decode("utf-8")
                if title.casefold() in content.casefold():
                    break
                raise AssertionError(f"{mode} returned unexpected HTML")
            except OSError:
                time.sleep(1)
        else:
            raise AssertionError(f"{mode} did not listen within 90 seconds")
        try:
            urlopen(Request(url, headers={"Host": f"example.invalid:{port}"}),timeout=3)
        except HTTPError as exc:
            assert exc.code == 403, exc.code
        else:
            raise AssertionError("Unexpected non-local Host allowed")
        report = checked(["netstat", "-ano", "-p", "tcp"], capture_output=True).stdout
        listeners = [line.split() for line in report.splitlines()
                     if "LISTENING" in line and len(line.split()) >= 4
                     and line.split()[1].endswith(f":{port}")]
        assert listeners, f"No listener reported for {port}"
        assert all(parts[1] == f"127.0.0.1:{port}" for parts in listeners), listeners
        print(f"PASS: Windows {mode} actual launcher, HTML, local Host guard and loopback listener", flush=True)
    finally:
        if child.poll() is None:
            subprocess.run(["taskkill", "/PID",str(child.pid),"/T","/F"],capture_output=True, timeout=20)
        child.wait(timeout=20)
        for _ in range(20):
            with socket.socket() as probe:
                if probe.connect_ex(("127.0.0.1",port)) != 0:
                    break
            time.sleep(.25)
        else:
            raise AssertionError(f"Port {port} left listening")

def main():
    assert sys.platform == "win32", "Run only on Windows"
    assert (ROOT/"requirements.txt").read_bytes() == (ROOT/"workspaces/kids/requirements.txt").read_bytes()
    menu = checked(["cmd.exe", "/d", "/c", "start-studio.bat"],input="0\n",capture_output=True,timeout=180)
    assert all(label in menu.stdout for label in ("General or authored Kids","Kids advanced storybook","Advanced Manim web editor")), menu.stdout
    python = ROOT/".venv"/"Scripts"/"python.exe"
    assert python.is_file()
    checked([str(python),"-c","import sys, PIL; assert sys.version_info[:2] == (3,12); print(PIL.__version__)"],timeout=20)
    helptext = checked([str(python),"launch_studio.py","--help"],capture_output=True,timeout=15).stdout
    assert "--mode {general,kids,manim}" in helptext
    bad = subprocess.run([str(python),"launch_studio.py","--mode","invalid"],cwd=ROOT,env=ENV,capture_output=True,timeout=15)
    assert bad.returncode == 2
    print("PASS: Windows batch setup, three-mode chooser, pinned Python and Pillow, CLI help and invalid mode")
    check_http(python,"general",8765,"Local Video Studio")
    check_http(python,"kids",8766,"Little Video Studio")
    if "--manim" in sys.argv:
        check_http(python,"manim",3000,"Manim")

if __name__ == "__main__":
    main()
