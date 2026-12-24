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
- world.py: bounded data-only vector primitives, explicit world positions and relative sizing, transform keyframes, camera focus crop, stable screen-space headline. The directed-world layout uses it for both frame preview and render.
- POST /scene-preview: renders a selected storyboard scene at a chosen time through the actual visual engine; returns PNG data to local UI. Final subtitle burn and bookends are not represented in still preview.
- audio_edit.py: permission gate for uploaded tracks; approximate energy-rise analysis of existing authorized recordings only.
- captioning.py: phrase-balancing and punctuation-weighted estimated caption spans; no speech recognition.
- examples/gps-directed-world-complete.json: four-shot GPS explainer, safe vector scene data, timing-specific correction reveal and closing payoff.
- world.partial_polyline and motion.transform_art: length-proportional path prefix, bounded per-item last-transform cache; existing static artwork and moving camera remain independent.
- examples/build_flight_routes.py: reproducible numerical great-circle/constant-bearing geometry and original schematic map/globe that generates examples/flight-routes.json.
- GET /examples/flight-routes and /examples/gps-directed-world-complete: allowlisted source-linked examples.
- Shared vector definitions live in storyboard.artwork, validated by world.validate_artwork and resolved by PreparedWorld only at render time. world.composition_box preserves explicit authored aspect when target aspect differs. The editor retains and previews the registry with the scene. Flight routes source builder generates both wide and intentionally reflowed portrait examples.
- gateway.py: sanitized local gateway error handling, model ID discovery, strict JSON-object response parsing. studio.gateway_url, discover_models, check_model and llm_json use loopback-only requests and at most one retry for malformed role output. tests/mock_gateway.py and tests/run_gateway_smoke.py implement deterministic local HTTP integration; no live provider calls.
- media_store.py: bounded upload decoding, PNG/JPEG/WebP validation, private per-project content-addressed blobs, scoped manifest references and integrity checks. Save/reopen retains attachment descriptors; scene preview/render resolve saved references without re-upload, and final exports include media-manifest.json.
- Directed world asset "image" uses the existing scene attachment locally. examples/build_pixel_media_demo.py builds an original pixel-grid PNG and storyboard; tests/run_media_smoke.py exercises real save/reopen/render using an existing silent WAV.

- captioning.py: balanced phrase estimates, ordered manual cue validation and scene-relative timing; studio.py /caption-preview and /listen-saved-voice support authorized loaded/saved narration. tests/run_caption_smoke.py verifies project, rights, timing and real MP4 export. examples/build_percentage_demo.py authors a timed arithmetic lesson.

- publishing.py: offline draft metadata, source references, uncropped selected-frame thumbnail and ZIP integrity manifest. studio.py /publishing/preview and /publishing/package accept only completed local job IDs, never an external URL/account. tests/run_publishing_smoke.py verifies HTTP render and downloaded package. examples/build_triangle_demo.py creates an original right-triangle area example.

- world.py: optional editorial finish validated as data (background gradient bottom, static deterministic grain, hero/compact/hidden headline, accent and emphasis words); multiple static canvas layers composite in order for foreground occlusion. Older worlds without finish unchanged.
- captioning.py: kinetic_events/kinetic_ass divide validated phrase cues into estimated active-word highlights with ASS-safe text; studio.render writes the optional kinetic ASS during burn, preserves SRT and records timing mode. No speech recognition or claim of word alignment.
- examples/build_sunset_editorial.py and sunset-editorial.json: original NASA-linked Rayleigh-scattering visual benchmark; tests/test_editorial.py and tests/run_editorial_smoke.py verify validation, deterministic pixels, canvas occlusion, safe ASS, HTTP save/reopen/preview/export.
- studio.discover_pitches and POST /pitches: turn already-pasted/retrieved research into candidate hooks, story angle, visual payoff and fact-check tasks using configured local model. Only supplied source URLs are accepted, and pitches without a verified supplied link are rejected. No model metrics treated as guaranteed virality. UI can transfer a selected pitch into the storyboard brief. tests/test_pitches.py includes local HTTP + deterministic mock gateway.

- speech/kokoro_server.py: operator-selected loopback-only narration adapter with WAV or model-predicted word timing endpoint; optional dependencies in speech/requirements-kokoro.txt. studio.request_timed_narration, retime_scene and captioning.model_word_events integrate this with opt-in voice-first shot pacing. tests/run_kokoro_smoke.py is a real service/render check, not a mock.
- gateway.normalize_url, bearer_key and guard_secret: loopback-only OpenAI URL normalization, transient UI key/environment fallback, credential echo rejection; index.html gatewayConfig supplies credentials only to local AI endpoints. tests/run_gateway_ui.py is an optional browser acceptance check for a locally installed Chromium/Playwright (not a live upstream test).

- `music_sync.py`: rights-gated local onset estimates, optional conservative
  visual timing suggestions, and FFmpeg sidechain mix (see MUSIC_SYNC.md).
- oneclick.py: explicit build requirements, no-charge configuration checks, rights gating and render timeline checks. studio.generate_video orchestrates source retrieval, existing crew/render, local review ZIP and status; /production/check is configuration-only. tests/run_oneclick_smoke.py covers actual local HTTP, technical silence and ZIP.
- gateway.detect_local: fixed four known loopback /models probes, no credential transmission or chat completion. index.html lists reachable/key-required endpoints and real discovered model selections, with exact-ID fallback.
- speech_setup.py: optional launcher-managed speech readiness and model/voice catalogue; exact base URL scoping for per-session private speech key. /speech/status exposes no credential or private launcher path.
