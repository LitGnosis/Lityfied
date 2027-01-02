// Reviewed first-party references only. Navigation does not preload films or external media.
// Existing Watch library and reviewed open-catalog manifest are source-of-truth references.
import {VIDEO,durationLabel} from './longform-catalog.mjs';
import {ORIGINALS,originalHref,originalCover} from './originals-catalog.mjs';
export const NASA=Object.freeze(VIDEO.map((t,i)=>Object.freeze({id:t.id,title:t.title,category:'NASA Space Visuals',href:t.href,art:t.poster,detail:durationLabel(t.duration)+' · 1080p · Classical piano soundtrack',play:t.id,theme:['gold','violet','rust'][i],source:'NASA · Open catalog'})));
export const TITLES=NASA;
export const MOODS=Object.freeze({
 science:{label:'Explore the cosmos',ids:NASA.map(t=>t.id)},
 sun:{label:'Our nearest star',ids:['cosmic-cycles-sun']},
 moon:{label:'The Moon',ids:['cosmic-cycles-moon']},
 deep:{label:'Deep time',ids:['cosmic-cycles-big-bang']}
});
const byId=new Map(NASA.map(t=>[t.id,t]));
export const moodTitles=mood=>(MOODS[mood]?.ids||MOODS.science.ids).map(id=>byId.get(id));
const rows=[['Space Visuals collection','NASA visualizations, not films or narrated shows. 10+ minutes · 1080p · Classical piano soundtrack.',NASA]];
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
  const p=el(doc,'button','wr-native','View visuals');p.type='button';p.dataset.watchAppPlay=t.play;p.setAttribute('aria-label','View visuals with music: '+t.title);li.append(p);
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
 const intro=el(doc,'header','wr-intro');intro.append(el(doc,'p','wr-eyebrow','DISCOVER · ON DEMAND'),el(doc,'h2','wr-heading-title','Explore the cosmos.'),el(doc,'p','wr-note','Explore reviewed scientific visualizations, separately from films and narrated shows. NASA source files are originally silent; separate, credited public-domain piano music plays by default. Topic selections do not use viewing history.'));
 const mood=el(doc,'div','wr-moods');mood.setAttribute('role','group');mood.setAttribute('aria-label','Choose a viewing mood');
 const selected=shelf(doc,'Space Visuals','NASA scientific visualizations · Classical piano soundtrack.',moodTitles('science'));selected.section.id='space-visuals';
 Object.entries(MOODS).forEach(([id,m])=>{const b=el(doc,'button','wr-chip',m.label);b.type='button';b.setAttribute('aria-pressed',String(id==='science'));b.addEventListener('click',()=>{for(const control of mood.children)control.setAttribute('aria-pressed',String(control===b));selected.populate(moodTitles(id));});mood.append(b);});
 const promo=el(doc,'aside','wr-promo');promo.append(el(doc,'div','wr-promo-kicker','MORE WAYS TO WATCH'),el(doc,'h3',null,'Explore more from the studio.'),el(doc,'p',null,'Curate a watchlist or see separately labeled studio and podcast resources.'),link(doc,'/listen','Listen to podcasts','wr-promo-action'),link(doc,'#watchlist-app','Open watchlist','wr-promo-action'));
 const family=el(doc,'section','wr-family');family.append(el(doc,'p','wr-eyebrow','SEPARATE FAMILY WORLD'),el(doc,'h3',null,'Lil Lit · Glowville'),el(doc,'p',null,'Discover family stories and games in the separate Lil Lit experience.'),link(doc,'/watch/kids','Open family experience','wr-promo-action'));
 const live=el(doc,'div');live.id='watch-app-live-anchor';
 if(doc.body.classList.contains('streaming-frontdoor')||doc.body.classList.contains('streaming-home')&&doc.getElementById('watch-app-shell')){
  // First screen is entertainment-first; editorial filters and disclosures remain available lower down.
  promo.classList.add('wr-frontdoor-promo');
  promo.querySelector('h3').textContent='Watch. Play. Create.';
  promo.querySelector('p').textContent='Explore real browser games, podcasts and our local creator tools.';
  promo.append(link(doc,'/arcade','Play games','wr-promo-action'),link(doc,'/creator-lab','Create in the lab','wr-promo-action'));
  // The owner's narrated commercial is the sole central ad; the examples are linked separately.
  const production=el(doc,'section','wr-production-promo');production.id='faceless-video';production.setAttribute('aria-labelledby','faceless-video-title');
  const productionCopy=el(doc,'div','wr-production-copy');
  const productionTitle=el(doc,'h3','','Faceless videos. Made for you.');productionTitle.id='faceless-video-title';
  productionCopy.append(el(doc,'small','wr-production-kicker','LITYFIED STUDIO · WORLDWIDE CREATIVE SERVICES'),productionTitle,el(doc,'p','','YouTube, classes & social media. Original scripts, narration, illustration and light motion. Quotes & partnerships.'),link(doc,"mailto:contact@lityfied.com?subject=Lityfied%20quote%20or%20partnership%20inquiry&body=Hello%20Lityfied%20Studio%2C%0A%0AInquiry%20type%20(quote%20or%20partnership)%3A%0AMy%20idea%20or%20project%3A%0AChannel%20or%20platform%3A%0ATarget%20audience%3A%0ADesired%20length%20and%20deadline%3A%0ABudget%20or%20partnership%20proposal%3A%0A",'contact@lityfied.com','wr-production-contact'),link(doc,'/commercial-studio.html#faceless-examples','See other videos','wr-production-details'));
  if(doc.body.classList.contains('streaming-frontdoor')){
   const media=el(doc,'div','wr-production-player');
   const ad=el(doc,'video','wr-production-ad');ad.id='faceless-home-ad';ad.setAttribute('aria-label','Lityfied 51-second narrated faceless video production commercial');
   ad.controls=true;ad.playsInline=true;ad.defaultMuted=true;ad.muted=true;ad.preload='none';
   ad.poster='/universe/assets/faceless/promo-poster.webp';ad.src='/universe/assets/faceless/promo.mp4';
   const captions=el(doc,'track');captions.kind='captions';captions.srclang='en';captions.label='English';captions.src='/universe/assets/faceless/promo-en.vtt';ad.append(captions);
   const sound=el(doc,'button','wr-production-sound','Sound on');sound.type='button';sound.setAttribute('aria-label','Turn commercial sound on');sound.setAttribute('aria-pressed','false');
   function syncSound(){sound.textContent=ad.muted?'Sound on':'Mute';sound.setAttribute('aria-label',ad.muted?'Turn commercial sound on':'Mute commercial sound');sound.setAttribute('aria-pressed',String(!ad.muted));}
   sound.addEventListener('click',()=>{ad.muted=!ad.muted;syncSound();if(!ad.muted&&ad.paused){ad.play().catch(()=>{});}});
   ad.addEventListener('volumechange',syncSound);media.append(ad,sound);production.append(productionCopy,media);
   // Autoplay is deliberately limited to this first-party ad, muted and only
   // while visible. No autoplay for reduced-motion/data-saver users; native
   // controls work for everyone. After leaving view or manually pausing, do
   // not restart it unexpectedly. Audio is available by explicit gesture.
   const w=doc.defaultView;let began=false,inView=false;
   const stopAd=()=>{if(!ad.paused)ad.pause();};
   if(w&&typeof w.IntersectionObserver==='function'){
    const observer=new w.IntersectionObserver(entries=>{for(const entry of entries){
     inView=entry.isIntersecting&&entry.intersectionRatio>=.35;
     if(!inView){stopAd();continue;}
     if(began||doc.visibilityState!=='visible'||w.matchMedia('(prefers-reduced-motion: reduce)').matches||w.navigator.connection?.saveData)continue;
     began=true;ad.muted=true;ad.play().then(()=>{if(!inView||doc.hidden)stopAd();}).catch(()=>{});
    }},{threshold:[0,.35]});
    observer.observe(ad);
    ad.addEventListener('play',()=>{began=true;});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stopAd();});
   }
  }else{
   // Internal Watch route preserves its explicit-play-only media policy.
   // The homepage alone is the owner's autoplay placement.
   const preview=link(doc,'/commercial-studio.html#faceless-ad','','wr-production-player wr-production-poster');
   preview.setAttribute('aria-label','Watch the Lityfied studio ad (51 seconds)');
   const poster=el(doc,'img','wr-production-poster-art');poster.src='/universe/assets/faceless/promo-poster.webp';poster.alt='Watch Lityfied’s 51-second commercial';poster.width=1280;poster.height=720;poster.loading='lazy';poster.decoding='async';
   preview.append(poster,el(doc,'span','wr-production-poster-play','Watch ad · 51s'));production.append(productionCopy,preview);
  }
  const games=el(doc,'section','wr-games');games.setAttribute('aria-labelledby','watch-games-title');
  const gamesHead=el(doc,'div','wr-games-heading'),gamesTitle=el(doc,'h3','wr-row-title','Play Games');gamesTitle.id='watch-games-title';gamesHead.append(gamesTitle,link(doc,'/arcade','Browse all ›','wr-games-all'));
  const gameRail=el(doc,'ul','wr-games-rail');gameRail.setAttribute('aria-label','Instant-play games');
  for(const [title,slug,art] of [
   ['Fog Drift: Sector 9','/arcade/play/fog-drift','fog-drift-capture.webp'],
   ['Sovereign Aura','/arcade/play/sovereign-aura','sovereign-aura-capture.webp'],
   ['Tower of Illusions','/arcade/play/tower-of-illusions','tower-of-illusions-capture.webp'],
   ['Boundary Blitz: Tactical Duel','/arcade/play/boundary-blitz','boundary-blitz-capture.webp'],
   ['Signal Runner','/universe/signal-runner.html','signal-runner-capture.webp']
  ]){const li=el(doc,'li','wr-game-card'),a=link(doc,slug,'','wr-game-link'),image=el(doc,'img','wr-game-image');a.setAttribute('aria-label','Play '+title);image.src='/universe/assets/arcade-key-art/'+art;image.alt='';image.loading='lazy';image.decoding='async';a.append(image,el(doc,'span','wr-game-title',title));li.append(a);gameRail.append(li);}
  games.append(gamesHead,gameRail);
  // Original-source licensed educational interviews; not movies or studio originals.
  const mindset=el(doc,'section','wr-mindset');mindset.id='mindset-soul';mindset.setAttribute('aria-labelledby','watch-mindset-title');
  const mindsetHead=el(doc,'div','wr-games-heading'),mindsetTitle=el(doc,'h3','wr-row-title','Mindset & Soul');mindsetTitle.id='watch-mindset-title';mindsetHead.append(mindsetTitle,link(doc,'/watch/mindset','Browse ›','wr-games-all'));
  const mindsetRail=el(doc,'ul','wr-mindset-rail');mindsetRail.setAttribute('aria-label','Licensed educational interviews');
  for(const [title,id] of [['Donald Hoffman on what reality is','donald-hoffman'],['John List on changing the rules of economy','john-list'],['Pascale Fung on building robots with empathy','pascale-fung']]){
   const li=el(doc,'li','wr-mindset-card'),a=link(doc,'/watch/mindset#'+id,'','wr-mindset-link'),art=el(doc,'img','wr-mindset-art');a.setAttribute('aria-label','Watch '+title+' · VPRO educational interview');art.src='/universe/mindset/assets/'+id+'.svg';art.alt='';art.loading='lazy';art.decoding='async';a.append(art);li.append(a);mindsetRail.append(li);
  }
  mindset.append(mindsetHead,mindsetRail);
  const bodySection=el(doc,'section','wr-mindset');bodySection.id='physiology-body';bodySection.setAttribute('aria-labelledby','watch-physiology-title');
  const bodyHead=el(doc,'div','wr-games-heading'),bodyTitle=el(doc,'h3','wr-row-title','Physiology & Body');bodyTitle.id='watch-physiology-title';bodyHead.append(bodyTitle,link(doc,'/watch/mindset#physiology-body','Browse ›','wr-games-all'));
  const bodyRail=el(doc,'ul','wr-mindset-rail');bodyRail.setAttribute('aria-label','Licensed physiology interviews');
  const bodyCard=el(doc,'li','wr-physiology-card'),bodyLink=link(doc,'/watch/mindset#hans-clevers','','wr-mindset-link'),bodyArt=el(doc,'img','wr-mindset-art');bodyLink.setAttribute('aria-label','Watch Hans Clevers on organoids · Dutch audio and English subtitles · VPRO educational interview');bodyArt.src='/universe/mindset/assets/hans-clevers.svg';bodyArt.alt='';bodyArt.loading='lazy';bodyArt.decoding='async';bodyLink.append(bodyArt);bodyCard.append(bodyLink);bodyRail.append(bodyCard);bodySection.append(bodyHead,bodyRail);
  const science=el(doc,'section','wr-mindset');science.id='science-intelligence';science.setAttribute('aria-labelledby','watch-science-title');
  const scienceHead=el(doc,'div','wr-games-heading'),scienceTitle=el(doc,'h3','wr-row-title','Science & Intelligence');scienceTitle.id='watch-science-title';scienceHead.append(scienceTitle,link(doc,'/watch/mindset#science-intelligence','Browse ›','wr-games-all'));
  const scienceRail=el(doc,'ul','wr-mindset-rail');scienceRail.setAttribute('aria-label','Licensed neuroscience and intelligence interviews');
  for(const [title,id] of [['Neuroscientist Miguel Nicolelis on connecting brains and machines','miguel-nicolelis'],['Yoshua Bengio on intelligent machines','yoshua-bengio']]){const li=el(doc,'li','wr-science-card'),a=link(doc,'/watch/mindset#'+id,'','wr-mindset-link'),image=el(doc,'img','wr-mindset-art');a.setAttribute('aria-label','Watch '+title+' · VPRO educational interview');image.src='/universe/mindset/assets/'+id+'.svg';image.alt='';image.loading='lazy';image.decoding='async';a.append(image);li.append(a);scienceRail.append(li);}
  science.append(scienceHead,scienceRail);
  const discover=el(doc,'section','wr-destinations');discover.append(el(doc,'h3','wr-row-title','Listen'));
  const tiles=el(doc,'ul','wr-destination-rail');
  for(const [title,sub,href,art] of [
    ['L.I.T. Tactical Dispatch','Podcast · audio','/listen','/universe/studio-front/podcast-cover.webp']
  ]){const li=el(doc,'li','wr-destination-card'),a=link(doc,href,'','wr-destination-link'),image=el(doc,'img','wr-destination-image');
   image.src=art;image.alt='';image.loading='lazy';image.decoding='async';
   a.append(image,el(doc,'span','wr-destination-title',title),el(doc,'span','wr-destination-sub',sub));li.append(a);tiles.append(li);
  }
  discover.append(tiles);
  selected.section.querySelector('.wr-row-title').textContent='Space Visuals';
  selected.section.querySelector('.wr-row-subtitle').textContent='NASA · 1080p · Classical piano soundtrack';
  const explore=el(doc,'details','wr-discovery-details');explore.append(el(doc,'summary',null,'Browse topics'),intro,mood,link(doc,'/watch/open-catalog','Explore official source listings','wr-promo-action'));
  const footer=el(doc,'footer','wr-home-footer');
  for(const [title,items] of [['Company',[['Studio','/studio-home'],['Partners','/partners'],['Support','/support']]],['Legal',[['Privacy','/policies#privacy'],['Terms','/policies#terms']]]]){
   const group=el(doc,'div','wr-footer-group');group.append(el(doc,'h3','',title));
   for(const [name,path] of items)group.append(link(doc,path,name,'wr-footer-link'));footer.append(group);
  }
  const pd=el(doc,'section','wr-mindset');pd.id='open-science-cinema';pd.setAttribute('aria-labelledby','watch-pd-title');
  const pdHead=el(doc,'div','wr-games-heading'),pdTitle=el(doc,'h3','wr-row-title','Open Science Cinema');pdTitle.id='watch-pd-title';pdHead.append(pdTitle,link(doc,'/watch/public-domain','Browse ›','wr-games-all'));
  const pdRail=el(doc,'ul','wr-mindset-rail');pdRail.setAttribute('aria-label','Public-domain educational screenings');
  for(const [title,id] of [['Venus: Forgotten Sister Planet or Our Next Frontier?','venus'],['Heliophysics Overview','heliophysics']]){
   const li=el(doc,'li','wr-pd-card'),a=link(doc,'/watch/public-domain#'+id,'','wr-mindset-link'),art=el(doc,'img','wr-mindset-art');a.setAttribute('aria-label','Watch '+title);art.src='/universe/public-domain/assets/'+id+'.jpg';art.alt='';art.loading='lazy';art.decoding='async';a.append(art);li.append(a,el(doc,'span','wr-pd-title',title));pdRail.append(li);
  }
  pd.append(pdHead,pdRail);
  const wisdom=el(doc,'section','wr-mindset wr-wisdom');wisdom.id='wisdom-cinema';wisdom.setAttribute('aria-labelledby','watch-wisdom-title');
  const wHead=el(doc,'div','wr-games-heading'),wTitle=el(doc,'h3','wr-row-title','Wisdom Cinema');wTitle.id='watch-wisdom-title';wHead.append(wTitle,link(doc,'/watch/wisdom','Browse ›','wr-games-all'));
  const wRail=el(doc,'ul','wr-mindset-rail');wRail.setAttribute('aria-label','Narrated spiritual philosophy screenings');
  for(const [id,title,duration] of [['james-allen','James Allen: As a Man Thinketh','10:37'],['helena-blavatsky','Helena P. Blavatsky: The Key to Theosophy','10:28']]){
   const wCard=el(doc,'li','wr-wisdom-card'),wLink=link(doc,'/watch/wisdom#'+id,'','wr-mindset-link'),wArt=el(doc,'img','wr-wisdom-art');wLink.setAttribute('aria-label','Watch '+title);wArt.src='/universe/wisdom/assets/'+id+'-square.jpg';wArt.alt='';wArt.loading='lazy';wArt.decoding='async';wArt.width=840;wArt.height=840;wLink.append(wArt);wCard.append(wLink,el(doc,'span','wr-pd-title',title),el(doc,'span','wr-wisdom-meta',duration+' · Narrated study'));wRail.append(wCard);
  }wisdom.append(wHead,wRail);

  // Preserve the existing commercial-preview and first-screen ordering.
  const experiences=el(doc,'nav','wah-experiences');experiences.setAttribute('aria-label','Choose your experience');
  for(const [kind,detail,href,art] of [['Watch','Streaming library','#watch-app-rails','/universe/originals/covers/PiAIbvUwSxo.webp'],['Play','Browser games','/play','/universe/assets/arcade-key-art/fog-drift-capture.webp'],['Create','Creator Lab','/creator-lab/landing.html','/universe/assets/faceless/promo-poster.webp'],['Learn','Wisdom cinema','/watch/wisdom','/universe/wisdom/assets/james-allen-square.jpg']]){
   const a=link(doc,href,'','wah-experience'),image=el(doc,'img','wah-experience-art'),info=el(doc,'span','wah-experience-copy');image.src=art;image.alt='';image.width=160;image.height=90;image.loading='lazy';image.decoding='async';info.append(el(doc,'strong','',kind),el(doc,'span','',detail));a.append(image,info);experiences.append(a);
  }
  const originalShelf=el(doc,'section','wr-mindset');originalShelf.id='shelf-originals';originalShelf.setAttribute('aria-labelledby','lit-gnosis-originals-title');
  const oh=el(doc,'div','wr-games-heading'),ot=el(doc,'h3','wr-row-title','Lit Gnosis Originals');ot.id='lit-gnosis-originals-title';oh.append(ot,link(doc,'/watch/originals','Browse all '+ORIGINALS.length+' ›','wr-games-all'));
  const orail=el(doc,'ul','wr-original-rail');orail.setAttribute('aria-label','Newest Lit Gnosis Originals');
  for(const v of [ORIGINALS.find(o=>o.format==='video'),...ORIGINALS.filter(o=>o.format==='short').slice(0,3)]){const li=el(doc,'li','wr-original-card'),a=link(doc,originalHref(v),'','wr-original-tile');a.setAttribute('aria-label','Watch '+v.title);const art=el(doc,'img','wr-original-art');art.src=originalCover(v);art.alt='';art.width=480;art.height=270;art.loading='lazy';art.decoding='async';const figure=el(doc,'div','wr-original-figure');figure.append(art,el(doc,'span','wr-original-time',v.duration));const info=el(doc,'div','wr-original-info');info.append(el(doc,'span','wr-original-meta',v.format==='short'?'LIT GNOSIS · SHORT':'LIT GNOSIS · ORIGINAL'),el(doc,'span','wr-original-title',v.title));a.append(figure,info);li.append(a);orail.append(li);}
  originalShelf.append(oh,orail);
  const community=el(doc,'section','wr-promo');community.setAttribute('aria-label','Lityfied creator and business pathways');
  community.append(el(doc,'div','wr-promo-kicker','INDEPENDENT CREATOR EXCHANGE'),el(doc,'h3',null,'Bring your story to Lityfied.'),el(doc,'p',null,'Original creators, sponsors and production partners: explore a rights-cleared collaboration. Each project is reviewed individually.'),link(doc,'/watch/independent','Introduce a project','wr-promo-action'),link(doc,'/watch/advertise','Sponsor a proposal','wr-promo-action'),link(doc,'/invest','Corporate development','wr-promo-action'));
  root.append(production,selected.section,...(doc.body.classList.contains('streaming-frontdoor')?[experiences]:[]),originalShelf,live,wisdom,pd,mindset,bodySection,science,games,discover,community,explore,family,footer);
 }else root.append(intro,mood,selected.section,live,...rows.map(r=>shelf(doc,...r).section),promo,family);
}
if(typeof document!=='undefined')mountWatchRails(document.getElementById('watch-app-rails'));
