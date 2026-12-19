import {confirmedStudySessions,trustEmail} from '/config/live-endpoints.js';

const subject=(label)=>encodeURIComponent(label);
const mail=(role,label,body)=>'mailto:'+trustEmail(role)+'?subject='+subject(label)+(body?'&body='+encodeURIComponent(body):'');
const labels={support:'Customer support',press:'Studio press inquiry',deals:'Wholesale or partnership inquiry'};
for(const link of document.querySelectorAll('[data-trust-contact]')){
  const role=link.dataset.trustContact;
  if(Object.hasOwn(labels,role)) link.href=mail(role,labels[role]);
}
const interest=document.getElementById('interest');
if(interest) interest.href=mail('support','Global study room interest','City or time zone:\nPreferred days and local times:');
const form=document.getElementById('facilitator-form');
if(form) {
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!form.reportValidity()) return;
    const d=new FormData(form);
    const value=key=>String(d.get(key)||'').trim();
    const body=[
      'Name: '+value('name'),'Reply email: '+value('email'),'Country / region: '+value('region'),
      'Time zone: '+value('timezone'),'Program: '+value('track'),'',
      'Program idea:',value('plan'),'','I am 18 or older and consent to being contacted about this inquiry.'
    ].join('\n');
    const link=document.getElementById('open-draft');
    link.href=mail('support','Facilitator pilot application',body);
    link.hidden=false;
    const draft=document.getElementById('draft-text');
    draft.textContent=body;
    draft.hidden=false;
    document.getElementById('draft-status').textContent='Application email prepared. Review it, then send it from your email app. Nothing has been sent yet.';
    link.focus();
  });
  form.addEventListener('input',()=>{
    const link=document.getElementById('open-draft');
    link.removeAttribute('href');
    link.hidden=true;
    document.getElementById('draft-text').hidden=true;
    document.getElementById('draft-status').textContent='';
  });
  document.getElementById('draft-button').disabled=false;
}

const container=document.getElementById('study-sessions');
const exactUtc=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
const sessionId=/^[a-z0-9][a-z0-9-]{0,47}$/;
function joinedRoom(raw) {
  try{
    const u=new URL(raw);
    if(u.protocol!=='https:'||u.username||u.password||u.port) return '';
    const h=u.hostname, p=u.pathname;
    if ((['www.youtube.com','youtube.com'].includes(h) && ((p==='/watch' && /^[A-Za-z0-9_-]{11}$/.test(u.searchParams.get('v')||'')) || /^\/live\/[A-Za-z0-9_-]{11}\/?$/.test(p)))
      || (h==='youtu.be' && /^\/[A-Za-z0-9_-]{11}\/?$/.test(p))
      || (['www.kick.com','kick.com'].includes(h) && /^\/[A-Za-z0-9_-]+\/?$/.test(p))
      || ((h==='zoom.us'||h.endsWith('.zoom.us')) && /^\/j\/\d{8,12}\/?$/.test(p))) return u.href;
  }catch{}
  return '';
}
function iso(date){return date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');}
function textField(value){return String(value).replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/[,;]/g,c=>'\\'+c);}
function foldLine(value){
  const enc=new TextEncoder(); let width=0, result='';
  for(const c of value){
    const n=enc.encode(c).length;
    if(width+n>75){result+='\r\n ';width=1;}
    result+=c;width+=n;
  }
  return result;
}
if(container){
  const fmt=new Intl.DateTimeFormat(undefined,{dateStyle:'full',timeStyle:'short'});
  const now=new Date(), ids=new Set();
  for(const s of confirmedStudySessions){
    if(s?.confirmed!==true||!sessionId.test(s.id)||ids.has(s.id)||!exactUtc.test(s.startUtc)||!exactUtc.test(s.endUtc)) continue;
    if(typeof s.title!=='string'||!s.title.trim()||typeof s.region!=='string'||!s.region.trim()) continue;
    const start=new Date(s.startUtc),end=new Date(s.endUtc),room=joinedRoom(s.roomUrl);
    if(!Number.isFinite(+start)||!Number.isFinite(+end)||iso(start)!==s.startUtc.replace(/[-:]/g,'')||iso(end)!==s.endUtc.replace(/[-:]/g,'')||end<=start||end<=now||!room) continue;
    ids.add(s.id);
    const card=document.createElement('article');card.className='session';
    const name=document.createElement('h3');name.textContent=s.title;
    const detail=document.createElement('p');detail.textContent=s.region+' · Your local time: '+fmt.format(start);
    const join=document.createElement('a');join.className='button';join.href=room;join.rel='noreferrer';join.textContent='Join live study room';
    const cal=document.createElement('button');cal.type='button';cal.className='button';cal.textContent='Add to calendar (.ics)';
    cal.addEventListener('click',()=>{
      const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Lit Gnosis LLC//Global Study Room//EN','BEGIN:VEVENT',
        'UID:'+s.id+'@lityfied.com','DTSTAMP:'+iso(new Date()),'DTSTART:'+iso(start),'DTEND:'+iso(end),
        'SUMMARY:'+textField(s.title),'URL:'+room,'END:VEVENT','END:VCALENDAR',''].map(foldLine).join('\r\n');
      const href=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}));
      const a=document.createElement('a');a.href=href;a.download=s.id+'.ics';document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(href),30000);
    });
    card.append(name,detail,join,cal);container.append(card);
  }
  if(container.childElementCount) document.getElementById('room-state').textContent='Confirmed upcoming study rooms. Dates and times are shown in your device time zone.';
}
