"""Original source-linked storybook Moon phases explanation, no downloaded imagery."""
from pathlib import Path
import math,json
SOURCE="https://science.nasa.gov/moon/moon-phases/"
BG="#253c52";SKY="#304c68";PALE="#f7e6b0";MUTED="#c0d4dc";DARK="#49617b"
def ellipse(x,y,w,h,fill,stroke="none"):return {"kind":"ellipse","x":x,"y":y,"w":w,"h":h,"fill":fill,"stroke":stroke,"stroke_width":.008}
def poly(pts,fill):return {"kind":"polygon","points":pts,"fill":fill}
def text(x,y,t,size,fill=PALE):return {"kind":"text","x":x,"y":y,"text":t,"font_size":size,"fill":fill}
def line(pts,stroke,width=.007):return {"kind":"line","points":pts,"stroke":stroke,"stroke_width":width,"fill":"none"}
def art(shapes,asset="vector"):return {"asset":asset,"shapes":shapes}
def ref(n,x=.5,y=.5,size=1,**kwargs):return {"ref":n,"x":x,"y":y,"size":size,**kwargs}
def moon(terminator):
    r=.42
    # Same whole spherical-disc silhouette; visible illuminated section from a
    # Northern Hemisphere-oriented view. Dark portion is illustrative.
    ys=[-r+2*r*i/18 for i in range(19)]
    edge=[(.5+math.sqrt(max(0,r*r-y*y)),.5+y) for y in ys]
    inner=[(.5+terminator*math.sqrt(max(0,r*r-y*y)),.5+y) for y in reversed(ys)]
    shapes=[ellipse(.08,.08,.84,.84,DARK,"#b4c3c9"),poly(edge+inner,PALE)]
    for x,y,rr in [(.72,.43,.045),(.79,.58,.038),(.60,.68,.034)]:
        rel=y-.5;limit=.5+terminator*math.sqrt(max(0,r*r-rel*rel))
        if x-rr>limit and (x-.5)**2+(y-.5)**2<(r-rr)**2:shapes.append(ellipse(x-rr,y-rr,2*rr,2*rr,"#d5c89a"))
    return art(shapes)
night=[{"kind":"rect","x":0,"y":0,"w":1,"h":1,"fill":SKY},
       ellipse(-.24,.41,1.02,.50,"#496d72"),ellipse(.37,.43,.96,.48,"#3c5e68"),
       {"kind":"rect","x":0,"y":.68,"w":1,"h":.32,"fill":"#567b77"},
       poly([[0,.86],[.3,.78],[.7,.82],[1,.73],[1,1],[0,1]],"#789087")]
for x,y in [(.12,.24),(.27,.18),(.35,.31),(.50,.19),(.90,.24),(.43,.41),(.88,.48)]:
    night.append(ellipse(x,y,.009,.009,"#c2d9df"))
ART={"night":art(night,"canvas"),"crescent":moon(.72),"half":moon(0),"full":moon(-1),
     "sun":art([ellipse(.12,.12,.76,.76,"#f4c96b","#e5b15f")]),
     "side-board":art([text(.5,.22,"Sunlight reaches one half",.043,MUTED),
             
             text(.73,.72,"Sun",.04),text(.30,.72,"Moon",.04),
             text(.50,.78,"Illustration • not to scale",.035,MUTED)],"canvas"),
     "rays":art([v for y in (.31,.50,.69) for v in (line([[.05,y],[.95,y]],"#e3c77c",.016),poly([[.05,y],[.17,y-.06],[.17,y+.06]],"#e3c77c"))]),
     "phase-ring":art([ellipse(.05,.05,.9,.9,"none","#f4d69a")]),
     "phase-board":art([text(.5,.22,"Across many days",.044,MUTED),
             text(.21,.62,"Crescent",.035),text(.50,.62,"Half",.035),text(.79,.62,"Full",.035),
             line([(.31,.46),(.39,.46)],MUTED,.004),line([(.60,.46),(.68,.46)],MUTED,.004),
             text(.50,.75,"Same round Moon",.05,PALE)],"canvas")}
