// Deterministic local design compositor. No hosted inference or image generation.
export const FORMATS={'16:9':[1920,1080],'9:16':[1080,1920],'1:1':[1080,1080],'2:3':[1440,2160]};
export const PALETTES={
 violet:{base:'#100b21',deep:'#24133e',light:'#56367e',accent:'#dfb976',ink:'#fff8eb',muted:'#efdfc8'},
 obsidian:{base:'#090b11',deep:'#1d2634',light:'#41485b',accent:'#d9b774',ink:'#ffffff',muted:'#e6e9ec'},
 ember:{base:'#1b0d14',deep:'#51242c',light:'#a45f3f',accent:'#f5bc7a',ink:'#fff4ea',muted:'#f8ddc4'},
 ocean:{base:'#091d24',deep:'#103b49',light:'#2a6975',accent:'#9ee5df',ink:'#f3ffff',muted:'#d8f4ef'},
 monochrome:{base:'#0d0d0f',deep:'#292a2f',light:'#515258',accent:'#e1e1e1',ink:'#ffffff',muted:'#e9e9e9'}
};
export const TYPE={
 bold:{head:'800',body:'500',family:'system-ui, sans-serif'},
 editorial:{head:'700',body:'400',family:'Georgia, serif'},
 modern:{head:'600',body:'400',family:'system-ui, sans-serif'}
};
export const LAYOUTS=['thumbnail','poster','brand'];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const validText=(s,len)=>typeof s==='string'&&s.length<=len&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);
export function dimensions(aspect,quality='base'){const f=FORMATS[aspect];if(!f)throw Error('Invalid canvas format.');return quality==='high'?f.map(n=>Math.round(n*4/3)):f.slice();}
const isColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const rgb=v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16));
const blend=(a,b,t)=>'#'+rgb(a).map((c,i)=>Math.round(c+(rgb(b)[i]-c)*t).toString(16).padStart(2,'0')).join('');
export function resolvePalette(s){
 const p=PALETTES[s.palette];
 if(!s.brandPrimary&&!s.brandSecondary)return p;
 const a=s.brandPrimary||p.accent,b=s.brandSecondary||a;
 return {...p,base:blend('#080810',a,.11),deep:blend('#111121',a,.22),light:blend('#161628',b,.32),accent:a,secondary:b,ink:'#ffffff',muted:'#f3f3f4'};
}
export function validateDesign(state){
 const s=state||{};
 if(!Object.hasOwn(FORMATS,s.aspect)||!Object.hasOwn(PALETTES,s.palette)||!LAYOUTS.includes(s.layout)||!Object.hasOwn(TYPE,s.type)||!['base','high'].includes(s.quality))throw Error('Choose a valid design, palette and format.');
 if((s.brandPrimary!==undefined&&s.brandPrimary!==''&&!isColor(s.brandPrimary))||(s.brandSecondary!==undefined&&s.brandSecondary!==''&&!isColor(s.brandSecondary)))throw Error('Invalid custom brand color.');
 if(!validText(s.title,160)||!validText(s.subtitle,240)||!validText(s.brand,100)||!s.title.trim())throw Error('Enter a title of up to 160 characters, brand up to 100 and subtitle up to 240.');
 if(!['auto','ltr','rtl'].includes(s.direction)||!['cover','contain'].includes(s.fit)||![s.zoom,s.x,s.y,s.darken].every(Number.isFinite)||s.zoom<1||s.zoom>1.8||s.x<0||s.x>1||s.y<0||s.y>1||s.darken<0||s.darken>.8)throw Error('Invalid layout adjustment.');
 return s;
}
export function textDirection(s,choice='auto'){if(choice!=='auto')return choice;const first=s.match(/[A-Za-z\p{L}]/u)?.[0]||'';return /[\u0590-\u08ff]/u.test(first)?'rtl':'ltr';}
function graphemes(s){return typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s),x=>x.segment):Array.from(s);}
export function wrapExact(text,width,measure,breakWords=true){
 const out=[];
 for(const paragraph of String(text).split('\n')){
  if(!paragraph){out.push('');continue;}
  let line='';
  const tokens=typeof Intl.Segmenter==='function'&&/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(paragraph)?Array.from(new Intl.Segmenter(undefined,{granularity:'word'}).segment(paragraph),v=>v.segment):(paragraph.match(/\s+|[^\s]+/gu)||[]);
  for(const token of tokens){
    if(measure(line+token)<=width){line+=token;continue;}
    if(line){out.push(line);line='';}
    if(measure(token)<=width||!breakWords){line=token;continue;}
    for(const char of graphemes(token)){
     if(line&&measure(line+char)>width){out.push(line);line='';}
     line+=char;
    }
  }
  out.push(line);
 }
 return out;
}
export function containOrCover(iw,ih,box,mode,zoom=1,x=.5,y=.5){
 if(!(iw>0&&ih>0&&box.w>0&&box.h>0))throw Error('Invalid image size.');
 const scale=(mode==='contain'?Math.min(box.w/iw,box.h/ih):Math.max(box.w/iw,box.h/ih))*zoom;
 const w=iw*scale,h=ih*scale;
 return {x:box.x+(box.w-w)*(w>box.w?x:.5),y:box.y+(box.h-h)*(h>box.h?y:.5),w,h,scale};
}
export function fitText(ctx,text,box,style,dir){
 if(!text)return {lines:[],size:0,lineHeight:0,height:0,ok:true};
 if(box.w<1||box.h<1)return {lines:[],ok:false};
 const probe=(size,breakWords)=>{ctx.font=style.weight+' '+size+'px '+style.family;ctx.direction=dir;const lines=wrapExact(text,box.w,s=>ctx.measureText(s).width,breakWords);
 const lineHeight=Math.ceil(size*style.leading),height=lines.length*lineHeight;
 return {lines,size,lineHeight,height,ok:height<=box.h&&lines.every(line=>ctx.measureText(line).width<=box.w+.01)};};
 for(const breakWords of [false,true]){let lo=Math.ceil(style.min),hi=Math.max(lo,Math.floor(style.max)),best=null;
 while(lo<=hi){const mid=Math.floor((lo+hi)/2),p=probe(mid,breakWords);if(p.ok){best=p;lo=mid+1;}else hi=mid-1;}
 if(best)return best;}
 return probe(Math.ceil(style.min),true);
}
function rect(ctx,box,fill){ctx.fillStyle=fill;ctx.fillRect(box.x,box.y,box.w,box.h);}
function safeGradient(ctx,w,h,p){const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,p.base);g.addColorStop(.58,p.deep);g.addColorStop(1,p.light);return g;}
function drawPattern(ctx,w,h,p){
 ctx.save();
 const cx=w*.77,cy=h*.25,m=Math.min(w,h);
 const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,m*.82);glow.addColorStop(0,p.light+'66');glow.addColorStop(1,p.base+'00');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 ctx.strokeStyle=p.accent+'45';ctx.lineWidth=Math.max(1,m*.0016);
 for(let i=0;i<6;i++){ctx.beginPath();ctx.ellipse(cx,cy,m*(.18+i*.065),m*(.09+i*.052),-.55,0,Math.PI*2);ctx.stroke();}
 ctx.fillStyle=p.accent+'7a';for(let i=0;i<33;i++){const x=(w*.23+((i*431)%991)/991*w*.74),y=((i*197)%887)/887*h*.8;ctx.beginPath();ctx.arc(x,y,m*(i%5===0?.0025:.0011),0,Math.PI*2);ctx.fill();}
 ctx.restore();
}
function paintImage(ctx,pic,box,s,p){
 if(!pic)return null;
 const frame=containOrCover(pic.width,pic.height,box,s.fit,s.zoom,s.x,s.y);
 ctx.save();ctx.beginPath();ctx.rect(box.x,box.y,box.w,box.h);ctx.clip();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(pic,frame.x,frame.y,frame.w,frame.h);
 if(s.darken>0)rect(ctx,box,'rgba(0,0,0,'+s.darken+')');ctx.restore();return frame;
}
function drawLogo(ctx,logo,box){if(!logo||box.w<=0||box.h<=0)return;const fit=containOrCover(logo.width,logo.height,box,'contain');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(logo,fit.x,fit.y,fit.w,fit.h);}
function drawFit(ctx,fit,box,style,color,dir,align='start'){
 if(!fit.ok||!fit.lines.length)return;
 ctx.font=style.weight+' '+fit.size+'px '+style.family;ctx.textAlign=align==='center'?'center':dir==='rtl'?'right':'left';ctx.direction=dir;ctx.textBaseline='top';ctx.fillStyle=color;
 const x=align==='center'?box.x+box.w/2:dir==='rtl'?box.x+box.w:box.x;
 fit.lines.forEach((line,j)=>ctx.fillText(line,x,box.y+j*fit.lineHeight));
}
function boxes(w,h,layout,hasPhoto,rtl,logo){
 const m=Math.min(w,h),pad=m*.065,wide=w>=h,brandH=m*.086,gap=m*.022;
 let photo,text,logoBox,center=false;
 if(layout==='thumbnail'){
  if(wide&&hasPhoto){const tw=w*.48,pw=w-tw;photo={x:rtl?0:tw,y:0,w:pw,h};text={x:rtl?pw+pad:pad,y:pad,w:tw-pad*1.7,h:h-pad*2};}
  else if(!wide&&hasPhoto){photo={x:0,y:0,w,h:h*.46};text={x:pad,y:h*.48,w:w-2*pad,h:h*.52-pad};}
  else{text={x:pad,y:pad,w:w-pad*2,h:h-pad*2};}
 }else if(layout==='poster'){
  photo=hasPhoto?{x:0,y:0,w,h}:null;center=true;text={x:pad,y:h*.50,w:w-pad*2,h:h*.50-pad};
 }else{
  if(wide&&hasPhoto){let pw=w*.47;photo={x:rtl?pad:w-pw-pad,y:pad,w:pw,h:h-pad*2};text={x:rtl?pw+pad*1.8:pad,y:pad*1.5,w:w-pw-pad*2.8,h:h-pad*3};}
  else if(!wide&&hasPhoto){photo={x:pad,y:pad,w:w-pad*2,h:h*.40};text={x:pad*1.3,y:h*.44+pad*.5,w:w-pad*2.6,h:h*.56-pad*1.7};}
  else{text={x:pad*1.35,y:pad*1.4,w:w-pad*2.7,h:h-pad*2.8};center=true;}
 }
 let by=text.y;
 if(logo){let size=Math.min(m*.10,text.w*.30);logoBox={x:center?text.x+(text.w-size)/2:rtl?text.x+text.w-size:text.x,y:by,w:size,h:size};by+=size+gap;}
 return {photo,text:{...text,y:by,h:Math.max(0,text.h-(by-text.y))},logo:logoBox,center,m,brandH,gap,pad};
}
export function renderGraphic(ctx,w,h,state,pic=null,logo=null,{qualityLabel='preview'}={}){
 const s=validateDesign(state),p=resolvePalette(s),type=TYPE[s.type],dir=textDirection(s.title,s.direction);
 const b=boxes(w,h,s.layout,!!pic,dir==='rtl',!!logo),m=b.m;
 ctx.save();ctx.clearRect(0,0,w,h);ctx.fillStyle=safeGradient(ctx,w,h,p);ctx.fillRect(0,0,w,h);drawPattern(ctx,w,h,p);
 let photoScale=null;
 if(b.photo){photoScale=paintImage(ctx,pic,b.photo,s,p)?.scale??null;if(s.layout==='brand'){ctx.strokeStyle=p.accent;ctx.lineWidth=m*.004;ctx.strokeRect(b.photo.x,b.photo.y,b.photo.w,b.photo.h);}}
 if(s.layout==='poster'){
  const g=ctx.createLinearGradient(0,h*.32,0,h);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.35,p.base+'d9');g.addColorStop(1,p.base);rect(ctx,{x:0,y:h*.32,w,h:h*.68},g);
 }else if(s.layout==='thumbnail'&&b.photo&&w<h){
  const g=ctx.createLinearGradient(0,h*.36,0,h*.49);g.addColorStop(0,p.base+'00');g.addColorStop(1,p.base);rect(ctx,{x:0,y:h*.36,w,h:h*.13},g);
 }
 if(s.layout==='brand'){ctx.strokeStyle=p.accent+'7a';ctx.lineWidth=Math.max(2,m*.002);ctx.strokeRect(b.pad*.55,b.pad*.55,w-b.pad*1.1,h-b.pad*1.1);}
 if(p.secondary){rect(ctx,{x:0,y:h-m*.007,w:w/2,h:m*.007},p.accent);rect(ctx,{x:w/2,y:h-m*.007,w:w/2,h:m*.007},p.secondary);}
 if(logo&&b.logo)drawLogo(ctx,logo,b.logo);
 const brandStyle={family:type.family,weight:'700',min:m*.018,max:m*.039,leading:1.22};
 const headStyle={family:type.family,weight:type.head,min:m*.033,max:m*(s.layout==='thumbnail'?.125:.105),leading:1.18};
 const bodyStyle={family:type.family,weight:type.body,min:m*.019,max:m*.045,leading:1.27};
 const available=b.text.h,brandBox={...b.text,h:s.brand?Math.min(b.brandH,available*.20):0};
 const brandFit=fitText(ctx,s.brand,brandBox,brandStyle,textDirection(s.brand,s.direction));
 const gap=b.gap,y=b.text.y+(s.brand?brandFit.height+gap:0);
 // Reserve realistic space for subtitle; never silently trim exact text.
 const subMax=s.subtitle?Math.min(available*.32,m*.25):0;
 const headBox={x:b.text.x,y,w:b.text.w,h:Math.max(1,b.text.y+b.text.h-y-(s.subtitle?subMax+gap:0))};
 const headFit=fitText(ctx,s.title,headBox,headStyle,dir);
 const subY=y+headFit.height+(s.subtitle?gap:0);
 const subBox={x:b.text.x,y:subY,w:b.text.w,h:Math.max(1,b.text.y+b.text.h-subY)};
 const subFit=fitText(ctx,s.subtitle,subBox,bodyStyle,textDirection(s.subtitle,s.direction));
 // Decorative branding elements consist only of design shapes, not added words.
 const barW=Math.min(b.text.w*.32,m*.18),barY=Math.max(b.text.y-10,y-gap*.57),barX=b.center?b.text.x+(b.text.w-barW)/2:dir==='rtl'?b.text.x+b.text.w-barW:b.text.x;
 if(s.brand&&gap>4)rect(ctx,{x:barX,y:barY,w:barW,h:Math.max(2,m*.004)},p.accent);
 const align=b.center?'center':'start';
 drawFit(ctx,brandFit,brandBox,brandStyle,p.secondary?p.ink:p.accent,textDirection(s.brand,s.direction),align);
 drawFit(ctx,headFit,headBox,headStyle,p.ink,dir,align);
 drawFit(ctx,subFit,subBox,bodyStyle,p.muted,textDirection(s.subtitle,s.direction),align);
 const ok=brandFit.ok&&headFit.ok&&subFit.ok;
 ctx.restore();
 return {ok,photoScale,qualityLabel,headlineSize:headFit.size,headlineLines:headFit.lines,subtitleLines:subFit.lines,brandLines:brandFit.lines,actual:[w,h]};
}

