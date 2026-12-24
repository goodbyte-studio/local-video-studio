"""Deterministic test-only, loopback OpenAI-compatible substitute. Not an AI model."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import json,threading
from contextlib import contextmanager

STORY=Path(__file__).resolve().parents[1]/"examples"/"binary-demo.json"

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send_json(self,obj,status=200):
        raw=json.dumps(obj).encode()
        self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
    def do_GET(self):
        if self.path=="/v1/models":self.send_json({"data":[{"id":"fixture-json"},{"id":"fixture-json"},{"id":"fixture-broken"}]})
        elif self.path=="/redirect":
            self.send_response(302);self.send_header("Location","http://127.0.0.1:1/");self.end_headers()
        else:self.send_json({"error":"fixture private debug body"},404)
    def do_POST(self):
        if self.path!="/v1/chat/completions":return self.send_json({"error":"fixture private debug body"},404)
        payload=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.requests.append(payload)
        if payload["model"]=="fixture-auth":return self.send_json({"error":"fixture private debug body"},401)
        if payload["model"]=="fixture-quota":return self.send_json({"error":"fixture private debug body"},429)
        if payload["model"] not in ("fixture-json","fixture-broken"):return self.send_json({"error":"fixture private debug body"},404)
        if payload["model"]=="fixture-broken":content="INVALID-FIXTURE-RESPONSE"
        elif payload.get("max_tokens")==32:content='{"ok":true}'
        else:
            system=payload["messages"][0]["content"]
            if system.startswith("You are a research editor"):
                content=json.dumps({"pitches":[{"title":"A fixture sunset","hook":"Why red?","angle":"Ray paths","visual_payoff":"Draw short and long paths","why_now":"Evergreen","verify":"Check the source","source_urls":["https://nasa.gov/fixture","https://invented.invalid"]}]})
            elif system.startswith("Act as an experienced documentary director"):
                content=json.dumps({"angle":"Three switches encode a number","hook":"How can three switches show five?","beats":["question","place values","answer"]})
            elif system.startswith("Act as a cinematographer"):
                content=json.dumps({"shots":[{"index":i,"shot_type":"b-roll","motion":"static"} for i in range(3)]})
            elif system.startswith("Act as the editor"):
                content=json.dumps({"pacing_notes":["Fixed fixture, not an independent review"],"visual_notes":["Inspect the actual render"]})
            elif payload["messages"][-1]["content"].startswith("Return the complete required JSON"):
                content=json.dumps(json.loads(STORY.read_text()))
            else:content="INVALID-FIXTURE-RESPONSE"
        self.send_json({"choices":[{"message":{"content":content},"finish_reason":"stop"}]})

@contextmanager
def server():
    http=ThreadingHTTPServer(("127.0.0.1",0),Handler);http.requests=[]
    thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
    try:yield http,"http://127.0.0.1:"+str(http.server_port)+"/v1"
    finally:http.shutdown();http.server_close();thread.join()

if __name__=="__main__":
    with server() as (s,url):
        print(url,flush=True)
        threading.Event().wait()
