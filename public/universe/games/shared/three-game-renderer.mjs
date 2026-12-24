/* Original render-only WebGL2 scenes using the existing MIT Three.js r170
 * vendor. The game simulations remain authoritative. No networking,
 * accounts, imported models, assets, shaders from third parties, or audio. */
import * as T from '../../core/three.module.min.js';
const TAU=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const RACE_W=960,RACE_H=540,ARENA_W=960,ARENA_H=640,ROAD_HALF=5.6,LOOK=250,UNIT=48;
const temp=new T.Object3D(),vector=new T.Vector3(),color=new T.Color();
const material=(hex,emissive=0x000000,intensity=0)=>new T.MeshStandardMaterial({color:hex,emissive,emissiveIntensity:intensity,roughness:.48,metalness:.24});
const basic=(hex,options={})=>new T.MeshBasicMaterial({color:hex,...options});
function mesh(geometry,mat,parent,x=0,y=0,z=0){const node=new T.Mesh(geometry,mat);node.position.set(x,y,z);parent.add(node);return node;}
function place(inst,i,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz);temp.scale.set(sx,sy,sz);temp.updateMatrix();inst.setMatrixAt(i,temp.matrix);}
function disposeScene(scene){const geometries=new Set(),materials=new Set();scene.traverse(node=>{if(node.geometry)geometries.add(node.geometry);for(const m of Array.isArray(node.material)?node.material:[node.material])if(m)materials.add(m);});for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}
function surface(output,w,h){
 const layer=document.createElement('canvas');layer.width=w;layer.height=h;
 const gl=layer.getContext('webgl2',{alpha:false,antialias:!matchMedia('(pointer: coarse)').matches,depth:true,stencil:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
 if(!gl)return null;
 let renderer;
 try{renderer=new T.WebGLRenderer({canvas:layer,context:gl,antialias:false,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});renderer.setPixelRatio(1);renderer.setSize(w,h,false);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.20;}
 catch{gl.getExtension('WEBGL_lose_context')?.loseContext();return null;}
 const out=output.getContext('2d');if(!out){renderer.dispose();renderer.forceContextLoss();return null;}
 let disposed=false,lost=false;const onLost=e=>{e.preventDefault();lost=true;};layer.addEventListener('webglcontextlost',onLost);
 return {renderer,out,draw(scene,camera){if(disposed||lost||gl.isContextLost())return false;try{renderer.render(scene,camera);out.setTransform(1,0,0,1,0,0);out.globalAlpha=1;out.drawImage(layer,0,0,w,h);return true;}catch{return false;}},stats:()=>({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,revision:T.REVISION,active:!disposed&&!lost&&!gl.isContextLost()}),dispose(){if(disposed)return;disposed=true;layer.removeEventListener('webglcontextlost',onLost);renderer.dispose();try{renderer.forceContextLoss();}catch{}layer.width=layer.height=1;}};
}
function lighting(scene){scene.add(new T.HemisphereLight(0xabc4ef,0x3d2558,2.1));const key=new T.DirectionalLight(0xffdba2,2.1);key.position.set(8,14,7);scene.add(key);const rim=new T.DirectionalLight(0x67d9ef,2.0);rim.position.set(-8,9,-16);scene.add(rim);}
function sky(scene){
 const dome=mesh(new T.SphereGeometry(380,28,14),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 vP;void main(){float h=normalize(vP).y;vec3 top=vec3(.025,.046,.115);vec3 horizon=vec3(.27,.13,.28);vec3 base=vec3(.025,.04,.09);vec3 c=mix(horizon,top,smoothstep(0.,.7,h));c=mix(base,c,smoothstep(-.20,0.,h));gl_FragColor=vec4(c,1.);}'}),scene);
 dome.frustumCulled=false;dome.renderOrder=-10;
 const sun=mesh(new T.SphereGeometry(17,18,12),basic(0xf2a672),scene,47,27,-191);sun.frustumCulled=false;sun.material.fog=false;
 const positions=[];for(let i=0;i<100;i++)positions.push(((i*137.19)%250)-125,20+(i*37.71)%115,-240-(i*17.23)%75);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));const stars=new T.Points(g,new T.PointsMaterial({color:0xe7d4ff,size:.35,sizeAttenuation:true,transparent:true,opacity:.8}));scene.add(stars);
}
const bend=d=>.68*Math.sin(d/150)+.27*Math.sin(d/71);
// Same normalized lane positions as the original deterministic simulation.
// Geometry is centered on the current position and curves into the distance.
function center(distance,z){return (bend(distance+z)-bend(distance))*27+z*.018*bend(distance+z);}
function roadStrip(scene,left,right,y,mat){
 const steps=65,start=-10,step=4.25,pos=new Float32Array((steps+1)*6),indices=new Uint16Array(steps*6);
 for(let i=0;i<steps;i++){const v=i*2,j=i*6;indices.set([v,v+2,v+1,v+1,v+2,v+3],j);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));geometry.setIndex(new T.BufferAttribute(indices,1));const obj=mesh(geometry,mat,scene);obj.frustumCulled=false;
 return {update(distance){for(let i=0;i<=steps;i++){const depth=start+i*step,c=center(distance,depth),j=i*6;pos[j]=c+left*ROAD_HALF;pos[j+1]=y;pos[j+2]=-depth;pos[j+3]=c+right*ROAD_HALF;pos[j+4]=y;pos[j+5]=-depth;}geometry.attributes.position.needsUpdate=true;}};
}
function lineMarkers(scene,count,box,mat){const inst=new T.InstancedMesh(box,mat,count*3);inst.instanceMatrix.setUsage(T.DynamicDrawUsage);inst.frustumCulled=false;scene.add(inst);return inst;}
function makeCar(scene){
 const car=new T.Group();scene.add(car);
 const body=material(0x6152a6,0x24163f,.2),trim=material(0x23283d),canopy=material(0x6aafc1,0x112a43,.45),rubber=material(0x111321),cyan=basic(0x9ffdf3),pink=basic(0xff7096),boost=basic(0x83f2e8,{transparent:true,opacity:.70,depthWrite:false});
 const chassis=new T.BufferGeometry();const p=new Float32Array([
  -1.02,.18,1.30,1.02,.18,1.30,1.12,.18,-.78,-1.12,.18,-.78,
  -.78,.55,1.15,.78,.55,1.15,.99,.58,-.6,-.99,.58,-.6,
  -.55,.66,-1.27,.55,.66,-1.27,.52,.18,-1.35,-.52,.18,-1.35
 ]);chassis.setAttribute('position',new T.BufferAttribute(p,3));chassis.setIndex([0,1,5,0,5,4,1,2,6,1,6,5,2,10,9,2,9,6,10,11,8,10,8,9,11,3,7,11,7,8,3,0,4,3,4,7,4,5,6,4,6,7,7,6,9,7,9,8]);chassis.computeVertexNormals();mesh(chassis,body,car);
 const glass=new T.BufferGeometry();glass.setAttribute('position',new T.Float32BufferAttribute([-.67,.55,.58,.67,.55,.58,.59,.55,-.71,-.59,.55,-.71,-.42,.87,.31,.42,.87,.31,.38,.87,-.32,-.38,.87,-.32],3));glass.setIndex([0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7,4,5,6,4,6,7]);glass.computeVertexNormals();mesh(glass,canopy,car);
 const under=mesh(new T.CircleGeometry(1.37,28),basic(0x9566fc,{transparent:true,opacity:.21,depthWrite:false,side:T.DoubleSide}),car,0,.024,.12);under.rotation.x=-Math.PI/2;under.scale.set(1,1.4,1);
 const wheels=new T.CylinderGeometry(.28,.28,.23,12);for(const x of [-1.01,1.01])for(const z of [-.75,.75]){const wheel=mesh(wheels,rubber,car,x,.22,z);wheel.rotation.z=Math.PI/2;}
 const rear=mesh(new T.BoxGeometry(1.67,.12,.20),trim,car,0,.34,1.28);rear.rotation.y=0;
 for(const x of [-.67,.67])mesh(new T.BoxGeometry(.38,.10,.11),cyan,car,x,.49,1.40);
 mesh(new T.BoxGeometry(.36,.085,.12),pink,car,0,.32,1.4);
 for(const x of [-.72,.72])mesh(new T.BoxGeometry(.14,.13,.50),body,car,x,.56,1.02);
 mesh(new T.BoxGeometry(1.86,.09,.34),trim,car,0,.71,1.05);
 const flame=new T.Group();car.add(flame);for(const x of [-.40,.40]){const c=mesh(new T.ConeGeometry(.16,1.6,10),boost,flame,x,.28,2.02);c.rotation.x=Math.PI/2;}
 flame.visible=false;return {car,flame};
}
function city(scene){
 const box=new T.BoxGeometry(1,1,1),mat=material(0x202b47,0x16122d,.45),towers=new T.InstancedMesh(box,mat,48),windows=new T.InstancedMesh(box,basic(0xe4bc86),384);
 towers.instanceMatrix.setUsage(T.DynamicDrawUsage);windows.instanceMatrix.setUsage(T.DynamicDrawUsage);towers.frustumCulled=windows.frustumCulled=false;scene.add(towers,windows);
 for(let i=0;i<48;i++)towers.setColorAt(i,new T.Color(i%3===0?0x69507c:i%3===1?0x29425e:0x35365e));
 for(let i=0;i<384;i++)windows.setColorAt(i,new T.Color(i%3===0?0x80f6e9:i%3===1?0xf1c080:0x9c79d5));
 return {update(d){let at=0;for(let i=0;i<48;i++){const side=i%2?-1:1,n=Math.floor(i/2),z=(((n*17-d*.6)%408+408)%408)-18,c=center(d,Math.max(0,z)),wide=5.4+(n*7%8)*.65,tall=7+(n*11%17),x=c+side*(12.5+(n%4)*5.6),depth=4+(n%3)*2;place(towers,i,x,tall/2-2,-z,wide,tall,depth);for(let row=0;row<4;row++)for(let col=0;col<2;col++){const yy=(row+1)*tall*.17,wx=x+wide*(col===0?-.27:.27);place(windows,at++,wx,yy,-z+depth*.51,wide*.18,.22,.045);}}towers.instanceMatrix.needsUpdate=windows.instanceMatrix.needsUpdate=true;}};
}
export function createFogDrift3D(output){
 let target;try{target=surface(output,RACE_W,RACE_H);}catch{return null;}if(!target)return null;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,RACE_W/RACE_H,.15,420);scene.fog=new T.FogExp2(0x493552,.009);lighting(scene);sky(scene);
 const strips=[
  roadStrip(scene,-1.37,1.37,-.07,basic(0x231e39,{side:T.DoubleSide})),
  roadStrip(scene,-1,1,0,basic(0x293247,{side:T.DoubleSide})),
  roadStrip(scene,-1.36,-1.18,.01,basic(0x4d3665,{side:T.DoubleSide})),
  roadStrip(scene,1.18,1.36,.01,basic(0x194e5e,{side:T.DoubleSide})),
  roadStrip(scene,-1.04,-.99,.015,basic(0xae7fff,{side:T.DoubleSide})),
  roadStrip(scene,.99,1.04,.015,basic(0x5bffe5,{side:T.DoubleSide})),
  roadStrip(scene,-1.30,-1.26,1.25,basic(0xb082ec,{side:T.DoubleSide})),
  roadStrip(scene,1.26,1.30,1.25,basic(0x52c9dc,{side:T.DoubleSide}))
 ];
 const markerGeo=new T.BoxGeometry(1,1,1),markers=lineMarkers(scene,36,markerGeo,basic(0x9eaec4)),rails=new T.InstancedMesh(markerGeo,basic(0x619abb),132);rails.instanceMatrix.setUsage(T.DynamicDrawUsage);rails.frustumCulled=false;scene.add(rails);
 for(let i=0;i<132;i++)rails.setColorAt(i,new T.Color(i%2?0x6aebf5:0xbb87f4));
 const seams=new T.InstancedMesh(markerGeo,basic(0x37405a),32);seams.instanceMatrix.setUsage(T.DynamicDrawUsage);seams.frustumCulled=false;scene.add(seams);
 const {car,flame}=makeCar(scene),buildings=city(scene),objects=[];
 const shardGeo=new T.OctahedronGeometry(.54,0),barrierGeo=new T.BoxGeometry(.85,.88,.85),shardMat=material(0x6ffde8,0x27cba9,1.25),barrierMat=material(0xe3a55f,0x874520,.70);
 for(let i=0;i<18;i++){const group=new T.Group();scene.add(group);const shard=mesh(shardGeo,shardMat,group,0,.88,0),barrier=mesh(barrierGeo,barrierMat,group,0,.45,0);group.visible=false;objects.push({group,shard,barrier});}
 const fogPlane=mesh(new T.PlaneGeometry(200,52),basic(0x9e729f,{transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}),scene,0,4,9);fogPlane.visible=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 return Object.freeze({draw(frame){
  try{
   const d=frame.distance||0,t=frame.time||0,x=clamp(frame.x||0,-1.23,1.23),fog=clamp(frame.fog||0,0,100);
   scene.fog.density=.009+fog*.00012;
   for(const strip of strips)strip.update(d);
   for(let i=0;i<36;i++){const z=((i*7-d%7)+7)%252;for(let j=0;j<3;j++)place(markers,i*3+j,center(d,z)+[-.50,0,.50][j]*ROAD_HALF,.018,-z,j===1?.09:.045,.025,2.6);}
   markers.instanceMatrix.needsUpdate=true;
   for(let i=0;i<32;i++){const z=((i*8-d%8)+8)%256;place(seams,i,center(d,z),.007,-z,ROAD_HALF*2,.012,.032,0,Math.atan2(center(d,z+1)-center(d,z),1),0);}seams.instanceMatrix.needsUpdate=true;
   for(let i=0;i<66;i++){const z=((i*4-d%4)+4)%264,c=center(d,z);for(let j=0;j<2;j++)place(rails,i*2+j,c+(j?1:-1)*ROAD_HALF*1.28,.65,-z,.068,1.22,.068);}
   rails.instanceMatrix.needsUpdate=true;buildings.update(d);
   const visible=(frame.objects||[]).filter(o=>!o.hit&&o.z>=d&&o.z-d<=LOOK).slice(0,objects.length);
   for(let i=0;i<objects.length;i++){const box=objects[i],o=visible[i];box.group.visible=!!o;if(!o)continue;const z=o.z-d;box.group.position.set(center(d,z)+o.lane*ROAD_HALF,0,-z);box.shard.visible=o.type==='shard';box.barrier.visible=o.type==='barrier';box.shard.rotation.y=reduced.matches?0:t*1.7+i;box.shard.position.y=.86+(reduced.matches?0:Math.sin(t*3+i)*.10);}
   car.position.set(x*ROAD_HALF,.015,0);car.rotation.y=(frame.steering||0)*-.20+bend(d)*-.15;car.rotation.z=(frame.steering||0)*-.045;flame.visible=!!frame.boosting;flame.scale.z=reduced.matches?.8:.75+Math.sin(t*13)*.12;
   camera.position.set(x*ROAD_HALF*.30,5.20,9.2);camera.lookAt(x*ROAD_HALF*.23+center(d,24)*.38,1.1,-22);fogPlane.visible=fog>20;fogPlane.material.opacity=fog*.0015;
   return target.draw(scene,camera);
  }catch{return false;}
 },stats:target.stats,dispose(){disposeScene(scene);target.dispose();}});
}

