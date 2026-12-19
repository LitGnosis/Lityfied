/* Separate adult, device-local entertainment progress. Not a membership or credential. */
(function (w) {
  'use strict';
  const key='lityfied.scouter.progress.v1';
  const socialBonusKey='lityfied.scouter.social-quiz.v1';
  const milestones=Object.freeze([[0,'Stage 1 · The Programmed'],[40,'Stage 2 · Signal Seeker'],[100,'Stage 3 · Illusion Breaker'],[200,'Stage 4 · Sovereign Architect']].map(Object.freeze));
  const dayId=i=>'quest:day-'+String(i).padStart(2,'0');
  const days=Object.freeze(Array.from({length:21},(_,i)=>dayId(i+1)));
  const inviteKinds=Object.freeze({share:'invite:share',welcome:'invite:welcome'});
  const retired=id=>id+':redeemed';
  const quizId='quiz:illumination-complete';
  const xp=Object.freeze(Object.fromEntries([
    ['theater:programming-complete',25],['theater:illusion-breaker-complete',25],['core:first-surge',30],
    [inviteKinds.share,50],[inviteKinds.welcome,10],[quizId,35],[retired(quizId),0],
    ...Object.values(inviteKinds).map(id=>[retired(id),0]),...days.map(id=>[id,20])
  ]));
  const allowed=id=>typeof id==='string'&&Object.hasOwn(xp,id);
  function legacyXP(){
    try {
      const v=w.ArchitectProgress?.read();
      const amount=w.ArchitectProgress?.xpPerObjective;
      return v?.available&&Array.isArray(v.ids)&&Number.isSafeInteger(amount)&&amount>0?(typeof w.ArchitectProgress.scoreFor==='function'?w.ArchitectProgress.scoreFor(v.ids):new Set(v.ids).size*amount):null;
    }catch{return null;}
  }
  function read(){
    try {
      const raw=w.localStorage.getItem(key);
      const data=raw===null?[]:(raw.length<=4096?JSON.parse(raw):null);
      if(!Array.isArray(data)||!data.every(allowed))throw Error('Invalid Scouter data');
      const ids=[...new Set(data)];
      const social = w.localStorage.getItem(socialBonusKey);
      const socialBonusClaimed = social === 'earned' || social === 'redeemed';
      const score=ids.reduce((n,id)=>n+xp[id],0)+(social === 'earned' ? 15 : 0);
      return {available:true,ids,score,socialBonusClaimed,milestone:milestones.filter(t=>t[0]<=score).at(-1),legacyXP:legacyXP()};
    }catch{return {available:false,ids:[],score:null,milestone:null,legacyXP:legacyXP()};}
  }
  function signal(){w.dispatchEvent(new Event('lityfiedscouter'));}
  function set(id,complete){
    if(!allowed(id)||typeof complete!=='boolean'||(!complete&&!days.includes(id)))return false;
    const a=read();
    if(!a.available)return false;
    const next=new Set(a.ids);
    if(complete)next.add(id);else next.delete(id);
    if(next.size===a.ids.length)return true;
    try{w.localStorage.setItem(key,JSON.stringify([...next]));signal();return true;}
    catch{return false;}
  }
  function inviteClaimed(kind,view=read()){
    if(!Object.hasOwn(inviteKinds,kind)||!view.available)return false;
    const id=inviteKinds[kind];
    return view.ids.includes(id)||view.ids.includes(retired(id));
  }
  function claimInvite(kind){
    const a=read();
    if(!Object.hasOwn(inviteKinds,kind)||!a.available||inviteClaimed(kind,a))return false;
    return set(inviteKinds[kind],true);
  }
  function claimSocialQuizBonus(){
    const {hostname,pathname}=w.location;
    if (!['lityfied.com','www.lityfied.com'].includes(hostname)||pathname!=='/illumination/index.html') return false;
    const a=read();
    if (!a.available||a.socialBonusClaimed||!a.ids.some(id=>id===quizId||id===retired(quizId))) return false;
    try { w.localStorage.setItem(socialBonusKey,'earned'); signal(); return true; }
    catch { return false; }
  }
  function reset(){
    try{
      const a=read();
      if(!a.available){w.localStorage.removeItem(key);signal();return true;}
      if(a.socialBonusClaimed)w.localStorage.setItem(socialBonusKey,'redeemed');
      // XP resets, but one-time invite and quiz rewards stay redeemed.
      const kept=Object.keys(inviteKinds).filter(kind=>inviteClaimed(kind,a)).map(kind=>retired(inviteKinds[kind]));
      if(a.ids.includes(quizId)||a.ids.includes(retired(quizId))) kept.push(retired(quizId));
      if(kept.length)w.localStorage.setItem(key,JSON.stringify(kept));
      else w.localStorage.removeItem(key);
      signal();return true;
    }catch{return false;}
  }
  w.LityfiedScouter=Object.freeze({key,socialBonusKey,days,milestones,read,claimSocialQuizBonus,record:id=>allowed(id)&&!id.startsWith('invite:')&&id!==retired(quizId)&&(id!==quizId||!read().ids.includes(retired(quizId)))&&set(id,true),inviteClaimed,claimInvite,setDay:(id,complete)=>days.includes(id)&&set(id,complete),reset});
})(window);

