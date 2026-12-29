# Manim Studio — Full Capabilities & Local AI Reference

This document describes every visual engine, animation primitive, 3D model, character rig, audio generator, style preset, and script rule supported by **Manim Studio**. Give this file to your local LLM (**Ollama**, **LM Studio**, **llama.cpp**, **Open WebUI**, etc.) as system context or project knowledge so it writes 100% valid scenes and narrations on the first try.

---

## 1. Studio Workspace Capabilities Overview

- **Multi-Project Library**: Create, rename, duplicate, search, filter by aspect ratio (`16:9`, `9:16`, `1:1`), export/import `.manim-project.json`, and switch projects in browser storage.
- **Multi-Scene Timeline Editor**: Unlimited scenes per movie with scene-to-scene transitions (`fade`, `zoom`, `pan`, `wipe`, `blur`), synchronized cue timeline, playhead scrubbing, speed selector (`0.5x`–`2x`), captions toggle, and optional loop.
- **Visual Block Builder & Click-to-Edit Inspector**: Point-and-click insertion of characters, 3D models, story blocks, charts, and FX; direct canvas drag-to-reposition (`Select / Move` or `Shift+Click`) with center snap guides and 2-Speaker Dialogue builder.
- **10 Render Engine Surface Styles**: `motion-pro`, `glass-3d`, `whiteboard`, `chalkboard`, `isometric`, `comic`, `synthwave`, `paper-cutout`, `neon-cinema`, `flat-vector`.
- **12 Stage Atmospheres**: `mesh`, `studio-grid`, `paper`, `chalkboard`, `isometric-grid`, `halftone`, `synthwave-grid`, `craft-paper`, `aurora`, `radial`, `blueprint`, `solid`.
- **Local AI + Cloud Gemini Routing**:
  - **Ollama** (`http://127.0.0.1:11434`), **LM Studio** (`http://127.0.0.1:1234/v1`), **llama.cpp / OpenAI-compatible** servers.
  - **AI Video Director** (brief -> editable storyboard -> full runnable scenes), **AI Command Bar**, **Quality Engine + 1-Click Makeover**, **Diagnostic Auto-Fix**, and **AI Audio Narration Writer**.
- **Free Audio & Local TTS Suite**:
  - **Procedural Soundtrack Composer**: Generates stereo 16-bit WAV soundtracks offline (`cinematic-science`, `lofi-focus`, `cyber-synth`, `corporate-clean`, `ambient-cosmos`, `upbeat-tech`) with custom BPM, musical key, and energy.
  - **Auto-Synced Motion Foley SFX**: Fires pops, whooshes, chimes, sparkles, and impacts on `self.play` animation cues and scene transitions.
  - **Voiceover Options**: Local OpenAI-compatible TTS (`/v1/audio/speech`, e.g., Kokoro-FastAPI, OpenedAI-Speech, LocalAI), live Microphone recorder, Browser Web Speech narrator, or Gemini TTS.
- **Presenter PiP & Brand Kit**: Live webcam / uploaded portrait or video Picture-in-Picture (`circle`, `rounded`, `card`), custom watermark logo, retention progress bar, and 1-click Viral Shorts `9:16` mode.
- **HD/2K Export**: Real-time `720p` / `1080p` / `1440p` at `24` / `30` / `60 fps` WebM video with mixed VO + music (auto-ducked) + SFX + burned-in captions, plus crisp PNG snapshots.

---

## 2. Coordinate System & Layout Rules

- **Stage Dimensions**: `14.22` Manim units wide (`x` from `-7.11` to `+7.11`) by `8.0` units tall (`y` from `-4.0` to `+4.0`).
- **Safe Composition Zone**: Keep all visual elements inside `x in [-6.3, 6.3]`, `y in [-3.3, 3.3]` (for `9:16` Shorts, keep primary focus inside `x in [-3.0, 3.0]`).
- **Direction Vectors**: `UP`, `DOWN`, `LEFT`, `RIGHT`, `UL`, `UR`, `DL`, `DR`, `ORIGIN`, plus `PI` and `TAU`.
- **Chained Positioning Methods**:
  - `.shift(LEFT * 3.2 + UP * 1.1)`
  - `.move_to(ORIGIN)`
  - `.next_to(target_var, DOWN, buff=0.4)`
  - `.align_to(target_var, LEFT)`
  - `.to_edge(UP, buff=0.45)` / `.to_corner(UL, buff=0.5)`
  - `.scale(1.2)`, `.rotate(PI / 4)`, `.set_color(TEAL)`, `.set_fill(BLUE, opacity=0.35)`
  - Reference helpers: `.get_left()`, `.get_right()`, `.get_top()`, `.get_bottom()`, `.get_center()`

---

## 3. Complete Mobject Reference

### A. Rigged Characters & Broadcast Lower-Thirds
1. `StickFigure(action="wave", expression="happy", facing="right", speech="", thought="", label="HOST", color=BLUE, scale=1.0)`
   - `action`: `"wave"`, `"walk"`, `"present"`, `"point"`, `"celebrate"`, `"think"`, `"typing"`, `"idle"`
   - `expression`: `"happy"`, `"talking"`, `"thinking"`, `"excited"`, `"neutral"`
   - `facing`: `"right"` | `"left"`
2. `CharacterAvatar(action="present", expression="talking", facing="right", accessory="headset", speech="", label="NAME", color=TEAL, scale=1.0)`
   - `accessory`: `"none"`, `"glasses"`, `"headset"`, `"laptop"`
3. `LowerThird("Alex Chen", "Principal Engineer", color=TEAL)`

### B. Real-Time Three.js 3D Models
`Model3D("robot", label="AI CORE", color=BLUE, size=3.4, orbit_speed=0.75)`
- Built-in animated 3D models: `"robot"`, `"globe"`, `"laptop"`, `"smartphone"`, `"server"`, `"rocket"`, `"dna"`, `"chart3d"`, or any uploaded `.glb` / `.gltf` filename.

