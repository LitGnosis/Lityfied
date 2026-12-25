// Presentation only. Existing independent title playback, consent and privacy
// controls remain intact. Never activate app navigation on a family route.
import {mountChristmasGreeting} from './christmas.mjs';
if (['/','/watch','/universe/tv.html'].includes(location.pathname)) {
 mountChristmasGreeting({document,pathname:location.pathname,window});
 const shell=document.getElementById('watch-app-shell'), hero=document.getElementById('watch-app-hero');
 const rails=document.getElementById('watch-app-rails'), live=document.getElementById('watch-app-live');
 const library=document.getElementById('watch-app-library-details'), device=document.getElementById('watch-app-device'), extras=document.getElementById('watch-app-extras');
 let enhanced=false;
 const disclose=element=>{
   if(!element)return;
   for(let node=element;node&&node!==document.body;node=node.parentElement)if(node instanceof HTMLDetailsElement)node.open=true;
 };
 const followHash=()=>{
   if(!location.hash)return;
   let id;
   try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
   if(id.length>128)return;
   const target=document.getElementById(id);
   if(target){disclose(target);requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));}
 };
 const refresh=()=>{
   if(shell?.childElementCount)document.body.classList.add('watch-app-shell-ready');
   if(hero?.childElementCount)document.body.classList.add('watch-app-hero-ready');
   const anchor=document.getElementById('watch-app-live-anchor');
   if(anchor&&live&&live.parentElement!==anchor)anchor.append(live);
   if(!enhanced&&shell?.childElementCount&&hero?.childElementCount&&rails?.childElementCount) {
     enhanced=true;
     document.body.classList.add('watch-app-ready');
     // End the enhanced viewer with its actual company/legal footer, after
     // the legacy search and settings panels. The static fallback stays intact.
     const footer=rails.querySelector('.wr-home-footer');
     const main=document.querySelector('body > main');
     if(footer&&main){footer.setAttribute('role','contentinfo');footer.setAttribute('aria-label','Lityfied information');main.append(footer);}
     // Preserve title deep links and legacy search anchors. Without successful
     // enhancement all server-rendered legacy content remains accessible.
     const params=new URLSearchParams(location.search);
     if(library)library.open=false;
     if(device)device.open=params.has('title');
     if(extras)extras.open=false;
     followHash();
   }
 };
 // Links from new and legacy navigation reveal their real target before the
 // browser performs its ordinary semantic anchor scroll. No network/storage.
 document.addEventListener('click',event=>{
   const anchor=event.target.closest?.('a[href]');
   if(!anchor)return;const raw=anchor.getAttribute('href');
   if(!raw?.startsWith('#'))return;
   let id;try{id=decodeURIComponent(raw.slice(1));}catch{return;}
   disclose(document.getElementById(id));
 });
 window.addEventListener('hashchange',followHash);
 for(const node of [shell,hero,rails,live])if(node)new MutationObserver(refresh).observe(node,{childList:true});
 refresh();
}
