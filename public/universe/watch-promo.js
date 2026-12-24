import {KEY,GRACE_SECONDS,FREQUENCY_SECONDS,startState,readState,eligibleTitle,watchDelta,addWatch,due,recordOffer,recordView,recordClick} from './watch-promo-policy.mjs';
// This module is deliberately limited to the adult on-demand theater, never
// pauses/edits the player, never starts media and never loads external ads.
(()=>{
 'use strict';
 if(!['/watch','/universe/tv.html'].includes(location.pathname))return;
 const theater=document.getElementById('lityfied-tv'),player=theater?.querySelector('#lityfied-tv-player'),direct=theater?.querySelector('#lityfied-tv-direct');
 if(!theater||!player||!direct||document.getElementById('watch-promo-preferences'))return;
 let state=null,previous=null,playerVisible=false,card=null,cardObserver=null,cardVisible=false,viewed=false,clicked=false;
 const element=(tag,attrs={},value='')=>{const n=document.createElement(tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));n.textContent=value;return n};
 const panel=element('section',{id:'watch-promo-preferences',class:'watch-promo-preferences','aria-labelledby':'watch-promo-heading'});
 const heading=element('h3',{id:'watch-promo-heading'},'Optional studio promotions');
 const explanation=element('p',{},'Off by default. Enable occasional static house cards after 90 seconds of visible, eligible adult film playback, never more often than every 8 additional minutes watched. Playback is never interrupted. No third-party ads or tracking.');
 const button=element('button',{type:'button',id:'watch-promo-consent','aria-pressed':'false'},'Enable studio cards');
 const status=element('p',{id:'watch-promo-status',role:'status'},'No activity is recorded while off.');
 const metrics=element('p',{id:'watch-promo-metrics',hidden:''});
 const note=element('p',{class:'watch-promo-note'},'Only this tab can remember your choice and local card activity. Card views and clicks are unverified device-only activity, not video impressions or audience statistics.');
 panel.append(heading,explanation,button,status,metrics,note);
 theater.append(panel);
 function removeCard(){cardObserver?.disconnect();cardObserver=null;card?.remove();card=null;cardVisible=false;viewed=false;clicked=false}
 function render(message){
  button.setAttribute('aria-pressed',String(Boolean(state?.consent)));button.textContent=state?'Disable and clear local activity':'Enable studio cards';
  metrics.hidden=!state;
  if(state){
   const summary='This tab: '+Math.floor(state.watch)+' eligible seconds watched · '+state.offers+' cards offered · '+state.views+' visible card views · '+state.clicks+' card-link clicks.';
   if(metrics.textContent!==summary)metrics.textContent=summary;
  }
  if(message&&status.textContent!==message)status.textContent=message;
 }
 function failClosed(){
  state=null;previous=null;removeCard();render('This browser could not update local activity. Cards are disabled; playback continues normally.');
 }
 function persist(next,message){
  try{sessionStorage.setItem(KEY,JSON.stringify(next));state=next;render(message);return true}catch{failClosed();return false}
 }
 function refresh(){
  try{state=readState(sessionStorage.getItem(KEY));previous=null;render(state?'Enabled for this tab. Dismiss any card immediately.':'No activity is recorded while off.')}
  catch{state=null;render('Session storage is unavailable. Cards remain off.')}
 }
 button.addEventListener('click',()=>{
  if(state){
   try{sessionStorage.removeItem(KEY);state=null;previous=null;removeCard();render('Local card activity cleared and disabled.')}
   catch{failClosed()}
  }else{
   if(!('IntersectionObserver' in window)){render('This browser cannot verify visibility. Cards remain off.');return}
   persist(startState(),'Enabled for this tab. Your film will not be interrupted.');previous=null;
  }
 });
 if(!('IntersectionObserver' in window)){button.disabled=true;render('This browser cannot verify visibility. Cards remain off.');return}
 const playerObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.target===player){playerVisible=e.isIntersecting&&e.intersectionRatio>=.5;previous=null}}, {threshold:[0,.5,1]});
 playerObserver.observe(player);
 function markVisible(){
  if(!state||!card||!cardVisible||viewed||document.visibilityState!=='visible')return;
  viewed=true;persist(recordView(state),'Static house card visible in this tab. Dismiss it anytime.');
 }
 function offer(){
  if(!state||card||!due(state))return;
  // The creative is plain first-party house copy. No media impression is sold
  // or counted and no external service is invoked.
  card=element('aside',{class:'watch-house-card',id:'watch-house-card','aria-labelledby':'watch-house-title'});
  const label=element('p',{class:'watch-house-label'},'HOUSE PROMOTION · STATIC CARD');
  const title=element('h3',{id:'watch-house-title'},'From original worlds to your next brand story');
  const copy=element('p',{},'Explore Lityfied Studio’s commercial production capabilities and request a creative brief.');
  const cta=element('a',{href:'/commercial-studio.html',id:'watch-house-cta',class:'watch-house-cta'},'Explore Commercial Studio');
  const dismiss=element('button',{id:'watch-house-dismiss',type:'button'},'Dismiss');
  const footer=element('p',{class:'watch-promo-note'},'Independent first-party studio promotion. No video ad or paid impression.');
  card.append(label,title,copy,cta,dismiss,footer);
  try{
   if(!player.insertAdjacentElement('afterend',card)){removeCard();return;}
  }catch{removeCard();return}
  if(!persist(recordOffer(state)))return;
  viewed=false;clicked=false;
  cardObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.target===card){cardVisible=e.isIntersecting&&e.intersectionRatio>=.5;markVisible()}},{threshold:[0,.5,1]});
  cardObserver.observe(card);
  cta.addEventListener('click',e=>{
   if(!state||clicked||!e.isTrusted||e.defaultPrevented)return;
   clicked=true;persist(recordClick(state),'Studio link selected.');
  });
  function hide(){removeCard();if(state)render('Card dismissed. Playback continues normally.')}
  dismiss.addEventListener('click',hide);card.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();hide();player.focus({preventScroll:true})}});
 }
 function sample(){
  if(!state){previous=null;return}
  const current=theater.querySelector('button[data-tv-program][aria-pressed="true"]');
  const source=eligibleTitle({origin:location.origin,slug:current?.dataset.tvSlug,direct:direct.href,src:player.currentSrc,hlsSelected:player.dataset.hlsSelected==='true',manifest:current?.dataset.tvHls});
  if(card&&!source)removeCard();
  const now={source,at:performance.now(),media:player.currentTime,rate:player.playbackRate,valid:Boolean(source&&playerVisible&&document.visibilityState==='visible'&&!player.paused&&!player.ended&&!player.seeking&&!player.error&&player.readyState>=2)};
  const delta=watchDelta(previous,now);previous=now;
  if(delta>0&&!persist(addWatch(state,delta)))return;
  if(now.valid&&due(state))offer();
 }
 for(const type of ['play','pause','seeking','seeked','ratechange','loadedmetadata','emptied','waiting','stalled','ended','error'])player.addEventListener(type,()=>{previous=null});
 document.addEventListener('visibilitychange',()=>{previous=null;markVisible()});
 window.addEventListener('pageshow',()=>{removeCard();refresh()});
 window.addEventListener('pagehide',()=>{previous=null;removeCard()});
 refresh();setInterval(sample,500);
})()
