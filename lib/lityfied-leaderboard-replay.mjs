import {createDuel,startDuel,advanceDuel,chooseCard} from '../public/universe/games/boundary-blitz/game-core.js';
export const RULESET='boundary-blitz-v1';
const CARDS=new Set(['clarify','verify','limit','redirect','reset']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function requestShape(raw){
 if(exact(raw,['action'])&&['start','erase'].includes(raw.action))return raw;
 if(!exact(raw,['action','challenge','events','finishMs'])||raw.action!=='submit'||typeof raw.challenge!=='string'||!UUID.test(raw.challenge)||!Array.isArray(raw.events)||raw.events.length<1||raw.events.length>120||!Number.isInteger(raw.finishMs)||raw.finishMs<1||raw.finishMs>90000)return null;
 let last=-1;
 for(const e of raw.events){if(!exact(e,['atMs','card'])||!Number.isInteger(e.atMs)||e.atMs<0||e.atMs<=last||e.atMs>raw.finishMs||typeof e.card!=='string'||!CARDS.has(e.card))return null;last=e.atMs;}
 return raw;
}
export function replay(seed,events,finishMs,ageMs){
 if(![0,1,2].includes(seed)||!Number.isInteger(ageMs)||ageMs<0||ageMs>300000||finishMs>ageMs+250||!requestShape({action:'submit',challenge:'00000000-0000-4000-8000-000000000000',events,finishMs}))return null;
 const s=createDuel(seed);startDuel(s);let last=0;
 for(const e of events){
  if(s.phase!=='playing')return null;
  advanceDuel(s,(e.atMs-last)/1000);
  if(!chooseCard(s,e.card))return null;
  last=e.atMs;
 }
 // Require win at final recorded card, and no fictitious waiting after completion.
 if(last!==finishMs||s.phase!=='won'||s.score<1||s.score>10000||!Number.isInteger(s.score))return null;
 return {score:s.score,elapsedMs:finishMs,counters:s.counters};
}
