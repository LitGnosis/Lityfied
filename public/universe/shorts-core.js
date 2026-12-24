/* Reviewed first-party releases only; these are distinct short films, not consecutive episodes. */
(function(){
'use strict';
const titles=Object.freeze([
 Object.freeze({id:'borrowed-door',title:'The Borrowed Door',kind:'Animated fantasy',duration:34,poster:'/universe/studio-front/borrowed-door-poster.webp',mp4:'/universe/the-borrowed-door.mp4',manifest:'/universe/hls/borrowed-door/master.m3u8',variants:Object.freeze({240:'/universe/hls/borrowed-door/240p.m3u8',360:'/universe/hls/borrowed-door/360p.m3u8'}),en:'/universe/the-borrowed-door-en.vtt',es:'/universe/the-borrowed-door-es.vtt',page:'/universe/watch-borrowed-door.html',synopsis:'In Vesper Span, a door opens for a memory. A traveler must decide whether to give away a song before crossing.'}),
 Object.freeze({id:'vespera-seventh-window',title:'Vespera and the Seventh Window',kind:'Friday Lore 01',duration:60,poster:'/universe/friday-lore/vespera-and-the-seventh-window/poster.jpg',mp4:'/universe/friday-lore/vespera-and-the-seventh-window/short.mp4',en:'/universe/friday-lore/vespera-and-the-seventh-window/en.vtt',es:'/universe/friday-lore/vespera-and-the-seventh-window/es.vtt',page:'/universe/watch-vespera-seventh-window.html',synopsis:'Vespera hears two voices at the gate and learns which one needs a light rather than a promise.'})
]);
const get=id=>titles.find(t=>t.id===id)||titles[0];
function adjacent(id,delta){const index=titles.findIndex(t=>t.id===id);return index>=0&&[1,-1].includes(delta)?titles[index+delta]||null:null;}
function countdown(deadline,now){return Math.max(0,Math.ceil((deadline-now)/1000));}
const api=Object.freeze({titles,get,adjacent,countdown});
if(typeof module==='object'&&module.exports)module.exports=api;
else window.LityfiedShorts=api;
})();
