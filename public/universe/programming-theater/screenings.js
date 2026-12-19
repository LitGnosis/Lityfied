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
