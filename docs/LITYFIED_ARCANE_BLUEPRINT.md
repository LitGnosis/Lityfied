# Lityfied Studio painterly production blueprint

**Visual benchmark:** Use *Arcane* as a reference for painterly surfaces, contrast, facial acting, and camera intent. Keep Lit Gnosis character designs, worlds, dialogue, visual symbols, and sound original. These tools can help an artist finish a shot; a filter cannot supply brushwork following anatomy, choreography, or a convincing performance.

## 1. Generate a look frame, not an episode

**No additional spend.** Paste one prompt into the [official Black Forest Labs FLUX.1 [schnell] demo](https://huggingface.co/spaces/black-forest-labs/FLUX.1-schnell) only while an existing account or public session shows a no-charge allowance. Hosted [ZeroGPU resources are quota-limited](https://huggingface.co/docs/hub/spaces-zerogpu); switch to local work if the demo is unavailable or asks for an upgrade. Do not provision a new cloud worker or upload unreleased art, scripts, photographs, or voices to a public demo. The [exact FLUX.1 [schnell] model weights](https://huggingface.co/black-forest-labs/FLUX.1-schnell) are Apache-2.0; that does not clear third-party references, likenesses, or every hosted service's terms.

In [Krita AI Diffusion](https://github.com/Acly/krita-ai-diffusion), use Configure → **Local Managed Server** or an existing local **Custom Server** rather than the online service; see [installation and server choices](https://github.com/Acly/krita-ai-diffusion/blob/main/docs/src/content/docs/installation.mdx). The prompts below work as natural-language positive prompts in either workflow. Choose Schnell only if the installed local workflow explicitly supports **FLUX.1 [schnell]**; otherwise use a locally installed compatible checkpoint with documented commercial-use terms. Do not assume the managed Krita server comes with Schnell. With a compatible local editor, first approve a character sheet, then inpaint facial and costume details inside a mask; save reference version, seed, model ID/revision, and layered master. If local hardware cannot generate acceptably, paint and mask directly in [Krita](https://docs.krita.org/en/index.html); do not buy credits.

**The Programming — Mara in the last carriage**

> Original widescreen production keyframe, 2.39:1 composition. Mara remains seated as every other passenger rises in the last carriage; she looks at the unlit station speaker, not at the lens. Stage an amber window reflection on her cheek, then a tightly controlled turquoise rim on her coat against a soot-dark background. Paint aged wax cloth with directional gouache marks, copper seams with restrained scratches, rain-tinted carriage windows in the distance. Keep her face crisp, fog above the aisle behind her, and three soft amber reflections at foreground frame edges. Depict a choice before action, not a promotional pose. Leave lower center readable for captions. No text, brands, recognizable franchise imagery, or flat neon outlines.

**Sovereignty Citadel — discipline rather than power**

> Original fantasy architecture production plate, very wide 2.39:1 field, monumental Sovereignty Citadel above a folded basalt ravine. A narrow footbridge and one small original traveler give scale. Build obsidian buttresses and hand-engraved brass filigree that follows stone joints. Cool turquoise light rises through pale mist under the bridge; a single low sun trims the far tower in gold. Layers: vast softened architecture, legible midground stair and bridge, soft charcoal stone at near frame edges. Wet gouache washes on the distance, dry brush on close stone, angular silhouettes, strong negative space. No insignia, lettering, busy glow, copied architecture, or anonymous photographic skyline.

**Illusion Breaker — the wrong reflection**

> Original painterly production keyframe, 2.39:1 medium shot. Vespera, Lit Gnosis's Boundary Weaver, has warm brown skin, a tapered asymmetric micro-curl undercut and a high-collared plum coat with copper stitching; preserve the established model sheet when available. At a wet dark window, the reflection looks up one beat before the living person. Make the eyes the point of contrast, with a thin amber practical on her profile and cold teal at the glass edge. Let one muted magenta reflection betray the impossible movement. Dry-brush texture follows brow and coat planes; soft near-edge bokeh barely touches the composition. Leave the lower center free. No fractured typography, clone of an existing character, glowing face mask, or graphic violence.

**The Lantern Beyond the Gate — a door without an order**

> Original widescreen film keyframe, 2.39:1. From behind Mara inside a night carriage, look through a partially open threshold into a warm space. One amber lantern sits off center; an open hand offers a quiet choice rather than dragging anyone across. Keep the shoulder crisp against a teal rim, place the distant door and fog on their own planes, and put a softly blurred brass latch at the foreground edge. Oil and gouache planes on the wall, muted hand-applied scratches on the threshold, soft shadows with one strong light source. No written sign, camera-facing hero pose, borrowed franchise costume, or logo.

**Glowville — light in the garden (family branch only)**

> Original warm family-animation illustration, wide landscape with a generous center-safe crop. In Glowville, a little lantern lights a puddle as a friendly child protagonist helps a shy tiny garden companion cross stepping stones. Use the approved Glowville model sheet if available; otherwise show the helper as a distant silhouette rather than inventing a new canon design. Paint soft gouache on moss, clean rounded shapes, honey-gold window light and gentle sky-blue rim, with garden architecture behind and soft leaf bokeh ahead. Clear happy eyes, calm scene, no looming shadows, strobing effects, weapon, lettering, or logo.

Glowville stays separate: no adult themes, third-party trackers, ads, child profiles, Passport rewards, payment prompts, or links into adult premieres. Keep the family assets out of the adult theater's scene dataset.

## 2. Prepare three registered image layers

**Ten-minute rough cut for a clean silhouette, not a promise for hair or detailed scenes.** Photopea's [privacy policy](https://www.photopea.com/privacy.html) says locally opened files are processed on-device; work signed out via local File → Open, not a cloud drive, AI tool, or account. Use desktop Krita instead for private production assets. See [Photopea layers](https://www.photopea.com/learn/layers), [masks](https://www.photopea.com/learn/masks), and [PNG export](https://www.photopea.com/learn/opening-saving).

1. **0–2 min:** Open an owned image. Save a separate PSD, then duplicate the original. Keep each export the same full-canvas size and origin. A 1912 × 800 canvas is a useful approximately 2.39:1 working frame. Keep 5–8% safe room for parallax; reserve the lower center for readable captions.
2. **2–5 min:** Use the Polygonal Lasso for large edges and a layer mask for hair and cloth. Keep the crisp actor and props on a transparent midground. The mask must stay editable in the PSD. Toggle a bright temporary backing layer to find background-color fringes.
3. **5–8 min:** Remove the hidden actor from the background duplicate using Clone Stamp and brushwork, not a large smear. Rebuild a strip wider than the largest expected reveal. Paint atmosphere on a separate layer if needed. Put foreground light, window bokeh, or rain on transparent pixels above, without painting over the actor's eyes.
4. **8–10 min:** Solo one group at a time and export the **full canvas** via File → Export As → PNG. Use names such as `rail-bg.png` (opaque clean plate), `rail-actor.png` (transparent), and `rail-fg.png` (transparent). Keep any separate artist-painted mist as an editable source layer; the current theater adds its own atmospheric mist. Do not flatten them together or trim to bounds. Keep the PSD and original separately. Scrub the planned offsets to check for holes, duplicate actors, hard edges and mismatched scale. Export a static composite/poster for reduced motion and fallback. Only add approved public images to the repository.

Default layer order is background → optional mist → actor → foreground, with tentative depth values 0.1, 0.35, 0.6 and 0.9. Single precomposited art can still be presented with a frame, atmosphere and slight camera movement, but is not separated character animation. On twos means 12 distinct pose exposures in a 24fps delivery when used throughout; animate fast impact beats on ones if contact becomes unclear. A slowed browser transform or an FFmpeg cadence change cannot fix poses.

The current theater data is in [screenings.js](../public/universe/programming-theater/screenings.js). Set the same-origin URLs under `/universe/` or `/media/`; never paste private preview paths. For example, after creating and approving these three files, an act can use:

```js
{
  background: '/media/arcane/rail-bg.png',
  character: '/media/arcane/rail-actor.png',
  foreground: '/media/arcane/rail-fg.png',
  title: 'The Signal Awakens',
  text: 'The other passengers rise. Mara stays seated.',
  duration: 12000, // milliseconds
  rim: 'gold'
}
```

If only the approved base image exists, omit the optional character and foreground URLs rather than linking missing images. Existing acts can keep their single-image `image` key.

## 3. Record, edit and clear sound

Prefer original recordings. Use a quiet, soft room; place a phone 15–20 cm off axis, record two natural takes, then 10 seconds of room tone. Capture at 48 kHz where available; keep a clean original and export 48 kHz WAV stems for dialogue, ambience and Foley. In [Audacity](https://manual.audacityteam.org/man/effect_menu_built_in.html), try a 75–90 Hz high pass for speech, a small 200–350 Hz dip only if the room sounds boxy, then gentle 2:1 compression when necessary. Treat these as listening starting points, not fixed specs. Use fades and room tone, not aggressive denoising. Compare stereo headphones, a phone and mono. For a short stereo web cut, around -16 LUFS integrated and peaks below -1 dBTP are useful starting targets, not a platform guarantee. Check the encoded master as well as the session.

- **Scratch only until cleared:** [Piper's voice licensing documentation](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md) separates the GPL-3.0-or-later engine from each voice's licenses and training dependencies. Review the exact voice's `MODEL_CARD` and upstream sources; do not use a research-only or unresolved voice commercially. [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) lists Apache-2.0 for the model; [the voice list](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) is not an independent likeness or performance clearance. Record the exact voicepack and version, its source/terms and any human consent. Use your own consenting performer or stay wordless if clearance is missing. Never ask a voice model to imitate an identifiable actor.
- **No-charge Foley:** Capture a zipper, rail-like vibration, and light taps on safe household objects personally; layer them rather than sampling a show or commercial soundtrack. Candidate CC0 sounds: [electric hum.wav, soundofsong, 641335](https://freesound.org/people/soundofsong/sounds/641335/) and [TRAIN-INSIDE.wav, ernstBWP, 568842](https://freesound.org/people/ernstBWP/sounds/568842/) are labeled CC0 on their item pages. Recheck the item and save the license, attribution, URL, download date and original filename. Audition for incidental speech, music, announcements, and rights issues; examples have not been imported or cleared for a specific release. Follow the [Freesound FAQ](https://freesound.org/help/faq/); a site-wide search result is not proof of any item's license.
- **Synchronize to the picture:** Place a frame-accurate marker for each visual change: crowd rises, relay pulses, lantern opens. Start the bed only after the viewer opts in. Use an audible low-mid harmonic so the cue isn't lost on a phone. Add transients at action onset, duck under speech, save the timed mix. For theater using an ambient synth, use the same scene clock for scene/caption changes and cue scheduling; mute, pause, and hidden tabs must not leave the synth running. Supply a transcript and optional timed captions rather than baking text into the painting.

## 4. Release checklist

- [ ] Recognizably original character and culture; preserve costume, silhouettes, eye line, light direction and palette across shots.
- [ ] At phone size with sound off, a viewer can identify the action, reaction and causal consequence. At desktop size, inspect lashes/eyes, hands, tiny prop movement, edge masks and foreground occlusion. A single poster moving behind film grain is a motion-comic panel, not a finished animated scene.
- [ ] Listen to exact export, verify its caption timing, clear each item on the asset ledger, and use correctly labeled release/preview status. Keep working files outside the public tree.
- [ ] Check static/no-JS or missing-layer fallback, reduced motion, keyboard controls, touch layout, sound opt-in, and the real screening entry point. Caption pacing must remain readable without animation or audio. Passport XP should only accrue to eligible completed adult screenings, never to family scenes, seeking, or repeated reloads.
- [ ] No extra cloud spending, no automated subscriptions, no private Omnipotence material, and no publication of a rough timing prototype as a flagship short.

## 5. Run the production tools from the repository root

The grade uses local FFmpeg/ffprobe with the bilateral filter, Python 3.11 or later, Bash, and GNU `mv` (Linux or WSL). Use clips you have rights to. The existing Render site does not run the grade or Blender.

```sh
# Run the viewer locally without enabling any sales or account actions.
RAILWAY_MIGRATION_READONLY=true npm run dev

# Grade a local SDR MOV or MP4; private MP4 and HLS are written to stylized_review/arcane/.
./pipeline/arcane_video_grade.sh grade raw_media/nightline.mov --on-twos
./pipeline/smoke_arcane_video.sh

# Open the resulting copy in Blender; leave the original editable and unchanged.
blender -b scene.blend --python-exit-code 1 --python pipeline/blender_arcane_shader.py -- --output scene-painterly.blend --object Character --ink --glow --fog .012 --twos

# When --twos is set, render into a fresh folder, then encode the sampled PNGs.
blender -b scene-painterly.blend -o //frames/shot_ -F PNG -a
ffmpeg -framerate 12 -pattern_type glob -i 'frames/shot_*.png' -vf 'fps=24,format=yuv420p' -c:v libx264 -crf 18 -movflags +faststart scene-master.mp4
```

The 24 fps master repeats each sampled drawing for two frames. Without `--twos`, use the actual sequence frame rate. Mux approved sound separately; the PNG command does not add audio. On the site, optional stepped presentation changes only the illustrated scene movement, not the uploaded video.

After inspecting the exact picture and listening to the exact soundtrack, stage the bundle with `stage-reviewed` only when there is a real non-sensitive rights/QA receipt. Run `./pipeline/arcane_video_grade.sh stage-reviewed --help` for the expected bundle, slug, digest and receipt. This stages copies under `public/media/arcane/`, but does not publish, upload or deploy them. Register cleared sources explicitly in the theater configuration; merely putting media in a directory does not replace an existing screening.
