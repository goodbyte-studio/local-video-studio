#!/usr/bin/env python3
"""Stage two public, MIT-licensed source trees under independent workspaces.

Run only on a clean canonical checkout on a review branch. No scripts from
either source execute here. Imported trees are staged, not committed, and this
does not push, delete, overwrite, change remotes or migrate user data.
"""
import subprocess
from pathlib import Path

SOURCES = (
    ("kids", "https://github.com/goodbyte-studio/local-video-studio-kids.git",
     "195854735f71642c36c5d52d2cfdd6be3de5df3d"),
    ("manim", "https://github.com/goodbyte-studio/manim.git",
     "71a5a8081aa038af4f0c6136342ca50439edb45b"),
)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def stage():
    root = Path(git("rev-parse", "--show-toplevel")).resolve()
    if Path.cwd().resolve() != root:
        raise SystemExit("Run from the canonical repository root.")
    if git("status", "--porcelain") or any((root / "workspaces" / name).exists() for name, _, _ in SOURCES):
        raise SystemExit("Refusing to overwrite existing or uncommitted work.")
    for name, url, sha in SOURCES:
        git("fetch", "--no-tags", url, sha)
        if git("rev-parse", "FETCH_HEAD") != sha:
            raise SystemExit("Source commit did not match pinned SHA.")
        tree = git("rev-parse", f"{sha}^{{tree}}")
        git("read-tree", "-u", f"--prefix=workspaces/{name}/", tree)
        index_tree = git("write-tree")
        verified = git("rev-parse", f"{index_tree}:workspaces/{name}")
        if verified != tree:
            raise SystemExit(f"{name}: staged Git tree mismatch.")
        print(f"{name}: {sha} tree {tree} verified", flush=True)
    print("Staged only. Review both trees and preserve original refs/history before any retirement.")

if __name__ == "__main__":
    stage()
