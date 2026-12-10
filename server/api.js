import { randomBytes, randomUUID } from 'node:crypto';
import { applyAction, AppError, createProfile, questions } from './domain.js';
import { verifyPassword, tokenHash, hashPassword } from './database.js';
import { avatarData, avatarRequestLimit, saveAvatar } from './avatar.js';
import {
  addDemoWallet,
  canTopUpDemoWallets,
  createDemoInvoice,
  demoInvoiceStatus,
  demoOverview,
  demoTransfer,
  listDemoParentWallets,
  lookupDemoInvoice,
  requireDemoAdmin,
  setDemoReserve,
  topUpDemoParentWallet,
} from './simulation.js';

export function createApi(db) {
  const attempts = new Map();
  const json = (res, status, value, headers = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    });
    res.end(JSON.stringify(value));
  };
  const publicUser = (user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    username: user.username,
    role: user.role,
    canTopUp: canTopUpDemoWallets(db, user),
    childId: user.child_id,
    avatar: avatarData(
      user.id,
      db.prepare('SELECT mascot,mime,revision FROM user_avatars WHERE user_id=?').get(user.id),
    ),
  });
  const children = (user) => {
    const parent = user.role === 'parent';
    return db
      .prepare(
        `SELECT profiles.id, profiles.data, users.id AS userId, mascot, mime, revision
        FROM profiles
        LEFT JOIN users ON users.child_id=profiles.id AND users.family_id=profiles.family_id
        LEFT JOIN user_avatars ON user_avatars.user_id=users.id
        WHERE profiles.family_id=? ${parent ? '' : 'AND profiles.id=?'}`,
      )
      .all(...(parent ? [user.family_id] : [user.family_id, user.child_id]))
      .map((row) => {
        const p = JSON.parse(row.data);
        return {
          id: row.id,
          name: p.name,
          age: p.age,
          avatar: avatarData(row.userId || row.id, row),
        };
      });
  };
  function session(req) {
    const cookie = req.headers.cookie
      ?.split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('myuang_session='))
      ?.slice(15);
    if (!cookie) return null;
    return db
      .prepare(
        'SELECT sessions.csrf,sessions.token_hash,users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires>?',
      )
      .get(tokenHash(cookie), Date.now());
  }
  async function body(req, limit = 24000) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > limit) {
        req.resume();
        throw new AppError('Data yang dikirim terlalu besar.', 413);
      }
      chunks.push(chunk);
    }
    try {
      const parsed = JSON.parse(size ? Buffer.concat(chunks, size).toString('utf8') : '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      return parsed;
    } catch {
      throw new AppError('Format data tidak valid.');
    }
  }
  function profile(id, user) {
    const row = db
      .prepare('SELECT * FROM profiles WHERE id=? AND family_id=?')
      .get(id, user.family_id);
    if (!row || (user.role === 'child' && user.child_id !== id))
      throw new AppError('Kamu tidak memiliki akses ke profil ini.', 403);
    return { profile: JSON.parse(row.data), version: row.version };
  }
  function sessionData(user, csrf) {
    const family = db.prepare('SELECT name FROM families WHERE id=?').get(user.family_id);
    return { user: publicUser(user), children: children(user), csrf, familyName: family.name };
  }
  function signIn(req, res, user, remember = false, status = 200) {
    const now = Date.now();
    db.prepare('DELETE FROM sessions WHERE expires<?').run(now);
    const token = randomBytes(32).toString('hex');
    const csrf = randomBytes(24).toString('hex');
    const lifetime = remember ? 30 * 86400000 : 12 * 3600000;
    db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(
      tokenHash(token),
      user.id,
      csrf,
      now + lifetime,
    );
    return json(res, status, sessionData(user, csrf), {
      'Set-Cookie': `myuang_session=${token}; Path=/; HttpOnly; SameSite=Lax${req.socket.encrypted ? '; Secure' : ''}${remember ? '; Max-Age=2592000' : ''}`,
    });
  }
  function accountFields(input) {
    const name = String(input.name || '').trim();
    const username = String(input.username || '')
      .trim()
      .toLowerCase();
    const email = String(input.email || '')
      .trim()
      .toLowerCase();
    const password = String(input.password || '');
    if (
      !name ||
      name.length > 60 ||
      !/^[a-z0-9_]{3,25}$/.test(username) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 120 ||
      password.length < 8 ||
      password.length > 128
    )
      throw new AppError(
        'Periksa nama, email, username (3–25 huruf, angka, atau garis bawah), dan password minimal 8 karakter.',
      );
    if (db.prepare('SELECT id FROM users WHERE username=? OR email=?').get(username, email))
      throw new AppError('Email atau username sudah dipakai.', 409);
    return { name, username, email, password };
  }
  return async function api(req, res) {
    const url = new URL(req.url, 'http://localhost'),
      route = url.pathname;
    try {
      if (
        req.method !== 'GET' &&
        req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host
      )
        throw new AppError('Permintaan berasal dari alamat yang berbeda.', 403);
      if (route === '/api/health' && req.method === 'GET')
        return json(res, 200, { ok: true, app: 'MyUang', version: 3 });
      if (route === '/api/auth/register' && req.method === 'POST') {
        const input = await body(req);
        const familyName = String(input.familyName || '').trim();
        if (!familyName || familyName.length > 60) throw new AppError('Isi nama keluarga.');
        const id = randomUUID();
        const familyId = randomUUID();
        db.exec('BEGIN IMMEDIATE');
        try {
          const { name, username, email, password } = accountFields(input);
          db.prepare('INSERT INTO families VALUES(?,?)').run(familyId, familyName);
          db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)').run(
            id,
            familyId,
            name,
            email,
            username,
            hashPassword(password),
            'parent',
            null,
          );
          addDemoWallet(db, id, familyId, name, 'parent');
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
        return signIn(req, res, db.prepare('SELECT * FROM users WHERE id=?').get(id), false, 201);
      }
      if (route === '/api/auth/login' && req.method === 'POST') {
        const ip = req.socket.remoteAddress,
          now = Date.now(),
          previous = attempts.get(ip);
        if (previous && previous.until > now && previous.count >= 15)
          throw new AppError('Terlalu banyak percobaan. Coba lagi dalam 15 menit.', 429);
        const input = await body(req),
          identity = String(input.identity || '')
            .trim()
            .toLowerCase(),
          password = String(input.password || '');
        if (!identity || !password || password.length > 128)
          throw new AppError('Isi email/username dan password.');
        const user = db
          .prepare('SELECT * FROM users WHERE email=? OR username=?')
          .get(identity, identity);
        if (!user || !verifyPassword(password, user.password_hash)) {
          attempts.set(ip, {
            count: previous?.until > now ? previous.count + 1 : 1,
            until: previous?.until > now ? previous.until : now + 900000,
          });
          throw new AppError('Email/username atau password belum cocok.', 401);
        }
        attempts.delete(ip);
        return signIn(req, res, user, Boolean(input.remember));
      }
      const user = session(req);
      if (!user) throw new AppError('Silakan masuk untuk melanjutkan.', 401);
      if (req.method !== 'GET' && req.headers['x-csrf-token'] !== user.csrf)
        throw new AppError('Sesi form tidak valid. Muat ulang halaman.', 403);
      if (route === '/api/auth/me' && req.method === 'GET')
        return json(res, 200, sessionData(user, user.csrf));
      if (route === '/api/admin/parents' && req.method === 'GET')
        return json(res, 200, listDemoParentWallets(db, user));
      if (route === '/api/admin/topups' && req.method === 'POST') {
        requireDemoAdmin(db, user);
        return json(
          res,
          200,
          topUpDemoParentWallet(db, user, await body(req), req.headers['x-request-id']),
        );
      }
      if (route === '/api/account/avatar' && req.method === 'PUT') {
        const input = await body(req, avatarRequestLimit);
        return json(res, 200, { avatar: saveAvatar(db, user.id, input) });
      }
      const avatarMatch = route.match(/^\/api\/avatars\/([a-zA-Z0-9_-]+)$/);
      if (avatarMatch && req.method === 'GET') {
        const id = avatarMatch[1];
        if (id !== user.id) {
          const familyChild = db
            .prepare("SELECT 1 FROM users WHERE id=? AND family_id=? AND role='child'")
            .get(id, user.family_id);
          if (user.role !== 'parent' || !familyChild)
            throw new AppError('Kamu tidak memiliki akses ke foto ini.', 403);
        }
        const item = db.prepare('SELECT photo,mime FROM user_avatars WHERE user_id=?').get(id);
        if (!item?.photo) throw new AppError('Foto profil tidak ditemukan.', 404);
        res.writeHead(200, {
          'Content-Type': item.mime,
          'Content-Length': item.photo.byteLength,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        });
        return res.end(item.photo);
      }
      if (route === '/api/auth/logout' && req.method === 'POST') {
        db.prepare('DELETE FROM sessions WHERE token_hash=?').run(user.token_hash);
        return json(
          res,
          200,
          { ok: true },
          {
            'Set-Cookie': `myuang_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${req.socket.encrypted ? '; Secure' : ''}`,
          },
        );
      }
      if (route === '/api/questions' && req.method === 'GET') return json(res, 200, { questions });
      if (route === '/api/children' && req.method === 'POST') {
        if (user.role !== 'parent')
          throw new AppError('Hanya orang tua yang dapat menambah anak.', 403);
        const input = await body(req);
        const age = Number(input.age);
        if (!Number.isInteger(age) || age < 10 || age > 17)
          throw new AppError('Usia anak harus 10–17 tahun.');
        const id = randomUUID();
        db.exec('BEGIN IMMEDIATE');
        try {
          const { name, username, email, password } = accountFields(input);
          db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)').run(
            id,
            user.family_id,
            name,
            email,
            username,
            hashPassword(password),
            'child',
            id,
          );
          db.prepare('INSERT INTO profiles(id,family_id,data) VALUES(?,?,?)').run(
            id,
            user.family_id,
            JSON.stringify(createProfile(id, name, age, true)),
          );
          addDemoWallet(db, id, user.family_id, name, 'child');
          db.exec('COMMIT');
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
        return json(res, 201, { children: children(user), id });
      }
      if (route === '/api/demo/wallet' && req.method === 'GET')
        return json(res, 200, demoOverview(db, user, url.searchParams.get('child')));
      if (route === '/api/demo/invoice' && req.method === 'POST')
        return json(res, 201, createDemoInvoice(db, user, await body(req)));
      if (route === '/api/demo/invoice' && req.method === 'GET')
        return json(res, 200, lookupDemoInvoice(db, user, url.searchParams.get('code')));
      if (route === '/api/demo/invoice/status' && req.method === 'GET')
        return json(res, 200, demoInvoiceStatus(db, user, url.searchParams.get('code')));
      if (route === '/api/demo/allowance' && req.method === 'POST')
        return json(
          res,
          200,
          demoTransfer(db, user, 'allowance', await body(req), req.headers['x-request-id']),
        );
      if (route === '/api/demo/payment' && req.method === 'POST')
        return json(
          res,
          200,
          demoTransfer(db, user, 'payment', await body(req), req.headers['x-request-id']),
        );
      if (route === '/api/demo/reserve' && req.method === 'POST')
        return json(res, 200, setDemoReserve(db, user, await body(req)));
      const match = route.match(/^\/api\/profiles\/([^/]+)(\/actions)?$/);
      if (match && req.method === 'GET' && !match[2])
        return json(res, 200, profile(match[1], user));
      if (match?.[2] && req.method === 'POST') {
        const input = await body(req),
          id = match[1],
          requestId = req.headers['x-request-id'];
        if (typeof requestId !== 'string' || requestId.length < 8 || requestId.length > 100)
          throw new AppError('Identitas permintaan tidak valid.');
        db.exec('BEGIN IMMEDIATE');
        try {
          const previous = profile(id, user);
          const duplicate = db
            .prepare('SELECT actor_id FROM commands WHERE profile_id=? AND request_id=?')
            .get(id, requestId);
          if (duplicate) {
            if (duplicate.actor_id !== user.id)
              throw new AppError('Identitas permintaan tidak sesuai.', 409);
            db.exec('COMMIT');
            return json(res, 200, previous);
          }
          if (input.version !== previous.version)
            throw new AppError(
              'Data sudah berubah di perangkat lain. Muat ulang halaman untuk meninjau versi terbaru, lalu ulangi tindakanmu.',
              409,
            );
          const next = applyAction(previous.profile, input.action, user);
          db.prepare('UPDATE profiles SET data=?,version=version+1 WHERE id=?').run(
            JSON.stringify(next),
            id,
          );
          db.prepare('INSERT INTO commands VALUES(?,?,?)').run(id, requestId, user.id);
          db.exec('COMMIT');
          return json(res, 200, { profile: next, version: previous.version + 1 });
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
      throw new AppError('Halaman API tidak ditemukan.', 404);
    } catch (error) {
      if (!(error instanceof AppError)) console.error(error);
      return json(res, error.status || 500, {
        error: error.status ? error.message : 'Ada kendala pada server. Coba lagi sebentar.',
      });
    }
  };
}
