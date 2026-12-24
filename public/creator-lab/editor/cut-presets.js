// Deterministic local canvas presets. No DOM injection, font fetch, network, or inference.
const items = a => Object.freeze(a.map(([id,label])=>Object.freeze({id,label})));
export const CAPTION_STYLES=items([['pop','Pop'],['cyber-neon','Cyber Neon'],['clean-pill','Clean Pill'],['sovereign-gold','Sovereign Gold'],['karaoke-fill','Karaoke Fill'],['minimal-cinema','Minimal Cinema']]);
export const COLOR_LOOKS=items([['none','Neutral'],['warm','Warm'],['cool','Cool'],['soft-film','Soft Film'],['mono','Monochrome'],['teal-orange','Teal & orange'],['neon-night','Neon night'],['storybook','Warm storybook'],['commercial-clean','Commercial clean']]);
export const TRANSITIONS=items([['none','Cut'],['dissolve','Dissolve'],['dip','Dip to Black'],['soft-zoom','Soft Zoom'],['whip-pan','Whip pan'],['glitch','Glitch shift'],['zoom-punch','Zoom punch'],['flash','Soft flash']]);
const filters=Object.freeze({'none':'none','warm':'sepia(13%) saturate(108%) contrast(102%)','cool':'hue-rotate(8deg) saturate(91%) brightness(101%)','soft-film':'contrast(91%) saturate(89%) brightness(103%)','mono':'grayscale(100%) contrast(101%)','teal-orange':'sepia(15%) saturate(132%) contrast(112%)','neon-night':'saturate(155%) contrast(120%) hue-rotate(7deg)','storybook':'sepia(22%) saturate(112%) brightness(105%)','commercial-clean':'contrast(106%) saturate(105%) brightness(103%)'});
export function colorFilter(look='none'){return Object.hasOwn(filters,look)?filters[look]:filters.none}
const looks=Object.freeze({
 'pop':{fill:'#ffffff',stroke:'#15121f',background:'rgba(12,8,20,.76)',weight:800,accent:'#f9d471'},
 'cyber-neon':{fill:'#f0ffff',stroke:'#0e1720',background:'rgba(4,18,28,.9)',weight:700,accent:'#64ecd3'},
 'clean-pill':{fill:'#101823',stroke:null,background:'#f0f6fa',weight:700,accent:'#a8ced9'},
 'sovereign-gold':{fill:'#ffdd87',stroke:'#180d21',background:'rgba(25,12,38,.9)',weight:750,accent:'#e5bf5a'},
 'karaoke-fill':{fill:'#ffffff',stroke:'#120e19',background:'rgba(12,10,21,.84)',weight:750,accent:'#f5da65'},
 'minimal-cinema':{fill:'#ffffff',stroke:'#121212',background:'rgba(0,0,0,.72)',weight:500,accent:null}
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=(v,alt)=>Number.isFinite(v)?v:alt;
function rounded(ctx,x,y,w,h,r){
 ctx.beginPath();r=Math.min(r,w/2,h/2);
 if(typeof ctx.roundRect==='function'){ctx.roundRect(x,y,w,h,r);return}
 ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function wrap(ctx,txt,maxWidth){
 const rows=[];
 for(const para of txt.split('\n')){
  if(!para.trim()){rows.push('');continue}
  const tokens=para.trim().split(/\s+/u);
  let line='';
  for(const w of tokens){
   if(ctx.measureText(w).width>maxWidth)return null;
   const test=line?line+' '+w:w;
   if(line&&ctx.measureText(test).width>maxWidth){rows.push(line);line=w}else line=test;
  }
  rows.push(line)
 }
 return rows;
}
function validWords(cue){
 if(!Array.isArray(cue.words)||cue.words.length===0||cue.words.length>150)return null;
 const tokens=cue.text.trim().split(/\s+/u);
 if(tokens.length!==cue.words.length)return null;
 let last=cue.start;
 for(let i=0;i<tokens.length;i++){
  const w=cue.words[i];
  if(!w||w.text!==tokens[i]||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<last||w.end<=w.start||w.end>cue.end)return null;
  last=w.end;
 }
 // Whole-phrase path avoids incorrect word highlighting for shaped RTL and mixed scripts.
 if(/[\u0590-\u08ff\ufb1d-\ufefc]/u.test(cue.text))return null;
 return cue.words;
}
/**
 * Draw only active cue at caller timing. x/y normalized anchor centre, scale .5–2.
 * Returns {drawn,mode,reason?,lines?,fontSize?}; never truncates or fabricates timing.
 * Word start/end must be absolute timeline seconds and exactly match text tokens.
 */
export function drawCaption(ctx,cue,time,width,height,style='pop'){
 if(!ctx||!cue||!Number.isFinite(time)||!Number.isFinite(width)||!Number.isFinite(height)||width<80||height<80||width>8192||height>8192)return {drawn:false,reason:'invalid-canvas'};
 const start=cue.start,end=cue.end??(Number.isFinite(cue.duration)?start+cue.duration:NaN);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start)return {drawn:false,reason:'invalid-timing'};
 if(time<start||time>=end)return {drawn:false,reason:'inactive'};
 if(typeof cue.text!=='string'||!cue.text.trim()||cue.text.length>1000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(cue.text))return {drawn:false,reason:'invalid-text'};
 const original=cue.text.trim().replace(/\r\n?/g,'\n');
 const design=Object.hasOwn(looks,style)?looks[style]:looks.pop;
 const ratio=clamp(finite(cue.scale,1),.5,2);
 const maxWidth=width*.82,maxHeight=height*.34;
 let size=Math.floor(clamp(Math.min(width,height)*.062*ratio,11,140)),lines=null;
 const min=Math.max(10,Math.round(Math.min(width,height)*.024));
 ctx.save();
 try{
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.direction='inherit';
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;
  if('filter' in ctx)ctx.filter='none';
  for(;size>=min;size--){
   ctx.font=design.weight+' '+size+'px system-ui, sans-serif';
   const row=wrap(ctx,original,maxWidth);
   if(row&&row.length<=4&&row.length*size*1.27<=maxHeight){lines=row;break}
  }
  if(!lines)return {drawn:false,reason:'text-does-not-fit; split cue'};
  const pad=Math.max(4,size*.42),lineHeight=size*1.25;
  const contentWidth=Math.max(...lines.map(l=>ctx.measureText(l).width)),bw=Math.min(width-8,contentWidth+pad*2),bh=lineHeight*lines.length+pad*2;
  const safeMargin=Math.max(4,Math.min(width,height)*.035);
  const x=clamp(width*clamp(finite(cue.x,.5),0,1),safeMargin+bw/2,width-safeMargin-bw/2);
  const y=clamp(height*clamp(finite(cue.y,.82),0,1),safeMargin+bh/2,height-safeMargin-bh/2);
  ctx.fillStyle=design.background;rounded(ctx,x-bw/2,y-bh/2,bw,bh,style==='clean-pill'?size*.60:size*.22);ctx.fill();
  if(style==='cyber-neon'||style==='sovereign-gold'){
   ctx.strokeStyle=design.accent;ctx.lineWidth=Math.max(1,size*.045);ctx.stroke();
  }
  const words=style==='karaoke-fill'?validWords({...cue,text:original,start,end}):null;
  let wordIndex=0;
  for(let i=0;i<lines.length;i++){
   const l=lines[i],yy=y+(i-(lines.length-1)/2)*lineHeight;
   if(design.stroke){ctx.strokeStyle=design.stroke;ctx.lineWidth=Math.max(1.25,size*.08);ctx.lineJoin='round';ctx.strokeText(l,x,yy)}
   ctx.fillStyle=design.fill;ctx.fillText(l,x,yy);
   if(words&&l){
    const rowWords=l.split(' ');let n=0;
    for(const token of rowWords){if(time>=words[wordIndex]?.start)n++;wordIndex++;}
    if(n){
     const prefix=rowWords.slice(0,n).join(' ');
     const startX=x-ctx.measureText(l).width/2;
     const endX=startX+ctx.measureText(prefix).width;
     ctx.save();ctx.beginPath();ctx.rect(startX-1,yy-lineHeight/2,Math.max(0,endX-startX+1),lineHeight);ctx.clip();
     ctx.fillStyle=design.accent;ctx.fillText(l,x,yy);ctx.restore();
    }
   }
  }
  return {drawn:true,mode:words?'word-timed':'phrase',lines:lines.length,fontSize:size};
 }finally{ctx.restore()}
}
function dimensions(source){
 return {w:source?.videoWidth||source?.naturalWidth||source?.width,h:source?.videoHeight||source?.naturalHeight||source?.height};
}
function paint(ctx,source,width,height,scale=1){
 const {w,h}=dimensions(source);if(!(w>0&&h>0))return false;
 const fit=Math.max(width/w,height/h)*scale,dw=w*fit,dh=h*fit;
 ctx.drawImage(source,(width-dw)/2,(height-dh)/2,dw,dh);
 return true;
}
/** Crossfade or dip at normalized progress [0,1]. Safe zoom scales at most 1.04, no flashing. */
export function drawTransition(ctx,{previous,current}={},progress,width,height,kind='dissolve'){
 if(!ctx||!Number.isFinite(progress)||!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width>8192||height>8192)return false;
 if(!current&&!previous)return false;
 const p=clamp(progress,0,1),k=TRANSITIONS.some(t=>t.id===kind)?kind:'none';
 ctx.save();
 try{
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
  if(!previous||!current)return paint(ctx,current||previous,width,height);
  if(k==='none')return paint(ctx,p<1?previous:current,width,height);
  if(k==='dip'){
   ctx.globalAlpha=p<.5?1-2*p:2*p-1;
   return paint(ctx,p<.5?previous:current,width,height);
  }
  if(k==='whip-pan'||k==='glitch'){
   const dx=(k==='whip-pan'?width*.9:width*.024)*Math.sin(Math.PI*p);
   ctx.save();ctx.translate(-dx,0);paint(ctx,previous,width,height,1.1);ctx.restore();
   ctx.globalAlpha=p;ctx.save();ctx.translate(dx,0);paint(ctx,current,width,height,1.1);ctx.restore();return true;
  }
  if(k==='flash'){paint(ctx,p<.5?previous:current,width,height);ctx.globalAlpha=.25*Math.sin(Math.PI*p);ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);return true;}
  if(k==='zoom-punch'){paint(ctx,previous,width,height,1+.20*p);ctx.globalAlpha=p;return paint(ctx,current,width,height,1+.20*(1-p));}
  if(!paint(ctx,previous,width,height,k==='soft-zoom'?1+.04*p:1))return false;
  ctx.globalAlpha=p;
  return paint(ctx,current,width,height,k==='soft-zoom'?1+.04*(1-p):1);
 } finally{ctx.restore()}
}
