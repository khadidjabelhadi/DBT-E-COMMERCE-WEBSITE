import { mountLayout, api, html, raw, t } from '/js/common.js';
mountLayout();

const $ = (id) => document.getElementById(id);
const placeholder = (s) => /^\[.*\]$/.test(s);

async function loadConfig() {
  let c;
  try { c = await api('/api/config'); } catch { return; }
  $('ct-addr').innerHTML = String(html`${c.address.map((l, i) => html`${i ? raw('<br>') : ''}${l}`)}`);
  const tel = c.phone.replace(/[^\d+]/g, '');
  $('ct-phone').innerHTML = String(!placeholder(c.phone) && tel.length >= 6 ? html`<a href="tel:${tel}">${c.phone}</a>` : html`${c.phone}`);
  $('ct-email').innerHTML = String(!placeholder(c.email) && c.email.includes('@') ? html`<a href="mailto:${c.email}">${c.email}</a>` : html`${c.email}`);
  if (c.mapUrl) {
    const map = $('ct-map');
    map.innerHTML = String(html`<iframe src="${c.mapUrl}" title="Map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`);
    map.hidden = false;
  }
}

const form = $('ct-form'); const out = $('ct-out');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/; const PHONE = /^[0-9+()\-.\s]{6,30}$/;
const fail = (input, key) => { input.classList.add('is-err'); const s = document.createElement('span'); s.className = 'err'; s.textContent = t(key); input.closest('.sfld').appendChild(s); };

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  form.querySelectorAll('.err').forEach((n) => n.remove());
  form.querySelectorAll('.is-err').forEach((n) => n.classList.remove('is-err'));
  out.className = 'ct__msg'; out.textContent = '';
  const v = { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(), message: form.message.value.trim() };
  const bad = [];
  if (v.name.length < 2) bad.push([form.name, 'err.name']);
  if (!EMAIL.test(v.email)) bad.push([form.email, 'err.email']);
  if (!PHONE.test(v.phone) || (v.phone.match(/\d/g) || []).length < 6) bad.push([form.phone, 'err.phone']);
  if (v.message.length < 5) bad.push([form.message, 'err.message']);
  if (bad.length) { bad.forEach(([i, k]) => fail(i, k)); bad[0][0].focus(); return; }
  const btn = form.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = t('ct.sending');
  try {
    await api('/api/contact', { method: 'POST', body: { ...v, website: form.website.value } });
    form.reset(); out.classList.add('is-ok'); out.textContent = t('ct.ok');
  } catch (err) {
    out.classList.add('is-err'); out.textContent = err.status === 429 ? t('err.many') : t('err.generic');
  }
  btn.disabled = false; btn.textContent = t('ct.send');
});

loadConfig();
