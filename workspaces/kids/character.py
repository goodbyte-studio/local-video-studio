"""A small, original 2D rabbit rig. Poses interpolate, not cross-fade."""
from PIL import Image, ImageDraw
import motion

# Head tilt (degrees), bob (pixels), gaze, right hand x/y, left hand x/y, smile.
POSES = {
    "rest": (0,0,0,258,380,87,380,.5),
    "notice": (-8,-5,1,275,340,90,375,.25),
    "curious": (-12,16,1,224,280,95,365,.22),
    "reach": (-5,4,1,321,263,90,370,.45),
    "wait": (-4,18,1,212,372,134,372,.25),
    "delighted": (5,-6,1,290,280,49,294,1),
    "goodbye": (5,0,1,308,230,93,373,.8),
}

def validate(raw,duration,age):
    # Sorted, bounded named poses; no arbitrary geometry and no rapid pose cuts.
    if not isinstance(raw,list) or not raw:return []
    points={0.0:"rest"}
    for row in raw[:12]:
        if not isinstance(row,dict) or not isinstance(row.get("pose"),str) or row["pose"] not in POSES:continue
        points[motion.number(row.get("t"),0,0,duration)]=row["pose"]
    out=[]
    for t,p in sorted(points.items()):
        if out and t-out[-1]["t"]<(1.2 if age=="3-5" else .8):continue
        out.append({"t":t,"pose":p})
    return out

def at(points,t):
    if not points:return POSES["rest"]
    for a,b in zip(points,points[1:]):
        if a["t"]<=t<b["t"]:
            f=motion.easing((t-a["t"])/(b["t"]-a["t"]))
            return tuple(x+(y-x)*f for x,y in zip(POSES[a["pose"]],POSES[b["pose"]]))
    return POSES[points[-1]["pose"]]

def render(t,pose,talking=False):
    tilt,bob,gaze,rx,ry,lx,ly,smile=pose
    im=Image.new("RGBA",(340,480));d=ImageDraw.Draw(im)
    ink="#6a4a4a";fur="#f8d8c1";pink="#eaa6b2";teal="#8cc3ab"
    # Fixed feet; body compresses a little when the rabbit leans to look.
    d.ellipse((82,252+bob,256,436),fill=teal,outline=ink,width=4)
    for x in (97,193):
        d.ellipse((x,407,x+56,450),fill=fur,outline=ink,width=3)
    d.rounded_rectangle((143,313+bob*.45,197,362+bob*.45),radius=11,fill="#f4d994",outline=ink,width=3)
    for x in (151,182):d.ellipse((x,285+bob*.7,x+13,298+bob*.7),fill="#f4d994")
    # Elbows move between shoulder and mitten; no perpetual waving.
    for sx,hx,hy,side in [(242,rx,ry,1),(99,lx,ly,-1)]:
        sy=291+bob*.65
        ex=(sx+hx)/2+side*12;ey=(sy+hy)/2+19
        pts=[(sx,sy),(ex,ey),(hx,hy)]
        d.line(pts,fill=ink,width=26,joint="curve");d.line(pts,fill=fur,width=18,joint="curve")
        d.ellipse((hx-15,hy-14,hx+15,hy+14),fill=fur,outline=ink,width=3)
    head=Image.new("RGBA",im.size);h=ImageDraw.Draw(head)
    for x,y in [(105,22),(190,16)]:
        h.rounded_rectangle((x,y,x+48,y+147),radius=24,fill=fur,outline=ink,width=4)
        h.rounded_rectangle((x+13,y+16,x+35,y+108),radius=11,fill=pink)
    h.ellipse((77,116,266,287),fill=fur,outline=ink,width=4)
    h.ellipse((99,211,125,228),fill=pink);h.ellipse((219,211,245,228),fill=pink)
    for x in (135,207):
        if t%5>4.85:h.line((x-8,190,x+8,190),fill=ink,width=3)
        else:
            h.ellipse((x-11,176,x+11,201),fill="#fff8e9",outline=ink,width=2)
            shift=5*gaze
            h.ellipse((x-6+shift,180,x+6+shift,198),fill=ink)
            h.ellipse((x-3+shift,181,x+shift,184),fill="#fffaf0")
    h.polygon([(163,207),(179,207),(171,216)],fill="#b87780")
    if talking and int(t*6)%3:h.ellipse((160,221,182,234),fill=ink)
    else:
        # A small arc becomes a broad smile without switching the face art.
        h.arc((153,215-5*smile,190,226+13*smile),0,180,fill=ink,width=3)
    head=head.rotate(tilt,Image.Resampling.BICUBIC,center=(171,250))
    im.alpha_composite(head,(0,round(bob)))
    return im

def butterfly(t,flutter=0):
    """Original wings articulate around the body; zero flutter holds a resting pose."""
    import math
    im=Image.new("RGBA",(480,400));d=ImageDraw.Draw(im)
    spread=1-flutter*(.26+.20*math.cos(2*math.pi*.9*t))
    ink="#875d73"
    for side in (-1,1):
        def oval(a,b,y0,y1,fill,outline=None,width=4):
            x0=240+side*a*spread;x1=240+side*b*spread
            d.ellipse((min(x0,x1),y0,max(x0,x1),y1),fill=fill,outline=outline,width=width)
        oval(7,163,72,215,"#f2bc83",ink)
        oval(12,137,184,319,"#e7a8bf",ink)
        oval(55,98,112,153,"#fff0c7")
        oval(43,77,243,276,"#fff0c7")
    d.rounded_rectangle((223,130,257,283),radius=17,fill=ink)
    d.arc((192,78,239,157),190,350,fill=ink,width=4)
    d.arc((242,78,289,157),190,350,fill=ink,width=4)
    return im
