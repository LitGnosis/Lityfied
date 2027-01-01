import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const commercial=read('public/commercial-studio.html'),lab=read('public/creator-lab/landing.html'),motion=read('public/universe/anime-studio.html');
test('partner showcase links actual reviewed portfolio media, retains approved ad and honest integration scope',()=>{
  const showcase=commercial.slice(commercial.indexOf('<div id="partner-showcase"'),commercial.indexOf('<section id="faceless-production"'));
  const manifest=JSON.parse(read('public/studio-licensing/creative-reel/manifest.json'));
  assert.ok(showcase.includes('External integrations and production access would be evaluated'));
  assert.ok(showcase.includes('Not commissioned client campaigns'));
  assert.match(showcase,/sponsored production credits and strategic backing/);assert.match(showcase,/Your technology\. Our creativity\./);
  for(const item of manifest.items){
    assert.ok(item.rights.reviewed&&item.rights.originalStudio&&!item.rights.clientCommission);
    assert.ok(showcase.includes('/studio-licensing/creative-reel#'+item.id));
    assert.ok(showcase.includes('/studio-licensing/creative-reel/'+item.id+'.jpg'));
    assert.ok(read('public/studio-licensing/creative-reel.html').includes('id="'+item.id+'"'));
  }
  assert.match(commercial,/id="faceless-ad"[\s\S]*?promo\.mp4/);assert.match(showcase,/mailto:contact@lityfied.com/);
  assert.doesNotMatch(showcase,/<(?:form|script|iframe)\b|autoplay|api[_-]?key\s*=/i);
  assert.equal((showcase.match(/<video controls playsinline preload="none"/g)||[]).length,3);
  assert.match(showcase,/id="cinematic-dialogue"/);assert.match(showcase,/cinematic-dialogue-en\.vtt/);assert.match(showcase,/not a commissioned campaign or a guarantee of exact lip-sync/);
  for(const [id,video] of [["midnight","midnight.mp4"],["drink","drink.mp4"]]){assert.ok(showcase.includes("/studio-licensing/creator-shorts/"+video));assert.ok(showcase.includes("/studio-licensing/creator-shorts/"+id+".jpg"));}
  assert.ok(showcase.includes("https://www.youtube.com/watch?v=l-ynLaYi0G0"));assert.ok(showcase.includes("https://www.youtube.com/watch?v=UV26YrEGHKI"));
  assert.ok(showcase.indexOf('id="cinematic-dialogue"')<showcase.indexOf('class="ps-grid"'));
  assert.doesNotMatch(showcase,/partner-audience|27\.7K|612\.2K|vidIQ|Wan2\.2|Lightx2v|Pocket TTS|huggingface|joeygotmelit/i);
  assert.match(showcase,/href="\/studio-licensing\/media-credits.html"/);
  assert.match(read('public/studio-licensing/media-credits.html'),/creativecommons\.org\/licenses\/by\/4\.0/);
  assert.match(lab,/href="\/commercial-studio\.html#partner-showcase"/);
  assert.match(lab,/href="\/ai-studio\?tool=animation"/);
  assert.match(motion,/Cloud video generation is not included/);assert.match(motion,/Projects stay on this device unless you share an exported file/);
  assert.match(motion,/href="\/commercial-studio\.html#partner-showcase"/);
});

test('Public page titles and local creator copy use clear Lityfied branding',()=>{
 const watch=read('public/universe/tv.html'),arcade=read('public/universe/arcade.html'),lab=read('public/creator-lab/landing.html'),motion=read('public/universe/anime-studio.html'),rails=read('public/universe/watch-app/rails.mjs');
 assert.match(watch,/<title>Watch \| Lityfied TV<\/title>/);assert.match(watch,/Playback and credits/);assert.match(watch,/NASA does not endorse Lityfied Studio/);
 assert.match(arcade,/<title>Universe Arcade \| Lityfied<\/title>/);assert.match(lab,/<title>Lityfied Creator Lab \| Creative Tools<\/title>/);
 assert.match(arcade,/Owned by Joey Sosa/);assert.match(lab,/Owned by Joey Sosa/);
 assert.match(motion,/Cloud video generation is not included/);assert.doesNotMatch(motion,/hosted generative video is not connected/);
 assert.match(rails,/family stories and games in the separate Lil Lit experience/);
});
