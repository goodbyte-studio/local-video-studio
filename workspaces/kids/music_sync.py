"""Analysis and mixing of existing, rights-confirmed background audio only."""
from dataclasses import dataclass
from bisect import bisect_left
from array import array
import math
import statistics
import subprocess


@dataclass(frozen=True)
class Profile:
    snap_seconds: float
    min_visual_spacing: float
    max_bed_gain: float
    threshold: float
    ratio: float
    attack_ms: int
    release_ms: int


PROFILES = {
    "general": Profile(.12, .75, .35, .065, 5, 18, 300),
    "kids": Profile(.075, 1.5, .18, .045, 7, 35, 450),
}


def finite(value, low, high, label):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError("Invalid " + label)
    return float(value)


def profile(name):
    if name not in PROFILES:
        raise ValueError("Unknown music-sync profile")
    return PROFILES[name]


def onset_estimates(envelope, hop_seconds=.02):
    """Find observed positive RMS rises. No interpolated or fabricated beat grid."""
    hop_seconds = finite(hop_seconds, .005, .1, "envelope hop")
    if len(envelope) > math.ceil(300/hop_seconds) + 1:
        raise ValueError("Analysis limited to five minutes")
    e = [finite(x, 0, 1, "envelope sample") for x in envelope]
    flux = [max(0, b-a) for a,b in zip(e,e[1:])]
    if not flux or max(flux) < .003:
        return []
    med = statistics.median(flux)
    mad = statistics.median(abs(x-med) for x in flux)
    threshold = max(.003, max(flux)*.09, med+3*mad, statistics.mean(flux)*1.7)
    peaks=[]; last=-10
    for i,v in enumerate(flux):
        t = (i+1)*hop_seconds
        if v < threshold or (i and v < flux[i-1]) or (i+1<len(flux) and v <= flux[i+1]):
            continue
        if t-last < .24:
            # Keep the stronger peak inside a short transient cluster.
            if peaks and v > peaks[-1][1]:
                peaks[-1]=(t,v);last=t
            continue
        peaks.append((t,v));last=t
    return [round(t,3) for t,_ in peaks[:1200]]


def tempo_estimate(markers):
    """Report only a repeated observed spacing; half/double tempo stays ambiguous."""
    if len(markers) < 6:
        return None
    intervals=[b-a for a,b in zip(markers,markers[1:]) if .3 <= b-a <= 1]
    if len(intervals)<5:
        return None
    period=statistics.median(intervals)
    agreement=sum(abs(x-period) <= period*.12 for x in intervals)/max(1,len(markers)-1)
    if agreement < .65:
        return None
    return {"approximate_bpm":round(60/period,1),"regularity":round(agreement,2),
            "note":"Observed onset spacing only; half/double tempo may be ambiguous."}


def analyze_authorized(path, *, authorized, rights_notes):
    """Inspect up to five minutes of an actual local, authorized track."""
    if authorized is not True or not isinstance(rights_notes,str) or not rights_notes.strip():
        raise ValueError("Confirm the audio license/rights before analyzing")
    from pathlib import Path
    path=Path(path)
    if not path.is_file():
        raise ValueError("Select an existing local audio file")
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(path),"-t","300",
                                 "-vn","-ac","1","-ar","8000","-f","s16le","pipe:1"],
                                timeout=90)
    s=array("h");s.frombytes(raw)
    hop=160
    envelope=[math.sqrt(sum((v/32768)**2 for v in s[i:i+hop])/hop)
              for i in range(0,len(s)-hop+1,hop)]
    hits=onset_estimates(envelope)
    return {"duration_analyzed_seconds":round(len(s)/8000,3),
            "onset_markers":hits,"tempo":tempo_estimate(hits),
            "method":"Approximate observed mono energy rises. Review before use; not a tempo ground truth."}


def map_markers(markers, track_duration, timeline_duration, *, offset=0, loop=False):
    track_duration=finite(track_duration,.05,18000,"track duration")
    timeline_duration=finite(timeline_duration,.05,18000,"timeline duration")
    offset=finite(offset,0,timeline_duration,"track offset")
    if type(loop) is not bool:
        raise ValueError("Specify whether the actual bed loops")
    if len(markers)>1200:
        raise ValueError("Too many markers")
    clean=sorted(set(finite(x,0,track_duration,"marker") for x in markers))
    if not clean:
        return []
    mapped=set(); k=0
    while offset+k*track_duration < timeline_duration:
        for marker in clean:
            t=offset+k*track_duration+marker
            if 0 <= t <= timeline_duration:
                mapped.add(round(t,3))
            if len(mapped)>=10000:
                raise ValueError("Mapped marker limit exceeded")
        if not loop:break
        k+=1
    return sorted(mapped)


