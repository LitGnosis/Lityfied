// Original fictional content. Config-driven and session-only; no storage, APIs, or network reporting.
export const WORLDS={
 showroom:{label:'AURELINE · HOSPITALITY CONCEPT',name:'Aureline Lodge',theme:'lodge',steps:[
 {kicker:'Arrival',scene:'An evening above the valley',art:'quiet',prompt:'What brings you here?',description:'Discover a fictional mountain lodge at the pace of your own journey.',choices:[
 {label:'A quiet retreat',note:'Your route highlights the reading terrace and slow mornings.',tag:'quiet'},
 {label:'An outdoor escape',note:'Your route highlights self-guided trails and daylight excursions.',tag:'adventure'},
 {label:'A tasting weekend',note:'Your route highlights the fictional seasonal dining room.',tag:'dining'}]},
 {kicker:'The stay',scene:'A room with a different rhythm',art:'quiet',prompt:'Choose the experience that suits your stay.',description:route=>({quiet:'You wanted slower mornings. Explore a peaceful room or choose a more social experience.',adventure:'You wanted trail time. Choose a base that makes early departures easy, or explore another option.',dining:'You wanted a dining-focused weekend. Choose a stay built around the experience, or explore another option.'}[route[0]?.tag]||'Choose a stay to explore.'),choices:[
 {label:'Terrace suite',note:'A private fictional terrace offers a scenic reading space.',tag:'terrace'},
 {label:'Trail cabin',note:'A fictional cabin places gear storage near the trail entrance.',tag:'cabin'},
 {label:'Tasting room suite',note:'A fictional suite sits near the lodge’s dining room.',tag:'suite'}]},
 {kicker:'Make it yours',scene:'One last detail',art:'dining',prompt:'Finish your sample itinerary.',description:'Select the extra that makes your visit personal. These are demo choices, not real bookings or offers.',choices:[
 {label:'Sunrise guided walk',note:'Your sample itinerary now includes a morning walk.',tag:'walk'},
 {label:'Evening tasting menu',note:'Your sample itinerary now includes a tasting concept.',tag:'menu'},
 {label:'Reading and reflection hour',note:'Your itinerary now includes a quiet reflection session.',tag:'read'}]}
 ],complete:route=>'Your fictional itinerary: '+route.map(c=>c.label).join(' · ')+'. This is a concept demonstration; nothing was booked.'},
 training:{label:'NORTHSTAR · LEARNING CONCEPT',name:'Northstar Service Lab',theme:'training',steps:[
 {kicker:'Scenario 01',scene:'Hear the concern',art:'training',prompt:'A customer says their order is late.',description:'They are frustrated and want a clear answer. How do you respond first?',choices:[
 {label:'Explain that the delay is not your fault.',note:'Defending yourself may intensify the situation. First acknowledge the concern and clarify the issue.',score:0},
 {label:'Acknowledge the frustration and ask what happened.',note:'Strong response: empathy and a factual question can reduce assumptions.',score:1},
 {label:'Promise an immediate refund without checking policy.',note:'Do not promise a remedy you may not be authorized to provide.',score:0}]},
 {kicker:'Scenario 02',scene:'Set a clear boundary',art:'training',prompt:'The customer asks for a guarantee you cannot make.',description:route=>route[0]?.score?'You have established the concern. Now offer a useful next step without inventing certainty.':'You have a chance to recover the conversation. Be transparent about what you can verify.',choices:[
 {label:'Guarantee delivery tomorrow to end the call.',note:'An unsupported promise risks further frustration. Check facts first.',score:0},
 {label:'Say nothing can be done and close the conversation.',note:'That closes the conversation without exploring available options.',score:0},
 {label:'Explain what you can verify and when you will follow up.',note:'Strong response: bounded commitments support clarity and trust.',score:1}]},
 {kicker:'Scenario 03',scene:'Close the loop',art:'training',prompt:'What is the best way to end the conversation?',description:'You have identified an achievable next action. Choose how to communicate it.',choices:[
 {label:'Summarize the next action, timing and responsible contact.',note:'Strong response: make the agreement concrete, and avoid promising what is not confirmed.',score:1},
 {label:'Say everything is handled before checking.',note:'That may mislead the customer. Separate confirmed facts from outstanding tasks.',score:0},
 {label:'Leave the next step unclear.',note:'An unclear handoff can create repeat contacts. Summarize what happens next.',score:0}]}
 ],complete:route=>{const score=route.reduce((sum,c)=>sum+(c.score||0),0);return score+' of 3 recommended responses selected. '+(score===3?'You practiced acknowledgment, realistic commitments and clear follow-through.':'Replay to practice acknowledgment, realistic commitments and clear follow-through.')+' This is a fictional learning sample, not an employment assessment.'}}
};
const $=id=>document.getElementById(id);
const host=$('experience');
if(host){
 let world='showroom',step=0,route=[],chosen=null;
 function render(focus=false){
  const config=WORLDS[world],current=config.steps[step],done=!current;
  host.dataset.theme=config.theme;
  $('world-label').textContent=config.label;$('brand-name').textContent=config.name;
  document.querySelectorAll('[data-world]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.world===world)));
  $('progress').textContent=done?'Journey complete':'Step '+(step+1)+' of '+config.steps.length;
  $('meter').max=config.steps.length;$('meter').value=route.length;
  const scene=done?config.steps.at(-1):current;
  const initialRoute=world==='showroom'?route[0]?.tag:null;
  $('art').dataset.scene=step===1&&initialRoute?initialRoute:scene.art;
  $('scene-kicker').textContent=done?'Your route':scene.kicker;
  $('scene-name').textContent=done?'Experience complete':scene.scene;
  $('prompt').textContent=done?'Your experience is complete.':current.prompt;
  $('description').textContent=done?config.complete(route):typeof current.description==='function'?current.description(route):current.description;
  $('choices').replaceChildren();
  if(current)current.choices.forEach((choice,index)=>{
   const b=document.createElement('button');b.type='button';b.textContent=choice.label;
   b.setAttribute('aria-pressed',String(chosen===index));b.disabled=chosen!==null;
   b.addEventListener('click',()=>{
    if(chosen!==null)return;chosen=index;route.push(choice);render();$('next').focus({preventScroll:true});
   });$('choices').append(b);
  });
  $('feedback').hidden=chosen===null||done;
  $('feedback').textContent=chosen===null||done?'':current.choices[chosen].note;
  $('next').hidden=chosen===null||done;$('next').textContent=step===config.steps.length-1?'See results →':'Continue →';
  $('journey').replaceChildren();
  route.forEach(choice=>{const li=document.createElement('li');li.textContent=choice.label;$('journey').append(li);});
  $('result').textContent=done?config.complete(route):'';
  if(focus)$('prompt').focus({preventScroll:true});
 }
 function reset(focus=false){step=0;route=[];chosen=null;render(focus);}
 document.querySelectorAll('[data-world]').forEach(b=>b.addEventListener('click',()=>{if(world!==b.dataset.world){world=b.dataset.world;reset();}}));
 $('next').addEventListener('click',()=>{if(chosen!==null){step++;chosen=null;render(true);}});
 $('reset').addEventListener('click',()=>reset(true));
 render();
}
