import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import core from '../public/universe/live-guide-core.js';
import { buildGuide, buildTvFeed } from '../lib/lityfied-watch-guide.mjs';
const { EPOCH, channels, schedule, upcoming, makeClock, MAX_AGE } = core;

test('server UTC uses the same item, offset, and exact boundaries as browser core', () => {
  for (const channel of channels) {
    let offset = 0;
    for (const p of channel.programs) {
      for (const ms of [EPOCH+offset, EPOCH+offset+p.ms-1, EPOCH+offset+p.ms, EPOCH+offset+p.ms+1, EPOCH-1]) {
        const local = schedule(channel.id, ms);
        const remote = buildGuide(ms).channels.find(c => c.id === channel.id);
        assert.equal(remote.now_playing.title, local.program.title);
        assert.equal(remote.now_playing.seek_offset_seconds, local.elapsed/1000);
        assert.equal(remote.now_playing.seconds_remaining, local.remaining/1000);
        assert.equal(remote.now_playing.end_utc, new Date(local.nextAt).toISOString());
        assert.ok(remote.now_playing.progress_percent >= 0 && remote.now_playing.progress_percent < 100);
        const localNext = upcoming(channel.id, ms);
        assert.equal(remote.up_next.length, 4);
        for (let i=0;i<4;i++) {
          assert.equal(remote.up_next[i].title, localNext[i].program.title);
          assert.equal(remote.up_next[i].start_utc,new Date(localNext[i].start).toISOString());
          assert.equal(remote.up_next[i].end_utc,new Date(localNext[i].end).toISOString());
          if(i>0) assert.equal(remote.up_next[i].start_utc,remote.up_next[i-1].end_utc);
        }
      }
      offset += p.ms;
    }
  }
});
test('existing monotonic server clock eliminates wall clock skew and rejects stale samples', () => {
  let mono=300,wall=EPOCH-99999999;
  const clock=makeClock(()=>mono,()=>wall);
  assert.equal(clock.accept(EPOCH+1000,100,300),true);
  assert.equal(clock.read().epochMs,EPOCH+1100);
  mono=900;wall=EPOCH+99999999;
  assert.equal(clock.read().epochMs,EPOCH+1700);
  assert.equal(clock.accept(EPOCH,0,4001),false);
  assert.equal(clock.accept(EPOCH,400,300),false);
  assert.equal(clock.accept('123',0,1),false);
  mono=MAX_AGE+301;
  assert.equal(clock.read().epochMs,wall);
  assert.equal(clock.read().source,'device');
});
test('discovery feed has no fake channels, family claims, or resale permission', () => {
  const feed = buildTvFeed(EPOCH);
  assert.equal(feed.mode,'scheduled_on_demand');
  assert.equal(feed.kids_catalog,false);
  assert.match(feed.distribution_status,/Not a certified Roku\/Fire TV channel/);
  assert.match(feed.rights_notice,/Separate title-specific licensing/);
  assert.deepEqual(feed.channels.map(c=>c.slug),['lityfied-space-visuals','mind-body-interviews','science-intelligence','culture-innovation','cosmos-physical-world','life-materials']);
  assert.ok(feed.channels.every(c=>!c.is_kids_safe && !c.now_playing.is_kids_safe));
  assert.ok(feed.channels.flatMap(c=>[c.now_playing,...c.up_next]).every(p=>/^https:\/\/(?:lityfied\.com|litgnosis\.com|assets\.science\.nasa\.gov|peertube\.beeldengeluid\.nl)\//.test(p.media_url)));
});
test('planned channels never masquerade as active media or family programming', () => {
 const guide=buildGuide(EPOCH);
 assert.deepEqual(guide.planned_channels.map(c=>c.slug),['lit-gnosis-mindset','lityfied-prime','lityfied-cinema','classic-tv-vault','lil-lit-kids']);
 for(const lane of guide.planned_channels){
  assert.equal(lane.status,'not-broadcasting');
  assert.equal(guide.channels.some(c=>c.slug===lane.slug),false);
  assert.deepEqual(Object.keys(lane).sort(),['name','reason','slug','status']);
 }
});
test('route handlers are anonymous, serve current UTC and disallow storage in shared caches', async () => {
  const routes = await Promise.all([import('../app/api/watch/live/guide/route.ts'),import('../app/api/watch/tv-feed.json/route.ts')]);
  for (const route of routes) {
    const response = route.GET();
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow');
    assert.equal(response.headers.get('set-cookie'),null);
    const data = await response.json();
    assert.ok(Math.abs(data.server_epoch_ms-Date.now())<2000);
    assert.equal(data.channels.length,6);
  }
});
test('family route preserves deny-by-default CSP; creator workspace is still private local', async () => {
  const config = await readFile(new URL('../next.config.ts',import.meta.url),'utf8');
  assert.match(config,/source: '\/watch\/kids', destination: '\/universe\/glowville-lanterns.html'/);
  const kid = config.match(/source: '\/watch\/kids', headers: \[([\s\S]*?)\n    \] \}/)?.[1];
  assert.ok(kid);
  for(const directive of ["connect-src 'none'","worker-src 'none'","frame-ancestors 'none'","payment=()","no-store"]) assert.ok(kid.includes(directive));
  assert.match(config,/source: '\/watch\/studio', destination: '\/universe\/creator-channels.html'/);
});

test('preview read-only gate allows only exact read-only watch endpoints', async () => {
 const source=await readFile(new URL('../proxy.ts',import.meta.url),'utf8');
 const rule=source.match(/const watchGuideAllowed = ([\s\S]*?);/)?.[1];
 assert.ok(rule);
 const allowed=new Function('path','request','return '+rule);
 for(const path of ['/api/watch/live/guide','/api/watch/tv-feed.json']) {
   assert.ok(allowed(path,{method:'GET'}));
   assert.ok(allowed(path,{method:'HEAD'}));
   for(const method of ['POST','PUT','DELETE','PATCH']) assert.equal(allowed(path,{method}),false);
 }
 for(const path of ['/api/watch/sync-feeds','/api/checkout','/api/watch/live/guide/other']) assert.equal(allowed(path,{method:'GET'}),false);
});

test('space channel uses exact verified silent NASA assets, precise schedule, source attribution and WebM metadata',()=>{
 const channel=channels.find(c=>c.id==='space');
 assert.deepEqual(channel.programs.map(p=>p.ms),[639572,618133,947012]);
 assert.equal(schedule('space',EPOCH).cycle,2204717);
 assert.equal(schedule('space',EPOCH+639572).program.title,'Cosmic Cycles: The Moon');
 assert.equal(schedule('space',EPOCH+2204717).index,0);
 const data=buildTvFeed(EPOCH).channels.find(c=>c.id==='space');
 assert.equal(data.silent,true);
 for(const p of [data.now_playing,...data.up_next]){
  assert.equal(p.source_type,'webm');assert.equal(p.silent,true);assert.equal(p.external_source,true);
  assert.equal(p.is_kids_safe,false);assert.match(p.poster_url, /^https:\/\/lityfied\.com\/universe\/open-catalog\/assets\/[a-z0-9-]+\.jpg$/);assert.deepEqual(p.subtitles,[]);
  assert.ok(p.credit.includes('NASA Goddard'));assert.ok(p.source_url.startsWith('https://science.nasa.gov/svs/'));
  assert.equal(p.usage_policy_url,'https://science.nasa.gov/svs/svs-faq/');
 }
});
test('second channel exactly mirrors the four released VPRO interviews, audio and captions, no fake families',async()=>{
 const {INTERVIEWS,LICENSE}=await import('../public/universe/mindset/catalog.mjs');
 const c=channels.find(c=>c.id==='interviews');
 assert.equal(c.silent,false);assert.equal(c.programs.length,4);assert.equal(schedule(c.id,EPOCH).cycle,12524160);
 for(let i=0;i<c.programs.length;i++){
  const p=c.programs[i],row=INTERVIEWS.filter(x=>['mindset','body'].includes(x.group))[i];
  assert.equal(p.title,row.title);assert.equal(p.src,row.src);assert.equal(p.ms,Math.round(row.duration*1000));assert.equal(p.page,row.source);assert.equal(p.en,row.caption);assert.equal(p.poster,row.poster);
  assert.equal(p.license,LICENSE);assert.equal(p.captionKind,row.captionKind);assert.equal(p.audioLanguage,row.audioLanguage);assert.equal(p.silent,false);
 }
 const feed=buildGuide(EPOCH).channels.find(c=>c.id==='interviews');
 for(const x of [feed.now_playing,...feed.up_next]){
  assert.equal(x.silent,false);assert.equal(x.source_type,'mp4');assert.equal(x.external_source,true);assert.equal(x.usage_policy_url,LICENSE);assert.equal(x.subtitles.length,1);assert.equal(x.is_kids_safe,false);
 }
 const config=await readFile(new URL('../next.config.ts',import.meta.url),'utf8');
 const policy=config.match(/\['\/watch\/live','\/watch\/tv','\/universe\/live-guide.html','\/universe\/tv-mode.html'\].*?value: "([^"]+)"/s)?.[1];
 assert.ok(policy);assert.ok(INTERVIEWS.every(i=>policy.includes(i.src)));assert.ok(!policy.includes('https://peertube.beeldengeluid.nl;'));
});
test('third channel uses two unique verified 60+ minute original-speech interviews, never repeats another channel',async()=>{
 const {INTERVIEWS,LICENSE}=await import('../public/universe/mindset/catalog.mjs');
 const c=channels.find(c=>c.id==='intelligence'),rows=INTERVIEWS.filter(x=>x.group==='intelligence');
 assert.equal(c.silent,false);assert.equal(c.programs.length,2);assert.equal(schedule(c.id,EPOCH).cycle,9928280);
 assert.equal(new Set(channels.flatMap(x=>x.programs.map(p=>p.src))).size,channels.flatMap(x=>x.programs).length);
 for(let i=0;i<c.programs.length;i++){
  const p=c.programs[i],row=rows[i];
  assert.equal(p.title,row.title);assert.equal(p.src,row.src);assert.equal(p.page,row.source);assert.equal(p.ms,Math.round(row.duration*1000));assert.ok(p.ms>3600000);
  assert.equal(p.license,LICENSE);assert.equal(p.captionKind,'captions');assert.equal(p.en,row.caption);assert.equal(p.poster,row.poster);assert.equal(p.silent,false);assert.equal(p.audioLanguage,'English');
 }
 const feed=buildGuide(EPOCH).channels.find(c=>c.id==='intelligence');
 for(const p of [feed.now_playing,...feed.up_next]){assert.equal(p.source_type,'mp4');assert.equal(p.silent,false);assert.equal(p.is_kids_safe,false);assert.equal(p.subtitles.length,1);assert.equal(p.usage_policy_url,LICENSE)}
});
test('six active schedules contain 23 unique nonduplicate approved videos, including 20 raw VPRO factual interviews',async()=>{
 const {INTERVIEWS,LICENSE}=await import('../public/universe/mindset/catalog.mjs');
 assert.equal(channels.length,6);assert.equal(INTERVIEWS.length,20);
 const all=channels.flatMap(c=>c.programs);assert.equal(all.length,23);
 assert.equal(new Set(all.map(p=>p.src)).size,23);
 for(const id of ['culture','cosmos','life']){
  const c=channels.find(c=>c.id===id),catalog=INTERVIEWS.filter(p=>p.group===id);
  assert.equal(c.programs.length,id==='life'?4:5);assert.equal(c.programs.length,catalog.length);
  for(let i=0;i<catalog.length;i++){
   const p=c.programs[i],r=catalog[i];
   assert.equal(p.src,r.src);assert.equal(p.title,r.title);assert.equal(p.page,r.source);assert.equal(p.en,r.caption);assert.equal(p.poster,r.poster);assert.equal(p.license,LICENSE);assert.equal(p.silent,false);assert.equal(p.ms,Math.round(r.duration*1000));assert.ok(p.width>=1280&&p.height>=720&&p.ms>=600000);
  }
 }
 assert.ok(Buffer.byteLength(JSON.stringify(buildGuide(EPOCH)))<65536);
});
test('TV discovery exports exactly the 23 unique current web program records, stable identity and strict rights caveats',async()=>{
 const first=buildTvFeed(EPOCH),second=buildTvFeed(EPOCH+12345678);
 assert.equal(first.program_count,23);assert.equal(first.program_catalog.length,23);
 assert.deepEqual(first.program_catalog,second.program_catalog);
 assert.ok(!('program_catalog' in buildGuide(EPOCH)));
 assert.deepEqual(first.platform_readiness,{web_discovery:true,roku_app_certified:false,fire_tv_app_certified:false,third_party_carriage_approved:false,live_transport:false});
 assert.equal(new Set(first.program_catalog.map(p=>p.program_id)).size,23);
 assert.equal(new Set(first.program_catalog.map(p=>p.media_url)).size,23);
 const all=new Map(first.program_catalog.map(p=>[p.program_id,p]));
 const interviews=(await import('../public/universe/mindset/catalog.mjs')).INTERVIEWS;
 assert.equal(first.program_catalog.filter(p=>p.content_type==='raw_factual_documentary_interview').length,20);
 assert.equal(first.program_catalog.filter(p=>p.content_type==='scientific_visualization').length,3);
 for(const p of first.program_catalog){
   const row=channels.find(c=>c.id===p.channel_id).programs.find(x=>x.src===p.media_url);
   assert.ok(row);assert.equal(p.title,row.title);assert.equal(p.duration_seconds,row.ms/1000);assert.equal(p.source_url,row.page);assert.equal(p.usage_policy_url,row.license);
   assert.equal(p.own_content,false);assert.equal(p.feed_grants_redistribution_rights,false);assert.equal(p.approved_for_third_party_carriage,false);assert.equal(p.is_kids_safe,false);
   assert.ok(!('start_utc' in p)&&!('end_utc' in p));assert.ok(p.duration_seconds>=600&&p.height>=720);
   if(p.channel_id==='space'){assert.equal(p.license_type,'NASA source usage policy');assert.equal(p.silent,true);assert.match(p.first_party_viewing_url,/^https:\/\/lityfied\.com\/watch\/open-catalog#catalog-cosmic-cycles-/);}
   else {const item=interviews.find(x=>x.id===p.program_id);assert.ok(item);assert.equal(p.media_url,item.src);assert.equal(p.license_type,'CC BY-SA 4.0');assert.equal(p.first_party_viewing_url,'https://lityfied.com/watch/mindset#'+item.id);assert.equal(p.subtitles[0].url,'https://lityfied.com'+item.caption);}
 }
 for(const c of second.channels)for(const p of [c.now_playing,...c.up_next]){assert.equal(all.get(p.program_id).media_url,p.media_url);assert.equal(all.get(p.program_id).channel_id,c.id);}
 assert.ok(Buffer.byteLength(JSON.stringify(first))<131072);
});
