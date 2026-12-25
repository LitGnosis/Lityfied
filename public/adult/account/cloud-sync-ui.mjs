import {createCloudSyncClient} from './cloud-sync-client.mjs';
const $=id=>document.getElementById(id);
const allowedChannels=new Set(['space','interviews','intelligence','culture','cosmos','life']);
const games={'discernment-arcade':'Discernment Arcade','illusion-breaker-arena':'Illusion Breaker Arena'};
const slug=/^[a-z][a-z0-9-]{1,79}$/;
const now=()=>feed?feed.serverEpoch+Math.max(0,performance.now()-feed.sampledAt):Date.now();
const utc=ms=>new Date(ms).toISOString().replace('T',' ').replace('Z',' UTC');
const option=(value,label)=>{const x=document.createElement('option');x.value=String(value);x.textContent=label;return x;};
const listItem=(label,remove)=>{const x=document.createElement('li');x.textContent=label;if(remove){const b=document.createElement('button');b.type='button';b.textContent='Remove';b.setAttribute('aria-label','Remove '+label);b.onclick=remove;x.append(' ',b);}return x;};
const note=(s)=>{$('sync-status').textContent=s;};
let client=null,state=null,feed=null,controller=null,epoch=0,busy=false;
const panel=$('cloud-sync'),body=$('sync-body'),tools=$('sync-tools'),consent=$('sync-consent');
function setBusy(v){busy=v;for(const c of body.querySelectorAll('button,input,select'))c.disabled=v;$('sync-watch-form').querySelector('button').disabled=v||!$('sync-watch-title').value;$('sync-reminder-form').querySelector('button').disabled=v||!$('sync-slot').value;
 $('sync-enable').disabled=v||!$('sync-opt-in').checked;$('sync-erase').disabled=v||!$('sync-erase-confirm').checked;$('sync-close').disabled=false;}
function empty(){state=null;feed=null;body.hidden=true;tools.hidden=true;consent.hidden=true;$('sync-open').hidden=false;$('sync-opt-in').checked=false;$('sync-erase-confirm').checked=false;$('sync-shards').value='';for(const id of ['sync-watch-list','sync-shard-list','sync-reminder-list','sync-days','sync-watch-title','sync-channel','sync-slot'])$(id).replaceChildren();$('sync-day-count').textContent='';note('');}
export function clearCloudSync(){epoch++;controller?.abort();controller=null;client?.close();client=null;busy=false;panel.hidden=true;empty();}
export async function offerCloudSync(){clearCloudSync();const token=epoch;const next=createCloudSyncClient();client=next;try{const r=await next.status();if(token!==epoch)return;if(r.ok&&r.value.enabled===true&&r.value.status==='private_metadata_only'){panel.hidden=false;}else clearCloudSync();}catch{if(token===epoch)clearCloudSync();}}
function shutBody(){const token=++epoch;controller?.abort();controller=null;client?.close();client=createCloudSyncClient();busy=false;empty();return token;}
function listOrEmpty(id,rows){$(id).replaceChildren(...(rows.length?rows:[listItem('Nothing saved.')]));}
function renderSlots(){const c=feed?.channels.find(x=>x.id===$('sync-channel').value);const ms=now();const opts=(c?.up_next||[]).filter(x=>Date.parse(x.start_utc)>ms).map(x=>option(Date.parse(x.start_utc),utc(Date.parse(x.start_utc))+' · '+x.title));$('sync-slot').replaceChildren(...opts);$('sync-reminder-form').querySelector('button').disabled=busy||!opts.length;}
function renderFeed(){$('sync-feed-unavailable').hidden=!!feed;const previous=$('sync-watch-title').value,channel=$('sync-channel').value;
 $('sync-watch-title').replaceChildren(...(feed?.program_catalog||[]).map(x=>option(x.program_id,x.title)));
 $('sync-channel').replaceChildren(...(feed?.channels||[]).map(x=>option(x.id,x.name)));
 if([...$('sync-watch-title').options].some(o=>o.value===previous))$('sync-watch-title').value=previous;
 if([...$('sync-channel').options].some(o=>o.value===channel))$('sync-channel').value=channel;
 renderSlots();}
async function getFeed(token){
 controller?.abort();controller=new AbortController();const local=controller,timeout=setTimeout(()=>local.abort(),10000);
 try{const r=await fetch('/api/watch/tv-feed.json',{credentials:'omit',cache:'no-store',signal:local.signal,redirect:'error'});if(!r.ok)throw Error('unavailable');const f=await r.json();if(token!==epoch)return;
 if(!Number.isSafeInteger(f.server_epoch_ms)||f.kids_catalog!==false||!Array.isArray(f.program_catalog)||!Array.isArray(f.channels))throw Error('unreviewed');
 const channels=f.channels.filter(c=>c.is_kids_safe===false&&allowedChannels.has(c.id)&&typeof c.name==='string'&&Array.isArray(c.up_next)).map(c=>({id:c.id,name:c.name,up_next:c.up_next.filter(s=>s.is_kids_safe===false&&typeof s.title==='string'&&Number.isSafeInteger(Date.parse(s.start_utc))).map(s=>({title:s.title,start_utc:s.start_utc}))}));
 const programs=f.program_catalog.filter(x=>x.is_kids_safe===false&&allowedChannels.has(x.channel_id)&&slug.test(x.program_id)&&typeof x.title==='string').map(x=>({program_id:x.program_id,title:x.title}));
 feed={channels,program_catalog:programs,serverEpoch:f.server_epoch_ms,sampledAt:performance.now()};
 }catch{if(token!==epoch)return;feed=null;}finally{clearTimeout(timeout);}}
