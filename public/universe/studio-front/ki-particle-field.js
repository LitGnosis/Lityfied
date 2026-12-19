(() => {
  "use strict";
  const host=document.querySelector(".ki-hero");
  const canvas=host?.querySelector(".ki-particles");
  if(!canvas)return;
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const forced=matchMedia("(forced-colors: active)");
  const quiet=matchMedia("(prefers-reduced-data: reduce)");
  let visible=true,frame=0,last=0,width=1,height=1,surge=0,lastImpact=0,offTimer=0;
  let particles=[];
  const eligible=()=>!reduced.matches&&!forced.matches&&!quiet.matches&&!navigator.connection?.saveData&&!document.hidden&&visible;
  function resize(){
    const r=host.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5);
    width=Math.max(1,r.width);height=Math.max(1,r.height);
    canvas.width=Math.floor(width*d);canvas.height=Math.floor(height*d);
    ctx.setTransform(d,0,0,d,0,0);
    const n=width<680?18:32;
    particles=Array.from({length:n},(_,i)=>({x:Math.random()*width,y:Math.random()*height,z:.8+Math.random()*1.9,v:3+Math.random()*10,phase:Math.random()*6.28,warm:i%3!==0}));
  }
  function tick(now){
    frame=0;
    if(!eligible())return;
    const step=Math.min(.034,(now-(last||now))/1000);last=now;
    ctx.clearRect(0,0,width,height);
    surge=Math.max(0,surge-step*1.8);
    for(const p of particles){
      p.y-=(p.v+68*surge)*step;p.x+=Math.sin(now*.0005+p.phase)*(4+surge*13)*step;
      if(p.y<-8){p.y=height+4;p.x=Math.random()*width;}
      ctx.fillStyle=p.warm? "rgba(245,176,65,.55)":"rgba(0,240,255,.42)";
      const radius=p.z*(1+.45*surge);
      ctx.beginPath();
      for(let i=0;i<6;i++){const a=i*Math.PI/3;const x=p.x+radius*Math.cos(a),y=p.y+radius*Math.sin(a);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);}
      ctx.closePath();ctx.fill();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    if(eligible()){if(!frame){last=0;frame=requestAnimationFrame(tick);}}
    else{cancelAnimationFrame(frame);frame=0;last=0;ctx.clearRect(0,0,width,height);}
  }
  function boundarySurge(ev){
    const t=ev.target.closest?.(".ki-aura-hover");
    if(eligible()&&t&&!t.contains(ev.relatedTarget))surge=.58;
  }
  host.addEventListener("pointerover",boundarySurge);
  host.addEventListener("focusin",boundarySurge);
  host.addEventListener("click",e=>{
    const button=e.target.closest(".impact-button");
    if(!button||!eligible()||performance.now()-lastImpact<400)return;
    lastImpact=performance.now();surge=1;
    host.dataset.impact=button.dataset.impact="on";
    clearTimeout(offTimer);offTimer=setTimeout(()=>{delete host.dataset.impact;delete button.dataset.impact;},190);
  });
  document.addEventListener("visibilitychange",sync);
  for(const mq of [reduced,forced,quiet])mq.addEventListener?.("change",sync);
  navigator.connection?.addEventListener?.("change",sync);
  if("ResizeObserver" in window)new ResizeObserver(resize).observe(host);else window.addEventListener("resize",resize,{passive:true});
  if("IntersectionObserver" in window)new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting===true;sync();}).observe(host);
  resize();sync();
})();
