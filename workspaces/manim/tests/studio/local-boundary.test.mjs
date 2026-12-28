import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { networkInterfaces } from 'node:os';
import { localServiceRoot, directLocalFetch, boundedJson, boundedResponseBytes } from '../../src/engine/localHttpBoundary.ts';

const listen = async server => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
};
const close = server => new Promise(resolve => server.close(resolve));

test('single-user server enforces peer/host/origin and proxy boundaries', async t => {
  let mode = 'normal', hits = 0, redirects = 0, auth;
  const held=[];
  const sink = createServer((_req,res) => { redirects++; res.end('not expected'); });
  const sinkPort = await listen(sink);
  const provider = createServer((req,res) => {
    hits++;
    auth = req.headers.authorization;
    if (mode === 'hold') { held.push(res); return; }
    if (mode === 'redirect') {
      res.writeHead(307, {location: `http://127.0.0.1:${sinkPort}/sink`});
      res.end(); return;
    }
    if (mode === 'error') {
      res.writeHead(401, {'content-type':'application/json'});
      res.end(JSON.stringify({error:'fixture-key-must-stay-private'})); return;
    }
    if (mode === 'oversize') {
      res.writeHead(200, {'content-type':'application/json','content-length': 4*1024*1024+1});
      res.end('{}'); return;
    }
    if (req.url === '/v1/audio/speech') {
      res.writeHead(200, {'content-type':'audio/mpeg'}); res.end(Buffer.from([1,2,3])); return;
    }
    res.setHeader('content-type','application/json');
    if (req.url.endsWith('/api/tags')) res.end(JSON.stringify({models:[{name:'fixture-model'}]}));
    else if(req.url.endsWith('/v1/models')) res.end(JSON.stringify({data:[{id:'fixture-model'}]}));
    else if(req.url.endsWith('/api/chat')) res.end(JSON.stringify({message:{content:'hello'}}));
    else if(req.url.endsWith('/v1/chat/completions')) res.end(JSON.stringify({choices:[{message:{content:'hello'}}]}));
    else { res.statusCode=404; res.end('{}'); }
  });
  const providerPort = await listen(provider);
  const reserve = createServer();
  const port = await listen(reserve); await close(reserve);
  const origin = `http://127.0.0.1:${port}`;
  const local = `http://127.0.0.1:${providerPort}`;
  const child = spawn(process.execPath, ['--import','tsx','server.ts'], {env:{...process.env, PORT:String(port), NODE_ENV:'development', GEMINI_API_KEY:'', GOOGLE_API_KEY:'', GOOGLE_GENAI_USE_VERTEXAI:'false'},stdio:['ignore','pipe','pipe']});
  let startup = '';
  child.stdout.on('data', chunk => { startup += chunk; });
  child.stderr.on('data', chunk => { startup += chunk; });
  try {
    let ready = false;
    for(let i=0;i<100;i++) {
      const r = await fetch(origin+'/api/health').catch(()=>null);
      if(r?.ok) { ready = true; assert.equal((await r.json()).aiConfigured,false); break; }
      if(child.exitCode!==null) break;
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(ready, 'server failed to start: '+startup.slice(0,1000));
    // Test only an interface belonging to this same isolated test computer.
    let nonLoopback;
    try { nonLoopback = Object.values(networkInterfaces()).flat().find(x=>x?.family==='IPv4'&&!x.internal); }
    catch { t.diagnostic('Environment prevents interface enumeration; actual LAN-denial probe unavailable.'); }
    if(nonLoopback) {
      const r=await fetch(`http://${nonLoopback.address}:${port}/api/health`,{signal:AbortSignal.timeout(1500)}).catch(()=>null);
      assert.equal(r,null,'server must not accept local-network connections');
    }
    async function post(path,body,headers={}) {
      return fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...headers},body:JSON.stringify(body)});
    }
    const model = {baseUrl:local+'/v1/',apiKey:'fixture-key-must-stay-private',model:'fixture-model',messages:[{role:'user',content:'hi'}],preset:'openai'};
    let r = await post('/api/local-ai/models',model);
    assert.equal(r.status,200); assert.deepEqual((await r.json()).models,['fixture-model']);
    assert.equal(auth,'Bearer fixture-key-must-stay-private');
    r=await post('/api/local-ai/chat',model); assert.equal(r.status,200); assert.equal((await r.json()).content,'hello');
    r=await post('/api/local-ai/chat',{...model,preset:'ollama'}); assert.equal(r.status,200);
    r=await post('/api/local-ai/audio/speech',{ttsBaseUrl:local,text:'fixture'});
    assert.equal(r.status,200); assert.equal((await r.json()).base64Audio,'AQID');
    r=await post('/api/local-ai/chat',{...model,baseUrl:local+'/openai/v1'});
    assert.equal(r.status,200); assert.equal((await r.json()).content,'hello');
    const before=hits;
    for(const headers of [{Origin:'https://other.invalid'},{'Sec-Fetch-Site':'cross-site'},{Origin:'null'}]) {
      r=await post('/api/local-ai/chat',model,headers); assert.equal(r.status,403);
    }
    const hostileHost = await new Promise((resolve,reject)=>{
      const req=request(origin+'/api/health',{headers:{Host:'untrusted.invalid'}},res=>{res.resume();resolve(res.statusCode)});req.on('error',reject);req.end();
    });
    assert.equal(hostileHost,403);
    r=await post('/api/local-ai/chat',model,{'Content-Type':'text/plain'}); assert.equal(r.status,415);
    for(const baseUrl of ['https://example.invalid',local+'/../unsafe',local+'/%2funsafe',local+'/./openai',local+'/?x=1',local+'/#x',origin,'http://user@127.0.0.1:'+providerPort]) {
      r=await post('/api/local-ai/chat',{...model,baseUrl}); assert.equal(r.status,400);
    }
    r=await fetch(origin+'/api/local-ai/chat',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{"apiKey":"fixture-key-must-stay-private",'});
    assert.equal(r.status,400);
    assert.ok(!(await r.text()).includes('fixture-key-must-stay-private'));
    r=await fetch(origin+'/api/local-ai/chat',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({data:'x'.repeat(6*1024*1024)})});
    assert.equal(r.status,413);
    assert.equal(hits,before);
    mode='redirect';
    r=await post('/api/local-ai/chat',model); assert.equal(r.status,502);
    r=await post('/api/local-ai/models',model); assert.equal(r.status,502);
    r=await post('/api/local-ai/audio/speech',{ttsBaseUrl:local,text:'fixture'}); assert.equal(r.status,502);
    assert.equal(redirects,0);
    mode='error';
    r=await post('/api/local-ai/chat',model); assert.equal(r.status,502); assert.ok(!(await r.text()).includes('fixture-key-must-stay-private'));
    mode='oversize';
    r=await post('/api/local-ai/chat',model); assert.equal(r.status,502);
    assert.ok(!startup.includes('fixture-key-must-stay-private'));
    // Same strict browser-direct helper with actual mock HTTP and second redirect sink.
    assert.equal(localServiceRoot('https://localhost:3443/openai/v1/'),'https://localhost:3443/openai');
    assert.equal(localServiceRoot(local+'/%2e%2e/v1'),null);
    assert.equal(localServiceRoot('http://127.1:1234'),null);
    assert.equal(localServiceRoot(local+'?x=1'),null);
    mode='normal';
    r=await directLocalFetch(local+'/openai/v1/models',{},1000);
    assert.deepEqual(await boundedJson(r),{data:[{id:'fixture-model'}]});
    mode='redirect';
    await assert.rejects(directLocalFetch(local+'/v1/models',{},1000));
    await assert.rejects(directLocalFetch('https://untrusted.invalid/v1/models',{},1000));
    assert.equal(redirects,0);
    mode='oversize';
    r=await directLocalFetch(local+'/v1/models',{},1000);
    await assert.rejects(boundedJson(r));
    await assert.rejects(boundedResponseBytes(new Response(new Uint8Array(20)),10));
    mode='hold';
    const controller = new AbortController();
    const abandoned = fetch(origin+'/api/local-ai/chat',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(model),signal:controller.signal}).catch(()=>null);
    const requests=Array.from({length:7},()=>post('/api/local-ai/chat',model));
    for(let i=0;i<100&&held.length<8;i++) await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(held.length,8);
    controller.abort(); assert.equal(await abandoned,null);
    r=await post('/api/local-ai/chat',model); assert.equal(r.status,429);
    for(const response of held){ response.setHeader('content-type','application/json'); response.end(JSON.stringify({choices:[{message:{content:'released'}}]})); }
    assert.ok((await Promise.all(requests)).every(response=>response.status===200));
    mode='normal';
    r=await post('/api/local-ai/chat',model); assert.equal(r.status,200);
    // An unfinished body must be disconnected at the absolute upload deadline
    // without initiating a provider request. No external network is used.
    const beforeSlow=hits;
    const start=Date.now();
    await new Promise((resolve,reject)=>{
      const slow=request(origin+'/api/local-ai/chat',{method:'POST',headers:{'Content-Type':'application/json','Content-Length':'100000',Origin:origin}},res=>{res.resume();reject(new Error('unexpected response to incomplete body'));});
      const timer=setTimeout(()=>{slow.destroy();reject(new Error('upload deadline not enforced'));},19_000);
      slow.on('error',()=>{clearTimeout(timer);resolve();});
      slow.write('{');
    });
    assert.ok(Date.now()-start<19_000);
    assert.equal(hits,beforeSlow);
    
  } finally {
    child.kill();
    if(child.exitCode===null && child.signalCode===null) await once(child,'exit');
    await close(provider); await close(sink);
  }
});

test('local API accepts at most sixty handler starts per rolling minute', async () => {
  const reserve=createServer();
  const port=await listen(reserve); await close(reserve);
  const origin=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,['--import','tsx','server.ts'],{env:{...process.env,PORT:String(port),NODE_ENV:'development',GEMINI_API_KEY:'',GOOGLE_API_KEY:'',GOOGLE_GENAI_USE_VERTEXAI:'false'},stdio:'ignore'});
  try {
    let ready=false;
    for(let i=0;i<100;i++){
      if((await fetch(origin+'/api/health').catch(()=>null))?.ok){ready=true;break;}
      if(child.exitCode!==null)break;
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(ready);
    // Invalid service address is handled locally and cannot contact any provider.
    const attempt=()=>fetch(origin+'/api/local-ai/models',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({baseUrl:'invalid'})});
    for(let i=0;i<60;i++){
      const response=await attempt();
      assert.equal(response.status,400,`handler start ${i+1}`);
      await response.arrayBuffer();
    }
    const response=await attempt();
    assert.equal(response.status,429);
    await response.arrayBuffer();
    assert.equal((await fetch(origin+'/api/health')).status,200);
  }finally{child.kill();if(child.exitCode===null&&child.signalCode===null)await once(child,'exit');}
});
