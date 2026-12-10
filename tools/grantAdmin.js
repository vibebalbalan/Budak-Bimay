import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../server/database.js';

const defaultDatabase = fileURLToPath(new URL('../data/myuang-demo.sqlite', import.meta.url));

function grantAdmin() {
  const [username, ...extra] = process.argv.slice(2);
  if (!username || extra.length || !/^[a-z0-9_]{3,25}$/i.test(username))
    throw new Error('Gunakan npm run admin:grant -- <username-orang-tua>.');

  const filename = path.resolve(process.env.MYUANG_DB || defaultDatabase);
  if (!statSync(filename, { throwIfNoEntry: false })?.isFile())
    throw new Error(
      'Database tidak ditemukan. Jalankan MyUang dan daftarkan akun orang tua dahulu.',
    );

  const db = openDatabase(filename);
  try {
    db.exec('PRAGMA busy_timeout=5000');
    const user = db.prepare('SELECT id, role FROM users WHERE username=?').get(username);
    if (user?.role !== 'parent' || user.id === 'sari')
      throw new Error('Pilih username akun orang tua pribadi yang sudah terdaftar.');

    db.prepare('INSERT INTO demo_admins(user_id) VALUES(?) ON CONFLICT(user_id) DO NOTHING').run(
      user.id,
    );
    console.log('Akses admin aktif untuk @' + username + '. Muat ulang MyUang.');
  } finally {
    db.close();
  }
}

try {
  grantAdmin();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
