'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, DATA_DIR, UPLOAD_DIR } = require('./db');

const CATEGORIES = [
  { slug: 'laptops', name: 'Laptops', prefix: 'LAP' },
  { slug: 'desktops', name: 'Desktops', prefix: 'DES' },
  { slug: 'monitors', name: 'Monitors', prefix: 'MON' },
  { slug: 'mice-keyboards', name: 'Mice & keyboards', prefix: 'MOU' },
  { slug: 'accessories', name: 'Accessories', prefix: 'ACC' },
];
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));

const KNOWN_BRANDS = ['Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'Apple', 'Logitech', 'Microsoft', 'Samsung', 'LG', 'Razer', 'Anker',
  'Epson', 'Canon', 'Brother', 'Cisco', 'TP-Link', 'Kingston', 'SanDisk', 'Seagate', 'Sony', 'JBL', 'Jabra', 'Poly', 'Corsair',
  'HyperX', 'MSI', 'Gigabyte', 'Philips', 'BenQ', 'ViewSonic', 'AOC', 'Huawei', 'Xiaomi', 'Western Digital', 'WD'];

/* ---------- product mapping ---------- */
function parseSpecs(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(':');
    return i > 0 ? { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { label: '', value: l };
  });
}
function brandOf(name) {
  const n = String(name).toLowerCase();
  const hit = KNOWN_BRANDS.find((b) => n === b.toLowerCase() || n.startsWith(b.toLowerCase() + ' '));
  return hit || '';
}
function memoryOf(specs) {
  const row = specs.find((s) => /memory|ram/i.test(s.label));
  const m = row && /(\d+)\s*gb/i.exec(row.value);
  return m ? `${m[1]}GB` : '';
}
function mapProduct(r) {
  const specs = parseSpecs(r.specs);
  return {
    id: r.id, sku: r.sku, name: r.name, description: r.description, specsText: r.specs, specs,
    specLine: specs.map((s) => s.value).join(' · '),
    price: r.price_cents / 100, category: r.category, badge: r.badge,
    stock: r.stock, available: !!r.available, inStock: !!r.available && r.stock > 0,
    image: r.image, brand: brandOf(r.name), memory: memoryOf(specs), createdAt: r.created_at,
  };
}
function allProducts() {
  const sold = new Map(db.prepare('SELECT product_id AS id, SUM(qty) AS n FROM order_items WHERE product_id IS NOT NULL GROUP BY product_id').all().map((r) => [r.id, r.n]));
  return db.prepare('SELECT * FROM products ORDER BY id').all().map((r) => ({ ...mapProduct(r), sold: sold.get(r.id) || 0, featured: r.featured }));
}
const rank = (p) => (p.inStock ? 0 : 1);
function bestsellers(n = 4) {
  return allProducts().filter((p) => p.inStock)
    .sort((a, b) => b.sold - a.sold || b.featured - a.featured || b.id - a.id).slice(0, n);
}

