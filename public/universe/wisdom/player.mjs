// Files live in the Lit Gnosis business Drive, not on a video channel.
// Only the two explicitly approved link-only assets are enabled. Click to load.
const preview=id=>'https://drive.google.com/file/d/'+id+'/preview';
export const PROGRAMS=Object.freeze({
 'james-allen':Object.freeze({title:'James Allen: As a Man Thinketh',url:preview('1qLSbNEhxn4KCdgQbM-uSU0EJv6bKmy8V'),duration:637.041667,poster:'/universe/wisdom/assets/james-allen-square.jpg'}),
 'helena-blavatsky':Object.freeze({title:'Helena P. Blavatsky: The Key to Theosophy',url:preview('1MUHD6PRmAaTVLZc9I3AbPYzUuyyND7R1'),duration:627.875,poster:'/universe/wisdom/assets/helena-blavatsky-square.jpg'})
});
if(typeof document!=='undefined'){
 const section=document.getElementById('wisdom-player'),box=document.getElementById('wisdom-media'),title=document.getElementById('wisdom-title'),status=document.getElementById('wisdom-status'),retry=document.getElementById('wisdom-retry');
 let previous=null;
 function clear(){box.replaceChildren();retry.hidden=true;status.textContent='';}
 function close(){clear();section.hidden=true;previous?.focus();}
 function open(b){const p=PROGRAMS[b.dataset.wisdomId];if(!p)return;clear();previous=b;title.textContent=p.title;section.hidden=false;
  const f=document.createElement('iframe');f.src=p.url;f.title=p.title;f.allow='autoplay; fullscreen; picture-in-picture';f.allowFullscreen=true;f.referrerPolicy='no-referrer';
  status.textContent='Press play to watch with sound.';retry.hidden=false;
  f.addEventListener('error',()=>{if(f.isConnected)status.textContent='This screening could not load. Please try again.';});
  box.append(f);section.focus();section.scrollIntoView({block:'start'});
 }
 document.querySelectorAll('[data-wisdom-id]').forEach(b=>b.addEventListener('click',()=>open(b)));
 retry.addEventListener('click',()=>{if(previous)open(previous);});
 document.getElementById('wisdom-stop').addEventListener('click',close);
 window.addEventListener('pagehide',clear);
}