def suggest_visual_sync(events, markers, timeline_duration, name="general"):
    """Suggest movable visual-only event timing; never edits captions, speech or scenes.

    Events have id, kind (visual_keyframe or camera_move), time, window_start and
    window_end in seconds, and optional locked boolean. Other kinds are immutable.
    Each accepted suggestion stays within its own semantic/scene window.
    """
    p=profile(name)
    timeline_duration=finite(timeline_duration,.05,18000,"timeline duration")
    if len(events)>2000 or len(markers)>10000:
        raise ValueError("Timing plan too large")
    marks=sorted(set(finite(x,0,timeline_duration,"timeline marker") for x in markers))
    clean=[]
    for event in events:
        t=finite(event.get("time"),0,timeline_duration,"event time")
        a=finite(event.get("window_start",t),0,t,"event window start")
        b=finite(event.get("window_end",t),t,timeline_duration,"event window end")
        clean.append((t,a,b,event))
    clean.sort(key=lambda x:x[0])
    result=[]
    # Preserve order and avoid crowding other visual actions. Lock any event with
    # a different purpose (speech/caption/scene boundary/cut/etc.).
    positions=[x[0] for x in clean]
    for i,(t,a,b,e) in enumerate(clean):
        if e.get("kind") not in ("visual_keyframe","camera_move") or e.get("locked") is True:
            continue
        at=bisect_left(marks,t)
        candidates=marks[max(0,at-1):min(len(marks),at+1)]
        for nearest in sorted(candidates,key=lambda x:(abs(x-t),x)):
            if not a<=nearest<=b or abs(nearest-t)>p.snap_seconds or abs(nearest-t)<.001:
                continue
            prev=positions[i-1] if i else -math.inf
            nxt=positions[i+1] if i+1<len(positions) else math.inf
            if nearest-prev < p.min_visual_spacing or nxt-nearest < p.min_visual_spacing:
                continue
            positions[i]=nearest
            result.append({"id":e.get("id"),"kind":e["kind"],"from":round(t,3),
                           "to":nearest,"delta_seconds":round(nearest-t,3),
                           "reason":"Nearby observed audio onset; review against scene intent."})
            break
    return result


def mix_filter(duration, bed_gain, name="general", *, duck=True, detector_input=None,
               bed_input="1:a", main_input="0:a"):
    """Build bounded FFmpeg graph for existing tracks; no changes to speech pacing.

    Main defaults to the rendered scene audio, so any effects may also trigger
    ducking. If available, pass a separately timed voice-only detector stream.
    """
    p=profile(name)
    duration=finite(duration,.05,18000,"mix duration")
    gain=finite(bed_gain,0,p.max_bed_gain,"background gain")
    if type(duck) is not bool:
        raise ValueError("Invalid duck preference")
    import re
    for label in (main_input,bed_input,detector_input):
        if label is not None and not re.fullmatch(r"[0-9]{1,2}:a(?::[0-9]{1,2})?",label):
            raise ValueError("Invalid audio input label")
    if main_input==bed_input or detector_input==bed_input:
        raise ValueError("Use distinct audio inputs")
    d=f"{duration:.6f}"
    fmt=f"aformat=sample_rates=48000:channel_layouts=stereo,asetpts=N/SR/TB,apad,atrim=duration={d}"
    fadein=min(.25,duration/3); fadeout=min(.45,duration/3)
    graph=[f"[{main_input}]{fmt}[main]"]
    graph.append(f"[{bed_input}]{fmt},volume={gain:.6f},afade=t=in:d={fadein:.6f},afade=t=out:st={duration-fadeout:.6f}:d={fadeout:.6f}[bed]")
    primary="main"
    if duck:
        if detector_input and detector_input!=main_input:
            graph.append(f"[{detector_input}]{fmt}[det]")
        else:
            graph.append("[main]asplit[primary][det]")
            primary="primary"
        graph.append(f"[bed][det]sidechaincompress=threshold={p.threshold}:ratio={p.ratio}:attack={p.attack_ms}:release={p.release_ms}:detection=rms:link=maximum[bg]")
    else:
        graph.append("[bed]anull[bg]")
    graph.append(f"[{primary}][bg]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:level=0:latency=1,atrim=duration={d}[a]")
    return ";".join(graph)


def storyboard_suggestions(story, analysis, actual_track_duration, name="general",
                           actual_scene_durations=None):
    """Read-only timing suggestions for interior directed-world keyframes.

    Timeline here excludes opening/closing bookends because the existing
    renderer mixes the track before applying bookends.
    """
    events=[]; elapsed=0; actual_scene_durations=actual_scene_durations or []
    for i,scene in enumerate(story.get("scenes",[])):
        seconds=actual_scene_durations[i] if i<len(actual_scene_durations) else scene["duration"]
        world=scene.get("world") or {}
        groups=[("camera_move","camera",world.get("camera",[]))]
        groups.extend(("visual_keyframe",f"item{j}",item.get("keyframes",[]))
                      for j,item in enumerate(world.get("items",[])))
        for kind, label, frames in groups:
            # First and final keyframes anchor the scene; only interior movements
            # can be candidates. Frame sizes and visual values remain unchanged.
            for j in range(1,len(frames)-1):
                t=frames[j]["t"]
                if not 0<t<seconds:continue
                a=max(0,frames[j-1]["t"]+.001)
                b=min(seconds,frames[j+1]["t"]-.001)
                if not a<=t<=b:continue
                events.append({"id":f"Scene {i+1} · {label} frame {j+1}","kind":kind,
                               "time":elapsed+t,"window_start":elapsed+a,"window_end":elapsed+b,
                               "locked":frames[j].get("locked") is True})
        elapsed+=seconds
    marks=map_markers(analysis["onset_markers"],actual_track_duration,elapsed,
                      loop=story.get("bed_loop",True))
    return suggest_visual_sync(events,marks,elapsed,name)
