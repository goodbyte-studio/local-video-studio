"""Safe declarative 2D scenes. Data-only sprites/keyframes; no SVG or script execution."""
import math
import re
from PIL import Image, ImageDraw
import illustration
import character
import motion

COLORS=re.compile(r"^#[0-9a-fA-F]{6}$")
KINDS=("ellipse","rect","roundrect","line","polygon","arc","text")
DEFAULT_BG="#e5f2ec"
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
        if kind in ("line","polygon"):
            pts=[]
            for p in bounded_list(raw.get("points"),40):
                if isinstance(p,list) and len(p)==2:pts.append([num(p[0],.5,-.2,1.2),num(p[1],.5,-.2,1.2)])
            if len(pts)<(2 if kind=="line" else 3):continue
            shape["points"]=pts
        elif kind=="text":
            shape.update(x=num(raw.get("x"),.5),y=num(raw.get("y"),.5),text=str(raw.get("text",""))[:60],font_size=num(raw.get("font_size"),.08,.035,.18))
        else:
            x=num(raw.get("x"),.1,-.2,1.2);y=num(raw.get("y"),.1,-.2,1.2)
            shape.update(x=x,y=y,w=num(raw.get("w"),.8,.015,1.2),h=num(raw.get("h"),.8,.015,1.2),radius=num(raw.get("radius"),.08,.005,.25))
            if kind=="arc":shape.update(start_angle=num(raw.get("start_angle"),0,-360,360),end_angle=num(raw.get("end_angle"),180,-360,720))
        result.append(shape)
    return result

def track(raw,defaults,limits,duration,min_gap=.8,rates=None):
    # Missing properties inherit from the preceding keyframe; stable order and bounded times.
    points={0.0:dict(defaults)}
    for key in bounded_list(raw,12):
        if not isinstance(key,dict):continue
        t=num(key.get("t"),0,0,duration)
        points.setdefault(t,{})
        for name,(low,high) in limits.items():
            if name in key:points[t][name]=num(key[name],defaults[name],low,high)
    out=[];state=dict(defaults)
    for t,values in sorted(points.items()):
        if out and t-out[-1]["t"]<min_gap:continue
        if out and rates:
            dt=t-out[-1]["t"]
            for key,value in values.items():
                limit=rates.get(key,float("inf"))*dt
                values[key]=motion.clamp(value,state[key]-limit,state[key]+limit)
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
    if not isinstance(raw,dict) or len(raw)>40:raise ValueError("Artwork must be an object with at most 40 definitions")
    result={}
    for name,definition in raw.items():
        if not isinstance(name,str) or not ART_ID.fullmatch(name):raise ValueError("Invalid artwork ID")
        if not isinstance(definition,dict) or definition.get("asset") not in ("vector","canvas"):raise ValueError("Artwork definitions must use vector or canvas assets")
        shapes=clean_shapes(definition.get("shapes"))
        if not shapes:raise ValueError("Artwork "+name+" needs valid shapes")
        result[name]={"asset":definition["asset"],"shapes":shapes}
    return result

