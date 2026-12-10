const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');

(async () => {
  const { Window } = await import('happy-dom');
  const { openDatabase } = await import('../server/database.js');
  const { createApi } = await import('../server/api.js');
  const { cash, dateKey, rupiah } = await import('../shared/money.js');
  const db = openDatabase(':memory:'),
    server = http.createServer(createApi(db));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'dist/metafile.json'), 'utf8'));
  const entry = Object.entries(meta.outputs).find(
    ([, value]) => value.entryPoint === 'src/main.jsx',
  )[0];
  const bundle = fs.readFileSync(path.join(root, entry), 'utf8');
  const windows = [],
    errors = [],
    expectedAuthResponses = [],
    evidence = [];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(condition, label) {
    for (let index = 0; index < 150; index++) {
      if (condition()) return;
      await wait(20);
    }
    throw Error('Timeout: ' + label);
  }
  async function createWindow(location = '/masuk') {
    const window = new Window({
      url: base + location,
      settings: {
        enableJavaScriptEvaluation: true,
        suppressInsecureJavaScriptEnvironmentWarning: true,
        disableJavaScriptFileLoading: true,
        disableCSSFileLoading: true,
      },
    });
    windows.push(window);
    window.console.error = (...args) => {
      const message = args.map(String).join(' ');
      if (/^(GET|POST) .*\/api\/auth\/(me|login) 401 \(Unauthorized\)$/.test(message))
        expectedAuthResponses.push(message);
      else errors.push(message);
    };
    window.addEventListener('error', (event) => errors.push(event.message));
    window.document.write(
      '<!doctype html><html lang="id"><head><title>MyUang test</title></head><body><div id="root"></div></body></html>',
    );
    window.eval(bundle);
    await until(() => window.document.querySelector('form'), 'login form');
    return window;
  }
  function button(window, text, container = window.document) {
    const element = [...container.querySelectorAll('button')].find(
      (button) => button.textContent.trim() === text,
    );
    assert.ok(element, 'Button: ' + text);
    return element;
  }
  function field(window, label, container = window.document) {
    const element = [...container.querySelectorAll('label')].find(
      (item) => item.textContent.trim() === label,
    );
    assert.ok(element, 'Field: ' + label);
    return container.querySelector('[id="' + element.htmlFor + '"]');
  }
  function set(window, input, value) {
    const prototype =
      input.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : input.tagName === 'SELECT'
          ? window.HTMLSelectElement.prototype
          : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, String(value));
    input.dispatchEvent(
      new window.Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }),
    );
  }
  async function fill(window, label, value, container) {
    set(window, field(window, label, container), value);
    await wait(10);
  }
  function submit(window, form) {
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  }
  async function route(window, href, heading) {
    const link = window.document.querySelector(`a[href="${href}"]`);
    assert.ok(link, href);
    link.click();
    await until(() => window.document.querySelector('h1')?.textContent.includes(heading), heading);
  }
  async function login(window, identity) {
    await fill(window, 'Email atau username', identity);
    await fill(window, 'Password', 'Demo123!');
    submit(window, window.document.querySelector('form'));
    await until(() => window.document.querySelector('.money-total'), 'dashboard after login');
  }
  const readProfile = (id) =>
    JSON.parse(db.prepare('SELECT data FROM profiles WHERE id=?').get(id).data);
  try {
    const child = await createWindow();
    assert.equal(child.document.querySelector('form').checkValidity(), false);
    evidence.push('Empty login form: required fields are invalid.');
    await fill(child, 'Email atau username', 'raka');
    await fill(child, 'Password', 'wrong');
    submit(child, child.document.querySelector('form'));
    await until(() => child.document.querySelector('[role="alert"]'), 'wrong password');
    evidence.push('Wrong password: server error appears in the login form.');
    child.document.querySelector('[aria-label="Tampilkan password"]').click();
    await wait(15);
    assert.equal(field(child, 'Password').type, 'text');
    child.document.querySelector('[aria-label="Sembunyikan password"]').click();
    await wait(15);
    assert.equal(field(child, 'Password').type, 'password');
    evidence.push('Password visibility: both states work.');
    child.document.querySelector('.demo-accounts').open = true;
    child.document.querySelectorAll('.demo-account')[1].click();
    await wait(20);
    assert.equal(field(child, 'Email atau username').value, 'raka');
    submit(child, child.document.querySelector('form'));
    await until(() => child.document.querySelector('.money-total'), 'demo login');
    assert.equal(cash(readProfile('raka')), 90000);
    evidence.push('Demo account selection and login: opens the child dashboard.');
    button(child, 'Catat uang', child.document.querySelector('.page-heading')).click();
    await until(() => child.document.querySelector('dialog[open]'), 'record dialog');
    let dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Nominal', 5000, dialog);
    await fill(child, 'Untuk apa? (opsional)', 'Roti UI', dialog);
    submit(child, dialog.querySelector('form'));
    await until(() => !child.document.querySelector('dialog[open]'), 'saved expense');
    assert.equal(cash(readProfile('raka')), 85000);
    evidence.push('Expense form: saves a real API record, closes, and updates cash.');
    await route(child, '/catatan', 'Catatan uang');
    const detail = child.document.querySelector('[aria-label="Detail catatan Roti UI"]');
    detail.click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    button(child, 'Edit catatan', dialog).click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Nominal', 10000, dialog);
    submit(child, dialog.querySelector('form'));
    await until(() => !child.document.querySelector('dialog[open]'), 'edited record');
    assert.equal(cash(readProfile('raka')), 80000);
    evidence.push('Record details and edit: recalculates cash.');
    child.document.querySelector('[aria-label="Detail catatan Roti UI"]').click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    button(child, 'Batalkan catatan', dialog).click();
    await wait(20);
    submit(child, dialog.querySelector('form'));
    await until(() => cash(readProfile('raka')) === 90000, 'void record');
    await until(() => child.document.querySelector('.toast'), 'undo toast');
    button(child, 'Urungkan', child.document.querySelector('.toast')).click();
    await until(() => cash(readProfile('raka')) === 80000, 'restored record');
    evidence.push('Cancellation confirmation and Undo: restore the individual record.');
    await fill(child, 'Cari catatan', 'not found');
    await until(
      () => child.document.body.textContent.includes('Belum ada catatan yang cocok'),
      'empty search',
    );
    await fill(child, 'Cari catatan', '');
    button(child, 'Masuk', child.document.querySelector('.filter-tabs')).click();
    await wait(20);
    assert.ok(child.document.body.textContent.includes('Belum ada catatan yang cocok'));
    button(child, 'Semua', child.document.querySelector('.filter-tabs')).click();
    evidence.push('History search and filters: render matching and empty states.');
    await route(child, '/target', 'Target impian');
    button(child, 'Tambah alokasi').click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Nominal', 10000, dialog);
    submit(child, dialog.querySelector('form'));
    await until(() => readProfile('raka').reserve === 40000, 'reserve saved');
    await until(() => !child.document.querySelector('dialog[open]'), 'reserve closed');
    button(child, 'Konfirmasi tersimpan').click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Nominal', 10000, dialog);
    dialog.querySelector('input[type="checkbox"]').click();
    submit(child, dialog.querySelector('form'));
    await until(() => readProfile('raka').goal.saved === 280000, 'saved money');
    assert.equal(cash(readProfile('raka')), 70000);
    evidence.push(
      'Target allocation and confirmed saving: require confirmation and update separate values.',
    );
    await route(child, '/rencana', 'Pikirkan sebelum membeli');
    await fill(child, 'Nama barang atau kegiatan', 'Buku UI');
    await fill(child, 'Nominal', 40000);
    submit(child, child.document.querySelector('.simulation-grid form'));
    await until(() => child.document.querySelector('.simulation-explanation'), 'simulation');
    button(child, 'Simpan untuk dibicarakan').click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Kenapa kamu menginginkannya? (opsional)', 'Untuk menggambar.', dialog);
    submit(child, dialog.querySelector('form'));
    await until(() => readProfile('raka').plans.length === 1, 'plan saved');
    assert.equal(cash(readProfile('raka')), 70000);
    evidence.push('Purchase simulation and saved plan: no money movement.');
    const parent = await createWindow();
    await login(parent, 'sari');
    await route(parent, '/diskusi', 'Ruang diskusi');
    await fill(parent, 'Hasil obrolan bersama', 'Kita rencanakan minggu depan.');
    submit(parent, parent.document.querySelector('.discussion-card form'));
    await until(() => readProfile('raka').plans[0].status === 'discussed', 'discussion saved');
    evidence.push(
      'Separate parent login and discussion: reads the child plan and stores the result.',
    );
    await route(parent, '/anggaran', 'Anggaran Raka');
    let moneyFields = parent.document.querySelectorAll('.money-input input');
    set(parent, moneyFields[0], 70000);
    await wait(20);
    submit(parent, parent.document.querySelector('.agreement-layout'));
    await until(() => readProfile('raka').budgets.Jajan === 70000, 'first budget save');
    set(parent, parent.document.querySelector('.money-input input'), 75000);
    await wait(20);
    submit(parent, parent.document.querySelector('.agreement-layout'));
    await until(() => readProfile('raka').budgets.Jajan === 75000, 'second budget save');
    evidence.push('Parent budget: two consecutive saves succeed without a stale form.');
    await route(parent, '/uang-saku', 'Rencana uang saku');
    await fill(parent, 'Tanggal pemberian berikutnya', dateKey());
    submit(parent, parent.document.querySelector('.two-column-page form'));
    await until(() => readProfile('raka').allowance.next === dateKey(), 'allowance schedule');
    assert.equal(cash(readProfile('raka')), 70000);
    await route(parent, '/beranda', 'Temani langkah');
    parent.document.querySelector('.allowance-confirm input').click();
    submit(parent, parent.document.querySelector('.allowance-confirm'));
    await until(() => cash(readProfile('raka')) === 220000, 'allowance receipt');
    evidence.push(
      'Allowance schedule: no cash change until explicit receipt; receipt advances the period.',
    );
    await route(parent, '/akun', 'Akun keluarga');
    button(parent, 'Tambah anak').click();
    await wait(20);
    dialog = parent.document.querySelector('dialog[open]');
    for (const [label, value] of [
      ['Nama anak', 'Anak UI'],
      ['Username', 'anak_ui'],
      ['Email', 'anak-ui@myuang.demo'],
      ['Password', 'Demo123!'],
    ])
      await fill(parent, label, value, dialog);
    submit(parent, dialog.querySelector('form'));
    await until(
      () => db.prepare('SELECT id FROM users WHERE username=?').get('anak_ui'),
      'new child account',
    );
    evidence.push('Add child: creates a profile and login account.');
    child.dispatchEvent(new child.Event('focus'));
    await until(
      () => child.document.body.textContent.includes('Kita rencanakan minggu depan.'),
      'cross-device foreground refresh',
    );
    evidence.push('Foreground refresh: child receives the parent discussion result.');
    await route(child, '/kebiasaan', 'Kebiasaan kecil');
    button(child, 'Aku sudah meninjau catatanku').click();
    await until(() => readProfile('raka').reviews.length === 1, 'daily review');
    await route(child, '/belajar', 'Belajar sebentar');
    await until(() => child.document.querySelector('.quiz-option'), 'quiz loaded');
    for (let index = 0; index < 3; index++) {
      child.document.querySelectorAll('.quiz-option')[index].click();
      await until(() => child.document.querySelector('.quiz-explanation'), 'quiz explanation');
      button(child, index === 2 ? 'Lihat hasil' : 'Pertanyaan berikutnya').click();
      await until(
        () =>
          index === 2
            ? child.document.querySelector('.quiz-finished')
            : readProfile('raka').quiz.index === index + 1,
        'next quiz question',
      );
      await wait(20);
    }
    assert.equal(readProfile('raka').quiz.score, 60);
    evidence.push(
      'Daily review and complete quiz: server state, scoring, explanations, and final result work.',
    );
    await route(child, '/laporan', 'Cerita uang');
    button(child, 'Bulan ini').click();
    await wait(20);
    assert.ok(child.document.querySelector('.report-breakdown'));
    evidence.push('Report period toggle: recomputes the report.');
    let csvBlob;
    const nativeAnchorClick = child.HTMLAnchorElement.prototype.click;
    child.HTMLAnchorElement.prototype.click = function () {
      if (!this.hasAttribute('download')) nativeAnchorClick.call(this);
    };
    child.URL.createObjectURL = (blob) => {
      csvBlob = blob;
      return 'blob:' + base + '/export-test';
    };
    child.URL.revokeObjectURL = () => {};
    button(child, 'Ekspor CSV').click();
    assert.ok(csvBlob && (await csvBlob.text()).includes('Tanggal'));
    evidence.push('CSV export: creates a nonempty CSV document from the displayed records.');
    await route(child, '/beranda', 'Halo, Raka');
    button(child, 'Catat uang', child.document.querySelector('.page-heading')).click();
    await until(() => child.document.querySelector('dialog[open]'), 'income dialog');
    dialog = child.document.querySelector('dialog[open]');
    button(child, 'Uang masuk', dialog).click();
    await wait(20);
    dialog.querySelectorAll('.quick-amounts button')[2].click();
    await wait(20);
    submit(child, dialog.querySelector('form'));
    await until(() => cash(readProfile('raka')) === 240000, 'income record');
    await until(() => !child.document.querySelector('dialog[open]'), 'income dialog closed');
    evidence.push('Income toggle and quick amount: save the selected nominal as money received.');
    button(child, 'Cocokkan uang').click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Uang yang sebenarnya ada', 235000, dialog);
    submit(child, dialog.querySelector('form'));
    await until(() => cash(readProfile('raka')) === 235000, 'reconciliation saved');
    await until(() => !child.document.querySelector('dialog[open]'), 'reconciliation closed');
    evidence.push('Reconcile form: records only the difference as a signed correction.');
    await route(child, '/target', 'Target impian');
    button(child, 'Sesuaikan alokasi').click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Nominal', 10000, dialog);
    submit(child, dialog.querySelector('form'));
    await until(() => readProfile('raka').reserve === 20000, 'reserve released');
    await until(() => !child.document.querySelector('dialog[open]'), 'release closed');
    button(child, 'Ubah target').click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    await fill(child, 'Nama target', 'Sepatu baru UI', dialog);
    await fill(child, 'Nominal target', 500000, dialog);
    await fill(child, 'Rencana menabung per minggu', 25000, dialog);
    submit(child, dialog.querySelector('form'));
    await until(() => readProfile('raka').goal.target === 500000, 'target changed');
    assert.equal(cash(readProfile('raka')), 235000);
    evidence.push('Release allocation and edit target: update the plan without moving money.');
    const cssOutput = meta.outputs[entry].cssBundle;
    const style = child.document.createElement('style');
    style.textContent = fs.readFileSync(path.join(root, cssOutput), 'utf8');
    child.document.head.append(style);
    for (const width of [320, 390, 760, 820, 1024, 1440]) {
      child.happyDOM.setViewport({ width, height: 900 });
      child.document.documentElement.style.width = width + 'px';
      const mobile = width <= 760;
      assert.equal(
        child.getComputedStyle(child.document.querySelector('.sidebar')).display,
        mobile ? 'none' : 'flex',
      );
      assert.equal(
        child.getComputedStyle(child.document.querySelector('.mobile-navigation')).display,
        mobile ? 'grid' : 'none',
      );
    }
    evidence.push(
      'CSS media states at 320/390/760/820/1024/1440px: sidebar and bottom navigation switch. This is not a layout screenshot check.',
    );
    await until(() => !child.document.querySelector('dialog[open]'), 'goal edit closed');
    await route(parent, '/beranda', 'Temani langkah');
    const select = parent.document.querySelector('.child-select select');
    set(parent, select, 'nadia');
    await until(
      () => parent.document.querySelector('h1')?.textContent.includes('Nadia'),
      'switch child',
    );
    assert.equal(cash(readProfile('nadia')), 210000);
    evidence.push('Parent child selector: opens Nadia independently of Raka records.');

    child.happyDOM.setViewport({ width: 390, height: 900 });
    child.document.documentElement.style.width = '390px';
    await route(child, '/beranda', 'Halo, Raka');
    const mobileNav = child.document.querySelector('.mobile-navigation');
    const [homeTab, scanTab] = mobileNav.children;
    // Happy DOM does not compute tab layout.
    homeTab.getBoundingClientRect = () => new child.DOMRect(10, 0, 40, 48);
    scanTab.getBoundingClientRect = () => new child.DOMRect(90, 0, 40, 48);
    function touch(target, type, clientX, clientY = 20) {
      target.dispatchEvent(
        new child.PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          pointerType: 'touch',
          isPrimary: true,
          clientX,
          clientY,
        }),
      );
    }
    function assertDragCleared() {
      assert.equal(mobileNav.hasAttribute('data-dragging'), false);
      assert.equal(mobileNav.style.getPropertyValue('--drag-tab'), '');
    }

    touch(homeTab, 'pointerdown', 30);
    touch(mobileNav, 'pointermove', 70);
    assert.equal(mobileNav.hasAttribute('data-dragging'), true);
    assert.equal(mobileNav.style.getPropertyValue('--drag-tab'), '0.5');
    assert.equal(child.location.pathname, '/beranda');
    touch(mobileNav, 'pointerup', 100);
    await until(() => scanTab.getAttribute('aria-current') === 'page', 'swipe to scanner');
    assert.equal(child.location.pathname, '/pindai-qr');
    assert.equal(child.document.querySelector('input[capture]'), null);
    assertDragCleared();

    touch(scanTab, 'pointerdown', 110);
    touch(mobileNav, 'pointermove', 40);
    assert.equal(mobileNav.hasAttribute('data-dragging'), true);
    touch(mobileNav, 'pointercancel', 40);
    assert.equal(child.location.pathname, '/pindai-qr');
    assertDragCleared();

    touch(homeTab, 'pointerdown', 30);
    touch(mobileNav, 'pointermove', 31, 60);
    touch(mobileNav, 'pointerup', 31, 60);
    assert.equal(child.location.pathname, '/pindai-qr');
    assertDragCleared();

    touch(scanTab, 'pointerdown', 110);
    touch(mobileNav, 'pointermove', 112, 29);
    touch(mobileNav, 'pointermove', 133, 32);
    assert.equal(mobileNav.hasAttribute('data-dragging'), true);
    assert.equal(child.location.pathname, '/pindai-qr');
    touch(mobileNav, 'pointerup', 133, 32);
    await until(() => child.location.pathname === '/dompet', 'short diagonal swipe to wallet');
    assertDragCleared();
    evidence.push(
      'Mobile navigation: drag follows touch, accepts short diagonal swipes, and clears on cancellation.',
    );

    const more = child.document.querySelector('[aria-label="Buka menu lainnya"]');
    more.click();
    await until(() => child.document.querySelector('dialog.menu-dialog[open]'), 'more menu');
    child.document.querySelector('dialog.menu-dialog').dispatchEvent(new child.Event('cancel'));
    await until(
      () => !child.document.querySelector('dialog.menu-dialog[open]'),
      'menu cancellation',
    );
    evidence.push('More menu: opens and closes through the native dialog cancel event.');
    await route(child, '/akun', 'Akunmu');
    button(child, 'Ubah foto profil', child.document.querySelector('.account-profile')).click();
    await until(() => child.document.querySelector('dialog.avatar-editor[open]'), 'avatar editor');
    dialog = child.document.querySelector('dialog[open]');
    const choices = '.avatar-editor-grid button[aria-pressed]';
    assert.equal(dialog.querySelectorAll(choices).length, 9);
    assert.equal(button(child, 'Simpan', dialog).disabled, true);
    const nextMascot = dialog.querySelector(choices + '[aria-pressed="false"]');
    nextMascot.click();
    await until(() => nextMascot.getAttribute('aria-pressed') === 'true', 'mascot selection');
    const choiceLabel = nextMascot.textContent;
    submit(child, dialog.querySelector('form'));
    await until(() => !child.document.querySelector('dialog[open]'), 'avatar saved');
    button(child, 'Ubah foto profil', child.document.querySelector('.account-profile')).click();
    await until(() => child.document.querySelector('dialog.avatar-editor[open]'), 'reopen avatar');
    dialog = child.document.querySelector('dialog[open]');
    assert.equal(dialog.querySelector(choices + '[aria-pressed="true"]').textContent, choiceLabel);
    button(child, 'Batal', dialog).click();
    await until(() => !child.document.querySelector('dialog[open]'), 'avatar editor closed');
    evidence.push('Avatar editor: shows nine mascots, saves a choice, and keeps it selected.');
    button(child, 'Keluar akun', child.document.querySelector('.account-profile')).click();
    await wait(20);
    dialog = child.document.querySelector('dialog[open]');
    submit(child, dialog.querySelector('form'));
    await until(() => child.document.querySelector('.login-layout'), 'logout');
    evidence.push('Confirmed logout: returns to the login page.');

    const demoParent = await createWindow();
    await route(demoParent, '/daftar', 'Buat akun keluarga');
    for (const [label, value] of Object.entries({
      'Nama keluarga': 'Keluarga Kantin',
      'Nama orang tua': 'Ibu Demo',
      Username: 'ibudemo',
      Email: 'ibudemo@myuang.demo',
      Password: 'Demo123!',
    }))
      await fill(demoParent, label, value);
    submit(demoParent, demoParent.document.querySelector('form'));
    await until(
      () => demoParent.document.querySelector('h1')?.textContent.includes('Halo, Ibu Demo'),
      'new family home',
    );
    await route(demoParent, '/akun', 'Akun keluarga');
    button(demoParent, 'Tambah anak').click();
    await until(() => demoParent.document.querySelector('dialog[open] form'), 'create child form');
    dialog = demoParent.document.querySelector('dialog[open]');
    for (const [label, value] of Object.entries({
      'Nama anak': 'Dina',
      Usia: 12,
      Username: 'dinademo',
      Email: 'dinademo@myuang.demo',
      Password: 'Demo123!',
    }))
      await fill(demoParent, label, value, dialog);
    submit(demoParent, dialog.querySelector('form'));
    await until(
      () => demoParent.document.querySelector('.family-list')?.textContent.includes('Dina'),
      'new child',
    );
    await route(demoParent, '/dompet', 'Dompet');
    await until(
      () => demoParent.document.querySelector('.demo-wallet-column form'),
      'demo transfer form',
    );
    await fill(demoParent, 'Uang saku untuk Dina', 100000);
    submit(demoParent, demoParent.document.querySelector('.demo-wallet-column form'));
    await until(
      () =>
        demoParent.document.querySelector('.demo-history')?.textContent.includes(rupiah(100000)),
      'transferred amount',
    );
    await route(demoParent, '/kantin', 'Buat QR Demo');
    submit(demoParent, demoParent.document.querySelector('.page-content form'));
    await until(
      () => demoParent.document.querySelector('.demo-invoice-display code'),
      'QR created',
    );
    const code = demoParent.document.querySelector('.demo-invoice-display code').textContent;
    assert.match(
      demoParent.document.querySelector('.demo-invoice-display img').src,
      /^data:image\/gif;base64,/,
    );

    const paymentLink = '/pindai-qr#qr=MYUANG%3A' + code.replace('-', '');
    const fromCamera = await createWindow(paymentLink);
    await until(() => fromCamera.location.pathname === '/masuk', 'payment link leads to login');
    await fill(fromCamera, 'Email atau username', 'dinademo');
    await fill(fromCamera, 'Password', 'Demo123!');
    submit(fromCamera, fromCamera.document.querySelector('form'));
    await until(
      () =>
        fromCamera.document.querySelector('.demo-pay-card h2')?.textContent ===
        'Periksa pembayaran',
      'linked invoice after login',
    );
    assert.equal(fromCamera.location.hash, '');

    const demoChild = await createWindow();
    const qr = require('qrcode-generator')(0, 'M');
    qr.addData(base + paymentLink);
    qr.make();
    const scale = 8;
    const side = (qr.getModuleCount() + 8) * scale;
    const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
    for (let row = 0; row < qr.getModuleCount(); row++) {
      for (let column = 0; column < qr.getModuleCount(); column++) {
        if (!qr.isDark(row, column)) continue;
        for (let y = 0; y < scale; y++) {
          for (let x = 0; x < scale; x++) {
            const offset = 4 * (((row + 4) * scale + y) * side + (column + 4) * scale + x);
            pixels.fill(0, offset, offset + 3);
          }
        }
      }
    }
    let cameraStopped = false;
    const stream = new demoChild.MediaStream();
    stream.getTracks = () => [
      {
        stop: () => {
          cameraStopped = true;
        },
      },
    ];
    Object.defineProperty(demoChild.navigator, 'mediaDevices', {
      value: { getUserMedia: async () => stream },
    });
    Object.defineProperty(demoChild.navigator, 'maxTouchPoints', { value: 1 });
    demoChild.HTMLMediaElement.prototype.play = async () => {};
    for (const [key, value] of Object.entries({
      videoWidth: side,
      videoHeight: side,
      readyState: 4,
    }))
      Object.defineProperty(demoChild.HTMLVideoElement.prototype, key, { value });
    const blankFrame = new Uint8ClampedArray(pixels.length).fill(255);
    let framesRead = 0;
    demoChild.HTMLCanvasElement.prototype.getContext = function () {
      return {
        canvas: this,
        drawImage() {},
        getImageData() {
          framesRead += 1;
          return { data: framesRead < 3 ? blankFrame : pixels };
        },
      };
    };
    await login(demoChild, 'dinademo');
    await route(demoChild, '/pindai-qr', 'Pindai QR');
    await until(
      () =>
        demoChild.document.querySelector('.demo-pay-card h2')?.textContent === 'Periksa pembayaran',
      'decoded QR checkout',
    );
    assert.equal(cameraStopped, true);
    assert.match(
      demoChild.document.querySelector('.demo-pay-card').textContent,
      /Kantin Sekolah.*Rp\s*15\.000/s,
    );
    submit(demoChild, demoChild.document.querySelector('.demo-pay-card form'));
    await until(
      () => demoChild.document.querySelector('.demo-receipt')?.textContent.includes(rupiah(85000)),
      'QR receipt and remaining balance',
    );
    await until(
      () =>
        demoParent.document.querySelector('.demo-invoice-display h2')?.textContent ===
        'Transaksi berhasil',
      'QR creator receives payment confirmation',
    );
    assert.equal(demoParent.document.querySelector('.demo-invoice-display img'), null);
    await route(demoChild, '/dompet', 'Dompet');
    await until(
      () =>
        demoChild.document.querySelector('.demo-history')?.textContent.includes('Kantin Sekolah'),
      'child payment history',
    );
    await route(demoParent, '/dompet', 'Dompet');
    await until(
      () =>
        demoParent.document.querySelector('.demo-history')?.textContent.includes('Kantin Sekolah'),
      'parent payment history',
    );
    assert.match(
      demoParent.document.querySelector('.demo-balance-panel').textContent,
      /Dina.*Rp\s*85\.000/s,
    );
    evidence.push(
      'Family registration, Rp100.000 transfer, a QR payment link through login, automatic camera scanning on touch devices, Rp15.000 payment, and consistent history in both roles.',
    );
    await route(demoParent, '/kantin', 'Buat QR Demo');
    await fill(demoParent, 'Jenis QR', 'open');
    submit(demoParent, demoParent.document.querySelector('.page-content form'));
    await until(() => demoParent.document.querySelector('.demo-invoice-display code'), 'open QR');
    const openCode = demoParent.document.querySelector('.demo-invoice-display code').textContent;
    button(fromCamera, 'Ganti kode').click();
    await until(() => fromCamera.document.querySelector('.demo-code-form'), 'code entry');
    await fill(fromCamera, 'Kode pendek', openCode);
    submit(fromCamera, fromCamera.document.querySelector('.demo-code-form'));
    await until(() => fromCamera.document.querySelector('.money-input'), 'open QR amount entry');
    assert.equal(field(fromCamera, 'Nominal pembayaran').value, '');
    await fill(fromCamera, 'Nominal pembayaran', 12500);
    submit(fromCamera, fromCamera.document.querySelector('.demo-pay-card form'));
    await until(
      () => fromCamera.document.querySelector('.demo-receipt')?.textContent.includes(rupiah(72500)),
      'open QR remaining balance',
    );
    await until(
      () =>
        demoParent.document.querySelector('.demo-invoice-display strong')?.textContent ===
        rupiah(12500),
      'merchant receives payer-entered amount',
    );
    evidence.push('Open QR accepts the payer-entered Rp12.500 and confirms it to the merchant.');
    assert.deepEqual(errors, []);
    evidence.push('No React runtime errors captured during these DOM flows.');
    fs.mkdirSync(path.join(root, 'test-results'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'test-results/ui-flow.json'),
      JSON.stringify(
        {
          runner: 'happy-dom with a real HTTP API and isolated in-memory SQLite database',
          visualBrowserVerification: false,
          checks: evidence,
        },
        null,
        2,
      ),
    );
    console.log(evidence.map((item) => 'PASS: ' + item).join('\n'));
  } finally {
    for (const window of windows) await window.happyDOM.abort();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
