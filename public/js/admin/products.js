import { initAdmin, aapi, html, raw, money, CATEGORIES, catName } from '/js/admin/common.js';

const main = document.getElementById('adm-main');
let cat = ''; let data = null; let target = null;

const flash = (() => { try { const f = sessionStorage.getItem('adm_flash'); sessionStorage.removeItem('adm_flash'); return f; } catch { return null; } })();

async function load() {
  data = await aapi(`/api/admin/products${cat ? `?category=${cat}` : ''}`);
  render();
}

function render() {
  main.innerHTML = String(html`
  <div class="adm-head"><div><h1 class="adm-title">Products</h1><p class="adm-sub">Manage products, stock and availability in one place.</p></div>
    <a class="abtn pr-add" href="/admin/product">+ Add product</a></div>
  <div class="card pr-filters">
    <button class="abtn" type="button" data-cat="" aria-pressed="${String(cat === '')}" style="--w:142px">All categories</button>
    ${CATEGORIES.map(([s, n]) => html`<button class="abtn" type="button" data-cat="${s}" aria-pressed="${String(cat === s)}" style="--w:${s === 'mice-keyboards' ? 170 : 112}px">${n}</button>`)}
    <span class="pr-filters__now">${cat ? catName(cat) : 'All categories'}</span></div>
  ${flash ? html`<p class="pr-note" role="status">${flash}</p>` : ''}
  <div class="scroll"><div class="pr-table">
    <div class="pr-grid pr-head"><span>Product</span><span>Category</span><span>Price</span><span>Stock</span><span>Availability</span><span>Actions</span></div>
    <div class="pr-rows">${data.items.length ? data.items.map((p) => html`<div class="pr-grid pr-row">
      <div class="pr-prod"><div class="pr-prod__img">${p.image ? html`<img src="${p.image}" alt="">` : ''}</div>
        <div style="min-width:0"><div class="pr-prod__name">${p.name}</div><div class="pr-prod__sku">${p.sku}</div></div></div>
      <div class="pr-cat">${catName(p.category)}</div>
      <div class="pr-price">${money(p.price)}</div>
      <div class="pr-stock">${p.stock}</div>
      <div class="pr-avail${p.available ? '' : ' is-off'}">${p.available ? 'Available' : 'Unavailable'}</div>
      <div class="pr-actions"><a class="abtn" href="/admin/product?id=${p.id}">Edit</a><button class="abtn" type="button" data-del="${p.id}">Delete</button></div></div>`)
      : html`<div class="adm-empty"><b>No products here yet</b>Use “Add product” to put your first item in the catalog.</div>`}</div>
  </div></div>
  <div class="modal" id="del-modal" role="dialog" aria-modal="true" aria-labelledby="del-title">
    <div class="modal__box"><h2 id="del-title">Delete this product?</h2><p class="modal__name" id="del-name"></p>
      <p class="modal__txt">This removes the product from your storefront and admin catalog.<br>Existing orders will keep their original details.</p>
      <p class="modal__warn">This action cannot be undone.</p>
      <div class="modal__btns"><button class="abtn abtn--soft" type="button" id="del-cancel">Cancel</button><button class="abtn abtn--danger" type="button" id="del-ok">Delete product</button></div></div></div>`);
}

const modal = () => document.getElementById('del-modal');
const close = () => { modal().classList.remove('is-open'); target = null; };

main.addEventListener('click', async (e) => {
  const c = e.target.closest('[data-cat]');
  if (c) { cat = c.dataset.cat; load(); return; }
  const d = e.target.closest('[data-del]');
  if (d) {
    target = data.items.find((p) => p.id === Number(d.dataset.del));
    document.getElementById('del-name').textContent = target.name; modal().classList.add('is-open');
    document.getElementById('del-cancel').focus(); return;
  }
  if (e.target.id === 'del-cancel' || e.target === modal()) { close(); return; }
  if (e.target.id === 'del-ok' && target) {
    e.target.disabled = true;
    try { await aapi(`/api/admin/products/${target.id}`, { method: 'DELETE' }); close(); await load(); }
    catch { e.target.disabled = false; alert('Could not delete this product. Please try again.'); }
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal() && modal().classList.contains('is-open')) close(); });

if (await initAdmin('products', 'Products')) load();
