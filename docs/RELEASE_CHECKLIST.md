# Release quality bar
- [ ] On a clean Windows machine, install and launch without changing system settings.
- [ ] Discover and validate local gateway URL and model, handle errors and malformed structured output.
- [ ] Test a real research backend and verify source claims from primary sources; test optional trend APIs with user-configured access.
- [ ] Validate a local TTS service with a natural US-English voice, pronunciation, per-scene timing, forced word alignment, subtitle correction and loudness.
- [ ] Preview individual shots without whole-project render; improve visuals beyond basic icon art (original artwork/visual assets with explicit provenance).
- [ ] Verify multiple formats with voice and licensed media, no unexpected crop, overlapping title/captions, missing frames, or audio glitches.
- [ ] Preserve author adjustments, real media project state, and support export/import.
- [ ] Document license, media rights, installation and limitations, report any known issues. No false impression of a production-ready release while these remain pending.

Current benchmark: example GPS story is an actual local illustrated 36-second render with researched narration text and burned-in estimated captions. This is a silent benchmark, not yet voice-aligned.

Pass 5: gateway discovery, model probe, bounded structured response repair and sanitized error handling pass local deterministic integration tests. Actual user gateway/model and clean Windows launch are still unchecked.

Pass 6: project media persistence and real local PNG/JPEG/WebP world layer are implemented, with local HTTP reopen/render and integrity tests. Private media stays under ignored workspace; final manifests record fingerprints. Full portable project bundle import/export and real Windows testing remain outstanding.

Pass 7: manual subtitle timing, saved narration preview/duration and project persistence are verified with existing authorized silent media. Actual natural speech, automatic word alignment, audio quality and Windows launch are not verified.

Pass 8: offline publication review metadata, actual selected-frame thumbnail and self-contained local ZIP are tested; nothing uploads, no OAuth or analytics integration. Still a development preview pending clean Windows launch, actual LLM gateway and natural voice, real research backend, media/license and creative QA.
