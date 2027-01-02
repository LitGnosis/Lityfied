/* Adult-only Watch navigation. No account data, tracking or cookies on this page. */
import {WATCH_DISCOVERY, DISCOVERY_FORMATS, WATCH_LANGUAGE_FILTERS, WATCH_INTERESTS, searchWatchDiscovery, discoveryMeta, recommendWatch, discoveryCover} from './discovery-catalog.mjs';
import {PICK_LANGUAGES, PICK_COPY} from './discovery-locales.mjs';
import {ORIGINALS,originalHref,originalCover} from './originals-catalog.mjs';
import {invitedAccountAvailable} from './account-access.mjs';
const PAGE_PATHS=new Set(['/','/watch','/universe/tv.html']);
const iconPaths={
 home:'M3 10 12 3l9 7v10h-6v-6H9v6H3z',browse:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',list:'M6 4h12v17l-6-4-6 4z',me:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2z',search:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M16 16l5 5',menu:'M4 6h16M4 12h16M4 18h16',close:'M5 5l14 14M19 5 5 19',tv:'M3 6h18v13H3z M8 3l4 3 4-3 M8 22h8',play:'M8 5l12 7-12 7z',studio:'M4 7h16v14H4z M4 7l2-4h14l-2 4 M8 3l3 4 M14 3l3 4',party:'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M2 20v-2a6 6 0 0 1 12 0v2z M16 6a3 3 0 1 1 0 6 M16 14a5 5 0 0 1 6 5v1',game:'M5 9h14l3 8-3 3-4-4H9l-4 4-3-3z M6 12v5 M4 14h5 M17 12h.01 M19 15h.01',spark:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',back:'M20 12H4 M10 6l-6 6 6 6'};
