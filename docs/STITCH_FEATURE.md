# Assemble an original long-form feature privately

This is an owner-local **assembly and finishing tool**, not an automatic movie generator. It joins your already-rendered, rights-cleared shot clips in act and shot order. The tool does not create animation, infer dialogue, license content, publish anything, or claim broadcast readiness.

## Requirements
Python 3.11+, FFmpeg/FFprobe with libx264 and AAC, ordinary local storage. No Python packages, new hosting, paid model, credit or external API. Run on your computer, not the production Render web service. Large projects can take substantial local compute and disk space; free software does not guarantee a particular render speed or film quality.

1. Put your actual video shots inside one private input folder, with names matching the storyboard's assembly manifest.
2. Save a JSON manifest like the following. Each listed item is a real clip, not an image, placeholder, URL or prompt. Order is literal and repeats must be listed explicitly. Optional expected_frames on each clip and expected_total_frames at top level must be positive integers and are preferred for fractional-second cuts. Legacy expected_seconds and expected_total_seconds remain supported and must be positive finite JSON numbers aligned to full frames at the selected FPS. If both representations are supplied, they must agree. If the probed normalized frame count differs, the tool rejects the plan before output. No automatic stretching or trimming to a planned duration.

```json
{
  "schema": "lityfied-longform/v1",
  "width": 1920,
  "height": 1080,
  "fps": 24,
  "expected_total_seconds": 18,
  "acts": [
    {
      "id": "act-1",
      "clips": [
        {"file": "act-1/shot-001.mp4", "expected_seconds": 6},
        {"file": "act-1/shot-002.mp4", "expected_seconds": 6}
      ]
    },
    {
      "id": "act-2",
      "clips": [
        {"file": "act-2/shot-003.mov", "expected_seconds": 6}
      ]
    }
  ]
}
```

3. On the owner computer, choose a new private directory **outside your source folder, Git repository, public/static directories and hosted sync/published folders**. It must be owner-only (permissions 0700). Paths are examples; replace them with your local paths.

```sh
python3 stitch-feature.py film-manifest.json \
  --input-root "/private/rendered-shots" \
  --output "/private/film-review" --threads 2
```

For a fast non-rendering inventory, run `python3 stitch-feature.py film-manifest.json --input-root /private/rendered-shots --preflight`. It probes and hashes each unique planned clip, validates exact timing, lists shots with no source audio, and reports a lower bound for normalized PCM storage. No output directory or files are created; this is not a decode, loudness or artistic review. A full assembly then validates every normalized source and output via FFmpeg.

Add `--act-masters` from the start if you also want one verified H.264/AAC review MP4 per act. This uses additional local disk and processing. Do not toggle that option within an existing output folder because it is part of the manifest identity.

## What successfully assembled media contains

- Final `feature-review.mp4`, `feature-receipt.json` with SHA-256, precise frame count, duration, codec, dimensions, and full decode status.
- `manifest-verified.json` binds the exact ordered acts, shot content hashes, settings, tool/FFmpeg version and completed stages.
- `normalized/` private cached H.264/PCM shot masters and receipts. Repeated identical content is normalized once. PCM is used internally to avoid repeated AAC encoder priming at every cut; the final is one continuous AAC stereo track. The final assembly stream-copies video instead of re-encoding hours of already normalized frames.
- Optional independent act review masters and receipts.

Allowed: MP4/MOV/MKV/WebM/M4V local video files; 1–100 acts; up to 6000 clips and four hours total, each source no more than 30 minutes. Accepts 24/25/30 output CFR, even dimensions 64–1920 each, with maximum 1920×1080 pixel count. Video sources are normalized to the selected aspect using fit/pad, color tagged SDR BT.709, and may be resized or frame-rate converted. **Matching source dimensions are preserved; a larger chosen output does not create genuine native detail.** The tool rejects HDR input instead of guessing an HDR-to-SDR transform. Missing audio becomes silence of the precise shot length; existing first selected audio track is resampled to stereo with appropriate padding/trimming.

The user owns artistic quality decisions. Verify cut continuity, soundtrack, voice intelligibility, caption/subtitle timing, rights, final loudness and accessibility separately. No SRT guessing, dubbing, voice cloning, AI motion creation, 4K native generation, or professional mastering guarantee.

## Safe restart and recovery

Rerun the identical command in the same output directory to reuse checksum-verified shot masters, act outputs and final media. Source hashes, ordered act/clip structure and profile must match; a changed source/manifest/tool version requires a new output directory. A changed/corrupt receipt or media blocks reuse rather than overwriting. The script does not overwrite an existing unreceipted master. Keep review files private and backed up.

A normal stop leaves valid completed clips available for restart. A machine crash may leave `.assembly.lock` and hidden partial temporary files. After confirming no assembly process is active, the owner may remove the stale lock and rerun. Never delete a real or unrecognized master merely to restart. If there is an incomplete media/receipt pair, preserve it for review and choose a new private output folder. Outputs are owner-only and never added to Git.

