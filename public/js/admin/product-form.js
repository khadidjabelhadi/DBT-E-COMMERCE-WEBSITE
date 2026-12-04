import { initAdmin, aapi, html, CATEGORIES, catName } from '/js/admin/common.js';

const main = document.getElementById('adm-main');
const id = Number(new URLSearchParams(location.search).get('id')) || 0;
const editing = id > 0;
const S = { category: 'laptops', available: true, image: '', imageData: '', removeImage: false };

function build() {
  main.innerHTML = String(html`
  <a class="adm-back" href="/admin/products">←  Products</a>
  <h1 class="adm-title">${editing ? 'Edit product' : 'Add a product'}</h1>
  <p class="adm-sub">${editing ? 'Update details, stock and availability.' : 'Add a new item to your catalog. It appears on the storefront as soon as you save.'}</p>
  <form id="pf" novalidate>
    <div class="pf-grid">
      <section class="card pf-card pf-info"><h2>Product information</h2>
        <div class="fld"><label for="p-name">Product name</label><input class="in" id="p-name" name="name" maxlength="140" placeholder="e.g. USB-C travel hub" autocomplete="off"></div>
        <div class="pf-row">
          <div class="fld"><label for="p-sku">SKU</label><input class="in" id="p-sku" name="sku" maxlength="40" placeholder="DBT-ACC-001" autocomplete="off"><p class="pf-hint">${editing ? 'Must be unique.' : 'Leave empty to generate one.'}</p></div>
          <div class="fld"><label for="p-price">Price (USD)</label><input class="in" id="p-price" name="price" inputmode="decimal" placeholder="59.00" autocomplete="off"></div>
        </div>
        <div class="fld"><label for="p-desc">Description</label><textarea class="in" id="p-desc" name="description" placeholder="Describe the product in a sentence or two. Shown on hover and on the product page."></textarea></div>
        <div class="fld"><label for="p-specs">Key specifications</label><textarea class="in" id="p-specs" name="specs" rows="3" style="min-height:92px" placeholder="Processor: Intel Core i5&#10;Memory: 16GB RAM&#10;Storage: 512GB SSD"></textarea><p class="pf-hint">One per line as “Label: value”. They fill the specification table and the short line on product cards.</p></div>
        <div class="fld" style="max-width:320px"><label for="p-badge">Badge (optional)</label><input class="in" id="p-badge" name="badge" maxlength="24" placeholder="e.g. BESTSELLER" autocomplete="off"></div>
      </section>
      <section class="card pf-card pf-stock"><h2>Stock & availability</h2>
        <p class="lbl">Quantity in stock</p>
        <div class="pf-step"><button type="button" id="s-dec" aria-label="Decrease stock">−</button><input id="p-stock" name="stock" inputmode="numeric" value="0" aria-label="Quantity in stock" autocomplete="off"><button type="button" id="s-inc" aria-label="Increase stock">+</button></div>
        <p class="lbl">Availability</p>
        <p class="pf-avail" id="av-text">Available</p>
        <div class="pf-toggle"><button type="button" data-av="1">Available</button><button type="button" data-av="0">Unavailable</button></div>
        <hr><p class="pf-vis">Catalog visibility</p>
        <p>Unavailable products stay in your catalog but can’t be added to a cart.</p>
      </section>
      <section class="card pf-card pf-cat"><h2>Category</h2><p class="pf-cat__now" id="cat-now"></p>
        <div class="pf-pills">${CATEGORIES.map(([s, n]) => html`<button type="button" data-cat="${s}">${n}</button>`)}</div></section>
      <section class="card pf-prev"><div class="pf-prev__img" id="prev-img"></div>
        <div class="pf-prev__body"><div class="pf-prev__name" id="prev-name"></div>
          <p class="pf-prev__txt">${editing ? html`Catalog item<br>Changes apply when saved` : html`New catalog item<br>Ready to publish`}</p>
          <div class="pf-prev__btns"><button class="abtn" type="button" id="up-btn">Upload photo</button><button class="abtn rm" type="button" id="up-rm" hidden>Remove</button></div>
          <input type="file" id="p-file" accept="image/jpeg,image/png,image/webp" hidden></div></section>
    </div>
    <p class="pf-msg" id="pf-msg" role="alert" hidden></p>
    <div class="pf-actions"><a class="abtn abtn--white" href="/admin/products" style="--w:130px">Cancel</a><button class="abtn" type="submit" id="pf-save" style="--w:194px">${editing ? 'Save changes  →' : 'Add product  →'}</button></div>
  </form>`);
}

