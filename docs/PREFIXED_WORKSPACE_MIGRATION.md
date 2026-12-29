# Isolated workspace migration and provenance

The canonical Local Video Studio application remains at the root. Its authored
Normal/Kids mode and optional advanced storyboard are unchanged.

The imported workspaces are two exact historical trees below the root, rather
than overwriting similarly named Python modules or mixing their workspaces:

| Workspace | Source commit | Entry point |
| --- | --- | --- |
| General / authored | canonical root | Python `studio.py`, 127.0.0.1:8765 |
| Kids legacy storyboard | `195854735f71642c36c5d52d2cfdd6be3de5df3d` | `workspaces/kids/studio.py`, 127.0.0.1:8766 |
| Manim web editor | `71a5a8081aa038af4f0c6136342ca50439edb45b` | `workspaces/manim/npm run dev`, 127.0.0.1:3000 |

The imported Git trees were committed as `b6c45652fecd7a211a268b363f0075f65b15e818`:
- Kids: tree `9c6e1866178551475d96b945d40dfaafb90f639b`.
- Manim: tree `0a1fc266a7e1328148fa3bb6b559d81b439ae2a4`.

`scripts/stage_workspace_consolidation.py` is a historical import helper for
clean pre-import checkouts only. Do not rerun it on a tree with the workspaces.
The migration-review CI verifies committed subtree hashes and exercises the
entry points using synthetic fixtures, not provider credentials. Full sources,
including upstream licenses, remain within their prefixed paths. Original
repository histories and refs are retained separately; do not delete their
repositories until backups and output compatibility are confirmed.

## Migration for existing users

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

This is a source integration; do not represent it as a packaged installer or verified Windows release until the corresponding platform tests pass.
