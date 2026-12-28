const base='https://assets.science.nasa.gov/content/dam/science/cds/svs/';
export const PROGRAMS=Object.freeze({
 venus:Object.freeze({title:'Venus: Forgotten Sister Planet or Our Next Frontier?',src:base+'a010000/a013500/a013584/GarvinVenuslecture2.mp4',poster:'/universe/public-domain/assets/venus.jpg',cc:'/universe/public-domain/assets/venus.vtt',source:'https://science.nasa.gov/svs/venus-forgotten-sister-planet-or-our-next-frontier/',duration:2013.96,width:1920,height:1080}),
 heliophysics:Object.freeze({title:'Heliophysics Overview',src:base+'a010000/a013100/a013166/TWITTER_720_13166_NASAClean_twitter_720.mp4',poster:'/universe/public-domain/assets/heliophysics.jpg',cc:'/universe/public-domain/assets/heliophysics.vtt',source:'https://science.nasa.gov/svs/heliophysics-overview/',duration:351.296,width:1280,height:720})
});
if(typeof document!=='undefined'){
 const section=document.getElementById('pd-player'),box=document.getElementById('pd-media'),status=document.getElementById('pd-status'),title=document.getElementById('pd-title'),source=document.getElementById('pd-source');
 let player=null,previous=null;
 function release(){if(!player)return;const old=player;player=null;old.pause();old.removeAttribute('src');old.load();old.remove();}
 function close(){release();section.hidden=true;previous?.focus();}
 for(const button of document.querySelectorAll('button[data-pd-id]'))button.addEventListener('click',()=>{
  const id=button.dataset.pdId;if(!Object.hasOwn(PROGRAMS,id))return;const p=PROGRAMS[id];release();previous=button;section.hidden=false;title.textContent=p.title;source.href=p.source;source.rel='noreferrer';status.textContent='Starting the original source…';
  const v=document.createElement('video');player=v;v.controls=true;v.playsInline=true;v.preload='none';v.crossOrigin='anonymous';v.poster=p.poster;v.setAttribute('aria-label',p.title);
  const cc=document.createElement('track');cc.kind='captions';cc.label='English — publisher captions';cc.srclang='en';cc.src=p.cc;cc.default=true;v.append(cc);
  v.addEventListener('loadedmetadata',()=>{if(player!==v)return;if(v.videoWidth<p.width||v.videoHeight<p.height||Math.abs(v.duration-p.duration)>1){release();status.textContent='The source metadata changed. Open the original source.';}});
  v.addEventListener('playing',()=>{if(player===v)status.textContent='';});
  v.addEventListener('error',()=>{if(player===v){release();status.textContent='Source temporarily unavailable. Open the original source.';}});
  box.append(v);v.src=p.src;v.play().catch(()=>{if(player===v)status.textContent='Press Play to start, or open the original source.';});section.focus();section.scrollIntoView({block:'start'});
 });
 document.getElementById('pd-stop').addEventListener('click',close);window.addEventListener('pagehide',release);
}
