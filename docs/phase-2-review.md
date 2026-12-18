# Lityfied Studio · Phase 2 review
**Owner:** Joey Sosa (@JoeyGotMeLit) · Lit Gnosis LLC

## Wireframe
```
Logo | Watch & Play | Read & Shop | Create & Guild | Studio & Licensing | Passport
Hero: Start Watching / Play Arcade               | Featured trailer artwork
Explore: [Watch & Play] [Read & Shop] [Create & Guild] [Studio & Licensing]
          desktop: 4 cards; tablet: 2 + 2; phone: stacked, same reading order
Adult resources: [Awaken · Protect · Evolve]     | [email + explicit, unchecked 18+ opt-in]
Canon: Encyclopedia / Codex / First Signal      | Studio ident (no autoplay; captions)
Architect Passport: local XP, unlock, reset      | unchanged ownership of browser data
Separate family entrance: [Visit Lil Lit]        | one-way from homepage
Utility footer + expandable directory
```

The four paths link to existing properties, not replicas. The hero retains first-party motion content without autoplay. The trailer card opens the trailer's actual section rather than a redirect that can drop its fragment. The on-page Passport keeps all legacy valid visit tokens, including the retired duplicate 3D entry, and uses the same storage key. Also corrects the broken quiz back link. The existing publisher/educator Lil Lit page is unchanged.

## Adult kit
The default state collects nothing. When explicitly enabled, the form requires an affirmative, versioned adult opt-in alongside the email address; no birthday, names, cookies or browser-stored addresses. Recording a valid consent unlocks two printable resources in the current browser. Those pages do not transmit the entered exercise answers. No email dispatcher, marketing automation, account, Stripe or analytics integration is included, and the UI does not promise email delivery. The files need no paywall and may be shared as free resources.

The database starts with the isolated `lityfied_resources` schema and a narrowly scoped function. The endpoint uses a dedicated role (schema USAGE and function EXECUTE only), one approved database URL supplied through deployment secrets, and a disabled-by-default flag. Consent timestamp/version are stored; duplicates return the same receipt without clearing suppression. Postgres serializes intake and limits new records to 60 per rolling hour. This is a basic ceiling, not a complete bot-management system.

**Before any real opt-ins:** approve a sandbox test first, then a separate live rollout; verify the current site privacy text and versioned consent notice with Joey, designate authorized access and a retention/deletion plan, and verify the production database owner, egress and suppression process. Leave `ENABLE_LITYFIED_RESOURCE_SIGNUP` off until then. Any future sending needs verified-address confirmation, opt-out processing, current consent/region rules, and separate approved content; this PR sends nothing. Do not put credentials into GitHub, logs, or chat. Before any new language or change to the statement, update the form and record schema version together.

## Family route
`/lil-lit-family.html` contains no forms, account links, trackers, ads, analytics, payments, external resources or links to adult content. It links to the first-party standalone Glowville game and provides a read-aloud and offline activity on the page. No changes to global infrastructure. This is privacy-by-design separation, not a certification. Review any future hosted game or embed separately for data collection.

## Review boundaries
Phase 2 only: draft PR, no merge, no Render preview service creation, no deployment, no secrets set, no production forms or database writes, and no notifications or promotional messages sent. Phase 3 requires new approval.
