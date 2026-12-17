(()=> {
'use strict';
const roles=[
 ['The Programmed','Elias Vale','You know the Grid by sound. Tonight, you hear a pause where the Civic Signal should be.'],
 ['The Nice Martyr','Nadia','Vesper’s lantern crew turns to you when a shift is missing. Tonight, there are more empty spots than people.'],
 ['The Illusion Breaker','Imani','An Archive recording sounds like proof, until you hear a splice. Tonight, your own theory might be the one in doubt.'],
 ['The Illuminated Architect','Jalen','The Lantern Collective asks for a rule everyone can live with. Tonight, you have to leave room for dissent.']
];
const gates=[
 ['The Unread Receipt','In the Matrix Grid, an Unread Receipt charges a night worker for a shift they never accepted.',[
 ['Ask who set the fee and preserve a copy.','You save the receipt. An Archive editor offers to compare records.',18],
 ['Pay it so the queue keeps moving.','The line moves, but the charge still looks legitimate to others.',5],
 ['Tear down the notice without asking.','The notice disappears, along with evidence of the fee.',0]]],
 ['The Empty Shift','The Lantern Collective needs someone to keep the archive open. A tired volunteer is about to say yes to the entire night.',[
 ['Promise to take every remaining shift.','The room stays open tonight, but nobody can count on tomorrow.',5],
 ['Offer one hour and ask the crew to reschedule the rest.','The room stays open for a shorter window and others can choose a shift.',18],
 ['Say nothing and leave the roster untouched.','No new promise is made, but the roster still treats silence as agreement.',0]]],
 ['The Edited Echo','A fictional Echo repeats one voice from a longer recording. The clipped words appear to accuse an Archive worker.',[
 ['Release the clip with the strongest accusation.','The clip travels faster than the missing context.',2],
 ['Set it aside and never revisit your explanation.','You avoid spreading it, but your assumption remains untested.',5],
 ['Compare the full recording and mark what you still cannot verify.','The full recording corrects part of the claim; the uncertain part stays labeled.',18]]],
 ['The Mirror Gate','At a public rehearsal someone challenges your account. One part of the criticism is supported by the record.',[
 ['Correct that part openly without accepting the rest.','Listeners hear the correction and can still examine the disputed part.',16],
 ['Remove the correction so the story reads more cleanly.','The story is smoother, but the record now hides a known error.',0],
 ['Withdraw everything from the archive.','The error stops circulating, and so does the evidence that was still sound.',5]]],
 ['The Terms of the Guild','The Ledger Guild offers to fund an exhibit if it can remove any statement about the fees.',[
 ['Sign the offer without asking how edits are decided.','The exhibit gains a budget but loses control of the public record.',0],
 ['Propose published terms and refuse a hidden veto.','Funding is uncertain. Visitors would know who can change the exhibit.',15],
 ['Accept the offer and promise to argue about the veto later.','The argument is delayed until the Guild already has the authority.',4]]],
 ['The Open Citadel','The last ledger page must be displayed. A council asks how visitors should respond when they disagree.',[
 ['Publish one official interpretation next to every record.','The records survive, but only one interpretation gets room in the hall.',4],
 ['Leave the pages without context or a way to report errors.','People can read the record, but mistakes will be harder to correct.',0],
 ['Publish evidence, label interpretations and give people a way to correct errors.','Visitors can examine your work, disagree, and leave the record clearer.',15]]]
];
const endings=[
 ['Signal Still Running','The Grid records an ordinary night. The next traveler will have to start by noticing what everyone walks past.'],
 ['Lantern at the Door','A few rooms stay open. There is space to help, but some agreements still depend on one person carrying too much.'],
 ['The Open Archive','People can now question the record and see where it changed. The hall is louder, and some choices no longer happen offstage.'],
 ['A Citadel With Open Doors','The Archive keeps its evidence and its dissent. Nobody needs to obey the architect to make their own next move.']
];
const el=id=>document.getElementById(id), key='lityfied.archetype-wars.story.v2';
const sealKey='lityfied.passport.archetype-wars.v1', sealValue='first-awakening-v1';
const fresh=()=>({role:null,picks:[],badges:[]});
let state=fresh(),storageAvailable=true,generation=0;
try {
 const s=JSON.parse(localStorage.getItem(key)||'null');
 if(s && (s.role===null||Number.isInteger(s.role)&&s.role>=0&&s.role<roles.length) && Array.isArray(s.picks)&&s.picks.length<=gates.length&&(s.role!==null||s.picks.length===0)&&s.picks.every((x,i)=>Number.isInteger(x)&&x>=0&&x<gates[i][2].length)){
  state={role:s.role,picks:s.picks,badges:Array.isArray(s.badges)?[...new Set(s.badges.filter(x=>x==='First Awakening'||x==='Open Doors'))]:[]};
 }
} catch {storageAvailable=false;}
function save(clear=false){
 try{if(clear)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(state));storageAvailable=true;}
 catch{storageAvailable=false;}
 el('storage').textContent=storageAvailable?'':'Browser storage is unavailable. You can still play until you close or reload this page.';
}
function button(label,action,g){
 const b=document.createElement('button');b.type='button';b.textContent=label;
 b.onclick=()=>{if(g===generation)action();};el('choices').append(b);
}
function render(focus=false){
 const gen=++generation, i=state.picks.length, score=state.picks.reduce((sum,j,index)=>sum+gates[index][2][j][2],0);
 const done=i===gates.length;
 el('stats').textContent='Insight: '+score+' / 100 · Decisions: '+i+' / '+gates.length;
 el('progress').value=score;
 el('choices').replaceChildren();el('restart').hidden=state.role===null;
 el('seal').hidden=!state.badges.includes('First Awakening');
 el('badges').textContent=state.badges.length?'Browser badges: '+state.badges.join(' · '):'';
 el('feedback').textContent=i?('Previous choice: '+gates[i-1][2][state.picks[i-1]][1]+' (+'+gates[i-1][2][state.picks[i-1]][2]+' insight)'):'';
 if(state.role===null){
  el('title').textContent='Choose a viewpoint';
  el('story').textContent='Six linked decisions change the fate of one public record. Viewpoints change whose journey you follow, not your score or personal identity.';
  roles.forEach(([title,name],k)=>button(name+' · '+title,()=>{state.role=k;save();render(true);},gen));
 } else if(done){
  const idx=score>=85?3:score>=60?2:score>=30?1:0;
  el('title').textContent=endings[idx][0];el('story').textContent=roles[state.role][1]+'’s journey ends here. '+endings[idx][1]+' Replay from another viewpoint or try a different choice.';
 } else {
  const [title,story,choices]=gates[i];
  const route=roles[state.role];el('title').textContent='Gate '+(i+1)+' · '+title;
  el('story').textContent=(i===0?route[2]+' ':route[1]+' continues. ')+story;
  choices.forEach(([label],j)=>button(label,()=>{
   state.picks.push(j);
   if(state.picks.length===gates.length){
    if(!state.badges.includes('First Awakening'))state.badges.push('First Awakening');
    if(score+choices[j][2]>=85&&!state.badges.includes('Open Doors'))state.badges.push('Open Doors');
   }
   save();render(true);
  },gen));
 }
 if(focus)el('title').focus();
}
el('restart').onclick=()=>{
 if(state.picks.length>0&&state.picks.length<gates.length&&!window.confirm('Start from another viewpoint? This will replace the decisions in your current journey. Your badges and Passport seal will stay.'))return;
 state={role:null,picks:[],badges:state.badges};save();render(true);
};
el('seal-save').onclick=()=>{
 if(!state.badges.includes('First Awakening'))return;
 try {
  localStorage.setItem(sealKey,sealValue);
  el('seal-status').textContent=localStorage.getItem(sealKey)===sealValue?'Saved to this browser’s Passport.':'Passport storage is unavailable; no seal was saved.';
 } catch{el('seal-status').textContent='Passport storage is unavailable; no seal was saved.';}
};
el('clear').onclick=()=>{
 if(!window.confirm('Erase this game’s progress and both its game badges and Passport seal from this browser?'))return;
 state=fresh();save(true);
 try{localStorage.removeItem(sealKey);}catch{el('storage').textContent='This browser could not clear saved data. Use its site-data controls to clear the record.';}
 el('seal-status').textContent='';render(true);
};
if(!storageAvailable)el('storage').textContent='Saved progress could not be read. You can still start a new journey.';
render();
})();
