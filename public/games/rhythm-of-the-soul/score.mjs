export const LEAD=1.7, WINDOW=.185;
const songs=[
 {id:'lantern',name:'Lantern Pulse',style:'Downtempo · 96 BPM',bpm:96,scale:[45,48,52,55,57,60,64,67],root:[0,0,2,2,3,3,1,1,0,0,2,3],music:'sine',
 // Beat offsets within each four-beat bar. lane 0–3, tap t, hold h, swipe l/r.
 bars:[[[0,0],[1,2],[2,1],[3,3]],[[0,0],[1.5,3],[2.5,2],[3.5,1]],[[0,1,'h',1.5],[2,3],[3,2]],[[0,2],[1,1],[2,0,'r'],[3,3]],[[0,3],[.5,1],[1.5,2],[3,0]],[[0,2,'h',1.5],[2,0],[3,3]],[[0,0],[1,2,'l'],[2,1],[3.5,3]],[[0,3,'h',1.25],[2,1],[3,2]],[[0,0],[1,3],[2,2],[3,1]],[[0,1,'r'],[1,2],[2,3,'l'],[3,0]],[[0,0,'h',1.5],[2,3],[3,1]],[[0,3],[1,2],[2,1],[3,0]]] },
 {id:'gate',name:'Citadel Syncopation',style:'Synthwave · 124 BPM',bpm:124,scale:[43,46,48,50,53,55,58,60,62],root:[0,2,3,1,0,2,3,1,0,2,3,0],music:'triangle',
 bars:[[[0,0],[.5,1],[1.5,3],[2,2],[3,0]],[[0,3],[1,2],[1.5,0],[2.5,1],[3.5,2]],[[0,1,'h',1.5],[2,2],[2.5,0],[3.5,3]],[[0,3,'l'],[1,2],[1.5,1],[2,0,'r'],[3.5,2]],[[0,1],[.5,3],[1.5,2],[2.5,0],[3.5,1]],[[0,0,'h',1.5],[2,1],[2.5,3],[3.5,2]],[[0,2],[1,0,'r'],[2,3,'l'],[3,1],[3.5,2]],[[0,3,'h',1.5],[2,0],[2.5,1],[3.5,2]],[[0,0],[.5,3],[1.5,1],[2.5,2],[3.5,3]],[[0,3,'l'],[1,0,'r'],[2,1],[2.5,2],[3.5,1]],[[0,2,'h',1.5],[2,0],[2.5,3],[3.5,2]],[[0,3],[.5,1],[1.5,2],[2.5,0],[3.5,3]]] }
];
export const charts=songs.map(s=>{
 const beat=60/s.bpm;
 const notes=s.bars.flatMap((bar,b)=>bar.map(([offset,lane,kind='t',d=0],i)=>({id:b*8+i,at:LEAD+(b*4+offset)*beat,lane,kind,dur:d*beat})));
 return {...s,beat,notes,length:LEAD+(s.bars.length*4+2)*beat};
});
export const controls=['D','F','J','K'];
export function session(chart,practice=false){
 return {chart,notes:chart.notes.filter(n=>!practice||n.at<LEAD+16*chart.beat).map(n=>({...n,state:'waiting'})),practice,
 length:practice?LEAD+17*chart.beat:chart.length,points:0,combo:0,best:0,hit:0,miss:0,feedback:'Get ready.'};
}
function rate(error){return error<=.070?['Perfect',100]:error<=.124?['Good',76]:['Late / Early',45]}
function apply(g,n,error){
 const [text,point]=rate(error);n.state='hit';g.hit++;g.combo++;g.best=Math.max(g.best,g.combo);g.points+=point;g.feedback=text+' · '+g.combo+' combo';
}
function miss(g,n,text='Miss'){
 n.state='miss';g.combo=0;g.miss++;g.feedback=text;
}
export function expire(g,time){
 for(const n of g.notes){
  if(n.state==='waiting'&&time>n.at+WINDOW)miss(g,n);
  else if(n.state==='held'&&time>n.at+n.dur+.22)miss(g,n,'Hold ended late');
 }
}
export function press(g,lane,kind,time){
 expire(g,time);
 const n=g.notes.filter(n=>n.state==='waiting'&&(lane===null||n.lane===lane)&&Math.abs(n.at-time)<=WINDOW)
 .filter(n=>kind==='t'?(n.kind==='t'||n.kind==='h'):kind===n.kind).sort((a,b)=>Math.abs(a.at-time)-Math.abs(b.at-time))[0];
 if(!n){g.feedback='No matching note';return false}
 const error=Math.abs(n.at-time);
 if(n.kind==='h'){n.state='held';n.startError=error;g.feedback='Hold the lane';return true}
 apply(g,n,error);return true;
}
export function release(g,lane,time){
 expire(g,time);
 const n=g.notes.find(n=>n.state==='held'&&n.lane===lane);
 if(!n)return false;
 const drift=Math.abs(n.at+n.dur-time);
 if(drift>.185){miss(g,n,'Release at the end of the bar');return false}
 apply(g,n,Math.max(n.startError,drift));return true;
}
export function finish(g){
 expire(g,g.length+1);
 const accuracy=Math.round(100*g.hit/g.notes.length);
 const score=Math.round(100*g.points/(100*g.notes.length));
 return {accuracy,score,pass:accuracy>=70&&score>=60,best:g.best,notes:g.notes.length};
}
export function calibration(times){
 if(!times.length)return 0;
 const a=[...times].sort((x,y)=>x-y);return Math.round(Math.max(-150,Math.min(150,a[Math.floor(a.length/2)])));
}
