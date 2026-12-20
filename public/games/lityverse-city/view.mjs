import{buildings,solids,trials,crystals,gate}from'./world.mjs';
const rad=Math.PI/180;
const tint=(hex)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const mat={
 stone:tint('#322a57'),cap:tint('#524563'),dark:tint('#141337'),gold:tint('#ebba65'),
 teal:tint('#62dfdc'),violet:tint('#a36ed4'),road:tint('#262044'),wood:tint('#532f6a'),
 lawn:tint('#242047'),pillar:tint('#65417b'),ivory:tint('#eed2a3')
};
const p=(out,coords,col)=>{out.push(...coords,...col);};
function face(o,a,b,c,d,k,e=1){let shade=k.map(x=>x*e);for(const v of [a,b,c,a,c,d])p(o,v,shade);}
function box(o,x,y,z,w,h,d,k,ang=0){
 const c=Math.cos(ang),s=Math.sin(ang),f=(dx,dy,dz)=>[x+dx*c+dz*s,y+dy,z-dx*s+dz*c],a=f(-w/2,0,-d/2),b=f(w/2,0,-d/2),cc=f(w/2,0,d/2),dd=f(-w/2,0,d/2),e=f(-w/2,h,-d/2),g=f(w/2,h,-d/2),j=f(w/2,h,d/2),i=f(-w/2,h,d/2);
 face(o,a,b,g,e,k,.69);face(o,b,cc,j,g,k,.54);face(o,cc,dd,i,j,k,.82);face(o,dd,a,e,i,k,.92);face(o,e,g,j,i,k,1);
}
function gem(o,x,y,z,s,c,ang){const top=[x,y+s,z],bot=[x,y-s,z];let ring=Array.from({length:4},(_,i)=>[x+s*.66*Math.cos(ang+i*Math.PI/2),y,z+s*.66*Math.sin(ang+i*Math.PI/2)]);for(let i=0;i<4;i++){for(const q of [top,ring[i],ring[(i+1)%4],bot,ring[i],ring[(i+1)%4]])p(o,q,c.map(v=>v*(.76+i*.08)));}}
const staticScene=[];
box(staticScene,0,-.24,0,75,.22,75,mat.lawn);
for(let i=-35;i<=35;i+=2.5){box(staticScene,i,-.012,0,.035,.012,72,mat.dark);box(staticScene,0,-.011,i,72,.011,.035,mat.dark);}
for(const x of [-18,0,18])box(staticScene,x,0,0,3.6,.023,65,mat.road);
for(const z of [-22,9,17])box(staticScene,0,.001,z,63,.023,3.6,mat.road);
for(const [i,b] of buildings.entries()){
 box(staticScene,b.x,0,b.z,b.w,b.h,b.d,mat.stone);
 box(staticScene,b.x,b.h,b.z,b.w+.25,.28,b.d+.25,mat.cap);
 box(staticScene,b.x,b.h+.25,b.z,b.w*.6,1,b.d*.65,mat.dark);
 gem(staticScene,b.x,b.h+1.5,b.z,.46,mat.gold,i);
 for(const s of [-1,1])for(let xx=-b.w/2+.65;xx<b.w/2-.3;xx+=1.2)for(let y=1;y<b.h-.6;y+=1.65)box(staticScene,b.x+xx,y,b.z+s*b.d/2,.33,.5,.05,(i+Math.round(xx+y))%3?mat.violet:mat.teal);
 for(const s of [-1,1])for(let zz=-b.d/2+.7;zz<b.d/2-.3;zz+=1.4)for(let y=1;y<b.h-.5;y+=1.65)box(staticScene,b.x+s*b.w/2,y,b.z+zz,.065,.47,.31,mat.gold);
}
for(const b of solids.slice(buildings.length)){
 box(staticScene,b.x,0,b.z,b.w,b.y,b.d,mat.pillar);box(staticScene,b.x,b.y-.11,b.z,b.w+.08,.11,b.d+.08,mat.gold);
 for(const side of[-1,1])box(staticScene,b.x+side*b.w*.48,.25,b.z,.07,b.y*.64,.27,mat.teal);
}
for(const a of trials){
 const color=tint(a.color);box(staticScene,a.x,.02,a.z,4.5,.08,4.5,mat.dark);
 for(const s of[-1,1]){box(staticScene,a.x+s*1.6,.1,a.z,.45,2.8,.6,mat.pillar);box(staticScene,a.x+s*1.6,1,a.z,.48,1.7,.65,color);}
 box(staticScene,a.x,2.85,a.z,3.65,.34,.66,color);
}
for(const s of[-1,1])box(staticScene,s*2,.022,gate.z,.7,4.5,.8,mat.pillar);
box(staticScene,0,4.1,gate.z,4.7,.52,.8,mat.gold);
for(const s of[-1,1])for(let i=-30;i<=30;i+=6){
 box(staticScene,s*31,0,i,.3,2.4,.3,mat.stone);gem(staticScene,s*31,2.6,i,.35,mat.gold,0);
 box(staticScene,i,0,s*33,.3,2.4,.3,mat.stone);gem(staticScene,i,2.6,s*33,.35,mat.teal,0);
}
for(let i=0;i<9;i++){const a=i*Math.PI*2/9;const x=Math.cos(a)*45,z=Math.sin(a)*45;box(staticScene,x,0,z,5,14+3*Math.sin(i),5,mat.dark,i);gem(staticScene,x,16+3*Math.sin(i),z,.35,mat.violet,i);}
function view(eye,at,out){
 const norm=a=>{let l=Math.hypot(...a)||1;return a.map(v=>v/l);},dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const z=norm(eye.map((v,i)=>v-at[i])),x=norm(cross([0,1,0],z)),y=cross(z,x);
 out.set([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
const projection=(aspect,out)=>{let f=1/Math.tan(56*rad/2),n=.085,l=112;out.set([f/aspect,0,0,0,0,f,0,0,0,0,(l+n)/(n-l),-1,0,0,2*l*n/(n-l),0]);};
export function renderer(canvas){
 const g=canvas.getContext('webgl',{alpha:false,antialias:false});if(!g)return null;
 const shader=(type,source)=>{const s=g.createShader(type);g.shaderSource(s,source);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));return s;};
 const prog=g.createProgram();g.attachShader(prog,shader(g.VERTEX_SHADER,'attribute vec3 point;attribute vec3 color;uniform mat4 P,V;varying vec3 c;varying float d;void main(){vec4 v=V*vec4(point,1.);d=-v.z;gl_Position=P*v;c=color;}'));
 g.attachShader(prog,shader(g.FRAGMENT_SHADER,'precision mediump float;varying vec3 c;varying float d;void main(){gl_FragColor=vec4(mix(c,vec3(.14,.09,.22),smoothstep(16.,64.,d)*.9),1.);}'));g.linkProgram(prog);if(!g.getProgramParameter(prog,g.LINK_STATUS))throw Error(g.getProgramInfoLog(prog));g.useProgram(prog);
 const ip=g.getAttribLocation(prog,'point'),ic=g.getAttribLocation(prog,'color'),up=g.getUniformLocation(prog,'P'),uv=g.getUniformLocation(prog,'V');
 const sb=g.createBuffer(),dy=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,sb);g.bufferData(g.ARRAY_BUFFER,new Float32Array(staticScene),g.STATIC_DRAW);
 g.enable(g.DEPTH_TEST);g.clearColor(.14,.09,.22,1);
 const pm=new Float32Array(16),vm=new Float32Array(16);
 const draw=(buffer,length)=>{g.bindBuffer(g.ARRAY_BUFFER,buffer);g.vertexAttribPointer(ip,3,g.FLOAT,false,24,0);g.vertexAttribPointer(ic,3,g.FLOAT,false,24,12);g.enableVertexAttribArray(ip);g.enableVertexAttribArray(ic);g.drawArrays(g.TRIANGLES,0,length/6);};
 return function frame(p,yaw,pitch,t,moving){
  const dpr=Math.min(1.4,devicePixelRatio),w=Math.min(1660,Math.round(canvas.clientWidth*dpr)),h=Math.min(1080,Math.round(canvas.clientHeight*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  if(!w||!h)return;
  const extent=w/h<.87?6.2:5.35,ay=p.y+1.2,dx=-Math.sin(yaw),dz=Math.cos(yaw);let distance=extent;
  for(let k=.8;k<=extent;k+=.2){const y=ay+k*(.36+pitch);if(solids.some(b=>Math.abs(p.x+k*dx-b.x)<b.w/2+.16&&Math.abs(p.z+k*dz-b.z)<b.d/2+.16&&y<b.y+.18)){distance=Math.max(.68,k-.18);break;}}
  projection(w/h,pm);view([p.x+dx*distance,ay+distance*(.36+pitch),p.z+dz*distance],[p.x-dx*.85,ay-.15,p.z-dz*.85],vm);
  g.viewport(0,0,w,h);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.uniformMatrix4fv(up,false,pm);g.uniformMatrix4fv(uv,false,vm);draw(sb,staticScene.length);
  let a=[];for(const c of crystals)if(!p.shards.has(c.i))gem(a,c.x,c.y+Math.sin(t*2+c.i)*.13,c.z,.39,mat.gold,t);
  for(const q of trials)gem(a,q.x,3.7+Math.sin(t*2)*.15,q.z,.55,p.badges.has(q.id)?mat.teal:tint(q.color),t*.7);
  gem(a,0,4.95,gate.z,.65,p.wins?mat.teal:mat.gold,t*.8);
  let f=p.heading,step=moving&&p.on?Math.sin(t*15)*.15:0;
  box(a,p.x,p.y+.39,p.z,.55,.65,.34,mat.violet,f);
  box(a,p.x,p.y+1.02,p.z,.35,.39,.33,mat.ivory,f);
  box(a,p.x+Math.sin(f)*.16,p.y+1.19,p.z+Math.cos(f)*.16,.35,.09,.04,mat.teal,f);
  const limb=(x,z,y,w,h,d,col)=>box(a,p.x+x*Math.cos(f)+z*Math.sin(f),p.y+y,p.z-x*Math.sin(f)+z*Math.cos(f),w,h,d,col,f);
  for(const s of[-1,1]){limb(s*.16,s*step,.055,.17,.39,.2,mat.dark);limb(s*.36,-s*step,.42,.12,.49,.14,mat.pillar);}
  limb(0,-.16,.62,.37,.32,.065,mat.gold);
  g.bindBuffer(g.ARRAY_BUFFER,dy);g.bufferData(g.ARRAY_BUFFER,new Float32Array(a),g.DYNAMIC_DRAW);draw(dy,a.length);
 };
}
