import { useEffect, useRef, useState } from 'react';
import {
  Home,
  ReceiptText,
  Target,
  ShoppingBag,
  Sprout,
  ChartNoAxesColumn,
  Users,
  CalendarDays,
  SlidersHorizontal,
  UserRound,
  Plus,
  RefreshCw,
  LogOut,
  QrCode,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Link, useRouter } from '../lib/router';
import { Avatar } from './Avatar';
import MobileNavigation from './MobileNavigation';
import { Button, Dialog } from './ui';
export const childNavigation = [
  { to: '/beranda', label: 'Beranda', icon: Home },
  { to: '/pindai-qr', label: 'Pindai QR', icon: QrCode },
  { to: '/dompet', label: 'Dompet', icon: Wallet },
  { to: '/catatan', label: 'Catatan uang', icon: ReceiptText },
  { to: '/target', label: 'Target impian', icon: Target },
  { to: '/rencana', label: 'Rencana pembelian', icon: ShoppingBag },
  { to: '/kebiasaan', label: 'Kebiasaan baik', icon: Sprout },
  { to: '/laporan', label: 'Cerita uang', icon: ChartNoAxesColumn },
  { to: '/akun', label: 'Akun', icon: UserRound },
];
export const parentNavigation = [
  { to: '/beranda', label: 'Beranda keluarga', icon: Home },
  { to: '/dompet', label: 'Dompet', icon: Wallet },
  { to: '/kantin', label: 'Buat QR Demo', icon: QrCode },
  { to: '/anggaran', label: 'Anggaran', icon: SlidersHorizontal },
  { to: '/uang-saku', label: 'Uang saku', icon: CalendarDays },
  { to: '/diskusi', label: 'Ruang diskusi', icon: Users },
  { to: '/laporan', label: 'Cerita uang', icon: ChartNoAxesColumn },
  { to: '/akun', label: 'Akun keluarga', icon: UserRound },
];
export function Wordmark() {
  return (
    <span className="wordmark">
      MyUang<span>.</span>
    </span>
  );
}
export default function Layout({ children, onRecord }) {
  const { session, childId, setChildId, busy, refresh, notify, logout } = useApp(),
    { path, navigate } = useRouter();
  const [menu, setMenu] = useState(false),
    [leaving, setLeaving] = useState(false),
    [refreshing, setRefreshing] = useState(false);
  const topbarRef = useRef(null);
  const parent = session.user.role === 'parent',
    navigation = parent ? parentNavigation : childNavigation;
  useEffect(() => {
    setMenu(false);
  }, [path]);
  useEffect(() => {
    const topbar = topbarRef.current;
    const update = () => topbar.classList.toggle('is-scrolled', window.scrollY > 12);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  async function signOut() {
    setLeaving(true);
    try {
      await logout();
      navigate('/masuk', true);
    } catch (e) {
      notify(e.message);
    } finally {
      setLeaving(false);
    }
  }
  async function sync() {
    setRefreshing(true);
    try {
      await refresh(true);
      window.dispatchEvent(new Event('myuang:refresh'));
    } finally {
      setRefreshing(false);
    }
  }
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Lewati ke konten
      </a>
      <aside className="sidebar">
        <Link to="/beranda" className="brand-link" aria-label="MyUang, buka beranda">
          <Wordmark />
        </Link>
        <div className="workspace-label">{parent ? 'Ruang orang tua' : 'Ruang anak'}</div>
        <nav aria-label="Navigasi utama">
          {navigation.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={`nav-link ${path === to ? 'active' : ''}`}
              aria-current={path === to ? 'page' : undefined}
            >
              <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-link logout-link" onClick={signOut} disabled={leaving}>
            <LogOut size={19} aria-hidden="true" />
            {leaving ? 'Keluar…' : 'Keluar akun'}
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header ref={topbarRef} className="app-topbar glass-surface">
          <div className="mobile-brand">
            <Link to="/beranda" aria-label="MyUang, buka beranda">
              <Wordmark />
            </Link>
          </div>
          <div className="desktop-breadcrumb">
            <span>{session.familyName}</span>
            <span>/</span>
            <strong>{parent ? 'Ruang orang tua' : session.user.name}</strong>
          </div>
          <div className="topbar-actions">
            {parent && session.children.length > 0 && (
              <label className="child-select">
                <span>Profil anak</span>
                <select
                  aria-label="Pilih profil anak"
                  value={childId}
                  onChange={(e) => setChildId(e.target.value)}
                  disabled={busy}
                >
                  {session.children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              className="icon-button sync-button"
              aria-label="Perbarui data"
              disabled={refreshing || busy}
              onClick={sync}
            >
              <RefreshCw size={18} className={refreshing ? 'spin' : ''} aria-hidden="true" />
            </button>
            <Link to="/akun" className="profile-button" aria-label="Buka akun">
              <Avatar avatar={session.user.avatar} userId={session.user.id} />
              <span className="profile-name">{session.user.name}</span>
            </Link>
          </div>
        </header>
        <main id="main" className="main-content">
          {children}
        </main>
        <footer className="app-footer">
          <span>MyUang</span>
        </footer>
      </div>
      <MobileNavigation navigation={navigation} menuOpen={menu} onOpenMenu={() => setMenu(true)} />
      <Dialog
        open={menu}
        onClose={() => setMenu(false)}
        title="Menu MyUang"
        className="menu-dialog"
      >
        <nav className="more-navigation" aria-label="Menu lainnya">
          {navigation.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMenu(false)}
              className={`nav-link ${path === to ? 'active' : ''}`}
              aria-current={path === to ? 'page' : undefined}
            >
              <Icon size={21} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <Button
          variant="secondary"
          onClick={() => {
            setMenu(false);
            onRecord();
          }}
        >
          <Plus size={18} aria-hidden="true" />
          Catat uang
        </Button>
        <Button variant="ghost" onClick={signOut} loading={leaving}>
          Keluar akun
        </Button>
      </Dialog>
    </div>
  );
}
