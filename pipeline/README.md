# Lityfied Studio | Offline media finishing

No paid API, subscription, GPU, automatic uploads, or new hosting. FFmpeg/FFprobe, Bash, Python 3.11+, Pillow, and NumPy are needed. If they are missing, install FFmpeg by your OS package manager and, inside a local Python virtual environment, install Pillow and NumPy. Optional OpenCV adds true bilateral smoothing; without it the Pillow fallback uses an edge-aware selective median pass. This is a local finishing filter, not AI redescribing or animating frames.

```sh
./pipeline/stylize_free.sh
./pipeline/stylize_free.sh --style ink --fps 15 --hls
./pipeline/stylize_free.sh raw_media/input.mov --pillow --max-size 960
```

Accepted input: SDR MP4/MOV with standard square pixels (first video and first audio track), PNG and static WebP. Output: metadata-stripped WebP (preserves alpha) or progressive H.264/AAC MP4, with optional frame-rate-matched adaptive fMP4 HLS. Source cadence is retained by default (video goes CFR at source average rate). Twelve or fifteen fps approximates stepped staging, not new animation. Native frame interpolation, subtitle delivery, HDR mastering, multi-track audio, and color-accurate film grading are outside this tool; preserve original caption files and masters. Video is checked for decode errors, not automatically judged as launch-ready.

Drop files into ignored raw_media. Output folders in ignored stylized_review include a review-only checksum receipt. Converting again with the same content and options reuses the verified result. No private raw files, review exports, or model weights belong in Git or public storage. To stage one reviewed adult derivative **after** rights and quality clearance:

```sh
./pipeline/stylize_free.sh --approve programming-teaser stylized_review/example-id/asset.mp4 "Reviewed exact master; rights and QA record LG-001"
```

Supported keys: programming-teaser (MP4), universe-arcade and cosmic-codex (WebP). This copies only the approved file to a content-versioned site path and updates the local manifest atomically. Existing public assets remain as fallback. HLS packages are review-only; deploy a cleared adaptive publish package through the existing media workflow. Never approve a Lil Lit or unapproved voice/IP derivative under an adult key. Inspect the resulting repository diff and deploy only the reviewed change through the usual release process.
