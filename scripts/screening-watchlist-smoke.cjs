const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const get=f=>fs.readFileSync(path.join(__dirname,'../public/universe',f),'utf8');
const page=get('tv.html'),source=get('screening-watchlist.js');
assert.match(page,/id="watchlist-app"[^>]*hidden/);
assert.ok(!/\b(?:sendBeacon|fetch|XMLHttpRequest|sessionStorage)\b/.test(source));
assert.ok(!source.includes('xc50262')&&!source.includes('Glowville'));
assert.ok(page.includes('Playback saving is off on this page'));
function mount(reject=false){
 class El{constructor(){this.listeners={};this.children=[];this.value='all';this.hidden=true;}setAttribute(){}addEventListener(k,v){this.listeners[k]=v;}append(...items){for(const item of items){item.parentElement=this;this.children.push(item);}}replaceChildren(){this.children=[];}focus(){this.focused=true;}remove(){this.parentElement.children=this.parentElement.children.filter(x=>x!==this);}
 get nextElementSibling(){return this.parentElement.children[this.parentElement.children.indexOf(this)+1];}
 get previousElementSibling(){return this.parentElement.children[this.parentElement.children.indexOf(this)-1];}
 querySelector(){return this.children[1];}}
 const ids=['watchlist-app','watchlist-format','watchlist-picks','watchlist-saved','watchlist-remember','watchlist-clear','watchlist-status'];
 const n=Object.fromEntries(ids.map((id,i)=>[id,new El()]));
 const area=page.slice(page.indexOf('id="screening-cards"'),page.indexOf('id="watchlist-app"'));
 const cards=[...area.matchAll(/<article\b[^>]*data-screening-id="([^"]+)"[^>]*data-screening-format="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map(([,id,format,html])=>{
  const title=html.match(/<h3[^>]*>(.*?)<\/h3>/)[1].replace(/<[^>]+>/g,''),href=html.match(/<a\b[^>]*href="([^"]+)"/)[1];
  return {dataset:{screeningId:id,screeningFormat:format},querySelector(sel){return sel==='h3'?{textContent:title}:{getAttribute:()=>href};}};
 });
 n['screening-cards']={querySelectorAll:()=>cards};
 let raw=null,writes=0;
 const storage={getItem:()=>raw,setItem:(_,v)=>{writes++;if(reject)throw Error();raw=v;},removeItem:()=>{if(reject)throw Error();raw=null;}};
 vm.runInNewContext(source,{document:{getElementById:id=>n[id],createElement:()=>new El()},localStorage:storage});
 return {n,raw:()=>raw,writes:()=>writes};
}
const a=mount(), n=a.n,picks=n['watchlist-picks'],saved=n['watchlist-saved'],toggle=n['watchlist-remember'];
assert.equal(picks.children.length,13);
n['watchlist-format'].value='essay';n['watchlist-format'].listeners.change();assert.equal(picks.children.length,3);
const add=picks.children[0].children[1];add.listeners.click();add.listeners.click();assert.equal(saved.children.length,1);
assert.equal(a.writes(),0);assert.equal(a.raw(),null);
toggle.checked=true;toggle.listeners.change();assert.deepEqual(JSON.parse(a.raw()),{enabled:true,ids:['mirror']});
toggle.checked=false;toggle.listeners.change();assert.equal(a.raw(),null);assert.equal(saved.children.length,1);
saved.children[0].children[1].listeners.click();assert.equal(saved.children[0].textContent,'No saved titles yet.');assert.ok(n['watchlist-clear'].focused);
const b=mount(true),t=b.n['watchlist-remember'];t.checked=true;t.listeners.change();assert.equal(t.checked,false);assert.match(b.n['watchlist-status'].textContent,/Could not save/);assert.equal(b.n['watchlist-app'].hidden,false);
console.log('Watchlist passed: 13 public suggestions, filter, deduplication, opt-in, deletion, and storage failure fallback.');
