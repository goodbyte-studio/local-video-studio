"""Local authored-video workflow. User code is never executed by this layer."""
from __future__ import annotations
import json, math, re, shutil, subprocess, time, uuid
from pathlib import Path

import audio_edit
import captioning
import media_store

MAX_DURATION = 180
MAX_SOURCE = 100_000
MAX_TEXT = 30_000
FORMATS = {"source": None, "short": (720,1280), "wide": (1280,720), "square": (720,720),
           "short-hd": (1080,1920), "wide-hd": (1920,1080), "square-hd": (1080,1080)}
AUDIO_DEMUXERS = {".wav":"wav", ".mp3":"mp3", ".m4a":"mov", ".ogg":"ogg", ".flac":"flac"}
ID = re.compile(r"[a-f0-9]{32}")
STAMP = re.compile(r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})")
TIMING = re.compile(r"(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})")

def adapter():
    import remotion_adapter
    return remotion_adapter

def atomic_json(path, value):
    tmp=path.with_name(path.name+"."+uuid.uuid4().hex+".tmp")
    tmp.write_text(json.dumps(value,indent=2,ensure_ascii=False),encoding="utf-8")
    tmp.replace(path)

def text_field(obj,key,limit):
    val=obj.get(key,"")
    if not isinstance(val,str) or len(val)>limit or "\0" in val:
        raise ValueError(f"{key} must be plain text under {limit:,} characters")
    return val

def seconds(stamp):
    h,m,s,ms=map(int,STAMP.fullmatch(stamp).groups())
    if m>59 or s>59:raise ValueError("Invalid SRT clock")
    return h*3600+m*60+s+ms/1000

def parse_srt(raw):
    raw=raw.strip().replace("\r\n","\n").replace("\r","\n").lstrip("\ufeff")
    if not raw:return []
    blocks=re.split(r"\n\s*\n",raw)
    if len(blocks)>500:raise ValueError("Limit captions to 500 SRT cues")
    result=[];previous=0
    for i,block in enumerate(blocks,1):
        lines=block.splitlines()
        if lines and lines[0].strip().isdigit():lines=lines[1:]
        match=TIMING.fullmatch(lines[0].strip()) if lines else None
        phrase=" ".join(x.strip() for x in lines[1:]).strip()
        if not match or not phrase or len(phrase)>160 or any(ord(c)<32 for c in phrase) or "<" in phrase or ">" in phrase:
            raise ValueError(f"SRT cue {i}: use plain text and valid timestamps, at most 160 characters")
        start,end=map(seconds,match.groups())
        if start<previous-.001 or end-start<.1 or end>MAX_DURATION:
            raise ValueError(f"SRT cue {i}: times must be ordered, non-overlapping, 0.1–180 seconds")
        result.append((start,end,phrase));previous=end
    return result

def srt_stamp(value):
    ms=max(0,round(value*1000));return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"

def write_srt(path, spans):
    path.write_text("\n".join(f"{i}\n{srt_stamp(a)} --> {srt_stamp(b)}\n{t}\n" for i,(a,b,t) in enumerate(spans,1)),encoding="utf-8")

def render_options(obj):
    kind=obj.get("source_kind","compatible")
    if kind=="compatible":return {}
    if kind!="remotion":raise ValueError("Unsupported composition format")
    if obj.get("trusted_code") is not True:
        raise ValueError("Confirm that you wrote or reviewed this trusted Remotion code before checking or rendering")
    width,height=obj.get("width"),obj.get("height")
    fps,duration=obj.get("fps"),obj.get("duration_seconds")
    if (width,height) not in {(720,1280),(1280,720),(720,720),(1080,1920),(1920,1080),(1080,1080)}:
        raise ValueError("Choose a supported authored composition canvas")
    if type(fps) is not int or fps not in (24,25,30,60):
        raise ValueError("Choose a supported frame rate")
    if isinstance(duration,bool) or not isinstance(duration,(int,float)) or not math.isfinite(duration) or not 1<=duration<=120:
        raise ValueError("Enter an authored composition duration of 1–120 seconds; high resolution/frame rates have a lower render budget")
    if abs(round(duration*fps)-duration*fps)>1e-5:
        raise ValueError("Composition duration must correspond to a whole frame")
    return {"renderer":"remotion","trusted_code":True,"width":width,"height":height,"fps":fps,"duration_seconds":duration}

