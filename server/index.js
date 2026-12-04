'use strict';
const path = require('node:path');
const fs = require('node:fs');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch { /* .env is optional: hosts can provide real environment variables */ }

const express = require('express');
const { db, tx, UPLOAD_DIR } = require('./db');
const L = require('./lib');
const mailer = require('./mailer');

const PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_USER = String(process.env.ADMIN_USERNAME || '');
const ADMIN_PASS = String(process.env.ADMIN_PASSWORD || '');
if (!ADMIN_USER || !ADMIN_PASS || ADMIN_PASS === 'change-this-password') {
  console.error('\n  Please set ADMIN_USERNAME and ADMIN_PASSWORD in your .env file (copy .env.example to .env), then start again.\n');
  process.exit(1);
}

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const VIEWS_DIR = path.join(__dirname, '..', 'views', 'admin');
const usd = (cents) => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const httpError = (status, error, extra) => Object.assign(new Error(error), { status, error, ...extra });

const app = express();
app.disable('x-powered-by');
if (PROD || process.env.TRUST_PROXY) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; " +
      "frame-src https://www.google.com https://maps.google.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
  });
  next();
});
app.use(express.json({ limit: '8mb' }));
// Only JSON bodies are accepted by the API (this also blocks cross-site form posts).
app.use('/api', (req, res, next) => (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json') ? res.status(415).json({ error: 'json_only' }) : next()));

/* ================= auth ================= */
const isAdmin = (req) => !!L.readSession(L.parseCookies(req.headers.cookie).djawed_admin, ADMIN_USER, ADMIN_PASS);
const requireAdminApi = (req, res, next) => (isAdmin(req) ? next() : res.status(401).json({ error: 'unauthorized' }));
const requireAdminPage = (req, res, next) => (isAdmin(req) ? next() : res.redirect('/admin/login'));
const loginLimit = L.limiter(15 * 60_000, 8);

app.post('/api/admin/login', async (req, res) => {
  if (!loginLimit.take(req.ip)) return res.status(429).json({ error: 'too_many', message: 'Too many attempts. Please try again in a few minutes.' });
  const { username = '', password = '', remember = false } = req.body || {};
  const userOk = L.safeEqual(username, ADMIN_USER);
  const passOk = L.safeEqual(password, ADMIN_PASS);
  if (!(userOk && passOk)) {
    await new Promise((r) => setTimeout(r, 600));
    return res.status(401).json({ error: 'invalid', message: 'Incorrect username or password.' });
  }
  loginLimit.clear(req.ip);
  const ttl = remember ? 30 * 864e5 : 12 * 36e5;
  res.cookie('djawed_admin', L.signSession(ADMIN_USER, ADMIN_PASS, ttl), { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', ...(remember ? { maxAge: ttl } : {}) });
  res.json({ ok: true, redirect: '/admin/orders' });
});
app.post('/api/admin/logout', (req, res) => { res.clearCookie('djawed_admin', { path: '/' }); res.json({ ok: true }); });
app.get('/api/admin/me', requireAdminApi, (req, res) => res.json({ username: ADMIN_USER }));

/* ================= public API ================= */
app.get('/api/config', (req, res) => {
  const q = process.env.MAP_QUERY || '';
  let mapUrl = process.env.MAP_EMBED_URL || '';
  if (!/^https:\/\/www\.google\.com\/maps/.test(mapUrl)) mapUrl = '';
  if (!mapUrl && q) mapUrl = `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed`;
  res.json({
    address: String(process.env.BUSINESS_ADDRESS || '[Street address]|[City, postal code, country]').split('|').map((s) => s.trim()).filter(Boolean),
    phone: process.env.BUSINESS_PHONE || '[Business phone number]',
    email: process.env.BUSINESS_EMAIL || '[Business email address]',
    mapUrl,
  });
});

app.get('/api/hero', (req, res) => {
  let files = [];
  try { files = fs.readdirSync(path.join(PUBLIC_DIR, 'images', 'hero')).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).sort(); } catch { /* no folder yet */ }
  res.json({ images: files.map((f) => `/images/hero/${encodeURIComponent(f)}`) });
});

app.get('/api/products', (req, res) => {
  if (req.query.ids) {
    const ids = new Set(String(req.query.ids).split(',').map(Number).filter(Number.isInteger).slice(0, 100));
    return res.json({ items: L.allProducts().filter((p) => ids.has(p.id)) });
  }
  res.json(L.listProducts(req.query));
});
app.get('/api/products/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(req.params.id));
  return r ? res.json(L.mapProduct(r)) : res.status(404).json({ error: 'not_found' });
});
app.get('/api/bestsellers', (req, res) => res.json({ items: L.bestsellers(4) }));

const orderLimit = L.limiter(60 * 60_000, 15);
app.post('/api/orders', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, code: 'DBT-0000', count: 0, total: 0 }); // honeypot field: bots fill it in
  if (!orderLimit.take(req.ip)) return res.status(429).json({ error: 'too_many' });
  const errors = {};
  const name = L.str(b.name, 2, 100); if (!name) errors.name = true;
  const phone = L.str(b.phone, 6, 30); if (!phone || !L.isPhone(phone)) errors.phone = true;
  const address = L.str(b.address, 5, 300); if (!address) errors.address = true;
  const email = String(b.email || '').trim(); if (email && !L.isEmail(email)) errors.email = true;
  const lines = Array.isArray(b.items) ? b.items.slice(0, 50) : [];
  if (!lines.length) errors.items = true;
  if (Object.keys(errors).length) return res.status(400).json({ error: 'validation', errors });

  try {
    const order = tx(() => {
      const merged = new Map();
      for (const l of lines) {
        const id = Number(l.id); const qty = Number(l.qty);
        if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 99) throw httpError(400, 'invalid_items');
        merged.set(id, (merged.get(id) || 0) + qty);
      }
      const rows = []; let subtotal = 0;
      for (const [id, qty] of merged) {
        const p = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        if (!p || !p.available || p.stock <= 0) throw httpError(409, 'unavailable', { productName: p ? p.name : '' });
        if (qty > p.stock) throw httpError(409, 'stock', { productName: p.name, stock: p.stock });
        rows.push({ p, qty }); subtotal += p.price_cents * qty;
      }
      const r = db.prepare('INSERT INTO orders (customer_name,email,phone,address,subtotal_cents,total_cents,lang) VALUES (?,?,?,?,?,?,?)')
        .run(name, email, phone, address, subtotal, subtotal, b.lang === 'fr' ? 'fr' : 'en');
      const id = Number(r.lastInsertRowid); const code = `DBT-${1000 + id}`;
      db.prepare('UPDATE orders SET code = ? WHERE id = ?').run(code, id);
      const ins = db.prepare('INSERT INTO order_items (order_id,product_id,sku,name,specs,image,unit_cents,qty) VALUES (?,?,?,?,?,?,?,?)');
      for (const { p, qty } of rows) ins.run(id, p.id, p.sku, p.name, p.specs, p.image, p.price_cents, qty);
      return { code, subtotal, rows, count: rows.reduce((n, x) => n + x.qty, 0) };
    });
    mailer.notify({
      subject: `New order request #${order.code} – ${usd(order.subtotal)}`, replyTo: email || undefined,
      text: [`Order #${order.code}`, '', `Customer: ${name}`, `Phone: ${phone}`, `Email: ${email || '—'}`, `Address: ${address}`, '', 'Items:',
        ...order.rows.map(({ p, qty }) => `  ${qty} × ${p.name} (${p.sku}) — ${usd(p.price_cents * qty)}`), '', `Total: ${usd(order.subtotal)}`].join('\n'),
    });
    res.status(201).json({ ok: true, code: order.code, count: order.count, total: order.subtotal / 100 });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.error, productName: e.productName, stock: e.stock });
    throw e;
  }
});

