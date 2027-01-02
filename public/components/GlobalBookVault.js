import {setupEditionModal} from './UniversalBookEditionModal.js';
import {setupBookSample} from './BookSamplePreview.js';
import {books,labels} from '../data/books.js';
import {endpoints,resources,releasedUrl} from '../config/live-endpoints.js';
const el=(tag,content,cls)=>{const n=document.createElement(tag);if(content)n.textContent=content;if(cls)n.className=cls;return n;};
const link=(label,url,cls='button secondary')=>{const a=el('a',label,cls);a.href=url;return a;};
const root=document.getElementById('book-cards');
const openEdition=setupEditionModal();
setupBookSample();
for(const book of books){
  const card=el('article');const art=el('img',null,'lf-content-cover');art.src=({core:'/universe/catalog-art/first-signal.svg',reflection:'/universe/catalog-art/codex.svg',workbook:'/universe/catalog-art/architect.svg',continuum:'/universe/catalog-art/vespera.svg'})[book.id]||'/universe/catalog-art/codex.svg';art.alt='';art.loading='lazy';art.decoding='async';card.append(art);card.append(el('p',book.tag,'eyebrow'),el('h3',book.title),el('p',book.description),el('p','Planned formats: '+book.formats.join(' · '),'formats'));
  const channels=el('div',null,'channels');
  const editions=el('button','Read & listen everywhere','button');editions.type='button';editions.setAttribute('aria-haspopup','dialog');editions.addEventListener('click',()=>openEdition(book,editions));channels.append(editions);
  for(const kind of book.channels){
    const url=releasedUrl(kind,endpoints[book.id]?.[kind]);
    channels.append(url?link(labels[kind],url,kind==='direct'?'button':'button secondary'):el('span',labels[kind]+' — listing not yet linked','unavailable'));
  }
  channels.append(link(book.fallbackLabel,resources[book.fallback],book.id==='workbook'?'button':'button secondary'));
  card.append(channels);root.append(card);
}
const form=document.getElementById('reader-form'),status=document.getElementById('reader-status'),unlock=document.getElementById('reader-unlock');
const id='reader:gnosis';
function claim(code){
  if(code.trim().toLowerCase()!=='gnosis'){status.textContent='That code does not match. Check the printed reader insert.';return;}
  const p=window.ArchitectProgress, prior=p.read();
  const existing=prior.ids.includes(id);
  const ok=p.record(id);
  unlock.hidden=false;
  status.textContent=ok?(existing?'Reader bonus already saved on this browser.':'+75 Architect Passport XP saved. Your tracker is ready.'):'Your tracker is ready. Browser storage is unavailable, so XP could not be saved.';
}
form.addEventListener('submit',e=>{e.preventDefault();claim(document.getElementById('reader-code').value);});
if(new URLSearchParams(location.search).get('reader')==='gnosis')claim('gnosis');
else if(window.ArchitectProgress.read().ids.includes(id)){unlock.hidden=false;status.textContent='Your reader bonus is already saved.';}
