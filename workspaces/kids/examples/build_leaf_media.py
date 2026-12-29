"""Original storybook leaf and a four-beat story. Builds editable JSON and local PNG."""
import copy,json,sys
from pathlib import Path
from PIL import Image
import world
HERE=Path(__file__).resolve().parent
def build(out):
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    # Reuse our native storybook vector renderer, not an external image or recording.
    shapes=[{"kind":"polygon","points":[[.11,.78],[.19,.49],[.33,.27],[.55,.13],[.88,.10],[.81,.38],[.69,.62],[.45,.77],[.22,.78]],"fill":"#d77b46","stroke":"#935236","stroke_width":.018},
            {"kind":"line","points":[[.08,.87],[.25,.73],[.46,.55],[.70,.29],[.88,.10]],"stroke":"#975432","stroke_width":.027,"fill":"none"}]
    for line in [[[.25,.72],[.29,.43]],[[.45,.55],[.45,.29]],[[.61,.39],[.65,.18]],[[.40,.61],[.63,.63]],[[.59,.42],[.76,.44]]]:
        shapes.append({"kind":"line","points":line,"stroke":"#a95436","stroke_width":.012,"fill":"none"})
    im=world.draw_vector(world.clean_shapes(shapes));im=im.crop(im.getbbox());im.save(out/"original-autumn-leaf.png")
    base=json.loads((HERE/"little-shadow.json").read_text())
    meadow=copy.deepcopy(base["artwork"][base["scenes"][0]["world"]["items"][0]["ref"]])
    meadow["shapes"] += [
        {"kind":"polygon","points":[[.82,.67],[.79,.38],[.70,.31],[.73,.29],[.82,.36],[.84,.24],[.88,.24],[.88,.67]],"fill":"#9c7658","stroke":"#795943","stroke_width":.006},
        *[{"kind":"ellipse","x":x,"y":y,"w":w,"h":h,"fill":c,"stroke":"none"} for x,y,w,h,c in [
            (.65,.17,.28,.22,"#d7a86b"),(.75,.15,.23,.22,"#e4bd79"),(.61,.23,.21,.17,"#d2a35e"),(.81,.23,.23,.19,"#d4a565")]]
    ]
    ART={"autumn-meadow":meadow}
    def pose(*rows):return [{"t":t,"pose":p} for t,p in rows]
    def key(t,x,y,a=0):return {"t":t,"x":x,"y":y,"angle":a}
    def scene(title,narration,role,keys,acting,cues,cam=None):
        return {"headline":title,"narration":narration,"duration":6,"arc_role":role,"layout":"world","environment":"stage","shot_type":"mixed","presenter":False,"visual_style":"storybook",
                "captions":[{"start":a,"end":b,"text":t} for a,b,t in cues],
                "world":{"background":"#dbedf0","frame_format":"square","items":[{"ref":"autumn-meadow"},{"asset":"mascot","name":"Bunny","x":.28,"y":.55,"size":.35,"acting":acting},
                    {"asset":"image","name":"Same autumn leaf","size":.12,"x":keys[0]["x"],"y":keys[0]["y"],"angle":keys[0]["angle"],"keyframes":keys}],
                    "camera":cam or [{"t":0,"zoom":1}],"intent":"Same illustrated autumn tree and rabbit; leaf remains visible and moves gently through one continuous world."}}
    story={"title":"Bunny and the autumn leaf","description":"Original fictional observation story about a leaf drifting to the ground. The same transparent original leaf image is attached to every scene; no external artwork or audio.",
           "format":"square","age_group":"3-5","content_mode":"story","bookends":True,"artwork":ART,"scenes":[
    scene("An autumn surprise","Bunny noticed an orange leaf in the tree.","hook",[key(0,.71,.375,-5),key(2.5,.71,.375,8),key(5.5,.71,.375,-5)],pose((0,"rest"),(2,"notice"),(4,"curious")),[(.2,2.4,"Bunny noticed an orange leaf"),(2.5,4.5,"in the tree.")]),
    scene("A little breeze","A breeze came by. The leaf floated down.","build",[key(0,.71,.375,-5),key(1.6,.72,.39,9),key(3.0,.59,.47,-30),key(4.5,.47,.53,23),key(5.9,.56,.59,-18)],pose((0,"curious"),(2,"notice"),(4,"wait")),[(.1,2,"A breeze came by."),(2.1,5.6,"The leaf floated down.")]),
    scene("A soft landing","The leaf landed on the grass. Bunny watched quietly.","payoff",[key(0,.56,.59,-18),key(1.4,.60,.65,10),key(3,.62,.69,-48)],pose((0,"wait"),(2,"notice"),(4,"delighted")),[(.45,2.8,"The leaf landed on the grass."),(3,5.6,"Bunny watched quietly.")],[{"t":0,"zoom":1},{"t":4.5,"zoom":1.15,"x":.48,"y":.52}]),
    scene("A moment to enjoy","Bunny smiled. Little things in nature can be wonderful.","closing",[key(0,.62,.69,-48)],pose((0,"delighted"),(2,"goodbye"),(4,"rest")),[(.3,2,"Bunny smiled."),(2.2,4.0,"Little things in nature"),(4.1,5.6,"can be wonderful.")],[{"t":0,"zoom":1.15,"x":.48,"y":.52},{"t":4.8,"zoom":1,"x":.5,"y":.5}])
    ]}
    (out/"leaf-story.json").write_text(json.dumps(story,indent=2,ensure_ascii=False)+"\n")
    return story
if __name__=="__main__":build(sys.argv[1])
