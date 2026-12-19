(() => {
  'use strict';
  const p=window.ArchitectProgress, container=document.getElementById('architect-trial-list'), rank=document.getElementById('architect-trial-rank');
  const text=(tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
  document.querySelectorAll('[data-architect-action]').forEach(button=>{
    button.addEventListener('click',()=>{
      const id=button.dataset.architectAction, status=button.nextElementSibling;
      const existing=p.read().ids.includes(id);
      status.textContent=p.record(id)?(existing?'Already recorded on this browser.':'+20 local XP saved.'):'Browser storage unavailable; no XP saved.';
    });
  });
  if(!container || !rank)return;
  function render(){
    const {available,ids}=p.read(), earned=new Set(ids), current=p.ranks.filter(([min])=>min<=p.objectiveCount(ids)).at(-1);
    const stage=p.stageFor(ids), xp=p.scoreFor(ids);
    rank.textContent=available?`Stage ${p.stages.indexOf(stage)+1}: ${stage[1]} · ${xp} XP · ${p.objectiveCount(ids)}/${Object.keys(p.labels).length-1} objectives · ${current[2]} trail`:'Browser storage unavailable. Local trials cannot be saved.';
    container.replaceChildren();
    p.sectors.forEach((name,index)=>{
      const list=document.createElement('ul');
      p.challenges.forEach(([id,label])=>list.append(text('li',`${earned.has(`runner:${index}:${id}`) ? 'Earned' : 'Not yet earned'}: ${label}`)));
      container.append(text('h3',name),list);
    });
    for(const id of ['watch:vespera-ended','codex:cosmic-read','quest:guided-reflection','reader:gnosis']) container.append(text('p',`${earned.has(id)?'Earned':'Not yet earned'}: ${p.labels[id]}`));
  }
  window.addEventListener('storage',e=>{if(e.key===p.key||e.key===null)render();});
  window.addEventListener('architectprogress',render);
  window.addEventListener('pageshow',render);
  render();
})();
