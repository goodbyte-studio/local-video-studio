# Remembering a gateway key on Windows

This server-side module does **not** read other apps' credentials or automatically save keys. An explicit Remember action can store one key per edition in the current user's Windows LocalAppData folder, outside source trees and projects. It requires Windows DPAPI; unavailable systems can use the application's existing session/environment key flow without storing plaintext.

* General: `GatewayVault("LocalVideoStudio")`
* Kids: `GatewayVault("LocalVideoStudioKids")`

## Backend integration contract

* `status()`: JSON-safe `available`, `has_saved`, `base_url`, `model`. The base URL is the fully normalized chat completions endpoint; it is accepted by the existing gateway URL normalizer. No key, raw encrypted record, or detailed system errors are returned.
* `remember(base, key, model=None)`: explicit save operation; replaces any prior credential for that edition atomically. Returns no credential. Confirm the endpoint/model before calling it, and never call based on a discovery result alone.
* `key_for(base)`: returns the key to the **server only**, or `None` for no match/unavailable vault. Use only on intentional, authorized connection/planning requests; never in discovery, browser responses, project files, export packages, or log statements. An explicitly provided request key can take precedence.
* `forget()`: removes the encrypted record even if decryption fails. Remove any session-held key from the UI as well.
* Methods can raise sanitized `VaultError`. For unreadable/unprotectable credentials, show a simple reconnect/forget action. Do not silently substitute a key belonging to another URL.

The exact normalized scheme, loopback host, port and API prefix bind the credential. A different service at a different host/port/prefix (including localhost versus 127.0.0.1) cannot retrieve a saved key. The protected payload also includes this binding and the optional model, and the metadata is authenticated before returning status. This is not server identity authentication; a malicious local process impersonating a previously trusted service at the very same endpoint is outside the guarantee. Continue to disallow redirects and remote gateway URLs.

The vault uses current-user DPAPI, with `CRYPTPROTECT_UI_FORBIDDEN` and no machine-scope flag, and releases native outputs via `LocalFree`. Files inherit the current user's LocalAppData security permissions. This protects stored credentials at rest; software executing under the same user can access DPAPI, and Python cannot guarantee erasure of every runtime copy. Retain normal localhost request authorization, avoid logging bodies, restrict request origins, and never expose a decrypt endpoint.

Official references:
* [CryptProtectData](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata)
* [CryptUnprotectData](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptunprotectdata)

Tests use an injectable fake protector for portable deterministic testing of storage, exact binding, edition separation, failure and clearing. **Real Windows DPAPI still needs a Windows test with a disposable non-production credential.**
