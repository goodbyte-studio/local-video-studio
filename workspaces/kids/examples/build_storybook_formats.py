"""Rebuild the same shadow story as compact square and purpose-built short video."""
import copy,hashlib,json,re
from pathlib import Path

HERE=Path(__file__).resolve().parent

def expand(story):
    out=copy.deepcopy(story);definitions=out.pop("artwork",{})
    for s in out["scenes"]:
        for item in s["world"]["items"]:
            if "ref" in item:
                item.update(copy.deepcopy(definitions[item.pop("ref")]))
    return out

def compact(story):
    out=expand(story);art={};seen={}
    for s in out["scenes"]:
        s["world"]["frame_format"]=out["format"]
        for item in s["world"]["items"]:
            if item["asset"] not in ("canvas","vector"):continue
            definition={"asset":item["asset"],"shapes":item.pop("shapes")}
            digest=hashlib.sha256(json.dumps(definition,sort_keys=True,separators=(",",":")).encode()).hexdigest()
            if digest not in seen:
                key=re.sub(r"[^a-z0-9]+","-",item["name"].lower()).strip("-")[:35]+"-"+digest[:10]
                art[key]=definition;seen[digest]=key
            item["ref"]=seen[digest]
    out["artwork"]=art
    return out

def yshort(y):return .485+(y-.5)*9/16

def portrait(story):
    out=expand(story);out["format"]="short"
    out["description"] += " Portrait framing preserves the shadow and rabbit's relative geometry."
    for n,s in enumerate(out["scenes"]):
        w=s["world"];w["frame_format"]="short"
        for item in w["items"]:
            if item["asset"]=="canvas":
                # Extend the sky and grass beyond the old square stage instead of stretching it.
                for i,shape in enumerate(item["shapes"]):
                    if i==0:continue # full sky/background
                    if "points" in shape:
                        shape["points"]=[[x,1 if y==1 else yshort(y)] for x,y in shape["points"]]
                    else:
                        if "y" in shape:shape["y"]=yshort(shape["y"])
                        if "h" in shape:
                            if i==3:shape["h"]=1-shape["y"] # grass runs to bottom
                            else:shape["h"]*=9/16
                    # The portrait has a wider sky. The original meadow keeps its scale.
                # A soft pair of faraway clouds placed well above the Sun's path.
                clouds=[{"kind":"ellipse","x":.08,"y":.165,"w":.18,"h":.045,"fill":"#eef5ed"},
                        {"kind":"ellipse","x":.13,"y":.145,"w":.10,"h":.06,"fill":"#eef5ed"},
                        {"kind":"ellipse","x":.71,"y":.19,"w":.20,"h":.042,"fill":"#eef5ed"},
                        {"kind":"ellipse","x":.75,"y":.17,"w":.10,"h":.06,"fill":"#eef5ed"}]
                item["shapes"][1:1]=clouds
            else:
                item["y"]=yshort(item.get("y",.5))
                for k in item.get("keyframes",[]):
                    if "y" in k:k["y"]=yshort(k["y"])
        poses=[
            [(0,"notice"),(2.6,"curious"),(4.5,"wait")],
            [(0,"wait"),(2,"notice"),(4.6,"curious")],
            [(0,"curious"),(3.5,"notice"),(5.8,"wait")],
            [(0,"wait"),(2.2,"delighted"),(4.8,"rest")]
        ][n]
        for item in w["items"]:
            if item["asset"] in ("mascot","mascot_shadow"):
                item["acting"]=[{"t":t,"pose":pose} for t,pose in poses]
        for key in w["camera"]:
            if "y" in key:key["y"]=yshort(key["y"])
            key["zoom"]=min(1.25,key.get("zoom",1)+.10)
        # Lock horizon and Sun in the demonstration; preserve the square story's cut semantics.
    return out

if __name__=="__main__":
    source=expand(json.loads((HERE/"little-shadow.json").read_text()))
    for name,s in [("little-shadow",compact(source)),("little-shadow-portrait",compact(portrait(source)))]:
        (HERE/(name+".json")).write_text(json.dumps(s,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
