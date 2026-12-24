import test from 'node:test';
import assert from 'node:assert/strict';
import {createDuel,stepDuel,duelSnapshot} from '../public/universe/games/sovereign-aura/game-core.js';
import {decodeSignal,encodeSignal,validateMessage} from '../staged-ai/arcade-direct/direct-transport.mjs';
const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1 1 udp 123 abc.local 12345 typ host\r\n';
test('direct connection code permits only data-only host candidates and correct role',()=>{
 const token=encodeSignal({type:'offer',sdp});assert.deepEqual(decodeSignal(token,'offer'),{type:'offer',sdp});assert.throws(()=>decodeSignal(token,'answer'));assert.throws(()=>encodeSignal({type:'offer',sdp:sdp.replace('typ host','typ relay')}));assert.throws(()=>encodeSignal({type:'offer',sdp:sdp+'m=audio 9 RTP/AVP 0\r\n'}));assert.throws(()=>decodeSignal('x'.repeat(40000),'offer'));
});
test('host accepts bounded typed guest input only; guest accepts complete typed state only',()=>{
 const input={type:'input',seq:12,x:1,y:-1,dodge:true};
 assert.equal(validateMessage(input,'host'),true);assert.equal(validateMessage(input,'guest'),false);
 for(const invalid of [{...input,score:500},{...input,x:NaN},{...input,seq:-1},{...input,dodge:'true'}])assert.equal(validateMessage(invalid,'host'),false);
 const state={type:'state',seq:13,state:duelSnapshot(createDuel(()=>.5))};
 assert.equal(validateMessage(state,'guest'),true);assert.equal(validateMessage(state,'host'),false);assert.equal(validateMessage({...state,state:{...state.state,orbs:[]}},'guest'),false);
});
test('duel uses real shared movement, dash, pickup, bounds, 60s clock',()=>{
 const match=createDuel(()=>.5);const x=match.player.x,y=match.bots[0].y;match.orbs[0]={x:x+9,y:match.player.y,value:3};
 for(let i=0;i<60;i++)stepDuel(match,[{x:1,dodge:i===0},{y:1}],1/30);
 assert.ok(match.player.x>x+100);assert.ok(match.bots[0].y>y+100);assert.ok(match.player.score>=30);assert.ok(match.player.cooldown>0);
 for(let i=0;i<1900;i++)stepDuel(match,[{x:1,y:1},{x:1,y:1}],1/30);
 assert.equal(match.ended,true);assert.equal(match.time,0);assert.ok(match.player.x<=960&&match.player.y<=640);assert.equal(validateMessage({type:'state',seq:1,state:duelSnapshot(match)},'guest'),true);
});