const contactLimit = L.limiter(60 * 60_000, 8);
app.post('/api/contact', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true });
  if (!contactLimit.take(req.ip)) return res.status(429).json({ error: 'too_many' });
  const errors = {};
  const name = L.str(b.name, 2, 100); if (!name) errors.name = true;
  const email = String(b.email || '').trim(); if (!L.isEmail(email)) errors.email = true;
  const phone = L.str(b.phone, 6, 30); if (!phone || !L.isPhone(phone)) errors.phone = true;
  const message = L.str(b.message, 5, 4000); if (!message) errors.message = true;
  if (Object.keys(errors).length) return res.status(400).json({ error: 'validation', errors });
  db.prepare('INSERT INTO messages (name,email,phone,message) VALUES (?,?,?,?)').run(name, email, phone, message);
  mailer.notify({ subject: `New message from ${name}`, replyTo: email, text: `From: ${name}\nEmail: ${email}\nPhone: ${phone}\n\n${message}` });
  res.status(201).json({ ok: true });
});

app.post('/api/subscribe', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true });
  if (!contactLimit.take(req.ip)) return res.status(429).json({ error: 'too_many' });
  const email = String(b.email || '').trim();
  if (!L.isEmail(email)) return res.status(400).json({ error: 'validation', errors: { email: true } });
  const r = db.prepare('INSERT OR IGNORE INTO subscribers (email) VALUES (?)').run(email.toLowerCase());
  if (r.changes) mailer.notify({ subject: 'New newsletter subscriber', text: `${email} subscribed to the newsletter.` });
  res.status(201).json({ ok: true });
});

