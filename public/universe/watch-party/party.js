'use strict';
(()=>{
 const $=id=>document.getElementById(id),video=$('player');
 const titles=Object.freeze({
  'programming-episode-one':{label:'The Programming — Episode 01',src:'/universe/programming-episode-one/episode.mp4',page:'/universe/watch-programming-episode-one.html',tracks:[['en','English','/universe/programming-episode-one/en.vtt']]},
  'borrowed-door':{label:'The Borrowed Door',src:'/universe/the-borrowed-door.mp4',page:'/universe/watch-borrowed-door.html',tracks:[['en','English','/universe/the-borrowed-door-en.vtt'],['es','Español','/universe/the-borrowed-door-es.vtt']]},
  'vespera-seventh-window':{label:'Vespera and the Seventh Window',src:'/universe/friday-lore/vespera-and-the-seventh-window/short.mp4',page:'/universe/watch-vespera-seventh-window.html',tracks:[['en','English','/universe/friday-lore/vespera-and-the-seventh-window/en.vtt'],['es','Español','/universe/friday-lore/vespera-and-the-seventh-window/es.vtt']]}
 });
 const validCode=code=>/^[A-Za-z0-9_-]{24}$/.test(code);
 let room='',token='',state=null,seq=0,available=false,opening=false,active=false,armed=false,playPending=false,mediaBroken=false,inflight='',pending=null,loop=0,nextAt=0,received=0,lag=0,errors=0,seekingChoice=false;
 const text=(id,msg)=>{$(id).textContent=msg};
 const lobby=msg=>text('lobbyStatus',msg),roomStatus=msg=>text('roomStatus',msg),syncStatus=msg=>text('syncStatus',msg);
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const stamp=n=>{n=Math.max(0,Math.floor(n||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
 const inviteFragment=location.hash.slice(1);
 if(validCode(inviteFragment)){$('joinCode').value=inviteFragment;history.replaceState(null,'',location.pathname);}
 async function request(body,auth=''){
  const headers={'Content-Type':'application/json'};if(auth)headers.Authorization='Bearer '+auth;
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),['create','join','status'].includes(body.action)?12000:4000);
  try{
   const r=await fetch('/api/watch-party',{method:'POST',body:JSON.stringify(body),headers,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
   const result=await r.json();if(!r.ok){const e=new Error(typeof result.error==='string'?result.error:'Invitation service unavailable.');e.status=r.status;throw e}return result;
  }finally{clearTimeout(deadline)}
 }
 function buttons(){
  $('create').disabled=!available||opening;$('join').disabled=!available||opening;
 }
 async function availability(){
  if(opening||active)return;available=false;buttons();$('retry').hidden=true;lobby('Checking feature availability…');
  try{const r=await request({action:'status'});available=r.available===true;lobby(available?'Ready to create or join a private invitation.':'Private watch parties are not enabled.');}
  catch(e){lobby(e.name==='AbortError'?'Invitation service did not respond. Watch independently or retry.':e.message||'Invitation service unavailable.');}
  finally{$('retry').hidden=available;buttons()}
 }
 $('retry').addEventListener('click',availability);
 function setupMedia(id){
  const item=titles[id];if(!item)throw new Error('This film is not available for private viewing.');
  video.pause();video.replaceChildren();video.src=item.src;video.load();
  for(const [lang,label,src] of item.tracks){
   const track=document.createElement('track');track.kind='captions';track.srclang=lang;track.label=label;track.src=src;video.append(track);
  }
  $('caption').replaceChildren(new Option('Off',''),...item.tracks.map(([lang,label])=>new Option(label,lang)));
  $('fallback').href=item.page;text('title',item.label);armed=false;playPending=false;mediaBroken=false;seekingChoice=false;text('activate','Enable synced playback');
 }
 async function open(action,value){
  if(!available||opening||active)return;
  opening=true;buttons();lobby(action==='create'?'Creating your invitation…':'Joining your friend…');
  const waiting=setTimeout(()=>lobby('Waiting for the invitation service. Please do not resubmit…'),3000);
  try{
   const start=performance.now(),r=await request(action==='create'?{action,title:value}:{action,room:value});
   if(!validCode(r.room)||typeof r.token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(r.token)||!Object.hasOwn(titles,r.state?.title))throw new Error('Invalid invitation response.');
   setupMedia(r.state.title);
   room=r.room;token=r.token;seq=0;active=true;pending=null;state=r.state;errors=0;nextAt=0;received=performance.now();lag=Math.min(1000,(received-start)/2);$('lobby').hidden=true;$('room').hidden=false;
   $('inviteBox').hidden=state.role!=='host'||state.guestJoined;
   $('invite').value=state.role==='host'?location.origin+'/watch/party#'+room:'';
   $('hostControls').hidden=state.role!=='host';$('seek').max=String(state.duration);
   render();schedule(300);
  }catch(e){lobby(e.name==='AbortError'?'Invitation timed out. No automatic retry; an orphaned room will expire. Try again manually or watch independently.':e.message||'Invitation unavailable.');}
  finally{clearTimeout(waiting);opening=false;buttons()}
 }
 $('create').addEventListener('click',()=>open('create',$('film').value));
 $('joinForm').addEventListener('submit',e=>{e.preventDefault();const code=$('joinCode').value.trim();if(!validCode(code)){lobby('Enter the full invitation code.');return}open('join',code)});
 $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('invite').value);roomStatus('Invitation copied. Share it with one friend only.')}catch{$('invite').focus();$('invite').select();roomStatus('Select and copy the invitation link manually.')}})
 function target(){
  if(!state)return 0;
  const advance=state.playing?Math.max(0,performance.now()-received+lag)/1000:0;
  return clamp(state.position+advance,0,state.duration);
 }
 function sync(){
  if(!active||!state||state.phase!=='active'||mediaBroken){video.pause();return}
  if(performance.now()-received>5000){video.pause();syncStatus('Connection delayed. Your playback is locally paused until a fresh update arrives.');return}
  const aim=target();text('clock',stamp(aim)+' / '+stamp(state.duration));
  if(!seekingChoice){$('seek').value=String(aim);text('seekTime',stamp(aim))}
  if(video.readyState>=1&&!video.seeking){
   if(Number.isFinite(video.duration)&&Math.abs(video.duration-state.duration)>.25){mediaBroken=true;video.pause();syncStatus('This public film does not match the expected duration. Watch independently.');return}
   if(Math.abs(video.currentTime-aim)>.65)video.currentTime=aim;
  }
  if(!armed){video.pause();syncStatus('Enable synced playback on this device when you are ready.');return}
  if(!state.playing){video.pause();syncStatus('Shared playback paused.');return}
  if(video.paused&&!playPending){
   playPending=true;video.play().then(()=>{syncStatus('Shared playback following the host.');}).catch(()=>{armed=false;text('activate','Enable synced playback');syncStatus('Tap Enable synced playback to allow playback in this browser.');}).finally(()=>{playPending=false});
  }else syncStatus('Shared playback following the host.');
 }
 function render(){
  if(!state)return;
  text('role',state.role==='host'?'HOST • SHARED CONTROLS':'GUEST • FOLLOWING HOST');
  const connected=state.phase==='active',host=state.role==='host',locked=Boolean(pending);
  $('inviteBox').hidden=state.role!=='host'||state.guestJoined||state.phase==='closed';
  $('play').disabled=!connected||!host||locked;$('pause').disabled=!connected||!host||locked;
  $('seek').disabled=!connected||!host||locked;$('seekApply').disabled=!connected||!host||locked;
  $('activate').disabled=!connected||mediaBroken;
  roomStatus(state.phase==='waiting'?'Waiting for one friend to join. Share your private invitation.':state.phase==='active'?'Both viewers joined. The host controls shared playback.':'Your watch party ended. Watch independently or leave.');
  if(state.phase==='closed'){active=false;token='';room='';clearTimeout(loop);video.pause();$('activate').disabled=true;syncStatus('Shared playback ended.');}
  else sync();
 }
 function schedule(delay=650){clearTimeout(loop);if(active)loop=setTimeout(tick,Math.max(delay,nextAt-performance.now()))}
 async function tick(){
  if(!active||inflight===token)return;
  const currentToken=token,start=performance.now();inflight=token;
  const command=pending;pending=null;
  try{
   const r=await request(command?{action:'control',room,seq:seq++,...command}:{action:'poll',room,seq:seq++},token);
   if(!active||token!==currentToken)return;
   state=r.state;received=performance.now();lag=Math.min(1000,(received-start)/2);errors=0;if(command)seekingChoice=false;render();
  }catch(e){
   if(!active||token!==currentToken)return;
   // Never replay a possibly-applied playback command; reconcile by the next poll.
   errors++;if(e.status===404||errors>=3){active=false;token='';room='';video.pause();roomStatus('Connection ended. Watch independently or leave.');$('play').disabled=$('pause').disabled=$('seek').disabled=$('seekApply').disabled=$('activate').disabled=true}
   else{roomStatus(command?'Control response unavailable; checking shared state without repeating it.':'Connection interrupted; checking again…');}
  }finally{if(inflight===currentToken)inflight='';if(active&&token===currentToken){nextAt=performance.now()+300;schedule(pending?0:650)}}
 }
 function command(op,position){
  if(!active||state?.role!=='host'||state.phase!=='active'||pending)return;
  pending=op==='seek'?{op,position:clamp(position,0,state.duration)}:{op};
  $('play').disabled=$('pause').disabled=$('seek').disabled=$('seekApply').disabled=true;
  roomStatus('Sending shared playback control…');schedule(0);
 }
 $('play').addEventListener('click',()=>command('play'));$('pause').addEventListener('click',()=>command('pause'));
 $('seek').addEventListener('input',()=>{seekingChoice=true;text('seekTime',stamp(Number($('seek').value)))})
 $('seekApply').addEventListener('click',()=>command('seek',Number($('seek').value)));
 $('activate').addEventListener('click',()=>{
  if(!active||state?.phase!=='active'||mediaBroken)return;
  armed=!armed;text('activate',armed?'Pause local playback':'Enable synced playback');
  if(!armed){video.pause();syncStatus('Local playback paused; your friend’s timeline is unchanged.');return}
  sync();
 });
 $('mute').addEventListener('click',()=>{video.muted=!video.muted;$('mute').setAttribute('aria-pressed',String(video.muted));text('mute',video.muted?'Unmute':'Mute')});
 $('volume').addEventListener('input',()=>{video.volume=Number($('volume').value)});
 $('caption').addEventListener('change',()=>{for(let i=0;i<video.textTracks.length;i++){const track=video.textTracks[i];track.mode=track.language===$('caption').value?'showing':'disabled'}});
 video.addEventListener('loadedmetadata',sync);
 video.addEventListener('error',()=>{mediaBroken=true;video.pause();syncStatus('Film unavailable on this device. Open the public viewing page instead.');$('activate').disabled=true});
 const periodic=setInterval(sync,200);
 $('leave').addEventListener('click',async()=>{
  const oldRoom=room,oldToken=token;active=false;room='';token='';state=null;pending=null;armed=false;clearTimeout(loop);video.pause();video.removeAttribute('src');video.replaceChildren();video.load();
  $('room').hidden=true;$('lobby').hidden=false;$('invite').value='';$('joinCode').value='';lobby('Room left. Create or join a new invitation.');buttons();
  if(oldRoom&&oldToken)try{await request({action:'leave',room:oldRoom},oldToken)}catch{}
 });
 window.addEventListener('pagehide',()=>{clearTimeout(loop);clearInterval(periodic);video.pause();room='';token='';active=false;});
 availability();
})()
