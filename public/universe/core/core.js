(() => {
  'use strict';
  const by=id=>document.getElementById(id), view=by('core-view'), fallback=by('fallback'), status=by('status'), surge=by('surge');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let angle=0, drag=null, visual=null, activeUntil=0, timer, recorded=false;
  function turn(amount){
    angle=(angle+amount)%(2*Math.PI);
    fallback.style.setProperty('--turn',`${angle*180/Math.PI}deg`);
    visual?.render();
  }
  by('left').onclick=()=>turn(-Math.PI/9);by('right').onclick=()=>turn(Math.PI/9);
  view.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(e.key==='ArrowLeft'?-Math.PI/9:Math.PI/9);}});
  view.addEventListener('pointerdown',e=>{if(drag||e.button!==0)return;drag={id:e.pointerId,x:e.clientX};view.setPointerCapture?.(e.pointerId);});
  view.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;turn((e.clientX-drag.x)*.012);drag.x=e.clientX;});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
  surge.onclick=()=>{
    if(performance.now()<activeUntil)return;
    activeUntil=performance.now()+900;fallback.classList.add('active');surge.disabled=true;
    if(!recorded){
      try{recorded=Boolean(window.LityfiedScouter?.record('core:first-surge'));}catch{}
    }
    status.textContent='Surge complete: the relay rings are illuminated.';
    clearTimeout(timer);timer=setTimeout(()=>{fallback.classList.remove('active');surge.disabled=false;visual?.render();},920);
    visual?.render();
  };
  function downgrade(message){
    visual?.dispose();visual=null;fallback.hidden=false;view.dataset.renderer='fallback';status.textContent=message;
  }
  import('/universe/core/three.module.min.js').then(T=>{
    let renderer;
    try{
      if(!('WebGL2RenderingContext' in window))throw Error('No WebGL2');
      renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));renderer.setClearColor(0,0); 
    }catch{downgrade('Lightweight relay active. Rotation and surge work without WebGL.');return;}
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.1,50), assembly=new T.Group();
    camera.position.set(0,1.05,7.6);camera.lookAt(0,0,0);scene.add(assembly);
    scene.add(new T.HemisphereLight(0xf7ceff,0x392668,2.1));
    const key=new T.DirectionalLight(0xffe4ad,2.3);key.position.set(4,5,6);scene.add(key);
    const gradient=new T.DataTexture(new Uint8Array([35,115,218,255]),4,1,T.RedFormat);
    gradient.minFilter=gradient.magFilter=T.NearestFilter;gradient.needsUpdate=true;
    const toon=new T.MeshToonMaterial({color:0x9457e7,emissive:0x32165d,gradientMap:gradient});
    const prism=new T.Mesh(new T.IcosahedronGeometry(.95,1),toon);assembly.add(prism);
    const outline=new T.Mesh(prism.geometry,new T.MeshBasicMaterial({color:0x110c1a,side:T.BackSide}));outline.scale.setScalar(1.045);prism.add(outline);
    const waveMaterial=new T.MeshBasicMaterial({color:0xffc166,transparent:true,opacity:0,depthWrite:false,wireframe:true});
    const wave=new T.Mesh(new T.SphereGeometry(1,18,12),waveMaterial);wave.visible=false;scene.add(wave);
    const edges=new T.LineSegments(new T.EdgesGeometry(prism.geometry,10),new T.LineBasicMaterial({color:0xf3beff}));prism.add(edges);
    const rings=[];
    for(const [i,color] of [0xdc86f9,0x77deff,0xffbb65].entries()){
      const group=new T.Group(), material=new T.MeshToonMaterial({color,gradientMap:gradient,emissive:color,emissiveIntensity:.25});
      const radius=1.42+i*.29;group.add(new T.Mesh(new T.TorusGeometry(radius,.055,8,64),material));
      for(let j=0;j<6;j++){const a=j*Math.PI/3;const tile=new T.Mesh(new T.BoxGeometry(.17,.11,.11),material);tile.position.set(Math.cos(a)*radius,Math.sin(a)*radius,0);tile.rotation.z=a;group.add(tile);}
      group.rotation.set(.33+i*.59,.16-i*.63,i*.73);assembly.add(group);rings.push({group,material,z:i*.73});
    }
    let raf=0, disposed=false;
    function render(){
      if(disposed)return;
      cancelAnimationFrame(raf);
      const t=Math.max(0,Math.min(1,(activeUntil-performance.now())/900)), pulse=reduced.matches?(t>0?.65:0):Math.sin(t*Math.PI);
      assembly.rotation.y=angle;prism.rotation.z=.38+(reduced.matches?0:pulse*.45);
      prism.scale.setScalar(1+(reduced.matches?0:pulse*.18));toon.emissiveIntensity=.65+pulse*1.45;
      for(const {group,material,z} of rings){group.rotation.z=z+(reduced.matches?0:pulse*.62);material.emissiveIntensity=.25+pulse*1.55;}
      wave.visible=t>0;wave.scale.setScalar(reduced.matches?1.65:1+(1-t)*2.2);
      waveMaterial.opacity=reduced.matches?.2:t*.34;
      renderer.render(scene,camera);
      if(t>0&&!reduced.matches&&!document.hidden)raf=requestAnimationFrame(render);
    }
    const size=()=>{const w=Math.max(1,view.clientWidth),h=Math.max(1,view.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render();};
    const observer=new ResizeObserver(size);observer.observe(view);
    view.append(renderer.domElement);renderer.domElement.setAttribute('aria-hidden','true');
    renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();downgrade('3D became unavailable. The lightweight relay is still playable.');},{once:true});
    visual={render,dispose(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});gradient.dispose();renderer.dispose();renderer.domElement.remove();}};
    fallback.hidden=true;view.dataset.renderer='webgl';status.textContent='3D core ready. Rotate or send a surge.';size();
  }).catch(()=>downgrade('Lightweight relay active. The 3D module did not load.'));
})();
