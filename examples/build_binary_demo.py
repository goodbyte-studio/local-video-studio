"""Deterministic original binary-place-value demo, used by the local gateway fixture."""
from pathlib import Path
import json

BG="#142635";PANEL="#254453";PALE="#e5eeeb";GOLD="#f2c96d";GREEN="#9edabf";MUTED="#819caa"
def rr(x,y,w,h,fill,stroke="none",r=.05):
    return {"kind":"roundrect","x":x,"y":y,"w":w,"h":h,"fill":fill,"stroke":stroke,"stroke_width":.007,"radius":r}
def ellipse(x,y,w,h,fill):
    return {"kind":"ellipse","x":x,"y":y,"w":w,"h":h,"fill":fill}
def text(x,y,label,size,color=PALE):
    return {"kind":"text","x":x,"y":y,"text":label,"fill":color,"font_size":size}
def art(shapes,asset="vector"):return {"asset":asset,"shapes":shapes}
def tile(on):
    return art([rr(.04,.06,.92,.88,PANEL,"#577687"),ellipse(.32,.15,.36,.36,GREEN if on else "#516776"),
                text(.5,.69,"1" if on else "0",.18,GREEN if on else PALE),
                text(.5,.86,"ON" if on else "OFF",.055,GREEN if on else MUTED)])
def label(value):
    return art([text(.5,.5,str(value),.16,GOLD)])
def total(label1,label2):
    return art([rr(.02,.33,.96,.34,"#293f4a"),text(.5,.40,label1,.055,MUTED),text(.5,.55,label2,.105,GOLD)])
ART={"backdrop":art([{"kind":"rect","x":0,"y":0,"w":1,"h":1,"fill":BG},ellipse(.7,-.3,.65,1.4,"#182f3f")],"canvas"),
     "off":tile(False),"on":tile(True),"four":label(4),"two":label(2),"one":label(1),
     "sum-zero":total("ACTIVE VALUE","0"),"sum-four":total("ACTIVE VALUE","4"),"sum-five":art([rr(.02,.31,.96,.38,"#293f4a"),text(.5,.39,"4 + 1 = 5",.052,PALE),text(.5,.53,"101",.105,GOLD),text(.5,.64,"BINARY",.043,MUTED)])}
def ref(name,x=.5,y=.5,size=1,**kwargs):return {"ref":name,"x":x,"y":y,"size":size,**kwargs}
def stage(title,script,duration,role,four,one):
    items=[ref("backdrop")]
    for i,x in enumerate((.22,.5,.78)):
        items.append(ref(("four","two","one")[i],x,.30,.35))
        items.append(ref("off",x,.46,.255))
        active=four if i==0 else one if i==2 else None
        if active is not None:
            # Reveal the actual ON state at the timed cue, not an unrelated icon.
            keys=[] if active==0 else [{"t":active,"opacity":0},{"t":active+.25,"opacity":1}]
            items.append(ref("on",x,.46,.255,opacity=1 if active==0 else 0,keyframes=keys))
    current="sum-zero" if four is None else "sum-four" if one is None else "sum-five"
    previous="sum-zero" if four not in (None,0) else "sum-four" if one not in (None,0) else current
    change=four if four not in (None,0) else one if one not in (None,0) else None
    if change is not None:
        items.append(ref(previous,.5,.72,.73,end=change+.25))
        items.append(ref(current,.5,.72,.73,start=change+.25))
    else:items.append(ref(current,.5,.72,.73))
    return {"headline":title,"narration":script,"duration":duration,"arc_role":role,"layout":"world","shot_type":"b-roll","presenter":False,
            "world":{"background":BG,"frame_format":"square","items":items,"camera":[{"t":0,"zoom":1}],"intent":"Keep binary place values fixed; flip only the matching digit and update the active total."}}
story={"title":"Three switches can count to five","description":"Original arithmetic example (4 + 1 = 5), built to verify deterministic local-gateway orchestration. No external footage.",
       "format":"square","bookends":True,"artwork":ART,"scenes":[
        stage("How can three switches show five?","How can three switches show the number five?",4,"hook",None,None),
        stage("Four, two, one","The places are worth four, two and one. Turn on the four.",5,"build",3.3,None),
        stage("Turn on the one","Now turn on the one. Four plus one is five. One zero one.",5,"closing",0,1.15)]}
if __name__=="__main__":Path(__file__).with_name("binary-demo.json").write_text(json.dumps(story,indent=2)+"\n",encoding="utf-8")
