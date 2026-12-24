// Reviewed first-party references only. Navigation does not preload films or external media.
// Existing Watch library and reviewed open-catalog manifest are source-of-truth references.
import {VIDEO,durationLabel} from './longform-catalog.mjs';
export const NASA=Object.freeze(VIDEO.map((t,i)=>Object.freeze({id:t.id,title:t.title,category:'NASA Space Visuals',href:t.href,art:t.poster,detail:durationLabel(t.duration)+' · 1080p · Optional classical music',play:t.id,theme:['gold','violet','rust'][i],source:'NASA · Open catalog'})));
export const TITLES=NASA;
export const MOODS=Object.freeze({
 science:{label:'Explore the cosmos',ids:NASA.map(t=>t.id)},
 sun:{label:'Our nearest star',ids:['cosmic-cycles-sun']},
 moon:{label:'The Moon',ids:['cosmic-cycles-moon']},
 deep:{label:'Deep time',ids:['cosmic-cycles-big-bang']}
});
const byId=new Map(NASA.map(t=>[t.id,t]));
export const moodTitles=mood=>(MOODS[mood]?.ids||MOODS.science.ids).map(id=>byId.get(id));
const rows=[['Space Visuals collection','NASA visualizations, not films or narrated shows. 10+ minutes · 1080p · Optional classical soundtrack.',NASA]];
const el=(doc,tag,className,text)=>{const n=doc.createElement(tag);if(className)n.className=className;if(text)n.textContent=text;return n;};
function link(doc,href,label,cls){const a=el(doc,'a',cls,label);a.href=href;if(href.startsWith('https://')){a.referrerPolicy='no-referrer';}return a;}
function cover(doc,t){
 const art=el(doc,'div','wr-cover wr-'+t.theme);art.setAttribute('aria-hidden','true');
 art.append(el(doc,'span','wr-mast',t.source?'SPACE VISUALS':'LITYFIED WATCH'));
 const image=el(doc,'img','wr-art');image.src=t.art;image.alt='';image.loading='lazy';image.decoding='async';image.width=960;image.height=540;
 image.addEventListener('error',()=>{image.remove();art.classList.add('wr-fallback');},{once:true});art.append(image);
 art.append(el(doc,'span','wr-cover-title',t.title),el(doc,'span','wr-cover-type',t.source?'NASA · source artwork':'Illustrated cover art'));return art;
}
function card(doc,t){
 const li=el(doc,'li','wr-card');
 // Actual title data is never read from query strings or external markup.
 // The link is always available even if native theater integration is unavailable.
 const a=link(doc,t.href,'','wr-poster-link');
 a.setAttribute('aria-label',(t.source?'Open catalog: ':'Watch ')+t.title);
 if(t.play&&doc.getElementById('watch-app-shell'))a.dataset.watchAppPlay=t.play;
 a.append(cover(doc,t));li.append(a,el(doc,'h4','wr-title',t.title),el(doc,'p','wr-meta',t.category+(t.detail?' · '+t.detail:'')));
 if(t.play){
  const p=el(doc,'button','wr-native','View visuals');p.type='button';p.dataset.watchAppPlay=t.play;p.setAttribute('aria-label','View visuals with optional music: '+t.title);li.append(p);
 }else{
  const external=t.href.startsWith('https://');
  li.append(link(doc,t.href,t.source?'Open NASA catalog':external?'Original listing ↗':'Open documentary','wr-native'));
 }
 return li;
}
function shelf(doc,title,subtitle,titles){
 const section=el(doc,'section','wr-shelf'),header=el(doc,'div','wr-heading'),copy=el(doc,'div');
 const h=el(doc,'h3','wr-row-title',title);copy.append(h,el(doc,'p','wr-row-subtitle',subtitle));header.append(copy);
 const buttons=el(doc,'div','wr-controls'),back=el(doc,'button','wr-arrow','‹'),next=el(doc,'button','wr-arrow','›');
 back.type=next.type='button';back.setAttribute('aria-label','Scroll '+title+' left');next.setAttribute('aria-label','Scroll '+title+' right');buttons.append(back,next);header.append(buttons);
 const rail=el(doc,'ul','wr-rail');rail.tabIndex=0;rail.setAttribute('aria-label',title+' titles');
 function populate(items){rail.replaceChildren(...items.map(t=>card(doc,t)));rail.scrollLeft=0;requestAnimationFrame(sync);}
 function sync(){const end=rail.scrollWidth-rail.clientWidth;buttons.hidden=end<=2;back.disabled=rail.scrollLeft<2;next.disabled=rail.scrollLeft>=end-2;}
 const move=direction=>rail.scrollBy({left:direction*Math.max(130,rail.clientWidth*.77),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 back.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
 rail.addEventListener('scroll',sync,{passive:true});rail.addEventListener('keydown',e=>{if(e.target!==rail)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}});
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(sync):null;observer?.observe(rail);
 section.append(header,rail);populate(titles);
 return {section,populate};
}
export function mountWatchRails(root){
 if(!root||!['/','/watch','/universe/tv.html'].includes(root.ownerDocument.location?.pathname)||root.dataset.railsMounted==='true')return;
 const doc=root.ownerDocument;root.dataset.railsMounted='true';root.classList.add('wr-app');
 const intro=el(doc,'header','wr-intro');intro.append(el(doc,'p','wr-eyebrow','DISCOVER · ON DEMAND'),el(doc,'h2','wr-heading-title','Explore the cosmos.'),el(doc,'p','wr-note','Explore reviewed scientific visualizations, separately from films and narrated shows. NASA source files are originally silent; separate, credited public-domain piano music is optional. Topic selections do not use viewing history.'));
 const mood=el(doc,'div','wr-moods');mood.setAttribute('role','group');mood.setAttribute('aria-label','Choose a viewing mood');
 const selected=shelf(doc,'Space Visuals','NASA scientific visualizations · Optional classical music.',moodTitles('science'));selected.section.id='space-visuals';
 Object.entries(MOODS).forEach(([id,m])=>{const b=el(doc,'button','wr-chip',m.label);b.type='button';b.setAttribute('aria-pressed',String(id==='science'));b.addEventListener('click',()=>{for(const control of mood.children)control.setAttribute('aria-pressed',String(control===b));selected.populate(moodTitles(id));});mood.append(b);});
 const promo=el(doc,'aside','wr-promo');promo.append(el(doc,'div','wr-promo-kicker','MORE WAYS TO WATCH'),el(doc,'h3',null,'Explore more from the studio.'),el(doc,'p',null,'Curate a watchlist or see separately labeled studio and podcast resources.'),link(doc,'/listen','Listen to podcasts','wr-promo-action'),link(doc,'#watchlist-app','Open watchlist','wr-promo-action'));
 const retro=el(doc,'section','wr-empty');retro.append(el(doc,'h3',null,'Retro cinema'),el(doc,'p',null,'No approved in-page retro film masters are listed for playback here. Reviewed historical film source listings are available in the separate open catalog.'),link(doc,'/watch/open-catalog','Explore official source listings','wr-promo-action'));
 const family=el(doc,'section','wr-family');family.append(el(doc,'p','wr-eyebrow','SEPARATE FAMILY WORLD'),el(doc,'h3',null,'Lil Lit · Glowville'),el(doc,'p',null,'Open the separately protected family stories and games. This is a gateway, not a mixed-age streaming shelf.'),link(doc,'/watch/kids','Open family experience','wr-promo-action'));
 const live=el(doc,'div');live.id='watch-app-live-anchor';
 const unavailable=el(doc,'section','wr-empty');unavailable.append(el(doc,'h3',null,'Original films, short dramas & documentaries'),el(doc,'p',null,'No first-party full-length HD viewing masters are currently approved. Earlier clips are withheld from the streaming catalog.'));
 if(doc.body.classList.contains('streaming-frontdoor')||doc.body.classList.contains('streaming-home')&&doc.getElementById('watch-app-shell')){
  // First screen is entertainment-first; editorial filters and disclosures remain available lower down.
  promo.classList.add('wr-frontdoor-promo');
  promo.querySelector('h3').textContent='Watch. Play. Create.';
  promo.querySelector('p').textContent='Explore real browser games, podcasts and our local creator tools.';
  promo.append(link(doc,'/arcade','Play games','wr-promo-action'),link(doc,'/creator-lab','Create in the lab','wr-promo-action'));
  // Build real destination tiles; no additional titles or channels are implied.
  const discover=el(doc,'section','wr-destinations');discover.append(el(doc,'h3','wr-row-title','More to explore'));
  const tiles=el(doc,'ul','wr-destination-rail');
  for(const [title,sub,href,art] of [
    ['Universe Arcade','Playable browser games','/arcade','/universe/assets/arcade-key-art/boundary-blitz-original.webp'],
    ['L.I.T. Tactical Dispatch','Podcast · audio','/listen','/universe/studio-front/podcast-cover.webp'],
    ['Creator Lab','Local creation & editing','/creator-lab','/universe/studio-front/hero-studio.webp']
  ]){const li=el(doc,'li','wr-destination-card'),a=link(doc,href,'','wr-destination-link'),image=el(doc,'img','wr-destination-image');
   image.src=art;image.alt='';image.loading='lazy';image.decoding='async';
   a.append(image,el(doc,'span','wr-destination-title',title),el(doc,'span','wr-destination-sub',sub));li.append(a);tiles.append(li);
  }
  discover.append(tiles);
  selected.section.querySelector('.wr-row-title').textContent='Space Visuals';
  selected.section.querySelector('.wr-row-subtitle').textContent='NASA · 1080p · Optional public-domain music. Not films or narrated shows.';
  const explore=el(doc,'details','wr-discovery-details');explore.append(el(doc,'summary',null,'Browse topics & catalog information'),intro,mood,retro,unavailable);
  const partner=el(doc,'aside','wr-business');partner.append(el(doc,'div','wr-promo-kicker','WORK WITH LITYFIED'),el(doc,'h3',null,'Original worlds. Real creative services.'),el(doc,'p',null,'Meet the independent studio behind the platform. Explore commercial production, licensing and strategic partnership inquiries.'),link(doc,'/commercial-studio.html','Hire our studio','wr-promo-action'),link(doc,'/partners','Partner with us','wr-promo-action'),link(doc,'/studio-home','Studio overview','wr-promo-action'));
  root.append(selected.section,live,discover,partner,promo,explore,family);
 }else root.append(intro,mood,selected.section,unavailable,live,...rows.map(r=>shelf(doc,...r).section),retro,promo,family);
}
if(typeof document!=='undefined')mountWatchRails(document.getElementById('watch-app-rails'));
