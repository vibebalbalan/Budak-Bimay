import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createProfile } from './domain.js';
import { initializeSimulation } from './simulation.js';
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
export function verifyPassword(password, stored) {
  try {
    const [salt, hash] = stored.split(':');
    return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 64));
  } catch {
    return false;
  }
}
export const tokenHash = (value) => createHash('sha256').update(value).digest('hex');
export function openDatabase(filename = path.resolve('data/myuang.sqlite')) {
  if (filename !== ':memory:') mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, family_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL COLLATE NOCASE, username TEXT UNIQUE NOT NULL COLLATE NOCASE, password_hash TEXT NOT NULL, role TEXT NOT NULL, child_id TEXT);
    CREATE TABLE IF NOT EXISTS user_avatars(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, mascot TEXT NOT NULL, photo BLOB, mime TEXT, revision INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, family_id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS commands(profile_id TEXT NOT NULL, request_id TEXT NOT NULL, actor_id TEXT NOT NULL, PRIMARY KEY(profile_id,request_id));`);
  if (!db.prepare('SELECT id FROM users LIMIT 1').get()) {
    db.exec('BEGIN');
    try {
      const insert = db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)');
      for (const [id, name, role, child] of [
        ['sari', 'Ibu Sari', 'parent', null],
        ['raka', 'Raka', 'child', 'raka'],
        ['nadia', 'Nadia', 'child', 'nadia'],
      ])
        insert.run(
          id,
          'sari-family',
          name,
          id + '@myuang.demo',
          id,
          hashPassword('Demo123!'),
          role,
          child,
        );
      for (const [id, name, age] of [
        ['raka', 'Raka', 12],
        ['nadia', 'Nadia', 15],
      ])
        db.prepare('INSERT INTO profiles(id,family_id,data) VALUES(?,?,?)').run(
          id,
          'sari-family',
          JSON.stringify(createProfile(id, name, age)),
        );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  initializeSimulation(db);
  return db;
}
