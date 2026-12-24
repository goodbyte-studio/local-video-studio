"""Safe declarative 2D scenes. Data-only sprites/keyframes; no SVG or script execution."""
import math
import re
import random
from PIL import Image, ImageDraw, ImageOps, ImageChops
import illustration
import motion

COLORS=re.compile(r"^#[0-9a-fA-F]{6}$")
KINDS=("ellipse","rect","roundrect","line","path","polygon","arc","text")
DEFAULT_BG="#132b3c"
ASPECTS={"wide":(16,9),"short":(9,16),"square":(1,1)}
ART_ID=re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")

def color(value,default):
    if value is None or value=="none":return None
    return value if isinstance(value,str) and COLORS.fullmatch(value) else default

def num(v,d=0,lo=0,hi=1):return motion.number(v,d,lo,hi)
def bounded_list(v,max_count):return v[:max_count] if isinstance(v,list) else []

def clean_shapes(shapes):
    result=[]
    for raw in bounded_list(shapes,40):
        if not isinstance(raw,dict) or raw.get("kind") not in KINDS:continue
        kind=raw["kind"]
        shape={"kind":kind,"fill":color(raw.get("fill","#f7ead2"),"#f7ead2"),"stroke":color(raw.get("stroke"),None),
          "stroke_width":num(raw.get("stroke_width"),.012,.002,.08)}
        if kind in ("line","path","polygon"):
            pts=[]
            for p in bounded_list(raw.get("points"),40):
                if isinstance(p,list) and len(p)==2:pts.append([num(p[0],.5,-.2,1.2),num(p[1],.5,-.2,1.2)])
            if len(pts)<(2 if kind in ("line","path") else 3):continue
            shape["points"]=pts
            if kind=="path":
                shape["tip_radius"]=num(raw.get("tip_radius"),0,0,.06)
                shape["tip_color"]=color(raw.get("tip_color"),None)
        elif kind=="text":
            shape.update(x=num(raw.get("x"),.5),y=num(raw.get("y"),.5),text=str(raw.get("text",""))[:60],font_size=num(raw.get("font_size"),.08,.035,.18))
        else:
            x=num(raw.get("x"),.1,-.2,1.2);y=num(raw.get("y"),.1,-.2,1.2)
            shape.update(x=x,y=y,w=num(raw.get("w"),.8,.015,1.2),h=num(raw.get("h"),.8,.015,1.2),radius=num(raw.get("radius"),.08,.005,.25))
            if kind=="arc":shape.update(start_angle=num(raw.get("start_angle"),0,-360,360),end_angle=num(raw.get("end_angle"),180,-360,720))
        result.append(shape)
    return result

def track(raw,defaults,limits,duration):
    # Missing properties inherit from the preceding keyframe; stable order and bounded times.
    points={0.0:dict(defaults)}
    for key in bounded_list(raw,16):
        if not isinstance(key,dict):continue
        t=num(key.get("t"),0,0,duration)
        points.setdefault(t,{})
        for name,(low,high) in limits.items():
            if name in key:points[t][name]=num(key[name],defaults[name],low,high)
    out=[];state=dict(defaults)
    for t,values in sorted(points.items()):
        state.update(values)
        out.append({"t":t,**state})
    return out

def at(points,t):
    if t>=points[-1]["t"]:return points[-1]
    for i in range(len(points)-1):
        a,b=points[i:i+2]
        if a["t"]<=t<b["t"]:
            f=motion.easing((t-a["t"])/(b["t"]-a["t"]))
            return {k:a[k]+(b[k]-a[k])*f for k in a if k!="t"}
    return points[0]

