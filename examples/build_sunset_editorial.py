"""Original illustrated sunset explainer; no external footage or source images."""
import json
from pathlib import Path
SOURCE="https://science.nasa.gov/earth/earth-observatory/crepuscular-rays-and-light-scattering-150090/"
SPECTRUM="https://science.nasa.gov/ems/03_behaviors/"
CREAM="#fff1ce"; GOLD="#f4bd70"; BLUE="#79bcee"; RED="#ee7456"; DARK="#142333"; MID="#244054"
def ellipse(x,y,w,h,fill,stroke="none",width=.006):
    return dict(kind="ellipse",x=x,y=y,w=w,h=h,fill=fill,stroke=stroke,stroke_width=width)
def rect(x,y,w,h,fill,stroke="none",width=.005):
    return dict(kind="rect",x=x,y=y,w=w,h=h,fill=fill,stroke=stroke,stroke_width=width)
def poly(points,fill):
    return dict(kind="polygon",points=points,fill=fill,stroke="none")
def line(points,color,width=.009,kind="line",tip=0):
    d=dict(kind=kind,points=points,fill="none",stroke=color,stroke_width=width)
    if tip:d.update(tip_radius=tip,tip_color=color)
    return d
def text(x,y,t,size=.06,fill=CREAM):return dict(kind="text",x=x,y=y,text=t,font_size=size,fill=fill)
def art(*shapes,asset="vector"):return dict(asset=asset,shapes=list(shapes))
def layer(name,x=.5,y=.48,size=1,**kw):return dict(ref=name,x=x,y=y,size=size,**kw)

# Recurring landscape: original layered hills and a lone observer.
# Full-frame canvas captures muted depth and leaves room for lower caption baseline.
land=art(
    poly([[0,.62],[.16,.60],[.28,.66],[.44,.59],[.62,.65],[.79,.60],[1,.63],[1,1],[0,1]],"#5f5262"),
    poly([[0,.70],[.17,.65],[.33,.71],[.47,.68],[.64,.716],[.8,.66],[1,.70],[1,1],[0,1]],"#34405a"),
    poly([[0,.79],[.16,.74],[.34,.77],[.45,.72],[.57,.74],[.64,.82],[.84,.75],[1,.78],[1,1],[0,1]],"#182631"),
    poly([[0,.86],[.15,.84],[.35,.87],[.54,.81],[.74,.86],[1,.82],[1,1],[0,1]],"#101d29"),
    asset="canvas")
# A separate terrain layer (transparent outside the landscape) must render in front of the sun.
hills=art(poly([[0,.60],[.14,.57],[.26,.64],[.4,.58],[.58,.65],[.76,.59],[1,.62],[1,1],[0,1]],"#25364a"),
          poly([[0,.75],[.14,.69],[.31,.73],[.5,.67],[.7,.74],[.88,.68],[1,.71],[1,1],[0,1]],"#111f2c"))
observer=art(
    ellipse(.43,.07,.17,.19,"#121d29"),poly([[.42,.23],[.65,.25],[.69,.64],[.32,.64],[.35,.38]],"#172533"),
    poly([[.38,.32],[.25,.57],[.29,.61],[.48,.43]],"#172533"),
    poly([[.62,.28],[.78,.40],[.84,.33],[.9,.36],[.82,.49],[.64,.42]],"#172533"),
    rect(.75,.28,.09,.15,"#273b4c",CREAM,.006),
    poly([[.35,.61],[.49,.61],[.46,.91],[.31,.95],[.3,.91]],"#101b26"),
    poly([[.51,.61],[.65,.62],[.69,.91],[.79,.94],[.79,.98],[.58,.98]],"#111d29"),
    line([[.39,.26],[.63,.27]],GOLD,.027),
    line([[.61,.26],[.7,.3],[.73,.43]],GOLD,.019))
def sun(colors):
    # Layered rings suggest an atmospheric halo without a face-like pattern.
    return art(*[ellipse(.5-r,.5-r,r*2,r*2,c) for r,c in zip([.49,.44,.395,.345],colors)],
               ellipse(.185,.185,.63,.63,colors[-1]))
