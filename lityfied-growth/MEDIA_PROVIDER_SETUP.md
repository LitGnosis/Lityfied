# Lityfied independent media adapters

API and media worker must share the same configuration. Automation worker needs the same S3 credentials and optional social settings. Keep existing database, Redis, OpenAI and email settings intact. No secret values belong in Git.

## Defaults
```dotenv
LEGACY_MEDIA_PROVIDERS_ENABLED=false
IMAGE_PROVIDER=openai
AUDIO_PROVIDER=local
NATIVE_AUDIO_ENABLED=true
VIDEO_PROVIDER=http
FILM_ENGINE=custom
FILM_ENABLED=false
FILM_MAX_SECONDS=5
ADOBE_FIREFLY_ENABLED=false
SOCIAL_PUBLISH_ENABLED=false
PAID_CHECKOUT_ENABLED=false
FILM_SALES_ENABLED=false
```

## Storage (private bucket)
```dotenv
S3_ENDPOINT=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
S3_BUCKET=YOUR_BUCKET
S3_ACCESS_KEY_ID=YOUR_KEY
S3_SECRET_ACCESS_KEY=YOUR_SECRET
S3_REGION=auto
S3_ADDRESSING_STYLE=path
```
For AWS S3 omit S3_ENDPOINT and set S3_REGION to the bucket region. S3_ENDPOINT_URL remains a supported legacy alias; remove an obsolete alias if using AWS defaults. Grant only necessary bucket object access. Keep bucket private.

## Media provider gateway
```dotenv
IMAGE_PROVIDER=http
IMAGE_PROVIDER_ENDPOINT=https://YOUR_IMAGE_HOST
IMAGE_PROVIDER_API_KEY=YOUR_TOKEN
AUDIO_PROVIDER=http
AUDIO_PROVIDER_ENDPOINT=https://YOUR_AUDIO_HOST
AUDIO_PROVIDER_API_KEY=YOUR_TOKEN
AUDIO_PROVIDER_VOICE=default
VIDEO_PROVIDER=http
VIDEO_PROVIDER_ENDPOINT=https://YOUR_VIDEO_HOST
VIDEO_PROVIDER_API_KEY=YOUR_TOKEN
VIDEO_PROVIDER_OUTPUT_HOSTS=YOUR_OUTPUT_HOST
VIDEO_ESTIMATED_USD_PER_SECOND=0.05
```
Each endpoint is an operator-controlled HTTPS base URL. Bearer authentication required. The gateway must implement this contract; raw ComfyUI/Kokoro/Wan APIs need a translation wrapper. No automatic fallback.

- POST image /generate: prompt,width,height,format. Return image/jpeg bytes.
- POST image /edit: prompt,image_base64,format. Return image/jpeg bytes.
- POST audio /speech: text,voice,format. Return audio/mpeg MP3.
- POST audio /music: prompt,seconds,instrumental,format. Return audio/mpeg MP3.
- POST video /jobs: image_url,prompt,seconds,reference_image_urls,audio,format. Return {"job_id":"id"}.
- GET video /jobs/{id}: {"status":"queued|running|failed|cancelled|succeeded","output_url":"https://allowed-host/..."} (output_url only for succeeded). Return native audiovisual MP4. No redirects. Output URLs must be approved and reachable without credentials (e.g. signed URLs).
- Local audio is synthetic eSpeak narration and procedural instrumental music, not studio-quality neural audio.
- Existing FFmpeg worker normalizes shots to 720p and assembles in scratch storage, checks audio/video/duration and uploads final MP4. Actual 120-minute generation/4K is not certified. Start at five seconds. Set FILM_ENABLED=true only after endpoint, storage and cost checks. Set FILM_MAX_SECONDS=7200 only after capacity tests; sufficient scratch disk required.

## Optional publishing
```dotenv
SOCIAL_PUBLISH_ENABLED=false
SOCIAL_WEBHOOK_URL=
SOCIAL_WEBHOOK_HOSTS=
SOCIAL_WEBHOOK_SECRET=
SOCIAL_PUBLISH_WORKSPACE_ID=
```
Only the designated workspace sends completion events when enabled, with signed download URLs (15-minute expiry), HMAC SHA256 signature and idempotency key. Receiving webhook must verify signatures, deduplicate and own platform OAuth authorization. No direct platform OAuth adapter or posting is configured. Existing lead and render notifications are not social publishing.

## Safety
No live payment activation. Legacy provider code is retained for historical jobs only and gated off by default. Existing credentials are not deleted. Changing provider endpoints during in-flight jobs is not supported; drain or review those jobs first. Configuration status does not prove provider authentication or generation.

## Custom environment variable aliases and compatibility modes
Use `IMAGE_PROVIDER=custom`, `AUDIO_PROVIDER=self_hosted`, `VIDEO_PROVIDER=custom` or the equivalent `http`. Set CUSTOM_IMAGE_API_URL, CUSTOM_AUDIO_API_URL, CUSTOM_VIDEO_API_URL and CUSTOM_API_KEY. Individual keys override the shared key. Configured base URLs must be HTTPS. The gateway implements the documented binary image/audio and JSON video contracts above.
An explicit IMAGE_PROVIDER_FALLBACK, AUDIO_PROVIDER_FALLBACK, VIDEO_PROVIDER_FALLBACK can select openai_compatible or another supported mode only if the primary configuration is absent. Never replay a failed provider request using a different provider.
OpenAI-compatible gateways use OPENAI_COMPATIBLE_BASE_URL and OPENAI_COMPATIBLE_API_KEY; the existing official key is never forwarded to a different host. Configure model IDs explicitly. Image endpoints must return base64 image output, speech uses /audio/speech, optional video gateway uses multipart /videos, GET /videos/{id}, GET /videos/{id}/content. The compatible service must support these exact routes and sizes. Video clips longer than the target are trimmed. Music with vocals requires a custom audio endpoint; local music is procedural.
S3_PUBLIC_BASE_URL and S3_PUBLIC_MEDIA_ENABLED=true explicitly opt in to public delivery URLs. The application does not modify bucket ACLs. A public bucket exposes objects independently of application controls: only use public mode for content you intentionally make public, or use a private bucket and signed URLs. The running Python backend uses boto3 (AWS SDK for Python); Node SDK v3 would require a different runtime, so it is not installed.
POST /v1/social/publish accepts {"source":"film"|"unified","asset_id":"UUID"} using existing session and origin validation. SOCIAL_PUBLISH_WEBHOOK_URL is the preferred URL alias; SOCIAL_AUTO_ON_COMPLETION defaults false. Native platform OAuth fields are optional metadata only; the receiving integration is responsible for real authorized posting.
## End-to-end diagnostic
Set LIVE_VERIFY_ADMIN_TOKEN to a random secret of at least 32 characters and LIVE_VERIFY_PAID_ENABLED=true only when ready to incur provider usage. POST /api/admin/live-verify with {"request_id":"UUID","generate":true}; poll GET /api/admin/live-verify/{request_id}. The worker actually generates two images, two 5-second video clips and narration; muxes audio and concatenates a ten-second MP4 using FFmpeg; uploads and verifies SHA256 readback of each diagnostic object; deletes test objects. One generation check per 24 hours, no automatic paid retry. Check report.ai_generation.status=pass. A configuration or HTTP health check alone does not prove generation. Re-disable generation verification after testing.
