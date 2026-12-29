"""Safe authored visual composition intake. Pasted source is data, never executed.

The documented TS/JS export is a JSON literal, not arbitrary React code.
The renderer uses only validated built-in visual primitives. Local assets/audio
are deliberately handled by the studio's separate, rights-aware media pipeline.
"""
from __future__ import annotations

import json
import math
import os
from pathlib import Path
import re
import shutil
import signal
import sys
import subprocess
import tempfile
import threading

from PIL import Image, ImageDraw, ImageFont

MAX_SOURCE = 100_000
MAX_LAYERS = 48
MAX_FRAMES = 3600
MAX_PIXELS = 1920 * 1080
MAX_PIXEL_FRAMES = 3_800_000_000
TRANSFORMS = ("x", "y", "opacity", "scale", "rotate")
DEFAULTS = {"opacity": 1.0, "scale": 1.0, "rotate": 0.0}
EASINGS = {"linear", "ease-in", "ease-out", "ease-in-out"}
COLOR = re.compile(r"#[0-9a-fA-F]{6}\Z")
WRAPPED = re.compile(r"\A\s*export\s+const\s+composition\s*=\s*(.*?)\s*;?\s*\Z", re.S)


class AuthoredCompositionError(ValueError):
    """A source or renderer problem that can be safely shown in the UI."""


def _require(condition, message):
    if not condition:
        raise AuthoredCompositionError(message)


def _keys(value, allowed, name):
    _require(isinstance(value, dict), f"{name} must be an object.")
    unknown = set(value) - set(allowed)
    _require(not unknown, f"{name} contains an unsupported property: {next(iter(sorted(unknown)), '')}.")


def _num(value, low, high, name, integer=False):
    _require(type(value) in ((int,) if integer else (int, float)), f"{name} must be a number.")
    _require(low <= value <= high, f"{name} must be between {low} and {high}.")
    return value


def _color(value, name):
    _require(isinstance(value, str) and COLOR.fullmatch(value) is not None,
             f"{name} must be a six-digit hex color, such as #112233.")
    return value


def _unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        _require(key not in result, f"Duplicate JSON property: {key}.")
        result[key] = value
    return result


def _transform(name, value, width, height, field):
    limits = {"x": (-width * 2, width * 3), "y": (-height * 2, height * 3),
              "scale": (0.01, 3), "opacity": (0, 1), "rotate": (-1080, 1080)}
    return _num(value, *limits[name], field)


