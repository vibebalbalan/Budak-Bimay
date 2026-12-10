import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  QrCode,
  Send,
  Wallet,
  Target,
} from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { dailyDemoBudget, demoDays, useDemoCommand, useDemoWallet } from '../lib/demo';
import { paymentPath } from '../lib/paymentQr';
import { Link } from '../lib/router';
import { rupiah } from '../../shared/money';
import { paymentQrPayload } from '../../shared/paymentQr';
import {
  Button,
  Empty,
  Field,
  FormError,
  Loading,
  MoneyInput,
  PageHeading,
  SectionHead,
  useSubmit,
} from '../components/ui';

const dates = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
let walletIntroSession;

function WalletError({ error, refresh }) {
  if (!error) return null;
  return (
    <div className="form-stack">
      <FormError error={error} />
      <Button variant="secondary" onClick={refresh}>
        Muat saldo lagi
      </Button>
    </div>
  );
}

export function DemoHome() {
  const { session, childId } = useApp();
  const [introSession, setIntroSession] = useState(null);
  const parent = session.user.role === 'parent';
  const { data, error, refresh } = useDemoWallet(parent ? childId : '');
  const latest = data?.transactions[0];
  useEffect(() => {
    if (walletIntroSession === session.csrf) return;
    walletIntroSession = session.csrf;
    setIntroSession(session.csrf);
  }, [session.csrf]);
  return (
    <section className="demo-hero" aria-label="Dompet MyUang">
      <div className="demo-hero-art" aria-hidden="true">
        <span className="demo-hero-orbit" />
        <div
          className={
            introSession === session.csrf
              ? 'demo-hero-scene demo-hero-scene-intro'
              : 'demo-hero-scene'
          }
        >
          <span className="demo-hero-wallet-ripple" />
          <span className="demo-hero-wallet-back" />
          <span className="demo-hero-coin" />
          <span className="demo-hero-coin" />
          <span className="demo-hero-coin" />
          <span className="demo-hero-wallet-front" />
        </div>
      </div>
      <div className="demo-hero-balance">
        <span>
          <Wallet size={17} aria-hidden="true" /> {parent ? 'Saldo orang tua' : 'Saldo MyUang'}
        </span>
        <strong>{data ? rupiah(data.wallet.balance) : '–'}</strong>
        {parent && data?.child && (
          <small>
            {data.child.label} punya {rupiah(data.child.balance)}
          </small>
        )}
        {!parent && latest && (
          <small>
            {latest.kind === 'allowance' ? 'Uang saku dari ' : 'Pembayaran ke '}
            {latest.counterparty} · {rupiah(latest.amount)}
          </small>
        )}
      </div>
      <div className="demo-hero-actions">
        {parent ? (
          <Link to={childId ? '/dompet#kirim-uang-saku' : '/akun'} className="btn">
            <Send size={18} aria-hidden="true" /> {childId ? 'Kirim uang saku' : 'Tambah akun anak'}
          </Link>
        ) : (
          <Link to="/pindai-qr" className="btn">
            <QrCode size={19} aria-hidden="true" /> Pindai QR
          </Link>
        )}
        <Link to="/dompet#riwayat-transaksi" className="demo-hero-link">
          Lihat riwayat dompet <ChevronRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <WalletError error={error} refresh={refresh} />
    </section>
  );
}

function SendAllowance({ child, onChange }) {
  const [amount, setAmount] = useState('');
  const [sent, setSent] = useState(null);
  const command = useDemoCommand();
  const state = useSubmit(async () => {
    setSent(await command('/demo/allowance', { childId: child.id, amount: Number(amount) }));
    setAmount('');
    onChange();
  });
  return (
    <form className="form-stack" onSubmit={state.submit}>
      <MoneyInput
        label={'Uang saku untuk ' + child.label}
        value={amount}
        onChange={setAmount}
        placeholder="100000"
        disabled={state.pending}
      />
      <FormError error={state.error} />
      <Button type="submit" loading={state.pending}>
        <Send size={17} aria-hidden="true" /> Kirim uang saku
      </Button>
      {sent && !state.error && (
        <p className="demo-success" role="status">
          {rupiah(sent.amount)} dikirim ke {sent.counterparty}.
        </p>
      )}
    </form>
  );
}

