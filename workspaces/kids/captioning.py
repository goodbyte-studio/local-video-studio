"""Balanced readable caption phrases. Timings are estimated, not speech alignment."""
def caption_chunks(words, max_words=6, max_chars=38):
    # Dynamic programming avoids tiny final fragments and prefers natural phrase breaks.
    n=len(words)
    score=[float("inf")]*(n+1);score[n]=0
    choices=[0]*n
    for i in range(n-1,-1,-1):
        for j in range(i+1,min(n,i+max_words)+1):
            phrase=" ".join(words[i:j])
            if len(phrase)>max_chars and j>i+1:break
            count=j-i
            penalty=(count-4.5)**2 + (12 if count==1 and n>1 else 0)
            penalty+=14*sum(w.endswith((".","!","?")) for w in words[i:j-1])
            if j<n:
                if words[j-1].endswith((".","!","?")):penalty-=9
                elif words[j-1].endswith((",",";",":")):penalty-=3
                if words[j-1].lower() in {"a","an","the","to","of","and","in","with","for"}:penalty+=5
            if penalty+score[j]<score[i]:
                score[i]=penalty+score[j];choices[i]=j
    chunks=[];i=0
    while i<n:
        j=choices[i];chunks.append(words[i:j]);i=j
    return chunks

def estimated_spans(text, seconds, max_chars=38):
    """Phrase boundaries estimated from text, including pause weights; never word alignment."""
    chunks=caption_chunks(text.split(),max_chars=max_chars)
    if not chunks or seconds<=0:return []
    weights=[sum(1+min(.4,len(w)*.035)+(.35 if w.endswith((".","!","?")) else .13 if w.endswith((",",":",";")) else 0) for w in c) for c in chunks]
    total=sum(weights);elapsed=0;result=[]
    for c,weight in zip(chunks,weights):
        start=seconds*elapsed/total
        elapsed+=weight
        result.append((start,min(seconds,seconds*elapsed/total)," ".join(c)))
    return result

import math

def validate_manual(raw):
    """Explicit creator cue times, in seconds relative to a scene, not word alignment."""
    if raw is None:return []
    if not isinstance(raw,list) or len(raw)>100:raise ValueError("Manual captions must be a list of up to 100 cues")
    out=[];previous=0
    for i,row in enumerate(raw,1):
        if not isinstance(row,dict):raise ValueError(f"Caption {i}: invalid cue")
        start,end,text=row.get("start"),row.get("end"),row.get("text")
        if any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) for v in (start,end)):
            raise ValueError(f"Caption {i}: enter numeric start/end seconds")
        if not (0<=start<end<=180) or start<previous-1e-6 or end-start<.10:
            raise ValueError(f"Caption {i}: times must be ordered, non-overlapping and at least 0.1 seconds")
        if not isinstance(text,str) or not text.strip() or len(text.strip())>76 or any(ord(c)<32 for c in text):
            raise ValueError(f"Caption {i}: enter 1–76 plain-text characters")
        out.append({"start":float(start),"end":float(end),"text":text.strip()})
        previous=end
    return out

def scene_spans(scene,seconds,voice_seconds=None,max_chars=38):
    manual=validate_manual(scene.get("captions"))
    if manual:
        if manual[-1]["end"]>seconds+.001:raise ValueError("Manual caption exceeds rendered scene duration; adjust cue or scene length")
        return [(c["start"],c["end"],c["text"]) for c in manual],"manual"
    spoken=voice_seconds if voice_seconds is not None else seconds
    return estimated_spans(scene.get("narration",""),min(seconds,spoken),max_chars),"estimated narration duration" if voice_seconds is not None else "estimated scene duration"


def validate_word_cues(raw,narration):
    if not raw:return []
    if not isinstance(raw,list) or len(raw)>600 or len(raw)!=len(narration.split()):
        raise ValueError("Word timing must match narration word count")
    out=[];prev=0
    for cue,text in zip(raw,narration.split()):
        if not isinstance(cue,dict) or cue.get("text")!=text:raise ValueError("Word timing text mismatch")
        a,b=cue.get("start"),cue.get("end")
        if any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) for v in (a,b)) or not 0<=a<b<=180 or a<prev-.001:raise ValueError("Invalid ordered word timings")
        out.append({"start":float(a),"end":float(b),"text":text});prev=b
    return out

def word_phrase_spans(words,seconds,max_chars=30):
    chunks=caption_chunks([w["text"] for w in words],max_words=5,max_chars=max_chars)
    out=[];i=0
    for chunk in chunks:
        group=words[i:i+len(chunk)];i+=len(chunk)
        start=group[0]["start"];end=min(seconds,group[-1]["end"]+.12,words[i]["start"] if i<len(words) else seconds)
        if end-start>=.1:out.append((start,end," ".join(chunk)))
    return out
