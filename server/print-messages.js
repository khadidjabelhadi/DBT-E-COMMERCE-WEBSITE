'use strict';
// Usage: npm run messages  → prints every contact message and newsletter sign-up saved in the database.
const { db } = require('./db');
const msgs = db.prepare('SELECT * FROM messages ORDER BY id DESC').all();
console.log(`\n=== Contact messages (${msgs.length}) ===`);
for (const m of msgs) console.log(`\n#${m.id} · ${m.created_at}\n${m.name} <${m.email}> · ${m.phone}\n${m.message}`);
const subs = db.prepare('SELECT * FROM subscribers ORDER BY created_at DESC').all();
console.log(`\n=== Newsletter subscribers (${subs.length}) ===`);
for (const s of subs) console.log(`${s.created_at}  ${s.email}`);
console.log('');
