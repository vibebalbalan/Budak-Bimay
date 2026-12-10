import { useState } from 'react';
import { Eye, EyeOff, Check, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Link, useRouter } from '../lib/router';
import { paymentCodeFromHash, paymentPath } from '../lib/paymentQr';
import { Button, Field, FormError, useSubmit } from '../components/ui';
import { Wordmark } from '../components/Layout';
import { Avatar } from '../components/Avatar';
const accounts = [
  { username: 'sari', name: 'Orang tua', detail: 'Ibu Sari' },
  { username: 'raka', name: 'Anak', detail: 'Raka, 12 tahun' },
  { username: 'nadia', name: 'Anak', detail: 'Nadia, 15 tahun' },
];
function Register() {
  const { register } = useApp();
  const { navigate } = useRouter();
  const [values, setValues] = useState({
    familyName: '',
    name: '',
    username: '',
    email: '',
    password: '',
  });
  const change = (key) => (event) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));
  const state = useSubmit(async () => {
    await register(values);
    navigate('/beranda', true);
  });
  return (
    <main className="register-page">
      <div className="login-form-wrap">
        <header>
          <Wordmark />
          <h1>Buat akun keluarga</h1>
          <p>Buat akun orang tua, lalu tambahkan akun anak dari Akun keluarga.</p>
        </header>
        <form onSubmit={state.submit} className="form-stack">
          <fieldset disabled={state.pending}>
            <Field
              label="Nama keluarga"
              value={values.familyName}
              onChange={change('familyName')}
              maxLength={60}
              required
            />
            <Field
              label="Nama orang tua"
              value={values.name}
              onChange={change('name')}
              maxLength={60}
              required
            />
            <Field
              label="Username"
              value={values.username}
              onChange={change('username')}
              minLength={3}
              maxLength={25}
              pattern="[a-zA-Z0-9_]{3,25}"
              autoComplete="username"
              required
            />
            <Field
              label="Email"
              type="email"
              value={values.email}
              onChange={change('email')}
              autoComplete="email"
              maxLength={120}
              required
            />
            <Field
              label="Password"
              type="password"
              value={values.password}
              onChange={change('password')}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              hint="Minimal 8 karakter."
              required
            />
          </fieldset>
          <FormError error={state.error} />
          <Button type="submit" loading={state.pending}>
            Buat akun orang tua
          </Button>
          <Link className="btn btn-secondary" to="/masuk">
            Sudah punya akun? Masuk
          </Link>
        </form>
      </div>
    </main>
  );
}
export default function Login() {
  const { login } = useApp(),
    { path, navigate } = useRouter();
  const [identity, setIdentity] = useState(''),
    [password, setPassword] = useState(''),
    [visible, setVisible] = useState(false),
    [remember, setRemember] = useState(false),
    [picked, setPicked] = useState('');
  const { submit, pending, error, clearError } = useSubmit(async () => {
    const code = paymentCodeFromHash(window.location.hash);
    await login({ identity, password, remember });
    navigate(code ? paymentPath('/pindai-qr', code) : '/beranda', true);
  });
  function fill(account) {
    setIdentity(account.username);
    setPassword('Demo123!');
    setPicked(account.username);
    clearError();
  }
  if (path === '/daftar') return <Register />;
  return (
    <div className="login-layout">
      <aside className="login-story">
        <Wordmark />
        <div className="login-story-content">
          <p className="login-intro">Beri ruang untuk keinginanmu.</p>
          <h2>
            Uang saku
            <br />
            terencana.
            <br />
            <span>Impian makin dekat.</span>
          </h2>
          <p>Kenali uangmu, pertimbangkan pilihanmu, dan bangun kebiasaan bersama keluarga.</p>
          <div className="login-product-note">
            <span>Catat pengeluaran</span>
            <span>Rawat target tabungan</span>
            <span>Bicarakan rencana bersama</span>
          </div>
        </div>
        <p className="login-footnote">Untuk anak dan remaja, ditemani orang tua.</p>
      </aside>
      <main className="login-main">
        <div className="login-mobile-logo">
          <Wordmark />
        </div>
        <div className="login-form-wrap">
          <header>
            <h1>Senang kamu kembali.</h1>
            <p>Masuk untuk melanjutkan rencana uangmu.</p>
          </header>
          <form onSubmit={submit} className="form-stack">
            <Field
              label="Email atau username"
              name="identity"
              autoComplete="username"
              placeholder="Masukkan email atau username"
              value={identity}
              onChange={(e) => {
                setIdentity(e.target.value);
                setPicked('');
              }}
              required
              maxLength={120}
              disabled={pending}
            />
            <Field label="Password">
              {(id) => (
                <div className="password-input">
                  <input
                    id={id}
                    name="password"
                    autoComplete="current-password"
                    type={visible ? 'text' : 'password'}
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    maxLength={128}
                    disabled={pending}
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
                    aria-pressed={visible}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? (
                      <EyeOff size={19} aria-hidden="true" />
                    ) : (
                      <Eye size={19} aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}
            </Field>
            <label className="check-label">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Ingat saya di perangkat ini
            </label>
            <FormError error={error} />
            <Button type="submit" loading={pending} className="full-width">
              Masuk ke MyUang
              <ArrowRight size={18} aria-hidden="true" />
            </Button>
          </form>
          <Link className="btn btn-secondary full-width register-link" to="/daftar">
            Buat akun keluarga
          </Link>
          <details className="demo-accounts">
            <summary>Akun contoh</summary>
            <p>Pilih akun untuk mengisi form, lalu tekan Masuk.</p>
            <div className="demo-account-list">
              {accounts.map((account) => (
                <button
                  type="button"
                  key={account.username}
                  disabled={pending}
                  className={`demo-account ${picked === account.username ? 'selected' : ''}`}
                  onClick={() => fill(account)}
                >
                  <Avatar userId={account.username} />
                  <span>
                    <strong>{account.detail}</strong>
                    <small>{account.username}</small>
                  </span>
                  <span className="account-role">
                    {picked === account.username ? (
                      <Check size={18} aria-label="Dipilih" />
                    ) : (
                      account.name
                    )}
                  </span>
                </button>
              ))}
            </div>
          </details>
        </div>
      </main>
    </div>
  );
}
