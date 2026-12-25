"""Loopback-only research, storyboard and media assembly studio."""
import sys, base64, io, hashlib, json, os, re, shutil, subprocess, textwrap, threading, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
from PIL import Image, ImageDraw, ImageFont, ImageOps
import illustration
import gateway
from gateway_vault import GatewayVault, VaultError
import motion
import trends
import world
import audio_edit
import authored
import music_sync
import media_store
import publishing
import oneclick
import speech_setup
from captioning import estimated_spans, validate_manual, scene_spans, kinetic_ass, kinetic_events, validate_word_cues, word_phrase_spans, model_word_events
import tempfile

ROOT = Path(__file__).resolve().parent
WORK = ROOT / "workspace"
WORK.mkdir(exist_ok=True)
PROJECTS=WORK/"projects"
PROJECTS.mkdir(exist_ok=True)
CACHE=WORK/"research-cache"
CACHE.mkdir(exist_ok=True)
PROJECT_DIRS=("research","plot","storyboarding","final-production","trials","tests","references","assets")
FORMATS = {"short": (720,1280), "wide": (1280,720), "square": (720,720)}
JOBS = {}
MAX_BODY = 80 * 1024 * 1024
GATEWAY_VAULT = GatewayVault("LocalVideoStudio")

class NoRedirect(HTTPRedirectHandler):
    def http_error_302(self,req,fp,code,msg,headers):
        fp.close()
        raise ValueError("Local service redirected; use its final local URL")
    http_error_301=http_error_303=http_error_307=http_error_308=http_error_302

def local_url(base, suffix):
    u = urlsplit(base)
    if u.scheme not in ("http","https") or u.hostname not in ("localhost","127.0.0.1","::1") or u.username or u.password or u.query or u.fragment:
        raise ValueError("Use a loopback service URL, e.g. http://127.0.0.1:4000/v1")
    return base.rstrip("/") + suffix

def json_request(url, payload=None, token=None, timeout=120):
    headers={"Accept":"application/json"}
    if payload is not None: headers["Content-Type"]="application/json"
    if token: headers["Authorization"]="Bearer " + token
    with build_opener(ProxyHandler({}),NoRedirect()).open(Request(url, data=None if payload is None else json.dumps(payload).encode(), headers=headers), timeout=timeout) as res:
        raw=res.read(8*1024*1024+1)
        if len(raw)>8*1024*1024:raise ValueError("Local service response too large")
        return json.loads(raw)

def research(data):
    query = str(data.get("query","")).strip()[:300]
    if not query: raise ValueError("Enter a research topic")
    endpoint = local_url(data.get("search_url","http://127.0.0.1:8080"), "/search")
    key=hashlib.sha256((endpoint+"\n"+query.casefold()).encode()).hexdigest()
    cache=CACHE/(key+".json")
    if not data.get("refresh") and cache.is_file() and time.time()-cache.stat().st_mtime < 12*3600:
        return json.loads(cache.read_text(encoding="utf-8"))
    results = json_request(endpoint + "?" + urlencode({"q":query,"format":"json","time_range":"month"}))
    output = [{"title":str(x.get("title",""))[:200],"url":str(x.get("url",""))[:600],"snippet":str(x.get("content",""))[:1000],"published":str(x.get("publishedDate",""))[:80]} for x in results.get("results",[])[:12] if str(x.get("url","")).startswith(("https://","http://"))]
    cache.write_text(json.dumps(output,ensure_ascii=False),encoding="utf-8")
    return output

def project_path(pid):
    if not isinstance(pid,str) or not re.fullmatch(r"[a-f0-9]{32}",pid): raise ValueError("Invalid project ID")
    return PROJECTS/pid

def atomic_json(path,value):
    temp=path.with_name(path.name+"."+uuid.uuid4().hex+".tmp")
    temp.write_text(json.dumps(value,indent=2,ensure_ascii=False),encoding="utf-8")
    temp.replace(path)

def save_project(data):
    pid=data.get("id") or uuid.uuid4().hex
    folder=project_path(pid)
    if folder.exists() and not (folder/"project.json").is_file(): raise ValueError("Project folder is unavailable")
    if not folder.exists() and data.get("id"): raise ValueError("Unknown project")
    story=validate(data["story"])
    media,blobs=None,{}
    if "assets" in data or "bed" in data:
        assets=data.get("assets",[]);bed=data.get("bed")
        audio_edit.require_permission(assets,bed,data.get("audio_authorized"),story.get("audio_rights",""))
        media,blobs=media_store.prepare(folder,assets,bed,len(story["scenes"]))
    folder.mkdir(exist_ok=True)
    for name in PROJECT_DIRS: (folder/name).mkdir(exist_ok=True)
    if media is not None:media_store.write(folder,media,blobs)
    title=str(story.get("title","")).strip()[:200] or "Untitled project"
    notes=str(data.get("sources",""))[:250000]
    premise=str(data.get("topic",""))[:30000]
    atomic_json(folder/"research"/"notes.json",{"query":str(data.get("query",""))[:300],"notes":notes})
    atomic_json(folder/"plot"/"script.json",{"premise":premise,"title":title,"narration":[x["narration"] for x in story["scenes"]]})
    atomic_json(folder/"storyboarding"/"storyboard.json",story)
    if story.get("production"):atomic_json(folder/"plot"/"production-notes.json",story["production"])
    atomic_json(folder/"references"/"audio-rights.json",{"notes":story.get("audio_rights","")})
    atomic_json(folder/"references"/"sources.json",{"urls":list(dict.fromkeys(s["citation"] for s in story["scenes"] if s["citation"].startswith(("http://","https://"))))})
    atomic_json(folder/"project.json",{"id":pid,"title":title,"updated":time.time()})
    return {"id":pid,"title":title,"media":media_store.read(folder)}

def load_project(pid):
    folder=project_path(pid)
    meta=json.loads((folder/"project.json").read_text(encoding="utf-8"))
    notes=json.loads((folder/"research"/"notes.json").read_text(encoding="utf-8"))
    plot=json.loads((folder/"plot"/"script.json").read_text(encoding="utf-8"))
    story=json.loads((folder/"storyboarding"/"storyboard.json").read_text(encoding="utf-8"))
    return {"id":pid,"story":story,"sources":notes["notes"],"query":notes["query"],"topic":plot["premise"],"media":media_store.read(folder)}

def list_projects():
    out=[]
    for path in PROJECTS.glob("*/project.json"):
        try: out.append(json.loads(path.read_text(encoding="utf-8")))
        except (ValueError,OSError): continue
    return sorted(out,key=lambda x:x.get("updated",0),reverse=True)

def gateway_url(data,suffix):
    return gateway.normalize_url(data.get("gateway","http://127.0.0.1:4000/v1"),suffix)

def gateway_key(data):
    explicit=gateway.bearer_key(data.get("gateway_key"))
    if explicit:return explicit
    if "gateway" in data:
        saved=GATEWAY_VAULT.key_for(data["gateway"])
        if saved:return saved
    return gateway.bearer_key(None,os.environ.get("VIDEO_LLM_KEY"))

def gateway_model(data):
    model=data.get("model","")
    if not isinstance(model,str) or not 1<=len(model.strip())<=256 or any(ord(c)<32 or ord(c)==127 for c in model):
        raise ValueError("Enter an available gateway model ID")
    return model.strip()

