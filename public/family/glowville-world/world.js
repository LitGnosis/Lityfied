'use strict';
const cols=7, rows=5, stream=3;
const friends=new Map([['0,0',['Bubbles','○','Bubbles says, “Hi, Lit!”']],['1,4',['Breathe','☁','Breathe says, “Let’s look at the clouds.”']],['5,1',['Coiny','◉','Coiny says, “We can share our bright ideas.”']],['6,4',['Sprout','❧','Sprout says, “Look how the valley grows!”']]]);
const hill=new Set(['5,0','6,0','5,1','6,1','6,2']);
const lampPlaces=new Set(['5,0','6,1']);
const bridgeRows=new Set([2,3]);
const vec={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
const q=id=>document.getElementById(id);
const key=(x,y)=>x+','+y;
let lit, blooms, decks, lamps, sounds=false, audio;
const squares=[];
function tell(msg){q('notice').textContent=msg}
function startup(){
 lit=[1,2];blooms=new Set();decks=new Set();lamps=new Set();
 tell('This is Lit. Move around or plant a flower.');render();
}
for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
 const tile=document.createElement('button');tile.type='button';tile.dataset.x=x;tile.dataset.y=y;
 tile.addEventListener('click',()=>{
  const d=Math.abs(lit[0]-x)+Math.abs(lit[1]-y);
  if(d===1)walk(x,y);
  else if(d===0)tell('Lit is here. Try a tool below.');
  else tell('Try a square next to Lit first.');
 });
 squares.push(tile);q('field').append(tile);
}
function chime(freq){
 if(!sounds||!audio||audio.state!=='running')return;
 const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=freq;
 g.gain.setValueAtTime(.055,t);g.gain.exponentialRampToValueAtTime(.001,t+.22);
 o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.22);
}
function walk(x,y){
 if(x<0||x>=cols||y<0||y>=rows){tell('That’s the edge of the little valley. Try another way.');return}
 if(x===stream&&!decks.has(y)){tell('See the stream? Build a bridge on a marked blue square.');return}
 lit=[x,y];const id=key(x,y), friend=friends.get(id);
 tell(friend?'Lit found '+friend[0]+'. Say hi!':'Lit is '+(x===stream?'on the bridge.':hill.has(id)?'on the hill.':'in the meadow.'));
 chime(330);render();
}
function make(tool){
 const [x,y]=lit,id=key(x,y);
 if(tool==='flower'){
  if(x===stream||hill.has(id)||friends.has(id)){tell('Flowers like empty green grass. Try a meadow square.');return}
  if(blooms.has(id)){tell('A flower grows here already. Try more green grass.');return}
  blooms.add(id);tell('A new flower opened. Look at its petals!');chime(523);
 }
 if(tool==='bridge'){
  if(Math.abs(x-stream)!==1||!bridgeRows.has(y)){tell('Stand next to a blue square marked ═.');return}
  if(decks.has(y)){tell('That bridge piece is ready. Try the other blue mark.');return}
  decks.add(y);tell('A bridge piece is ready. You can cross it!');chime(415);
 }
 if(tool==='lamp'){
  if(!lampPlaces.has(id)){tell('Find a star on the hill. Then tap Light.');return}
  if(lamps.has(id)){tell('This lantern is already glowing. Try the other star.');return}
  lamps.add(id);tell('The little lantern is glowing!');chime(659);
 }
 if(tool==='hello'){
  const found=friends.get(id);
  tell(found?found[2]:'Find Bubbles, Breathe, Coiny or Sprout, then say hi.');if(found)chime(440);
 }
 render();
}
function render(){
 for(const tile of squares){
  const x=Number(tile.dataset.x),y=Number(tile.dataset.y),id=key(x,y),here=x===lit[0]&&y===lit[1];
  const friend=friends.get(id),flower=blooms.has(id),lamp=lamps.has(id),wood=x===stream&&decks.has(y);
  const ground=wood?'wood':x===stream?'stream':hill.has(id)?'hill':'grass';
  tile.className='tile '+ground+(friend?' friend':'')+(flower?' flower':'')+(lamp?' lamp':'')+(here?' now':'');
  const marker=here?'◆':friend?friend[1]:flower?'✿':lamp?'✦':wood?'━':x===stream&&bridgeRows.has(y)?'═':lampPlaces.has(id)?'☆':'';
  tile.textContent=marker;
  const name=friend?friend[0]:flower?'flower':lamp?'lit lantern':wood?'bridge':x===stream?'stream':lampPlaces.has(id)?'lantern spot':hill.has(id)?'hill':'grass';
  tile.setAttribute('aria-label',(here?'Lit on ':'')+name+', row '+(y+1)+', column '+(x+1));
  tile.setAttribute('aria-current',here?'location':'false');
 }
 for(const [name,done] of [['flower',blooms.size>=3],['bridge',decks.size===2],['lamp',lamps.size===2]]){
  const goal=q('goal-'+name);goal.classList.toggle('done',done);goal.setAttribute('aria-label',goal.textContent+(done?' Done.':''));
 }
 q('finished').hidden=!(blooms.size>=3&&decks.size===2&&lamps.size===2);
}
function move(dir){const [dx,dy]=vec[dir];walk(lit[0]+dx,lit[1]+dy)}
document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.dir)));
document.querySelectorAll('[data-make]').forEach(b=>b.addEventListener('click',()=>make(b.dataset.make)));
document.addEventListener('keydown',event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||event.repeat)return;
 const dirs={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}, tools={f:'flower',b:'bridge',l:'lamp',h:'hello'};
 if(dirs[event.key]){event.preventDefault();move(dirs[event.key]);}
 else if(tools[event.key.toLowerCase()]){event.preventDefault();make(tools[event.key.toLowerCase()]);}
});
q('sound').addEventListener('click',async()=>{
 try{
  if(sounds){sounds=false;q('sound').setAttribute('aria-pressed','false');q('sound').textContent='♫ Sound off';if(audio)await audio.suspend();return}
  audio??=new AudioContext();await audio.resume();sounds=true;q('sound').setAttribute('aria-pressed','true');q('sound').textContent='♫ Sound on';chime(440);
 }catch{tell('Sound isn’t available. You can still play.')}
});
q('restart').addEventListener('click',startup);
startup();
