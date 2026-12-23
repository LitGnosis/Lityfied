// Browser ML UI; generation/search enabled only after genuine local-model proof.
import {models,modelSize,modelURL,validateNotes} from './ml-models.js';
const MODEL_TESTED=Object.freeze({writing:true,search:true});
export const localModelStatus=MODEL_TESTED;
function el(doc, tag, text = '', attrs = {}) {
  const node = doc.createElement(tag);
  node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export function initLocalAI(root) {
  if (!root || !root.ownerDocument) throw new TypeError('A writing workspace element is required.');
  if (root.dataset.localWritingMounted) return;
  root.dataset.localWritingMounted = 'true';
  const doc = root.ownerDocument;
  let activeCancel=null;doc.defaultView.addEventListener('lityfied:local-model-start',event=>{if(event.detail!=='writing'&&activeCancel)activeCancel('Model unloaded to conserve memory while another tool starts.');});
  const intro = el(doc, 'p', 'Local inference for adult creators. Start one model at a time to conserve memory. No API key or subscription, and no uploaded project data. Download the verified model files once using their source links below, then select them. Project text remains on your device. Lityfied does not send any model-host requests. Model files are not automatically saved by this workspace.');
  root.append(intro);
  const attribution = el(doc, 'p', 'Technology and commercial-use information: ');
  const runtime = el(doc, 'a', 'Runtime license', {
    href: '/ai-studio/model-runtime/TRANSFORMERS-LICENSE.txt', target: '_blank', rel: 'noreferrer noopener'
  });
  attribution.append(runtime, doc.createTextNode(' · '),el(doc,'a','Model and runtime notices',{href:'/ai-studio/local-ml-notices.txt',target:'_blank',rel:'noreferrer noopener'})); root.append(attribution);

  for (const kind of ['writing', 'search']) {
    const model = models[kind];
    const prefix = 'lity-local-' + kind;
    const section = el(doc, 'section', '', {'aria-labelledby': prefix + '-title'});
    section.append(el(doc, 'h3', model.name, {id: prefix + '-title'}), el(doc, 'p', model.help));
    const note = el(doc, 'p', 'Model: ');
    note.append(el(doc, 'a', 'Verified model source and license', {href: 'https://huggingface.co/'+model.id+'/tree/'+model.revision, target: '_blank', rel: 'noreferrer noopener'}),
      doc.createTextNode(' · ' + (modelSize(model)/1e6).toFixed(1)+' MB model files + 22.5 MB self-hosted runtime on first use. Internet and sufficient device memory required. Use Wi-Fi if data is limited.'));
    section.append(note);

    const proceed = el(doc, 'button', 'Download and initialize', {type:'button'});
    const stop = el(doc, 'button', 'Cancel / unload', {type:'button'});
    stop.disabled = true;
    const status = el(doc, 'p', MODEL_TESTED[kind] ? 'Model not loaded. No download has started.' : 'Model verification pending; controls disabled.', {role:'status','aria-live':'polite',id:prefix + '-status'});
    proceed.disabled = !MODEL_TESTED[kind] || !doc.defaultView?.Worker || !doc.defaultView?.isSecureContext;
    const cacheOpt=el(doc,'input','',{type:'checkbox',id:prefix+'-cache'});
    const cacheLabel=el(doc,'label','Cache verified public model files on this device',{for:prefix+'-cache'});
    section.append(stop,status);
    const details=el(doc,'details');details.open=true;
    details.append(el(doc,'summary','Download and select verified model files'),el(doc,'p','Download these exact files separately, then select all of them. Files are verified by size and SHA-256 and stay on your device. Keep the original filenames.'));
    const list=el(doc,'ul');
    for(const f of model.files){const li=el(doc,'li');li.append(el(doc,'a',f.path+' ('+(f.bytes/1e6).toFixed(3)+' MB)',{href:modelURL(model,f),target:'_blank',rel:'noreferrer noopener'}));list.append(li)}
    const manual=el(doc,'input','',{id:prefix+'-files',type:'file',multiple:'',accept:'.onnx,.json'});
    const readFiles=el(doc,'button','Verify and load selected model files',{type:'button'});
    readFiles.disabled=proceed.disabled;
    details.append(list,el(doc,'label','Select every required downloaded file',{for:prefix+'-files'}),manual,readFiles);section.append(details);
    const controls = el(doc, 'fieldset');
    controls.disabled = true;
    controls.append(el(doc, 'legend', model.name + ' controls'));
    let input, mode, query;
    input = el(doc, 'textarea','',{id:prefix+'-input', rows:'6',maxlength:kind==='writing'?'1500':'12200'});
    if (kind === 'writing') {
      controls.append(el(doc, 'label', 'Task', {for:prefix+'-mode'}));
      mode = el(doc, 'select','',{id:prefix+'-mode'});
      [
        ['draft','Draft a brief paragraph'], ['rewrite','Rewrite in professional language'],
        ['summary','Summarize in one or two sentences'], ['headline','Suggest a short title']
      ].forEach(([value,label])=>mode.append(el(doc,'option',label,{value})));
      controls.append(mode, el(doc,'label','English prompt / source text (1–1,500 characters)',{for:prefix+'-input'}),input);
    } else {
      controls.append(el(doc,'label','Notes (one per line; up to 24)',{for:prefix+'-input'}),input);
      query = el(doc,'input','',{id:prefix+'-query',type:'search',maxlength:'400'});
      controls.append(el(doc,'label','What are you looking for?',{for:prefix+'-query'}),query);
    }
    const run = el(doc,'button',kind==='writing'?'Generate local draft':'Search notes',{type:'button'});
    const output = el(doc,'textarea','',{id:prefix+'-out',rows:'8',readonly:'','aria-live':'polite'});
    controls.append(run, el(doc,'label',kind==='writing'?'Generated draft — check before use':'Ranked matching notes',{for:prefix+'-out'}),output);
    const exportResult=el(doc,'button','Download result TXT',{type:'button'}); exportResult.onclick=()=>{if(!output.value)return;const url=URL.createObjectURL(new Blob([output.value],{type:'text/plain'}));const a=el(doc,'a','',{href:url,download:'lityfied-local-'+kind+'.txt'});doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};controls.append(exportResult);
    section.append(controls); root.append(section);

    let worker = null, sequence = 0, ready = false, watchdog;
    function cancel(message) {
      sequence++;
      if(activeCancel===cancel)activeCancel=null;
      if (watchdog) doc.defaultView.clearTimeout(watchdog);
      worker?.terminate(); worker = null; ready = false;
      controls.disabled = true; stop.disabled = true; proceed.disabled = !MODEL_TESTED[kind] || !doc.defaultView?.Worker || !doc.defaultView?.isSecureContext;
      readFiles.disabled=proceed.disabled; status.textContent = message;
    }
    function start(files){
      if (!MODEL_TESTED[kind] || worker || !doc.defaultView?.isSecureContext) return;
      if(activeCancel&&activeCancel!==cancel)activeCancel('Previous model unloaded to conserve memory.');
      activeCancel=cancel;doc.defaultView.dispatchEvent(new CustomEvent('lityfied:local-model-start',{detail:'writing'}));
      const token=++sequence;
      status.textContent=files?'Verifying downloaded model files…':'Starting browser-only model download…';
      proceed.disabled=true; readFiles.disabled=true; stop.disabled=false;
      output.value='';
      try { worker = new doc.defaultView.Worker(new URL('./local-ml-worker.js', import.meta.url), {type:'module',name:prefix}); }
      catch { cancel('A browser worker could not be started. Try a compatible browser.'); return; }
      worker.onmessage=({data})=>{
        if (token!==sequence || !data || typeof data.type!=='string') return;
        if(data.type==='progress') status.textContent = String(data.message).slice(0,180);
        if(data.type==='ready') {
          doc.defaultView.clearTimeout(watchdog); ready=true; controls.disabled=false; run.disabled=false;
          status.textContent='Ready. Local model initialized and self-check passed.';
        }
        if(data.type==='result' && ready) {
          if(watchdog) doc.defaultView.clearTimeout(watchdog);
          if(kind==='writing' && typeof data.text==='string' && data.text.trim()) output.value=data.text;
          else if(kind==='search' && Array.isArray(data.matches) && data.matches.length) output.value=data.matches.map(x=>x.score.toFixed(3)+'  '+x.note).join('\n\n');
          else { cancel('Model returned an invalid result. No result was fabricated.'); return; }
          status.textContent='Local result ready. Review it before using.'; run.disabled=false;
        }
        if(data.type==='error') cancel(String(data.message || 'Model unavailable.').slice(0,200));
      };
      worker.onerror=()=>cancel('Model worker could not run. No result was generated.');
      watchdog=doc.defaultView.setTimeout(()=>cancel('Model initialization timed out. Nothing was generated; try again on Wi-Fi.'),420000);
      if(!files){cancel('Select verified local model files first.');return;}worker.postMessage({type:'init',kind,files,cacheOpt:false});
      if(files)manual.value='';
    }

    readFiles.addEventListener('click',()=>{if(manual.files.length!==model.files.length){status.textContent='Select all '+model.files.length+' required model files first.';return;}start(Array.from(manual.files));});
    stop.addEventListener('click',()=>cancel('Worker canceled and unloaded. Browser model cache may remain.'));
    run.addEventListener('click',()=>{
      if(!ready || !worker) return;
      output.value='';
      try{
        if(kind==='writing') {
          if(!input.value.trim() || input.value.length>1500) throw new Error('Enter 1–1,500 characters.');
          worker.postMessage({type:'generate',mode:mode.value,text:input.value});
        } else {
          worker.postMessage({type:'search',notes:validateNotes(input.value,query.value),query:query.value.trim()});
        }
      } catch(err) { status.textContent=err.message; return; }
      run.disabled=true; status.textContent='Processing entirely on this device…';
      watchdog=doc.defaultView.setTimeout(()=>cancel('Inference timed out. No result was generated; restart on a compatible device.'),120000);
    });
  }
}
