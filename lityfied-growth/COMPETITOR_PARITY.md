# Lityfied Cinema — feature-film parity upgrade

This additive package supersedes Cinema 699. It retains all prior infrastructure and $699 SKU, and adds a scene-aware preproduction API, persistent story bible and optional reference-to-video generation. It is **not** a verified production release; it does not change the existing GitHub repo, Render services or Stripe account.

## Install / upgrade

From the root of a clean checkout of `LitGnosis/Lityfied`, use an isolated worktree based on the existing Creator Lab recovery branch. Do not overwrite an already modified growth module. For a fresh checkout:

```bash
set -euo pipefail
git fetch origin --prune
git worktree add -b feature/lityfied-cinema-parity ../lityfied-parity origin/recovery/creator-lab-render-20261205
cd ../lityfied-parity
test ! -e lityfied-growth
unzip "$HOME/Downloads/Lityfied_Cinema_Parity.zip" -d .
cd lityfied-growth
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt pytest PyYAML
python tools/verify_config.py
python -m pytest -q
cd ..
git add -- lityfied-growth
git diff --cached --check
git commit -m 'Add feature-film continuity and reference-aware cinema pipeline'
git push -u origin feature/lityfied-cinema-parity
```

Review a PR against `recovery/creator-lab-render-20261205`. Do not merge blindly or disable existing safety gates. Deploy as an isolated Growth Blueprint with `lityfied-growth/render.live.yaml` only when accounts and production costs are approved. Migrations 001–006 run through `python -m app.cli migrate`. Existing in-flight films retain their original scene metadata (empty for older jobs); do not change their plan or credits mid-render. The reference flag is global; enable only when there are no in-flight films and approved for the intended release. Do not replace an existing secret or database. See `CINEMA_699.md`, `.env.example` and `DEPLOY_STEP1.md` for the earlier setup. The main frontend and customer auth still need integration.

## New code

- `app/continuity.py`: scene headings, cast and location models, duration allocation, deterministic reference selection, context construction.
- `sql/006_story_bible.sql`: persists per-film Story Bible and per-shot scene metadata.
- `app/films.py`: validates and saves the complete preflight plan in the same transaction as credit reservation, with duplicate request checks.
- `app/main.py`: authenticated `POST /v1/films/preflight` and `GET /v1/films/{fid}/storyboard`; migration readiness check; larger declared body limit for screenplay submissions (configure reverse proxy body limits, including chunked bodies).
- `app/film_providers.py`: contextual planning and HeyGen reference-to-video adapter; validates the exact endpoint rate before paid submission in the consumer.
- `app/media_worker.py`: retrieves up to three reusable prior frames for same scene, shared cast or recurring location; only signs its own private storage keys; preserves paid-call checkpoints.
- `app/cinema_economics.py`: checks reference endpoint price before selling when enabled.
- `render.yaml`, `render.live.yaml`, `.env.example`: `FILM_REFERENCE_VIDEO_ENABLED=false` by default. Turn on only after a short live comparison and rate verification. Set FILM_ENGINE=heygen; current baseline 768p source, normalized 720p MP4. The $200 estimate is not a hard cap on external invoices. Reference input charges, retakes, storage and audio variations may alter costs. The package will stop for review instead of switching to a higher-cost model automatically.

## Preproduction request

Use a private owner QA workspace bearer key from the CLI (never put it in client-side JavaScript). Both preflight and render accept the same body. Preflight is deterministic, uses no paid AI generation and does not reserve credits. It returns an estimated price, not a guaranteed available quote. It can preview projects longer than the current release cap; render submission enforces the cap. Use verified identity bridge for customer access only after existing login is integrated.

```bash
read -r -p 'Growth API HTTPS origin: ' PUBLIC_BASE_URL
read -rs -p 'QA bearer key: ' WORKSPACE_KEY; echo
python - <<'PY' > /tmp/lityfied-preflight.json
import json,uuid
print(json.dumps({'request_id':str(uuid.uuid4()),'title':'The Return','script':'INT. LAB - NIGHT\nMAYA\nThe device works.\nEXT. BRIDGE - DAY\nMAYA crosses the bridge.','style':'cinematic sci-fi, cool blue lighting','seconds':30,'max_credits':6,'story_bible':{'characters':[{'name':'MAYA','appearance':'Short black hair, dark eyes','wardrobe':'Blue coat','voice':'Calm and clear'}],'locations':[{'name':'LAB','description':'White walls, blue equipment'},{'name':'BRIDGE','description':'Red steel bridge over water'}],'story_arc':'Maya discovers a device and leaves the lab.','visual_rules':'Keep the blue coat and hair consistent.'}}))
PY
curl -fsS -X POST "$PUBLIC_BASE_URL/v1/films/preflight" -H "Authorization: Bearer $WORKSPACE_KEY" -H 'Content-Type: application/json' --data-binary @/tmp/lityfied-preflight.json | python -m json.tool
```