function DemoPlanning({ wallet, onChange }) {
  const [draft, setDraft] = useState(null);
  const [price, setPrice] = useState('');
  const [planned, setPlanned] = useState(null);
  const [saved, setSaved] = useState(false);
  const amount = draft ?? String(wallet.reserved);
  const reserve = useSubmit(async () => {
    await api('/demo/reserve', { method: 'POST', body: { amount: Number(amount) } });
    setDraft(null);
    setSaved(true);
    onChange();
  });
  const available = wallet.balance - wallet.reserved;
  return (
    <section className="panel demo-planning" aria-labelledby="demo-planning-title">
      <header>
        <h2 id="demo-planning-title">
          <Target size={19} aria-hidden="true" /> Bagi uang sakumu
        </h2>
        <p>
          {rupiah(dailyDemoBudget(wallet.balance, wallet.reserved))} per hari untuk {demoDays} hari.
        </p>
      </header>
      <form className="form-stack" onSubmit={reserve.submit}>
        <MoneyInput
          label="Alokasi target tabungan"
          value={amount}
          onChange={(value) => {
            setDraft(value);
            setSaved(false);
          }}
          min={0}
          max={wallet.balance}
          disabled={reserve.pending}
        />
        <FormError error={reserve.error} />
        <Button type="submit" variant="secondary" loading={reserve.pending}>
          Simpan alokasi
        </Button>
        {saved && !reserve.error && (
          <p className="demo-success" role="status">
            Alokasi tabungan tersimpan.
          </p>
        )}
      </form>
      <form
        className="form-stack demo-price"
        onSubmit={(event) => {
          event.preventDefault();
          setPlanned(Number(price));
        }}
      >
        <h3>Coba sebelum beli</h3>
        <MoneyInput
          label="Harga yang ingin dicoba"
          value={price}
          onChange={(value) => {
            setPrice(value);
            setPlanned(null);
          }}
          placeholder="20000"
        />
        <Button type="submit" variant="secondary">
          Hitung dampak belanja
        </Button>
        {planned !== null && (
          <p className="demo-success" role="status">
            {planned > wallet.balance
              ? 'Saldo kurang ' + rupiah(planned - wallet.balance) + '.'
              : 'Jatah menjadi ' +
                rupiah(dailyDemoBudget(wallet.balance - planned, wallet.reserved)) +
                ' per hari.'}
            {planned > available && planned <= wallet.balance && (
              <> Belanja ini memakai {rupiah(planned - available)} dari alokasi target.</>
            )}
          </p>
        )}
      </form>
    </section>
  );
}