def clean(obj, *, for_render=False):
    if not isinstance(obj,dict):raise ValueError("Invalid project")
    mode=obj.get("mode","normal")
    if mode not in ("normal","kids"):raise ValueError("Choose Normal or Kids mode")
    fmt=obj.get("format","source")
    if fmt not in FORMATS:raise ValueError("Choose a supported output format")
    title=text_field(obj,"title",200).strip() or "Untitled video"
    source=text_field(obj,"source",MAX_SOURCE).strip()
    transcript=text_field(obj,"transcript",MAX_TEXT).strip()
    srt=text_field(obj,"srt",MAX_TEXT).strip()
    rights=text_field(obj,"rights",2000).strip()
    # Validation is the adapter's structural parser, never an eval or compiler.
    options=render_options(obj)
    metadata=adapter().validate_source(source,options)
    spans=parse_srt(srt)
    audio=obj.get("audio")
    audio_edit.require_permission([{"voice":audio}],None,obj.get("authorized"),rights)
    reviewed=obj.get("adult_review") is True
    if mode=="kids" and for_render and not reviewed:
        raise ValueError("Adult creators must review the Kids content and media rights before rendering")
    return {"title":title,"source":source,"transcript":transcript,"srt":srt,"mode":mode,"format":fmt,
            "burn":obj.get("burn") is not False,"rights":rights,
            "authorized":obj.get("authorized") is True,"adult_review":reviewed,
            "source_kind":obj.get("source_kind","compatible"),
            "trusted_code":obj.get("trusted_code") is True,
            **{k:v for k,v in options.items() if k in ("width","height","fps","duration_seconds")}},metadata,spans

def root_for(projects):
    root=projects/"authored"
    if root.is_symlink():raise ValueError("Invalid authored project directory")
    root.mkdir(exist_ok=True);return root

def project_path(projects,pid):
    if not isinstance(pid,str) or not ID.fullmatch(pid):raise ValueError("Invalid project ID")
    folder=root_for(projects)/pid
    if folder.is_symlink():raise ValueError("Invalid project directory")
    return folder

def save(projects,obj, *, for_render=False):
    spec,metadata,spans=clean(obj,for_render=for_render)
    pid=obj.get("id") or uuid.uuid4().hex
    folder=project_path(projects,pid)
    if obj.get("id") and not (folder/"project.json").is_file():raise ValueError("Unknown authored project")
    manifest,blobs=media_store.prepare(folder,[{"voice":obj.get("audio")}],None,1)
    folder.mkdir(exist_ok=True)
    for name in ("research","plot","storyboarding","final-production","trials","tests","references","assets"):
        child=folder/name
        if child.is_symlink():raise ValueError("Invalid authored project subdirectory")
        child.mkdir(exist_ok=True)
    voice=manifest["assets"][0].get("voice")
    media_store.write(folder,manifest,blobs)
    # Store a single authoritative snapshot; source and SRT are plain text.
    record=dict(spec,id=pid,updated=time.time(),audio=voice,pipeline="authored")
    atomic_json(folder/"project.json",record)
    return record,metadata,spans

def load(projects,pid):
    root=project_path(projects,pid); path=root/"project.json"
    if path.is_symlink() or not path.is_file():raise ValueError("Authored project not found")
    data=json.loads(path.read_text(encoding="utf-8"))
    if data.get("id")!=pid or data.get("pipeline")!="authored":raise ValueError("Invalid authored project")
    data["last_render"]=latest_render(root)
    return data