Only after explicitly approving the generation budget, with credits and provider credentials configured, submit that same JSON to `/v1/films` (this reserves credits and can incur provider costs). Storyboards can be read through `/v1/films/{fid}/storyboard` using the same authenticated workspace. Story Bible is set at submission; editing UI and independent draft persistence are not included. The heuristic assigns clips to screenplay headings and preserves text whitespace within chunks; it is not a full screenplay editor and may divide a long dialogue line. Cast selection uses names appearing in scene text, not visual identity recognition. Scene anchors are generated images, not dedicated character portrait embeddings or 3D geometry. The optional reference adapter is documented at https://fal.ai/models/heygen/heygen-video/reference-to-video/api and still needs live verification of pricing, sound, quality, and image count limits.

## Competitor feature acceptance matrix

| Capability | Current package | Remaining acceptance gate |
|---|---|---|
| 120-minute timeline | 480 × 15s scheduling supported and locally tested | actual 120-minute completed movie, costs and audio verified |
| Screenplay structure | deterministic heading parsing and scene allocation | Fountain/PDF/FDX import, semantic shot planning, exact dialogue alignment |
| Characters, sets, costumes | persistent text Bible and optional prior-frame reference adapter | standalone cast vault, multiple approved reference views, face/wardrobe consistency across shots |
| AI director | contextual per-shot prompts | conversation-driven revision agent and approval steps |
| Cinematic models | HeyGen default, LongCat/Runway existing alternatives | approved additional Kling, Seedance, Veo, LTX and other adapters with model-specific quotes |
| Sound | native HeyGen audio; ElevenLabs narration for other engines | dialogue fidelity, lip sync, voice locks, stems, sound effects, licensed soundtrack and mix |
| Timeline and retakes | storyboard read API and final FFmpeg assembly | editable multitrack UI, single-shot retakes, versioning and cross-shot continuity checks |
| Worker scaling | persistent Postgres queue, Redis wakeups, per-film advisory lock | parallel independent shots, fair global budgets, load tests, provider reconciliation |
| Professional camera | prompt-based camera description | lens controls, blocking, true 3D scene geometry and keyframes |
| Mastering | 720p output and native audio stream checks | 1080p/4K tiers with clear native vs upscale labeling, color and loudness mastering, subtitles |
| Distribution | private MP4 download and completion email | export EDL/FCPXML, trailers, poster, marketing agent, publication with user approval |
| Business suite | earlier lead capture, CRM and campaign modules | authenticated UI, deployed and tested autonomous actions, external connectors, analytics |

Public feature-length sales remain disabled by default. Run a 30-second dialogue comparison, then 3-, 10-, 30-, 60- and 120-minute films; evaluate visual and audio continuity, exact dialogue, failure recovery and actual provider invoices. Only then enable the full-length commercial release. Do not advertise this code as being equivalent to a competitor's proprietary implementation or as a fully deployed service.

## Public competitor documentation

- ACT 3 AI: https://act3ai.com/movies
- Cinegenta: https://cinegenta.com/feature-length-ai-film-generator
- Filmaris: https://filmaris.com/ and https://filmaris.com/features
- M Studio: https://mstudio.ai/features/script
- Creatorwood: https://www.creatorwood.tv/creators
- SuperCool: https://movies.supercool.com/ and https://help.famouslabs.com/en/articles/14493539-how-to-use-the-advanced-movie-maker-on-supercool
- Runway: https://help.runwayml.com/hc/en-us/articles/51601639579667-Creating-with-Runway-Agent
- LTX: https://help.ltx.io/hc/en-us/p/ltx-studio
- Higgsfield: https://higgsfield.ai/creator-hub/help-center/tools/how-do-i-use-cinema-studio

## Local validation performed

Python AST and both YAML configuration checks passed. Five local pytest tests passed (three continuity tests, two FFmpeg tests). PostgreSQL/Stripe dependencies and live services were not available in this runtime. Provider HTTP contract tests are included; real provider calls, actual character matching, and production deployment remain unverified.

Two reference adapter HTTP contract tests also passed with the database-dependent core module stubbed and all HTTP calls mocked.
