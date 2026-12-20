export const cards=[
 {id:'mirror',kind:'Truth',title:'The Mirror of Praise',scene:'In the Archive, a beloved guild ceremony praises the same familiar faces. Someone asks you to nominate a quieter worker whose name might surprise the room.',a:'Name the quiet worker publicly and say why they matter.',b:'Speak privately with the worker first and let them decide how to be recognized.',twist:'What if they prefer to remain anonymous?'},
 {id:'bridge',kind:'Perspective',title:'The Lantern Bridge',role:'a traveler with no shoes',scene:'A storm is coming. The bridge steward can either repair the bridge now or reserve the repairs for the long season. Answer from the named role, not as yourself.',a:'Repair it today so people can cross the storm.',b:'Spend the work on a safer route that opens next season.',twist:'Who pays the price if everyone chooses quickly?'},
 {id:'gate',kind:'Truth',title:'The Honest Gate',scene:'A friend takes credit for a successful challenge. Correcting the record could put both of you at odds with the guild.',a:'Correct the record at the next open meeting.',b:'Ask privately for an acknowledgment and agree on a fair correction.',twist:'What if there is a deadline before the next meeting?'},
 {id:'veil',kind:'Perspective',title:'The Veil Merchant',role:'a keeper who must live on the final coin',scene:'Two travelers seek the same scarce lamp. One is alone, and one promises to share it with a larger group. Answer from the named role.',a:'Give the lamp to the traveler who is alone.',b:'Give it to the group and ask them to return it after the crossing.',twist:'Will a promise still count if no one can enforce it?'},
 {id:'echo',kind:'Truth',title:'The Echo Agreement',scene:'An ally offers support for a project you believe in, but asks you to keep a disagreement with them off the record.',a:'Decline the condition and build more slowly.',b:'Accept the support after defining what you can say openly.',twist:'What promise would you not make for wider reach?'},
 {id:'clock',kind:'Perspective',title:'Keeper of Two Clocks',role:'the engineer who will need to explain the delay',scene:'One clock gives the town an exact deadline. The other allows more people to arrive. Only one clock can govern the crossing.',a:'Honor the exact time everyone was told.',b:'Extend the deadline and explain why the plan changed.',twist:'What would make either path fairer to the other group?'},
 {id:'seat',kind:'Truth',title:'An Empty Seat',scene:'You can reserve the last council seat for a trusted friend or offer it openly to someone with different experience.',a:'Give the seat to the person you know will do the work.',b:'Open a short application and risk choosing someone unfamiliar.',twist:'Is trust the same thing as evidence?'},
 {id:'map',kind:'Perspective',title:'The Incomplete Map',role:'a scout who cannot walk the route yourself',scene:'The old map has served the town for years, but a visitor questions one passage because recent terrain has changed.',a:'Pause travel until a new map is confirmed.',b:'Keep the old route open with a clear warning and a guide.',twist:'Whose time and risk matter most?'},
 {id:'loop',kind:'Truth',title:'The Loop of Yes',scene:'An invitation could bring a meaningful connection. You are already stretched by duties you said yes to last month.',a:'Say no honestly and suggest a different date.',b:'Accept the invitation but ask to share the work.',twist:'What changes if this is your only invitation this season?'},
 {id:'gallery',kind:'Perspective',title:'The Archive at Midnight',role:'an apprentice who has never been allowed into the Archive',scene:'The archive keeps fragile works locked. A new portal would let everyone study copies, but might weaken the archive’s control over how work is represented.',a:'Open access to the copies with clear context.',b:'Create supervised study nights before distributing copies.',twist:'What is lost when protection comes before access?'},
 {id:'letter',kind:'Truth',title:'The Unsent Letter',scene:'You drafted a truthful message while angry. It could solve a repeating problem, or push someone away before they can hear you.',a:'Send it now with the strongest details kept intact.',b:'Wait and rewrite it in the morning, then send it.',twist:'What would make waiting an excuse instead of care?'},
 {id:'signal',kind:'Perspective',title:'An Unreliable Signal',role:'a repairer who will be blamed if the signal fails',scene:'A working signal occasionally gives a false alarm. Replacing it means the town receives no warning for one evening.',a:'Leave the signal working while people ignore false patterns.',b:'Turn it off for one evening and announce a temporary lookout.',twist:'What would someone hearing the signal for the first time assume?'}
];
export function makeDeck(n,rotate=0){
 const truth=cards.filter(c=>c.kind==='Truth'),perspective=cards.filter(c=>c.kind==='Perspective');
 return Array.from({length:n},(_,r)=>(r%2?perspective:truth)[(Math.floor(r/2)+rotate)%truth.length]);
}
const selection=v=>v==='a'||v==='b';
export const cleanNames=a=>a.map(s=>String(s).trim().slice(0,22));
export function create(players,rotation=0){
 const p=cleanNames(players);
 if(p.length<3||p.length>6||p.some(s=>!s)||new Set(p.map(s=>s.toLowerCase())).size!==p.length)return null;
 return {players:p,index:0,rounds:p.length===3?6:p.length,deck:makeDeck(p.length===3?6:p.length,rotation),scores:p.map(()=>0),votes:[],phase:'reveal-card',secret:null,order:[],active:null,last:null};
}
export const host=g=>g.index%g.players.length;
export const card=g=>g.deck[g.index];
export function seal(g,path){
 if(g.phase!=='host-ballot'||!selection(path))return false;
 g.secret=path;g.phase='debate';return true;
}
export function startBallots(g){
 if(g.phase!=='debate')return false;
 const h=host(g);
 g.order=Array.from({length:g.players.length-1},(_,i)=>(h+i+1)%g.players.length);
 g.votes=[];g.active=g.order[0];g.phase='voter-handoff';return true;
}
export function vote(g,id,personal,guess,nominee){
 if(g.phase!=='voter-ballot'||id!==g.active||!selection(personal)||!selection(guess)||!Number.isInteger(nominee)||nominee<0||nominee>=g.players.length||nominee===id)return false;
 g.votes.push({id,personal,guess,nominee});g.active=g.order[g.votes.length]??null;
 g.phase=g.active===null?'sealed':'voter-handoff';return true;
}
export function reveal(g){
 if(g.phase!=='sealed'||g.votes.length!==g.players.length-1)return false;
 const h=host(g),delta=g.players.map(()=>0),clarity=g.players.map(()=>0),read=g.players.map(()=>0);
 let outside=0;
 for(const v of g.votes){if(v.personal!==g.secret)outside++;if(v.guess===g.secret){delta[v.id]+=2;read[v.id]+=2}delta[v.nominee]++;clarity[v.nominee]++}
 delta[h]+=Math.min(2,outside);
 g.scores=g.scores.map((x,p)=>x+delta[p]);g.last={delta,read,clarity,outside,chosen:g.secret};g.phase='results';g.secret=null;g.votes=[];g.active=null;
 return true;
}
export function proceed(g){
 if(g.phase!=='results')return false;
 if(g.index+1>=g.rounds)g.phase='finished';
 else{g.index++;g.phase='reveal-card';g.last=null}
 return true;
}
export const winners=g=>g.scores.flatMap((v,i)=>v===Math.max(...g.scores)?[i]:[]);
