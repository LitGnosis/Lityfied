'use strict';
const control = document.getElementById('print-rights');
if (control) {
  control.addEventListener('click', () => window.print());
  control.hidden = false;
}
