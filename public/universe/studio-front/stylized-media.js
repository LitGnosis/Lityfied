(() => {
 'use strict';
 const gates = Object.freeze({'programming-teaser':'video','universe-arcade':'image','cosmic-codex':'image'});
 // Pure resolver: usable by a DOM consumer or a component rendering layer.
 function resolve(manifest, key) {
  if (!Object.hasOwn(gates,key) || manifest?.version !== 1 || !manifest.entries ||
      !Object.hasOwn(manifest.entries,key)) return null;
  const e=manifest.entries[key], kind=gates[key];
  if (e?.status !== 'approved' || (e.type !== kind && !String(e.type).startsWith(kind+'/')) ||
      typeof e.src !== 'string' || !/^\/media\/stylized\/(?:[a-z0-9_-]+\/)*[a-z0-9][a-z0-9._-]*\.(?:webp|avif|png|jpg|jpeg|mp4|webm)$/i.test(e.src) ||
      (kind==='image' ? !/\.(webp|avif|png|jpe?g)$/i.test(e.src) : !/\.(mp4|webm)$/i.test(e.src))) return null;
  return e.src;
 }
 if (typeof module==='object' && module.exports) { module.exports={resolve}; return; }
 window.LityfiedStylizedMedia=Object.freeze({resolve});
 const surfaces=document.querySelectorAll('[data-stylized-image],[data-stylized-video]');
 if(!surfaces.length || navigator.connection?.saveData || matchMedia('(prefers-reduced-data: reduce)').matches)return;
 fetch('/media/stylized/manifest.json',{credentials:'omit',mode:'same-origin',redirect:'error'})
  .then(response=>response.ok?response.json():null).then(manifest=>{
   for(const target of surfaces){
    const key=target.dataset.stylizedImage||target.dataset.stylizedVideo, src=resolve(manifest,key);
    if(!src)continue;
    if(target instanceof HTMLVideoElement){
     const original=target.getAttribute('src'), dialog=target.closest('dialog');
     const apply=()=>{
      target.addEventListener('error',()=>{if(target.getAttribute('src')===src){target.src=original;target.load();}},{once:true});
      target.src=src;
     };
     if(dialog?.open)dialog.addEventListener('close',apply,{once:true});else apply();
    }else{
     const image=new Image();image.alt='';image.decoding='async';image.loading='lazy';
     image.className='approved-studio-image';
     image.addEventListener('load',()=>target.classList.add('has-approved-art'),{once:true});
     image.addEventListener('error',()=>image.remove(),{once:true});
     image.src=src;target.prepend(image);
    }
   }
  }).catch(()=>{ /* Original imagery and playback remain usable. */ });
})();