function arenaDecoration(scene){
 const ground=mesh(new T.BoxGeometry(20.45,.28,13.77),material(0x222b4c,0x15132b,.55),scene,0,-.18,0);
 const plate=mesh(new T.PlaneGeometry(20,13.333),material(0x182844,0x18203a,.37),scene,0,-.027,0);plate.rotation.x=-Math.PI/2;
 const grid=new T.GridHelper(20,20,0x7e668e,0x354166);grid.position.y=.006;grid.scale.z=2/3;scene.add(grid);
 const ringMat=basic(0x9d83be,{transparent:true,opacity:.56});for(const radius of [2,4,6,8]){const ring=mesh(new T.TorusGeometry(radius,.035,6,80),ringMat,scene,0,.035,0);ring.rotation.x=Math.PI/2;}
 const edgeMat=basic(0xf1c77d),edgeGeo=new T.BoxGeometry(1,1,1);for(const z of [-6.73,6.73]){const e=mesh(edgeGeo,edgeMat,scene,0,.03,z);e.scale.set(20.1,.08,.09);}for(const x of [-10.08,10.08]){const e=mesh(edgeGeo,edgeMat,scene,x,.03,0);e.scale.set(.09,.08,13.4);}
 // Raised corner panels and glowing concentric central seal are visual only.
 const centerRing=mesh(new T.TorusGeometry(.90,.04,6,42),basic(0xe0b467,{transparent:true,opacity:.72}),scene,0,.052,0);centerRing.rotation.x=Math.PI/2;
 const diamond=mesh(new T.RingGeometry(.30,.57,4),basic(0x9d87bd,{side:T.DoubleSide,transparent:true,opacity:.62}),scene,0,.06,0);diamond.rotation.x=-Math.PI/2;diamond.rotation.z=Math.PI/4;
 for(const x of [-10.60,10.60])for(const z of [-6.95,6.95]){mesh(new T.CylinderGeometry(.23,.42,1.25,8),material(0x4c4868,0x4b365a,.7),scene,x,.45,z);mesh(new T.OctahedronGeometry(.23),basic(0xf1cc81),scene,x,1.18,z);}
 const starPositions=[];for(let i=0;i<120;i++)starPositions.push(((i*179.7)%50)-25,-.9,((i*96.7)%37)-18.5);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(starPositions,3));scene.add(new T.Points(g,new T.PointsMaterial({color:0x8f9bc7,size:.065,transparent:true,opacity:.65})));
}
function makeAgent(scene){
 const group=new T.Group();scene.add(group);
 const ringMat=basic(0xffffff,{transparent:true,opacity:.90}),innerMat=basic(0xffffff,{transparent:true,opacity:.43}),discMat=basic(0xffffff,{transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide});
 const ring=mesh(new T.TorusGeometry(1,.035,6,48),ringMat,group,0,.045,0);ring.rotation.x=Math.PI/2;
 const inner=mesh(new T.TorusGeometry(.78,.018,5,40),innerMat,group,0,.055,0);inner.rotation.x=Math.PI/2;
 const disc=mesh(new T.CircleGeometry(1,40),discMat,group,0,.015,0);disc.rotation.x=-Math.PI/2;
 const shield=mesh(new T.TorusGeometry(1.13,.031,6,44),basic(0xf9edff),group,0,.07,0);shield.rotation.x=Math.PI/2;
 const ship=new T.Group();group.add(ship);
 // Original low-poly directional hovercraft pointing toward -Z.
 const shape=new T.Shape();shape.moveTo(0,-.76);shape.lineTo(.61,.37);shape.lineTo(.27,.51);shape.lineTo(0,.25);shape.lineTo(-.27,.51);shape.lineTo(-.61,.37);shape.closePath();
 const craft=mesh(new T.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:true,bevelThickness:.04,bevelSize:.045,bevelSegments:1,steps:1}),material(0xffffff,0x20304b,.55),ship);craft.rotation.x=Math.PI/2;craft.position.y=.21;
 mesh(new T.SphereGeometry(.19,12,8),material(0x9ccce7,0x245269,.65),ship,0,.30,-.10);
 const flame=mesh(new T.ConeGeometry(.12,.48,8),basic(0xffffff,{transparent:true,opacity:.75,depthWrite:false}),ship,0,.18,.61);flame.rotation.x=-Math.PI/2;
 return {group,ring,inner,disc,shield,ship,craft,flame,ringMat,innerMat,discMat};
}
function label(ctx,camera,a,px,isPlayer){
 vector.set((a.x-ARENA_W/2)/UNIT,Math.max(.6,px/UNIT*.8),(a.y-ARENA_H/2)/UNIT);vector.project(camera);const x=(vector.x+1)*ARENA_W/2,y=(1-vector.y)*ARENA_H/2;
 ctx.font=isPlayer?'700 15px system-ui':'600 13px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#080c1acc';const text=a.name+' · '+a.aura,w=ctx.measureText(text).width+12;ctx.fillRect(clamp(x-w/2,3,ARENA_W-w-3),clamp(y-12,3,ARENA_H-24),w,22);ctx.fillStyle=isPlayer?'#fff1be':'#f3ebfc';ctx.fillText(text,clamp(x,w/2+3,ARENA_W-w/2-3),clamp(y-1,14,ARENA_H-13));
}
export function createSovereignAura3D(output){
 let target;try{target=surface(output,ARENA_W,ARENA_H);}catch{return null;}if(!target)return null;
 const scene=new T.Scene();scene.background=new T.Color(0x101326);lighting(scene);const camera=new T.OrthographicCamera(-11.6,11.6,7.74,-7.74,.1,100);camera.position.set(0,23,15);camera.lookAt(0,0,0);camera.updateProjectionMatrix();arenaDecoration(scene);
 const agents=Array.from({length:5},()=>makeAgent(scene)),orbGeo=new T.OctahedronGeometry(1),orbs=new T.InstancedMesh(orbGeo,material(0xffffff,0x75d4c0,.75),64);orbs.instanceMatrix.setUsage(T.DynamicDrawUsage);orbs.frustumCulled=false;scene.add(orbs);
 const particles=new T.InstancedMesh(new T.SphereGeometry(1,6,4),basic(0xffffff),128);particles.instanceMatrix.setUsage(T.DynamicDrawUsage);particles.frustumCulled=false;scene.add(particles);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 return Object.freeze({draw(frame){
  try{
   const {state,mode,radius}=frame;if(!state||typeof radius!=='function')return false;const t=frame.time||0,all=[...state.bots,state.player],activeOrbs=state.orbs.slice(0,64);
   orbs.count=activeOrbs.length;for(let i=0;i<activeOrbs.length;i++){const o=activeOrbs[i],s=o.value===3?.21:.135;place(orbs,i,(o.x-ARENA_W/2)/UNIT,.24+(reduced.matches?0:Math.sin(t*2+o.phase)*.035),(o.y-ARENA_H/2)/UNIT,s,s*1.45,s,0,reduced.matches?0:t*1.4+o.phase,0);orbs.setColorAt(i,color.set(o.value===3?0xf3ce85:0x8bfff0));}
   orbs.instanceMatrix.needsUpdate=true;if(orbs.instanceColor)orbs.instanceColor.needsUpdate=true;
   for(let i=0;i<agents.length;i++){const a=all[i],model=agents[i];model.group.visible=!!a;if(!a)continue;const r=radius(a)/UNIT;model.group.position.set((a.x-ARENA_W/2)/UNIT,0,(a.y-ARENA_H/2)/UNIT);for(const item of [model.ring,model.inner,model.disc,model.shield])item.scale.setScalar(r);model.ringMat.color.set(a.color);model.innerMat.color.set(a.color);model.discMat.color.set(a.color);model.craft.material.color.set(a.color);model.flame.material.color.set(a.color);model.ship.scale.setScalar(Math.max(.42,r*1.04));model.ship.rotation.y=-Math.atan2(a.dir.x,-a.dir.y);model.ship.position.y=.035+(reduced.matches?0:Math.sin(t*2.5+i)*.022);model.shield.visible=a.shield>0;model.flame.visible=mode==='play';}
   const ps=(frame.particles||[]).slice(0,128);particles.count=ps.length;for(let i=0;i<ps.length;i++){const p=ps[i],s=.055*clamp(p.life/.44,0,1);place(particles,i,(p.x-ARENA_W/2)/UNIT,.20,(p.y-ARENA_H/2)/UNIT,s,s,s);particles.setColorAt(i,color.set(p.color));}particles.instanceMatrix.needsUpdate=true;if(particles.instanceColor)particles.instanceColor.needsUpdate=true;
   if(!target.draw(scene,camera))return false;for(const a of all)label(target.out,camera,a,radius(a),a===state.player);
   return true;
  }catch{return false;}
 },stats:target.stats,dispose(){disposeScene(scene);target.dispose();}});
}
