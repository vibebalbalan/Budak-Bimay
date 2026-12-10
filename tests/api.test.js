import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { openDatabase, verifyPassword } from '../server/database.js';
import { createApi } from '../server/api.js';
import { cash, dateKey } from '../shared/money.js';
import { paymentQrPayload } from '../shared/paymentQr.js';
const mascotIds = ['fox', 'rabbit', 'cat', 'bear', 'frog', 'panda', 'penguin', 'dog', 'capybara'];
const pngPixel =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRs0AAAAASUVORK5CYII=';
let db, server, base;
before(async () => {
  db = openDatabase(':memory:');
  server = http.createServer(createApi(db));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});
async function request(path, { method = 'GET', body, auth, requestId, origin } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Cookie: auth.cookie, 'X-CSRF-Token': auth.csrf } : {}),
      ...(requestId ? { 'X-Request-Id': requestId } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers.get('set-cookie'),
  };
}
async function login(identity) {
  const result = await request('/api/auth/login', {
    method: 'POST',
    body: { identity, password: 'Demo123!' },
  });
  assert.equal(result.status, 200);
  return { cookie: result.cookie.split(';')[0], csrf: result.data.csrf, user: result.data.user };
}
test('Protected data requires login; wrong credentials are rejected', async () => {
  assert.equal((await request('/api/profiles/raka')).status, 401);
  assert.equal(
    (
      await request('/api/auth/login', {
        method: 'POST',
        body: { identity: 'raka', password: 'wrong' },
      })
    ).status,
    401,
  );
});
test('Login accepts email or username, returns no password, and creates an HttpOnly session', async () => {
  const result = await request('/api/auth/login', {
    method: 'POST',
    body: { identity: 'SARI@MYUANG.DEMO', password: 'Demo123!', remember: true },
  });
  assert.equal(result.status, 200);
  assert.match(result.cookie, /HttpOnly/);
  assert.match(result.cookie, /Max-Age/);
  assert.equal(result.data.user.role, 'parent');
  assert.equal(result.data.children.length, 2);
  assert.equal('password_hash' in result.data.user, false);
  assert.ok(
    verifyPassword(
      'Demo123!',
      db.prepare('SELECT password_hash FROM users WHERE id=?').get('raka').password_hash,
    ),
  );
});
test('Child cannot read a sibling profile or run a parent-only action', async () => {
  const auth = await login('raka');
  assert.equal((await request('/api/profiles/nadia', { auth })).status, 403);
  const profile = (await request('/api/profiles/raka', { auth })).data;
  const result = await request('/api/profiles/raka/actions', {
    method: 'POST',
    auth,
    requestId: randomUUID(),
    body: { version: profile.version, action: { type: 'budget', values: {} } },
  });
  assert.equal(result.status, 403);
});
test('A command retry never creates duplicate expense and stale writes are rejected', async () => {
  const auth = await login('raka'),
    before = (await request('/api/profiles/raka', { auth })).data,
    requestId = randomUUID();
  const input = {
    version: before.version,
    action: {
      type: 'record',
      kind: 'expense',
      amount: 5000,
      category: 'Jajan',
      note: 'API test',
      date: dateKey(),
    },
  };
  const first = await request('/api/profiles/raka/actions', {
    method: 'POST',
    auth,
    requestId,
    body: input,
  });
  assert.equal(first.status, 200);
  assert.equal(cash(first.data.profile), cash(before.profile) - 5000);
  const retry = await request('/api/profiles/raka/actions', {
    method: 'POST',
    auth,
    requestId,
    body: input,
  });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.version, first.data.version);
  assert.equal(retry.data.profile.records.length, first.data.profile.records.length);
  const stale = await request('/api/profiles/raka/actions', {
    method: 'POST',
    auth,
    requestId: randomUUID(),
    body: input,
  });
  assert.equal(stale.status, 409);
});
test('Parent sees a child update through a separate authenticated session', async () => {
  const auth = await login('sari');
  const result = await request('/api/profiles/raka', { auth });
  assert.equal(result.status, 200);
  assert.equal(result.data.profile.records[0].note, 'API test');
});
test('CSRF, cross-origin writes and logout invalidate unsafe access', async () => {
  const auth = await login('raka');
  assert.equal(
    (await request('/api/auth/logout', { method: 'POST', auth: { ...auth, csrf: 'bad' } })).status,
    403,
  );
  assert.equal(
    (await request('/api/auth/logout', { method: 'POST', auth, origin: 'http://other.example' }))
      .status,
    403,
  );
  assert.equal((await request('/api/auth/logout', { method: 'POST', auth })).status, 200);
  assert.equal((await request('/api/auth/me', { auth })).status, 401);
});
test('Only a parent can create a child, and the new account can sign in', async () => {
  const child = await login('raka');
  assert.equal(
    (await request('/api/children', { method: 'POST', auth: child, body: {} })).status,
    403,
  );
  const parent = await login('sari');
  const values = {
    name: 'Anak Uji',
    username: 'anak_uji',
    email: 'uji@myuang.demo',
    password: 'Demo123!',
    age: 13,
  };
  const created = await request('/api/children', { method: 'POST', auth: parent, body: values });
  assert.equal(created.status, 201);
  const newUser = await login('anak_uji');
  assert.equal(newUser.user.childId, created.data.id);
  assert.ok(mascotIds.includes(newUser.user.avatar.mascot));
  assert.equal(newUser.user.avatar.photoUrl, null);
  assert.deepEqual(
    created.data.children.find(({ id }) => id === created.data.id).avatar,
    newUser.user.avatar,
  );
  const profile = (await request('/api/profiles/' + created.data.id, { auth: newUser })).data;
  assert.equal(cash(profile.profile), 0);
  assert.equal(profile.profile.records.length, 0);
  assert.equal(
    (await request('/api/children', { method: 'POST', auth: parent, body: values })).status,
    409,
  );
});

