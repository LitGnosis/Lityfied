import {catalogue} from './cards.mjs';
export const MAX={health:24,energy:8,board:4,hand:7,deck:12,copies:2};
const other = seat=>1-seat;
function note(s,message){s.history.unshift(message);s.history=s.history.slice(0,22);}
const title=(s,i)=>s.localDuel?'Player '+(i+1):i===0?'You':'CPU';
const combatName=(s,i)=>s.localDuel?'Player '+(i+1)+'’s Oracle':i===0?'your Oracle':'CPU Oracle';
export function validDeck(deck){
  return Array.isArray(deck)&&deck.length===MAX.deck&&deck.every(id=>catalogue[id])&&new Set(deck).size>=7&&
    deck.every(id=>deck.filter(card=>card===id).length<=MAX.copies)&&deck.filter(id=>catalogue[id].kind==='unit').length>=7;
}
function shuffled(ids,random){
  const copy=ids.slice();
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
  return copy;
}
function stateFor(deck,random){return {deck:shuffled(deck,random),hand:[],field:[],health:MAX.health,energy:0,maximum:0,fatigue:0,armed:null,prevClass:null,combo:false};}
export function match(one,two,random=Math.random,{localDuel=false}={}){
  if(!validDeck(one)||!validDeck(two))throw new Error('Invalid deck');
  const s={localDuel:localDuel===true,seats:[stateFor(one,random),stateFor(two,random)],turn:0,phase:'active',winner:null,round:1,id:0,history:[],effect:'',moves:0};
  for(let n=0;n<3;n++){draw(s,0);draw(s,1);}
  openTurn(s);note(s,'Duel opened. Defeat the opposing Oracle.');return s;
}
function conclude(s){
  const [me,cpu]=s.seats;
  if(me.health>0&&cpu.health>0)return;
  s.phase='finished';s.winner=me.health<=0&&cpu.health<=0?null:me.health>0?0:1;
  s.effect='finish';note(s,s.winner===null?'The duel is a draw.':s.localDuel?'Player '+(s.winner+1)+' wins the duel.':s.winner===0?'Victory. You broke the CPU Oracle’s seal.':'Defeat. The CPU Oracle broke your seal.');
}
function draw(s,i){
  const p=s.seats[i],id=p.deck.shift();
  if(!id){p.fatigue++;p.health-=p.fatigue;note(s,title(s,i)+' took '+p.fatigue+' fatigue damage from an empty deck.');conclude(s);return;}
  if(p.hand.length<MAX.hand)p.hand.push({id,iid:++s.id});
  else note(s,title(s,i)+' had a full hand and discarded '+catalogue[id].name+'.');
}
function openTurn(s){
  const p=s.seats[s.turn];p.maximum=Math.min(MAX.energy,p.maximum+1);p.energy=p.maximum;p.prevClass=null;p.combo=false;
  p.field.forEach(u=>{u.ready=true;u.boost=0;});draw(s,s.turn);
}
export function end(s,i){
  if(s.phase!=='active'||s.turn!==i)return false;
  s.seats[i].field.forEach(u=>{u.boost=0;});
  s.turn=other(i);if(s.turn===0)s.round++;
  s.effect='';openTurn(s);return true;
}
export const power=u=>u.attack+(u.boost||0);
export function targets(s,i,card){
  if(card.kind!=='action')return [];
  const a=s.seats[i],b=s.seats[other(i)];
  return card.effect==='bolt'?[{seat:other(i),uid:null},...b.field.map(u=>({seat:other(i),uid:u.iid}))]:
    card.effect==='pierce'?b.field.map(u=>({seat:other(i),uid:u.iid})):card.effect==='evolve'?a.field.map(u=>({seat:i,uid:u.iid})):null;
}
export function canPlay(s,i,ref){
  if(s.phase!=='active'||s.turn!==i)return false;
  const p=s.seats[i],h=p.hand.find(a=>a.iid===ref);
  if(!h)return false;
  const c=catalogue[h.id],options=targets(s,i,c);
  return p.energy>=c.cost&&(c.kind!=='unit'||p.field.length<MAX.board)&&
    (!c.effect?.startsWith('counter')||!p.armed)&&(options===null||c.kind==='unit'||options.length>0);
}
function prune(s){for(const p of s.seats)p.field=p.field.filter(u=>u.health>0);conclude(s);}
function strip(u){u.traits=u.traits.filter(x=>x!=='ward');}
function wound(u,amount){
  if(amount<=0)return;
  if(u.traits.includes('ward')){strip(u);return;}
  u.health-=amount;
}
const tmatch=(a,b)=>a?.seat===b?.seat&&a?.uid===b?.uid;
export function cast(s,i,ref,target=null){
  if(!canPlay(s,i,ref))return false;
  const p=s.seats[i],opp=s.seats[other(i)],h=p.hand.find(a=>a.iid===ref),c=catalogue[h.id];
  const options=targets(s,i,c);
  if(c.kind==='action'&&options!==null&&!options.some(x=>tmatch(x,target)))return false;
  p.energy-=c.cost;p.hand.splice(p.hand.indexOf(h),1);s.moves++;
  note(s,title(s,i)+(c.kind==='unit'?' summoned ':' played ')+c.name+'.');s.effect=c.cls;
  if(c.kind==='action'&&!c.effect.startsWith('counter')&&opp.armed==='counterSpell'){
    opp.armed=null;p.prevClass=null;note(s,'False Door cancelled '+c.name+'.');s.effect='counter';return true;
  }
  if(!p.combo&&p.prevClass===c.cls){p.energy=Math.min(MAX.energy,p.energy+1);p.combo=true;note(s,c.cls+' combination restored 1 energy.');}
  p.prevClass=c.cls;
  if(c.kind==='unit'){
    p.field.push({iid:h.iid,id:c.id,attack:c.attack,health:c.health,traits:[...c.traits],ready:c.traits.includes('rush'),boost:0});
    if(c.arrive==='draw')draw(s,i);
    if(c.arrive==='heal')p.health=Math.min(MAX.health,p.health+2);
    if(c.arrive==='disarm')for(const u of opp.field)strip(u);
    if(c.arrive==='rally')for(const u of p.field)if(u.iid!==h.iid)u.boost++;
    if(c.arrive==='renew'){const u=p.field.find(u=>u.iid!==h.iid);if(u)u.health++;}
  } else {
    const unit=target?.uid===null?null:s.seats[target?.seat]?.field.find(u=>u.iid===target.uid);
    if(c.effect==='draw2'){draw(s,i);if(s.phase==='active')draw(s,i);}
    if(c.effect==='heal'){p.health=Math.min(MAX.health,p.health+3);draw(s,i);}
    if(c.effect==='bolt'){if(unit)wound(unit,2);else opp.health-=2;}
    if(c.effect==='pierce'){strip(unit);wound(unit,4);}
    if(c.effect==='rally'){p.field.forEach(u=>u.boost++);draw(s,i);}
    if(c.effect==='evolve'){unit.attack++;unit.health+=2;}
    if(c.effect.startsWith('counter'))p.armed=c.effect;
  }
  prune(s);return true;
}
export function attackTargets(s,i,ref){
  if(s.phase!=='active'||s.turn!==i||!s.seats[i].field.some(u=>u.iid===ref&&u.ready))return [];
  const opponent=other(i),f=s.seats[opponent].field, guards=f.filter(u=>u.traits.includes('guard'));
  return guards.length?guards.map(u=>({seat:opponent,uid:u.iid})):[{seat:opponent,uid:null},...f.map(u=>({seat:opponent,uid:u.iid}))];
}
export function attack(s,i,ref,target){
  if(!attackTargets(s,i,ref).some(x=>tmatch(x,target)))return false;
  const u=s.seats[i].field.find(a=>a.iid===ref),opp=s.seats[other(i)],v=opp.field.find(a=>a.iid===target.uid);
  u.ready=false;s.moves++;s.effect='strike';let damage=power(u);
  if(v){wound(v,damage);wound(u,power(v));note(s,catalogue[u.id].name+' attacked '+catalogue[v.id].name+'.');}
  else{
    if(opp.armed==='counterHit'){opp.armed=null;damage=Math.max(0,damage-3);note(s,'Candle Ward blocked up to 3 attack damage.');s.effect='counter';}
    opp.health-=damage;note(s,catalogue[u.id].name+' dealt '+damage+' to '+combatName(s,other(i))+'.');
  }
  prune(s);return true;
}
export function aiAction(s){
  if(s.localDuel||s.phase!=='active'||s.turn!==1)return null;
  const p=s.seats[1],opp=s.seats[0];
  for(const unit of p.field){
    const options=attackTargets(s,1,unit.iid);
    if(options.some(x=>x.uid===null)&&power(unit)>=opp.health)return {kind:'attack',ref:unit.iid,target:options.find(x=>x.uid===null)};
  }
  const legal=p.hand.filter(h=>canPlay(s,1,h.iid)).map(h=>{
    const c=catalogue[h.id],list=targets(s,1,c);let aim=null,score=c.kind==='unit'?3+c.cost*.44:2;
    if(c.effect==='bolt'||c.effect==='pierce'){
      const strong=opp.field.filter(u=>!u.traits.includes('ward')||c.effect==='pierce').sort((a,b)=>b.attack-a.attack);
      const kill=strong.find(u=>u.health<=(c.effect==='bolt'?2:4));
      aim=kill?{seat:0,uid:kill.iid}:list?.[0];score=kill?7.5:1.5;
      if(c.effect==='bolt'&&opp.health<=2){aim={seat:0,uid:null};score=20;}
    } else if(c.effect==='evolve'){aim=list?.[0];score=4;}
    else if(c.effect==='heal')score=p.health<14?7:1;
    else if(c.effect==='rally')score=p.field.filter(u=>u.ready).length>=2?7:1;
    else if(c.effect?.startsWith('counter'))score=p.health<12?5:1;
    else if(c.effect==='draw2')score=p.hand.length<=3?4.2:1.3;
    if(p.prevClass===c.cls&&!p.combo)score+=1.35;
    if(c.traits?.includes('guard')&&p.health<10)score+=3;
    return {kind:'cast',ref:h.iid,target:aim,score};
  }).sort((a,b)=>b.score-a.score);
  if(legal.length&&legal[0].score>=4.1)return legal[0];
  for(const u of p.field){
    const opts=attackTargets(s,1,u.iid);
    if(!opts.length)continue;
    const kill=opts.find(t=>{const v=opp.field.find(x=>x.iid===t.uid);return v&&!v.traits.includes('ward')&&power(u)>=v.health&&power(v)<u.health;});
    const aim=kill||opts.find(x=>x.uid===null)||opts[0];
    return {kind:'attack',ref:u.iid,target:aim};
  }
  return legal[0]||{kind:'end'};
}
export function runAI(s){
  const a=aiAction(s);if(!a)return false;
  if(a.kind==='cast')return cast(s,1,a.ref,a.target);
  if(a.kind==='attack')return attack(s,1,a.ref,a.target);
  return end(s,1);
}
