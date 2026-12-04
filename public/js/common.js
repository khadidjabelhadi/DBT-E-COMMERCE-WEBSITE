// Shared storefront helpers: safe HTML templates, API client, cart, header/footer, product card.
import { t, applyI18n, getLang, setLang } from './i18n.js';
export { t, getLang };

/* ---------- safe HTML templating: interpolated values are escaped unless wrapped in raw() ---------- */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const raw = (s) => ({ __raw: String(s), toString() { return this.__raw; } });
const fmt = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(fmt).join('') : (typeof v === 'object' && '__raw' in v) ? v.__raw : esc(v));
export const html = (s, ...v) => raw(s.reduce((out, x, i) => out + x + (i < v.length ? fmt(v[i]) : ''), ''));

/* ---------- API ---------- */
export async function api(url, opts = {}) {
  const init = { credentials: 'same-origin', method: opts.method || 'GET', headers: {} };
  if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
  const res = await fetch(url, init);
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw Object.assign(new Error((data && (data.message || data.error)) || 'request_failed'), { status: res.status, data });
  return data;
}

export const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const money0 = (n) => `$${Math.round(Number(n || 0)).toLocaleString('en-US')}`;
export const debounce = (fn, ms = 250) => { let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); }; };

/* ---------- cart (kept in the browser; sent to the server only when the order is submitted) ---------- */
const KEY = 'djawed_cart';
const read = () => {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => Number.isInteger(x.id) && x.qty > 0) : []; } catch { return []; }
};
const write = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* ignore */ } window.dispatchEvent(new Event('cart:change')); };
export const cart = {
  items: read,
  count: () => read().reduce((n, i) => n + i.qty, 0),
  add(id, qty = 1, max = 99) {
    const a = read(); const f = a.find((i) => i.id === id);
    if (f) f.qty = Math.min(max, f.qty + qty); else a.push({ id, qty: Math.min(max, qty) });
    write(a);
  },
  set(id, qty) { write(read().map((i) => (i.id === id ? { ...i, qty } : i)).filter((i) => i.qty > 0)); },
  remove(id) { write(read().filter((i) => i.id !== id)); },
  replace(a) { write(a); },
  clear() { write([]); },
};

export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('is-on');
  clearTimeout(toast.id); toast.id = setTimeout(() => el.classList.remove('is-on'), 1900);
}

/* ---------- header + footer ---------- */
const SEARCH_SVG = raw('<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2d302b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>');
const BAG_SVG = raw('<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2d302b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8.5h12l1 11.5H5L6 8.5Z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/></svg>');
export const CATS = [['laptops', 279], ['desktops', 389], ['monitors', 509], ['mice-keyboards', 624], ['accessories', 809]];

const headerHtml = (q) => html`
<div class="ann"><div class="ann__in">
  <p class="ann__msg">${t('ann.1')}<a href="/contact">${t('ann.2')}</a></p>
  <div class="ann__lang" role="group" aria-label="Language">
    <button type="button" data-lang="en" aria-pressed="${String(getLang() === 'en')}">EN</button>
    <button type="button" data-lang="fr" aria-pressed="${String(getLang() === 'fr')}">FR</button>
  </div>
</div></div>
<header class="nav"><div class="nav__in">
  <a class="brand" href="/" aria-label="Djawed"><span class="brand__mark"><img src="/images/logo.png" alt="" width="36" height="36"></span><span class="brand__name">Djawed</span><span class="brand__sub">BUSINESS TECHNOLOGY</span></a>
  <form class="search" role="search" action="/products" method="get">${SEARCH_SVG}<input type="search" name="q" value="${q}" placeholder="${t('nav.search')}" aria-label="${t('nav.search')}" autocomplete="off"></form>
  <a class="cartlink" href="/cart">${BAG_SVG}<span class="cartlink__t">${t('nav.cart')}</span></a>
</div></header>
<nav class="cats" aria-label="Categories"><div class="cats__in${getLang() === 'fr' ? ' is-flow' : ''}">
  <a class="cats__all" style="--x:63px" href="/products">${t('cats.all')}</a>
  ${CATS.map(([slug, x]) => html`<a style="--x:${x}px" href="/products?category=${slug}">${t(`cat.${slug}`)}</a>`)}
  <a style="--x:1074px" href="/#business-solutions">${t('cats.biz')}</a>
  <a class="cats__contact" style="--x:1239px" href="/contact">${t('cats.contact')}</a>
</div></nav>`;

