import { worldwideChannelUrl } from '/config/live-endpoints.js';
const filter=document.getElementById('channel-type');
const controls=document.getElementById('channel-filter');
const verified=document.getElementById('verified-list');
const empty=document.getElementById('verified-empty');
const future = Object.freeze({
  spotifyDispatch:['podcast','Spotify: L.I.T. Tactical Dispatch'],
  jioSaavn:['podcast','JioSaavn'],
  audiomack:['audio','Audiomack'],
  boomplay:['audio','Boomplay'],
  telegram:['community','Telegram Channel'],
  whatsAppChannel:['community','WhatsApp Channel'],
  youtubeJoey:['video','JoeyGotMeLit on YouTube'],
  youtubeEspanol:['video','Lit Gnosis en español on YouTube'],
  kickJoey:['video','JoeyGotMeLit on Kick'],
  kickEspanol:['video','Lit Gnosis en español on Kick'],
  rumbleJoey:['video','JoeyGotMeLit on Rumble'],
  rumbleEspanol:['video','Lit Gnosis en español on Rumble'],
  instagramJoey:['community','JoeyGotMeLit on Instagram'],
  xLitGnosis:['community','Lit Gnosis on X'],
  snapchatJoey:['community','JoeyGotMeLit on Snapchat'],
  snapchatLitGnosis:['community','Lit Gnosis on Snapchat'],
  tiktokJoey:['video','JoeyGotMeLit on TikTok'],
  tiktokEspanol:['video','Lit Gnosis en español on TikTok'],
  bilibiliJoey:['video','JoeyGotMeLit on Bilibili'],
  bilibiliEspanol:['video','Lit Gnosis en español on Bilibili'],
  niconicoJoey:['video','JoeyGotMeLit on Niconico'],
  niconicoEspanol:['video','Lit Gnosis en español on Niconico'],
});
if (filter && controls && verified && empty) {
  controls.hidden=false;
  for (const entry of verified.querySelectorAll('[data-channel-type]')) {
    let usable=0;
    for (const a of entry.querySelectorAll('a[data-channel-key]')) {
      const url=worldwideChannelUrl(a.dataset.channelKey);
      if (url) {
        a.href=url;
        usable++;
      } else {
        const li=a.closest('li');
        if(li) li.remove(); else a.remove();
      }
    }
    if (!usable) entry.remove();
  }
  for (const [key,[type,label]] of Object.entries(future)) {
    const url=worldwideChannelUrl(key);
    if (!url) continue;
    const article=document.createElement('article');
    article.dataset.channelType=type;
    const h=document.createElement('h3');
    h.textContent=label;
    const a=document.createElement('a');
    a.textContent=`Open ${label}`;
    a.href=url;
    a.rel='noopener noreferrer';
    a.referrerPolicy='no-referrer';
    article.append(h,a);
    verified.append(article);
  }
  for (const row of document.querySelectorAll('[data-pending-keys]')) {
    const keys=row.dataset.pendingKeys.split(' ');
    const statuses=keys.map(key=>Boolean(worldwideChannelUrl(key)));
    if(statuses.every(Boolean)) row.hidden=true;
    else if(statuses.some(Boolean)) {
      row.textContent=keys.filter((key,i)=>!statuses[i]).map(key=>future[key][1]).join(', ')+': no verified destination in this directory.';
    }
  }
  const apply=()=>{
    let rows=0;
    for (const entry of verified.querySelectorAll('[data-channel-type]')) {
      const visible=filter.value==='all' || filter.value===entry.dataset.channelType;
      entry.hidden=!visible;
      if (visible) rows++;
    }
    empty.hidden=rows!==0;
  };
  filter.addEventListener('change',apply);
  apply();
}