const $ = (sel) => main.querySelector(sel);
const form = () => $('#pf');

function paint() {
  main.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === S.category)));
  $('#cat-now').textContent = catName(S.category);
  main.querySelectorAll('[data-av]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.av === '1') === S.available)));
  const av = $('#av-text'); av.textContent = S.available ? 'Available' : 'Unavailable'; av.classList.toggle('is-off', !S.available);
  const f = form(); $('#prev-name').textContent = f.name.value.trim() || 'New product';
  const img = $('#prev-img'); const src = S.imageData || (S.removeImage ? '' : S.image);
  img.innerHTML = src ? `<img alt="">` : ''; if (src) img.firstChild.src = src;
  $('#up-btn').textContent = src ? 'Change photo' : 'Upload photo'; $('#up-rm').hidden = !src;
}

async function toDataUrl(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.86);
  } finally { URL.revokeObjectURL(url); }
}

function showErrors(errors) {
  main.querySelectorAll('.err').forEach((n) => n.remove());
  main.querySelectorAll('.is-err').forEach((n) => n.classList.remove('is-err'));
  const msg = $('#pf-msg'); msg.hidden = true;
  let first = null;
  for (const [k, text] of Object.entries(errors)) {
    const input = form().elements[k];
    if (input && input.closest('.fld')) {
      input.classList.add('is-err');
      const s = document.createElement('p'); s.className = 'err'; s.textContent = text; input.closest('.fld').appendChild(s);
      first = first || input;
    } else { msg.textContent = text; msg.hidden = false; }
  }
  if (first) first.focus();
}

function wire() {
  const f = form();
  f.name.addEventListener('input', paint);
  main.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]'); if (c) { S.category = c.dataset.cat; paint(); return; }
    const a = e.target.closest('[data-av]'); if (a) { S.available = a.dataset.av === '1'; paint(); return; }
    if (e.target.closest('#s-dec')) { f.stock.value = Math.max(0, (parseInt(f.stock.value, 10) || 0) - 1); return; }
    if (e.target.closest('#s-inc')) { f.stock.value = Math.min(999999, (parseInt(f.stock.value, 10) || 0) + 1); return; }
    if (e.target.closest('#up-btn')) { $('#p-file').click(); return; }
    if (e.target.closest('#up-rm')) { S.imageData = ''; S.removeImage = true; $('#p-file').value = ''; paint(); }
  });
  f.stock.addEventListener('input', () => { f.stock.value = f.stock.value.replace(/\D/g, '').slice(0, 6); });
  $('#p-file').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { S.imageData = await toDataUrl(file); S.removeImage = false; paint(); showErrors({}); }
    catch { showErrors({ image: 'That file could not be read as an image.' }); }
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); showErrors({});
    const btn = $('#pf-save'); btn.disabled = true;
    const body = { name: f.name.value, sku: f.sku.value, price: f.price.value, description: f.description.value, specs: f.specs.value, badge: f.badge.value,
      category: S.category, stock: f.stock.value === '' ? 0 : Number(f.stock.value), available: S.available };
    if (S.imageData) body.imageData = S.imageData; else if (S.removeImage) body.removeImage = true;
    try {
      await aapi(editing ? `/api/admin/products/${id}` : '/api/admin/products', { method: editing ? 'PUT' : 'POST', body });
      try { sessionStorage.setItem('adm_flash', editing ? 'Changes saved.' : 'Product added.'); } catch { /* ignore */ }
      location.href = '/admin/products';
    } catch (err) {
      btn.disabled = false;
      const errors = err.data && err.data.errors;
      if (errors) showErrors(errors); else showErrors({ form: 'Something went wrong. Please try again.' });
    }
  });
}

if (await initAdmin('products', editing ? 'Products  /  Edit product' : 'Products  /  Add product')) {
  let p = null;
  if (editing) { try { p = await aapi(`/api/admin/products/${id}`); } catch { main.innerHTML = String(html`<a class="adm-back" href="/admin/products">←  Products</a><h1 class="adm-title">Product not found</h1>`); } }
  if (!editing || p) {
    build(); wire();
    if (p) {
      const f = form();
      f.name.value = p.name; f.sku.value = p.sku; f.price.value = p.price.toFixed(2); f.description.value = p.description; f.specs.value = p.specsText;
      f.badge.value = p.badge; f.stock.value = p.stock; S.category = p.category; S.available = p.available; S.image = p.image;
    }
    paint();
  }
}
