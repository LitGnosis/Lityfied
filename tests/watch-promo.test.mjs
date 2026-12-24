import test from 'node:test';import assert from 'node:assert/strict';
import {startState,readState,eligibleTitle,watchDelta,addWatch,due,recordOffer,recordView,recordClick,GRACE_SECONDS,FREQUENCY_SECONDS} from '../public/universe/watch-promo-policy.mjs';
test('only exact approved on-demand released media paths; no external, family, studio ident or unknown blob',()=>{
 const origin='https://lityfied.com',slug='borrowed-door',direct=origin+'/universe/the-borrowed-door.mp4';
 assert.equal(eligibleTitle({origin,slug,direct,src:direct}),slug);
 assert.equal(eligibleTitle({origin,slug,direct,src:'https://evil.test/universe/the-borrowed-door.mp4'}),null);
 assert.equal(eligibleTitle({origin,slug,direct,src:direct+'?other=1'}),null);
 assert.equal(eligibleTitle({origin,slug:'studio-ident',direct,src:direct}),null);
 assert.equal(eligibleTitle({origin,slug:'family',direct,src:direct}),null);
 assert.equal(eligibleTitle({origin,slug,direct,src:'blob:'+origin+'/opaque'}),null);
 assert.equal(eligibleTitle({origin,slug,direct,src:'blob:'+origin+'/opaque',hlsSelected:true,manifest:'/universe/hls/borrowed-door/master.m3u8'}),slug);
 assert.equal(eligibleTitle({origin,slug,direct,src:'blob:https://evil.test/opaque',hlsSelected:true,manifest:'/universe/hls/borrowed-door/master.m3u8'}),null);
 assert.equal(eligibleTitle({origin,slug,direct,src:'blob:'+origin+'/opaque',hlsSelected:true,manifest:'/private/master.m3u8'}),null);
});
test('only continuous visible real playback time, no idle/seek/stall/background/rate/source leap win',()=>{
 const p={source:'borrowed-door',at:1000,media:3,rate:1,valid:true};
 assert.equal(watchDelta(p,{...p,at:1500,media:3.5}),.5);
 assert.equal(watchDelta(p,{...p,at:1500,media:30}),0);
 assert.equal(watchDelta(p,{...p,at:1500,media:3}),0);
 assert.equal(watchDelta(p,{...p,at:1500,media:3.5,valid:false}),0);
 assert.equal(watchDelta({...p,valid:false},{...p,at:1500,media:3.5}),0);
 assert.equal(watchDelta(p,{...p,at:4000,media:6}),0);
 assert.equal(watchDelta(p,{...p,at:1500,media:3.5,source:'another'}),0);
 assert.equal(watchDelta(p,{...p,at:1500,media:4,rate:2}),0);
 assert.equal(watchDelta({...p,rate:2},{...p,at:1500,media:4,rate:2}),.5);
});
test('90s real watch grace, 480s frequency cap across selections, local card offered/view/click counts distinct',()=>{
 let s=startState();for(let i=0;i<179;i++)s=addWatch(s,.5);assert.equal(s.watch,89.5);assert.equal(due(s),false);s=addWatch(s,.5);assert.equal(due(s),true);
 s=recordOffer(s);assert.equal(s.offers,1);assert.equal(s.views,0);assert.equal(s.clicks,0);assert.equal(s.next,GRACE_SECONDS+FREQUENCY_SECONDS);assert.equal(due(s),false);
 s=recordView(s);s=recordView(s);assert.equal(s.views,1);s=recordClick(s);s=recordClick(s);assert.equal(s.clicks,1);
 for(let i=0;i<959;i++)s=addWatch(s,.5);assert.equal(due(s),false);s=addWatch(s,.5);assert.equal(due(s),true);s=recordOffer(s);assert.equal(s.offers,2);assert.equal(s.next,GRACE_SECONDS+2*FREQUENCY_SECONDS);assert.equal(s.views,1);assert.equal(s.clicks,1);
});
test('storage remains opt-in and corrupted/tampered structure is not trusted',()=>{
 assert.equal(readState('null'),null);assert.equal(readState('garbage'),null);
 assert.equal(readState(JSON.stringify({...startState(),consent:false})),null);
 assert.equal(readState(JSON.stringify({...startState(),views:1})),null);
 assert.equal(readState(JSON.stringify({...startState(),watch:-1})),null);
 assert.equal(readState(JSON.stringify({...startState(),offers:1,next:90})),null);
 assert.deepEqual(readState(JSON.stringify(startState())),startState());
 assert.deepEqual(Object.keys(readState(JSON.stringify({...startState(),accountId:'not accepted'}))),['version','consent','watch','next','offers','views','clicks']);
});

test('static first-party house creatives rotate between exact book and inquiry routes',async()=>{
 const {houseCreative}=await import('../public/universe/watch-promo-policy.mjs');
 assert.equal(houseCreative(0).title,'Nice Gets Played, Lit Gets Respected');assert.equal(houseCreative(0).href,'/books');
 assert.equal(houseCreative(1).href,'/watch/advertise');assert.equal(houseCreative(2),houseCreative(0));for(const v of [-1,181,NaN,1.5,'0'])assert.equal(houseCreative(v),null);
});