### C. Storytelling & Broadcast Motion UI Cards
- `KineticTitle("HEADLINE", subtitle="Supporting subtitle", color=BLUE, font_size=46)`
- `StatCard("99.4%", "AD FILL RATE", delta="+4.2%", color=TEAL, width=3.3, height=1.65)`
- `BarChart([24, 52, 78, 114], labels=["Q1", "Q2", "Q3", "Q4"], color=BLUE, width=6.8, height=3.5)`
- `ProgressRing(0.92, label="ACCURACY", color=GOLD, radius=1.15)`
- `DeviceMockup("laptop"|"phone"|"browser", label="VIDEO PLAYER", color=BLUE, width=4.0, height=2.55)`
- `ServerCluster("AD SERVER", nodes=3, color=PURPLE, width=3.0, height=2.9)`
- `DataFlow(start_point, end_point, label="1. API REQUEST", color=YELLOW, curve=0.14)`
- `WaveformVisualizer(color=TEAL, bars=28, width=6.2, height=1.0)`
- `CalloutCard("01", "Step Title", "Concise explanation", color=BLUE, width=3.8, height=1.35)`
- `WorldMap(routes=[("SFO", "NYC"), ("NYC", "LON"), ("LON", "TYO")], label="GLOBAL NETWORK", color=BLUE, width=8.4, height=4.1)`
  - Supported hubs: `SFO`, `NYC`, `LON`, `PAR`, `DXB`, `DEL`, `SIN`, `TYO`, `SYD`
- `MilestoneTimeline(["2023 Seed", "2024 Launch", "2025 Scale", "2026 Global"], color=TEAL, width=10.6)`
- `CompareCard("4 Hours", "Manual editing", "2 Minutes", "Automated studio", color=GREEN, width=9.2, height=3.4)`
- `ChatBubble("Rendered at 60fps with audio!", sender="Maya", align="left"|"right", color=BLUE, width=5.6)`

### D. Classic Typography, Math, Shapes & Media
- `Text("Hello World", color=WHITE, font_size=36)`
- `MathTex("E = mc^2", color=YELLOW, font_size=44)`
- `Code("def hello():\n    return 42", font_size=24)`
- `ImageMobject("computer.png", height=2.4)`
- Shapes & Connectors: `Rectangle`, `RoundedRectangle`, `SurroundingRectangle`, `Brace`, `Circle`, `Arc`, `Annulus`, `Square`, `Triangle`, `RegularPolygon`, `Star`, `Dot`, `Line`, `DashedLine`, `Arrow`, `DoubleArrow`, `CurvedArrow`, `Vector`
- Axes & Graphs: `NumberLine`, `NumberPlane`, `FunctionGraph(lambda x: np.sin(x), x_range=[-4, 4], color=YELLOW)`
- Grouping: `VGroup(a, b, c)`

---

## 4. Complete Animation & Camera FX Reference

Inside `self.play(..., run_time=1.0)`:
- **Entrances**: `PopIn(m)`, `BounceIn(m)`, `SlideIn(m, direction=LEFT)`, `ZoomIn(m)`, `FlipIn(m)`, `Write(m)`, `Create(m)`, `FadeIn(m, shift=UP * 0.4)`, `GrowFromCenter(m)`, `GrowArrow(a)`, `SpinInFromNothing(m)`, `SpiralIn(m)`
- **Emphasis**: `Pulse(m)`, `Float(m)`, `Indicate(m, color=YELLOW)`, `Wiggle(m)`, `Circumscribe(m, color=TEAL)`, `Flash(m, color=YELLOW)`
- **Transforms & Motion**: `Transform(a, b)`, `ReplacementTransform(a, b)`, `Rotate(m, angle=PI/2)`, `MoveAlongPath(dot, path)`, `obj.animate.shift(...)`, `obj.animate.scale(...)`, `obj.animate.set_color(...)`, `obj.animate.move_to(...)`
- **Particle FX & Camera**: `ParticleBurst(point, color=YELLOW)`, `Confetti(point)`, `Ripple(point, color=BLUE)`, `CameraFocus(target_or_point, zoom=1.35)`, `CameraPan(dx, dy)`, `CameraZoom(1.3)`, `CameraShake(0.2)`, `CameraReset()`
- **Composition & Control**: `LaggedStart(...)`, `AnimationGroup(...)`, `FadeOut(...)`, `Unwrite(...)`, `Uncreate(...)`, `self.wait(1.2)`, `self.clear()`, `self.add(...)`, `self.remove(...)`

---

## 5. Strict Compiler Rules (Critical for Local LLMs)

1. Keep **every statement on ONE single line** — never split `foo(...)` or `self.play(...)` across lines.
2. Do **NOT** use `for`/`while` loops, `if/else`, list comprehensions, nested `def` helpers, `ThreeDScene`, `Axes().plot()`, `ValueTracker`, `always_redraw`, or `TexTemplate`.
3. Wrap every script inside `from manim import *` and `class MyScene(Scene): def construct(self):`.
4. Example valid script:

```python
from manim import *

class LocalDemoScene(Scene):
    def construct(self):
        hero = KineticTitle("LOCAL AI STUDIO", subtitle="Powered by Ollama & LM Studio", color=BLUE).shift(UP * 1.4)
        bot = Model3D("robot", label="LOCAL ENGINE", color=TEAL, size=3.2).shift(DOWN * 0.9)
        self.play(PopIn(hero), ZoomIn(bot), run_time=1.0)
        self.play(ParticleBurst(UP * 1.4, color=BLUE), run_time=0.75)
        self.wait(1.1)
```