def latest_render(project):
    productions=project/"final-production"
    if productions.is_symlink() or not productions.is_dir():return None
    completed=[]
    for child in productions.iterdir():
        if child.is_symlink() or not child.is_dir() or not ID.fullmatch(child.name):continue
        try:
            files=[child/name for name in ("video.mp4","captions.srt","audio-rights.json","authored.json")]
            if any(x.is_symlink() or not x.is_file() for x in files):continue
            review=json.loads((child/"audio-rights.json").read_text(encoding="utf-8"))
            if not isinstance(review,dict):continue
            prefix=f"/authored/output/{project.name}/{child.name}/"
            completed.append((child.stat().st_mtime,{"video":prefix+"video.mp4","captions":prefix+"captions.srt",
                        "audio_rights":prefix+"audio-rights.json","source":prefix+"authored.json","review":review}))
        except (ValueError,OSError):continue
    return max(completed,key=lambda x:x[0])[1] if completed else None

def list_projects(projects):
    out=[]
    for path in root_for(projects).glob("*/project.json"):
        if path.is_symlink() or path.parent.is_symlink():continue
        try:
            data=load(projects,path.parent.name)
            out.append({k:data[k] for k in ("id","title","mode","updated")})
        except (ValueError,OSError,KeyError):continue
    return sorted(out,key=lambda x:x["updated"],reverse=True)

def snapshot_audio(projects,record,folder):
    ref=record.get("audio")
    if not ref:return None
    path,_=media_store.resolve(project_path(projects,record["id"]),ref,audio_edit.AUDIO_EXTENSIONS)
    dest=folder/("recording"+path.suffix)
    shutil.copyfile(path,dest)
    return dest

def checked(args, *, cwd=None, timeout=300):
    try:
        return subprocess.run(args,cwd=cwd,check=True,capture_output=True,text=True,timeout=timeout)
    except FileNotFoundError:raise ValueError("Install FFmpeg and FFprobe") from None
    except subprocess.TimeoutExpired:raise ValueError("Render exceeded the local time limit") from None
    except subprocess.CalledProcessError:raise ValueError("FFmpeg could not decode or encode the supplied media") from None

def probe(path, audio=False):
    args=["ffprobe","-v","error","-protocol_whitelist","file,pipe"]
    if audio:args+=["-f",AUDIO_DEMUXERS[path.suffix.lower()]]
    args+=["-show_entries","format=duration:stream=codec_type,width,height,duration,codec_name,pix_fmt","-of","json",str(path)]
    data=json.loads(checked(args,timeout=30).stdout)
    stream=next((s for s in data.get("streams",[]) if s.get("codec_type")==("audio" if audio else "video")),None)
    if stream is None:raise ValueError("Recording has no playable audio" if audio else "Renderer produced no playable video")
    duration=stream.get("duration") or data.get("format",{}).get("duration")
    try:duration=float(duration)
    except (TypeError,ValueError):raise ValueError("Media duration could not be measured") from None
    if not math.isfinite(duration) or not 0<duration<=MAX_DURATION+.1:raise ValueError("Media must be between zero and three minutes")
    return duration,stream

