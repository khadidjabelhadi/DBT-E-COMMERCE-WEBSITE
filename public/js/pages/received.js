import { mountLayout, html, money, t } from '/js/common.js';
mountLayout();

let o = null;
try { o = JSON.parse(sessionStorage.getItem('djawed_last_order') || 'null'); } catch { /* ignore */ }
if (!o) location.replace('/');
else {
  document.getElementById('rec-root').innerHTML = String(html`
  <p class="crumb"><a href="/">${t('crumb.home')}</a>  /  ${t('rec.crumb')}</p>
  <div class="rec__hero"><p class="rec__eye">${t('rec.eye')}</p><h1>${t('rec.h')}</h1><p class="rec__lead">${t('rec.lead')}</p></div>
  <div class="rec__cols">
    <div class="rec__card">
      <h2>${t('rec.card.h')}</h2>
      <p class="rec__ref">${t('rec.ref', { code: `#${o.code}` })}</p>
      <div class="rec__n"><b>${o.count}</b><span>${t('rec.items')}</span></div>
      <div><p class="rec__l">${t('rec.total')}</p><p class="rec__amt">${money(o.total)}</p></div>
      <p class="rec__b">${t('rec.nopay')}</p>
      <p class="rec__s">${t('rec.deliv')}</p>
    </div>
    <div class="rec__next"><h2>${t('rec.next')}</h2>
      <div class="step"><b>${t('rec.s1t')}</b><span>${t('rec.s1p')}</span></div>
      <div class="step"><b>${t('rec.s2t')}</b><span>${t('rec.s2p')}</span></div>
      <div class="step"><b>${t('rec.s3t')}</b><span>${t('rec.s3p')}</span></div>
    </div>
  </div>
  <div class="rec__btns"><a class="btn" style="--w:230px" href="/products">${t('rec.continue')}</a><a class="btn btn--soft" style="--w:210px" href="/contact">${t('rec.contact')}</a></div>
  <p class="rec__foot">${t('rec.foot')}</p>`);
}
