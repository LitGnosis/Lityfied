import {MAX_ASSETS,MAX_CTAS,formats,stages,assetKinds,sources,statuses,ctaKinds,buildPacket,asText} from './creator-review-core.mjs';
const $=id=>document.getElementById(id),form=$('review-form');
let packet=null;
function optionList(select,values){for(const value of values){const o=document.createElement('option');o.value=value;o.textContent=value;select.append(o)}}
optionList($('format'),formats);optionList($('stage'),stages);
function invalidate(){packet=null;$('output').hidden=true;$('preview').value='';$('gaps').replaceChildren()}
function field(parent,name,caption,type,values=0,max=0){
 const label=document.createElement('label');label.textContent=caption;
 const input=document.createElement(type==='select'?'select':'input');input.name=name;
 if(type==='select')optionList(input,values);else {input.type=type;input.autocomplete='off';if(max)input.maxLength=max}
 if(type!=='checkbox')input.required=name!=='evidence';else label.className='check';
 label.append(input);parent.append(label);return input;
}
function row(kind){
 const target=$(kind==='asset'?'assets':'ctas'),max=kind==='asset'?MAX_ASSETS:MAX_CTAS;
 if(target.children.length>=max){$('status').textContent='Limit reached.';return}
 invalidate();
 const fs=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=kind==='asset'?'Asset evidence':'CTA proposal';fs.append(legend);
 const grid=document.createElement('div');grid.className='grid';fs.append(grid);
 if(kind==='asset'){
  field(grid,'name','Asset or category name','text',null,100);field(grid,'kind','Asset category','select',assetKinds);field(grid,'source','Rights/source category','select',sources);field(grid,'status','Evidence status','select',['Evidence missing','Unresolved / restricted','Evidence available']);field(fs,'evidence','Evidence reference (nonconfidential)','text',null,180);
 }else{
  field(grid,'label','CTA label','text',null,80);field(grid,'kind','Purpose','select',ctaKinds);field(grid,'url','Public HTTPS destination','url',null,512);field(grid,'disclosure','Disclosure / affiliation note','text',null,160);field(fs,'creatorAttestsControl','I own or have permission to use this destination.','checkbox');
 }
 const remove=document.createElement('button');remove.type='button';remove.className='secondary';remove.textContent=kind==='asset'?'Remove asset':'Remove CTA';remove.addEventListener('click',()=>{fs.remove();invalidate()});fs.append(remove);target.append(fs);
}
function rows(id){return [...$(id).querySelectorAll('fieldset')].map(fs=>Object.fromEntries([...fs.querySelectorAll('input,select')].map(i=>[i.name,i.type==='checkbox'?i.checked:i.value])))}
$('add-asset').addEventListener('click',()=>row('asset'));$('add-cta').addEventListener('click',()=>row('cta'));
form.addEventListener('input',()=>{if(packet){invalidate();$('status').textContent='Draft changed. Prepare a new review packet.'}});
form.addEventListener('submit',e=>{
 e.preventDefault();invalidate();if(!form.reportValidity())return;
 try{
 const raw=Object.fromEntries(['creator','region','title','format','stage','concept','portfolio','requestedUse','territory','term','ai','likeness','moderation'].map(id=>[id,$(id).value.replace(/\r?\n/g,' ')]));
 raw.adult=$('adult').checked;raw.reviewOnly=$('reviewOnly').checked;raw.assets=rows('assets');raw.ctas=rows('ctas');
 packet=buildPacket(raw);$('readiness').textContent=packet.readiness;
 for(const message of packet.gaps){const li=document.createElement('li');li.textContent=message;$('gaps').append(li)}
 $('preview').value=asText(packet);$('output').hidden=false;$('status').textContent='Private packet prepared. Nothing was sent or approved.';
 }catch(error){$('status').textContent=error.message}
});
function download(kind){if(!packet)return;const contents=kind==='json'?JSON.stringify(packet,null,2):asText(packet),url=URL.createObjectURL(new Blob([contents],{type:kind==='json'?'application/json':'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='lityfied-private-creator-review.'+kind;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);$('status').textContent='Download prepared. No data was submitted.'}
$('json').addEventListener('click',()=>download('json'));$('txt').addEventListener('click',()=>download('txt'));
$('clear').addEventListener('click',()=>{form.reset();$('assets').replaceChildren();$('ctas').replaceChildren();invalidate();row('asset');$('status').textContent='Draft cleared. Downloads already saved remain on your device.'});
row('asset');
