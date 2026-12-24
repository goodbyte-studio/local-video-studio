# Development tools and context strategy

- Unslop: https://github.com/heydamir/unslop at commit 7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd, skill path skills/unslop, CC BY 4.0, by Damir Sokolovsky.
- Ponytail: https://github.com/phap-bot/ponytail_skill at commit 09c434ab73ca43761c5d8b0c5d341926c2fba710, skill path skills/ponytail, MIT.

These are optional coding-agent skill bundles, not runtime dependencies. Project-scoped copies in .agents/skills are ignored rather than redistributed. Obtain the pinned version, inspect all scripts and references before installing or executing, and preserve licenses and credits. Unslop helpers use browsers/FFmpeg and may write snapshot/render files or replace the dedicated .story-frames folder; run only on selected local project pages and output directories, never arbitrary sites or sensitive workspaces. Do not auto-run them or add global hooks.

Use AGENTS.md, CODE_MAP.md and PROJECT_STATE.md for durable context. Read the relevant file and its direct callers, not the whole repository. Keep an incremental record of architecture decisions, unresolved bugs, tests, and last verified commit. Store research per project and cache results rather than repeating requests. No need for an additional memory database until the repository actually needs one.

- Anthropic frontend-design: https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/frontend-design (Apache-2.0, inspected standalone text and license; installed project-scoped in development).
- Original project-local production-director and cinematography skills: focus on story purpose, scene continuity, camera framing and actual rendered quality. No scripts or external permissions. Runtime director/cinematographer prompts remain embedded under prompts/; see PRODUCTION_DIRECTION.md.
The two original skill templates are also in skills/production-director and skills/cinematography for reproducible setup. Copy them into your agent's project skill directory if desired. Third-party skills are not redistributed.
