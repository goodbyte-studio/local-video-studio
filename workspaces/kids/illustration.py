"""Original vector-style props and a simple animated presenter, rendered with Pillow."""
import math
import motion
from PIL import Image, ImageDraw, ImageFont, ImageOps

PROPS=("auto","pyramid","computer","phone","book","chart","globe","satellite","clock","map","seed","plant","sun","raincloud","butterfly","custom","none")
INK="#152a35"
PAPER="#f4efe5"
GREEN="#25695e"
GOLD="#e9ad55"
RED="#d07857"

def font(size,bold=False):
    for name in ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf","C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf"):
        try: return ImageFont.truetype(name,size)
        except OSError: pass
    return ImageFont.load_default(size=size)

def infer_prop(scene):
    prop=scene.get("prop","auto")
    if prop in PROPS and prop!="auto": return prop
    text=(" ".join(str(scene.get(k,"")) for k in ("headline","narration","visual_prompt"))).lower()
    for kind,keys in [("seed",("seed",)),("plant",("plant","flower","grow")),("sun",("sunlight","sun")),("raincloud",("rain","cloud","water")),("butterfly",("butterfly","caterpillar")),("satellite",("satellite","orbit","gps signal")),("clock",("clock","time dilation","microsecond")),("map",("map","navigation","directions")),("pyramid",("pyramid","egypt","pharaoh")),("computer",("computer","laptop","processor","software","coding")),("phone",("phone","mobile","smartphone")),("book",("book","writing","novel","library")),("chart",("chart","growth","data","statistics","money")),("globe",("earth","world","planet","globe"))]:
        if any(k in text for k in keys): return kind
    return "none"

