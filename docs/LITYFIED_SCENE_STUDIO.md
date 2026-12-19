# Lityfied Scene Studio: first pilot, art prompts, and Dot work order

**Local authoring only.** Preview files stay on your device. A timeline export describes images and timing; it is not an animation render, a voice recording, an image upload, or a published episode. The three-act pilot is a new edit of **The Programming**, separate from the published motion comic. Ship neither private files nor replacement screenings automatically.

## Start the editor

- **Offline file:** download and open `Lityfied-Scene-Studio.html` in a desktop browser, not a file preview. No account, internet connection, or server is needed. To rebuild it from checkout, run `node scripts/build-scene-studio-offline.cjs ../Lityfied-Scene-Studio.html` (a new path outside `public/`).
- **Repository:** from your local Lityfied checkout, run `LITYFIED_LOCAL_SCENE_EDITOR=true RAILWAY_MIGRATION_READONLY=true npm run dev -- --hostname 127.0.0.1`, then open **http://127.0.0.1:3000/studio-editor** (or the port printed by Next). Use the **Open 2.5D Scene Studio** link in the local Creator Lab build to return later.
- The six beats are preloaded as an illustrated **34-second pilot**: 12 seconds for Act I, 11 for Act II, 11 for Act III. The existing images are preview references, not the four new generated plates. Ambient audio is an optional synthetic bed, not the recorded voiceover or Foley.

### From artwork to an export

1. Generate or paint one clean composition per shot. In Krita or Photopea, prepare three registered layers: an opaque **background** with the actor removed, a transparent **character/midground** with the actor and in-plane props, and transparent **foreground FX**. Work at a common canvas size and origin; 1912 × 800 approximates the 2.39:1 stage. Leave a 5–8% overscan margin so parallax does not expose seams. Keep faces and hands clear of the lower caption band.
2. Choose a beat. Drop your PNG, WebP, or JPG on the corresponding layer slot (or use its file picker). Use PNG or WebP for real alpha; JPG is best for fully opaque backgrounds. Untrimmed, full-canvas exports maintain alignment. Adjust depth, rim color, grain, stepped motion, camera motion, and impact; check the frame with motion off, too.
3. Edit the caption and duration for each beat. The sequence calculates cue starts from the sum of earlier beat durations, so moving a beat retimes the sequence. **Play full sequence** to review countdown, readability, and pacing; **Stop** returns to editing. **Ambient sound off/on** controls the optional audio. Record original voiceover separately against those timings; beat 6 is a title card unless you specifically want it spoken.
4. For a deployable JSON pass, put **only cleared production art** into corresponding repository paths, e.g. `public/media/arcane/programming/rail-bg.webp`, and use `/media/arcane/programming/rail-bg.webp` as the public path in the editor. A local file preview is not a public URL. Do not paste a desktop path or a `blob:` link.
5. Choose **Inspect export** to review the JSON, **Download episode JSON** to save it, or **Copy episode JSON** to copy it. **Import episode JSON** reopens the timeline; dropped image previews are not stored in it. Register it in `public/universe/programming-theater/screenings.js` for an approved theater build. Before a release, check the exact export on desktop and phone, actual image paths and rights, caption points against recorded sound, and reduced-motion behavior. Exporting neither pushes Git nor changes the existing public theater, Render, or DNS. Keep family/Lil Lit assets separate.

## Four copy-paste art prompts

