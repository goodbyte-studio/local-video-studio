"""Audience-aware production defaults for an adult-operated children's content studio."""
AGE_GROUPS=("3-5","6-9")
MODES=("learn","story","singalong")
GENTLE=("cut","fade","slide-left","slide-right","rise","scale")

def envelope(data):
    age=data.get("age_group","6-9")
    mode=data.get("content_mode","learn")
    return {"age_group":age if age in AGE_GROUPS else "6-9","content_mode":mode if mode in MODES else "learn"}

def gentle_scene(scene,age):
    minimum=5 if age=="3-5" else 4
    before=scene["duration"]
    scene["duration"]=max(minimum,before)
    scene["visual_style"]="storybook"
    if scene.get("motion") not in ("static","push","pull"):scene["motion"]="static"
    for key in ("host_enter","host_exit"):
        if scene.get(key) not in GENTLE:scene[key]="fade"
    cleaned=[]
    for cue in scene.get("objects",[])[:3 if age=="3-5" else 5]:
        if cue["end"]>=before:cue["end"]=scene["duration"]
        if cue["enter"] not in GENTLE:cue["enter"]="fade"
        if cue["exit"] not in GENTLE:cue["exit"]="fade"
        cue["ease"]="smooth"
        cue["transition"]=max(.65,cue["transition"])
        cleaned.append(cue)
    scene["objects"]=cleaned
    return scene
