export const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
export const GLYPH = ['♠','♥','♣','♦'];
export const RANK = ['','A','2','3','4','5','6','7','8','9','10','J','Q','K'];
export const NAMES = ['','Ace','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King'];
export const DEAL_COUNT = 64;
const deckSlots = () => {
  const piles = Array.from({length:7},()=>[]);
  let slot=0;
  for(let row=0;row<7;row++) for(let col=row;col<7;col++) piles[col].push(slot++);
  return piles;
};
const random = seed => {
  let t=(0x12f9a3bc ^ Math.imul(seed, 0x9e3779b9))>>>0;
  return limit => {
    t=(t+0x6d2b79f5)>>>0;
    let w=Math.imul(t^(t>>>15),1|t);
    w^=w+Math.imul(w^(w>>>7),61|w);
    return ((w^(w>>>14))>>>0)%limit;
  };
};
export function deal(number) {
  if(!Number.isInteger(number)||number<1||number>DEAL_COUNT) throw new RangeError('Invalid deal number');
  const next=random(number), original=deckSlots(), work=original.map(p=>p.slice()), slots=[], proof=[];
  const nextRank=[1,1,1,1];
  let stockSlot=28;
  while(proof.length<52) {
    // Accessible slots form an order from tableau tops and the draw-one stock.
    // Assign ascending ranks per suit in that order, so replay is an exact
    // winning witness. Randomization is deterministic, not gambling or RNG for stakes.
    const choices=work.flatMap((p,col)=>p.length?[col]:[]);
    if(stockSlot<52) choices.push(7);
    const source=choices[next(choices.length)];
    const slot=source===7 ? stockSlot++ : work[source].pop();
    const suits=nextRank.flatMap((rank,suit)=>rank<=13?[suit]:[]);
    const suit=suits[next(suits.length)], rank=nextRank[suit]++;
    slots[slot]={id:suit*13+rank-1,suit,rank};
    proof.push({source,suit});
  }
  const state={
    number, stock:slots.slice(28).reverse(), waste:[],
    tableau:original.map(col=>col.map((slot,i)=>({...slots[slot],up:i===col.length-1}))),
    foundation:Array.from({length:4},()=>[]), score:0,moves:0,recycles:0
  };
  return {state,proof};
}
export const same = (a,b)=>!!a&&!!b&&a.zone===b.zone&&a.pile===b.pile&&a.index===b.index;
export const cardLabel = c => NAMES[c.rank]+' of '+SUITS[c.suit];
const red = c => c.suit===1||c.suit===3;
const follows = (upper,lower)=>upper.rank===lower.rank+1&&red(upper)!==red(lower);
export function sourceCards(s,p) {
  if(!p || !Number.isInteger(p.pile) || !Number.isInteger(p.index)) return [];
  if(p.zone==='waste' && p.pile===0 && p.index===s.waste.length-1) return s.waste.slice(-1);
  if(p.zone==='foundation') {
    const f=s.foundation[p.pile];
    return f && p.index===f.length-1?f.slice(-1):[];
  }
  if(p.zone!=='tableau'||p.index<0) return [];
  const cards=s.tableau[p.pile]?.slice(p.index)??[];
  return cards.length&&cards.every((card,i)=>card.up&&(i===0||follows(cards[i-1],card)))?cards:[];
}
export function canMove(s,from,to) {
  if(!from||!to||(from.zone===to.zone&&from.pile===to.pile)) return false;
  const cards=sourceCards(s,from);
  if(!cards.length) return false;
  const [first]=cards;
  if(to.zone==='foundation') {
    const f=s.foundation[to.pile];
    return from.zone!=='foundation'&&!!f&&cards.length===1&&first.suit===to.pile&&first.rank===f.length+1;
  }
  if(to.zone!=='tableau') return false;
  const p=s.tableau[to.pile];
  if(!p) return false;
  const top=p.at(-1);
  return top ? top.up&&follows(top,first) : first.rank===13;
}
export function move(s,from,to) {
  if(!canMove(s,from,to)) return null;
  // Caller uses the returned state for undo; never mutate the previous state.
  const n=structuredClone(s);
  let payload;
  if(from.zone==='tableau') {
    const p=n.tableau[from.pile];
    payload=p.splice(from.index);
    const top=p.at(-1);
    if(top&&!top.up) {top.up=true;n.score+=5;}
  }
  if(from.zone==='waste') payload=[n.waste.pop()];
  if(from.zone==='foundation') {payload=[n.foundation[from.pile].pop()];n.score-=10;}
  if(to.zone==='foundation') {n.foundation[to.pile].push(...payload);n.score+=10;}
  else {n.tableau[to.pile].push(...payload.map(c=>({...c,up:true}))); if(from.zone==='waste') n.score+=5;}
  n.moves++;
  return n;
}
export const isWon = s=>s.foundation.every(p=>p.length===13);
export function draw(s) {
  if(!s.stock.length&&!s.waste.length) return null;
  const n=structuredClone(s);
  if(!s.stock.length) {n.stock=n.waste.reverse();n.waste=[];n.recycles++;n.score-=5;}
  else n.waste.push(n.stock.pop());
  n.moves++;
  return n;
}
const pick=(zone,pile,index)=>({zone,pile,index});
export function hint(s) {
  if(isWon(s)) return null;
  const t=s.tableau.flatMap((p,col)=>p.flatMap((c,i)=>c.up?[pick('tableau',col,i)]:[]));
  const w=s.waste.length?[pick('waste',0,s.waste.length-1)]:[];
  const fs=[...w,...t];
  for(const from of fs) {
    const [c]=sourceCards(s,from);
    if(!c) continue;
    const to=pick('foundation',c.suit,-1);
    if(canMove(s,from,to)) return {from,to};
  }
  for(const from of fs) for(let col=0;col<7;col++) {
    const to=pick('tableau',col,-1);
    // Don't recommend shifting an already-exposed whole King pile to an empty pile:
    // that just mirrors the same position without revealing any card.
    if(from.zone==='tableau'&&from.index===0&&!s.tableau[col].length) continue;
    if(canMove(s,from,to)) return {from,to};
  }
  // A helpful legal fallback, especially after stock is exhausted: move a top
  // foundation card onto another color tableau to work with its lower rank.
  if(!s.stock.length&&!s.waste.length){
    for(let suit=0;suit<4;suit++) for(let col=0;col<7;col++){
      const from=pick('foundation',suit,s.foundation[suit].length-1), to=pick('tableau',col,-1);
      if(canMove(s,from,to)) return {from,to};
    }
  }
  return s.stock.length||s.waste.length?{draw:true}:null;
}