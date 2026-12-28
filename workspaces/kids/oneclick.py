"""Explicit production contract for a one-click local review draft."""
import math, re, shutil
from pathlib import Path
import audio_edit, gateway, media_store, speech_setup

def check(data,studio):
    spec=data.get("one_click")
    if data.get("adult_review") is not True:raise ValueError("Confirm you are an adult creator and will review the draft.")
    if not isinstance(spec,dict):raise ValueError("Choose the one-click production requirements.")
    if not isinstance(data.get("topic"),str) or not data["topic"].strip():raise ValueError("Enter a video topic.")
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):raise ValueError("Install FFmpeg and FFprobe.")
    studio.gateway_url(data,"/models");studio.gateway_model(data);token=studio.gateway_key(data)
    for field in ("topic","sources","query","audio_rights","speech","bed"):
        gateway.guard_secret(data.get(field),token)
    if data.get("auto_research") is True:
        studio.local_url(data.get("search_url",""),"/search")
    elif spec.get("require_research") is True and not str(data.get("sources","")).strip():
        raise ValueError("Enable automatic research or paste source notes. For fiction, turn off the research requirement.")
    speech=data.get("speech")
    if spec.get("require_voice") is True and not speech:raise ValueError("Configure a narration service in Production, or explicitly allow a silent draft.")
    if speech:
        if not isinstance(speech,dict) or not all(isinstance(speech.get(k),str) and speech[k].strip() for k in ("url","model","voice")):raise ValueError("Enter the local speech URL, model and voice.")
        if speech_setup.builtin_url() and speech["url"].rstrip("/")==speech_setup.builtin_url() and speech_setup.status(studio.json_request)["state"]!="ready":raise ValueError("The built-in narrator is not ready. Wait for launch or choose another configured local endpoint.")
        studio.local_url(speech["url"],"/audio/speech_timed" if speech.get("timed") is True else "/audio/speech")
    soundtrack=spec.get("soundtrack","none")
    if soundtrack not in ("none","existing","generated"):raise ValueError("Choose a soundtrack mode.")
    if soundtrack=="generated":raise ValueError("Original soundtrack generation is not connected. Add the Sound plugin for generated music and effects, or explicitly choose an existing authorized track or narration only.")
    if soundtrack=="existing":
        bed=data.get("bed")
        if not bed:raise ValueError("Choose an existing authorized background track in Production.")
        media_store.require_permission([],bed,data.get("audio_authorized"),data.get("audio_rights"))
        if "saved_id" in bed:
            media_store.resolve(studio.media_project(data.get("bed_project_id")),bed,audio_edit.AUDIO_EXTENSIONS)
        else:media_store.decode(bed,audio_edit.AUDIO_EXTENSIONS)
    elif data.get("bed"):raise ValueError("Set soundtrack to existing to use a selected background track.")
    return {"ready":True,"research":"automatic" if data.get("auto_research") is True else "supplied notes" if data.get("sources") else "not required",
            "narration":"configured" if speech else "silent draft explicitly allowed","soundtrack":soundtrack,
            "review":"local package only, never uploaded","note":"Settings validated; service availability and output quality are checked during production."}

def check_render(folder,story,spec):
    import json
    manifest=json.loads((folder/"audio-rights.json").read_text(encoding="utf-8"))
    timing=manifest.get("caption_timing",[])
    if len(timing)!=len(story["scenes"]):raise ValueError("Incomplete caption timeline; review draft before retrying.")
    if spec.get("require_voice") is True:
        if not all(str(s.get("narration","")).strip() for s in story["scenes"]):raise ValueError("Every scene needs narration in full narration mode.")
        for i,t in enumerate(timing):
            if not isinstance(t.get("voice_seconds"),(int,float)) or not math.isfinite(t["voice_seconds"]) or not 0<t["voice_seconds"]<=t["scene_seconds"]+.02:raise ValueError("Missing or invalid narration timeline; review draft before retrying.")
        if not (folder/"captions.srt").read_text(encoding="utf-8").strip():raise ValueError("Narration captions are missing.")
    if spec.get("soundtrack")=="existing" and not any(t.get("role")=="background" for t in manifest.get("tracks",[])):raise ValueError("Requested authorized background did not reach final render.")
