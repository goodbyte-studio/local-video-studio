// Reviewed host: never import/eval Visual.tsx in Node. It is transpiled by
// the fixed Remotion bundler only after structural validation.
import path from 'node:path';
import net from 'node:net';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {bundle} from '@remotion/bundler';
import {selectComposition, renderMedia} from '@remotion/renderer';
import {validateSource} from './validate.mjs';

// Remotion 4.0.409's temporary HTTP proxy defaults to an all-interface
// listener. Limit every TCP server in this dedicated trusted Node process to
// loopback so the transient creator bundle is not served on the LAN. This is
// not OS network isolation or a general JavaScript sandbox.
const nativeListen=net.Server.prototype.listen;
net.Server.prototype.listen=function(...args) {
  const first=args[0];
  if (first && typeof first==='object' && Number.isInteger(first.port)) {
    if ('fd' in first || 'handle' in first || 'path' in first) throw new Error('Unsupported server listener.');
    args[0]={...first,host:'127.0.0.1'};
  } else if (Number.isInteger(first)) {
    if (typeof args[1]==='string') args[1]='127.0.0.1';
    else args.splice(1,0,'127.0.0.1');
  } else {
    throw new Error('Renderer permits local TCP listeners only.');
  }
  this.once("listening",()=> {
    const address=this.address();
    if (!address || typeof address!=="object" || address.address!=="127.0.0.1") {
      this.close();
      throw new Error("Renderer refused a non-loopback listener.");
    }
  });
  return nativeListen.apply(this,args);
};

const own=path.dirname(fileURLToPath(import.meta.url));
const job=process.cwd();
const source=await fs.readFile(path.join(job,'Visual.tsx'),'utf8');
validateSource(source);
const spec=JSON.parse(await fs.readFile(path.join(job,'metadata.json'),'utf8'));
const browser=process.argv[2];
if (!browser) throw new Error('An installed Chromium/Chrome executable is required.');
// The only generated code is a fixed scaffold with numeric validated metadata.
const entry=path.join(job,'entry.tsx');
await fs.writeFile(entry,`import React from 'react';
import {Composition,registerRoot} from 'remotion';
import {Visual} from './Visual';
const Root=()=> <Composition id="Authored" component={Visual} width={${spec.width}} height={${spec.height}} fps={${spec.fps}} durationInFrames={${spec.frame_count}} />;
registerRoot(Root);
`,{flag:'wx'});
await fs.mkdir(path.join(job,'public'));
const serveUrl=await bundle({
  entryPoint:entry, rootDir:job, enableCaching:false, publicDir:path.join(job,'public'), outDir:path.join(job,'bundle'),
  webpackOverride: config => ({...config, resolve:{...config.resolve,
    modules:[path.join(own,'node_modules')]}}),
});
// Restrict resource fetches and forms to the disposable bundle origin. No
// media elements or external URLs are part of the approved Visual contract.
// This is defence in depth, NOT an adversarial JavaScript sandbox.
const htmlPath=path.join(serveUrl,'index.html');
const html=await fs.readFile(htmlPath,'utf8');
const policy="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; media-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
if (!/<head[^>]*>/i.test(html)) throw new Error('Remotion bundle is missing its HTML head.');
await fs.writeFile(htmlPath,html.replace(/<head[^>]*>/i,m=>m+'<meta http-equiv="Content-Security-Policy" content="'+policy+'">'));
const common={serveUrl,browserExecutable:browser,chromeMode:'chrome-for-testing',
  chromiumOptions:{disableWebSecurity:false,ignoreCertificateErrors:false},
  timeoutInMilliseconds:30000};
const selected=await selectComposition({...common,id:'Authored'});
await renderMedia({...common,composition:selected,codec:'h264',pixelFormat:'yuv420p',
  muted:true,enforceAudioTrack:false,outputLocation:path.join(job,'raw.mp4'),concurrency:2,
  overwrite:false,onProgress:({renderedFrames})=>process.stdout.write('FRAME:'+renderedFrames+'\n')});
