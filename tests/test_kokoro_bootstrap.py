import hashlib
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "speech"))
import bootstrap_kokoro as bootstrap
import launch_studio


class Response(io.BytesIO):
    def geturl(self):
        return "https://release-assets.githubusercontent.com/fake-test-file"


class BootstrapTests(unittest.TestCase):
    def test_checksum_and_length(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "asset"
            path.write_bytes(b"test")
            sha = hashlib.sha256(b"test").hexdigest()
            self.assertTrue(bootstrap.matches(path, 4, sha))
            self.assertFalse(bootstrap.matches(path, 5, sha))
            self.assertFalse(bootstrap.matches(path, 4, "0" * 64))

    def test_download_atomic_cache_and_corruption(self):
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            sha = hashlib.sha256(b"test").hexdigest()
            with patch.dict(bootstrap.ASSETS, {"test.bin": (4, sha)}, clear=True):
                with patch("urllib.request.OpenerDirector.open", return_value=Response(b"nope")):
                    with self.assertRaisesRegex(RuntimeError, "checksum"):
                        bootstrap.download_asset(directory, "test.bin")
                self.assertEqual(list(directory.iterdir()), [])
                with patch("urllib.request.OpenerDirector.open", return_value=Response(b"test")) as get:
                    result = bootstrap.download_asset(directory, "test.bin")
                    self.assertEqual(result.read_bytes(), b"test")
                    bootstrap.download_asset(directory, "test.bin")
                    self.assertEqual(get.call_count, 1)

    def test_redirect_rejects_downgrade_or_unexpected_host(self):
        handler = bootstrap.ReleaseRedirect()
        for target in ("http://github.com/file", "https://unrelated.example/file"):
            with self.assertRaises(RuntimeError):
                handler.redirect_request(None, None, 302, "", {}, target)

    def test_status_and_port(self):
        with tempfile.TemporaryDirectory() as directory:
            import json
            path = Path(directory) / "status.json"
            launch_studio.status(path, "preparing", "working")
            self.assertEqual(json.loads(path.read_text()), {"state":"preparing","message":"working"})
        self.assertIn(launch_studio.free_port(), range(1024,65536))


if __name__ == "__main__":
    unittest.main()
