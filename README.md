# Djawed – business technology store

A complete store built from your Figma design ("DBT"): storefront, order requests, contact form and a private admin dashboard.

- **Storefront:** Home, Search/Browse (filters, sort, pagination), Product details, Cart → order request, Order confirmation, Contact. English / French switch (EN | FR in the top bar).
- **Admin (only you):** sign in with the **"Admin log in →"** button in the footer. Two pages: **Orders** (track every order: Received → Confirmed → Shipped → Delivered) and **Products** (add, edit, delete, upload photos, stock and availability).
- **Orders:** customers enter name, phone, address (email optional). No online payment: your team contacts them to confirm.
- **Contact form:** full name, email, phone and message are required. Messages are saved in the database and (optionally) e-mailed to you.

## Stack (chosen for easy hosting)

| Part | Choice | Why |
|---|---|---|
| Frontend | Plain HTML, CSS and JavaScript (no build step) | Exact control of the Figma styling; nothing to compile |
| Backend | Node.js + Express | One small server serves the pages and the API |
| Database | SQLite (built into Node 22.5+) | One file, no database server to install, pay for or secure |

Requires **Node.js 22.13 or newer** (you have 25.x – perfect).

## Run it on your computer (Windows)

```bat
npm install
copy .env.example .env
notepad .env
npm start
```

In `.env` set `ADMIN_USERNAME` and `ADMIN_PASSWORD` (the server refuses to start with the example password).
Then open http://localhost:3000 – admin sign-in is http://localhost:3000/admin/login (or the footer button).

The first start creates `data/store.db` with the 10 sample products from the design. Delete them from the admin whenever you like (they are only created once).

## Make it yours

| What | Where |
|---|---|
| Admin username / password | `.env` → `ADMIN_USERNAME`, `ADMIN_PASSWORD` |
| Address, phone, e-mail on the Contact page | `.env` → `BUSINESS_ADDRESS` (use `\|` for a new line), `BUSINESS_PHONE`, `BUSINESS_EMAIL` |
| Google Map on the Contact page | `.env` → `MAP_QUERY` (your address or business name). Empty = no map is shown |
| E-mail alerts (messages, orders, subscribers) | `.env` → `MAIL_TO` + `SMTP_HOST/PORT/USER/PASS` (Gmail: use an *app password*) |
| Logo | put `logo.png` in `public/images/` |
| Home slider photos | drop images into `public/images/hero/` |
| Product photos | Admin → Products → Add/Edit → **Upload photo** |
| Product specs shown on cards and product page | Admin form → "Key specifications", one `Label: value` per line |
| French texts | `public/js/i18n.js` |

Read stored contact messages and newsletter sign-ups any time with `npm run messages` (they are also in the e-mail if SMTP is configured).

## Put it online

The site needs a host that runs **Node.js ≥ 22.13** and keeps files on a **persistent disk** (the database and uploaded photos live in `data/`).

1. **VPS** (any small Linux server): install Node, copy the project, `npm install --omit=dev`, set the environment variables, run it with a process manager (e.g. `pm2 start server/index.js`) behind Caddy or nginx for HTTPS.
2. **Platform hosts** (Render, Railway, Fly.io and similar): create a Node web service, set the variables from `.env.example` (including `NODE_ENV=production`), attach a persistent volume and set `DATA_DIR` to its mount path.
3. Point your domain to the server and make sure it is served over **HTTPS** (admin cookies are marked secure automatically in production).

Not suitable as-is: serverless hosts such as Vercel or Netlify (no persistent disk for SQLite).

Back up by copying the `data/` folder.

## Security notes

- Admin sessions use a signed, HTTP-only cookie; login is rate-limited; changing the admin password signs everyone out.
- All user-entered text is escaped when displayed; uploads are checked (type, signature, size) and renamed.
- Set a long, unique `ADMIN_PASSWORD`, and keep `.env` private (it is already in `.gitignore`).

## Project layout

```
server/        index.js (routes + API), db.js (schema + sample data), lib.js, mailer.js
public/        storefront pages, css/ (base, store, admin), js/ (pages, admin), images/, fonts/ (Inter, self-hosted)
views/admin/   admin pages (only served after sign-in)
data/          created at runtime: store.db + uploads/
```
