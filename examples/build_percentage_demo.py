"""Original, self-contained animated arithmetic explanation with manual caption cues."""
from pathlib import Path
import json
BG="#172936";PALE="#e8efed";MUTED="#a4b8bf";GREEN="#8cd4bb";AMBER="#f1cc7d";RED="#ea9988"
def rect(x,y,w,h,fill,stroke="none"):
    return {"kind":"roundrect","x":x,"y":y,"w":w,"h":h,"fill":fill,"stroke":stroke,"stroke_width":.004,"radius":.012}
def text(x,y,words,size,fill=PALE):
    return {"kind":"text","x":x,"y":y,"text":words,"font_size":size,"fill":fill}
def art(shapes,asset="vector"):return {"asset":asset,"shapes":shapes}
def ref(n,**kw):return {"ref":n,**kw}
ART={}
# Each cell is ten identical units. The last piece is separate for motion.
ART["ten-cells"]=art([rect(.10+i*.080,.38,.072,.15,GREEN if i<9 else "#314653","#516875") for i in range(10)],"canvas")
ART["cell"]=art([rect(.31,.10,.38,.80,AMBER)],"vector")
# Canvas text provides a stable hierarchy above and below the bar.
ART["a"]=art([text(.5,.27,"STARTING VALUE",.038,MUTED),text(.5,.64,"100 units",.082,AMBER),text(.5,.74,"10 equal blocks of 10",.033,MUTED)],"canvas")
ART["b"]=art([text(.5,.27,"10% OF 100 = 10",.048,PALE),text(.5,.74,"100 − 10",.046,MUTED)],"canvas")
ART["c"]=art([text(.5,.27,"RESTORE 10 UNITS",.044,PALE),text(.5,.64,"10 ÷ 90 × 100",.068,AMBER),text(.5,.79,"RECOVERY BASE: 90",.033,MUTED)],"canvas")
ART["d"]=art([text(.5,.27,"BACK TO 100",.05,PALE),text(.5,.64,"−10%  →  +11.1%",.064,AMBER),text(.5,.74,"Recovery rounded to one decimal.",.033,MUTED)],"canvas")
# The same small gold cell is removed and restored on the same track.
def scene(head,script,seconds,role,label,cell,cues):
    # Canvas layers are first; the whole visual remains in one frame.
    # Combine both backgrounds to keep the single-canvas constraint.
    page=label+"-page"
    ART[page]=art(ART["ten-cells"]["shapes"]+ART[label]["shapes"],"canvas")
    return {"headline":head,"narration":script,"duration":seconds,"arc_role":role,"layout":"world","presenter":False,"shot_type":"b-roll","captions":[{"start":a,"end":b,"text":t} for a,b,t in cues],
        "world":{"background":BG,"frame_format":"square","items":[ref(page),ref("cell",**{"x":.856,"y":.455,"size":.19,**cell})],"camera":[{"t":0,"zoom":1}],"intent":"Keep a fixed 100-unit scale. Move exactly one ten-unit cell, preserve the other nine, show the changing base."}}
ART["value-100"]=art([text(.5,.5,"100 units",.10,AMBER)])
ART["value-90"]=art([text(.5,.5,"90 units",.10,GREEN)])
ART["answer"]=art([text(.5,.5,"≈ 11.1%",.085,GREEN)])
S=[
scene("Why is 10% not enough?","Why is ten percent not enough to recover? Start with one hundred units.",5,"hook","a",{},[(.2,2.2,"Why is 10% not enough to recover?"),(2.4,4.5,"Start with one hundred units.")]),
scene("Subtract ten percent","Take away ten percent. Remove ten units. Now there are ninety.",6,"build","b",{"keyframes":[{"t":0,"y":.455},{"t":1.5,"y":.455},{"t":2.8,"y":.22,"opacity":0}]},[(.15,1.8,"Take away ten percent."),(1.8,3.7,"Remove ten units."),(3.8,5.5,"Now there are ninety.")]),
scene("The base has changed","To return to one hundred, add ten to ninety. Ten over ninety is about eleven point one percent.",7,"payoff","c",{"opacity":0,"y":.22,"keyframes":[{"t":1.8,"opacity":0,"y":.22},{"t":3.5,"opacity":1,"y":.455}]},[(.15,1.8,"To return to one hundred,"),(1.8,3.8,"add ten to ninety."),(4,5.4,"Ten divided by ninety."),(5.4,6.8,"About eleven point one percent.")]),
scene("The base changes","A ten percent decrease needs about eleven point one percent to recover. The base is different.",6,"closing","d",{},[(.2,2.0,"A ten percent decrease"),(2.0,4.1,"needs about 11.1% to recover."),(4.2,5.8,"The base is different.")])]
S[1]["world"]["items"] += [ref("value-100",x=.5,y=.64,size=.82,end=2.8),ref("value-90",x=.5,y=.64,size=.82,start=2.8)]
S[2]["world"]["items"] += [ref("answer",x=.5,y=.72,size=.75,start=5.4)]
story={"title":"Why a 10% drop needs an 11.1% rebound","description":"Original arithmetic illustration of percentage changes from different bases: 10 of 100 versus 10 of 90. No external footage or financial recommendation.","format":"square","bookends":True,"artwork":{k:v for k,v in ART.items() if k.endswith("-page") or k in ("cell","value-100","value-90","answer")},"scenes":S}
if __name__=="__main__":Path(__file__).with_name("percentage-demo.json").write_text(json.dumps(story,indent=2,ensure_ascii=False)+"\n")
