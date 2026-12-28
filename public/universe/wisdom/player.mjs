// Filled only from a verified completed unlisted upload. Never accept IDs from a query parameter.
export const PROGRAMS=Object.freeze({
 'james-allen':Object.freeze({title:'James Allen: As a Man Thinketh',videoId:'Pdei0UQVUvs',duration:637.041667})
});
if(typeof document!=='undefined'){
 const section=document.getElementById('wisdom-player'),box=document.getElementById('wisdom-media'),title=document.getElementById('wisdom-title'),source=document.getElementById('wisdom-source');
 let previous=null;
 function close(){box.replaceChildren();section.hidden=true;previous?.focus();}
 document.querySelectorAll('[data-wisdom-id]').forEach(b=>b.addEventListener('click',()=>{
  const p=PROGRAMS[b.dataset.wisdomId];if(!p||!/^[-_A-Za-z0-9]{11}$/.test(p.videoId))return;
  close();previous=b;title.textContent=p.title;section.hidden=false;source.href='https://www.youtube.com/watch?v='+p.videoId;
  const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+p.videoId+'?autoplay=1&playsinline=1&rel=0';f.title=p.title;f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';box.append(f);section.focus();section.scrollIntoView({block:'start'});
 }));
 document.getElementById('wisdom-stop').addEventListener('click',close);window.addEventListener('pagehide',()=>box.replaceChildren());
}
