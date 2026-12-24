"""Small helpers for OpenAI-compatible *local* gateway responses.

No provider-dependent SDK, credentials, raw gateway error bodies or cloud fallback.
"""
import json
import re
import socket
from urllib.parse import urlsplit, urlunsplit
from urllib.error import HTTPError, URLError

class GatewayError(ValueError):
    """Safe, user-actionable gateway failure."""

class ResponseError(ValueError):
    """A completed response does not satisfy the requested JSON contract."""

def normalize_url(base,suffix):
    """Normalize a local OpenAI base or full endpoint. Never accept remote hosts."""
    if not isinstance(base,str):raise GatewayError("Enter a local gateway base URL.")
    value=base.strip()
    if not value or any(ord(c)<33 or ord(c)>126 for c in value) or any(c in value for c in "?#\\"):
        raise GatewayError("Enter a valid local gateway URL without credentials, query or fragment.")
    if "://" not in value:value="http://"+value
    try:
        u=urlsplit(value)
        if u.scheme not in ("http","https") or u.hostname not in ("localhost","127.0.0.1","::1") or u.username is not None or u.password is not None:
            raise GatewayError("Use a loopback gateway URL (localhost, 127.0.0.1 or [::1]).")
        if not re.fullmatch(r"(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?",u.netloc,re.I):
            raise ValueError()
        if u.port is not None and not 1<=u.port<=65535:raise ValueError()
        path=u.path.rstrip("/")
        if path and (not re.fullmatch(r"/[A-Za-z0-9._~/-]+",path) or "//" in path or any(x in (".","..") for x in path.split("/"))):
            raise ValueError()
        # A full endpoint defines its API prefix, even if there is no /v1.
        for endpoint in ("/chat/completions","/models"):
            if path.endswith(endpoint):
                path=path[:-len(endpoint)]
                break
        else:
            if not path:path="/v1"
        host="["+u.hostname+"]" if ":" in u.hostname else u.hostname
        if u.port is not None:host+=":"+str(u.port)
        return urlunsplit((u.scheme,host,path+suffix,"",""))
    except GatewayError:raise
    except ValueError:
        raise GatewayError("Enter a valid local gateway URL and port.") from None

def bearer_key(value,fallback=None):
    """A nonblank request key overrides the optional server-side environment key."""
    if value is not None and not isinstance(value,str):raise GatewayError("Enter a valid gateway API key.")
    token=(value or "").strip() or (fallback or "")
    if not isinstance(token,str) or len(token)>8192 or any(ord(c)<33 or ord(c)>126 for c in token):
        raise GatewayError("Enter a valid gateway API key without spaces or control characters.")
    return token or None

def guard_secret(value,token):
    """Reject an accidental credential echo before returning or saving gateway data."""
    if not token:return
    if isinstance(value,str):
        if token in value:raise GatewayError("Gateway returned or received a credential in content. Check its configuration; no content was retained.")
    elif isinstance(value,dict):
        for k,v in value.items():
            guard_secret(k,token);guard_secret(v,token)
    elif isinstance(value,list):
        for item in value:guard_secret(item,token)

def request(call,url,payload=None,token=None,timeout=120):
    guard_secret(url,token)
    guard_secret(payload,token)
    try:
        answer=call(url,payload,token,timeout=timeout)
    except HTTPError as ex:
        code=ex.code;ex.close()
        if code in (401,403):message="Gateway rejected authorization. Paste the API key in Story, or set VIDEO_LLM_KEY before starting Studio."
        elif code==404:message="Gateway endpoint or model was not found. Check the OpenAI base URL and exact model ID."
        elif code==429:message="Gateway is rate-limited or out of quota. Wait, or choose another model you have access to."
        elif code==400:message="Gateway rejected the request. Confirm the model supports chat completions and accepts the request format."
        elif code>=500:message="Gateway or upstream model is unavailable. Check the gateway logs and try again later."
        else:message=f"Gateway returned HTTP {code}. Check its local configuration."
        # Never display remote error bodies, URL credentials or full request payloads.
        raise GatewayError(message) from None
    except (socket.timeout,TimeoutError):
        raise GatewayError("Gateway timed out. Check the model is running, or try a smaller model.") from None
    except URLError as ex:
        if isinstance(ex.reason,(socket.timeout,TimeoutError)):
            raise GatewayError("Gateway timed out. Check the model is running, or try a smaller model.") from None
        raise GatewayError("Could not reach the local gateway. Start it and check its port and API base URL.") from None
    except (ValueError,UnicodeError):
        raise GatewayError("Gateway returned an invalid HTTP/JSON response or redirected. Check its API base URL.") from None
    except OSError:
        raise GatewayError("Could not communicate with the local gateway. Check that it is running.") from None
    guard_secret(answer,token)
    return answer

