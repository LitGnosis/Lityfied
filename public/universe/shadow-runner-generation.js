'use strict';
globalThis.ShadowRunnerCourse = (() => {
  const districts = Object.freeze(['grid','reservoir','garden','foundry','dreamscape','shattered']);
  const powers=Object.freeze(['time','flight','shield','magnet','portal','double']);
  const segment = (seed, chapter, rooftop=false) => {
    if (!Number.isSafeInteger(chapter) || chapter < 0) throw new RangeError('Invalid segment');
    const interval = Math.max(.68, .96 - chapter * .025);
    let state = ((seed >>> 0) ^ Math.imul(chapter + 1, 0x9e3779b1) ^ (rooftop?0x4733aa01:0)) >>> 0 || 0x53524e52;
    const random = n => {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      return (state >>> 0) % n;
    };
    let lane = 1;
    const rows = Array.from({length:12}, (_, index) => {
      lane = Math.max(0, Math.min(2, lane + (index ? random(3)-1 : 0)));
      const actionCycle = index%6;
      const deckGap=chapter>=1 && index===(rooftop?5:7);
      const tile = deckGap?'P':(!index || index%3===0) ? 'S'
        : chapter>=2 && actionCycle===1 ? 'J'
        : chapter>=2 && actionCycle===2 ? 'D'
        : '.JDSS'[random(5)];
      const tiles = Array.from({length:3}, (_, side) => side===lane ? tile : deckGap?'G':random(5)<3 ? 'X' : '.');
      let drifter = null;
      if(!deckGap && chapter>0 && (index===4 || index===8 || (chapter>=3 && index===10))){
        const rivals=[0,1,2].filter(value=>value!==lane);
        const to=rivals[random(2)], from=rivals.find(value=>value!==to);
        tiles[to]='M';
        drifter={from,to,lock:.60};
      }
      const platform=deckGap?{from:lane===0?1:lane===2?1:(rooftop?0:2),to:lane,lock:.64}:null;
      // The outside optional wall ledge never replaces the generated safe lane.
      if(rooftop && chapter>=3 && index===6){
        const wallLane=lane===0?2:0;tiles[wallLane]='W';
      }
      const pickup=index===3 || index===9 ? powers[(chapter+(index===9?3:0))%powers.length]:null;
      return {lane,tiles:tiles.join(''),drifter,platform,pickup};
    });
    return {interval,rows,district:districts[chapter%districts.length],rooftop};
  };
  function dailySeed(utc){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(utc))throw new RangeError('Invalid UTC daily key');
    let n=2166136261;
    for(const value of utc)n=Math.imul(n^value.charCodeAt(0),16777619);
    return n>>>0;
  }
  return Object.freeze({segment,powers,districts,dailySeed});
})();