def parse_source(source: str) -> dict:
    _require(isinstance(source, str) and 0 < len(source) <= MAX_SOURCE,
             "Paste a nonempty composition (up to 100,000 characters).")
    wrapped = WRAPPED.fullmatch(source)
    data_text = wrapped.group(1).rstrip(";").strip() if wrapped else source
    try:
        spec = json.loads(data_text, object_pairs_hook=_unique_pairs,
                          parse_constant=lambda val: (_ for _ in ()).throw(
                              AuthoredCompositionError(f"Non-finite number {val} is not allowed.")))
    except AuthoredCompositionError:
        raise
    except (ValueError, RecursionError, OverflowError) as exc:
        raise AuthoredCompositionError(
            "Paste valid JSON or export const composition = { ... }; with JSON values. "
            "Arbitrary JSX, imports, functions, expressions, file and network access are not supported."
        ) from exc
    _keys(spec, {"width", "height", "fps", "durationInFrames", "background", "layers"}, "Composition")
    width = _num(spec.get("width"), 256, 1920, "width", True)
    height = _num(spec.get("height"), 256, 1920, "height", True)
    _require(width % 2 == height % 2 == 0 and width * height <= MAX_PIXELS,
             "Canvas dimensions must be even and at most 2,073,600 pixels.")
    fps = _num(spec.get("fps"), 12, 60, "fps", True)
    frames = _num(spec.get("durationInFrames"), 1, min(MAX_FRAMES, fps * 120), "durationInFrames", True)
    _require(width * height * frames <= MAX_PIXEL_FRAMES, "Composition exceeds the frame/pixel render budget.")
    spec["background"] = _color(spec.get("background", "#101522"), "background")
    layers = spec.get("layers")
    _require(isinstance(layers, list) and 1 <= len(layers) <= MAX_LAYERS,
             "Composition must have between 1 and 48 visual layers.")
    common = {"type", "x", "y", "start", "end", "fill", "opacity", "scale", "rotate", "keyframes"}
    types = {"rect": {"width", "height", "radius"}, "circle": {"radius"},
             "line": {"x2", "y2", "stroke_width"},
             "text": {"text", "font_size", "font_weight", "max_width"}}
    for i, layer in enumerate(layers):
        name = f"Layer {i + 1}"
        _require(isinstance(layer, dict), f"{name} must be an object.")
        kind = layer.get("type")
        _require(isinstance(kind, str) and kind in types,
                 f"{name}: use text, rect, circle, or line. Audio, video, HTML and external assets are not supported here.")
        _keys(layer, common | types[kind], name)
        for k in TRANSFORMS:
            layer[k] = _transform(k, layer.get(k, DEFAULTS.get(k)), width, height, f"{name}.{k}")
        layer["start"] = _num(layer.get("start", 0), 0, frames - 1, f"{name}.start", True)
        layer["end"] = _num(layer.get("end", frames), layer["start"] + 1, frames, f"{name}.end", True)
        layer["fill"] = _color(layer.get("fill", "#FFFFFF"), f"{name}.fill")
        if kind == "rect":
            layer["width"] = _num(layer.get("width"), 1, width * 2, f"{name}.width")
            layer["height"] = _num(layer.get("height"), 1, height * 2, f"{name}.height")
            layer["radius"] = _num(layer.get("radius", 0), 0, min(layer["width"], layer["height"]) / 2,
                                   f"{name}.radius")
        elif kind == "circle":
            layer["radius"] = _num(layer.get("radius"), 1, min(width, height), f"{name}.radius")
        elif kind == "line":
            for k in ("x2", "y2"):
                layer[k] = _transform(k[0], layer.get(k), width, height, f"{name}.{k}")
            layer["stroke_width"] = _num(layer.get("stroke_width", 4), 1, 80, f"{name}.stroke_width")
        else:
            value = layer.get("text")
            _require(isinstance(value, str) and 0 < len(value) <= 360 and value.count("\n") <= 8,
                     f"{name}.text must have 1–360 characters and at most nine lines.")
            _require(not any(ord(c) < 32 and c != "\n" for c in value),
                     f"{name}.text cannot contain control characters.")
            layer["font_size"] = _num(layer.get("font_size", 48), 12, 180, f"{name}.font_size", True)
            layer["font_weight"] = layer.get("font_weight", "normal")
            _require(layer["font_weight"] in ("normal", "bold"), f"{name}.font_weight must be normal or bold.")
            layer["max_width"] = _num(layer.get("max_width", width * .9), 40, width * 2, f"{name}.max_width")
        points = layer.get("keyframes", [])
        _require(isinstance(points, list) and len(points) <= 24, f"{name} may have up to 24 keyframes.")
        previous = -1
        for key in points:
            _keys(key, {"frame", "easing", *TRANSFORMS}, f"{name}.keyframe")
            at = _num(key.get("frame"), layer["start"], layer["end"] - 1, f"{name}.keyframe.frame", True)
            _require(at > previous, f"{name} keyframe numbers must be unique and increasing.")
            previous = at
            _require(any(k in key for k in TRANSFORMS), f"{name} keyframe needs an animated property.")
            key["easing"] = key.get("easing", "linear")
            _require(isinstance(key["easing"], str) and key["easing"] in EASINGS, f"{name} has an unknown easing.")
            for k in TRANSFORMS:
                if k in key:
                    key[k] = _transform(k, key[k], width, height, f"{name}.keyframe.{k}")
        layer["keyframes"] = points
    return spec