/* ================= admin API ================= */
const orderView = (o) => ({
  id: o.id, code: o.code, createdAt: o.created_at, name: o.customer_name, email: o.email, phone: o.phone, address: o.address,
  status: o.status, fulfillment: o.fulfillment, subtotal: o.subtotal_cents / 100, shipping: o.shipping_cents / 100,
  discount: o.discount_cents / 100, total: o.total_cents / 100,
});
const orderDetail = (id) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!o) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(id).map((i) => ({
    id: i.id, productId: i.product_id, sku: i.sku, name: i.name, image: i.image, qty: i.qty, unitPrice: i.unit_cents / 100, specs: i.specs,
  }));
  return { ...orderView(o), items, itemCount: items.reduce((n, i) => n + i.qty, 0) };
};

app.get('/api/admin/orders', requireAdminApi, (req, res) => {
  const size = 20; const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const total = db.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
  const rows = db.prepare('SELECT o.*, (SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id = o.id) AS item_count FROM orders o ORDER BY o.id DESC LIMIT ? OFFSET ?').all(size, (page - 1) * size);
  res.json({ items: rows.map((r) => ({ ...orderView(r), itemCount: r.item_count })), total, page, pages: Math.max(1, Math.ceil(total / size)) });
});
app.get('/api/admin/orders/:id', requireAdminApi, (req, res) => {
  const o = orderDetail(Number(req.params.id));
  return o ? res.json(o) : res.status(404).json({ error: 'not_found' });
});
app.patch('/api/admin/orders/:id', requireAdminApi, (req, res) => {
  const id = Number(req.params.id);
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!o) return res.status(404).json({ error: 'not_found' });
  const act = (req.body || {}).action;
  if (act === 'confirm' && o.status === 'received') db.prepare("UPDATE orders SET status = 'confirmed' WHERE id = ?").run(id);
  else if (act === 'ship' && o.fulfillment === 'processing') db.prepare("UPDATE orders SET fulfillment = 'shipped', status = 'confirmed' WHERE id = ?").run(id);
  else if (act === 'deliver' && o.fulfillment === 'shipped') db.prepare("UPDATE orders SET fulfillment = 'delivered' WHERE id = ?").run(id);
  else return res.status(400).json({ error: 'invalid_transition' });
  res.json(orderDetail(id));
});

