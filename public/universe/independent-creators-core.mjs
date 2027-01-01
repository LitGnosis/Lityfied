const LANES=new Set(['Film or episodic story','Animation or microdrama','Documentary or educational program','Original podcast or audio drama','Original game or interactive story','Other original work']);
const STAGES=new Set(['Concept','Pilot or work in progress','Completed project','Released work']);
const clean=(raw,min,max)=>{if(typeof raw!=='string')return null;const s=raw.trim().normalize('NFC');return s.length>=min&&s.length<=max&&!/[\u0000-\u001f\u007f]/u.test(s)?s:null;};
export function buildCreatorIntroduction(v){
 if(!v||v.confirm!==true||!LANES.has(v.lane)||!STAGES.has(v.stage))return null;
 const name=clean(v.name,2,100),title=clean(v.project,2,120),region=clean(v.region,2,80),summary=typeof v.summary==='string'?clean(v.summary.replace(/\r?\n/g,' '),15,600):null;
 if(!name||!title||!region||!summary)return null;
 let portfolio='Not provided';
 if(v.portfolio){try{const p=new URL(v.portfolio);if(p.protocol!=='https:'||p.username||p.password||(p.search&&!(p.hostname==='www.youtube.com'&&p.pathname==='/watch'&&/^\?v=[-A-Za-z0-9_]{11}$/.test(p.search)))||p.hash||p.port||!p.hostname.includes('.')||p.hostname.endsWith('.local')||/^[0-9.]+$/.test(p.hostname)||p.hostname.endsWith('.internal')||p.hostname.endsWith('.localhost')||v.portfolio.length>260||/[\u0000-\u001f\u007f]/u.test(v.portfolio))return null;portfolio=p.href;}catch{return null;}}
 const body=['Hello Lityfied Studio,','','I would like to introduce an independent project for individual review.','Creator or studio: '+name,'Project: '+title,'Format: '+v.lane,'Region: '+region,'Stage: '+v.stage,'Public portfolio: '+portfolio,'','Proposal: '+summary,'','I am an adult creator or authorized representative. Please let me know the appropriate next step. I understand this inquiry does not grant distribution rights, confirm publishing, or commit either party.'].join('\n');
 return {body,href:'mailto:contact@lityfied.com?subject='+encodeURIComponent('Lityfied independent creator introduction | '+v.lane)+'&body='+encodeURIComponent(body)};
}
