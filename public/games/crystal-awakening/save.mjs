/* Browser-local save schema. No fetch, cookies, accounts, or player identifiers. */
import { CAMPAIGN, SIZE, goalProgress, legalMoves } from './engine.mjs';
export const SAVE_KEY='lityfied.crystal-awakening.v1';
export const STATS_KEY='lityfied.crystal-awakening.stats.v1';
export const MODES=['challenge','relaxed','daily'];
export const METRICS=['opens','starts','moves','wins','hints'];
const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const cap=1000000000;
const cleanCompleted=raw=>{
 const values=new Set(Array.isArray(raw)?raw.filter(x=>int(x,1,CAMPAIGN.length)):[]);
 const result=[];for(let i=1;values.has(i);i++)result.push(i);return result;
};
export function checkpoint(state,paused=false,day=null){
 const {level,rng,board,shadows,moves,stats,steps,status}=state;
 return {id:level.id,rng,board,shadows,moves,stats,steps,status,paused:!!paused,day};
}
export function restore(snapshot,mode,completed,currentDay,currentDailyID){
 if(!snapshot||!MODES.includes(mode)||!int(snapshot.id,1,CAMPAIGN.length))return null;
 if(mode==='challenge'&&snapshot.id>Math.min(CAMPAIGN.length,completed.length+1))return null;
 if(mode==='daily'&&(snapshot.day!==currentDay||snapshot.id!==currentDailyID))return null;
 const level=CAMPAIGN[snapshot.id-1],{rng,board,shadows,moves,stats,steps,status}=snapshot;
 if(!int(rng,1,0xffffffff)||!Array.isArray(board)||board.length!==SIZE*SIZE||
    board.some(t=>!t||!int(t.color,0,level.palette-1)||!int(t.power,0,2))||
    !Array.isArray(shadows)||shadows.length>level.seals||new Set(shadows).size!==shadows.length||
    shadows.some(n=>!int(n,0,SIZE*SIZE-1))||!int(moves,0,level.moves)||!int(steps,0,cap)||
    !stats||!['score','color','seals','powers'].every(k=>int(stats[k],0,cap))||
    stats.seals+shadows.length!==level.seals||
    !['playing','won','lost'].includes(status))return null;
 const unlimited=mode==='relaxed';
 if(unlimited?moves!==level.moves:steps!==level.moves-moves)return null;
 const state={level,rng,board:board.map(({color,power})=>({color,power})),shadows:[...shadows],moves,
  stats:{score:stats.score,color:stats.color,seals:stats.seals,powers:stats.powers},steps,status,unlimited};
 const reached=goalProgress(state).every(g=>g.value>=g.target);
 const expected=reached?'won':moves===0&&!unlimited?'lost':'playing';
 if(status!==expected||(status==='playing'&&!legalMoves(state.board).length))return null;
 return {state,paused:status==='playing'&&snapshot.paused===true};
}
// Keep at most 30 UTC dates; this is local game progress, not a player metric.
export function normalizeDailyHistory(raw,day){
 if(!Number.isSafeInteger(day))return [];
 return [...new Set(Array.isArray(raw)?raw.filter(d=>Number.isSafeInteger(d)&&d<=day&&d>=day-29):[])].sort((a,b)=>a-b);
}
export function markDailyClear(raw,playedDay,currentDay){
 const history=normalizeDailyHistory(raw,currentDay);
 return playedDay===currentDay?normalizeDailyHistory([...history,playedDay],currentDay):history;
}
export function dailyProgress(raw,day){
 const history=normalizeDailyHistory(raw,day),done=new Set(history);
 let streak=0,cursor=done.has(day)?day:day-1;
 while(done.has(cursor)){streak++;cursor--;}
 return {today:done.has(day),streak,week:Array.from({length:7},(_,i)=>({day:day-6+i,cleared:done.has(day-6+i)}))};
}
export function normalizeSave(raw,day,id){
 const completed=cleanCompleted(raw?.completed),checkpoints={};
 for(const m of MODES){const restored=restore(raw?.checkpoints?.[m],m,completed,day,id);
  if(restored)checkpoints[m]=checkpoint(restored.state,restored.paused,m==='daily'?day:null);}
 return {completed,checkpoints,dailyCleared:normalizeDailyHistory(raw?.dailyCleared,day),activeMode:MODES.includes(raw?.activeMode)?raw.activeMode:'challenge'};
}
export function normalizeStats(raw){
 const enabled=raw?.enabled!==false;
 return {enabled,...Object.fromEntries(METRICS.map(k=>[k,enabled&&int(raw?.[k],0,cap)?raw[k]:0]))};
}
export function bumpStats(stats,key){
 if(stats.enabled&&METRICS.includes(key))stats[key]=Math.min(cap,stats[key]+1);
 return stats;
}
