const form = document.getElementById('shift-login');
const message = document.getElementById('login-message');
if (form.dataset.portal === 'waiter' && form.dataset.testMode !== 'true') {
  fetch('/ops/api/waiter-names').then(r => r.ok ? r.json() : { waiters: [] }).then(({waiters}) => {
    const list = document.getElementById('waiter-list');
    for (const waiter of waiters) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = waiter.name;
      button.addEventListener('click', () => {
        form.elements.username.value = waiter.username;
        form.elements.credential.focus();
      });
      list.append(button);
    }
  }).catch(() => {});
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  message.textContent = 'Signing in…';
  try {
    const res = await fetch('/ops/api/login', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    const answer = await res.json();
    if (!res.ok) throw new Error(answer.error || 'Sign-in failed.');
    const allowed = ['/admin','/waiter','/rider','/kitchen'];
    location.replace(allowed.includes(answer.redirect) ? answer.redirect : '/');
  } catch (e) {
    message.textContent = e instanceof TypeError ? 'Connection interrupted. Try again.' : e.message;
    button.disabled = false;
  }
});