def _metadata(spec, options=None):
    options = {} if options is None else options
    _keys(options, {"width", "height", "fps", "duration_seconds", "renderer"}, "Render options")
    w = _num(options.get("width", spec["width"]), 256, 1920, "output width", True)
    h = _num(options.get("height", spec["height"]), 256, 1920, "output height", True)
    _require(w % 2 == h % 2 == 0 and w * h <= MAX_PIXELS, "Output dimensions must be even and at most 2,073,600 pixels.")
    _require(w * spec["height"] == h * spec["width"], "Output aspect ratio must match the authored canvas.")
    fps = spec["fps"]
    frames = spec["durationInFrames"]
    seconds = frames / fps
    _require(options.get("fps", fps) == fps, "Output fps must match authored fps.")
    value = options.get("duration_seconds", seconds)
    _require(type(value) in (int, float) and abs(value - seconds) < 1e-6,
             "Output duration must match authored frames; edit durationInFrames to change timing.")
    _require(w * h * frames <= MAX_PIXEL_FRAMES, "Output exceeds the frame/pixel render budget.")
    renderer = options.get("renderer", "compatible")
    _require(renderer == "compatible", "This installation supports the safe compatible visual renderer only.")
    return {"width": w, "height": h, "fps": fps, "duration_seconds": seconds,
            "frame_count": frames, "renderer": renderer, "warnings": [
                "Rendered by the local compatible visual renderer; this is not the full Remotion JavaScript runtime."
            ]}


def validate_source(source: str, options: dict | None = None) -> dict:
    """Validate without rendering or creating files; return exact output timing."""
    if isinstance(options, dict) and options.get("renderer") == "remotion":
        meta = _tsx_metadata(options)
        _validate_tsx(source)
        return meta
    return _metadata(parse_source(source), options)


validate_authored_source = validate_source


def _ease(t, kind):
    if kind == "ease-in":
        return t * t
    if kind == "ease-out":
        return 1 - (1 - t) ** 2
    if kind == "ease-in-out":
        return t * t * (3 - 2 * t)
    return t


def layer_state(layer, frame):
    state = {}
    for field in TRANSFORMS:
        points = [(layer["start"], layer[field], "linear")]
        for key in layer["keyframes"]:
            if field in key:
                point = (key["frame"], key[field], key["easing"])
                if key["frame"] == points[-1][0]:
                    points[-1] = point
                else:
                    points.append(point)
        value = points[-1][1]
        for left, right in zip(points, points[1:]):
            if frame <= right[0]:
                t = _ease((frame - left[0]) / (right[0] - left[0]), right[2])
                value = left[1] + (right[1] - left[1]) * t
                break
        state[field] = value
    return state


def _font(size, bold):
    # Pillow's embedded scalable font is a deterministic fallback, not a path
    # provided by source. Use system DejaVu if present for improved bold text.
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    try:
        return ImageFont.truetype(name, size)
    except OSError:
        return ImageFont.load_default(size=size)


def _wrap_text(value, font, max_width):
    # Wrap text on words, with character splitting for unbroken long strings.
    lines = []
    for paragraph in value.split("\n"):
        line = ""
        for word in paragraph.split(" "):
            candidate = (line + " " + word).lstrip()
            if font.getlength(candidate) <= max_width:
                line = candidate
                continue
            if line:
                lines.append(line)
                line = ""
            for char in word:
                if line and font.getlength(line + char) > max_width:
                    lines.append(line)
                    line = char
                else:
                    line += char
        lines.append(line)
    return "\n".join(lines)


