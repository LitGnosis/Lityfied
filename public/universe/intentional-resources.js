(() => {
  const form = document.getElementById('resource-signup');
  const status = document.getElementById('kit-status');
  const downloads = document.getElementById('kit-downloads');
  if (!form || !status || !downloads) return;
  const endpoint = '/api/intentional-resources';
  const button = form.querySelector('button[type="submit"]');
  const field = document.getElementById('resource-email');
  const consent = form.querySelector('input[name="consent"]');
  const version = 'intentional-kit-en-v1';
  const unavailable = 'Signup is unavailable right now. Please check back later.';
  let pending = false;

  async function activate() {
    let active = false;
    try {
      const res = await fetch(endpoint, {cache: 'no-store', signal: AbortSignal.timeout(8000)});
      if (res.ok) {
        const settings = await res.json();
        active = settings.enabled === true && settings.version === version;
      }
    } catch { /* Stay closed. */ }
    status.textContent = active ? '' : unavailable;
    form.hidden = !active;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending || form.hidden || !form.reportValidity() || consent.checked !== true) return;
    pending = true;
    button.disabled = true;
    status.textContent = 'Getting your kit…';
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email: field.value.trim(), consent: true, version}),
        signal: AbortSignal.timeout(8000)
      });
      const result = await response.json();
      if (response.ok && result.status === 'received') {
        form.reset();
        form.hidden = true;
        status.textContent = '';
        downloads.hidden = false;
        downloads.focus();
        return;
      }
      status.textContent = response.status === 400
        ? 'Check your email address and confirm your opt-in.'
        : response.status === 429
          ? 'Signup is busy. Try again later.'
          : unavailable;
    } catch {
      status.textContent = 'We couldn’t confirm signup. You can safely try again.';
    } finally {
      pending = false;
      button.disabled = false;
    }
  });
  void activate();
})();
