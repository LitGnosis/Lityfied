# Private feature-length shot intake (offline; generation not included)

This companion uses the existing production pack plan and final stitcher rather than replacing them. Python 3.11+, FFmpeg and ffprobe are needed. Everything stays in an owner-only local directory outside Git, website assets and static hosting. Do not upload queue databases or private manuscripts. The program never calls AI providers, incurs fees, sends assets, or publishes films. A human must independently inspect each actual clip and verify rights, watermark absence, provenance, dialogue, continuity and audio before marking it reviewed. Software checks frame count, native project dimensions, full decoding and SHA256, not legal ownership or aesthetic quality.

## Workflow

Run existing `production-pack.py` to obtain `plan.json` (24 fps). Choose the true footage resolution; this tool refuses mismatched dimensions instead of silently upscaling. From a private working directory:

```sh
python shot-queue.py init /private/film-pack/plan.json /private/my-shot-queue --width 1280 --height 720
python shot-queue.py next /private/my-shot-queue --limit 10
python shot-queue.py import /private/my-shot-queue shot-0001 /private/cleared/shot-0001.mp4 --provenance "Owned production, project receipt 001" --rights-evidence "Private rights register entry 001" --human-reviewed
python shot-queue.py status /private/my-shot-queue
python shot-queue.py assembly /private/my-shot-queue
python stitch-feature.py /private/my-shot-queue/assembly.json --input-root /private/my-shot-queue --output /private/my-feature-review --act-masters
```

Use IDs returned by next, actual private file locations and truthful source/rights evidence. Never paste credentials in these fields. Repeated identical intake is idempotent; changed file/rights/provenance, missing review, duplicate reused shot bytes, malformed timeline, unsafe paths, or modified assets fail closed. No automatic replacement: preserve prior queue and use a revised private queue for changed editorial cuts. Assembly remains blocked until all planned clips are verified and their hashes still match. A queue records at most 6,000 shots / 120 minutes; each clip is at most 60 seconds; next batch capped at 100. Compatibility uses the existing exact frame-validated stitcher. For clips with nonintegral seconds, the queue verifies exact frame counts before assembly; existing stitcher additionally checks native durations. The next batch is local and deliberately lists no private dialogue or prompts.

## Hosted AI assessment (2026-12-23)

- [Hugging Face inference](https://huggingface.co/docs/inference-providers/pricing): usage is credit-based / pay as you go. [ZeroGPU quota rules](https://huggingface.co/docs/hub/spaces-zerogpu) and [API usage details](https://huggingface.co/docs/hub/spaces-api-endpoints): limited quotas, not guaranteed unlimited commercial production capacity. A free personal account in good standing may host up to two ZeroGPU Spaces; user's eligibility/quota/access, model/provider commercial output terms, privacy, watermark, and safe hard-spend ceiling not independently established. No new account or Space created.
- [Wan2.2 official source](https://github.com/Wan-Video/Wan2.2) and [Apache 2.0 license](https://github.com/Wan-Video/Wan2.2/blob/main/LICENSE.txt): open source licensing is promising, not a substitute for clearing model/output assets and host terms. The documented 5B 720p path requires at least 24GB GPU VRAM, with an example 5-second clip taking under nine minutes on a consumer GPU. Existing execution environment has no available Nvidia/dri device and ~2.8GiB available RAM when checked. A 120-minute film in 5-second unique shots is 1,440 shots before retries. No actual footage generated there.
- [fal official pricing](https://fal.ai/pricing): generated video is charged per second/video; playground sample availability is not a hard-budget durable API entitlement. As illustrative concrete rate, [Veo 3 Standard](https://fal.ai/models/fal-ai/veo3.1) is listed at $0.20/second without audio or $0.40/second with audio, and invisibly watermarked. At 7,200 seconds, headline list-price arithmetic is $1,440/$2,880 before rerenders/taxes. No call made.
- [Render compute plans](https://render.com/docs/compute-plans): free instance is 512 MiB / 0.1 CPU, not feature-length GPU rendering. Current studio status explicitly labels hosted production in development. Do not execute video encoders/models on production web service.

No verified authorized, private, commercially compatible, no-watermark hosted provider with hard $0 spend and feature-film capacity found. Keep hosted generation disabled. If such capacity later exists, verify identity/privacy/terms and explicit finite quota first, then make one synthetic inference receipt with real duration, resolution, output watermark review and provider charge verification. Only then wire durable job identifiers, resumable polling, bounded batches, explicit owner approval of each private asset, and hard fail-closed quota gates; never forward private manuscripts unapproved. Existing local assembly, preview, and shot rendering remain viable independent tools but are not automatically generated AI footage.

## Actual QA

`tests/shot-queue-test.py` generated two synthetic 2-second native 160×90 color clips, verified 24fps/frame counts and full decodes, refused missing review and duplicate source bytes, persisted review metadata across calls, reused the exact receipt, refused partial/tampered assembly, invoked the existing stitcher to produce actual 4.000s/96-frame H.264/AAC review, and initialized a 1,440-shot 7,200-second scheduling queue (zero footage generated). These are synthetic implementation tests, not proof of commercial rights, native 720p feature-film quality or hosted AI.
