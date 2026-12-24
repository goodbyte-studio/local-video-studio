"""Safe declarative 2D scenes. Data-only sprites/keyframes; no SVG or script execution."""
import math
import re
from PIL import Image, ImageDraw
import illustration
import motion

COLORS=re.compile(r"^#[0-9a-fA-F]{6}$")
KINDS=("ellipse","rect","roundrect","line","polygon","arc","text")
DEFAULT_BG="#132b3c"

def color(value,default):
    if value=="none":return None
    return value if isinstance(value,str) and COLORS.fullmatch(value) else default

def num(v,d=0,lo=0,hi=1):return motion.number(v,d,lo,hi)
def bounded_list(v,max_count):return v[:max_count] if isinstance(v,list) else []

def clean_shapes(shapes):
    result=[]
    for raw in bounded_list(shapes,40):
        if not isinstance(raw,dict) or raw.get("kind") not in KINDS:continue
        kind=raw["kind"]
        shape={"kind":kind,"fill":color(raw.get("fill"),"#f7ead2"),"stroke":color(raw.get("stroke"),None),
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

def validate(raw,duration):
    if not isinstance(raw,dict):return None
    items=[]
    for obj in bounded_list(raw.get("items"),16):
        if not isinstance(obj,dict):continue
        asset=obj.get("asset")
        if not isinstance(asset,str) or asset not in illustration.PROPS+("presenter","vector") or asset in ("auto","none","custom"):continue
        shapes=clean_shapes(obj.get("shapes")) if asset=="vector" else []
        if asset=="vector" and not shapes:continue
        defaults={"x":num(obj.get("x"),.5,-.3,1.3),"y":num(obj.get("y"),.5,-.3,1.3),"size":num(obj.get("size"),.30,.02,1.6),
          "opacity":num(obj.get("opacity"),1),"angle":num(obj.get("angle"),0,-720,720)}
        times=track(obj.get("keyframes"),defaults,{"x":(-.3,1.3),"y":(-.3,1.3),"size":(.02,1.6),"opacity":(0,1),"angle":(-720,720)},duration)
        start=num(obj.get("start"),0,0,duration);end=num(obj.get("end"),duration,0,duration)
        if end<=start:continue
        items.append({"name":str(obj.get("name",asset))[:60],"asset":asset,"shapes":shapes,"start":start,"end":end,**defaults,"keyframes":times})
    if not items:return None
    camera=track(raw.get("camera"),{"x":.5,"y":.5,"zoom":1},{"x":(0,1),"y":(0,1),"zoom":(1,2.4)},duration)
    return {"background":color(raw.get("background"),DEFAULT_BG) or DEFAULT_BG,"items":items,"camera":camera,"intent":str(raw.get("intent",""))[:300]}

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
    def __init__(self,spec):
        self.spec=spec
        self.sprites=[]
        for item in spec["items"]:
            if item["asset"]=="vector":art=draw_vector(item["shapes"])
            elif item["asset"]=="presenter":art=None
            else:art=illustration.prop_art(item["asset"],None)
            self.sprites.append((item,art))

    def frame(self,scene,t,seconds,size,talking=False):
        w,h=size;u=min(w,h)
        im=Image.new("RGBA",size,self.spec["background"])
        # If real voice extends shot length, keep the last planned composition visible.
        original=scene["duration"];t=min(t,max(0,original-.001))
        for item,art in self.sprites:
            if not item["start"]<=t<item["end"]:continue
            p=at(item["keyframes"],t)
            if item["asset"]=="presenter":art=illustration.presenter(t,talking)
            if art is None or p["opacity"]<=0:continue
            px=p["size"]*u;scale=px/max(art.width,art.height)
            motion.composite(im,art,(p["x"]*w,p["y"]*h),scale,(0,0,1,p["opacity"],p["angle"],1))
        cam=at(self.spec["camera"],t)
        z=cam["zoom"]
        if z>1.001:
            cw,ch=w/z,h/z
            x=motion.clamp(cam["x"]*w-cw/2,0,w-cw);y=motion.clamp(cam["y"]*h-ch/2,0,h-ch)
            im=im.resize(size,Image.Resampling.BICUBIC,box=(x,y,x+cw,y+ch))
        # Text and captions belong to a stable screen-space HUD, never the moving camera.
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
        return im.convert("RGB")
