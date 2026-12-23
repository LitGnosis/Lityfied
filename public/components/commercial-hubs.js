import { worldwideChannelUrl } from '/config/live-endpoints.js';

for (const node of document.querySelectorAll('[data-channel]')) {
  const href = worldwideChannelUrl(node.dataset.channel);
  if (href) node.href = href;
  else node.hidden = true;
}
const quiz = document.querySelector('[data-social-quiz-link]');
if (quiz) {
  const params = new URLSearchParams(location.search);
  const valid = new Set(['tiktok','ig','yt','x','snap','tg']);
  const values = ['src','utm_source'].flatMap(key => params.getAll(key));
  if (values.length === 1 && valid.has(values[0])) {
    quiz.href = '/illumination/index.html?src=' + values[0];
  } else if (values.length === 2 && params.getAll('src').length === 1 &&
      params.getAll('utm_source').length === 1 && values[0] === values[1] && valid.has(values[0])) {
    quiz.href = '/illumination/index.html?src=' + values[0];
  }
}
const dialog = document.querySelector('#deal-brief');
if (dialog && typeof dialog.showModal === 'function') {
  const draft = dialog.querySelector('#draft');
  const mail = dialog.querySelector('#email-draft');
  const status = dialog.querySelector('#brief-status');
  let subject = '', trigger = null;
  const syncMail = () => {
    const body = typeof draft.value.toWellFormed === 'function' ? draft.value.toWellFormed() : Array.from(draft.value, char => /^[\uD800-\uDFFF]$/.test(char) ? '\uFFFD' : char).join('');
    mail.href = 'mailto:hello@litgnosis.com?cc=litgnosisllc%40gmail.com&subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  };
  document.querySelectorAll('[data-brief]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    trigger = link;
    subject = link.dataset.brief + ' | Lityfied Studio / Lit Gnosis';
    draft.value = [
      'Hello Lit Gnosis and Lityfied Studio,','',
      'I’m reaching out about ' + link.dataset.brief.toLowerCase() + '.','',
      'Organization / website:','Contact name:','Territory or audience:',
      'Proposed partnership:','Timeline:','',
      'For reference: ' + link.dataset.guidance,'','Thank you,'
    ].join('\n');
    status.textContent = '';
    syncMail();
    dialog.showModal();
    draft.focus();
  }));
  draft.addEventListener('input', syncMail);
  dialog.querySelector('#close-brief').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { draft.value = ''; syncMail(); trigger?.focus(); });
  dialog.querySelector('#copy-brief').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('Subject: ' + subject + '\n\n' + draft.value);
      status.textContent = 'Draft copied.';
    } catch {
      draft.focus();
      draft.select();
      status.textContent = 'Draft selected. Use your device’s copy command.';
    }
  });
}