function renderState(){if(!state)return;const opted=state.opted_in===true;consent.hidden=opted;tools.hidden=!opted;if(!opted){$('sync-opt-in').checked=false;$('sync-erase-confirm').checked=false;$('sync-shards').value='';for(const id of ['sync-watch-list','sync-reminder-list','sync-shard-list','sync-days','sync-watch-title','sync-channel','sync-slot'])$(id).replaceChildren();return;}
 renderFeed();listOrEmpty('sync-watch-list',state.watchlist.filter(x=>x.wanted).map(x=>listItem(feed?.program_catalog.find(y=>y.program_id===x.item_slug)?.title||x.item_slug,()=>run(c=>c.watchlist(x.item_slug,false),'Title removed.'))));
 listOrEmpty('sync-reminder-list',state.reminders.filter(x=>x.wanted).map(x=>listItem((feed?.channels.find(y=>y.id===x.channel_id)?.name||x.channel_id)+' · '+utc(x.start_ms),x.start_ms>now()?()=>run(c=>c.reminder(x.channel_id,x.start_ms,false),'Program time removed.'):null)));
 listOrEmpty('sync-shard-list',state.passport_shards.map(x=>listItem((games[x.game_slug]||x.game_slug)+': '+x.local_shards+' (self-reported)')));
 $('sync-shards').value=state.passport_shards.find(x=>x.game_slug===$('sync-game').value)?.local_shards??0;
 const completed=new Set(state.reflection_days.filter(x=>x.completed).map(x=>x.day_number));
 $('sync-days').replaceChildren(...Array.from({length:30},(_,i)=>{const d=i+1,b=document.createElement('button');b.type='button';b.textContent=d;b.setAttribute('aria-label','Day '+d);b.setAttribute('aria-pressed',String(completed.has(d)));b.onclick=()=>run(c=>c.reflectionDay(d,!completed.has(d)),'Day '+d+' updated.', 'Day '+d);return b;}));
 $('sync-day-count').textContent=completed.size+' of 30 days complete';
}
async function update(token,withFeed=false){const r=await client.refresh();if(token!==epoch)return false;if(!r.ok||r.value.status!=='ok'||typeof r.value.opted_in!=='boolean')throw Error('unavailable');state=r.value;if(withFeed&&state.opted_in)await getFeed(token);if(token!==epoch)return false;renderState();return true;}
async function run(action,success,focusLabel){if(busy||!client||!state)return;const token=epoch;try{setBusy(true);const r=await action(client);if(token!==epoch)return;
 if(!await update(token,r.ok&&!feed))return;note(r.ok?success:r.status===409?'Your account changed on another device. Refreshed; review before trying again.':'Could not save. No success confirmed. Refresh and try again.');
 if(focusLabel)Array.from(body.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')===focusLabel)?.focus();
 }catch{if(token!==epoch)return;shutBody();panel.hidden=false;body.hidden=false;note('Cloud connection unavailable. Close and reopen before retrying.');$('sync-close').focus();}
 finally{if(token===epoch)setBusy(false);}}
$('sync-open').onclick=async()=>{if(busy||!client)return;const token=epoch;body.hidden=false;$('sync-open').hidden=true;note('Loading your private choices…');try{setBusy(true);if(await update(token,true))note(state.opted_in?'Private account state loaded.':'Sync is currently off.');}catch{if(token===epoch){shutBody();panel.hidden=false;body.hidden=false;note('Private sync unavailable. Close and retry after signing in.');}}finally{if(token===epoch)setBusy(false);}};
$('sync-close').onclick=()=>{shutBody();$('sync-open').focus();};
$('sync-opt-in').onchange=()=>{$('sync-enable').disabled=busy||!$('sync-opt-in').checked;};$('sync-erase-confirm').onchange=()=>{$('sync-erase').disabled=busy||!$('sync-erase-confirm').checked;};
$('sync-enable').onclick=()=>{if($('sync-opt-in').checked)void run(c=>c.consent(true),'Private sync enabled.');};
$('sync-erase').onclick=()=>{if($('sync-erase-confirm').checked)void run(c=>c.consent(false),'Cloud data erased. Private sync is off.');};
$('sync-refresh').onclick=async()=>{if(busy)return;const token=epoch;try{setBusy(true);if(await update(token,true))note('Account state refreshed.');}catch{if(token===epoch){shutBody();panel.hidden=false;body.hidden=false;note('Refresh failed. Close and reopen before submitting changes.');}}finally{if(token===epoch)setBusy(false);}};
$('sync-channel').onchange=renderSlots;$('sync-game').onchange=()=>{$('sync-shards').value=state?.passport_shards.find(x=>x.game_slug===$('sync-game').value)?.local_shards??0;};
$('sync-watch-form').onsubmit=e=>{e.preventDefault();const id=$('sync-watch-title').value;if(feed?.program_catalog.some(x=>x.program_id===id))void run(c=>c.watchlist(id,true),'Title saved.');};
$('sync-reminder-form').onsubmit=e=>{e.preventDefault();const channel=$('sync-channel').value,ms=Number($('sync-slot').value);if(feed?.channels.find(x=>x.id===channel)?.up_next.some(x=>Date.parse(x.start_utc)===ms&&ms>now()))void run(c=>c.reminder(channel,ms,true),'Program time saved.');else note('Choose a future UTC time after refreshing.');};
$('sync-shard-form').onsubmit=e=>{e.preventDefault();const game=$('sync-game').value,shards=$('sync-shards').valueAsNumber;if(Object.hasOwn(games,game)&&Number.isInteger(shards)&&shards>=0&&shards<=1e9)void run(c=>c.shards(game,shards),'Private shard count saved.');};
