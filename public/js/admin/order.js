import { initAdmin, aapi, html, money, fmtDate, fmtTime } from '/js/admin/common.js';

const main = document.getElementById('adm-main');
const id = Number(new URLSearchParams(location.search).get('id'));
const FUL = { processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered' };
const MSG = {
  processing: 'Order received. Prepare items for dispatch.',
  shipped: 'Order shipped. Mark it delivered once the customer has received it.',
  delivered: 'Order delivered. No further action needed.',
};
let o = null;

function render() {
  const next = { processing: ['ship', 'Mark as shipped  →'], shipped: ['deliver', 'Mark as delivered  →'] }[o.fulfillment];
  main.innerHTML = String(html`
  <a class="adm-back" href="/admin/orders">←  All orders</a>
  <div class="od-top"><div><h1 class="adm-title">Order #${o.code}</h1>
    <p class="od-meta">Placed ${fmtDate(o.createdAt, true)} at ${fmtTime(o.createdAt)}  ·  ${o.itemCount} ${o.itemCount === 1 ? 'item' : 'items'}</p></div>
    <span class="od-pill is-${o.fulfillment}">${FUL[o.fulfillment]}</span></div>
  <div class="od-grid">
    <div class="od-col">
      <section class="card od-items"><h2>Ordered items</h2>
        ${o.items.map((i) => html`<div class="od-item"><div class="od-item__img">${i.image ? html`<img src="${i.image}" alt="">` : ''}</div>
          <div><div class="od-item__name">${i.name}</div><div class="od-item__meta">${i.sku}  ·  Qty ${i.qty}</div></div>
          <div class="od-item__price">${money(i.unitPrice * i.qty)}</div></div>`)}</section>
      <section class="card od-cust"><h2>Customer & delivery</h2>
        <div class="od-cust__grid"><div><div class="od-cust__name">${o.name}</div>
          <div class="od-cust__lines">${o.email ? html`${o.email}<br>` : ''}${o.phone}</div></div>
          <div><div class="od-cust__label">Shipping address</div><div class="od-cust__addr">${o.name}\n${o.address}</div></div></div>
        <p class="od-cust__method">Delivery method: Standard delivery</p></section>
    </div>
    <div class="od-col">
      <section class="card od-sum"><h2>Order summary</h2>
        <div class="od-sum__rows"><div class="od-sum__row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
          <div class="od-sum__row"><span>Shipping</span><span>${o.shipping ? money(o.shipping) : 'To confirm'}</span></div>
          <div class="od-sum__row"><span>Discount</span><span>${o.discount ? `−${money(o.discount)}` : '—'}</span></div></div>
        <hr><div class="od-sum__total"><b>Order value</b><b>${money(o.total)}</b></div></section>
      <section class="card od-ful"><h2>Fulfillment</h2>
        <p class="od-ful__state is-${o.fulfillment}">${FUL[o.fulfillment]}</p>
        <p class="od-ful__msg">${MSG[o.fulfillment]}</p>
        <p class="od-ful__lines">Order status: ${o.status === 'confirmed' ? 'Confirmed' : 'Received'}<br>Carrier: Standard courier</p>
        ${o.status === 'received' ? html`<button class="abtn abtn--soft abtn--wide" type="button" data-act="confirm">Confirm order</button>` : ''}
        ${next ? html`<button class="abtn abtn--wide" type="button" data-act="${next[0]}">${next[1]}</button>` : ''}
      </section>
    </div>
  </div>`);
}

main.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  b.disabled = true;
  try { o = await aapi(`/api/admin/orders/${id}`, { method: 'PATCH', body: { action: b.dataset.act } }); render(); }
  catch { b.disabled = false; alert('Could not update this order. Please refresh the page and try again.'); }
});

if (await initAdmin('orders', 'Orders  /  Order details')) {
  try { o = await aapi(`/api/admin/orders/${id}`); render(); }
  catch { main.innerHTML = String(html`<a class="adm-back" href="/admin/orders">←  All orders</a><h1 class="adm-title" style="margin-top:22px">Order not found</h1><p class="adm-sub">This order doesn’t exist.</p>`); }
}
