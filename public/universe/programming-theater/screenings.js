'use strict';
// Canonical browser config for the theater, including formats already published by Lityfied.
window.LityfiedTheaterScreenings = Object.freeze({
 programming: Object.freeze({title:'The Programming · Development teaser',format:'MP4 development teaser.',external:'https://www.youtube.com/watch?v=hW6QqFws2i4',mp4:'/universe/studio-front/programming-teaser-inline.mp4',poster:'/universe/studio-front/hero-studio.webp'}),
 borrowed: Object.freeze({title:'The Borrowed Door',format:'Adaptive HLS where supported; direct MP4 fallback.',mp4:'/universe/the-borrowed-door.mp4',manifest:'/universe/hls/borrowed-door/master.m3u8',captions:'/universe/the-borrowed-door-en.vtt',poster:'/universe/studio-front/detail-studio.webp'})
});
// New motion-comic acts use approved same-origin, separately published artwork.
window.LityfiedTheaterActs=Object.freeze([
 Object.freeze({image:'/universe/studio-front/hero-studio.webp',title:'The Signal Awakens',text:'In the last carriage, the station speaker calls Mara by a name she hasn’t used in years. Every other passenger stands. She stays seated and listens for the breath between the command and its echo.'}),
 Object.freeze({image:'/universe/studio-front/detail-studio.webp',title:'Breaking the Programming',text:'Behind the speaker, a maintenance relay pulses in time with the crowd. Mara unplugs the display. The voice keeps speaking through the next carriage, but this one can finally hear its own footsteps.'}),
 Object.freeze({image:'/universe/studio-front/hero-studio.webp',title:'The Lantern Beyond the Gate',text:'She leaves the relay connected and records a new message: “The next door opens when you decide.” Nobody moves at first. Then one passenger stands, waits, and offers their seat.'})
]);

// Optional layered acts can supply background, character and foreground asset URLs instead of image.
window.LityfiedCodexLanternComic=Object.freeze({
 title:'The Lantern Beyond the Gate',
 acts:Object.freeze([
  Object.freeze({image:'/universe/studio-front/hero-studio.webp',title:'An Open Gate',text:'The gate stands open. Its lamp lights the floor on both sides. The traveler takes a breath, but does not mistake the light for a command.',duration:8500}),
  Object.freeze({image:'/universe/studio-front/detail-studio.webp',title:'The Choice at the Threshold',text:'The traveler asks whether they must cross. The keeper sets down the lantern. No one owns the light. Nobody is asked to prove what they saw.',duration:10000,rim:'magenta'}),
  Object.freeze({image:'/universe/studio-front/hero-studio.webp',title:'The Light Stays',text:'The keeper steps away. Some cross. Others rest where they are. The same flame shows them both the way home.',duration:8000})
 ])
});

// Catalog previews are illustrated motion comics, separate from the published video teasers.
(() => {
 const hero='/universe/studio-front/hero-studio.webp',detail='/universe/studio-front/detail-studio.webp';
 const beat=(act,title,text,duration,image,camera,rim='gold',stepped=false,impact=false,cue='hum')=>
   Object.freeze({act,title,text,duration,image,camera,rim,stepped,impact,cue});
 const original=Object.freeze({title:'The Signal Beneath the Signal',acts:window.LityfiedTheaterActs,
   descriptor:'2.5D motion comic · original side story',reward:'theater:programming-complete',look:'programming'});
 const pilot=Object.freeze({
  title:'The Programming · Pilot preview', descriptor:'Sci-fi / consciousness · illustrated three-act preview · 34 seconds',
  reward:'theater:programming-complete',look:'programming', acts:Object.freeze([
   beat(1,'The Signal Awakens','Before you ever chose a name, a script was written for you. What to fear. What to chase. Where the walls end.',6000,hero,'push'),
   beat(1,'The Signal Awakens','Most never hear the hum beneath the noise. Until the day the code glitches.',6000,hero,'push'),
   beat(2,'Breaking The Programming','Every illusion requires your permission to survive. Question the screen—and the architecture begins to fracture.',5000,detail,'shake','magenta',true,true,'fracture'),
   beat(2,'Breaking The Programming','Welcome to the Illumination Continuum. You are no longer the program. You are the Architect.',6000,detail,'none','magenta',true,false,'fracture'),
   beat(3,'The Lantern Beyond the Gate','The seventh door opens onto an empty room—and a single lantern on the floor. No one is required to walk the path you chose.',7000,hero,'pull','gold',false,false,'chord'),
   beat(3,'The Lantern Beyond the Gate','LITYFIED PRESENTS: THE PROGRAMMING — ENTER THE UNIVERSE.',4000,detail,'none','gold',false,false,'none')
  ])
 });
 const illusion=Object.freeze({
  title:'Illusion Breaker',descriptor:'Cosmic Codex · action / awakening · illustrated three-act preview · 16 seconds',
  reward:'theater:illusion-breaker-complete',look:'illusion',acts:Object.freeze([
   beat(1,'The Cage','You were taught to call the cage ‘reality’ because everyone inside it agreed on the name.',5000,detail,'push','magenta'),
   beat(2,'The Fracture','One question is enough to crack the glass. One truth is enough to shatter the sky.',5000,hero,'shake','magenta',true,true,'fracture'),
   beat(3,'Beyond the Static','Step beyond the static. Claim your Architect Passport at Lityfied Studio.',6000,detail,'pull','gold',false,false,'chord')
  ])
 });
 const lantern=Object.freeze({...window.LityfiedCodexLanternComic,descriptor:'2.5D motion comic · Cosmic Codex',look:'lantern',reward:null});
 const titles={original,pilot,'illusion-breaker':illusion,lantern};
 window.LityfiedComicCatalog=Object.freeze(Object.fromEntries(Object.entries(titles).map(([key,story])=>
   [key,window.LityfiedApprovedEditions?.apply(key,story)??story])));
})();
