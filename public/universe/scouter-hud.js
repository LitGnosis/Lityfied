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

  const inviteActions=make('section','','scouter-invite');
  inviteActions.setAttribute('aria-label','Invite another traveler');
  const invite=make('button','Summon Another Traveler (+50 XP)','scouter-invite-button');invite.type='button';
  const inviteNote=make('p','Your first completed share or copy earns +50 local XP. No referral analytics or recipient tracking.','scouter-invite-note');
  const inviteStatus=make('p','','scouter-invite-status');inviteStatus.setAttribute('role','status');
  const manual=make('label','Copy this invite link manually');
  manual.hidden=true;
  const manualValue=make('input');manualValue.type='url';manualValue.readOnly=true;
  manual.append(manualValue);inviteActions.append(invite,inviteNote,manual,inviteStatus);details.append(inviteActions);
  const tokenKey='lityfied.scouter.invite.v1';
  const localToken=()=>{
    try{const prior=w.localStorage.getItem(tokenKey);return /^[0-9a-f]{24}$/.test(prior||'')?prior:'';}catch{return '';}
  };
  const inviteURL=()=>{
    let token=localToken();
    if(!token)try{
      if(!sc.read().available)throw Error();
      token=Array.from(w.crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
      w.localStorage.setItem(tokenKey,token);
    }catch{token='';}
    return 'https://lityfied.com/?ref=architect'+(token?'#invite-'+token:'');
  };
  let sharing=false;
  invite.addEventListener('click',async()=>{
    if(sharing)return;
    sharing=true;invite.setAttribute('aria-busy','true');inviteStatus.textContent='';manual.hidden=true;
    const url=inviteURL();
    const shareEnd=action=>{
      const granted=sc.claimInvite('share');
      inviteStatus.textContent=action+(granted?' +50 XP saved on this browser.':
        sc.inviteClaimed('share')?' This browser already claimed its invite bonus.':' XP could not be saved on this browser.');
    };
    try{
      if(typeof w.navigator.share==='function'){
        try{await w.navigator.share({title:'Lityfied Studio',text:'Enter the Illumination Continuum.',url});shareEnd('Share accepted by your browser.');return;}
        catch(error){if(error?.name==='AbortError'){inviteStatus.textContent='Share canceled. No XP was awarded.';return;}}
      }
      if(w.navigator.clipboard?.writeText)try{await w.navigator.clipboard.writeText(url);shareEnd('Invite link copied.');return;}catch{/* show manual fallback */}
      manualValue.value=url;manual.hidden=false;manualValue.focus();manualValue.select();
      inviteStatus.textContent='Copy the link manually. No XP was awarded.';
    }finally{sharing=false;invite.removeAttribute('aria-busy');}
  });
  if(w.location.pathname==='/'||w.location.pathname==='/index.html')try{
    const currentURL=new URL(w.location.href),refs=currentURL.searchParams.getAll('ref');
    // The random self-check stays in the fragment, not the HTTP query string.
    const fragment=currentURL.hash;
    const match=/^#invite-([0-9a-f]{24})$/.exec(fragment);
    const valid=refs.length===1&&refs[0]==='architect'&&(!fragment.startsWith('#invite-')||match);
    if(valid&&(!match||match[1]!==localToken())&&sc.claimInvite('welcome')){
      const welcome=make('p','You were summoned to the Illumination Continuum. +10 starting XP saved on this browser.','scouter-welcome');
      welcome.setAttribute('role','status');bar.prepend(welcome);
      try{currentURL.searchParams.delete('ref');if(match)currentURL.hash='';w.history.replaceState(w.history.state,'',currentURL);}catch{/* bonus is still saved */}
    }
  }catch{/* malformed or unavailable referral state is not rewarded */}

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
    invite.textContent=a.available&&!sc.inviteClaimed('share',a)?'Summon Another Traveler (+50 XP)':'Summon Another Traveler';
    inviteNote.textContent=!a.available?'You can share, but local XP storage is unavailable.':
      sc.inviteClaimed('share',a)?'One-time invite bonus already claimed in this browser.':'Your first completed share or copy earns +50 local XP. No referral analytics or recipient tracking.';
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
    resetForm.querySelector('[role=status]').textContent=sc.reset()?'Scouter XP cleared. Legacy progress and the one-time invite limit were not changed.':'Scouter progress could not be cleared.';
    consent.checked=false;
  });
  for(const ev of ['lityfiedscouter','architectprogress','pageshow'])w.addEventListener(ev,paint);
  w.addEventListener('storage',e=>{if(e.key===null||e.key===sc.key||e.key===w.ArchitectProgress?.key)paint();});
  paint();
})(window,document);
