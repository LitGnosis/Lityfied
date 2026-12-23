# Groq owner-only synthetic capability probe (staged, disabled)

No route, deployment, public UI, database, paid fallback or provider request is included. This is a deliberately isolated Node 22+ server-only module. It is **not** a production integration and does not support caller-supplied prompts or audio. The fixed two-second tone tests transport, not meaningful Whisper accuracy.

Run local fixtures: `node --test groq-adapter.test.cjs`. The last test uses an actual 127.0.0.1 ephemeral HTTP listener and synthetic token; the others use Fetch Response fixtures. None contact Groq.

Gates (leave unset):
- `LITYFIED_GROQ_OWNER_TEST_ONLY`: exact true only in private isolated, single-run owner-authorized process.
- `LITYFIED_GROQ_FREE_ONLY_VERIFIED`: exact true only after independently checking the actual dedicated account remains Free, no payment method/upgraded subscription, current limits and eligible models. This flag is an external verification attestation, NOT automatic account detection. Never enable based on assumptions.
- `LITYFIED_GROQ_TEST_KEY`: securely provision only as a server-side scoped test credential. Never paste into conversation, logs or source.

Fixed HTTPS provider destinations; no redirects. One text and one transcription request maximum per instance, no retries, no fallback, stop after any provider error. This is a process-local bound, not a durable distributed quota; do not mount publicly. Repeated instantiation defeats local limits. Maximum response 64 KiB; output 4096 characters; 256 completion tokens; 2 seconds mono PCM16 synthetic audio; 15-second abort timeout. Provider error strings/causes are never returned. Returned text remains untrusted and is not rendered or logged.

Before an actual owner-only probe: verify actual account free status, secure credential transfer, current model availability and quota, fixed synthetic fixture, provider terms. Confirm data retention/ZDR and owner authorization. Before any real user content: separate authenticated authorization and consent, retention verification and privacy handling, durable budget gates, content/residency policy, rights and provenance review; keep children completely excluded. Never advertise actual inference until provider evidence. An actual speech accuracy test needs a rights-cleared local synthetic spoken fixture and explicit owner authorization to submit it. Do not enable billing or paid fallbacks.

Official references: https://console.groq.com/docs/rate-limits , https://console.groq.com/docs/speech-to-text , https://console.groq.com/docs/your-data , https://console.groq.com/docs/billing-faqs

### Provider console verification (2026-12-23)

A new GroqCloud account was email-verified; the billing page displayed the Free plan ($0), no payment method was enrolled, and Global Zero Data Retention was enabled and confirmed. A synthetic slogan translation completed in the provider playground using `openai/gpt-oss-20b` with outputs in English, Spanish, Portuguese, French, Hindi, and Arabic. This is provider-console evidence, not evidence of a deployed application API request or professionally reviewed translation. The API key and real transcription request remain unverified. The staged adapter stays unmounted. Do not expose public inference or process private/customer content until persistent authorization, quotas, and application integration have been verified.

Second provider-console test: `whisper-large-v3` accepted a 2.179-second fictional, locally synthesized 16 kHz mono WAV and returned the exact seven-word transcript “The blue notebook is on the table.” with a segment timeline. This verifies real provider speech-to-text on one synthetic English recording, not a word-level alignment benchmark. Application API credential and hosted authorization gates are still unverified.
