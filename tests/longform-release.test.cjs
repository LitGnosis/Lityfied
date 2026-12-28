const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('long-form planner remains discoverable while internal pack is not public',()=>{
 const entry='/creator-lab/screenplay.html';
 assert.ok(read('public/creator-lab/landing.html').includes(entry));
 assert.ok(read('public/commercial-studio.html').includes(entry));
 for (const file of ['public/universe/lil-lit.html','public/universe/glowville-game.html','public/universe/glowville-lanterns.html']){
  const s=read(file);assert.ok(!s.includes(entry));assert.ok(!s.includes('/creator-lab/longform-tools/'));
 }
 const planner=read('public/creator-lab/screenplay.html');
 for(const file of ['production-pack.py','storyboard-blender.py','stitch-feature.py','README.txt','fixture.json']){
  assert.ok(!planner.includes('/creator-lab/longform-tools/'+file));
  assert.ok(read('public/creator-lab/longform-tools/'+file).length>20);
 }
 assert.match(planner,/does not generate footage or render a feature film/i);
 assert.match(read('next.config.ts'),/source: '\/creator-lab\/longform-tools\/:path\*'/);
});
