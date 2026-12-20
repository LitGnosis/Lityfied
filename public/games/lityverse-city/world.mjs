export const limit=35;
export const trials=[
 {id:'echo',name:'Echo Chamber',x:-18,z:9,color:'#54e5e3',desc:'Memorize the lantern pattern, then replay it.'},
 {id:'pulse',name:'Pulse Foundry',x:18,z:9,color:'#ed8cfc',desc:'Strike six times while the needle crosses the highlighted window.'},
 {id:'grid',name:'Mirror Archive',x:0,z:-22,color:'#fdd177',desc:'Light all nine mirrors. Each move flips the tile and its neighbors.'}
];
export const roof=[
 [-8,-10,1.8],[-3,-12,2.65],[2,-14,3.4],[7,-16,4.1],[12,-18,4.8]
].map(([x,z,y],i)=>({x,z,y,w:2.9,d:3.2,i}));
export const crystals=[
 [-13,17,.8],[12,21,.8],[-23,-11,.8],[23,-9,.8],[-17,-23,.8]
].map(([x,z,y],i)=>({x,z,y,i}));
export const buildings=[
 [-24,9,9,12,9],[-15,0,9,6,5.2],[24,9,9,12,12],[15,0,9,6,6.5],
 [-13,27,8,8,10],[0,27,14,6,13],[13,28,8,7,8],[-28,-13,6,10,15],
 [27,-13,6,11,14],[-15,-30,11,6,9],[0,-30,12,7,14],[17,-29,9,10,11]
].map(([x,z,w,d,h])=>({x,z,w,d,h}));
export const solids=[...buildings.map(b=>({...b,y:b.h})),...roof.map(b=>({...b,platform:true})),{x:-11.5,z:-8,y:.85,w:2.5,d:3},{x:15.5,z:-19,y:3.2,w:3.2,d:3.5},{x:18.8,z:-20,y:1.6,w:3,d:3}];
export const gate={x:0,z:18};
export const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<r;
const radius=.34;
export function fresh(){return {x:0,y:0,z:12,v:0,yaw:0,heading:Math.PI,on:true,shards:new Set(),badges:new Set(),checkpoint:0,wins:false,landed:null};}
const footprint=(x,z,b,r=radius)=>Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r;
export function step(p,axis,look,jump,dt){
 dt=Math.min(dt,.033);
 if(jump&&p.on){p.v=8.35;p.on=false;}
 let {x,z}=axis;let l=Math.hypot(x,z);if(l>1){x/=l;z/=l;}
 let sx=Math.sin(look),cx=Math.cos(look),dx=x*cx+z*sx,dz=x*sx-z*cx;
 if(l>.03)p.heading=Math.atan2(dx,dz);
 const block=(nx,nz)=>solids.some(b=>p.y<b.y-.045&&footprint(nx,nz,b));
 const speed=6.35*dt,nx=Math.max(-limit,Math.min(limit,p.x+dx*speed)),nz=Math.max(-limit,Math.min(limit,p.z+dz*speed));
 if(!block(nx,p.z))p.x=nx;if(!block(p.x,nz))p.z=nz;
 p.v-=13.3*dt; const y=p.y+p.v*dt;
 const hits=solids.filter(b=>footprint(p.x,p.z,b)&&p.y>=b.y-.001&&y<=b.y&&p.v<=0).sort((a,b)=>b.y-a.y);
 let surface=hits[0];p.landed=surface??null;
 if(surface||y<=0){p.y=surface?.y??0;p.v=0;p.on=true;}else{p.y=y;p.on=false;}
 if(surface?.platform&&surface.i===p.checkpoint)p.checkpoint++;
 for(const c of crystals)if(near(p,c,.92)&&Math.abs(p.y-c.y)<1.3)p.shards.add(c.i);
 return p;
}
export const gateReady=p=>p.shards.size===5&&p.badges.size===3&&p.checkpoint===roof.length;
export const flip=(tiles,i)=>tiles.map((v,j)=>(Math.abs(i%3-j%3)+Math.abs(Math.floor(i/3)-Math.floor(j/3))<=1)?!v:v);
export const puzzle=()=>[0,2,4,7].reduce(flip,Array(9).fill(true));
