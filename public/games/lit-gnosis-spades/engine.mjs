export const suits=['spades','hearts','clubs','diamonds'];
export const glyph=['♠','♥','♣','♦'];
const labels=['','Ace','2','3','4','5','6','7','8','9','10','Jack','Queen','King'];
export const name=c=>labels[c.rank]+' of '+suits[c.suit];
export const short=c=>labels[c.rank].replace(/^(Ace|Jack|Queen|King)$/,'$1').slice(0,c.rank===10?2:1)+glyph[c.suit];
export const value=c=>c.rank===1?14:c.rank;
export function deal(random=Math.random,dealer=3,target=500,previous={scores:[0,0],bags:[0,0],round:0}) {
  const deck=Array.from({length:52},(_,number)=>({suit:Math.floor(number/13),rank:number%13+1,id:number}));
  for(let i=51;i>0;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
  const hands=Array.from({length:4},()=>[]);
  deck.forEach((card,i)=>hands[(dealer+1+i)%4].push(card));
  for(const hand of hands)hand.sort((a,b)=>a.suit-b.suit||value(a)-value(b));
  return {hands,scores:previous.scores.slice(),bags:previous.bags.slice(),round:previous.round+1,dealer,target,turn:(dealer+1)%4,
    bids:[null,null,null,null],counts:[0,0,0,0],table:[],broken:false,phase:'bid',tricks:0,last:null,winner:null,ledger:null};
}
export function bid(state,seat,amount) {
  if(state.phase!=='bid'||seat!==state.turn || !Number.isInteger(amount)||amount<0||amount>13)return false;
  state.bids[seat]=amount; state.turn=(seat+1)%4;
  if(state.bids.every(x=>x!==null))state.phase='play';return true;
}
export function legal(state,seat) {
  if(state.phase!=='play'||seat!==state.turn)return [];
  const hand=state.hands[seat];
  if(state.table.length){
    const lead=state.table[0].card.suit;
    const suited=hand.filter(c=>c.suit===lead);return suited.length?suited:hand.slice();
  }
  const non=hand.filter(c=>c.suit!==0);return state.broken||!non.length ? hand.slice() : non;
}
const weight=(card,lead)=>(card.suit===0?30:card.suit===lead?15:0)+value(card);
export function winner(table) {
  if(!table.length)return null;
  const lead=table[0].card.suit;
  return table.reduce((best,x)=>weight(x.card,lead)>weight(best.card,lead)?x:best).seat;
}
export function play(state,seat,id) {
  const card=legal(state,seat).find(c=>c.id===id); if(!card)return false;
  state.hands[seat].splice(state.hands[seat].indexOf(card),1);
  state.broken ||=card.suit===0;state.table.push({card,seat});
  if(state.table.length<4){state.turn=(seat+1)%4;return true;}
  state.phase='trick';return true;
}
export function finishTrick(state) {
  if(state.phase!=='trick')return false;
  const seat=winner(state.table);state.last={cards:state.table.slice(),seat};state.counts[seat]++;state.tricks++;state.table=[];
  if(state.tricks===13){
    state.ledger=scoreHand(state.bids,state.counts,state.scores,state.bags);
    state.scores=state.ledger.map(row=>row.score);state.bags=state.ledger.map(row=>row.bags);
    const [us,them]=state.scores;
    if((us>=state.target||them>=state.target||us<=-200||them<=-200)&&us!==them){state.phase='match';state.winner=us>them?0:1;}
    else state.phase='round';
  } else {state.turn=seat;state.phase='play';}
  return true;
}
export function scoreHand(bids,counts,scores,bags) {
  return [0,1].map(team=>{
    const seats=[team,team+2];
    const total=seats.reduce((sum,s)=>sum+bids[s],0);
    const active=seats.reduce((sum,s)=>sum+(bids[s]>0?counts[s]:0),0);
    const nilTaken=seats.reduce((sum,s)=>sum+(bids[s]===0?counts[s]:0),0);
    const nil=seats.reduce((sum,s)=>sum+(bids[s]===0?(counts[s]===0?100:-100):0),0);
    const made=active>=total, extra=made?active-total:0, newBags=extra+nilTaken;
    const bagTotal=bags[team]+newBags, penalty=Math.floor(bagTotal/10)*100;
    const contract=made?total*10+extra:-total*10;
    return {total,active,nil,newBags,penalty,delta:contract+nil-penalty,score:scores[team]+contract+nil-penalty,bags:bagTotal%10};
  });
}
export function cpuBid(hand) {
  const trump=hand.filter(c=>c.suit===0), values=hand.map(value);
  if(trump.length<=2 && trump.every(c=>value(c)<9) && Math.max(...values)<=11)return 0;
  let projected=trump.reduce((n,c)=>n+(value(c)>=12?.87:value(c)>=9?.58:.37),0);
  for(let s=1;s<4;s++){
    const cards=hand.filter(c=>c.suit===s);
    if(cards.some(c=>value(c)===14))projected+=.85;
    if(cards.some(c=>value(c)===13))projected+=cards.length>=2?.49:.18;
    if(cards.length===0 && trump.length>=2)projected+=.65;
  }
  return Math.min(11,Math.max(1,Math.round(projected)));
}
export function cpuCard(state,seat) {
  const choices=legal(state,seat).slice().sort((a,b)=>value(a)-value(b));
  if(!choices.length)return null;
  const partner=(seat+2)%4, current=winner(state.table);
  const canWin=c=>winner([...state.table,{seat,card:c}])===seat;
  const danger=p=>state.bids[p]===0&&state.counts[p]===0;
  if(!state.table.length){
    if(danger(seat))return choices[0];
    if(danger(partner))return choices.at(-1);
    if(state.counts[seat]+state.counts[partner]>=state.bids[seat]+state.bids[partner])return choices[0];
    return choices.at(-1);
  }
  const follow=choices.filter(c=>c.suit===state.table[0].card.suit), high=(follow.length?follow:choices).at(-1);
  const winners=choices.filter(canWin);const losers=choices.filter(c=>!canWin(c));
  if(danger(seat))return losers.at(-1)||choices[0];
  if(current===partner)return danger(partner)?winners[0]||high:choices[0];
  if(danger(current))return losers[0]||choices[0];
  const need=state.counts[seat]+state.counts[partner]<state.bids[seat]+state.bids[partner];
  return need?winners[0]||high:losers[0]||choices[0];
}
