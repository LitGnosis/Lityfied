/* Opt-in release allowlist. Adding an asset to public/ never adds it to an episode. */
(() => {
 'use strict';
 const approved = Object.freeze({
  "pilot": {
    "rightsReceipt": "Lityfied original artwork and narration - owner release Dec 19 2026",
    "qaReceipt": "Programming preview - 6 voice tracks, 4 shots, and captions",
    "beats": {
      "1": {
        "character": "/media/episodes/the-programming/vespera-closeup-484c19b0a2d902cb.webp",
        "voice": "/media/audio/the-programming/pilot-beat-1-voice-40db2da46c9c1288.mp3",
        "captions": [
          {
            "start": 0,
            "end": 6000,
            "text": "Before you ever chose a name, a script was written for you. What to fear. What to chase. Where the walls end."
          }
        ]
      },
      "3": {
        "background": "/media/episodes/the-programming/citadel-bg-bafc43dd716984df.webp",
        "voice": "/media/audio/the-programming/pilot-beat-3-voice-41ad5c690efd6422.mp3",
        "captions": [
          {
            "start": 0,
            "end": 5000,
            "text": "Every illusion requires your permission to survive. Question the screen\u2014and the architecture begins to fracture."
          }
        ]
      },
      "5": {
        "background": "/media/episodes/the-programming/lantern-gate-17989429ea02c538.webp",
        "voice": "/media/audio/the-programming/pilot-beat-5-voice-5f02ac897a3d87a6.mp3",
        "captions": [
          {
            "start": 0,
            "end": 7000,
            "text": "The seventh door opens onto an empty room\u2014and a single lantern on the floor. No one is required to walk the path you chose."
          }
        ]
      },
      "2": {
        "voice": "/media/audio/the-programming/pilot-beat-2-voice-d85feaf497413e1b.mp3",
        "background": "/media/episodes/the-programming/citadel-bg-bafc43dd716984df.webp",
        "captions": [
          {
            "start": 0,
            "end": 6000,
            "text": "Most never hear the hum beneath the noise. Until the day the code glitches."
          }
        ]
      },
      "4": {
        "voice": "/media/audio/the-programming/pilot-beat-4-voice-fcbd0cee29851b8c.mp3",
        "background": "/media/episodes/the-programming/illusion-breaker-05009fa8ddcb1c99.webp",
        "captions": [
          {
            "start": 0,
            "end": 6000,
            "text": "Welcome to the Illumination Continuum. You are no longer the program. You are the Architect."
          }
        ]
      },
      "6": {
        "voice": "/media/audio/the-programming/pilot-beat-6-voice-551cac3f753ce773.mp3",
        "background": "/media/episodes/the-programming/lantern-gate-17989429ea02c538.webp",
        "captions": [
          {
            "start": 0,
            "end": 4000,
            "text": "LITYFIED PRESENTS: THE PROGRAMMING \u2014 ENTER THE UNIVERSE."
          }
        ]
      }
    },
    "artwork": {
      "/media/episodes/the-programming/vespera-closeup-484c19b0a2d902cb.webp": {
        "width": 1920,
        "height": 1080
      },
      "/media/episodes/the-programming/citadel-bg-bafc43dd716984df.webp": {
        "width": 1920,
        "height": 1080
      },
      "/media/episodes/the-programming/lantern-gate-17989429ea02c538.webp": {
        "width": 1920,
        "height": 1080
      },
      "/media/episodes/the-programming/illusion-breaker-05009fa8ddcb1c99.webp": {
        "width": 1920,
        "height": 1080
      }
    },
    "audio": {
      "/media/audio/the-programming/pilot-beat-1-voice-40db2da46c9c1288.mp3": {
        "durationMs": 5904
      },
      "/media/audio/the-programming/pilot-beat-2-voice-d85feaf497413e1b.mp3": {
        "durationMs": 4989
      },
      "/media/audio/the-programming/pilot-beat-3-voice-41ad5c690efd6422.mp3": {
        "durationMs": 4885
      },
      "/media/audio/the-programming/pilot-beat-4-voice-fcbd0cee29851b8c.mp3": {
        "durationMs": 5878
      },
      "/media/audio/the-programming/pilot-beat-5-voice-5f02ac897a3d87a6.mp3": {
        "durationMs": 6870
      },
      "/media/audio/the-programming/pilot-beat-6-voice-551cac3f753ce773.mp3": {
        "durationMs": 3370
      }
    }
  }
});
 const safe = (value, pattern) => typeof value==='string' && value.length<=240 && !value.includes('..') && !/[\u0000-\u0020\u007f]/.test(value) && pattern.test(value);
 const image = path=>safe(path,/^\/media\/(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/i);
 const audio = path=>safe(path,/^\/media\/audio\/(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:mp3|wav|ogg|m4a)$/i);
 const record = value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const get = (object,key)=>record(object)&&Object.hasOwn(object,key)?object[key]:undefined;
 const receipt = value=>typeof value==='string'&&Boolean(value.trim())&&value.length<=100&&!/[\u0000-\u001f\u007f]/.test(value);
 const keys = ['background','character','foreground'];
 const dim = n=>Number.isInteger(n)&&n>=32&&n<=8192;
 function captionList(list,duration){
  if(!Array.isArray(list)||list.length>100)return [];
  let previousEnd=0;
  const entries=[];
  for(const c of list){
   if(!record(c)||!Number.isInteger(c.start)||!Number.isInteger(c.end)||c.start<previousEnd||c.end<=c.start||c.end>duration||
      typeof c.text!=='string'||!c.text.trim()||c.text.length>1200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(c.text))return [];
   previousEnd=c.end;entries.push(Object.freeze({start:c.start,end:c.end,text:c.text}));
  }
  return Object.freeze(entries);
 }
 function apply(key,story){
  const entry=get(approved,key);
  if(!record(entry)||!receipt(entry.rightsReceipt)||!receipt(entry.qaReceipt)||!record(entry.beats))return story;
  let layered=false, native=false, captions=false;
  const acts=story.acts.map((beat,i)=>{
   const item=get(entry.beats,String(i+1));
   if(!record(item))return beat;
   const next={...beat};
   let size=null, anyLayer=false;
   const artMeta={};
   for(const layer of keys){
    const path=get(item,layer), meta=image(path)?get(entry.artwork,path):null;
    if(!record(meta)||!dim(meta.width)||!dim(meta.height)||meta.width*meta.height>32e6)continue;
    // Registered layers must share the same authored canvas.
    if(size&&(size.width!==meta.width||size.height!==meta.height))continue;
    size??={width:meta.width,height:meta.height};
    next[layer]=path;
    artMeta[layer]=Object.freeze({...size,fallback:layer==='background'?(beat.background??beat.image):beat[layer]});
    anyLayer=true;
   }
   if(anyLayer){next.approvedArtwork=Object.freeze(artMeta);layered=true;}
   for(const track of ['voice','score']){
    const path=get(item,track), meta=audio(path)?get(entry.audio,path):null;
    const length=meta?.durationMs;
    if(!Number.isInteger(length)||length<50||length>(beat.duration??12000)+250)continue;
    next[track]=path;next[track+'DurationMs']=length;native=true;
   }
   const timed=captionList(get(item,'captions'),beat.duration??12000);
   if(timed.length){next.captions=timed;captions=true;}
   return Object.freeze(next);
  });
  if(!layered&&!native&&!captions)return story;
  return Object.freeze({...story,acts:Object.freeze(acts),edition:Object.freeze({layered,native,captions})});
 }
 window.LityfiedApprovedEditions=Object.freeze({apply,audio});
})();
