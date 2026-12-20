export const SIZE = 7;
export const COLORS = ['Sunstone', 'Amethyst', 'Tideglass', 'Jade', 'Ember', 'Moonstone'];
const total = SIZE * SIZE;
const at = (r, c) => r * SIZE + c;
const row = n => Math.floor(n / SIZE);
const col = n => n % SIZE;
const adjacent = (a,b) => Math.abs(row(a)-row(b)) + Math.abs(col(a)-col(b)) === 1;
const emptyGoals = () => ({score: 0, color: 0, seals: 0, powers: 0});
const levelSeeds = Array.from({length:30}, (_,i) => (0xa341316c + i*0x9e3779b9) >>> 0);
// Curated starts keep the late objectives beatable and avoid early difficulty spikes.
for (const [id, seed] of [[9,0x1ae8c99f],[10,0xb9204358],[19,0xceff5544],[20,0x6d36cefd],[24,0x6028eb76],[25,0x9023c470]]) levelSeeds[id-1]=seed;
export const CAMPAIGN = Object.freeze([
 ['First light',12,320,0,9,0,0,5],['Purple echo',12,400,1,10,0,0,5],['The blue door',12,440,2,11,0,0,5],
 ['Quiet foundations',13,500,3,12,0,0,5],['Coal and courage',13,575,4,13,0,0,5],['Guiding sun',13,625,0,14,0,0,5],
 ['New spectrum',14,500,5,9,0,0,6],['The watcher',14,625,2,12,0,0,6],['Rising current',15,700,3,13,0,0,6],['Radiant gate',15,775,1,14,0,0,6],
 ['First seal',14,550,0,9,3,0,6],['The sleeping path',15,600,1,10,4,0,6],['Unquiet stones',15,650,2,11,5,0,6],
 ['Breath of jade',16,700,3,12,5,0,6],['Fire under glass',16,750,4,13,6,0,6],['The silver wall',17,800,5,14,6,0,6],
 ['Cracked roots',17,850,0,15,7,0,6],['Seven echoes',17,875,1,16,7,0,6],['A fading shadow',18,925,2,17,8,0,6],['Shield of dawn',18,975,3,18,8,0,6],
 ['Shape of lightning',18,900,4,14,5,1,6],['Moonburst',18,950,5,15,6,1,6],['Twin flame',19,1025,0,16,6,2,6],
 ['Into the prism',19,1100,1,17,7,2,6],['The cobalt vault',20,1150,2,18,8,2,6],['Jade thunder',20,1200,3,19,8,2,6],
 ['Ember citadel',21,1250,4,20,9,3,6],['Lunar threshold',22,1350,5,21,9,3,6],['The last seals',23,1425,0,22,10,3,6],['Crystal Awakening',24,1500,1,24,11,3,6],
].map(([name,moves,score,color,count,seals,powers,palette],i)=>Object.freeze({id:i+1,name,moves,score,color,count,seals,powers,palette,seed:levelSeeds[i]})));
const next = s => {
 let x=s.rng>>>0;
 x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
 s.rng=x>>>0;
 return s.rng;
};
const rand = (s,max) => next(s)%max;
function newTile(s){return {color:rand(s,s.level.palette),power:0}}
function readyBoard(s){
 for (let tries=0;tries<96;tries++){
   const b=Array(total).fill(null);
   for(let i=0;i<total;i++){
     const disallow=new Set();
     if(col(i)>1&&b[i-1].color===b[i-2].color) disallow.add(b[i-1].color);
     if(row(i)>1&&b[i-SIZE].color===b[i-2*SIZE].color) disallow.add(b[i-SIZE].color);
     const options=Array.from({length:s.level.palette},(_,n)=>n).filter(n=>!disallow.has(n));
     b[i]={color:options[rand(s,options.length)],power:0};
   }
   if(legalMoves(b).length) return b;
 }
 throw new Error('Cannot initialize a playable board');
}
function runs(b){
 const out=[];
 for(let axis=0;axis<2;axis++) for(let l=0;l<SIZE;l++){
  let first=0;
  for(let n=1;n<=SIZE;n++){
   const index=k=>axis===0?at(l,k):at(k,l);
   const color=b[index(first)]?.color;
   if(n===SIZE||b[index(n)]?.color!==color){
    if(color!==undefined&&n-first>=3) out.push({axis,cells:Array.from({length:n-first},(_,k)=>index(first+k))});
    first=n;
   }
  }
 }
 return out;
}
function swap(b,a,c){ [b[a],b[c]]=[b[c],b[a]]; }
function quickValid(b,a,c){
 if(b[a].power && b[c].power) return true;
 swap(b,a,c);
 const matched=runs(b).some(({cells})=>cells.includes(a)||cells.includes(c));
 swap(b,a,c);
 return matched;
}
export function legalMoves(board){
 const b=board.slice(),result=[];
 for(let i=0;i<total;i++){
   if(col(i)<SIZE-1&&quickValid(b,i,i+1))result.push([i,i+1]);
   if(row(i)<SIZE-1&&quickValid(b,i,i+SIZE))result.push([i,i+SIZE]);
 }
 return result;
}
function makeShadows(s){
 const patterns=[
  [16,18,24,30,32,8,12,36,40,10,38], [10,17,24,31,38,23,25,16,18,30,32],
  [8,12,36,40,24,10,22,26,38,17,31],
 ];
 const p=patterns[(s.level.id-11+300)%patterns.length].slice();
 // Scramble the first four sockets within each known pattern without hiding them.
 for(let i=Math.min(3,p.length-1);i>0;i--){const j=rand(s,i+1);[p[i],p[j]]=[p[j],p[i]]}
 return p.slice(0,s.level.seals);
}
export function startLevel(number, seedOverride){
 const level=CAMPAIGN[number-1];
 if(!level)throw new RangeError('Unknown level');
 const s={level,rng:(seedOverride??level.seed)>>>0||1, board:null,shadows:[],moves:level.moves,stats:emptyGoals(),steps:0,status:'playing'};
 s.shadows=makeShadows(s);
 s.board=readyBoard(s);
 return s;
}
function effect(s,from,power){
 const c=col(from),r=row(from), cells=[];
 if(power===1){for(let n=0;n<SIZE;n++)cells.push(at(r,n));}
 if(power===2){for(let y=Math.max(0,r-1);y<=Math.min(SIZE-1,r+1);y++)for(let x=Math.max(0,c-1);x<=Math.min(SIZE-1,c+1);x++)cells.push(at(y,x));}
 return cells;
}
function gravity(s){
 const b=s.board, drops=Array(total).fill(0);
 for(let c=0;c<SIZE;c++){
   let dest=SIZE-1;
   for(let r=SIZE-1;r>=0;r--)if(b[at(r,c)]){b[at(dest,c)]=b[at(r,c)];drops[at(dest,c)]=dest-r;dest--}
   for(let entered=dest+1;dest>=0;dest--){b[at(dest,c)]=newTile(s);drops[at(dest,c)]=entered;}
 }
 return drops;
}
export function goalProgress(s){
 const l=s.level;
 return [{key:'score',label:'Radiance',value:s.stats.score,target:l.score},
         {key:'color',label:COLORS[l.color],value:s.stats.color,target:l.count},
         ...(l.seals?[{key:'seals',label:'Shadow seals',value:s.stats.seals,target:l.seals}]:[]),
         ...(l.powers?[{key:'powers',label:'Prisms ignited',value:s.stats.powers,target:l.powers}]:[])];
}
function award(s,toClear,keep,chain){
 for(const n of toClear){
   if(s.board[n].color===s.level.color) s.stats.color++;
   if(keep.has(n)) s.board[n]={color:s.board[n].color,power:keep.get(n)};
   else s.board[n]=null;
 }
 s.stats.score += toClear.size*(10+Math.min(20,(chain-1)*3));
 const previous=s.shadows.length;
 s.shadows=s.shadows.filter(n=>!toClear.has(n));
 s.stats.seals+=previous-s.shadows.length;
}
export function move(s,a,b){
 if(s.status!=='playing'||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=total||b>=total||!adjacent(a,b)||!quickValid(s.board,a,b))return {valid:false,state:s,cleared:[],chain:0,shuffled:false};
 const state={...s,board:s.board.map(t=>({...t})),shadows:[...s.shadows],stats:{...s.stats},moves:s.moves-(s.unlimited?0:1),steps:s.steps+1};
 const board=state.board;
 const both=board[a].power && board[b].power;
 swap(board,a,b);
 const cleared=new Set();
 let chain=0, drops=Array(total).fill(0);
 for(;chain<32;){
  const found=runs(board);
  const combo=chain===0&&both;
  if(!found.length&&!combo)break;
  chain++;
  const fresh=new Map(), remove=new Set(combo?[a,b]:[]), counts=new Map();
  for(const r of found) for(const idx of r.cells){
    remove.add(idx);
    counts.set(idx,(counts.get(idx)||0)+1);
  }
  for(const r of found){
   if(r.cells.length<4)continue;
   const available=r.cells.filter(n=>!board[n].power&&!fresh.has(n));
   const n=(chain===1&&available.includes(b))?b:(chain===1&&available.includes(a))?a:available[Math.floor(available.length/2)];
   if(n!==undefined)fresh.set(n,r.cells.length>=5?2:1);
  }
  for(const [n,c] of counts)if(c>1&&!board[n].power)fresh.set(n,2);
  const pending=Array.from(remove), processed=new Set();
  while(pending.length){
   const idx=pending.pop();
   if(processed.has(idx))continue;
   processed.add(idx);
   if(board[idx].power){
    state.stats.powers++;
    for(const n of effect(state,idx,board[idx].power))if(!remove.has(n)){remove.add(n);pending.push(n);}
   }
  }
  for(const n of remove)cleared.add(n);
  award(state,remove,fresh,chain);
  drops=gravity(state);
 }
 const reached=goalProgress(state).every(g=>g.value>=g.target);
 state.status=reached?'won':state.moves===0?'lost':'playing';
 let shuffled=false;
 if(state.status==='playing'&&(chain>=32||legalMoves(state.board).length===0)){
  state.board=readyBoard(state);
  shuffled=true;
 }
 return {valid:true,state,cleared:[...cleared],chain,shuffled,drops};
}
export function chooseMove(s){
 let best=null, bestScore=-Infinity;
 for(const pair of legalMoves(s.board)){
  // Both orientations are legal and can place a newly made prism on different tiles.
  for(const [a,b] of [pair,[pair[1],pair[0]]]){
   const r=move(s,a,b),g=r.state.stats,o=s.stats,l=s.level;
   const delta=(key,target)=>Math.min(g[key],target)-Math.min(o[key],target);
   const utility=(r.state.status==='won'?1e6:0)+delta('score',l.score)*.10+delta('color',l.count)*4+
       delta('seals',l.seals)*12+delta('powers',l.powers)*8+
       (g.score-o.score)*.007 +
       ((g.powers-o.powers)===0?r.state.board.filter(t=>t.power).length*.7:0);
   if(utility>bestScore){best=[a,b];bestScore=utility;}
  }
 }
 return best;
}
