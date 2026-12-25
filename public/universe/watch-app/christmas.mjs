// One-time, adult-only Christmas Day greeting. December 25 in America/Chicago
// is 06:00 UTC Dec 25 through (but not including) 06:00 UTC Dec 26, 2026.
const START=Date.UTC(2026,11,25,6), END=Date.UTC(2026,11,26,6);
const ADULT_PATHS=new Set(['/','/watch','/universe/tv.html']);
export const isChristmasDay=now=>Number.isFinite(now)&&now>=START&&now<END;
export function mountChristmasGreeting({document:doc,pathname,now=()=>Date.now(),schedule=globalThis.setTimeout,cancel=globalThis.clearTimeout,window:win}){
 if(!ADULT_PATHS.has(pathname))return ()=>{};
 const hero=doc.getElementById('watch-app-hero');
 if(!hero?.parentElement)return ()=>{};
 let banner=null,timer=null;
 const refresh=()=>{
  if(timer!==null){cancel(timer);timer=null;}
  const at=now();
  if(isChristmasDay(at)){
   if(!banner){
    banner=doc.createElement('aside');banner.className='watch-christmas-greeting';banner.setAttribute('aria-label','Christmas greeting');
    const star=doc.createElement('span');star.className='watch-christmas-star';star.setAttribute('aria-hidden','true');star.textContent='✦';
    const text=doc.createElement('p'),strong=doc.createElement('strong');strong.textContent='Merry Christmas from Lityfied Studio.';
    text.append(strong,doc.createTextNode(' Wishing you peace, joy and a little more light. Stay LIT.'));
    banner.append(star,text);hero.before(banner);
   }
   timer=schedule(refresh,Math.min(END-at,60000));
  }else{
   banner?.remove();banner=null;
   if(Number.isFinite(at)&&at<START)timer=schedule(refresh,Math.min(START-at,60000));
  }
 };
 const visibility=()=>{if(!doc.hidden)refresh();};
 refresh();doc.addEventListener('visibilitychange',visibility);win?.addEventListener('pageshow',refresh);
 return ()=>{if(timer!==null)cancel(timer);banner?.remove();doc.removeEventListener('visibilitychange',visibility);win?.removeEventListener('pageshow',refresh);};
}
