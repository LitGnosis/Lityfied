const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('Creator Lab return navigation targets the current tools section rather than the streaming homepage',()=>{
  assert.match(read('public/creator-lab/index.html'),/href="\/creator-lab\/landing\.html#tools"/);
  assert.match(read('public/creator-lab/landing.html'),/id="tools"/);
  assert.doesNotMatch(read('public/creator-lab/index.html'),/href="\/#tools"/);
});
test('audio workspace shortcuts select the audio tab instead of pointing to an asynchronously mounted fragment',()=>{
  for(const p of ['public/creator-lab/editor/index.html','public/creator-lab/writing.html']){
    assert.match(read(p),/href="\/ai-studio\?tool=audio"/);
    assert.doesNotMatch(read(p),/#neural-audio-title/);
  }
  assert.match(read('public/ai-studio/index.html'),/id="panel-audio"/);
  assert.match(read('public/ai-studio/studio.js'),/get\('tool'\)/);
});
test('buyer, distribution and division audio links use the dedicated public listening route',()=>{
  for(const p of ['public/corporate/distribution.html','public/corporate/divisions.html','public/universe/rights.html']){
    assert.match(read(p),/href="\/listen(?:#(?:episode-list|audiobooks-title))?"/);
    assert.doesNotMatch(read(p),/\/universe\/tv\.html#listen/);
  }
  const listening=read('public/universe/listen.html');
  assert.match(listening,/id="episode-list"/);
  assert.match(listening,/id="audiobooks-title"/);
  assert.match(listening,/Lantern Signal: The Night the Beacons Went Dark/);
  assert.match(read('next.config.ts'),/source: '\/listen', destination: '\/universe\/listen\.html'/);
});
