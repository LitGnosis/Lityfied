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
export const difficulties={
 story:{name:'Story',window:.245,release:.25,scale:1.32,minHit:65,minScore:55},
 standard:{name:'Standard',window:WINDOW,release:.185,scale:1,minHit:70,minScore:60},
 expert:{name:'Expert',window:.151,release:.16,scale:.86,minHit:75,minScore:65},
 master:{name:'Master',window:.123,release:.134,scale:.72,minHit:80,minScore:70}
};
function chartFor(chart,level){
 const source=chart.notes;
 if(level==='standard')return source;
 if(level==='story')return source.filter((n,i)=>n.kind!=='t'||i%3!==1);
 const extra=[];
 for(let bar=0;bar<chart.bars.length;bar++){
  // Curated additional offbeats and lanes, not generated from randomness.
  const plan=level==='expert'?[ [[.75,1],[3.25,3]],[[1.25,3],[2.75,0]],[[.75,2],[3.25,1]],[[.25,0],[2.75,3]] ]
   :[ [[.25,3],[.75,1],[1.75,2],[3.25,0]],[[.25,0],[1.25,1],[2.25,3],[3.25,2]],[[.25,2],[1.25,1],[2.25,0],[3.25,3]],[[.25,1],[1.25,3],[2.25,2],[3.25,0]] ];
  for(const [off,l] of plan[bar%4]){
   const at=LEAD+(bar*4+off)*chart.beat;
   // Never lay an extra hit inside a live hold or alongside an existing hit.
   if(source.some(n=>Math.abs(n.at-at)<.19*chart.beat||(n.kind==='h'&&n.at<=at&&at<=n.at+n.dur)))continue;
   extra.push({id:1000+extra.length,at,lane:l,kind:'t',dur:0});
  }
 }
 return [...source,...extra].sort((a,b)=>a.at-b.at);
}
export const controls=['D','F','J','K'];
export function session(chart,practice=false,level='standard'){
 const rules=difficulties[level]||difficulties.standard;
 return {chart,rules,notes:chartFor(chart,level).filter(n=>!practice||n.at<LEAD+16*chart.beat).map(n=>({...n,state:'waiting'})),practice,
 length:practice?LEAD+17*chart.beat:chart.length,points:0,combo:0,best:0,hit:0,miss:0,feedback:'Get ready.'};
}
function rate(error,scale){return error<=.070*scale?['Perfect',100]:error<=.124*scale?['Good',76]:['Late / Early',45]}
function apply(g,n,error){
 const [text,point]=rate(error,g.rules.scale);n.state='hit';g.hit++;g.combo++;g.best=Math.max(g.best,g.combo);g.points+=point;g.feedback=text+' · '+g.combo+' combo';
}
function miss(g,n,text='Miss'){
 n.state='miss';g.combo=0;g.miss++;g.feedback=text;
}
export function expire(g,time){
 for(const n of g.notes){
  if(n.state==='waiting'&&time>n.at+g.rules.window)miss(g,n);
  else if(n.state==='held'&&time>n.at+n.dur+g.rules.release+.035)miss(g,n,'Hold ended late');
 }
}
export function press(g,lane,kind,time){
 expire(g,time);
 const n=g.notes.filter(n=>n.state==='waiting'&&(lane===null||n.lane===lane)&&Math.abs(n.at-time)<=g.rules.window)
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
 if(drift>g.rules.release){miss(g,n,'Release at the end of the bar');return false}
 apply(g,n,Math.max(n.startError,drift));return true;
}
export function finish(g){
 expire(g,g.length+1);
 const accuracy=Math.round(100*g.hit/g.notes.length);
 const score=Math.round(100*g.points/(100*g.notes.length));
 return {accuracy,score,pass:accuracy>=g.rules.minHit&&score>=g.rules.minScore,best:g.best,notes:g.notes.length};
}
export function calibration(times){
 if(!times.length)return 0;
 const a=[...times].sort((x,y)=>x-y);return Math.round(Math.max(-150,Math.min(150,a[Math.floor(a.length/2)])));
}
