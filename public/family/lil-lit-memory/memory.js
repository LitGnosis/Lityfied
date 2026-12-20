(()=>{'use strict';
 const boards={
  garden:{name:'Little Garden',images:['sprout','blossom','acorn','snail']},
  trail:{name:'Valley Trail',images:['kite','boot','cloud','cart','peach','puddle']},
  lantern:{name:'Lantern Evening',images:['lantern','moon','star','owl','shell','book','bubble','leaf']}
 };
 const labels={sprout:'Sprout',blossom:'Blossom',acorn:'Acorn',snail:'Snail',kite:'Kite',boot:'Boot',cloud:'Cloud',cart:'Cart',peach:'Peach',puddle:'Puddle',lantern:'Lantern',moon:'Moon',star:'Star',owl:'Owl',shell:'Shell',book:'Book',bubble:'Bubble',leaf:'Leaf'};
 const $=id=>document.getElementById(id),svgNS='http://www.w3.org/2000/svg',grid=$('grid');
 let deck=[],matched=new Set(),open=[],board,focusAt=0,silent=true,audio=null;
 function mixing(ids){
  const a=[...ids,...ids];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
 }
 function sound(freq){
  if(silent)return;
  try{
   audio??=new AudioContext();void audio.resume();
   const o=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
   o.type='sine';o.frequency.value=freq;gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.045,t+.022);
   gain.gain.exponentialRampToValueAtTime(.001,t+.15);o.connect(gain);gain.connect(audio.destination);o.start(t);o.stop(t+.17);
  }catch{}
 }
 function hint(text){$('hint').textContent=text}
 function updateProgress(){
  $('progress').textContent=(matched.size/2)+' of '+board.images.length+' pairs';
  $('hide').hidden=open.length!==2;
  $('done').hidden=matched.size!==deck.length;
 }
 function face(b,id){
  const svg=document.createElementNS(svgNS,'svg'),use=document.createElementNS(svgNS,'use'),cap=document.createElement('span');
  svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  use.setAttribute('href','pictures.svg#'+id);svg.append(use);cap.textContent=labels[id];b.append(svg,cap);
 }
 function draw(){
  const f=Number(document.activeElement?.dataset.card),buttons=[];
  grid.dataset.size=String(deck.length);
  for(let i=0;i<deck.length;i++){
   const found=matched.has(i),shown=found||open.includes(i),b=document.createElement('button');
   b.type='button';b.className='cell '+(found?'match':shown?'open':'closed');b.dataset.card=String(i);b.tabIndex=i===focusAt?0:-1;
   b.setAttribute('aria-label','Card '+(i+1)+(shown?', '+labels[deck[i]]+(found?', matched':''):', face down'));
   if(shown)face(b,deck[i]);
   if(found)b.setAttribute('aria-disabled','true');
   b.onclick=()=>choose(i);
   b.onfocus=()=>{focusAt=i;for(const other of grid.children)other.tabIndex=other===b?0:-1};
   b.onkeydown=e=>{
    const col=getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;
    const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-col,ArrowDown:col,Home:-i,End:deck.length-1-i};
    if(!(e.key in steps))return;
    e.preventDefault();const to=Math.max(0,Math.min(deck.length-1,i+steps[e.key]));grid.children[to]?.focus();
   };
   buttons.push(b);
  }
  grid.replaceChildren(...buttons);updateProgress();
  if(Number.isInteger(f))grid.children[f]?.focus({preventScroll:true});
 }
 function choose(i){
  if(matched.has(i)||open.includes(i))return;
  if(open.length===2){hint('Look at the two pictures. Turn both cards back when you’re ready.');return}
  open.push(i);focusAt=i;sound(380);
  const label=labels[deck[i]];
  if(open.length===1)hint(label+'. Choose one more card.');
  else{
   const [a,b]=open;
   if(deck[a]===deck[b]){
    matched.add(a);matched.add(b);open=[];sound(470);
    if(matched.size===deck.length){hint('All '+board.images.length+' pairs are matched. Nice noticing!');sound(590)}
    else hint('Two '+label.toLowerCase()+' pictures match. Look for another pair.');
   }else hint(labels[deck[a]]+' and '+labels[deck[b]]+' are different. Turn both cards back whenever you like.');
  }
  draw();
 }
 function newBoard(focus=false){
  board=boards[$('board-choice').value];deck=mixing(board.images);matched=new Set();open=[];focusAt=0;
  $('board-title').textContent=board.name;
  hint('Turn over two cards. Take all the time you need.');draw();
  if(focus)grid.children[0]?.focus();
 }
 $('board-choice').onchange=()=>newBoard();
 $('restart').onclick=()=>newBoard(true);$('again').onclick=()=>newBoard(true);
 $('hide').onclick=()=>{
  if(open.length!==2)return;
  const i=open[0];open=[];focusAt=i;hint('Both cards are face down. Look for another pair.');draw();grid.children[i]?.focus();
 };
 $('help-button').onclick=()=>$('help').showModal();
 $('sound').onclick=()=>{silent=!silent;$('sound').textContent=silent?'Sound off':'Sound on';$('sound').setAttribute('aria-pressed',String(!silent));sound(440)};
 newBoard();
})();
