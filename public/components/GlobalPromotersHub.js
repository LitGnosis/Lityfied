const by = id => document.getElementById(id);
const dialog = by('arc-dialog');
const form = by('arc-form');
const draft = by('arc-draft');
const result = by('arc-result');
const status = by('arc-status');
const mail = by('arc-mail');
const opener = by('open-request');
const reset = () => {
  draft.value = '';
  mail.removeAttribute('href');
  result.hidden = true;
  status.textContent = '';
};
if (typeof dialog.showModal === 'function') {
  opener.addEventListener('click', event => {
    event.preventDefault();
    dialog.showModal();
  });
  const clearForm = () => { form.reset(); reset(); };
  by('close-request').addEventListener('click', () => { clearForm(); dialog.close(); });
  dialog.addEventListener('cancel', clearForm);
  dialog.addEventListener('close', () => { clearForm(); opener.focus(); });
}
form.addEventListener('input', reset);
form.addEventListener('submit', event => {
  event.preventDefault();
  reset();
  const handle = by('arc-handle').value.trim();
  const region = by('arc-region').value.trim();
  const title = by('arc-book').value;
  if (!/^@?[\p{L}\p{M}\p{N}_.-]{2,59}$/u.test(handle) ||
      !/^[\p{L}\p{M}\p{N} .,'’()/\-]{2,60}$/u.test(region) ||
      !title || !by('arc-adult').checked) {
    status.textContent = status.dataset.error;
    return;
  }
  const label = id => document.querySelector('label[for="' + id + '"]').textContent;
  const content = [
    label('arc-book') + ': ' + title,
    label('arc-handle') + ': ' + handle,
    label('arc-region') + ': ' + region,
    '', draft.dataset.thanks,
  ].join('\n');
  draft.value = content;
  mail.href = 'mailto:' + form.dataset.mailbox + '?subject=' +
    encodeURIComponent(draft.dataset.subject) + '&body=' + encodeURIComponent(content);
  result.hidden = false;
  status.textContent = status.dataset.ready;
  draft.focus();
});
