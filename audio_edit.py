"""Analyze existing, authorized audio only; no music synthesis."""
from array import array
import math, statistics, subprocess

def onset_markers(samples,rate=8000):
    # Energy-rise onset heuristic, not definitive BPM or musical beat tracking.
    hop=max(1,rate//50)
    energy=[]
    for i in range(0,len(samples)-hop+1,hop):
        block=samples[i:i+hop]
        energy.append(math.sqrt(sum(x*x for x in block)/hop))
    flux=[max(0,energy[i]-energy[i-1]) for i in range(1,len(energy))]
    if not flux:return []
    threshold=max(250,statistics.median(flux)+statistics.mean(flux)*1.6)
    hits=[]; last=-100
    for i in range(1,len(flux)-1):
        t=(i+1)*hop/rate
        if flux[i]>threshold and flux[i]>=flux[i-1] and flux[i]>=flux[i+1] and t-last>=.35:
            hits.append(round(t,2));last=t
    return hits[:800]

def analyze(path):
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(path),"-t","300","-vn","-ac","1","-ar","8000","-f","s16le","pipe:1"],timeout=90)
    samples=array("h");samples.frombytes(raw)
    return {"duration_analyzed_seconds":round(len(samples)/8000,2),"onset_markers":onset_markers(samples),"method":"Approximate energy rises; review or edit before synchronizing. No audio generated."}

AUDIO_EXTENSIONS={".wav",".mp3",".m4a",".ogg",".flac"}

def uploaded_tracks(assets,bed):
    """Collect actual selected inputs, not metadata from an untrusted storyboard."""
    if not isinstance(assets,list) or any(not isinstance(a,dict) for a in assets):
        raise ValueError("Invalid scene assets")
    tracks=[]
    if bed:tracks.append(("background",None,bed))
    for i,a in enumerate(assets):
        for role in ("voice","effect"):
            if a.get(role):tracks.append((role,i,a[role]))
    if any(not isinstance(v,dict) for _,_,v in tracks):raise ValueError("Invalid audio upload")
    return tracks

def require_permission(assets,bed,authorized,notes):
    tracks=uploaded_tracks(assets,bed)
    if tracks and (authorized is not True or not isinstance(notes,str) or not notes.strip()):
        raise ValueError("Confirm rights and record the source/license of each uploaded audio track")
    return tracks
