"""Original right-triangle area proof with continuous rectangle geometry."""
import json
from pathlib import Path
BG="#152c3b";MINT="#9bd7c3";GOLD="#f2ca78";PALE="#edf0e6";MUTED="#9fb6be";INK="#254e55"
def rect(x,y,w,h,fill,stroke="none"):
    return {"kind":"rect","x":x,"y":y,"w":w,"h":h,"fill":fill,"stroke":stroke,"stroke_width":.005}
def text(x,y,t,size,fill=PALE):return {"kind":"text","x":x,"y":y,"text":t,"font_size":size,"fill":fill}
def poly(points,fill):return {"kind":"polygon","points":points,"fill":fill,"stroke":"none"}
def line(points,stroke,width=.005,kind="line"):return {"kind":kind,"points":points,"stroke":stroke,"stroke_width":width,"fill":"none"}
def art(shapes,asset="vector"):return {"asset":asset,"shapes":shapes}
def ref(name,**kw):return {"ref":name,**kw}
# A wide-authored canvas keeps the physical rectangle ratio exactly 2:1.
A=[.275,.255];B=[.725,.255];C=[.725,.655];D=[.275,.655]
board=[rect(*A,.45,.4,"#32606a","#9bc6bd"),line([[.275,.69],[.725,.69]],MUTED),line([[.755,.255],[.755,.655]],MUTED),line([[.699,.655],[.699,.61],[.725,.61]],MUTED,.003)]
ART={
 "board":art(board,"canvas"),
 "diagonal":art([line([[.01,.745],[.99,.255]],PALE,.007,"path")]),
 "upper":art([poly([[0,.25],[1,.25],[0,.75]],MINT)]),
 "lower":art([poly([[0,.75],[1,.25],[1,.75]],GOLD)]),
 "base-label":art([text(.5,.5,"8 units",.105,PALE)]),
 "height-label":art([text(.5,.5,"4 units",.105,PALE)]),
 "rect-area":art([text(.5,.5,"8 × 4 = 32 square units",.05,GOLD)]),
 "two-triangles":art([text(.5,.5,"Two identical right triangles",.05,GOLD)]),
 "answer-formula":art([text(.5,.5,"1/2 × 8 × 4 = 16 square units",.05,GOLD)])
}
# Visual overlays are 576px squares; vector points define their half-rectangle geometry.
def layer(name,**kwargs):return ref(name,x=.5,y=.455,size=.80,**kwargs)
def scene(head,script,role,seconds,base,items,cues):
    return {"headline":head,"narration":script,"duration":seconds,"arc_role":role,"layout":"world","shot_type":"b-roll","presenter":False,
            "captions":[{"start":a,"end":b,"text":t} for a,b,t in cues],
            "world":{"background":BG,"frame_format":"wide","items":[ref("board"),ref("base-label",x=.5,y=.745,size=.52),ref("height-label",x=.84,y=.455,size=.52)]+items,"camera":[{"t":0,"zoom":1}],"intent":"Keep the 8 by 4 rectangle fixed. Trace the diagonal and reveal equal complementary right triangles."}}
scenes=[
scene("Why half the rectangle?","Why does a right triangle take half the area? Start with an eight by four rectangle.", "hook",6,"rectangle",[ref("rect-area",x=.5,y=.18,size=1.2)],[(.15,2.2,"Why half the rectangle?"),(2.4,5.4,"Start with eight by four.")]),
scene("Divide along the diagonal","Draw a diagonal between opposite corners. It makes two identical right triangles.","build",7,"split",[layer("diagonal",reveal=0,keyframes=[{"t":.7,"reveal":0},{"t":3.0,"reveal":1}]),layer("upper",opacity=0,keyframes=[{"t":3,"opacity":0},{"t":4.5,"opacity":1}]),layer("lower",opacity=0,keyframes=[{"t":3,"opacity":0},{"t":4.5,"opacity":1}]),ref("two-triangles",x=.5,y=.18,size=1.35,start=3.1)],[(.2,3,"Draw a diagonal."),(3.1,6.5,"Two identical right triangles.")]),
scene("One triangle is half","The rectangle is thirty-two square units. One of its two identical triangles is sixteen.", "payoff",7,"answer",[layer("upper",keyframes=[{"t":1,"opacity":1},{"t":3,"opacity":0}]),layer("lower"),ref("rect-area",x=.5,y=.18,size=1.2,end=2.8),ref("answer-formula",x=.5,y=.18,size=1.35,start=2.8)],[(.15,2.6,"The rectangle is 32 square units."),(2.8,6.4,"One triangle is 16 square units.")]),
scene("Half × base × height","For this right triangle, the area is half times base times height. That is why we divide by two.","closing",6,"answer",[layer("lower"),ref("answer-formula",x=.5,y=.18,size=1.35)],[(.15,3,"Half times base times height."),(3.1,5.6,"That is why we divide by two.")])
]
story={"title":"Why a right triangle has half the area of a rectangle","description":"Original visual geometry proof for a right triangle: an 8 × 4 rectangle has 32 square units; its diagonal makes two congruent right triangles, each with 16 square units. The area is half the base times the perpendicular height. No external footage.","tags":["right triangle area","geometry","rectangle area","area formula"],"format":"wide","bookends":True,"artwork":ART,"scenes":scenes}
if __name__=="__main__":Path(__file__).with_name("triangle-demo.json").write_text(json.dumps(story,indent=2,ensure_ascii=False)+"\n")
