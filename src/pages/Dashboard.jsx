import { Plus, Wallet, Target, CalendarDays } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Link } from '../lib/router';
import {
  activeRecords,
  cash,
  available,
  daily,
  remainingDays,
  expense,
  dateKey,
  prettyDate,
  rupiah,
} from '../../shared/money';
import {
  Button,
  PageHeading,
  Progress,
  SectionHead,
  Notice,
  useSubmit,
  FormError,
} from '../components/ui';
import Reveal from '../components/Reveal';
import DashboardActions from '../components/DashboardActions';
import Records from '../components/Records';
import { DemoHome } from './DemoWallet';
export default function Dashboard({ onRecord, onReconcile }) {
  const { profile: p, session, perform, notify } = useApp(),
    parent = session.user.role === 'parent';
  const records = activeRecords(p).slice(0, 4),
    percent = (p.goal.saved / p.goal.target) * 100;
  const due = p.allowance.next <= dateKey(),
    weeklyTotal = Object.values(p.budgets).reduce((sum, value) => sum + value, 0);
  const receiving = useSubmit(async () => {
    await perform({ type: 'receiveAllowance' });
    notify('Penerimaan uang saku dicatat satu kali. Jadwal berikutnya diperbarui.');
  });
  return (
    <>
      <PageHeading
        title={parent ? 'Temani langkah ' + p.name + '.' : 'Halo, ' + p.name + '.'}
        subtitle={
          parent
            ? 'Kirim uang saku atau pilih kegiatan bersama anak.'
            : 'Pindai QR untuk membayar, atau catat uang yang kamu pakai.'
        }
      >
        <Button variant="secondary" onClick={() => onRecord()}>
          <Plus size={18} aria-hidden="true" />
          Catat uang
        </Button>
      </PageHeading>
      <DemoHome />
      <DashboardActions
        parent={parent}
        goalName={p.goal.name}
        pendingPlans={p.plans.filter((plan) => plan.status === 'pending').length}
      />
      <Reveal
        id="ringkasan-uang"
        tabIndex={-1}
        className="money-overview"
        aria-labelledby="money-title"
      >
        <div className="overview-main">
          <p id="money-title">{parent ? 'Uang tercatat · ' + p.name : 'Uangmu yang tercatat'}</p>
          <strong className="money-total">{rupiah(cash(p))}</strong>
          <span>
            {p.lastReconciled
              ? 'Terakhir dicocokkan ' + prettyDate(p.lastReconciled)
              : 'Belum dicocokkan dengan uang sebenarnya'}
          </span>
          <button className="overview-reconcile" onClick={onReconcile}>
            <Wallet size={16} aria-hidden="true" />
            Cocokkan uang
          </button>
        </div>
        <div className="overview-breakdown">
          <div>
            <span>Untuk kebutuhan</span>
            <strong>{rupiah(Math.max(0, available(p)))}</strong>
            <small>Di luar alokasi target</small>
          </div>
          <div>
            <span>Perkiraan jatah harian</span>
            <strong className="daily-amount">
              {rupiah(daily(p))}
              <small>/hari</small>
            </strong>
            <small>Untuk {remainingDays(p)} hari ke depan</small>
          </div>
          <div>
            <span>Alokasi untuk target</span>
            <strong>{rupiah(p.reserve)}</strong>
            <small>Belum dipisahkan ke tabungan</small>
          </div>
        </div>
      </Reveal>
      {available(p) < 0 && (
        <Notice tone="warning">
          Catatan pengeluaran sudah memakai {rupiah(-available(p))} dari alokasi target. Cocokkan
          uang dan <Link to="/target">sesuaikan alokasinya</Link>.
        </Notice>
      )}
      {p.allowance.next < dateKey() && (
        <Notice tone="warning">
          Jadwal uang saku sudah lewat. Konfirmasi jika sudah diterima, atau minta orang tua
          meninjau tanggal berikutnya.
        </Notice>
      )}
      <div className="dashboard-columns">
        <Reveal className="panel records-panel">
          <SectionHead title="Catatan terbaru">
            <Link to="/catatan" className="text-link">
              Lihat semua
            </Link>
          </SectionHead>
          <Records records={records} compact />
          <div className="panel-foot">
            <span>Keluar minggu ini</span>
            <strong>{rupiah(expense(p))}</strong>
          </div>
        </Reveal>
        <div className="dashboard-right">
          <Reveal className="goal-preview">
            <div className="section-head">
              <h2>Impian yang dirawat</h2>
              <Target size={23} aria-hidden="true" />
            </div>
            <h3>{p.goal.name}</h3>
            <div className="goal-fraction">
              <strong>{rupiah(p.goal.saved)}</strong>
              <span>dari {rupiah(p.goal.target)}</span>
            </div>
            <Progress value={percent} label="Progres target tabungan" />
            <div className="goal-preview-bottom">
              <span>{Math.round(percent)}% tersimpan</span>
              <Link to="/target" className="text-link">
                Buka target
              </Link>
            </div>
          </Reveal>
          <Reveal className="allowance-preview">
            <CalendarDays size={23} aria-hidden="true" />
            <div>
              <h2>Uang saku berikutnya</h2>
              <strong>{prettyDate(p.allowance.next)}</strong>
              <p>
                {rupiah(p.allowance.amount)} · {p.allowance.frequency.toLowerCase()}
              </p>
            </div>
            {due ? (
              <form onSubmit={receiving.submit} className="allowance-confirm">
                <label className="check-label">
                  <input type="checkbox" required />
                  Uang sudah benar-benar diterima.
                </label>
                <FormError error={receiving.error} />
                <Button type="submit" variant="secondary" loading={receiving.pending}>
                  Catat penerimaan
                </Button>
              </form>
            ) : (
              <small>Dicatat setelah uang diterima di luar aplikasi.</small>
            )}
          </Reveal>
        </div>
      </div>
      {parent && (
        <Reveal className="panel">
          <SectionHead
            title="Kesepakatan minggu ini"
            description={'Total anggaran ' + rupiah(weeklyTotal) + ' per minggu.'}
          >
            <Link to="/anggaran" className="text-link">
              Atur anggaran
            </Link>
          </SectionHead>
          <div className="budget-preview-grid">
            {Object.entries(p.budgets).map(([cat, value]) => {
              const used = expense(p, cat);
              return (
                <div key={cat}>
                  <div className="row-between">
                    <strong>{cat}</strong>
                    <span>{rupiah(used)}</span>
                  </div>
                  <Progress
                    value={value ? (used / value) * 100 : used ? 100 : 0}
                    label={'Pemakaian anggaran ' + cat}
                    className={used > value ? 'warning' : ''}
                  />
                  <small>
                    {used > value
                      ? 'Melebihi ' + rupiah(used - value)
                      : 'Sisa ' + rupiah(value - used)}
                  </small>
                </div>
              );
            })}
          </div>
        </Reveal>
      )}
      <p className="calculation-note">
        Perkiraan harian membagi uang kebutuhan dengan hari menuju jadwal uang saku. Sesuaikan
        dengan kebutuhan yang kamu ketahui.
      </p>
    </>
  );
}
