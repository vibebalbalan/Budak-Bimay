import { useState } from 'react';
import { Check, CalendarDays, Users, MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { categories, dateKey, expense, prettyDate, rupiah } from '../../shared/money';
import {
  Button,
  Empty,
  Field,
  FormError,
  MoneyInput,
  Notice,
  PageHeading,
  Progress,
  SectionHead,
  useSubmit,
} from '../components/ui';
import { categoryIcons } from '../components/Records';
export function Budget() {
  const { profile: p, version, perform, notify } = useApp(),
    [baseVersion, setBaseVersion] = useState(version),
    [values, setValues] = useState({ ...p.budgets });
  const total = Object.values(values).reduce((sum, value) => sum + Number(value || 0), 0);
  const { submit, error, pending } = useSubmit(async () => {
    const result = await perform({ type: 'budget', values }, baseVersion);
    setBaseVersion(result.version);
    notify('Kesepakatan anggaran mingguan disimpan.');
  });
  return (
    <>
      <PageHeading
        title={'Anggaran ' + p.name}
        subtitle="Buat kesepakatan yang sesuai kebutuhan, lalu tinjau bersama."
      />
      <form className="agreement-layout" onSubmit={submit}>
        <div className="budget-editor">
          {categories.map((category) => {
            const Icon = categoryIcons[category],
              used = expense(p, category),
              limit = Number(values[category] || 0);
            return (
              <section key={category} className="panel budget-category">
                <header>
                  <span className="record-icon">
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <h2>{category}</h2>
                  <span className={used > limit ? 'budget-over' : ''}>
                    {used > limit ? 'Melebihi rencana' : 'Minggu ini'}
                  </span>
                </header>
                <MoneyInput
                  label="Anggaran per minggu"
                  min={0}
                  value={values[category]}
                  onChange={(value) => setValues({ ...values, [category]: value })}
                />
                <Progress
                  value={limit ? (used / limit) * 100 : used ? 100 : 0}
                  label={'Pemakaian anggaran ' + category}
                  className={used > limit ? 'warning' : ''}
                />
                <div className="row-between budget-usage">
                  <span>Terpakai {rupiah(used)}</span>
                  <strong>
                    {used > limit
                      ? 'Lebih ' + rupiah(used - limit)
                      : 'Sisa ' + rupiah(limit - used)}
                  </strong>
                </div>
              </section>
            );
          })}
        </div>
        <aside className="panel agreement-summary">
          <Users size={26} aria-hidden="true" />
          <h2>Rencana minggu ini</h2>
          <dl className="detail-list">
            <div>
              <dt>Total anggaran</dt>
              <dd>{rupiah(total)}</dd>
            </div>
            <div>
              <dt>Uang saku {p.allowance.frequency.toLowerCase()}</dt>
              <dd>{rupiah(p.allowance.amount)}</dd>
            </div>
          </dl>
          <p>
            Anggaran memakai periode Senin sampai Minggu. Nominal uang saku mengikuti frekuensi yang
            dipilih.
          </p>
          <Notice>
            Anggaran memberi panduan, bukan memblokir pembelian. Pengeluaran yang sudah terjadi
            tetap bisa dicatat.
          </Notice>
          <FormError error={error} />
          <Button type="submit" loading={pending}>
            <Check size={18} aria-hidden="true" />
            Simpan kesepakatan
          </Button>
        </aside>
      </form>
    </>
  );
}
export function Allowance({ onRecord }) {
  const { profile: p, version, perform, notify } = useApp(),
    [baseVersion, setBaseVersion] = useState(version),
    [amount, setAmount] = useState(p.allowance.amount),
    [frequency, setFrequency] = useState(p.allowance.frequency),
    [next, setNext] = useState(p.allowance.next);
  const { submit, pending, error } = useSubmit(async () => {
    const result = await perform(
      { type: 'allowance', amount: Number(amount), frequency, next },
      baseVersion,
    );
    setBaseVersion(result.version);
    notify('Rencana uang saku disimpan.');
  });
  return (
    <>
      <PageHeading
        title="Rencana uang saku"
        subtitle={
          'Atur konteks uang saku untuk ' + p.name + '. Pemberian uang tetap di luar aplikasi.'
        }
      />
      <div className="two-column-page">
        <section className="panel">
          <SectionHead title="Jadwal dan nominal" />
          <form className="form-stack" onSubmit={submit}>
            <MoneyInput value={amount} onChange={setAmount} />
            <Field label="Frekuensi">
              {(id) => (
                <select id={id} value={frequency} onChange={(e) => setFrequency(e.target.value)}>
                  {['Harian', 'Mingguan', 'Bulanan'].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field
              label="Tanggal pemberian berikutnya"
              type="date"
              required
              min={dateKey()}
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <FormError error={error} />
            <Button type="submit" loading={pending}>
              <CalendarDays size={18} aria-hidden="true" />
              Simpan rencana
            </Button>
          </form>
        </section>
        <div className="form-stack">
          <section className="panel allowance-guide">
            <CalendarDays size={30} aria-hidden="true" />
            <h2>Rencana yang tercatat</h2>
            <strong>{prettyDate(p.allowance.next)}</strong>
            <p>
              {rupiah(p.allowance.amount)} · {p.allowance.frequency.toLowerCase()}
            </p>
            <Notice>
              Jadwal tidak otomatis menambah uang. Konfirmasi penerimaan dari beranda setelah uang
              benar-benar diterima. Satu periode hanya bisa dikonfirmasi sekali.
            </Notice>
          </section>
          <section className="panel form-stack">
            <h2>Diberikan di luar jadwal?</h2>
            <p className="helper-text">
              Gunakan catatan uang masuk. Hindari mencatat pemberian yang sama lagi melalui
              konfirmasi jadwal.
            </p>
            <Button variant="secondary" onClick={() => onRecord('income')}>
              Catat uang masuk
            </Button>
          </section>
        </div>
      </div>
    </>
  );
}
function DiscussionForm({ plan }) {
  const { perform, notify } = useApp(),
    [message, setMessage] = useState('');
  const { submit, pending, error } = useSubmit(async () => {
    await perform({ type: 'discuss', id: plan.id, message });
    notify('Hasil obrolan disimpan. Anak bisa membacanya di rencana pembelian.');
  });
  return (
    <form onSubmit={submit} className="form-stack">
      <Field label="Hasil obrolan bersama">
        {(id) => (
          <textarea
            id={id}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            maxLength={300}
            rows={3}
            placeholder="Misalnya, kita sisihkan uang dua minggu lagi."
          />
        )}
      </Field>
      <FormError error={error} />
      <Button type="submit" loading={pending}>
        <Check size={18} aria-hidden="true" />
        Tandai sudah dibicarakan
      </Button>
    </form>
  );
}
export function Discussions() {
  const { profile: p } = useApp(),
    [filter, setFilter] = useState('pending'),
    plans = p.plans.filter((plan) => filter === 'all' || plan.status === filter);
  return (
    <>
      <PageHeading
        title="Ruang diskusi"
        subtitle={'Dengarkan keinginan ' + p.name + ', lalu catat kesepakatan bersama.'}
      />
      <div className="filter-tabs">
        {[
          ['pending', 'Belum dibicarakan'],
          ['discussed', 'Sudah dibicarakan'],
          ['all', 'Semua'],
        ].map(([value, label]) => (
          <button
            key={value}
            className={filter === value ? 'active' : ''}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {plans.length ? (
        <div className="discussion-grid">
          {plans.map((plan) => (
            <article key={plan.id} className="panel discussion-card">
              <div className="row-between">
                <span className={`status-label ${plan.status}`}>
                  {plan.status === 'pending' ? 'Belum dibicarakan' : 'Sudah dibicarakan'}
                </span>
                <MessageCircle size={21} aria-hidden="true" />
              </div>
              <h2>{plan.name}</h2>
              <strong className="discussion-amount">{rupiah(plan.amount)}</strong>
              <p>
                {plan.note ||
                  'Belum ada alasan tambahan. Mulai dengan menanyakan apa yang membuatnya menarik.'}
              </p>
              {plan.status === 'pending' ? (
                <DiscussionForm key={plan.id + '-' + p.id} plan={plan} />
              ) : (
                <div className="discussion-message">
                  <strong>Hasil obrolan</strong>
                  <p>{plan.message}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty title="Belum ada rencana di bagian ini">
            Anak dapat menghitung dampak pembelian dan menyimpan rencananya untuk dibicarakan.
          </Empty>
        </div>
      )}
      <Notice>
        Hasil diskusi mencatat kesepakatan keluarga. Keputusan tidak menjalankan pembelian atau
        memindahkan uang.
      </Notice>
    </>
  );
}
