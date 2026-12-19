# Amplification & Launch Pack
_Lityfied Studio × Lit Gnosis · Joey Sosa (@JoeyGotMeLit) · December 19, 2026_
  
Copy below is prepared, not published. Use original, approved media; label the development teaser and prototypes plainly. No purchase, follow, subscription, referral, or newsletter signup is presented as a contest entry. Do not announce a drawing, prize or winner. The open web pages are not a claim of worldwide retail availability, native-app support, or earned coverage.

## 1. Press release: PRLog or owned newsroom

**Dallas-Area Independent Studio Lityfied Opens Its Sci-Fi Story World to Browser Players**

**ADDISON, Texas · December 19, 2026** — Lityfied Studio, the independent creative studio founded by author Joey Sosa (@JoeyGotMeLit), is showcasing an original sci-fi universe that readers can explore through short illustrated stories and playable browser experiments. The project brings together the studio’s Screening Network, Universe Arcade and the books behind Lit Gnosis.

**The Programming** pairs an AI-assisted development teaser with a three-act motion comic. The story starts with a question: if the world handed you a script before you knew it was there, what would it take to stop reading from it? In the browser, viewers can step through acts or use timed playback rather than waiting for a feature-length production.

**Universe Arcade** puts the setting’s signals and interference into the player’s hands. In **Illumination Core**, turn a cel-shaded relay and send a surge. In **Signal Runner**, switch lanes to carry the Outer Ring’s signal through five courses, or choose an untimed run. Progress for supported adult experiences stays local to the browser. **Glowville Bubble Guardians** is a separate Lil Lit family game and does not share the adult Passport.

