# Permanent audio + caption release gate (Lit Gnosis / Lityfied)
This is a local QA gate, NOT a publishing service or permission to post. Every social video (YouTube, Instagram, TikTok, X, Facebook, Threads, Buffer, website, approved destinations) must carry clear audible spoken narration/dialogue AND readable synchronized captions. Photo-only still image posts are exempt from audio/caption QA, not from content/rights/user approval, destination restrictions or scheduling authorization. Never use prohibited platforms. No paid API, HeyGen, model download or remote transcription.

## Actual enforced checks
- Exact regular local file, container magic vs extension, one real video stream and one audio stream, no ambiguous audio tracks, full FFmpeg decode and actual audio duration coverage.
- Measure integrated LUFS, true peak, decoded PCM downmix RMS activity in 250ms windows; holds <−30 or >−8 LUFS, >−0.5 dBTP, less than 20% active or 0.75s active. Target web delivery around −14 LUFS and <−1dBTP; this gate is audibility, not mastering certification.
- Decode final audio to mono PCM. Local tiny.en Whisper computes actual words/timing, no-speech filtering, confidence and minimum coverage. Tone, noise and music-only cannot pass. Exact four-file model SHA256 allowlist. Mandatory Linux libseccomp kernel guard denies socket/connect/send/recv for process and children and tests AF_INET socket denial. No ONNX VAD dependency, telemetry or model downloads; model-hub offline flags. If unavailable, unsupported language, model differs, or local ASR fails, HOLD; do not replace with online service. A separately reviewed offline multilingual model allowlist is needed for non-English.
- Final timed SRT/VTT required, chronological/non-overlap/within final video; compare decoded words globally (≥0.82 similarity) and cue-window ±0.75s (≥85% match ≥0.62). Independently OCR actual decoded image at 35% and 65% of every cue: ≥85% cues pass both checks, and one sample for every cue. Optional crop restricts OCR to caption box. Sidecar alone and no burned text do not pass for social.
- Receipt records exact video SHA256 and bytes, caption SHA, utility SHA, UTC, platform, decode, audio levels, speech word timing, OCR results and actual decoded frame hashes. Reports may contain private transcript; keep private.
- Video audit exit 3 = MACHINE_PASS_HUMAN_REVIEW_REQUIRED; exit 2 = BLOCKED. Only actual single still photo exemption returns 0 on audit. No uploader may treat code 3 as authorization. Animated GIF/WebP/APNG or video disguised as JPEG will hold.
- authorize accepts only passing receipt for exact same media/captions/platform/current utility plus actual human review bound to file and machine receipt hashes. It reruns the actual guarded media audit before video approval, preventing a hand-written fake machine receipt. It cannot authenticate a human identity from JSON: separately verify actual human review and user authorization. Never self-attest or invent listening approval. Only actual authorized publisher can schedule/send after local QA and independent permission/rights.
- On platform upload independently preview exact rendered media with audio unmuted; verify caption placement and human intelligibility. After publication verify actual platform playback; a mute/recompression failure requires hold/revert where authorized.

## Copy/paste commands
Prerequisites: Linux Python 3, FFmpeg/FFprobe, Tesseract eng, libseccomp.so.2, NumPy, faster-whisper installed locally, pinned owner-controlled local tiny.en model. No automatic installers/network.

    python social_release_gate.py audit --media final.mp4 --captions final.en.vtt --platform instagram --asr-model /path/to/local/tiny.en --report receipts/final-instagram.json

Optional OCR crop x,y,width,height normalized: --crop 0 .65 1 .35. Exit 3 machine QA passed but HOLD; no post. Exit 2: fix and rerun. Human actually plays checked file start-to-finish, checks audio intelligibility and reads captions, verifies authorized rights and previews destination with audio enabled. Human provides attestation using `pipeline/social_review.template.json` (or `review.template.json` in the private bundle) (fields remain false until verified).

    sha256sum final.mp4 receipts/final-instagram.json
    python social_release_gate.py authorize --media final.mp4 --captions final.en.vtt --platform instagram --asr-model /path/to/local/tiny.en --report receipts/final-instagram.json --review genuine-human-review.json

Exit 0 only means local release QA gate. Still verify actual external publishing authorization. Any later encode/caption change/flipped destination/wrong bytes rerun audit and review.

Photo-only still:

    python social_release_gate.py audit --media actual-still.jpg --type photo --platform instagram --report receipts/photo.json
    python social_release_gate.py authorize --media actual-still.jpg --type photo --platform instagram --report receipts/photo.json

Photo exemption grants no rights or permission to publish unauthorized channel/post. For podcast-only MP3 continue existing separate full audio decode/loudness/ASR/transcript QA; this social-video gate deliberately rejects audio-only masquerading as video. Podcast turned into social video must pass gate on final MP4 and captions.

## Actual integration boundary
Existing Lityfied pipeline/export_social_vertical.py makes local 9:16 review clips, checks an audio stream only, permits explicit private silent export and marks captionsIncluded=false/review_required. It is not a direct publishing endpoint. Preserve intentional private silent creator drafts but mark exports ineligible pending gate. Use existing Lityfied Cut for local narration/caption repair. External Buffer/YouTube/Instagram/TikTok/X schedulers are separate and not intercepted by a repo file. Update EVERY scheduled uploader and manual Dot publish workflow to require this authorize command and same-byte receipt before sending; on missing/failed preflight content stays draft. For scheduled releases recheck artifact hash/destination before dispatch; never fall back. Text/photos follow existing approvals. No prices, child routes, deployment, live schedules or posts changed by candidate.

Operator regression: from the repo root run `LG_SOCIAL_ASR_MODEL=/path/to/local/tiny.en python pipeline/test_social_release_gate.py` using the same pinned, local-only dependency set. This creates synthetic diagnostic media in a temporary directory; do not publish fixtures. All non-AI review flags must remain false in synthetic attestations except narrowly scoped regression fixtures that never publish.
