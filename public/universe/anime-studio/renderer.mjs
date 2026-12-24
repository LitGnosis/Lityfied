/* Original, code-native Anime & Painterly Creator Studio renderer.
 * No network, audio, models, external assets or copied franchises.
 * A Canvas2D composition feeds a real WebGL2 shader, then the result is
 * copied to the caller's 2D canvas. The independent GL surface permits
 * graceful fallback without attempting to change a canvas context type. */
const TAU=Math.PI*2;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const finite=(n,fallback,lo,hi)=>typeof n==='number'&&Number.isFinite(n)?clamp(n,lo,hi):fallback;
const pick=(value,values,fallback)=>values.includes(value)?value:fallback;
const shade=(hex,amount)=>{const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16));return '#'+rgb.map(n=>Math.round(amount>=0?n+(255-n)*amount:n*(1+amount)).toString(16).padStart(2,'0')).join('');};
const rand=(seed,n)=>{let v=(seed+Math.imul(n+1,0x9e3779b9))>>>0;v^=v>>>16;v=Math.imul(v,0x7feb352d);v^=v>>>15;v=Math.imul(v,0x846ca68b);v^=v>>>16;return (v>>>0)/4294967296;};
const PALETTES=Object.freeze({
 cel:Object.freeze({sky:'#10142d',horizon:'#604069',light:'#f3c46f',accent:'#75eee3',shadow:'#141224',line:'#090a16'}),
 painterly:Object.freeze({sky:'#221a3e',horizon:'#8c5474',light:'#f5c68f',accent:'#95e8ce',shadow:'#211a30',line:'#1c172d'}),
 clean:Object.freeze({sky:'#131a30',horizon:'#4c526b',light:'#ffd68d',accent:'#80d8e5',shadow:'#172233',line:'#101827'})
});
export const BUILTIN_CAST=Object.freeze([
 Object.freeze({id:'builtin-kael',label:'Kael',hair:'#263343',coat:'#235966',trim:'#f4c373',skin:'#d7a17d',eye:'#f0bc55',style:'short'}),
 Object.freeze({id:'builtin-lyra',label:'Lyra',hair:'#52668f',coat:'#574371',trim:'#96e5e3',skin:'#c98d73',eye:'#85d8df',style:'long'}),
 Object.freeze({id:'builtin-broker',label:'The Broker',hair:'#492b48',coat:'#3c263c',trim:'#d58283',skin:'#b67e64',eye:'#f0c37c',style:'swept'}),
 Object.freeze({id:'builtin-vespera',label:'Vespera',hair:'#ddd9e3',coat:'#393866',trim:'#a1c7fa',skin:'#bf8e79',eye:'#b7a4ff',style:'long'}),
 Object.freeze({id:'builtin-cipher-9',label:'Cipher-9',hair:'#172c3e',coat:'#24333f',trim:'#f4c36f',skin:'#b18368',eye:'#73e8e3',style:'visor'})
]);
const builtins=new Map(BUILTIN_CAST.map(c=>[c.id,c]));
function polygon(ctx,points,fill,stroke,lineWidth=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.lineJoin='round';ctx.stroke();}}
function line(ctx,points,color,width=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
function ellipse(ctx,x,y,rx,ry,fill,stroke,width=1){ctx.beginPath();ctx.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
function rounded(ctx,x,y,w,h,r,fill,stroke,width=1){const R=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+R,y);ctx.arcTo(x+w,y,x+w,y+h,R);ctx.arcTo(x+w,y+h,x,y+h,R);ctx.arcTo(x,y+h,x,y,R);ctx.arcTo(x,y,x+w,y,R);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
function mist(ctx,x,y,r,color){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}
function sky(ctx,w,h,p,time){
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,p.sky);g.addColorStop(.61,p.horizon);g.addColorStop(1,p.shadow);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 mist(ctx,w*.78,h*.32,Math.max(w,h)*.48,'#ffb96718');
 for(let i=0;i<55;i++){const x=rand(81,i)*w,y=rand(19,i)*h*.55,a=.24+rand(9,i)*.50+.08*Math.sin(time+i*.8);ctx.globalAlpha=clamp(a,0,1);ellipse(ctx,x,y,Math.max(.6,w*.0011),Math.max(.6,w*.0011),'#f5dcb3');}ctx.globalAlpha=1;
}
function skyline(ctx,w,h,p,time,baseY=.70,seed=42,near=false){
 const shift=Math.sin(time*.24)*w*.008*(near?1:.35);
 let x=-w*.12+shift,i=0;
 while(x<w*1.12){
  const bw=w*(.045+rand(seed,i)*.09),bh=h*(near?.15+rand(seed+1,i)*.31:.08+rand(seed+1,i)*.19);
  const y=h*baseY-bh;ctx.fillStyle=near?'#151b32':'#302e4c';ctx.fillRect(x,y,bw-2,bh);
  if(i%4===0){ctx.fillRect(x+bw*.48,y-h*.045,Math.max(1,w*.002),h*.045);}
  const cols=Math.max(2,Math.floor(bw/(w*.015))),rows=Math.floor(bh/(h*.027));
  for(let iy=1;iy<rows;iy++)for(let ix=1;ix<cols;ix++){
   if(rand(seed+i*19,iy*11+ix)>.52)continue;ctx.fillStyle=rand(seed+i,ix+iy)>.6?'#f1be6b99':'#639eac82';ctx.fillRect(x+ix*bw/(cols+1),y+iy*bh/(rows+1),Math.max(1,bw*.045),Math.max(1,h*.008));
  }
  x+=bw;i++;
 }
}
function rooftop(ctx,w,h,p,t){
 sky(ctx,w,h,p,t);const r=Math.min(w,h)*.11;ellipse(ctx,w*.76,h*.21,r,r,'#f8d5ab');ellipse(ctx,w*.76+r*.18,h*.21-r*.08,r*.9,r*.9,'#dba98930');mist(ctx,w*.76,h*.21,r*2.6,'#ffd29b19');
 skyline(ctx,w,h,p,t,.69,42,false);skyline(ctx,w,h,p,t,.76,731,true);
 polygon(ctx,[[0,h*.73],[w,h*.69],[w,h],[0,h]],'#202137');
 polygon(ctx,[[0,h*.83],[w*.5,h*.74],[w,h*.8],[w,h],[0,h]],'#312b48');
 for(let i=0;i<9;i++)line(ctx,[[w*.50,h*.74],[w*(i/8),h]],'#6d59843a',Math.max(1,w*.001));
 line(ctx,[[0,h*.73],[w,h*.69]],p.trim||'#a188a7',Math.max(2,h*.007));line(ctx,[[0,h*.84],[w,h*.81]],'#161322',Math.max(2,h*.007));
 for(let i=0;i<8;i++)ellipse(ctx,w*(.1+i*.12),h*.82-h*.01*(i%2),Math.max(2,w*.005),Math.max(2,w*.005),p.light);
}
function dojo(ctx,w,h,p,t){
 const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#321d3d');g.addColorStop(.54,'#78515b');g.addColorStop(1,'#291e36');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 polygon(ctx,[[0,0],[w,0],[w*.81,h*.12],[w*.19,h*.12]],'#251b30');
 const x=w*.13,y=h*.15,bw=w*.74,bh=h*.5;ctx.fillStyle='#35253b';ctx.fillRect(x,y,bw,bh);
 for(let c=0;c<6;c++){const xx=x+c*bw/6;ctx.fillStyle=c%2?'#c79b7b':'#b78b83';ctx.fillRect(xx+bw*.009,y+bw*.009,bw/6-bw*.018,bh-bw*.018);for(let j=1;j<4;j++)line(ctx,[[xx,y+j*bh/4],[xx+bw/6,y+j*bh/4]],'#6d4b52',Math.max(1,w*.002));line(ctx,[[xx+bw/12,y],[xx+bw/12,y+bh]],'#79565a',Math.max(1,w*.002));}
 polygon(ctx,[[0,h*.68],[w*.13,h*.65],[w*.87,h*.65],[w,h*.68],[w,h],[0,h]],'#594257');
 for(let i=0;i<11;i++)line(ctx,[[w*.5,h*.65],[w*(i/10),h]],'#241b33a0',Math.max(1,w*.002));for(let i=0;i<5;i++)line(ctx,[[0,h*(.69+i*.074)],[w,h*(.69+i*.074)]],'#d2b29835',Math.max(1,h*.003));
 for(const xx of [w*.11,w*.89]){line(ctx,[[xx,0],[xx,h*.16]],'#3b2633',Math.max(1,w*.003));mist(ctx,xx,h*.23,Math.min(w,h)*.22,'#ffbd6f56');rounded(ctx,xx-w*.035,h*.14,w*.07,h*.16,w*.012,'#f1b46e','#653c48',Math.max(1,w*.003));for(let j=1;j<4;j++)line(ctx,[[xx-w*.032,h*(.14+j*.04)],[xx+w*.032,h*(.14+j*.04)]],'#854c4f',Math.max(1,w*.002));}
 const rr=Math.min(w,h)*.10;ellipse(ctx,w*.5,h*.37,rr,rr*.95,'#e3c2a180','#6e454a',Math.max(1,w*.005));ellipse(ctx,w*.5,h*.37,rr*.63,rr*.63,null,'#835a58',Math.max(1,w*.003));line(ctx,[[w*.5-rr*.73,h*.37],[w*.5+rr*.73,h*.37]],'#98665d',Math.max(1,w*.004));
}
function alley(ctx,w,h,p,t){
 sky(ctx,w,h,p,t);const vp=[w*.54,h*.48];
 polygon(ctx,[[0,0],[w*.37,h*.13],[vp[0],vp[1]],[0,h*.82]],'#252037');polygon(ctx,[[w,0],[w*.68,h*.10],[vp[0],vp[1]],[w,h*.82]],'#29263c');
 polygon(ctx,[[0,h*.82],vp,[w,h*.82],[w,h],[0,h]],'#29283e');
 for(let i=0;i<5;i++){const q=i/5;line(ctx,[[w*q,h],[vp[0],vp[1]]],'#62516f60',Math.max(1,w*.0018));}
 for(let i=0;i<6;i++){const y=h*(.2+i*.1);line(ctx,[[0,y],[w*.31,y*.75+h*.12]],'#524560',Math.max(1,w*.002));line(ctx,[[w,y],[w*.72,y*.75+h*.11]],'#594c66',Math.max(1,w*.002));}
 const signs=[[w*.12,h*.18,w*.055,h*.18,p.accent],[w*.83,h*.25,w*.06,h*.19,'#ef94c4'],[w*.28,h*.34,w*.025,h*.10,p.light]];
 signs.forEach(([x,y,ww,hh,c],i)=>{mist(ctx,x+ww/2,y+hh/2,Math.max(ww,hh)*1.2,c+'36');rounded(ctx,x,y,ww,hh,w*.006,'#191827',c,Math.max(1,w*.002));for(let j=1;j<4;j++)line(ctx,[[x+ww*.2,y+hh*j/4],[x+ww*.8,y+hh*j/4]],c,Math.max(1,w*.002));ellipse(ctx,x+ww/2,h*.83+i*h*.035,ww*1.8,h*.009,c+'58');});
 for(let i=0;i<23;i++){const x=rand(70,i)*w,y=h*(.54+rand(31,i)*.44);line(ctx,[[x,y],[x+w*.028,y+h*.003]],i%2?'#78dac84a':'#ecabbb4a',Math.max(1,h*.0018));}
}
function valley(ctx,w,h,p,t){
 sky(ctx,w,h,p,t);const r=Math.min(w,h)*.105;ellipse(ctx,w*.75,h*.23,r,r,'#f7d4a1');mist(ctx,w*.75,h*.23,r*2.5,'#fbd49a24');
 const layers=[['#514365',.49,.19,13],['#39364f',.65,.19,91],['#273d4b',.77,.15,14],['#1b2e3a',.87,.18,37]];
 layers.forEach(([color,base,height,seed],j)=>{const points=[[-w*.04,h]];for(let i=0;i<=12;i++){const x=w*i/12,y=h*(base-rand(seed,i)*height)+Math.sin(i*.7+t*.10)*h*.006*j;points.push([x,y]);}points.push([w*1.02,h]);polygon(ctx,points,color);});
 polygon(ctx,[[w*.45,h*.61],[w*.51,h*.67],[w*.45,h*.74],[w*.6,h*.82],[w*.68,h],[w*.35,h],[w*.48,h*.85],[w*.39,h*.75],[w*.47,h*.67]],'#57829a88');
 for(let i=0;i<24;i++){const x=rand(90,i)*w,y=h*(.65+rand(44,i)*.36),size=h*(.045+rand(22,i)*.10);if(x>w*.36&&x<w*.68&&y>h*.72)continue;line(ctx,[[x,y],[x,y-size]],'#152833',Math.max(1,w*.003));polygon(ctx,[[x,y-size*1.35],[x-size*.35,y-size*.35],[x+size*.35,y-size*.35]],'#1e3c42');}
 for(let i=0;i<10;i++){const x=w*(.08+rand(100,i)*.83)+Math.sin(t*.55+i)*w*.007,y=h*(.24+rand(39,i)*.63)+Math.sin(t*.65+i)*h*.008;mist(ctx,x,y,Math.min(w,h)*.06,'#f7b76037');ellipse(ctx,x,y,Math.max(1,w*.0035),Math.max(1,w*.0035),p.light);}
}
const backgrounds={rooftop,dojo,alley,valley};
function atmosphere(ctx,w,h,p,t,preset){
 for(let i=0;i<36;i++){const x=(rand(55,i)*w+Math.sin(t*.33+i)*w*.012+w)%w,y=(rand(86,i)*h-t*(2+rand(12,i)*4)%h+h)%h;ctx.globalAlpha=.18+rand(87,i)*.25;ellipse(ctx,x,y,Math.max(.8,w*.0018),Math.max(.8,w*.0018),i%3?p.accent:p.light);}ctx.globalAlpha=1;
 if(preset==='painterly'){for(let i=0;i<95;i++){const x=rand(120,i)*w,y=rand(121,i)*h;ctx.globalAlpha=.055;line(ctx,[[x,y],[x+w*(.005+rand(122,i)*.018),y-h*.003]],i%3===0?p.light:p.accent,Math.max(1,h*.002));}ctx.globalAlpha=1;}
 const v=ctx.createRadialGradient(w*.5,h*.44,Math.min(w,h)*.12,w*.5,h*.5,Math.max(w,h)*.65);v.addColorStop(0,'transparent');v.addColorStop(1,'#05061255');ctx.fillStyle=v;ctx.fillRect(0,0,w,h);
}
function builtinCharacter(ctx,c,time,speaking){
 const outline='#171421',skin=c.skin,shadow='#6b4854',coat=c.coat,hair=c.hair,trim=c.trim;ctx.lineCap='round';ctx.lineJoin='round';
 const fabric=ctx.createLinearGradient(-70,0,65,150);fabric.addColorStop(0,shade(coat,.15));fabric.addColorStop(.5,coat);fabric.addColorStop(1,shade(coat,-.28));
 const locks=ctx.createLinearGradient(-55,-135,55,-55);locks.addColorStop(0,shade(hair,.22));locks.addColorStop(.55,hair);locks.addColorStop(1,shade(hair,-.30));
 const face=ctx.createLinearGradient(-45,-110,43,-30);face.addColorStop(0,shade(skin,.14));face.addColorStop(.58,skin);face.addColorStop(1,shade(skin,-.13));
 // Head, cloak and clothing are original stylized shapes, not a copied sprite.
 if(c.style==='long')polygon(ctx,[[-50,-122],[-77,-70],[-66,36],[-32,69],[20,63],[72,25],[68,-64],[43,-127 ]],locks,outline,3);
 polygon(ctx,[[-27,-10],[-63,6],[-91,57],[-72,124],[-45,122],[-30,60],[29,60],[48,122],[72,124],[92,57],[63,5],[27,-10]],fabric,outline,3);
 polygon(ctx,[[-37,17],[-52,65],[-40,142],[3,159],[43,140],[53,67],[37,17]],fabric,outline,3);
 polygon(ctx,[[-38,26],[-16,54],[3,132],[-34,144],[-48,66]],'#00000026');polygon(ctx,[[38,26],[19,57],[8,132],[38,144],[51,67]],'#ffffff0c');
 polygon(ctx,[[-34,7],[-14,33],[3,20],[20,33],[34,8],[23,-13],[-25,-13]],trim,outline,2);
 polygon(ctx,[[-20,-32],[-20,4],[0,17],[20,4],[20,-32]],skin,outline,2);
 polygon(ctx,[[-18,-21],[18,-21],[13,-4],[-13,-2]],'#9d6967');
 // Face silhouette and ear details.
 ellipse(ctx,-47,-65,9,15,skin,outline,2);ellipse(ctx,47,-65,9,15,skin,outline,2);
 ctx.beginPath();ctx.moveTo(-48,-100);ctx.bezierCurveTo(-37,-141,38,-141,48,-99);ctx.lineTo(43,-56);ctx.bezierCurveTo(39,-36,14,-20,0,-16);ctx.bezierCurveTo(-18,-20,-40,-36,-44,-58);ctx.closePath();ctx.fillStyle=face;ctx.fill();ctx.strokeStyle=outline;ctx.lineWidth=3;ctx.stroke();
 polygon(ctx,[[23,-106],[45,-95],[43,-56],[21,-26],[8,-20],[23,-53]],'#00000019');
 // Distinct swept or cropped character hair with visible cel-shaded locks.
 const cap=c.style==='visor'?[[-51,-81],[-63,-111],[-37,-141],[3,-150],[46,-136],[63,-112],[51,-79],[31,-98],[10,-104],[-13,-94],[-37,-85]]:
 c.style==='swept'?[[-50,-79],[-63,-118],[-44,-145],[19,-153],[59,-136],[65,-108],[46,-79],[22,-107],[-1,-117],[-29,-92],[-42,-86]]:
 [[-51,-81],[-63,-112],[-38,-141],[-14,-149],[8,-145],[35,-151],[63,-120],[54,-86],[33,-102],[24,-116],[3,-95],[-4,-119],[-26,-96],[-42,-89]];
 polygon(ctx,cap,locks,outline,3);
 line(ctx,[[-40,-126],[-11,-138],[9,-132]],'#ffffff36',3);line(ctx,[[17,-142],[38,-130],[44,-115]],'#ffffff2a',2);
 const blink=(time%4.8)>4.58;const ey=blink?1.7:6.5;
 if(c.style==='visor'){rounded(ctx,-43,-89,86,22,5,'#172c38',outline,2);line(ctx,[[-34,-77],[-9,-76],[8,-80],[34,-76]],c.eye,3);}
 else for(const side of [-1,1]){
  const x=side*20;line(ctx,[[x-13,-89],[x+13,-92]],outline,2.5);ctx.beginPath();ctx.moveTo(x-13,-76);ctx.quadraticCurveTo(x,-76-ey*1.55,x+13,-76);ctx.quadraticCurveTo(x,-76+ey*1.26,x-13,-76);ctx.closePath();ctx.fillStyle='#f4efdf';ctx.fill();ctx.strokeStyle=outline;ctx.lineWidth=1.8;ctx.stroke();if(!blink){ellipse(ctx,x+side*.8,-76,5.3,ey*.87,c.eye);ellipse(ctx,x+side*.8,-76,2.2,ey*.72,outline);ellipse(ctx,x-1,-78,1.5,1.5,'#fff');}
 }
 line(ctx,[[0,-70],[-4,-56],[3,-54]],shadow,1.5);line(ctx,[[1,-62],[4,-58]],shade(skin,.22),1.7);ellipse(ctx,-30,-53,8,2,'#ba687647');ellipse(ctx,30,-53,8,2,'#ba687647');
 const mouth=speaking?3.5+Math.abs(Math.sin(time*7))*3:1.1;ellipse(ctx,0,-41,9,mouth,'#673c4c');if(speaking)line(ctx,[[-5,-42],[5,-42]],'#e6b0a3',1.5);
 line(ctx,[[-37,35],[-20,57],[-8,118]],trim,3);line(ctx,[[36,36],[24,57],[11,119]],trim,3);
 polygon(ctx,[[-7,73],[0,64],[7,73],[0,82]],trim,outline,1.5);
 line(ctx,[[-35,135],[0,149],[35,135]],outline,2);line(ctx,[[-62,23],[-75,55],[-66,109]],shade(coat,.24),1.7);line(ctx,[[61,23],[75,55],[66,109]],shade(coat,.15),1.7);line(ctx,[[-31,91],[-25,116],[0,131]],shade(coat,.22),1.5);
}
function readAsset(assets,id){
 const source=assets instanceof Map?assets.get(id):undefined;
 if(!source||typeof source!=='object')return null;
 // A UI may provide own file-backed ImageBitmap/canvas or same-origin image.
 // Do not use a remotely sourced media element or trigger any new fetch here.
 const src=source.currentSrc||source.src;
 if(typeof src==='string'&&src){
  try{const u=new URL(src,document.baseURI);if(!(['blob:','data:'].includes(u.protocol)||u.origin===window.location.origin))return null;}catch{return null;}
 }
 const width=source.naturalWidth||source.videoWidth||source.width,height=source.naturalHeight||source.videoHeight||source.height;
 return Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0?{source,width,height}:null;
}
function panels(w,h,layout,aspect){
 const vertical=aspect==='9:16',requested=layout==='split2'?2:layout==='split3'?3:1,count=Math.min(requested,Math.max(1,Math.floor((vertical?h:w)/32))),gap=count>1?Math.max(3,Math.round(Math.min(w,h)*.012)):0;
 return Array.from({length:count},(_,i)=>vertical?{x:0,y:Math.round(i*(h+gap)/count),w,h:Math.round((i+1)*(h+gap)/count)-Math.round(i*(h+gap)/count)-gap}:{x:Math.round(i*(w+gap)/count),y:0,w:Math.round((i+1)*(w+gap)/count)-Math.round(i*(w+gap)/count)-gap,h});
}
function assigned(cast,index,count){return cast.filter((_,i)=>count===1||i%count===index);}
function drawCast(ctx,w,h,cast,assets,time,speaker){
 const many=cast.length>1;
 cast.forEach((actor,i)=>{
  const x=finite(actor.x,many?(i+1)/(cast.length+1):.50,0,1),y=finite(actor.y,.55,0,1),scale=finite(actor.scale,1,.2,2.5),say=actor.id===speaker;
  const bob=Math.sin(time*(say?3.1:1.65)+i*.9)*h*(say?.009:.004),lean=Math.sin(time*1.25+i)*.018,breath=1+Math.sin(time*2+i)*.012+(say?.018:0);
  ctx.save();ctx.translate(x*w,y*h+bob);ctx.rotate(lean);ctx.scale(actor.flip===true?-1:1,1);
  const art=readAsset(assets,actor.assetId);
  if(art){
   const fit=Math.min(w*.72/art.width,h*.82/art.height)*scale*breath;
   try{ctx.drawImage(art.source,-art.width*fit/2,-art.height*fit/2,art.width*fit,art.height*fit);ctx.restore();return;}catch{/* original vector fallback */}
  }
  const c=builtins.get(actor.assetId);
  if(!c){const bw=Math.min(w*.67,260)*scale,bh=Math.min(h*.34,100)*scale;rounded(ctx,-bw/2,-bh/2,bw,bh,12,'#211b31','#f0c887',2);ctx.fillStyle='#f0c887';ctx.font='700 '+clamp(bw*.065,10,18)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('Character asset unavailable',0,0,bw-12);ctx.restore();return;}
  const factor=Math.min(w*.75/190,h*.78/320)*scale*breath;ctx.scale(factor,factor);builtinCharacter(ctx,c,time+i*.21,say);ctx.restore();
 });
}
function effectBehind(ctx,w,h,effect,time,cast,speaker,p){
 const actor=cast.find(a=>a.id===speaker)||cast[0],x=finite(actor?.x,.5,0,1)*w,y=finite(actor?.y,.51,0,1)*h,r=Math.min(w,h)*.36;
 if(effect==='aura'){
  mist(ctx,x,y,r*1.35,p.accent+'26');mist(ctx,x,y,r,p.light+'38');
  for(let i=0;i<3;i++){const k=((time*.34+i/3)%1+1)%1;ctx.globalAlpha=(1-k)*.58;ellipse(ctx,x,y,r*(.42+k*.58),r*(.61+k*.77),null,i%2?p.accent:p.light,Math.max(1,w*.003));}ctx.globalAlpha=1;
 }
 if(effect==='impact'){
  const strength=clamp(1-time*.48,.12,1);
  for(let i=0;i<32;i++){const angle=i*TAU/32+rand(35,i)*.12,rr=r*(.62+rand(27,i)*.25);ctx.globalAlpha=strength*(.24+rand(31,i)*.36);line(ctx,[[x+Math.cos(angle)*rr,y+Math.sin(angle)*rr],[x+Math.cos(angle)*Math.max(w,h)*1.25,y+Math.sin(angle)*Math.max(w,h)*1.25]],i%3?p.accent:p.light,Math.max(1.3,w*.003));}ctx.globalAlpha=1;
 }
}
function effectFront(ctx,w,h,effect,time,p,reduced){
 if(effect==='flash'&&!reduced&&time<.75){ctx.fillStyle='#fff3c3';ctx.globalAlpha=Math.sin(Math.PI*clamp(time/.75,0,1))*.18;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;}
 if(effect==='aura')for(let i=0;i<14;i++){const phase=(time*.2+i/14)%1,x=w*(.25+rand(53,i)*.50),y=h*(.78-phase*.62);ctx.globalAlpha=(1-phase)*.65;ellipse(ctx,x,y,Math.max(1,w*.004),Math.max(1,w*.004),p.light);}ctx.globalAlpha=1;
}
function wrapText(ctx,text,maxWidth,maxLines){
 const raw=String(text).trim().slice(0,500),words=raw.split(/\s+/),lines=[];let row='';
 for(let word of words){
  if(ctx.measureText(word).width>maxWidth){const chars=[...word];while(chars.length){let part='';while(chars.length&&ctx.measureText(part+chars[0]).width<=maxWidth)part+=chars.shift();if(!part)part=chars.shift();if(row){lines.push(row);row='';}if(chars.length)lines.push(part);else row=part;}continue;}
  const next=row?row+' '+word:word;if(ctx.measureText(next).width>maxWidth&&row){lines.push(row);row=word;}else row=next;
 }
 if(row)lines.push(row);if(lines.length>maxLines){lines.length=maxLines;let end=lines[maxLines-1];while(end&&ctx.measureText(end+'…').width>maxWidth)end=end.slice(0,-1);lines[maxLines-1]=end+'…';}return lines;
}
function speech(ctx,rect,actor,dialogue,bubble){
 if(!dialogue||bubble==='none')return;
 const {x,y,w,h}=rect,pad=clamp(w*.035,10,22),font=clamp(Math.min(w/23,h/13),12,28),bw=Math.min(w*.88,730),maxLines=Math.max(1,Math.min(4,Math.floor((h*.43-pad*2)/(font*1.25))));
 ctx.save();ctx.font='700 '+font+'px system-ui, sans-serif';const lines=wrapText(ctx,dialogue,bw-pad*2,maxLines),bh=Math.min(h*.54,lines.length*font*1.27+pad*2);
 const bx=x+(w-bw)/2,by=y+h*.045,tailX=x+finite(actor?.x,.5,0,1)*w;
 if(bubble==='shout'){
  const pts=[];for(let i=0;i<20;i++){const a=i*TAU/20,k=i%2?0.91:1;pts.push([bx+bw/2+Math.cos(a)*bw*.53*k,by+bh/2+Math.sin(a)*bh*.58*k]);}polygon(ctx,pts,'#fff2ce','#221b2c',Math.max(2,w*.006));
 }else{
  rounded(ctx,bx,by,bw,bh,Math.min(bh*.35,24),bubble==='thought'?'#eae9fc':'#fff7df','#21182b',Math.max(2,w*.005));
  if(bubble==='thought'){ellipse(ctx,clamp(tailX,bx+20,bx+bw-20),by+bh+h*.027,Math.max(5,w*.017),Math.max(5,w*.017),'#eae9fc','#21182b',2);ellipse(ctx,clamp(tailX,bx+12,bx+bw-12),by+bh+h*.062,Math.max(3,w*.010),Math.max(3,w*.010),'#eae9fc','#21182b',1.5);}
  else{const tx=clamp(tailX,bx+20,bx+bw-20);polygon(ctx,[[tx-12,by+bh-2],[tx+10,by+bh-2],[clamp(tailX,bx+5,bx+bw-5),by+bh+Math.min(h*.085,30)]],'#fff7df','#21182b',Math.max(2,w*.004));}
 }
 ctx.fillStyle='#21162a';ctx.textAlign='center';ctx.textBaseline='middle';for(let i=0;i<lines.length;i++)ctx.fillText(lines[i],bx+bw/2,by+pad+font*.63+i*font*1.27,bw-pad*2);ctx.restore();
}
function impactWord(ctx,rect,effect,time,p,reduced){
 if(effect!=='impact'||(!reduced&&time>1.25))return;
 const {x,y,w,h}=rect,phase=reduced?.48:clamp(time/1.25,0,1),size=clamp(Math.min(w*.13,h*.13),16,66),bump=reduced?1:.82+Math.sin(Math.PI*phase)*.21;
 ctx.save();ctx.translate(x+w*.29,y+h*.77);ctx.rotate(-.075);ctx.scale(bump,bump);ctx.globalAlpha=reduced?1:1-phase*.55;
 ctx.font='900 '+size+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.strokeStyle='#1b102a';ctx.lineWidth=Math.max(3,size*.12);ctx.strokeText('BOOM',0,0,w*.48);ctx.fillStyle=p.light;ctx.fillText('BOOM',0,0,w*.48);ctx.restore();
}
function sticker(ctx,rect,name,time,p){
 if(name==='none')return;const {x,y,w,h}=rect,r=Math.min(w,h)*.075*(1+Math.sin(time*2)*.035),cx=x+w-r*1.45,cy=y+h-r*1.45;ctx.save();ctx.translate(cx,cy);ctx.rotate(Math.sin(time*.8)*.04);
 if(name==='heart'){ctx.beginPath();ctx.moveTo(0,r*.75);ctx.bezierCurveTo(-r*1.65,-r*.25,-r*.55,-r*1.2,0,-r*.5);ctx.bezierCurveTo(r*.55,-r*1.2,r*1.65,-r*.25,0,r*.75);ctx.fillStyle='#f582b0';ctx.fill();ctx.strokeStyle='#241c31';ctx.lineWidth=3;ctx.stroke();}
 else if(name==='question'||name==='exclamation'){ellipse(ctx,0,0,r*1.03,r*1.03,'#251e36',p.light,Math.max(2,r*.09));ctx.fillStyle=p.light;ctx.font='900 '+r*1.5+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name==='question'?'?':'!',0,-r*.04);}
 else if(name==='lightning'){polygon(ctx,[[-r*.18,-r],[r*.65,-r*.04],[r*.05,-r*.05],[r*.35,r],[-r*.66,r*.03],[-r*.05,r*.03]],p.light,'#2e2537',3);}
 else{const points=[];const arms=name==='star'?5:4;for(let i=0;i<arms*2;i++){const a=-Math.PI/2+i*Math.PI/arms,k=i%2?.35:1;points.push([Math.cos(a)*r*k,Math.sin(a)*r*k]);}polygon(ctx,points,p.light,'#2b2638',3);}
 ctx.restore();
}