test('Only granted demo admins can add spendable parent balance, once per request', async () => {
  async function registerParent(username) {
    const result = await request('/api/auth/register', {
      method: 'POST',
      body: {
        familyName: 'Keluarga Uji Admin',
        name: username,
        username,
        email: username + '@myuang.demo',
        password: 'AdminTest123!',
        canTopUp: true,
      },
    });
    assert.equal(result.status, 201);
    assert.equal(result.data.user.canTopUp, false);
    return { cookie: result.cookie.split(';')[0], csrf: result.data.csrf, user: result.data.user };
  }
  const admin = await registerParent('admin_uji');
  const parent = await registerParent('ortu_uji_admin');
  const publicParent = await login('sari');
  const child = await login('raka');
  const parentsPath = '/api/admin/parents';
  const topupsPath = '/api/admin/topups';
  const balanceBefore = (await request('/api/demo/wallet', { auth: parent })).data.wallet.balance;
  const topup = {
    method: 'POST',
    requestId: randomUUID(),
    body: { parentId: parent.user.id, amount: 50_000 },
  };

  assert.equal((await request(parentsPath)).status, 401);
  assert.equal((await request(topupsPath, topup)).status, 401);
  for (const auth of [admin, parent, publicParent, child]) {
    assert.equal((await request(parentsPath, { auth })).status, 403);
    assert.equal((await request(topupsPath, { ...topup, auth })).status, 403);
  }

  db.prepare('INSERT INTO demo_admins(user_id) VALUES(?)').run(admin.user.id);
  const session = await request('/api/auth/me', { auth: admin });
  assert.equal(session.data.user.canTopUp, true);
  const listed = await request(parentsPath, { auth: admin });
  assert.equal(listed.status, 200);
  assert.deepEqual(
    listed.data.parents.find(({ id }) => id === parent.user.id),
    {
      id: parent.user.id,
      name: parent.user.name,
      username: parent.user.username,
      balance: balanceBefore,
    },
  );
  assert.ok(!listed.data.parents.some(({ id }) => id === child.user.id));

  const command = { ...topup, auth: admin };
  assert.equal(
    (await request(topupsPath, { ...command, auth: { ...admin, csrf: 'bad' } })).status,
    403,
  );
  assert.equal((await request(topupsPath, { ...command, requestId: undefined })).status, 400);
  assert.equal(
    (await request(topupsPath, { ...command, body: { ...command.body, amount: 1.5 } })).status,
    400,
  );
  assert.equal(
    (await request(topupsPath, { ...command, body: { ...command.body, parentId: child.user.id } }))
      .status,
    404,
  );

  const [transfer, replay] = await Promise.all([
    request(topupsPath, command),
    request(topupsPath, command),
  ]);
  assert.equal(transfer.status, 200);
  assert.equal(replay.status, 200);
  assert.ok(transfer.data.id);
  assert.deepEqual(replay.data, transfer.data);
  assert.equal(transfer.data.parentId, parent.user.id);
  assert.equal(transfer.data.amount, 50_000);
  assert.equal(transfer.data.balanceAfter, balanceBefore + transfer.data.amount);
  assert.equal(
    (await request(topupsPath, { ...command, body: { ...command.body, amount: 10_000 } })).status,
    409,
  );
  assert.equal(
    (await request('/api/demo/wallet', { auth: parent })).data.wallet.balance,
    transfer.data.balanceAfter,
  );

  const childResult = await request('/api/children', {
    method: 'POST',
    auth: parent,
    body: {
      name: 'Anak Top Up',
      username: 'anak_topup',
      email: 'anak-topup@myuang.demo',
      password: 'Demo123!',
      age: 12,
    },
  });
  assert.equal(childResult.status, 201);
  const allowance = await request('/api/demo/allowance', {
    method: 'POST',
    auth: parent,
    body: { childId: childResult.data.id, amount: balanceBefore + 10_000 },
    requestId: randomUUID(),
  });
  assert.equal(allowance.status, 200);
  assert.equal(allowance.data.balanceAfter, 40_000);

  db.prepare('DELETE FROM demo_admins WHERE user_id=?').run(admin.user.id);
  assert.equal((await request(parentsPath, { auth: admin })).status, 403);
  assert.equal((await request(topupsPath, command)).status, 403);
});

