import { mountLayout, api, html, money, cart, toast, t } from '/js/common.js';
mountLayout();

const root = document.getElementById('pd-root');
const id = Number(location.pathname.split('/').filter(Boolean).pop());

function notFound() {
  document.title = `${t('pd.nf.h')} – Djawed`;
  root.innerHTML = String(html`<div class="nf"><h1>${t('pd.nf.h')}</h1><p>${t('pd.nf.p')}</p><a class="btn" href="/products">${t('nf.btn')}</a></div>`);
}

async function main() {
  let p;
  try { p = await api(`/api/products/${id}`); } catch { return notFound(); }
  document.title = `${p.name} – Djawed`;
  const out = !p.inStock; const max = Math.max(1, Math.min(99, p.stock)); const cat = p.category;
  const first = (p.description || '').split(/\n/)[0].trim();
  root.innerHTML = String(html`
  <div class="pd__top"><a class="pd__back" id="pd-back" href="/products?category=${cat}">${t('pd.back')}</a>
    <p class="pd__crumb"><a href="/">${t('crumb.home')}</a>  /  <a href="/products?category=${cat}">${t(`cat.${cat}`)}</a>  /  ${p.name}</p></div>
  <div class="pd__grid">
    <div><div class="pd__img">${p.image ? html`<img src="${p.image}" alt="${p.name}" width="690" height="454">` : ''}</div><p class="pd__cap">${t('pd.cap')}</p></div>
    <div>
      <span class="pd__chip${out ? ' is-out' : ''}">●  ${t(out ? 'card.out' : 'card.in')}</span>
      <h1 class="pd__title">${p.name}</h1>
      <p class="pd__spec">${p.specLine}</p>
      <p class="pd__price">${money(p.price)}</p>
      <p class="pd__tag">${first && first.length <= 120 ? first : t('pd.tag')}</p>
      <div class="pd__rule"></div>
      <p class="pd__qlabel">${t('pd.qty')}</p>
      <div class="pd__buy">
        <div class="qty"><button type="button" id="q-dec" aria-label="${t('cart.dec')}" ${out ? 'disabled' : ''}>−</button><span id="q-val" aria-live="polite">1</span><button type="button" id="q-inc" aria-label="${t('cart.inc')}" ${out ? 'disabled' : ''}>+</button></div>
        <button class="btn pd__add" type="button" id="pd-add" ${out ? 'disabled' : ''}>${out ? t('pd.out') : t('pd.add')}</button>
      </div>
      <p class="pd__max" id="pd-max" hidden></p>
      <p class="pd__trust"><span>${t('pd.t1')}</span><span>${t('pd.t2')}</span></p>
      <div class="pd__bulk"><b>${t('pd.bulk.h')}</b><a href="/contact">${t('pd.bulk.l')}</a></div>
    </div>
  </div>
  <div class="pd__info">
    <div><h2>${t('pd.details')}</h2>${p.specs.length ? html`<h3>${t('pd.key')}</h3><dl class="specs">${p.specs.map((s) => html`<div><dt>${s.label}</dt><dd>${s.value}</dd></div>`)}</dl>` : ''}</div>
    <div class="fit"><h2>${t('pd.fit.h')}</h2><p>${p.description || t('pd.fit.p')}</p>
      <div class="fit__ask"><b>${t('pd.fit.q')}</b><a href="/contact">${t('pd.fit.l')}</a></div></div>
  </div>
  <div class="pd__help"><b>${t('pd.help.h')}</b><span>${t('pd.help.p')}</span><a href="/contact">${t('pd.help.l')}</a></div>`);

  // "Back to results" returns to the exact search the visitor came from
  document.getElementById('pd-back').addEventListener('click', (e) => {
    try { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) { e.preventDefault(); history.back(); } } catch { /* use the link */ }
  });
  if (out) return;
  let qty = 1; const val = document.getElementById('q-val'); const note = document.getElementById('pd-max');
  const paint = () => { val.textContent = qty; note.hidden = qty < max || p.stock > 99; note.textContent = t('pd.max', { n: p.stock }); };
  document.getElementById('q-dec').addEventListener('click', () => { qty = Math.max(1, qty - 1); paint(); });
  document.getElementById('q-inc').addEventListener('click', () => { qty = Math.min(max, qty + 1); paint(); });
  document.getElementById('pd-add').addEventListener('click', () => { cart.add(p.id, qty, max); toast(t('toast.added')); });
  paint();
}
main();