def validate(raw,duration,age="6-9",artwork=None):
    if not isinstance(raw,dict):return None
    items=[]
    for obj in bounded_list(raw.get("items"),10 if age=="3-5" else 14):
        if not isinstance(obj,dict):continue
        asset=obj.get("asset")
        ref=obj.get("ref")
        if ref is not None:
            if obj.get("shapes"):raise ValueError("Use inline shapes or an artwork reference, not both")
            if not isinstance(ref,str) or ref not in (artwork or {}):raise ValueError("Unknown artwork reference: "+str(ref)[:64])
            definition=artwork[ref]
            if asset is not None and asset!=definition["asset"]:raise ValueError("Artwork reference type mismatch: "+ref)
            asset=definition["asset"]
        if not isinstance(asset,str) or asset not in illustration.PROPS+("mascot","mascot_shadow","vector","canvas","image") or asset in ("auto","none","custom"):continue
        shapes=[] if ref else clean_shapes(obj.get("shapes")) if asset in ("vector","canvas") else []
        if asset in ("vector","canvas") and not shapes and not ref:continue
        if asset=="canvas" and items:continue
        defaults={"x":num(obj.get("x"),.5,-.3,1.3),"y":num(obj.get("y"),.5,-.3,1.3),"size":num(obj.get("size"),.30,.02,1.6),
          "opacity":num(obj.get("opacity"),1),"angle":num(obj.get("angle"),0,-60,60),"flutter":num(obj.get("flutter"),0) if asset=="butterfly" else 0}
        times=track(obj.get("keyframes"),defaults,{"x":(-.3,1.3),"y":(-.3,1.3),"size":(.02,1.6),"opacity":(0,1),"angle":(-60,60),"flutter":(0,1)},duration,min_gap=1 if age=="3-5" else .7,rates={"x":.30,"y":.30,"size":.30,"angle":35,"opacity":1.2,"flutter":1.0})
        start=num(obj.get("start"),0,0,duration);end=num(obj.get("end"),duration,0,duration)
        if end-start<(.8 if age=="3-5" else .6):continue
        items.append({"name":str(obj.get("name",asset))[:60],"asset":asset,"shapes":shapes,**({"ref":ref} if ref else {}),"start":start,"end":end,**defaults,"keyframes":times,"acting":character.validate(obj.get("acting"),duration,age) if asset in ("mascot","mascot_shadow") else []})
    if not items:return None
    camera=track(raw.get("camera"),{"x":.5,"y":.5,"zoom":1},{"x":(0,1),"y":(0,1),"zoom":(1,1.45 if age=="3-5" else 1.65)},duration,min_gap=1.4,rates={"x":.18,"y":.18,"zoom":.18})
    return {"background":color(raw.get("background"),DEFAULT_BG) or DEFAULT_BG,"items":items,"camera":camera,"intent":str(raw.get("intent",""))[:300],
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

def draw_vector(shapes):
    im=Image.new("RGBA",(640,640),(0,0,0,0));d=ImageDraw.Draw(im);n=640
    for shape in shapes:
        kind=shape["kind"];fill=shape["fill"];stroke=shape["stroke"];width=max(1,round(n*shape["stroke_width"]))
        if kind in ("line","polygon"):
            pts=[(round(x*n),round(y*n)) for x,y in shape["points"]]
            if kind=="line":d.line(pts,fill=stroke or fill,width=width,joint="curve")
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

class PreparedWorld:
    def __init__(self,spec,artwork=None,image=None):
        self.spec=spec
        self.sprites=[]
        self._static_cache={}
        for item in spec["items"]:
            if item.get("ref"):
                item={**item,"shapes":(artwork or {})[item["ref"]]["shapes"]}
            if item["asset"] in ("vector","canvas"):art=draw_vector(item["shapes"])
            elif item["asset"] in ("mascot","mascot_shadow"):art=None
            elif item["asset"]=="image":
                if image is None:raise ValueError("Directed storybook world needs the scene image")
                with Image.open(image) as source:art=source.convert("RGBA")
                art.thumbnail((1600,1600),Image.Resampling.LANCZOS)
            else:art=illustration.prop_art(item["asset"],None)
            self.sprites.append((item,art))

    def frame(self,scene,t,seconds,size,talking=False):
        output_size=size
        left,top,w,h=composition_box(size,self.spec.get("frame_format"))
        size=(w,h);u=min(w,h)
        im=Image.new("RGBA",size,self.spec["background"])
        # If real voice extends shot length, keep the last planned composition visible.
        original=scene["duration"];t=min(t,max(0,original-.001))
        for item,art in self.sprites:
            if not item["start"]<=t<item["end"]:continue
            p=at(item["keyframes"],t)
            if item["asset"]=="canvas":
                cache_key=(id(item),size)
                if cache_key not in self._static_cache:
                    self._static_cache[cache_key]=art.resize(size,Image.Resampling.BICUBIC)
                im.alpha_composite(self._static_cache[cache_key]);continue
            if item["asset"] in ("mascot","mascot_shadow"):
                art=character.render(t,character.at(item["acting"],t),talking) if item.get("acting") else illustration.mascot(t,talking,ground=False)
            if item["asset"]=="butterfly" and any(k.get("flutter",0)>0 for k in item["keyframes"]):art=character.butterfly(t,p["flutter"])
            if item["asset"]=="mascot_shadow":
                # Use the same character pose for a stylized flattened projection on the ground.
                alpha=art.getchannel("A")
                alpha=alpha.crop(alpha.getbbox()).rotate(-90,expand=True).resize((480,160),Image.Resampling.LANCZOS)
                art=Image.new("RGBA",alpha.size,"#536a60");art.putalpha(alpha)
            if art is None or p["opacity"]<=0:continue
            px=p["size"]*u;scale=px/max(art.width,art.height)
            if item["asset"] not in ("mascot","mascot_shadow") and not (item["asset"]=="butterfly" and p.get("flutter",0)>0) and len(item["keyframes"])==1:
                cache_key=(id(item),size)
                if cache_key not in self._static_cache:
                    layer=Image.new("RGBA",size,(0,0,0,0))
                    motion.composite(layer,art,(p["x"]*w,p["y"]*h),scale,(0,0,1,p["opacity"],p["angle"],1))
                    if len(self._static_cache)>=16:self._static_cache.clear()
                    self._static_cache[cache_key]=layer
                im.alpha_composite(self._static_cache[cache_key])
            else:
                motion.composite(im,art,(p["x"]*w,p["y"]*h),scale,(0,0,1,p["opacity"],p["angle"],1))
        cam=at(self.spec["camera"],t)
        z=cam["zoom"]
        if z>1.001:
            cw,ch=w/z,h/z
            x=motion.clamp(cam["x"]*w-cw/2,0,w-cw);y=motion.clamp(cam["y"]*h-ch/2,0,h-ch)
            im=im.resize(size,Image.Resampling.BICUBIC,box=(x,y,x+cw,y+ch))
        if size!=output_size:
            stage=Image.new("RGBA",output_size,self.spec["background"]);stage.alpha_composite(im,(left,top));im=stage
        w,h=output_size;u=min(w,h)
        # Text and captions belong to a stable screen-space HUD, never the moving camera.
        d=ImageDraw.Draw(im);pad=int(u*.065);label=str(scene.get("headline","")).strip()
        bg=self.spec["background"]
        luminance=sum(int(bg[i:i+2],16)*c for i,c in [(1,.2126),(3,.7152),(5,.0722)])
        fg="#fff3de" if luminance<130 else "#344734"
        backdrop="#35494a" if luminance<130 else "#f8f3df"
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
        return im.convert("RGB")
