"""Original code-native pixel-grid prop, generated locally for the media persistence demo."""
import json,sys
from pathlib import Path
from PIL import Image,ImageDraw

def build(folder):
    folder=Path(folder);folder.mkdir(parents=True,exist_ok=True)
    # An original, simple 8×8 heart diagram. Transparent off cells still have an outline.
    pattern=["00000000","01100110","11111111","11111111","01111110","00111100","00011000","00000000"]
    im=Image.new("RGBA",(640,640));d=ImageDraw.Draw(im)
    for y,row in enumerate(pattern):
        for x,cell in enumerate(row):
            a=x*80;b=y*80
            d.rounded_rectangle((a+3,b+3,a+77,b+77),radius=5,fill="#f1a097" if cell=="1" else "#324e60",outline="#334752",width=2)
    im.save(folder/"original-pixel-grid.png")
    bg="#142b3b";artwork={
      "backdrop":{"asset":"canvas","shapes":[{"kind":"rect","x":0,"y":0,"w":1,"h":1,"fill":bg},{"kind":"ellipse","x":.72,"y":-.14,"w":.55,"h":1.25,"fill":"#1b3546"}]},
      "focus":{"asset":"vector","shapes":[{"kind":"rect","x":.08,"y":.08,"w":.84,"h":.84,"fill":"none","stroke":"#fff0b2","stroke_width":.06}]}}
    def world(title,script,dur,role,size,keys,highlight=False):
        items=[{"ref":"backdrop"},{"asset":"image","name":"Original imported pixel diagram","x":.5,"y":.50,"size":size,"keyframes":keys}]
        if highlight:
            # Match the outline to cell (column 2, row 2), in the same 8x8 grid.
            items.append({"ref":"focus","x":.5+(2.5-4)*.70/8,"y":.50+(2.5-4)*.70/8,"size":.70/8*1.2,"opacity":0,
                          "keyframes":[{"t":1,"opacity":0},{"t":1.5,"opacity":1}]})
        return {"headline":title,"narration":script,"duration":dur,"arc_role":role,"layout":"world","shot_type":"b-roll","presenter":False,
             "world":{"background":bg,"frame_format":"square","items":items,"camera":[{"t":0,"zoom":1}],"intent":"Retain the same imported image; change its scale or call out one of its cells."}}
    story={"title":"Every picture starts with a pixel","description":"Original hand-authored schematic 8×8 image, demonstrating image reuse from a saved project. No external images or factual claims beyond the basic pixel concept.",
      "format":"square","artwork":artwork,"bookends":True,"scenes":[
         world("A picture is a grid","A digital picture can be represented by a grid of colored pixels.",5,"hook",.56,[{"t":0,"size":.56},{"t":4,"size":.70}]),
         world("One cell at a time","Each pixel has its own color. Look at just one of those cells.",5,"build",.70,[],True),
         world("The cells make a picture","Together, those little colors make a picture that we can recognize.",5,"closing",.70,[{"t":0,"size":.70},{"t":4,"size":.56}])
      ]}
    (folder/"pixel-media-story.json").write_text(json.dumps(story,indent=2),encoding="utf-8")
    return story
if __name__=="__main__":build(sys.argv[1] if len(sys.argv)>1 else "workspace/pixel-media-demo")
