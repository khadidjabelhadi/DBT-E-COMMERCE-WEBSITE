import { mountLayout, api } from '/js/common.js';
mountLayout();

const form = document.getElementById('login-form');
const err = document.getElementById('l-err');
const pass = document.getElementById('l-pass');
const btn = document.getElementById('l-submit');

document.getElementById('l-show').addEventListener('click', (e) => {
  const show = pass.type === 'password';
  pass.type = show ? 'text' : 'password'; e.currentTarget.textContent = show ? 'Hide' : 'Show';
});
document.getElementById('l-forgot').addEventListener('click', (e) => { e.preventDefault(); document.getElementById('l-hint').hidden = false; });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  err.hidden = true;
  if (!form.username.value.trim() || !form.password.value) { err.textContent = 'Please enter your username and password.'; err.hidden = false; return; }
  btn.disabled = true;
  try {
    const r = await api('/api/admin/login', { method: 'POST', body: { username: form.username.value.trim(), password: form.password.value, remember: form.remember.checked } });
    location.href = r.redirect || '/admin/orders';
  } catch (ex) {
    err.textContent = ex.status === 429 ? 'Too many attempts. Please try again in a few minutes.' : ex.status === 401 ? 'Incorrect username or password.' : 'Something went wrong. Please try again.';
    err.hidden = false; btn.disabled = false; pass.value = ''; pass.focus();
  }
});
