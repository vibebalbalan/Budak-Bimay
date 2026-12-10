import { useState } from 'react';
import { Target, PencilLine, Plus, Check, Minus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { available, cash, goalWeeks, rupiah } from '../../shared/money';
import {
  Button,
  Dialog,
  Field,
  FormError,
  MoneyInput,
  Notice,
  PageHeading,
  Progress,
  useSubmit,
} from '../components/ui';
function GoalForm({ mode, onClose }) {
  const { profile: p, version, perform, notify } = useApp();
  const [baseVersion] = useState(version),
    [value, setValue] = useState(
      mode === 'saveGoal'
        ? Math.min(p.reserve, Math.max(0, cash(p)), p.goal.target - p.goal.saved) || ''
        : '',
    ),
    [name, setName] = useState(p.goal.name),
    [target, setTarget] = useState(p.goal.target),
    [weekly, setWeekly] = useState(p.goal.weekly);
  const { submit, error, pending } = useSubmit(async () => {
    await perform(
      mode === 'goal'
        ? { type: mode, name, target: Number(target), weekly: Number(weekly) }
        : { type: mode, amount: Number(value) },
      baseVersion,
    );
    notify(
      {
        goal: 'Rencana target diperbarui.',
        reserve: 'Uang dialokasikan untuk target.',
        releaseReserve: 'Alokasi disesuaikan dengan kebutuhan.',
        saveGoal: 'Tabungan yang sudah dipisahkan berhasil dicatat.',
      }[mode],
    );
    onClose();
  });
  return (
    <form onSubmit={submit} className="form-stack">
      {mode === 'goal' ? (
        <>
          <Field
            label="Nama target"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <MoneyInput
            label="Nominal target"
            min={p.goal.saved + p.reserve || 1}
            value={target}
            onChange={setTarget}
          />
          <MoneyInput label="Rencana menabung per minggu" value={weekly} onChange={setWeekly} />
        </>
      ) : (
        <>
          <div className="reconcile-summary">
            <span>
              {mode === 'reserve' ? 'Uang belum dialokasikan' : 'Alokasi target saat ini'}
            </span>
            <strong>{rupiah(mode === 'reserve' ? Math.max(0, available(p)) : p.reserve)}</strong>
          </div>
          <MoneyInput
            value={value}
            onChange={setValue}
            max={
              mode === 'reserve'
                ? Math.min(Math.max(0, available(p)), p.goal.target - p.goal.saved - p.reserve)
                : mode === 'saveGoal'
                  ? Math.min(p.reserve, Math.max(0, cash(p)), p.goal.target - p.goal.saved)
                  : p.reserve
            }
            placeholder="0"
          />
          {mode === 'saveGoal' && (
            <label className="check-label">
              <input type="checkbox" required />
              Uang ini sudah benar-benar dipisahkan ke tempat tabungan.
            </label>
          )}
          <Notice>
            {mode === 'reserve'
              ? 'Alokasi mengubah rencana, bukan memindahkan uang. Progres tabungan bertambah setelah uang dipisahkan dan dikonfirmasi.'
              : mode === 'releaseReserve'
                ? 'Alokasi kembali menjadi uang kebutuhan. Tabungan yang sudah tersimpan tidak berubah.'
                : 'Konfirmasi mengurangi uang tersedia dan menambah progres target dengan nominal yang sama.'}
          </Notice>
        </>
      )}
      <FormError error={error} />
      <div className="form-actions">
        <Button variant="secondary" disabled={pending} onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" loading={pending}>
          {mode === 'saveGoal' ? 'Konfirmasi tersimpan' : 'Simpan perubahan'}
        </Button>
      </div>
    </form>
  );
}
const dialogTitles = {
  goal: 'Ubah target impian',
  reserve: 'Tambah alokasi target',
  releaseReserve: 'Sesuaikan alokasi',
  saveGoal: 'Konfirmasi tabungan',
};
export default function Goal() {
  const { profile: p } = useApp(),
    [mode, setMode] = useState(null),
    percent = Math.min(100, Math.round((p.goal.saved / p.goal.target) * 100));
  return (
    <>
      <PageHeading
        title="Target impian"
        subtitle="Beri tempat untuk sesuatu yang benar-benar kamu inginkan."
      >
        <Button variant="secondary" onClick={() => setMode('goal')}>
          <PencilLine size={17} aria-hidden="true" />
          Ubah target
        </Button>
      </PageHeading>
      <div className="goal-page-grid">
        <section className="goal-main panel">
          <div
            className="goal-ring"
            style={{ '--progress': percent + '%' }}
            role="img"
            aria-label={percent + ' persen target tercapai'}
          >
            <div>
              <Target size={28} aria-hidden="true" />
              <strong>{percent}%</strong>
              <span>tersimpan</span>
            </div>
          </div>
          <h2>{p.goal.name}</h2>
          <div className="goal-main-amount">
            <strong>{rupiah(p.goal.saved)}</strong>
            <span>dari {rupiah(p.goal.target)}</span>
          </div>
          <Progress value={percent} label="Progres tabungan tersimpan" />
          <div className="milestones">
            {[25, 50, 75, 100].map((mark) => (
              <span key={mark} className={percent >= mark ? 'reached' : ''}>
                {percent >= mark && <Check size={12} aria-hidden="true" />}
                {mark}%
              </span>
            ))}
          </div>
          <p className="goal-estimate">
            {percent === 100 ? (
              'Target tercapai. Kamu sudah merawat rencana sampai selesai.'
            ) : (
              <>
                Sekitar <strong>{goalWeeks(p)} minggu</strong> lagi jika menyimpan{' '}
                {rupiah(p.goal.weekly)} per minggu.
              </>
            )}
          </p>
        </section>
        <div className="goal-page-side">
          <section className="panel allocation-panel">
            <span>Alokasi untuk target</span>
            <strong>{rupiah(p.reserve)}</strong>
            <p>
              Sudah direncanakan, belum dipisahkan. Pindahkan uang ke tempat tabunganmu terlebih
              dahulu.
            </p>
            <Button
              onClick={() => setMode('saveGoal')}
              disabled={p.reserve < 1 || cash(p) < 1 || percent === 100}
            >
              <Check size={18} aria-hidden="true" />
              Konfirmasi tersimpan
            </Button>
            <Button
              variant="secondary"
              onClick={() => setMode('reserve')}
              disabled={available(p) < 1 || p.reserve + p.goal.saved >= p.goal.target}
            >
              <Plus size={18} aria-hidden="true" />
              Tambah alokasi
            </Button>
            <button
              type="button"
              className="text-button"
              onClick={() => setMode('releaseReserve')}
              disabled={p.reserve < 1}
            >
              <Minus size={16} aria-hidden="true" />
              Sesuaikan alokasi
            </button>
          </section>
          <Notice>
            Uang untuk kebutuhan: <strong>{rupiah(Math.max(0, available(p)))}</strong>. Angka ini
            sudah dikurangi alokasi target, sehingga rencananya tidak terhitung dua kali.
          </Notice>
        </div>
      </div>
      <Dialog
        open={Boolean(mode)}
        onClose={() => setMode(null)}
        title={dialogTitles[mode] || 'Target impian'}
      >
        {mode && <GoalForm key={mode} mode={mode} onClose={() => setMode(null)} />}
      </Dialog>
    </>
  );
}
