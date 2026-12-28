# Isolated workspace migration (review only)

The canonical Local Video Studio application remains at the root. Its authored
Normal/Kids mode and optional advanced storyboard are unchanged.

The migration helper stages two exact historical trees below the root, rather
than overwriting similarly named Python modules or mixing their workspaces:

| Workspace | Source commit | Entry point |
| --- | --- | --- |
| General / authored | canonical root | Python `studio.py`, 127.0.0.1:8765 |
| Kids legacy storyboard | `195854735f71642c36c5d52d2cfdd6be3de5df3d` | `workspaces/kids/studio.py`, 127.0.0.1:8766 |
| Manim web editor | `71a5a8081aa038af4f0c6136342ca50439edb45b` | `workspaces/manim/npm run dev`, 127.0.0.1:3000 |

From a clean **review branch**, `python scripts/stage_workspace_consolidation.py`
fetches the pinned public sources and stages each complete tree. It does not
execute imported scripts or commit, push, delete, or modify real user data.
The migration-review CI exercises the staged entry points with synthetic
fixtures and no actual provider credentials.

## Once tested and approved for integration

1. Preserve source refs, tags, release artifacts and full histories (including
   Manim fork attribution) in a verified private archive or the canonical Git
   history. Verify the imported subtree IDs against the exact source Git tree
   IDs, then commit the migration without changing the upstream notices.
2. On the local machine, back up each old app and **its own** private workspace.
   Copy the old Kids project's backed-up workspace only into the Kids
   subdirectory. Do not place real media, passwords, or vaults in Git.
3. Work from each subdirectory to run that app with its documented dependencies.
   General and Kids must neither share runtime project folders nor credential
   vaults. Manim's checked-in `bun.lock` is its dependency contract; keep Bun
   1.4.4 and Node 24 separate from the Remotion toolchain.
4. Manim is an experimental browser interpreter with restricted local services,
   not a safe arbitrary-code runner or full Python Manim engine. Do not send
   secrets or unknown user code across workspaces; no public forwarding or LAN.
   The private Remotion prototype is **not** part of this migration.
5. Validate a real original General render, legacy Kids storybook render and
   project reopening, and Manim editor/playback on the target Windows system.
   Retain original repositories and destinations until full source/history,
   all links, updates, and output compatibility have passed.

This review branch is migration scaffolding, not a released unified application.