function listProducts(query) {
  const tokens = String(query.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const set = (v) => new Set(String(v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  const f = { cat: set(query.category), brand: set(query.brand), mem: set(query.memory), instock: query.instock === '1' || query.instock === 'true' };
  const hay = (p) => `${p.name} ${p.sku} ${p.description} ${p.specsText} ${CAT[p.category]?.name || ''} ${p.brand}`.toLowerCase();
  const base = allProducts().filter((p) => tokens.every((t) => hay(p).includes(t)));
  const lo = query.min !== undefined && query.min !== '' ? Number(query.min) : -Infinity;
  const hi = query.max !== undefined && query.max !== '' ? Number(query.max) : Infinity;
  const pass = (p, skip) =>
    (skip === 'cat' || !f.cat.size || f.cat.has(p.category)) &&
    (skip === 'brand' || !f.brand.size || f.brand.has(p.brand.toLowerCase())) &&
    (skip === 'mem' || !f.mem.size || f.mem.has(p.memory.toLowerCase())) &&
    (skip === 'price' || (p.price >= lo && p.price <= hi)) &&
    (!f.instock || p.inStock);

  const count = (arr, key) => { const m = new Map(); arr.forEach((p) => { const k = key(p); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const catCounts = count(base.filter((p) => pass(p, 'cat')), (p) => p.category);
  const brandCounts = count(base.filter((p) => pass(p, 'brand')), (p) => p.brand);
  const memCounts = count(base.filter((p) => pass(p, 'mem')), (p) => p.memory);
  const priced = base.filter((p) => pass(p, 'price'));
  const facets = {
    categories: CATEGORIES.map((c) => ({ slug: c.slug, name: c.name, count: catCounts.get(c.slug) || 0 })),
    brands: [...brandCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    memory: [...memCounts].map(([name, count]) => ({ name, count })).sort((a, b) => parseInt(a.name) - parseInt(b.name)),
    price: priced.length ? { min: Math.floor(Math.min(...priced.map((p) => p.price)) / 50) * 50, max: Math.ceil(Math.max(...priced.map((p) => p.price)) / 50) * 50 } : { min: 0, max: 0 },
  };

  const sorters = {
    recommended: (a, b) => rank(a) - rank(b) || b.sold - a.sold || b.featured - a.featured || b.id - a.id,
    'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price,
    newest: (a, b) => b.id - a.id, name: (a, b) => a.name.localeCompare(b.name),
  };
  const items = base.filter((p) => pass(p)).sort(sorters[query.sort] || sorters.recommended);
  const pageSize = Math.min(48, Math.max(1, parseInt(query.pageSize, 10) || 6));
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(pages, Math.max(1, parseInt(query.page, 10) || 1));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pages, pageSize, facets };
}

/* ---------- validation ---------- */
const str = (v, min, max) => { const s = String(v ?? '').trim(); return s.length >= min && s.length <= max ? s : null; };
const isEmail = (s) => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 160;
const isPhone = (s) => /^[0-9+()\-.\s]{6,30}$/.test(s) && (s.match(/\d/g) || []).length >= 6;

function parseMoney(v) {
  let s = String(v ?? '').replace(/[\s$]/g, '');
  if (!s) return NaN;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

function cleanProduct(b, currentId) {
  const errors = {};
  const name = str(b.name, 2, 140); if (!name) errors.name = 'Enter a product name (2–140 characters).';
  const price = parseMoney(b.price);
  if (!Number.isFinite(price) || price < 0 || price > 9999999) errors.price = 'Enter a valid price, for example 59.00.';
  const category = CAT[b.category] ? b.category : null; if (!category) errors.category = 'Choose a category.';
  const stock = Number(b.stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > 999999) errors.stock = 'Stock must be a whole number, 0 or more.';
  const description = String(b.description ?? '').trim(); if (description.length > 2000) errors.description = 'Keep the description under 2,000 characters.';
  const specs = String(b.specs ?? '').trim();
  if (specs.length > 1000 || specs.split(/\r?\n/).length > 12) errors.specs = 'Use up to 12 lines, one per specification.';
  const badge = String(b.badge ?? '').trim().toUpperCase(); if (badge.length > 24) errors.badge = 'Badge can be up to 24 characters.';
  let sku = String(b.sku ?? '').trim().toUpperCase();
  if (sku && !/^[A-Z0-9][A-Z0-9._-]{1,39}$/.test(sku)) errors.sku = 'SKU can use letters, numbers, dots, dashes and underscores.';
  else if (sku) {
    const dupe = db.prepare('SELECT id FROM products WHERE sku = ? AND id IS NOT ?').get(sku, currentId ?? null);
    if (dupe) errors.sku = 'Another product already uses this SKU.';
  }
  if (Object.keys(errors).length) return { errors };
  return { value: { name, sku, price_cents: Math.round(price * 100), category, stock, available: b.available === false ? 0 : 1, description, specs, badge } };
}
function nextSku(category) {
  const prefix = CAT[category].prefix;
  let n = db.prepare('SELECT COUNT(*) AS n FROM products WHERE category = ?').get(category).n + 1;
  for (;;) {
    const sku = `DBT-${prefix}-${String(n).padStart(3, '0')}`;
    if (!db.prepare('SELECT 1 FROM products WHERE sku = ?').get(sku)) return sku;
    n++;
  }
}

/* ---------- uploads ---------- */
function saveImage(dataUrl) {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw Object.assign(new Error('Unsupported image. Use JPG, PNG or WebP.'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) throw Object.assign(new Error('Image is too large (max 4 MB).'), { status: 400 });
  const ok = (m[1] === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (m[1] === 'png' && buf.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])))
    || (m[1] === 'webp' && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP');
  if (!ok) throw Object.assign(new Error('That file is not a valid image.'), { status: 400 });
  const name = `${crypto.randomBytes(12).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return `/uploads/${name}`;
}
function deleteImage(url) {
  if (!/^\/uploads\/[a-f0-9]{24}\.(jpg|png|webp)$/.test(url || '')) return;
  fs.rm(path.join(UPLOAD_DIR, path.basename(url)), { force: true }, () => {});
}

/* ---------- admin session (signed cookie) ---------- */
function loadSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) return process.env.SESSION_SECRET;
  const file = path.join(DATA_DIR, 'session.secret');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch {}
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, s, { mode: 0o600 });
  return s;
}
const SECRET = loadSecret();
const hmac = (body) => crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

function signSession(user, pass, ttlMs) {
  const body = Buffer.from(JSON.stringify({ u: user, v: sha(`${user}:${pass}`).toString('hex').slice(0, 16), exp: Date.now() + ttlMs })).toString('base64url');
  return `${body}.${hmac(body)}`;
}
function readSession(token, user, pass) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const want = hmac(body);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp < Date.now() || p.u !== user || p.v !== sha(`${user}:${pass}`).toString('hex').slice(0, 16)) return null;
    return p;
  } catch { return null; }
}
function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((kv) => {
    const i = kv.indexOf('=');
    if (i > 0) { try { out[kv.slice(0, i).trim()] = decodeURIComponent(kv.slice(i + 1).trim()); } catch {} }
  });
  return out;
}

/* ---------- tiny in-memory rate limiter ---------- */
function limiter(windowMs, max) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, 60_000).unref();
  return {
    take(key) { const now = Date.now(); let v = hits.get(key); if (!v || v.reset < now) { v = { n: 0, reset: now + windowMs }; hits.set(key, v); } v.n++; return v.n <= max; },
    clear(key) { hits.delete(key); },
  };
}

module.exports = { CATEGORIES, CAT, parseSpecs, mapProduct, allProducts, bestsellers, listProducts, cleanProduct, nextSku, saveImage, deleteImage,
  str, isEmail, isPhone, signSession, readSession, parseCookies, safeEqual, limiter };
