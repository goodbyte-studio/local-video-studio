"""Launcher-managed speech readiness and scope-limited session authorization."""
import json, os
from pathlib import Path
import gateway

def builtin_url():
    url=os.environ.get("VIDEO_BUILTIN_SPEECH_URL","").rstrip("/")
    return gateway.normalize_url(url,"/models").removesuffix("/models") if url else ""

def speech_token(config):
    # Exact canonical base only, never forward the private launcher key to an operator endpoint.
    base=builtin_url()
    if base and str(config.get("url","")).rstrip("/")==base:
        return os.environ.get("VIDEO_BUILTIN_SPEECH_KEY") or None
    return os.environ.get("VIDEO_SPEECH_KEY") or None

def status(call,default_voice="am_fenrir"):
    try:base=builtin_url()
    except ValueError:base=""
    if not base:return {"state":"manual","message":"Built-in voice is not configured. Set up a local speech endpoint or run the launcher."}
    try:
        p=Path(os.environ["VIDEO_BUILTIN_SPEECH_STATUS"])
        state=json.loads(p.read_text(encoding="utf-8"))["state"] if p.stat().st_size<=8192 else "error"
    except (KeyError,OSError,ValueError,TypeError):state="preparing"
    result={"state":state if state in ("ready","preparing","error") else "error","url":base}
    if result["state"]=="ready":
        try:
            token=speech_token({"url":base})
            answer=gateway.request(call,base+"/models",token=token,timeout=3)
            models=gateway.model_ids(answer)
            voices=[x for x in answer.get("voices",[]) if isinstance(x,str) and x.startswith(("am_","af_")) and len(x)<=100]
            if not models or not voices:raise ValueError()
            result.update(models=models,voices=voices,default_voice=default_voice if default_voice in voices else voices[0],message="Local narration ready. Select a voice.")
        except (ValueError,TypeError):
            result.update(state="error",message="Built-in voice did not respond with a usable catalogue. Restart the launcher or choose a manual local endpoint.")
    elif result["state"]=="preparing":result["message"]="Built-in voice is preparing. Wait for the launcher to finish setup."
    else:result["message"]="Built-in voice setup failed. Check the launcher status and connection or choose a manual local endpoint."
    return result
