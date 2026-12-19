# Lityfied offline voice and art prep

Run in the repository checkout with **Python 3.11+**. There are no service keys, default models, network calls, downloads, public copies, or auto-publishing. Put owned scripts, model weights, rights notes, and image sources in a private directory you control. Outputs default to `stylized_review/production/` (ignored by Git) and reject `public/` or replacement of an existing output directory. Missing dependencies, models, and voice permissions fail without generating substitutes. Existing equipment only; no GPU provider allowance or commercial release license is promised.

## 1. Voice audition (local Kokoro or Piper; optional)

Use a private JSON file like `raw_media/programming-voice.json`:
```json
{
  "episode": "programming",
  "source_receipt": "owner-recorded approval ref for this exact dialogue",
  "lines": [
    {"id": "line-01", "voice": "af_bella", "language": "en-us", "text": "The lantern is still burning.", "speed": 0.94}
  ]
}
```

Write a private `raw_media/voice-rights.json` using the actual SHA-256 digests of the local files, exact local voice preset and its documented rights. A matching digest establishes version identity, not performer consent or publication permission. Use the short reference format below **as a schema example only**, not a real license record:
```json
{
  "backend": "kokoro",
  "model_sha256": "replace-with-the-64-lowercase-hex-digits-for-the-local-onnx",
  "voice_pack_sha256": "replace-with-the-64-lowercase-hex-digits-for-the-local-pack",
  "voices": {
    "af_bella": {
      "language": "en-us",
      "review_allowed": true,
      "source": "exact pinned official model and preset reference",
      "license_note": "specific documented local-review right; track separate commercial review"
    }
  }
}
```

- **Kokoro:** use the preinstalled, reviewed [Kokoro ONNX runtime](https://github.com/thewh1teagle/kokoro-onnx) and its matching local model/voice-pack files. Check the [Kokoro model card](https://huggingface.co/hexgrad/Kokoro-82M) and [preset list](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) for your exact version. Do not substitute an actor cloning model, identify an audition as a human performer, or infer that the engine's license clears every voice.
- **Piper:** use an existing [Piper 1.9+ Python runtime](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/API_PYTHON.md), a single-speaker local English eSpeak ONNX and its matching config; one distinct voice per invocation. Change the registry backend to `piper` and use `config_sha256` instead of `voice_pack_sha256`. Use the exact registered model name as the script's `voice` label. Check the exact `MODEL_CARD` and the [maintainer's voice-license guidance](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md); do not download weights from an unreviewed source.
- Keep natural pacing intentional: split approved lines at editorial beats; audition speed and diction; alter timing in the edit rather than crowding a caption. This generates **private synthesized auditions**, not natural finished cast performances, lip sync, guaranteed emotional acting, or translated scripts. Use rights-cleared human performance instead when it serves the episode. No Edge-TTS, telemetry or web fallback; install dependencies separately after review.

```bash
python3 pipeline/generate_voice_and_art.py voice --backend kokoro \
  --script raw_media/programming-voice.json --model /path/to/kokoro-v1.0.onnx \
  --voices /path/to/voices-v1.0.bin --rights raw_media/voice-rights.json

python3 pipeline/generate_voice_and_art.py voice --backend piper \
  --script raw_media/codex-piper-voice.json --model /path/to/voice.onnx \
  --config /path/to/voice.onnx.json --rights raw_media/piper-rights.json
```

The first example creates `stylized_review/production/programming-voice/line-01.wav` and `review.json`. If local FFmpeg is installed, add `--format mp3` (and a new `--output` directory if already exported) for a decoded-and-checked private MP3 audition. WAV remains the default edit master. The manifest records output digests, durations and the source-script digest rather than dialogue or any actor/owner personal data. Inspect fitting to each exact beat; the viewer requires the audio file to fit its beat. Timing copy is not proof of a good delivery.

## 2. Grade already registered art and optimize to responsive WebP

