'use strict';
// S4.01c: sign in, show the shell, sign out. Server text goes in with textContent only. PROTOTYPE. Synthetic data only.
const $ = (id) => document.getElementById(id);

// Resolves { status, body }; status 0 means the server could not be reached.
async function api(path, body) {
  try {
    const r = await fetch('/api' + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  } catch { return { status: 0, body: { error: 'The server could not be reached.' } }; }
}

function show(user, message = '') {
  $('signin').hidden = !!user;
  $('shell').hidden = !user;
  $('who').textContent = user ? `${user.username} (${user.role})` : '';
  $('signinError').textContent = user ? '' : message;
  $('shellError').textContent = '';
  if (!user) $('username').focus();
  document.dispatchEvent(new CustomEvent('session', { detail: user }));   // patients.js loads or clears its data
}

$('signinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await api('/auth/login', { username: $('username').value, password: $('password').value });
  $('password').value = '';
  show(r.status === 200 ? r.body.user : null, r.body.error);
});

$('signout').addEventListener('click', async () => {
  const r = await api('/auth/logout', {});
  // 401 means the session is already gone. Any other failure leaves it open, so do not pretend to be signed out.
  if (r.status === 200 || r.status === 401) show(null);
  else $('shellError').textContent = 'Sign out failed. You are still signed in.';
});

api('/auth/me').then((r) => show(r.status === 200 ? r.body.user : null, r.status === 401 ? '' : r.body.error));
