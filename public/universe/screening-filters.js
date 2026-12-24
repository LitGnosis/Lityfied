'use strict';
(()=>{
 const byId=id=>document.getElementById(id);
 const controls=byId('library-filters'), list=byId('screening-cards'), search=byId('library-search'), category=byId('library-category'), clear=byId('library-clear'), status=byId('library-count');
 if(!controls||!list||!search||!category||!clear||!status)return;
 const normalize=value=>value.normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase();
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
