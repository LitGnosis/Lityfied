import {editionTabs,editionLabels,existingAudio} from '../data/books.js';
import {digitalEditions,editionUrl,resources} from '../config/live-endpoints.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const link=(text,href)=>{const a=el('a',text,'button secondary');a.href=href;return a;};
export function setupEditionModal(){
 const dialog=document.getElementById('edition-dialog'),title=document.getElementById('edition-title'),tabs=document.getElementById('edition-tabs'),panel=document.getElementById('edition-panel');
 let book,active=0,opener,offerDestination;
 const buttons=editionTabs.map((tab,i)=>{const b=el('button',tab.label,'edition-tab');b.type='button';b.id='edition-tab-'+tab.id;b.setAttribute('role','tab');b.setAttribute('aria-controls','edition-panel');b.addEventListener('click',()=>select(i));tabs.append(b);return b;});
 function select(i,focus=false){
  active=i;buttons.forEach((b,j)=>{b.setAttribute('aria-selected',String(j===i));b.tabIndex=j===i?0:-1;});
  const tab=editionTabs[i];panel.setAttribute('aria-labelledby',buttons[i].id);panel.replaceChildren();
  const config=digitalEditions[book.id]||{};
  if(book.id==='continuum'){panel.append(el('p','This edition is in development. No preorder payment is being accepted.'),link('Explore the story world',resources.lore));if(focus)buttons[i].focus();return;}
  if(i===0){
   if(book.id==='workbook'){panel.append(el('p','Free digital resource • $0'),link('Open free workbook',resources.workbook));}
   else {
    panel.append(el('h3','Lit Gnosis Sovereign Foundations – Digital Edition'),el('p','A separate offer with two published e-books and the printable 30-Day Mastery Tracker PDF. No audiobook or flagship edition is included.'));
    const url=editionUrl('bundle',config.bundle);
    const offerLink=url?link('Buy the verified edition',url):link('View the current digital offer','/books#sovereign-digital-bundle');
    if(!url)offerLink.addEventListener('click',event=>{
     const offer=document.getElementById('sovereign-digital-bundle');
     if(!offer||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
     event.preventDefault();
     offerDestination=offer;
     dialog.close();
     window.location.hash=offer.id;
    });
    panel.append(offerLink);
   }
   panel.append(el('p','The +75 Architect Passport XP reader welcome and tracker are free, once per browser, independent of purchase.'),link('Claim reader bonus','/books?reader=gnosis#reader-bonus'));
  }else{
   if(i===1)panel.append(el('p','Select a published edition. Library access depends on local availability and membership.'));
   else panel.append(el('p','Choose your preferred listening platform. Regional availability may vary.'));
   const list=el('div',null,'edition-links');
   for(const kind of tab.channels){const url=editionUrl(kind,config[kind]);list.append(url?link(editionLabels[kind],url):el('span',editionLabels[kind]+' — not yet linked','unavailable'));}
   panel.append(list);
   if(i===2&&book.id==='core'){
    panel.append(el('h3','Also listen: existing Lit Gnosis editions'));
    for(const item of existingAudio)panel.append(link(item.title+' • Spotify show',item.url));
    panel.append(el('small','These are existing show-format audio editions, not the new flagship retail audiobook.'));
   }
  }
  if(focus)buttons[i].focus();
 }
 tabs.addEventListener('keydown',e=>{let next=active;if(e.key==='ArrowRight')next=(active+1)%3;else if(e.key==='ArrowLeft')next=(active+2)%3;else if(e.key==='Home')next=0;else if(e.key==='End')next=2;else return;e.preventDefault();select(next,true);});
 document.getElementById('edition-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{
  document.body.classList.remove('edition-open');
  if(offerDestination){
   const offer=offerDestination;
   offerDestination=null;
   const heading=offer.querySelector('h2')||offer;
   heading.tabIndex=-1;
   heading.focus({preventScroll:true});
   offer.scrollIntoView({block:'start'});
  }else opener?.focus();
 });
 return (selected,trigger)=>{book=selected;opener=trigger;title.textContent=book.title;select(0);dialog.showModal();document.body.classList.add('edition-open');buttons[0].focus();};
}
