const by = id => document.getElementById(id);
const form = by('partner-form');
if (form) {
  const result = by('partner-result');
  const draft = by('partner-draft');
  const mail = by('partner-mail');
  const status = by('partner-status');
  const reset = () => {
    result.hidden = true;
    draft.value = '';
    mail.removeAttribute('href');
    status.textContent = '';
  };
  form.addEventListener('input', reset);
  form.addEventListener('submit', event => {
    event.preventDefault();
    reset();
    const org = by('partner-org').value.trim();
    const type = by('partner-lane').value;
    const region = by('partner-region').value.trim();
    const summary = by('partner-summary').value.trim();
    if (org.length < 2 || !type || summary.length < 10 || !by('partner-adult').checked) {
      status.textContent = 'Please complete the organization, inquiry type, brief, and adult confirmation.';
      return;
    }
    const body = [
      'Hello Lityfied Studio,',
      '',
      'Organization: ' + org,
      'Partnership type: ' + type,
      'Country or market: ' + (region || 'Not specified'),
      '',
      summary,
      '',
      'Please let me know whether this collaboration is a fit.'
    ].join('\n');
    draft.value = body;
    mail.href = 'mailto:hello@litgnosis.com?cc=litgnosisllc%40gmail.com&subject=' +
      encodeURIComponent('Lityfied Studio partnership | ' + type) +
      '&body=' + encodeURIComponent(body);
    result.hidden = false;
    status.textContent = 'Draft ready. Nothing has been sent. Review and send from your own email account.';
    draft.focus();
  });
  form.hidden = false;
}
