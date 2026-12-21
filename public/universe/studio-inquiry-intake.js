/* Commercial Studio only. No storage, trackers, or payment handling. */
(() => {
  'use strict';
  const root = document.querySelector('[data-studio-inquiry]');
  if (!root) return;
  const form = root.querySelector('form');
  const state = root.querySelector('[role=status]');
  const submit = form?.querySelector('button[type=submit]');
  if (!form || !state || !submit) return;
  const endpoint = '/api/inquiries/commercial';
  let ready = false;
  let busy = false;
  const normalize = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
  const options = {credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}};

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!ready || busy || !form.reportValidity()) return;
    const fields = new FormData(form);
    const detail = normalize(fields.get('details'));
    if (detail.length < 20 || /(?:https?:\/\/|www\.|\d{13,})/i.test(detail)) {
      state.textContent = 'Enter at least 20 characters of project details. Remove links and long numbers before submitting.';
      return;
    }
    const data = {
      kind: 'licensing',
      organization: normalize(fields.get('organization')),
      email: normalize(fields.get('email')),
      country: normalize(fields.get('country')).toUpperCase(),
      details: '[Commercial Studio] ' + detail,
      website: normalize(fields.get('website')),
      adultRepresentative: fields.get('adult') === 'on',
      consent: fields.get('consent') === 'on'
    };
    busy = true;
    submit.disabled = true;
    state.textContent = 'Sending your inquiry for review…';
    try {
      const res = await fetch(endpoint, {...options,method:'POST',headers:{...options.headers,'Content-Type':'application/json'},body:JSON.stringify(data)});
      const receipt = await res.json();
      if (res.status === 202 && receipt?.status === 'received_for_review') {
        form.reset();
        state.textContent = 'Inquiry received for review. This confirms receipt on this page, not a booking or payment. We’ll contact you at your business email if more information is needed.';
      } else if (res.status === 400 || res.status === 413 || res.status === 415) {
        state.textContent = 'Your inquiry was not accepted. Check the fields or use the email option above.';
      } else if (res.status === 429) {
        state.textContent = 'On-site intake is busy. Please try again later or use the email option above.';
      } else {
        state.textContent = 'We could not confirm on-site receipt. You can use the email option above.';
      }
    } catch {
      state.textContent = 'We could not confirm on-site receipt. You can use the email option above.';
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });

  fetch(endpoint, options).then(async res => {
    if (!res.ok) return;
    const capability = await res.json();
    if (capability?.enabled !== true) return;
    ready = true;
    form.hidden = false;
    state.textContent = 'Submit a business inquiry on this page, or use the email option above.';
  }).catch(() => {});
})();
