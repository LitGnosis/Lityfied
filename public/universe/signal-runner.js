(() => {
  'use strict';
  const p=window.ArchitectProgress, by=id=>document.getElementById(id);
  const canvas=by('course'), c=canvas.getContext('2d'), start=by('start'), pause=by('pause'), sector=by('sector'), trail=by('trail'), status=by('status'), cue=by('cue'), pace=by('pace'), lock=by('lock');
  const laneButtons=[...document.querySelectorAll('[data-lane]')];
  const hud={relay:by('relay-count'),signals:by('signal-count'),chain:by('chain-count'),shield:by('shield-count')}, feedback=by('feedback'), best=by('best');
  const sound=by('sound');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const visitBest=new Map();
  if(!c || !p || !feedback || !best || Object.values(hud).some(x=>!x)){status.textContent='Canvas or game scripts unavailable.';start.disabled=true;return;}
  p.sectors.forEach((name,index)=>sector.add(new Option(name,index)));
  const colors=['#c388ff','#ffd275','#70f1ff','#ff8274','#f7f4ff'], laneNames=['Left','Center','Right'];
  const patterns=[[1,0,2,1,2,0],[0,2,1,0,1,2],[2,0,1,2,1,0],[0,1,2,2,0,1],[2,1,0,2,0,1]];
  let mode='ready', lane=1, run, elapsed=0, last=null, frame=0;
  // Optional, local, nonmusical noise effects. No samples, notes, music or network.
  // One short source at a time, one context per page, default muted on each visit.
  const Audio=window.AudioContext||window.webkitAudioContext;
  let audio=null, noise=null, voice=null, soundEnabled=false, soundGeneration=0;
  function stopEffect(){
    if(!voice)return;
    const old=voice;voice=null;
    try{old.source.stop();}catch{}
    old.source.disconnect();old.filter.disconnect();old.gain.disconnect();
  }
  function soundLabel(){
    sound.setAttribute('aria-pressed',String(soundEnabled));
    sound.textContent=soundEnabled?'Sound on':'Sound off';
  }
  function quiet(){
    soundEnabled=false;stopEffect();soundLabel();
    if(audio&&audio.state!=='closed')audio.suspend().catch(()=>{});
  }
  if(!Audio){sound.disabled=true;sound.textContent='No sound';}
  sound.onclick=async()=>{
    const generation=++soundGeneration;
    if(soundEnabled){quiet();return;}
    soundEnabled=true;soundLabel();
    try{
      if(!audio){
        audio=new Audio();
        noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.22),audio.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      }
      // Resume only from an explicit user gesture, never a timer or auto-start.
      await audio.resume();
      if(generation!==soundGeneration)return;
      soundEnabled=audio.state==='running';soundLabel();
    }catch{if(generation===soundGeneration)quiet();}
  };
  function effect(kind){
    if(!soundEnabled||audio?.state!=='running'||document.hidden)return;
    stopEffect();
    try{
      const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
      const hit=kind==='hit',time=audio.currentTime,duration=hit?.19:.12;
      source.buffer=noise;filter.type=hit?'lowpass':'highpass';filter.frequency.value=hit?500:2400;filter.Q.value=.25;
      gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(hit?.13:.10,time+.008);
      gain.gain.exponentialRampToValueAtTime(.001,time+duration);
      source.connect(filter);filter.connect(gain);gain.connect(audio.destination);
      const current={source,filter,gain};voice=current;
      source.onended=()=>{if(voice===current){voice=null;source.disconnect();filter.disconnect();gain.disconnect();}};
      source.start(time);source.stop(time+duration);
    }catch{stopEffect();}
  }
  function trails(){
    const count=p.objectiveCount(p.read().ids), selected=Number(trail.value);
    trail.replaceChildren();
    p.ranks.forEach(([min,,title],index)=>{const o=new Option(count>=min ? title : `${title} · ${min} objectives`,index);o.disabled=count<min;trail.add(o);});
    trail.value=trail.options[selected]&&!trail.options[selected].disabled?String(selected):'0';
  }
  const worlds=[['#0d1c3d','#603865','#75dcd9'],['#071b2b','#214c6f','#72d8f4'],['#1c153a','#613d8a','#bba5ff'],['#1d142c','#9b4f52','#f5bba0'],['#10152c','#4a4b64','#ffd78c']];
  const W=720,H=380,horizon=117,center=360,baseWidth=610;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function depthPoint(l,z){
    const w=baseWidth*(.12+.88*z);
    return {x:center+(l-1)*w/3,y:horizon+(H-horizon)*z};
  }
  function poly(points,fill,stroke,width=1){
    c.beginPath();c.moveTo(points[0][0],points[0][1]);for(const pt of points.slice(1))c.lineTo(pt[0],pt[1]);c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function glowSymbol(point,scale,isSignal){
    const {x,y}=point, r=clamp(23*scale,12,30);c.save();c.translate(x,y);
    c.shadowColor=isSignal?'#ffd46d':'#ff718d';c.shadowBlur=reduced.matches?0:15;
    if(isSignal){
      poly([[0,-r],[r,0],[0,r],[-r,0]],'#ffd675','#fff2b3',2);
      poly([[0,-r*.56],[r*.53,0],[0,r*.56],[-r*.53,0]],'#fff4c1');
    }else{
      c.strokeStyle='#ff7798';c.lineWidth=clamp(7*scale,4,9);c.lineCap='round';
      c.beginPath();c.moveTo(-r*.7,-r*.7);c.lineTo(r*.7,r*.7);c.moveTo(r*.7,-r*.7);c.lineTo(-r*.7,r*.7);c.stroke();
      c.shadowBlur=0;c.strokeStyle='#ffcad6';c.lineWidth=1.5;c.stroke();
    }
    c.restore();
  }
  function draw(){
    const world=worlds[run?.sector??Number(sector.value)]||worlds[0], ratio=run?(run.untimed?.65:clamp(elapsed/run.interval,0,1)):0;
    const phase=run&&!reduced.matches?run.row+ratio:0;
    const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,world[0]);sky.addColorStop(.48,world[1]);sky.addColorStop(1,'#0a0c1e');c.fillStyle=sky;c.fillRect(0,0,W,H);
    // Deterministic original vector city, fixed backdrop and restrained moving road markers.
    for(let i=0;i<43;i++){const x=(i*131+29)%W,y=12+(i*41)%82;c.fillStyle=i%5===0?'#eed6ad':'#b1a8d1';c.globalAlpha=.28+(i%3)*.17;c.fillRect(x,y,i%5===0?2:1,i%5===0?2:1);}c.globalAlpha=1;
    c.beginPath();c.arc(533,61,28,0,Math.PI*2);c.fillStyle='#ffe4bc';c.globalAlpha=.72;c.fill();c.globalAlpha=1;
    for(let layer=0;layer<2;layer++)for(let i=0;i<22;i++){
      const x=i*37+(layer?8:-14),w=25+(i*17)%18,h=25+(i*31+layer*19)%103,y=horizon-h;
      c.fillStyle=layer?'#13162b':'#282346';c.fillRect(x,y,w,h);
      if(layer){for(let k=0;k<Math.floor(h/17);k++){c.fillStyle=k%3===0?world[2]:'#59496b';c.globalAlpha=.55;c.fillRect(x+6,y+8+k*17,6,2);c.fillRect(x+w-12,y+8+k*17,5,2);}c.globalAlpha=1;}
    }
    const near=baseWidth/2,far=baseWidth*.12/2;
    for(let l=0;l<3;l++){const left=-1.5+l,right=left+1;
      poly([[center+left*far*2/3,horizon],[center+right*far*2/3,horizon],[center+right*near*2/3,H],[center+left*near*2/3,H]],l===lane?'#26334c':l%2?'#191b35':'#20243e');}
    for(const x of [-1.5,-.5,.5,1.5]){
      c.strokeStyle=x===-1.5||x===1.5?world[2]:'#8075a5';c.lineWidth=x===-1.5||x===1.5?3:1.5;c.beginPath();c.moveTo(center+x*far*2/3,horizon);c.lineTo(center+x*near*2/3,H);c.stroke();}
    for(let i=0;i<12;i++){
      const dz=((i/12+phase*.33)%1),z=dz*dz;
      const y=horizon+(H-horizon)*z,half=far+(near-far)*z;
      c.strokeStyle=world[2];c.globalAlpha=.12+.18*z;c.lineWidth=1+z*2;c.beginPath();c.moveTo(center-half,y);c.lineTo(center+half,y);c.stroke();
    }c.globalAlpha=1;
    if(run&&run.row<6&&mode!=='finished'){
      const target=run.path[run.row],hazard=(target+1+(run.row%2))%3;
      const z=.14+.66*Math.pow(ratio,.88);
      glowSymbol(depthPoint(target,z),.58+.75*z,true);glowSymbol(depthPoint(hazard,z),.58+.75*z,false);
      // A stable fill meter communicates time remaining without another moving element in the DOM.
      c.fillStyle='#101223';c.fillRect(18,18,178,9);c.fillStyle='#ffda89';c.fillRect(18,18,178*(run.untimed?1:1-ratio),9);
    }
    const ship=depthPoint(lane,.86),color=colors[Number(trail.value)]||colors[0];
    c.save();c.translate(ship.x,ship.y);c.shadowColor=color;c.shadowBlur=reduced.matches?0:17;
    poly([[0,-34],[27,22],[10,15],[0,25],[-10,15],[-27,22]],color,'#f1edff',1.5);
    c.shadowBlur=0;poly([[0,-12],[10,10],[0,18],[-10,10]],'#10223b','#b7f1ec',1.5);
    poly([[-16,19],[-5,15],[-9,33]],'#74ffee');poly([[16,19],[5,15],[9,33]],'#74ffee');c.restore();
    if(mode==='paused'||mode==='finished'){
      c.fillStyle='#080a1ccc';c.fillRect(0,0,W,H);c.textAlign='center';c.fillStyle=mode==='finished'&&!run.cleared?'#ff9bac':'#ffdd9c';c.font='bold 30px system-ui';c.fillText(mode==='paused'?'PAUSED':run.cleared?'SECTOR COMPLETE':'SIGNAL LOST',center,200);
      if(mode==='finished'){c.fillStyle='#e6e0fa';c.font='bold 18px system-ui';c.fillText(run.score+'/6 signals  ·  '+run.hits+' hits  ·  ×'+run.maxChain+' best chain',center,237);}
    }
  }
  function hudPaint(){
    hud.relay.textContent=run?Math.min(6,run.row+(mode==='finished'?0:1))+' / 6':'0 / 6';
    hud.signals.textContent=(run?.score??0)+' / 6';
    hud.chain.textContent='×'+(run?.chain??0);hud.shield.textContent=(3-(run?.hits??0))+' / 3';
  }
  function bestPaint(){
    const record=visitBest.get(sector.value+':'+pace.value);
    best.textContent=record?'Best this visit: '+record.score+'/6 signals · '+record.hits+' hit'+(record.hits===1?'':'s')+' · ×'+record.maxChain+' chain.':'Best this visit: no completed run in this sector and pace.';
  }
  function rememberBest(){
    const k=String(run.sector)+':'+(run.untimed?'untimed':'timed'),previous=visitBest.get(k);
    if(!previous||run.score>previous.score||(run.score===previous.score&&(run.hits<previous.hits||(run.hits===previous.hits&&run.maxChain>previous.maxChain)))){
      visitBest.set(k,{score:run.score,hits:run.hits,maxChain:run.maxChain});return true;
    }return false;
  }
  function result(text,kind){feedback.textContent=text;feedback.dataset.result=kind;}
  function paintLane(){
    laneButtons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.lane)===lane)));
  }
  function move(next){if(mode!=='running')return;lane=Math.max(0,Math.min(2,next));paintLane();draw();}
  function announce(){
    const target=run.path[run.row], hazard=(target+1+(run.row%2))%3;
    cue.textContent=`Relay ${run.row+1} of 6. Signal: ${laneNames[target]}. Interference: ${laneNames[hazard]}.`;
  }
  function stop(label){
    mode='finished';run.cleared=!label;start.textContent='Restart run';pause.disabled=true;sector.disabled=false;pace.disabled=false;
    if(document.activeElement===lock)start.focus();
    lock.disabled=true;
    cue.textContent='';
    if(!label){
      const count=run.score, ids=['finish',...(count===6?['signals']:[]),...(run.hits===0?['clean']:[]),...(run.flow?['flow']:[])];
      const saved=p.record(...ids.map(id=>`runner:${run.sector}:${id}`));
      label=`Sector complete. ${count}/6 signals, ${run.hits} hit${run.hits===1?'':'s'}. ${saved?'Local objectives saved.':'Storage unavailable; objectives not saved.'}`;
      const improved=rememberBest();if(improved)result('New visit best: '+run.score+'/6 · ×'+run.maxChain+' chain.','signal');
      trails();
    }
    hudPaint();bestPaint();status.textContent=label;draw();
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
    if(lane===target){run.score++;run.miss=0;run.chain++;run.maxChain=Math.max(run.maxChain,run.chain);result('Signal captured · chain ×'+run.chain,'signal');effect('capture');}
    else{run.miss++;run.chain=0;if(run.miss>=2)run.flow=false;
      if(lane===hazard){run.hits++;result('Interference · '+(3-run.hits)+' shield left. Chain reset.','hit');effect('hit');}
      else result('Signal passed · clear lane. Chain reset.','miss');
    }
    run.row++;elapsed=0;
    if(run.hits>=3){stop('Signal lost after three hits. Restart to try again.');return;}
    if(run.row===6){stop();return;}
    hudPaint();announce();
    if(run.untimed)draw();
  }
  function begin(){
    cancelAnimationFrame(frame);stopEffect();const i=Number(sector.value);
    run={sector:i,untimed:pace.value==='untimed',path:patterns[i],interval:2300-i*180,row:0,score:0,hits:0,miss:0,flow:true,chain:0,maxChain:0};
    mode='running';lane=1;elapsed=0;last=null;
    start.textContent='Restart run';pause.textContent='Pause';pause.disabled=false;sector.disabled=true;
    pace.disabled=true;lock.hidden=!run.untimed;lock.disabled=!run.untimed;
    status.textContent=run.untimed?'Untimed run. Choose a lane, then lock it in.':'Signal run underway.';
    result('Gold ◆ captures a signal. Red × damages one shield.','ready');hudPaint();bestPaint();announce();paintLane();draw();if(!run.untimed)frame=requestAnimationFrame(tick);
  }
  function toggle(){
    if(mode==='running'){mode='paused';cancelAnimationFrame(frame);stopEffect();pause.textContent='Resume';status.textContent='Paused.';lock.disabled=true;draw();}
    else if(mode==='paused'){mode='running';last=null;pause.textContent='Pause';status.textContent='Signal run resumed.';lock.disabled=!run.untimed;draw();if(!run.untimed)frame=requestAnimationFrame(tick);}
  }
  start.onclick=begin;pause.onclick=toggle;lock.onclick=advance;
  function setupChanged(){if(mode==='running'||mode==='paused')return;run=null;mode='ready';lock.hidden=true;lock.disabled=true;lane=1;elapsed=0;last=null;start.textContent='Start run';pause.disabled=true;status.textContent='Ready to run.';cue.textContent='Choose a sector and pace.';result('Gold ◆ captures a signal. Red × damages one shield.','ready');hudPaint();bestPaint();paintLane();draw();}
  pace.onchange=setupChanged;sector.onchange=setupChanged;
  laneButtons.forEach(b=>b.onclick=()=>move(Number(b.dataset.lane)));
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
    const k=e.key.toLowerCase();
    if(mode==='running'&&['arrowleft','arrowright','a','d'].includes(k)){e.preventDefault();if(!e.repeat)move(lane+(['a','arrowleft'].includes(k)?-1:1));}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopEffect();if(mode==='running')toggle();}});
  trail.onchange=draw;reduced.addEventListener?.('change',draw);trails();hudPaint();bestPaint();draw();
})();