def prop_art(kind, path=None):
    im=Image.new("RGBA",(480,400),(0,0,0,0));d=ImageDraw.Draw(im)
    if path:
        source=Image.open(path).convert("RGBA")
        source.thumbnail((450,365));im.alpha_composite(source,((480-source.width)//2,(400-source.height)//2));return im
    if kind=="pyramid":
        d.ellipse((30,305,450,367),fill="#ded2b8");d.ellipse((296,42,382,128),fill=GOLD)
        d.polygon([(32,311),(170,93),(286,311)],fill="#d3a15e",outline=INK,width=5)
        d.polygon([(170,93),(286,311),(336,285)],fill="#a66b44",outline=INK,width=5)
        d.polygon([(166,325),(328,133),(450,325)],fill="#efd094",outline=INK,width=5)
        d.polygon([(328,133),(450,325),(476,296)],fill="#bc8955",outline=INK,width=5)
        for yy in (246,271,296):
            end=int(328+(450-328)*(yy-133)/(325-133));start=int(328-(328-166)*(yy-133)/(325-133));d.line((start,yy,end,yy),fill="#a77346",width=3)
    elif kind in ("computer","phone"):
        if kind=="computer":
            d.rounded_rectangle((61,56,418,296),radius=22,fill=INK);d.rounded_rectangle((78,74,401,277),radius=13,fill="#9cc2b2")
            d.rounded_rectangle((99,95,381,257),radius=8,fill="#f2e7c9")
            d.line((125,125,178,125),fill=RED,width=10); d.line((125,151,320,151),fill=GREEN,width=8)
            d.line((125,179,286,179),fill="#a8b6a7",width=8);d.line((125,207,342,207),fill="#a8b6a7",width=8)
            d.polygon([(61,297),(418,297),(460,346),(20,346)],fill="#c6b8a2",outline=INK,width=4);d.rounded_rectangle((171,308,308,331),radius=5,fill=GREEN)
        else:
            d.rounded_rectangle((140,28,340,372),radius=35,fill=INK);d.rounded_rectangle((154,43,326,356),radius=25,fill="#9cc2b2");d.rounded_rectangle((168,82,312,245),radius=14,fill=PAPER)
            for r,c in [(0,0),(0,1),(1,0),(1,1)]:d.rounded_rectangle((185+c*60,104+r*60,230+c*60,149+r*60),radius=8,fill=[GOLD,GREEN,RED,"#998ea3"][r*2+c])
            d.rounded_rectangle((210,51,270,61),radius=5,fill=INK)
    elif kind=="book":
        d.polygon([(52,107),(232,128),(240,341),(48,311)],fill="#f8d8a5",outline=INK,width=5)
        d.polygon([(232,128),(425,92),(432,303),(240,341)],fill=PAPER,outline=INK,width=5);d.line((232,128,240,341),fill=INK,width=6)
        for i in range(5):
            d.line((85,149+i*27,205,163+i*27),fill="#9c805f",width=5);d.line((266,162+i*27,392,140+i*27),fill="#8d9d89",width=5)
    elif kind=="chart":
        d.rounded_rectangle((40,45,440,347),radius=24,fill=PAPER,outline=INK,width=5);d.line((87,302,403,302),fill=INK,width=5)
        for i,(height,color) in enumerate([(90,RED),(140,GOLD),(205,GREEN)]):d.rounded_rectangle((125+i*90,302-height,185+i*90,301),radius=8,fill=color)
        d.line((120,190,215,149,305,102,380,67),fill=INK,width=7);d.polygon([(380,67),(346,76),(369,98)],fill=INK)
    elif kind=="seed":
        d.rounded_rectangle((35,219,445,352),radius=42,fill="#b98260");d.rounded_rectangle((35,202,445,253),radius=24,fill="#deb394")
        d.ellipse((185,126,294,235),fill="#e1ab65",outline="#5f483e",width=5)
        d.arc((199,138,280,224),230,90,fill="#8c6042",width=4)
        d.ellipse((112,279,126,291),fill="#f4d3a4");d.ellipse((354,302,368,314),fill="#f4d3a4")
    elif kind=="plant":
        d.ellipse((74,321,406,366),fill="#ead3b0")
        d.rounded_rectangle((120,260,359,350),radius=25,fill="#cf8c65",outline="#5f483e",width=4)
        d.line((240,281,240,115),fill="#397c5a",width=15)
        d.ellipse((115,132,242,213),fill="#7dbd7a",outline="#397c5a",width=3);d.line((240,190,138,149),fill="#397c5a",width=4)
        d.ellipse((238,93,363,171),fill="#64a96c",outline="#397c5a",width=3);d.line((243,151,343,108),fill="#397c5a",width=4)
        for a in range(0,360,60):
            x=240+42*math.cos(math.radians(a));y=82+42*math.sin(math.radians(a))
            d.ellipse((x-30,y-30,x+30,y+30),fill="#f4ba71",outline="#a97b42",width=2)
        d.ellipse((215,57,265,107),fill="#d98c50",outline="#a97b42",width=3)
    elif kind=="sun":
        cx,cy=240,191
        for a in range(0,360,30):
            q=math.radians(a);d.line((cx+126*math.cos(q),cy+126*math.sin(q),cx+158*math.cos(q),cy+158*math.sin(q)),fill="#f2a94d",width=12)
        d.ellipse((123,74,357,308),fill="#ffdc78",outline="#dca24d",width=5)
        d.ellipse((180,165,193,180),fill="#5f483e");d.ellipse((287,165,300,180),fill="#5f483e");d.arc((212,182,269,216),0,180,fill="#5f483e",width=4)
    elif kind=="raincloud":
        d.rounded_rectangle((62,122,418,232),radius=49,fill="#a4cce8")
        for box in ((76,91,196,219),(157,55,321,219),(280,91,400,219)):d.ellipse(box,fill="#b9d9ec")
        for x,y in ((136,253),(236,269),(342,246),(192,324),(291,328)):
            d.polygon([(x,y-12),(x-15,y+16),(x+15,y+16)],fill="#6baed8");d.ellipse((x-15,y+7,x+15,y+32),fill="#6baed8")
    elif kind=="butterfly":
        d.ellipse((77,72,234,210),fill="#f2bc83",outline="#875d73",width=4);d.ellipse((246,72,403,210),fill="#f2bc83",outline="#875d73",width=4)
        d.ellipse((103,185,234,319),fill="#e7a8bf",outline="#875d73",width=4);d.ellipse((246,185,377,319),fill="#e7a8bf",outline="#875d73",width=4)
        d.rounded_rectangle((223,130,257,283),radius=17,fill="#875d73");d.arc((192,78,239,157),190,350,fill="#875d73",width=4);d.arc((242,78,289,157),190,350,fill="#875d73",width=4)
        for x,y in ((140,132),(335,132),(160,254),(320,254)):d.ellipse((x-14,y-14,x+14,y+14),fill="#fff0c7")
    elif kind=="satellite":
        # Satellite hardware is generic illustrative geometry, not a real design.
        d.ellipse((36,311,441,358),fill="#d6e2e1")
        for i in range(3):
            d.arc((100-i*28,60-i*16,380+i*28,335+i*16),202,342,fill="#80aaa7",width=3)
        d.rounded_rectangle((185,110,293,269),radius=18,fill="#d9ad65",outline=INK,width=5)
        d.rounded_rectangle((207,145,271,237),radius=8,fill="#f2d799",outline=INK,width=3)
        d.line((185,173,116,173),fill=INK,width=13);d.line((293,173,364,173),fill=INK,width=13)
        for x in (24,350):
            d.rounded_rectangle((x,112,x+107,250),radius=10,fill="#2f657b",outline=INK,width=4)
            for i in range(1,3):d.line((x+i*35,119,x+i*35,243),fill="#9ebfc4",width=2)
            for i in range(1,4):d.line((x+7,112+i*34,x+100,112+i*34),fill="#9ebfc4",width=2)
        d.ellipse((195,70,283,143),fill="#f4efe5",outline=INK,width=5)
        d.arc((186,65,292,149),180,345,fill=INK,width=4)
        d.line((239,106,267,55),fill=INK,width=6);d.ellipse((260,45,275,60),fill=RED)
        d.line((239,270,239,315),fill=INK,width=4)
    elif kind=="clock":
        d.ellipse((102,55,392,345),fill="#c6d7d8")
        d.ellipse((88,41,378,331),fill=PAPER,outline=INK,width=6)
        d.ellipse((106,59,360,313),outline="#b2c3be",width=3)
        cx,cy=233,186
        for i in range(12):
            a=i*math.tau/12-math.pi/2;r1=103 if i%3==0 else 112;r2=119
            d.line((cx+r1*math.cos(a),cy+r1*math.sin(a),cx+r2*math.cos(a),cy+r2*math.sin(a)),fill=INK,width=5 if i%3==0 else 2)
        d.line((cx,cy,285,137),fill=GREEN,width=14);d.line((cx,cy,197,89),fill=INK,width=8)
        d.line((cx,cy,313,228),fill=RED,width=4);d.ellipse((cx-8,cy-8,cx+8,cy+8),fill=INK)
        d.rounded_rectangle((185,263,286,293),radius=9,fill="#e5dac1");d.text((207,269),"TIME",font=font(15,True),fill=INK)
    elif kind=="map":
        d.rounded_rectangle((52,54,428,344),radius=24,fill="#d8e6df",outline=INK,width=5)
        blocks=[(74,71,180,141),(206,71,406,141),(74,166,149,241),(175,166,296,241),(322,166,406,320),(74,266,296,320)]
        for i,b in enumerate(blocks):d.rounded_rectangle(b,radius=10,fill="#c0d1b1" if i%2 else "#f5e6bf")
        for pts in [[(53,153),(427,153)],[(163,55),(163,344)],[(308,53),(308,343)],[(53,253),(427,253)]]:
            d.line(pts,fill=PAPER,width=16)
        route=[(93,291),(164,291),(164,154),(309,154),(309,97),(372,97)]
        d.line(route,fill=GREEN,width=12,joint="curve")
        d.ellipse((80,278,106,304),fill=PAPER,outline=GREEN,width=5)
        d.polygon([(372,132),(346,97),(398,97)],fill=RED,outline=INK,width=3);d.ellipse((345,70,399,124),fill=RED,outline=INK,width=3);d.ellipse((363,87,381,105),fill=PAPER)
    elif kind=="globe":
        d.ellipse((88,38,392,342),fill="#83b7b2",outline=INK,width=6)
        d.polygon([(132,103),(183,70),(229,114),(206,160),(157,177),(153,228),(107,192)],fill=GREEN)
        d.polygon([(284,74),(354,113),(369,173),(319,181),(296,237),(254,220),(229,167)],fill=GREEN)
        d.polygon([(230,220),(273,259),(248,317),(210,332),(197,261)],fill=GOLD)
        d.ellipse((165,41,315,339),outline="#f4efe5",width=3);d.line((90,190,390,190),fill=PAPER,width=3)
    return im

def presenter(t,talking=False):
    # Puppet gesture cycle. Mouth movement is a coarse rhythmic placeholder, not lip-sync.
    im=Image.new("RGBA",(340,480),(0,0,0,0));d=ImageDraw.Draw(im)
    d.ellipse((45,430,297,466),fill="#dcd5c5")
    d.rounded_rectangle((88,255,252,450),radius=45,fill=GREEN,outline=INK,width=5)
    d.polygon([(125,270),(167,312),(211,270)],fill=PAPER,outline=INK,width=3)
    # Arm moves toward the visual; hand is drawn as a single readable mitten.
    sway=round(math.sin(t*2.5)*12)
    d.line((236,300,286,335+sway,320,278+sway),fill=INK,width=28,joint="curve")
    d.line((236,300,286,335+sway,320,278+sway),fill="#489180",width=19,joint="curve")
    d.ellipse((304,263+sway,336,294+sway),fill="#dfaa83",outline=INK,width=3)
    d.line((103,304,71,369,122,390),fill=INK,width=26,joint="curve")
    d.line((103,304,71,369,122,390),fill="#489180",width=18,joint="curve")
    d.ellipse((110,376,139,403),fill="#dfaa83",outline=INK,width=3)
    d.rounded_rectangle((146,216,194,281),radius=17,fill="#c18c6a",outline=INK,width=3)
    d.ellipse((92,64,250,245),fill="#dfaa83",outline=INK,width=5)
    d.ellipse((77,145,105,185),fill="#dfaa83",outline=INK,width=3);d.ellipse((235,145,263,185),fill="#dfaa83",outline=INK,width=3)
    d.polygon([(88,126),(83,77),(126,38),(181,31),(225,48),(246,77),(253,134),(216,105),(177,81),(136,111)],fill=INK)
    blink=(t%4.1)>3.94
    for x in (132,202):
        if blink:d.line((x-7,156,x+7,156),fill=INK,width=3)
        else:d.ellipse((x-6,148,x+6,165),fill=INK)
    d.arc((160,157,187,188),0,100,fill="#a86f50",width=3)
    if talking and int(t*8)%3!=0:d.ellipse((155,199,191,215),fill=INK);d.arc((159,202,187,213),10,170,fill="#f1b1a0",width=3)
    else:d.arc((151,190,196,214),6,174,fill=INK,width=3)
    return im

def mascot(t,talking=False,ground=True):
    im=Image.new("RGBA",(340,480),(0,0,0,0));d=ImageDraw.Draw(im)
    if ground:d.ellipse((60,427,287,462),fill="#e9dcca")
    # Soft rabbit with long ears, soft-color overalls, and expressive eyes.
    outline="#6a4a4a";fur="#f8d8c1";pink="#eaa6b2";teal="#8cc3ab"
    d.rounded_rectangle((105,22,153,169),radius=24,fill=fur,outline=outline,width=4)
    d.rounded_rectangle((190,16,238,166),radius=24,fill=fur,outline=outline,width=4)
    d.rounded_rectangle((118,38,140,130),radius=11,fill=pink);d.rounded_rectangle((203,32,225,124),radius=11,fill=pink)
    d.ellipse((82,252,256,436),fill=teal,outline=outline,width=4)
    d.ellipse((97,407,153,450),fill=fur,outline=outline,width=3);d.ellipse((193,407,249,450),fill=fur,outline=outline,width=3)
    move=int(math.sin(t*1.8)*11)
    d.line((242,290,284,325+move,307,288+move),fill=outline,width=26,joint="curve")
    d.line((242,290,284,325+move,307,288+move),fill=fur,width=18,joint="curve")
    d.ellipse((292,274+move,324,303+move),fill=fur,outline=outline,width=3)
    d.line((99,285,72,346,102,371),fill=outline,width=25,joint="curve");d.line((99,285,72,346,102,371),fill=fur,width=17,joint="curve")
    d.ellipse((90,356,122,386),fill=fur,outline=outline,width=3)
    d.ellipse((77,116,266,287),fill=fur,outline=outline,width=4)
    d.ellipse((99,211,125,228),fill=pink);d.ellipse((219,211,245,228),fill=pink)
    for x in (135,207):
        if t%5>4.85:d.line((x-8,190,x+8,190),fill=outline,width=3)
        else:d.ellipse((x-7,180,x+7,199),fill=outline)
    d.polygon([(163,207),(179,207),(171,216)],fill="#b87780")
    if talking and int(t*6)%3:d.ellipse((159,220,183,235),fill=outline)
    else:d.arc((153,210,190,235),0,180,fill=outline,width=3)
    d.rounded_rectangle((143,313,197,362),radius=11,fill="#f4d994",outline=outline,width=3)
    d.ellipse((151,285,164,298),fill="#f4d994");d.ellipse((182,285,195,298),fill="#f4d994")
    return im

def place(layer,art,center,scale):
    if scale<=0:return
    size=(max(1,round(art.width*scale)),max(1,round(art.height*scale)))
    art=art.resize(size,Image.Resampling.BICUBIC)
    layer.alpha_composite(art,(round(center[0]-size[0]/2),round(center[1]-size[1]/2)))

def frame(scene,t,seconds,size,prop,photo,index,total,talking=False,objects=None):
    w,h=size
    paper,accent,circle,soft= {"editorial":(PAPER,GREEN,"#e5dac1","#d2c8b6"),"technical":("#edf2f4","#235a77","#dbe8eb","#c5d6df"),"playful":("#fff2de","#a64c53","#f2dbaf","#e9c3a5"),"storybook":("#fff5e4","#6c7250","#f4e2bc","#e6d4b5")}.get(scene.get("visual_style"),(PAPER,GREEN,"#e5dac1","#d2c8b6"))
    im=Image.new("RGBA",size,paper);d=ImageDraw.Draw(im)
    pad=round(w*.065);unit=min(w,h)
    wide=w>h
    center=(w*.72,h*.51) if wide else (w*.56,h*.40)
    zone=int(unit*(.27 if wide else .31));d.ellipse((center[0]-zone,center[1]-zone,center[0]+zone,center[1]+zone),fill=circle)
    unit=min(w,h)
    prop_scale=(unit*.69/480 if wide else w*.72/480)
    if scene.get("shot_type") in ("b-roll","detail"):
        center=(w*.5,h*.49)
        prop_scale*=1.22 if scene["shot_type"]=="detail" else 1.10
    if objects:
        positions={
          "primary":center,"secondary":(w*.77,h*.62 if wide else h*.51),
          "left":(w*.36,h*.43),"right":(w*.73,h*.43),"center":(w*.5,h*.43)
        }
        for cue,art in objects:
            anchor=positions[cue["position"]]
            factor=.63 if cue["position"]=="secondary" else 1
            motion.composite(im,art,anchor,prop_scale*factor,motion.layer_at(cue,t,unit))
    elif prop is not None:
        cue={"start":0,"end":seconds,"enter":"scale","exit":"cut","position":"primary","ease":"snappy","transition":.7,"scale":1}
        motion.composite(im,prop,center,prop_scale,motion.layer_at(cue,t,unit))
    if scene.get("presenter",True):
        host_center=(w*.25,h*.54) if wide else (w*.22,h*.63)
        host_scale=(unit*.49/480 if wide else w*.50/480)
        host_cue={"start":0,"end":seconds,"enter":scene.get("host_enter","rise"),"exit":scene.get("host_exit","cut"),"ease":"smooth","transition":.55,"scale":1}
        motion.composite(im,mascot(t,talking),(host_center[0],host_center[1]+math.sin(t*2.1)*3),host_scale,motion.layer_at(host_cue,t,unit))
    im=motion.camera_frame(im,t,seconds,scene.get("motion","static"))
    d=ImageDraw.Draw(im)
    d.rounded_rectangle((pad,pad,w-pad,pad+max(4,int(h*.006))),radius=2,fill=accent)
    d.text((pad,pad+20),f"LITTLE DISCOVERIES  /  {index+1:02}",font=font(max(13,unit//30),True),fill=accent)
    # Keep the lower safe zone entirely open for captions, and keep editorial text stable.

    title=scene.get("headline","").strip()
    max_w=w-pad*2 if not wide else int(w*.47); f=font(max(23,int(unit*.056)),True); lines=[];line=""
    for word in title.split():
        trial=(line+" "+word).strip()
        if line and d.textlength(trial,font=f)>max_w:lines.append(line);line=word
        else:line=trial
    if line:lines.append(line)
    lines=lines[:2]; top=pad+60
    for line in lines:d.text((pad,top),line,font=f,fill=INK);top+=int(f.size*1.1)
    d.rectangle((pad,h-12,w-pad,h-8),fill=soft)
    d.rectangle((pad,h-12,pad+int((w-pad*2)*(index+1)/total),h-8),fill=accent)
    return im.convert("RGB")