def reject_nonfinite(_):
    raise ValueError("nonfinite")

def parse_object(answer,role):
    try:
        choice=answer["choices"][0]
        if choice.get("finish_reason")=="length":raise ResponseError("response truncated")
        content=choice["message"]["content"]
        if not isinstance(content,str):raise ResponseError("expected text")
        content=content.strip()
        # Some chat-compatible gateways wrap valid JSON in one fenced block.
        match=re.fullmatch(r"(?:```|~~~)(?:json)?\s*(.*?)\s*(?:```|~~~)",content,re.S|re.I)
        if match:content=match.group(1)
        obj=json.loads(content,parse_constant=reject_nonfinite)
    except (KeyError,IndexError,TypeError,ValueError,AttributeError):
        raise ResponseError("not a complete JSON object") from None
    if not isinstance(obj,dict):raise ResponseError("expected a JSON object")
    if role=="storyboard":
        scenes=obj.get("scenes")
        if not isinstance(scenes,list) or not 1<=len(scenes)<=100 or any(not isinstance(s,dict) for s in scenes):
            raise ResponseError("expected 1–100 scene objects")
    if role=="cinematographer" and not isinstance(obj.get("shots"),list):
        raise ResponseError("expected shots list")
    if role=="connection" and obj.get("ok") is not True:
        raise ResponseError("expected connection confirmation")
    return obj

def model_ids(answer):
    try:rows=answer["data"]
    except (KeyError,TypeError):raise GatewayError("This gateway does not provide a compatible model list. Enter a model ID manually.") from None
    if not isinstance(rows,list):raise GatewayError("Gateway model list is not compatible. Enter a model ID manually.")
    ids=[]
    for row in rows[:1000]:
        if isinstance(row,dict) and isinstance(row.get("id"),str):
            model=row["id"].strip()
            if 0<len(model)<=256 and not any(ord(c)<32 or ord(c)==127 for c in model):ids.append(model)
    return sorted(set(ids),key=str.casefold)

# Fixed compatible local gateways only. No broad port scan and no credentials
# sent during discovery (even if an environment key is configured).
KNOWN_LOCAL_GATEWAYS=(
    ("Unified API","http://127.0.0.1:31415/v1"),
    ("Local gateway","http://127.0.0.1:4000/v1"),
    ("LM Studio","http://127.0.0.1:1234/v1"),
    ("Ollama","http://127.0.0.1:11434/v1"),
)
def detect_local(call,candidates=KNOWN_LOCAL_GATEWAYS):
    from concurrent.futures import ThreadPoolExecutor
    def probe(entry):
        name,url=entry
        result={"name":name,"url":url,"state":"unavailable"}
        try:
            models=model_ids(request(call,normalize_url(url,"/models"),token=None,timeout=2))
            result.update(state="reachable",model_count=len(models))
        except GatewayError as ex:
            reason=str(ex)
            if "authorization" in reason:result["state"]="needs-key"
            elif "not provide a compatible" in reason or "model list is not compatible" in reason or "not found" in reason:result["state"]="incompatible"
        return result
    with ThreadPoolExecutor(max_workers=4) as pool:
        return list(pool.map(probe,candidates))