def _layer_image(layer, factor):
    """Construct only a bounded visual tile; no HTML, paths or external inputs."""
    kind = layer["type"]
    color = layer["fill"]
    if kind == "text":
        font = _font(max(1, round(layer["font_size"] * factor)), layer["font_weight"] == "bold")
        value = _wrap_text(layer["text"], font, layer["max_width"] * factor)
        d = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
        box = d.multiline_textbbox((0, 0), value, font=font, align="center", spacing=5)
        # Pillow may report fractional glyph bounds for some font/size combinations.
        width, height = math.ceil(box[2] - box[0] + 6), math.ceil(box[3] - box[1] + 6)
        _require(width * height <= MAX_PIXELS * 3, "Text layout is too large; use shorter text or smaller type.")
        tile = Image.new("RGBA", (max(width, 1), max(height, 1)))
        ImageDraw.Draw(tile).multiline_text((3-box[0], 3-box[1]), value, font=font,
                                           fill=color, spacing=5, align="center")
    elif kind == "circle":
        size = max(2, round(layer["radius"] * factor * 2))
        tile = Image.new("RGBA", (size, size))
        ImageDraw.Draw(tile).ellipse((0, 0, size-1, size-1), fill=color)
    elif kind == "rect":
        w = max(1, round(layer["width"] * factor))
        h = max(1, round(layer["height"] * factor))
        tile = Image.new("RGBA", (w, h))
        ImageDraw.Draw(tile).rounded_rectangle((0, 0, w-1, h-1),
            radius=max(0, round(layer["radius"] * factor)), fill=color)
    else:
        dx = (layer["x2"] - layer["x"]) * factor
        dy = (layer["y2"] - layer["y"]) * factor
        stroke = max(1, round(layer["stroke_width"] * factor))
        w, h = max(1, round(abs(dx)) + stroke * 2), max(1, round(abs(dy)) + stroke * 2)
        _require(w*h <= MAX_PIXELS * 4, "Line dimensions exceed the visual budget.")
        tile = Image.new("RGBA", (w, h))
        ImageDraw.Draw(tile).line((stroke + max(-dx, 0), stroke + max(-dy, 0),
                                  stroke + max(dx, 0), stroke + max(dy, 0)),
                                 fill=color, width=stroke)
    return tile


def _frame(spec, meta, tiles, frame):
    width, height = meta["width"], meta["height"]
    factor = width / spec["width"]
    canvas = Image.new("RGBA", (width, height), spec["background"])
    for layer, base in zip(spec["layers"], tiles):
        if not layer["start"] <= frame < layer["end"]:
            continue
        state = layer_state(layer, frame)
        if state["opacity"] <= 0:
            continue
        tile = base
        if state["scale"] != 1:
            size = tuple(max(1, round(v * state["scale"])) for v in base.size)
            _require(size[0] * size[1] <= MAX_PIXELS * 4, "Animated layer exceeds the visual budget.")
            tile = base.resize(size, Image.Resampling.BILINEAR)
        if state["rotate"] % 360:
            _require(sum(tile.size) ** 2 <= MAX_PIXELS * 12, "Rotated layer exceeds the visual budget.")
            tile = tile.rotate(-state["rotate"], Image.Resampling.BICUBIC, expand=True)
        if state["opacity"] < 1:
            tile = tile.copy()
            tile.putalpha(tile.getchannel("A").point(lambda a: round(a * state["opacity"])))
        x, y = state["x"] * factor, state["y"] * factor
        if layer["type"] == "line":
            x += (layer["x2"] - layer["x"]) * factor * state["scale"] / 2
            y += (layer["y2"] - layer["y"]) * factor * state["scale"] / 2
        canvas.alpha_composite(tile, (round(x-tile.width/2), round(y-tile.height/2)))
    return canvas.convert("RGB")


def _local_env(temp):
    # No authorization keys or provider credentials are inherited by media subprocesses.
    names = ("PATH", "SystemRoot", "WINDIR", "COMSPEC", "PATHEXT", "LD_LIBRARY_PATH")
    env = {k: os.environ[k] for k in names if k in os.environ}
    env.update({"HOME": str(temp), "TMP": str(temp), "TEMP": str(temp), "TMPDIR": str(temp)})
    return env