def discover_models(data):
    answer=gateway.request(json_request,gateway_url(data,"/models"),None,gateway_key(data),timeout=15)
    models=gateway.model_ids(answer)
    return {"models":models,"selected_available":str(data.get("model","")).strip() in models}

def check_model(data):
    model=gateway_model(data)
    payload={"model":model,"messages":[{"role":"user","content":"Return exactly one JSON object: {\"ok\":true}. No other text."}],"temperature":0,"max_tokens":32}
    answer=gateway.request(json_request,gateway_url(data,"/chat/completions"),payload,gateway_key(data),timeout=30)
    try:gateway.parse_object(answer,"connection")
    except gateway.ResponseError:raise gateway.GatewayError("The model responded, but did not return the required JSON. Choose a chat model with reliable structured output.") from None
    return {"ok":True,"model":model}

def llm_json(data,role,context):
    instructions=(ROOT/"prompts"/(role+".md")).read_text(encoding="utf-8")
    payload={"model":gateway_model(data),"messages":[{"role":"system","content":instructions},{"role":"user","content":json.dumps(context,ensure_ascii=False)}],"temperature":0.6}
    root=gateway_url(data,"/chat/completions")
    token=gateway_key(data)
    for attempt in range(2):
        answer=gateway.request(json_request,root,payload,token)
        try:
            obj=gateway.parse_object(answer,role)
            gateway.guard_secret(obj,token)
            return obj
        except gateway.ResponseError:
            if attempt:raise gateway.GatewayError(f"{role.title()} returned invalid or incomplete JSON twice. Try a model with stronger structured output or a shorter brief.") from None
            # One bounded retry. Reuse original instructions, not the untrusted malformed response.
            payload={**payload,"temperature":0,"messages":payload["messages"]+[{"role":"user","content":"Return the complete required JSON object only. No markdown, commentary, missing fields or truncated arrays."}]}

def crew_plan(data,update=lambda status:None):
    update("Director: planning the story")
    brief=llm_json(data,"director",{"topic":str(data.get("topic",""))[:30000],"format":data.get("format"),"duration":data.get("duration"),"preferred_visual_style":data.get("visual_style","editorial"),"evidence":str(data.get("sources",""))[:18000]})
    update("Writer: drafting the storyboard")
    story=plan(dict(data,director_brief=brief))
    update("Cinematographer: designing A-roll and B-roll")
    shots=llm_json(data,"cinematographer",{"storyboard":story})
    allowed={"shot_type","presenter","motion","host_enter","host_exit","visual_style","objects","layout","prop","world"}
    if "artwork" in shots:
        # Retain writer assets; new cinematography definitions may be added but not silently replace them.
        additions=world.validate_artwork(shots["artwork"])
        existing=story.get("artwork",{})
        for name,value in additions.items():
            if name in existing and existing[name]!=value:raise ValueError("Cinematographer changed shared artwork: "+name)
        story["artwork"]={**existing,**additions}
    for item in shots.get("shots",[]):
        if isinstance(item,dict) and isinstance(item.get("index"),int) and 0<=item["index"]<len(story["scenes"]):
            scene=story["scenes"][item["index"]]
            updates={k:v for k,v in item.items() if k in allowed}
            previous=scene.get("world") or {}
            if isinstance(updates.get("world"),dict) and previous.get("finish") and "finish" not in updates["world"]:
                updates["world"]={**updates["world"],"finish":previous["finish"]}
            scene.update(updates)
            if data.get("visual_style")=="cinematic":scene["visual_style"]="cinematic"
    story=validate(story)
    update("Editor: reviewing pacing and evidence")
    review=llm_json(data,"editor",{"storyboard":story,"evidence":str(data.get("sources",""))[:18000]})
    story["production"]={"director":brief,"cinematography":shots,"editor_review":review}
    return story

def discover_pitches(data):
    """Turn already-selected evidence into editable angles; never fetch or invent URLs."""
    evidence=str(data.get("sources",""))[:18000]
    urls=[]
    for raw in re.findall(r"https?://[^\s<>\"']+",evidence):
        url=raw.rstrip(".,;:!?)]}")
        parsed=urlsplit(url)
        if parsed.scheme in ("http","https") and parsed.hostname and not parsed.username and not parsed.password and url not in urls:
            urls.append(url)
    if not urls:raise ValueError("Search or paste evidence with source URLs before finding story angles")
    obj=llm_json(data,"pitches",{"niche":str(data.get("topic",""))[:500],"evidence":evidence,"source_urls":urls[:40]})
    out=[]
    for raw in obj.get("pitches",[])[:5] if isinstance(obj.get("pitches"),list) else []:
        if not isinstance(raw,dict):continue
        links=raw.get("source_urls")
        links=list(dict.fromkeys(x for x in links if isinstance(x,str) and x in urls[:40]))[:5] if isinstance(links,list) else []
        fields={k:str(raw.get(k,"")).strip()[:min(1000,150 if k=="title" else 500)] for k in ("title","hook","angle","visual_payoff","why_now","verify")}
        if all(fields[k] for k in ("title","hook","visual_payoff")) and links:
            out.append({**fields,"source_urls":links})
    if not out:raise ValueError("The model returned no usable, source-linked angles. Add stronger evidence or try another model.")
    return {"pitches":out,"notice":"Editorial suggestions based on selected evidence, not guaranteed trends. Verify claims before production."}

def plan(data):
    topic = str(data.get("topic","")).strip()[:30000]
    if not topic: raise ValueError("Enter a topic")
    fmt = data.get("format","short")
    target = min(600,max(10,int(data.get("duration",45))))
    if fmt not in FORMATS: raise ValueError("Invalid format")
    sources = str(data.get("sources",""))[:18000]
    obj=llm_json(data,"storyboard",{"topic":topic,"format":fmt,"target_seconds":target,"evidence":sources,"preferred_visual_style":data.get("visual_style","editorial"),"director_brief":data.get("director_brief",{})})
    obj["format"]=fmt
    obj["bookends"]=data.get("bookends") is not False
    obj["caption_style"]=data.get("caption_style","standard")
    for scene in obj.get("scenes",[]):
        if isinstance(scene,dict):
            if data.get("visual_style")=="cinematic":scene["visual_style"]="cinematic"
            else:scene.setdefault("visual_style",data.get("visual_style","editorial"))
    return validate(obj)

