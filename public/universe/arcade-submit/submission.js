import{validateZip}from'./submission-core.js';
const get=id=>document.getElementById(id);let checked=null,upload=0,active=null;
const update=()=>{const disabled=!checked||!get('rights').checked||!get('title').value.trim()||!get('creator').value.trim();get('download').disabled=disabled;get('draft').disabled=disabled;};
get('zip').addEventListener('change',async()=>{const id=++upload;active?.abort();active=new AbortController();const signal=active.signal;checked=null;get('summary').replaceChildren();get('brief-status').textContent='';get('status').textContent='Verifying ZIP integrity and supported static files locally…';update();try{const f=get('zip').files[0];if(!f||f.size>20*1048576)throw Error('Choose a ZIP within 20 MiB.');const bytes=await f.arrayBuffer();if(id!==upload)return;const result=await validateZip(bytes,{signal});if(id!==upload)return;const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');if(id!==upload)return;checked={...result,sha256:sha};get('status').textContent='Static ZIP integrity and signature preflight passed; not a safety or publishing approval.';for(const text of [result.entries+' directory entries; '+result.files.length+' verified files',result.verifiedExpandedBytes+' verified expanded bytes','Root index.html and per-file CRC verified',result.flags.externalReferenceFiles+' possible external-reference file(s); '+result.flags.networkOrStorageCodeFiles+' possible network/storage-code file(s), not executed','SHA-256 '+sha]){const li=document.createElement('li');li.textContent=text;get('summary').append(li)}}catch(e){if(id===upload)get('status').textContent=e.message;}finally{if(id===upload)update()}});
for(const id of ['title','creator','rights'])get(id).addEventListener('input',update);
const buildBrief=()=>{
 if(!checked||!get('rights').checked)return null;
 const clean=(key,n)=>get(key).value.trim().slice(0,n);
 const brief={schema:'lityfied-game-review/v2',title:clean('title',100),creator:clean('creator',100),genre:clean('genre',80),controls:clean('controls',500),declaredRights:true,package:checked,status:'local-review-not-submitted'};
 return brief.title&&brief.creator?brief:null;
};
get('download').addEventListener('click',()=>{const brief=buildBrief();if(!brief)return;const blob=new Blob([JSON.stringify(brief,null,2)],{type:'application/json'});const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='lityfied-game-review.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);get('brief-status').textContent='Local brief ready to download. No submission was sent.';});
get('draft').addEventListener('click',()=>{
 const brief=buildBrief();if(!brief)return;
 const subject='Lityfied game publishing inquiry';
 const body=['Hello Lityfied Studio,','','I would like to discuss evaluation of my original HTML5 game.','Title: '+brief.title,'Creator / studio: '+brief.creator,'Genre: '+(brief.genre||'To discuss'),'Controls and supported devices: '+(brief.controls||'To discuss'),'Package SHA-256: '+brief.package.sha256,'I attest that I own or have permission to use the assets. The package passed local static integrity and signature preflight only; no code was executed.','','Please advise on your human review requirements and proposed written rights and compensation terms.','Thank you.'].join('\n');
 const a=document.createElement('a');a.href='mailto:contact@lityfied.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);document.body.append(a);a.click();a.remove();
 get('brief-status').textContent='Email draft requested. Review and send it in your mail app. No submission was sent by this page.';
});
get('reset').addEventListener('click',()=>{
 ++upload;active?.abort();active=null;checked=null;
 for(const id of ['zip','title','creator','genre','controls'])get(id).value='';
 get('rights').checked=false;get('summary').replaceChildren();get('status').textContent='No file selected.';get('brief-status').textContent='Local details cleared.';update();get('zip').focus();
});
