(function(w,d){
  'use strict';
  const routes=new Set(['/','/index.html','/watch','/play','/codex','/universe/arcade.html','/universe/tv.html','/universe/passport.html','/universe/cosmic-codex.html','/universe/theater.html','/universe/signal-theater.html','/signal-theater','/universe/gnosis-core.html','/gnosis-core','/universe/programming-theater/index.html','/universe/programming-theater','/universe/illumination-core.html']);
  if(!routes.has(w.location.pathname.replace(/\/$/,'')||'/')||!w.LityfiedScouter)return;
  const sc=w.LityfiedScouter;
  function make(tag,txt,cls){
    const e=d.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;
  }
  const bar=make('aside','','scouter-hud');
  bar.setAttribute('aria-label','Scouter progress');
  const stat=make('span','','scouter-stat');
  stat.setAttribute('role','status');
  const passport=make('a','Passport');passport.href='/universe/passport.html#scouter-passport';
  const codex=make('a','Cosmic Codex');codex.href='/universe/cosmic-codex.html';
  const visor=make('details','','scouter-visor');
  const header=make('summary');header.append(make('strong','◈ Scouter','scouter-brand'),stat);
  const power=make('p','','scouter-power'), meter=make('progress'), nextLabel=make('p','','scouter-next');
  meter.setAttribute('aria-label','Progress toward the next Scouter rank');
  const details=make('div','','scouter-visor-body');
  details.append(power,meter,nextLabel,passport,codex);
  visor.append(header,details);bar.append(visor);
  const mount=d.querySelector('[data-scouter-hud]'),main=d.querySelector('main');
  if(mount)mount.append(bar);else if(main)main.before(bar);else d.body.prepend(bar);

  const cards=d.querySelector('[data-scouter-milestones]');
  const dayList=d.querySelector('[data-scouter-days]');
  const questStatus=d.querySelector('[data-scouter-quest-status]');
  const resetForm=d.querySelector('[data-scouter-reset]');
  const rewardNotes=[
    'Opening trial: Before naming what a signal means, describe exactly what you heard. Use one sentence without interpretation.',
    'Archive file · The First Signal. It was not the loudest frequency on the line. It was the first one that stopped long enough to hear who answered. Compare two recordings of the same summons. Mark what repeats and what changes.',
    'Cipher‑9’s reconstruction. Draw an arrow from a source to its intended audience. Change the source and keep the wording. Does your confidence change?',
    'Midas‑Zero’s commons brief. Sketch how two strangers could share a useful resource, decline without penalty, and verify who bears the cost.'
  ];
  const quest=[
    'Notice a signal','Name one assumption','Find a second source','Describe an ordinary object from memory','Distinguish a claim from its proof','Find a missing point of view','Review what changed your mind',
    'Name a specific limit','Write a respectful no','Offer one bounded favor','Distinguish a favor from a debt','Ask before offering help','Leave room for a different answer','Review one limit that served you',
    'List the real costs of a free offer','Design a useful fallback','Name who bears a hidden cost','Offer two viable choices','Repair an avoidable mistake','Hand off a useful tool','Build something others can change'
  ];
  if(dayList){
    sc.days.forEach((id,i)=>{
      const li=make('li'), label=make('label','','scouter-day'), cb=make('input');
      cb.type='checkbox'; cb.value=id;
      label.append(cb,make('span','Day '+String(i+1).padStart(2,'0')+' · '+quest[i]));
      li.append(label);dayList.append(li);
      cb.addEventListener('change',()=>{
        if(!sc.setDay(id,cb.checked)){cb.checked=!cb.checked;questStatus.textContent='Could not save this day. Your browser may block local storage.';}
      });
    });
  }
  function paint(){
    const a=sc.read();
    stat.textContent=a.available?a.score+' Scouter XP · '+a.milestone[1]:'Scouter storage unavailable';
    if(a.available){
      const upcoming=sc.milestones.find(([score])=>score>a.score);
      power.textContent='Power level: '+(a.score*125+1000).toLocaleString();
      meter.max=upcoming?upcoming[0]-a.milestone[0]:1;
      meter.value=upcoming?a.score-a.milestone[0]:1;
      nextLabel.textContent=upcoming?(upcoming[0]-a.score)+' XP to '+upcoming[1]:'Highest Scouter stage reached.';
    }else{
      power.textContent='Power level unavailable.';
      meter.removeAttribute('value');nextLabel.textContent='';
    }
    meter.hidden=!a.available;
    if(cards){
      cards.replaceChildren(...sc.milestones.map(([target,label],i)=>{
        const ok=a.available&&a.score>=target;
        const li=make('li','','scouter-tier');
        li.append(make('strong',label+' · '+target+' XP'),make('p',ok?rewardNotes[i]:a.available?'Not earned yet.':'Unavailable on this browser.'));
        if(ok&&target===100){
          const link=make('a','Download Sovereign Orbit wallpaper (2560 × 1440 SVG)');
          link.href='/universe/scouter-rewards/sovereign-orbit-wallpaper.svg';
          link.setAttribute('download','Lityfied-Sovereign-Orbit.svg');
          li.append(link);
        }
        return li;
      }));
      const legacy=d.querySelector('[data-scouter-legacy]');
      if(legacy)legacy.textContent=a.legacyXP===null?'Legacy Architect XP is not available here.':'Legacy Architect XP: '+a.legacyXP+' (shown separately, not added to Scouter XP).';
    }
    if(dayList){
      for(const cb of dayList.querySelectorAll('input')){cb.checked=a.ids.includes(cb.value);cb.disabled=!a.available;}
      questStatus.textContent=a.available?a.ids.filter(id=>sc.days.includes(id)).length+' of 21 days checked on this browser.':'This checklist cannot save in this browser.';
    }
  }
  if(resetForm)resetForm.addEventListener('submit',e=>{
    e.preventDefault();
    const consent=resetForm.querySelector('input');
    if(!consent.checked)return;
    resetForm.querySelector('[role=status]').textContent=sc.reset()?'Scouter progress cleared. Legacy progress was not changed.':'Scouter progress could not be cleared.';
    consent.checked=false;
  });
  for(const ev of ['lityfiedscouter','architectprogress','pageshow'])w.addEventListener(ev,paint);
  w.addEventListener('storage',e=>{if(e.key===null||e.key===sc.key||e.key===w.ArchitectProgress?.key)paint();});
  paint();
})(window,document);
