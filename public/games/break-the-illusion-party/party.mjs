import {card,create,host,proceed,reveal,seal,startBallots,vote,winners} from './deck.mjs';
const $=id=>document.getElementById(id), root=$('board'), greetings=Array.from({length:6},(_,i)=>'Player '+(i+1));
let g=null,names=[...greetings],count=3,rotation=0,muted=true,audio;
rotation=Math.floor(Math.random()*6);
const el=(tag,txt,cls)=>{
 const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;
};
function button(txt,call,primary=false){
 const b=el('button',txt,primary?'primary':'');b.type='button';b.addEventListener('click',call);return b;
}
const say=m=>$('notice').textContent=m;
function bell(freq){
 if(muted)return;
 try{audio??=new AudioContext();void audio.resume();const t=audio.currentTime,o=audio.createOscillator(),v=audio.createGain();
 o.type='triangle';o.frequency.value=freq;v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(.067,t+.018);v.gain.exponentialRampToValueAtTime(.0001,t+.24);
 o.connect(v);v.connect(audio.destination);o.start();o.stop(t+.26)}catch{}
}
function setup(){
 const f=el('form',undefined,'setup'),h=el('h2','Open the Lantern Table'),p=el('p','Choose three to six people in the same room. Share this device one turn at a time.'),line=el('div',undefined,'form-line'),label=el('label','Number of players '),select=el('select');
 select.setAttribute('aria-label','Number of players');
 for(let i=3;i<=6;i++){const o=el('option',String(i));o.value=String(i);o.selected=i===count;select.append(o)}
 label.append(select);line.append(label);
 const grid=el('div',undefined,'seats');
 for(let i=0;i<count;i++){
  const seat=el('div',undefined,'seat'),l=el('label','Seat '+(i+1)),input=el('input');
  input.value=names[i];input.maxLength=22;input.required=true;input.name='seat'+i;input.id='seat'+i;input.autocomplete='off';
  l.htmlFor=input.id;input.oninput=()=>{names[i]=input.value};seat.append(l,input);grid.append(seat);
 }
 const start=el('button','Start match','primary');start.type='submit';
 f.append(h,p,line,grid,start);
 select.onchange=()=>{count=Number(select.value);render();$('board').querySelector('select').focus()};
 f.onsubmit=e=>{e.preventDefault();const value=create(names.slice(0,count),rotation);if(!value){say('Use a different name for each player.');return}
  g=value;bell(485);render()};
 root.append(f);
}
function header(){
 const h=el('div',undefined,'bar'),title=el('span','ROUND '+(g.index+1)+' / '+g.rounds+' · '+g.players.length+' players','eyebrow');
 const restart=button('Restart table',()=>$('restart').showModal());h.append(title,restart);root.append(h);
}
function describe(compact=false){
 const c=card(g),section=el('div',undefined,'card');
 section.append(el('span',c.kind==='Truth'?'TRUTH CHALLENGE':'PERSPECTIVE CHALLENGE','eyebrow'),el('h2',c.title));
 if(c.role)section.append(el('p','Your role: '+c.role,'callout'));
 section.append(el('p',c.scene));
 const paths=el('div',undefined,'paths');
 paths.append(el('span','A · '+c.a,'path'),el('span','B · '+c.b,'path'));section.append(paths);
 if(!compact)section.append(el('p',c.twist,'callout'));
 return section;
}
function handoff(whose,label,go){
 const n=el('div',undefined,'privacy'),back=el('div',undefined,'seal-backed'),title=el('h2','Pass to '+whose);
 back.setAttribute('aria-hidden','true');n.append(back,title,el('p',label),button('I’m '+whose,go,true));root.append(n);
}
function pair(legend,name,a,b){
 const set=el('fieldset');set.append(el('legend',legend));
 for(const [v,text] of [['a',a],['b',b]]){
  const l=el('label',undefined,'pick'),r=el('input');r.type='radio';r.name=name;r.value=v;r.required=true;
  l.append(r,document.createTextNode(text));set.append(l);
 }
 return set;
}
function ballot(type){
 const f=el('form'),c=card(g),isKeeper=type==='keeper';
 root.append(describe(true));
 f.append(pair(isKeeper?'Which path do you seal?':'Which path would you take?','personal','Path A · '+c.a,'Path B · '+c.b));
 if(!isKeeper){
  f.append(pair('Which path did the Keeper seal?','guess','Keeper chose A','Keeper chose B'));
  const wrapper=el('fieldset'),l=el('label','Player to nominate '),s=el('select');wrapper.append(el('legend','Give one Spark for a useful point'));
  const empty=el('option','Choose someone else');empty.value='';s.append(empty);s.required=true;s.name='nominate';
  g.players.forEach((name,p)=>{if(p!==g.active){const o=el('option',name);o.value=String(p);s.append(o)}});
  l.append(s);wrapper.append(l);f.append(wrapper);
 }
 const submit=el('button',isKeeper?'Seal private choice':'Lock private ballot','primary');submit.type='submit';f.append(submit);
 f.onsubmit=e=>{
  e.preventDefault();
  const data=new FormData(f),good=isKeeper?seal(g,data.get('personal')):vote(g,g.active,data.get('personal'),data.get('guess'),Number(data.get('nominate')));
  if(good){bell(320);render()}
 };
 root.append(f);
}
function scoreboard(withDelta){
 const list=el('ol',undefined,'score');
 const order=g.players.map((_,i)=>i).sort((a,b)=>g.scores[b]-g.scores[a]||a-b);
 for(const p of order){
  const row=el('li'),label=el('span',g.players[p]),points=el('b',g.scores[p]+' Sparks');
  if(withDelta){
   const last=g.last,d=last.delta[p],reasons=[];
   if(last.read[p])reasons.push('read +'+last.read[p]);
   if(last.clarity[p])reasons.push('nomination +'+last.clarity[p]);
   if(p===host(g)&&last.outside)reasons.push('dissent bonus +'+Math.min(2,last.outside));
   label.append(el('small','+'+d+' this round'+(reasons.length?' · '+reasons.join(' · '):'')));
  }
  row.append(label,points);list.append(row);
 }
 root.append(list);
}
function update(next){g.phase=next;render()}
function render(){
 root.replaceChildren();say('');
 if(!g){setup();return}
 if(g.phase!=='finished')header();
 const c=card(g),keeper=g.players[host(g)];
 switch(g.phase){
 case 'reveal-card':
  root.append(describe(),el('p','Lantern Keeper: '+keeper+'. No vote has been recorded.','muted'),
   button('Pass to the Keeper',()=>update('host-handoff'),true));break;
 case 'host-handoff':handoff(keeper,'Hand over the device. The Keeper chooses alone, then returns it to the table.',()=>update('host-ballot'));break;
 case 'host-ballot':ballot('keeper');break;
 case 'debate':
  root.append(describe(),el('h3','Open the discussion'),el('p','Take turns making the strongest case for either path. The Keeper can defend both sides without giving away their answer.'),
   button('Start secret voting',()=>{if(startBallots(g))render()},true));break;
 case 'voter-handoff':
  handoff(g.players[g.active],g.votes.length+' / '+(g.players.length-1)+' ballots sealed. Pass the device face down or turn the screen away.',()=>update('voter-ballot'));break;
 case 'voter-ballot':ballot('player');break;
 case 'sealed':
  root.append(el('h2','All ballots sealed'),el('p','Return the device to the table. Only the Keeper’s sealed path and scoring summaries are shown.'),
   button('Reveal the round',()=>{if(reveal(g)){bell(620);render()}},true));break;
 case 'results':
  root.append(el('h2','The Keeper chose Path '+g.last.chosen.toUpperCase()),el('p',g.last.chosen==='a'?c.a:c.b,'callout'));
  scoreboard(true);
  root.append(button(g.index+1===g.rounds?'See final standings':'Draw the next card',()=>{if(proceed(g)){bell(g.phase==='finished'?740:490);render()}},true));break;
 case 'finished':{
  const win=winners(g),n=win.map(i=>g.players[i]).join(' and ');
  root.append(el('span','THE FINAL LANTERN','eyebrow'),el('h2',win.length===1?n+' wins':n+' share the win'),
  el('p',g.rounds+' completed rounds. No path was scored as morally correct.','muted'));scoreboard(false);
  root.append(button('Play another match',()=>{rotation=(rotation+1)%6;g=null;render();root.focus()},true));break;
 }
 }
 root.focus();
}
$('rules-button').onclick=()=>$('rules').showModal();
$('restart').addEventListener('close',()=>{if($('restart').returnValue==='restart'){g=null;render();root.focus()}$('restart').returnValue=''});
$('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'Sound off':'Sound on';$('sound').setAttribute('aria-pressed',String(!muted));bell(535)};
const full=()=>document.fullscreenElement||document.body.dataset.focus==='true';
function fullUI(){$('view').setAttribute('aria-pressed',String(Boolean(full())));$('view').textContent=full()?'Exit full screen':'Full screen'}
$('view').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();else if(full())delete document.body.dataset.focus;
 else try{await document.documentElement.requestFullscreen()}catch{document.body.dataset.focus='true'}fullUI();
};
document.addEventListener('fullscreenchange',fullUI);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.dataset.focus==='true'&&!document.querySelector('dialog[open]')){delete document.body.dataset.focus;fullUI()}});
render();