def finish(record,folder,recording,spans,progress):
    """Render visuals first, then attach authorized audio and captions without changing authored motion."""
    progress("Rendering authored visuals")
    result=adapter().render_authored_project(record["source"],render_options(record),folder,
                                             progress=lambda done,total: progress(f"Rendering authored visuals · {done}/{total} frames"))
    source=Path(result["output_path"]).resolve()
    if not source.is_file() or not source.is_relative_to(folder.resolve()) or source.suffix.lower()!=".mp4":
        raise ValueError("Renderer did not produce a safe local MP4")
    visual_seconds,stream=probe(source)
    audio_seconds=probe(recording,audio=True)[0] if recording else 0
    # Keep audio timestamps as recorded; extend final image for a longer recording
    # or explicit captions, never silently warp authored animation/voice.
    end=max(visual_seconds,audio_seconds,spans[-1][1] if spans else 0)
    if end>MAX_DURATION+.1:raise ValueError("Final runtime exceeds three minutes")
    if spans:timing="creator-supplied SRT"
    elif record["transcript"]:
        spans=captioning.estimated_spans(record["transcript"],audio_seconds or visual_seconds,
                                        30 if record["mode"]=="kids" else 38)
        timing="estimated from recording duration" if recording else "estimated visual timing (silent)"
    else:timing="no captions"
    write_srt(folder/"captions.srt",spans)
    target=FORMATS[record["format"]] or (stream["width"],stream["height"])
    w,h=target
    if w%2 or h%2 or not (200<=w<=1920 and 200<=h<=1920):raise ValueError("Choose a supported even-sized output format")
    filters=[f"scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2",
             f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black","setsar=1"]
    if end>visual_seconds+.015:filters.append(f"tpad=stop_mode=clone:stop_duration={end-visual_seconds:.4f}")
    if record["burn"] and spans:
        # The SRT was parsed and re-emitted as safe plain text, and is read
        # from a fixed workspace filename, never an uploaded path.
        size=11 if h>w else 16
        filters.append(f"subtitles=captions.srt:force_style='FontName=DejaVu Sans,FontSize={size},Outline=1,Shadow=0,BorderStyle=3,OutlineColour=&H80202020,MarginV=18'")
    filters.append("format=yuv420p")
    progress("Formatting video and synchronizing recording/captions")
    args=["ffmpeg","-y","-v","error","-protocol_whitelist","file,pipe","-i",str(source)]
    if recording:args+=["-protocol_whitelist","file,pipe","-f",AUDIO_DEMUXERS[recording.suffix.lower()],"-i",str(recording)]
    args+=["-map","0:v:0","-vf",",".join(filters),"-t",f"{end:.4f}","-c:v","libx264","-preset","veryfast","-crf","22","-pix_fmt","yuv420p","-profile:v","baseline","-threads","2","-movflags","+faststart"]
    if recording:args+=["-map","1:a:0","-af","apad","-c:a","aac","-ar","48000","-ac","2"]
    else:args+=["-an"]
    final=folder/"video.mp4"
    checked(args+[str(final)],cwd=folder)
    progress("Verifying encoded MP4")
    final_duration,final_stream=probe(final)
    if final_stream.get("codec_name")!="h264" or final_stream.get("pix_fmt")!="yuv420p" or (final_stream.get("width"),final_stream.get("height"))!=(w,h):
        raise ValueError("Final video failed compatibility verification")
    checked(["ffmpeg","-v","error","-i",str(final),"-f","null","-"],timeout=300)
    review={"mode":record["mode"],"audience":"made-for-kids" if record["mode"]=="kids" else "review-required",
            "adult_review":record["adult_review"],"creator_attested":record["authorized"],"rights_notes":record["rights"],
            "recording":record.get("audio"),"visual_seconds":round(visual_seconds,3),"audio_seconds":round(audio_seconds,3),
            "final_seconds":round(final_duration,3),"caption_timing":timing,
            "caption_burned":bool(record["burn"] and spans),"final_frame_hold_seconds":round(max(0,end-visual_seconds),3),
            "renderer":result.get("renderer","compatible visual renderer"),"width":w,"height":h,
            "notice":"Review visuals, caption timing and media rights before sharing. No upload or generated audio."}
    atomic_json(folder/"audio-rights.json",review)
    atomic_json(folder/"authored.json",{k:v for k,v in record.items() if k!="audio"})
    return review

def render_job(job,record,folder,project,recording,spans,jobs):
    try:
        def progress(status):
            value=str(status)[:160]
            entry=jobs[job]
            entry["status"]=value
            if not entry.get("log") or entry["log"][-1]!=value:
                entry["log"]=(entry.get("log",[])+[value])[-25:]
        review=finish(record,folder,recording,spans,progress)
        progress("Saving final production")
        export=project/"final-production"/job
        if export.parent.is_symlink():raise ValueError("Invalid export directory")
        export.mkdir()
        for file in ("video.mp4","captions.srt","audio-rights.json","authored.json"):
            shutil.copyfile(folder/file,export/file)
        atomic_json(project/"trials"/(job+".json"),{"job":job,**review})
        prefix=f"/authored/output/{record['id']}/{job}/"
        jobs[job].update(status="complete",video=prefix+"video.mp4",captions=prefix+"captions.srt",
                         audio_rights=prefix+"audio-rights.json",source=prefix+"authored.json",
                         review=review,project_id=record["id"])
    except Exception as ex:
        jobs[job].update(status="error",error=str(ex)[:300])
