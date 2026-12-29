# Code map
- studio.py: loopback HTTP server; local_url/json_request enforce loopback service calls; research calls SearXNG; plan calls configured chat gateway; validate normalizes scenes; card creates original designed stills; render assembles scenes/audio with FFmpeg; request_narration calls configured speech gateway; Handler serves UI and render jobs.
- index.html: single-page interface, research and storyboard editor, imported assets, render status and download links.
- tests/test_studio.py: local URL validation, duration validation, mock planner and SRT formatting.
- requirements.txt and start.bat: Python dependencies and Windows shortcut.
- workspace/ (gitignored): actual rendered jobs and generated files.
- research/, plot/, storyboarding/, final-production/, trials/, references/, assets/: templates and documentation; do not commit real private or unlicensed assets.
- illustration.py: code-native 2D presenter and prop art, per-frame compositing and palettes; studio.render_illustrated streams frames to FFmpeg.
- prompts/storyboard.md: in-app production prompt, loaded by studio.plan; studio.generate_video orchestrates optional research, planning, project save and rendering.
- motion.py: validated temporal cues, easing, compositing, fades, roll, wipe and camera moves.
- trends.py: opt-in recent video data search and Last30Days adapter; no browsing-cookie reads or publishing.
- prompts/director.md, cinematographer.md, editor.md: separate production roles; studio.crew_plan orchestrates, preserves established narration and stores review notes.

Kids-specific modules: kids.py validates age bands and gently constrains motion. audio_edit.py analyzes rhythm markers from existing authorized audio only. prompts/kids-policy.md is applied to all production crew prompts. illustration.py uses original rabbit mascot and storybook props. The default HTTP port is 8766, with separate workspace storage. No trend discovery endpoints in this edition.
- garden.py: persistent layered garden environment with distinct seed, rain, sprout and bloom visual actions; studio routes selected scenes here rather than the isolated illustration stage.

- world.py: data-only layered 2D renderer, bounded visual paths and age-aware camera limits, static canvas, original mascot and stylized shadow silhouette.
- POST /scene-preview: actual rendered shot still at chosen second; preserves preceding root state for garden shots. No final subtitles or sound.
- GET /examples/little-seed and /examples/little-shadow: allowlisted source-linked sample stories.
- character.py: original 2D rabbit rig with named pose cues, eased body/face/hand interpolation, and articulated butterfly wings.
- examples/build_butterfly.py: reproducible original story using a continuous meadow, character acting, and flight/landing cues; GET /examples/little-butterfly loads the editable sample.
- storyboard.artwork: project-wide named reusable vector/canvas data. world.validate_artwork validates, PreparedWorld resolves references at frame rendering, composition_box preserves authored aspect. examples/build_storybook_formats.py rebuilds a compact square and intentionally recomposed portrait shadow story without duplicating artwork.
- audio_edit.require_permission and studio.audio_record: per-import rights checks and content fingerprint manifest; captioning.scene_spans, validate_manual and POST /caption-preview: explicit cue editing or actual clip-duration-based estimations. tests/run_audio_smoke.py: opt-in HTTP import and rendering verification using an existing silent fixture.

- gateway.py: sanitized loopback gateway failures and strict JSON/model-list parsing; tests/mock_gateway.py and tests/run_gateway_smoke.py exercise real HTTP without external AI calls. examples/build_shapes.py builds the matching-shapes lesson.

- media_store.py: project-scoped content-addressed private images and audio, validated file formats, rights attestation and hash checks. examples/build_leaf_media.py: original transparent leaf and editable continuous story; tests/run_media_smoke.py: actual local save/reopen, caption and rhythm analysis, media preview and export.

- publishing.py: offline kids audience-fixed review metadata, actual selected-frame thumbnail and ZIP. studio.py /publishing/preview and /publishing/package require a completed local render; packaging additionally needs an adult review acknowledgment. tests/run_publishing_smoke.py uses the authored examples/build_moon.py lesson, verifies source link, rights/review gate, audience lock, package and hashes.
- gateway.normalize_url, bearer_key and guard_secret provide loopback OpenAI endpoint normalization, transient UI credential/environment fallback, and echo rejection. index.html gatewayConfig supplies these fields only to local gateway discovery, probe, plan and generate routes; the Kids audience and adult-review settings are preserved. tests/run_gateway_ui.py is an optional browser acceptance check.

- `music_sync.py`: rights-gated onset estimates, conservative review-only visual
  suggestions and narration-first bed ducking. The kids profile limits gain and
  avoids rapid visual rhythm snapping.

- `speech/kokoro_server.py`: optional local speech-only adapter; timed response
  supplies model-predicted phoneme-group timing. `extend_scene_to_narration` in
  studio.py extends visuals without shortening child-friendly pauses.
- oneclick.py: production settings preflight and caption/narration/background validation; studio.generate_video prepares the new completed-video local preview, with existing adult review before /publishing/package. tests/run_oneclick_smoke.py verifies the full local HTTP path with technical silence fixtures.
- gateway.detect_local: read-only known local /models candidates without credentials/completions; index.html lets creator select a reachable endpoint and choose a real model ID.
- speech_setup.py: private per-launch session token only for an exact builtin speech URL; sanitized readiness/model/voice list, default Bella where available; manual speech service retains its existing environment key.
