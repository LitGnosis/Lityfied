import {pool,GATES} from './engine.mjs';
const W=710,H=400;
const x=(i)=> W*(.18+.32*i);
const y=p=>H-44-p*(H-88)/100;
const palette=[{sky:'#2c2239',rail:'#97736b',gate:'#ffd588'},{sky:'#172f3a',rail:'#4c8f8b',gate:'#96f2e8'},{sky:'#242044',rail:'#765eaa',gate:'#d4a5fb'}];
export function battlefield(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return null;
 const staticCanvas=document.createElement('canvas');staticCanvas.width=W;staticCanvas.height=H;
 const bg=staticCanvas.getContext('2d');let theme=-1;
 function base(kind){
  theme=kind;const c=palette[kind],sky=bg.createLinearGradient(0,0,0,H);sky.addColorStop(0,c.sky);sky.addColorStop(1,'#101225');
  bg.fillStyle=sky;bg.fillRect(0,0,W,H);
  bg.strokeStyle=c.rail;bg.lineWidth=1;
  for(let i=0;i<3;i++){
   const k=x(i);
   bg.strokeRect(k-51,40,102,H-80);bg.strokeRect(k-43,41,86,H-82);
   bg.globalAlpha=.36;for(let j=1;j<=9;j++){const h=y(j*10);bg.beginPath();bg.moveTo(k-42,h);bg.lineTo(k+42,h);bg.stroke();}
   bg.globalAlpha=1;
   bg.fillStyle=c.rail;
   for(const h of [94,114,280,300]){bg.fillRect(k-55,h,6,18);bg.fillRect(k+49,h,6,18);}
  }
  for(let i=0;i<12;i++){
   const a=32+(i%2)*18,b=59+25*i;
   bg.strokeStyle=c.rail;bg.beginPath();bg.moveTo(a,b-7);bg.lineTo(a+6,b);bg.lineTo(a,b+7);bg.lineTo(a-6,b);bg.closePath();bg.stroke();
   bg.strokeRect(W-a-2,b,4,8);
  }
  const emblem=(top,color,page)=>{
   const cy=top?28:H-28;bg.fillStyle='#161326';bg.strokeStyle=color;bg.beginPath();
   bg.moveTo(W/2,cy-19);bg.lineTo(W/2+95,cy);bg.lineTo(W/2,cy+19);bg.lineTo(W/2-95,cy);bg.closePath();bg.fill();bg.stroke();
   bg.fillStyle=color;bg.textAlign='center';bg.font='bold 12px system-ui';bg.fillText(page,W/2,cy+4);
  };
  emblem(true,'#fba4ab','CPU SOVEREIGN CORE');emblem(false,'#85f3de','YOUR SOVEREIGN CORE');
 }
 function unit(u,reduced){
   const c=pool[u.card],cy=y(u.pos),cx=x(u.lane)+(u.side===0?-10:10);
   const shade=u.side===0?'#92ffdf':'#ff9ead',dark=u.side===0?'#23636a':'#74394d',stroke=u.side===0?'#dcfff2':'#ffe3e3';
   const bounce=reduced?0:Math.sin(u.age*5+u.id)*1.2;
   ctx.save();ctx.translate(cx,cy+bounce);ctx.fillStyle='#080911';ctx.beginPath();ctx.ellipse(0,11,11,3,0,0,Math.PI*2);ctx.fill();
   ctx.fillStyle=dark;ctx.strokeStyle=shade;ctx.lineWidth=1.5;ctx.beginPath();
   if(c.trait==='guard'){ctx.moveTo(-9,-7);ctx.lineTo(9,-7);ctx.lineTo(11,0);ctx.lineTo(0,11);ctx.lineTo(-11,0);}
   else if(c.trait==='range'){ctx.moveTo(0,-12);ctx.lineTo(10,7);ctx.lineTo(-10,7);}
   else if(c.trait==='rush'){ctx.moveTo(-10,-6);ctx.lineTo(0,-10);ctx.lineTo(10,-6);ctx.lineTo(7,8);ctx.lineTo(-7,8);}
   else if(c.trait==='siege'){ctx.moveTo(-11,-8);ctx.lineTo(11,-8);ctx.lineTo(11,8);ctx.lineTo(-11,8);}
   else {ctx.moveTo(0,-10);ctx.lineTo(10,0);ctx.lineTo(0,9);ctx.lineTo(-10,0);}
   ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=stroke;ctx.fillRect(-2,-4,4,6);
   if(c.trait==='heal'){ctx.fillRect(-5,-2,10,2);}
   ctx.fillStyle='#23152b';ctx.fillRect(-9,13,18,3);ctx.fillStyle=shade;ctx.fillRect(-9,13,18*u.hp/u.max,3);
   if(u.shield>0){ctx.strokeStyle='#b5a9ff';ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.stroke();}
   ctx.restore();
 }
 function render(s,reduced){
  if(theme!==s.gate.type)base(s.gate.type);ctx.drawImage(staticCanvas,0,0);
  const gate=s.gate,c=GATES[gate.type].color,cx=x(gate.lane);
  ctx.save();ctx.strokeStyle=c;ctx.fillStyle=c;ctx.globalAlpha=.21;ctx.fillRect(cx-43,43,86,H-86);
  const r=30+(reduced?0:Math.sin(s.time*2.7)*3);ctx.globalAlpha=1;ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,y(50),r,0,Math.PI*2);ctx.stroke();
  if(gate.owner!==null){ctx.fillStyle=gate.owner===0?'#90fbe0':'#ffb2bf';ctx.globalAlpha=.30;ctx.fill();}
  if(gate.claim!==null){ctx.globalAlpha=1;ctx.strokeStyle=gate.claim===0?'#90fbe0':'#ffb2bf';ctx.lineWidth=4;ctx.beginPath();ctx.arc(cx,y(50),r+4,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,gate.progress/3));ctx.stroke();}
  ctx.restore();
  for(const u of s.units)unit(u,reduced);
  for(const f of s.fx){
   const ttl=Math.max(0,(f.end-s.time)/.45);
   ctx.globalAlpha=reduced?.62:ttl;ctx.strokeStyle=f.kind==='pulse'?'#ff9cdb':f.kind==='heal'||f.kind==='capture'?'#9fffdd':f.kind==='root'?'#c0a5ff':'#ffcc91';
   ctx.lineWidth=f.kind==='turret'?3:2;ctx.beginPath();ctx.arc(x(f.lane),y(f.pos),4+(1-ttl)*(f.kind==='capture'?35:15),0,Math.PI*2);ctx.stroke();
  }
  ctx.globalAlpha=1;
 }
 return {render,lane:(canvasX)=> Math.max(0,Math.min(2,Math.round((canvasX/W-.18)/.32)))};
}
