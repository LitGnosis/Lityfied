export const MAP=[
'###############',
'#S..1.#..2..B.#',
'#.##..#..###..#',
'#......~......#',
'#..O..#~#...M.#',
'#.K.P.#~#..3..#',
'#......G......#',
'#.....~.......#',
'#..O..#~##....#',
'#.....#~...F..#',
'###############'];
export const DIR={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
export const tile=(x,y)=>MAP[y]?.[x]??'#';
export const at=(s,x,y)=>s.crate[0]===x&&s.crate[1]===y?'K':tile(x,y)==='K'?'.':tile(x,y);
export function start(){return {x:2,y:3,lantern:38,crate:[2,5],oils:[],locks:[],rescued:false,outcome:'',message:'The courier never returned. A beacon can warn the town, or take the ferry before your flame dies.'}}
export const powered=s=>s.crate.join()==='4,5';
const message=(s,text)=>{s.message=text;return s};
export function step(s,action){
 if(s.outcome)return s;
 s={...s};const terrain=at(s,s.x,s.y);
 if(action==='interact'){
  if(terrain==='S')return message(s,'The moon locks open from waxing to full to waning: touch 2, then 1, then 3. The beacon also needs its courier.');
  if(terrain==='O'){const key=s.x+','+s.y;if(s.oils.includes(key))return message(s,'This oil flask is empty.');s.oils=[...s.oils,key];s.lantern+=25;return message(s,'Oil recovered. Your lantern gains 25 light.');}
  if('123'.includes(terrain)){if(s.locks.length===3)return message(s,'The three locks remain aligned.');const expect='213'[s.locks.length];if(terrain!==expect){s.locks=[];return message(s,'The locks reset. The old sign gives their order.');}s.locks=[...s.locks,terrain];return message(s,s.locks.length===3?'The beacon shutter opens in the distance.':'One moon lock clicks.');}
  if(terrain==='M'){s.rescued=true;return message(s,'You untie the courier. She carries a spark from the old beacon.');}
  if(terrain==='B'){if(!s.rescued||s.locks.length!==3)return message(s,'The beacon needs all three moon locks and the rescued courier.');s.outcome='beacon';return message(s,'Beacon ending: you and the courier light the watchtower. The town now has a safe road home.');}
  if(terrain==='F'){s.outcome=s.rescued?'shared-ferry':'solo-ferry';return message(s,s.rescued?'Shared Ferry ending: you bring the courier aboard. The town remains unwarned, but neither of you crosses alone.':'Solitary Ferry ending: you escape before dawn. The town remains unwarned and the courier is left behind.');}
  return message(s,'There is nothing to use here. Step onto a marked feature.');
 }
 const d=DIR[action];if(!d)return s;const [dx,dy]=d;const x=s.x+dx,y=s.y+dy,t=at(s,x,y);
 if(t==='#')return message(s,'A rock wall blocks the way.');
 if(t==='G'&&!powered(s))return message(s,'The dry bridge is locked. Push the crate onto the pressure plate.');
 if(t==='K'){if(!['.','P'].includes(at(s,x+dx,y+dy)))return message(s,'No room to push the crate that way.');s.crate=[x+dx,y+dy];}
 s.x=x;s.y=y;s.lantern=Math.max(0,s.lantern-(t==='~'?6:1));
 if(!s.lantern){s.outcome='lost';return message(s,'The lantern goes out. You lost the crossing. Restart to try a different route.');}
 return message(s,t==='~'?'Water burns six light. Find a dry crossing.':t==='K'&&powered(s)?'The pressure plate locks down. The dry bridge is open.':'');
}
