"""Offline, review-only packaging for completed local renders. No YouTube API calls."""
import base64, hashlib, io, json, math, re, subprocess, uuid, zipfile
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image, ImageDraw, ImageFont, ImageOps

REQUIRED=("video.mp4","captions.srt","storyboard.json","audio-rights.json","media-manifest.json")
def bounded(value,limit,label,required=False):
    if not isinstance(value,str):raise ValueError("Invalid "+label)
    value=value.strip()
    if len(value)>limit or (required and not value):raise ValueError(f"{label} must contain "+("1–" if required else "up to ")+str(limit)+" characters")
    if any(ord(c)<32 and c not in "\n\t" for c in value):raise ValueError("Invalid control characters in "+label)
    return value

def completed_folder(work,job):
    if not isinstance(job,str) or not re.fullmatch(r"[a-f0-9]{32}",job):raise ValueError("Select a completed render")
    folder=work/job
    if folder.is_symlink() or any(not (folder/n).is_file() or (folder/n).is_symlink() for n in REQUIRED):
        raise ValueError("The completed render or its review records are unavailable")
    return folder

def metadata(folder,edits=None,edition="general"):
    edits=edits or {}
    story=json.loads((folder/"storyboard.json").read_text(encoding="utf-8"))
    audio=json.loads((folder/"audio-rights.json").read_text(encoding="utf-8"))
    media=json.loads((folder/"media-manifest.json").read_text(encoding="utf-8"))
    urls=[]
    for scene in story.get("scenes",[]):
        link=str(scene.get("citation","")).strip()
        try:u=urlsplit(link)
        except ValueError:continue
        if u.scheme in ("http","https") and u.hostname and not u.username and not u.password and link not in urls:urls.append(link[:1000])
    title=" ".join(str(story.get("title") or "Untitled video").split())[:100]
    description=str(story.get("description") or " ".join(str(s.get("narration","")) for s in story.get("scenes",[])))[:3500]
    if urls:description+="\n\nSources to verify:\n"+"\n".join(urls)
    tags=[]
    candidates=story.get("tags",[])
    if not isinstance(candidates,list):candidates=[]
    for candidate in [title]+candidates+[s.get("headline","") for s in story.get("scenes",[])]:
        if not isinstance(candidate,str):continue
        phrase=" ".join(candidate.split())[:60]
        if phrase and phrase.casefold() not in {x.casefold() for x in tags}:tags.append(phrase)
    audience=edits.get("audience","made-for-kids" if edition=="kids" else "review-required")
    if audience not in ("review-required","general","made-for-kids"):raise ValueError("Select an audience")
    if edition=="kids" and audience!="made-for-kids":raise ValueError("Kids edition review must retain made-for-kids audience")
    title=bounded(edits.get("title",title),100,"Title",True)
    description=bounded(edits.get("description",description[:5000]),5000,"Description")
    tags_value=edits.get("keywords",", ".join(tags[:10]))
    keywords=list(dict.fromkeys(w.strip() for w in bounded(tags_value,500,"Keywords").split(",") if w.strip()))
    thumbnail_title=bounded(edits.get("thumbnail_title",title[:70]),70,"Thumbnail headline",True)
    if "\n" in title or "\n" in thumbnail_title:raise ValueError("Use a single-line title and thumbnail headline")
    warnings=["Review the actual video, narration, captions, thumbnail and audience before publishing.",
              "Keyword suggestions are derived from the storyboard, not measured search demand.",
              "Verify all factual claims and required media attribution; this package does not establish legal clearance.",
              "Review synthetic-media disclosure and platform requirements. No account is connected and nothing is uploaded."]
    if not urls:warnings.append("No scene source links were recorded. Verify facts or identify this as an original fictional or self-contained example.")
    if not any(t.get("role")=="voice" for t in audio.get("tracks",[])):warnings.append("No narration track is recorded; this may be a silent draft.")
    else:warnings.append("A voice file is recorded, but audible quality and alignment are not verified by packaging.")
    if media.get("selected_inputs"):warnings.append("Review every selected media file's source, permission and required attribution.")
    if audience=="review-required":warnings.append("Audience designation is unresolved.")
    if edition=="kids":warnings.append("Adult creator review required for age appropriateness. Do not enable comments or personalized marketing for child-directed content.")
    return {"title":title,"description":description,"keywords":keywords[:12],"thumbnail_title":thumbnail_title,"source_urls":urls,
            "edition":edition,"audience":audience,"visibility":"private (proposed only)","disclosure":"review-required","approval":"not-approved","upload_status":"not-uploaded","keyword_basis":"storyboard-derived suggestions, not verified search volume","warnings":warnings}