def validate(obj):
    if not isinstance(obj,dict) or not isinstance(obj.get("scenes"),list) or not 1<=len(obj["scenes"])<=100:
        raise ValueError("Storyboard must contain 1–100 scenes")
    if obj.get("format","short") not in FORMATS: raise ValueError("Invalid format")
    obj["format"]=obj.get("format","short")
    obj["bookends"]=obj.get("bookends") is not False
    obj["caption_style"]=obj.get("caption_style") if obj.get("caption_style") in ("standard","kinetic") else "standard"
    obj["audio_rights"]=str(obj.get("audio_rights") or "")[:4000]
    obj["bed_gain"]=motion.number(obj.get("bed_gain"),.12,0,.35)
    obj["bed_duck"]=obj.get("bed_duck") is not False
    obj["bed_loop"]=obj.get("bed_loop") is not False
    obj["artwork"]=world.validate_artwork(obj.get("artwork"))
    count=len(obj["scenes"])
    for i,scene in enumerate(obj["scenes"]):
        if not isinstance(scene,dict): raise ValueError("Invalid scene")
        scene["duration"]=min(60,max(2,float(scene.get("duration",5))))
        role=scene.get("arc_role","auto")
        fallback="complete" if count==1 else "hook" if i==0 else "closing" if i==count-1 else "payoff" if i==count-2 and count>=4 else "build"
        scene["arc_role"]=role if role in ("hook","build","payoff","closing","complete") else fallback
        scene["effect_at"]=motion.number(scene.get("effect_at"),0,0,scene["duration"])
        scene["effect_volume"]=motion.number(scene.get("effect_volume"),.25,0,.65)
        scene["captions"]=validate_manual(scene.get("captions"))
        scene["motion"]=scene.get("motion") if scene.get("motion") in motion.CAMERAS else "push"
        scene["layout"]=scene.get("layout") if scene.get("layout") in ("illustrated","card","world") else "illustrated"
        scene["prop"]=scene.get("prop") if scene.get("prop") in illustration.PROPS else "auto"
        scene["presenter"]=scene.get("presenter") is not False
        scene["shot_type"]=scene.get("shot_type") if scene.get("shot_type") in ("a-roll","b-roll","detail","mixed") else "mixed"
        if scene["shot_type"] in ("b-roll","detail"):scene["presenter"]=False
        scene["visual_style"]=scene.get("visual_style") if scene.get("visual_style") in ("editorial","technical","playful","cinematic") else "editorial"
        raw_cues=scene.get("objects",[])
        scene["objects"]=[c for c in (motion.validate_cue(x,scene["duration"],illustration.PROPS) for x in raw_cues[:8]) if c] if isinstance(raw_cues,list) else []
        scene["world"]=world.validate(scene.get("world"),scene["duration"],obj["artwork"])
        if scene["world"] and scene["visual_style"]=="cinematic" and not scene["world"].get("finish"):
            scene["world"]["finish"]=world.validate_finish({"mode":"editorial"},scene["world"]["background"])
        if scene["layout"]=="world" and scene["world"] is None:scene["layout"]="illustrated"
        scene["host_enter"]=scene.get("host_enter") if scene.get("host_enter") in motion.ENTRANCES else "rise"
        scene["host_exit"]=scene.get("host_exit") if scene.get("host_exit") in motion.EXITS else "cut"
        for key in ("headline","narration","visual_prompt","citation"):
            scene[key]=str(scene.get(key,""))[:2000]
    return obj

def run(args, cwd=None):
    subprocess.run(args,cwd=cwd,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,check=True,timeout=900)

def duration(path):
    return float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",str(path)],timeout=30))

def asset(encoded,out,allowed,project=None,media=None):
    if not encoded:return None
    if not isinstance(encoded,dict):raise ValueError("Invalid media")
    if "saved_id" in encoded:
        path,_=media_store.resolve(project,encoded,allowed,media)
        dest=out.with_suffix(path.suffix);shutil.copyfile(path,dest);return dest
    _,ext,raw=media_store.decode(encoded,allowed)
    dest=out.with_suffix(ext);dest.write_bytes(raw);return dest

def media_project(pid):
    if not pid:return None
    folder=project_path(pid)
    if not (folder/"project.json").is_file():raise ValueError("Unknown project")
    return folder

def font(size,bold=False):
    choices=[os.environ.get("VIDEO_FONT",""), "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf", "Arial.ttf"]
    for name in choices:
        if name:
            try: return ImageFont.truetype(name,size)
            except OSError: pass
    return ImageFont.load_default(size=size)

def draw_wrapped(draw, text, x, y, width, f, fill, max_lines):
    lines=[]
    for paragraph in text.splitlines() or [""]:
        line=""
        for word in paragraph.split():
            candidate=(line+" "+word).strip()
            if draw.textlength(candidate,font=f)>width and line:
                lines.append(line); line=word
            else: line=candidate
        if line: lines.append(line)
    if len(lines)>max_lines: lines=lines[:max_lines]; lines[-1]=lines[-1].rstrip(".")+"…"
    for line in lines:
        draw.text((x,y),line,font=f,fill=fill,stroke_width=0)
        y+=int(f.size*1.22)
    return y