ART={
  "terrain":land,"observer":observer,
  "sun-gold":sun(["#ad6756","#d48a5e","#f3b36a","#ffe298"]),
  "sun-red":sun(["#a54f50","#cd6651","#ef8458","#ffba6f"]),
  "spectral-panel":art(rect(.06,.18,.88,.59,"#152b40","#55738a"),
        text(.5,.83,"Shorter  →  longer",.05,"#b9d0dd")),
  "spectrum":art(*[rect(.1+i*.115,.34,.114,.25,c) for i,c in enumerate(["#8263b9","#5d8cce","#68bace","#8bbd85","#e6d26a","#f6a66e","#e56b5b"])],
        text(.19,.64,"BLUE",.048,"#82c6ef"),text(.81,.64,"RED",.048,"#ed826b")),
  "sunlight":art(ellipse(.25,.25,.5,.5,"#ffde99"),ellipse(.32,.32,.36,.36,"#fff1c3")),
  "white-ray":art(line([[.5,.13],[.5,.34]],CREAM,.017,"path",.01)),
  "molecule-grid":art(*[ellipse(x,y,.025,.025,"#7297bb") for x,y in [(.24,.25),(.37,.37),(.51,.26),(.62,.37),(.75,.25),(.26,.61),(.38,.71),(.48,.55),(.62,.69),(.73,.57),(.83,.68)]]),
  "input-ray":art(line([[.07,.5],[.49,.5]],CREAM,.018,"path",.012)),
  "warm-ray":art(line([[.49,.50],[.94,.50]],RED,.024,"path",.014),line([[.49,.54],[.94,.54]],GOLD,.018,"path")),
  "blue-rays":art(*[line([[.49,.5],p],BLUE,.012,"path",.011) for p in [[.66,.17],[.27,.18],[.73,.76],[.23,.77]]]),
  "blue-label":art(text(.5,.5,"Blue scatters sideways",.062,BLUE)),
  "warm-label":art(text(.5,.5,"Warm light continues",.062,GOLD)),
  "air-layer":art(rect(.03,.23,.94,.48,"#294960","#5b7e91",.004),rect(.03,.71,.94,.09,"#405c60"),
        line([[.03,.23],[.97,.23]],"#9fc8ce",.004),
        text(.5,.17,"Atmosphere · schematic",.055,"#c4dee3"),
        ellipse(.735,.685,.05,.05,GOLD),text(.76,.86,"Observer",.045,"#bad1d4")),
  "short-path":art(line([[.76,.23],[.76,.71]],BLUE,.018,"path",.012),
        text(.635,.37,"Short",.045,BLUE)),
  "long-path":art(line([[.05,.25],[.76,.71]],GOLD,.022,"path",.015),
        text(.34,.58,"Longer",.05,GOLD)),
  "scattered-branches":art(line([[.27,.393],[.16,.57]],BLUE,.011,"path"),
        line([[.48,.53],[.41,.32]],BLUE,.011,"path"),
        line([[.62,.62],[.79,.4]],BLUE,.011,"path")),
  "spark":art(ellipse(.46,.46,.08,.08,CREAM),line([[.5,.25],[.5,.75]],GOLD,.008),line([[.26,.5],[.74,.5]],GOLD,.008)),
}
def world(bg,bottom,emphasis,items,camera,intent,title="hero"):
    return dict(background=bg,frame_format="short",finish=dict(mode="editorial",bottom=bottom,grain=.075,accent=GOLD,emphasis=emphasis,headline=title),
                items=items,camera=camera,intent=intent)
def scene(head,script,role,dur,w,src,captions):
    return dict(headline=head,narration=" ".join(t for _,_,t in captions),duration=dur,arc_role=role,layout="world",shot_type="b-roll",presenter=False,visual_style="cinematic",
                world=w,citation=src,captions=[dict(start=a,end=b,text=t) for a,b,t in captions])
def scenery(name,lower=False):
    return [layer(name,.58,.50 if lower else .43,.58 if lower else .61,
        keyframes=[dict(t=0,y=.49 if lower else .43),dict(t=6,y=.53 if lower else .46)]),
        # Foreground terrain occludes the lowering sun; observer remains at the same position.
        layer("terrain"),layer("observer",.21,.687,.30)]
