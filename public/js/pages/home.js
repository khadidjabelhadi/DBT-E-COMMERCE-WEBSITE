import { mountLayout, api, html, productCard, t } from '/js/common.js';
mountLayout();

/* ---- hero: photos slide automatically (drop images into public/images/hero) ---- */
const LABELS = ['hero.l1', 'hero.l2', 'hero.l3'];
async function initHero() {
  const photo = document.querySelector('.hero__photo');
  if (!photo) return;
  let images = [];
  try { images = (await api('/api/hero')).images; } catch { /* placeholders */ }
  const slides = (images.length ? images : [null, null, null]).map((src, i) => ({ src, tone: i % 3, label: t(LABELS[i % LABELS.length]) }));
  photo.innerHTML = String(html`${slides.map((s, i) => html`<div class="hero__slide${i === 0 ? ' is-active' : ''}" data-tone="${s.tone}"></div>`)}
    <div class="hero__label" aria-live="polite">${slides[0].label}</div>
    ${slides.length > 1 ? html`<div class="hero__dots">${slides.map((s, i) => html`<button type="button" data-i="${i}" aria-label="${i + 1} / ${slides.length}" aria-current="${String(i === 0)}"></button>`)}</div>` : ''}`);
  const els = [...photo.querySelectorAll('.hero__slide')];
  els.forEach((el, i) => { if (slides[i].src) el.style.backgroundImage = `url("${slides[i].src}")`; });
  if (slides.length < 2) return;
  const dots = [...photo.querySelectorAll('.hero__dots button')];
  const label = photo.querySelector('.hero__label');
  let cur = 0; let timer;
  const go = (n) => {
    cur = (n + slides.length) % slides.length;
    els.forEach((el, i) => el.classList.toggle('is-active', i === cur));
    dots.forEach((d, i) => d.setAttribute('aria-current', String(i === cur)));
    label.textContent = slides[cur].label;
  };
  const stop = () => clearInterval(timer);
  const play = () => { stop(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => go(cur + 1), 5500); };
  dots.forEach((d) => d.addEventListener('click', () => { go(Number(d.dataset.i)); play(); }));
  photo.addEventListener('mouseenter', stop); photo.addEventListener('mouseleave', play);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()));
  play();
}

/* ---- bestsellers ---- */
async function initBest() {
  const box = document.getElementById('best-grid');
  try { const { items } = await api('/api/bestsellers'); box.innerHTML = String(html`${items.map((p) => productCard(p, 'home'))}`); } catch { box.innerHTML = ''; }
}

/* ---- newsletter ---- */
function initNews() {
  const form = document.getElementById('news-form'); const msg = document.getElementById('news-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = form.email.value.trim();
    msg.className = 'news__msg';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { msg.textContent = t('news.err'); msg.classList.add('is-err'); return; }
    try { await api('/api/subscribe', { method: 'POST', body: { email, website: form.website.value } }); form.reset(); msg.textContent = t('news.ok'); msg.classList.add('is-ok'); }
    catch { msg.textContent = t('err.generic'); msg.classList.add('is-err'); }
  });
}

initHero(); initBest(); initNews();
