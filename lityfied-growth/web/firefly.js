'use strict';
const $=id=>document.getElementById(id);
let cfg,requestId=null,requestBody=null;
async function api(path,options={}){
 const r=await fetch('/v1/firefly/'+path,{credentials:'same-origin',...options});
 const d=await r.json();if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Request rejected');return d;
}
function update(){
 const mode=$('operation').value;
 for(const id of ['source','mask','style','structure']){
  const visible=id==='source'?mode!=='generate':id==='mask'?mode==='fill':mode==='generate';
  $(id+'Label').hidden=!visible;$(id).disabled=!visible;
 }
}
async function b64(file){
 if(!file)return null;
 if(file.size>1000000)throw Error('Each input must be under 1 MB');
 return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)});
}
async function refresh(){
 try{
 const data=await api('jobs');$('jobs').replaceChildren();
 $('status').textContent=(cfg?.enabled?'Firefly ready':'Firefly unavailable')+' · '+data.credits+' cinema credits';
 for(const j of data.jobs){const li=document.createElement('li');li.textContent=j.operation+' · '+j.state+' · '+j.credits+' credits'+(j.error?' · '+j.error:'');
 if(j.state==='complete'){const b=document.createElement('button');b.textContent='Download';b.onclick=async()=>{try{const d=await api('jobs/'+j.id+'/download');location.href=d.url}catch(e){$('status').textContent=e.message}};li.append(' ',b)}
 $('jobs').append(li)}
 }catch(e){$('status').textContent=e.message+' · Sign in first if required.'}
}
$('operation').onchange=update;update();$('refresh').onclick=refresh;
$('form').onsubmit=async e=>{
 e.preventDefault();$('submit').disabled=true;
 try{
 const body={operation:$('operation').value,prompt:$('prompt').value,width:Number($('width').value),height:Number($('height').value),content_class:$('content').value,strength:Number($('strength').value),rights:$('rights').checked,max_credits:cfg.credits};
 for(const id of ['source','mask','style','structure'])if(!$(id).disabled)body[id]=await b64($(id).files[0]);
 const encoded=JSON.stringify(body);if(encoded.length>1900000)throw Error('Combined input too large');
 if(requestBody!==encoded){requestId=crypto.randomUUID();requestBody=encoded}
 if(!confirm('Reserve '+cfg.credits+' credits for this Adobe Firefly request?'))return;
 const d=await api('jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,request_id:requestId})});
 requestId=null;requestBody=null;$('status').textContent='Job '+d.state;await refresh();
 }catch(e){$('status').textContent=e.message}finally{$('submit').disabled=!cfg?.enabled}
};
(async()=>{try{cfg=await api('config');$('submit').disabled=!cfg.enabled;$('submit').textContent='Generate · '+cfg.credits+' credits';await refresh()}catch(e){$('status').textContent=e.message}})();
setInterval(refresh,12000);