def font(size):
    for path in ("DejaVuSans-Bold.ttf","C:/Windows/Fonts/arialbd.ttf","Arial.ttf"):
        try:return ImageFont.truetype(path,size)
        except OSError:continue
    return ImageFont.load_default(size=size)

def wrap(draw,text,f,width):
    lines=[];line=""
    for word in text.split():
        if draw.textlength(word,font=f)>width:
            # Split very long unbroken tokens without silently cropping.
            if line:lines.append(line);line=""
            piece=""
            for c in word:
                if piece and draw.textlength(piece+c,font=f)>width:lines.append(piece);piece=c
                else:piece+=c
            line=piece;continue
        test=(line+" "+word).strip()
        if line and draw.textlength(test,font=f)>width:lines.append(line);line=word
        else:line=test
    if line:lines.append(line)
    return lines

def probe(video):
    raw=subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_type,width,height","-of","json",str(video)],timeout=30)
    data=json.loads(raw);seconds=float(data["format"]["duration"])
    stream=next(s for s in data["streams"] if s["codec_type"]=="video")
    if not math.isfinite(seconds) or seconds<=0:raise ValueError("Invalid rendered duration")
    return seconds,stream["width"],stream["height"]

def thumbnail(folder,title,seconds=None,edition="general"):
    video=folder/"video.mp4";duration,w,h=probe(video)
    when=duration*.44 if seconds is None else seconds
    if isinstance(when,bool) or not isinstance(when,(float,int)) or not math.isfinite(when) or not 0<=when<duration:
        raise ValueError("Thumbnail frame time must be within the video")
    raw=subprocess.check_output(["ffmpeg","-v","error","-ss",str(when),"-i",str(video),"-frames:v","1","-vf","scale=800:-2","-f","image2pipe","-vcodec","png","pipe:1"],timeout=30)
    with Image.open(io.BytesIO(raw)) as src:frame=src.convert("RGB")
    bg="#263d35" if edition=="kids" else "#142632";accent="#e5cc8d" if edition=="kids" else "#f2c56d"
    im=Image.new("RGB",(1280,720),bg);d=ImageDraw.Draw(im)
    # Keep the real selected frame uncropped, separated from the editorial title.
    visual=ImageOps.contain(frame,(610,570));vx=610+(650-visual.width)//2;vy=75+(570-visual.height)//2
    d.rounded_rectangle((vx-5,vy-5,vx+visual.width+5,vy+visual.height+5),radius=8,fill="#59716f")
    im.paste(visual,(vx,vy))
    d.rectangle((65,77,147,85),fill=accent)
    d.text((65,109),"STORYBOOK" if edition=="kids" else "EXPLAINED",font=font(27),fill=accent)
    for size in range(75,35,-3):
        f=font(size);lines=wrap(d,title,f,505);line_height=int(size*1.17)
        if len(lines)<=6 and line_height*len(lines)<=445:break
    if line_height*len(lines)>445:raise ValueError("Thumbnail headline is too long; shorten it")
    total=line_height*len(lines);y=180+(425-total)//2
    for line in lines:d.text((65,y),line,font=f,fill="#f5f2e9");y+=line_height
    out=io.BytesIO();im.save(out,"JPEG",quality=90,optimize=True)
    return out.getvalue(),when,duration,w,h

def preview(folder,edits=None,edition="general"):
    draft=metadata(folder,edits,edition)
    jpg,when,seconds,w,h=thumbnail(folder,draft["thumbnail_title"],(edits or {}).get("frame_seconds"),edition)
    draft.update(frame_seconds=round(when,3),duration_seconds=round(seconds,3),width=w,height=h)
    return draft,jpg

