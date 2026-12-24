# Local Video Studio

A local-first prototype for researching, scripting, editing and rendering original YouTube videos, Shorts and Instagram reels from a configurable local LLM gateway. No API credentials or private project assets are included.

## Run on Windows

Install Python 3.11+ and FFmpeg (including ffprobe), add both to PATH. Open PowerShell here:

    py -3 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe studio.py

Or run start.bat. Open http://127.0.0.1:8765 and enter your local gateway's OpenAI-compatible base URL, API key (when required) and model in **Story**. The adapter expects a chat-completions compatible API; gateways with another protocol need an adapter. The API key is never stored in projects or exports. Do not publish the localhost app over the internet.

## What's implemented

- Optional SearXNG last-month search, reviewed source notes and import of Last30Days reports.
- Gateway-generated, editable storyboard with headlines, narration, visual prompts, source links and durations.
- Manual example mode that runs without the LLM; vertical, horizontal and square drafts.
- Visual motion cards, optional uploaded pictures, imported narration for each scene, and an optional user-configured local speech endpoint supporting /audio/speech (WAV).
- Local FFmpeg H.264 MP4 with optional licensed background audio, plus SRT captions, optional burned-in subtitles and JSON project.
- Actual phrase timing in the first build is estimated, not forced alignment. Review before upload.
- No automatic publishing, paid calls, automatic music generation, model downloads or bundled media.

## Research and production roadmap

