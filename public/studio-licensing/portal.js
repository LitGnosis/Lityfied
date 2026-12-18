(() => {
  const form = document.getElementById('studio-brief');
  const choice = document.getElementById('track');
  const button = document.getElementById('submit-brief');
  const heading = document.getElementById('brief-title');
  const availability = document.getElementById('availability');
  const status = document.getElementById('form-status');
  const labels = {
    screening:['Title to screen','Venue, audience or format','Preferred dates or screening window','Tell us whether the screening is in person or online, public or private, and who is attending.'],
    rights:['Title, character or world','Territory and channel','Requested term or window','Describe the proposed use, format, audience, and rights needed.'],
    production:['Project or campaign name','Audience and placement','Target delivery or launch','Describe the output you need, who it’s for, where it will run, and any practical constraints.'],
    educator:['Book, title or classroom resource','Age group or program (no student names)','Teaching or purchasing window','Tell us your group size and the reading, classroom, library or licensing need.'],
    wholesale:['Title(s) and preferred edition','Store location or sales market','Requested order window','Tell us your expected quantity, format and purchasing route, without including payment information.']
  };
  let active = false, pending = false;
  function update() {
    const entry = Object.hasOwn(labels,choice.value) ? labels[choice.value] : null;
    document.getElementById('project-label').textContent = entry?.[0] || 'Title, project or book';
    document.getElementById('audience-label').textContent = (entry?.[1] || 'Audience, venue or market') + ' (optional)';
    document.getElementById('timeline-label').textContent = (entry?.[2] || 'Timing') + ' (optional)';
    document.getElementById('examples').textContent = entry?.[3] || 'Describe your intended use in 20–320 characters.';
    status.textContent = '';
  }
  function setTrack(track) {
    if (!Object.hasOwn(labels,track)) return;
    choice.value = track;
    update();
  }
  setTrack(new URL(location.href).searchParams.get('track'));
  choice.addEventListener('change',update);
  for (const link of document.querySelectorAll('[data-track]')) link.addEventListener('click',event=>{
    if (event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return;
    event.preventDefault();
    setTrack(link.dataset.track);
    history.replaceState(null,'','#brief');
    heading.focus();
  });
  async function setup() {
    try {
      const check = await fetch('/api/studio-licensing',{cache:'no-store',signal:AbortSignal.timeout(7500)});
      active = check.ok && (await check.json()).enabled === true;
    } catch { active = false; }
    form.hidden = !active;
    button.disabled = !active;
    availability.textContent = active
      ? 'Answer a few questions to help us route your request.'
      : 'Online intake is off right now. You can review the deck or open an email draft below.';
  }
  const clean = v => String(v||'').replace(/\s+/gu,' ').trim();
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (!active || pending || !form.reportValidity()) return;
    const data = new FormData(form);
    const values = Object.fromEntries(['track','organization','country','email','project','audience','timeline','notes','website'].map(key=>[key,clean(data.get(key))]));
    const original = values.track;
    values.country = values.country.toUpperCase();
    values.adultRepresentative=data.get('adultRepresentative') === 'on';
    values.consent=data.get('consent') === 'on';
    if ([values.project,values.audience,values.timeline,values.notes].some(x=>/https?:\/\/|www\.|\d{13,}/i.test(x))) {
      status.textContent='Remove links or long account numbers before sending.';
      return;
    }
    pending = true;
    button.disabled = true;
    status.textContent = 'Sending your brief for review…';
    try {
      const reply = await fetch('/api/studio-licensing',{
        method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(values),
        credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000)
      });
      if (reply.status === 202 && (await reply.json()).status === 'received_for_review') {
        form.reset();
        setTrack(original);
        status.textContent = 'Brief received for review. This does not confirm rights, availability, a booking, or an order.';
      } else if (reply.status === 429) status.textContent='The review queue is busy. Your entries are still here; try again later.';
      else if (reply.status === 400) status.textContent='Not sent. Check your business details, then try again.';
      else status.textContent='We couldn’t confirm receipt. Keep your draft here and try again later.';
    } catch {
      status.textContent='We couldn’t confirm receipt. Keep your draft here and try again later.';
    } finally {pending=false;button.disabled=false;}
  });
  void setup();
})();
