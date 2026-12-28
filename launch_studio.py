#!/usr/bin/env python3
"""One local launcher; three explicit, independent studio workspaces.

No downloads, shell execution, API calls, background services or project moves.
Install the documented optional dependencies before choosing Manim.
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
MODES = {
    "general": ("General or authored Kids", "127.0.0.1:8765"),
    "kids": ("Kids advanced storybook", "127.0.0.1:8766"),
    "manim": ("Advanced Manim web editor", "127.0.0.1:3000"),
}
PROVIDER_KEYS = ("VIDEO_LLM_KEY", "VIDEO_SPEECH_KEY", "GEMINI_API_KEY")

def prepare(mode: str, root: Path = ROOT, inherit_provider_env: bool = False):
    if mode not in MODES:
        raise ValueError("Unknown mode.")
    env = os.environ.copy()
    # Paths, port settings and provider variables from another workspace should
    # not leak inadvertently into the selected process.
    for key in ("VIDEO_PORT", "KIDS_VIDEO_PORT", "PORT", "NODE_ENV", "PYTHONPATH", "NODE_OPTIONS"):
        env.pop(key, None)
    if not inherit_provider_env:
        for key in PROVIDER_KEYS:
            env.pop(key, None)

    if mode in ("general", "kids"):
        cwd = root if mode == "general" else root / "workspaces" / "kids"
        entry = cwd / "studio.py"
        if not entry.is_file():
            raise FileNotFoundError(f"Missing studio source: {entry}")
        env["VIDEO_PORT" if mode == "general" else "KIDS_VIDEO_PORT"] = (
            "8765" if mode == "general" else "8766"
        )
        return [sys.executable, str(entry)], cwd, env

    cwd = root / "workspaces" / "manim"
    server = cwd / "server.ts"
    tsx = cwd / "node_modules" / "tsx" / "dist" / "cli.mjs"
    node = shutil.which("node")
    if not server.is_file() or not tsx.is_file() or not node:
        raise FileNotFoundError(
            "Manim needs Node 24 and Bun 1.4.4; from workspaces/manim run "
            "bun install --frozen-lockfile --ignore-scripts first."
        )
    env["PORT"] = "3000"
    return [node, str(tsx), str(server)], cwd, env

def main(argv=None):
    parser = argparse.ArgumentParser(description="Launch one local studio workspace.")
    parser.add_argument("--mode", choices=tuple(MODES))
    parser.add_argument("--inherit-provider-env", action="store_true",
                        help="Explicitly pass configured provider keys to the selected workspace.")
    args = parser.parse_args(argv)
    mode = args.mode
    if mode is None:
        print("Local Video Studio\n")
        for i, (key, (label, address)) in enumerate(MODES.items(), 1):
            print(f"{i}. {label} (http://{address})")
        print("0. Exit")
        try:
            choice = input("Choose a workspace: ").strip()
        except (EOFError, KeyboardInterrupt):
            return 0
        if choice == "0":
            return 0
        if choice not in ("1", "2", "3"):
            print("Choose 1, 2, 3 or 0.", file=sys.stderr)
            return 2
        mode = tuple(MODES)[int(choice)-1]
    try:
        command, cwd, env = prepare(mode, inherit_provider_env=args.inherit_provider_env)
    except (ValueError, FileNotFoundError) as exc:
        print(str(exc), file=sys.stderr)
        return 2
    print(f"Starting {MODES[mode][0]}. Once ready, open http://{MODES[mode][1]}",
          flush=True)
    try:
        return subprocess.run(command, cwd=cwd, env=env, shell=False, check=False).returncode
    except KeyboardInterrupt:
        return 130
    except OSError as exc:
        print(f"Studio could not start: {exc}", file=sys.stderr)
        return 1

if __name__ == "__main__":
    raise SystemExit(main())