Requires local Pillow built with WebP, and NumPy. Keep the full canvas visible at the same registration for every layer. Use an opaque background and transparent mid/foreground passing matching dimensions. Do **not** independently crop each layer, flatten alpha, or treat this as automatic painting, matting, or 2D/3D generation. This prep downsamples each approved layer to unique fit-to-width variants up to 480, 960, 1440 px, preserving aspect/canvas and alpha. Set `palette` to `none` to resize only, `warm` for a restrained warm grade, or `painterly` for a modest cool-shadow/warm-highlight grade. These filters supplement the source composition; they don't create brushwork.

```json
{
  "episode": "programming",
  "source_receipt": "owner-reviewed artwork ref",
  "shots": [{
    "id": "shot-01",
    "palette": "painterly",
    "layers": {"background": "approved-background.png", "character": "approved-character.png", "foreground": "approved-foreground.png"}
  }]
}
```

Paths resolve beside the shot JSON if not absolute. Single-frame PNG, JPEG, WebP only; an overlay must retain visible and transparent pixels. Run:

```bash
python3 pipeline/generate_voice_and_art.py layers --shots raw_media/programming-layers.json
```

Example variants: `shot-01-background-1440.webp`, `shot-01-character-1440.webp`, `shot-01-foreground-1440.webp`. If originals are smaller, use the same actual generated size for all three. Check the private manifest, alpha-edge cleanup and color on phone and desktop before staging. For the **adult** theater, after explicit rights/quality sign-off and separate release approval, the suggested staged paths are `public/media/episodes/the-programming/shot-01-background-1440.webp` (repeat for each other approved layer) and `public/media/audio/programming/line-01.wav`. Record exact paths, dimensions, measured durations, and optional timed captions following [the approved-editions protocol](../public/media/episodes/README.md). Do not register a private audition or automatically copy it to that folder. Keep family material separate from that adult manifest.

## 3. Prepare multiple ComfyUI keyframes without uploading assets

The `comfy-batch` command creates both an importable UI workflow and its sibling API JSON per job, based on the existing **SDXL base + SDXL Depth ControlLoRA + IP-Adapter Plus ViT-H** workflow. This is not a lineart/FLUX graph, motion pipeline, GPU render or automatic character separation. A keyframe input depth guide must be created from the same staged camera and pose. Use original, explicitly approved assets.
```json
{
  "episode": "programming",
  "source_receipt": "approved prompt and private depth/appearance references",
  "jobs": [{
    "id": "shot-01",
    "reference": "vespera-reference.png",
    "depth": "vespera-shot01-depth.png",
    "prompt": "Original Vespera silhouette on a rainy train platform; tactile gouache, restrained teal and amber.",
    "seed": 417,
    "width": 1024,
    "height": 576
  }]
}
```

```bash
python3 pipeline/generate_voice_and_art.py comfy-batch --shots raw_media/programming-keyframes.json
```

Open the resulting `shot-01.workflow.json` in your own installation. Point the approved guide/ref basenames to your local ComfyUI `input/` files. Follow the existing [local setup for exact required model names and matching nodes](FREE_CLOUD_COLAB_GUIDE.md) and [official workflow format](https://docs.comfy.org/specs/workflow_json_0.4). Confirm local checkpoint compatibility, extension revision, weights/voice/art rights, and successful preview of every node. Try one frame at low resolution before allocating many. Use queue data only on your own loopback ComfyUI runtime; the tool does not submit or upload. If already eligible for [free notebook resources](https://research.google.com/colaboratory/faq.html), verify actual quotas, visibility, terms, and resources; no public tunnel, private source uploads, charges or paid credits. A free GPU or an available slot is never guaranteed. Keep any separate FLUX exploration on a compatible standalone workflow, not in an SDXL/IP-Adapter graph.

## Verify

```bash
python3 -m py_compile pipeline/generate_voice_and_art.py
python3 pipeline/smoke_generate_voice_and_art.py
```

Default smoke tests use original synthetic fixtures for layer dimensions, alpha, policy guards and SDXL JSON parity. Kokoro and Piper are optional dependencies; they don't ship with the repository. This smoke does not claim a cloud GPU render, new original artwork, any generated episode media, or commercial clearance. Review actual voice/diction, artwork, captions, and licenses before any separately authorized release.
