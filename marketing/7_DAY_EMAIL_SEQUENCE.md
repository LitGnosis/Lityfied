# Lit Gnosis × Lityfied Studio: seven-email welcome sequence

Ready to paste; **not enabled**. Begin only after double opt-in to this specific adult welcome series. The quiz and basic downloads do not require enrollment. Do not import prior resource requests, existing leads, unconfirmed contacts or opt-outs. Use the verified brand sender and provider-generated unsubscribe and mailing-address footer. The sequence uses Days 0, 1, 2, 4, 5, 6 and 7, with no email on Day 3.

> Brand reference: [Stay Lit brand standard](./STAY_LIT_BRAND_STANDARD.md). Sign-offs below use its approved rotation; this does not activate the series.

## Day 0 · Your result and starter resources
**Subject:** Your Lit Gnosis starter resources  
**Preview:** A free guide, a tracker, and one small next step.

Hey,

Thanks for taking the Illumination Quiz. Your result is a snapshot, not a verdict. The Programmed notices a pattern. The Signal Seeker asks where it came from. The Illusion Breaker tries another response. The Sovereign Architect repeats the choice until it holds up under pressure. Start where your result points today.

Read the free [Seven Realizations guide](https://litgnosis.com/guides/seven-realizations.pdf), then open the [30-Day Reader Tracker](https://lityfied.com/reader-tracker.html). Write down the first pattern you want to catch. Prefer the story version? [Watch The Programming development teaser](https://lityfied.com/universe/programming-theater/index.html).

Stay Lit.

Joey Sosa · Lit Gnosis

## Day 1 · Living Intentionally Today
**Subject:** Catch the moment before you answer  
**Preview:** One line is enough to start your tracker.

Hey,

Before you answer a request, take a breath and ask, “Can I give this without resenting it?” You don’t have to answer right away. “Let me get back to you” buys enough room for a real choice.

In the [30-Day Reader Tracker](https://lityfied.com/reader-tracker.html), write one line tonight: what happened, how you usually respond, and what you might try tomorrow. One honest line beats a perfect streak.

Stay lit, you’ll never be in the dark. Stay lit, you’ll never need a spark.

Joey Sosa · Lit Gnosis

## Day 2 · The Lantern Beyond the Gate
**Subject:** The lantern doesn’t tell you to cross  
**Preview:** A short story from the Lit Gnosis universe.

Hey,

A traveler finds an open gate. A lantern lights the floor on both sides, and the keeper leaves it there. Some people cross. Some stay and rest. The light still helps both find their way home.

Seeing a choice doesn’t mean someone else gets to make it for you. Try that idea for yourself in the [Universe Arcade](https://lityfied.com/universe/arcade.html).

There’s nothing left to do but become a Littier version of you.

Joey Sosa · Lit Gnosis

## Day 4 · Find the right book or audio edition
**Subject:** Which Lit Gnosis book should you start with?  
**Preview:** Pick the question you’re trying to answer.

Hey,

Start with *Where Illusions End and Illumination Begins* if you’re questioning what you’ve been taught to accept. *Nice Gets Played, Lit Gets Respected* is for the yes you wish you’d thought through. *Why Being Poor Is Expensive* looks at the extra costs that show up when money and time are tight.

[Browse Lit Gnosis books](https://litgnosis.com/books.html) for current edition links. If you prefer to listen, see [Lit Gnosis audio](https://litgnosis.com/audio.html). Availability can vary by market.

They Treat You Better When You’re Lit.

Joey Sosa · Lit Gnosis

## Day 5 · Try the five-minute ritual
**Subject:** Five minutes before the day gets loud  
**Preview:** A reflection you can try before checking your feed.

Hey,

Set a five-minute timer. Name one thing asking for your attention. Ask if it deserves your next ten minutes. Then choose one action small enough to do today: send the reply, take the walk, or close the app.

If a prompt helps, start with [today’s Daily Ritual](https://lityfied.com/embed/ritual). If you miss a day, start again tomorrow. No catch-up required.

Stay Lit.

Joey Sosa · Lit Gnosis

## Day 6 · Explore Lityfied Studio
**Subject:** Take a look behind The Programming  
**Preview:** A short visit to the studio side of Lit Gnosis.

Hey,

The questions I write about also show up in our games and short stories. What happens when you stop accepting someone else’s script? How do you know whether a choice is really yours?

See how we’ve been exploring those ideas in the [Lityfied screening network](https://lityfied.com/watch). Start with the development teaser for *The Programming*.

Too Lit to Quit.

Joey Sosa · Lit Gnosis

## Day 7 · Creator Guild
**Subject:** Make something from one idea you kept  
**Preview:** An invitation to the Lityfied Creator Guild.

Hey,

If one of these prompts has stayed with you, turn it into something small: a 30-second scene, a recording, or a page of notes. Pick the part you’d still make even if nobody saw the first version.

If you’d like to find people to build with, [explore the Creator Guild](https://lityfied.com/guild) and check which opportunities are open.

Thanks for spending this week with me.

Get Lit. Stay Lit. Pass It On.

Joey Sosa · Lit Gnosis

## Connect the confirmed signup

1. **Brevo:** In Marketing → Forms, create a full-page signup form for a dedicated list. Add separate, unchecked consent for this seven-email series and enable double confirmation. Publish and use its HTTPS share URL. [Official form setup](https://help.brevo.com/hc/en-us/articles/208771869-Create-a-sign-up-form-in-Brevo).
2. **MailerLite:** Create a dedicated Group, publish a hosted signup form, and turn on double opt-in. Copy the form’s HTTPS share URL. [Official double opt-in guide](https://www.mailerlite.com/help/how-to-use-double-opt-in-when-collecting-subscribers).
3. On the chosen provider, start automation only when subscribers join that list/group **after confirming**. Send Day 0 immediately; insert delays of 1, 1, 2, 1, 1 and 1 days. Configure your verified From, Reply-To, unsubscribe link and business address in the provider.
4. Add the verified hosted form URL to `public/illumination/quiz-config.js` (`hostedSignup`). Never put API tokens in public JS. Increment the scoped cache version in the matching /illumination/sw.js whenever you deploy a config or shell change so installed visitors get the verified settings; the Lit Gnosis source files live under growth/funnel/illumination/, not generated-site/. Before opting to use an inline same-origin endpoint, verify server-side validation/rate limiting, double opt-in and consent scope, no-cache responses, unsubscribe, idempotency, and the one-time-resource-only route separately. [Brevo DOI API](https://developers.brevo.com/reference/create-doi-contact) must be called server-side.
5. Test with an owner-controlled address: no marketing without explicit consent; no send while unconfirmed; one sequence per subscription; unsubscribe stops remaining sends. Test the exact public resource URLs and Day 5 embed before enabling. Check current [Brevo plan limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) and [MailerLite plan limits](https://www.mailerlite.com/help/free-plan-update-faq).

**Offers remain gated.** The public *Seven Realizations* guide is not the Transformation Workbook. Do not describe it as such or claim it was emailed without delivery evidence. Keep Day 4 as written until the exact $27 checkout and book/audio fulfillment are verified. Keep Day 6 as written until the $7/month checkout and Sovereign Pass perks are verified. Keep Day 7 as written until a live approved eligible affiliate offer and verified settled payout process exist. Use book-specific verified retailer URLs, not generic storefronts. No invented testimonials or neurological claims. Family channels and Glowville are not included in this adult journey.
