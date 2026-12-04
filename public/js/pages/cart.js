import { mountLayout, api, html, money, cart, toast, specShort, getLang, t } from '/js/common.js';
mountLayout();

const root = document.getElementById('cart-root');
let lines = []; // [{ p, qty }]
let built = false;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[0-9+()\-.\s]{6,30}$/;

function build() {
  root.innerHTML = String(html`
  <p class="crumb"><a href="/">${t('crumb.home')}</a>  /  ${t('cart.crumb')}</p>
  <h1>${t('cart.h')}</h1>
  <p class="cart__sub">${t('cart.sub')}</p>
  <div id="c-empty" hidden><div class="cart-empty"><b>${t('cart.empty.h')}</b><span>${t('cart.empty.p')}</span><a class="btn" href="/products">${t('cart.empty.btn')}</a></div></div>
  <div class="notice" id="c-notice" hidden><b>${t('cart.n.h')}</b><span>${t('cart.n.p')}</span></div>
  <div class="cart__cols" id="c-cols" hidden>
    <div class="cart__main">
      <section class="cart__list" id="c-list"></section>
      <form class="cart__form" id="c-form" novalidate>
        <div><h2>${t('cart.contact.h')}</h2></div>
        <p class="note">${t('cart.contact.p')}</p>
        <div class="row">
          <div class="sfld"><label for="f-name">${t('f.name')}</label><input class="sin" id="f-name" name="name" autocomplete="name" placeholder="${t('f.name.ph')}" maxlength="100"></div>
          <div class="sfld"><label for="f-email">${t('f.email')}</label><input class="sin" id="f-email" name="email" type="email" autocomplete="email" placeholder="${t('f.email.ph')}" maxlength="160"></div>
        </div>
        <div class="row">
          <div class="sfld"><label for="f-phone">${t('f.phone')}</label><input class="sin" id="f-phone" name="phone" type="tel" autocomplete="tel" placeholder="${t('f.phone.ph')}" maxlength="30"></div>
          <div class="sfld"><label for="f-address">${t('f.address')}</label><input class="sin" id="f-address" name="address" autocomplete="street-address" placeholder="${t('f.address.ph')}" maxlength="300"></div>
        </div>
        <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="note">${t('cart.follow')}</p>
      </form>
    </div>
    <aside class="sum" id="c-sum"></aside>
  </div>`);
  built = true;
  root.querySelector('#c-list').addEventListener('click', onListClick);
  root.querySelector('#c-form').addEventListener('submit', submit);
}

function render() {
  if (!built) build();
  const empty = lines.length === 0;
  root.querySelector('#c-empty').hidden = !empty;
  root.querySelector('#c-notice').hidden = empty;
  root.querySelector('#c-cols').hidden = empty;
  if (empty) return;

  root.querySelector('#c-list').innerHTML = String(html`<h2>${t('cart.items')}</h2><p class="cart__hint">${t('cart.hint')}</p>
  ${lines.map(({ p, qty }) => html`<article class="ci">
    <div class="ci__img">${p.image ? html`<img src="${p.image}" alt="" width="108" height="96">` : ''}</div>
    <div>
      <h3 class="ci__name"><a href="/product/${p.id}">${p.name}</a></h3>
      <p class="ci__specs">${specShort(p)}</p>
      <p class="ci__price">${t('cart.each', { p: money(p.price) })}</p>
      <div class="ci__row">
        <div class="ci__qty"><button type="button" data-dec="${p.id}" aria-label="${t('cart.dec')}">−</button><span>${qty}</span><button type="button" data-inc="${p.id}" aria-label="${t('cart.inc')}" ${qty >= Math.min(99, p.stock) ? 'disabled' : ''}>+</button></div>
        <button class="ci__rm" type="button" data-rm="${p.id}">${t('cart.remove')}</button>
      </div>
    </div></article>`)}`);

  const n = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const msg = root.querySelector('#c-msg'); const keep = msg ? msg.outerHTML : '<div id="c-msg" role="alert"></div>';
  root.querySelector('#c-sum').innerHTML = String(html`<h2>${t('sum.h')}</h2>
    <div class="sum__n"><b>${n}</b><span>${t(n === 1 ? 'sum.item' : 'sum.items')}</span></div>
    <div class="sum__g"><p class="sum__l">${t('sum.total')}</p><p class="sum__amt">${money(total)}</p></div>
    <p class="sum__s">${t('sum.note')}</p><hr>
    <p class="sum__b">${t('sum.nopay.h')}</p><p class="sum__p">${t('sum.nopay.p')}</p>
    ${{ __raw: keep }}
    <button class="btn" type="submit" form="c-form" id="c-submit">${t('sum.submit')}</button>
    <a class="sum__back" href="/products">${t('sum.continue')}</a>`);
}

