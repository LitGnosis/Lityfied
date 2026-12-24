export const WIDTH=960,HEIGHT=640,MATCH=60,RECHARGE=2.5;
const BOT_COLORS=['#bda1ff','#65e5e8','#ff9eba','#88eba4'];
const BOT_NAMES=['Vesper','Cipher','Echo','Nyx'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function normalized(x,y){const length=Math.hypot(x,y);return length>1e-8?{x:x/Math.max(1,length),y:y/Math.max(1,length)}:{x:0,y:0}}
function orbAt(rng){return {x:32+rng()*(WIDTH-64),y:32+rng()*(HEIGHT-64),value:rng()<.1?3:1,phase:rng()*Math.PI*2}}
function agent(x,y,name,color,start=12){return {x,y,name,color,aura:start,score:0,cooldown:0,dash:0,shield:0,dir:{x:1,y:0}}}
export function radius(a){return 13+Math.min(52,Math.sqrt(Math.max(0,a.aura))*3.5)}
export function createMatch(rng=Math.random){
 const player=agent(WIDTH*.5,HEIGHT*.5,'YOU','#f6d780'),bots=[[120,140],[840,140],[120,500],[840,500]].map(([x,y],i)=>agent(x,y,BOT_NAMES[i],BOT_COLORS[i],9+i));
 return {time:MATCH,player,bots,orbs:Array.from({length:44},()=>orbAt(rng)),events:[],ended:false,rng};
}
function movement(a,dir,dt){const s=(a.dash>0?440:145)/(1+Math.max(0,a.aura-12)*.003);if(Math.hypot(dir.x,dir.y)>.02)a.dir=normalized(dir.x,dir.y);const d=a.dash>0?a.dir:dir;const r=radius(a);a.x=clamp(a.x+d.x*s*dt,r,WIDTH-r);a.y=clamp(a.y+d.y*s*dt,r,HEIGHT-r)}
function dodge(a){if(a.cooldown>0)return false;a.dash=.24;a.shield=Math.max(a.shield,.33);a.cooldown=RECHARGE;return true}
function botDirection(a,s){
 const rivals=[s.player,...s.bots].filter(b=>a!==b);let dx=0,dy=0;
 const threat=rivals.filter(b=>b.aura>a.aura+4).sort((b,c)=>distance(a,b)-distance(a,c))[0];
 if(threat&&distance(a,threat)<radius(threat)+radius(a)+68){dx+=2*(a.x-threat.x)/Math.max(1,distance(a,threat));dy+=2*(a.y-threat.y)/Math.max(1,distance(a,threat));if(distance(a,threat)<radius(threat)+radius(a)+26 && a.cooldown===0)dodge(a)}
 const nearest=s.orbs.slice().sort((b,c)=>distance(a,b)-distance(a,c))[0];
 if(nearest){const d=Math.max(1,distance(a,nearest));dx+=(nearest.x-a.x)/d;dy+=(nearest.y-a.y)/d}
 if(a.x<80)dx+=.45;if(a.x>WIDTH-80)dx-=.45;if(a.y<80)dy+=.45;if(a.y>HEIGHT-80)dy-=.45;
 return normalized(dx,dy);
}
function resetTimers(a,dt){a.cooldown=Math.max(0,a.cooldown-dt);a.dash=Math.max(0,a.dash-dt);a.shield=Math.max(0,a.shield-dt)}
function collect(a,s){
 const r=radius(a);
 for(let i=s.orbs.length-1;i>=0;i--){const o=s.orbs[i];if(distance(a,o)<r+(o.value===3?9:5)){a.aura=Math.min(220,a.aura+o.value);a.score+=o.value*10;s.orbs[i]=orbAt(s.rng);if(a===s.player)s.events.push({type:'pickup',value:o.value,x:o.x,y:o.y})}}
}
function contact(a,b,s){
 let d=distance(a,b),need=(radius(a)+radius(b))*.86;if(d>=need)return;
 const nx=d>1e-6?(a.x-b.x)/d:1,ny=d>1e-6?(a.y-b.y)/d:0;
 if(a.dash<=0&&b.dash<=0){let push=(need-d)*.5;for(const [x,k] of [[a,1],[b,-1]]){const r=radius(x);x.x=clamp(x.x+nx*push*k,r,WIDTH-r);x.y=clamp(x.y+ny*push*k,r,HEIGHT-r)}}
 if(a.shield>0||b.shield>0)return;
 const big=a.aura>b.aura?a:b,small=big===a?b:a;
 if(big.aura<small.aura+4)return;
 const loss=Math.min(7,Math.max(0,small.aura-5));if(!loss)return;
 small.aura-=loss;big.aura=Math.min(220,big.aura+Math.floor(loss/2));small.shield=1.2;big.shield=.3;
 if(small===s.player)s.events.push({type:'drain',value:loss,x:small.x,y:small.y});
}
export function step(s,input={},dt=1/60){
 if(s.ended||!Number.isFinite(dt)||dt<=0)return s;
 dt=Math.min(dt,.05);s.events=[];s.time=Math.max(0,s.time-dt);
 const all=[s.player,...s.bots];
 for(const a of all)resetTimers(a,dt);
 const p=s.player,dir=normalized(Number.isFinite(input.x)?clamp(input.x,-1,1):0,Number.isFinite(input.y)?clamp(input.y,-1,1):0);
 if(Math.hypot(dir.x,dir.y)>.02)p.dir={...dir};
 if(input.dodge&&dodge(p))s.events.push({type:'dodge',x:p.x,y:p.y});
 movement(p,dir,dt);
 for(const a of s.bots)movement(a,botDirection(a,s),dt);
 for(const a of all)collect(a,s);
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)contact(all[i],all[j],s);
 if(s.time<=.00001){s.time=0;s.ended=true;s.events.push({type:'end'})}
 return s;
}

// Adult invitation duel: same movement, shield, pickup and contact mechanics;
// host-local only. No bots, cloud ranking, persistence, or trusted rewards.
export function createDuel(rng=Math.random){
 const player=agent(220,HEIGHT/2,'HOST','#f6d780'),rival=agent(WIDTH-220,HEIGHT/2,'GUEST','#bda1ff');
 return {time:MATCH,player,bots:[rival],orbs:Array.from({length:44},()=>orbAt(rng)),events:[],ended:false,rng};
}
export function stepDuel(s,inputs=[],dt=1/30){
 if(s.ended||!Number.isFinite(dt)||dt<=0)return s;
 dt=Math.min(dt,.05);s.events=[];s.time=Math.max(0,s.time-dt);
 const all=[s.player,s.bots[0]];
 for(let i=0;i<all.length;i++){
  const a=all[i],input=inputs[i]||{},dir=normalized(Number.isFinite(input.x)?clamp(input.x,-1,1):0,Number.isFinite(input.y)?clamp(input.y,-1,1):0);
  resetTimers(a,dt);if(input.dodge===true)dodge(a);movement(a,dir,dt);
 }
 for(const a of all)collect(a,s);
 contact(all[0],all[1],s);
 if(s.time<=.00001){s.time=0;s.ended=true}
 return s;
}
export function duelSnapshot(s){
 return {time:s.time,ended:s.ended,players:[s.player,s.bots[0]].map(({x,y,aura,score,dash,shield,cooldown})=>({x,y,aura,score,dash:dash>0,shield:shield>0,cooldown})),orbs:s.orbs.map(({x,y,value})=>({x,y,value}))};
}