def card(scene,index,total,fmt,image,out):
    w,h=FORMATS[fmt]
    colors=[("#101e2d","#b6efc9"),("#291c32","#f0b7a4"),("#132c31","#a8edd7")]
    bg,accent=colors[index%len(colors)]
    if image:
        im=ImageOps.fit(Image.open(image).convert("RGB"),(w,h))
        overlay=Image.new("RGBA",(w,h),(0,0,0,0)); od=ImageDraw.Draw(overlay); od.rectangle((0,int(h*.56),w,h),fill=(10,17,25,215)); im=Image.alpha_composite(im.convert("RGBA"),overlay).convert("RGB")
    else:
        im=Image.new("RGB",(w,h),bg)
    d=ImageDraw.Draw(im); pad=int(w*.075)
    d.rectangle((pad,pad,w-pad,pad+5),fill=accent)
    d.text((pad,pad+24),f"STORY / {index+1:02d}",font=font(max(18,w//35),True),fill=accent)
    if not image:
        for k in range(5):
            r=int(w*.35+k*w*.045); cx=int(w*.83); cy=int(h*.34)
            d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=accent,width=2)
    y=int(h*.58) if image else int(h*.42)
    draw_wrapped(d,scene["headline"] or "Scene",pad,y,w-2*pad,font(max(28,int(w*.071)),True),"#f7f8fa",4)
    d.rectangle((pad,h-pad-8,pad+int((w-2*pad)*(index+1)/total),h-pad),fill=accent)
    im.save(out)

def srt_time(seconds):
    ms=round(seconds*1000); return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"

def request_narration(config, text, destination):
    # This is a connector for a speech server the operator explicitly configures.
    url=local_url(str(config.get("url","")),"/audio/speech")
    model=str(config.get("model","")).strip(); voice=str(config.get("voice","")).strip()
    if not model or not voice: raise ValueError("Speech model and voice are required")
    payload={"model":model,"voice":voice,"input":text,"response_format":"wav"}
    headers={"Content-Type":"application/json","Accept":"audio/wav"}
    token=speech_setup.speech_token(config)
    if token: headers["Authorization"]="Bearer "+token
    with build_opener(ProxyHandler({}),NoRedirect()).open(Request(url,data=json.dumps(payload).encode(),headers=headers),timeout=120) as response:
        raw=response.read(25*1024*1024+1)
    if len(raw)>25*1024*1024 or raw[:4] not in (b"RIFF",b"RF64") or raw[8:12]!=b"WAVE":
        raise ValueError("Narration server did not return a valid-sized WAV")
    destination.write_bytes(raw)
    return destination

def request_timed_narration(config,text,destination):
    model=str(config.get("model","")).strip();voice=str(config.get("voice","")).strip()
    if not model or not voice:raise ValueError("Speech model and voice are required")
    url=local_url(str(config.get("url","")),"/audio/speech_timed")
    payload={"model":model,"voice":voice,"input":text,"response_format":"wav"}
    headers={"Content-Type":"application/json","Accept":"application/json"}
    token=speech_setup.speech_token(config)
    if token:headers["Authorization"]="Bearer "+token
    with build_opener(ProxyHandler({}),NoRedirect()).open(Request(url,data=json.dumps(payload).encode(),headers=headers),timeout=180) as response:
        raw=response.read(36*1024*1024+1)
    if len(raw)>36*1024*1024:raise ValueError("Timed speech response exceeds limit")
    response=json.loads(raw); wav=base64.b64decode(response["audio"],validate=True)
    if len(wav)>25*1024*1024 or wav[:4] not in (b"RIFF",b"RF64") or wav[8:12]!=b"WAVE":raise ValueError("Invalid timed WAV")
    destination.write_bytes(wav)
    words=validate_word_cues(response.get("words"),text)
    if words and words[-1]["end"]>duration(destination)+.01:raise ValueError("Word times exceed generated clip")
    return destination,words

def retime_scene(scene,seconds):
    ratio=seconds/scene["duration"]
    def scale(entry,keys):
        for key in keys:
            if key in entry:entry[key]=round(entry[key]*ratio,6)
    for cue in scene.get("objects",[]):scale(cue,("start","end","transition"))
    for item in (scene.get("world") or {}).get("items",[]):
        scale(item,("start","end"))
        for key in item.get("keyframes",[]):scale(key,("t",))
    for key in (scene.get("world") or {}).get("camera",[]):scale(key,("t",))
    for cue in scene.get("captions",[]):scale(cue,("start","end"))
    scale(scene,("effect_at",));scene["duration"]=seconds

def render_illustrated(scene,index,total,w,h,seconds,image,voice,segment,artwork=None):
    prop=illustration.prop_art(illustration.infer_prop(scene),image)
    fps=24
    prepared=world.PreparedWorld(scene["world"],artwork,image) if scene.get("layout")=="world" and scene.get("world") else None
    objects=[]
    for cue in scene.get("objects",[]):
        c=dict(cue)
        if cue["end"]==scene["duration"]:c["end"]=seconds
        kind=illustration.infer_prop(scene) if c["prop"]=="auto" else c["prop"]
        objects.append((c,illustration.prop_art(kind,image if kind=="custom" else None)))
    args=["ffmpeg","-y","-v","error","-f","rawvideo","-pixel_format","rgb24","-video_size",f"{w}x{h}","-framerate",str(fps),"-i","pipe:0"]
    if voice: args+=["-i",str(voice)]
    else: args+=["-f","lavfi","-i","anullsrc=r=48000:cl=stereo"]
    args+=["-vf","fps=30,format=yuv420p","-af","apad","-t",str(seconds),"-c:v","libx264","-preset","veryfast","-crf","23","-threads","2","-c:a","aac","-ar","48000","-ac","2",str(segment)]
    with segment.with_suffix(".log").open("wb") as log:
        proc=subprocess.Popen(args,stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=log)
        try:
            for n in range(max(1,round(seconds*fps))):
                frame=prepared.frame(scene,n/fps,seconds,(w,h),talking=voice is not None) if prepared else illustration.frame(scene,n/fps,seconds,(w,h),prop,image,index,total,talking=voice is not None,objects=objects)
                proc.stdin.write(frame.tobytes())
            proc.stdin.close()
            if proc.wait(timeout=900): raise subprocess.CalledProcessError(proc.returncode,args)
        except BaseException:
            proc.kill();proc.wait()
            raise

def scene_preview(data):
    story=validate({"format":data.get("format","short"),"artwork":data.get("artwork"),"scenes":[data["scene"]]})
    scene=story["scenes"][0];fmt=story["format"];w,h=FORMATS[fmt]
    t=motion.number(data.get("time"),scene["duration"]*.5,0,max(0,scene["duration"]-.001))
    with tempfile.TemporaryDirectory(dir=WORK) as folder:
        image=asset(data.get("image"),Path(folder)/"preview",media_store.IMAGES,media_project(data.get("project_id")))
        if scene["layout"]=="world":
            preview=world.PreparedWorld(scene["world"],story["artwork"],image).frame(scene,t,scene["duration"],(w,h))
        elif scene["layout"]=="illustrated":
            prop=illustration.prop_art(illustration.infer_prop(scene),image)
            objects=[(cue,illustration.prop_art(illustration.infer_prop(scene) if cue["prop"]=="auto" else cue["prop"],image if cue["prop"]=="custom" else None)) for cue in scene.get("objects",[])]
            preview=illustration.frame(scene,t,scene["duration"],(w,h),prop,image,0,1,objects=objects)
        else:
            path=Path(folder)/"preview.png";card(scene,0,1,fmt,image,path)
            preview=Image.open(path).copy()
        preview.thumbnail((720,720))
        buf=io.BytesIO();preview.save(buf,format="PNG")
    return {"image":"data:image/png;base64,"+base64.b64encode(buf.getvalue()).decode(),"time":t,"normalized_scene":scene}

def caption_preview(data):
    scene=validate({"format":data.get("format","short"),"artwork":data.get("artwork"),"scenes":[data["scene"]]})["scenes"][0]
    audio=data.get("voice")
    voice_seconds=None
    if audio:
        audio_edit.require_permission([{"voice":audio}],None,data.get("authorized"),data.get("notes"))
        with tempfile.TemporaryDirectory(dir=WORK) as folder:
            path=asset(audio,Path(folder)/"voice",audio_edit.AUDIO_EXTENSIONS,media_project(data.get("project_id")))
            voice_seconds=duration(path)
            if not 0<voice_seconds<=180:raise ValueError("Narration must be a playable clip of up to three minutes")
    seconds=max(scene["duration"],voice_seconds or 0)
    spans=estimated_spans(scene["narration"],voice_seconds or seconds,max_chars=30 if data.get("format","short")=="short" else 38)
    return {"cues":[{"start":round(a,3),"end":round(b,3),"text":t} for a,b,t in spans],
            "voice_seconds":voice_seconds,"scene_seconds":seconds,"method":"Estimated phrases, not automatic speech alignment. Edit the times after listening."}

def listen_saved_voice(data):
    ref=data.get("voice")
    if not isinstance(ref,dict) or not ref.get("saved_id"):raise ValueError("Select saved narration")
    audio_edit.require_permission([{"voice":ref}],None,data.get("authorized"),data.get("notes"))
    path,_=media_store.resolve(media_project(data.get("project_id")),ref,audio_edit.AUDIO_EXTENSIONS)
    types={".wav":"audio/wav",".mp3":"audio/mpeg",".m4a":"audio/mp4",".ogg":"audio/ogg",".flac":"audio/flac"}
    return {"mime":types[path.suffix],"data":base64.b64encode(path.read_bytes()).decode("ascii")}

def ensure_playable_mp4(path):
    # Browsers/phones frequently fail on H.264 High 4:4:4. Always export standard 4:2:0 with front-loaded metadata.
    info=json.loads(subprocess.check_output(["ffprobe","-v","error","-select_streams","v:0","-show_entries","stream=codec_name,pix_fmt","-of","json",str(path)],timeout=30))
    stream=info["streams"][0]
    tmp=path.with_name("playable.mp4")
    if stream.get("codec_name")=="h264" and stream.get("pix_fmt")=="yuv420p":
        run(["ffmpeg","-y","-v","error","-i",str(path),"-c","copy","-movflags","+faststart",str(tmp)])
    else:
        run(["ffmpeg","-y","-v","error","-i",str(path),"-c:v","libx264","-pix_fmt","yuv420p","-profile:v","baseline","-preset","fast","-c:a","aac","-movflags","+faststart",str(tmp)])
    tmp.replace(path)

def apply_bookends(source,destination,seconds,lead=0.3,tail=0.7,color="0xFFF5E4" if False else "0xEDF2F4"):
    # Hold existing first/last frames; fade video to a calm neutral, not a new graphic.
    # Add silence ahead/after existing audio without clipping spoken syllables.
    audio_delay=round(lead*1000)
    video_filter=f"tpad=start_duration={lead}:start_mode=clone:stop_duration={tail}:stop_mode=clone,fade=t=in:st=0:d={lead}:color={color},fade=t=out:st={seconds+lead}:d={tail}:color={color}"
    audio_filter=f"adelay={audio_delay}:all=1,apad=pad_dur={tail}"
    run(["ffmpeg","-y","-v","error","-i",str(source),"-vf",video_filter,"-af",audio_filter,"-t",str(seconds+lead+tail),"-c:v","libx264","-pix_fmt","yuv420p","-profile:v","baseline","-preset","veryfast","-threads","2","-c:a","aac","-movflags","+faststart",str(destination)])

def audio_record(role,scene,src,path):
    return {"role":role,"scene":scene,"filename":str(src.get("name","")).replace("\\","/").split("/")[-1][:200],
            "sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"bytes":path.stat().st_size}

def render(job, obj, assets, bed, speech=None, burn=False, project_id=None, audio_authorized=False,review_after=False):
    try:
        folder=WORK/job
        fmt=obj["format"]; w,h=FORMATS[fmt]
        audio_edit.require_permission(assets,bed,audio_authorized,obj.get("audio_rights",""))
        project=media_project(project_id);saved_media=media_store.read(project)
        manifest={"creator_attested":audio_authorized is True,"rights_notes":obj.get("audio_rights",""),"tracks":[],"caption_timing":[]}
        media_manifest={"selected_inputs":[]}
        segments=[]; caption=[]; timed_spans=[]; all_kinetic=[]; elapsed=0
        opening_offset=0.3 if obj.get("bookends",True) else 0
        for i,scene in enumerate(obj["scenes"]):
            JOBS[job]["status"]=f"Rendering scene {i+1}/{len(obj['scenes'])}"
            src=(assets[i] if i<len(assets) else {}) or {}
            image=asset(src.get("image"),folder/f"image{i}",media_store.IMAGES,project,saved_media)
            voice=asset(src.get("voice"),folder/f"voice{i}",audio_edit.AUDIO_EXTENSIONS,project,saved_media)
            effect=asset(src.get("effect"),folder/f"effect{i}",audio_edit.AUDIO_EXTENSIONS,project,saved_media)
            for role,path in (("image",image),("voice",voice),("effect",effect)):
                if path:
                    record=audio_record(role,i,src[role],path)
                    media_manifest["selected_inputs"].append(record)
                    if role!="image":manifest["tracks"].append(record)
            words=[]
            if not voice and speech and scene["narration"].strip():
                JOBS[job]["status"]=f"Requesting narration for scene {i+1}"
                if speech.get("timed") is True:
                    voice,words=request_timed_narration(speech,scene["narration"],folder/f"generated_voice{i}.wav")
                    scene["captions"]=[];scene.pop("word_cues",None)
                else:voice=request_narration(speech,scene["narration"],folder/f"generated_voice{i}.wav")
                record=audio_record("voice",i,{"name":voice.name},voice)
                record.update(origin="operator-configured speech service",model=str(speech.get("model",""))[:100],voice=str(speech.get("voice",""))[:100]);manifest["tracks"].append(record)
                if speech.get("voice_first") is True:
                    actual=duration(voice)
                    if 0<actual<=59:retime_scene(scene,max(2,round(actual+.45,3)))
            seconds=scene["duration"]
            voice_seconds=duration(voice) if voice else None
            if voice_seconds is not None:
                if not 0<voice_seconds<=180:raise ValueError("Narration must be a playable clip of up to three minutes")
                seconds=max(seconds,voice_seconds)
            if seconds>180: raise ValueError("Scene exceeds three minutes")
            if words:
                spans=word_phrase_spans(words,seconds,30 if fmt=="short" else 38)
                scene["captions"]=[{"start":a,"end":b,"text":t} for a,b,t in spans];scene["word_cues"]=words
                timing_mode="model-predicted word durations"
            else:spans,timing_mode=scene_spans(scene,seconds,voice_seconds,30 if fmt=="short" else 38)
            manifest["caption_timing"].append({"scene":i,"mode":timing_mode,"voice_seconds":voice_seconds,"scene_seconds":seconds,"word_highlights":("model-predicted" if words else "estimated within phrase") if burn and obj["caption_style"]=="kinetic" else "off"})
            segment=folder/f"scene{i}.mp4"
            if scene.get("layout") in ("illustrated","world"):
                render_illustrated(scene,i,len(obj["scenes"]),w,h,seconds,image,voice,segment,obj.get("artwork"))
            else:
                poster=folder/f"card{i}.png"; card(scene,i,len(obj["scenes"]),fmt,image,poster)
                camera_motion=scene.get("motion","push")
                moves={
                    "push":("min(zoom+0.0004,1.055)","iw/2-iw/zoom/2","ih/2-ih/zoom/2"),
                    "pull":("if(eq(on,1),1.055,max(1,zoom-0.0004))","iw/2-iw/zoom/2","ih/2-ih/zoom/2"),
                    "pan":("1.06","min(iw-iw/zoom,on*0.65)","ih/2-ih/zoom/2"),
                    "static":("1","0","0")
                }
                z,x,y=moves.get(camera_motion,moves["pan"])
                args=["ffmpeg","-y","-v","error","-loop","1","-i",str(poster)]
                if voice: args+=["-i",str(voice)]
                else: args+=["-f","lavfi","-i","anullsrc=r=48000:cl=stereo"]
                args+=["-vf",f"scale={w*2}:{h*2},zoompan=z='{z}':x='{x}':y='{y}':d=1:s={w}x{h}:fps=30,format=yuv420p","-af","apad","-t",str(seconds),"-c:v","libx264","-preset","veryfast","-crf","23","-threads","2","-c:a","aac","-ar","48000","-ac","2",str(segment)]
                run(args)
            if effect and scene["effect_at"]<seconds:
                mixed=folder/f"mixed{i}.mp4"
                delay=round(scene["effect_at"]*1000);gain=scene["effect_volume"]
                run(["ffmpeg","-y","-v","error","-i",str(segment),"-i",str(effect),"-filter_complex",f"[1:a]adelay={delay}:all=1,volume={gain}[sfx];[0:a][sfx]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]","-map","0:v","-map","[a]","-c:v","copy","-c:a","aac","-t",str(seconds),str(mixed)])
                mixed.replace(segment)
            segments.append(segment)
            local_kinetic=model_word_events(words,seconds) if words else kinetic_events(spans)
            all_kinetic.extend((a+opening_offset+elapsed,b+opening_offset+elapsed,t) for a,b,t in local_kinetic)
            for start,end,phrase in spans:
                start+=opening_offset+elapsed;end+=opening_offset+elapsed
                timed_spans.append((start,end,phrase))
                caption.append(f"{len(caption)+1}\n{srt_time(start)} --> {srt_time(end)}\n{phrase}\n")
            elapsed+=seconds
        (folder/"captions.srt").write_text("\n".join(caption),encoding="utf-8")
        (folder/"concat.txt").write_text("\n".join("file '"+p.name+"'" for p in segments),encoding="utf-8")
        master=folder/"joined.mp4"
        run(["ffmpeg","-y","-v","error","-f","concat","-safe","1","-i",str(folder/"concat.txt"),"-c","copy",str(master)])
        bed_path=asset(bed,folder/"background",audio_edit.AUDIO_EXTENSIONS,project,saved_media)
        final=folder/"video.mp4"
        if bed_path:
            record=audio_record("background",None,bed,bed_path)
            manifest["tracks"].append(record);media_manifest["selected_inputs"].append(record)
            mix_args=["ffmpeg","-y","-v","error","-i",str(master)]
            if obj["bed_loop"]:mix_args+=["-stream_loop","-1"]
            mix_args+=["-i",str(bed_path),"-filter_complex",music_sync.mix_filter(elapsed,obj["bed_gain"],duck=obj["bed_duck"]),"-map","0:v","-map","[a]","-c:v","copy","-c:a","aac","-t",str(elapsed),str(final)]
            run(mix_args)
            manifest["background_mix"]={"ducking":obj["bed_duck"],"loop":obj["bed_loop"],"gain":obj["bed_gain"],"detector":"primary rendered audio (voice and effects)","speech_timing":"unchanged"}
            # Suggestions are based on the actual narrated scene lengths, but
            # remain advisory; never alter captions, narration or storyboard.
            try:
                analysis=music_sync.analyze_authorized(bed_path,authorized=audio_authorized,rights_notes=obj.get("audio_rights",""))
                bed_duration=duration(bed_path)
                manifest["background_mix"]["rhythm"]={**analysis,"visual_suggestions":music_sync.storyboard_suggestions(obj,analysis,bed_duration,actual_scene_durations=[x["scene_seconds"] for x in manifest["caption_timing"]]),"timeline":"before bookends"}
            except (ValueError,RuntimeError,subprocess.SubprocessError):
                manifest["background_mix"]["rhythm"]={"note":"Rhythm analysis unavailable; audio mix preserved."}
        else: shutil.copyfile(master,final)
        if obj.get("bookends",True):
            bookended=folder/"bookended.mp4"
            apply_bookends(final,bookended,elapsed)
            bookended.replace(final)
        if burn and caption:
            burned=folder/"burned.mp4"
            if obj["caption_style"]=="kinetic":
                (folder/"kinetic.ass").write_text(kinetic_ass(timed_spans,w,h,events=all_kinetic),encoding="utf-8")
                vf="ass=kinetic.ass"
            else:
                vf=f"subtitles=captions.srt:force_style='FontName=DejaVu Sans,FontSize={9.5 if fmt=='short' else 15 if fmt=='wide' else 13},Outline=1,Shadow=0,BorderStyle=3,OutlineColour=&H30202A35,PrimaryColour=&H00FFFFFF,MarginV=14,MarginL=10,MarginR=10'"
            run(["ffmpeg","-y","-v","error","-i",final.name,"-vf",vf,"-c:v","libx264","-pix_fmt","yuv420p","-profile:v","baseline","-preset","veryfast","-threads","2","-c:a","copy","-movflags","+faststart",burned.name],cwd=folder)
            burned.replace(final)
        ensure_playable_mp4(final)
        atomic_json(folder/"audio-rights.json",manifest)
        atomic_json(folder/"media-manifest.json",media_manifest)
        (folder/"storyboard.json").write_text(json.dumps(obj,indent=2,ensure_ascii=False),encoding="utf-8")
        if project_id:
            project=project_path(project_id)
            export=project/"final-production"/job
            export.mkdir()
            for file in ("video.mp4","captions.srt","storyboard.json","audio-rights.json","media-manifest.json"): shutil.copyfile(folder/file,export/file)
            atomic_json(project/"trials"/(job+".json"),{"job":job,"format":fmt,"seconds":elapsed,"scene_count":len(segments),"burned_captions":burn})
        JOBS[job].update(status="Preparing publishing review" if review_after else "complete",video=f"/output/{job}/video.mp4",captions=f"/output/{job}/captions.srt",storyboard=f"/output/{job}/storyboard.json",audio_rights=f"/output/{job}/audio-rights.json",media_manifest=f"/output/{job}/media-manifest.json")
    except subprocess.CalledProcessError:
        JOBS[job]["status"]="error"; JOBS[job]["error"]="FFmpeg failed. Check files, codecs and installation."
    except Exception as ex:
        JOBS[job]["status"]="error"; JOBS[job]["error"]=str(ex)[:300]

def generate_video(job,data):
    spec=data.get("one_click")
    try:
        if spec:
            JOBS[job]["status"]="Checking production settings"
            oneclick.check(data,sys.modules[__name__])
        JOBS[job]["status"]="Researching topic" if data.get("auto_research") else "Planning story"
        sources=str(data.get("sources",""))
        if data.get("auto_research"):
            query=str(data.get("query","")).strip() or str(data.get("topic",""))[:300]
            evidence=research({"query":query,"search_url":data.get("search_url")})
            if spec and spec.get("require_research") is True and not sources.strip() and not evidence:raise ValueError("Research returned no source evidence. Retry or supply verified notes.")
            sources+="\n"+json.dumps(evidence,ensure_ascii=False)
        JOBS[job]["status"]="Writing storyboard"
        story=crew_plan(dict(data,sources=sources),lambda status:JOBS[job].update(status=status)) if data.get("production_team") else plan(dict(data,sources=sources))
        data.pop("gateway_key",None)
        bed=None
        if spec:
            if spec.get("require_voice") is True and not all(str(s.get("narration","")).strip() for s in story["scenes"]):raise ValueError("The generated storyboard has a scene without narration. Try a different brief or model.")
            if spec.get("soundtrack")=="existing":
                bed=data["bed"]
                if "saved_id" in bed:
                    path,record=media_store.resolve(media_project(data.get("bed_project_id")),bed,audio_edit.AUDIO_EXTENSIONS)
                    bed={"name":record["name"],"data":base64.b64encode(path.read_bytes()).decode()}
                story.update(audio_rights=str(data.get("audio_rights","")),bed_gain=data.get("bed_gain",.12),bed_duck=data.get("bed_duck",True),bed_loop=data.get("bed_loop",True))
            story=validate(story)
        project=save_project({"story":story,"sources":sources,"topic":data.get("topic",""),"query":data.get("query",""),"bed":bed,"audio_authorized":data.get("audio_authorized",False)})
        JOBS[job]["project_id"]=project["id"]
        render(job,story,[],project["media"]["bed"],data.get("speech"),bool(data.get("burn")),project["id"],data.get("audio_authorized",False),review_after=bool(spec))
        if spec and JOBS[job]["status"]!="error":
            try:
                oneclick.check_render(WORK/job,story,spec)
                path,draft,jpg=publishing.make_package(WORK/job)
                JOBS[job].update(status="complete",publishing={"draft":draft,"thumbnail":"data:image/jpeg;base64,"+base64.b64encode(jpg).decode(),"download":f"/output/{job}/{path.name}"})
            except Exception:
                JOBS[job].update(status="complete",publishing_error="Video rendered; automatic review package needs attention. Inspect narration/captions and prepare the review manually.")
    except Exception as ex:
        JOBS[job].update(status="error",error=str(ex)[:300])
    finally:data.pop("gateway_key",None)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,obj,code=200):
        raw=json.dumps(obj).encode()
        self.send_response(code);self.send_header("Content-Type","application/json");self.send_header("Cache-Control","no-store");self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
    def local_host(self):
        return self.headers.get("Host") in (f"127.0.0.1:{PORT}",f"localhost:{PORT}")
    def send_authored_file(self,item):
        # A local MP4 can be sought without downloading the whole file. Only
        # fixed names beneath a validated authored project are exposed.
        length=item.stat().st_size
        start,end=0,length-1
        value=self.headers.get("Range")
        if value:
            match=re.fullmatch(r"bytes=(\d+)-(\d*)",value)
            if not match or int(match[1])>=length:
                self.send_response(416);self.send_header("Content-Range",f"bytes */{length}");self.end_headers();return
            start=int(match[1]);end=min(end,int(match[2])) if match[2] else end
            if end<start:
                self.send_response(416);self.send_header("Content-Range",f"bytes */{length}");self.end_headers();return
        self.send_response(206 if value else 200)
        self.send_header("Content-Type",{"video.mp4":"video/mp4","captions.srt":"application/x-subrip","audio-rights.json":"application/json","authored.json":"application/json"}.get(item.name,"application/zip"))
        if item.suffix==".zip":self.send_header("Content-Disposition",'attachment; filename="publishing-review.zip"')
        self.send_header("Accept-Ranges","bytes")
        if value:self.send_header("Content-Range",f"bytes {start}-{end}/{length}")
        self.send_header("Content-Length",str(end-start+1));self.end_headers()
        with item.open("rb") as stream:
            stream.seek(start);remaining=end-start+1
            while remaining:
                block=stream.read(min(1024*1024,remaining))
                if not block:break
                try:self.wfile.write(block)
                except (BrokenPipeError,ConnectionResetError):break
                remaining-=len(block)

    def do_GET(self):
        if not self.local_host(): return self.reply({"error":"Local host required"},403)
        path=urlsplit(self.path).path
        if path in ("/","/storyboard"):
            raw=(ROOT/("authoring.html" if path=="/" else "index.html")).read_bytes();self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8");self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw);return
        authored_output=re.fullmatch(r"/authored/output/([a-f0-9]{32})/([a-f0-9]{32})/(video\.mp4|captions\.srt|audio-rights\.json|authored\.json|review-[a-f0-9]{32}\.zip)",path)
        if authored_output:
            try:
                folder=authored.project_path(PROJECTS,authored_output[1])/"final-production"
                trial=folder/authored_output[2];item=trial/authored_output[3]
                if folder.is_symlink() or trial.is_symlink() or item.is_symlink() or not item.is_file():
                    return self.reply({"error":"Output not found"},404)
                return self.send_authored_file(item)
            except (OSError,ValueError):return self.reply({"error":"Output not found"},404)
        if path=="/authored/projects":
            return self.reply(authored.list_projects(PROJECTS))
        if path=="/authored/template":
            try:
                from urllib.parse import parse_qs
                kind=parse_qs(urlsplit(self.path).query).get("kind",["compatible"])[0]
                source=authored.adapter().EXAMPLE_TSX if kind=="remotion" else authored.adapter().EXAMPLE_SOURCE
                return self.reply({"source":source})
            except (ImportError,AttributeError):return self.reply({"error":"Authored renderer is not installed"},503)
        if path.startswith("/authored/project/"):
            try:return self.reply(authored.load(PROJECTS,path.rsplit("/",1)[-1]))
            except (ValueError,OSError):return self.reply({"error":"Authored project not found"},404)
        if path=="/gateway/credential":
            try:return self.reply(GATEWAY_VAULT.status())
            except VaultError as ex:return self.reply({"error":str(ex),"available":GATEWAY_VAULT.available},400)
        if path=="/speech/status":return self.reply(speech_setup.status(json_request))
        if path=="/projects": self.reply(list_projects());return
        if path in ("/examples/gps-directed-world-complete","/examples/flight-routes","/examples/flight-routes-portrait","/examples/binary-demo","/examples/percentage-demo","/examples/triangle-demo","/examples/sunset-editorial"):
            self.reply(json.loads((ROOT/"examples"/(path.rsplit("/",1)[-1]+".json")).read_text(encoding="utf-8")));return
        if path.startswith("/project/"):
            try: self.reply(load_project(path.split("/")[-1]))
            except (ValueError,OSError) as ex: self.reply({"error":"Project not found"},404)
            return
        if path.startswith("/job/"): self.reply(JOBS.get(path.split("/")[-1],{"status":"unknown"}));return
        package=re.fullmatch(r"/output/([a-f0-9]{32})/(review-[a-f0-9]{32}\.zip)",path)
        if package:
            item=WORK/package[1]/package[2]
            if item.is_file() and not item.is_symlink() and not item.parent.is_symlink():
                self.send_response(200);self.send_header("Content-Type","application/zip");self.send_header("Content-Disposition",'attachment; filename="publishing-review.zip"');self.send_header("Content-Length",str(item.stat().st_size));self.end_headers()
                with item.open("rb") as f:shutil.copyfileobj(f,self.wfile)
                return
        match=re.fullmatch(r"/output/([a-f0-9]{32})/(video\.mp4|captions\.srt|storyboard\.json|audio-rights\.json|media-manifest\.json|authored\.json)",path)
        if match:
            item=WORK/match[1]/match[2]
            if item.is_file():
                self.send_response(200);self.send_header("Content-Type",{"video.mp4":"video/mp4","captions.srt":"application/x-subrip","storyboard.json":"application/json","audio-rights.json":"application/json","media-manifest.json":"application/json","authored.json":"application/json"}[match[2]]);self.send_header("Content-Length",str(item.stat().st_size));self.end_headers()
                with item.open("rb") as f: shutil.copyfileobj(f,self.wfile)
                return
        self.reply({"error":"Not found"},404)
    def do_POST(self):
        if not self.local_host(): return self.reply({"error":"Local host required"},403)
        try:
            if self.headers.get("Origin") not in (None,f"http://127.0.0.1:{PORT}",f"http://localhost:{PORT}"): return self.reply({"error":"Local origin required"},403)
            n=int(self.headers.get("Content-Length","0"))
            if n<=0 or n>MAX_BODY: return self.reply({"error":"Request too large or empty"},413)
            obj=json.loads(self.rfile.read(n))
            if self.path in ("/authored/save","/authored/check","/authored/render"):
                if self.headers.get("Content-Type","").split(";")[0].strip().lower()!="application/json":
                    return self.reply({"error":"JSON request required"},415)
                if self.path=="/authored/check":
                    spec,metadata,spans=authored.clean(obj)
                    return self.reply({"composition":metadata,"caption_cues":len(spans),"mode":spec["mode"]})
                if self.path=="/authored/render":
                    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):raise ValueError("Install FFmpeg and FFprobe")
                    if any(x["status"] not in ("complete","error") for x in JOBS.values()):raise ValueError("A render is already running")
                record,metadata,spans=authored.save(PROJECTS,obj,for_render=self.path=="/authored/render")
                if self.path=="/authored/save":return self.reply({"project":record,"composition":metadata})
                job=uuid.uuid4().hex;folder=WORK/job;folder.mkdir()
                recording=authored.snapshot_audio(PROJECTS,record,folder)
                JOBS[job]={"status":"queued","project_id":record["id"]}
                threading.Thread(target=authored.render_job,args=(job,record,folder,authored.project_path(PROJECTS,record["id"]),recording,spans,JOBS),daemon=True).start()
                return self.reply({"job":job,"project":record})
            if self.path in ("/authored/publishing/preview","/authored/publishing/package"):
                project=authored.project_path(PROJECTS,obj.get("project"))
                job=obj.get("job")
                if not isinstance(job,str) or not authored.ID.fullmatch(job):raise ValueError("Select a completed render")
                parent=project/"final-production";folder=parent/job
                if parent.is_symlink() or folder.is_symlink() or any(not (folder/n).is_file() or (folder/n).is_symlink() for n in ("video.mp4","captions.srt","audio-rights.json","authored.json")):
                    raise ValueError("Completed render unavailable")
                edits=obj.get("edits") or {}
                if not isinstance(edits,dict):raise ValueError("Invalid draft metadata")
                if self.path.endswith("/package"):
                    path,draft,jpg=publishing.authored_package(folder,edits)
                    return self.reply({"draft":draft,"thumbnail":"data:image/jpeg;base64,"+base64.b64encode(jpg).decode(),"download":f"/authored/output/{project.name}/{job}/{path.name}"})
                draft,jpg=publishing.authored_preview(folder,edits)
                return self.reply({"draft":draft,"thumbnail":"data:image/jpeg;base64,"+base64.b64encode(jpg).decode()})
            if self.path in ("/publishing/preview","/publishing/package"):
                job=obj.get("job")
                if not isinstance(job,str) or JOBS.get(job,{}).get("status")!="complete":raise ValueError("Select a completed render")
                folder=publishing.completed_folder(WORK,job)
                edits=obj.get("edits") or {}
                if not isinstance(edits,dict):raise ValueError("Invalid draft metadata")
                if self.path=="/publishing/package":
                    path,draft,jpg=publishing.make_package(folder,edits)
                    return self.reply({"draft":draft,"thumbnail":"data:image/jpeg;base64,"+base64.b64encode(jpg).decode(),"download":f"/output/{job}/{path.name}"})
                draft,jpg=publishing.preview(folder,edits)
                return self.reply({"draft":draft,"thumbnail":"data:image/jpeg;base64,"+base64.b64encode(jpg).decode()})
            if self.path=="/rhythm":
                if not obj.get("audio"):raise ValueError("Select a background track")
                audio_edit.require_permission([],obj["audio"],obj.get("authorized"),obj.get("notes"))
                with tempfile.TemporaryDirectory() as folder:
                    path=asset(obj["audio"],Path(folder)/"audio",audio_edit.AUDIO_EXTENSIONS,media_project(obj.get("project_id")))
                    analysis=music_sync.analyze_authorized(path,authorized=obj.get("authorized"),rights_notes=obj.get("notes"))
                    if obj.get("story"):
                        story=validate(obj["story"])
                        analysis["visual_suggestions"]=music_sync.storyboard_suggestions(story,analysis,duration(path))
                    analysis["timeline"]="Authored timing before bookends; voice-first rendering can change scene durations. Review actual export."
                    return self.reply(analysis)
            if self.path in ("/gateway/remember","/gateway/forget"):
                if self.headers.get("Content-Type","").split(";")[0].strip().lower()!="application/json":
                    return self.reply({"error":"JSON request required"},415)
                if self.path=="/gateway/remember":
                    GATEWAY_VAULT.remember(obj.get("gateway"),obj.get("gateway_key"),obj.get("model"))
                else:GATEWAY_VAULT.forget()
                return self.reply(GATEWAY_VAULT.status())
            if self.path=="/gateway/detect":return self.reply({"gateways":gateway.detect_local(json_request)})
            if self.path=="/gateway/models":return self.reply(discover_models(obj))
            if self.path=="/gateway/check":return self.reply(check_model(obj))
            if self.path=="/caption-preview":return self.reply(caption_preview(obj))
            if self.path=="/listen-saved-voice":return self.reply(listen_saved_voice(obj))
            if self.path=="/scene-preview": return self.reply(scene_preview(obj))
            if self.path=="/project/save": return self.reply(save_project(obj))
            if self.path=="/research": return self.reply(research(obj))
            if self.path=="/plan": return self.reply(crew_plan(obj) if obj.get("production_team") else plan(obj))
            if self.path=="/pitches": return self.reply(discover_pitches(obj))
            if self.path=="/trends": return self.reply(trends.youtube_recent(obj.get("query",""),obj.get("region","US")))
            if self.path=="/last30days": return self.reply(trends.last30days(obj.get("query",""),bool(obj.get("discover"))))
            if self.path=="/production/check":return self.reply(oneclick.check(obj,sys.modules[__name__]))
            if self.path=="/generate":
                if "one_click" in obj:oneclick.check(obj,sys.modules[__name__])
                if not shutil.which("ffmpeg") or not shutil.which("ffprobe"): raise ValueError("Install FFmpeg and FFprobe")
                if any(x["status"] not in ("complete","error") for x in JOBS.values()): raise ValueError("A render is already running")
                job=uuid.uuid4().hex;(WORK/job).mkdir();JOBS[job]={"status":"queued"}
                threading.Thread(target=generate_video,args=(job,obj),daemon=True).start()
                return self.reply({"job":job})
            if self.path=="/render":
                if not shutil.which("ffmpeg") or not shutil.which("ffprobe"): raise ValueError("Install FFmpeg and FFprobe")
                if any(x["status"] not in ("complete","error") for x in JOBS.values()): raise ValueError("A render is already running")
                story=validate(obj["story"]);job=uuid.uuid4().hex
                assets=obj.get("assets",[])
                if not isinstance(assets,list) or len(assets)>len(story["scenes"]):raise ValueError("Invalid scene media list")
                audio_edit.require_permission(assets,obj.get("bed"),obj.get("audio_authorized"),story.get("audio_rights"))
                project_id=obj.get("project_id")
                if project_id and not (project_path(project_id)/"project.json").is_file(): raise ValueError("Unknown project")
                (WORK/job).mkdir()
                JOBS[job]={"status":"queued"};threading.Thread(target=render,args=(job,story,obj.get("assets",[]),obj.get("bed"),obj.get("speech"),bool(obj.get("burn")),project_id,obj.get("audio_authorized") is True),daemon=True).start()
                return self.reply({"job":job})
            return self.reply({"error":"Not found"},404)
        except Exception as ex: self.reply({"error":str(ex)[:300]},400)

PORT=int(os.environ.get("VIDEO_PORT","8765"))
if __name__=="__main__":
    print(f"Local Video Studio — http://127.0.0.1:{PORT}",flush=True)
    ThreadingHTTPServer(("127.0.0.1",PORT),Handler).serve_forever()
