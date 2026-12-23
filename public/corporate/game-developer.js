'use strict';
const form = document.querySelector('#integration-brief');
const output = document.querySelector('#prepared');
const preview = document.querySelector('#preview');
const email = document.querySelector('#email');
const status = document.querySelector('#message');
const labels = {
  organization: 'Organization',
  origin: 'Public website / intended origin',
  title: 'Project or title',
  purpose: 'Intended integration',
  markets: 'Target territories and languages',
  platform: 'Platform / SDK requirements',
  quality: 'Performance / accessibility requirements',
  terms: 'Proposed term and fee structure',
  scope: 'Additional scope and deliverables',
};
let brief = '';
const preselect = new URLSearchParams(location.search).get('title');
const titleField = form.elements.namedItem('title');
if ([...titleField.options].some(option => option.value === preselect)) titleField.value = preselect;
form.addEventListener('input', () => {
  output.hidden = true;
  status.textContent = '';
  brief = '';
  email.removeAttribute('href');
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const origin = form.elements.namedItem('origin');
  try {
    const url = new URL(origin.value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
  } catch {
    status.textContent = 'Use a public HTTP or HTTPS website without login information.';
    origin.focus();
    return;
  }
  const lines = Object.entries(labels).map(([name, label]) => {
    const field = form.elements.namedItem(name);
    const value = field.tagName === 'SELECT' ? field.selectedOptions[0].text : field.value.trim();
    return label + ': ' + (value || 'To discuss');
  });
  brief = ['Lityfied Studio | Technical evaluation request', '', ...lines, '', 'Adult business evaluation only. No rights transfer, commercial agreement or platform approval is implied.'].join('\n');
  preview.textContent = brief;
  email.href = 'mailto:hello@litgnosis.com?cc=litgnosisllc%40gmail.com&subject=' + encodeURIComponent('Technical evaluation request') + '&body=' + encodeURIComponent(brief);
  output.hidden = false;
  status.textContent = 'Brief prepared locally. Review it before you send.';
});
document.querySelector('#download').addEventListener('click', () => {
  if (!brief) return;
  const url = URL.createObjectURL(new Blob([brief], {type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lityfied-technical-evaluation-brief.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
