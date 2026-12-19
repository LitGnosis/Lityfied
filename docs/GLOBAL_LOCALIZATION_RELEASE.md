# Global launch verification

The ten public-language pages have distinct destinations. Existing Codex introductions remain separate from the localized front door. Do not add hreflang links to a page that does not have a localized counterpart, and do not treat hreflang as an indexing or ranking guarantee. Existing English `/books`, `/guild`, and `/invest` remain canonical; `/investors` redirects to the corporate development page, not a securities offer.

## Repository preview

```sh
npm ci
npm run build -- --webpack
npm run start -- --hostname 127.0.0.1 --port 4883
# In another shell; playwright and Chromium are needed only for this QA check.
PLAYWRIGHT_MODULE=playwright CHROMIUM_PATH=/usr/bin/chromium node scripts/global-localization-smoke.cjs
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s pipeline -p 'test_global_localize.py'
```

See [the localization pipeline](../pipeline/GLOBAL_LOCALIZATION.md) for caption, metadata, and optional dub commands and manual publication gates. See [the social kit](../marketing/GLOBAL_SOCIAL_KIT.md) and [the outreach playbook](../marketing/INTERNATIONAL_OUTREACH_PLAYBOOK.md) for localized copy that can be reviewed before publishing.

## Edge and deployment

- The current Next.js service remains the canonical site. Do not point the site at a static Pages export or change DNS to apply a header.
- The optional `public/_headers` profile applies only if copied to the **actual static build output** consumed by an authorized Cloudflare Pages project. The existing `wrangler.toml` points to a staging directory for media assets; this change does not activate that project or change production edge rules.
- Use `/media/fingerprinted/` only for public, content-addressed files with unique names. Never overwrite those assets. Under Pages, ordinary media stays revalidatable; the Next.js rule only marks fingerprinted files immutable. Keep application, owner, private, checkout and editor routes out of edge caches.
- Check actual headers at the chosen origin and edge before claiming caching; a cache hint does not establish a worldwide latency or a cache hit.
- Keep the affiliate program separate from existing Guild contribution economics. Never publish a purported percentage, relationship, audio listing, account, or pay-out until the provider/account and terms are verified.
- Nothing in this branch posts, creates external accounts, submits festival entries, or sends outreach.

Arabic, German, Korean and Indonesian are included alongside English, Spanish, Brazilian Portuguese, French, Hindi and Japanese. Arabic adult pages set right-to-left direction; neither family entry point loads this preference script. See the social export and voice-license notes in the pipeline guide.