Use the [local Krita AI Diffusion workflow and model guidance](LITYFIED_ARCANE_BLUEPRINT.md#1-generate-a-look-frame-not-an-episode), or the [official FLUX.1 [schnell] demo](https://huggingface.co/spaces/black-forest-labs/FLUX.1-schnell) when you have a no-charge allowance; hosted access and quotas can vary. Avoid sending private source art to a hosted demo. These prompts specify a unified look frame first, not an assumption that a model will return three aligned PNGs in a single generation. Split and clean the approved look frame as above. Keep your original characters, props, and settings; use *Arcane* as a lighting and paint reference, not an asset source.

### 1. The Programming: the seeker and monolith

```text
Original Lityfied adult animated drama keyframe, The Programming, widescreen 2.39:1. A lone awakened Seeker viewed three-quarter from behind hesitates before a monumental slab of dark stone whose edges show geometric traces of an unreadable command. Hand-painted gouache and oil on angular obsidian; hard cyan practical light from the left, warm brass-gold edge on the coat from the right, deep violet-black shadows. FOG/PLATE: fully built chamber and monolith with clean stone behind the silhouette. ACTOR: crisp shoulder, head and hand silhouette, clear pose and clean separation from the slab. NEAR FX: sparse out-of-focus amber motes at the outer edges only. Hold lower center clear for captions; no readable lettering, logos, copied franchise symbols, centered beauty pose, plastic skin or excessive bloom.
```

### 2. Sovereignty Citadel: deep architecture plate

```text
Original animated fantasy architectural production plate, Sovereignty Citadel, widescreen 2.39:1. Monumental ancient-futurist brass and basalt spires rise from ink-indigo ravine mist; Art Deco footbridges trace original geometric arches, stone retains rough gouache washes and hand-brushed highlights. Soft teal fog below, one warm gold edge from the low sun, restrained shafts of light. FAR: continuous clean towers, skyline and ravine with overscan. MID: legible bridge and stair landing that can be isolated as a separate plane. NEAR: softly defocused stone silhouettes at the side edges; leave center open for the Seeker and subtitle margin. No people in the clean plate, text, logos, copied architecture or shiny game-render finish.
```

### 3. Illusion Breaker: the mirror fracture

```text
Original Lityfied dramatic action insert, Illusion Breaker, widescreen 2.39:1. Vespera, the Boundary Weaver, with warm brown skin, tapered asymmetric short micro-curls and a high-collared plum coat with copper stitching, recoils as an impossible reflection fractures in front of her. Capture anticipation in her eye line and a grounded, readable pose; no triumphant camera-facing stance. Layer clean wet-train or stone-window architecture behind her, isolate her silhouette and attached prop in the crisp midground, separate three near mirror shards and tiny glints into foreground. Hand-painted cheek planes and fabric, hard teal key from left, narrow crimson catch on glass, muted gold at the fracture. Leave her eyes and the caption band clear. No blood, magical glow over the entire face, readable text, existing franchise costumes or implausibly floating held props.
```

### 4. The Lantern Beyond the Gate: light without an order

```text
Original Lityfied final widescreen frame, The Lantern Beyond the Gate, 2.39:1. A massive open stone threshold exposes an empty chamber; one antique brass lantern rests off-center on worn tile and spills warm gold light across the floor. Outside the gate, cool teal mist follows recessed joints. Paint large dry-brush gouache planes and shallow scratches, one unmistakable practical light, quiet asymmetry and deep silhouette contrast. BACKGROUND: complete empty chamber and doorway. MIDGROUND: independently maskable lantern and contact shadow. FOREGROUND: a few gently defocused warm motes, never a curtain of sparks. Leave lower center subdued for captions or the title card. No person, readable inscriptions, logos, copied franchise objects, strobe, or general glow filter.
```

## Blender: do not delete your project lights or material slots

Use the [existing nondestructive authoring helper](../pipeline/blender_arcane_shader.py) instead of the pasted example that removes lights and overwrites materials. Work on a copy and substitute the name of the intended mesh for `Character`:

```sh
blender -b scene.blend --python-exit-code 1 --python pipeline/blender_arcane_shader.py -- --output scene-painterly.blend --object Character --ink --glow --fog .012 --twos
```

On twos is alternate drawings or sampled frames on a 24 fps timeline, not proof of authored motion or a reason to change an existing rig's frame rate blindly. See the [production blueprint](LITYFIED_ARCANE_BLUEPRINT.md#5-run-the-production-tools-from-the-repository-root) for rendering and encoding sampled frames. For downloaded meshes and sounds, verify each item's commercial use, attribution, and distribution terms before inclusion. For final vocals, record original performers or review the exact model and voicepack terms before commercial use.

## Reusable ChatGPT Dot/Codex work order

```text
ROLE: Frontend tooling engineer for Lityfied Studio.
OBJECTIVE: Build or maintain the local, offline-first 2.5D Scene & Subtitle Studio without altering any live screening or purchasing external services. Inspect and preserve the current workspace first; don't rebuild working features.

Implement a standalone 2.39:1 creator page and local Creator Lab launch link. Use only browser APIs. Provide registered background, character and foreground art via local file picker and drag/drop, validated public asset paths, editable depth, dual-rim and grain controls, quiet reduced-motion defaults, 12-per-second preview cadence, and camera presets. Provide an editable/reorderable, keyboard-operable beat timeline with title, caption, seconds, camera, impact, play/stop, caption reveal, countdown and opt-in ambient audio. Preload Joey's six exact The Programming beats (6/6/5/6/7/4 seconds) without replacing the existing public story. Use existing approved art for preview only until approved production plates are present.

Export clean versioned JSON consumable by the local ArcaneSceneEngine schema. Never serialize blob URLs, local paths, hidden metadata or unreviewed uploads. Use safe text rendering, no tracking, and no external network dependencies. Verify at desktop and phone widths: drop a real image, reorder with keyboard, play/stop, preview and export the timeline, validate an exported project, reload/import where supported, test reduced motion, and run Next's build. A screenshot or JSON is not a rendered episode; report exact functional tests and defects. Do not auto-deploy, configure Cloudflare/DNS, incur fees, or publish private assets. Return the offline launch file, changed filenames, and the exact steps to open, edit and export.
```
