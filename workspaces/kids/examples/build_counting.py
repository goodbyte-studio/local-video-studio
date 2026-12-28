"""Original simple counting story with editable scene-relative subtitle cues."""
from pathlib import Path
import copy,json
HERE=Path(__file__).resolve().parent
base=json.loads((HERE/"little-shadow.json").read_text())
meadow=copy.deepcopy(base["artwork"][base["scenes"][0]["world"]["items"][0]["ref"]])
def shapes(color):
    return [
      {"kind":"line","points":[[.5,.94],[.5,.35]],"stroke":"#528660","stroke_width":.045,"fill":"none"},
      {"kind":"ellipse","x":.24,"y":.57,"w":.28,"h":.12,"fill":"#7aad73"},
      {"kind":"ellipse","x":.48,"y":.48,"w":.27,"h":.12,"fill":"#7aad73"},
      *[{"kind":"ellipse","x":x,"y":y,"w":.24,"h":.23,"fill":color,"stroke":"#bd8876","stroke_width":.006} for x,y in [(.38,.13),(.20,.26),(.55,.26),(.28,.41),(.47,.41)]],
      {"kind":"ellipse","x":.38,"y":.30,"w":.24,"h":.26,"fill":"#f8d87f","stroke":"#b79560","stroke_width":.008}]
ART={"meadow":meadow}
for n,c in enumerate(("#eda4ac","#e9a566","#a7acd7"),1):
    ART[f"flower-{n}"]={"asset":"vector","shapes":shapes(c)}
    ART[f"number-{n}"]={"asset":"vector","shapes":[{"kind":"ellipse","x":.26,"y":.26,"w":.48,"h":.48,"fill":"#fff3d8","stroke":"#75966f","stroke_width":.04},{"kind":"text","x":.5,"y":.50,"text":str(n),"font_size":.18,"fill":"#345b45"}]}
SCENES=[]
for n in range(1,4):
    items=[{"ref":"meadow"}]
    for i,x in enumerate((.44,.63,.82),1):
        items.append({"ref":f"flower-{i}","x":x,"y":.55,"size":.27})
    for i,x in enumerate((.44,.63,.82),1):
        if i>n:continue
        item={"ref":f"number-{i}","x":x,"y":.375,"size":.30}
        if i==n:item.update(opacity=0,size=.14,keyframes=[{"t":1.1,"opacity":0},{"t":2.35,"opacity":1,"size":.30}])
        items.append(item)
    pose=[{"t":0,"pose":"rest" if n==1 else "notice"},{"t":1.3,"pose":"notice"},{"t":2.7,"pose":"delighted" if n==3 else "notice"}]
    items.append({"asset":"mascot","name":"Bunny","x":.17,"y":.56,"size":.31,"acting":pose})
    data=[
      ("Let's count","Let's count the flowers. One!",[{"start":.1,"end":1.65,"text":"Let's count the flowers."},{"start":2.0,"end":3.05,"text":"One!"}],"hook"),
      ("One more","Here comes number two.",[{"start":.25,"end":2.9,"text":"Here comes number two."}],"build"),
      ("Three flowers","Three! We counted all the flowers.",[{"start":1.55,"end":2.5,"text":"Three!"},{"start":2.5,"end":3.9,"text":"We counted all the flowers."}],"closing")
    ][n-1]
    SCENES.append({"headline":data[0],"narration":data[1],"captions":data[2],"duration":5,"arc_role":data[3],"layout":"world","visual_style":"storybook","shot_type":"mixed","presenter":False,
        "world":{"background":"#dbedf0","frame_format":"square","items":items,"camera":[{"t":0,"zoom":1}],"intent":"Keep the flowers in place. Add the next number above the corresponding flower and let the caption hold, then leave thinking space."}})
story={"title":"Bunny counts three flowers","description":"An original counting exercise for adult-reviewed ages 3–5. Caption gaps are intentional. No generated speech or music.","format":"square","age_group":"3-5","content_mode":"learn","bookends":True,"artwork":ART,"scenes":SCENES}
if __name__=="__main__":(HERE/"little-counting.json").write_text(json.dumps(story,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