def render_authored_project(source: str, options: dict | None, workspace: Path, progress=None) -> dict:
    if isinstance(options, dict) and options.get("renderer") == "remotion":
        return _render_tsx(source, options, workspace, progress)
    spec = parse_source(source)
    meta = _metadata(spec, options)
    ffmpeg = shutil.which("ffmpeg")
    _require(ffmpeg is not None, "Install FFmpeg and add it to PATH before rendering.")
    workspace = Path(workspace)
    _require(workspace.is_dir() and not workspace.is_symlink(), "Render workspace does not exist or is not a real folder.")
    folder = Path(tempfile.mkdtemp(prefix="authored-", dir=workspace.resolve()))
    output = folder / "authored.mp4"
    factor = meta["width"] / spec["width"]
    started = False
    process = None
    timer = None
    timeout = threading.Event()
    def abort():
        timeout.set()
        if process is not None and process.poll() is None:
            process.kill()
    try:
        tiles = []
        cached = 0
        for layer in spec["layers"]:
            tile = _layer_image(layer, factor)
            cached += tile.width * tile.height
            _require(cached <= MAX_PIXELS * 10, "Layer cache exceeds the visual budget.")
            tiles.append(tile)
        args = [ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-f", "rawvideo",
                "-pix_fmt", "rgb24", "-video_size", f"{meta['width']}x{meta['height']}",
                "-framerate", str(meta["fps"]), "-i", "pipe:0", "-an", "-c:v", "libx264",
                "-threads", "2", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags",
                "+faststart", "-n", str(output)]
        with (folder / "render.log").open("wb") as log:
            process = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                                       stderr=log, cwd=folder, env=_local_env(folder))
            timer = threading.Timer(240, abort)
            timer.daemon = True
            timer.start()
            for n in range(meta["frame_count"]):
                if timeout.is_set():
                    raise AuthoredCompositionError("Rendering exceeded four minutes; shorten the composition or reduce its dimensions.")
                process.stdin.write(_frame(spec, meta, tiles, n).tobytes())
                if progress and (n % max(1, meta["fps"]) == 0 or n + 1 == meta["frame_count"]):
                    progress(n + 1, meta["frame_count"])
            process.stdin.close()
            _require(process.wait(timeout=20) == 0 and output.is_file() and output.stat().st_size > 0,
                     "FFmpeg could not encode the composition. Check your local FFmpeg installation.")
        started = True
        return {**meta, "output_path": str(output)}
    except (OSError, subprocess.SubprocessError, BrokenPipeError) as exc:
        if timeout.is_set():
            raise AuthoredCompositionError("Rendering timed out. Shorten the composition or lower its output size.") from exc
        raise AuthoredCompositionError("The local renderer could not complete the MP4. Check FFmpeg and free disk space.") from exc
    finally:
        if timer is not None:
            timer.cancel()
        if process is not None and process.poll() is None:
            process.kill()
            process.wait()
        if process is not None and process.stdin and not process.stdin.closed:
            try:
                process.stdin.close()
            except OSError:
                pass
        if not started:
            # Only the unique directory created by this invocation is removed.
            shutil.rmtree(folder, ignore_errors=True)