async function load() {
  const items = cart.items();
  if (!items.length) { lines = []; render(); return; }
  let prods = [];
  try { prods = (await api(`/api/products?ids=${items.map((i) => i.id).join(',')}`)).items; }
  catch { root.innerHTML = String(html`<div class="cart-empty"><b>${t('err.generic')}</b></div>`); built = false; return; }
  const map = new Map(prods.map((p) => [p.id, p]));
  let changed = false; lines = [];
  for (const it of items) {
    const p = map.get(it.id);
    if (!p || !p.inStock) { changed = true; continue; }
    const qty = Math.min(it.qty, p.stock, 99);
    if (qty !== it.qty) changed = true;
    lines.push({ p, qty });
  }
  if (changed) { cart.replace(lines.map((l) => ({ id: l.p.id, qty: l.qty }))); toast(t('cart.updated')); }
  render();
}

function onListClick(e) {
  const b = e.target.closest('[data-dec],[data-inc],[data-rm]'); if (!b) return;
  const id = Number(b.dataset.dec ?? b.dataset.inc ?? b.dataset.rm);
  const line = lines.find((l) => l.p.id === id); if (!line) return;
  if (b.dataset.rm !== undefined) lines = lines.filter((l) => l !== line);
  else if (b.dataset.dec !== undefined) line.qty = Math.max(1, line.qty - 1);
  else line.qty = Math.min(line.qty + 1, Math.min(99, line.p.stock));
  cart.replace(lines.map((l) => ({ id: l.p.id, qty: l.qty })));
  render();
}

function fail(input, key) {
  input.classList.add('is-err');
  const s = document.createElement('span'); s.className = 'err'; s.textContent = t(key);
  input.closest('.sfld').appendChild(s);
}

async function submit(e) {
  e.preventDefault();
  const f = e.currentTarget;
  f.querySelectorAll('.err').forEach((n) => n.remove());
  f.querySelectorAll('.is-err').forEach((n) => n.classList.remove('is-err'));
  const msg = root.querySelector('#c-msg'); msg.className = ''; msg.textContent = '';
  const v = { name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), address: f.address.value.trim() };
  const bad = [];
  if (v.name.length < 2) bad.push([f.name, 'err.name']);
  if (v.email && !EMAIL.test(v.email)) bad.push([f.email, 'err.email']);
  if (!PHONE.test(v.phone) || (v.phone.match(/\d/g) || []).length < 6) bad.push([f.phone, 'err.phone']);
  if (v.address.length < 5) bad.push([f.address, 'err.address']);
  if (bad.length) { bad.forEach(([i, k]) => fail(i, k)); bad[0][0].focus(); return; }

  const btn = root.querySelector('#c-submit'); btn.disabled = true; btn.textContent = t('sum.sending');
  try {
    const r = await api('/api/orders', { method: 'POST', body: { ...v, website: f.website.value, lang: getLang(), items: lines.map((l) => ({ id: l.p.id, qty: l.qty })) } });
    try { sessionStorage.setItem('djawed_last_order', JSON.stringify({ code: r.code, count: r.count, total: r.total })); } catch { /* ignore */ }
    cart.clear();
    location.href = '/order-received';
  } catch (err) {
    const d = err.data || {};
    msg.className = 'form-msg';
    msg.textContent = err.status === 409 && d.error === 'stock' ? t('err.stock', { n: d.stock, name: d.productName })
      : err.status === 409 ? t('err.unavail', { name: d.productName || '' })
      : err.status === 429 ? t('err.many') : t('err.generic');
    btn.disabled = false; btn.textContent = t('sum.submit');
    if (err.status === 409) load();
  }
}

load();