test('A new family can send demo allowance and pay one QR exactly once across separate sessions', async () => {
  const registration = await request('/api/auth/register', {
    method: 'POST',
    body: {
      familyName: 'Keluarga QR',
      name: 'Orang Tua QR',
      username: 'orangtua_qr',
      email: 'ortu-qr@myuang.demo',
      password: 'Demo123!',
    },
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.data.familyName, 'Keluarga QR');
  assert.deepEqual(registration.data.children, []);
  assert.ok(mascotIds.includes(registration.data.user.avatar.mascot));
  const parent = {
    cookie: registration.cookie.split(';')[0],
    csrf: registration.data.csrf,
    user: registration.data.user,
  };
  const childResult = await request('/api/children', {
    method: 'POST',
    auth: parent,
    body: {
      name: 'Anak QR',
      username: 'anak_qr',
      email: 'anak-qr@myuang.demo',
      age: 12,
      password: 'Demo123!',
    },
  });
  assert.equal(childResult.status, 201);
  const child = await login('anak_qr');
  const outsider = await login('raka');
  const childId = childResult.data.id;
  const send = {
    method: 'POST',
    auth: parent,
    requestId: randomUUID(),
    body: { childId, amount: 100_000 },
  };
  assert.equal((await request('/api/demo/allowance', { ...send, auth: child })).status, 403);
  assert.equal(
    (await request('/api/demo/allowance', { ...send, body: { childId: 'raka', amount: 100_000 } }))
      .status,
    403,
  );
  const transfer = await request('/api/demo/allowance', send);
  assert.equal(transfer.status, 200);
  assert.equal(transfer.data.balanceAfter, 150_000);
  assert.equal((await request('/api/demo/allowance', send)).data.id, transfer.data.id);
  assert.equal(
    (await request('/api/demo/allowance', { ...send, body: { childId, amount: 500 } })).status,
    409,
  );

  const invoiceInput = { method: 'POST', auth: parent, body: { amount: 15_000 } };
  const invoice = await request('/api/demo/invoice', invoiceInput);
  assert.equal(invoice.status, 201);
  const { code } = invoice.data;
  const qrPayload = paymentQrPayload(code);
  const lookupPath = (value) => '/api/demo/invoice?code=' + encodeURIComponent(value);
  const lookup = lookupPath(qrPayload);
  assert.equal(qrPayload, 'MYUANG:' + code);
  assert.equal((await request(lookup, { auth: outsider })).status, 404);
  for (const value of [qrPayload, 'MYUANG-DEMO:' + code, code.replace(/(.{5})(.{5})/, '$1-$2')]) {
    const found = await request(lookupPath(value), { auth: child });
    assert.equal(found.status, 200);
    assert.equal(found.data.code, code);
    assert.equal(found.data.amount, 15_000);
  }
  const invalid = await request(lookupPath('QRIS:' + code), { auth: child });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.error, 'Kode pembayaran tidak valid.');
  const pay = {
    method: 'POST',
    auth: child,
    requestId: randomUUID(),
    body: { code: qrPayload, amount: 1 },
  };
  const paymentRequests = [pay, { ...pay, requestId: randomUUID() }];
  const responses = await Promise.all(
    paymentRequests.map((input) => request('/api/demo/payment', input)),
  );
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
  const winningIndex = responses.findIndex(({ status }) => status === 200);
  const paid = responses[winningIndex];
  assert.equal(
    (await request('/api/demo/payment', paymentRequests[winningIndex])).data.id,
    paid.data.id,
  );
  assert.equal(paid.data.amount, 15_000);
  assert.equal(paid.data.balanceAfter, 85_000);
  assert.equal((await request(lookup, { auth: child })).status, 409);

  const parentView = await request('/api/demo/wallet?child=' + childId, { auth: parent });
  const childView = await request('/api/demo/wallet', { auth: child });
  assert.equal(parentView.data.child.balance, 85_000);
  assert.equal(childView.data.wallet.balance, 85_000);
  assert.deepEqual(parentView.data.transactions, childView.data.transactions);
  assert.equal(childView.data.transactions.length, 2);
  assert.equal(
    db.prepare("SELECT balance FROM demo_wallets WHERE label='Kantin Sekolah'").get().balance,
    15_000,
  );
  const original = await request('/api/profiles/' + childId, { auth: child });
  assert.equal(cash(original.data.profile), 0);

  const expensive = await request('/api/demo/invoice', {
    ...invoiceInput,
    body: { amount: 90_000 },
  });
  const tooMuch = await request('/api/demo/payment', {
    ...pay,
    requestId: randomUUID(),
    body: { code: expensive.data.code },
  });
  assert.equal(tooMuch.status, 422);
  const stillOpen = await request('/api/demo/invoice?code=' + expensive.data.code, { auth: child });
  assert.equal(stillOpen.status, 200);
  db.prepare('UPDATE demo_invoices SET expires_at=0 WHERE code=?').run(expensive.data.code);
  assert.equal(
    (await request('/api/demo/invoice?code=' + expensive.data.code, { auth: child })).status,
    410,
  );
  assert.equal((await request('/api/demo/wallet', { auth: child })).data.wallet.balance, 85_000);
  const reserve = await request('/api/demo/reserve', {
    method: 'POST',
    auth: child,
    body: { amount: 25_000 },
  });
  assert.equal(reserve.data.reserved, 25_000);
  const later = await request('/api/demo/invoice', { ...invoiceInput, body: { amount: 70_000 } });
  const spendingReserve = await request('/api/demo/payment', {
    ...pay,
    requestId: randomUUID(),
    body: { code: later.data.code },
  });
  assert.equal(spendingReserve.status, 200);
  assert.equal((await request('/api/demo/wallet', { auth: child })).data.wallet.reserved, 15_000);
});