app.get('/api/admin/products', requireAdminApi, (req, res) => {
  const all = L.allProducts();
  const counts = Object.fromEntries(L.CATEGORIES.map((c) => [c.slug, all.filter((p) => p.category === c.slug).length]));
  res.json({ items: all.filter((p) => !req.query.category || p.category === req.query.category).sort((a, b) => b.id - a.id), counts, total: all.length });
});
app.get('/api/admin/products/:id', requireAdminApi, (req, res) => {
  const r = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(req.params.id));
  return r ? res.json(L.mapProduct(r)) : res.status(404).json({ error: 'not_found' });
});
app.post('/api/admin/products', requireAdminApi, (req, res) => {
  const b = req.body || {};
  const { errors, value } = L.cleanProduct(b);
  if (errors) return res.status(400).json({ error: 'validation', errors });
  let image = '';
  try { if (b.imageData) image = L.saveImage(b.imageData); } catch (e) { return res.status(400).json({ error: 'validation', errors: { image: e.message } }); }
  const sku = value.sku || L.nextSku(value.category);
  const r = db.prepare('INSERT INTO products (sku,name,description,specs,price_cents,category,badge,stock,available,image) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(sku, value.name, value.description, value.specs, value.price_cents, value.category, value.badge, value.stock, value.available, image);
  res.status(201).json(L.mapProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(Number(r.lastInsertRowid))));
});
app.put('/api/admin/products/:id', requireAdminApi, (req, res) => {
  const id = Number(req.params.id); const b = req.body || {};
  const cur = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!cur) return res.status(404).json({ error: 'not_found' });
  const { errors, value } = L.cleanProduct(b, id);
  if (errors) return res.status(400).json({ error: 'validation', errors });
  let image = cur.image;
  try {
    if (b.imageData) { image = L.saveImage(b.imageData); L.deleteImage(cur.image); }
    else if (b.removeImage) { L.deleteImage(cur.image); image = ''; }
  } catch (e) { return res.status(400).json({ error: 'validation', errors: { image: e.message } }); }
  db.prepare('UPDATE products SET sku=?, name=?, description=?, specs=?, price_cents=?, category=?, badge=?, stock=?, available=?, image=? WHERE id=?')
    .run(value.sku || cur.sku, value.name, value.description, value.specs, value.price_cents, value.category, value.badge, value.stock, value.available, image, id);
  res.json(L.mapProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(id)));
});
app.delete('/api/admin/products/:id', requireAdminApi, (req, res) => {
  const id = Number(req.params.id);
  const cur = db.prepare('SELECT image FROM products WHERE id = ?').get(id);
  if (!cur) return res.status(404).json({ error: 'not_found' });
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  L.deleteImage(cur.image);
  res.json({ ok: true });
});

/* ================= pages ================= */
app.get('/healthz', (req, res) => res.type('text').send('ok'));
app.get('/product/:id', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'product.html')));
app.get('/images/logo.png', (req, res, next) => (fs.existsSync(path.join(PUBLIC_DIR, 'images', 'logo.png')) ? next() : res.status(204).end()));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', index: false }));
app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: PROD ? '1h' : 0 }));

const view = (name) => (req, res) => { res.set('Cache-Control', 'no-store'); res.sendFile(path.join(VIEWS_DIR, `${name}.html`)); };
app.get('/admin', (req, res) => res.redirect(isAdmin(req) ? '/admin/orders' : '/admin/login'));
app.get('/admin/login', (req, res) => (isAdmin(req) ? res.redirect('/admin/orders') : view('login')(req, res)));
for (const n of ['orders', 'order', 'products', 'product']) app.get(`/admin/${n}`, requireAdminPage, view(n));

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));
app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html')));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  if (req.path.startsWith('/api')) return res.status(status).json({ error: status >= 500 ? 'server_error' : (err.type === 'entity.too.large' ? 'too_large' : 'bad_request') });
  res.status(status).type('text').send('Something went wrong.');
});

app.listen(PORT, () => {
  console.log(`\n  Djawed store is running → http://localhost:${PORT}`);
  console.log(`  Admin sign-in            → http://localhost:${PORT}/admin/login`);
  console.log(`  E-mail notifications     → ${mailer.enabled() ? 'on' : 'off (optional: set SMTP_* and MAIL_TO in .env)'}\n`);
});
