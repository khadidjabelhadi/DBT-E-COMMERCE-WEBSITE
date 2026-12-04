import { initAdmin, aapi, html, money, fmtDate } from '/js/admin/common.js';

const main = document.getElementById('adm-main');
const STATUS = { received: 'Received', confirmed: 'Confirmed' };
const FUL = { processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered' };
let page = 1;

async function load() {
  const d = await aapi(`/api/admin/orders?page=${page}`);
  const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
  main.innerHTML = String(html`
  <h1 class="adm-title">Orders</h1>
  <p class="adm-sub">Track every order from request to delivery.</p>
  <div class="card ord-ctrl"><b>Recent orders</b><span>${today}</span></div>
  <div class="scroll"><div class="card ord-table">
    <div class="ord-grid ord-head"><span>Order</span><span>Customer</span><span>Order status</span><span>Fulfillment</span><span>Total</span><span></span></div>
    ${d.items.length ? d.items.map((o) => html`<div class="ord-grid ord-row">
      <div><a class="ord-code" href="/admin/order?id=${o.id}">#${o.code}</a><span class="ord-sub">${fmtDate(o.createdAt)}</span></div>
      <div><span class="ord-name">${o.name}</span><span class="ord-sub">${o.phone}</span></div>
      <div class="ord-status">●  ${STATUS[o.status] || o.status}</div>
      <div><span class="ord-pill is-${o.fulfillment}">${FUL[o.fulfillment] || o.fulfillment}</span></div>
      <div class="ord-total">${money(o.total)}</div>
      <div><a class="ord-view" href="/admin/order?id=${o.id}">View →</a></div></div>`)
      : html`<div class="adm-empty"><b>No orders yet</b>New order requests from your storefront will appear here.</div>`}
  </div></div>
  ${d.pages > 1 ? html`<div class="pager"><button type="button" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>←</button><span>${page} / ${d.pages}</span><button type="button" data-p="${page + 1}" ${page >= d.pages ? 'disabled' : ''}>→</button></div>` : ''}`);
}
main.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) { page = Number(b.dataset.p); load(); } });
if (await initAdmin('orders', 'Orders')) load();