test('An open demo QR uses the payer amount and can only be paid once', async () => {
  const parent = await login('sari');
  const child = await login('raka');
  const transfer = await request('/api/demo/allowance', {
    method: 'POST',
    auth: parent,
    requestId: randomUUID(),
    body: { childId: 'raka', amount: 20_000 },
  });
  assert.equal(transfer.status, 200);

  const invoice = await request('/api/demo/invoice', {
    method: 'POST',
    auth: parent,
    body: { amountMode: 'open' },
  });
  assert.equal(invoice.status, 201);
  assert.equal(invoice.data.amount, null);
  const { code } = invoice.data;
  const lookup = await request('/api/demo/invoice?code=' + code, { auth: child });
  assert.equal(lookup.status, 200);
  assert.equal(lookup.data.amount, null);

  const pay = (amount, requestId = randomUUID()) =>
    request('/api/demo/payment', {
      method: 'POST',
      auth: child,
      requestId,
      body: { code, amount },
    });
  for (const amount of [undefined, null, 0, -1, 1.5, '1000']) {
    assert.equal((await pay(amount)).status, 400);
  }
  assert.equal((await pay(20_001)).status, 422);

  const requestIds = [randomUUID(), randomUUID()];
  const amounts = [7_321, 8_765];
  const results = await Promise.all(amounts.map((amount, index) => pay(amount, requestIds[index])));
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
  const winner = results.findIndex(({ status }) => status === 200);
  const amount = amounts[winner];
  assert.equal(results[winner].data.amount, amount);
  assert.equal(results[winner].data.balanceAfter, 20_000 - amount);
  assert.deepEqual((await pay(amount, requestIds[winner])).data, results[winner].data);
  assert.equal((await pay(amount - 1, requestIds[winner])).status, 409);

  const status = await request('/api/demo/invoice/status?code=' + code, { auth: parent });
  assert.equal(status.status, 200);
  assert.deepEqual(status.data, { status: 'paid', amount });
  const wallet = await request('/api/demo/wallet', { auth: child });
  assert.equal(wallet.data.wallet.balance, 20_000 - amount);
  assert.equal(wallet.data.transactions.find(({ kind }) => kind === 'payment').amount, amount);
});

