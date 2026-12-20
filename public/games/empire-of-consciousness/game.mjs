import {N,HALL,GATE,START_CORE,ORDERS,ENDS,labels,buildings,heroes,research,PLAN,statusTile,start,why,act,moveCheck,move,holdCheck,hold,repairCheck,repair,next,objective} from './engine.mjs';
const $=id=>document.getElementById(id), cells=[];
let state=null,selected=HALL,mode='build',option='mine',unit=null,confirming=false,audioCtx,bus,muted=false,music=0,tickMusic=0;
const modes=[
 ['build','Build'],['train','Train / recruit'],['research','Research'],['move','Move / strike'],['guard','Guard'],['explore','Explore'],['repair','Repair'],['seal','Seal gate']
];
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x;};
const button=(text,fn,cls='')=>{const x=el('button',text,cls);x.type='button';x.addEventListener('click',fn);return x;};
const living=(i)=>state.units.find(u=>u.tile===i);
const enemy=(i)=>state.enemies.find(u=>u.tile===i);
const gridPos=i=>String.fromCharCode(65+i%N)+(Math.floor(i/N)+1);
const unitName=id=>state.units.find(u=>u.id===id);
const stockCost=(c={})=>Object.entries(c).map(([k,n])=>n+' '+labels[k]).join(' · ');
function readyAudio(){
 if(muted)return;
 try{
  if(!audioCtx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;audioCtx=new A();bus=audioCtx.createGain();bus.gain.value=.12;bus.connect(audioCtx.destination);}
  if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
 }catch{}
}
function note(hz,len=.16,amp=.4,type='sine'){
 if(muted||!audioCtx||audioCtx.state!=='running')return;
 const t=audioCtx.currentTime,o=audioCtx.createOscillator(),g=audioCtx.createGain();
 o.type=type;o.frequency.value=hz;g.gain.setValueAtTime(amp,t);g.gain.exponentialRampToValueAtTime(.001,t+len);
 o.connect(g).connect(bus);o.start(t);o.stop(t+len+.02);o.onended=()=>{o.disconnect();g.disconnect();};
}
function stopMusic(){clearInterval(music);music=0;tickMusic=0;}
function score(){
 if(music)return;
 const phrase=[0,7,3,10,0,5,8,5,2,9,5,12,0,3,7,0];
 music=setInterval(()=>{if(muted||!state||state.finished||confirming||document.hidden)return;
  const step=tickMusic++%phrase.length;note(110*Math.pow(2,phrase[step]/12),.39,.13,'triangle');if(step%4===0)note(55,.31,.13);
 },520);
}
function chooseTile(i,focus=false){
 selected=i;
 if(state.finished)return;
 const occupant=living(i);
 if(occupant&&mode==='guard')unit=occupant.id;
 paint();drawOrder();if(focus)cells[i].focus({preventScroll:true});
}
function grid(){
 const map=$('map'),rows=[];cells.length=0;
 for(let y=0;y<N;y++){
  const row=el('div','','gridrow');row.setAttribute('role','row');
  for(let x=0;x<N;x++){
   const i=x+y*N,b=button('',()=>chooseTile(i),'tile');
   b.dataset.tile=i;b.setAttribute('role','gridcell');
   const coord=el('small',gridPos(i),'coordinate'),symbol=el('span','','symbol'),ally=el('span','','ally'),foe=el('span','','enemy');
   coord.setAttribute('aria-hidden','true');symbol.setAttribute('aria-hidden','true');ally.setAttribute('aria-hidden','true');foe.setAttribute('aria-hidden','true');
   b.append(coord,symbol,ally,foe);row.append(b);cells.push(b);
   b.addEventListener('keydown',e=>{
    const key=e.key;let n=i;
    if(key==='ArrowLeft')n=x>0?i-1:i;else if(key==='ArrowRight')n=x<N-1?i+1:i;
    else if(key==='ArrowUp')n=y>0?i-N:i;else if(key==='ArrowDown')n=y<N-1?i+N:i;
    else return;e.preventDefault();chooseTile(n,true);
   });
  }
  rows.push(row);
 }
 map.replaceChildren(...rows);
}
function paint(){
 for(const t of state.tiles){
  const n=cells[t.id],b=state.structures[t.id],u=living(t.id),e=enemy(t.id);
  n.tabIndex=t.id===selected?0:-1;n.dataset.kind=t.kind;n.dataset.selected=String(t.id===selected);
  n.dataset.owned=String(t.owned);n.dataset.building=String(!!b);n.dataset.pending=String(!!b?.pending);n.dataset.enemy=String(!!e);
  n.setAttribute('aria-selected',String(t.id===selected));n.setAttribute('aria-label',statusTile(state,t.id));
  n.querySelector('.symbol').textContent=b?buildings[b.key].abbr:{rock:'▲',crystal:'✧',ruin:t.looted?'◇':'⌘',gate:'◎'}[t.kind]||'';
  const ally=n.querySelector('.ally'),foe=n.querySelector('.enemy');
  ally.textContent=u?heroes[u.key].glyph:'';ally.hidden=!u;ally.classList.toggle('both',!!u&&!!e);
  foe.textContent=e?'!':'';foe.hidden=!e;
 }
 $('tile-summary').textContent=statusTile(state,selected);
}
function selectMode(next){
 mode=next;
 if(mode==='build')option='mine';if(mode==='train')option='guardian';if(mode==='research')option='wards';
 if((mode==='guard'||mode==='move')&&!unitName(unit))unit=state.units[0]?.id;
 renderControls();
}
function choices(kind,group){
 const label=el('label',kind),control=el('select');control.id='order-choice';control.setAttribute('aria-label',kind);
 for(const [key,text] of group){const opt=el('option',text);opt.value=key;control.append(opt);}
 return {label,control};
}
function warning(){
 if(!state||confirming)return 'Finish or cancel the current confirmation.';
 if(mode==='move')return moveCheck(state,unit,selected);
 if(mode==='guard')return holdCheck(state,unit);
 if(mode==='repair')return repairCheck(state,selected);
 return why(state,mode,selected,option);
}
function drawOrder(){
 const body=$('order-body');body.replaceChildren();
 if(['build','train','research'].includes(mode)){
  const dictionary=mode==='build'?buildings:mode==='train'?heroes:research;
  const labelText=mode==='build'?'Building':mode==='train'?'Unit or hero':'Research study';
  const set=Object.entries(dictionary).filter(([key])=>key!=='hall').map(([key,o])=>[key,o.name]);
  const {label,control}=choices(labelText,set);control.value=option;
  const info=el('p',(dictionary[option]?.text||'')+' '+stockCost(dictionary[option]?.cost));
  control.addEventListener('change',()=>{option=control.value;info.textContent=dictionary[option].text+' '+stockCost(dictionary[option].cost);refreshWarning();});
  label.append(control);body.append(label,info);
 }else if(mode==='move'||mode==='guard'){
  const {label,control}=choices('Army unit',state.units.map(u=>[u.id,u.name+' · '+gridPos(u.tile)+(u.spent?' · acted':' · ready')]));
  if(!unitName(unit))unit=state.units[0]?.id;control.value=String(unit);
  control.addEventListener('change',()=>{unit=Number(control.value);refreshWarning();});
  label.append(control);body.append(label,el('p',mode==='move'?'Use the selected tile as destination, or strike an adjacent enemy.':'Guard, recover up to 2 HP and counter the next adjacent raid.'));
 }else body.append(el('p',mode==='explore'?'Enter the selected named ruin with a ready unit already there. Costs Energy; yields one Ancient Artifact.':
  mode==='repair'?'Selected building: restore up to 10 HP for 8 Gold and 3 Light.':
  'Spend 2 Ancient Artifacts, 12 Energy and 9 Light once the Titan is defeated and a hero stands beside the gate.'));
 refreshWarning();
}
function refreshWarning(){
 const w=warning();$('order-note').textContent=w||'Ready to issue · '+statusTile(state,selected).split(' · ')[0];
 $('issue').disabled=!!w;
 $('issue').textContent=mode==='seal'?'Seal the Mirror Gate':'Issue '+modes.find(x=>x[0]===mode)[1]+' order';
}
function renderControls(){
 for(const b of $('modes').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 drawOrder();
}
function render(){
 const s=state;
 $('campaign').dataset.cycle=s.cycle;$('campaign').dataset.phase=s.finished?(s.won?'victory':'defeat'):'active';
 $('campaign').dataset.scouted=s.scouted;$('campaign').dataset.trained=s.trained;$('campaign').dataset.defeated=s.defeated;
 $('cycle').textContent='Cycle '+Math.min(s.cycle,ENDS)+' / '+ENDS;$('orders').textContent=s.orders+' / '+ORDERS+' orders';
 $('hall').textContent=(s.structures[HALL]?.hp||0)+' / '+START_CORE+' Hall HP';
 $('stock').replaceChildren(...Object.entries(s.stock).map(([key,value])=>{const n=el('span',labels[key]+' '+value);n.id='stock-'+key;return n;}));
 $('objective').textContent=objective(s);$('next').disabled=s.finished||confirming;
 $('live').textContent=s.last;$('log').replaceChildren(...s.log.map(t=>el('li',t)));
 $('army').replaceChildren(...s.units.map(u=>{
  const b=button(u.name+' · '+gridPos(u.tile)+' · '+u.hp+'/'+u.max+' HP'+(u.spent?' · acted':' · ready'),()=>{
    unit=u.id;selected=u.tile;selectMode('move');paint();
  },'army-button');b.dataset.unit=u.key;b.disabled=s.finished;return b;
 }));
 const soon=PLAN.find(h=>h.turn>s.cycle);
 $('raid').textContent=soon?'Next raid: '+soon.name+' at '+gridPos(soon.tile)+' in cycle '+soon.turn+'.':'No additional scheduled raids before the siege deadline.';
 paint();renderControls();
 if(s.finished){stopMusic();$('live').append(document.createTextNode(' '),button('Found another kingdom',newGame,'primary'));}
}
function issue(){
 if(warning())return;
 const old=state.structures[HALL]?.hp;
 const ok=mode==='move'?move(state,unit,selected):mode==='guard'?hold(state,unit):mode==='repair'?repair(state,selected):act(state,mode,selected,option);
 if(!ok)return;
 if(state.finished)note(state.won?784:165,.6,.45,'triangle');else note(mode==='move'?280:mode==='build'?370:510,.20,.35);
 render();
 if(old!==(state.structures[HALL]?.hp))flash();
}
function flash(){
 const map=$('map');map.classList.remove('hitflash');void map.offsetWidth;map.classList.add('hitflash');
}
function advance(){
 if(confirming||state.finished)return;
 const hp=state.structures[HALL]?.hp,current=state.defeated;
 if(next(state)){note(state.finished?185:294,.27,.34,'triangle');render();if(hp!==state.structures[HALL]?.hp||current<state.defeated)flash();}
}
function newGame(){
 stopMusic();readyAudio();state=start();selected=HALL;unit=state.units[0].id;confirming=false;mode='build';option='mine';
 $('start-panel').hidden=true;$('campaign').hidden=false;grid();render();score();cells[selected].focus({preventScroll:true});
}
$('modes').replaceChildren(...modes.map(([id,label])=>{const b=button(label,()=>selectMode(id));b.dataset.mode=id;return b;}));
$('start').addEventListener('click',newGame);$('next').addEventListener('click',advance);$('issue').addEventListener('click',issue);
$('mute').addEventListener('click',()=>{
 muted=!muted;$('mute').textContent=muted?'Unmute':'Mute';$('mute').setAttribute('aria-pressed',String(muted));
 if(!muted)readyAudio();if(bus)bus.gain.setValueAtTime(muted?0:.12,audioCtx.currentTime);
});
$('restart').addEventListener('click',()=>{
 if(state.finished){newGame();return;}
 confirming=true;render();$('live').replaceChildren(document.createTextNode('Restart and lose this campaign? '),
 button('Keep campaign',()=>{confirming=false;render();}),button('Restart kingdom',newGame));
});
$('full').hidden=typeof document.documentElement.requestFullscreen!=='function';
$('full').addEventListener('click',async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
 catch{$('live').textContent='Full screen is unavailable on this browser.';}
});
document.addEventListener('fullscreenchange',()=>{$('full').textContent=document.fullscreenElement?'Exit full screen':'Full screen';});
window.addEventListener('pagehide',stopMusic);