def validate_artwork(raw):
    """A bounded project-wide registry of reusable, data-only vector/canvas shapes."""
    if raw is None:return {}
    if not isinstance(raw,dict) or len(raw)>64:raise ValueError("Artwork must be an object with at most 64 definitions")
    result={}
    for name,definition in raw.items():
        if not isinstance(name,str) or not ART_ID.fullmatch(name):raise ValueError("Invalid artwork ID")
        if not isinstance(definition,dict) or definition.get("asset") not in ("vector","canvas"):raise ValueError("Artwork definitions must use vector or canvas assets")
        shapes=clean_shapes(definition.get("shapes"))
        if not shapes:raise ValueError("Artwork "+name+" needs valid shapes")
        result[name]={"asset":definition["asset"],"shapes":shapes}
    return result

def validate_finish(raw,background):
    """Opt-in screen-space editorial treatment; legacy worlds remain unchanged."""
    if not isinstance(raw,dict):return None
    if raw.get("mode")!="editorial":return None
    return {"mode":"editorial","bottom":color(raw.get("bottom"),background) or background,
            "grain":num(raw.get("grain"),.045,0,.15),
            "accent":color(raw.get("accent"),"#f7bd66") or "#f7bd66",
            "emphasis":str(raw.get("emphasis",""))[:100],
            "headline":raw.get("headline") if raw.get("headline") in ("hero","compact","none") else "hero"}

def validate(raw,duration,artwork=None):
    if not isinstance(raw,dict):return None
    items=[]
    for obj in bounded_list(raw.get("items"),16):
        if not isinstance(obj,dict):continue
        asset=obj.get("asset")
        ref=obj.get("ref")
        if ref is not None:
            if obj.get("shapes"):raise ValueError("Use inline shapes or an artwork reference, not both")
            if not isinstance(ref,str) or ref not in (artwork or {}):raise ValueError("Unknown artwork reference: "+str(ref)[:64])
            definition=artwork[ref]
            if asset is not None and asset!=definition["asset"]:raise ValueError("Artwork reference type mismatch: "+ref)
            asset=definition["asset"]
        if not isinstance(asset,str) or asset not in illustration.PROPS+("presenter","vector","canvas","image") or asset in ("auto","none","custom"):continue
        shapes=[] if ref else clean_shapes(obj.get("shapes")) if asset in ("vector","canvas") else []
        if asset in ("vector","canvas") and not shapes and not ref:continue
        if asset=="canvas":
            items.append({"name":str(obj.get("name","canvas"))[:60],"asset":"canvas","shapes":shapes,**({"ref":ref} if ref else {}),"start":0,"end":duration,
                          **{"x":.5,"y":.5,"size":1,"angle":0,"opacity":1,"reveal":1},
                          "keyframes":[{"t":0,"x":.5,"y":.5,"size":1,"angle":0,"opacity":1,"reveal":1}]})
            continue
        defaults={"x":num(obj.get("x"),.5,-.3,1.3),"y":num(obj.get("y"),.5,-.3,1.3),"size":num(obj.get("size"),.30,.02,1.6),
          "opacity":num(obj.get("opacity"),1),"angle":num(obj.get("angle"),0,-720,720),"reveal":num(obj.get("reveal"),1)}
        times=track(obj.get("keyframes"),defaults,{"x":(-.3,1.3),"y":(-.3,1.3),"size":(.02,1.6),"opacity":(0,1),"angle":(-720,720),"reveal":(0,1)},duration)
        start=num(obj.get("start"),0,0,duration);end=num(obj.get("end"),duration,0,duration)
        if end<=start:continue
        items.append({"name":str(obj.get("name",asset))[:60],"asset":asset,"shapes":shapes,**({"ref":ref} if ref else {}),"start":start,"end":end,**defaults,"keyframes":times})
    if not items:return None
    camera=track(raw.get("camera"),{"x":.5,"y":.5,"zoom":1},{"x":(0,1),"y":(0,1),"zoom":(1,2.4)},duration)
    bg=color(raw.get("background"),DEFAULT_BG) or DEFAULT_BG
    finish=validate_finish(raw.get("finish"),bg)
    return {"background":bg,"items":items,"camera":camera,"intent":str(raw.get("intent",""))[:300],**({"finish":finish} if finish else {}),
            **({"frame_format":raw["frame_format"]} if isinstance(raw.get("frame_format"),str) and raw["frame_format"] in ASPECTS else {})}

