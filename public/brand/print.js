for (const button of document.querySelectorAll('[data-print-card]')) {
  button.addEventListener('click', () => window.print());
}
if (location.hostname === 'gada.cafe') {
  document.getElementById('qr-domain').checked = true;
}
