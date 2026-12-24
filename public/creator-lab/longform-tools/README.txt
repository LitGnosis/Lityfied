# Lityfied local storyboard & editorial handoff
Free local workflow; no account, model, download of weights, cloud job, inference or service fee. Requires Python 3.10+ and an existing local Blender 4.3+ install. Obtain Blender separately from https://www.blender.org/download/ if needed. FFmpeg is optional for QA. Use only artwork, audio and text you own or have cleared for the specific use.

## Workflow
1. Put the two scripts `production-pack.py`, `storyboard-blender.py` in a new local folder. Copy the screenplay manifest exported by Creator Lab next to them. Use an unused output folder. Never open or run Python files from untrusted projects.
2. Choose a style flag: `2d_cartoon`, `anime`, `3d_cinematic`, `photorealistic` (also `3d-cartoon`, `motion-comic`, `documentary`). Example:
   ```sh
   python3 production-pack.py screenplay.json my-pack --style motion-comic
   blender -b --factory-startup --python-exit-code 1 --python storyboard-blender.py -- my-pack my-storyboard.blend --lang en
   ```
   Choose all outputs outside repository/public/static directories with no symlink output paths. The project uses native 1920×1080 canvas and exact 24 fps timeline, one marker per shot. With no supplied artwork it has visibly labeled editorial proxy cards. It never invents a rendered character or film.
3. To check timing with a small rendered preview, run the second command with a different unused output name and `--preview`. Blender renders only the first 15 seconds of a 640×360 H264 editorial preview with selected supplied audio if present. Default saves an editable .blend and does not render video. Add `--sample` for a first-frame PNG. Long jobs can require substantial RAM, disk and processing time. Use short acts to preview; keep all assets near the pack and preserve originals.
4. Open the saved project in Blender, use the Video Sequencer, adjust each hold/cut and replace proxy cards with your own approved images. Finish motion in an artist-directed scene or manually imported footage; don't market these still holds as AI animation. Save to a NEW filename.

## Supported inputs
- Creator Lab screenplay manifest v2: maps the published scene shotSlots onto 24fps frames; headings label proxy cards. Scene text is not automatically partitioned into spoken lines. No translation or guessed asset paths. Shot timings must sum to target.
- Generic editorial shot manifest: see `fixture.json`. Each shot has a unique ASCII `id`, integer zero-based inclusive `start_frame` and exclusive `end_frame`, optional `action`, `camera`, `dialogue` or `captions`, optional relative `image` (PNG/JPEG). Shots must cover one continuous timeline from frame zero; no unsupported URLs or path traversal. Keep captions within their designated shot. `captions` maps en/es/pt/fr/hi/ar to a string (whole shot) or array of `{"start_frame":0,"end_frame":24,"text":"..."}` objects.
- Legacy timing-only manifest `{"duration":5,"timing":[{"start":0.5,"end":3,"text":"..."}]}`: rounds to nearest 24fps frame and makes cue-aligned proxy cards; source shot cuts are unknowable and NOT reconstructed.
- Optional top-level `audio`: language to relative PCM WAV file. File must contain full episode timeline with silence at breaks and match exact duration within one frame; supported mono/stereo 24/44.1/48kHz. Audio and artwork are copied into new pack assets; no secrets or network paths.

## 4 production choices
- **3D cartoon:** select 3d-cartoon, provide original character sheets and poses rendered from a locally rigged scene; replace holds with approved footage. Maintain model sheets, turnarounds, topology, camera continuity and dialogue lip sync.
- **Anime:** select anime, use layered original artwork, line cleanup/cel shading, approved key poses and in-between frames. Existing repo `pipeline/blender_arcane_shader.py` is optional for local editable meshes in Blender 4.2+ (EEVEE Next); apply only to a saved scene copy, not to these still-image strips. It creates painterly material/rim styling, not animated footage.
- **Motion comic:** select motion-comic; use owned panels, deliberate hold/camera moves and separate VO. Avoid stretching still cards into claims of full animation.
- **Documentary:** select documentary; provide rights-cleared stills, typography, sources, archival footage licenses and approved narration. Replace with actual footage in edit.

These flags alter proxy card art direction only. They do not generate new images or select AI models.

## Six languages, separate masters
EN / ES / PT / FR / HI / AR. Translate independently and have fluent reviewers approve text, names, pronunciation and Arabic RTL. Align each localized reading to locked picture, using approved voices with rights; record or create audio locally and conform to full duration. Supply each language WAV separately; use --lang en, --lang es, etc. to save six independently named Blender files. Never mix all dubs into one audio track. Existing offline neural audio tools may support English, but do not claim Hindi/Arabic voice synthesis, translated speech or any model availability not verified.

The converter creates a UTF-8 SRT only where cues are supplied. Missing language data is explicitly null in language-status.json; no fake empty dubs or subtitles. Native caption alignment/RTL in each player's rendering must be separately inspected; captions remain external rather than burned into the editorial picture. Keep each original localized WAV and SRT. For delivery, import these into your editor/player as selectable tracks or use the existing finishing/stitcher workflow.

## Outputs / QA
`plan.json` normalized shot instructions; `timeline.csv` human-readable cut list (24fps non-drop; in inclusive, out exclusive; not CMX/importable EDL); `language-status.json`; supplied-language `captions-XX.srt`; copied local assets. No untrusted files executed by converter.

QA before release: confirm every shot/caption, exact duration, real audio, no black gaps, no clipping or unlicensed material; decode output and verify stream counts. Test native player on mobile and desktop. Inspect actual art, listen to every language, and review rights. This is an editorial tool, not a broadcast-quality, neural animation, distribution or commercial rights guarantee.

### Assembly handoff
V2 screenplay manifests carry unique exact ordered shotIds for each act. The converter validates they equal the scene shot order with no duplication. When explicit acts are supplied it writes assembly-template.json in the companion stitch-feature.py schema and expected-assembly-clips.csv with **NOT RENDERED** and exact shot durations. The relative names are reserved planned paths, not existing files. Render approved clips into those paths under your own private clips directory; confirm clip duration against CSV and then run the separately supplied stitcher: `python3 stitch-feature.py assembly-template.json --input-root /private/clips --output /private/review`. Optional shot camera, character IDs, dialogue text, emotion, effects and style remain planning metadata, not generated assets, timed captions or translated audio.

Every template now includes exact integer expected_frames and expected_total_frames at 24 fps, including fractional-second cuts. Exact whole-second timings also include expected_seconds and expected_total_seconds; the stitcher rejects inconsistent values. The converter exports planned-cut-001.edl (CMX-style cut-only editorial handoff; 24 fps non-drop, source timecode zero and record timecode 01:00:00:00). Match each path to the real rendered clip manually in your editor; the EDL is a planned video cut list, not an audio mix or a rendered production. Native editor import has not been tested. These values are planned durations, not performance results or evidence of completed material.


---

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


---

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

