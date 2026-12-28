// Scheduled on-demand discovery only. No media playback, storage, telemetry or external calls.
const ORIGIN='https://lityfied.com';
const definitions=Object.freeze({
 space:{slug:'lityfied-space-visuals',name:'Lityfied Space Visuals',type:'video',label:'NASA SVS · optional public-domain music',titles:{
  'Cosmic Cycles: The Sun':[639572,'/universe/open-catalog/assets/cosmic-cycles-sun.jpg'],
  'Cosmic Cycles: The Moon':[618133,'/universe/open-catalog/assets/cosmic-cycles-moon.jpg'],
  'Cosmic Cycles: Echoes of the Big Bang':[947012,'/universe/open-catalog/assets/cosmic-cycles-big-bang.jpg']
 }},
 interviews:{slug:"mind-body-interviews",name:"Mind & Body Interviews",type:"video",label:"VPRO · original spoken interviews",titles:{"Donald Hoffman on what reality is": [2921920, "/universe/mindset/assets/donald-hoffman.svg"], "John List on changing the rules of economy": [2940720, "/universe/mindset/assets/john-list.svg"], "Pascale Fung on building robots with empathy": [2621040, "/universe/mindset/assets/pascale-fung.svg"], "Chemist Hans Clevers replaces worn-down body parts with organoids created outside the body": [4040480, "/universe/mindset/assets/hans-clevers.svg"]}},
 intelligence:{slug:"science-intelligence",name:"Science & Intelligence",type:"video",label:"VPRO · original spoken interviews",titles:{"Neuroscientist Miguel Nicolelis on connecting brains and machines": [4469920, "/universe/mindset/assets/miguel-nicolelis.svg"], "Yoshua Bengio on intelligent machines": [5458360, "/universe/mindset/assets/yoshua-bengio.svg"]}},
 culture:{slug:"culture-innovation",name:"Culture & Innovation",type:"video",label:"VPRO · original spoken interviews",titles:{"Hani Hayajneh on pre-islamic cultures and languages": [5364320, "/universe/mindset/assets/hani-hayajneh.svg"], "Innovator Susant Pattnaik on how to impact your local community": [4796680, "/universe/mindset/assets/susant-pattnaik.svg"], "IAS-director and Leon Levy professor Robbert Dijkgraaf interviews networks expert Jennifer Chayes on how the world of technology will shape our future": [5102200, "/universe/mindset/assets/jennifer-chayes.svg"], "Carolina Cruz on how virtual reality will shape the world of tomorrow": [5235880, "/universe/mindset/assets/carolina-cruz.svg"], "Erik Demaine, the genius that plays for a living": [3055280, "/universe/mindset/assets/erik-demaine.svg"]}},
 cosmos:{slug:"cosmos-physical-world",name:"Cosmos & Physical World",type:"video",label:"VPRO · original spoken interviews",titles:{"Quantum physicist Juan Maldacena on the new quantum-reality theory": [4386360, "/universe/mindset/assets/juan-maldacena.svg"], "Space pioneer Rick Tumlinson on colonizing space": [4552920, "/universe/mindset/assets/rick-tumlinson.svg"], "IAS-director and Leon Levy professor Robbert Dijkgraaf interviews Martin Rees on the future of man in the cosmos": [3897440, "/universe/mindset/assets/martin-rees.svg"], "Trond Helge Torsvik": [3264560, "/universe/mindset/assets/trond-helge-torsvik.svg"], "Element hunter Yuri Oganessian on creating new chemical elements": [4003320, "/universe/mindset/assets/yuri-oganessian.svg"]}},
 life:{slug:"life-materials",name:"Life & Materials",type:"video",label:"VPRO · original spoken interviews",titles:{"Segenet Kelemu on how Africa can conquer the world through its knowledge of the world of insects": [3715760, "/universe/mindset/assets/segenet-kelemu.svg"], "George Church on the revolution in and future of dna editing": [3614560, "/universe/mindset/assets/george-church.svg"], "Joanna Aizenberg about creating every desired material": [4012720, "/universe/mindset/assets/joanna-aizenberg.svg"], "IAS-director and Leon Levy professor Robbert Dijkgraaf interviews George Whitesides on the world of chemistry shaping our future": [4084920, "/universe/mindset/assets/george-whitesides.svg"]}}
});
const podcastPoster='/universe/studio-front/podcast-cover.webp';
const ids=Object.keys(definitions);
export const REFRESH_MS=45000,MIN_REFRESH_MS=10000,MAX_RTT_MS=4500,MAX_AGE_MS=120000;
function isoMs(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return NaN;
 const n=Date.parse(value);return Number.isFinite(n)&&new Date(n).toISOString()===value?n:NaN;
}
function program(item,channel){
 if(!item||typeof item!=='object'||item.is_kids_safe!==false||typeof item.title!=='string'||!Object.hasOwn(channel.titles,item.title))throw Error('Unknown scheduled title');
 const [duration,poster]=channel.titles[item.title];
 if(channel.type==='video'&&(item.duration_seconds<600||item.width<1280||item.height<720||!Number.isInteger(item.width)||!Number.isInteger(item.height)))throw Error('Ineligible video program');
 if(item.duration_seconds!==duration/1000||item.poster_url!==(poster===null?null:ORIGIN+poster))throw Error('Invalid scheduled metadata');
 const start=isoMs(item.start_utc),end=isoMs(item.end_utc);
 if(!Number.isSafeInteger(start)||end-start!==duration)throw Error('Invalid scheduled interval');
 return {title:item.title,start,end,poster:poster||podcastPoster};
}
export function validateGuide(data){
 if(!data||data.schema_version!==1||data.mode!=='scheduled_on_demand'||data.kids_catalog!==false||!Number.isSafeInteger(data.server_epoch_ms)||data.server_epoch_ms!==isoMs(data.server_utc)||data.server_epoch_ms<Date.UTC(2000,0,1)||data.server_epoch_ms>=Date.UTC(2100,0,1)||!Array.isArray(data.channels)||data.channels.length!==ids.length)throw Error('Invalid guide response');
 const channels=ids.map(id=>{
  const matches=data.channels.filter(c=>c?.id===id),c=matches[0],d=definitions[id];
  if(matches.length!==1||c.slug!==d.slug||c.name!==d.name||c.media_type!==d.type||c.is_kids_safe!==false||c.watch_url!==ORIGIN+'/watch/live?channel='+id||!Array.isArray(c.up_next)||c.up_next.length!==4||(id==='space'&&c.silent!==true)||(id!=='space'&&c.silent===true))throw Error('Unknown channel');
  const list=[program(c.now_playing,d),...c.up_next.map(p=>program(p,d))];
  if(data.server_epoch_ms<list[0].start||data.server_epoch_ms>=list[0].end||list.some((p,i)=>i>0&&p.start!==list[i-1].end))throw Error('Inconsistent guide schedule');
  return {id,name:d.name,label:d.label,href:'/watch/live?channel='+id,programs:list};
 });
 return {epochMs:data.server_epoch_ms,channels};
}
export function channelAt(channel,epochMs){
 if(!Number.isFinite(epochMs))return null;
 const i=channel.programs.findIndex(p=>epochMs>=p.start&&epochMs<p.end);
 if(i<0||!channel.programs[i+1])return null;
 const current=channel.programs[i];return {current,next:channel.programs[i+1],progress:Math.max(0,Math.min(100,(epochMs-current.start)/(current.end-current.start)*100))};
}
function el(tag,className,text){
 const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;
}
const utc=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const localTime=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'});
export function mountLiveRow(root){
 if(!root||!['/','/watch','/universe/tv.html'].includes(window.location.pathname)||root.dataset.watchLiveMounted==='true')return null;
 root.dataset.watchLiveMounted='true';root.classList.add('watch-live-row');
 const frontdoor=document.body.classList.contains('streaming-frontdoor');
 const head=el('div','watch-live-head'),heading=el('h2','','On now'),link=el('a','watch-live-guide-link',document.body.classList.contains('streaming-home')?'Guide →':'Full TV guide →');
 link.href='/watch/live';head.append(heading,link);
 const explanation=el('p','watch-live-description','Six scheduled channels · On demand.');
 const status=el('p','watch-live-status','Loading the current program guide…');status.setAttribute('role','status');
 const rail=el('div','watch-live-rail');rail.hidden=true;
 // Known released channel destinations remain useful even if a slow or
 // unavailable endpoint prevents an accurate now-playing schedule. These
 // local tiles never show a live badge, current title, progress or time.
 const nav=el('div','watch-live-fallback');const fallback=el('a','watch-live-guide-link','Open the scheduled TV guide');fallback.href='/watch/live';
 const staticRail=el('div','watch-live-fallback-rail');staticRail.setAttribute('aria-label','Available channel guides');
 for(const id of ids){const c=definitions[id],a=el('a','watch-live-fallback-card');a.href='/watch/live?channel='+id;a.setAttribute('aria-label','Open '+c.name+' channel guide');const art=el('div','watch-live-art'),poster=el('img');poster.alt='';poster.loading='lazy';poster.decoding='async';poster.src=Object.values(c.titles)[0]?.[1]||podcastPoster;art.append(poster);a.append(art,el('span','watch-live-fallback-channel',c.name),el('span','watch-live-fallback-mode','Open channel guide ›'));staticRail.append(a)}
 nav.append(staticRail,fallback);root.append(head,explanation,status,rail,nav);
 let snapshot=null,anchor=null,visible=false,tickTimer=null,pollTimer=null,retryTimer=null,request=null,lastAttempt=-Infinity,stopped=false;
 const cards=new Map();
 function fallbackState(message){snapshot=null;anchor=null;rail.hidden=true;nav.hidden=false;status.textContent=message;cards.clear();rail.replaceChildren()}
 function makeCard(c){
  const card=el('article','watch-live-card'),a=el('a','watch-live-card-link');a.href=c.href;
  const art=el('div','watch-live-art'),poster=el('img','');poster.alt='';poster.loading='lazy';poster.decoding='async';
  const badge=el('span','watch-live-badge',frontdoor?'● ON NOW · UTC':'UTC SCHEDULED');art.append(poster,badge);
  const name=el('p','watch-live-channel',c.name),mode=el('p','watch-live-mode',c.label);
  const title=el('h3','watch-live-program'),bar=el('progress','watch-live-progress');bar.max=100;bar.value=0;
  bar.setAttribute('aria-label','Scheduled program progress');
  const next=el('p','watch-live-next');if(frontdoor){art.append(bar);a.append(art,name,title,mode,next)}else a.append(art,name,mode,title,bar,next);card.append(a);rail.append(card);
  return {poster,title,bar,next};
 }
 function timeNow(){return anchor?.epochMs+(performance.now()-anchor?.mono)}
 function draw(){
  if(!snapshot||!anchor)return;
  const mono=performance.now(),age=mono-anchor.received;
  if(age<0||age>MAX_AGE_MS){fallbackState('Current schedule could not be confirmed. Open the guide to retry.');return}
  const now=timeNow();
  const rows=snapshot.channels.map(c=>[c,channelAt(c,now)]);
  if(rows.some(([,p])=>!p)){fallbackState('Schedule update needed. Open the guide to retry.');return}
  for(const [c,p] of rows){
   let v=cards.get(c.id);if(!v){v=makeCard(c);cards.set(c.id,v)}
   if(v.poster.getAttribute('src')!==p.current.poster)v.poster.src=p.current.poster;
   if(v.title.textContent!==p.current.title)v.title.textContent=p.current.title;
   v.bar.value=p.progress;
   const nextText='Next: '+p.next.title+' · '+localTime.format(p.next.start);v.next.title=p.next.title+' · '+utc.format(p.next.start)+' UTC';v.title.title=p.current.title;
   if(v.next.textContent!==nextText)v.next.textContent=nextText;
  }
  rail.hidden=false;nav.hidden=true;
 }
 async function refresh(force=false){
  if(stopped||!visible||document.hidden||request||(performance.now()-lastAttempt<(force?MIN_REFRESH_MS:REFRESH_MS)))return;
  const start=performance.now();lastAttempt=start;let retry=false;
  const controller=new AbortController();request=controller;
  const timeout=setTimeout(()=>controller.abort(),MAX_RTT_MS);
  try{
   const response=await fetch('/api/watch/live/guide',{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal,headers:{Accept:'application/json'}});
   if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Guide unavailable');
   const length=Number(response.headers.get('content-length')||0);if(length>65536)throw Error('Guide too large');
   const reader=response.body?.getReader();if(!reader)throw Error('Empty guide');let size=0;const chunks=[];
   try {for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('Guide too large')}chunks.push(value)}}finally{reader.releaseLock()}
   const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength}
   const data=validateGuide(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
   const end=performance.now();if(request!==controller||controller.signal.aborted||!visible||document.hidden||stopped)return;
   if(end-start>MAX_RTT_MS)throw Error('Slow guide response');
   // Discovery progress is an estimate, not a player seek. A bounded 4.5s
   // response window tolerates real mobile requests while limiting midpoint
   // uncertainty to 2.25s; the actual channel player retains its own 2.5s gate.
   const candidate=data.epochMs+(end-start)/2,prior=anchor?timeNow():candidate;
   if(candidate<prior-MAX_RTT_MS)throw Error('Stale guide');
   snapshot=data;anchor={epochMs:Math.max(candidate,prior),mono:end,received:end};
   status.textContent='Schedule synchronized to UTC.';draw();
  }catch{
   if(request!==controller||!visible||document.hidden||stopped)return;
   // Do not show a fabricated schedule or stale LIVE badge after a failed refresh.
   fallbackState('Current schedule is unavailable. Channel guides remain available below; retrying the schedule.');retry=true;
  }finally{clearTimeout(timeout);if(request===controller)request=null;if(retry&&visible&&!document.hidden&&!stopped&&retryTimer===null){const delay=Math.max(1000,MIN_REFRESH_MS-(performance.now()-lastAttempt)+5);retryTimer=setTimeout(()=>{retryTimer=null;void refresh(true)},delay)}}
 }
 function suspend(){if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null}if(tickTimer!==null){clearInterval(tickTimer);tickTimer=null}if(pollTimer!==null){clearInterval(pollTimer);pollTimer=null}request?.abort();request=null}
 function activate(){if(stopped||!visible||document.hidden){suspend();return}if(tickTimer!==null)return;
  draw();const retryDelay=MIN_REFRESH_MS-(performance.now()-lastAttempt);
  if(retryDelay>0){retryTimer=setTimeout(()=>{retryTimer=null;void refresh(true)},retryDelay+5)}else void refresh(true);tickTimer=setInterval(draw,1000);pollTimer=setInterval(()=>void refresh(),REFRESH_MS);
 }
 function visibility(){if(document.hidden)suspend();else activate()}
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(visible)activate();else suspend()},{threshold:0}):null;
 if(observer)observer.observe(root);else{visible=true;activate()}
 document.addEventListener('visibilitychange',visibility);
 function stop(){stopped=true;suspend();observer?.disconnect();document.removeEventListener('visibilitychange',visibility)}
 window.addEventListener('pagehide',stop,{once:true});
 return {stop};
}
if(typeof document!=='undefined')mountLiveRow(document.getElementById('watch-app-live'));
