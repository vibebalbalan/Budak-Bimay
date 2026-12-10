import { Component, useEffect, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import { useApp } from './context/AppContext';
import { Link, useRouter } from './lib/router';
import { paymentCodeFromHash, paymentPath } from './lib/paymentQr';
import Layout from './components/Layout';
import { Button, Empty, Loading, PageHeading } from './components/ui';
import RecordDialog from './components/RecordDialog';
import ReconcileDialog from './components/ReconcileDialog';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import History from './pages/History';
import Goal from './pages/Goal';
import Plans from './pages/Plans';
import { Allowance, Budget, Discussions } from './pages/Agreements';
import { Habits, Quiz } from './pages/Habits';
import Report from './pages/Report';
import Account from './pages/Account';
import AdminTopUp from './pages/AdminTopUp';
import DemoWallet, { DemoHome, DemoShop } from './pages/DemoWallet';
import DemoScan from './pages/DemoScan';
const titles = {
  '/masuk': 'Masuk',
  '/daftar': 'Buat akun keluarga',
  '/beranda': 'Beranda',
  '/dompet': 'Dompet',
  '/pindai-qr': 'Pindai QR',
  '/kantin': 'Buat QR Demo',
  '/catatan': 'Catatan uang',
  '/target': 'Target impian',
  '/rencana': 'Rencana pembelian',
  '/anggaran': 'Anggaran',
  '/uang-saku': 'Uang saku',
  '/diskusi': 'Ruang diskusi',
  '/kebiasaan': 'Kebiasaan baik',
  '/belajar': 'Kuis singkat',
  '/laporan': 'Cerita uang',
  '/akun': 'Akun',
  '/admin': 'Isi saldo orang tua',
};
class ErrorBoundary extends Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(error) {
    console.error(error);
  }
  render() {
    if (this.state.error)
      return (
        <div className="app-recovery">
          <AlertCircle size={32} aria-hidden="true" />
          <h1>Halaman belum bisa ditampilkan.</h1>
          <p>Catatan yang sudah disimpan tetap ada di server.</p>
          <Button onClick={() => window.location.reload()}>Muat ulang MyUang</Button>
        </div>
      );
    return this.props.children;
  }
}
function Application() {
  const {
      session,
      booting,
      authError,
      refreshSession,
      profile,
      loading,
      error,
      refresh,
      childId,
      toast,
      dismissToast,
      notify,
    } = useApp(),
    { path, navigate } = useRouter();
  const [record, setRecord] = useState(null),
    [reconcile, setReconcile] = useState(false);
  useEffect(() => {
    if (booting || authError) return;
    if (!session && !['/masuk', '/daftar'].includes(path)) {
      const code = path === '/pindai-qr' ? paymentCodeFromHash(window.location.hash) : null;
      navigate(code ? paymentPath('/masuk', code) : '/masuk', true);
    } else if (session && ['/', '/masuk', '/daftar'].includes(path)) {
      const code = path === '/masuk' ? paymentCodeFromHash(window.location.hash) : null;
      navigate(code ? paymentPath('/pindai-qr', code) : '/beranda', true);
    }
  }, [session, booting, authError, path]);
  useEffect(() => {
    document.title = (titles[path] || 'Halaman tidak ditemukan') + ' · MyUang';
    requestAnimationFrame(() =>
      document.querySelector('.page-heading h1')?.focus({ preventScroll: true }),
    );
  }, [path]);
  useEffect(() => {
    setRecord(null);
    setReconcile(false);
  }, [childId, session?.user.id]);
  if (booting)
    return (
      <div className="app-recovery">
        <Loading label="Membuka MyUang…" />
      </div>
    );
  if (!session)
    return authError ? (
      <div className="app-recovery">
        <AlertCircle size={32} aria-hidden="true" />
        <h1>Server belum terhubung.</h1>
        <p>{authError}</p>
        <Button onClick={refreshSession}>Coba sambungkan lagi</Button>
      </div>
    ) : (
      <Login />
    );
  function openRecord(kind = 'expense') {
    if (!profile) return;
    setRecord({ kind });
  }
  const parentOnly = ['/anggaran', '/uang-saku', '/diskusi', '/kantin'].includes(path);
  const parent = session.user.role === 'parent';
  let page;
  if ((parentOnly && !parent) || (path === '/pindai-qr' && parent))
    page = (
      <>
        <PageHeading
          title={parent ? 'Ruang ini untuk anak.' : 'Ruang ini untuk orang tua.'}
          subtitle={
            parent
              ? 'Masuk dengan akun anak untuk membayar tagihan.'
              : 'Buka akun orang tua untuk menggunakan fitur ini.'
          }
        />
        <Link className="btn btn-primary" to="/beranda">
          Kembali ke beranda
        </Link>
      </>
    );
  else if (path === '/akun') page = <Account />;
  else if (path === '/admin')
    page = session.user.canTopUp ? (
      <AdminTopUp />
    ) : (
      <>
        <PageHeading title="Akses admin diperlukan" />
        <Link className="btn btn-primary" to="/akun">
          Kembali ke akun
        </Link>
      </>
    );
  else if (path === '/dompet') page = <DemoWallet />;
  else if (path === '/pindai-qr') page = <DemoScan />;
  else if (path === '/kantin') page = <DemoShop />;
  else if (parent && !childId)
    page = (
      <>
        <PageHeading
          title={'Halo, ' + session.user.name + '.'}
          subtitle="Tambahkan akun anak untuk mulai mencoba alur uang saku."
        />
        <DemoHome />
      </>
    );
  else if (loading || (!profile && !error)) page = <Loading />;
  else if (!profile && error)
    page = (
      <div className="panel">
        <Empty
          title="Catatan belum bisa dimuat"
          action={<Button onClick={() => refresh()}>Coba lagi</Button>}
        >
          {error}
        </Empty>
      </div>
    );
  else {
    const pages = {
      '/beranda': <Dashboard onRecord={openRecord} onReconcile={() => setReconcile(true)} />,
      '/catatan': <History onRecord={openRecord} onEdit={(initial) => setRecord({ initial })} />,
      '/target': <Goal />,
      '/rencana': <Plans />,
      '/anggaran': <Budget />,
      '/uang-saku': <Allowance onRecord={openRecord} />,
      '/diskusi': <Discussions />,
      '/kebiasaan': <Habits />,
      '/belajar': <Quiz />,
      '/laporan': <Report />,
    };
    page = pages[path] || (
      <>
        <PageHeading
          title="Halaman tidak ditemukan."
          subtitle="Pilih salah satu halaman dari menu MyUang."
        />
        <Link to="/beranda" className="btn btn-primary">
          Kembali ke beranda
        </Link>
      </>
    );
  }
  return (
    <>
      <Layout onRecord={openRecord}>
        {profile && error && (
          <div className="connection-banner" role="status">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error} Data yang terlihat adalah data terakhir.</span>
            <Button variant="ghost" onClick={() => refresh(true)}>
              Coba lagi
            </Button>
          </div>
        )}
        <div key={childId} className="page-content">
          {page}
        </div>
      </Layout>
      {profile && (
        <>
          <RecordDialog
            open={Boolean(record)}
            initial={record?.initial}
            defaultKind={record?.kind}
            onClose={() => setRecord(null)}
          />
          <ReconcileDialog open={reconcile} onClose={() => setReconcile(false)} />
        </>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} aria-hidden="true" />
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await toast.action.onClick();
                } catch (e) {
                  notify(e.message);
                }
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            aria-label="Tutup pesan"
            className="toast-close"
            onClick={dismissToast}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
export default function App() {
  return (
    <ErrorBoundary>
      <Application />
    </ErrorBoundary>
  );
}
