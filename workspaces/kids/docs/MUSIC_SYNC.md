# Music sync and speech-first mixing (optional)
The studio does not synthesize or fetch audio. Start with an actual background
track whose use is authorized, with the existing rights record and file hash.

- `analyze_authorized` reads at most five minutes of the selected local file and
  estimates observed energy-rise onsets. A tempo estimate is shown only if
  enough consistent intervals exist. It is not a downbeat detector or a
  guaranteed BPM; manual review is required.
- `map_markers` maps already-observed onsets to actual timeline offset/looping.
  It never fills gaps with invented beats. If only part of a long track was
  analyzed, do not use the analyzed duration as the full track duration.
- `suggest_visual_sync` offers small, reviewable adjustments to unlocked
  visual keyframes and camera motion. Supply a valid semantic/scene window
  for each eligible event; do not put narration, captions, speech cues,
  scene boundaries, or picture cuts into eligible event types. It does not
  modify source storyboards. Retain the user's original narration and
  scene/caption timing; don't force content or repetitive motion to each beat.
- `mix_filter` gives FFmpeg a duration-bounded bed with fades and a dynamic
  sidechain. Input 0 is the original rendered audio, input 1 the authorized
  bed. Optional separate voice-only detector input is preferred; if unavailable
  the rendered narration plus effects will trigger ducking. Effects stay in
  the primary track. Speech has unity gain before the non-autogain safety
  limiter, and its speed/pitch are untouched. The existing authorized loop
  option must be handled by the caller, and the mix ends at the actual video
  duration. With no bed, skip this stage and copy the original video.
- General: max 120ms snap, at least 750ms separation from neighboring
  events, bed gain <= .35. Kids: max 75ms snap, at least 1.5s separation,
  bed gain <= .18, gentler attack/release and stronger ducking.
  For kids, prefer meaningful action and intentional pauses to rapid changes.

Review actual speech audibility and the final mix on a phone before publishing.
No music generation, third-party download, or claimed copyright clearance is
included. Select a track and confirm its rights in Production, then Analyze background onsets. Lower background while narration plays is enabled by default; untick it for fixed gain. Repeat the authorized track is optional. Both settings persist in the storyboard. The actual export's audio manifest records the bed mix and advisory visual suggestions calculated from actual scene lengths. No visual keyframes or narration/caption timings are moved automatically.

The Kids edition always uses the conservative kids profile. Bed gain capped at .18; automatic cue snapping removed in favor of review-only keyframe suggestions and gentle timing.
