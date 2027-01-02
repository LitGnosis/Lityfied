# Private native TV preparation — no publication

This is an operator-only gate and source scaffold. It is **not a published Roku or Fire TV app**, signed app, carriage agreement, or licensed native catalog. No public API, schedule, site navigation, media, database, cloud bucket, billing or authentication changes. The six existing virtual channels and 55 embedded Originals stay unchanged. Existing title screens and source-hosted media remain web-only unless the rightsholder expressly approves device testing/distribution. Wisdom Cinema stays web-only on Lityfied.

## Why this exists

The existing public discovery feed is useful in the browser, but every program in that feed is a third-party factual interview or scientific visualization explicitly unapproved for native carriage. Existing local first-party previews are short (e.g., The Borrowed Door is 34 seconds and 540p), not the required long-form HD native delivery package. Never copy the public web-discovery feed, YouTube links, Drive previews, publisher-sourced content or short promotional reels into the native app.

The current repository already has two local transcoders. Reuse the **MPEG-TS** one, following manual master and rights review. Its silent audio fallback is insufficient for this gate's human review: the owner must hear actual program audio, inspect captions against dialogue and picture, and review rights. A present AAC track is not proof that it is audible or cleared.

## Operator workflow (only approved local files)

1. Place a locally supplied, rights-cleared, genuinely HD landscape master in a fresh operator-controlled directory **outside the repository**. Review the actual title, exact version, ownership, script/footage/audio/music/artwork/caption/voice and likeness clearances, applicable territory, native private test authorization, captions, sound, and audience. No legal determination is made by code. Do not commit contracts, signatures, approval records, credentials or masters to Git.
2. Run existing `bash pipeline/transcode-hls.sh PRIVATE_MASTER.mp4 NEW_PRIVATE_BUNDLE`. Copy the exact approved master as `master-source.mp4` and companion English SRT as `captions-en.srt` within that private bundle. Two or more distinct H.264/AAC stereo MPEG-TS rungs with at least one 1280×720 or better rung; no upscaling, no 3rd-party/external playlist links or keys. The native gate requires 600–14,400 seconds; short promos cannot masquerade as full programs. Portrait and other formats can stay on their existing web routes.
3. Run `node ops/native-tv/prepare.mjs inspect PRIVATE_BUNDLE` to parse the playlists, reject symlinks/path traversal, SHA-256 every exact package asset and source, inspect A/V codec/dimensions/runtime, fully decode master and every rendition locally with FFmpeg error-exit, and validate SRT timing. No upload or network traffic. This does not establish rights, actual audibility, caption meaning, artwork clearance or device compatibility. Long titles can take substantial local CPU time; only run when the owner-designated no-cost environment has capacity.
4. Record the title-specific owner decision and exact three output fields (`sourceSha256`, `packageSha256`, `durationSeconds`) in an external private JSON approval file. Use the shape below, but **do not set rights or approval fields without human review and real evidence**. Baseline gate is deliberately US adult private testing only, and the approval window cannot exceed 30 days. A private sideload uses the device clock to require time remaining through the end of the title. This is a QA precaution, not DRM or a substitute for the operator-controlled host's access, geographic and expiration restrictions.
5. `node ops/native-tv/prepare.mjs audit PRIVATE_APPROVAL.json PRIVATE_BUNDLE` re-inspects local bytes and requires exact matching, unexpired private native device-test approval. The output is purely technical.
6. Only after the owner/provider approves a safe existing host and bounded delivery budget, serve the exact prepared HLS files and SRT at the title-specific first-party URL `https://lityfied.com/universe/hls/native-private/<approved-id>/`; there is intentionally **no automatic upload or server route** in this change. Do not use the shared Render/Railway/Neon resources for bulk video delivery without separately verified spending and access controls. A 10-minute 2 Mbps rung is roughly 150 MB for one complete viewing of ten minutes; uncontrolled streaming will consume bandwidth. Production hosting remains unresolved.
7. For an already approved, actually reachable, exact HTTPS delivery, run `node ops/native-tv/prepare.mjs prepare-private-roku PRIVATE_APPROVAL.json PRIVATE_BUNDLE NEW_PRIVATE_DIRECTORY --verify-live`. This repeats local inspection, verifies remote metadata files exactly and samples first 1 KiB of first and last segments of each rendition via strict HTTP 206 requests, no redirects, no auth headers, fixed first-party URLs only; max 21 requests, 4 MB total, bounded deadlines. This is a delivery **spot-check**, not whole-remote-stream byte proof. Only after passing does it copy the private Roku scaffold and write its single-title catalog. ZIP the generated directory contents using the official Roku developer-mode procedure; store privately. No app is signed, published, submitted or automatically sideloaded. No native app code fetches a public catalog; the private app only plays the exact authorized prepared title after explicit remote OK. The source is uncompiled on actual Roku hardware and must be tested there.
8. Verify exact title playback start, pause/resume, seek, focus/back, errors, audio/CC, full playback, low-bandwidth behavior and global captions on supported devices. For >15-minute content, prepare and verify required trick-play imagery. Complete device QA, app store artwork, privacy, region/access controls, consent, rights, store certification and any monetization contracts separately before a public native release. Never label private QA as certification or carriage.

