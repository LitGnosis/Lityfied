'use strict';
(()=>{
 const byId=id=>document.getElementById(id);
 const controls=byId('library-filters'), list=byId('screening-cards'), search=byId('library-search'), category=byId('library-category'), clear=byId('library-clear'), status=byId('library-count');
 if(!controls||!list||!search||!category||!clear||!status)return;
 const normalize=value=>value.normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase();
 // Index the real first-party TV queue without duplicating title or media metadata.
 const tv=byId('lityfied-tv'), tvControls=byId('lityfied-tv-controls'), tvHeading=byId('lityfied-tv-heading');
 const programs=Array.from(tv?.querySelectorAll('button[data-tv-program]')||[]);
 const television=programs.map(button=>{
  const meta=button.querySelector('small');
  const title=Array.from(meta?.parentElement?.childNodes||[])
    .filter(node=>node.nodeType===Node.TEXT_NODE)
    .map(node=>node.textContent).join(' ').trim();
  return {button,title,meta:meta?.textContent?.trim()};
 }).filter(item=>item.title&&item.meta);
 if(tvControls&&tvHeading&&television.length){
  const option=document.createElement('option');
  option.value='tv lineup';option.textContent='TV lineup';
  category.append(option);
  for(const {button,title,meta} of television){
   const card=document.createElement('article');
   const format=document.createElement('small');format.textContent='TV lineup';
   const name=document.createElement('h3');name.textContent=title;
   const detail=document.createElement('p');detail.textContent=meta;
   const play=document.createElement('a');
   play.className='button';play.href='#lityfied-tv';play.textContent='Play in Lityfied TV';
   play.setAttribute('aria-label','Play '+title+' in Lityfied TV');
   play.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||tvControls.hidden)return;
    event.preventDefault();
    button.click();
    tv.scrollIntoView({block:'start'});
    tvHeading.tabIndex=-1;
    tvHeading.focus({preventScroll:true});
   });
   card.append(format,name,detail,play);
   list.append(card);
  }
 }
 const cards=[...list.querySelectorAll('article')].map(card=>({card,title:normalize(card.querySelector('h3')?.textContent||''),category:normalize(card.querySelector('small')?.textContent?.trim()||'')}));
 function update(){
  const words=normalize(search.value.trim()).split(/\s+/).filter(Boolean);
  const selected=category.value;
  let visible=0;
  for(const item of cards){
   const matches=(!selected||selected===item.category)&&words.every(word=>item.title.includes(word));
   item.card.hidden=!matches;
   if(matches)visible++;
  }
  for(const shelf of list.querySelectorAll('.stream-shelf')){shelf.hidden=!Array.from(shelf.querySelectorAll('article')).some(card=>!card.hidden);const row=shelf.querySelector('.stream-row');if(row)row.scrollLeft=0;}
  status.textContent=visible===0?'No titles match. Clear the filters or try different words.':visible+' of '+cards.length+' titles shown.';
 }
 search.addEventListener('input',update);search.addEventListener('search',update);category.addEventListener('change',update);
 search.addEventListener('keydown',e=>{if(e.key==='Escape'&&search.value){e.preventDefault();search.value='';update();}});
 clear.addEventListener('click',()=>{search.value='';category.value='';update();search.focus();});
 update();controls.hidden=false;
})();
