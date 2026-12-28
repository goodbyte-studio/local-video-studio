# First review pass: continuous garden benchmark

Reviewed a 24.4-second local H.264 export using the pinned Watch-video frame extractor (12 frames at roughly 2-second gaps, no generated narration/audio). This is a sampled timeline review, not a claim of continuous audiovisual perception.

Pass: the garden now remains continuous, cloud/seed proportions are plausible, roots and shoot progress visibly, rabbit appears only at opening and closing, and the palette is consistent.

Still needs meaningful work:
- Weak opening idea: a generic “hello seed” lacks a curious question or character goal. Give the bunny a reason to wonder what might happen to the little seed; pay that off when it grows.
- First 5 seconds are mostly static. Use a wide establishing view followed by a safe close-up of the seed, showing what is inside as an illustrative cutaway, rather than repetition.
- Water/rain stage shows rain but no obvious absorption or cause-effect change in the soil/seed. Show the water reach the seed and visibly swell before roots emerge; warm light/air should have a clear explanatory visual if spoken.
- The faraway whole-garden view makes root growth hard to notice. Include a purposeful close-up/detail camera with stable headline and captions, then pull back for the outcome. Keep scale consistent.
- Caption chunks occasionally isolate one word (“up.” / “amazing?”); group short phrases semantically, avoid overly rapid captions, and verify against real speech once enabled.
- Still no sound due unavailable generation capability; silence is respected. Actual live local narration and source-linked audio review remain separate tests.

Next iterate on storytelling, close-ups/reframing and meaningful state changes, not merely effects or visual decoration.

## Second pass: a 30.4-second five-beat garden story
Reviewed actual decoded final export with Watch-video (15 sampled frames ~2 s apart) and an additional half-second sample across the 9.4–17.9 s water/root/shoot transitions. 1280×720 H.264 Constrained Baseline, yuv420p, complete decode with FFmpeg; burned SRT captions. Silent creator draft, not a verified narrated lesson.

- Opening: Bunny approaches the seed as the question appears, then leaves the visual focus to the plant. The ending returns Bunny beside a flower.
- Water: visible rain and expanding damp soil patch, moving water droplets around the swelling seed; push toward the same seed without moving titles.
- Root: camera holds detail as root extends and branches. Root remains at the same position when the shoot grows; the camera pulls back to reveal the whole plant. Relative scale and palette carry across scenes.
- Enlarged captions and balanced groups: no isolated trailing words in this example. Timing uses script estimates, not speech recognition. Caption placement looks clear in sampled wide frames.
- Next: organic path shapes, character poses/acting rather than sliding, richer world texture, visually explicit time-passing cue before flowering, test other formats and live authorized narration. The broader engine needs reusable scene environments and child-appropriate story direction.

18 unit tests pass; JavaScript syntax check passed. No audio was generated or imported.

## Pass 2: Bunny's mysterious shadow (27.4 seconds)
New independent square story, grounded in [Smithsonian Science in Pre-K](https://scienceinprek.si.edu/science-light-and-shadows) and the [Smithsonian shadow activities guide](https://hte.si.edu/Activities/shadows_activities.pdf). Actual 720×720 H.264 constrained baseline/yuv420p MP4 passed full decode. Reviewed 12 sampled frames, plus dense samples of the opening hop and rising-Sun/shortening-shadow passage.

- Replaced an abstract shadow shape with a flattened silhouette of the same moving rabbit pose. The character hops once and its shadow tracks it on the ground; it is simplified illustrative projection, not ray tracing.
- The same scene, meadow colors, ground landmarks and mascot proportions persist. The close view clarifies the rays reaching Bunny, then a wide fixed camera demonstrates the rise of the Sun against an unchanged background. An earlier camera pullback obscured the apparent rise; reviewed and corrected it. Shadow length and position change alongside light position, instead of fade swaps.
- Caption groups are readable in the sampled square frames; timing is still estimated. No sound or voice is generated.
- Remaining: fuller intentional character expression/physical poses, story-specific backgrounds, longer-form variations and reflow across other aspect ratios (this story is authored for square). Adult educational review and real speech alignment remain essential.

Verified 22 unit tests, JavaScript syntax, live local HTTP example loading and scene preview including age-band camera limits. No external asset uploads or paid services.

## Pass 3: Bunny and the butterfly (25.4 seconds)
Original fictional kindness story, 720×720 H.264 Constrained Baseline/yuv420p; full FFmpeg decode passed. Inspected 16 timestamp-ordered frames and eight half-second samples around the landing. Bunny's gaze, head tilt, reaching paws, patient posture and goodbye follow the four-beat story; the butterfly slows wing motion when landing, then departs. Used a consistent meadow and flower with a purposeful modest push at the payoff, returning to wide at the ending. After the first export, adjusted framing to keep the sun from becoming a distracting sliver and changed the payoff headline so it does not announce the landing before it happens. Captions are readable in the sampled frames; timing is still estimated from the script. This is not a narrated or fully hand-animated video; rigid feet and stylized front-facing poses remain, and the next step can add better gait or reflow across aspect ratios. All 24 unit tests, local HTTP example loading and JavaScript syntax passed. No generated or imported audio.

## Pass 4: vertical shadow story (27.4 seconds)
Independent 720×1280 H.264 Constrained Baseline/yuv420p export; full decode passed. Inspected 12 overview frames and 12 half-second samples through the rising-Sun/shortening-shadow shot. Instead of stretching the square environment, reauthored the tall meadow's sky and ground. The same 720px short-side scale and transformed y offsets preserve the rabbit, sunlight rays, and shadow geometry. A paired acting track changes rabbit and flattened shadow pose together, with a slightly closer shot while explaining blocked light, then unchanged framing through the Sun's ascent. The shadow shrinks visibly rather than being replaced or fading away, and the closing returns to a calm expression. Opening, middle, and closing remain captioned; caption timing is approximate. Source claims and schematic limitation unchanged from the original. No audio generated. The original square story had 20/20 pixel-identical sampled frames after converting its repeated vector data to shared artwork. The draft still needs natural narration, exact word timing and more varied gait. All 26 tests, local example, preview and project persistence checks passed.

## Pass 5: editable counting captions (16.4 seconds)
Original three-flower counting lesson uses a consistent meadow and three colored flowers. Number badges rise into view above each flower one at a time, while previous numbers and all flower positions remain fixed; Bunny moves from curiosity to a delighted pose. After first scene preview enlarged digit glyphs so children can read them. Reviewed the actual 720×720 H.264 baseline/yuv420p export using 12 overview frames and 10 half-second samples around the third number cue. Manual SRT intervals end deliberately before subsequent scenes instead of filling every quiet visual hold. The 0.4s opening offset and 1s closing fade are reflected in the output duration of 16.4s; full decode passed. 29 tests and JS syntax passed. The exported timing manifest identifies all cues as manual and has zero audio tracks. This was a silent illustrated exercise, not a finished narrated lesson.

Technical audio smoke: used only a short 1.25-second existing silent audio excerpt from our prior original video. Live local HTTP rejected audio import without rights or notes; authorized zero-onset rhythm analysis, caption estimation, effect/bed/voice mix, audio fingerprint export and project persistence worked. Estimated caption ended at 1.65s inclusive of opening offset, manual cue exact 6.1–7.2s; three recorded roles matched SHA-256 of the original fixture. Full decode of the technical export passed. A silent fixture cannot prove perceived volume, natural voice or pronunciation; those still need actual authorized audio. No music or nonmusical sound was generated.
