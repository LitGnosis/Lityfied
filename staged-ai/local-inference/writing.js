// Lityfied Studio — browser-local, opt-in writing and semantic note discovery.
// This module performs zero network/worker actions until the explicit download button.
// Pending genuine browser inference QA; production activation must not misrepresent this gate.
const MODEL_TESTED = Object.freeze({ writing: false, search: false });
export const localWritingStatus = MODEL_TESTED;

const cfg = {
  writing: {
    name: 'Local AI writing',
    model: 'FLAN-T5-small, quantized · Apache 2.0',
    link: 'https://huggingface.co/Xenova/flan-t5-small/tree/624f447d2e4e10577e67289135979432d103bbf1',
    size: '95.1 MB model weights plus tokenizer and runtime downloads',
    help: 'English short drafts and rewrites only. This compact model may repeat your prompt or make mistakes. Review every result.'
  },
  search: {
    name: 'Semantic note search',
    model: 'all-MiniLM-L6-v2, quantized · Apache 2.0',
    link: 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/cb3d680149bf9a3209564e1b27ab3bb355b65707',
    size: '23 MB model weights plus tokenizer and runtime downloads',
    help: 'English meaning-based search in notes you type or paste. Similarity scores are not probabilities or verified facts.'
  }
};

function el(doc, tag, text = '', attrs = {}) {
  const node = doc.createElement(tag);
  node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export function validateNotes(raw, query) {
  const notes = raw.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (!query.trim() || query.length > 400) throw new Error('Enter a search query of 1–400 characters.');
  if (!notes.length || notes.length > 24 || notes.some(note => note.length > 500)) {
    throw new Error('Use 1–24 notes, one per line, each no longer than 500 characters.');
  }
  return notes;
}

export function initWriting(root) {
  if (!root || !root.ownerDocument) throw new TypeError('A writing workspace element is required.');
  if (root.dataset.localWritingMounted) return;
  root.dataset.localWritingMounted = 'true';
  const doc = root.ownerDocument;
  const intro = el(doc, 'p', 'Local experiments for adult creators. No API key, subscription or uploaded project data. If enabled, downloads go to public model and runtime hosts; they can see your network request. Model files may remain cached by your browser. Cancel to stop this worker, or clear browser site storage to remove cached models.');
  root.append(intro);
  const attribution = el(doc, 'p', 'Runtime: ');
  const runtime = el(doc, 'a', 'Transformers.js 3.8.1 (Apache 2.0)', {
    href: 'https://github.com/huggingface/transformers.js/tree/3.8.1', target: '_blank', rel: 'noreferrer noopener'
  });
  attribution.append(runtime); root.append(attribution);

  for (const kind of ['writing', 'search']) {
    const model = cfg[kind];
    const prefix = 'lity-local-' + kind;
    const section = el(doc, 'section', '', {'aria-labelledby': prefix + '-title'});
    section.append(el(doc, 'h3', model.name, {id: prefix + '-title'}), el(doc, 'p', model.help));
    const note = el(doc, 'p', 'Model: ');
    note.append(el(doc, 'a', model.model, {href: model.link, target: '_blank', rel: 'noreferrer noopener'}),
      doc.createTextNode(' · ' + model.size + '. Internet and sufficient device memory required. Use Wi-Fi if data is limited.'));
    section.append(note);

    const proceed = el(doc, 'button', 'Download and initialize', {type:'button'});
    const stop = el(doc, 'button', 'Cancel / unload', {type:'button'});
    stop.disabled = true;
    const status = el(doc, 'p', MODEL_TESTED[kind] ? 'Model not downloaded.' : 'Not available yet: browser inference verification is pending.', {role:'status','aria-live':'polite',id:prefix + '-status'});
    proceed.disabled = !MODEL_TESTED[kind] || !doc.defaultView?.Worker;
    section.append(proceed, stop, status);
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
    section.append(controls); root.append(section);

    let worker = null, sequence = 0, ready = false, watchdog;
    function cancel(message) {
      sequence++;
      if (watchdog) doc.defaultView.clearTimeout(watchdog);
      worker?.terminate(); worker = null; ready = false;
      controls.disabled = true; stop.disabled = true; proceed.disabled = !MODEL_TESTED[kind] || !doc.defaultView?.Worker;
      status.textContent = message;
    }
    proceed.addEventListener('click',()=>{
      if (!MODEL_TESTED[kind] || worker) return;
      const token=++sequence;
      status.textContent='Starting browser-only model download…';
      proceed.disabled=true; stop.disabled=false;
      output.value='';
      try { worker = new doc.defaultView.Worker(new URL('./writing-worker.js', import.meta.url), {type:'module',name:prefix}); }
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
      watchdog=doc.defaultView.setTimeout(()=>cancel('Model initialization timed out. Nothing was generated; try again on Wi-Fi.'),300000);
      worker.postMessage({type:'init',kind});
    });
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
