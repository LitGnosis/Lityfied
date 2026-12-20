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
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bestKey = 'lityfied-shadow-runner-survival-best-v1';
  let best = 0, survival = 0, endless = -1, seed = 0, district = 'grid';
  const readBest = () => {
    try { const value = Number(localStorage.getItem(bestKey)); return Number.isSafeInteger(value) && value>0 ? value : 0; }
    catch { return 0; }
  };
  const saveBest = () => {
    best = Math.max(best, readBest(), survival);
    try { if(survival>0) localStorage.setItem(bestKey,String(best)); } catch { /* Storage optional. */ }
  };
  best = readBest();
  let stage = 0, lane = 1, armor = 3, points = 0, total = 0, time = 0, down = null;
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
  const hud = () => {
    $('sector').textContent = endless>=0 ? 'Survival ' + (endless + 1) + ' · ' + (district==='reservoir'?'Floodgate':'Transit') : 'Sector ' + (stage + 1) + '/3';
    $('signal').textContent = 'Signals ' + points + (endless>=0?'':'/' + total);
    $('best').textContent = (endless>=0?'Distance '+survival+' / ':'') + 'Best ' + Math.max(best,survival);
    $('health').textContent = 'Armor ' + armor;
    $('shield').textContent = 'Shield (' + charge + ')';
    $('shield').disabled = mode !== 'run' || !charge;
    $('pause').disabled = !['run', 'pause'].includes(mode);
    $('pause').textContent = mode === 'pause' ? 'Resume' : 'Pause';
  };
  function sector() {
    time = 0; prev = 0; jumpAt = -10; slideAt = -10; lastBeat = -1; lastTap = null; shieldAt = -10; lane = 1;
    rows = stages[stage].map((tiles, index) => ({ at: lead + index * speeds[stage], tiles, resolved: false }));
    say('Sector ' + (stage + 1) + ' opened. Watch the lanes ahead.');
  }
  function survivalSector(first) {
    if(!globalThis.ShadowRunnerCourse) { mode='won';say('Training complete. Reload to enable survival.');return; }
    time = 0; prev = 0; jumpAt = -10; slideAt = -10; lastBeat=-1; lastTap=null; shieldAt=-10;lane=1;
    const next=globalThis.ShadowRunnerCourse.segment(seed,++endless);
    district=next.district;
    rows=next.rows.map(({tiles},index)=>({at:lead + index*next.interval,tiles,resolved:false}));
    say(first?'Training cleared: '+points+'/'+total+' signals. Endless survival unlocked.':district==='reservoir'?'Floodgate reservoir. Watch the lanes.':'Back inside the lower transit grid.');
  }
  function start() {
    cancelAnimationFrame(frame);
    saveBest();stage = 0; armor = 3; points = 0; charge = 1; survival=0;endless=-1;district='grid';audioOn();
    seed=(Date.now()^Math.floor(Math.random()*0x100000000))>>>0;
    total = stages.flat().join('').split('S').length - 1;
    mode = 'run'; sector(); hud(); frame = requestAnimationFrame(loop);
  }
  const airborne = () => time - jumpAt < .55;
  const sliding = () => time - slideAt < .62;
  const shielded = () => time - shieldAt < 1.05;
  function controls(action) {
    if (action === 'start') return start();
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
    if (action === 'jump') { if (!airborne() && !sliding()) { jumpAt = time; sound(330,.13,.075); } }
    else if(action==='slide'){if(!airborne() && !sliding()) {slideAt=time;sound(102,.16,.065,'sine');}}
    else if(action==='shield'){if(charge){charge--;shieldAt=time;say('Shield active for one second.');sound(494,.22,.09);hud();}}
    else lane = Math.max(0, Math.min(2, lane + (action === 'left' ? -1 : 1)));
    draw();
  }
  function step(dt) {
    time += dt;
    const beat = Math.floor(time / .36);
    if (beat !== lastBeat) {
      lastBeat = beat;
      const riff = [110, 164.81, 130.81, 146.83, 110, 174.61, 130.81, 155.56];
      sound(riff[beat % riff.length], .29, .035, 'sine');
      if(beat%4===0)sound(55,.2,.052,'sine');
    }
    for (const row of rows) {
      if (row.resolved || time < row.at) continue;
      row.resolved = true;
      const item = row.tiles[lane];
      if (item === 'S') { points++; say('Lantern signal recovered.');sound(523,.14,.075);sound(784,.18,.055,'sine',.075); }
      const clash = item === 'X' || (item === 'J' && !airborne()) || (item === 'D' && !sliding());
      if (clash && shielded()) { shieldAt=-10; say('Shield absorbed the collision.'); sound(227,.25,.09); }
      else if (clash) {
        sound(66,.24,.13,'sawtooth');
        armor--;
        if (!armor) {
          mode = 'lost'; saveBest(); say('Grid down. You recovered ' + points + ' signals' + (endless>=0?' and survived '+survival+' rows':'') + '. Start run to retry.');
          hud(); return;
        }
        say(item === 'J' ? 'Low bar hit. Jump just before reaching the cyan bar.' : item==='D' ? 'Gate hit. Slide just before reaching the orange gate.' : 'Collision. Switch lanes to avoid magenta blocks.');
      }
      if (item === 'J' && airborne()) say('Cleared the low bar.');
      if (item === 'D' && sliding()) say('Slid under the overhead gate.');
      if(endless>=0)survival++;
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
  function draw() {
    ctx.fillStyle = '#080715'; ctx.fillRect(0,0,W,H);
    const water=district==='reservoir';
    const sky = ctx.createLinearGradient(0,0,0,220);
    sky.addColorStop(0,water?'#051720':'#120c2d'); sky.addColorStop(1,water?'#224b54':'#362658');
    ctx.fillStyle = sky; ctx.fillRect(0,0,W,204);
    ctx.fillStyle = '#e1a85f'; ctx.beginPath(); ctx.arc(363,68,29,0,Math.PI*2); ctx.fill();
    if(water){
      ctx.fillStyle='#123642';ctx.fillRect(0,102,W,102);
      ctx.fillStyle='#226683';ctx.fillRect(0,151,W,53);
      ctx.fillStyle='#0c2834'; ctx.fillRect(35,63,26,131);ctx.fillRect(417,63,26,131);
      ctx.strokeStyle='#5ad1dd'; ctx.lineWidth=2;
      for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(0,155+i*8);ctx.lineTo(168+i*3,155+i*8);ctx.moveTo(314-i*3,155+i*8);ctx.lineTo(W,155+i*8);ctx.stroke();}
    } else for (let i=0; i<19; i++) {
      const h=32+(i*31)%71, x=i*27;
      ctx.fillStyle = i%2 ? '#201932':'#2a1b48'; ctx.fillRect(x,130-h,21,h+20);
      ctx.fillStyle='#85539b'; ctx.fillRect(x+7,138-h,2,5);
    }
    ctx.fillStyle=water?'#0d252d':'#100f23'; ctx.beginPath(); ctx.moveTo(194,75); ctx.lineTo(286,75); ctx.lineTo(479,H); ctx.lineTo(1,H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle=water?'#458c9e':'#715393'; ctx.lineWidth=2;
    for (const line of [-.5,.5]) {
      ctx.beginPath(); ctx.moveTo(W/2+line*28,75); ctx.lineTo(W/2+line*152,H); ctx.stroke();
    }
    ctx.strokeStyle='#32305b'; ctx.lineWidth=1;
    for(let i=0;i<9;i++){
      const z=(i/8+(reduced.matches?0:time*.27))%1;
      const y=screenY(z);ctx.beginPath();ctx.moveTo(194-z*180,y);ctx.lineTo(286+z*180,y);ctx.stroke();
    }
    for (const row of rows.slice().reverse()) {
      const z = hit + (time-row.at)/lead;
      if(z<0 || z>1.16 || row.resolved) continue;
      [...row.tiles].forEach((item,l)=>{
        if (item==='.') return;
        const x=laneX(l,z), y=screenY(z), s=7+z*26;
        if(item==='S'){
          ctx.fillStyle='#ffd274';ctx.strokeStyle='#fff5c9';ctx.lineWidth=2;
          ctx.beginPath();ctx.moveTo(x,y-s);ctx.lineTo(x+s*.55,y);ctx.lineTo(x,y+s*.48);ctx.lineTo(x-s*.55,y);ctx.closePath();ctx.fill();ctx.stroke();
        } else if(item==='D'){ctx.fillStyle='#ff9c50';ctx.fillRect(x-s,y-s,s*2,5);ctx.fillRect(x-s,y-s,4,s);ctx.fillRect(x+s-4,y-s,4,s);}
        else if(item === 'J'){
          ctx.fillStyle='#9df8ee';ctx.fillRect(x-s,y-s*.37,s*2,s*.34);ctx.fillRect(x-s,y-s*.37,3,s*.58);ctx.fillRect(x+s-3,y-s*.37,3,s*.58);
        } else {
          ctx.fillStyle='#ba2a78';ctx.fillRect(x-s,y-s,s*2,s);ctx.strokeStyle='#ff8cca';ctx.lineWidth=2;ctx.strokeRect(x-s,y-s,s*2,s);
          ctx.beginPath();ctx.moveTo(x-s,y-s);ctx.lineTo(x+s,y);ctx.moveTo(x+s,y-s);ctx.lineTo(x-s,y);ctx.stroke();
        }
      });
    }
    const px=laneX(lane,hit), py=screenY(hit);
    ctx.fillStyle='#06050b';ctx.beginPath();ctx.ellipse(px,py+6,20,6,0,0,Math.PI*2);ctx.fill();
    const jump=airborne()?Math.sin(Math.PI*(time-jumpAt)/.55)*44:0;
    if(shielded()){ctx.strokeStyle='#85f8f0';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(px,py-19-jump,28,32,0,0,Math.PI*2);ctx.stroke();}
    ctx.save();ctx.translate(px,py-jump);
    if(sliding())ctx.scale(1.22,.42);
    ctx.fillStyle='#efe6ff';ctx.beginPath();ctx.moveTo(0,-44);ctx.lineTo(11,-34);ctx.lineTo(18,-9);ctx.lineTo(8,-13);ctx.lineTo(10,4);ctx.lineTo(-7,4);ctx.lineTo(-8,-13);ctx.lineTo(-18,-9);ctx.lineTo(-10,-34);ctx.closePath();ctx.fill();
    ctx.fillStyle='#542387';ctx.fillRect(-7,-32,14,7);ctx.fillStyle='#ffd272';ctx.fillRect(4,-19,5,7);ctx.restore();
    ctx.strokeStyle='#e2bb6c';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(22,py);ctx.lineTo(42,py);ctx.moveTo(W-22,py);ctx.lineTo(W-42,py);ctx.stroke();
  }
  function loop(now) {
    if (mode !== 'run') return;
    const dt = prev ? Math.min(.05,(now-prev)/1000) : 0;
    prev=now;step(dt);draw();if(mode==='run') frame=requestAnimationFrame(loop);
  }
  ['start','pause','left','right','jump','slide','shield','mute'].forEach(action => {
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
  const keys = {ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump',ArrowDown:'slide',s:'slide',e:'shield',p:'pause',Escape:'pause'};
  document.addEventListener('keydown',event=>{
    const isControl = event.target instanceof Element && event.target.closest('button, a, input');
    const action=keys[event.key] || keys[event.key.toLowerCase()];
    if (!action || event.repeat || !['run','pause'].includes(mode) || (isControl && event.key===' ')) return;
    event.preventDefault();controls(action);
  });
  canvas.addEventListener('pointerdown', event=>{ down={x:event.clientX,y:event.clientY,id:event.pointerId}; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointercancel',()=>{down=null;});
  canvas.addEventListener('pointerup',event=>{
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
  document.addEventListener('visibilitychange',()=>{ if(document.hidden && mode==='run') controls('pause'); });
  window.addEventListener('pagehide',saveBest);
  hud();draw();
})();
