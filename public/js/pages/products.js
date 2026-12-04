import { mountLayout, api, html, money, money0, productCard, t } from '/js/common.js';
mountLayout();

const PAGE_SIZE = 6;
const KNOWN = ['laptops', 'desktops', 'monitors', 'mice-keyboards', 'accessories'];
const SORTS = [['recommended', 'sort.rec'], ['price-asc', 'sort.asc'], ['price-desc', 'sort.desc'], ['newest', 'sort.new'], ['name', 'sort.name']];
const $ = (id) => document.getElementById(id);
const el = { crumb: $('rs-crumb'), title: $('rs-title'), sub: $('rs-sub'), filters: $('rs-filters'), count: $('rs-count'), sort: $('rs-sort'), grid: $('rs-grid'), pager: $('rs-pager') };

/* ---------- state (mirrors the URL, so results can be shared and bookmarked) ---------- */
const params = new URLSearchParams(location.search);
const list = (k, ok) => new Set((params.get(k) || '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => s && (!ok || ok.includes(s))));
const S = {
  q: (params.get('q') || '').trim(), category: list('category', KNOWN), brand: list('brand'), memory: list('memory'),
  min: params.get('min') ?? '', max: params.get('max') ?? '', instock: params.get('instock') === '1',
  sort: SORTS.some(([k]) => k === params.get('sort')) ? params.get('sort') : 'recommended', page: Math.max(1, Number(params.get('page')) || 1),
};
function qs() {
  const o = new URLSearchParams();
  if (S.q) o.set('q', S.q);
  if (S.category.size) o.set('category', [...S.category].join(','));
  if (S.brand.size) o.set('brand', [...S.brand].join(','));
  if (S.memory.size) o.set('memory', [...S.memory].join(','));
  if (S.min !== '') o.set('min', S.min);
  if (S.max !== '') o.set('max', S.max);
  if (S.instock) o.set('instock', '1');
  if (S.sort !== 'recommended') o.set('sort', S.sort);
  if (S.page > 1) o.set('page', S.page);
  return o;
}
let seq = 0; let lastFacets = null; let fltOpen = false;
async function load() {
  const mine = ++seq;
  const url = qs().toString();
  history.replaceState(null, '', url ? `/products?${url}` : '/products');
  const o = qs(); o.set('pageSize', PAGE_SIZE);
  try {
    const d = await api(`/api/products?${o}`);
    if (mine === seq) render(d);
  } catch { el.grid.innerHTML = String(html`<div class="rs__empty"><b>${t('err.generic')}</b></div>`); }
}

/* ---------- rendering ---------- */
function render(d) {
  S.page = d.page; lastFacets = d.facets;
  const cats = [...S.category];
  const title = S.q ? t('rs.for', { q: S.q }) : cats.length === 1 ? t(`cat.${cats[0]}`) : t('rs.all');
  el.crumb.innerHTML = String(html`<a href="/">${t('crumb.home')}</a>  /  ${S.q ? t('crumb.results') : title}`);
  el.title.textContent = title; document.title = `${title} – Djawed`;
  el.sub.textContent = d.total === 0 ? t('rs.sub0') : d.total === 1 ? t('rs.sub1') : t('rs.sub', { n: d.total });
  renderFilters(d.facets);
  const from = d.total ? (d.page - 1) * d.pageSize + 1 : 0; const to = Math.min(d.total, d.page * d.pageSize);
  el.count.textContent = d.total ? t('rs.showing', { a: from, b: to, n: d.total }) : '';
  el.sort.innerHTML = String(html`<span class="sort__txt">${t('sort.label', { x: t(SORTS.find(([k]) => k === S.sort)[1]) })}</span>
    <select aria-label="${t('sort.aria')}">${SORTS.map(([k, key]) => html`<option value="${k}" ${k === S.sort ? 'selected' : ''}>${t(key)}</option>`)}</select>`);
  el.grid.innerHTML = String(d.items.length ? html`${d.items.map((p) => productCard(p, 'grid'))}`
    : html`<div class="rs__empty"><b>${t('rs.empty.h')}</b>${t('rs.empty.p')}</div>`);
  renderPager(d);
}

function renderPager(d) {
  if (d.pages <= 1) { el.pager.innerHTML = ''; return; }
  const start = Math.max(1, Math.min(d.page - 1, d.pages - 3)); const nums = [];
  for (let i = start; i < start + 4 && i <= d.pages; i++) nums.push(i);
  el.pager.innerHTML = String(html`${d.page > 1 ? html`<button type="button" data-page="${d.page - 1}" aria-label="${t('pg.prev')}">←</button>` : ''}
    ${nums.map((n) => html`<button type="button" data-page="${n}" aria-current="${n === d.page ? 'page' : 'false'}">${n}</button>`)}
    ${d.page < d.pages ? html`<button type="button" data-page="${d.page + 1}" aria-label="${t('pg.next')}">→</button>` : ''}`);
}

function renderFilters(f) {
  const focusKey = document.activeElement && el.filters.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const bounds = f.price; const hasPrice = bounds.max > bounds.min;
  const lo = S.min !== '' ? Math.min(Math.max(Number(S.min), bounds.min), bounds.max) : bounds.min;
  const hi = S.max !== '' ? Math.max(Math.min(Number(S.max), bounds.max), bounds.min) : bounds.max;
  const brandName = (k) => (f.brands.find((b) => b.name.toLowerCase() === k) || { name: k }).name;
  const chips = [
    ...[...S.category].map((v) => ({ k: 'category', v, label: t(`cat.${v}`) })),
    ...[...S.brand].map((v) => ({ k: 'brand', v, label: brandName(v) })),
    ...[...S.memory].map((v) => ({ k: 'memory', v, label: v.toUpperCase() })),
    ...(S.min !== '' || S.max !== '' ? [{ k: 'price', v: '', label: `${money0(lo)} – ${money0(hi)}` }] : []),
    ...(S.instock ? [{ k: 'instock', v: '', label: t('flt.stock') }] : []),
  ];
  const brands = [...f.brands]; S.brand.forEach((b) => { if (!brands.some((x) => x.name.toLowerCase() === b)) brands.push({ name: b, count: 0 }); });
  const mems = [...f.memory]; S.memory.forEach((m) => { if (!mems.some((x) => x.name.toLowerCase() === m)) mems.push({ name: m.toUpperCase(), count: 0 }); });

  el.filters.innerHTML = String(html`
  <div class="flt__top"><h2><button class="flt__h" type="button" data-toggle aria-expanded="${String(fltOpen)}">${t('flt.h')}<span class="flt__chev" aria-hidden="true">⌄</span></button></h2><button class="flt__clear" type="button" data-clear>${t('flt.clear')}</button></div>
  ${chips.length ? html`<div class="flt__chips">${chips.map((c) => html`<button class="chip" type="button" data-chip="${c.k}" data-v="${c.v}">${c.label}    ×</button>`)}</div>` : ''}
  <div class="flt__body">
  <section class="flt__sec flt__sec--cat"><h3>${t('flt.cat')}</h3><div class="flt__list">
    ${f.categories.map((c) => html`<label class="chk"><input type="checkbox" data-f="category" value="${c.slug}" data-key="cat:${c.slug}" ${S.category.has(c.slug) ? 'checked' : ''}><i></i><span>${t(`cat.${c.slug}`)} (${c.count})</span></label>`)}</div></section>
  ${hasPrice ? html`<section class="flt__sec flt__sec--price"><h3>${t('flt.price')}</h3>
    <div class="rng"><div class="rng__line"></div><div class="rng__fill"></div>
      <input type="range" data-r="min" data-key="r:min" min="${bounds.min}" max="${bounds.max}" step="10" value="${lo}" aria-label="Min">
      <input type="range" data-r="max" data-key="r:max" min="${bounds.min}" max="${bounds.max}" step="10" value="${hi}" aria-label="Max"></div>
    <div class="rng__vals"><span data-lo>${money0(lo)}</span><span data-hi>${money0(hi)}</span></div></section>` : ''}
  ${brands.length ? html`<section class="flt__sec flt__sec--brand"><h3>${t('flt.brand')}</h3><div class="flt__list">
    ${brands.map((b) => html`<label class="chk"><input type="checkbox" data-f="brand" value="${b.name.toLowerCase()}" data-key="brand:${b.name}" ${S.brand.has(b.name.toLowerCase()) ? 'checked' : ''}><i></i><span>${b.name}</span></label>`)}</div></section>` : ''}
  ${mems.length ? html`<section class="flt__sec flt__sec--mem"><h3>${t('flt.mem')}</h3><div class="flt__mem">
    ${mems.map((m) => html`<button type="button" data-mem="${m.name.toLowerCase()}" data-key="mem:${m.name}" aria-pressed="${String(S.memory.has(m.name.toLowerCase()))}">${m.name}</button>`)}</div></section>` : ''}
  <section class="flt__sec flt__sec--avail"><h3>${t('flt.avail')}</h3><div class="flt__avail">
    <label class="chk chk--dark chk--olive"><input type="checkbox" data-f="instock" data-key="stock" ${S.instock ? 'checked' : ''}><i></i><span>${t('flt.stock')}</span></label></div></section>
  </div>`);
  el.filters.classList.toggle('is-open', fltOpen);
  paintRange();
  if (focusKey) { const n = [...el.filters.querySelectorAll('[data-key]')].find((x) => x.dataset.key === focusKey); if (n) n.focus({ preventScroll: true }); }
}

/* ---------- price slider ---------- */
function rangeEls() { return [el.filters.querySelector('[data-r=min]'), el.filters.querySelector('[data-r=max]')]; }
function paintRange() {
  const [a, b] = rangeEls(); if (!a) return;
  const min = Number(a.min); const max = Number(a.max); const lo = Number(a.value); const hi = Number(b.value); const span = max - min || 1;
  const fill = el.filters.querySelector('.rng__fill');
  fill.style.left = `calc(6px + (100% - 12px) * ${(lo - min) / span})`;
  fill.style.right = `calc(6px + (100% - 12px) * ${1 - (hi - min) / span})`;
  el.filters.querySelector('[data-lo]').textContent = money0(lo); el.filters.querySelector('[data-hi]').textContent = money0(hi);
}
function previewRange() {
  const [a, b] = rangeEls(); let lo = Number(a.value); let hi = Number(b.value);
  if (lo > hi) { if (document.activeElement === a) { lo = hi; a.value = lo; } else { hi = lo; b.value = hi; } }
  paintRange();
}
function commitRange() {
  const [a, b] = rangeEls(); const min = Number(a.min); const max = Number(a.max);
  S.min = Number(a.value) > min ? String(a.value) : ''; S.max = Number(b.value) < max ? String(b.value) : '';
}

/* ---------- events ---------- */
const toggle = (set, v, on) => (on ? set.add(v) : set.delete(v));
const reload = () => { S.page = 1; load(); };
el.filters.addEventListener('input', (e) => { if (e.target.matches('[data-r]')) previewRange(); });
el.filters.addEventListener('change', (e) => {
  const n = e.target;
  if (n.matches('[data-f=category]')) toggle(S.category, n.value, n.checked);
  else if (n.matches('[data-f=brand]')) toggle(S.brand, n.value, n.checked);
  else if (n.matches('[data-f=instock]')) S.instock = n.checked;
  else if (n.matches('[data-r]')) commitRange();
  else return;
  reload();
});
el.filters.addEventListener('click', (e) => {
  if (e.target.closest('[data-toggle]')) { fltOpen = !fltOpen; el.filters.classList.toggle('is-open', fltOpen); e.target.closest('[data-toggle]').setAttribute('aria-expanded', String(fltOpen)); return; }
  const m = e.target.closest('[data-mem]');
  if (m) { toggle(S.memory, m.dataset.mem, !S.memory.has(m.dataset.mem)); reload(); return; }
  const c = e.target.closest('[data-chip]');
  if (c) {
    const k = c.dataset.chip;
    if (k === 'price') { S.min = ''; S.max = ''; } else if (k === 'instock') S.instock = false; else S[k].delete(c.dataset.v);
    reload(); return;
  }
  if (e.target.closest('[data-clear]')) { S.category.clear(); S.brand.clear(); S.memory.clear(); S.min = ''; S.max = ''; S.instock = false; reload(); }
});
el.sort.addEventListener('change', (e) => { S.sort = e.target.value; reload(); });
el.pager.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-page]'); if (!b) return;
  S.page = Number(b.dataset.page); await load();
  document.querySelector('.rs__cols').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
});

load();