const ns='http://www.w3.org/2000/svg';
const el=(tag,className,text)=>{const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};
function icon(name){const s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.7');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');const p=document.createElementNS(ns,'path');p.setAttribute('d',iconPaths[name]||iconPaths.spark);s.append(p);return s;}
function link(title,href,ico){const a=el('a','watch-app-nav-item');a.href=href;a.append(icon(ico),el('span','watch-app-label',title));a.setAttribute('aria-label',title);return a;}
function btn(title,ico){const b=el('button','watch-app-nav-item');b.type='button';b.append(icon(ico),el('span','watch-app-label',title));b.setAttribute('aria-label',title);return b;}
const first=(ids)=>ids.find(id=>document.getElementById(id));
function resultArtwork(path){const img=el('img','watch-app-result-art');img.src=path;img.alt='';img.width=160;img.height=90;img.loading='lazy';img.decoding='async';return img;}
const anchors={home:['watch-app-hero','screening-title','main'],browse:['watch-app-rails','screening-library-title'],watchlist:['watchlist-app'],originals:['shelf-originals','watch-app-rails','screening-library-title'],documentaries:['shelf-documentaries','watch-app-rails','screening-library-title'],visuals:['space-visuals','shelf-documentaries','watch-app-rails'],essays:['shelf-essays','watch-app-rails','screening-library-title'],playback:['watchlist-app']};
function hrefFor(key){const target=first(anchors[key]||[]);return target?'#'+target:'/watch';}
function focusTarget(key){
 const id=first(anchors[key]||[]),node=id&&document.getElementById(id);if(!node)return false;
 let parent=node.parentElement;while(parent){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}
 if(node.hidden)return false;
 if(!node.matches('button,a,input,select,textarea,[tabindex]'))node.tabIndex=-1;
 node.focus({preventScroll:true});node.scrollIntoView({block:'start',behavior:'auto'});
 history.replaceState(null,'',location.pathname+location.search+'#'+id);return true;
}
function sectionLink(title,key,ico,onSection){const a=link(title,hrefFor(key),ico);a.addEventListener('click',event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;if(onSection?.(key)===false){event.preventDefault();return;}if(focusTarget(key))event.preventDefault();});return a;}
export function mountWatchAppShell(host=document.getElementById('watch-app-shell')){
 if(!host||!PAGE_PATHS.has(location.pathname)||host.dataset.watchAppMounted)return null;
 host.dataset.watchAppMounted='true';document.body.classList.add('watch-app-shell-active');
 const nav=el('nav','watch-app-top');nav.setAttribute('aria-label','Watch app');const brand=el('a','watch-app-brand','LITYFIED');brand.href=hrefFor('home');const logo=el('img','watch-app-logo');logo.src='/creator-lab/icon.svg';logo.alt='';logo.width=30;logo.height=30;brand.prepend(logo);brand.append(el('small','', 'TV'));brand.addEventListener('click',event=>{if(focusTarget('home')){activeTab('home');event.preventDefault();}});const menu=btn('Expand navigation','menu');menu.classList.add('watch-app-menu');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-controls','watch-app-rail');const back=link('Studio & enterprise','/studio-home','back');back.classList.add('watch-app-back');const actions=el('div','watch-app-header-actions');const search=btn('Search','search'),ask=btn('Ask Lit: explore by mood','spark'),me=btn('Me','me');search.classList.add('watch-app-search');ask.classList.add('watch-app-ask');me.classList.add('watch-app-header-me');const saved=sectionLink('My List','watchlist','list',activeTab);saved.classList.add('watch-app-header-list');actions.append(search,saved,ask,me);nav.append(menu,brand,back,actions);
 const rail=el('nav','watch-app-rail');rail.id='watch-app-rail';rail.setAttribute('aria-label','Watch navigation');const bottom=el('nav','watch-app-bottom');bottom.setAttribute('aria-label','Watch mobile navigation');const tabNodes=[];
 function activeTab(key){for(const item of tabNodes){if(item.key===key)item.node.setAttribute('aria-current','location');else item.node.removeAttribute('aria-current');}}
 const sectionButtons=[['Home','home','home'],['Browse','browse','browse'],['My List','watchlist','list']];
 for(const target of [rail,bottom]){for(const [title,key,ico] of sectionButtons){const a=sectionLink(title,key,ico,activeTab);tabNodes.push({key,node:a});target.append(a);}const localMe=btn('Me','me');localMe.addEventListener('click',()=>openDrawer('me',localMe));target.append(localMe);tabNodes.push({key:'me',node:localMe});}
 rail.append(el('hr','watch-app-divider'),link('Lit Gnosis Originals','/watch/originals','play'),link('Live TV','/watch/live','tv'),link('Mindset & Soul','/watch/mindset','play'),link('Physiology & Body','/watch/mindset#physiology-body','play'),link('Science & Intelligence','/watch/mindset#science-intelligence','play'),link('Creator Studio','/creator-lab','studio'),link('Arcade','/arcade','game'),link('Podcasts','/listen','play'),link('Books','/books','list'),link('Shop','/shop','browse'),link('Independent creators','/watch/independent','studio'),link('Advertise','/watch/advertise','studio'),link('Business & partners','/partners','studio'),link('Commercial Studio','/commercial-studio.html','studio'),link('Investor review','/invest','studio'),link('Game licensing','/gaming','game'),link('Codex','/codex','browse'),link('Privacy & terms','/policies','list'),link('Studio & enterprise','/studio-home','back'));
 if(document.body.classList.contains('streaming-home'))rail.append(ask);
 const quick=el('nav','watch-app-pills');quick.setAttribute('aria-label','Browse Watch categories');
 const askQuick=btn('For you','spark');askQuick.classList.add('watch-app-picks-entry');
 quick.append(sectionLink('Featured','home','play'),askQuick,link('Lit Gnosis Originals','/watch/originals','play'),sectionLink('Space Visuals','visuals','play'));
 for(const [name,path,ico] of [['Live TV','/watch/live','tv'],['Games','/arcade','game'],['Learn · Wisdom Cinema','/watch/wisdom','browse'],['Mindset & Soul','/watch/mindset','play'],['Physiology & Body','/watch/mindset#physiology-body','play'],['Science & Intelligence','/watch/mindset#science-intelligence','play'],['Open catalog','/watch/open-catalog','browse'],['Podcasts','/listen','play'],['Creator Studio','/watch/studio/create','studio'],['TV mode','/watch/tv','tv']])quick.append(link(name,path,ico));
 const family=link('Family gateway','/watch/kids','back');family.classList.add('watch-app-family');quick.append(family);
 const drawer=el('dialog','watch-app-drawer');drawer.id='watch-app-drawer';drawer.setAttribute('aria-labelledby','watch-app-drawer-title');const drawerHead=el('div','watch-app-drawer-head'),drawerTitle=el('h2','','Watch');drawerTitle.id='watch-app-drawer-title';const drawerClose=btn('Close','close');drawerClose.classList.add('watch-app-close');drawerHead.append(drawerTitle,drawerClose);const content=el('div','watch-app-drawer-content');drawer.append(drawerHead,content);
 let trigger=null,mode='',previous='home',afterClose=null;
 function setDrawerOpen(open){for(const button of [search,ask,askQuick,me,...tabNodes.filter(n=>n.key==='me').map(n=>n.node)]){button.setAttribute('aria-expanded',String(open&&(button===trigger)));button.setAttribute('aria-controls',drawer.id);}}
 function finishClose(){setDrawerOpen(false);if(mode==='me'&&tabNodes.some(n=>n.key==='me'&&n.node.hasAttribute('aria-current')))activeTab(previous);mode='';const old=trigger;trigger=null;const next=afterClose;afterClose=null;if(next){next();return;}
  // Native dialog.close() already restores the opener synchronously. Its close
  // event arrives later; never steal focus from a newer key/touch navigation.
  const focused=document.activeElement;if(old&&(focused===document.body||focused===old||drawer.contains(focused)))old.focus();
 }
 function closeDrawer(next=null){if(drawer.open){afterClose=typeof next==='function'?next:null;drawer.close();}else if(typeof next==='function')next();}
 drawerClose.addEventListener('click',closeDrawer);drawer.addEventListener('close',finishClose);drawer.addEventListener('click',event=>{if(event.target===drawer)closeDrawer();});
 function drawerLink(title,key,ico){return sectionLink(title,key,ico,()=>{closeDrawer(()=>{focusTarget(key);activeTab(key==='watchlist'?'watchlist':key==='playback'?'me':'browse');});return false;});}
 function openSearch(){
  drawerTitle.textContent='Search Watch';content.append(el('p','','Find published titles, speakers and topics across the reviewed library. Filter by format, audio or available English captions.'));
  const form=el('form','watch-app-search-form');const label=el('label','','Search titles');label.htmlFor='watch-app-query';const query=el('input');query.id='watch-app-query';query.type='search';query.maxLength=120;query.autocomplete='off';query.placeholder='Title, speaker, or topic';const submit=el('button','watch-app-action','Search library');submit.type='submit';const matches=el('ul','watch-app-matches');matches.setAttribute('aria-label','Matching reviewed screening titles');const announced=el('p','watch-app-status');announced.setAttribute('role','status');
  const formatLabel=el('label','','Format'),format=el('select');formatLabel.htmlFor='watch-app-format';format.id='watch-app-format';
  const langLabel=el('label','','Audio & captions'),language=el('select');langLabel.htmlFor='watch-app-language';language.id='watch-app-language';
  for(const [value,name] of Object.entries({all:'All formats',...DISCOVERY_FORMATS})){const option=el('option','',name);option.value=value;format.append(option);}
  for(const [value,name] of Object.entries(WATCH_LANGUAGE_FILTERS)){const option=el('option','',name);option.value=value;language.append(option);}
  const originalsHeading=el('h3','','Lit Gnosis Originals'),originalMatches=el('ul','watch-app-original-matches'),originalBrowse=el('a','','Browse all Lit Gnosis Originals');originalBrowse.href='/watch/originals';originalMatches.setAttribute('aria-label','Matching Lit Gnosis Original titles');
  function suggest(){
   const results=searchWatchDiscovery(query.value,{format:format.value,language:language.value});matches.replaceChildren();
   for(const row of results){const li=el('li'),a=el('a','',row.title);a.href=row.href;if(discoveryCover(row))a.prepend(resultArtwork(discoveryCover(row)));li.append(a,el('small','watch-app-result-meta',discoveryMeta(row)));matches.append(li);}
   announced.textContent=results.length?results.length+' of '+WATCH_DISCOVERY.length+' matching reviewed title links.':'No reviewed screenings match. Try another title, speaker or filter.';
   const term=query.value.normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase().trim(),words=term.split(/\s+/).filter(Boolean);
   originalMatches.replaceChildren();
   if(term&&format.value==='all'&&language.value==='all'){
    for(const o of ORIGINALS.filter(v=>words.every(w=>v.title.normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase().includes(w)))){const li=el('li'),a=el('a','',o.title);a.href=originalHref(o);a.prepend(resultArtwork(originalCover(o)));li.append(a,el('small','watch-app-result-meta',(o.format==='short'?'Short':'Video')+' · '+o.duration));originalMatches.append(li);}
   }
   return results;
  }
  form.append(label,query,formatLabel,format,langLabel,language,submit);content.append(form,announced,matches,originalsHeading,originalBrowse,originalMatches);query.addEventListener('input',suggest);format.addEventListener('change',suggest);language.addEventListener('change',suggest);suggest();
  form.addEventListener('submit',event=>{
   event.preventDefault();const results=suggest(),term=query.value.trim();
   const byTitle=term.toLowerCase().split(/\s+/).filter(Boolean);
   const input=document.getElementById('library-search');
   if(input&&format.value==='all'&&language.value==='all'&&results.length&&results.every(row=>row.category==='visualization'&&byTitle.every(word=>row.title.toLowerCase().includes(word)))&&term){
    const library=document.getElementById('watch-app-library-details');if(library?.tagName==='DETAILS')library.open=true;
    let parent=input.parentElement;while(parent){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}
    input.value=term;input.dispatchEvent(new Event('input',{bubbles:true}));closeDrawer(()=>{input.scrollIntoView({block:'start'});input.focus({preventScroll:true});});
   }else if(results.length)matches.querySelector('a')?.focus();else originalMatches.querySelector('a')?.focus();
  });
 }
 function openMe(){
  drawerTitle.textContent='Me · This device';content.append(el('p','','Watch without an account. Watchlist saving is local and optional; no account or cloud history is stored on this page. A separate invited-adult workspace offers opt-in sync for selected reviewed screenings.'),drawerLink('Open watchlist','watchlist','list'),drawerLink('Watchlist & privacy settings','playback','play'),link('Studio information','/studio-home','studio'),link('Commercial Studio','/commercial-studio.html','studio'),link('Books & publishing','/books','list'),link('Shop','/shop','browse'),link('Partners & licensing','/partners','studio'));
  const privateAccess=el('section','watch-app-boundary');privateAccess.setAttribute('aria-label','Private adult account access');
  const check=el('button','watch-app-action','Check invited-account access');check.type='button';check.id='watch-account-check';
  const status=el('p','watch-app-status','Private accounts are invitation-only. The local watchlist and Originals favorites do not automatically sync.');status.setAttribute('role','status');
  const entry=link('Open private adult account','/adult/account/index.html','me');
  privateAccess.append(el('h3','','Private adult account'),status,check);content.append(privateAccess);
  check.addEventListener('click',async()=>{
   check.disabled=true;entry.remove();status.textContent='Checking private account availability…';
   const ready=await invitedAccountAvailable();
   if(!privateAccess.isConnected)return;
   check.disabled=false;
   if(ready){privateAccess.append(entry);status.textContent='Invited adults can sign in, activate a private invitation, and choose whether to sync supported metadata. No public signup. Nothing here is copied to an account.';}
   else status.textContent='Private account access is currently unavailable. You can still use Watch and your local favorites.';
  });
  const languages=el('div','watch-app-boundary');languages.append(el('p','','Studio information in your language'));for(const [name,path] of [['English','/studio-home'],['Español','/es'],['Português','/pt'],['Français','/fr'],['हिन्दी','/hi'],['العربية','/ar'],['日本語','/ja'],['Deutsch','/de'],['한국어','/ko'],['Bahasa Indonesia','/id']])languages.append(link(name,path,'browse'));content.append(languages);
  const boundary=el('div','watch-app-boundary');boundary.append(el('p','','Looking for family viewing? Open the separate family experience. Its settings are not shared with this adult Watch page.'),link('Open family gateway','/watch/kids','back'));content.append(boundary);
 }
 // Picks are based only on an explicitly chosen topic. Remembering a
 // selection is optional, device-only, and never includes viewing history.
 const picksKey='lityfied.watch-picks.v1';
 let picksSession=null;
 function openAsk(){
  drawerTitle.textContent='Ask Lit · Explore by mood';
  if(!picksSession){
   picksSession={locale:'en',interest:'featured',remember:false};
   try{const saved=JSON.parse(localStorage.getItem(picksKey));if(saved?.remember===true&&Object.hasOwn(PICK_COPY,saved.locale)&&Object.hasOwn(WATCH_INTERESTS,saved.interest))picksSession={locale:saved.locale,interest:saved.interest,remember:true};}catch{}
  }
  const panel=el('section','watch-app-picks');panel.setAttribute('aria-label','Personalize your picks');
  const intro=el('p',''),localeLabel=el('label',''),locale=el('select');locale.id='watch-picks-language';localeLabel.htmlFor=locale.id;
  const topicLabel=el('label',''),topic=el('select');topic.id='watch-picks-topic';topicLabel.htmlFor=topic.id;
  for(const [value,name] of Object.entries(PICK_LANGUAGES)){const o=el('option','',name);o.value=value;locale.append(o);}locale.value=picksSession.locale;
  const rememberLabel=el('label','watch-picks-remember'),remember=el('input');remember.id='watch-picks-remember';remember.type='checkbox';remember.checked=picksSession.remember;rememberLabel.htmlFor=remember.id;const rememberText=el('span','');rememberLabel.append(remember,rememberText);
  const reset=el('button','watch-app-action');reset.type='button';reset.id='watch-picks-reset';
  const status=el('p','watch-app-status');status.setAttribute('role','status');
  const results=el('ul','watch-app-matches');results.id='watch-picks-results';results.setAttribute('aria-label','Recommended screenings');
  const note=el('p','watch-app-status');
  function persist(){
   if(!picksSession.remember)return;
   try{localStorage.setItem(picksKey,JSON.stringify(picksSession));}catch{picksSession.remember=false;remember.checked=false;note.textContent=PICK_COPY[picksSession.locale].unavailable;}
  }
  function draw(){
   const copy=PICK_COPY[picksSession.locale];panel.lang=picksSession.locale;panel.dir=picksSession.locale==='ar'?'rtl':'ltr';
   intro.textContent=copy.intro;localeLabel.textContent=copy.language;topicLabel.textContent=copy.topic;rememberText.textContent=copy.remember;reset.textContent=copy.reset;
   topic.replaceChildren(...Object.entries(WATCH_INTERESTS).map(([id])=>{const o=el('option','',copy.topics[id]);o.value=id;return o;}));topic.value=picksSession.interest;
   results.replaceChildren(...recommendWatch(picksSession.interest).map(row=>{const li=el('li'),a=el('a','',row.title);a.href=row.href;a.dir='auto';if(discoveryCover(row))a.prepend(resultArtwork(discoveryCover(row)));li.append(a,el('small','watch-app-result-meta',discoveryMeta(row)));return li;}));
   status.textContent=copy.results+' '+results.children.length;note.textContent=copy.note;
  }
  locale.addEventListener('change',()=>{if(!Object.hasOwn(PICK_COPY,locale.value))return;picksSession.locale=locale.value;draw();persist();});
  topic.addEventListener('change',()=>{if(!Object.hasOwn(WATCH_INTERESTS,topic.value))return;picksSession.interest=topic.value;draw();persist();});
  remember.addEventListener('change',()=>{picksSession.remember=remember.checked;if(remember.checked)persist();else{try{localStorage.removeItem(picksKey);}catch{note.textContent=PICK_COPY[picksSession.locale].unavailable;}}});
  reset.addEventListener('click',()=>{picksSession={locale:'en',interest:'featured',remember:false};locale.value='en';remember.checked=false;draw();try{localStorage.removeItem(picksKey);}catch{note.textContent=PICK_COPY.en.unavailable;}});
  panel.append(intro,localeLabel,locale,topicLabel,topic,rememberLabel,reset,status,results,note);content.append(panel);draw();
  const choices=[['Explore the cosmos','visuals','play','Browse Space Visuals.'],['Reflect on a topic',null,'spark','Listen to narrated Lit Gnosis podcasts.'],['Learn something new','visuals','browse','Browse science visualizations.'],['Play a game',null,'game','Open the adult Universe Arcade.']];
  for(const [name,key,ico,note] of choices){const group=el('div','watch-app-mood');group.append(key?drawerLink(name,key,ico):link(name,ico==='spark'?'/listen':'/arcade',ico),el('p','',note));content.append(group);}
  content.append(link('Explore Wisdom Cinema','/watch/wisdom','browse'),link('Create in Creator Lab','/creator-lab/landing.html','studio'));
 }
 function openDrawer(next,button){
  if(drawer.open)closeDrawer();trigger=button;mode=next;previous=tabNodes.find(item=>item.node.hasAttribute('aria-current'))?.key||'home';content.replaceChildren();if(next==='search')openSearch();else if(next==='me'){activeTab('me');openMe();}else openAsk();setDrawerOpen(true);
  if(typeof drawer.showModal==='function'){drawer.showModal();if(next==='search')document.getElementById('watch-app-query')?.focus();else drawerClose.focus();}else{setDrawerOpen(false);if(next==='search'){const library=document.getElementById('watch-app-library-details');if(library)library.open=true;document.getElementById('library-search')?.focus();}else focusTarget(next==='me'?'watchlist':'browse');}
 }
 for(const [button,key] of [[search,'search'],[ask,'ask'],[askQuick,'ask'],[me,'me']])button.addEventListener('click',()=>openDrawer(key,button));
 rail.addEventListener('click',ev=>{if(ev.target.closest('a[href^="#"]')&&rail.classList.contains('watch-app-expanded')){rail.classList.remove('watch-app-expanded');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Expand navigation');}});
 menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Collapse navigation':'Expand navigation');rail.classList.toggle('watch-app-expanded',open);});
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&rail.classList.contains('watch-app-expanded')){rail.classList.remove('watch-app-expanded');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Expand navigation');menu.focus();}});
 host.replaceChildren(nav,quick,rail,bottom,drawer);setDrawerOpen(false);
 const hash=location.hash.slice(1);activeTab(hash==='watchlist-app'?'watchlist':anchors.browse.includes(hash)||anchors.originals.includes(hash)&&hash!=='watch-app-hero'?'browse':'home');
 return {openSearch:()=>openDrawer('search',search)};
}
if(typeof document!=='undefined')mountWatchAppShell();