“My objective is not to tell people what to think,” Sosa said in a [published author interview with Pyrrhic Press](https://www.pyrrhicpress.org/author-spotlight/beyond-the-pages-author-interview-series/3491086_beyond-the-pages-a-conversation-with-joey-sosa).

Explore [Lityfied Studio](https://lityfied.com/) and the [Lit Gnosis publishing catalog](https://litgnosis.com/books.html).

**About Lityfied Studio and Lit Gnosis LLC:** Lityfied develops independent screen stories and browser experiences. Lit Gnosis publishes books by Joey Sosa, including *Where Illusions End and Illumination Begins*, *Nice Gets Played, Lit Gets Respected: Why Being Too Damn Nice Is Ruining Your Life*, and *Why Being Poor Is Expensive*. Lil Lit is a separate family imprint.

**Press contact:** Lit Gnosis LLC · litgnosisllc@gmail.com  
**Sign-off:** Stay Lit.

### Distribution checks

- Set the dateline to the actual issue date if publishing later. For the December 19 draft, “is showcasing” describes the public material without claiming a premiere date the studio has not established. The single quote above is linked to its published source, not represented as a fresh statement.
- [PRLog free submission](https://www.prlog.org/submit-free-press-release.html): free account and hosted-release option; skip paid or upgraded packages. Review final publisher terms, listing and links before selecting submission. A hosted page is not editorial coverage or guaranteed indexing.
- [OpenPR free submission](https://www.openpr.com/news/submit.html): site lists one free release per 30 days and a five-link maximum, but rejects Gmail/free mailbox addresses and asks for publication permission. **Do not use the existing Gmail address here, create another address, or submit identical copy to both services.** Hold for an eligible already-authorized business mailbox, owner acceptance of terms, and a distinct version if pursuing later.
- Free fallback: post to the studio’s [own press page](https://lityfied.com/press) after publication review, then link that canonical piece from owned channels. Record URLs only after publishing.

## 2. itch.io listing copy (two separate projects)

Use the [existing Lit Gnosis publisher profile](https://litgnosisllc.itch.io/). Its public page already lists Lantern Signal, Seven Gates of Discernment, Illusion Breaker and The Lantern at the Fork; do not create duplicates. The Lantern Signal route on Foundplay was also already verified, not a new submission target. The copy below is for distinct new, packaged projects, not proof that an itch.io listing or upload exists. Follow the [HTML5 packaging](https://itch.io/docs/creators/html5/) and [AI disclosure and quality rules](https://itch.io/docs/creators/quality-guidelines), and verify an authorized ZIP with an index.html at its root, mobile embed, all asset rights and disclosures before publishing. No duplicate project, placeholder page, paid visibility or unreviewed price settings.

### Lityfied: Universe Arcade · Outer Ring Demos

**Short description:** Orbit an illuminated relay and run five courses through the Outer Ring in this browser arcade collection.

**Playable scope for this listing:** Illumination Core and Signal Runner. Do not use this copy for an Arcade-directory-only package.

**Description:** You have a relay, a signal, and a lot of interference. In **Illumination Core**, rotate the crystal and send a surge through the rings. In **Signal Runner**, choose a lane and carry the signal across five Outer Ring courses. Play in timed mode or choose Untimed to plan each move. These are demos from the original Illumination Continuum setting, not a feature-length game.

**Controls:** Core: drag, use the on-screen rotation buttons, or focus the view and use the arrow keys; select **Send surge**. Runner: Left/Right arrows, A/D, or on-screen lane buttons; on an Untimed run, select **Lock lane** to advance. Do not promise first-party Passport data will carry into itch.io’s iframe.

**Tags:** HTML5, Browser, Sci-fi, Arcade, 3D, Short, Keyboard, Touch.  
**Studio links:** [Universe Arcade](https://lityfied.com/universe/arcade.html) · [The Programming Theater](https://lityfied.com/universe/programming-theater/index.html)

### Lil Lit: Glowville Bubble Guardians

**Short description:** A short, grown-up-led choice game for ages 3–6, set in the standalone Lil Lit family world.

**Description:** Visit Glowville and decide what to do in short scenes about personal space and asking first. A grown-up can read the story, then a young player can pick what happens next. Choices reset when you leave. This is a separate family game, not an adult Arcade account or Passport challenge. No Lit Gnosis login is needed to play the first-party version.

**Controls:** Select a visible choice such as **Ask first** or **Wave and watch**, then select **Next story**. **Start again** restarts the experience. List additional bindings only after confirming the actual packaged build.  
**Tags:** HTML5, Browser, Family Friendly, Interactive Fiction, Short.  
**Family-only link:** [Play the original Glowville Bubble Guardians](https://litgnosis.com/glowville-game.html). Do not include adult links, promotional codes, tracking parameters, recruitment forms, or purchase prompts. The standalone site’s privacy claims cannot be applied to the itch.io host or its iframe without a separate review. [Lanterns of the Valley](https://lityfied.com/universe/glowville-lanterns.html) is a separate illustrated story, not the arcade game packaged here.

## 3. Technical breakdown for the studio devlog

**Title: Building a browser world where the signal can fail**

In *The Programming*, the signal is the first clue that the city’s version of reality might not be the whole story. The story question was how to make you notice that before a narrator tells you. The game question was different: what happens if you are the one carrying it?

For the motion comic, the scene is built from separate visual planes rather than a single bouncing picture. The art, character plane and foreground use different motion offsets, so nearby details can move more than the setting. There’s an optional **Motion on Twos** control for stepped timing, and the effect respects reduced-motion preferences. Timed playback and manual acts are available, so movement is optional rather than required for reading.

The arcade takes the same idea in two directions. **Illumination Core** makes the signal into a relay you can rotate and activate. **Signal Runner** makes timing and lane choice the challenge. Its Untimed mode preserves the decisions and takes the clock out of them. That’s the design I’m most interested in testing: can the mechanic teach what a signal costs without an explanation first?

[See the motion comic](https://lityfied.com/universe/programming-theater/index.html) · [Try the arcade](https://lityfied.com/universe/arcade.html)

Stay Lit.

**Reddit placement:** Do **not** paste the above into [r/worldbuilding](https://www.reddit.com/r/worldbuilding/wiki/rules/). Its DIY/citation rules expressly prohibit AI-generated and AI-rewritten presentation. If Joey independently writes a post from scratch, lead with an original fictional rule about the signal or a dilemma it creates, add context in the post itself, and independently verify every asset meets the community’s citation rules. [r/SoloDevelopment](https://www.reddit.com/r/SoloDevelopment/) restricts game showcases to genuine solo-built work and limits repeat posting. Sole authorship of the studio implementation is not established; hold the showcase there. The devlog above is ready for an owned channel. Disclose ownership and any material AI involvement on any eligible community, and recheck that community’s rules first.

## 4. Dallas Innovates / North Texas outreach

**To:** editor@dallasinnovates.com (Lauren Lawley Head, listed on the [official editorial contact page](https://dallasinnovates.com/contact/))  
**Subject:** Addison story idea: Turning an independent sci-fi world into a browser arcade

Hi Lauren,

I’m Joey Sosa, an Addison-area author and founder of Lityfied Studio and Lit Gnosis. We’re building an original sci-fi world that people can explore without downloading a game: watch a short illustrated story, then play a relay game set in the same world.

The North Texas story is the work behind it. We used one browser setting for storytelling and play, gave the five-course runner an untimed option, and kept the separate Lil Lit family game outside the adult Passport system. The short screening is a development preview, not a finished film.

If this is a fit for Dallas Innovates’ creative or startup coverage, I’d be happy to walk you through the browser build and share cleared screenshots and details on what’s working and what’s still a prototype.

Studio: https://lityfied.com/  
Playable demo: https://lityfied.com/universe/signal-runner.html  
Publishing: https://litgnosis.com/

Thanks,  
Joey Sosa (@JoeyGotMeLit)  
Founder, Lit Gnosis LLC and Lityfied Studio  
litgnosisllc@gmail.com

**For another North Texas editor:** A valid alternate subject is **“North Texas creative-tech story: how an Addison founder built a playable sci-fi preview for browsers.”** Use only that outlet’s verified editorial route and personalize one reason the work fits its coverage. Keep it a story idea, not a mass press blast.

## 5. Free weekly amplification loop

- **One relevant newsletter recommendation:** [Substack’s recommendations guide](https://support.substack.com/hc/en-us/articles/5036794583828-How-can-I-recommend-other-publications-on-Substack) and [beehiiv’s free recommendations](https://www.beehiiv.com/support/article/43027088988311-how-free-recommendations-work) are places to start. For one indie culture or personal-development editor, propose a voluntary recommendation after reading their work. Never exchange subscriber lists, assume a publisher has a particular reach, require a reciprocal mention or activate a disabled newsletter. POST HUMAN and Cradle View are editorial research leads only; no permission, agreement or send is recorded.
- **One owned Pinterest Pin:** [Use an image or video Pin and destination link](https://help.pinterest.com/en/article/create-a-pin-from-an-image-or-video) where supported. Example title: **Stay Lit in the Dark | The Programming**. Caption: “Two ways into an original sci-fi world: a development teaser and a three-act, browser-based motion comic. Stay lit, you’ll never be in the dark. Stay lit, you’ll never need a spark.” Destination: https://lityfied.com/universe/programming-theater/index.html . Use approved artwork only; no promised lifespan, reach, distribution or ranking. Pinterest account authorization or publication was not verified. Additional pairs for the prepared typography graphics:
  - **Too Lit to Quit:** “Start again without waiting for permission. Read the words behind the brand.” Destination: https://litgnosis.com/about.html#brand-lines .
  - **A Littier Version of You:** “There’s nothing left to do but become a Littier version of you. Read Joey Sosa’s books on intentional living, boundaries, and the cost of scarcity.” Destination: https://litgnosis.com/books.html .
  - **Build Quiet. Stay Lit.:** “One shot, one game mechanic, one edit at a time. Explore Lityfied’s creator services.” Destination: https://lityfied.com/creator-services .
- **One clear link and sign-off on adult profile surfaces:** If there is space for one link, point it at the primary audience destination rather than overwriting profile ownership or creator credits. Bio copy: “Joey Sosa (@JoeyGotMeLit) | Author and independent creator. Books: LitGnosis.com. Browser stories and games: Lityfied.com. Too Lit to Quit.” Email sign-off: “Joey Sosa · @JoeyGotMeLit · Lit Gnosis LLC · [Books](https://litgnosis.com/books.html) · [Studio](https://lityfied.com/) · Stay Lit.” Keep Lil Lit profiles, content and links distinct.

**Verification map:** [The Programming](https://lityfied.com/universe/programming-theater/index.html) · [Universe Arcade](https://lityfied.com/universe/arcade.html) · [Illumination Core](https://lityfied.com/universe/illumination-core.html) · [Signal Runner](https://lityfied.com/universe/signal-runner.html) · [Glowville Bubble Guardians](https://litgnosis.com/glowville-game.html) · [Lit Gnosis Books](https://litgnosis.com/books.html) · [Brand lines](https://litgnosis.com/about.html#brand-lines). No submissions, emails, posts, storefronts or prizes are activated by this document.