EXAMPLE_SOURCE = """export const composition = {
  "width": 720, "height": 1280, "fps": 24, "durationInFrames": 144,
  "background": "#111827",
  "layers": [
    {"type":"rect","x":360,"y":490,"width":530,"height":310,"radius":24,"fill":"#273449",
      "keyframes":[{"frame":0,"opacity":0,"scale":0.8},{"frame":20,"opacity":1,"scale":1,"easing":"ease-out"}]},
    {"type":"circle","x":360,"y":465,"radius":95,"fill":"#E5B95F",
      "keyframes":[{"frame":0,"x":235,"opacity":0},{"frame":25,"x":360,"opacity":1,"easing":"ease-out"}]},
    {"type":"text","x":360,"y":220,"text":"THE FIRST LIGHT","font_size":42,"font_weight":"bold","fill":"#F3E9D2"},
    {"type":"text","x":360,"y":720,"text":"A tiny study in motion","font_size":42,"max_width":620,
      "keyframes":[{"frame":20,"opacity":0,"y":760},{"frame":42,"opacity":1,"y":720,"easing":"ease-out"}]},
    {"type":"rect","x":360,"y":830,"width":300,"height":5,"fill":"#E5B95F","start":42,
      "keyframes":[{"frame":42,"scale":0.01},{"frame":70,"scale":1,"easing":"ease-in-out"}]},
    {"type":"text","x":360,"y":1010,"text":"Light. Shape. Time.","font_size":28,"fill":"#D1D5DB","start":65,
      "keyframes":[{"frame":65,"opacity":0},{"frame":90,"opacity":1,"easing":"ease-out"}]}
  ]
};"""


HOST = Path(__file__).resolve().parent / "remotion-host"
HOST_SETUP = ("Install Node.js and Chrome/Chromium, then from the studio directory run "
              "npm ci --ignore-scripts --prefix remotion-host. This installs the fixed reviewed host, "
              "not dependencies from your pasted code.")


def _tsx_metadata(options):
    _keys(options, {"renderer", "trusted_code", "width", "height", "fps", "duration_seconds"}, "Render options")
    _require(options.get("trusted_code") is True,
             "Confirm that you authored or reviewed this TSX. Do not render untrusted code.")
    w = _num(options.get("width"), 256, 1920, "width", True)
    h = _num(options.get("height"), 256, 1920, "height", True)
    _require(w % 2 == h % 2 == 0 and w * h <= MAX_PIXELS,
             "Output dimensions must be even and at most 2,073,600 pixels.")
    fps = _num(options.get("fps"), 12, 60, "fps", True)
    seconds = _num(options.get("duration_seconds"), 1/fps, 120, "duration_seconds")
    frames = round(seconds*fps)
    _require(abs(frames-seconds*fps) < 1e-6 and 1 <= frames <= MAX_FRAMES,
             "Duration must correspond to a whole number of frames (up to 3600).")
    _require(w*h*frames <= MAX_PIXEL_FRAMES,"Output exceeds the frame/pixel render budget.")
    return {"width":w,"height":h,"fps":fps,"duration_seconds":frames/fps,
            "frame_count":frames,"renderer":"remotion","warnings":[
                "Remotion TSX is for your own reviewed visual component only. Structural checks and a restricted browser document are not an adversarial-code sandbox."
            ]}


def _node_host():
    node = shutil.which("node")
    _require(node and (HOST/"node_modules"/"typescript"/"package.json").is_file()
             and (HOST/"node_modules"/"@remotion"/"renderer"/"package.json").is_file(),
             HOST_SETUP)
    return node


def _validate_tsx(source):
    _require(isinstance(source, str) and 0 < len(source) <= MAX_SOURCE,
             "Paste a reviewed Visual TSX component (up to 100,000 characters).")
    node = _node_host()
    with tempfile.TemporaryDirectory(prefix="visual-validation-") as temp:
        try:
            result = subprocess.run([node,str(HOST/"validate.mjs"),"--validate"],
                input=source,text=True,encoding="utf-8",capture_output=True,timeout=12,
                cwd=temp,env=_local_env(Path(temp)),check=False)
        except (OSError,subprocess.SubprocessError,UnicodeError) as exc:
            raise AuthoredCompositionError("The local TSX validator could not complete. "+HOST_SETUP) from exc
    _require(result.returncode==0 and result.stdout.strip()=="OK",
             (result.stderr.strip()[:600] or "Unsupported TSX component.") +
             " Use the supplied Visual template and approved visual imports.")
    return node


