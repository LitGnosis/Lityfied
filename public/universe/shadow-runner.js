'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('track');
  const ctx = canvas.getContext('2d');
  if (!ctx) { $('status').textContent = 'This browser does not support the game canvas.'; $('start').disabled = true; return; }
  const W = 480, H = 410, hit = .91, lead = 2.35;
  // S: signal, X: barrier, J: jump-over bar, D: slide-under gate, .: open lane. Rows are designed with a safe route.
  const stages = [
    ['.S.', 'S.X', 'XS.', '.JS', '.SX', 'S.X', 'X.S', 'XDX'],
    ['X.S', '.SX', 'SXX', '.S.', 'XJX', 'XS.', 'S.X', 'XXS', 'XDX'],
    ['SXX', 'XSX', 'XXS', '.SX', 'XSX', 'XJX', 'SXX', 'XSX', 'XXS', 'XDX']
  ];
  const speeds = [1.25, 1.03, .82];
  const districtName = {grid:'Neon Dallas',reservoir:'The Astral Highway',garden:'Ancient Underground Temples',foundry:'The Hanging City',dreamscape:'Cosmic Dreamscape',shattered:'The Shattered Realm'};
  const districtPaint = {
    grid:{a:'#120c2d',b:'#362658',track:'#100f23',rail:'#715393',stripe:'#32305b',lamp:'#e1a85f'},
    reservoir:{a:'#051720',b:'#224b54',track:'#0d252d',rail:'#458c9e',stripe:'#285866',lamp:'#a5f3db'},
    garden:{a:'#061c1a',b:'#31543b',track:'#10271d',rail:'#68865c',stripe:'#385847',lamp:'#f6da84'},
    foundry:{a:'#220a1a',b:'#602d37',track:'#2e1720',rail:'#ab6261',stripe:'#6a3d48',lamp:'#ffc498'},
    dreamscape:{a:'#100d29',b:'#45347c',track:'#272040',rail:'#a485cd',stripe:'#604b90',lamp:'#b3a2ff'},
    shattered:{a:'#1d0b12',b:'#6b302a',track:'#351b1d',rail:'#e28c69',stripe:'#7b4738',lamp:'#ffab7d'}
  };
  const backdrop = document.createElement('canvas');backdrop.width=W;backdrop.height=H;
  const bg=backdrop.getContext('2d'); let painted='';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const freeBestKey='lityfied-shadow-runner-survival-best-v1',guardianKey='lityfied-shadow-runner-guardian-v1';
  let daily=false,dailyDay='',guardian=false,guardianLook=false,wallAt=-10,wallLane=-1;
  const bestKey=()=>daily?freeBestKey+'-daily-'+dailyDay:freeBestKey;
  let best = 0, survival = 0, endless = -1, seed = 0, district = 'grid';
  let rooftop=false, routeOpen=false, chase=0, real=0, power=null, effect=null, ends=-1;
  const powerName={time:'Time Distortion',flight:'Astral Flight',shield:'Shadow Shield',magnet:'Energy Magnet',portal:'Dimensional Portal',double:'Double Illumination'};
  const active=type=>effect===type&&real<ends;
  const readBest = () => {
    try { const value = Number(localStorage.getItem(bestKey())); return Number.isSafeInteger(value) && value>0 ? value : 0; }
    catch { return 0; }
  };
  const saveBest = () => {
    best = Math.max(best, readBest(), survival);
    try { if(survival>0) localStorage.setItem(bestKey(),String(best)); } catch { /* Storage optional. */ }
  };
  best=readBest();
  try{guardian=localStorage.getItem(guardianKey)==='1';}catch{}
  let stage = 0, lane = 1, armor = 3, points = 0, total = 0, time = 0, down = null;
  const spatialCanvas=$('spatial');
  let spatial=null, useSpatial=false;
  const setRenderer=(active,message)=>{
    useSpatial=active;canvas.hidden=active;spatialCanvas.hidden=!active;
    $('renderer').setAttribute('aria-pressed',String(active));
    $('renderer').textContent=active?'Switch to 2.5D':'Enable 3D view';
    $('view-label').textContent=message || (active?'3D WebGL view':'2.5D Canvas view');
  };
  const recoverRenderer=()=>{
    spatial=null;setRenderer(false,'3D unavailable · playing in 2.5D');draw();
  };
  function chooseRenderer(){
    if(useSpatial){setRenderer(false);draw();return;}
    try{
      spatial ||= globalThis.ShadowRunnerSpatial?.create(spatialCanvas,recoverRenderer);
      if(!spatial)throw new Error('3D unavailable');
      setRenderer(true);draw();
    }catch{recoverRenderer();}
  }
  let jumpAt = -10, slideAt = -10, shieldAt = -10, charge = 1, lastTap = null, muted = false, audio, bus, lastBeat = -1;
  let rows = [], mode = 'idle', prev = 0, frame = 0;
  const say = message => { $('status').textContent = message; };
  function sound(hz, duration, peak, shape='triangle', offset=0) {
    if (!audio || !bus || muted || audio.state !== 'running') return;
    const t=audio.currentTime+offset, osc=audio.createOscillator(), gain=audio.createGain();
    osc.type=shape; osc.frequency.value=hz; gain.gain.value=.0001;
    gain.gain.exponentialRampToValueAtTime(peak,t+.018);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(gain).connect(bus);osc.start(t);osc.stop(t+duration+.015);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  function audioOn() {
    if (muted) return;
    try {
      if (!audio) {
        const Audio=window.AudioContext || window.webkitAudioContext;
        if(!Audio) return;
        audio=new Audio(); bus=audio.createGain();bus.gain.value=.62;bus.connect(audio.destination);
      }
      if(audio.state==='suspended') audio.resume().catch(()=>{});
    } catch { /* Game remains playable if sound is unavailable. */ }
  }
  const wallRunning=()=>rooftop&&lane===wallLane&&wallLane!==1&&time-wallAt<.70;
  const activeRun=()=>mode==='run'||mode==='pause';
  const hud = () => {
    if(!guardian&&survival>=40){
      guardian=true;
      try{localStorage.setItem(guardianKey,'1');}catch{}
      say('Guardian visor unlocked after 40 survival rows.');
    }
    $('wall').disabled=mode!=='run'||!rooftop||lane===1;
    $('daily').disabled=activeRun();
    $('daily').setAttribute('aria-pressed',String(daily));
    $('day-label').textContent=daily?'Daily · '+dailyDay+' UTC':'Free run';
    $('guardian').disabled=!guardian;
    $('guardian').textContent=guardian?(guardianLook?'Guardian visor on':'Guardian visor available'):'Guardian locked · 40 rows';
    $('guardian').setAttribute('aria-pressed',String(guardianLook));
    $('sector').textContent = endless>=0 ? 'Survival ' + (endless + 1) + ' · ' + districtName[district] + (rooftop?' / rooftop':'') : 'Sector ' + (stage + 1) + '/3';
    $('signal').textContent = 'Signals ' + points + (endless>=0?'':'/' + total);
    $('best').textContent = (endless>=0?'Distance '+survival+' / ':'') + 'Best ' + Math.max(best,survival);
    $('health').textContent = 'Armor ' + armor;
    $('chase').textContent = 'Echo '+Math.round(chase*100)+'%';
    $('alternate').disabled = mode!=='run'||!routeOpen||rooftop;
    $('alternate').textContent=rooftop?'On rooftop':'Rooftop route';
    $('power').disabled=mode!=='run'||!power;
    $('power').textContent=power?powerName[power]:active(effect)?powerName[effect]+' active':'Power: empty';
    $('shield').textContent = 'Shield (' + charge + ')';
    $('shield').disabled = mode !== 'run' || !charge;
    $('pause').disabled = !['run', 'pause'].includes(mode);
    $('pause').textContent = mode === 'pause' ? 'Resume' : 'Pause';
  };
  function sector() {
    time = 0; prev = 0; jumpAt = -10; slideAt = -10; wallAt=-10;wallLane=-1; lastBeat = -1; lastTap = null; shieldAt = -10; lane = 1;
    rows = stages[stage].map((tiles, index) => ({ at: lead + index * speeds[stage], tiles, resolved: false }));
    say('Sector ' + (stage + 1) + ' opened. Watch the lanes ahead.');
  }
  function survivalSector(first) {
    if(!globalThis.ShadowRunnerCourse) { mode='won';say('Training complete. Reload to enable survival.');return; }
    time = 0; prev = 0; jumpAt = -10; slideAt = -10; wallAt=-10;wallLane=-1; lastBeat=-1; lastTap=null; shieldAt=-10;lane=1;
    const next=globalThis.ShadowRunnerCourse.segment(seed,++endless);
    district=next.district;rooftop=false;routeOpen=endless>=3;
    rows=next.rows.map(({tiles,drifter,platform,pickup,lane:safe},index)=>({at:lead + index*next.interval,tiles,drifter,platform,pickup,safe,resolved:false}));
    say(first?'Training cleared: '+points+'/'+total+' signals. Endless survival unlocked.':districtName[district] + '. Watch the lanes and moving sweepers.');
  }
  function start() {
    cancelAnimationFrame(frame);
    saveBest();stage = 0; armor = 3; points = 0; charge = 1; survival=0;endless=-1;district='grid';audioOn();
    rooftop=false;routeOpen=false;chase=0;real=0;power=null;effect=null;ends=-1;
    seed=daily ? globalThis.ShadowRunnerCourse.dailySeed(dailyDay) : (Date.now()^Math.floor(Math.random()*0x100000000))>>>0;
    total = stages.flat().join('').split('S').length - 1;
    mode = 'run'; sector(); hud(); frame = requestAnimationFrame(loop);
  }
  const airborne = () => active('flight')||time-jumpAt<.55;
  const sliding = () => time - slideAt < .62;
  const shielded = () => active('shield')||time-shieldAt<1.05;
  function controls(action) {
    if (action === 'start') return start();
    if(action==='daily'){
      if(activeRun())return; saveBest();survival=0;daily=!daily;dailyDay=daily?new Date().toISOString().slice(0,10):'';
      best=readBest();say(daily?'Daily challenge selected. Your route is fixed for this UTC date.':'Free run selected.');hud();return;
    }
    if(action==='guardian'){if(guardian){guardianLook=!guardianLook;hud();draw();}return;}
    if (action === 'mute') {
      muted = !muted; if(!muted)audioOn();
      if(bus)bus.gain.setValueAtTime(muted?0:.62,audio.currentTime);
      $('mute').textContent=muted?'Unmute':'Mute'; $('mute').setAttribute('aria-pressed',String(muted));return;
    }
    if (action === 'pause') {
      if (mode === 'run') { mode = 'pause'; saveBest(); cancelAnimationFrame(frame); say('Run paused. Resume when ready.'); }
      else if (mode === 'pause') { mode = 'run'; prev = 0; say('Run resumed.'); frame = requestAnimationFrame(loop); }
      hud(); return;
    }
    if (mode !== 'run') return;
    if(action==='alternate'){
      if(!routeOpen || rooftop || endless<3)return;
      const route=globalThis.ShadowRunnerCourse.segment(seed,endless,true);
      rows=route.rows.map(({tiles,drifter,platform,pickup,lane:safe},index)=>({at:lead + index*route.interval,tiles,drifter,platform,pickup,safe,resolved:false}));
      rooftop=true;routeOpen=false;say('Rooftop route: narrow floating supports, double signals.');hud();draw();return;
    }
    if(action==='power'){
      if(!power)return;
      const type=power;power=null;effect=type;
      ends=real+({time:2.4,flight:1.65,shield:4,magnet:3.2,portal:0,double:3.5}[type]);
      if(type==='portal'){
        const next=rows.find(row=>!row.resolved);if(next && Number.isInteger(next.safe))lane=next.safe;
        say('Dimensional Portal shifted you to the next safe lane.'); 
      }else say(powerName[type]+' active.');
      sound(587,.23,.07);hud();draw();return;
    }
    if(action==='wall'){
      if(!rooftop||lane===1||wallRunning()||airborne()||sliding())return;
      wallAt=time;wallLane=lane;say('Wall-run active. Hold this edge until you clear the ledge.');sound(440,.16,.05);hud();draw();return;
    }
    if (action === 'jump') { if (!airborne() && !sliding()) { jumpAt = time; sound(330,.13,.075); } }
    else if(action==='slide'){if(!airborne() && !sliding()) {slideAt=time;sound(102,.16,.065,'sine');}}
    else if(action==='shield'){if(charge){charge--;shieldAt=time;say('Shield active for one second.');sound(494,.22,.09);hud();}}
    else {lane=Math.max(0,Math.min(2,lane+(action==='left'?-1:1)));if(lane!==wallLane)wallAt=-10;}
    hud();draw();
  }
  function step(dt) {
    const was=active(effect);real+=dt;
    time += dt*(active('time')?.56:1);
    if(was&&!active(effect))hud();
    const beat = Math.floor(time / .36);
    if (beat !== lastBeat) {
      lastBeat = beat;
      const palette={grid:0,reservoir:-5,garden:7,foundry:-2,dreamscape:4,shattered:-7}[district];
      const root=110*Math.pow(2,palette/12);
      const riff = [0,7,3,5,0,8,3,6].map(n=>root*Math.pow(2,n/12));
      sound(riff[beat % riff.length], .29, .035, 'sine');
      if(beat%4===0)sound(root/2,.2,.052,'sine');
    }
    for (const row of rows) {
      if (row.resolved || time < row.at) continue;
      row.resolved=true;routeOpen=false;
      const item=row.tiles[lane];
      const collected=item==='S'||(active('magnet')&&row.tiles.split('').some((cell,i)=>cell==='S'&&Math.abs(i-lane)<=1));
      if(collected){
        points+=(rooftop?2:1)*(active('double')?2:1);
        if(row.pickup){power ||=row.pickup;say('Lantern signal recovered. '+powerName[power]+' ready on Q.');}
        else say('Lantern signal recovered.');
        sound(523,.14,.075);sound(784,.18,.055,'sine',.075);
      }
      if(endless>=0)chase=Math.max(0,chase+(collected?-.25:.038));
      if(item==='W'&&wallRunning()){points+=4*(active('double')?2:1);say('Wall ledge cleared. +4 signal points before multipliers.');sound(698,.15,.08);}
      const clash = (item==='W'&&!wallRunning()) || (item==='G'&&!airborne()) || item === 'M' || item === 'X' || (item === 'J' && !airborne()) || (item === 'D' && !sliding());
      if (clash && shielded()) { shieldAt=-10;if(active('shield'))ends=real; say('Shield absorbed the collision.'); sound(227,.25,.09); }
      else if (clash) {
        sound(66,.24,.13,'sawtooth');
        armor--;if(endless>=0)chase+=.30;
        if (!armor) {
          mode = 'lost'; saveBest(); say('Grid down. You recovered ' + points + ' signals' + (endless>=0?' and survived '+survival+' rows':'') + '. Start run to retry.');
          hud(); return;
        }
        say(item === 'J' ? 'Low bar hit. Jump just before reaching the cyan bar.' : item==='D' ? 'Gate hit. Slide just before reaching the orange gate.' : item==='W' ? 'Missed wall ledge. Start your wall-run just before the ledge.' : item==='G' ? 'Gap fall. Land on the moving support or jump.' : item==='M' ? 'Sweeper hit. Change lanes before it reaches the line.' : 'Collision. Switch lanes to avoid magenta blocks.');
      }
      if (item === 'J' && airborne()) say('Cleared the low bar.');
      if (item === 'D' && sliding()) say('Slid under the overhead gate.');
      if(endless>=0)survival++;
      if(chase>=1){chase=1;mode='lost';saveBest();say('The Echo caught you after '+survival+' rows. Collect more signals on the next run.');hud();return;}
      hud();
    }
    if (time > rows.at(-1).at + .8) {
      if(endless>=0){saveBest();survivalSector(false);}
      else if (stage < stages.length - 1) { stage++; sector(); }
      else survivalSector(true);
      hud();
    }
  }
  const laneX = (l,z) => W/2 + (l - 1) * (28 + z*108);
  const screenY = z => 75 + z * 288;
  function paintBackdrop() {
    painted=district;
    const p=districtPaint[district];
    bg.fillStyle='#080715';bg.fillRect(0,0,W,H);
    const sky=bg.createLinearGradient(0,0,0,222);sky.addColorStop(0,p.a);sky.addColorStop(1,p.b);
    bg.fillStyle=sky;bg.fillRect(0,0,W,205);
    bg.fillStyle=p.lamp;bg.beginPath();bg.arc(363,68,district==='foundry'?41:29,0,Math.PI*2);bg.fill();
    if(district==='reservoir'){
      bg.fillStyle='#123642';bg.fillRect(0,102,W,102);
      bg.fillStyle='#226683';bg.fillRect(0,151,W,53);
      bg.fillStyle='#0c2834';bg.fillRect(35,63,26,131);bg.fillRect(417,63,26,131);
      bg.strokeStyle='#5ad1dd';bg.lineWidth=2;
      for(let i=0;i<5;i++){bg.beginPath();bg.moveTo(0,155+i*8);bg.lineTo(168+i*3,155+i*8);bg.moveTo(314-i*3,155+i*8);bg.lineTo(W,155+i*8);bg.stroke();}
    } else if(district==='garden'){
      bg.strokeStyle='#84a66c';bg.lineWidth=4;
      for(const x of [52,125,350,425]){
        bg.beginPath();bg.moveTo(x,162);bg.quadraticCurveTo(x-40,38,x+21,35);bg.stroke();
        bg.fillStyle='#152e2a';bg.beginPath();bg.ellipse(x-24,61,31,19,.6,0,Math.PI*2);bg.fill();
        bg.fillStyle='#f6da84';bg.beginPath();bg.ellipse(x+21,46,8,12,0,0,Math.PI*2);bg.fill();
      }
      bg.fillStyle='#294f36';bg.fillRect(0,158,W,47);
      for(let i=0;i<22;i++){bg.fillStyle=i%2?'#527958':'#b18f66';bg.fillRect((i*61)%W,155+i%11,3,5);}
    } else if(district==='foundry'){
      for(const x of [26,112,324,414]){
        bg.fillStyle='#2c1524';bg.fillRect(x,42,41,162);
        bg.fillStyle='#c05e46';bg.fillRect(x+7,82,26,82);
        bg.fillStyle='#f29b61';bg.fillRect(x+13,89,14,64);
        bg.strokeStyle='#5c3c46';bg.lineWidth=8;bg.beginPath();bg.moveTo(x+20,44);bg.lineTo(x+20,18);bg.lineTo(x+65,18);bg.stroke();
      }
      bg.strokeStyle='#bd746a';bg.lineWidth=5;bg.beginPath();bg.moveTo(0,115);bg.lineTo(W,115);bg.stroke();
    } else if(district==='dreamscape'||district==='shattered'){
      for(let i=0;i<13;i++){const x=(i*113)%W,y=35+(i*37)%145,d=8+(i*9)%27;bg.fillStyle=i%2?p.rail:p.lamp;
        bg.beginPath();bg.moveTo(x,y-d);bg.lineTo(x+d*.63,y);bg.lineTo(x,y+d);bg.lineTo(x-d*.42,y);bg.closePath();bg.fill();}
    } else for(let i=0; i<19; i++){
      const h=32+(i*31)%71,x=i*27;
      bg.fillStyle=i%2?'#201932':'#2a1b48';bg.fillRect(x,130-h,21,h+20);bg.fillStyle='#85539b';bg.fillRect(x+7,138-h,2,5);
    }
    bg.fillStyle=p.track;bg.beginPath();bg.moveTo(194,75);bg.lineTo(286,75);bg.lineTo(479,H);bg.lineTo(1,H);bg.closePath();bg.fill();
    bg.strokeStyle=p.rail;bg.lineWidth=2;
    for(const line of [-.5,.5]){bg.beginPath();bg.moveTo(W/2+line*28,75);bg.lineTo(W/2+line*152,H);bg.stroke();}
  }
  function draw() {
    if(useSpatial && spatial){
      const jump=active('flight')?40:airborne()?Math.sin(Math.PI*(time-jumpAt)/.55)*44:0;
      try{if(spatial.render({district,time,rows,jump,sliding:sliding(),shielded:shielded(),lane,rooftop,chase,wallRun:wallRunning(),guardianLook,reduced:reduced.matches}))return;}
      catch{ /* A lost or restricted GPU must not interrupt the run. */ }
      recoverRenderer();return;
    }
    if(painted!==district)paintBackdrop();
    ctx.drawImage(backdrop,0,0);
    if(rooftop){ctx.fillStyle='#b99ac4';ctx.fillRect(3,334,474,3);ctx.fillRect(15,305,450,2);}
    if(chase>.24){ctx.fillStyle='rgba(243,69,96,'+chase*.16+')';ctx.fillRect(0,0,W,H);}
    ctx.strokeStyle=districtPaint[district].stripe;ctx.lineWidth=1;
    for(let i=0;i<9;i++){
      const z=(i/8+(reduced.matches?0:time*.27))%1;
      const y=screenY(z);ctx.beginPath();ctx.moveTo(194-z*180,y);ctx.lineTo(286+z*180,y);ctx.stroke();
    }
    for (let index=rows.length-1; index>=0; index--) {
      const row=rows[index];
      const z = hit + (time-row.at)/lead;
      if(z<0 || z>1.16 || row.resolved) continue;
      for(let l=0;l<3;l++){
        const item=row.tiles[l];if (item==='.') continue;
        let x=laneX(l,z); const y=screenY(z)-(rooftop?13:0), s=7+z*26;
        if(item==='W'){ctx.fillStyle='#d06fe8';ctx.fillRect(x-s*.4,y-s*1.4,s*.8,s*1.44);ctx.strokeStyle='#ffe4ff';ctx.strokeRect(x-s*.4,y-s*1.4,s*.8,s*1.44);continue;}
        if(item==='G'){ctx.fillStyle='#05050d';ctx.fillRect(x-s*1.45,y-s*.2,s*2.9,s*.44);ctx.strokeStyle='#ef9a82';ctx.strokeRect(x-s*1.45,y-s*.2,s*2.9,s*.44);continue;}
        if(item==='P'&&row.platform){
          const a=row.platform,q=Math.max(0,Math.min(1,(lead+time-row.at)/(lead-a.lock)));
          const from=reduced.matches?a.to:a.from+(a.to-a.from)*q;
          const pad=laneX(from,z);
          ctx.fillStyle='#64e6f0';ctx.fillRect(pad-s*1.12,y-s*.10,s*2.24,s*.26);
          ctx.strokeStyle='#f3ffff';ctx.strokeRect(x-s,y+s*.13,s*2,s*.08);continue;
        }
        if(item==='M' && row.drifter){
          const {from,to,lock}=row.drifter;
          const landing=laneX(to,z);
          const travel=Math.max(0,Math.min(1,(lead+time-row.at)/(lead-lock)));
          const ease=travel*travel*(3-2*travel);
          x=laneX(reduced.matches?to:from+(to-from)*ease,z);
          ctx.strokeStyle='#ffc3f4';ctx.lineWidth=1.5;
          ctx.beginPath();ctx.moveTo(landing-s,y+2);ctx.lineTo(landing+s,y+2);ctx.stroke();
          ctx.fillStyle='#812290';ctx.fillRect(x-s,y-s*.68,s*2,s*.7);
          ctx.strokeStyle='#ffa5ed';ctx.strokeRect(x-s,y-s*.68,s*2,s*.7);
          ctx.fillStyle='#fff2f9';ctx.fillRect(x-s*.3,y-s*.49,s*.6,s*.18);
          continue;
        }
        if(item==='S'){
          ctx.fillStyle=row.pickup?'#dba8ff':'#ffd274';ctx.strokeStyle='#fff5c9';ctx.lineWidth=2;
          ctx.beginPath();ctx.moveTo(x,y-s);ctx.lineTo(x+s*.55,y);ctx.lineTo(x,y+s*.48);ctx.lineTo(x-s*.55,y);ctx.closePath();ctx.fill();ctx.stroke();
        } else if(item==='D'){ctx.fillStyle='#ff9c50';ctx.fillRect(x-s,y-s,s*2,5);ctx.fillRect(x-s,y-s,4,s);ctx.fillRect(x+s-4,y-s,4,s);}
        else if(item === 'J'){
          ctx.fillStyle='#9df8ee';ctx.fillRect(x-s,y-s*.37,s*2,s*.34);ctx.fillRect(x-s,y-s*.37,3,s*.58);ctx.fillRect(x+s-3,y-s*.37,3,s*.58);
        } else {
          ctx.fillStyle='#ba2a78';ctx.fillRect(x-s,y-s,s*2,s);ctx.strokeStyle='#ff8cca';ctx.lineWidth=2;ctx.strokeRect(x-s,y-s,s*2,s);
          ctx.beginPath();ctx.moveTo(x-s,y-s);ctx.lineTo(x+s,y);ctx.moveTo(x+s,y-s);ctx.lineTo(x-s,y);ctx.stroke();
        }
      }
    }
    const px=laneX(lane,hit)+(wallRunning()?(lane-1)*14:0), py=screenY(hit)-(rooftop?14:0)-(wallRunning()?13:0);
    ctx.fillStyle='#06050b';ctx.beginPath();ctx.ellipse(px,py+6,20,6,0,0,Math.PI*2);ctx.fill();
    const jump=active('flight')?40:airborne()?Math.sin(Math.PI*(time-jumpAt)/.55)*44:0;
    if(shielded()){ctx.strokeStyle='#85f8f0';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(px,py-19-jump,28,32,0,0,Math.PI*2);ctx.stroke();}
    ctx.save();ctx.translate(px,py-jump);
    if(sliding())ctx.scale(1.22,.42);
    ctx.fillStyle='#efe6ff';ctx.beginPath();ctx.moveTo(0,-44);ctx.lineTo(11,-34);ctx.lineTo(18,-9);ctx.lineTo(8,-13);ctx.lineTo(10,4);ctx.lineTo(-7,4);ctx.lineTo(-8,-13);ctx.lineTo(-18,-9);ctx.lineTo(-10,-34);ctx.closePath();ctx.fill();
    ctx.fillStyle=guardianLook?'#84fff0':'#542387';ctx.fillRect(-7,-32,14,7);ctx.fillStyle='#ffd272';ctx.fillRect(4,-19,5,7);ctx.restore();
    ctx.strokeStyle='#e2bb6c';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(22,py);ctx.lineTo(42,py);ctx.moveTo(W-22,py);ctx.lineTo(W-42,py);ctx.stroke();
  }
  function loop(now) {
    if (mode !== 'run') return;
    const dt = prev ? Math.min(.05,(now-prev)/1000) : 0;
    prev=now;step(dt);draw();if(mode==='run') frame=requestAnimationFrame(loop);
  }
  ['start','pause','left','right','jump','slide','shield','mute','alternate','power','wall','daily','guardian'].forEach(action => {
    const button = $(action);
    button.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch') return;
      event.preventDefault();
      controls(action);
    });
    button.addEventListener('click', event => {
      if (event.pointerType !== 'touch') controls(action);
    });
  });
  const keys = {ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump',ArrowDown:'slide',s:'slide',e:'shield',q:'power',r:'alternate',f:'wall',p:'pause',Escape:'pause'};
  document.addEventListener('keydown',event=>{
    const isControl = event.target instanceof Element && event.target.closest('button, a, input');
    const action=keys[event.key] || keys[event.key.toLowerCase()];
    if (!action || event.repeat || !['run','pause'].includes(mode) || (isControl && event.key===' ')) return;
    event.preventDefault();controls(action);
  });
  $('fullscreen').hidden=typeof document.documentElement.requestFullscreen!=='function';
  $('fullscreen').addEventListener('click',async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{say('Full screen is unavailable in this browser.');}
  });
  document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen';draw();});
  $('renderer').addEventListener('click',chooseRenderer);
  const bindPointer=surface=>{
  surface.addEventListener('pointerdown', event=>{ down={x:event.clientX,y:event.clientY,id:event.pointerId}; surface.setPointerCapture(event.pointerId); });
  surface.addEventListener('pointercancel',()=>{down=null;});
  surface.addEventListener('pointerup',event=>{
    if (!down || down.id!==event.pointerId) return;
    const x=event.clientX-down.x,y=event.clientY-down.y;down=null;
    if(Math.abs(y)>26 && Math.abs(y)>Math.abs(x)) controls(y>0?'slide':'jump');
    else if(Math.abs(x)>26) controls(x>0?'right':'left');
    else if(Math.hypot(x,y)<14){
      const tap={t:performance.now(),x:event.clientX,y:event.clientY};
      if(lastTap && tap.t-lastTap.t<340 && Math.hypot(tap.x-lastTap.x,tap.y-lastTap.y)<44){controls('shield');lastTap=null;}
      else lastTap=tap;
    }
  });
  };
  bindPointer(canvas);bindPointer(spatialCanvas);
  document.addEventListener('visibilitychange',()=>{ if(document.hidden && mode==='run') controls('pause'); });
  window.addEventListener('pagehide',saveBest);
  hud();draw();
})();