### Private approval shape (illustrative, **not** an approval)

```json
{
  "id": "approved-title-id",
  "title": "Exact reviewed title",
  "sourceSha256": "<64-character exact source SHA-256>",
  "packageSha256": "<64-character exact package SHA-256>",
  "durationSeconds": 0,
  "language": "en",
  "rights": {
    "script": false, "footage": false, "audio": false, "music": false,
    "artwork": false, "captions": false, "voiceAndLikeness": false, "nativeDeviceTest": false
  },
  "approval": {
    "scope": "private-device-test-only",
    "decisionRef": "<real private decision reference only>",
    "reviewedDate": "YYYY-MM-DD",
    "expiresDate": "YYYY-MM-DD",
    "territory": "US",
    "audience": "adult"
  },
  "captionPath": "captions-en.srt"
}
```

## Amazon Fire TV and Roku limits

- [Roku playback](https://developer.roku.com/dev/docs/playing-videos), [streaming specifications](https://developer.roku.com/dev/docs/media), [certification](https://developer.roku.com/dev/docs/certification), [closed captions](https://developer.roku.com/dev/docs/closed-caption), [trick mode](https://developer.roku.com/dev/docs/trick-mode), [publishing guide](https://developer.roku.com/dev/docs/channel-publishing-guide). This private test scaffold uses SceneGraph's Video node and packaged title metadata; no direct developer console submission.
- Amazon's official [web app update guidance](https://developer.amazon.com/docs/fire-os/update-apps-in-developer-console) states that the old web-based app submission/Creator Service was discontinued. Do not claim that a hosted URL alone makes a new Fire TV Appstore listing. Existing [TV browser mode](https://lityfied.com/watch/tv) is available for compatible web browsers. A new Fire TV app requires the currently supported Android/native build route, rights-cleared playable media, [remote controller](https://developer.amazon.com/docs/fire-tv/supporting-controllers-in-web-apps) and [media lifecycle](https://developer.amazon.com/docs/fire-tv/getting-started-with-web-apps) behaviors, signed build, storefront artwork, owner enrollment and physical-device certification. No Fire TV Android binary or submission is included. The strict media gate can later supply an approved native Android playback catalog; do not reuse the web discovery feed.
- No costs, new accounts, credentials, rights acquisition, uploads or app-store publication occur in this PR.

## Tests

`node --test tests/native-tv.test.mjs` runs offline validation, mock-only delivery and real local synthetic-media decode smoke where FFmpeg is available. Fixtures are not title inventory, and never run network code or produce an app-store package.