1. Research topic demand, competing videos, questions and primary sources. Use [Last30Days](https://github.com/mvanhorn/last30days-skill) as a separate research workflow and import its reports; [SearXNG](https://docs.searxng.org/dev/search_api.html) locally can return JSON after enabling that output. Search APIs, feeds and permitted crawling are preferable to bypassing access controls. Cross-check facts and dates; search snippets do not establish a fact. Add optional YouTube Data API for relevant recent searches and verified metrics, not blindly ranked trends.
2. Produce a source-linked script with a specific angle and original commentary; apply a fact-checking and rights review. Optimize for honest hooks, genuine retention and worthwhile information instead of repetitive output. [YouTube monetization policies](https://support.google.com/youtube/answer/1311392) disallow mass-produced generic content without original value.
3. High-quality animation: scene composition, charts, diagrams, vector motion, kinetic text, transitions, shot lists and a consistent palette. Use [ComfyUI](https://github.com/Comfy-Org/ComfyUI) as an optional visual workflow backend when configured locally, rather than requiring generative video for every shot. Wan2.1's 1.3B model has a documented standard VRAM requirement of 8.19 GB; 8 GB machines should use a lightweight workflow or offloading and test before committing to it. [Wan documentation](https://github.com/Wan-Video/Wan2.1).
4. Narration: prioritize energetic, persuasive, natural US-English male delivery, with auditionable voice options, pronunciation control and pacing. Import authorized generated or recorded speech. Configure your own local speech server in the Production panel; voice auditions and per-scene regeneration remain next milestones. Avoid voice impersonation without authorization.
5. Add [faster-whisper](https://github.com/SYSTRAN/faster-whisper) word timestamps for alignment and styled captions; subtitle correction and accessible subtitle exports.
6. Add multiple licensed sound-effects tracks and background-music controls, automatic ducking and loudness monitoring. Respect source rights and silence. Music import only in this starter; original generation is not bundled.
7. Add scene-quality scoring, thumbnail/title variants, description with references, 1080p exports, a full media asset library, and a timeline. Leave virtual host / lip sync and heavy realistic video generation optional until core quality is proven.

## Limits

This is a working starter, not a finished AI video generator. It can request speech from a user-configured local speech server but does not bundle or test a speech model. It does not yet generate original images or video or scrape protected websites. The planning endpoint is not tested against your personal local gateway until its address and model ID are known. The application should remain loopback-only. Local workspace exports are ignored by Git.

## Project organization and efficient agent context

See AGENTS.md, docs/PROJECT_STATE.md and docs/CODE_MAP.md for working instructions and current state. Research, plot, storyboarding, assets, trials, references, tests and final-production each have dedicated folders and guidelines. Actual project media stays in local gitignored workspace/. The upstream Unslop and Ponytail references informed the design and simplicity guidelines; third-party skills are not installed or bundled in this starter.

### Updated project workflow
Save and reopen projects, with private per-project directories under workspace/projects. Research requests reuse a 12-hour on-disk cache unless you choose Refresh search. Each scene has selectable push, pull, pan or static camera motion. Completed exports and render metadata are copied to the saved project's final-production and trials folders. Media selected in an individual browser session is not yet restored on reopening.

In the development workspace, Unslop and Ponytail were installed project-locally from pinned upstream snapshots after inspecting their advertised purpose and text/helper paths. They are not distributed in this public repository. See docs/DEVELOPMENT_TOOLS.md for reproducible sources.

### Illustrated video generation
Create video from idea runs the backend prompt in prompts/storyboard.md, optionally searches configured SearXNG, creates a private project, then renders automatically. Paste a natural-language brief or longer supplied story. You can also generate only a storyboard, edit each scene, and render manually. Illustrated explainer scenes support an original gesturing 2D presenter, independent animated props (pyramids, computer, phone, book, chart, globe), uploaded PNG props and three visual palettes. The host mouth motion is a simple approximate cycle when narration exists, not genuine phoneme lip-sync. The LLM's visual prompt does not yet create arbitrary new images; choose/upload an asset or use automatic built-in prop selection. This is a local draft renderer, not a finished animation system.

### Motion timeline and virtual production crew
The full-team option runs director, storyboard writer, cinematographer and editor prompts through your configured local LLM gateway, with stage progress on automatic generation. Cameras pan left/right, tilt, push and pull. A-roll presenter, B-roll supporting visuals and detail crops shape the composition; timed objects have independent start/end, entrance/exit, opacity, wipe, roll, slide, rise, scale, easing and position. Editor review notes are stored in the project; they are review suggestions, not proof of fact-checking. Fast draft mode skips the extra calls.

Trend discovery: opt in to recent YouTube search (set VIDEO_YOUTUBE_API_KEY, enable YouTube Data API v3, monitor quota). The adapter searches videos published within 30 days, retrieves reported counts and ranks results using approximate lifetime average views/day, not true current velocity or guaranteed virality. Cross-check results. For Last30Days, install/review the upstream engine separately and set VIDEO_LAST30DAYS_SCRIPT to its last30days.py; the app invokes it only when you request research/discovery, with an argument array, no shell, no browser-cookie reads, and no publish option. Upstream source configuration is your responsibility. Research results and dates are added to local notes. Live YouTube and Last30Days services have not been run here; statistics are mock-tested only.

### 36-second example project
Import examples/gps-relativity.json with the storyboard importer to recreate a six-shot, source-linked animated science explainer. Render with subtitles enabled, then audition your chosen speech service or add authorized voice clips. The sample uses the same public production pipeline, original code-native satellite/clock/map props, A-roll and B-roll, and timed cues. Primary sources: [NIST GPS location](https://www.nist.gov/how-do-you-measure-it/how-do-you-measure-your-location-using-gps), [NIST relativity and clocks](https://www.nist.gov/atomic-clocks/a-powerful-tool-for-science/putting-einstein-test), [NASA on Einstein](https://science.nasa.gov/universe/10-things-einstein-got-right/), [NASA relativity explainer](https://pcos.gsfc.nasa.gov/docs/brochures/GR_Centennial_Brochure-Mar2016-final.pdf). No media or API keys are bundled.

### Narrative and editorial bookends
Storyboards now label the hook, development, payoff and closing takeaway. The optional gentle opening/closing adds neutral fades and short frame holds, preserves the existing audio with silence padding, fades supplied background music and retimes exported captions. Disable this for a clip that must cut immediately. This is a concise, story-specific opening and closure, not a generic intro or forced filler.

Playback compatibility: every final MP4 is verified for H.264 4:2:0 pixel format and remuxed with fast-start metadata. Avoid H.264 High 4:4:4 exports, which may fail on common phone/browser players.

### Directed world compositions and per-scene preview
The animated stage remains available. Use the "Directed world composition" visual style for coherent custom 2D images, layered subjects and a purposeful camera. The director can now describe original vector sprites as validated data (rectangles, ellipses, rounded rectangles, polygons, lines, arcs and brief labels), combine them with built-in art, set relative dimensions, and animate position, size, opacity and angle with scene-relative keyframes. Camera focus/zoom keyframes move the world while the title and final subtitles stay in safe screen coordinates. No arbitrary HTML, SVG scripts, file paths or URLs are executed. Select Preview scene and a time to inspect a real rendered frame before committing to a full render (final subtitle/bookends and legacy-card camera progression are not included in still previews). Use examples/gps-directed-world.json for a two-shot schematic signal journey. It is a silent illustrated benchmark, not a new voice integration.

### Authorized audio timeline
Import your own or properly licensed narration, music and effects. Each scene has an optional timed effect and conservative gain; background gain is adjustable. Rights confirmation and source notes are required for uploaded audio. Optional onset analysis of the selected background recording suggests approximate timestamps, not an automatic beat track. Exports include an audio-rights manifest. Captions are grouped into readable phrases and estimated within known narration duration. No audio synthesis is bundled; a configured speech service remains optional. See [Audio editing and rights](docs/AUDIO_DESIGN.md).

### Progressive diagram traces and faster layered rendering
The director may use a **path** shape for routes, chart traces and schematic motion. Keyframe its sprite's `reveal` from 0 to 1 to draw a continuous length-proportional line, without fading the whole diagram. Plain lines stay stationary. The first layer may be a static full-frame canvas. Each prepared world caches the most recent resized/rotated sprite pixels; mere translation and camera movement no longer redo the same expensive resize. The cache is bounded per scene and needs no additional GPU dependencies.

Load **Why flight paths curve** from the example selector for a four-shot original geographic illustration with mathematically projected great-circle and constant-bearing paths. It cites the [USGS great-circle overview](https://www.usgs.gov/media/videos/great-circle) and [USGS Mercator projection manual](https://pubs.usgs.gov/pp/1395/report.pdf#page=51). The approximate distances use a spherical Earth; coastlines are hand-authored schematics and no live flight route, chart or navigation data is used. Rebuild its source storyboard with `python examples/build_flight_routes.py`. The example is authored for widescreen and is silent. Preview/reframe other formats separately.

### Shared original artwork and multiple formats
A project may define up to 64 named vector/canvas drawings in the top-level `artwork` registry. In any scene's world item, use `"ref":"drawing-id"` with its own position, size and motion keyframes. The renderer resolves the shared drawing when it renders; the saved storyboard and production prompts do not need to repeat the shape data. Expand **Shared artwork** to edit a definition once for all its references. Missing or invalid references are reported rather than silently dropping an object. Inline vector scenes remain supported.

Set `frame_format` in a directed world to its authored aspect (wide, short, square). If the export aspect changes, the scene is fitted without geometrically stretching world assets; headline and captions remain in target screen coordinates. This is a safe fallback, not automatic intelligent reflow. Design separate framing for optimized delivery. **Why flight paths curve · portrait** is a deliberately recomposed vertical example using the same original geographical art and route data. Wide and portrait samples are rebuilt with the same source script. The registry reduced this example's compact normalized JSON from 46,859 to 37,154 bytes (about 21%); this measures serialization size, not actual API tokens. Twenty matched widescreen frames were pixel-identical to the earlier inline-art version.

### Local gateway setup and validation
Start your existing OpenAI-compatible gateway on the **same computer running Studio**, then open the **Story** panel.

1. Paste the OpenAI base URL shown by your gateway, for example `http://127.0.0.1:31415/v1` for a Unified API instance on port 31415, or `http://127.0.0.1:4000/v1` for another local instance. Use the real port your gateway reports. A bare local host/port defaults to `/v1`; a full `/chat/completions` or `/models` URL is also accepted and normalized to the shared API prefix. An explicitly pasted non-`/v1` prefix is preserved. Only loopback URLs are allowed.
2. Paste your API key into **Gateway API key (if required)**. It's masked and held only by the open page; it is sent in the local Studio request and forwarded to the gateway as an Authorization bearer header. The app does not persist it in localStorage, project files, exports, URL parameters or application logs. The **Clear entered key** button clears it; reloading or leaving the page also clears the entered key. Never paste the key into a topic, source notes or a public issue.
3. Click **Discover models**. Select the exact model ID returned by your gateway, or type it manually. If the catalogue offers `auto`, you may explicitly choose it. There is no automatic model or provider fallback.
4. **Test selected model** is optional and makes one brief completion request. Only run it with a model whose cost/quota you have checked; the Studio does not know whether a provider or route is free. Once it succeeds, create your storyboard or video.

Existing operators may still set `VIDEO_LLM_KEY` before launching Studio, and leave the key input blank. A nonblank value entered in the page overrides that fallback for the current local request, not the environment. Clearing the field does not disable a configured environment fallback.

Click **Discover models** to retrieve GET /models. Select a returned model ID (or enter one manually if the gateway cannot list models). **Test selected model** makes one short chat request with a tiny JSON response, which may consume provider tokens. This checks actual compatibility with the local endpoint, not narrative quality. The application explains authorization, quota, missing endpoint/model, timeout and connection failures without showing raw gateway error bodies. It never redirects or routes via configured HTTP proxies. There is no automatic provider fallback. For malformed/truncated chat output only, each production role attempts one bounded JSON-only retry; persistent errors stop that stage. No retries on quota or authentication errors. The selected model must support chat completion semantics; some gateways do not expose all models or request parameters.

Test without accessing any live model using `python -m tests.run_gateway_smoke ./workspace/gateway-smoke`. A deterministic test-only loopback server returns the original, fixed binary-place-value example after one intentional malformed response. This exercises authenticated local HTTP discovery, a short connection probe, all four production roles, one bounded writer-response repair, project persistence and the real MP4 renderer, checking the dummy test key appears only in Authorization headers, never in model payloads or saved/exported data. It is not a live AI demonstration or a test of your personal gateway, and does not make paid requests.

### Private project media and real image layers
**Save project** now retains selected scene images, narration, sound effects and optional background audio in its private local project assets directory. Identical input content is stored once per project; reopened projects receive lightweight saved-media references rather than base64 file copies. Each field shows its saved filename, can be replaced or detached, and is used automatically in Preview scene and Render. Reconfirm rights for selected audio after reopening or changing recordings. Removing an attachment detaches it from the project; content-addressed files are retained locally to avoid silently destroying originals. They can be cleaned up manually after backups and review. No media files are published or put into exported storyboard JSON.

Directed worlds accept an `asset: "image"` layer referencing that scene's creator-selected image (PNG, JPEG, WebP), with the same scale, position, opacity and angle controls as other sprites. This is not an automatic image-generation integration. Missing, wrong-format, modified, or cross-project saved media is explicitly rejected. Exports include a media input manifest with original filenames and SHA-256 fingerprints, separate from the audio rights manifest; it documents selected inputs, not a legal rights audit.

Try the original **Every picture starts with a pixel** sample: `python examples/build_pixel_media_demo.py workspace/pixel-media-demo`. Import the JSON, attach the generated original PNG to each scene, save, reopen, and render. The PNG is created by the repository-native diagram builder, not fetched. The opt-in test `python -m tests.run_media_smoke EXISTING_SILENT_WAV OUTPUT_DIR` performs the same workflow through real local HTTP with a supplied authorized existing silent recording; it verifies deduplication, preview equality, rejection of cross-project references and audio rights reconfirmation.

### Editable caption timing and narration review
Open a scene's **Caption timing** panel. Leave it blank to estimate readable phrases using the actual duration of an imported narration recording (otherwise scene duration). Choose **Fill estimated cues** to generate editable `start | end | text` rows in seconds relative to that scene. Listen to an attached new recording using its local player, or reauthorize the project's saved voice and choose **Load saved narration for listening**. This verifies project scope, current attachment and content hash. Explicitly edited captions may have gaps; cues must be ordered, non-overlapping, readable plain text and within the rendered scene duration (a voice clip can extend it). The exported SRT and burned subtitles include the opening bookend offset. The audio rights manifest records the timing mode and actual voice/scene durations. Phrase estimates are not forced word alignment or transcription.

The **Why a 10% drop needs an 11.1% rebound** example is a self-contained arithmetic explainer with manual cues timed to removal/restoration of a ten-unit cell, an explicitly different base and a final takeaway. Run `python -m tests.run_caption_smoke EXISTING_AUTHORIZED_SILENT_WAV OUTPUT_DIR` with a 0.5–2 second existing silent WAV to exercise real local HTTP save/reopen, permission checks, estimated duration, saved playback bytes and exact manual cue/bookend timing in a real export. It does not generate or evaluate audible narration.

### Local publishing review package (no uploads)
After a completed render, open **Publishing review** and click **Prepare publishing draft**. It reads the exact rendered storyboard and local MP4, not unsaved editor changes. Review and edit the title, description, topic-based keyword suggestions, audience designation, thumbnail headline, and frame time. The thumbnail comes from the actual selected video frame and keeps the source frame uncropped. Refresh the preview and download a ZIP containing the exact final MP4, SRT, thumbnail JPG, editable metadata text/JSON, media and audio rights records, file hashes and review warnings. Keyword suggestions derive from the storyboard, not searched keyword volumes; recheck facts, copyright, voice, captions, audience and disclosure.

Every package is an **unapproved, not-uploaded, locally stored review draft**; the proposed visibility is private. No account is connected, no OAuth credentials are requested, and no posting/commenting/marketing action occurs. The draft is not a permission or license verification. The actual future YouTube connector remains a separate milestone after creator testing. Review provenance records for private information before sharing.

The new **Why a right triangle has half the area** example uses the same 8 by 4 rectangle, draws its diagonal, separates its two congruent right triangles, and resolves to sixteen square units. Run `python -m tests.run_publishing_smoke OUTPUT_DIR` to verify actual local HTTP render, draft metadata edits, frame selection, downloaded ZIP and exact file hashes without any external calls.

### Cinematic editorial mode
Choose **Cinematic editorial explainer** when planning a natural-language idea. For directed worlds, the crew can use an original layered landscape, reusable illustrated art, gradient and static paper texture, hero headline emphasis, purposeful camera keyframes and foreground canvas occlusion. Choose **Kinetic · estimated active-word emphasis** and enable burned subtitles when exporting; SRT captions remain separately downloadable. Kinetic word boundaries are estimated within each phrase cue, even if the phrase was timed manually. Listen and refine against real narration; no speech-alignment claim. Load **Why sunsets turn red · cinematic** for an editable, source-linked silent benchmark.

For story discovery, retrieve recent evidence with the optional existing search/trend adapters or paste a source-linked research report, then select **Find story angles from evidence**. The configured local model ranks original topic pitches with a hook, angle, visual payoff and facts to check. Invented source URLs are discarded; pitches need at least one supplied source. This is editorial judgment, not an automatic viral forecast.

### Speech-first background mix
Attach an authorized background track and confirm its rights. The Production
panel can estimate observed energy onsets, show review-only visual timing
suggestions, and duck the bed under narration. Neither voice nor subtitles are
retimed. See [the music-sync guide](docs/MUSIC_SYNC.md). This is local editing,
not original soundtrack generation.

### One-click production and local publishing review
In Story, enter a topic, choose format and duration, connect your local AI gateway (the four known loopback endpoints are checked without credentials or completions), choose an actual discovered model, and use **Create video + review package**. Automatic research requires a configured local search service or you may paste verified source notes; disable the research requirement for fictional work. The default requires narration, with either a configured local speech endpoint or launcher-managed Kokoro when available. Use **Check production setup** for configuration diagnostics, not a live model test. The gateway key remains transient and is never sent to speech or research services.

Choose narration only or explicitly add a properly authorized existing music track under Production. Audio rights must be confirmed, including source/license notes, before mixing. The original soundtrack option is unavailable without the Sound capability and fails clearly rather than silently dropping requested audio. Voice/caption timeline, existing background mixing and the review package are checked after rendering. The auto package contains the real rendered video, captions, local title/description/keyword suggestions, a thumbnail, rights/source notes and verification checklist; it is private-proposed, not approved, not uploaded. Edit and inspect it before any manual publication.

Run `python -m tests.run_oneclick_smoke` for a complete local authenticated mock gateway, mock source retrieval, technical silent speech fixture, permitted silent background mix, subtitle and ZIP verification. This is not an audible narration quality test, live YouTube connection, or live personal gateway test.
