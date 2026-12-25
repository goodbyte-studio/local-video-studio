# Reviewed authored Remotion component host

Local Video Studio offers two authored-visual modes:

- **Reviewed Remotion TSX**: paste your own reviewed single-file component with
  `export const Visual: React.FC = () => { ... }` after imports from React and
  Remotion. Set width, height, FPS and duration in Studio. Supports visual
  JSX/SVG primitives, immutable local variables, frame interpolation, spring,
  math, conditional content and inline styles. It excludes arbitrary JSX
  packages, Node APIs, browser globals, executable expressions outside the
  restricted syntax, dynamic imports, scripts, events, HTML injection, file
  access and remote assets. Supply audio via Studio's authorized audio workflow,
  not inside TSX. See `EXAMPLE_TSX` in `remotion_adapter.py`.
- **Compatible data mode**: paste strict JSON or the valid TS/JS literal
  `export const composition = { ... };` as in `EXAMPLE_SOURCE`. It is parsed
  as data only; renders on Pillow/FFmpeg without Node or Remotion. This is not
  the Remotion JavaScript runtime.

Install Node.js, a working Chrome/Chromium executable and FFmpeg yourself. From
the root of Studio run:

```
npm ci --ignore-scripts --prefix remotion-host
```

Use `REMOTION_CHROMIUM_EXECUTABLE` to identify a local browser if automatic
local detection fails. No npm packages, browser binaries or remote assets are
downloaded at render time. The pinned package lock uses public npm packages.
Remotion and its dependencies have their own licenses; verify whether your own
use requires a Remotion license at https://www.remotion.dev/license.

## Security boundary

Only render code that **you authored or reviewed**. Explicit confirmation is
required for every reviewed TSX render. The pinned Remotion runtime launches its own automation browser with Chromium
OS sandbox disabled. Static syntax restrictions and browser CSP are defence in depth: they do not constitute a complete sandbox against an
adversarial program. The Node host is fixed, never executes pasted code itself,
uses a disposable workspace, and starts subprocesses without studio gateway
credentials. The fixed renderer process restricts its temporary TCP servers
to IPv4 loopback, rather than Remotion’s all-interface default. The renderer uses only the permitted visual import/tag subset.
For truly untrusted code, use the compatible data mode; arbitrary TSX is not
supported. No automatic upload or publication.