def scene(title,script,role,seconds,items,cues,why,shot="mixed"):
    return {"headline":title,"narration":script,"duration":seconds,"arc_role":role,"layout":"world","environment":"stage","shot_type":shot,"visual_style":"storybook","presenter":False,"citation":SOURCE,
        "captions":[{"start":a,"end":b,"text":t} for a,b,t in cues],
        "world":{"background":BG,"frame_format":"square","items":items,"camera":[{"t":0,"zoom":1}],"intent":why}}
def bunny(poses):
    return {"asset":"mascot","name":"Bunny","x":.29,"y":.60,"size":.37,"acting":[{"t":t,"pose":p} for t,p in poses]}
scenes=[
scene("A crescent Moon","One evening, Bunny saw a thin crescent Moon. Why does it look like that?","hook",7.5,[ref("night"),ref("crescent",.70,.36,.31),bunny([(0,"rest"),(2,"notice"),(4.2,"curious")])],
[(.2,2.6,"One evening, Bunny saw"),(2.7,4.4,"a thin crescent Moon."),(4.5,7.0,"Why does it look like that?")],"Establish the illustrated evening garden, crescent and Bunny's curiosity."),
scene("Many days later","Many days later, the Moon looked full and round. Did it grow? No!","build",7.5,[ref("night"),ref("full",.70,.36,.31),bunny([(0,"curious"),(2.2,"notice"),(4.8,"delighted")])],
[(.2,2.0,"Many days later,"),(2.1,4.8,"the Moon looked full and round."),(4.9,6.2,"Did it grow?"),(6.3,7.3,"No!")],"Keep the same landscape and Moon diameter; an explicit many-days-later cut avoids depicting a sudden physical change."),
scene("The Sun lights the Moon","The Moon stays round. Sunlight normally lights one half of it.","payoff",8,[ref("side-board"),ref("half",.30,.485,.23),ref("rays",.57,.485,.34,opacity=0,keyframes=[{"t":2.8,"opacity":0,"x":.57},{"t":4.6,"opacity":1,"x":.52}]),ref("sun",.75,.485,.47)],
[(.2,2.9,"The Moon stays round."),(3.1,5.4,"Sunlight normally lights"),(5.5,7.6,"one half of it.")],"Conceptual side-view diagram: direction arrows enter gently during the sunlight explanation. The Moon stays round and its illuminated half faces the Sun. Sizes and distances not to scale.","b-roll"),
scene("Same Moon, different view","As the Moon moves around Earth, we see different amounts of its bright half. Same Moon, different view!","closing",8,
[ref("phase-board"),ref("crescent",.21,.46,.23),ref("half",.50,.46,.23),ref("full",.79,.46,.23),ref("phase-ring",.21,.46,.28,keyframes=[{"t":0,"x":.21},{"t":2.7,"x":.21},{"t":4.0,"x":.50},{"t":5.15,"x":.50},{"t":6.5,"x":.79}])],
[(.2,2.5,"As the Moon moves around Earth,"),(2.7,5.0,"we see different amounts"),(5.1,6.5,"of its bright half."),(6.6,7.9,"Same Moon, different view!")],"Compare equally sized phase discs across many days. The visible sunlit region changes, not the Moon's shape.","b-roll")]
story={"title":"Bunny and the changing Moon","description":"Original animated learning story for ages 6–9 about the Moon's phases. The Moon stays round; sunlight normally illuminates half, and its changing position around Earth changes the lit region we see. Illustrated phase orientations are schematic and correspond to a Northern Hemisphere-oriented view; the diagram is not to scale. Science reference: NASA Moon Phases.","tags":["Moon phases","Moon and sunlight","children's astronomy"],"format":"square","age_group":"6-9","content_mode":"learn","bookends":True,"artwork":ART,"scenes":scenes}
if __name__=="__main__":Path(__file__).with_name("little-moon.json").write_text(json.dumps(story,indent=2,ensure_ascii=False)+"\n")
