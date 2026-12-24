/* Boundary Blitz: Counter Duel. Original fictional verbal strategy game.
 * Local deterministic AI pressure pattern; no service, money, accounts or tracking. */
export const DUEL_SECONDS=90;
export const ATTACKS=Object.freeze({
 guilt:{label:'Guilt gambit',line:'“After everything I’ve done, you should say yes.”',hint:'Separate the request from the emotional weight.',counter:'clarify',damage:16},
 rush:{label:'False urgency',line:'“Decide right now or the offer is gone.”',hint:'Check the actual deadline before committing.',counter:'verify',damage:15},
 scope:{label:'Scope expansion',line:'“One more task. It won’t take long.”',hint:'Define where your commitment ends.',counter:'limit',damage:18},
 interrupt:{label:'Dismissive interruption',line:'“That’s not important. Listen to me instead.”',hint:'Keep the conversation on the agreed topic.',counter:'redirect',damage:14}
});
export const CARDS=Object.freeze({
 clarify:{label:'Name the ask',icon:'◇',cost:2,match:'guilt',line:'I appreciate that, and I will decide based on the request.',desc:'Counters guilt. Separate obligation from consent.'},
 verify:{label:'Pause & verify',icon:'◷',cost:3,match:'rush',line:'I need the real deadline and terms before deciding.',desc:'Counters urgency. Check facts before committing.'},
 limit:{label:'Set a limit',icon:'⬡',cost:3,match:'scope',line:'I can handle the original task. Anything beyond it needs a new agreement.',desc:'Counters scope expansion. State what is included.'},
 redirect:{label:'Redirect',icon:'⇄',cost:2,match:'interrupt',line:'Let’s finish the agreed topic before changing direction.',desc:'Counters interruption. Return to the original topic.'},
 reset:{label:'Ground & reset',icon:'✦',cost:0,match:null,line:'I would like a moment to compose my thoughts.',desc:'Recover 4 energy; reduces incoming pressure. No shield damage.'}
});
export const PATTERNS=[
 {name:'The Deadline Broker',title:'Urgency specialist',sequence:['rush','scope','guilt','rush','interrupt','scope','rush','guilt','interrupt']},
 {name:'The Favor Collector',title:'Obligation specialist',sequence:['guilt','interrupt','scope','guilt','rush','interrupt','guilt','scope','rush']},
 {name:'The Conversation Hijacker',title:'Attention specialist',sequence:['interrupt','scope','rush','guilt','interrupt','rush','scope','interrupt','guilt']}
];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export const MODES=Object.freeze({relaxed:9,standard:6,expert:4.5});
export function createDuel(seed=0,mode='standard'){
  const opponent=PATTERNS[((Math.trunc(seed)%PATTERNS.length)+PATTERNS.length)%PATTERNS.length];
  return {mode:Object.hasOwn(MODES,mode)?mode:'standard',phase:'ready',stage:'none',elapsed:0,limit:DUEL_SECONDS,round:0,composure:100,shield:150,energy:9,score:0,streak:0,best:0,counters:0,misses:0,remaining:0,attack:null,lastCard:null,cooldowns:{},opponent,history:[],message:'Choose Begin duel. Match cards to the incoming tactic before its response window closes.',result:null};
}
function addHistory(s,text){s.message=text;s.history.unshift(text);s.history=s.history.slice(0,5);}
function incoming(s){
  s.round++;s.stage='incoming';s.attack=s.opponent.sequence[(s.round-1)%s.opponent.sequence.length];
  s.remaining=Math.max(s.mode==='relaxed'?6:s.mode==='expert'?2.5:3.6,MODES[s.mode]-(s.round-1)*.22);
  s.energy=Math.min(10,s.energy+(s.round===1?0:2));
  // Last-used cards rest for one complete response window.
  for(const key of Object.keys(s.cooldowns))if(s.cooldowns[key]<s.round)delete s.cooldowns[key];
  s.result=null;s.message='Incoming: '+ATTACKS[s.attack].label+'. Choose your response.';
}
export function startDuel(s){if(s.phase!=='ready')return false;s.phase='playing';incoming(s);return true;}
export function togglePause(s){
 if(s.phase==='playing'){s.phase='paused';s.message='Paused. Resume when ready.';return true;}
 if(s.phase==='paused'){s.phase='playing';s.message=s.stage==='incoming'?'Resume: choose your response.':'Resume: preparing next round.';return true;}return false;
}
export function cardAvailability(s,id){
 const card=CARDS[id];if(!card)return {enabled:false,reason:'Unknown card'};
 if(s.phase!=='playing'||s.stage!=='incoming')return {enabled:false,reason:'Wait for incoming tactic'};
 if((s.cooldowns[id]||0)>=s.round)return {enabled:false,reason:'Resting one round'};
 if(s.energy<card.cost)return {enabled:false,reason:'Not enough energy'};
 return {enabled:true,reason:card.cost+' energy'};
}
function finish(s,win,reason){
 s.phase=win?'won':'lost';s.stage='end';s.remaining=0;
 if(win)s.score+=Math.round(s.composure*2+(s.limit-s.elapsed)*3);
 addHistory(s,reason);
}
function result(s,detail){
 s.stage='result';s.remaining=.95;s.result=detail;
 if(s.shield<=0){finish(s,true,'Pressure shield broken. You held your boundary.');return;}
 if(s.composure<=0){finish(s,false,'Composure depleted. Reset and try a different strategy.');return;}
 addHistory(s,detail.message);
}
export function chooseCard(s,id){
 if(!cardAvailability(s,id).enabled)return false;
 const a=ATTACKS[s.attack],card=CARDS[id];s.lastCard=id;s.energy-=card.cost;
 s.cooldowns[id]=s.round+1;
 if(id==='reset'){
  s.energy=Math.min(10,s.energy+4);s.composure=clamp(s.composure-Math.ceil(a.damage*.35)+4,0,100);s.streak=0;
  s.score+=12;result(s,{kind:'reset',message:'Grounded. Energy restored, pressure reduced.'});return true;
 }
 if(card.match===s.attack){
  const damage=22+(s.streak>=2?4:0);s.shield=clamp(s.shield-damage,0,150);s.streak++;s.counters++;s.best=Math.max(s.best,s.streak);s.score+=90+s.streak*12;
  s.composure=Math.min(100,s.composure+2);result(s,{kind:'counter',message:'Clean counter. Shield −'+damage+'; composure +2.'});return true;
 }
 s.shield=clamp(s.shield-6,0,150);s.composure=clamp(s.composure-Math.ceil(a.damage*.62),0,100);s.streak=0;s.misses++;s.score+=20;
 result(s,{kind:'partial',message:'Partial response. Shield −6, but pressure reaches you.'});return true;
}
function timeout(s){
 const a=ATTACKS[s.attack];s.composure=clamp(s.composure-a.damage,0,100);s.streak=0;s.misses++;
 result(s,{kind:'miss',message:'Response window closed. Composure −'+a.damage+'.'});
}
export function advanceDuel(s,seconds){
 if(s.phase!=='playing'||!Number.isFinite(seconds)||seconds<=0)return false;
 let left=Math.min(seconds,DUEL_SECONDS);
 while(left>1e-8&&s.phase==='playing'){
   const step=Math.min(left,s.remaining,s.limit-s.elapsed);
   s.remaining=Math.max(0,s.remaining-step);s.elapsed+=step;left-=step;
   if(s.elapsed>=s.limit-1e-8){s.elapsed=s.limit;finish(s,false,'Time expired. The pressure shield remains standing.');break;}
   if(s.remaining<=1e-8){if(s.stage==='incoming')timeout(s);else if(s.stage==='result')incoming(s);else break;}
 }
 return true;
}

