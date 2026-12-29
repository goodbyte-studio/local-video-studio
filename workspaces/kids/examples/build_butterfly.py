"""Build the original fictional story from simple, reusable world geometry."""
import copy,json
from pathlib import Path

here=Path(__file__).parent
source=json.loads((here/"little-shadow.json").read_text())
meadow=copy.deepcopy(source["scenes"][0]["world"]["items"][0])
if "ref" in meadow:meadow.update(copy.deepcopy(source["artwork"][meadow.pop("ref")]))
# Warm the sky and create a close meadow. Shapes are all original.
meadow["shapes"][0]["fill"]="#e1efec"
flower={"asset":"vector","name":"Wildflower","x":.73,"y":.55,"size":.32,"shapes":[
    {"kind":"line","points":[[.50,.96],[.51,.63],[.49,.35]],"stroke":"#568958","stroke_width":.035},
    {"kind":"ellipse","x":.29,"y":.63,"w":.24,"h":.12,"fill":"#6ba16a"},
    {"kind":"ellipse","x":.49,"y":.54,"w":.25,"h":.12,"fill":"#6ba16a"},
    *[{"kind":"ellipse","x":x,"y":y,"w":.25,"h":.22,"fill":"#e8a5a9","stroke":"#bd777b","stroke_width":.009} for x,y in [( .36,.19),(.19,.29),(.53,.29),(.26,.41),(.45,.41)]],
    {"kind":"ellipse","x":.38,"y":.32,"w":.2,"h":.18,"fill":"#f2d17f","stroke":"#b59257","stroke_width":.008}
]}
sun={"asset":"vector","name":"Morning sun","size":.16,"x":.13,"y":.22,"shapes":[{"kind":"ellipse","x":.12,"y":.12,"w":.76,"h":.76,"fill":"#f8d88d"}]}
def pts(*rows):return [{"t":t,"pose":p} for t,p in rows]
def key(t,x,y,angle=0):return {"t":t,"x":x,"y":y,"angle":angle}
def scene(title,narration,duration,role,acting,bunny,fly,why):
    rabbit={"asset":"mascot","name":"Bunny","x":bunny[0]["x"],"y":bunny[0]["y"],"size":.43,"keyframes":bunny,"acting":acting}
    butterfly={"asset":"butterfly","name":"Butterfly","x":fly[0]["x"],"y":fly[0]["y"],"size":.13,"keyframes":fly}
    return {"headline":title,"narration":narration,"duration":duration,"arc_role":role,"layout":"world","environment":"stage","shot_type":"mixed","presenter":False,"visual_style":"storybook","world":{"background":"#e1efec","intent":why,"items":[meadow,sun,flower,rabbit,butterfly],"camera":[{"t":0,"zoom":1}]}}
# Bunny's feet stay at the same ground level. The flower head and butterfly meet.
scenes=[
 scene("A tiny visitor","Bunny saw a butterfly in the garden. He wanted a closer look.",6,"hook",pts((0,"rest"),(1.3,"notice"),(4,"curious")),[key(0,.25,.55)],[key(0,.88,.29,-12),key(2,.66,.32,10),key(4.2,.78,.39,-8)],"Bunny looks up at the passing butterfly, then turns curious."),
 scene("A gentle decision","Bunny reached out. Then he decided to wait quietly instead.",6,"build",pts((0,"curious"),(2,"reach"),(4.5,"wait")),[key(0,.25,.55),key(2,.36,.55),key(4.5,.36,.55)],[key(0,.78,.39,-8),key(2,.84,.31,12),key(4.5,.73,.36,-5)],"He approaches gently, then puts his paws down and waits."),
 scene("A quiet moment","The butterfly landed on a flower. Bunny smiled and watched.",6,"payoff",pts((0,"wait"),(3.2,"delighted"),(5.4,"rest")),[key(0,.36,.55)],[key(0,.73,.36,-5),key(2.8,.725,.477,0)],"The butterfly descends to the flower; the bunny stays in place and smiles."),
 scene("Kindness in the garden","He gave the little visitor space. Watching nature can be wonderful!",6,"closing",pts((0,"rest"),(2,"goodbye"),(4.8,"rest")),[key(0,.36,.55)],[key(0,.725,.477),key(2,.725,.477),key(4.8,.91,.29,-9)],"The bunny waves from a distance as the butterfly flies away.")
]
# The wing rhythm eases down at the landing and back up on departure.
for i,s in enumerate(scenes):
    keys=s["world"]["items"][-1]["keyframes"]
    for k in keys:k["flutter"]=1
    if i==2:keys[-1]["flutter"]=0
    if i==3:keys[0]["flutter"]=0;keys[1]["flutter"]=0
    if i==2:s["world"]["camera"]=[{"t":0,"zoom":1},{"t":4.5,"zoom":1.20,"x":.48,"y":.5}]
    if i==3:s["world"]["camera"]=[{"t":0,"zoom":1.20,"x":.48,"y":.5},{"t":4.8,"zoom":1,"x":.5,"y":.5}]
out={"title":"Bunny and the butterfly","description":"An original fictional story about curiosity and respecting living things. No external footage or factual claims.","format":"square","age_group":"3-5","content_mode":"story","bookends":True,"scenes":scenes}
(here/"little-butterfly.json").write_text(json.dumps(out,indent=2,ensure_ascii=False)+"\n")
