'use strict';
globalThis.ShadowRunnerCourse = (() => {
  const districts = Object.freeze(['grid','reservoir','garden','foundry']);
  const segment = (seed, chapter) => {
    if (!Number.isSafeInteger(chapter) || chapter < 0) throw new RangeError('Invalid segment');
    const interval = Math.max(.68, .96 - chapter * .025);
    let state = ((seed >>> 0) ^ Math.imul(chapter + 1, 0x9e3779b1)) >>> 0 || 0x53524e52;
    const random = n => {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      return (state >>> 0) % n;
    };
    let lane = 1;
    const rows = Array.from({length:12}, (_, index) => {
      lane = Math.max(0, Math.min(2, lane + (index ? random(3)-1 : 0)));
      const actionCycle = index%6;
      const tile = (!index || index%3===0) ? 'S'
        : chapter>=2 && actionCycle===1 ? 'J'
        : chapter>=2 && actionCycle===2 ? 'D'
        : '.JDSS'[random(5)];
      const tiles = Array.from({length:3}, (_, side) => side===lane ? tile : random(5)<3 ? 'X' : '.');
      let drifter = null;
      if(chapter>0 && (index===4 || index===8 || (chapter>=3 && index===10))){
        const rivals=[0,1,2].filter(value=>value!==lane);
        const to=rivals[random(2)], from=rivals.find(value=>value!==to);
        tiles[to]='M';
        drifter={from,to,lock:.60};
      }
      return {lane, tiles:tiles.join(''),drifter};
    });
    return {interval, rows, district: districts[chapter%districts.length]};
  };
  return Object.freeze({segment});
})();