def _installed_browser():
    explicit = os.environ.get("REMOTION_CHROMIUM_EXECUTABLE")
    candidates = [explicit] if explicit else [
        shutil.which(n) for n in ("google-chrome","google-chrome-stable","chromium","chromium-browser","msedge")
    ]
    if sys.platform == "win32" and not explicit:
        for root in (os.environ.get("PROGRAMFILES"),os.environ.get("PROGRAMFILES(X86)"),
                     os.environ.get("LOCALAPPDATA")):
            if root:
                candidates += [str(Path(root)/"Google/Chrome/Application/chrome.exe"),
                               str(Path(root)/"Microsoft/Edge/Application/msedge.exe")]
    if sys.platform=="darwin" and not explicit:
        candidates += ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            # Windows GUI executables may not implement --version; existence is
            # checked and the actual renderer will report launch errors.
            if sys.platform=="win32":
                return str(Path(candidate).resolve())
            try:
                r=subprocess.run([candidate,"--version"],capture_output=True,timeout=5,
                                 env=_local_env(HOST),check=False)
                if r.returncode==0:
                    return str(Path(candidate).resolve())
            except (OSError,subprocess.SubprocessError):
                continue
    raise AuthoredCompositionError("No working installed Chrome/Chromium detected. Set "
        "REMOTION_CHROMIUM_EXECUTABLE to your local browser executable. Rendering never downloads a browser automatically.")


def _kill_tree(process):
    if process.poll() is not None:
        return
    if os.name=="nt":
        # Only the process created for this render; no broad process termination.
        try:
            subprocess.run(["taskkill","/PID",str(process.pid),"/T","/F"],
                           stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10,check=False)
        except (OSError,subprocess.SubprocessError):
            pass
        if process.poll() is None:
            process.kill()
    else:
        try:
            os.killpg(process.pid,signal.SIGKILL)
        except ProcessLookupError:
            pass


