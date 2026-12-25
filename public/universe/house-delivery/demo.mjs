// An exact local, non-measuring VAST 4.0 demonstration profile.
// Nothing attaches to ordinary consumer, source-licensed, or family players.
export const PATHS=Object.freeze(['/watch/advertise/demo','/universe/house-delivery/demo.html']);
export const TAG='/universe/house-delivery/house-bumper.vast.xml';
export const MEDIA='/universe/house-delivery/house-bumper.mp4';
export const CONTENT='/universe/lityfied-studio-ident.mp4';
const NO_IMPRESSION='data:text/plain,no-impression-recorded';
const VAST_NS='http://www.iab.com/VAST';
// Explicit advertiser demo, not a production ad pod: allow cold first-party fetch/startup.
const TAG_WAIT_MS=12000,START_WAIT_MS=15000,STALL_WAIT_MS=5000,MAX_BUMPER_MS=35000;
const TAGS=['VAST','Ad','InLine','AdSystem','Impression','AdTitle','Creatives','Creative','UniversalAdId','Linear','Duration','MediaFiles','MediaFile'];
const nodeText=node=>node?.textContent.trim();
const ATTRS=Object.freeze({VAST:['version','xmlns'],Ad:['id'],InLine:[],AdSystem:['version'],AdTitle:[],Impression:['id'],Creatives:[],Creative:['id'],UniversalAdId:['idRegistry','idValue'],Linear:[],Duration:[],MediaFiles:[],MediaFile:['id','delivery','type','width','height','scalable','maintainAspectRatio']});
export function parseHouseVast(xml,Parser=globalThis.DOMParser){
 if(typeof xml!=='string'||xml.length>8192||/<!\s*(doctype|entity)|<\?xml-stylesheet/i.test(xml)||typeof Parser!=='function')throw new Error('Invalid tag');
 const doc=new Parser().parseFromString(xml,'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw new Error('Invalid XML');
 const root=doc.documentElement;
 if(root.tagName!=='VAST'||root.namespaceURI!==VAST_NS||root.getAttribute('version')!=='4.0')throw new Error('Unsupported tag');
 const nodes=[root,...root.querySelectorAll('*')];
 if(nodes.length!==TAGS.length||nodes.some((n,i)=>n.tagName!==TAGS[i]||n.namespaceURI!==VAST_NS||Array.from(n.attributes).some(a=>!ATTRS[n.tagName].includes(a.name))))throw new Error('Unsupported structure');
 const only=(parent,name)=>{const c=parent.children;if(c.length!==1||c[0].tagName!==name)throw new Error('Invalid nesting');return c[0]};
 const ad=only(root,'Ad'),inline=only(ad,'InLine');
 if(inline.children.length!==4||inline.children[0].tagName!=='AdSystem'||inline.children[1].tagName!=='Impression'||inline.children[2].tagName!=='AdTitle'||inline.children[3].tagName!=='Creatives')throw new Error('Invalid inline');
 if(ad.id!=='lityfied-house-test-2026'||nodeText(inline.children[0])!=='Lityfied House Demonstration'||nodeText(inline.children[1])!==NO_IMPRESSION)throw new Error('Unknown ad');
 const creative=only(inline.children[3],'Creative'),linear=creative.children[1];
 if(creative.children.length!==2||creative.children[0].tagName!=='UniversalAdId'||creative.children[0].getAttribute('idRegistry')!=='unknown'||creative.children[0].getAttribute('idValue')!=='unknown'||linear.tagName!=='Linear'||linear.children.length!==2||linear.children[0].tagName!=='Duration'||linear.children[1].tagName!=='MediaFiles')throw new Error('Invalid creative');
 const file=only(linear.children[1],'MediaFile');
 if(nodeText(linear.children[0])!=='00:00:10'||nodeText(file)!==MEDIA||file.getAttribute('delivery')!=='progressive'||file.getAttribute('type')!=='video/mp4'||file.getAttribute('width')!=='1280'||file.getAttribute('height')!=='720')throw new Error('Unapproved media');
 // No wrapper, ad markup, tracking, clickthrough, arbitrary media URL or egress.
 return Object.freeze({media:MEDIA,duration:10});
}
export function mount(doc=globalThis.document,win=globalThis.window){
 if(!PATHS.includes(win?.location?.pathname)||win.top!==win.self)return null;
 const root=doc.getElementById('house-demo'),v=doc.getElementById('house-demo-player'),start=doc.getElementById('house-demo-start'),skip=doc.getElementById('house-demo-skip'),status=doc.getElementById('house-demo-status'),phaseLabel=doc.getElementById('house-demo-phase');
 if(![root,v,start,skip,status,phaseLabel].every(Boolean)||root.dataset.ready)return null;
 root.dataset.ready='true';root.hidden=false;
 let state='ready',serial=0,abort=null,deadline=0,watchdog=0,lastProgress=0,lastTime=0;
 const phase=(s,label,message)=>{state=s;root.dataset.phase=s;phaseLabel.textContent=label;status.textContent=message};
 function stop(){clearTimeout(deadline);clearInterval(watchdog);abort?.abort();abort=null;}
 function playContent(reason,token){
  if(token!==serial||!['loading','bumper'].includes(state))return;
  stop();phase('content','Studio ident · first-party content',reason);
  skip.hidden=true;start.disabled=true;v.pause();v.src=CONTENT;v.load();
  const request=v.play();
  request?.catch(()=>{if(token===serial&&state==='content')status.textContent=reason+' Press Play in the video player.'});
 }
 function active(token){return token===serial&&state==='loading'}
 async function begin(){
  if(!['ready','done','failed'].includes(state))return;
  const token=++serial;stop();start.disabled=true;skip.hidden=false;
  phase('loading','House bumper · unpaid test','Loading the first-party test asset…');
  abort=new AbortController();deadline=setTimeout(()=>playContent('The test tag did not load. Continuing directly to the ident.',token),TAG_WAIT_MS);
  try{
   const response=await win.fetch(TAG,{signal:abort.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   if(!active(token))return;
   if(!response.ok||!/^\s*(?:application|text)\/xml\b/i.test(response.headers.get('Content-Type')||'')||Number(response.headers.get('Content-Length')||0)>8192)throw new Error('Tag unavailable');
   const reader=response.body?.getReader();if(!reader)throw new Error('Empty tag');
   const decoder=new TextDecoder();let xml='',size=0;
   for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>8192){await reader.cancel();throw new Error('Oversized tag')}xml+=decoder.decode(part.value,{stream:true});}xml+=decoder.decode();
   if(!active(token))return;
   const ad=parseHouseVast(xml);
   stop();phase('bumper','House bumper · unpaid test','Viewing a first-party test bumper. No impression is recorded.');
   v.pause();v.src=ad.media;v.load();lastProgress=win.performance.now();lastTime=0;
   deadline=setTimeout(()=>playContent('The bumper timed out. Continuing directly to the ident.',token),MAX_BUMPER_MS);
   watchdog=setInterval(()=>{
    if(state!=='bumper'||token!==serial)return;
    const now=win.performance.now();
    if(v.currentTime>lastTime+.05){lastTime=v.currentTime;lastProgress=now;}
    else if(now-lastProgress>(lastTime>0?STALL_WAIT_MS:START_WAIT_MS))playContent('The bumper stopped progressing. Continuing directly to the ident.',token);
   },250);
   v.play()?.catch(()=>playContent('The browser could not start the bumper. Continuing directly to the ident.',token));
  }catch{if(active(token))playContent('The test tag was unavailable. Continuing directly to the ident.',token)}
 }
 start.addEventListener('click',begin);
 skip.addEventListener('click',()=>playContent('Bumper skipped. Playing the studio ident.',serial));
 v.addEventListener('loadedmetadata',()=>{
  if(state==='bumper'&&(Math.abs(v.duration-10)>.15||v.videoWidth!==1280||v.videoHeight!==720))playContent('The bumper did not match the reviewed media. Continuing to the ident.',serial);
 });
 v.addEventListener('ended',()=>{
  if(state==='bumper'){playContent('House bumper completed. Playing the studio ident.',serial);return;}
  if(state==='content'){phase('done','Demonstration complete','The test finished. No paid delivery or measured impression.');start.textContent='Replay demonstration';start.disabled=false;}
 });
 v.addEventListener('error',()=>{
  if(state==='bumper')playContent('The bumper could not play. Continuing directly to the ident.',serial);
  else if(state==='content'){phase('failed','Studio ident unavailable','The ident could not play in this browser. Use the direct studio ident link below or retry.');start.textContent='Retry demonstration';start.disabled=false;}
 });
 win.addEventListener('pagehide',()=>{++serial;stop();v.pause();v.removeAttribute('src');v.load();start.disabled=false;skip.hidden=true;phase('ready','Ready · no ad requested','Nothing loads until you choose to play.')});
 return Object.freeze({start:begin});
}
if(typeof document!=='undefined')mount();
