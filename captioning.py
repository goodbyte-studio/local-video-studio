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
