"""Prepare an isolated CPU speech runtime, with verified immutable model assets."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import urllib.request
import venv

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "workspace" / "voice" / "kokoro"
RELEASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/"
# Pinned byte counts and SHA256 from the reviewed official release files.
ASSETS = {
    "kokoro-v1.0.onnx": (325505369, "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a"),
    "voices-v1.0.bin": (28214398, "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"),
}


def matches(path, size, sha256):
    if not path.is_file() or path.stat().st_size != size:
        return False
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest() == sha256


class ReleaseRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        from urllib.parse import urlsplit
        url = urlsplit(newurl)
        if url.scheme != "https" or url.hostname not in ("github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"):
            raise RuntimeError("Unexpected Kokoro release redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download_asset(directory, name):
    size, sha256 = ASSETS[name]
    destination = directory / name
    if matches(destination, size, sha256):
        return destination
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=directory, prefix=name + ".", suffix=".part", delete=False) as output:
            temporary = Path(output.name)
            # urllib verifies HTTPS certificates; redirects are accepted only over HTTPS.
            request = urllib.request.Request(RELEASE + name, headers={"User-Agent": "LocalVideoStudio/1.0"})
            with urllib.request.build_opener(ReleaseRedirect()).open(request, timeout=60) as response:
                if not response.geturl().startswith("https://"):
                    raise RuntimeError("Model release redirect was not HTTPS")
                total = 0
                for chunk in iter(lambda: response.read(1024 * 1024), b""):
                    total += len(chunk)
                    if total > size:
                        raise RuntimeError("Model download exceeded expected size")
                    output.write(chunk)
        if not matches(temporary, size, sha256):
            raise RuntimeError("Kokoro model checksum mismatch; the downloaded asset was not installed")
        os.replace(temporary, destination)
        return destination
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def runtime_python(cache=CACHE):
    return cache / "runtime" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def prepare(cache=CACHE):
    # Keep the default path conservative, tested with CPython 3.12 x64.
    if sys.version_info[:2] != (3, 12) or sys.maxsize <= 2**32:
        raise RuntimeError("Built-in speech needs 64-bit Python 3.12. The studio remains available without it.")
    cache.mkdir(parents=True, exist_ok=True)
    lock = cache / "prepare.lock"
    try:
        lock.mkdir()
    except FileExistsError:
        raise RuntimeError("Speech setup already running or interrupted. Close other studio windows; if none are open, remove workspace/voice/kokoro/prepare.lock and restart.")
    try:
        python = runtime_python(cache)
        if not python.exists():
            venv.EnvBuilder(with_pip=True).create(cache / "runtime")
        requirements = ROOT / "speech" / "requirements-kokoro.txt"
        marker = cache / "runtime" / "requirements.sha256"
        digest = hashlib.sha256(requirements.read_bytes()).hexdigest()
        if not marker.is_file() or marker.read_text().strip() != digest:
            subprocess.run([str(python), "-m", "pip", "--isolated", "install", "--only-binary=:all:", "--disable-pip-version-check", "--index-url", "https://pypi.org/simple", "-r", str(requirements)], check=True)
            subprocess.run([str(python), "-m", "pip", "--isolated", "check"], check=True)
            marker.write_text(digest)
        for name in ASSETS:
            download_asset(cache, name)
        return python
    finally:
        lock.rmdir()


if __name__ == "__main__":
    try:
        prepare()
    except Exception as error:
        print("Built-in speech preparation failed:", str(error), file=sys.stderr)
        raise SystemExit(1)
