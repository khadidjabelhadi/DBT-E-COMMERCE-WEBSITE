// Admin helpers: authenticated API calls, sidebar/top bar, formatting.
import { api, html, raw, esc, money, bindLogo } from '/js/common.js';
export { html, raw, esc, money };

export async function aapi(url, opts) {
  try { return await api(url, opts); } catch (e) { if (e.status === 401) location.href = '/admin/login'; throw e; }
}
export const fmtDate = (iso, long = false) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: long ? 'long' : 'short', year: 'numeric' });
export const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const CATEGORIES = [['laptops', 'Laptops'], ['desktops', 'Desktops'], ['monitors', 'Monitors'], ['mice-keyboards', 'Mice & keyboards'], ['accessories', 'Accessories']];
export const catName = (slug) => (CATEGORIES.find(([s]) => s === slug) || [0, slug])[1];

/** Draws the sidebar and top bar. `active` = 'orders' | 'products'; `crumb` = text after "Workspace". */
export async function initAdmin(active, crumb) {
  try { await api('/api/admin/me'); } catch { location.href = '/admin/login'; return false; }
  document.getElementById('adm-side').innerHTML = String(html`
  <div class="adm-brand">
    <span class="adm-brand__mark"><img src="/images/logo.png" alt="" width="36" height="36"></span>
    <span class="adm-brand__name">Djawed</span><span class="adm-brand__sub">BUSINESS TECHNOLOGY</span>
    <span class="adm-brand__label">STORE ADMINISTRATION</span>
  </div>
  <nav class="adm-nav" aria-label="Admin">
    <a href="/admin/orders" ${active === 'orders' ? raw('aria-current="page"') : ''}>Orders</a>
    <a href="/admin/products" ${active === 'products' ? raw('aria-current="page"') : ''}>Products</a>
  </nav>
  <div class="adm-foot"><hr>
    <a href="/" target="_blank" rel="noopener">View storefront  ↗</a>
    <button type="button" id="adm-logout">Log out  →</button>
  </div>`);
  document.getElementById('adm-top').innerHTML = String(html`<p class="adm-crumb">Workspace  /  ${crumb}</p><span class="adm-role">●   Store admin</span>`);
  bindLogo();
  document.getElementById('adm-logout').addEventListener('click', async () => {
    try { await api('/api/admin/logout', { method: 'POST', body: {} }); } catch { /* ignore */ }
    location.href = '/';
  });
  return true;
}
