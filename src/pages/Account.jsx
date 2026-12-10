import { useState } from 'react';
import { Camera, Plus, LogOut, UserRound, Database } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Link, useRouter } from '../lib/router';
import { Avatar } from '../components/Avatar';
import AvatarEditor from '../components/AvatarEditor';
import {
  Button,
  Dialog,
  Field,
  FormError,
  Notice,
  PageHeading,
  SectionHead,
  useSubmit,
} from '../components/ui';
function ChildForm({ onClose }) {
  const { addChild, notify } = useApp(),
    [values, setValues] = useState({ name: '', age: '12', username: '', email: '', password: '' });
  const change = (key) => (e) => setValues({ ...values, [key]: e.target.value });
  const { submit, error, pending } = useSubmit(async () => {
    await addChild({ ...values, age: Number(values.age) });
    notify('Profil dan akun anak dibuat. Gunakan email/username serta password tadi untuk masuk.');
    onClose();
  });
  return (
    <form className="form-stack" onSubmit={submit}>
      <Field
        label="Nama anak"
        value={values.name}
        onChange={change('name')}
        maxLength={60}
        required
        autoFocus
      />
      <Field
        label="Usia"
        type="number"
        min={10}
        max={17}
        value={values.age}
        onChange={change('age')}
        required
      />
      <Field
        label="Username"
        value={values.username}
        onChange={change('username')}
        minLength={3}
        maxLength={25}
        pattern="[a-zA-Z0-9_]{3,25}"
        hint="3–25 huruf, angka, atau underscore."
        required
        autoComplete="off"
      />
      <Field
        label="Email"
        type="email"
        value={values.email}
        onChange={change('email')}
        maxLength={120}
        required
      />
      <Field
        label="Password"
        type="password"
        value={values.password}
        onChange={change('password')}
        minLength={8}
        maxLength={128}
        required
        autoComplete="new-password"
        hint="Minimal 8 karakter. Simpan untuk masuk sebagai anak."
      />
      <Notice>Saldo awal akun anak adalah Rp0.</Notice>
      <FormError error={error} />
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" loading={pending}>
          Buat akun anak
        </Button>
      </div>
    </form>
  );
}
export default function Account() {
  const { session, logout } = useApp(),
    { navigate } = useRouter(),
    [editingAvatar, setEditingAvatar] = useState(false),
    [adding, setAdding] = useState(false),
    [confirmLogout, setConfirmLogout] = useState(false);
  const parent = session.user.role === 'parent',
    leaving = useSubmit(async () => {
      await logout();
      navigate('/masuk', true);
    });
  return (
    <>
      <PageHeading
        title={parent ? 'Akun keluarga' : 'Akunmu'}
        subtitle="Kelola profil dan anggota keluargamu."
      />
      <div className="account-layout">
        <section className="panel account-profile">
          <Avatar avatar={session.user.avatar} userId={session.user.id} className="large" />
          <h2>{session.user.name}</h2>
          <span className="status-label discussed">{parent ? 'Orang tua' : 'Anak'}</span>
          <Button variant="secondary" onClick={() => setEditingAvatar(true)}>
            <Camera size={17} aria-hidden="true" />
            Ubah foto profil
          </Button>
          <dl className="detail-list">
            {!session.user.email.endsWith('@myuang.demo') && (
              <div>
                <dt>Email</dt>
                <dd>{session.user.email}</dd>
              </div>
            )}
            <div>
              <dt>Username</dt>
              <dd>{session.user.username}</dd>
            </div>
            <div>
              <dt>Keluarga</dt>
              <dd>{session.familyName}</dd>
            </div>
          </dl>
          {session.user.canTopUp && (
            <Link to="/admin" className="btn btn-secondary">
              Isi saldo orang tua
            </Link>
          )}
          <Button variant="ghost-danger" onClick={() => setConfirmLogout(true)}>
            <LogOut size={17} aria-hidden="true" />
            Keluar akun
          </Button>
        </section>
        <div className="account-side">
          <section className="panel">
            <SectionHead title={parent ? 'Anak dalam keluarga' : 'Profil anak'}>
              {parent && (
                <Button variant="secondary" onClick={() => setAdding(true)}>
                  <Plus size={17} aria-hidden="true" />
                  Tambah anak
                </Button>
              )}
            </SectionHead>
            <div className="family-list">
              {parent && session.children.length === 0 && (
                <p>Tambahkan akun anak agar bisa menerima uang saku dan membayar di kantin.</p>
              )}
              {session.children.map((child) => (
                <div key={child.id}>
                  <Avatar avatar={child.avatar} userId={child.id} />
                  <div>
                    <strong>{child.name}</strong>
                    <span>{child.age} tahun</span>
                  </div>
                  <UserRound size={19} aria-hidden="true" />
                </div>
              ))}
            </div>
          </section>
          <section className="panel data-info">
            <Database size={25} aria-hidden="true" />
            <h2>Akses keluarga</h2>
            <p>
              Akun anak hanya dapat membuka profilnya sendiri. Akun orang tua dapat melihat anggota
              keluarga dan mengatur kesepakatan.
            </p>
            <Notice>Pembayaran QR menggunakan saldo MyUang dan berlaku di dalam aplikasi.</Notice>
          </section>
        </div>
      </div>
      <AvatarEditor open={editingAvatar} onClose={() => setEditingAvatar(false)} />
      <Dialog
        open={adding}
        onClose={() => setAdding(false)}
        title="Tambah akun anak"
        description="Buat profil dan akses masuk untuk anak."
      >
        {adding && <ChildForm onClose={() => setAdding(false)} />}
      </Dialog>
      <Dialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Keluar dari MyUang?"
      >
        <form onSubmit={leaving.submit} className="form-stack">
          <p>Catatanmu tetap tersimpan di server. Kamu bisa masuk kembali dengan akun yang sama.</p>
          <FormError error={leaving.error} />
          <div className="form-actions">
            <Button
              variant="secondary"
              onClick={() => setConfirmLogout(false)}
              disabled={leaving.pending}
            >
              Tetap di sini
            </Button>
            <Button type="submit" loading={leaving.pending}>
              Keluar akun
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
