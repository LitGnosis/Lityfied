const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('campaign, carousel and recorder are exposed in adult Creator Lab only',()=>{
 const links=['/creator-lab/campaign-kit.html','/creator-lab/carousel-workflow.html','/record-offer/index.html'];
 for(const route of links)assert.ok(read('public/creator-lab/landing.html').includes(route));
 for(const route of links.slice(0,2))assert.ok(read('public/commercial-studio.html').includes(route));
 for(const p of ['public/universe/lil-lit.html','public/universe/glowville-game.html','public/universe/glowville-lanterns.html']){
  const s=read(p);for(const route of links)assert.ok(!s.includes(route));
 }
 const cfg=read('next.config.ts');const mic=cfg.split("source: '/record-offer/index.html'")[1].split('] }')[0];
 assert.match(mic,/microphone=\(self\)/);assert.match(mic,/connect-src 'none'/);assert.match(mic,/camera=\(\)/);
 assert.equal((cfg.match(/microphone=\(self\)/g)||[]).length,1);
 assert.doesNotMatch(read('public/ai-studio/studio.js'),/import\('\.\/jingle\.js'\)/);assert.ok(!fs.existsSync(path.join(__dirname,'../public/ai-studio/jingle.js')));
});
test('new local shot renderer link resolves and remains local-only',()=>{
 assert.ok(read('public/creator-lab/screenplay.html').includes('/creator-lab/longform-tools/render-still-shot.py'));
 const script=read('public/creator-lab/longform-tools/render-still-shot.py');
 assert.ok(script.includes('private'));assert.ok(script.includes('Decoded dialogue exceeds the planned shot'));
 assert.ok(!script.includes('edge_tts'));assert.ok(!script.includes('DiffusionPipeline'));
});
