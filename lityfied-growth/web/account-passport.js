(()=>{'use strict';
const route='/v1/account/passport', shelf=document.getElementById('passport-shelf'), status=document.getElementById('passport-status');
const titles={'archetype-wars':['Archetype Wars: The Awakening','https://lityfied.com/universe/archetype-wars.html'],'lantern-signal':['Lantern Signal','https://lityfied.com/play'],'perception-lab':['Perception Lab','https://lityfied.com/universe/museum-of-illusions.html']};
const labels={remove:'Not on shelf',saved:'Saved',started:'Marked started',finished:'Marked finished'};
const controls=document.getElementById('passport-data'), removeOptions=document.getElementById('passport-remove-options'), remove=document.getElementById('passport-delete');
let states={}, busy=false;
remove.onclick=async()=>{
 if(busy)return;
 busy=true;remove.disabled=true;
 try{
  const r=await fetch(route,{method:'DELETE',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json','X-Passport-Delete':'manual-shelf'}});
  if(!r.ok)throw Error('Could not confirm deletion. Reopen your shelf to check its state.');
  const d=await r.json();
  if(d.scope!=='manual-passport-shelf'||!Array.isArray(d.items)||d.items.length)throw Error('Could not confirm deletion. Reopen your shelf to check its state.');
  states={};draw();removeOptions.open=false;removeOptions.querySelector('summary').focus();
  status.textContent='Your saved shelf markers were cleared.';
 }catch(e){status.textContent=e.message||'Could not confirm deletion.';}
 finally{busy=false;remove.disabled=false;}
};
const make=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
function draw(){
 shelf.replaceChildren();
 for(const [id,[title,href]] of Object.entries(titles)){
  const entry=make('li',''),a=make('a',title), label=make('label','Your shelf marker'), select=make('select',''), button=make('button','Save marker');
  a.href=href;select.id='marker-'+id;label.htmlFor=select.id;
  for(const [key,name] of Object.entries(labels)){const choice=make('option',name);choice.value=key;select.append(choice);}
  select.value=states[id]||'remove';button.type='button';
  button.onclick=async()=>{
   if(busy)return;busy=true;button.disabled=true;
   try{await request({title:id,state:select.value});select.value=states[id]||'remove';status.textContent='Your shelf was updated.';}
   catch(e){status.textContent=e.message;}
   finally{busy=false;button.disabled=false;}
  };
  entry.append(a,label,select,button);shelf.append(entry);
 }
 shelf.hidden=false;controls.hidden=false;
}
async function request(payload){
 const opt={credentials:'same-origin',cache:'no-store'};
 if(payload){opt.method='PUT';opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify(payload);}
 const r=await fetch(route,opt);
 if(r.status===401)throw Error('Sign in on Creator Lab first, then reopen your shelf.');
 if(!r.ok)throw Error('Your private shelf is unavailable. No change was confirmed.');
 const d=await r.json();
 states=Object.fromEntries(d.items.filter(x=>x.title in titles&&x.state in labels).map(x=>[x.title,x.state]));
}
request().then(()=>{status.textContent='Your shelf is private to this signed-in workspace.';draw();}).catch(e=>{status.textContent=e.message;});
})();
