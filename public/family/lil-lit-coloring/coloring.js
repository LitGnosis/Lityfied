'use strict';
(() => {
 const id=n=>document.getElementById(n),play=id('art'),ctx=play.getContext('2d'),W=play.width,H=play.height;
 const layer=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c.getContext('2d',{willReadFrequently:true});};
 const line=layer(),paint=layer(),hex={sunshine:'#ffc749',apricot:'#ff9c64',rose:'#f097b3',berry:'#ae7fd4',sky:'#87ccef',mint:'#79d1ad',leaf:'#8db853',cocoa:'#a67557'};
 const names={sunshine:'Sunshine yellow',apricot:'Apricot orange',rose:'Rose pink',berry:'Berry purple',sky:'Sky blue',mint:'Mint green',leaf:'Leaf green',cocoa:'Cocoa brown'};
 let scene='lantern',tool='brush',color='sunshine',cursor={x:W/2,y:H/2},finger=null,last=null,pen=false,mask=null;
 const history=new Map(),pages=new Map();
 function path(d){line.stroke(new Path2D(d));}
 function round(x,y,w,h,r=12){line.beginPath();line.roundRect(x,y,w,h,r);line.stroke();}
 function ellipse(x,y,rx,ry){line.beginPath();line.ellipse(x,y,rx,ry,0,0,Math.PI*2);line.stroke();}
 function star(x,y,s){path('M'+x+' '+(y-s)+' Q'+(x+s*.28)+' '+(y-s*.25)+' '+(x+s)+' '+y+' Q'+(x+s*.24)+' '+(y+s*.2)+' '+x+' '+(y+s)+' Q'+(x-s*.25)+' '+(y+s*.24)+' '+(x-s)+' '+y+' Q'+(x-s*.25)+' '+(y-s*.18)+' '+x+' '+(y-s)+' Z');}
 function bloom(x,y,s){
  path('M'+x+' '+(y+s*.58)+' V'+(y+s*2)+' M'+x+' '+(y+s*1.63)+' q'+(-s*.64)+' '+(-s*.66)+' '+(-s*.89)+' '+(-s*.53)+' q'+(s*.03)+' '+(s*.6)+' '+(s*.89)+' '+(s*.53)+' M'+x+' '+(y+s*1.78)+' q'+(s*.58)+' '+(-s*.6)+' '+(s*.79)+' '+(-s*.49)+' q'+(-s*.08)+' '+(s*.55)+' '+(-s*.79)+' '+(s*.49));
  let d='';for(let i=0;i<=180;i++){const a=i*Math.PI*2/180,r=s*(.82+.18*Math.cos(6*a));d+=(i?'L':'M')+(x+Math.cos(a)*r).toFixed(1)+' '+(y+Math.sin(a)*r).toFixed(1)+' ';}path(d+'Z');ellipse(x,y,s*.33,s*.33);
 }
 function cloud(x,y,s){line.save();line.translate(x,y);line.scale(s,s);path('M0 25 Q-4 10 14 10 Q21 -5 38 8 Q53 0 60 15 Q76 14 74 28 Q73 37 61 37 H12 Q2 37 0 25 Z');line.restore();}
 function lantern(x,y,s){
   line.save();line.translate(x,y);line.scale(s,s);
   path('M0 26 Q0 -2 16 -2 Q32 -2 32 26 M-26 62 L16 25 58 62 Z M-20 62 L-12 143 H44 L52 62 Z M-16 151 H48 L44 143 H-12 Z');
   path('M6 128 Q-9 114 16 82 Q44 115 26 128 Z');
   line.restore();
 }
 function tree(x,y,s){line.save();line.translate(x,y);line.scale(s,s);path('M-9 21 L-15 88 H15 L9 21 M-24 21 Q-54 9 -42 -14 Q-45 -43 -21 -44 Q-8 -76 16 -50 Q46 -49 42 -18 Q65 8 26 21 Z');line.restore();}
 function sceneOutline(){
  line.clearRect(0,0,W,H);line.strokeStyle='#514069';line.lineWidth=5;line.lineJoin='round';line.lineCap='round';
  if(scene==='free'){mask=line.getImageData(0,0,W,H).data;return;}
  round(12,12,596,406);
  if(scene==='lantern'){
   cloud(72,58,.87);cloud(444,56,1);star(214,75,21);star(404,124,14);
   path('M132 368 V189 Q133 134 203 120 H417 Q484 133 486 193 V368 H468 V191 Q465 150 416 139 H204 Q153 151 150 190 V368 Z');
   path('M150 365 H468 M164 386 Q314 342 449 386 M16 372 Q65 361 116 372 M504 372 Q554 360 604 372');
   lantern(293,151,1.07);bloom(70,282,32);bloom(545,276,36);bloom(216,317,17);bloom(399,320,18);
  }
  if(scene==='bridge'){
   cloud(255,46,.93);ellipse(470,77,28,28);
   path('M16 255 Q116 176 217 215 M407 215 Q494 174 604 243 M17 301 Q127 258 205 269 M418 268 Q526 250 603 304');
   path('M217 215 Q252 271 195 415 M407 215 Q363 289 424 414');
   path('M155 312 Q304 239 462 315 L447 343 Q310 287 173 343 Z');
   path('M177 308 V279 M211 296 V260 M249 284 V246 M293 276 V241 M336 279 V245 M376 287 V252 M419 303 V270 M177 279 Q295 202 419 270');
   bloom(81,343,25);bloom(539,341,30);tree(103,132,.98);tree(527,143,.76);
   path('M246 361 Q268 347 289 361 M328 354 Q352 341 380 353 M281 389 Q311 375 339 389');
  }
  if(scene==='moon'){
   path('M497 58 Q450 82 468 130 Q482 166 522 151 Q492 192 451 162 Q412 132 435 91 Q453 58 497 58 Z');
   star(359,83,19);star(521,99,13);star(139,72,21);star(228,122,14);cloud(52,129,.8);
   tree(107,233,.86);tree(524,232,.83);path('M15 346 Q294 308 604 344');
   path('M180 258 Q247 240 307 280 Q357 244 436 258 L447 348 Q381 334 310 368 Q247 332 172 348 Z M307 280 L310 368 M185 355 Q248 343 310 375 Q384 343 434 355');
   path('M200 286 Q254 275 291 298 M197 308 Q245 296 290 318 M325 302 Q384 277 417 286 M330 324 Q385 302 421 307');
   bloom(55,345,23);bloom(562,345,26);lantern(292,163,.55);
  }
  mask=line.getImageData(0,0,W,H).data;
 }
 const goals={lantern:'Try coloring the lantern and two flowers, or color anywhere you like.',bridge:'Try a different color for the water and the bridge.',moon:'Pick a color for the moon and imagine the story in the book.',free:'Draw a place you would like to visit. Anything goes!'};
 function notice(t){id('status').textContent=t;}
 function refresh(){ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.drawImage(paint.canvas,0,0);ctx.drawImage(line.canvas,0,0);}
 function historyOf(){if(!history.has(scene))history.set(scene,[]);return history.get(scene);}
 function save(){const h=historyOf();h.push(paint.getImageData(0,0,W,H));if(h.length>10)h.shift();updateUndo();}
 function updateUndo(){id('undo').disabled=historyOf().length===0;}
 function sight(point){cursor=point;id('cursor').style.left=(point.x/W*100)+'%';id('cursor').style.top=(point.y/H*100)+'%';}
 function take(x,y){return {x:Math.min(W-1,Math.max(0,Math.round(x))),y:Math.min(H-1,Math.max(0,Math.round(y)))};}
 function stroke(a,b){paint.globalCompositeOperation=tool==='eraser'?'destination-out':'source-over';paint.strokeStyle=hex[color];paint.fillStyle=hex[color];paint.lineWidth=Number(id('size').value)*(tool==='eraser'?1.3:1);paint.lineCap='round';paint.lineJoin='round';paint.beginPath();paint.moveTo(a.x,a.y);paint.lineTo(b.x,b.y);paint.stroke();if(a.x===b.x&&a.y===b.y){paint.beginPath();paint.arc(a.x,a.y,paint.lineWidth/2,0,Math.PI*2);paint.fill();}paint.globalCompositeOperation='source-over';refresh();}
 function flood(pt){
  const seed=pt.y*W+pt.x;if(mask[seed*4+3]>35){notice('Try tapping inside an outline.');return;}
  const image=paint.getImageData(0,0,W,H),p=image.data,old=[...p.subarray(seed*4,seed*4+4)],rgb=hex[color].match(/\w\w/g).map(x=>parseInt(x,16));
  if(old[3]===255&&old.slice(0,3).every((v,i)=>v===rgb[i])){notice('That spot is already this color.');return;}
  const match=k=>mask[k*4+3]<36&&Math.abs(p[k*4+3]-old[3])<20&&(old[3]===0||old.slice(0,3).every((v,i)=>Math.abs(p[k*4+i]-v)<20));
  save();const q=new Int32Array(W*H),marked=new Uint8Array(W*H);let tail=0,head=0;
  function put(k){if(!marked[k]){marked[k]=1;if(match(k))q[tail++]=k;}}
  put(seed);
  while(head<tail){const k=q[head++],i=k*4,x=k%W;p[i]=rgb[0];p[i+1]=rgb[1];p[i+2]=rgb[2];p[i+3]=255;if(x)put(k-1);if(x<W-1)put(k+1);if(k>=W)put(k-W);if(k<W*(H-1))put(k+W);}
  paint.putImageData(image,0,0);refresh();notice('Area filled with '+names[color].toLowerCase()+'.');
 }
 const palette=id('colors');
 for(const name of Object.keys(hex)){const b=document.createElement('button');b.className=name;b.setAttribute('aria-label',names[name]);b.setAttribute('aria-pressed',String(name===color));b.onclick=()=>{color=name;pen=false;for(const el of palette.children)el.setAttribute('aria-pressed',String(el===b));notice(names[name]+' selected.');};palette.appendChild(b);}
 for(const b of id('tools').children)b.onclick=()=>{tool=b.dataset.tool;pen=false;for(const t of id('tools').children)t.setAttribute('aria-pressed',String(t===b));notice(b.textContent+' ready.');};
 id('scene').onchange=()=>{pages.set(scene,paint.getImageData(0,0,W,H));scene=id('scene').value;paint.clearRect(0,0,W,H);if(pages.has(scene))paint.putImageData(pages.get(scene),0,0);pen=false;id('goal').textContent=goals[scene];sceneOutline();refresh();updateUndo();sight(take(W/2,H/2));notice(scene==='free'?'A blank page for your own picture.':'Picture ready. Choose a color.');};
 id('undo').onclick=()=>{const h=historyOf();if(h.length){paint.putImageData(h.pop(),0,0);pen=false;refresh();updateUndo();notice('Last change undone.');}};
 id('reset').onclick=()=>{save();pen=false;paint.clearRect(0,0,W,H);refresh();notice('A fresh page. You can undo this.');};
 function point(e){const b=play.getBoundingClientRect();return take((e.clientX-b.left)/b.width*W,(e.clientY-b.top)/b.height*H);}
 play.onpointerdown=e=>{if(finger!==null||e.button!==0)return;e.preventDefault();play.focus({preventScroll:true});pen=false;sight(point(e));if(tool==='fill'){flood(cursor);return;}finger=e.pointerId;play.setPointerCapture(finger);save();last=cursor;stroke(last,last);};
 play.onpointermove=e=>{if(e.pointerId!==finger)return;const p=point(e);stroke(last,p);last=p;sight(p);};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])play.addEventListener(ev,e=>{if(e.pointerId===finger){finger=null;last=null;notice(tool==='eraser'?'A spot erased.':'You added a brush stroke.');}});
 play.addEventListener('blur',()=>{pen=false;});
 play.addEventListener('keydown',e=>{
  const map={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  if(e.key in map){e.preventDefault();const [x,y]=map[e.key],n=take(cursor.x+x*(e.shiftKey?2:14),cursor.y+y*(e.shiftKey?2:14));if(pen)stroke(cursor,n);sight(n);return;}
  if(e.key!=='Enter'&&e.key!==' ')return;e.preventDefault();if(e.repeat)return;
  if(tool==='fill'){flood(cursor);return;}
  if(e.key==='Enter'){pen=!pen;if(pen){save();stroke(cursor,cursor);}notice(pen?'Drawing. Move with the arrow keys.':'Brush stroke finished.');}
  else{save();stroke(cursor,cursor);notice(tool==='eraser'?'A spot erased.':'You colored a spot.');}
 });
 sceneOutline();refresh();sight(take(W/2,H/2));updateUndo();
})();
