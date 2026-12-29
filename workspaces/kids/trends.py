"""Opt-in adapters for recent video demand and Last30Days research."""
import datetime as dt
import json, os, subprocess, sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):raise ValueError("Unexpected provider redirect")

def youtube_get(method,params):
    if method not in ("search","videos"): raise ValueError("Unsupported YouTube endpoint")
    key=os.environ.get("VIDEO_YOUTUBE_API_KEY")
    if not key:raise ValueError("Set VIDEO_YOUTUBE_API_KEY locally to search YouTube statistics")
    url="https://www.googleapis.com/youtube/v3/"+method+"?"+urlencode(dict(params,key=key))
    try:
        with build_opener(NoRedirect()).open(Request(url,headers={"Accept":"application/json"}),timeout=30) as res:
            return json.loads(res.read(4*1024*1024))
    except Exception:
        raise ValueError("YouTube API request failed; check key, enabled API and quota") from None

def youtube_recent(query,region="US",now=None):
    query=str(query).strip()[:150]
    if not query:raise ValueError("Enter a niche or topic")
    now=now or dt.datetime.now(dt.timezone.utc)
    since=(now-dt.timedelta(days=30)).isoformat().replace("+00:00","Z")
    result=youtube_get("search",{"part":"snippet","type":"video","q":query,"publishedAfter":since,"order":"viewCount","maxResults":25,"regionCode":region if region in ("US","IN","GB","CA","AU") else "US"})
    ids=[x.get("id",{}).get("videoId") for x in result.get("items",[]) if x.get("id",{}).get("videoId")]
    if not ids:return []
    detail=youtube_get("videos",{"part":"snippet,statistics,contentDetails","id":",".join(ids)})
    out=[]
    for item in detail.get("items",[]):
        snippet=item.get("snippet",{});stats=item.get("statistics",{})
        try:published=dt.datetime.fromisoformat(snippet["publishedAt"].replace("Z","+00:00"))
        except (KeyError,ValueError):continue
        age=max(0.25,(now-published).total_seconds()/86400)
        views=int(stats.get("viewCount",0))
        out.append({"title":str(snippet.get("title",""))[:250],"channel":str(snippet.get("channelTitle",""))[:150],"url":"https://www.youtube.com/watch?v="+str(item["id"]),"published":published.isoformat(),"views":views,"likes":int(stats["likeCount"]) if "likeCount" in stats else None,"comments":int(stats["commentCount"]) if "commentCount" in stats else None,"average_views_per_day":round(views/age),"duration":item.get("contentDetails",{}).get("duration","")})
    return sorted(out,key=lambda x:x["average_views_per_day"],reverse=True)

def last30days(query,discover=False):
    """Only run an operator-installed, reviewed Last30Days script explicitly configured in env."""
    script=os.environ.get("VIDEO_LAST30DAYS_SCRIPT")
    if not script or not Path(script).is_file():raise ValueError("Configure VIDEO_LAST30DAYS_SCRIPT with your reviewed local last30days.py")
    query=str(query).strip()[:300]
    if not query:raise ValueError("Enter a topic or niche")
    # The topic is an argument, never a shell command. No browser-cookie reads or publishing flags.
    args=[sys.executable,str(Path(script).resolve()),"--emit=json","--no-browser-cookies"]
    if discover:args+=["--discover="+query,"--discover-shallow"]
    else:args+=["--research-only","--no-research-persistence","--",query]
    try:
        result=subprocess.run(args,capture_output=True,timeout=300,check=True)
        if len(result.stdout)>8*1024*1024:raise ValueError("Research response too large")
        return json.loads(result.stdout)
    except (OSError,subprocess.SubprocessError,ValueError):
        raise ValueError("Last30Days failed; check configured installation and source access") from None
