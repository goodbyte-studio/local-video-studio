"""Windows-only, per-user storage for explicitly remembered local gateway keys.

The UI must never expose the key returned by key_for(); it is for server-side
Authorization headers only. No plaintext fallback is implemented.
"""
import base64
import ctypes
import hashlib
import json
import os
from pathlib import Path
import tempfile

from gateway import GatewayError, bearer_key, guard_secret, normalize_url


class VaultError(ValueError):
    """Sanitized credential-store failures."""


_APP_IDS = ("LocalVideoStudio", "LocalVideoStudioKids")
_MAX_RECORD = 65536
_MAX_ENDPOINT = 2048
_MAX_KEY = 8192
_VERSION = 1
_UI_FORBIDDEN = 0x1


class _Blob(ctypes.Structure):
    _fields_ = [("cbData", ctypes.c_uint32),
                ("pbData", ctypes.POINTER(ctypes.c_ubyte))]


class WindowsProtector:
    """Small DPAPI binding. User scope only, without UI or machine scope."""

    def __init__(self):
        self.available = False
        if os.name != "nt":
            return
        try:
            crypt = ctypes.WinDLL("crypt32.dll", use_last_error=True)
            kernel = ctypes.WinDLL("kernel32.dll", use_last_error=True)
            ptr = ctypes.POINTER(_Blob)
            crypt.CryptProtectData.argtypes = [
                ptr, ctypes.c_wchar_p, ptr, ctypes.c_void_p, ctypes.c_void_p,
                ctypes.c_uint32, ptr,
            ]
            crypt.CryptProtectData.restype = ctypes.c_int
            crypt.CryptUnprotectData.argtypes = [
                ptr, ctypes.c_void_p, ptr, ctypes.c_void_p, ctypes.c_void_p,
                ctypes.c_uint32, ptr,
            ]
            crypt.CryptUnprotectData.restype = ctypes.c_int
            kernel.LocalFree.argtypes = [ctypes.c_void_p]
            kernel.LocalFree.restype = ctypes.c_void_p
            self._crypt, self._kernel = crypt, kernel
            self.available = True
        except (OSError, AttributeError):
            pass

    def _call(self, data, entropy, *, decrypt):
        if not self.available:
            raise VaultError("Secure credential storage is unavailable.")
        source = (ctypes.c_ubyte * len(data)).from_buffer_copy(data)
        extra = (ctypes.c_ubyte * len(entropy)).from_buffer_copy(entropy)
        inp = _Blob(len(source), source)
        ent = _Blob(len(extra), extra)
        out = _Blob()
        try:
            fn = self._crypt.CryptUnprotectData if decrypt else self._crypt.CryptProtectData
            # No description, reserved parameters, prompts, or machine-scope flag.
            ok = fn(ctypes.byref(inp), None, ctypes.byref(ent),
                    None, None, _UI_FORBIDDEN, ctypes.byref(out))
            if not ok or not out.pbData or not 0 < out.cbData <= _MAX_RECORD:
                raise VaultError("Windows could not access the secure credential.")
            return ctypes.string_at(out.pbData, out.cbData)
        finally:
            ctypes.memset(source, 0, len(source))
            ctypes.memset(extra, 0, len(extra))
            # DPAPI allocates this output buffer. Clear plaintext before release.
            if out.pbData:
                if decrypt and 0 < out.cbData <= _MAX_RECORD:
                    ctypes.memset(out.pbData, 0, out.cbData)
                self._kernel.LocalFree(ctypes.cast(out.pbData, ctypes.c_void_p))

    def protect(self, data, entropy):
        return self._call(data, entropy, decrypt=False)

    def unprotect(self, data, entropy):
        return self._call(data, entropy, decrypt=True)


def _endpoint(base):
    if not isinstance(base, str) or len(base) > _MAX_ENDPOINT:
        raise VaultError("Enter a valid local gateway endpoint.")
    try:
        return normalize_url(base, "/chat/completions")
    except GatewayError:
        raise VaultError("Enter a valid local gateway endpoint.") from None


def _key(key):
    try:
        key = bearer_key(key)
        if not key or len(key) > _MAX_KEY:
            raise ValueError()
        return key
    except (GatewayError, ValueError):
        raise VaultError("Enter a valid gateway API key.") from None


def _model(model):
    if model is None or model == "":
        return None
    if (not isinstance(model, str) or not 0 < len(model) <= 256
            or any(ord(c) < 32 or ord(c) == 127 for c in model)):
        raise VaultError("Enter a valid gateway model ID.")
    return model


