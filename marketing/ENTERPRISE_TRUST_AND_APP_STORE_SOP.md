# Enterprise trust and mobile release SOP

## What this release prepares

- Use the installable **Illumination quiz and 30-Day Tracker**, at [Lityfied](https://lityfied.com/illumination/index.html) and [Lit Gnosis](https://litgnosis.com/illumination/index.html), as the $0 mobile option. The web manifest is at **`/illumination/manifest.webmanifest`**, not the web root; the service worker may control only that scope. The separate Creator Lab PWA is not the store artifact.
- The Capacitor package is an **adult-only offline pilot**. It bundles the existing quiz and a device-local tracker, not the web server, family pages, studio editor, commerce integrations, or the adult Passport script. It uses bundle ID `com.litgnosis.lityfied`, name `Lit Gnosis & Lityfied`, and the `dist` export. Keep this bundle ID stable after enrollment; don't assume ownership or reserve it from a command.
- Never set Capacitor `server.url` to either live website: the approval scope and family/privacy guarantees would change materially. Do not package `.next`, `public`, or static files not on the review allowlist.

## Capacitor: three commands to stage and generate

Use an isolated checkout, the repository's Node 24 runtime, and the [Capacitor 8 environment prerequisites](https://capacitorjs.com/docs/v8/getting-started/environment-setup). On the first run:

```bash
npm install --save-exact @capacitor/core@8 @capacitor/android@8 @capacitor/ios@8 @capacitor/splash-screen@8 @capacitor/status-bar@8 && npm install --save-dev --save-exact @capacitor/cli@8
node scripts/build-mobile-web.mjs
npx cap add android && npx cap add ios && npx cap sync
```

On Linux/Windows, use `npx cap add android && npx cap sync android` for command 3. Run iOS creation and sync on macOS with Xcode. To refresh an existing native project, replace the last line with `npx cap sync` or its platform-specific form. Review and retain the resolved native dependency lockfile in the native-release branch when adopting that branch; don't copy native dependencies or generated builds back into web deployment. See [add Capacitor to an existing app](https://capacitorjs.com/docs/v8/getting-started).

Before release, replace default launcher art with the existing brand artwork at native required sizes and set the obsidian launch background in the native launch screens. Follow [Capacitor icon and splash guidance](https://capacitorjs.com/docs/v8/guides/splash-screens-and-icons). It needs a source icon at least 1024×1024 and splash artwork at least 2732×2732 for its asset generator; the 192/512 PWA icons are not approval proofs. The config requests obsidian splash and gold status bar with dark text/icons where supported. The newer Android edge-to-edge system ignores the legacy status-bar background; verify the safe-area header instead ([Capacitor Status Bar](https://capacitorjs.com/docs/v8/apis/status-bar)). Review iOS safe areas, launch storyboard, and system-bar contrast on hardware. Use `npx cap open android` or `npx cap open ios` and run unsigned development builds before creating a signed AAB/App Store archive.

### PWABuilder alternative (three steps)

1. Open [PWABuilder](https://www.pwabuilder.com/) and analyze the exact HTTPS path `https://lityfied.com/illumination/index.html` (the alternate brand's PWA lives on its own origin). Confirm the reported manifest, start URL, icons, offline behavior, and scope.
2. Use **Package for Stores** to review the [Android packaging route](https://github.com/pwa-builder/PWABuilder/blob/main/docs/builder/android.md) or the [iOS project route](https://github.com/pwa-builder/PWABuilder/blob/main/docs/builder/app-store.md). Don't publish both a wrapper and a Capacitor app as competing packages. Review the iOS generator's current support before choosing it. Android TWA requires a verified `/.well-known/assetlinks.json` on the exact launch origin with the app identity and signing certificate appropriate for the release. Never publish guessed fingerprints or private signing keys.
3. Test the generated build signed out, offline, and on real hardware. Set up store metadata, screenshots, support URL, age ratings, localizations and territories in the existing owner accounts only once approved. Run the controls below before signing, uploading, or claiming availability. A web check is not a store submission, a territory entitlement, or a guarantee of review approval.

## Release gate: native privacy, checkout, and store enrollment

- Review compiled native code, plugins, entitlements and any external-link handling, not just HTML. Confirm quiz answers are not posted to a network and check-ins stay local. Audit the privacy manifest and platform disclosures against the final binary and actual third-party SDKs. Test the family surfaces separately on their public websites: no shared Passport JS, analytics, accounts, local storage, or purchase links. Neither family surface belongs in this adult bundle.
- Test remaining web handoffs, age/platform restrictions, accessibility, and reviewer access. Keep in-app digital checkout inactive until a country-specific review of [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (especially 3.1 and 4.2) and [Google Play's payments policy](https://support.google.com/googleplay/android-developer/answer/9858738). A simple web wrapper does not establish minimum functionality. Don't imply native approval, a digital payment exemption, or availability in a fixed number of markets.
- [Apple Developer Program](https://developer.apple.com/help/account/membership/program-enrollment/) lists US$99/year (waivers only for qualifying organizations); [Google Play Console](https://support.google.com/googleplay/android-developer/answer/6112435) lists a US$25 one-time signup fee and verification steps. No spending, account creation, signing-credential changes, or submission under this release. At $0, use the installed web app now; native account eligibility, device/SDK checks, signed archive and review are independent gates.

## Branded email without disrupting current deliveries

Keep **LitGnosisLLC@gmail.com** active until both inbound and outbound delivery have been verified for each replacement. Intended routing: `support@litgnosis.com` for orders and privacy, `deals@litgnosis.com` for stockists, `press@lityfied.com` for media.

1. Inventory existing MX and TXT records (including SPF, DKIM and DMARC). Identify current mail host, business aliases, and other senders. Do not replace live mail records or create a catch-all blindly.
2. Check [Zoho's pricing](https://www.zoho.com/mail/zohomail-pricing.html) and [free-plan constraints](https://www.zoho.com/mail/help/adminconsole/subscription.html) in the relevant region. Zoho's free plan is limited to one domain and selected data centers, with web-only access; it does not by itself cover both domains or imply SMTP availability. If a fitting Zoho organization already exists, follow its [verify domain and configure delivery](https://www.zoho.com/mail/help/adminconsole/configure-email-delivery.html) guidance: add the exact region-specific verification MX/TXT/DKIM values in the authorized DNS zone, retain one valid SPF record, review DMARC alignment, and create each role alias in the chosen mailbox. Do not enable a paid plan or assume free forwarding.
3. Where existing MX permits and authorized DNS access is available, an alternative $0 [Cloudflare inbound routing](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/) configuration can forward addresses on an eligible Cloudflare-authoritative domain to the existing verified inbox. At the release check, LitGnosis.com used Cloudflare DNS and Lityfied.com used Spaceship DNS; verify that the latter's active provider offers a suitable free route or keep Gmail. Do not move nameservers to create an alias. Routing is receiving only; keep outbound replies on the verified business mailbox unless an appropriate sending service and domain authentication are separately operational. Free Cloudflare Email Sending is not an unrestricted outbound mail account.
4. Verify each alias with a real controlled message (inbound, reply, From, SPF/DKIM/DMARC alignment and no bounce). Record sanitized evidence. Only then enable public branded routes. Preserve the fallback and verify checkout receipts, wholesale replies and press inquiries after cutover.

Store the release receipts, signing material, DNS account details, and private customer evidence in authorized private locations only.
