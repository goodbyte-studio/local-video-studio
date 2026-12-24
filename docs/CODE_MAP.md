# Code map
- studio.py: loopback HTTP server; local_url/json_request enforce loopback service calls; research calls SearXNG; plan calls configured chat gateway; validate normalizes scenes; card creates original designed stills; render assembles scenes/audio with FFmpeg; request_narration calls configured speech gateway; Handler serves UI and render jobs.
- index.html: single-page interface, research and storyboard editor, imported assets, render status and download links.
- tests/test_studio.py: local URL validation, duration validation, mock planner and SRT formatting.
- requirements.txt and start.bat: Python dependencies and Windows shortcut.
- workspace/ (gitignored): actual rendered jobs and generated files.
- research/, plot/, storyboarding/, final-production/, trials/, references/, assets/: templates and documentation; do not commit real private or unlicensed assets.
- illustration.py: code-native 2D presenter and prop art, per-frame compositing and palettes; studio.render_illustrated streams frames to FFmpeg.
- prompts/storyboard.md: in-app production prompt, loaded by studio.plan; studio.generate_video orchestrates optional research, planning, project save and rendering.
