/* Adult-only, device-local challenge ledger. No authority outside this browser. */
(function (root) {
  'use strict';
  // Defense in depth: no adapter or storage access on any family surface.
  const route=String(root.location?.pathname||'');
  if(/(?:glowville|lil-lit|lantern-valley|family|classroom|educator)/i.test(route))return;
  const key = 'lityfied.architect-progress.v1';
  const storage=Object.freeze({
    read:()=>root.localStorage.getItem(key),
    write:value=>root.localStorage.setItem(key,value)
  });
  const sectors = Object.freeze(['Relay Crossing', 'Rain Vault', 'Glass Mile', 'Veil Market', 'Seventh Gate']);
  const challenges = Object.freeze([['finish','Reach the exit'],['signals','Collect every signal'],['clean','Finish with no hits'],['flow','Finish without missing two successive signals']].map(Object.freeze));
  const labels = Object.fromEntries(sectors.flatMap((sector,index) => challenges.map(([id,label]) => [`runner:${index}:${id}`, `${sector}: ${label}`])));
  Object.assign(labels, {'watch:vespera-ended': 'Complete Vespera and the Seventh Window','codex:cosmic-read':'Read the Cosmic Codex','quest:guided-reflection':'Complete the guided 21-Day Quest reflection','reader:gnosis':'Claim the Lit Gnosis reader welcome bonus'});
  Object.freeze(labels);
  const ranks = Object.freeze([[0,'Initiate','Outer Ring Violet'],[4,'Signal Scout','Relay Gold'],[8,'Veil Navigator','Rain Cyan'],[14,'Boundary Keeper','Ember Red'],[20,'Continuum Architect','Citadel White']].map(Object.freeze));
  const stages = Object.freeze([[0,'The Programmed'],[100,'Signal Seeker'],[200,'Illusion Breaker'],[400,'Sovereign Architect']].map(Object.freeze));
  const xpPerObjective = 20;
  const objectiveCount = ids => ids.filter(id=>id!=='reader:gnosis').length;
  const scoreFor = ids => [...new Set(ids.filter(id=>Object.hasOwn(labels,id)))].reduce((n,id)=>n+(id==='reader:gnosis'?75:xpPerObjective),0);
  const stageFor = value => stages.filter(([xp])=>xp<=(Array.isArray(value)?scoreFor(value):value*xpPerObjective)).at(-1);
  const allowed = id => typeof id === 'string' && Object.hasOwn(labels,id);
  function read() {
    try {
      const raw = storage.read();
      const ids = raw && raw.length < 4096 ? JSON.parse(raw) : [];
      return { available:true, ids:Array.isArray(ids) ? [...new Set(ids.filter(allowed))] : [] };
    } catch { return { available:false, ids:[] }; }
  }
  function record(...ids) {
    const saved = read();
    if(!saved.available || !ids.every(allowed)) return false;
    const next = [...new Set([...saved.ids, ...ids])];
    if(next.length === saved.ids.length) return true;
    try { storage.write(JSON.stringify(next)); root.dispatchEvent(new Event('architectprogress')); return true; }
    catch { return false; }
  }
  // Only an authenticated, explicitly opted-in adult account may provide a cloud hook.
  // Local objective IDs are not entitlements, proof of achievement, or payment credentials.
  async function sync(cloud){
    if(!['lityfied.com','www.lityfied.com'].includes(root.location?.hostname)||root.location?.pathname!=='/universe/passport.html'||!cloud||typeof cloud.pull!=='function'||typeof cloud.push!=='function')return false;
    try{
      const before=read(); if(!before.available)return false;
      const remote=await cloud.pull();
      if(!Array.isArray(remote)||remote.length>Object.keys(labels).length||!remote.every(allowed))return false;
      const union=[...new Set([...before.ids,...remote])];
      await cloud.push(union);
      return record(...union);
    }catch{return false;}
  }
  root.ArchitectProgress = Object.freeze({key,sectors,challenges,labels,ranks,stages,xpPerObjective,objectiveCount,scoreFor,stageFor,read,record,sync});
})(window);
