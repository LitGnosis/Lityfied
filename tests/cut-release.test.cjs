const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('Cut link is adult-only, separately scoped and explicitly local',()=>{
 const url='/creator-lab/editor';for(const p of ['public/creator-lab/landing.html','public/commercial-studio.html','public/ai-studio/index.html','public/ai-studio/animation.js','public/creator-lab/social.html'])assert.ok(read(p).includes(url),p);
 for(const p of ['public/universe/lil-lit.html','public/universe/glowville-game.html','public/universe/glowville-lanterns.html'])assert.ok(!read(p).includes(url),p);
 const cfg=read('next.config.ts'),rule=cfg.split("source: '/creator-lab/editor/index.html'")[1].split('] }')[0];
 assert.match(rule,/connect-src 'none'/);assert.match(rule,/camera=\(\), microphone=\(\)/);assert.match(rule,/frame-ancestors 'none'/);assert.match(rule,/no-store/);
 const html=read('public/creator-lab/editor/index.html');assert.match(html,/Lityfied Cut/);assert.match(html,/muted/i);assert.match(html,/watermark/i);
});