scenes=[
 scene("Why does the sky turn red?","The Sun isn't changing color. So why does the sky turn red at sunset?","hook",6,
       world("#212840","#c57855","red",scenery("sun-gold"),[dict(t=0,zoom=1),dict(t=6,zoom=1.05,x=.52,y=.51)],"Opening: a contemplative landscape. The Sun lowers while the observer watches."),
       SOURCE,[(.25,2.6,"The Sun isn't changing color."),(2.8,5.7,"So why does sunset turn red?")]),
 scene("White light is a spectrum","Sunlight looks white, but it's made of many wavelengths: from shorter blue to longer red.","build",6,
       world("#18304a","#25394b","spectrum",[layer("spectral-panel",.5,.47,.96),
        layer("white-ray",.5,.47,.96,reveal=0,keyframes=[dict(t=.15,reveal=0),dict(t=1.4,reveal=1)]),
        layer("spectrum",.5,.47,.94,opacity=0,keyframes=[dict(t=1.35,opacity=0),dict(t=2.1,opacity=1)]),
        layer("sunlight",.5,.265,.22, keyframes=[dict(t=0,size=.23),dict(t=2,size=.19)])],
       [dict(t=0,zoom=1),dict(t=6,zoom=1)],"Diagrammatic cutaway: decompose white light visually using a spectrum."),
       SPECTRUM,[(.15,2.7,"Sunlight looks white."),(2.85,4.4,"It contains many wavelengths."),(4.45,5.9,"Shorter blue to longer red.")]),
 scene("Air redirects blue light","Air molecules scatter blue light more strongly. Red and orange light travel onwards.","build",7,
       world("#132c49","#274c66","blue",[layer("molecule-grid",.5,.48,.96),
        layer("input-ray",.5,.48,.96,reveal=0,keyframes=[dict(t=.2,reveal=0),dict(t=1.65,reveal=1)]),
        layer("blue-rays",.5,.48,.96,reveal=0,keyframes=[dict(t=1.65,reveal=0),dict(t=3.6,reveal=1)]),
        layer("warm-ray",.5,.48,.96,reveal=0,keyframes=[dict(t=2.8,reveal=0),dict(t=5,reveal=1)]),
        layer("blue-label",.5,.245,.90,start=1.9),layer("warm-label",.54,.70,.92,start=4.0)],
       [dict(t=0,zoom=1),dict(t=4,zoom=1.07,x=.50,y=.48)],"Close-up of the interaction. Blue rays spread in several directions; warm rays continue. Schematic, not individual photons."),
       SOURCE,[(.2,2.85,"Air molecules scatter blue light"),(2.9,3.9,"more strongly."),(4.05,6.75,"Red and orange travel onwards.")]),
 scene("A longer path through air","At sunset, the light travels through more atmosphere. Much of the blue is scattered away.","payoff",7,
       world("#1a3047","#445769","longer",[layer("air-layer",.5,.48,.97),
        layer("short-path",.5,.48,.97,reveal=0,keyframes=[dict(t=0,reveal=0),dict(t=1.4,reveal=1)]),
        layer("long-path",.5,.48,.97,reveal=0,keyframes=[dict(t=1.6,reveal=0),dict(t=4,reveal=1)]),
        layer("scattered-branches",.5,.48,.97,reveal=0,keyframes=[dict(t=3.5,reveal=0),dict(t=5.5,reveal=1)])],
       [dict(t=0,zoom=1),dict(t=7,zoom=1)],"Compare high-noon path and low-angle sunset path to the same observer; path lengths are illustrative."),
       SOURCE,[(.1,2.9,"At sunset, light crosses"),(3,4.5,"more atmosphere."),(4.6,6.8,"Much blue is scattered away.")]),
 scene("Same Sun. Longer journey.","More warm light reaches your eyes. Same Sun, longer journey. That's the color of a sunset.","closing",7,
       world("#342940","#e88959","longer",scenery("sun-red",True),
       [dict(t=0,zoom=1.05,x=.52,y=.51),dict(t=6,zoom=1)],"Return to the opening landscape with a warmer lower Sun. The observer's view now has a reason."),
       SOURCE,[(.25,2.8,"More warm light reaches you."),(2.95,4.5,"Same Sun. Longer journey."),(4.7,6.8,"That's the color of sunset.")])
]
story=dict(title="Why the sky turns red at sunset",description="Original animated illustration of Rayleigh scattering. Sources: NASA Science, Wave Behaviors and Crepuscular Rays and Light Scattering. Diagrams are simplified and not to scale; the artwork is original.",
           tags=["sunset","Rayleigh scattering","sky color","science explainer"],format="short",bookends=True,caption_style="kinetic",artwork=ART,scenes=scenes)
if __name__=="__main__":Path(__file__).with_name("sunset-editorial.json").write_text(json.dumps(story,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
