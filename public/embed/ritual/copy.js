'use strict';
for (const section of document.querySelectorAll('[data-ritual-embed]')) {
  const button = section.querySelector('[data-ritual-copy]');
  const field = section.querySelector('textarea');
  const details = section.querySelector('details');
  const status = section.querySelector('[role="status"]');
  if (!button || !field || !details || !status) continue;
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(field.value.trim());
      status.textContent = 'Embed code copied.';
    } catch {
      details.open = true;
      field.focus();
      field.select();
      status.textContent = 'Copy the selected embed code.';
    }
  });
}