function DemoHistory({ transactions, child }) {
  return (
    <section className="panel demo-history" id="riwayat-transaksi" tabIndex={-1}>
      <SectionHead title={child ? 'Riwayat transaksi ' + child.label : 'Riwayat transaksi'} />
      {transactions.length ? (
        <div className="demo-history-items">
          {transactions.map((entry) => {
            const incoming = entry.direction === 'in';
            const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
            return (
              <details key={entry.id}>
                <summary>
                  <span className="demo-history-icon">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="demo-history-name">
                    <strong>{entry.kind === 'allowance' ? 'Uang saku' : entry.counterparty}</strong>
                    <small>
                      {entry.kind === 'allowance' ? entry.counterparty : 'Pembayaran QR'}
                    </small>
                  </span>
                  <strong className={incoming ? 'demo-history-in' : ''}>
                    {incoming ? '+' : '−'}
                    {rupiah(entry.amount)}
                  </strong>
                  <ChevronRight size={16} className="demo-history-chevron" aria-hidden="true" />
                </summary>
                <dl className="detail-list demo-history-detail">
                  <div>
                    <dt>Waktu</dt>
                    <dd>{dates.format(entry.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Saldo setelah transaksi</dt>
                    <dd>{rupiah(entry.balanceAfter)}</dd>
                  </div>
                  <div>
                    <dt>Referensi transaksi</dt>
                    <dd>{entry.id}</dd>
                  </div>
                </dl>
              </details>
            );
          })}
        </div>
      ) : (
        <Empty title="Belum ada transaksi">Transaksi pertama akan muncul di sini.</Empty>
      )}
    </section>
  );
}

export default function DemoWallet() {
  const { session, childId } = useApp();
  const parent = session.user.role === 'parent';
  const { data, error, refresh } = useDemoWallet(parent ? childId : '');
  const ready = Boolean(data);
  useEffect(() => {
    if (!ready) return;
    const id = window.location.hash.slice(1);
    if (!['kirim-uang-saku', 'riwayat-transaksi'].includes(id)) return;
    const section = document.getElementById(id);
    if (!section) return;
    const frame = requestAnimationFrame(() => {
      section.scrollIntoView({ block: 'start' });
      section.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  return (
    <>
      <PageHeading
        title="Dompet"
        subtitle="Kelola uang saku, pembayaran QR, dan riwayat transaksi."
      >
        <Link to={parent ? '/kantin' : '/pindai-qr'} className="btn btn-primary">
          <QrCode size={18} aria-hidden="true" /> {parent ? 'Buat QR Demo' : 'Pindai QR'}
        </Link>
      </PageHeading>
      <WalletError error={error} refresh={refresh} />
      {!data && !error && <Loading label="Memuat dompet…" />}
      {data && (
        <div className="demo-grid">
          <div className="demo-wallet-column">
            <section className="panel demo-balance-panel" aria-label="Saldo MyUang">
              <span>{parent ? 'Saldo orang tua' : 'Saldo MyUang'}</span>
              <strong>{rupiah(data.wallet.balance)}</strong>
              {data.child && (
                <p>
                  Saldo {data.child.label} · {rupiah(data.child.balance)}
                </p>
              )}
            </section>
            {parent ? (
              <section className="panel" id="kirim-uang-saku" tabIndex={-1}>
                <SectionHead title="Kirim uang saku" />
                {data.child ? (
                  <SendAllowance key={data.child.id} child={data.child} onChange={refresh} />
                ) : (
                  <Link className="btn btn-secondary" to="/akun">
                    Tambah akun anak
                  </Link>
                )}
              </section>
            ) : (
              <DemoPlanning wallet={data.wallet} onChange={refresh} />
            )}
          </div>
          <DemoHistory transactions={data.transactions} child={data.child} />
        </div>
      )}
    </>
  );
}

export function DemoShop() {
  const [amount, setAmount] = useState('15000');
  const [amountMode, setAmountMode] = useState('fixed');
  const [invoice, setInvoice] = useState(null);
  const { hostname, origin } = window.location;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  const paymentOrigin =
    document.querySelector('meta[name="myuang-payment-origin"]')?.content ||
    (loopback ? null : origin);
  const activeCode = invoice?.status === 'pending' ? invoice.code : null;
  useEffect(() => {
    if (!activeCode) return;
    let active = true;
    let checking = false;
    async function refresh() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const result = await api('/demo/invoice/status?code=' + encodeURIComponent(activeCode));
        if (active)
          setInvoice((item) =>
            item?.code === activeCode
              ? {
                  ...item,
                  status: result.status,
                  amount: result.amount ?? item.amount,
                  statusError: '',
                }
              : item,
          );
      } catch (error) {
        if (active)
          setInvoice((item) =>
            item?.code === activeCode ? { ...item, statusError: error.message } : item,
          );
      } finally {
        checking = false;
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 2000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [activeCode]);
  const create = useSubmit(async () => {
    const body = amountMode === 'open' ? { amountMode } : { amount: Number(amount) };
    const value = await api('/demo/invoice', { method: 'POST', body });
    const qr = qrcode(0, 'M');
    if (paymentOrigin) qr.addData(paymentOrigin + paymentPath('/pindai-qr', value.code));
    else qr.addData(paymentQrPayload(value.code), 'Alphanumeric');
    qr.make();
    const size = (qr.getModuleCount() + 8) * 8;
    setInvoice({ ...value, status: 'pending', size, image: qr.createDataURL(8, 32) });
  });
  return (
    <>
      <PageHeading
        title="Buat QR Demo"
        subtitle="Buat tagihan uji coba untuk dipindai dari akun anak."
      />
      <div className="demo-grid">
        <section className="panel">
          <SectionHead title="Buat tagihan" />
          <form className="form-stack" onSubmit={create.submit}>
            <Field label="Jenis QR">
              {(id) => (
                <select
                  id={id}
                  value={amountMode}
                  onChange={(event) => setAmountMode(event.target.value)}
                  disabled={create.pending}
                >
                  <option value="fixed">Nominal tetap</option>
                  <option value="open">Nominal bebas</option>
                </select>
              )}
            </Field>
            {amountMode === 'fixed' ? (
              <MoneyInput
                label="Nominal tagihan"
                value={amount}
                onChange={setAmount}
                disabled={create.pending}
              />
            ) : (
              <p>Anak mengisi nominal setelah memindai QR.</p>
            )}
            <FormError error={create.error} />
            <Button type="submit" loading={create.pending}>
              <QrCode size={18} aria-hidden="true" /> Buat QR Demo
            </Button>
          </form>
          <Link to="/dompet" className="text-link demo-shop-back">
            Kembali ke dompet
          </Link>
        </section>
        <section className="panel demo-invoice-display" aria-live="polite">
          <h2>
            {invoice?.status === 'paid'
              ? 'Transaksi berhasil'
              : invoice?.status === 'expired'
                ? 'Tagihan kedaluwarsa'
                : 'QR pembayaran'}
          </h2>
          {invoice?.status === 'paid' ? (
            <>
              <span className="demo-receipt-icon">
                <Check size={30} aria-hidden="true" />
              </span>
              <strong>{rupiah(invoice.amount)}</strong>
              <p>Pembayaran telah diterima oleh {invoice.merchant}.</p>
            </>
          ) : invoice?.status === 'expired' ? (
            <p>Buat QR baru untuk menerima pembayaran.</p>
          ) : invoice ? (
            <>
              <strong>
                {invoice.amount === null ? 'Nominal diisi saat dipindai' : rupiah(invoice.amount)}
              </strong>
              <p>{invoice.statusError || 'Menunggu pembayaran'}</p>
              <img
                src={invoice.image}
                width={invoice.size}
                height={invoice.size}
                alt="Kode QR pembayaran Kantin Sekolah"
              />
              <p>
                Kode pendek{' '}
                <code>
                  {invoice.code.slice(0, 5)}-{invoice.code.slice(5)}
                </code>
              </p>
              <small>Satu kali bayar · Berlaku hingga {dates.format(invoice.expiresAt)}</small>
              <small>
                {paymentOrigin
                  ? 'Pindai lewat MyUang atau kamera bawaan HP.'
                  : 'Buka Pindai QR di MyUang pada HP anak.'}
              </small>
            </>
          ) : (
            <p>QR muncul setelah tagihan dibuat.</p>
          )}
        </section>
      </div>
    </>
  );
}
