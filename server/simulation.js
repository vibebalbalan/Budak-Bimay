import { randomBytes, randomUUID } from 'node:crypto';
import { parsePaymentCode, parsePaymentQr } from '../shared/paymentQr.js';
import { AppError } from './domain.js';

const starterBalance = 250_000;
const merchantName = 'Kantin Sekolah';
const invoiceLifetime = 30 * 60 * 1000;
const invoiceColumns = `
  code TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id),
  merchant_id TEXT NOT NULL REFERENCES demo_wallets(id),
  amount INTEGER CHECK(amount > 0), expires_at INTEGER NOT NULL
`;

export function initializeSimulation(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY, name TEXT NOT NULL
    );
    INSERT OR IGNORE INTO families SELECT DISTINCT family_id, 'Keluarga Sari' FROM users;
    CREATE TABLE IF NOT EXISTS demo_wallets (
      id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id), label TEXT NOT NULL,
      balance INTEGER NOT NULL CHECK(balance >= 0),
      reserved INTEGER NOT NULL DEFAULT 0 CHECK(reserved >= 0 AND reserved <= balance)
    );
    CREATE TABLE IF NOT EXISTS demo_invoices (${invoiceColumns});
    CREATE TABLE IF NOT EXISTS demo_transactions (
      id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id),
      actor_id TEXT NOT NULL REFERENCES users(id), request_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('allowance', 'payment')),
      from_wallet TEXT NOT NULL REFERENCES demo_wallets(id),
      to_wallet TEXT NOT NULL REFERENCES demo_wallets(id),
      amount INTEGER NOT NULL CHECK(amount > 0), created_at INTEGER NOT NULL,
      from_balance INTEGER NOT NULL, to_balance INTEGER NOT NULL,
      invoice_code TEXT UNIQUE REFERENCES demo_invoices(code), UNIQUE(actor_id, request_id)
    );
    CREATE INDEX IF NOT EXISTS demo_history_from ON demo_transactions(from_wallet, created_at);
    CREATE INDEX IF NOT EXISTS demo_history_to ON demo_transactions(to_wallet, created_at);
    CREATE TABLE IF NOT EXISTS demo_admins (
      user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS demo_topups (
      id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
      request_id TEXT NOT NULL, parent_id TEXT NOT NULL REFERENCES demo_wallets(id),
      amount INTEGER NOT NULL CHECK(amount > 0), created_at INTEGER NOT NULL,
      balance_after INTEGER NOT NULL CHECK(balance_after >= amount),
      UNIQUE(actor_id, request_id)
    );
  `);
  migrateInvoiceAmounts(db);
  db.prepare(
    `INSERT OR IGNORE INTO demo_wallets(id, family_id, label, balance)
    SELECT id, family_id, name, CASE WHEN role='parent' THEN ? ELSE 0 END FROM users`,
  ).run(starterBalance);
}

function invoiceAmountIsRequired(db) {
  return (
    db.prepare("SELECT [notnull] FROM pragma_table_info('demo_invoices') WHERE name='amount'").get()
      .notnull === 1
  );
}

function migrateInvoiceAmounts(db) {
  if (!invoiceAmountIsRequired(db)) return;
  const { foreign_keys: foreignKeys } = db.prepare('PRAGMA foreign_keys').get();
  // Keep the original table name for the foreign key in demo_transactions.
  db.exec('PRAGMA foreign_keys=OFF');
  try {
    atomic(db, () => {
      if (!invoiceAmountIsRequired(db)) return;
      db.exec(`
        CREATE TABLE demo_invoices_new (${invoiceColumns});
        INSERT INTO demo_invoices_new SELECT * FROM demo_invoices;
        DROP TABLE demo_invoices;
        ALTER TABLE demo_invoices_new RENAME TO demo_invoices;
      `);
    });
  } finally {
    if (foreignKeys) db.exec('PRAGMA foreign_keys=ON');
  }
}

export function addDemoWallet(db, id, familyId, name, role) {
  db.prepare('INSERT INTO demo_wallets(id,family_id,label,balance) VALUES(?,?,?,?)').run(
    id,
    familyId,
    name,
    role === 'parent' ? starterBalance : 0,
  );
}

function atomic(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function requireRole(user, role) {
  if (user.role !== role)
    throw new AppError('Akun ini tidak dapat melakukan tindakan tersebut.', 403);
}

function rupiahAmount(value, minimum = 1) {
  if (!Number.isSafeInteger(value) || value < minimum || value > 1_000_000_000)
    throw new AppError('Masukkan nominal Rupiah yang valid.');
  return value;
}

function validateRequestId(requestId) {
  if (typeof requestId !== 'string' || !/^[a-zA-Z0-9-]{8,100}$/.test(requestId))
    throw new AppError('Identitas permintaan tidak valid.');
}

export function canTopUpDemoWallets(db, user) {
  return (
    user.role === 'parent' &&
    user.id !== 'sari' &&
    Boolean(db.prepare('SELECT 1 FROM demo_admins WHERE user_id=?').get(user.id))
  );
}

export function requireDemoAdmin(db, user) {
  if (!canTopUpDemoWallets(db, user))
    throw new AppError('Hanya admin demo yang dapat mengelola saldo orang tua.', 403);
}

const parentWallets = `SELECT users.id, users.name, users.username, wallet.balance
  FROM users JOIN demo_wallets wallet ON wallet.id=users.id AND wallet.family_id=users.family_id
  WHERE users.role='parent'`;

export function listDemoParentWallets(db, user) {
  requireDemoAdmin(db, user);
  const parents = db.prepare(`${parentWallets} ORDER BY users.name COLLATE NOCASE, users.id`).all();
  return { parents };
}

export function topUpDemoParentWallet(db, user, input, requestId) {
  validateRequestId(requestId);
  const amount = rupiahAmount(input.amount);
  const { parentId } = input;
  if (typeof parentId !== 'string' || !parentId || parentId.length > 100)
    throw new AppError('Pilih akun orang tua terlebih dahulu.');

  return atomic(db, () => {
    requireDemoAdmin(db, user);
    const previous = db
      .prepare(
        `SELECT id, amount, parent_id AS parentId, balance_after AS balanceAfter
        FROM demo_topups WHERE actor_id=? AND request_id=?`,
      )
      .get(user.id, requestId);
    if (previous) {
      if (previous.parentId !== parentId || previous.amount !== amount)
        throw new AppError('Permintaan ini sudah dipakai untuk transaksi lain.', 409);
      return previous;
    }

    const parent = db.prepare(`${parentWallets} AND users.id=?`).get(parentId);
    if (!parent) throw new AppError('Dompet orang tua tidak ditemukan.', 404);
    const balanceAfter = parent.balance + amount;
    if (!Number.isSafeInteger(balanceAfter))
      throw new AppError('Saldo melebihi batas simulasi.', 422);
    const id = randomUUID();
    db.prepare('UPDATE demo_wallets SET balance=? WHERE id=?').run(balanceAfter, parentId);
    db.prepare(
      `INSERT INTO demo_topups (id,actor_id,request_id,parent_id,amount,created_at,balance_after)
      VALUES(?,?,?,?,?,?,?)`,
    ).run(id, user.id, requestId, parentId, amount, Date.now(), balanceAfter);
    return { id, parentId, amount, balanceAfter };
  });
}

function wallet(db, id, familyId) {
  const row = db
    .prepare('SELECT id,label,balance,reserved FROM demo_wallets WHERE id=? AND family_id=?')
    .get(id, familyId);
  if (!row) throw new AppError('Dompet tidak ditemukan.', 404);
  return row;
}

function childWallet(db, user, childId) {
  if (typeof childId !== 'string') throw new AppError('Pilih akun anak terlebih dahulu.');
  const child = db
    .prepare("SELECT id FROM users WHERE child_id=? AND family_id=? AND role='child'")
    .get(childId, user.family_id);
  if (!child) throw new AppError('Akun anak ini tidak tersedia di keluargamu.', 403);
  return wallet(db, child.id, user.family_id);
}

function invoiceCode(value) {
  const code = parsePaymentQr(value) ?? parsePaymentCode(value);
  if (!code) throw new AppError('Kode pembayaran tidak valid.');
  return code;
}

function receipt(row, walletId) {
  const outgoing = row.from_wallet === walletId;
  return {
    id: row.id,
    kind: row.kind,
    amount: row.amount,
    createdAt: row.created_at,
    direction: outgoing ? 'out' : 'in',
    counterparty: outgoing ? row.to_label : row.from_label,
    balanceAfter: outgoing ? row.from_balance : row.to_balance,
  };
}

const transactions = `SELECT tx.*, sender.label AS from_label, receiver.label AS to_label
  FROM demo_transactions tx JOIN demo_wallets sender ON sender.id=tx.from_wallet
  JOIN demo_wallets receiver ON receiver.id=tx.to_wallet`;

export function demoOverview(db, user, childId) {
  const own = wallet(db, user.id, user.family_id);
  const child = user.role === 'parent' && childId ? childWallet(db, user, childId) : null;
  const selected = child || own;
  const rows = db
    .prepare(
      `${transactions}
    WHERE tx.family_id=? AND (tx.from_wallet=? OR tx.to_wallet=?)
    ORDER BY tx.created_at DESC, tx.rowid DESC LIMIT 50`,
    )
    .all(user.family_id, selected.id, selected.id);
  return { wallet: own, child, transactions: rows.map((row) => receipt(row, selected.id)) };
}

export function createDemoInvoice(db, user, input) {
  requireRole(user, 'parent');
  const amount = input.amountMode === 'open' ? null : rupiahAmount(input.amount);
  const merchantId = 'merchant:' + user.family_id;
  const expiresAt = Date.now() + invoiceLifetime;
  return atomic(db, () => {
    db.prepare(
      'INSERT OR IGNORE INTO demo_wallets(id,family_id,label,balance) VALUES(?,?,?,0)',
    ).run(merchantId, user.family_id, merchantName);
    const code = randomBytes(5).toString('hex').toUpperCase();
    db.prepare('INSERT INTO demo_invoices VALUES(?,?,?,?,?)').run(
      code,
      user.family_id,
      merchantId,
      amount,
      expiresAt,
    );
    return { code, merchant: merchantName, amount, expiresAt };
  });
}

function findInvoice(db, familyId, code) {
  const row = db
    .prepare(
      `SELECT invoice.*, merchant.label AS merchant, tx.amount AS payment_amount
    FROM demo_invoices invoice JOIN demo_wallets merchant ON merchant.id=invoice.merchant_id
    LEFT JOIN demo_transactions tx ON tx.invoice_code=invoice.code
    WHERE invoice.code=? AND invoice.family_id=?`,
    )
    .get(code, familyId);
  if (!row) throw new AppError('Tagihan tidak ditemukan.', 404);
  return row;
}

export function demoInvoiceStatus(db, user, value) {
  requireRole(user, 'parent');
  const row = findInvoice(db, user.family_id, invoiceCode(value));
  if (row.payment_amount !== null) return { status: 'paid', amount: row.payment_amount };
  return { status: row.expires_at <= Date.now() ? 'expired' : 'pending' };
}

function openInvoice(db, familyId, code) {
  const row = findInvoice(db, familyId, code);
  if (row.payment_amount !== null) throw new AppError('Tagihan ini sudah dibayar.', 409);
  if (row.expires_at <= Date.now()) throw new AppError('Kode ini kedaluwarsa. Buat QR baru.', 410);
  return row;
}

export function lookupDemoInvoice(db, user, value) {
  requireRole(user, 'child');
  const { code, merchant, amount, expires_at } = openInvoice(
    db,
    user.family_id,
    invoiceCode(value),
  );
  return { code, merchant, amount, expiresAt: expires_at };
}

export function demoTransfer(db, user, kind, input, requestId) {
  const paying = kind === 'payment';
  requireRole(user, paying ? 'child' : 'parent');
  validateRequestId(requestId);
  const code = paying ? invoiceCode(input.code) : null;
  const allowance = paying ? null : rupiahAmount(input.amount);
  return atomic(db, () => {
    const child = paying ? null : childWallet(db, user, input.childId);
    const previous = db
      .prepare(`${transactions} WHERE tx.actor_id=? AND tx.request_id=?`)
      .get(user.id, requestId);
    if (previous) {
      if (
        previous.kind !== kind ||
        previous.invoice_code !== code ||
        (paying &&
          findInvoice(db, user.family_id, code).amount === null &&
          previous.amount !== input.amount) ||
        (!paying && (previous.to_wallet !== child.id || previous.amount !== allowance))
      )
        throw new AppError('Permintaan ini sudah dipakai untuk transaksi lain.', 409);
      return receipt(previous, user.id);
    }

    const invoice = paying ? openInvoice(db, user.family_id, code) : null;
    const sender = wallet(db, user.id, user.family_id);
    const receiver = paying ? wallet(db, invoice.merchant_id, user.family_id) : child;
    const amount = paying ? (invoice.amount ?? rupiahAmount(input.amount)) : allowance;
    if (sender.balance < amount) throw new AppError('Saldo tidak cukup.', 422);
    const fromBalance = sender.balance - amount;
    const toBalance = receiver.balance + amount;
    const id = randomUUID();
    db.prepare('UPDATE demo_wallets SET balance=?, reserved=min(reserved,?) WHERE id=?').run(
      fromBalance,
      fromBalance,
      sender.id,
    );
    db.prepare('UPDATE demo_wallets SET balance=? WHERE id=?').run(toBalance, receiver.id);
    db.prepare(
      `INSERT INTO demo_transactions
      (id,family_id,actor_id,request_id,kind,from_wallet,to_wallet,amount,created_at,from_balance,to_balance,invoice_code)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      user.family_id,
      user.id,
      requestId,
      kind,
      sender.id,
      receiver.id,
      amount,
      Date.now(),
      fromBalance,
      toBalance,
      code,
    );
    return receipt(db.prepare(`${transactions} WHERE tx.id=?`).get(id), sender.id);
  });
}

export function setDemoReserve(db, user, input) {
  requireRole(user, 'child');
  const reserved = rupiahAmount(input.amount, 0);
  const result = db
    .prepare('UPDATE demo_wallets SET reserved=? WHERE id=? AND balance>=?')
    .run(reserved, user.id, reserved);
  if (!result.changes) throw new AppError('Alokasi melebihi saldo yang tersedia.', 422);
  return wallet(db, user.id, user.family_id);
}