def _render_tsx(source,options,workspace,progress):
    meta=_tsx_metadata(options)
    node=_validate_tsx(source)
    browser=_installed_browser()
    ffmpeg=shutil.which("ffmpeg")
    _require(ffmpeg is not None,"Install FFmpeg and add it to PATH before rendering.")
    workspace=Path(workspace)
    _require(workspace.is_dir() and not workspace.is_symlink(),"Render workspace must be a real folder.")
    folder=Path(tempfile.mkdtemp(prefix="authored-",dir=workspace.resolve()))
    output=folder/"authored.mp4"
    # Browsers use Unix socket paths, and deep project trees exceed platform
    # limits. The unique runtime is kept in the OS temp root, separately from
    # the project-local final video; no other project or user file is mounted.
    job=Path(tempfile.mkdtemp(prefix="lvs-remotion-"))
    process=None
    timer=None
    timed_out=threading.Event()
    completed=False
    def abort():
        timed_out.set()
        if process:
            _kill_tree(process)
    try:
        (job/"Visual.tsx").write_text(source,encoding="utf-8")
        (job/"metadata.json").write_text(json.dumps(meta),encoding="utf-8")
        env=_local_env(job)
        env.update({"NODE_ENV":"production","REMOTION_DISABLE_TELEMETRY":"1"})
        # No secrets, shell, scripts/packages named by source or user directory mounts.
        with (job/"render.log").open("w",encoding="utf-8") as log:
            process=subprocess.Popen([node,str(HOST/"render.mjs"),browser],cwd=job,env=env,
                stdout=subprocess.PIPE,stderr=log,text=True,encoding="utf-8",errors="replace",
                start_new_session=os.name!="nt",creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name=="nt" else 0)
            timer=threading.Timer(300,abort)
            timer.daemon=True
            timer.start()
            for line in process.stdout:
                if line.startswith("FRAME:") and progress:
                    try:
                        progress(min(meta["frame_count"],int(line[6:].strip())),meta["frame_count"])
                    except ValueError:
                        continue
            process.stdout.close()
            code=process.wait(timeout=15)
        _require(not timed_out.is_set(),"Remotion timed out. Shorten or simplify the composition.")
        if code != 0 and os.environ.get("AUTHORED_TEST_DIAGNOSTICS") == "1" and source == EXAMPLE_TSX:
            # Only the public synthetic fixture, opt-in CI diagnostics. Never
            # print logs for pasted creator code or normal Studio operation.
            try:
                detail=(job/"render.log").read_text(encoding="utf-8",errors="replace")[-3000:]
                detail=detail.replace(str(job),"<job>").replace(str(HOST),"<host>").replace(str(workspace),"<workspace>")
                print("Synthetic Remotion diagnostic:",detail,file=sys.stderr)
            except OSError:
                pass
        _require(code==0 and (job/"raw.mp4").is_file(),
                 "Remotion could not compile or render this reviewed component. Check the supported template and local browser/runtime setup.")
        r=subprocess.run([ffmpeg,"-hide_banner","-loglevel","error","-nostdin","-i",str(job/"raw.mp4"),
            "-map","0:v:0","-an","-vf","scale=out_range=tv,format=yuv420p",
            "-c:v","libx264","-threads","2","-preset","veryfast","-crf","18",
            "-pix_fmt","yuv420p","-color_range","tv","-movflags","+faststart","-n",str(output)],
            cwd=job,env=env,capture_output=True,timeout=60,check=False)
        _require(r.returncode==0 and output.stat().st_size>0,"Could not finalize the silent Remotion MP4.")
        (job/"raw.mp4").unlink()
        # Remove the isolated job, including Chromium profile/temp/cache files.
        # The only retained file is the verified output video.
        shutil.rmtree(job)
        completed=True
        return {**meta,"output_path":str(output)}
    except (OSError,subprocess.SubprocessError,UnicodeError) as exc:
        raise AuthoredCompositionError("The local Remotion render failed. Check runtime availability and free disk space.") from exc
    finally:
        if timer:
            timer.cancel()
        if process:
            _kill_tree(process)
            process.wait()
            if process.stdout and not process.stdout.closed:
                process.stdout.close()
        if not completed:
            shutil.rmtree(job,ignore_errors=True)
            shutil.rmtree(folder,ignore_errors=True)


EXAMPLE_TSX = '''import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate} from "remotion";

export const Visual: React.FC = () => {
  const frame = useCurrentFrame();
  const {width} = useVideoConfig();
  const reveal = interpolate(frame, [0, 30], [0, 1], {extrapolateRight: "clamp"});
  const offset = interpolate(frame, [0, 30], [70, 0], {extrapolateRight: "clamp"});

  return (
    <AbsoluteFill style={{backgroundColor: "#111827", color: "#F3E9D2", alignItems: "center",
      justifyContent: "center", fontFamily: "Arial", padding: width * 0.07}}>
      <div style={{fontSize: width * 0.055, letterSpacing: width * 0.006, fontWeight: "bold"}}>THE FIRST LIGHT</div>
      <svg width={width * 0.72} height={width * 0.72} viewBox="0 0 520 520">
        <circle cx="260" cy="260" r="210" fill="#273449" />
        <circle cx="260" cy={260 + offset} r="105" fill="#E5B95F" opacity={reveal} />
        <path d="M90 365 L430 365" stroke="#F3E9D2" strokeWidth="4" />
      </svg>
      <div style={{fontSize: width * 0.062, fontWeight: "bold", opacity: reveal}}>A tiny study in motion.</div>
      <div style={{fontSize: width * 0.036, marginTop: width * 0.04, color: "#D1D5DB"}}>Light. Shape. Time.</div>
    </AbsoluteFill>
  );
};'''
