'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const get=f=>fs.readFileSync(path.join(__dirname,'../public/universe',f),'utf8'),page=get('tv.html'),source=get('screening-filters.js');
// All actual screening articles are nested within three shelves after the premium Watch release.
const area=page.slice(page.indexOf('id="screening-cards"'),page.indexOf('id="watchlist-app"'));
const cards=[...area.matchAll(/<article\b[^>]*data-screening-id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map(([,id,html])=>({id,category:html.match(/<small[^>]*>(.*?)<\/small>/s)[1].trim(),title:html.match(/<h3[^>]*>(.*?)<\/h3>/s)[1].replace(/<[^>]+>/g,'').trim()}));
assert.deepEqual(cards.map(c=>c.id),['programming-episode-one','borrowed-door','vespera-seventh-window','cipher-9-pilot','lantern-signal','studio-ident','normal','cost-no-room-for-error','mirror','old-rule','thoughts','after-dark-friday','lore']);
assert.ok(cards.some(c=>c.title.includes('I Said Friday')));assert.ok(!cards.some(c=>/Glowville|Illusion Breaker/.test(c.title)));
function element(){return {events:{},value:'',textContent:'',hidden:true,addEventListener(k,f){this.events[k]=f;},focus(){this.focused=true;}};}
const dom=Object.fromEntries(['library-filters','screening-cards','library-search','library-category','library-clear','library-count'].map(n=>[n,element()]));
const fixtures=cards.map(row=>({title:row.title,get hidden(){return this._hidden;},set hidden(v){this._hidden=v;},querySelector(t){return {textContent:t==='small'?row.category:row.title};}}));
const shelves=[fixtures.slice(0,6),fixtures.slice(6,8),fixtures.slice(8)].map(items=>({hidden:false,row:{scrollLeft:20},querySelectorAll:()=>items,querySelector(){return this.row;}}));
dom['screening-cards'].querySelectorAll=sel=>sel==='article'?fixtures:shelves;
vm.runInNewContext(source,{document:{getElementById:id=>dom[id]}});
const s=dom['library-search'],c=dom['library-category'],status=dom['library-count'],titles=()=>fixtures.filter(a=>!a.hidden).map(a=>a.title);
assert.equal(titles().length,13);assert.equal(dom['library-filters'].hidden,false);
s.value='MÍRROR  nothing';s.events.input();assert.deepEqual(titles(),['The Mirror That Changed Nothing']);assert.equal(shelves.filter(x=>!x.hidden).length,1);
c.value='after dark short';c.events.change();assert.equal(titles().length,0);assert.match(status.textContent,/No titles match/);
let prevent=false;s.events.keydown({key:'Escape',preventDefault(){prevent=true;}});assert.equal(prevent,true);assert.deepEqual(titles(),['I Said Friday. Not Every Friday.']);
dom['library-clear'].events.click();assert.equal(titles().length,13);assert.equal(s.focused,true);assert.equal(shelves.filter(x=>!x.hidden).length,3);
assert.ok(!/\b(?:fetch|XMLHttpRequest|localStorage|sendBeacon|sessionStorage)\b/.test(source));assert.match(page,/id="library-filters"[^>]+hidden/);assert.match(page,/Playback saving is off on this page/);
console.log('13 actual screening cards: title/category filters, shelf visibility, reset/focus, no-results, no tracking and family separation passed.');
