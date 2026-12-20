export const suit=c=>Math.floor(c/13);
export const rank=c=>c%13===0?14:c%13+1;
export const points=c=>suit(c)===1?1:c===11?13:0;
export const names=['spades','hearts','clubs','diamonds'];
export const label=c=>({11:'Jack',12:'Queen',13:'King',14:'Ace'}[rank(c)]??rank(c))+' of '+names[suit(c)];
export const directions=['left','right','across','hold'];
export function deal(random=Math.random){
 const deck=Array.from({length:52},(_,i)=>i);
 for(let i=51;i>0;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
 return Array.from({length:4},(_,p)=>deck.slice(13*p,13*p+13).sort((a,b)=>suit(a)-suit(b)||rank(a)-rank(b)));
}
export function create(target=100,random=Math.random){return round({target,totals:[0,0,0,0],number:0},random)}
export function round(old,random=Math.random){
 const number=old.number+1,hands=deal(random),rotation=(number-1)%4;
 return {...old,number,hands,rotation,phase:rotation===3?'play':'pass',turn:hands.findIndex(h=>h.includes(27)),trick:[],taken:[[],[],[],[]],broken:false,completed:0,last:null,delta:null,moon:-1};
}
export function pass(cards){return [...cards].sort((a,b)=>((b===11?40:suit(b)===0?9:0)+rank(b))-((a===11?40:suit(a)===0?9:0)+rank(a))).slice(0,3)}
export function exchange(g,selections){
 if(g.phase!=='pass'||selections.length!==4||selections.some((cs,p)=>cs.length!==3||new Set(cs).size!==3||!cs.every(c=>g.hands[p].includes(c))))return false;
 const offset=[1,3,2][g.rotation],hands=g.hands.map((h,p)=>h.filter(c=>!selections[p].includes(c)).concat(selections[(p+4-offset)%4]).sort((a,b)=>suit(a)-suit(b)||rank(a)-rank(b)));
 g.hands=hands;g.turn=hands.findIndex(h=>h.includes(27));g.phase='play';return true;
}
export function legal(g,p){
 if(g.phase!=='play'||g.turn!==p||g.trick.length>=4)return [];
 const h=g.hands[p], t=g.trick;
 if(!t.length){
  if(!g.completed)return h.filter(c=>c===27);
  const other=h.filter(c=>suit(c)!==1);
  return g.broken||!other.length?h:other;
 }
 const following=h.filter(c=>suit(c)===suit(t[0].card));
 if(following.length)return following;
 const safe=h.filter(c=>!points(c));
 return !g.completed&&safe.length?safe:h;
}
export function play(g,p,c){
 if(!legal(g,p).includes(c))return false;
 g.hands[p]=g.hands[p].filter(x=>x!==c);g.trick.push({player:p,card:c});g.broken||=suit(c)===1;
 g.turn=(p+1)%4;return true;
}
export function settle(g){
 if(g.phase!=='play'||g.trick.length!==4)return false;
 const led=suit(g.trick[0].card),best=g.trick.filter(x=>suit(x.card)===led).reduce((a,b)=>rank(a.card)>rank(b.card)?a:b),cards=g.trick.map(x=>x.card);
 g.taken[best.player].push(...cards);g.last={winner:best.player,points:cards.reduce((p,c)=>p+points(c),0)};g.turn=best.player;g.trick=[];g.completed++;
 if(g.completed===13){
  let {delta,moon}=score(g.taken);g.moon=moon;g.delta=delta;
  g.totals=g.totals.map((v,i)=>v+delta[i]);g.phase=g.totals.some(v=>v>=g.target)?'finished':'result';
 }
 return true;
}
export function score(taken){
 let delta=taken.map(t=>t.reduce((p,c)=>p+points(c),0)),moon=delta.indexOf(26);
 if(moon>=0)delta=delta.map((_,p)=>p===moon?0:26);
 return {delta,moon};
}
export function bot(g,p){
 const h=legal(g,p),led=g.trick[0]?.card;
 if(h.length<=1)return h[0];
 if(led===undefined)return [...h].sort((a,b)=>(a===11?100:rank(a))-(b===11?100:rank(b)))[0];
 if(suit(h[0])!==suit(led))return [...h].sort((a,b)=>points(b)*10+rank(b)-points(a)*10-rank(a))[0];
 const winning=Math.max(...g.trick.filter(x=>suit(x.card)===suit(led)).map(x=>rank(x.card)));
 const under=h.filter(c=>rank(c)<winning);
 if(under.length)return [...under].sort((a,b)=>rank(b)-rank(a))[0];
 return [...h].sort((a,b)=>(a===11?100:rank(a))-(b===11?100:rank(b)))[0];
}
