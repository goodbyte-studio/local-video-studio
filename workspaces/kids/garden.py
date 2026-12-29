"""Continuous educational garden scene — layered, consistent proportions, real growth beats."""
import math
from PIL import Image,ImageDraw
import illustration
import motion

ACTIONS=("seed","rain","root","sprout","bloom")
FRAMINGS=("auto","wide","detail")

def smooth(t):return motion.easing(t,"smooth")

def camera_box(size, subject, act, p, framing="auto"):
    """Purposeful, bounded framing; a detail view is a crop of the same world."""
    w,h=size
    if framing=="wide":zoom=1
    elif framing=="detail":zoom=1.65
    elif act=="rain":zoom=1+.75*smooth((p-.32)/.60)
    elif act=="root":zoom=1.75
    elif act=="sprout":zoom=1.75-.75*smooth((p-.08)/.85)
    else:zoom=1
    cw,ch=w/zoom,h/zoom
    x,y=subject
    left=motion.clamp(x-cw/2,0,w-cw)
    top=motion.clamp(y-ch/2,0,h-ch)
    return (round(left),round(top),round(left+cw),round(top+ch))

def render(scene,t,seconds,size,index,total,talking=False):
    w,h=size;u=min(w,h);wide=w>h;p=motion.clamp(t/max(seconds,.001));act=scene.get("action","seed")
    im=Image.new("RGBA",size,"#dceff0");d=ImageDraw.Draw(im)
    soil=int(h*.63);x=int(w*.64 if wide else w*.55);seed_y=soil+int(u*.065)
    # One fixed world and consistent scale, rather than an isolated object on a colored circle.
    d.ellipse((int(w*.08),int(h*.37),int(w*.75),int(h*.79)),fill="#d0e2c7")
    d.ellipse((int(w*.45),int(h*.35),int(w*1.12),int(h*.78)),fill="#c4d9b4")
    # Sun and roomy clouds remain above ground and are substantially larger than the seed.
    sun_x,sun_y=int(w*.83),int(h*.22);r=int(u*.09)
    for a in range(0,360,45):
        rad=math.radians(a);d.line((sun_x+int(r*1.16*math.cos(rad)),sun_y+int(r*1.16*math.sin(rad)),sun_x+int(r*1.35*math.cos(rad)),sun_y+int(r*1.35*math.sin(rad))),fill="#edb75d",width=max(2,int(u*.006)))
    d.ellipse((sun_x-r,sun_y-r,sun_x+r,sun_y+r),fill="#f9d87d",outline="#e3ae57",width=max(2,int(u*.004)))
    # The rain cloud slides gradually away in the sprout and bloom, not via unrelated fades.
    shift=(0 if act in ("seed","rain","root") else smooth(p)*.12 if act=="sprout" else .12)
    cx=x-int(w*shift);cy=int(h*.24);cw=int(u*.36);ch=int(u*.115)
    d.rounded_rectangle((cx-cw//2,cy,cx+cw//2,cy+ch),radius=ch//2,fill="#b3ccd1")
    for dx,ry,rr in ((-.29,-.35,.25),(-.06,-.56,.35),(.23,-.28,.27)):
        rr=int(cw*rr);xx=cx+int(cw*dx);yy=cy+int(ch*ry)
        d.ellipse((xx-rr//2,yy-rr//2,xx+rr//2,yy+rr//2),fill="#b3ccd1")
    d.rectangle((0,soil,w,h),fill="#b58362")
    d.rectangle((0,soil,w,soil+int(u*.028)),fill="#7ca36c")
    d.rectangle((0,soil+int(u*.14),w,h),fill="#a67859")
    # Small earthy texture, fixed from shot to shot.
    for i in range(22):
        xx=int((i*.117%1)*w);yy=soil+int((.07+(i*.071%0.18))*u)
        d.ellipse((xx,yy,xx+max(3,int(u*.009)),yy+max(2,int(u*.005))),fill="#c69a77")
    # Damp soil follows the water, not a disconnected rain icon. It persists into growth.
    moisture=0 if act=="seed" else smooth((p-.12)/.65) if act=="rain" else 1
    if moisture>0:
        radius=int(u*(.035+.10*moisture)); depth=int(u*(.04+.09*moisture))
        d.ellipse((x-radius,soil+int(u*.018),x+radius,soil+depth),fill="#936d50")
        for i in range(6):
            phase=(t*.54+i*.19)%1
            if act=="rain" and p<.16+i*.045:continue
            xx=x+int(u*.055*math.sin(i*2.1)*(1-phase*.7))
            yy=soil+int(u*.027+phase*u*.079)
            if act=="rain" and yy>soil+depth:continue
            rr=max(2,int(u*.004))
            d.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),fill="#7fb7c5")
    if act=="rain":
        for i in range(10):
            phase=((t*.78+i*.19)%1);drop_x=cx+int(((i*.37%1)-.5)*cw*.84);drop_y=cy+ch+int(phase*(soil-cy-ch))
            rr=max(3,int(u*.006));d.line((drop_x,drop_y-rr*3,drop_x,drop_y+rr),fill="#579ebc",width=rr)
    seed_r=int(u*.024*(1+(.38*moisture)))
    # A root grows downward first; the shoot follows after it, preserving the final plant state.
    root_progress=0 if act in ("seed","rain") else smooth((p-.12)/.80) if act=="root" else 1
    stem_progress=0 if act in ("seed","rain","root") else smooth((p-.10)/.78) if act=="sprout" else 1
    # Older imported storyboards may have one combined root-and-shoot shot.
    if act=="sprout" and not scene.get("root_already_shown",False):
        root_progress=smooth(p*2.2)
        stem_progress=smooth((p-.32)/.68)
    bloom_progress=smooth((p-.18)/.75) if act=="bloom" else 0
    if root_progress>0:
        dy=int(u*.18*root_progress)
        pts=[(x,seed_y),(x+int(u*.018*root_progress),seed_y+dy*.38),(x-int(u*.018*root_progress),seed_y+dy*.73),(x+int(u*.013*root_progress),seed_y+dy)]
        d.line(pts,fill="#f3d7ad",width=max(3,int(u*.008)),joint="curve")
        if root_progress>.5:
            branch=smooth((root_progress-.5)/.5)
            d.line((x,seed_y+dy*.45,x-int(u*.075)*branch,seed_y+dy*(.45+.17*branch)),fill="#e8c8a0",width=max(2,int(u*.004)))
            d.line((x,seed_y+dy*.70,x+int(u*.065)*branch,seed_y+dy*(.70+.20*branch)),fill="#e8c8a0",width=max(2,int(u*.004)))
    d.ellipse((x-seed_r,seed_y-seed_r*.7,x+seed_r,seed_y+seed_r*.7),fill="#d4a06b" if act in ("sprout","bloom") else "#e8b76b",outline="#81573e",width=max(2,int(u*.004)))
    d.arc((x-seed_r*.7,seed_y-seed_r*.5,x+seed_r*.7,seed_y+seed_r*.5),210,335,fill="#aa764b",width=2)
    if stem_progress>0:
        height=int(u*.26*stem_progress);y=soil-height
        d.line((x,seed_y,x,soil,x-int(u*.012)*stem_progress,y),fill="#428453",width=max(4,int(u*.012)),joint="curve")
        if stem_progress>.25:
            k=motion.clamp((stem_progress-.25)/.75)
            for sign,offset in ((-1,.55),(1,.82)):
                ly=soil-int(height*offset);lw=int(u*.115*k);lh=int(u*.048*k)
                box=(min(x,x+sign*lw),ly-lh,max(x,x+sign*lw),ly+lh)
                d.ellipse(box,fill="#73b66e",outline="#4c8b57",width=max(2,int(u*.003)))
                d.line((x,ly,x+sign*lw,ly-int(lh*.35)),fill="#4c8b57",width=max(1,int(u*.003)))
        if bloom_progress>0:
            cx2=x-int(u*.012);cy2=y
            petal=int(u*.036*bloom_progress);pr=int(u*.042*bloom_progress)
            for a in range(0,360,60):
                a=math.radians(a);xx=cx2+pr*math.cos(a);yy=cy2+pr*math.sin(a)
                d.ellipse((xx-petal,yy-petal,xx+petal,yy+petal),fill="#f4c574",outline="#c68f4e",width=max(1,int(u*.003)))
            d.ellipse((cx2-petal*.75,cy2-petal*.75,cx2+petal*.75,cy2+petal*.75),fill="#df9954",outline="#bd8247",width=2)
    # Presenter is a deliberate opening/closing cameo, not a repeated overlay in every shot.
    if scene.get("presenter",False):
        # A character approaches the seed in the opening; then waits beside the flower.
        approach=smooth((p-.05)/.52) if act=="seed" else 1
        walk=math.sin(approach*math.pi*6)**2 * math.sin(approach*math.pi) if act=="seed" else 0
        center=(w*(.20+.19*approach),soil-u*.42/2+u*.02-u*.016*walk)
        illustration.place(im,illustration.mascot(t,talking),center,u*.42/480)
    # Crop only the world, not typography. The seed/root remains at a readable focal point.
    box=camera_box(size,(x,seed_y+int(u*.025)),act,p,scene.get("garden_framing","auto"))
    if box!=(0,0,w,h):
        im=im.crop(box).resize(size,Image.Resampling.BICUBIC)
    d=ImageDraw.Draw(im);pad=int(u*.055)
    label="LITTLE DISCOVERIES";lf=illustration.font(max(13,int(u*.024)),True)
    text=str(scene.get("headline",""));f=illustration.font(max(22,int(u*.045)),True)
    text=text[:65]
    while text and d.textlength(text,font=f)>w-3*pad:
        text=text[:-1]
    boxw=max(d.textlength(label,font=lf),d.textlength(text,font=f))+pad
    d.rounded_rectangle((pad//2,pad//2,pad//2+boxw,pad+int(u*.095)),radius=int(u*.018),fill="#f8f3df")
    d.text((pad,pad*.72),label,font=lf,fill="#587152")
    d.text((pad,pad+int(u*.022)),text,font=f,fill="#344734")
    d.rectangle((pad,h-12,w-pad,h-8),fill="#e1c9a4");d.rectangle((pad,h-12,pad+int((w-2*pad)*(index+1)/total),h-8),fill="#7ca36c")
    return im.convert("RGB")
