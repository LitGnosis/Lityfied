# Render every approved shot locally, then assemble the feature

This owner-local tool **animates one already-created still with modest, deterministic camera motion** and joins it to an already-cleared WAV/MP3. It is not text-to-video generation, character animation, lip sync, new native detail, automatic AI voice creation or a public-release tool. No paid API, model download, watermark, cloud rendering or new dependency beyond Python 3.11+ and local FFmpeg/FFprobe (with libx264/AAC and drawtext plus an installed DejaVu Sans font for captions).

Create a private input folder containing your approved PNG/JPG/JPEG/WebP art and WAV/MP3 dialogue. For example:

```sh
python3 render-still-shot.py \
  --input-root "/private/shot-assets" \
  --output-dir "/private/rendered-shots/act-1" \
  --shot-id shot-001 --image "shot-001.webp" --audio "shot-001.wav" \
  --seconds 6 --fps 24 --resolution 1080 --motion push \
  --caption "Most people spend their entire lives reacting to noise they never chose." \
  --review-rights-confirmed
```

Supported fixed shot length: **5–8 seconds** aligned to whole frames at 24, 25 or 30fps. Select 1080 (1920×1080) or 720 (1280×720). The source still is fit/padded without initial enlargement; optional push/pull is a gentle 4.5% digital Ken Burns motion, not new underlying image detail. Use `--motion still` to avoid motion or digital cropping altogether. Source width/height is documented in the receipt. Use `--silent` only when you explicitly want a silent shot; a soundtrack is still produced as exact-length silent AAC.

The selected audio is decoded and measured at 48kHz stereo before writing an output. If dialogue exceeds the planned shot, **rendering fails before any output is created**. No speech is cut, compressed in time or made shorter via `-shortest`. Shorter dialogue is padded with silence to the exact frame clock. No automatic loudness, voice replacement, translation or lip-sync is claimed. Optional captions are literal supplied text (no interpolation), limited to a readable four-line block, and timed to the entire scene, not inferred speech word timings. `--caption-file` accepts a small local UTF-8 .txt instead of the inline text. Review glyph rendering if using languages not supported by your locally installed font.

Each rendered shot creates:
- `shot-001.mp4`: H.264 + AAC stereo, fixed duration, compatible canvas, fast-start.
- `shot-001-receipt.json`: source hashes, source/target dimensions, planned and verified frame count, exact audio sample/padding counts, final hash, and successful full decode status.
- `shot-001.srt`: optional literal scene-duration caption.

Output must be private, owner-only (0700), separate from input, outside repository/public/static paths. Existing files are never overwritten. Locks prevent simultaneous renderer writes to the same shot ID. If a machine crashes and leaves a lock, verify no previous process is active before removing the stale lock; preserve incomplete files and use a new ID or directory. No auto-post, auto-approval or upload path exists.

Once the actual shots exist, the existing `stitch-feature.py` accepts them through the exact planned assembly manifest:

```json
{
  "schema": "lityfied-longform/v1",
  "width": 1920,
  "height": 1080,
  "fps": 24,
  "expected_total_seconds": 12,
  "acts": [{"id": "act-1", "clips": [
    {"file":"act-1/shot-001.mp4","expected_seconds":6},
    {"file":"act-1/shot-002.mp4","expected_seconds":6}
  ]}]
}
```

Use the same owner-cleared source artwork, stock voice receipts and storyboard durations; do not label procedural motion as generated anime or use prior characters as a new character's verified likeness. Complete editorial, caption, audio and rights review before public release.
