'use strict';
(()=>{
 function initialize(discovery=[],formats={},fullCatalog=false){
 const catalog=document.getElementById('screening-cards');
 const ids=new Set();
 // Draw suggestions from the public catalog, using stable ids for saved items.
 // Keep the featured documentary first, as in existing saved lists.
 const data=Array.from(catalog?.querySelectorAll('article[data-screening-id][data-screening-format]')||[]).flatMap(card=>{
  const id=card.dataset.screeningId, category=card.dataset.screeningFormat;
  const title=card.querySelector('h3')?.textContent?.trim(), href=card.querySelector('a[href]')?.getAttribute('href');
  if(!id||ids.has(id)||!category||!title||!href||!/^\/(?!\/)|^https:\/\//.test(href))return [];
  ids.add(id);
  return [[id,title,category,href]];
 });
 // Use the same reviewed discovery index as the Watch search drawer.
 // Legacy DOM entries and stable saved IDs remain compatible.
 for(const t of discovery){
  if(!t.id||ids.has(t.id)||!t.title||!t.category||!/^\/(?!\/)/.test(t.href||''))continue;
  ids.add(t.id);data.push([t.id,t.title,t.category,t.href]);
 }
 const spotlight=data.findIndex(([id])=>id==='normal');
 if(spotlight>0)data.unshift(...data.splice(spotlight,1));
 const find=id=>document.getElementById(id), panel=find('watchlist-app'), format=find('watchlist-format'), picks=find('watchlist-picks'), list=find('watchlist-saved'), remember=find('watchlist-remember'), clear=find('watchlist-clear'), status=find('watchlist-status');
 if([panel,format,picks,list,remember,clear,status].some(x=>!x))return;
 for(const [value,label] of Object.entries(formats)){
  if([...format.options].some(option=>option.value===value)||!data.some(row=>row[2]===value))continue;
  const option=document.createElement('option');option.value=value;option.textContent=label;format.append(option);
 }
 const key='lityfied.watchlist.v1';
 let chosen=new Set(), unavailable=new Set(), enabled=false;
 try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.enabled===true&&Array.isArray(saved.ids)){
  enabled=true;chosen=new Set(data.map(x=>x[0]).filter(id=>saved.ids.includes(id)));
  // If module loading fails, do not erase previously saved reviewed IDs
  // merely because their entries are unavailable on this visit.
  if(!fullCatalog&&document.getElementById('watch-app-shell'))unavailable=new Set(saved.ids.filter(id=>typeof id==='string'&&!ids.has(id)));
 }}catch{}
 remember.checked=enabled;
 function persist(){
  if(!enabled)return true;
  try{localStorage.setItem(key,JSON.stringify({enabled:true,ids:[...chosen,...unavailable]}));return true;}
  catch{enabled=false;remember.checked=false;status.textContent='Could not save on this browser. Your changes are available for this visit only.';return false;}
 }
 function stopStoring(){
  enabled=false;remember.checked=false;
  try{localStorage.removeItem(key);return true;}
  catch{try{localStorage.setItem(key,JSON.stringify({enabled:false}));return true;}catch{return false;}}
 }
 function row(id,title,href,buttonText,action){
  const li=document.createElement('li'), link=document.createElement('a'), button=document.createElement('button');
  link.href=href; link.textContent=title; button.type='button'; button.textContent=buttonText;
  button.setAttribute('aria-label',buttonText+' '+title+(buttonText==='Add'?' to watchlist':' from watchlist'));
  button.addEventListener('click',()=>action(button));li.append(link,button);return li;
 }
 function drawSaved(){
  list.replaceChildren();
  for(const [id,title,,href] of data)if(chosen.has(id))list.append(row(id,title,href,'Remove',btn=>{
   const parent=btn.parentElement, next=parent?.nextElementSibling||parent?.previousElementSibling;
   // Keep a stable navigation target when this control disappears.
   chosen.delete(id);const stored=persist();
   parent?.remove();if(!chosen.size){drawSaved();clear.focus();}else (next?.querySelector('button')||clear).focus();
   if(stored)status.textContent='Removed '+title+'.';
  }));
  if(!chosen.size){const li=document.createElement('li');li.textContent='No saved titles yet.';list.append(li);}
 }
 function drawPicks(){
  picks.replaceChildren();
  for(const [id,title,category,href] of data){
   if(format.value!=='all'&&format.value!==category)continue;
   picks.append(row(id,title,href,'Add',()=>{
    if(chosen.has(id)){status.textContent=title+' is already in your watchlist.';return;}
    chosen.add(id);drawSaved();if(persist())status.textContent='Added '+title+'.';
   }));
  }
 }
 format.addEventListener('change',()=>{drawPicks();status.textContent=picks.children.length+' suggestions shown.';});
 remember.addEventListener('change',()=>{
  if(remember.checked){enabled=true;if(persist())status.textContent='Watchlist saving is on for this browser.';}
  else status.textContent=stopStoring()?'Browser saving is off. Your watchlist is available for this visit.':'Saving is off on this page, but stored data could not be removed. Clear this site’s browser data to remove it.';
 });
 clear.addEventListener('click',()=>{
  chosen.clear();unavailable.clear();drawSaved();
  if(enabled){if(persist())status.textContent='Cleared your watchlist.';}
  else status.textContent=stopStoring()?'Cleared your watchlist.':'This visit’s watchlist was cleared, but browser storage could not be removed.';
 });
 drawPicks();drawSaved();panel.hidden=false;
 }
 if(document.getElementById('watch-app-shell')){
  import('./watch-app/discovery-catalog.mjs').then(({WATCH_DISCOVERY,DISCOVERY_FORMATS})=>initialize(WATCH_DISCOVERY,DISCOVERY_FORMATS,true),()=>initialize());
 }else initialize();
})();