class GatewayVault:
    """Single remembered credential for one exact normalized loopback endpoint.

    storage_root and protector are test injection points, not user request data.
    By default the file is in the app's per-user Windows LocalAppData folder.
    """

    def __init__(self, app_id="LocalVideoStudio", *, storage_root=None, protector=None):
        if app_id not in _APP_IDS:
            raise ValueError("Unknown application ID.")
        self._app_id = app_id
        self._protector = protector if protector is not None else WindowsProtector()
        root = storage_root if storage_root is not None else (
            os.environ.get("LOCALAPPDATA") if os.name == "nt" else None)
        self._path = (Path(root) / app_id / "gateway-v1.json") if root else None

    @property
    def available(self):
        return bool(self._path is not None and self._path.is_absolute()
                    and self._protector.available)

    def _require(self):
        if not self.available:
            raise VaultError("Secure key storage is unavailable. Use a session key instead.")

    def _entropy(self, endpoint):
        return hashlib.sha256(
            ("gateway-v1\0" + self._app_id + "\0" + endpoint).encode("ascii")
        ).digest()

    def _read(self):
        """Return validated metadata and encrypted blob; never echo file content."""
        self._require()
        try:
            if self._path.is_symlink() or self._path.parent.is_symlink():
                raise ValueError()
            with self._path.open("rb") as f:
                data = f.read(_MAX_RECORD + 1)
            if len(data) > _MAX_RECORD:
                raise ValueError()
            record = json.loads(data)
            if (not isinstance(record, dict)
                    or set(record) != {"version", "endpoint", "model", "protected"}
                    or type(record["version"]) is not int
                    or record["version"] != _VERSION):
                raise ValueError()
            endpoint = _endpoint(record["endpoint"])
            if record["endpoint"] != endpoint:
                raise ValueError()
            model = _model(record["model"])
            encrypted = base64.b64decode(record["protected"], validate=True)
            if not 0 < len(encrypted) <= _MAX_RECORD:
                raise ValueError()
            return endpoint, model, encrypted
        except FileNotFoundError:
            return None
        except (OSError, ValueError, TypeError, KeyError):
            raise VaultError("Saved gateway credential is unreadable. Forget it and reconnect.") from None

    def _decrypt(self, record):
        endpoint, model, encrypted = record
        try:
            raw = self._protector.unprotect(encrypted, self._entropy(endpoint))
            if not isinstance(raw, bytes) or len(raw) > _MAX_RECORD:
                raise ValueError()
            payload = json.loads(raw)
            if (not isinstance(payload, dict) or set(payload) != {"endpoint", "model", "key"}
                    or payload["endpoint"] != endpoint or payload["model"] != model):
                raise ValueError()
            key = _key(payload["key"])
            guard_secret([endpoint, model], key)
            return key
        except Exception:
            raise VaultError("Saved gateway credential cannot be decrypted. Forget it and reconnect.") from None

    def remember(self, base, key, model=None):
        """Explicit save only. Atomically replace old credential after encryption."""
        self._require()
        endpoint, key, model = _endpoint(base), _key(key), _model(model)
        try:
            guard_secret([endpoint, model], key)
        except GatewayError:
            raise VaultError("Do not place the API key in a URL or model ID.") from None
        temporary = None
        try:
            raw = json.dumps({"endpoint": endpoint, "model": model, "key": key},
                             separators=(",", ":"), ensure_ascii=True).encode("ascii")
            encrypted = self._protector.protect(raw, self._entropy(endpoint))
            if not isinstance(encrypted, bytes) or not 0 < len(encrypted) <= _MAX_RECORD:
                raise ValueError()
            record = json.dumps({"version": _VERSION, "endpoint": endpoint, "model": model,
                                 "protected": base64.b64encode(encrypted).decode("ascii")},
                                separators=(",", ":"), ensure_ascii=True).encode("ascii")
            if len(record) > _MAX_RECORD:
                raise ValueError()
            self._path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            if self._path.is_symlink() or self._path.parent.is_symlink():
                raise ValueError()
            # Tempfile is exclusive and in the same directory for atomic replace.
            fd, temporary = tempfile.mkstemp(prefix=".gateway-", dir=self._path.parent)
            with os.fdopen(fd, "wb") as f:
                f.write(record)
                f.flush()
                os.fsync(f.fileno())
            os.replace(temporary, self._path)
        except Exception:
            raise VaultError("Could not remember the gateway key securely. Use a session key instead.") from None
        finally:
            if temporary is not None:
                try:
                    Path(temporary).unlink(missing_ok=True)
                except OSError:
                    pass

    def status(self):
        """JSON-safe, authenticated metadata only. Works without persistence on other OSs."""
        result = {"available": self.available, "has_saved": False,
                  "base_url": None, "model": None}
        if not self.available:
            return result
        record = self._read()
        if record is not None:
            self._decrypt(record)  # Authenticate metadata before exposing even nonsecret fields.
            result.update(has_saved=True, base_url=record[0], model=record[1])
        return result

    def key_for(self, base):
        """Return key to backend only, or None for a different endpoint/no saved key."""
        endpoint = _endpoint(base)
        if not self.available:
            return None
        record = self._read()
        if record is None or record[0] != endpoint:
            return None
        return self._decrypt(record)

    def forget(self):
        """Remove saved encrypted credential, even if it cannot be decrypted."""
        if self._path is None or not self._path.is_absolute():
            return
        try:
            if self._path.parent.is_symlink():
                raise ValueError()
            self._path.unlink(missing_ok=True)
        except (OSError, ValueError):
            raise VaultError("Could not forget the saved gateway credential.") from None
