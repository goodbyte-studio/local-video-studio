"""Small, deterministic timeline for 2D motion layers. All times are scene-relative."""
import math
from PIL import Image

ENTRANCES=("cut","fade","slide-left","slide-right","rise","scale","roll","wipe")
EXITS=("cut","fade","slide-left","slide-right","rise","scale","roll","wipe")
CAMERAS=("static","push","pull","pan","pan-left","pan-right","tilt")
POSITIONS=("primary","secondary","left","right","center")
EASINGS=("smooth","snappy","linear")

def clamp(n,minimum=0,maximum=1):
    return min(maximum,max(minimum,n))

def number(value,fallback,minimum,maximum):
    try: v=float(value)
    except (ValueError,TypeError): return fallback
    return clamp(v,minimum,maximum) if math.isfinite(v) else fallback

def easing(t,kind="smooth"):
    t=clamp(t)
    if kind=="linear":return t
    if kind=="snappy":return 1-(1-t)**3
    return t*t*(3-2*t)

def validate_cue(cue,seconds,props):
    if not isinstance(cue,dict):return None
    kind=cue.get("prop","auto")
    if kind not in props:return None
    start=number(cue.get("start"),0,0,seconds)
    end=number(cue.get("end"),seconds,0,seconds)
    if end<=start:return None
    def choose(key,values,default):
        return cue.get(key) if cue.get(key) in values else default
    return {"prop":kind,"start":start,"end":end,"enter":choose("enter",ENTRANCES,"scale"),"exit":choose("exit",EXITS,"cut"),
      "position":choose("position",POSITIONS,"primary"),"ease":choose("ease",EASINGS,"smooth"),"transition":number(cue.get("transition"),.55,.12,1.8),
      "scale":number(cue.get("scale"),1,.35,1.25)}

def layer_at(cue,t,span):
    start,end=cue["start"],cue["end"]
    if t<start or t>=end:return None
    dur=min(cue["transition"],(end-start)*.45)
    entrance=easing((t-start)/dur,cue["ease"])
    exit_progress=easing((end-t)/dur,cue["ease"])
    x=y=rot=0;opacity=scale=wipe=1
    for name,p in ((cue["enter"],entrance),(cue["exit"],exit_progress)):
        if name=="fade":opacity*=p
        elif name=="slide-left":x-=(1-p)*span*.32;opacity*=min(1,p*3)
        elif name=="slide-right":x+=(1-p)*span*.32;opacity*=min(1,p*3)
        elif name=="rise":y+=(1-p)*span*.23;opacity*=min(1,p*3)
        elif name=="scale":scale*=.25+.75*p;opacity*=min(1,p*3)
        elif name=="roll":rot+=(1-p)*-38;x-=(1-p)*span*.22;opacity*=min(1,p*3)
        elif name=="wipe":wipe*=p
    return x,y,scale*cue["scale"],opacity,rot,wipe

def transform_art(art,scale,opacity=1,rot=0,wipe=1):
    """Prepare the sprite; caller can cache a stable transform independently of translation."""
    if scale<=0 or opacity<=0 or wipe<=0:return None
    art=art.resize((max(1,round(art.width*scale)),max(1,round(art.height*scale))),Image.Resampling.LANCZOS)
    if opacity<1:art.putalpha(art.getchannel("A").point(lambda x:int(x*opacity)))
    if wipe<1:
        cut=round(art.width*wipe)
        alpha=art.getchannel("A");alpha.paste(0,(cut,0,art.width,art.height));art.putalpha(alpha)
    if rot:art=art.rotate(rot,Image.Resampling.BICUBIC,expand=True)
    return art

def composite(layer,art,center,scale,params):
    if params is None:return
    dx,dy,s,opacity,rot,wipe=params
    art=transform_art(art,scale*s,opacity,rot,wipe)
    if art is None:return
    layer.alpha_composite(art,(round(center[0]+dx-art.width/2),round(center[1]+dy-art.height/2)))

def camera_frame(im,t,seconds,kind):
    if kind=="static":return im
    w,h=im.size;p=easing(t/max(seconds,.001));zoom=1
    if kind=="push":zoom=1+.065*p
    elif kind=="pull":zoom=1.065-.065*p
    else:zoom=1.055
    if zoom<=1:return im
    cw,ch=w/zoom,h/zoom
    x=(w-cw)/2;y=(h-ch)/2
    if kind in ("pan","pan-right"):x=(w-cw)*p
    elif kind=="pan-left":x=(w-cw)*(1-p)
    elif kind=="tilt":y=(h-ch)*p
    return im.resize((w,h),Image.Resampling.BICUBIC,box=(x,y,x+cw,y+ch))