// Bound dimensions from the compressed file before passing it to any image decoder.
// The caller has already bounded compressed bytes; reject malformed/animated formats.
export function inspectImage(bytes,type,maxPixels){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const s=(p,n)=>String.fromCharCode(...b.subarray(p,p+n));
 const fail=()=>{throw Error('Invalid or unsupported image header. Use a static PNG, JPEG or WebP.');};
 const bound=(w,h)=>{if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>8192||h>8192||w*h>maxPixels)throw Error('Image exceeds the local safe pixel limit. Resize it and try again.');return {width:w,height:h};};
 if(type==='image/png'){
  if(b.length<33||b[0]!==137||s(1,3)!=='PNG'||b[4]!==13||b[5]!==10||b[6]!==26||b[7]!==10||v.getUint32(8)!==13||s(12,4)!=='IHDR')return fail();
  const dims=bound(v.getUint32(16),v.getUint32(20));
  let p=33,done=false;
  while(p+12<=b.length){const n=v.getUint32(p),tag=s(p+4,4);if(n>b.length-p-12||tag==='IHDR'||tag==='acTL'||tag==='fcTL'||tag==='fdAT')return fail();p+=n+12;if(tag==='IEND'){done=n===0&&p===b.length;break;}}
  if(!done)return fail();return dims;
 }
 if(type==='image/jpeg'){
  if(b.length<4||b[0]!==255||b[1]!==216)return fail();
  let p=2,dims=null;
  while(p+3<b.length){if(b[p++]!==255)return fail();while(b[p]===255)p++;const tag=b[p++];if(tag===218){if(!dims)return fail();return dims;}if(tag===217||tag===216||tag===0||p+2>b.length)return fail();
   const n=v.getUint16(p);if(n<2||n>b.length-p)return fail();
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(tag)){if(n<8||dims)return fail();dims=bound(v.getUint16(p+5),v.getUint16(p+3));}
   p+=n;
  }return fail();
 }
 if(type==='image/webp'){
  if(b.length<20||s(0,4)!=='RIFF'||s(8,4)!=='WEBP'||v.getUint32(4,true)!==b.length-8)return fail();
  let p=12,canvas=null,frame=null;
  const u24=p=>b[p]+b[p+1]*256+b[p+2]*65536;
  while(p+8<=b.length){const tag=s(p,4),n=v.getUint32(p+4,true),q=p+8;if(n>b.length-q||n+(n%2)>b.length-q)return fail();
   if(tag==='VP8X'){if(n!==10||canvas||b[q]&2)return fail();canvas=bound(u24(q+4)+1,u24(q+7)+1);}
   if(tag==='ANIM'||tag==='ANMF')return fail();
   if(tag==='VP8 '){if(n<10||frame||(b[q]&1)!==0||b[q+3]!==157||b[q+4]!==1||b[q+5]!==42)return fail();frame=bound(v.getUint16(q+6,true)&16383,v.getUint16(q+8,true)&16383);}
   if(tag==='VP8L'){if(n<5||frame||b[q]!==47)return fail();const packed=v.getUint32(q+1,true);frame=bound((packed&16383)+1,((packed>>>14)&16383)+1);}
   p=q+n+(n%2);
  }
  if(p!==b.length||!frame||canvas&&(canvas.width!==frame.width||canvas.height!==frame.height))return fail();return frame;
 }
 return fail();
}
