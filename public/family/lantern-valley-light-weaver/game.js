// Original deterministic family puzzle. All progress is memory-only.
export const SIZE=7;
const DIR=[[1,0],[0,1],[-1,0],[0,-1]],arrow=['→','↓','←','↑'];
const id=(x,y)=>y*SIZE+x;
const coords=i=>[i%SIZE,Math.floor(i/SIZE)];
const clone=b=>b.map(t=>({...t}));
function rotatePoint(x,y,n){for(let i=0;i<n;i++)[x,y]=[SIZE-1-y,x];return[x,y];}
function board(index){
 const turns=(index*3)%4, r=1+(index%3), b=4+(index%3), m=1+((index*7)%3), prism=index>=10, single=index<5;
 const tiles=Array.from({length:SIZE*SIZE},()=>({kind:'grass'}));
 function place(x,y,t){const [a,c]=rotatePoint(x,y,turns);tiles[id(a,c)]={...t};}
 place(0,r,{kind:'source',dir:turns});
 place(m,r,{kind:'mirror',state:turns%2?0:1});
 if(single){place(m,SIZE-1,{kind:'target'});}
 else{place(m,b,{kind:'mirror',state:turns%2?0:1});place(SIZE-1,b,{kind:'target'});
  if(prism){const p=4+(index%2);place(p,b,{kind:'prism',state:0});place(p,0,{kind:'target'});}
 }
 const solved=trace(tiles).lit;
 // Decorative shrubs/rocks and occasional extra mirror off the valid light path.
 const available=tiles.map((t,i)=>[t,i]).filter(([t,i])=>t.kind==='grass'&&!solved.has(i)).map(([,i])=>i);
 for(let i=0;i<Math.min(3,Math.floor(index/5));i++){const at=(index*17+i*7)%available.length;const cell=available.splice(at,1)[0];tiles[cell]={kind:'rock'};}
 if(index>=15&&available.length){const cell=available.splice((index*13)%available.length,1)[0];tiles[cell]={kind:'mirror',state:index%2};}
 return tiles;
}
export function trace(tiles){
 if(!Array.isArray(tiles)||tiles.length!==SIZE*SIZE)throw Error('Invalid level grid.');
 const source=tiles.findIndex(t=>t.kind==='source'),targets=tiles.reduce((n,t)=>n+Number(t.kind==='target'),0);
 if(source<0||targets<1)throw Error('Level needs a lantern and a target.');
 const reached=new Set(),lit=new Set([source]),segments=[],seen=new Set(),pending=[[source,tiles[source].dir]];
 while(pending.length){
  const [cell,d]=pending.shift();const k=cell+':'+d;if(seen.has(k))continue;seen.add(k);
  const [x,y]=coords(cell),[dx,dy]=DIR[d],nx=x+dx,ny=y+dy;if(nx<0||nx>=SIZE||ny<0||ny>=SIZE)continue;
  const next=id(nx,ny),tile=tiles[next];segments.push([cell,next]);lit.add(next);
  if(tile.kind==='target'){reached.add(next);continue;}
  if(tile.kind==='rock'||tile.kind==='source')continue;
  if(tile.kind==='mirror'){
   const map=tile.state===0?[3,2,1,0]:[1,0,3,2];pending.push([next,map[d]]);
  }else if(tile.kind==='prism'){pending.push([next,d],[next,(d+(tile.state===0?3:1))%4]);}
  else pending.push([next,d]);
 }
 return {complete:reached.size===targets,reached,lit,segments,targets};
}
export const levels=Array.from({length:25},(_,i)=>{
 const solution=board(i);const start=clone(solution);
 const switches=start.map((t,j)=>['mirror','prism'].includes(t.kind)?j:-1).filter(j=>j>=0);
 // Deterministic scramble, always leave one real path mirror wrong. Extra mirrors may vary.
 switches.forEach((j,k)=>{if((i+k)%3!==1)start[j].state=1-start[j].state;});
 if(trace(start).complete){const pathMirror=switches.find(j=>solution[j].kind==='mirror'&&trace(solution).lit.has(j));start[pathMirror].state=1-start[pathMirror].state;}
 if(trace(start).complete||!trace(solution).complete)throw Error('Invalid generated puzzle '+(i+1));
 return Object.freeze({number:i+1,initial:Object.freeze(start.map(Object.freeze)),solution:Object.freeze(solution.map(Object.freeze))});
});
export function rotateTile(tiles,index){
 if(!Number.isInteger(index)||index<0||index>=tiles.length||!['mirror','prism'].includes(tiles[index].kind))return clone(tiles);
 const b=clone(tiles);b[index].state=1-b[index].state;return b;
}
export function verifyLevels(){return levels.map(l=>({number:l.number,solvable:trace(l.solution).complete,unsolved:!trace(l.initial).complete,targets:trace(l.solution).targets}));}
if(typeof document!=='undefined'){
 const $=i=>document.getElementById(i);let level=0,tiles=clone(levels[0].initial),moves=0,focused=0,sound=false,ctx=null,complete=false,history=[],hintCell=-1;
 const grid=$('grid'),beam=$('beam'),next=$('next');
 function soundNote(win=false){if(!sound)return;try{ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume().catch(()=>{});const o=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime;o.type='sine';o.frequency.value=win?660:440;g.gain.setValueAtTime(.035,now);g.gain.exponentialRampToValueAtTime(.001,now+.18);o.connect(g);g.connect(ctx.destination);o.start();o.stop(now+.2);}catch{}}
 function label(tile,i,result){
  const [x,y]=coords(i),prefix='Row '+(y+1)+', column '+(x+1)+', ';
  const kinds={grass:'garden path',rock:'gentle stone',source:'lantern sends light '+arrow[tile.dir],target:result.reached.has(i)?'flower lantern glowing':'flower lantern waiting',mirror:'mirror '+(tile.state===0?'slash, leans up right':'backslash, leans down right'),prism:'light prism, branches '+(tile.state===0?'left':'right')+' relative to incoming light'};
  return prefix+kinds[tile.kind]+(result.lit.has(i)?', light reaches here':'')+(['mirror','prism'].includes(tile.kind)?'. Press to turn.':'');
 }
 function icon(tile,i,result){switch(tile.kind){case 'source':return '✦'+arrow[tile.dir];case 'target':return result.reached.has(i)?'✿':'❀';case 'mirror':return tile.state===0?'╱':'╲';case 'prism':return tile.state===0?'◇↶':'◇↷';case 'rock':return '●';default:return '·';}}
 function draw(keepFocus=false){
  const result=trace(tiles);complete=result.complete;const oldActive=document.activeElement;
  if(!grid.children.length){for(let i=0;i<tiles.length;i++){const button=document.createElement('button');button.type='button';button.className='tile';button.dataset.cell=String(i);button.addEventListener('click',()=>turn(i));button.addEventListener('keydown',e=>navigate(e,i));button.addEventListener('focus',()=>{focused=i;grid.querySelectorAll('button').forEach((b,j)=>b.tabIndex=j===i?0:-1);});grid.append(button);}}
  tiles.forEach((t,i)=>{const cell=grid.children[i];cell.className='tile '+t.kind+(result.lit.has(i)?' lit':'')+(result.reached.has(i)?' glowing':'')+(i===hintCell?' hinted':'');cell.textContent=icon(t,i,result);cell.setAttribute('aria-label',label(t,i,result));cell.setAttribute('aria-disabled',String(!['mirror','prism'].includes(t.kind)));cell.tabIndex=i===focused?0:-1;});
  beam.replaceChildren(...result.segments.map(([a,b])=>{const line=document.createElementNS('http://www.w3.org/2000/svg','line'),[ax,ay]=coords(a),[bx,by]=coords(b);for(const [key,val] of Object.entries({x1:ax+.5,y1:ay+.5,x2:bx+.5,y2:by+.5}))line.setAttribute(key,String(val));line.setAttribute('class','ray');return line;}));
  $('level-title').textContent='Garden '+(level+1)+' of 25';$('moves').textContent=moves+' gentle turn'+(moves===1?'':'s');$('goal').textContent=result.reached.size+' / '+result.targets+' flower lanterns glow';
  $('message').textContent=complete?(level===24?'Wonderful! You lit the final garden. You can explore any garden again.':'Lovely work! Every flower lantern is glowing. Explore the next garden whenever you are ready.'):'Turn mirrors and prisms to guide light to every flower lantern. Take your time.';
  $('undo').disabled=history.length===0;$('hint').disabled=complete;next.hidden=!complete||level===24;next.disabled=!complete||level===24;$('level').value=String(level);
  if(keepFocus&&grid.contains(oldActive))grid.children[focused]?.focus();
 }
 function turn(i){if(!['mirror','prism'].includes(tiles[i].kind)||complete)return;focused=i;history.push(i);hintCell=-1;$('hint-text').hidden=true;tiles=rotateTile(tiles,i);moves++;const won=trace(tiles).complete;soundNote(won);draw(true);}
 function navigate(e,i){const [x,y]=coords(i);let nx=x,ny=y;if(e.key==='ArrowLeft')nx--;else if(e.key==='ArrowRight')nx++;else if(e.key==='ArrowUp')ny--;else if(e.key==='ArrowDown')ny++;else return;e.preventDefault();nx=Math.min(SIZE-1,Math.max(0,nx));ny=Math.min(SIZE-1,Math.max(0,ny));focused=id(nx,ny);grid.children[focused].focus();}
 function open(i){level=i;tiles=clone(levels[level].initial);moves=0;focused=0;hintCell=-1;history=[];$('hint-text').hidden=true;draw();}
 $('level').replaceChildren(...levels.map((l,i)=>new Option('Garden '+l.number+(i<5?' · Mirrors':i<10?' · Winding paths':' · Prisms'),String(i))));
 $('undo').addEventListener('click',()=>{if(!history.length)return;const i=history.pop();tiles=rotateTile(tiles,i);focused=i;moves--;hintCell=-1;$('hint-text').hidden=true;draw();});
 $('hint').addEventListener('click',()=>{if(complete)return;const goal=levels[level].solution,path=trace(goal).lit;hintCell=tiles.findIndex((t,i)=>['mirror','prism'].includes(t.kind)&&path.has(i)&&t.state!==goal[i].state);if(hintCell<0)return;const [x,y]=coords(hintCell);$('hint-text').textContent='Try turning the highlighted '+tiles[hintCell].kind+' at row '+(y+1)+', column '+(x+1)+'.';$('hint-text').hidden=false;draw();});
 $('level').addEventListener('change',()=>open(Number($('level').value)));$('reset').addEventListener('click',()=>open(level));next.addEventListener('click',()=>{if(complete&&level<24)open(level+1);});
 $('sound').addEventListener('click',()=>{sound=!sound;$('sound').textContent=sound?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(sound));if(sound)soundNote();else if(ctx?.state==='running')ctx.suspend().catch(()=>{});});
 window.addEventListener('pagehide',()=>{if(ctx)ctx.close().catch(()=>{});});
 draw();
}

