import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';

const pub=join(new URL('.',import.meta.url).pathname,'..','public');
const feed=JSON.parse(readFileSync(join(pub,'litgnosis-tv-feed.json'),'utf8'));
function local(value){
  const url=new URL(value);
  assert.equal(url.origin,'https://lityfied.com');
  assert.ok(url.pathname.startsWith('/universe/'));
  return join(pub,url.pathname.slice(1));
}
function seconds(stamp){
  const values=stamp.split(':').map(Number);
  assert.ok(values.every(Number.isFinite));
  return values.reduce((a,n)=>60*a+n,0);
}

test('only the four first-party masters are tagged with verified EN and ES tracks',()=>{
  const entries=feed.items??feed.entries;
  assert.ok(Array.isArray(entries));
  const owned=entries.filter(row=>row.hostedTextTracksVerified===true);
  assert.equal(owned.length,4);
  assert.equal(entries.filter(row=>row.hostedTextTracksVerified===false).some(row=>row.textTracks?.length),false);
  for(const row of owned){
    assert.ok(statSync(local(row.media)).size>0);
    assert.deepEqual(row.textTracks.map(x=>x.language).sort(),['en','es']);
    for(const language of ['en','es']) {
      assert.ok(row.localizations[language].title&&row.localizations[language].description);
    }
    for(const track of row.textTracks){
      const data=readFileSync(local(track.src),'utf-8');
      assert.match(data,/^WEBVTT\r?\n/);
      const cues=[...data.matchAll(/^([\d:.]+) --> ([\d:.]+)(?: [^\n]*)?\n([^\n]+)/gm)];
      assert.ok(cues.length>0,track.src);
      let previous=0;
      for(const [,a,b,text] of cues){
        const start=seconds(a),end=seconds(b);
        assert.ok(start>=previous&&end>start&&end<=row.durationSeconds+.75,track.src);
        assert.ok(text.trim().length>0,track.src);
        previous=end;
      }
    }
  }
});