test('A personal avatar stays selected across sessions and replacing a photo with a mascot removes it', async () => {
  const child = await login('raka');
  const sibling = await login('nadia');
  const parent = await login('sari');
  const outsider = await request('/api/auth/register', {
    method: 'POST',
    body: {
      familyName: 'Keluarga Avatar',
      name: 'Orang Tua Avatar',
      username: 'orangtua_avatar',
      email: 'ortu-avatar@myuang.demo',
      password: 'Demo123!',
    },
  });
  assert.equal(outsider.status, 201);
  const defaultAvatar = child.user.avatar;
  assert.ok(mascotIds.includes(defaultAvatar.mascot));
  assert.equal(defaultAvatar.photoUrl, null);
  assert.deepEqual((await login('raka')).user.avatar, defaultAvatar);

  const chooseAvatar = (body) =>
    request('/api/account/avatar', { method: 'PUT', auth: child, body });
  const mascot = mascotIds.find((id) => id !== defaultAvatar.mascot);
  const selected = await chooseAvatar({ mascot });
  assert.equal(selected.status, 200);
  assert.deepEqual(selected.data.avatar, { mascot, photoUrl: null });

  const uploaded = await chooseAvatar({ photo: 'data:image/png;base64,' + pngPixel });
  assert.equal(uploaded.status, 200);
  const avatar = uploaded.data.avatar;
  assert.equal(avatar.mascot, mascot);
  assert.match(avatar.photoUrl, /^\/api\/avatars\/raka(?:\?|$)/);
  assert.deepEqual((await login('raka')).user.avatar, avatar);
  const parentView = await request('/api/auth/me', { auth: parent });
  assert.deepEqual(parentView.data.children.find(({ id }) => id === 'raka').avatar, avatar);

  function getPhoto(auth) {
    return fetch(base + avatar.photoUrl, { headers: auth ? { Cookie: auth.cookie } : {} });
  }
  for (const auth of [child, parent]) {
    const response = await getPhoto(auth);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(pngPixel, 'base64'));
  }
  assert.equal((await getPhoto()).status, 401);
  for (const auth of [sibling, { cookie: outsider.cookie.split(';')[0] }]) {
    assert.equal((await getPhoto(auth)).status, 403);
  }

  const replacement = await chooseAvatar({ mascot: defaultAvatar.mascot });
  assert.equal(replacement.status, 200);
  assert.deepEqual(replacement.data.avatar, defaultAvatar);
  assert.deepEqual(
    (await request('/api/auth/me', { auth: child })).data.user.avatar,
    defaultAvatar,
  );
  assert.equal((await getPhoto(child)).status, 404);
});

test('Avatar updates require authorization and reject unsupported or oversized files', async () => {
  const auth = await login('nadia');
  const update = (body, session = auth) =>
    request('/api/account/avatar', { method: 'PUT', auth: session, body });
  assert.equal((await update({ mascot: 'fox' }, null)).status, 401);
  assert.equal((await update({ mascot: 'fox' }, { ...auth, csrf: 'bad' })).status, 403);
  for (const body of [
    { mascot: 'unknown' },
    { photo: 'https://example.com/avatar.png' },
    { photo: 'data:image/svg+xml;base64,PHN2Zy8+' },
    { photo: 'data:image/png;base64,SGVsbG8=' },
    { mascot: 'fox', photo: 'data:image/png;base64,' + pngPixel },
  ]) {
    assert.equal((await update(body)).status, 400);
  }
  const tooLarge = `data:image/png;base64,${Buffer.alloc(512 * 1024 + 1).toString('base64')}`;
  assert.equal((await update({ photo: tooLarge })).status, 413);
  assert.deepEqual((await login('nadia')).user.avatar, auth.user.avatar);
});
