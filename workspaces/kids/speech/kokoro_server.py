"""Opt-in loopback narration adapter for the creator-selected Kokoro model."""
import argparse, base64, hmac, io, json, math, os, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MODEL="kokoro-82m"
DEFAULT_SPEED=.94
BELLA_STOCK_SPEED=1.0

def default_speed_for_voice(voice):
    return BELLA_STOCK_SPEED if voice=="af_bella" else DEFAULT_SPEED
AUDITION_VOICES=("af_sky","af_bella","af_heart","am_puck","am_fenrir")

def phonemes_to_words(text,timings,duration):
    """Map whitespace-separated phoneme groups only when counts match text tokens."""
    tokens=text.split();groups=[];group=[]
    for mark in timings:
        if mark.phoneme.isspace():
            if group:groups.append(group);group=[]
        else:group.append(mark)
    if group:groups.append(group)
    if len(groups)!=len(tokens):return []
    words=[];prev=0
    for token,marks in zip(tokens,groups):
        start=max(prev,float(marks[0].start),0);end=min(duration,float(marks[-1].end))
        if not math.isfinite(start+end) or end-start<.01:return []
        words.append({"text":token,"start":round(start,4),"end":round(end,4)});prev=end
    return words

def run(model_path,voices_path,port,ready_file=None):
    os.environ["ONNX_PROVIDER"]="CPUExecutionProvider"
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro
    model=Kokoro(str(model_path),str(voices_path))
    allowed=sorted(x for x in model.get_voices() if x.startswith(("am_","af_")))
    lock=threading.Lock();key=os.environ.get("VIDEO_SPEECH_KEY","")
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def permitted(self):
            return self.headers.get("Host") in (f"127.0.0.1:{port}",f"localhost:{port}") and (not key or hmac.compare_digest(self.headers.get("Authorization",""),"Bearer "+key))
        def send(self,status,data,typ="application/json"):
            if typ=="application/json":data=json.dumps(data).encode()
            self.send_response(status);self.send_header("Content-Type",typ);self.send_header("Content-Length",str(len(data)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(data)
        def do_GET(self):
            if not self.permitted():return self.send(403,{"error":"Local authorized host required"})
            if self.path=="/v1/models":return self.send(200,{"data":[{"id":MODEL}],"voices":allowed,"audition_voices":[v for v in AUDITION_VOICES if v in allowed],"default_speed":DEFAULT_SPEED,"bella_stock_speed":BELLA_STOCK_SPEED,"timing":"model-predicted phoneme durations"})
            return self.send(404,{"error":"Unknown endpoint"})
        def do_POST(self):
            if not self.permitted():return self.send(403,{"error":"Local authorized host required"})
            if self.path not in ("/v1/audio/speech","/v1/audio/speech_timed"):return self.send(404,{"error":"Unknown endpoint"})
            try:
                size=int(self.headers.get("Content-Length","0"))
                if not 0<size<=32768:raise ValueError()
                req=json.loads(self.rfile.read(size))
                text=req.get("input");voice=req.get("voice");speed=req.get("speed",default_speed_for_voice(voice))
                if not isinstance(text,str) or not 0<len(text.strip())<=3500 or req.get("model")!=MODEL or voice not in allowed or req.get("response_format","wav")!="wav":raise ValueError()
                if isinstance(speed,bool) or not isinstance(speed,(int,float)) or not .75<=speed<=1.25:raise ValueError()
            except (ValueError,TypeError,AttributeError):return self.send(400,{"error":"Select supported model/US voice, text, WAV and speed"})
            if not lock.acquire(blocking=False):return self.send(429,{"error":"Narration already in progress"})
            try:
                samples,rate,times=model.create_timed(text,voice=voice,speed=speed,lang="en-us",sentence_pause=.24)
                if not len(samples) or len(samples)/rate>180 or not np.all(np.isfinite(samples)):raise ValueError()
                buffer=io.BytesIO();sf.write(buffer,samples,rate,format="WAV",subtype="PCM_16");audio=buffer.getvalue()
                if self.path.endswith("_timed"):
                    words=phonemes_to_words(text,times,len(samples)/rate)
                    return self.send(200,{"audio":base64.b64encode(audio).decode(),"words":words,"timing":"model-predicted" if words else "unavailable","duration":len(samples)/rate,"model":MODEL,"voice":voice})
                return self.send(200,audio,"audio/wav")
            except Exception:return self.send(500,{"error":"Kokoro synthesis failed; check local model and voice files"})
            finally:lock.release()
    print(f"Kokoro narration listening on http://127.0.0.1:{port}/v1 (local only)",flush=True)
    with ThreadingHTTPServer(("127.0.0.1",port),Handler) as server:
        if ready_file is not None:
            if not key:
                raise RuntimeError("Built-in narration requires a per-session key")
            temporary=ready_file.with_suffix(".tmp")
            temporary.write_text(json.dumps({"state":"ready","message":"Built-in Kokoro narration ready","voices":allowed}),encoding="utf-8")
            os.replace(temporary,ready_file)
        server.serve_forever()
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--model",type=Path,required=True);p.add_argument("--voices",type=Path,required=True);p.add_argument("--port",type=int,default=8780);p.add_argument("--ready-file",type=Path);a=p.parse_args()
    if not a.model.is_file() or not a.voices.is_file():raise SystemExit("Supply reviewed local model and voices files")
    run(a.model,a.voices,a.port,a.ready_file)
