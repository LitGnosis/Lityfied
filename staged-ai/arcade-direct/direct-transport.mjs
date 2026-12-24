// Private, manually exchanged WebRTC data-only negotiation. No STUN/TURN,
// account, cookies, signaling server, analytics, chat, or automatic discovery.
const MAX_SIGNAL=32768,MAX_MESSAGE=12288,HEARTBEAT=7000;
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const seq=x=>Number.isSafeInteger(x)&&x>=0&&x<1e8;
const safeSdp=(sdp)=>typeof sdp==='string'&&sdp.length<23000&&/^v=0\r?\n/.test(sdp)&&sdp.split(/\r?\n/).filter(line=>line.startsWith('m=')).length===1&&/^m=application\s+\d+\s+UDP\/DTLS\/SCTP\s+webrtc-datachannel\r?$/m.test(sdp)&&!/^a=(?:msid:|ssrc:|sendrecv|sendonly|recvonly)/m.test(sdp)&&sdp.split(/\r?\n/).filter(line=>line.startsWith('a=candidate:')).every(line=>/\btyp host(?:\s|$)/.test(line));
export function encodeSignal(description){
 if(!description||!['offer','answer'].includes(description.type)||!safeSdp(description.sdp))throw Error('Invalid direct connection description.');
 return btoa(JSON.stringify({version:1,type:description.type,sdp:description.sdp})).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decodeSignal(token,expected){
 if(typeof token!=='string'||token.length>MAX_SIGNAL||!token||!/^[A-Za-z0-9_-]+$/.test(token))throw Error('Invalid private connection code.');
 let value;try{value=JSON.parse(atob(token.replaceAll('-','+').replaceAll('_','/')))}catch{throw Error('Invalid private connection code.')}
 if(!exact(value,['version','type','sdp'])||value.version!==1||value.type!==expected||!safeSdp(value.sdp))throw Error('Unsupported connection code. Exchange only codes from this direct arena.');
 return {type:value.type,sdp:value.sdp};
}
export function validateMessage(value,role){
 if(!value||!seq(value.seq))return false;
 if(value.type==='input')return role==='host'&&exact(value,['type','seq','x','y','dodge'])&&finite(value.x,-1,1)&&finite(value.y,-1,1)&&typeof value.dodge==='boolean';
 if(value.type==='leave')return exact(value,['type','seq']);
 if(value.type!=='state'||role!=='guest'||!exact(value,['type','seq','state']))return false;
 const s=value.state;
 return exact(s,['time','ended','players','orbs'])&&finite(s.time,0,60)&&typeof s.ended==='boolean'&&Array.isArray(s.players)&&s.players.length===2&&s.players.every(p=>exact(p,['x','y','aura','score','dash','shield','cooldown'])&&finite(p.x,0,960)&&finite(p.y,0,640)&&finite(p.aura,0,220)&&Number.isInteger(p.score)&&finite(p.score,0,1000000)&&typeof p.dash==='boolean'&&typeof p.shield==='boolean'&&finite(p.cooldown,0,2.5))&&Array.isArray(s.orbs)&&s.orbs.length===44&&s.orbs.every(o=>exact(o,['x','y','value'])&&finite(o.x,0,960)&&finite(o.y,0,640)&&[1,3].includes(o.value));
}
function gathered(pc,timeout=8000){
 if(pc.iceGatheringState==='complete')return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve()};
  const check=()=>{if(pc.iceGatheringState==='complete')done()};
  const timer=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',check);reject(Error('Direct connection gathering timed out. Use ordinary invitation rooms.'));},timeout);
  pc.addEventListener('icegatheringstatechange',check);
 });
}
export function createDirectTransport({role,onStatus=()=>{},onMessage=()=>{},onOpen=()=>{},onClose=()=>{}}){
 if(!['host','guest'].includes(role)||typeof RTCPeerConnection!=='function')throw Error('Direct browser multiplayer unavailable. Use ordinary invitation rooms.');
 const pc=new RTCPeerConnection({iceServers:[],iceTransportPolicy:'all',bundlePolicy:'max-bundle'});let channel=null,closed=false,open=false,lastSeen=0,lastSeq=-1,lastSent=-1,windowAt=performance.now(),count=0,timer=0,negotiationTimer=0;
 const close=(reason='Direct connection closed.')=>{if(closed)return;closed=true;clearInterval(timer);clearTimeout(negotiationTimer);try{channel?.close()}catch{}try{pc.close()}catch{}onStatus(reason);onClose(reason);};
 function attach(ch){
  if(channel||ch.label!=='lityfied-aura-v1'){ch.close();return;}channel=ch;
  ch.onopen=()=>{if(closed)return;open=true;clearTimeout(negotiationTimer);lastSeen=performance.now();onStatus('Direct connection established. Unranked private match.');onOpen();timer=setInterval(()=>{if(performance.now()-lastSeen>HEARTBEAT)close('Opponent disconnected. Return to invitation rooms or solo.');},1000);};
  ch.onclose=()=>close('Opponent disconnected. Return to invitation rooms or solo.');
  ch.onerror=()=>close('Direct connection failed. Use ordinary invitation rooms.');
  ch.onmessage=event=>{if(closed||!open)return;const now=performance.now();if(now-windowAt>1000){windowAt=now;count=0;}if(++count>40||typeof event.data!=='string'||event.data.length>MAX_MESSAGE){close('Invalid direct connection traffic.');return;}let msg;try{msg=JSON.parse(event.data)}catch{close('Invalid direct connection traffic.');return;}if(!validateMessage(msg,role)||msg.seq<=lastSeq){close('Invalid or stale direct connection traffic.');return;}lastSeq=msg.seq;lastSeen=now;if(msg.type==='leave'){close('Opponent left the match.');return;}onMessage(msg);};
 }
 pc.addEventListener('datachannel',event=>{if(role==='guest')attach(event.channel);else event.channel.close();});
 pc.addEventListener('connectionstatechange',()=>{if(['failed','closed'].includes(pc.connectionState))close('Direct route unavailable. Use ordinary invitation rooms.');});
 function deadline(){clearTimeout(negotiationTimer);negotiationTimer=setTimeout(()=>close('Direct connection did not establish. Use ordinary invitation rooms or solo.'),120000);}
 async function offer(){if(closed||role!=='host'||channel)throw Error('Start a new direct host session.');attach(pc.createDataChannel('lityfied-aura-v1',{ordered:true}));await pc.setLocalDescription(await pc.createOffer());await gathered(pc);deadline();return encodeSignal(pc.localDescription);}
 async function answer(code){if(closed||role!=='guest'||pc.remoteDescription)throw Error('Start a new direct guest session.');await pc.setRemoteDescription(decodeSignal(code,'offer'));await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);deadline();return encodeSignal(pc.localDescription);}
 async function accept(code){if(closed||role!=='host'||!channel||pc.remoteDescription)throw Error('Start a new direct host session.');await pc.setRemoteDescription(decodeSignal(code,'answer'));deadline();}
 function send(msg){if(closed||!open||channel?.readyState!=='open')return false;if(!validateMessage(msg,role==='host'?'guest':'host')||msg.seq<=lastSent)throw Error('Invalid outgoing game message.');if(channel.bufferedAmount>MAX_MESSAGE*4){close('Direct connection overloaded.');return false;}const data=JSON.stringify(msg);if(data.length>MAX_MESSAGE)throw Error('Outgoing game message too large.');channel.send(data);lastSent=msg.seq;return true;}
 return Object.freeze({offer,answer,accept,send,close,get connected(){return open&&!closed}});
}
