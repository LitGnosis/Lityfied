export const offers = {
  skit: [29700, 'Viral Skit', '15–30 seconds, vertical master, captions and one revision'],
  anime: [79700, 'Anime / 3D Commercial', '30–60 seconds, storyboard, both formats, captions and two revisions'],
  franchise: [149700, 'Franchise Builder', '60–90 second hero, three cutdowns, character guide, storyboard, captions, both hero formats, two revisions and billboard mockup'],
  signal: [49900, 'Signal', 'Four 10s vertical loops, one approved set and one language'],
  orbit: [89900, 'Orbit', 'Four 15s vertical stories, two sets and two languages each'],
  continuum: [129900, 'Continuum', 'Four 20s stories, two formats and three languages each']
};
export const monthly = id => ['signal','orbit','continuum'].includes(id);
export const usd = cents => (cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export function quote(id, mode) {
  if(typeof id!=='string'||!Object.hasOwn(offers,id)||
    !(monthly(id)?['monthly']:['deposit','full']).includes(mode)) throw Error('Invalid plan');
  const [list,name,scope]=offers[id];
  const now=mode==='full'?Math.round(list*.95):mode==='deposit'?list/2:list;
  return {id,mode,name,scope,now,balance:mode==='deposit'?now:0,recurring:monthly(id)};
}
export function agencyCredit(collected,refunded=0) {
  if(![collected,refunded].every(n=>Number.isSafeInteger(n)&&n>=0)||refunded>collected) throw Error('Invalid amounts');
  return Math.round((collected-refunded)/5);
}
