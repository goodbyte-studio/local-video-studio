"""Small helpers for OpenAI-compatible *local* gateway responses.

No provider-dependent SDK, credentials, raw gateway error bodies or cloud fallback.
"""
import json
import re
import socket
from urllib.error import HTTPError, URLError

class GatewayError(ValueError):
    """Safe, user-actionable gateway failure."""

class ResponseError(ValueError):
    """A completed response does not satisfy the requested JSON contract."""

def request(call,url,payload=None,token=None,timeout=120):
    try:
        return call(url,payload,token,timeout=timeout)
    except HTTPError as ex:
        code=ex.code;ex.close()
        if code in (401,403):message="Gateway rejected authorization. Check VIDEO_LLM_KEY locally and restart Studio."
        elif code==404:message="Gateway endpoint or model was not found. Check the API base URL (usually ending in /v1) and model ID."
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
