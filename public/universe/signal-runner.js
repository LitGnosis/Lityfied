(() => {
  'use strict';
  const p=window.ArchitectProgress, by=id=>document.getElementById(id);
  const canvas=by('course'), c=canvas.getContext('2d'), start=by('start'), pause=by('pause'), sector=by('sector'), trail=by('trail'), status=by('status'), cue=by('cue'), pace=by('pace'), lock=by('lock');
  const laneButtons=[...document.querySelectorAll('[data-lane]')];
  const keyboardControls=new Set([start,pause,lock,...laneButtons]);
  if(!c || !p){status.textContent='Canvas or game scripts unavailable.';start.disabled=true;return;}
  p.sectors.forEach((name,index)=>sector.add(new Option(name,index)));
  const colors=['#c388ff','#ffd275','#70f1ff','#ff8274','#f7f4ff'], laneNames=['Left','Center','Right'];
  const patterns=[[1,0,2,1,2,0],[0,2,1,0,1,2],[2,0,1,2,1,0],[0,1,2,2,0,1],[2,1,0,2,0,1]];
  let mode='ready', lane=1, run, elapsed=0, last=null, frame=0;
  function trails(){
    const count=p.objectiveCount(p.read().ids), selected=Number(trail.value);
    trail.replaceChildren();
    p.ranks.forEach(([min,,title],index)=>{const o=new Option(count>=min ? title : `${title} · ${min} objectives`,index);o.disabled=count<min;trail.add(o);});
    trail.value=trail.options[selected]&&!trail.options[selected].disabled?String(selected):'0';
  }
  function draw(){
    const g=c.createLinearGradient(0,0,0,380);g.addColorStop(0,'#18142c');g.addColorStop(1,'#362046');c.fillStyle=g;c.fillRect(0,0,720,380);
    for(let i=0;i<20;i++){const h=28+(i*37)%118;c.fillStyle=i%3?'#302544':'#594471';c.fillRect(i*38,151-h,26,h);}
    for(let i=0;i<3;i++){c.fillStyle=i%2?'#2e2444':'#241b39';c.fillRect(112+i*166,151,164,229);}
    for(const x of [112,278,444,610]){c.strokeStyle='#80639a';c.beginPath();c.moveTo(x,151);c.lineTo(x,380);c.stroke();}
    const color=colors[Number(trail.value)]||colors[0];
    if(run && run.row<6){
      const ratio=run.untimed ? 0.65 : Math.min(1,elapsed/run.interval), y=28+ratio*292, target=run.path[run.row], hazard=(target+1+(run.row%2))%3;
      c.font='bold 28px system-ui';c.textAlign='center';c.fillStyle='#ffdc7c';c.fillText('◆',195+target*166,y);
      c.fillStyle='#ff8095';c.fillText('×',195+hazard*166,y);
    }
    const x=195+lane*166;c.fillStyle=color;c.beginPath();c.moveTo(x,303);c.lineTo(x-16,336);c.lineTo(x+16,336);c.closePath();c.fill();c.fillRect(x-3,340,6,21);
  }
  function paintLane(){
    laneButtons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.lane)===lane)));
  }
  function move(next){if(mode!=='running')return;lane=Math.max(0,Math.min(2,next));paintLane();draw();}
  function announce(){
    const target=run.path[run.row], hazard=(target+1+(run.row%2))%3;
    cue.textContent=`Relay ${run.row+1} of 6. Signal: ${laneNames[target]}. Interference: ${laneNames[hazard]}.`;
  }
  function stop(label){
    // Transfer focus before disabling the currently focused action on either outcome.
    mode='finished';start.textContent='Restart run';
    if(document.activeElement===pause||document.activeElement===lock)start.focus({preventScroll:true});
    pause.disabled=true;lock.disabled=true;sector.disabled=false;pace.disabled=false;
    cue.textContent='';
    if(!label){
      const count=run.score, ids=['finish',...(count===6?['signals']:[]),...(run.hits===0?['clean']:[]),...(run.flow?['flow']:[])];
      const saved=p.record(...ids.map(id=>`runner:${run.sector}:${id}`));
      label=`Sector complete. ${count}/6 signals, ${run.hits} hit${run.hits===1?'':'s'}. ${saved?'Local objectives saved.':'Storage unavailable; objectives not saved.'}`;
      trails();
    }
    status.textContent=label;draw();
  }
  function tick(now){
    if(mode!=='running')return;
    if(last!==null)elapsed+=Math.min(100,now-last);
    last=now;
    if(elapsed>=run.interval) advance();
    if(mode==='running'){draw();frame=requestAnimationFrame(tick);}
  }
  function advance(){
    if(mode!=='running')return;
    const target=run.path[run.row], hazard=(target+1+(run.row%2))%3;
    if(lane===target){run.score++;run.miss=0;}else{run.miss++;if(run.miss>=2)run.flow=false;}
    if(lane===hazard)run.hits++;
    run.row++;elapsed=0;
    if(run.hits>=3){stop('Signal lost after three hits. Restart to try again.');return;}
    if(run.row===6){stop();return;}
    announce();
    if(run.untimed)draw();
  }
  function begin(){
    cancelAnimationFrame(frame);const i=Number(sector.value);
    run={sector:i,untimed:pace.value==='untimed',path:patterns[i],interval:2300-i*180,row:0,score:0,hits:0,miss:0,flow:true};
    mode='running';lane=1;elapsed=0;last=null;
    start.textContent='Restart run';pause.textContent='Pause';pause.disabled=false;sector.disabled=true;
    pace.disabled=true;lock.hidden=!run.untimed;lock.disabled=!run.untimed;
    status.textContent=run.untimed?'Untimed run. Choose a lane, then lock it in.':'Signal run underway.';
    announce();paintLane();draw();if(!run.untimed)frame=requestAnimationFrame(tick);
  }
  function toggle(){
    if(mode==='running'){mode='paused';cancelAnimationFrame(frame);pause.textContent='Resume';status.textContent='Paused.';lock.disabled=true;}
    else if(mode==='paused'){mode='running';last=null;pause.textContent='Pause';status.textContent='Signal run resumed.';lock.disabled=!run.untimed;if(!run.untimed)frame=requestAnimationFrame(tick);}
  }
  start.onclick=begin;pause.onclick=toggle;lock.onclick=advance;
  pace.onchange=()=>{lock.hidden=true;};
  laneButtons.forEach(b=>b.onclick=()=>move(Number(b.dataset.lane)));
  addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing)return;
    // Retain body-level play for pointer-first browsers; never take keys from navigation or inputs.
    if(!keyboardControls.has(e.target)&&e.target!==document.body&&e.target!==document.documentElement)return;
    const k=e.key.toLowerCase();
    if(mode==='running'&&['arrowleft','arrowright','a','d'].includes(k)){e.preventDefault();if(!e.repeat)move(lane+(['a','arrowleft'].includes(k)?-1:1));}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='running')toggle();});
  trail.onchange=draw;trails();draw();
})();
