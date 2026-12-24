// Static contextual cards for the adult Watch area. Context is selected by the
// page author, not a visitor profile, watch history, identity or tracking data.
const allowedPaths=new Set(['/watch','/watch/','/watch/live','/watch/tv','/watch/shorts','/watch/advertise','/watch/open-cinema','/universe/tv.html','/universe/live-guide.html','/universe/tv-mode.html','/universe/shorts-theater.html','/universe/watch-advertise.html','/universe/open-catalog/index.html']);
const definitions=Object.freeze({
 books:Object.freeze({title:'Explore Lit Gnosis books',description:'Discover published books on awareness, personal growth and sovereignty. See official formats and current offers.',href:'/books',action:'Browse books'}),
 academy:Object.freeze({title:'Practice intentional living',description:'Explore free, self-paced learning and reflection exercises in Lityfied Academy.',href:'/academy',action:'Explore learning tools'}),
 studio:Object.freeze({title:'Tell your own story',description:'Discuss a commercial, book trailer or original brand production. Every scope is quoted separately.',href:'/commercial-studio.html',action:'Explore Commercial Studio'}),
 shop:Object.freeze({title:'Visit the official shop',description:'Browse published titles and available merchandise through the official storefront.',href:'/shop',action:'Visit shop'})
});
const contextOffers=Object.freeze({watch:Object.freeze(['books','academy','studio']),mindset:Object.freeze(['books','academy']),originals:Object.freeze(['books','studio']),education:Object.freeze(['academy','books']),games:Object.freeze(['studio','shop'])});
export function houseOffersFor(context,pathname){
 if(!allowedPaths.has(pathname)||!Object.hasOwn(contextOffers,context))return [];
 return contextOffers[context].map(key=>({id:key,...definitions[key]}));
}
function element(tag,text,attrs={}){
 const el=document.createElement(tag);if(text)el.textContent=text;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;
}
function mountHouseOffers(){
 for(const target of document.querySelectorAll('[data-watch-house-context]')){
  const offers=houseOffersFor(target.dataset.watchHouseContext,window.location.pathname);
  if(!offers.length){target.hidden=true;continue;}
  const cards=offers.map(offer=>{
   const article=element('article',null,{class:'watch-house-card'});
   const link=element('a',offer.action,{href:offer.href,class:'watch-house-link'});
   if(offer.href.startsWith('https://'))link.rel='noreferrer';
   article.append(element('p','House offer · Lit Gnosis / Lityfied',{class:'watch-house-tag'}),element('h3',offer.title),element('p',offer.description),link);
   return article;
  });
  target.replaceChildren(...cards);target.hidden=false;
 }
}
if(typeof document!=='undefined')mountHouseOffers();
