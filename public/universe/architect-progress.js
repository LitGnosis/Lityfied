/* Adult-only, device-local challenge ledger. No authority outside this browser. */
(function (root) {
  'use strict';
  const key = 'lityfied.architect-progress.v1';
  const sectors = Object.freeze(['Relay Crossing', 'Rain Vault', 'Glass Mile', 'Veil Market', 'Seventh Gate']);
  const challenges = Object.freeze([['finish','Reach the exit'],['signals','Collect every signal'],['clean','Finish with no hits'],['flow','Finish without missing two successive signals']].map(Object.freeze));
  const labels = Object.fromEntries(sectors.flatMap((sector,index) => challenges.map(([id,label]) => [`runner:${index}:${id}`, `${sector}: ${label}`])));
  Object.assign(labels, {'watch:vespera-ended': 'Complete Vespera and the Seventh Window','codex:cosmic-read':'Read the Cosmic Codex','quest:guided-reflection':'Complete the guided 21-Day Quest reflection'});
  Object.freeze(labels);
  const ranks = Object.freeze([[0,'Initiate','Outer Ring Violet'],[4,'Signal Scout','Relay Gold'],[8,'Veil Navigator','Rain Cyan'],[14,'Boundary Keeper','Ember Red'],[20,'Continuum Architect','Citadel White']].map(Object.freeze));
  const stages = Object.freeze([[0,'The Programmed'],[100,'Signal Seeker'],[200,'Illusion Breaker'],[400,'Sovereign Architect']].map(Object.freeze));
  const xpPerObjective = 20;
  const stageFor = count => stages.filter(([xp])=>xp<=count*xpPerObjective).at(-1);
  const allowed = id => typeof id === 'string' && Object.hasOwn(labels,id);
  function read() {
    try {
      const raw = root.localStorage.getItem(key);
      const ids = raw && raw.length < 4096 ? JSON.parse(raw) : [];
      return { available:true, ids:Array.isArray(ids) ? [...new Set(ids.filter(allowed))] : [] };
    } catch { return { available:false, ids:[] }; }
  }
  function record(...ids) {
    const saved = read();
    if(!saved.available || !ids.every(allowed)) return false;
    const next = [...new Set([...saved.ids, ...ids])];
    if(next.length === saved.ids.length) return true;
    try { root.localStorage.setItem(key, JSON.stringify(next)); root.dispatchEvent(new Event('architectprogress')); return true; }
    catch { return false; }
  }
  root.ArchitectProgress = Object.freeze({key,sectors,challenges,labels,ranks,stages,xpPerObjective,stageFor,read,record});
})(window);
