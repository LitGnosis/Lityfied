// Original deterministic 2D platformer. No assets, accounts, storage or network.
export const WIDTH=960,HEIGHT=540,COUNT=20,DT=1/120;
const box=(x,y,w,kind='solid')=>({x,y,w,h:20,kind});
export function level(n){
 if(!Number.isInteger(n)||n<1||n>COUNT)throw Error('Invalid level.');
 const v=n-1,chapter=Math.floor(v/5),wiggle=(v%5)*4;
 const a=box(0,465,168-wiggle),b=box(230+wiggle,427-chapter*5,112-chapter*5,'hidden'),c=box(390+wiggle,392+(v%3)*6,140-wiggle),d=box(585+wiggle,355-chapter*3,118-wiggle,chapter>=1?'hidden':'solid'),e=box(780+wiggle,319+(v%2)*8,180-wiggle);
 const walk=[a,b,c,d,e],decoys=[box(174+wiggle,460-chapter*5,76,'false'),box(530+wiggle,389,60,'false'),box(710+wiggle,345,65,'false')];
 // Each stage has a platform-edge trap; safe landing centre remains viable.
 const spikes=[{x:a.w-21,y:a.y-15,w:14,h:15},{x:c.x+c.w-19,y:c.y-15,w:13,h:15}];
 if(chapter>=2)spikes.push({x:e.x+15,y:e.y-15,w:14,h:15});
 return {n,name:['Veiled threshold','Echo bridge','Glass stair','Shifting ledge','False horizon'][v%5],chapter:chapter+1,pulseTime:3-chapter*.35,platforms:[...walk,...decoys],walk,spikes,goal:{x:915,y:e.y-54,w:34,h:54}};
}
export function create(n=1){const l=level(n);return {level:l,player:{x:35,y:l.walk[0].y-34,w:26,h:34,vx:0,vy:0,ground:true},status:'ready',pulse:0,cooldown:0,time:0,deaths:0,jumpHeld:false,jumpBuffer:0,coyote:0,flash:0};}
export function reset(s,countDeath=false){const deaths=s.deaths+(countDeath?1:0),r=create(s.level.n);Object.assign(s,r,{status:'playing',deaths});return s}
export function next(s){if(s.status!=='won')return false;if(s.level.n===COUNT){s.status='complete';return false}const deaths=s.deaths;Object.assign(s,create(s.level.n+1),{status:'playing',deaths});return true}
export function reveal(s){if(s.status==='playing'&&s.cooldown<=0){s.pulse=s.level.pulseTime;s.cooldown=0.75;s.flash=.25;return true}return false}
const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
export function step(s,input={},dt=DT){
 if(s.status!=='playing')return;
 dt=Math.min(.04,Math.max(0,dt));s.time+=dt;s.pulse=Math.max(0,s.pulse-dt);s.cooldown=Math.max(0,s.cooldown-dt);s.flash=Math.max(0,s.flash-dt);
 if(input.pulse)reveal(s);
 const p=s.player,oldBottom=p.y+p.h;
 p.vx=(Number(!!input.right)-Number(!!input.left))*300;
 // Small accessibility windows absorb touch/keyboard timing near platform edges.
 s.coyote=p.ground ? .10 : Math.max(0,s.coyote-dt);
 s.jumpBuffer=Math.max(0,s.jumpBuffer-dt);
 if(input.jump&&!s.jumpHeld)s.jumpBuffer=.13;
 if(s.jumpBuffer>0&&(p.ground||s.coyote>0)){p.vy=-650;p.ground=false;s.jumpBuffer=0;s.coyote=0;}
 s.jumpHeld=!!input.jump;
 p.vy+=1600*dt;p.x=Math.max(0,Math.min(WIDTH-p.w,p.x+p.vx*dt));p.y+=p.vy*dt;p.ground=false;
 const active=s.level.platforms.filter(q=>q.kind==='solid'||q.kind==='hidden'&&s.pulse>0).sort((a,b)=>a.y-b.y);
 if(p.vy>=0){for(const q of active){if(p.x+p.w>q.x+1&&p.x<q.x+q.w-1&&oldBottom<=q.y+1&&p.y+p.h>=q.y){p.y=q.y-p.h;p.vy=0;p.ground=true;break}}}
 if(p.y>HEIGHT+60||s.level.spikes.some(q=>overlap({x:p.x+3,y:p.y+2,w:p.w-6,h:p.h-2},q))){reset(s,true);return}
 if(overlap(p,s.level.goal)&&p.ground){s.status='won';}
}

