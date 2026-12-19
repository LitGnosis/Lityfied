#!/usr/bin/env node
'use strict';
// Run only repository-owned theater configuration, not arbitrary uploaded JavaScript.
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = path.join(__dirname, '../public/universe/programming-theater/screenings.js');
const args = process.argv.slice(2);
if (args.length !== 1 || !['pilot', 'illusion-breaker', 'lantern'].includes(args[0])) {
  console.error('Usage: node pipeline/export_screening_cues.cjs pilot|illusion-breaker|lantern');
  process.exit(2);
}
const sandbox = { window: Object.create(null) };
vm.runInNewContext(readFileSync(source, 'utf8'), sandbox, {timeout: 500});
const story = sandbox.window.LityfiedComicCatalog?.[args[0]];
if (!story || !Array.isArray(story.acts) || !story.acts.length) throw Error('No timed story found');
let at = 0;
const cues = story.acts.map(({text,duration}) => {
  if (!Number.isSafeInteger(duration) || duration <= 0 || typeof text !== 'string' || !text.trim()) {
    throw Error('Story beat has no valid duration or dialogue; use an approved SRT instead');
  }
  const cue = {startMs: at, endMs: at + duration, text};
  at = cue.endMs;
  return cue;
});
process.stdout.write(JSON.stringify({metadata:{title:story.title,description:story.descriptor,keywords:['Lityfied Studio','Lit Gnosis','JoeyGotMeLit']},cues},null,2)+'\n');
