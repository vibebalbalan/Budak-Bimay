import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { openDatabase } from '../server/database.js';
import { applyAction } from '../server/domain.js';
import {
  createDemoInvoice,
  demoInvoiceStatus,
  demoTransfer,
  initializeSimulation,
  lookupDemoInvoice,
} from '../server/simulation.js';
import { cash, dateKey } from '../shared/money.js';

test('Profile data and account rows persist after closing and reopening SQLite', () => {
  const folder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../test-results');
  mkdirSync(folder, { recursive: true });
  const filename = path.join(folder, 'persistence-' + randomUUID() + '.sqlite');
  let db = openDatabase(filename);
  const original = JSON.parse(db.prepare('SELECT data FROM profiles WHERE id=?').get('raka').data);
  const updated = applyAction(
    original,
    { type: 'record', kind: 'expense', amount: 1000, category: 'Jajan', date: dateKey() },
    { id: 'raka', role: 'child' },
  );
  db.prepare('UPDATE profiles SET data=?,version=version+1 WHERE id=?').run(
    JSON.stringify(updated),
    'raka',
  );
  db.close();
  db = openDatabase(filename);
  try {
    const row = db.prepare('SELECT data,version FROM profiles WHERE id=?').get('raka');
    assert.equal(cash(JSON.parse(row.data)), 89000);
    assert.equal(row.version, 2);
    assert.equal(db.prepare('SELECT count(*) AS count FROM users').get().count, 3);
  } finally {
    db.close();
  }
});

test('Migrating legacy demo invoices preserves pending amounts and paid transactions', () => {
  const db = openDatabase(':memory:');
  try {
    db.exec(`
      DROP TABLE demo_invoices;
      CREATE TABLE demo_invoices (
        code TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id),
        merchant_id TEXT NOT NULL REFERENCES demo_wallets(id),
        amount INTEGER NOT NULL CHECK(amount > 0), expires_at INTEGER NOT NULL
      );
    `);
    const users = db.prepare('SELECT id, role, family_id FROM users WHERE id=?');
    const parent = users.get('sari');
    const child = users.get('raka');
    demoTransfer(db, parent, 'allowance', { childId: child.id, amount: 20_000 }, randomUUID());
    const pending = createDemoInvoice(db, parent, { amount: 3_000 });
    const paid = createDemoInvoice(db, parent, { amount: 5_000 });
    const requestId = randomUUID();
    const receipt = demoTransfer(db, child, 'payment', { code: paid.code }, requestId);

    initializeSimulation(db);
    initializeSimulation(db);

    assert.deepEqual(lookupDemoInvoice(db, child, pending.code), pending);
    assert.deepEqual(demoInvoiceStatus(db, parent, paid.code), { status: 'paid', amount: 5_000 });
    assert.deepEqual(demoTransfer(db, child, 'payment', { code: paid.code }, requestId), receipt);
    assert.equal(createDemoInvoice(db, parent, { amountMode: 'open' }).amount, null);
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});
