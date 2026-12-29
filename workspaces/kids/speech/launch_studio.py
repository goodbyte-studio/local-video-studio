"""Start the app immediately, and prepare optional CPU narration in the background."""
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time

from bootstrap_kokoro import CACHE, ROOT, runtime_python


def status(path, state, message):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({"state": state, "message": message}), encoding="utf-8")
    os.replace(temporary, path)


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def stop_process(process):
    if process and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def launch():
    env = os.environ.copy()
    # Explicit opt-out or separately configured authenticated speech service.
    if env.get("VIDEO_DISABLE_BUILTIN_SPEECH") == "1" or env.get("VIDEO_SPEECH_KEY"):
        return subprocess.call([sys.executable, str(ROOT / "studio.py")], cwd=ROOT, env=env)
    CACHE.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="session-", dir=CACHE) as directory:
        session = Path(directory)
        marker = session / "status.json"
        port, key = free_port(), secrets.token_urlsafe(32)
        status(marker, "preparing", "Preparing built-in CPU narration. First run downloads about 354 MB of model data plus Python packages.")
        env.update(VIDEO_BUILTIN_SPEECH_URL=f"http://127.0.0.1:{port}/v1",
                   VIDEO_BUILTIN_SPEECH_KEY=key, VIDEO_BUILTIN_SPEECH_STATUS=str(marker))
        stop = threading.Event()

        def worker():
            prepare = service = None
            try:
                with (CACHE / "setup.log").open("a", encoding="utf-8") as log:
                    prepare = subprocess.Popen([sys.executable, str(ROOT / "speech" / "bootstrap_kokoro.py")],
                                               cwd=ROOT, stdout=log, stderr=subprocess.STDOUT)
                    # Let the atomic preparation step complete even if the studio closes.
                    while prepare.poll() is None:
                        if stop.wait(.5):
                            return
                    if prepare.returncode:
                        raise RuntimeError("Preparation failed")
                    if stop.is_set():
                        return
                    child_env = os.environ.copy()
                    child_env["VIDEO_SPEECH_KEY"] = key
                    service = subprocess.Popen([str(runtime_python()), str(ROOT / "speech" / "kokoro_server.py"),
                                                "--model", str(CACHE / "kokoro-v1.0.onnx"),
                                                "--voices", str(CACHE / "voices-v1.0.bin"), "--port", str(port),
                                                "--ready-file", str(marker)],
                                               cwd=ROOT, env=child_env, stdout=log, stderr=subprocess.STDOUT)
                    while not stop.wait(.5):
                        if service.poll() is not None:
                            raise RuntimeError("Local narration server stopped")
            except Exception as error:
                if not stop.is_set():
                    status(marker, "error", "Built-in speech is unavailable. Check speech/README.md and workspace/voice/kokoro/setup.log; restart to retry, or select an existing local speech service.")
                    print("Speech setup:", error, flush=True)
            finally:
                stop_process(service)

        thread = threading.Thread(target=worker, daemon=True)
        thread.start()
        try:
            return subprocess.call([sys.executable, str(ROOT / "studio.py")], cwd=ROOT, env=env)
        finally:
            stop.set()
            thread.join(timeout=8)


if __name__ == "__main__":
    raise SystemExit(launch())