def hash_file(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    return h.hexdigest()

def authored_preview(folder,edits=None):
    """Metadata comes exclusively from the completed local authored render."""
    edits=edits or {}
    story=json.loads((folder/"authored.json").read_text(encoding="utf-8"))
    review=json.loads((folder/"audio-rights.json").read_text(encoding="utf-8"))
    mode=review.get("mode")
    if mode not in ("normal","kids") or story.get("mode")!=mode:
        raise ValueError("Invalid completed audience record")
    if mode=="kids" and review.get("adult_review") is not True:
        raise ValueError("Kids render requires recorded adult review")
    title=bounded(edits.get("title",story.get("title","Untitled video")),100,"Title",True)
    description=bounded(edits.get("description",""),5000,"Description")
    keywords=list(dict.fromkeys(x.strip() for x in bounded(edits.get("keywords",""),500,"Tags").split(",") if x.strip()))[:12]
    headline=bounded(edits.get("thumbnail_title",title[:70]),70,"Thumbnail headline",True)
    if "\n" in title or "\n" in headline:raise ValueError("Use a single-line title and headline")
    audience=edits.get("audience","made-for-kids" if mode=="kids" else "review-required")
    if audience not in ("review-required","general","made-for-kids") or (mode=="kids" and audience!="made-for-kids"):
        raise ValueError("Kids renders must retain made-for-kids audience")
    warnings=["Verify factual claims and recording rights/attribution before sharing.",
              "Review captions, title, thumbnail and audience; tags are manually provided, not measured search volume.",
              "Local review only: no account connected, no upload, no generated SEO claims."]
    if audience=="review-required":warnings.append("Audience designation is unresolved.")
    if mode=="kids":warnings.append("Adult review remains required; respect child-directed publishing restrictions.")
    jpg,when,seconds,w,h=thumbnail(folder,headline,edits.get("frame_seconds"),"kids" if mode=="kids" else "general")
    draft={"title":title,"description":description,"keywords":keywords,"thumbnail_title":headline,
           "edition":mode,"audience":audience,"adult_review":review.get("adult_review",False),
           "visibility":"private (proposed only)","approval":"not-approved","upload_status":"not-uploaded",
           "keyword_basis":"creator-entered, no measured search demand","warnings":warnings,
           "frame_seconds":round(when,3),"duration_seconds":round(seconds,3),"width":w,"height":h}
    return draft,jpg

def authored_package(folder,edits=None):
    draft,jpg=authored_preview(folder,edits)
    # Do not package the authored source or original recording automatically.
    return pack(folder,draft,jpg,("video.mp4","captions.srt","audio-rights.json"))

def make_package(folder,edits=None,edition="general"):
    draft,jpg=preview(folder,edits,edition)
    return pack(folder,draft,jpg,("video.mp4","captions.srt","audio-rights.json","media-manifest.json"))

def pack(folder,draft,jpg,files):
    draft["sha256"]={name:hash_file(folder/name) for name in files}
    draft["sha256"]["thumbnail.jpg"]=hashlib.sha256(jpg).hexdigest()
    ident=uuid.uuid4().hex;path=folder/("review-"+ident+".zip");tmp=folder/("review-"+ident+".tmp")
    try:
        with zipfile.ZipFile(tmp,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=3) as z:
            for name in files:z.write(folder/name,name,compress_type=zipfile.ZIP_STORED if name=="video.mp4" else zipfile.ZIP_DEFLATED)
            z.writestr("thumbnail.jpg",jpg)
            z.writestr("publishing-draft.json",json.dumps(draft,indent=2,ensure_ascii=False)+"\n")
            z.writestr("title-description.txt",draft["title"]+"\n\n"+draft["description"]+"\n\nSuggested keywords: "+", ".join(draft["keywords"])+"\n")
            z.writestr("REVIEW-FIRST.txt","LOCAL DRAFT ONLY — NOT APPROVED OR UPLOADED.\n\n"+"\n".join("- "+w for w in draft["warnings"])+"\n\nReview source/rights records for private information before sharing.\n")
        tmp.replace(path)
    finally:
        if tmp.exists():tmp.unlink()
    return path,draft,jpg
