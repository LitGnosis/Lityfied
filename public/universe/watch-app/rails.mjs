// Reviewed first-party references only. Navigation does not preload films or external media.
// Existing Watch library and reviewed open-catalog manifest are source-of-truth references.
const base='/universe/studio-front/';
const item=(id,title,category,href,art,detail='',play=null,theme='violet')=>Object.freeze({id,title,category,href,art:art?base+art:null,detail,play,theme});
export const TITLES=Object.freeze([
 item('programming-episode-one','The Programming: Episode 01','Motion comic','/universe/watch-programming-episode-one.html','stream-programming.webp','3:44 · English captions','programming-episode-one','gold'),
 item('borrowed-door','The Borrowed Door','Animated short','/universe/watch-borrowed-door.html','stream-borrowed.webp','0:34 · EN / ES captions','borrowed-door','cyan'),
 item('vespera-seventh-window','Vespera and the Seventh Window','Animated short','/universe/watch-vespera-seventh-window.html','stream-vespera.webp','1:00 · EN / ES captions','vespera-seventh-window','violet'),
 item('cipher-9-pilot','The Gate With Two Clocks','Motion comic','https://www.youtube.com/watch?v=7vSjJN8Vozk','stream-cipher-9-pilot.webp','30:11 · Synthetic voices',null,'rust'),
 item('lantern-signal','Lantern Signal: The Night the Beacons Went Dark','Animated short','https://www.youtube.com/watch?v=SfLYuW_xACI','stream-lantern-signal.webp','',null,'gold'),
 item('normal','Who Taught You What Counts as Normal?','Full documentary','/universe/who-taught-you-what-counts-as-normal.html','stream-normal.webp','',null,'cyan'),
 item('cost-no-room-for-error','The Cost of Having No Room for Error','Full documentary','https://www.youtube.com/watch?v=UV26YrEGHKI','stream-cost-no-room-for-error.webp','14:55',null,'rust'),
 item('mirror','The Mirror That Changed Nothing','Visual essay','https://share.descript.com/view/ND4ACnigmyO','stream-mirror.webp','',null,'violet'),
 item('old-rule','The Old Rule You Never Agreed To','Visual essay','https://share.descript.com/view/O76QEeoEeNu','stream-old-rule.webp','',null,'gold'),
 item('thoughts','Stop Believing Every Thought','Visual essay','https://share.descript.com/view/NyIGFNDkh2g','stream-thoughts.webp','',null,'cyan'),
 item('after-dark-friday','I Said Friday. Not Every Friday.','After Dark short','https://www.dailymotion.com/video/xc50262','stream-after-dark-friday.webp','',null,'rust'),
 item('lore','Lit Gnosis Lore Exhibition','Lore exhibition','https://share.descript.com/view/L08VsA4yhMk','stream-lore.webp','',null,'violet')
]);
const nasa=(id,title,year,theme)=>Object.freeze({id,title,category:'NASA visualization',href:'/watch/open-catalog#catalog-'+id,art:'/universe/open-catalog/assets/'+id+'.jpg',detail:year+' · Silent video',play:null,theme,source:'NASA · Open catalog'});
export const NASA=Object.freeze([
 nasa('cosmic-cycles-sun','Cosmic Cycles 1: The Sun','2023','gold'),
 nasa('cosmic-cycles-earth-as-art','Cosmic Cycles 3: Earth as Art','2023','cyan'),
 nasa('cosmic-cycles-moon','Cosmic Cycles 4: The Moon','2023','violet'),
 nasa('cosmic-cycles-big-bang','Cosmic Cycles 7: Echoes of the Big Bang','2023','rust'),
 nasa('disappearing-ice','Disappearing Ice','2018','cyan')
]);
export const MOODS=Object.freeze({
 stories:{label:'Escape into a story',ids:['programming-episode-one','borrowed-door','vespera-seventh-window','cipher-9-pilot','lantern-signal']},
 reflect:{label:'Something thought-provoking',ids:['normal','cost-no-room-for-error','mirror','old-rule','thoughts']},
 short:{label:'A quick watch',ids:['borrowed-door','vespera-seventh-window']},
 science:{label:'Explore the cosmos',ids:NASA.map(t=>t.id)}
});
const byId=new Map([...TITLES,...NASA].map(t=>[t.id,t]));
export const moodTitles=mood=>(MOODS[mood]?.ids||MOODS.stories.ids).map(id=>byId.get(id));
const rows=[
 ['Original worlds','Released motion comics from our fictional worlds.',[TITLES[0],TITLES[3]]],
 ['Short dramas','Released animated short stories.',[TITLES[1],TITLES[2],TITLES[4]]],
 ['Spirituality & psychology','Nonclinical visual essays and reflective entertainment; includes the adult After Dark short and fictional lore.',TITLES.slice(7)],
 ['Documentaries','Full documentary listings from Lit Gnosis.',TITLES.slice(5,7)],
 ['Science & space','Reviewed NASA video-only visualizations. Open the separate catalog to play; no soundtrack.',NASA]
];
const el=(doc,tag,className,text)=>{const n=doc.createElement(tag);if(className)n.className=className;if(text)n.textContent=text;return n;};
function link(doc,href,label,cls){const a=el(doc,'a',cls,label);a.href=href;if(href.startsWith('https://')){a.referrerPolicy='no-referrer';}return a;}
function cover(doc,t){
 const art=el(doc,'div','wr-cover wr-'+t.theme);art.setAttribute('aria-hidden','true');
 art.append(el(doc,'span','wr-mast',t.source?'OPEN DISCOVERY':'LITYFIED WATCH'));
 const image=el(doc,'img','wr-art');image.src=t.art;image.alt='';image.loading='lazy';image.decoding='async';image.width=960;image.height=540;
 image.addEventListener('error',()=>{image.remove();art.classList.add('wr-fallback');},{once:true});art.append(image);
 art.append(el(doc,'span','wr-cover-title',t.title),el(doc,'span','wr-cover-type',t.source?'Reviewed catalog artwork':'Illustrated cover art'));return art;
}
function card(doc,t){
 const li=el(doc,'li','wr-card');
 // Actual title data is never read from query strings or external markup.
 // The link is always available even if native theater integration is unavailable.
 const a=link(doc,t.href,'','wr-poster-link');
 a.setAttribute('aria-label',(t.source?'Open catalog: ':'Watch ')+t.title);
 a.append(cover(doc,t));li.append(a,el(doc,'h4','wr-title',t.title),el(doc,'p','wr-meta',t.category+(t.detail?' · '+t.detail:'')));
 if(t.play){
  const p=el(doc,'button','wr-native','Play here');p.type='button';p.dataset.watchAppPlay=t.play;p.setAttribute('aria-label','Play here: '+t.title);li.append(p);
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
 if(!root||!['/watch','/universe/tv.html'].includes(root.ownerDocument.location?.pathname)||root.dataset.railsMounted==='true')return;
 const doc=root.ownerDocument;root.dataset.railsMounted='true';root.classList.add('wr-app');
 const intro=el(doc,'header','wr-intro');intro.append(el(doc,'p','wr-eyebrow','DISCOVER · ON DEMAND'),el(doc,'h2','wr-heading-title','Choose your next story.'),el(doc,'p','wr-note','Explore released titles and reviewed open catalog entries. Portraits are illustrated promotional cover designs, not footage. Recommendations follow your mood choice only; no viewing history is read.'));
 const mood=el(doc,'div','wr-moods');mood.setAttribute('role','group');mood.setAttribute('aria-label','Choose a viewing mood');
 const selected=shelf(doc,'Recommended for this mood','Editorial suggestions, not personalized rankings.',moodTitles('stories'));
 Object.entries(MOODS).forEach(([id,m])=>{const b=el(doc,'button','wr-chip',m.label);b.type='button';b.setAttribute('aria-pressed',String(id==='stories'));b.addEventListener('click',()=>{for(const control of mood.children)control.setAttribute('aria-pressed',String(control===b));selected.populate(moodTitles(id));});mood.append(b);});
 const promo=el(doc,'aside','wr-promo');promo.append(el(doc,'div','wr-promo-kicker','MORE WAYS TO WATCH'),el(doc,'h3',null,'A little time. A whole world.'),el(doc,'p',null,'Discover short-form originals or curate a watchlist for this visit.'),link(doc,'/watch/shorts','Explore Shorts','wr-promo-action'),link(doc,'#watchlist-app','Open watchlist','wr-promo-action'));
 const retro=el(doc,'section','wr-empty');retro.append(el(doc,'h3',null,'Retro cinema'),el(doc,'p',null,'No approved in-page retro film masters are listed for playback here. Reviewed historical film source listings are available in the separate open catalog.'),link(doc,'/watch/open-catalog','Explore official source listings','wr-promo-action'));
 const family=el(doc,'section','wr-family');family.append(el(doc,'p','wr-eyebrow','SEPARATE FAMILY WORLD'),el(doc,'h3',null,'Lil Lit · Glowville'),el(doc,'p',null,'Open the separately protected family stories and games. This is a gateway, not a mixed-age streaming shelf.'),link(doc,'/watch/kids','Open family experience','wr-promo-action'));
 const live=el(doc,'div');live.id='watch-app-live-anchor';
 root.append(intro,mood,selected.section,promo,...rows.slice(0,2).map(r=>shelf(doc,...r).section),live,...rows.slice(2).map(r=>shelf(doc,...r).section),retro,family);
}
if(typeof document!=='undefined')mountWatchRails(document.getElementById('watch-app-rails'));
