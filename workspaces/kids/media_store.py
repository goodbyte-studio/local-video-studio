"""Private, content-addressed project media. No path or URL from an upload is executed."""
import base64,hashlib,io,json,re,uuid
from pathlib import Path
from PIL import Image
import audio_edit

IMAGES={".png",".jpg",".jpeg",".webp"}
MAX_FILE=25*1024*1024
ROLES={"image":IMAGES,"voice":audio_edit.AUDIO_EXTENSIONS,"effect":audio_edit.AUDIO_EXTENSIONS}
ID=re.compile(r"^[a-f0-9]{64}\.(png|jpg|jpeg|webp|wav|mp3|m4a|ogg|flac)$")

def empty():return {"assets":[],"bed":None}
def directory(project):
    root=project/"assets"
    if root.is_symlink() or project.is_symlink():raise ValueError("Invalid project media directory")
    return root

def read(project):
    if project is None:return empty()
    path=directory(project)/"media-manifest.json"
    if not path.exists():return empty()
    if path.is_symlink():raise ValueError("Invalid project media manifest")
    data=json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data,dict) or not isinstance(data.get("assets"),list):raise ValueError("Invalid project media manifest")
    return data

def basename(name):
    if not isinstance(name,str):raise ValueError("Invalid media name")
    name=name.replace(chr(92),"/").rsplit("/",1)[-1]
    if not name or len(name)>200 or any(ord(c)<32 for c in name):raise ValueError("Invalid media name")
    return name

def decode(upload,allowed):
    if not isinstance(upload,dict) or "saved_id" in upload:raise ValueError("Invalid media upload")
    name=basename(upload.get("name"));ext=Path(name).suffix.lower()
    if ext not in allowed:raise ValueError("Unsupported media file")
    text=upload.get("data")
    if not isinstance(text,str) or len(text)>((MAX_FILE+2)//3)*4:raise ValueError("Each media file must be under 25 MB")
    try:raw=base64.b64decode(text,validate=True)
    except (ValueError,TypeError):raise ValueError("Invalid media upload") from None
    if not raw or len(raw)>MAX_FILE:raise ValueError("Each media file must be nonempty and under 25 MB")
    if ext in IMAGES:
        try:
            with Image.open(io.BytesIO(raw)) as im:
                allowed_formats={".png":"PNG",".jpg":"JPEG",".jpeg":"JPEG",".webp":"WEBP"}
                if im.format!=allowed_formats[ext] or im.width*im.height>25_000_000:raise ValueError("Invalid or oversized image")
                im.verify()
        except (OSError,ValueError,Image.DecompressionBombError):raise ValueError("Invalid or oversized image") from None
    return name,ext,raw

def refs(manifest):
    for row in manifest.get("assets",[]):
        if isinstance(row,dict):
            yield from (v for v in row.values() if isinstance(v,dict))
    if isinstance(manifest.get("bed"),dict):yield manifest["bed"]

def resolve(project,ref,allowed,manifest=None):
    if project is None or not isinstance(ref,dict):raise ValueError("Saved media requires its original project")
    ident=ref.get("saved_id")
    if not isinstance(ident,str) or not ID.fullmatch(ident) or Path(ident).suffix not in allowed:
        raise ValueError("Invalid saved media reference")
    m=read(project) if manifest is None else manifest
    match=next((v for v in refs(m) if v.get("saved_id")==ident and v.get("name")==ref.get("name")),None)
    if match is None:raise ValueError("Saved media is not attached to this project")
    path=directory(project)/ident
    if path.is_symlink() or not path.is_file():raise ValueError("Saved media file is missing")
    if path.stat().st_size>MAX_FILE or hashlib.sha256(path.read_bytes()).hexdigest()!=ident.split(".")[0]:
        raise ValueError("Saved media has changed or is corrupt")
    return path,match

def prepare(project,assets,bed,count):
    if not isinstance(assets,list) or len(assets)>count or any(not isinstance(a,dict) for a in assets):raise ValueError("Invalid scene media list")
    old=read(project);blobs={}
    def one(value,allowed):
        if not value:return None
        if not isinstance(value,dict):raise ValueError("Invalid media selection")
        if "saved_id" in value:
            return resolve(project,value,allowed,old)[1]
        name,ext,raw=decode(value,allowed);digest=hashlib.sha256(raw).hexdigest();ident=digest+ext
        blobs[ident]=raw
        return {"saved_id":ident,"name":name,"bytes":len(raw),"sha256":digest}
    manifest={"assets":[{k:one(row.get(k),exts) for k,exts in ROLES.items()} for row in assets],"bed":one(bed,audio_edit.AUDIO_EXTENSIONS)}
    return manifest,blobs

def write(project,manifest,blobs):
    root=directory(project);root.mkdir(exist_ok=True)
    for ident,raw in blobs.items():
        path=root/ident
        if path.is_symlink():raise ValueError("Invalid saved media path")
        if path.is_file():
            if hashlib.sha256(path.read_bytes()).hexdigest()!=ident.split(".")[0]:raise ValueError("Saved media has changed or is corrupt")
            continue
        temp=root/(ident+"."+uuid.uuid4().hex+".tmp");temp.write_bytes(raw);temp.replace(path)
    path=root/"media-manifest.json"
    temp=root/("media-manifest."+uuid.uuid4().hex+".tmp")
    temp.write_text(json.dumps(manifest,indent=2),encoding="utf-8");temp.replace(path)

def require_permission(assets,bed,authorized,notes):
    """Adult creator attests rights for every imported visual/audio file before save/export."""
    audio_edit.require_permission(assets,bed,authorized,notes)
    if any(isinstance(row,dict) and row.get("image") for row in assets):
        if authorized is not True or not isinstance(notes,str) or not notes.strip():
            raise ValueError("Confirm permission and provide source/license notes for each imported image")
