"""Portable contract tests: fake crypto only, never production credentials."""
import hashlib
import hmac
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from gateway_vault import GatewayVault, VaultError


BASE = "http://127.0.0.1:31415/v1"
TOKEN = "fixture-ONLY-not-a-real-secret-12345"


class TestProtector:
    """Test double simulates authenticated encryption (not a real cryptosystem)."""
    available = True
    calls = 0

    def protect(self, data, entropy):
        transformed = bytes(byte ^ 0xFF for byte in data)
        return hmac.digest(entropy, transformed, "sha256") + transformed

    def unprotect(self, data, entropy):
        self.calls += 1
        mac, body = data[:32], data[32:]
        if not hmac.compare_digest(mac, hmac.digest(entropy, body, "sha256")):
            raise ValueError("test-only unauthorized ciphertext")
        return bytes(byte ^ 0xFF for byte in body)


class GatewayVaultTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.protector = TestProtector()
        self.vault = GatewayVault(storage_root=self.tmp.name, protector=self.protector)
        self.file = Path(self.tmp.name) / "LocalVideoStudio" / "gateway-v1.json"

    def test_explicit_remember_and_exact_binding(self):
        self.assertIsNone(self.vault.key_for(BASE))
        self.assertFalse(self.file.exists())
        self.vault.remember(BASE, TOKEN, "fixture/model")
        self.assertEqual(self.vault.key_for(BASE + "/models"), TOKEN)
        self.assertEqual(self.vault.key_for(BASE + "/chat/completions"), TOKEN)
        self.assertEqual(self.vault.key_for("127.0.0.1:31415/v1/"), TOKEN)
        for different in ("http://localhost:31415/v1", "http://127.0.0.1:31416/v1",
                          "http://127.0.0.1:31415/proxy/v1", "https://127.0.0.1:31415/v1"):
            before = self.protector.calls
            self.assertIsNone(self.vault.key_for(different))
            self.assertEqual(self.protector.calls, before)
        self.assertEqual(self.vault.status(), {
            "available": True, "has_saved": True,
            "base_url": BASE + "/chat/completions", "model": "fixture/model"})
        self.assertNotIn(TOKEN, self.file.read_text())
        self.assertNotIn(TOKEN, json.dumps(self.vault.status()))
        self.assertNotIn("protected", self.vault.status())
        self.assertEqual(set(self.file.parent.iterdir()), {self.file})

    def test_kids_separate_and_forget(self):
        kids = GatewayVault("LocalVideoStudioKids", storage_root=self.tmp.name,
                            protector=self.protector)
        self.vault.remember(BASE, TOKEN)
        self.assertIsNone(kids.key_for(BASE))
        kids.remember(BASE, "separate-test-key")
        self.assertEqual(kids.key_for(BASE), "separate-test-key")
        self.assertEqual(self.vault.key_for(BASE), TOKEN)
        self.vault.forget()
        self.vault.forget()
        self.assertFalse(self.file.exists())
        self.assertFalse(self.vault.status()["has_saved"])
        self.assertEqual(kids.key_for(BASE), "separate-test-key")

    def test_copied_ciphertext_cannot_be_rebound_to_endpoint_or_app(self):
        self.vault.remember(BASE, TOKEN)
        original = json.loads(self.file.read_text())
        changed = dict(original, endpoint="http://localhost:31415/v1/chat/completions")
        self.file.write_text(json.dumps(changed))
        with self.assertRaises(VaultError):
            self.vault.key_for(changed["endpoint"])
        self.assertIsNone(self.vault.key_for(BASE))
        kids = GatewayVault("LocalVideoStudioKids", storage_root=self.tmp.name,
                            protector=self.protector)
        kidfile = Path(self.tmp.name) / "LocalVideoStudioKids" / "gateway-v1.json"
        kidfile.parent.mkdir()
        kidfile.write_text(json.dumps(original))
        with self.assertRaises(VaultError):
            kids.status()

    def test_corrupt_and_tampered_records_fail_closed(self):
        self.vault.remember(BASE, TOKEN, "fixture/model")
        original = json.loads(self.file.read_text())
        for corrupted in ("{broken", "x" * 65537, json.dumps(dict(original, protected="*")),
                          json.dumps(dict(original, model="another/model")),
                          json.dumps(dict(original, version=True)),
                          json.dumps(dict(original, version=2))):
            self.file.write_text(corrupted)
            for fn in (self.vault.status, lambda: self.vault.key_for(BASE)):
                with self.assertRaises(VaultError) as err:
                    fn()
                self.assertNotIn(TOKEN, str(err.exception))
            self.vault.forget()
            self.assertFalse(self.file.exists())

    def test_invalid_inputs_never_written(self):
        for endpoint, key, model in (
                ("https://remote.invalid/v1", TOKEN, None),
                ("http://user@127.0.0.1/v1", TOKEN, None),
                ("http://127.0.0.1:31415/v1?key=" + TOKEN, TOKEN, None),
                (BASE + "/" + TOKEN, TOKEN, None),
                (BASE, TOKEN, TOKEN),
                (BASE, "", None),
                (BASE, "abc\ndef", None),
                (BASE, "x" * 8193, None),
                (BASE, TOKEN, "x" * 257)):
            with self.assertRaises(VaultError) as err:
                self.vault.remember(endpoint, key, model)
            self.assertNotIn(TOKEN, str(err.exception))
            self.assertFalse(self.file.exists())

    def test_protect_write_failures_keep_last_record(self):
        self.vault.remember(BASE, TOKEN)
        original = self.file.read_bytes()
        with patch.object(self.protector, "protect", side_effect=RuntimeError(TOKEN)):
            with self.assertRaises(VaultError) as err:
                self.vault.remember(BASE, "other-token")
            self.assertNotIn(TOKEN, str(err.exception))
        with patch("gateway_vault.os.replace", side_effect=OSError(TOKEN)):
            with self.assertRaises(VaultError) as err:
                self.vault.remember(BASE, "other-token")
            self.assertNotIn(TOKEN, str(err.exception))
        self.assertEqual(self.file.read_bytes(), original)
        self.assertEqual(set(self.file.parent.iterdir()), {self.file})
        self.assertEqual(self.vault.key_for(BASE), TOKEN)

    def test_unavailable_never_falls_back_to_plaintext(self):
        self.protector.available = False
        self.assertFalse(self.vault.status()["available"])
        self.assertIsNone(self.vault.key_for(BASE))
        with self.assertRaises(VaultError):
            self.vault.remember(BASE, TOKEN)
        self.assertFalse(self.file.exists())


if __name__ == "__main__":
    unittest.main()
