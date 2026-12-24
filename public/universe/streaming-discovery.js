'use strict';
(()=>{
  for(const section of document.querySelectorAll('.stream-shelf')){
    const row=section.querySelector('.stream-row'),controls=section.querySelector('.shelf-controls'),back=section.querySelector('[data-shelf-back]'),next=section.querySelector('[data-shelf-next]');
    if(!row||!controls||!back||!next)continue;
    const render=()=>{
      const max=row.scrollWidth-row.clientWidth;
      controls.hidden=max<2||section.hidden;
      back.disabled=row.scrollLeft<2;
      next.disabled=row.scrollLeft>=max-2;
    };
    const step=direction=>row.scrollBy({left:direction*Math.max(160,row.clientWidth*.8),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    back.addEventListener('click',()=>step(-1));next.addEventListener('click',()=>step(1));row.addEventListener('scroll',render,{passive:true});
    if('ResizeObserver' in window)new ResizeObserver(render).observe(row);
    window.addEventListener('resize',render);
    const observer=new MutationObserver(records=>{if(records.some(r=>r.target===section||r.target.matches('article')))requestAnimationFrame(render);});observer.observe(section,{subtree:true,attributes:true,attributeFilter:['hidden']});
    render();
  }
})();
(()=>{
 const details=document.querySelector('.resume-discovery'),list=details?.querySelector('[data-progress-list]');
 if(!details||!list)return;
 let opened=false;
 const openIfSaved=()=>{if(!opened&&list.querySelector('li a')){details.open=true;opened=true;}};
 new MutationObserver(openIfSaved).observe(list,{childList:true,subtree:true});
 openIfSaved();
})();