const VERTEX=`#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main(){v_uv=a_pos*.5+.5;gl_Position=vec4(a_pos,0.,1.);}
`;
const FRAGMENT=`#version 300 es
precision mediump float;
uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform int u_mode;
in vec2 v_uv;
out vec4 outColor;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float grain(vec2 x){return fract(sin(dot(x,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec2 px=1./u_resolution;vec3 original=texture(u_tex,v_uv).rgb;vec3 c=original;
 if(u_mode==1){
  vec3 dx=texture(u_tex,v_uv+vec2(px.x,0.)).rgb,dy=texture(u_tex,v_uv+vec2(0.,px.y)).rgb;
  float edge=smoothstep(.045,.20,abs(lum(dx)-lum(original))+abs(lum(dy)-lum(original)));
  vec3 quant=floor(original*8.+.5)/8.;c=mix(original,quant,.72);
  c=mix(vec3(lum(c)),c,1.11);c=mix(c,vec3(.038,.025,.075),edge*.43);
 } else if(u_mode==2){
  vec3 blur=(texture(u_tex,v_uv+vec2(px.x*1.4,0.)).rgb+texture(u_tex,v_uv-vec2(px.x*1.4,0.)).rgb+texture(u_tex,v_uv+vec2(0.,px.y*1.4)).rgb+texture(u_tex,v_uv-vec2(0.,px.y*1.4)).rgb)*.25;
  c=mix(original,blur,.30);float n=grain(floor(v_uv*u_resolution/2.5))-.5;c+=n*.024;
  c=mix(c,vec3(c.r*1.045,c.g*.99,c.b*.975),.6);
 }
 outColor=vec4(clamp(c,0.,1.),1.);
}
`;
function makeGL(surface){
 const gl=surface.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
 if(!gl)return null;
 let program,buffer,texture,textureWidth=0,textureHeight=0;const shaders=[];
 try{
  function shader(kind,source){const sh=gl.createShader(kind);shaders.push(sh);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('shader compile');return sh;}
  const vs=shader(gl.VERTEX_SHADER,VERTEX),fs=shader(gl.FRAGMENT_SHADER,FRAGMENT);program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('shader link');
  buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,'a_pos');gl.useProgram(program);gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  texture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const resolution=gl.getUniformLocation(program,'u_resolution'),mode=gl.getUniformLocation(program,'u_mode');gl.uniform1i(gl.getUniformLocation(program,'u_tex'),0);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  for(const sh of shaders)gl.deleteShader(sh);shaders.length=0;
  return {gl,max:gl.getParameter(gl.MAX_TEXTURE_SIZE),draw(source,preset,w,h){if(gl.isContextLost())return false;gl.viewport(0,0,w,h);gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);if(textureWidth===w&&textureHeight===h){gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);}else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);textureWidth=w;textureHeight=h;}gl.uniform2f(resolution,w,h);gl.uniform1i(mode,preset==='cel'?1:preset==='painterly'?2:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return gl.getError()===gl.NO_ERROR;},dispose(){gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);}};
 }catch{for(const sh of shaders)gl.deleteShader(sh);if(texture)gl.deleteTexture(texture);if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);return null;}
}
export function createRenderer(canvas,{forceCanvas2D=false}={}){
 if(!canvas||typeof canvas.getContext!=='function')throw TypeError('A canvas is required');
 const output=canvas.getContext('2d',{alpha:false});if(!output)throw Error('Canvas2D is unavailable');
 const composition=document.createElement('canvas'),ctx=composition.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas2D is unavailable');
 const shaderSurface=document.createElement('canvas'),motion=typeof window.matchMedia==='function'?window.matchMedia('(prefers-reduced-motion: reduce)'):null;let shader=null,disposed=false;
 if(!forceCanvas2D){try{shader=makeGL(shaderSurface);}catch{/* Canvas fallback */}}
 const lose=()=>{if(shader){try{shader.dispose();}catch{}shader=null;}};shaderSurface.addEventListener('webglcontextlost',lose);
 function draw({time=0,scene={},project={},assets=new Map()}={}){
  if(disposed)return null;
  const targetW=Math.max(1,canvas.width||1),targetH=Math.max(1,canvas.height||1),max=shader?Math.min(shader.max,4096):4096,ratio=Math.min(1,max/targetW,max/targetH,Math.sqrt(8294400/(targetW*targetH)));
  const w=Math.max(1,Math.round(targetW*ratio)),h=Math.max(1,Math.round(targetH*ratio));
  if(composition.width!==w||composition.height!==h){composition.width=w;composition.height=h;}
  if(shader&&(shaderSurface.width!==w||shaderSurface.height!==h)){shaderSurface.width=w;shaderSurface.height=h;}
  const actualTime=finite(time,0,0,3600),reduced=motion?.matches===true,t=reduced?0:actualTime,aspect=pick(project?.aspect,['16:9','9:16'],targetH>targetW?'9:16':'16:9'),preset=pick(project?.preset,['cel','painterly','clean'],'cel'),palette=PALETTES[preset];
  const background=pick(scene?.background,Object.keys(backgrounds),'rooftop'),layout=pick(scene?.layout,['single','split2','split3'],'single'),effect=pick(typeof scene?.effect==='object'?scene.effect?.type:scene?.effect,['none','aura','impact','flash'],'none');
  const cast=Array.isArray(scene?.cast)?scene.cast.filter(a=>a&&typeof a==='object').slice(0,12):[],speaker=typeof scene?.speaker==='string'?scene.speaker:'',layoutRects=panels(w,h,layout,aspect);
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.fillStyle='#0c0a18';ctx.fillRect(0,0,w,h);
  layoutRects.forEach((rect,i)=>{
   ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.w,rect.h);ctx.clip();ctx.translate(rect.x,rect.y);const actors=assigned(cast,i,layoutRects.length);
   backgrounds[background](ctx,rect.w,rect.h,palette,t+i*.37);atmosphere(ctx,rect.w,rect.h,palette,t+i*.14,preset);
   effectBehind(ctx,rect.w,rect.h,effect,t,actors,speaker,palette);
   drawCast(ctx,rect.w,rect.h,actors,assets,t,speaker);effectFront(ctx,rect.w,rect.h,effect,t,palette,reduced);ctx.restore();
  });
  let source=composition;
  if(shader){try{if(shader.draw(composition,preset,w,h))source=shaderSurface;else lose();}catch{lose();}}
  output.setTransform(1,0,0,1,0,0);output.globalAlpha=1;output.imageSmoothingEnabled=true;output.imageSmoothingQuality='high';
  output.fillStyle='#0c0a18';output.fillRect(0,0,targetW,targetH);
  if(source===composition&&'filter' in output)output.filter=preset==='cel'?'saturate(1.10) contrast(1.04)':preset==='painterly'?'saturate(.94) contrast(1.02)':'none';
  output.drawImage(source,0,0,targetW,targetH);if('filter' in output)output.filter='none';
  // Crisp caption/sticker layer remains readable after the visual shader.
  const fullRects=panels(targetW,targetH,layout,aspect),speakerIndex=Math.max(0,cast.findIndex(a=>a.id===speaker)),panelIndex=fullRects.length===1?0:speakerIndex%fullRects.length;
  const dialogue=typeof scene?.dialogue==='string'?scene.dialogue:'',bubble=pick(scene?.bubble,['speech','thought','shout','none'],'speech');
  impactWord(output,fullRects[panelIndex],effect,t,palette,reduced);
  speech(output,fullRects[panelIndex],cast[speakerIndex],dialogue,bubble);
  sticker(output,fullRects[panelIndex],pick(scene?.sticker,['none','spark','heart','question','exclamation','star','lightning'],'none'),t,palette);
  return {mode:shader?'webgl2':'canvas2d',width:targetW,height:targetH,renderWidth:w,renderHeight:h};
 }
 function dispose(){if(disposed)return;disposed=true;shaderSurface.removeEventListener('webglcontextlost',lose);lose();composition.width=composition.height=shaderSurface.width=shaderSurface.height=1;}
 return Object.freeze({draw,dispose,get mode(){return shader?'webgl2':'canvas2d';}});
}
