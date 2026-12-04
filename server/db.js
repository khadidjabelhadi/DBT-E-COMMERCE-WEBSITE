'use strict';
// SQLite database (built into Node.js 22.5+ as `node:sqlite`, so there is nothing native to compile).
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'store.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  specs TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  category TEXT NOT NULL,
  badge TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  available INTEGER NOT NULL DEFAULT 1,
  image TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',          -- received | confirmed
  fulfillment TEXT NOT NULL DEFAULT 'processing',   -- processing | shipped | delivered
  subtotal_cents INTEGER NOT NULL,
  shipping_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Order lines keep a snapshot of the product, so deleting a product never changes past orders.
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  specs TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  unit_cents INTEGER NOT NULL,
  qty INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
`);

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const out = fn(); db.exec('COMMIT'); return out; }
  catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
}

// ---- First-run sample catalogue (from the Figma design). Runs once; delete the items from the admin whenever you like.
const SAMPLE = [
  ['DBT-LAP-001', 'Dell Latitude 5450', 'laptops', 899, 24, 'BESTSELLER', 'Processor: Intel Core i5\nMemory: 16GB RAM\nStorage: 512GB SSD',
    'Business-ready technology for reliable everyday performance.\nA practical addition to a productive workspace.'],
  ['DBT-LAP-002', 'HP ProBook 450 G10', 'laptops', 829, 18, 'BUSINESS PICK', 'Processor: Intel Core i5\nMemory: 16GB RAM\nStorage: 512GB SSD',
    'A dependable 15.6-inch business laptop for daily office work.\nBuilt for meetings, documents and everyday multitasking.'],
  ['DBT-LAP-003', 'Lenovo ThinkPad E16', 'laptops', 1099, 12, 'NEW ARRIVAL', 'Processor: Intel Core i7\nMemory: 16GB RAM\nStorage: 1TB SSD',
    'A roomy 16-inch laptop with the keyboard teams trust.\nPowerful enough for demanding workdays.'],
  ['DBT-LAP-004', 'Dell Latitude 7450', 'laptops', 1249, 8, 'PREMIUM', 'Processor: Intel Core Ultra 5\nMemory: 16GB RAM\nStorage: 512GB',
    'A premium, lightweight laptop for professionals on the move.\nAll-day performance in a refined design.'],
  ['DBT-LAP-005', 'ASUS ExpertBook B1', 'laptops', 649, 16, 'GREAT VALUE', 'Processor: Intel Core i5\nMemory: 8GB RAM\nStorage: 512GB SSD',
    'Straightforward business performance at a friendly price.\nA smart choice for equipping a growing team.'],
  ['DBT-LAP-006', 'HP EliteBook 840 G10', 'laptops', 1399, 6, 'PRO PERFORMANCE', 'Processor: Intel Core i7\nMemory: 32GB RAM\nStorage: 1TB SSD',
    'High-performance computing in a slim, secure design.\nBuilt for demanding workflows and hybrid work.'],
  ['DBT-DES-001', 'HP Pro Tower 400 G9', 'desktops', 749, 14, '', 'Processor: Intel Core i7\nMemory: 16GB RAM\nStorage: 512GB SSD',
    'A compact tower that keeps your office running smoothly.\nDependable power for everyday business applications.'],
  ['DBT-MON-001', 'Dell UltraSharp 27”', 'monitors', 349, 20, '', 'Resolution: QHD\nConnectivity: USB-C\nStand: Height adjustable',
    'A sharp, colour-accurate 27-inch QHD display.\nUSB-C connectivity and a height-adjustable stand for comfort.'],
  ['DBT-MOU-001', 'Logitech MX Master 3S', 'mice-keyboards', 99, 32, '', 'Connectivity: Wireless\nDesign: Ergonomic\nColour: Graphite',
    'A precise, quiet wireless mouse shaped for all-day comfort.\nCustomisable buttons keep your workflow moving.'],
  ['DBT-ACC-001', 'USB-C travel hub', 'accessories', 59, 10, '', 'Connectivity: USB-C\nFormat: Travel-friendly',
    'Compact connectivity for work on the move. Connect your display,\nperipherals and power through one travel-friendly hub.'],
];
// Home-page bestsellers shown before real sales exist (higher number = earlier). Real orders then take over automatically.
const FEATURED = { 'DBT-LAP-001': 4, 'DBT-MON-001': 3, 'DBT-DES-001': 2, 'DBT-MOU-001': 1 };

const seeded = db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get();
if (!seeded) {
  tx(() => {
    const ins = db.prepare('INSERT OR IGNORE INTO products (sku,name,category,price_cents,stock,badge,specs,description,featured) VALUES (?,?,?,?,?,?,?,?,?)');
    for (const [sku, name, cat, price, stock, badge, specs, desc] of [...SAMPLE].reverse()) { // newest-first lists then read like the design
      ins.run(sku, name, cat, price * 100, stock, badge, specs, desc, FEATURED[sku] || 0);
    }
    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', '1')").run();
  });
}

module.exports = { db, tx, DATA_DIR, UPLOAD_DIR };
