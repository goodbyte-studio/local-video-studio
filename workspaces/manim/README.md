# Manim Studio (Web Edition)

An interactive browser-based mathematical animation engine ported from [Manim Community Edition](https://github.com/ManimCommunity/manim) built with Node.js, Vite, React, and TypeScript. The verified CI runtime is Node.js 24.

## Features

- **Real-Time Vector Animation Stage**: 16:9 Manim coordinate system (`14.22 × 8.00` world units) with 60fps playback, segment timeline scrubbing, step controls, speed selector, coordinate axes overlay, pointer coordinate readout, and 1280×720 PNG frame export.
- **Ported Manim Example Scenes**: Includes `SquareToCircle`, `OpeningManim` (Basel formula and non-linear sinusoidal `NumberPlane` warp), `LissajousTable` (from `benchmarks/bench_lissajous.py`), `WarpSquare` ($f(z) = e^z$), `SpiralInExample`, `UpdatersExample`, and `RateFunctions1Example`.
- **Live Script Editor**: Write and run a Python-style Manim scene subset (`Circle`, `Square`, `Rectangle`, `Ellipse`, `Triangle`, `RegularPolygon`, `Star`, `Line`, `Dot`, `FunctionGraph`, `NumberPlane`, `Text`, `MathTex`, `Create`, `Write`, `FadeIn`, `FadeOut`, `Transform`, `Rotate`, `ApplyPointwiseFunction`, `self.wait`).
- **Rate Curves Explorer**: Interactive visualizer for 19 Manim rate functions ported from `manim/utils/rate_functions.py`.
- **Manim Color Space**: Interactive reference for the Manim default color families and logo constants from `manim/utils/color/manim_colors.py`.

## Status

This is an experimental web port, not an official Manim Community release or a full Python Manim replacement. No packaged release is currently published.

## Development

For the same dependency versions used by CI, install Node.js 24 and [Bun 1.4.4](https://bun.com/blog/bun-v1.4.4). Bun is only the package installer; Node still runs the studio. From this repository's root:

```bash
bun install --frozen-lockfile --ignore-scripts
npm run dev
```

The checked-in `bun.lock` is the dependency source of truth. The frozen install fails rather than silently changing the dependency graph. Do not substitute an unlocked `npm install` when reproducing CI.

Open `http://127.0.0.1:3000` in your browser (single-user loopback only; do not expose through a tunnel or reverse proxy). To use optional Gemini-powered features, configure your own `GEMINI_API_KEY` environment variable on the server; `.env.example` documents the name. Do not commit credentials. The server also contains optional loopback-only local AI and text-to-speech integrations. Use Local PC Server Proxy or direct browser with only this exact studio origin allowed in the service CORS policy; never enable wildcard CORS or LAN access. Endpoints accept literal localhost/127.0.0.1/[::1] and simple path prefixes (e.g. /openai/v1), with no query, fragment, credentials, encoded or traversal segments. HTTPS uses normal certificate verification. Direct-browser mode contacts the configured local service from the browser; the service itself must enforce its own request and rate limits.

The package declares `npm run lint` (TypeScript checking) and `npm run build` (Vite frontend build). These commands don't on their own certify the renderer or upstream Python tests.

## License and attribution

The repository preserves two MIT license notices: [`LICENSE`](LICENSE) (3Blue1Brown LLC) and [`LICENSE.community`](LICENSE.community) (Manim Community Developers). Preserve both copyright and permission notices when redistributing relevant code.

## Goodbyte Studio

Explore the [Goodbyte Studio project portfolio](https://goodbyte-studio.github.io/goodbyte-studio-site/) for the studio's current project listings and updates.
