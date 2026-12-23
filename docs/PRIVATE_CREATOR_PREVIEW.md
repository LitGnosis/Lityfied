# Private Creator Preview — owner-only local tool

This is one local workflow: **idea → editable script → synthetic narration → caption-card video → downloadable MP4, VTT, and review receipt**.

It creates a deterministic three-beat draft, not a generative LLM script or full animation. The spoken narration is actually synthesized using the existing local Kokoro voice runner (matching reviewed model/voice digests required). The video uses original text cards, not AI-generated footage. It does not publish, sell, charge, upload files, or promise ready-to-broadcast content.

## Requirements

From an existing trusted local checkout: Python with Pillow, NumPy, ONNX Runtime and Kokoro-ONNX, local FFmpeg/FFprobe, a supported local font, matching local Kokoro ONNX model + voice pack and an actual private review-rights registry. See [voice prep](../pipeline/VOICE_AND_ART_LOCAL_GUIDE.md) for the exact registry requirements. Do not use someone else's voice or a model/voice pack without permission; a local draft is not commercial rights clearance. No secrets or model files belong in the repository.

## Local browser workflow

```bash
python pipeline/creator_preview_ui.py \
  --model /path/to/reviewed-kokoro.onnx --voices /path/to/reviewed-voices.bin \
  --rights /path/to/private-voice-review-registry.json \
  --output-root /private/path/creator-preview-outputs
```

Open the printed 127.0.0.1 private URL in a desktop browser; do not share it or expose that port. Enter title, idea and a closing action. Draft, review and edit the actual script. Confirm private synthetic narration review, generate, then play and download. The one-time launch URL is random and required, the listener binds to loopback only, and POST requests require the local Origin. Stop with Ctrl+C. Existing private results remain on the same device with no public URLs or automatic publishing.

## CLI alternative

```bash
python pipeline/creator_preview.py --title 'A small act' \
  --idea 'Every original story begins with a choice.' \
  --action 'Choose one small action today.' --draft-only \
  --output /private/path/draft-001
# Edit script.json, then run a private preview:
python pipeline/creator_preview.py --script /private/path/draft-001/script.json \
  --review-only --model /path/to/reviewed-kokoro.onnx \
  --voices /path/to/reviewed-voices.bin --rights /path/to/private-voice-review-registry.json \
  --output /private/path/preview-001
```

The output directory must be new and outside the repository/public tree. The preview stores caption cards, intermediate clips and narration, editable script, burned-in captions with VTT sidecar, and verified 1280×720 H.264/AAC MP4 plus hash receipt. Preview duration follows the actual audio, with a short transition pause. Review exact audio and typography and confirm publication rights before any separate release.

## Hosted invite gate: not activated

This local UI is **not** remote or multi-user access. Do not reverse-proxy or deploy it as a public route. A hosted invite implementation needs actual per-user authentication/authorization, invitation expiry/revocation and single use; isolated jobs/storage, strict resource and concurrency budgets; moderated text/media inputs; validated MIME/size and user rights; scoped access to output plus retention/delete; no production credentials in the worker; and successful invite rejection, cross-user isolation, revocation, desktop/mobile playback, quota and recovery tests. Roll out only after those checks and owner authorization; do not create or activate payments. Existing family routes remain untouched.
