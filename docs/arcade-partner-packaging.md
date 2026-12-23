# Adult arcade technical evaluation packages

This is an owner-controlled export and browser QA workflow, not a distributor account,
platform approval, rights grant, paid integration or portal submission. All included
game source files are explicitly allowlisted from the public Lityfied repository.
No family title, credentials, manuscript, private catalog or externally licensed
content is included in the package builder.

## Generate five private candidate archives

From the repository root, with the intended source revision checked out:

```sh
python3 scripts/build-arcade-partner-packages.py --output-dir /tmp/lityfied-game-evaluation
```

To build only one title, add `--game crystal-awakening`; repeat `--game` for a subset.
The builder refuses a directory inside `public/`. The ZIPs include only each game's
HTML, CSS and JS dependencies; a multilingual title includes its three local HTML
pages. The only HTML transforms rewrite package navigation links (not gameplay),
including local Lantern Signal language links and explicit outbound studio links.
Metadata, original source SHA-256 digests, packaged SHA-256 digests, per-file sizes and
archive hashes are recorded. Fixed ZIP entry dates, permissions and ordering produce
the same archive bytes for the same source revision and file contents.

Every package includes `index.html`, `README.txt`, `INTEGRATION.md`, `manifest.json`,
and `SHA256SUMS`. The output folder also contains `bundle-checksums.json`.
Keep packages private until the owner approves the commercial rights, partner
agreement and any required technical or platform review.

## Verify the actual extracted games

Use already-installed Python Playwright and Chromium. No browser download is
performed by the verifier.

```sh
python3 scripts/verify-arcade-partner-packages.py \
  --packages-dir /tmp/lityfied-game-evaluation \
  --engine chromium --executable /path/to/chromium \
  --report /tmp/lityfied-game-evaluation/browser-verification.json
```

For an already-installed Firefox or WebKit, select its engine instead. Only Chromium
was actually run for this release. A narrow viewport and emulated touch are not
physical-device certification. No dedicated controller/gamepad mapping is verified.
The verifier builds a second copy and compares ZIP bytes, validates the manifest and
all source/package digests, checks that no unsafe member path or unexpected asset
appears, serves an extraction under a nested HTTP path, blocks everything outside
that package, and exercises desktop and emulated touch gameplay. It checks real
actions, available saves, language links, responsiveness, errors, unexpected
requests and cookies.

### Verified evaluation scope

- Crystal Awakening: one real hinted swap; remaining moves survive a reload.
- Illusion Breaker: Ascension: story room save, reload/resume, pause. Beta status remains.
- Shadow Runner: start, lane/jump, shield consumption and pause (2.5D path).
- Lantern Signal: package-local EN/ES/PT-BR navigation, actual puzzle solution in each language and next puzzle.
- Seven Gates: Reborn: real movement and pause.

The public partner page may invite a private evaluation-package request. It does not
link to ZIPs, store them in a public directory, grant access to private masters or
represent a commercial agreement as signed. No approval, guaranteed fee, payout,
SDK acceptance, console certification, advertising integration, aggregate analytics
or dedicated controller support should be inferred from technical verification.

Ascension and Seven Gates: Reborn include a shared, explicitly opt-in device-local
play totals helper. It counts actual room/gate starts and successful save operations,
not unique players or aggregate audience metrics. No network requests or identifiers
are involved. Turning totals off deletes the totals only, preserving game progress.
The helper is bundled under a relative path in private exports; it is never loaded
on family titles. Crystal Awakening retains its separate existing local statistics.
