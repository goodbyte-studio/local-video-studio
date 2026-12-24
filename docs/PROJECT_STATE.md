# Project state
Last verified: first runnable starter.

Implemented: local Python/Pillow/FFmpeg app; optional local SearXNG research; local chat-compatible planning; editable storyboard; image, voice and licensed bed imports; configurable local speech endpoint; motion-card output in three sizes; SRT and optional burn-in; MP4 and project exports.

Verified: six unit tests, mock gateway, silent vertical render, two-scene horizontal render with burned captions, square export with pan/pull motions and persistent project export. Personal gateway, configured speech provider, SearXNG instance and Windows execution require local testing. Browser interface has not been end-to-end tested yet.

Next highest-value steps:
1. Connect user's actual gateway and test model discovery, retries and structured outputs.
2. Add real research evidence fetching, Last30Days export parser, date/claim checks and a topic-ranking dashboard.
3. Audition US-English narration with the user-selected local TTS service, refine pacing, pronunciation and forced subtitle alignment.
4. Improve visual pipeline with custom vector motion, chart generation, shot templates and scene-level preview. Check real exports, not just mockups.
5. Persist reusable assets and provenance automatically; currently notes/scripts/storyboard/trials/final exports are saved by project ID, and media must be reselected on reopening.
6. Add tests for UI, uploads, gateway failure, full render, and Windows launch.
Virtual presenter and heavy photorealistic models remain explicitly deferred.

Illustrated pass: original 2D presenter and scene objects, editable per-scene layout, prop and visual palette, backend prompt template, automatic idea-to-storyboard-to-export workflow. Verified mocked gateway generates a project and actual six-second vertical illustrated export. Eight unit tests. Actual gateway/speech still require the user's local configuration. Next: timing-specific visual cues and multiple objects per scene, improve art library and motion variety, exact speech alignment and scene preview, real local API integration testing.

Motion/crew iteration: timed multiple objects, independent entrances/exits, camera effects at 24fps, full director → writer → cinematographer → editor prompt stages, A-roll/B-roll/detail composition, editor notes; YouTube recent-video-stat adapter and optional explicitly configured Last30Days CLI. Eleven unit tests and silent motion-cue render verified. Live services still need provider setup; no keys or upstream browser data included. Next: richer original art, real audio alignment, fully guided provider setup, scene preview, stronger research fact-check.

GPS benchmark added: original six-shot 36-second example project, primary sources, satellite/clock/map illustrations, and caption refinement (shorter captions, separated headlines). Use examples/gps-relativity.json to recreate the visual and subtitle benchmark.

User quality feedback from Kids edition also applies here: avoid disconnected icons with implausible scale, repeated entrances, colors changing without reason and visuals that do not show narrated actions. The Kids sibling now has a continuous garden environment as the first example. General visual quality milestone should develop reusable world-aware scene layouts, relative sizing and scene-specific actions, instead of merely adding effects.
