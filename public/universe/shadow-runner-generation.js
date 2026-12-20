'use strict';
globalThis.ShadowRunnerCourse = (() => {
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
      const tile = !index || index%3===0 ? 'S' : '.JDSS'[random(5)];
      const tiles = Array.from({length:3}, (_, side) => side===lane ? tile : random(5)<3 ? 'X' : '.');
      return {lane, tiles:tiles.join('')};
    });
    return {interval, rows, district: chapter%2 ? 'reservoir' : 'grid'};
  };
  return Object.freeze({segment});
})();
