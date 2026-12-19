(() => {
 'use strict';
 const scene=document.querySelector('.picture'), chapter=document.querySelector('#chapter'),caption=document.querySelector('#caption');
 const text=[...document.querySelectorAll('details li')].map(x=>x.textContent), prev=document.querySelector('#previous'),next=document.querySelector('#next'),play=document.querySelector('#play'),status=document.querySelector('#play-status');
 let index=0,timer=0,playStarted=0,remaining=5000,running=false,ended=false;
 function show(){
  scene.dataset.scene=String(index); chapter.textContent='Beat '+(index+1)+' of '+text.length;
  caption.textContent=text[index];
  prev.disabled=index===0;next.disabled=index===text.length-1;
  play.textContent=running?'Pause':ended?'Play again':remaining<5000?'Resume':'Play all beats';
 }
 function stop(){
  if(!running)return;
  remaining=Math.max(1,remaining-(performance.now()-playStarted));
  clearTimeout(timer);running=false;show();
 }
 function run(){
  running=true;playStarted=performance.now();show();
  timer=window.setTimeout(()=>{
   remaining=5000;
   if(index<text.length-1){index++;run();}
   else{running=false;ended=true;show();status.textContent='End of the story.';}
  },remaining);
 }
 function manually(i){
  stop();index=i;remaining=5000;ended=false;show();status.textContent=chapter.textContent+': '+text[index];
 }
 play.addEventListener('click',()=>{
  if(running){stop();return;}
  status.textContent='';
  if(ended||remaining===5000)index=0;
  ended=false;run();
 });
 prev.addEventListener('click',()=>manually(Math.max(0,index-1)));
 next.addEventListener('click',()=>manually(Math.min(text.length-1,index+1)));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 document.querySelector('.controls').hidden=false;
 show();
})();
