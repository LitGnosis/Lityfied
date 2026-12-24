/* Local, opt-in channel follows and reminders. No external service, account,
 * service worker, or background delivery. Only published channel IDs/times. */
(()=>{
'use strict';
const KEY='lityfied-channel-retention-v1';
const MAX_REMINDERS=12;
window.LityfiedLiveRetention=Object.freeze({
 create({channels,schedule,formatter,tune}){
  const $=id=>document.getElementById(id);
  const open=$('open-surfer'),dialog=$('channel-surfer'),close=$('close-surfer'),rows=$('surfer-channels');
  const digest=$('local-digest'),digestList=$('follow-digest'),digestEmpty=$('digest-empty'),clear=$('clear-retention');
  const notice=$('enable-browser-notices'),noticeStatus=$('reminder-status'),storageStatus=$('local-storage-status'),saved=$('saved-reminders'),savedPanel=$('reminder-list'),surferStatus=$('surfer-status');
  if(![open,dialog,close,rows,digest,digestList,digestEmpty,clear,notice,noticeStatus,storageStatus,saved,savedPanel,surferStatus].every(Boolean))return null;
  const ids=new Set(channels.map(c=>c.id)),name=id=>channels.find(c=>c.id===id)?.name||'';
  const publicProgram=(id,title)=>channels.find(c=>c.id===id)?.programs.some(p=>p.title===title);
  const create=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};
  const makeButton=(label)=>{const button=create('button',label);button.type='button';button.dataset.remote='';return button;};
  const keyFor=r=>r.id+':'+r.start+':'+r.title;
  const stamp=ms=>formatter.format(ms)+' UTC';
  let persistent=true,storageBroken=false;
  let state={follows:[],reminders:[],notifications:false},lastMs=0,selected='',firstRender=true,clockReady=false,uiKey='',savedKey='';
  function parse(data){
   if(!data||typeof data!=='object')return {follows:[],reminders:[],notifications:false};
   const follows=[...new Set((Array.isArray(data.follows)?data.follows:[]).filter(id=>ids.has(id)))];
   const reminders=[],seen=new Set();
   for(const r of (Array.isArray(data.reminders)?data.reminders:[])){
    if(!r||!ids.has(r.id)||!Number.isSafeInteger(r.start)||r.start<Date.UTC(2000,0,1)||r.start>=Date.UTC(2100,0,1)||typeof r.title!=='string'||!publicProgram(r.id,r.title))continue;
    const value={id:r.id,start:r.start,title:r.title},key=keyFor(value);
    if(seen.has(key))continue;seen.add(key);reminders.push(value);if(reminders.length>=MAX_REMINDERS)break;
   }
   return {follows,reminders,notifications:data.notifications===true};
  }
  function storageProblem(){
   persistent=false;
   if(!storageBroken){storageBroken=true;storageStatus.textContent='Browser storage is unavailable. Changes stay in this open guide only.';}
  }
  const read=()=>{const raw=localStorage.getItem(KEY);try{return parse(JSON.parse(raw||'null'));}catch{return parse(null);}};
  try{state=read();}catch{storageProblem();}
  function save(){
   if(!persistent)return;
   try{if(!state.follows.length&&!state.reminders.length&&!state.notifications)localStorage.removeItem(KEY);else localStorage.setItem(KEY,JSON.stringify(state));}
   catch{storageProblem();}
  }
  function refreshNoticeButton(){
   const supported='Notification' in window && typeof Notification.requestPermission==='function';
   notice.hidden=!supported;notice.setAttribute('aria-describedby','reminder-limit');
   if(!supported)return;
   notice.disabled=state.notifications&&Notification.permission==='granted';
   notice.textContent=notice.disabled?'Browser notifications enabled while open':'Enable browser notifications while open';
  }
  notice.addEventListener('click',async()=>{
   if(!('Notification' in window))return;
   try{
    const permission=await Notification.requestPermission();
    state.notifications=permission==='granted';save();refreshNoticeButton();
    noticeStatus.textContent=state.notifications?'Browser notification permission granted. Reminders still require this guide to stay open.':'Browser notification permission not granted. In-page reminders still work while the guide is open.';
   }catch{noticeStatus.textContent='Browser notifications unavailable. In-page reminders still work while the guide is open.';}
  });
  const rowMap=new Map();
  for(const c of channels){
   const row=create('article'),heading=create('h3',c.name),kind=create('p',c.silent?'Scheduled silent visualization':c.type==='video'?'Scheduled video':'Scheduled audio only'),now=create('p'),next=create('p'),progress=create('progress');
   kind.className='muted';now.className='surfer-now';next.className='muted';progress.max=100;progress.value=0;progress.className='channel-progress';progress.setAttribute('aria-label',c.name+' current program progress');
   const actions=create('div'),watch=makeButton('Watch now'),follow=makeButton('Follow');
   actions.className='surfer-actions';watch.setAttribute('aria-label','Watch now: '+c.name);follow.setAttribute('aria-label','Follow '+c.name);follow.setAttribute('aria-pressed','false');
   watch.addEventListener('click',()=>{tune(c.id);dialog.close();});
   const inlineFollow=$('follow-'+c.id);
   const toggleFollow=()=>{
    const isFollowed=state.follows.includes(c.id);
    state.follows=isFollowed?state.follows.filter(id=>id!==c.id):[...state.follows,c.id];
    save();const message=(isFollowed?'Unfollowed ':'Following ')+c.name+' in this browser.';surferStatus.textContent=message;storageStatus.textContent=message;uiKey='';render(lastMs,selected);
   };
   follow.addEventListener('click',toggleFollow);if(inlineFollow){inlineFollow.hidden=false;inlineFollow.setAttribute('aria-label','Follow '+c.name);inlineFollow.addEventListener('click',toggleFollow);}
   actions.append(watch,follow);row.append(heading,kind,now,progress,next,actions);rows.append(row);rowMap.set(c.id,{row,now,next,progress,watch,follow,inlineFollow});
  }
  if(typeof dialog.showModal==='function'){
   open.hidden=false;
   open.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();rowMap.get(selected)?.watch.focus();}});
   close.addEventListener('click',()=>dialog.close());
   dialog.addEventListener('close',()=>open.focus());
  }
  digest.hidden=false;
  clear.addEventListener('click',()=>{
   state={follows:[],reminders:[],notifications:false};save();refreshNoticeButton();uiKey='';
   storageStatus.textContent='Local follows and reminders cleared. Browser notification permission, if granted, is managed by browser settings.';
   render(lastMs,selected);
  });
  window.addEventListener('storage',e=>{
   if(e.key===KEY||e.key===null){
    try{state=read();uiKey='';refreshNoticeButton();render(lastMs,selected);}
    catch{storageProblem();}
   }
  });
  function remind(id,item){
   const value={id,start:Math.round(item.start),title:item.program.title},key=keyFor(value);
   const b=makeButton('Remind me');b.className='remind-program';b.dataset.reminderKey=key;
   b.setAttribute('aria-label','Remind me: '+value.title+' at '+stamp(value.start));b.setAttribute('aria-describedby','reminder-limit');
   b.addEventListener('click',()=>{
    if(!clockReady){noticeStatus.textContent='Wait for the initial clock check.';return;}
    if(value.start<=lastMs){noticeStatus.textContent='This scheduled start has passed. Choose another upcoming program.';return;}
    if(state.reminders.some(r=>keyFor(r)===key)){
     state.reminders=state.reminders.filter(r=>keyFor(r)!==key);noticeStatus.textContent='Reminder canceled.';
    }else{
     if(state.reminders.length>=MAX_REMINDERS){noticeStatus.textContent='Remove a saved reminder before adding another (maximum 12).';return;}
     state.reminders=[...state.reminders,value];noticeStatus.textContent='Reminder set for '+value.title+' · '+stamp(value.start)+'. Keep this guide open.';
    }
    save();uiKey='';render(lastMs,selected);
   });
   paintReminder(b);
   return b;
  }
  function paintReminder(b){
   const on=state.reminders.some(r=>keyFor(r)===b.dataset.reminderKey);
   b.setAttribute('aria-pressed',String(on));b.textContent=on?'Cancel reminder':'Remind me';b.disabled=!clockReady;
  }
  function renderSaved(){
   for(const b of document.querySelectorAll('[data-reminder-key]'))paintReminder(b);
   savedPanel.hidden=!state.reminders.length;saved.replaceChildren();
   for(const r of [...state.reminders].sort((a,b)=>a.start-b.start)){
    const li=create('li'),text=create('span',r.title+' · '+name(r.id)+' · '+stamp(r.start)),remove=makeButton('Cancel');
    remove.setAttribute('aria-label','Cancel reminder for '+r.title+' at '+stamp(r.start));remove.addEventListener('click',()=>{state.reminders=state.reminders.filter(item=>keyFor(item)!==keyFor(r));save();uiKey='';noticeStatus.textContent='Reminder canceled.';render(lastMs,selected);$('up-next')?.querySelector('button')?.focus();});li.append(text,remove);saved.append(li);
   }
  }
  function render(ms,id,ready=clockReady){
   if(!Number.isFinite(ms)||!ids.has(id))return;
   lastMs=ms;selected=id;clockReady=ready===true;
   const due=clockReady?state.reminders.filter(r=>r.start<=ms):[];
   if(due.length){
    // A previously closed guide cannot deliver reminders. Expired entries are
    // dropped without pretending background delivery or replay.
    state.reminders=state.reminders.filter(r=>r.start>ms);save();uiKey='';
    const timely=due.filter(r=>!firstRender&&ms-r.start<=30000);
    if(timely.length){
     const text=timely.map(r=>r.title+' on '+name(r.id)).join('; ');
     noticeStatus.textContent='Starting on the schedule: '+text+'. Select the channel to watch.';surferStatus.textContent=noticeStatus.textContent;
     if(state.notifications&&'Notification' in window&&Notification.permission==='granted'){
      try{new Notification('Lityfied program reminder',{body:text,tag:'lityfied-local-'+Math.round(ms/1000)});}catch{/* In-page notice remains. */}
     }
    }else noticeStatus.textContent='One or more saved starts have passed. No closed-browser or missed notification was sent.';
   }
   if(clockReady)firstRender=false;
   const digestKey=[];
   for(const c of channels){
    const at=schedule(c.id,ms),row=rowMap.get(c.id);
    const pct=Math.min(100,Math.max(0,100*at.elapsed/at.program.ms));
    row.progress.value=pct;const guideProgress=$('progress-'+c.id);if(guideProgress)guideProgress.value=pct;
    row.now.textContent='Now: '+at.program.title;row.next.textContent='Next: '+at.next.title+' · '+stamp(at.nextAt);
    row.watch.textContent='Watch now';row.row.setAttribute('aria-current',c.id===selected?'true':'false');
    const followed=state.follows.includes(c.id);row.follow.textContent=followed?'Following':'Follow';row.follow.setAttribute('aria-pressed',String(followed));if(row.inlineFollow){row.inlineFollow.textContent=followed?'Following this channel':'Follow this channel';row.inlineFollow.setAttribute('aria-pressed',String(followed));}
    if(followed)digestKey.push(c.id,at.program.title,at.next.title,Math.round(at.nextAt));
   }
   const remindersKey=JSON.stringify(state.reminders);if(remindersKey!==savedKey){savedKey=remindersKey;renderSaved();}
   for(const b of document.querySelectorAll('[data-reminder-key]'))paintReminder(b);
   const changed=JSON.stringify(digestKey);
   if(changed!==uiKey){
    uiKey=changed;const focused=document.activeElement?.dataset?.digestChannel;let restore=null;digestList.replaceChildren();digestEmpty.hidden=state.follows.length>0;
    for(const c of channels.filter(c=>state.follows.includes(c.id))){
     const at=schedule(c.id,ms),item=create('li'),title=create('strong',c.name),details=create('p','Now: '+at.program.title+' · Next: '+at.next.title+' at '+stamp(at.nextAt)),watch=makeButton('Watch '+c.name);
     watch.dataset.digestChannel=c.id;if(focused===c.id)restore=watch;watch.addEventListener('click',()=>tune(c.id));item.append(title,details,watch);digestList.append(item);
    }
   if(restore)restore.focus({preventScroll:true});
   }
  }
  refreshNoticeButton();
  return Object.freeze({render,remind});
 }
});
})();