const footerHtml = () => html`
<footer class="foot"><div class="foot__in">
  <div class="foot__brand">
    <span class="foot__name">Djawed</span><span class="foot__sub">BUSINESS TECHNOLOGY</span>
    <p class="foot__tag">${t('foot.tag')}</p>
    <a class="foot__admin" href="/admin/login">${t('foot.admin')}</a>
  </div>
  <nav class="foot__col" style="--x:562px" aria-label="${t('foot.shop')}"><h4>${t('foot.shop')}</h4>
    ${['laptops', 'desktops', 'monitors', 'accessories'].map((s) => html`<a href="/products?category=${s}">${t(`cat.${s}`)}</a>`)}</nav>
  <nav class="foot__col" style="--x:848px" aria-label="${t('foot.biz')}"><h4>${t('foot.biz')}</h4>
    <a href="/#business-solutions">${t('foot.solutions')}</a><a href="/contact">${t('foot.quote')}</a><a href="/contact">${t('foot.contact')}</a></nav>
  <nav class="foot__col" style="--x:1134px" aria-label="${t('foot.help')}"><h4>${t('foot.help')}</h4>
    <a href="/contact">${t('foot.delivery')}</a><a href="/contact">${t('foot.warranty')}</a><a href="/contact">${t('foot.faq')}</a></nav>
  <div class="foot__bar"><span class="foot__copy">${t('foot.copy', { y: new Date().getFullYear() })}</span>
    <span class="foot__legal"><a href="/contact">${t('foot.privacy')}</a><a href="/contact">${t('foot.terms')}</a></span></div>
</div></footer>`;

function updateCartCount() {
  const el = document.querySelector('.cartlink__t');
  if (el) { const n = cart.count(); el.textContent = n ? `${t('nav.cart')} (${n})` : t('nav.cart'); }
}

export function bindLogo(root = document) {
  root.querySelectorAll('.brand__mark img, .adm-brand__mark img').forEach((img) => {
    const ok = () => img.parentElement.classList.add('has-logo');
    if (img.complete) { if (img.naturalWidth) ok(); else img.remove(); } else { img.addEventListener('load', ok); img.addEventListener('error', () => img.remove()); }
  });
}

export function mountLayout() {
  const page = document.body.dataset.page || '';
  const q = page === 'products' ? new URLSearchParams(location.search).get('q') || '' : '';
  const h = document.getElementById('site-header'); const f = document.getElementById('site-footer');
  if (h) h.innerHTML = String(headerHtml(q));
  if (f) f.innerHTML = String(footerHtml());
  applyI18n();
  bindLogo();
  updateCartCount();
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.lang !== getLang()) setLang(b.dataset.lang); }));
  window.addEventListener('cart:change', updateCartCount);
  window.addEventListener('storage', updateCartCount);
  bindAdd(document);
}

/* ---------- product card ---------- */
export const specShort = (p) => p.specs.map((s) => s.value.replace(/\s*RAM$/i, '')).join(' · ');

export function productCard(p, variant = 'home') {
  const grid = variant === 'grid';
  const line = grid ? specShort(p) : p.specLine;
  const tip = (p.description || '').replace(/\s*\n\s*/g, ' ').trim() || line;
  return html`<article class="pcard${grid ? ' pcard--grid' : ''}">
  <div class="pcard__img">${p.image ? html`<img src="${p.image}" alt="" loading="lazy" width="308" height="215">` : ''}${grid && p.badge ? html`<span class="pcard__badge">${p.badge}</span>` : ''}${tip ? html`<div class="pcard__tip">${tip}</div>` : ''}</div>
  <div class="pcard__body">
    <div class="pcard__status${p.inStock ? '' : ' is-out'}">●  ${t(p.inStock ? 'card.in' : 'card.out')}</div>
    <h3 class="pcard__name"><a href="/product/${p.id}">${p.name}</a></h3>
    <p class="pcard__specs">${line}</p>
    <div class="pcard__foot"><span class="pcard__price">${money(p.price)}</span>
      <button class="pcard__add" type="button" data-add="${p.id}" data-max="${p.stock}" aria-label="${t('card.add', { name: p.name })}" ${p.inStock ? '' : 'disabled'}>+</button></div>
  </div>
</article>`;
}

let addBound = false;
export function bindAdd(root) {
  if (addBound) return; addBound = true;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (!b || b.disabled) return;
    e.preventDefault();
    cart.add(Number(b.dataset.add), 1, Math.min(99, Number(b.dataset.max) || 99));
    toast(t('toast.added'));
  });
}
