import { MAX_FILE, normalizeEntry, mergeEntries, parseManifest, parseFeed, parseM3U, serializeChannel } from './creator-channel-core.mjs';
const $=id=>document.getElementById(id);
let entries=[];
const status=message=>{$('message').textContent=message};
function render(){
  $('count').textContent=entries.length+' source'+(entries.length===1?'':'s');
  $('empty').hidden=entries.length>0;
  $('lineup').replaceChildren();
  entries.forEach((entry,index)=>{
    const item=document.createElement('li'),title=document.createElement('strong'),type=document.createElement('span'),url=document.createElement('span');
    title.textContent=entry.title; type.textContent=entry.kind.toUpperCase(); url.textContent=entry.url;
    item.append(title,type,url);
    for(const [label,action,disabled] of [
      ['Move up',()=>{[entries[index-1],entries[index]]=[entries[index],entries[index-1]];render()},index===0],
      ['Move down',()=>{[entries[index+1],entries[index]]=[entries[index],entries[index+1]];render()},index===entries.length-1],
      ['Remove',()=>{entries.splice(index,1);render();status('Source removed.')},false]]){
      const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('aria-label',label+' '+entry.title);button.disabled=disabled;button.addEventListener('click',action);item.append(button);
    }
    $('lineup').append(item);
  });
  $('export').disabled=!entries.length||!$('channel-name').value.trim()||!$('rights').checked;
}
function add(incoming){
  const outcome=mergeEntries(entries,incoming);entries=outcome.entries;render();
  status(outcome.added+' added; '+outcome.duplicate+' duplicate; '+outcome.rejected+' rejected. No source was fetched or published.');
}
$('source-form').addEventListener('submit',event=>{
  event.preventDefault();
  try{const entry=normalizeEntry({kind:$('source-kind').value,title:$('source-title').value,url:$('source-url').value});add([entry]);$('source-title').value='';$('source-url').value=''}catch(error){status(error.message)}
});
$('import-file').addEventListener('click',async()=>{
  const file=$('source-file').files[0];
  try{
    if(!file||file.size>MAX_FILE)throw Error('Select a file no larger than 512 KB.');
    const source=await file.text();let data;
    if(/\.json$/i.test(file.name))data=parseManifest(source);
    else if(/\.(xml|rss|atom)$/i.test(file.name))data=parseFeed(source,DOMParser);
    else if(/\.m3u8?$/i.test(file.name))data=parseM3U(source);
    else throw Error('Unsupported file format.');
    if(data.name&&!$('channel-name').value.trim())$('channel-name').value=data.name;
    add(data.entries);$('source-file').value='';
  }catch(error){status(error.message)}
});
$('rights').addEventListener('change',render);
$('channel-name').addEventListener('input',render);
$('export').addEventListener('click',()=>{
  if(!$('rights').checked||!entries.length)return;
  try{
    const output=serializeChannel($('channel-name').value,entries),url=URL.createObjectURL(new Blob([output],{type:'application/json'})),link=document.createElement('a');
    link.href=url;link.download='lityfied-private-channel.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    status('Private JSON download prepared. Nothing has been published.');
  }catch(error){status(error.message)}
});
$('clear').addEventListener('click',()=>{entries=[];$('channel-name').value='';$('source-title').value='';$('source-url').value='';$('source-file').value='';$('rights').checked=false;render();status('Draft cleared. Previously downloaded copies remain on your device.')});
render();
