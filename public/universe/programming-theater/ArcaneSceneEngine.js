/* Lityfied original depth theater. No third-party script, media or telemetry. */
(() => {
 'use strict';
 const localArt=u=>typeof u==='string'&&u.length<=240&&!u.includes('..')&&
  /^\/(?:universe|media)\/(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/i.test(u)&&!/[\u0000-\u0020\u007f]/.test(u);
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const control=(b,label,on)=>{b.textContent=label;b.setAttribute('aria-pressed',String(on));};
 function mount({stage,art,character,foreground,copy,title,count,comic,status,reading,previous,next,cycle,sound,step,tilt,transcript,story,reward}){
  if(!stage||!comic||!art||!character||!foreground||!copy||!count||!title||!status||!reading||!previous||!next||!cycle||!sound||!step||!tilt||!transcript||!story?.acts?.length)return;
  let acts=story.acts, rewardId=typeof reward==='string'?reward:reward?'theater:programming-complete':null;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let index=0,visible=false,intersecting=true,running=false,stepOverride=null,tilting=false,wantedSound=false,audioRevision=0,ctx=null,hum=null,suspendTimer=0;
  let frame=0,last=0,elapsed=0,session=0,lastPaint=-Infinity,wordIndex=-1,words=[],spent=0,needsPaint=false;
  let px=0,py=0,notes=new Set();
  function useImage(img,src){
   if(!localArt(src)){img.hidden=true;img.removeAttribute('src');return;}
   img.onerror=()=>{img.hidden=true;};
   img.onload=()=>{if(img.getAttribute('src')===src)img.hidden=false;};
   if(img.getAttribute('src')!==src){if(!img.naturalWidth)img.hidden=true;img.src=src;}
   else if(img.complete&&img.naturalWidth)img.hidden=false;
  }
  function updateTranscript(){
   transcript.replaceChildren();
   for(const act of acts){
    const li=document.createElement('li'),strong=document.createElement('strong');
    strong.textContent=act.title+': ';li.append(strong,act.text);transcript.append(li);
   }
  }
  const active=()=>visible&&intersecting&&!document.hidden;
  const stepped=()=>!reduce.matches&&(stepOverride??(acts[index].stepped===true));
  const sceneDepth=(key,fallback)=>{
   const value=acts[index].depth?.[key];return typeof value==='number'&&Number.isFinite(value)?clamp(value,0,1):fallback;
  };
  const offset=(x,y)=>{stage.style.setProperty('--px',x.toFixed(2)+'px');stage.style.setProperty('--py',y.toFixed(2)+'px');};
  function camera(elapsed,duration){
   const item=acts[index],progress=clamp(elapsed/duration,0,1),preset=item.camera??'push',clear=reduce.matches;
   const decay=running?Math.max(0,1-elapsed/325):0;
   const zoom=clear?0:preset==='push'?progress:preset==='pull'?1-progress:0;
   const shake=clear||preset!=='shake'?0:Math.sin(elapsed/14)*decay*8;
   stage.style.setProperty('--push',zoom.toFixed(3));
   stage.style.setProperty('--scene-shake',shake.toFixed(2)+'px');
   // One subdued local flare, never a full-field flash; disabled for reduced motion.
   stage.style.setProperty('--scene-impact',!clear&&item.impact===true?(decay*.12).toFixed(3):'0');
  }
  function gateAudio(){
   if(!ctx)return;
   clearTimeout(suspendTimer);
   if(!wantedSound||!active()){
    audioRevision++;for(const osc of notes){try{osc.stop();}catch{}}notes.clear();
    if(hum){hum.node.gain.cancelScheduledValues(ctx.currentTime);hum.node.gain.setTargetAtTime(0,ctx.currentTime,.04);}
    suspendTimer=setTimeout(()=>{if(!wantedSound||!active())Promise.resolve(ctx.suspend()).catch(()=>{});},220);
   }else if(hum){
    if(ctx.state!=='running')Promise.resolve(ctx.resume()).catch(()=>{});
    const t=ctx.currentTime;hum.node.gain.cancelScheduledValues(t);hum.node.gain.setTargetAtTime(acts[index].cue==='none'?0:.023,t,.24);
    hum.osc.frequency.setTargetAtTime(47+index*5,t,.25);
   }
  }
  function cue(){
   if(!wantedSound||!active()||ctx?.state!=='running')return;
   const style=acts[index].cue;
   if(style==='none')return;
   const frequencies=style==='chord'?[164.81,220,261.63]:style==='fracture'?[113,828]:style==='hum'?[92]:[[140,178,224][index%3]];
   for(const frequency of frequencies){
    const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
    osc.type=style==='fracture'?'triangle':'sine';osc.frequency.setValueAtTime(frequency,now);
    if(style==='fracture')osc.frequency.exponentialRampToValueAtTime(frequency*.52,now+.32);
    const peak=style==='fracture'?.018:style==='chord'?.013:.041;
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(peak,now+(style==='fracture'?.018:.07));gain.gain.exponentialRampToValueAtTime(.0001,now+.75);
    notes.add(osc);osc.onended=()=>{notes.delete(osc);osc.disconnect();gain.disconnect();};
    osc.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+.78);
   }
  }
  const sync=()=>{
   control(cycle,running?'Pause timed scenes':'Play timed scenes',running);
   control(sound,wantedSound?'Ambient sound on':'Ambient sound off',wantedSound);
   control(step,stepped()?'Motion on twos':'Motion on twos off',stepped());
   step.disabled=reduce.matches;
   control(tilt,tilting?'Tilt on':'Enable tilt',tilting);
   tilt.disabled=reduce.matches;
   previous.disabled=index===0;next.disabled=index===acts.length-1;
  };
  function paintWords(fraction){
   const end=Math.floor(clamp(fraction,0,1)*words.length);
   if(end===wordIndex)return;
   words.forEach((span,i)=>span.toggleAttribute('data-revealed',i<end));
   wordIndex=end;
  }
  function render(tone=false){
   const item=acts[index];elapsed=0;wordIndex=-1;lastPaint=-Infinity;
   useImage(art,item.background??item.image);useImage(character,item.character);useImage(foreground,item.foreground);
   stage.dataset.rim=item.rim==='magenta'?'magenta':'gold';
   stage.toggleAttribute('data-no-rims',item.lighting===false);
   stage.toggleAttribute('data-no-grain',item.grain===false);
   for(const [name,fallback] of [['background',.1],['character',.6],['foreground',.9]])
    stage.style.setProperty('--depth-'+name,String(sceneDepth(name,fallback)));
   reading.textContent=localArt(item.character)?'Layered artwork with depth, fog and foreground light effects.'
    :localArt(item.background??item.image)?'Existing illustration with depth, fog and foreground light effects.':'No background artwork has been assigned for this beat.';
   title.textContent=item.title;count.textContent=item.act ? 'ACT '+item.act+' OF '+Math.max(...acts.map(a=>a.act||1))+' · BEAT '+(index+1)+' OF '+acts.length : 'ACT '+(index+1)+' OF '+acts.length;
   copy.replaceChildren();words=item.text.split(/\s+/).map((line,i)=>{
    if(i)copy.append(' ');const span=document.createElement('span');span.className='arcane-word';span.textContent=line;copy.append(span);return span;
   });paintWords(running&&!reduce.matches?0:1);
   status.textContent='Act '+(index+1)+': '+item.title;sync();camera(0,item.duration??12000);
   gateAudio();if(tone)cue();kick();
  }
  function setRunning(value){
   running=value;
   if(!running){paintWords(1);camera(elapsed,acts[index].duration??12000);}
   sync();kick();
  }
  function kick(){
   if(active()&&!frame){last=0;frame=requestAnimationFrame(tick);}
  }
  function tick(now){
   frame=0;if(!active())return;
   const dt=last?Math.min(100,now-last):0;last=now;
   let duration=acts[index].duration??12000;
   if(running){elapsed+=dt;spent+=dt;
    if(elapsed>=duration){
     if(index<acts.length-1){index++;render(true);duration=acts[index].duration??12000;}
     else{
      setRunning(false);
      if(rewardId&&spent>=session*.95){
       const action=rewardId,store=window.LityfiedScouter,prior=store?.read()?.ids?.includes(action);
       const saved=!prior&&store?.record(action);
       status.textContent=saved?'End of motion comic. +25 Passport XP saved on this device.':'End of motion comic.';
      }else status.textContent='End of motion comic.';
     }
    }
   }
   const paintBucket=Math.floor(now/(1000/12));
   if(!stepped()||paintBucket!==lastPaint){
    lastPaint=paintBucket;needsPaint=false;
    const motion=!reduce.matches;
    offset(motion?px:0,motion?py:0);
    camera(elapsed,duration);
    if(motion&&running)paintWords(Math.max(.17,elapsed/Math.min(duration*.45,6500)));
   }
   if(!frame&&(running||needsPaint))frame=requestAnimationFrame(tick);
  }
  function to(which,focus){
   index=which;
   // Manual navigation never awards completion; a fresh continuous timed play may.
   spent=0;render(true);
   if(focus)(index===0?next:index===acts.length-1?previous:focus).focus();
  }
  previous.addEventListener('click',()=>{if(index>0)to(index-1,previous);});
  next.addEventListener('click',()=>{if(index<acts.length-1)to(index+1,next);});
  function begin(){
   if(running)return;
   if(!spent||(index===acts.length-1&&elapsed>=(acts[index].duration??12000))){index=0;spent=0;elapsed=0;}
   if(elapsed===0){running=true;render(true);}
   else setRunning(true);
  }
  cycle.addEventListener('click',()=>{if(running)setRunning(false);else begin();});
  step.addEventListener('click',()=>{if(!reduce.matches){stepOverride=!stepped();lastPaint=-Infinity;sync();kick();}});
  const setPoint=(x,y)=>{
   if(stepped()){px=x;py=y;needsPaint=true;kick();}
   else {px=x;py=y;offset(x,y);}
  };
  stage.addEventListener('pointermove',event=>{
   if(reduce.matches||event.pointerType==='touch'||tilting||!active())return;
   const r=stage.getBoundingClientRect();
   setPoint(clamp((event.clientX-r.x)/r.width-.5,-.5,.5)*20,clamp((event.clientY-r.y)/r.height-.5,-.5,.5)*12);
  });
  stage.addEventListener('pointerleave',()=>setPoint(0,0));
  const orient=evt=>{
   if(tilting&&active()&&!reduce.matches&&Number.isFinite(evt.gamma)&&Number.isFinite(evt.beta))
    setPoint(clamp(evt.gamma/3,-10,10),clamp((evt.beta-42)/5,-6,6));
  };
  tilt.hidden=typeof window.DeviceOrientationEvent!=='function'||!matchMedia('(pointer: coarse)').matches;
  tilt.addEventListener('click',async()=>{
   if(tilting){window.removeEventListener('deviceorientation',orient);tilting=false;setPoint(0,0);}
   else try{
    const ask=window.DeviceOrientationEvent?.requestPermission;
    if(ask&&await ask.call(window.DeviceOrientationEvent)!=='granted')throw Error();
    if(!visible||reduce.matches)return;
    tilting=true;window.addEventListener('deviceorientation',orient);
   }catch{status.textContent='Tilt unavailable. You can still use the scene buttons.';}
   sync();
  });
  sound.addEventListener('click',async()=>{
   if(wantedSound){wantedSound=false;gateAudio();sync();return;}
   const request=++audioRevision;clearTimeout(suspendTimer);
   try{
    const AC=window.AudioContext||window.webkitAudioContext;
    ctx??=new AC();await ctx.resume();
    if(request!==audioRevision||!active())return;
    if(!hum){
     const osc=ctx.createOscillator(),sub=ctx.createOscillator(),gain=ctx.createGain(),low=ctx.createGain();
     osc.type='sine';sub.type='sine';osc.frequency.value=47;sub.frequency.value=71;gain.gain.value=0;low.gain.value=.22;
     osc.connect(gain);sub.connect(low);low.connect(gain);gain.connect(ctx.destination);osc.start();sub.start();hum={node:gain,osc};
    }
    wantedSound=true;gateAudio();cue();
   }catch{wantedSound=false;status.textContent='Ambient audio unavailable. The comic still works.';}
   sync();
  });
  function suspend(){
   cancelAnimationFrame(frame);frame=0;last=0;px=0;py=0;offset(0,0);gateAudio();
  }
  function awake(){if(active()){gateAudio();kick();}else suspend();}
  reduce.addEventListener('change',()=>{
   if(reduce.matches){tilting=false;window.removeEventListener('deviceorientation',orient);offset(0,0);camera(elapsed,acts[index].duration??12000);paintWords(1);}
   sync();kick();
  });
  if('IntersectionObserver'in window)new IntersectionObserver(entries=>{intersecting=Boolean(entries[0]?.isIntersecting);awake();},{rootMargin:'0px'}).observe(comic);
  document.addEventListener('visibilitychange',awake);
  session=acts.reduce((time,item)=>time+(item.duration??12000),0);
  updateTranscript();render();
  return Object.freeze({begin,setStory(nextStory,nextReward){
   if(!nextStory?.acts?.length)return;
   setRunning(false);suspend();acts=nextStory.acts;rewardId=nextReward||null;
   index=0;spent=0;stepOverride=null;session=acts.reduce((sum,item)=>sum+(item.duration??12000),0);
   updateTranscript();render();
  },show(value){
   visible=Boolean(value);
   if(!visible){tilting=false;window.removeEventListener('deviceorientation',orient);setRunning(false);}
   // Re-evaluate after the section becomes visible; observer stops it again if below viewport.
   if(visible)intersecting=true;
   awake();
  }});
 }
 window.ArcaneSceneEngine=Object.freeze({mount});
})();
