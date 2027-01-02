const original=/^https:\/\/litgnosis\.com\/podcast\/audio\/[A-Za-z0-9_-]+\.mp3(?:\?v=[A-Za-z0-9_-]{1,128})?$/;
export function isPublicEpisodeSource(value){return typeof value==='string'&&original.test(value)}
const $=id=>document.getElementById(id);
const text=(el,name)=>el.querySelector(name)?.textContent?.trim()||'';
const newEl=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value)el.textContent=value;return el};
const clean=(v,max)=>typeof v==='string'&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(v)?v.trim().slice(0,max):'';
export function parsePodcast(textBody,Parser=DOMParser){
 if(typeof textBody!=='string'||textBody.length>524288||/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(textBody))throw Error('Invalid feed');
 const doc=new Parser().parseFromString(textBody,'application/xml');
 if(doc.querySelector('parsererror')||text(doc,'channel > title')!=='L.I.T. Tactical Dispatch')throw Error('Unexpected podcast feed');
 const items=[];const known=new Set();
 for(const el of Array.from(doc.querySelectorAll('channel > item')).slice(0,120)){
  const source=el.querySelector('enclosure')?.getAttribute('url'),title=clean(text(el,'title'),240),description=clean(text(el,'description'),900),date=new Date(text(el,'pubDate'));
  const duration=Number(el.getElementsByTagNameNS('http://www.itunes.com/dtds/podcast-1.0.dtd','duration')[0]?.textContent||0);
  if(!title||!isPublicEpisodeSource(source)||!Number.isFinite(date.getTime())||known.has(source))continue;
  known.add(source);items.push({title,source,description,date:date.toISOString().slice(0,10),duration:Number.isSafeInteger(duration)&&duration>0&&duration<=86400?duration:0});
 }
 if(!items.length)throw Error('No valid episodes');
 return items;
}
const episodeCovers={"Lantern Signal: The Night the Beacons Went Dark":"/universe/assets/arcade-key-art/lantern-signal.webp","One Sentence You Can Stand Behind":"/universe/originals/covers/4MWStuaebcI.webp","Shadow Work for Beginners: What Did I Add to the Story?":"/universe/originals/covers/urGofRZrNFI.webp","The Permanent Favor | After Dark Mini":"/universe/originals/covers/ZUYwy_iMfik.webp","The Ten-Minute Friction Map":"/universe/originals/covers/HNzvUIp5aWE.webp","Stop Letting Yesterday Own Tomorrow — Lit Gnosis Trailer":"/universe/originals/covers/WvK-PpkDZEY.webp","Emotional Hostages vs. Inner Anchors":"/universe/originals/covers/jyD_4NxBcCw.webp","A Boundary You Can Keep":"/universe/originals/covers/FTvebgFl1DQ.webp","Why Familiarity Feels Like Safety (Even When It Hurts)":"/universe/originals/covers/BjB2DN0iU8Y.webp","Keep a Question Open":"/universe/originals/covers/-r1g18Do5KQ.webp","The Rule You Didn’t Choose":"/universe/originals/covers/3VIXH2_BUBs.webp","The Hidden Price of Resentment: When Your Past Controls Your Future":"/universe/originals/covers/2Tj8NvVvNfw.webp"};
export function episodeArtwork(title){return Object.hasOwn(episodeCovers,title)?episodeCovers[title]:'/universe/studio-front/podcast-cover.webp';}
function boot(){
 const list=$('episodes'),search=$('episode-search'),status=$('feed-status'),result=$('episode-results'),panel=$('audio-player'),audio=$('episode-audio'),title=$('now-title'),link=$('audio-direct'),audioStatus=$('audio-status');
 if(![list,search,status,result,panel,audio,title,link,audioStatus].every(Boolean))return;
 const matches=()=>{const q=search.value.normalize('NFKD').toLowerCase().trim();let count=0;for(const card of list.querySelectorAll('[data-episode]')){card.hidden=!card.textContent.normalize('NFKD').toLowerCase().includes(q);if(!card.hidden)count++}result.textContent=count+(count===1?' episode shown.':' episodes shown.')};
 search.addEventListener('input',matches);search.disabled=false;matches();
 list.addEventListener('click',ev=>{
  const a=ev.target.closest('a.episode-play'),card=a?.closest('[data-episode]');
  if(!card||ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey||!isPublicEpisodeSource(card.dataset.source))return;
  ev.preventDefault();const src=card.dataset.source;audio.pause();audio.src=src;title.textContent=card.querySelector('h3').textContent;link.href=src;panel.hidden=false;audioStatus.textContent='Loading the original Lit Gnosis episode…';panel.scrollIntoView({block:'nearest'});
  audio.play().catch(()=>{audioStatus.textContent='Press play to listen or open the original MP3.'});
 });
 audio.addEventListener('playing',()=>{audioStatus.textContent='Playing original public audio.'});
 audio.addEventListener('error',()=>{audioStatus.textContent='Playback could not load. Open the original MP3 or try the official RSS link.'});
 async function refresh(){
  try{
   const r=await fetch('/feed/podcast',{signal:AbortSignal.timeout(8500)});if(!r.ok)throw Error('Unavailable');const data=parsePodcast(await r.text());
   const cards=data.map(x=>{
    const card=newEl('article','episode');card.dataset.episode='';card.dataset.source=x.source;const info=newEl('div'),duration=x.duration?' · '+Math.floor(x.duration/60)+':'+String(x.duration%60).padStart(2,'0'):'';
    info.append(newEl('p','episode-meta',x.date+duration),newEl('h3','',x.title),newEl('p','',x.description));
    const a=newEl('a','episode-play','Play episode');a.href=x.source;const art=newEl("img","episode-cover");art.src=episodeArtwork(x.title);art.alt="";art.loading="lazy";art.decoding="async";card.append(art,info,a);return card;
   });
   list.replaceChildren(...cards);status.textContent=(r.headers.get('X-Lityfied-Feed')==='cached'?'Cached official feed':'Official feed refreshed')+' · '+data.length+(data.length===1?' episode':' episodes');matches();
  }catch{status.textContent='Published feed snapshot · '+list.querySelectorAll('[data-episode]').length+' episodes · live refresh temporarily unavailable.';}
 }
 refresh();
}
if(typeof document!=='undefined')boot();