def composition_box(size,frame_format):
    """Fit a differently authored world; title and subtitles stay on the final screen."""
    w,h=size
    if frame_format not in ASPECTS:return (0,0,w,h)
    aw,ah=ASPECTS[frame_format]
    if abs(w/h-aw/ah)<.005:return (0,0,w,h)
    # Deliberately reserve header + subtitle space on cross-format fallback.
    max_w,max_h=int(w*.94),int(h*.75)
    factor=min(max_w/aw,max_h/ah);cw,ch=max(1,round(aw*factor)),max(1,round(ah*factor))
    return ((w-cw)//2,(h-ch)//2,cw,ch)

def partial_polyline(points,progress):
    """Return a length-proportional prefix, with an interpolated final endpoint."""
    if progress<=0 or len(points)<2:return []
    if progress>=1:return points
    lengths=[math.hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(points,points[1:])]
    target=sum(lengths)*progress
    if target<=0:return []
    result=[points[0]]
    for a,b,length in zip(points,points[1:],lengths):
        if length==0:continue
        if target>=length:
            result.append(b);target-=length
        else:
            f=target/length;result.append((a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f));break
    return result

def draw_vector(shapes,reveal=1):
    im=Image.new("RGBA",(640,640),(0,0,0,0));d=ImageDraw.Draw(im);n=640
    for shape in shapes:
        kind=shape["kind"];fill=shape["fill"];stroke=shape["stroke"];width=max(1,round(n*shape["stroke_width"]))
        if kind in ("line","path","polygon"):
            pts=[(round(x*n),round(y*n)) for x,y in shape["points"]]
            if kind in ("line","path"):
                if kind=="path":pts=partial_polyline(pts,reveal)
                if len(pts)>=2 and (stroke or fill):
                    d.line(pts,fill=stroke or fill,width=width,joint="curve")
                    if kind=="path" and shape.get("tip_radius",0)>0:
                        x,y=pts[-1];r=shape["tip_radius"]*n
                        d.ellipse((x-r,y-r,x+r,y+r),fill=shape.get("tip_color") or stroke or fill)
            else:d.polygon(pts,fill=fill,outline=stroke,width=width)
        elif kind=="text":
            if fill:d.text((shape["x"]*n,shape["y"]*n),shape["text"],font=illustration.font(round(n*shape["font_size"]),True),fill=fill,anchor="mm")
        else:
            x,y=shape["x"]*n,shape["y"]*n;box=(x,y,x+shape["w"]*n,y+shape["h"]*n)
            if kind=="ellipse":d.ellipse(box,fill=fill,outline=stroke,width=width)
            elif kind=="rect":d.rectangle(box,fill=fill,outline=stroke,width=width)
            elif kind=="roundrect":d.rounded_rectangle(box,radius=shape["radius"]*n,fill=fill,outline=stroke,width=width)
            elif kind=="arc":d.arc(box,shape["start_angle"],shape["end_angle"],fill=stroke or fill,width=width)
    return im

def editorial_background(size,background,bottom):
    gradient=Image.linear_gradient("L").resize(size,Image.Resampling.BILINEAR)
    return ImageOps.colorize(gradient,background,bottom).convert("RGBA")

def editorial_grain(size,amount):
    # Deterministic and cached. Static paper grain, not per-frame flickering noise.
    rng=random.Random(7121)
    noise=Image.frombytes("L",size,rng.randbytes(size[0]*size[1]))
    return noise.point(lambda v:round(128+(v-128)*amount)).convert("RGB")

def editorial_headline(im,scene,finish,background):
    label=str(scene.get("headline","")).strip()
    if not label or finish["headline"]=="none":return
    d=ImageDraw.Draw(im);w,h=im.size;u=min(w,h);safe=w*.85
    # Keep every complete word readable; shrink rather than clip the end.
    base=int(u*(.082 if finish["headline"]=="hero" else .054))
    base=max(20,base)
    lines=[];f=None
    for n in range(base,15,-2):
        f=illustration.font(n,True);lines=[];line=[]
        for word in label.split():
            candidate=" ".join(line+[word])
            if line and d.textlength(candidate,font=f)>safe:lines.append(line);line=[word]
            else:line.append(word)
        if line:lines.append(line)
        if len(lines)<=2 and all(d.textlength(" ".join(x),font=f)<=safe for x in lines):break
    if not f:return
    # For an unusually long imported headline, limit typography to 4 legible lines.
    lines=lines[:4]
    luminance=sum(int(background[i:i+2],16)*c for i,c in [(1,.2126),(3,.7152),(5,.0722)])
    fg="#fff4df" if luminance<145 else "#18293a"
    stroke="#131a2a" if luminance<145 else "#e8e4d7"
    emphasis={re.sub(r"^\W+|\W+$","",x.casefold()) for x in finish["emphasis"].split()}
    y=h*.085
    for line in lines:
        gap=d.textlength(" ",font=f);length=d.textlength(" ".join(line),font=f)
        x=(w-length)/2
        for word in line:
            emphasized=re.sub(r"^\W+|\W+$","",word.casefold()) in emphasis
            d.text((round(x),round(y)),word,font=f,fill=finish["accent"] if emphasized else fg,
                   stroke_width=max(1,round(f.size*.035)),stroke_fill=stroke,anchor="lt")
            x+=d.textlength(word,font=f)+gap
        y+=f.size*1.18

class PreparedWorld:
    def __init__(self,spec,artwork=None,image=None):
        self.spec=spec
        self.sprites=[]
        self.transforms={} # one most recent transform per item, bounded by validated item count
        self.canvas_cache={}
        self.finish_cache={}
        self.last_frame=None
        for item in spec["items"]:
            if item.get("ref"):
                # Keep the saved storyboard compact. Resolve only for rendering.
                item={**item,"shapes":(artwork or {})[item["ref"]]["shapes"]}
            if item["asset"] in ("vector","canvas"):art=draw_vector(item["shapes"])
            elif item["asset"]=="presenter":art=None
            elif item["asset"]=="image":
                if image is None:raise ValueError("Directed world needs its attached scene image")
                with Image.open(image) as source:
                    art=source.convert("RGBA")
                art.thumbnail((1600,1600),Image.Resampling.LANCZOS)
            else:art=illustration.prop_art(item["asset"],None)
            self.sprites.append((item,art,any(s["kind"]=="path" for s in item["shapes"])))

    def frame(self,scene,t,seconds,size,talking=False):
        output_size=size
        left,top,w,h=composition_box(size,self.spec.get("frame_format"))
        size=(w,h);u=min(w,h)
        finish=self.spec.get("finish")
        if finish:
            key=("bg",size)
            if key not in self.finish_cache:self.finish_cache[key]=editorial_background(size,self.spec["background"],finish["bottom"])
            im=self.finish_cache[key].copy()
        else: im=Image.new("RGBA",size,self.spec["background"])
        # If real voice extends shot length, keep the last planned composition visible.
        original=scene["duration"];t=min(t,max(0,original-.001))
        active=[]
        for i,(item,art,has_path) in enumerate(self.sprites):
            if item["start"]<=t<item["end"]:
                p=at(item["keyframes"],t)
                active.append((i,tuple(sorted((k,v) for k,v in p.items() if k!="t")),t if item["asset"]=="presenter" else None))
        cam=at(self.spec["camera"],t)
        state=(output_size,scene.get("headline"),talking,tuple(active),tuple(sorted((k,v) for k,v in cam.items() if k!="t")))
        if self.last_frame is not None and state==self.last_frame[0]:
            return self.last_frame[1].copy()
        for i,(item,art,has_path) in enumerate(self.sprites):
            if not item["start"]<=t<item["end"]:continue
            p=at(item["keyframes"],t)
            if item["asset"]=="canvas":
                key=(i,size)
                if key not in self.canvas_cache:self.canvas_cache[key]=art.resize(size,Image.Resampling.BICUBIC)
                im.alpha_composite(self.canvas_cache[key]);continue
            dynamic=item["asset"]=="presenter"
            if dynamic:art=illustration.presenter(t,talking)
            if art is None or p["opacity"]<=0:continue
            scale=p["size"]*u/max(art.width,art.height)
            # Translation and camera changes don't invalidate a sprite's prepared pixels.
            reveal=p.get("reveal",1) if has_path else 1
            key=(scale,p["opacity"],p["angle"],reveal)
            cached=self.transforms.get(i)
            if not dynamic and cached and cached[0]==key:
                prepared=cached[1]
            else:
                if has_path and reveal!=1:art=draw_vector(item["shapes"],reveal)
                prepared=motion.transform_art(art,scale,p["opacity"],p["angle"])
                if not dynamic:self.transforms[i]=(key,prepared)
            if prepared is not None:
                im.alpha_composite(prepared,(round(p["x"]*w-prepared.width/2),round(p["y"]*h-prepared.height/2)))
        z=cam["zoom"]
        if z>1.001:
            cw,ch=w/z,h/z
            x=motion.clamp(cam["x"]*w-cw/2,0,w-cw);y=motion.clamp(cam["y"]*h-ch/2,0,h-ch)
            im=im.resize(size,Image.Resampling.BICUBIC,box=(x,y,x+cw,y+ch))
        # Composite fitted authored world into a target-size stage before drawing HUD.
        if size!=output_size:
            stage=Image.new("RGBA",output_size,self.spec["background"]);stage.alpha_composite(im,(left,top));im=stage
        w,h=output_size;u=min(w,h)
        # Text and captions belong to a stable screen-space HUD, never the moving camera.
        if finish:
            if finish["grain"]>0:
                key=("grain",output_size)
                if key not in self.finish_cache:self.finish_cache[key]=editorial_grain(output_size,finish["grain"])
                im=ImageChops.add(im.convert("RGB"),self.finish_cache[key],scale=1,offset=-128).convert("RGBA")
            key=("headline",output_size,scene.get("headline"))
            if key not in self.finish_cache:
                for old in [k for k in self.finish_cache if k[0]=="headline" and k!=key]:del self.finish_cache[old]
                overlay=Image.new("RGBA",output_size,(0,0,0,0))
                editorial_headline(overlay,scene,finish,self.spec["background"])
                self.finish_cache[key]=overlay
            im.alpha_composite(self.finish_cache[key])
            result=im.convert("RGB");self.last_frame=(state,result)
            return result.copy()
        d=ImageDraw.Draw(im);pad=int(u*.065);label=str(scene.get("headline","")).strip()
        bg=self.spec["background"]
        luminance=sum(int(bg[i:i+2],16)*c for i,c in [(1,.2126),(3,.7152),(5,.0722)])
        fg="#f8f0df" if luminance<130 else "#142c3c"
        backdrop="#132b3c" if luminance<130 else "#f3f0e9"
        if label:
            f=illustration.font(max(21,int(u*.05)),True);line="";lines=[]
            for word in label.split():
                candidate=(line+" "+word).strip()
                if line and d.textlength(candidate,font=f)>w-pad*2:lines.append(line);line=word
                else:line=candidate
            if line:lines.append(line)
            lines=lines[:2];line_h=int(f.size*1.18)
            d.rounded_rectangle((pad-12,pad-10,w-pad+12,pad+line_h*len(lines)+10),radius=12,fill=backdrop)
            for i,line in enumerate(lines):d.text((pad,pad+i*line_h),line,font=f,fill=fg)
        result=im.convert("RGB");self.last_frame=(state,result)
        return result.copy()
