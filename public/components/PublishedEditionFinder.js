const filter = document.getElementById('published-filter');
const selector = document.getElementById('published-format');
const status = document.getElementById('published-status');
const root = document.getElementById('published-editions');
if (filter && selector && status && root) {
  const choices = root.querySelectorAll('[data-published-format]');
  function applyFilter() {
    const value = selector.value;
    for (const choice of choices) choice.hidden = value !== 'all' && choice.dataset.publishedFormat !== value;
    status.textContent = value === 'print'
      ? 'Showing hardcover editions.'
      : value === 'audio' ? 'Showing Spotify audio editions.' : 'Showing all linked editions.';
  }
  applyFilter();
  filter.hidden = false;
  selector.addEventListener('change', applyFilter);
}
