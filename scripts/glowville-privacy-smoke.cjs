'use strict';
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../public');
const html=readFileSync(path.join(root,'glowville-game.html'),'utf8');
const js=readFileSync(path.join(root,'glowville/realm.js'),'utf8');
const vendor=readFileSync(path.join(root,'glowville/aframe-v1.7.1.min.js'),'utf8');
assert.doesNotMatch(html,/https?:|<a-text|<script>|unsafe-eval/);
assert.doesNotMatch(vendor,/new Function\s*\(/);
assert.ok(vendor.includes('function d(t){return function(){return this["_"+t]}}'));
assert.match(html,/connect-src 'none'/);assert.match(html,/font-src 'none'/);
assert.match(html,/laser-controls="hand: right; model: false"/);
assert.match(html,/src="\/glowville\/aframe-v1\.7\.1\.min\.js"/);
assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|localStorage|sessionStorage/);
function smoke(frame){
 const elements={},calls=[],waiting=[];
 function item(tag){return {tag,children:[],attributes:{},classList:{add(){},remove(){},toggle(){}},append(n){this.children.push(n)},appendChild(n){this.children.push(n)},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,v){this[k]=v}};}
 const d={createElement:item,getElementById:id=>elements[id]||(elements[id]=item(id))};
 const window=frame?{AFRAME:{THREE:{},registerComponent:(name,options)=>calls.push([name,options])}}:{};
 const scope={window,document:d,setTimeout:fn=>{waiting.push(fn);return fn},clearTimeout:()=>{}};
 vm.runInNewContext(js,scope);
 assert.equal(elements.friends.children.length,5);
 for(const b of elements.friends.children)b.onclick();
 assert.match(elements.star.textContent,/5 of 5/);
 elements.again.onclick();assert.match(elements.star.textContent,/0 of 5/);
 elements.breathe.onclick();for(let i=0;i<8;i++)waiting.shift()();
 assert.match(elements.message.textContent,/normal breaths/);assert.equal(elements.breathe.disabled,false);
 const spheres=elements.islands.children.filter(e=>e.tag==='a-sphere');assert.equal(spheres.length,5);
 spheres[0].click();assert.match(elements.star.textContent,/1 of 5/);
 const labels=elements.islands.children.filter(e=>e.attributes['glowville-label']);assert.equal(labels.length,frame?5:0);
 if(frame){assert.equal(calls[0][0],'glowville-label');assert.match(String(calls[0][1].init),/CanvasTexture/);}
}
smoke(true);smoke(false);
console.log('Glowville static privacy and scene/fallback interaction smoke passed.');
