# Optional user-selected Kokoro narration

Run this separate local service on the machine you choose for narration. No runtime model downloads, automatic purchases, cloning, or bundled voice weights. The default studio still requires no speech dependencies.

1. Review [Kokoro](https://github.com/hexgrad/kokoro) and its [ONNX release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1). Download the official `kokoro-v1.0.onnx` and `voices-v1.0.bin` yourself; record their hashes and check individual voice and model licenses before commercial publication. Apache model terms are not blanket clearance of every voice or generated output.
2. Create a separate Python 3.10–3.13 virtual environment; install `speech/requirements-kokoro.txt` inside it.
3. With that Python run `speech/kokoro_server.py --model /path/to/kokoro-v1.0.onnx --voices /path/to/voices-v1.0.bin`.
4. In Production enter `http://127.0.0.1:8780/v1`, model `kokoro-82m`, voice `am_fenrir` (or another US voice returned from `/v1/models`). Use optional `VIDEO_SPEECH_KEY` in both processes. Enable **model-predicted word timing** and **voice-first pacing** to replace text-only cues with model estimates and fit animation to the synthesized narration.
5. Review audio and visuals before publishing. Timing is predicted from phoneme durations, not ASR/forced alignment; count mismatches fall back to estimates. The adapter creates speech only. No music or sound effects generated.

The current proof was explicitly generated on the cloud server, not installed on the user's PC.
