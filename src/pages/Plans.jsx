import { useState } from 'react';
import { ShoppingBag, Check, MessageCircle, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { simulate, rupiah } from '../../shared/money';
import {
  Button,
  Dialog,
  Empty,
  Field,
  FormError,
  MoneyInput,
  Notice,
  PageHeading,
  SectionHead,
  useSubmit,
} from '../components/ui';
function PlanForm({ scenario, onClose }) {
  const { perform, notify, version } = useApp(),
    [baseVersion] = useState(version),
    [name, setName] = useState(scenario?.name || ''),
    [amount, setAmount] = useState(scenario?.amount || ''),
    [note, setNote] = useState('');
  const { submit, pending, error } = useSubmit(async () => {
    await perform({ type: 'plan', name, amount: Number(amount), note }, baseVersion);
    notify('Rencana tersimpan di ruang diskusi keluarga.');
    onClose();
  });
  return (
    <form onSubmit={submit} className="form-stack">
      <Field
        label="Apa yang ingin kamu beli?"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        required
        autoFocus
      />
      <MoneyInput value={amount} onChange={setAmount} />
      <Field label="Kenapa kamu menginginkannya? (opsional)">
        {(id) => (
          <textarea
            id={id}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="Ceritakan alasanmu untuk dibicarakan bersama."
            rows={3}
          />
        )}
      </Field>
      <Notice>
        Rencana ini tidak mengubah catatan uang. Orang tua dapat membacanya di ruang diskusi.
      </Notice>
      <FormError error={error} />
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" loading={pending}>
          Simpan rencana
        </Button>
      </div>
    </form>
  );
}
export default function Plans() {
  const { profile: p } = useApp(),
    [name, setName] = useState(''),
    [amount, setAmount] = useState(''),
    [scenario, setScenario] = useState(null),
    [open, setOpen] = useState(false);
  const result = scenario ? simulate(p, scenario.amount) : null;
  return (
    <>
      <PageHeading
        title="Pikirkan sebelum membeli"
        subtitle="Lihat pengaruh sebuah keinginan pada kebutuhan dan targetmu."
      >
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <Plus size={18} aria-hidden="true" />
          Buat rencana
        </Button>
      </PageHeading>
      <div className="simulation-grid">
        <section className="panel">
          <SectionHead
            title="Kalau aku beli ini?"
            description="Coba nominalnya. Uangmu tidak berubah."
          />
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              setScenario({ name: name.trim(), amount: Number(amount) });
            }}
          >
            <Field
              label="Nama barang atau kegiatan"
              placeholder="Misalnya, buku gambar"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
            />
            <MoneyInput value={amount} onChange={setAmount} placeholder="0" />
            <Button type="submit">
              <ShoppingBag size={18} aria-hidden="true" />
              Hitung pengaruhnya
            </Button>
          </form>
        </section>
        <section className="simulation-result" aria-live="polite">
          {result ? (
            <>
              <p>Setelah membeli {scenario.name}</p>
              <h2>{rupiah(scenario.amount)}</h2>
              <dl className="detail-list">
                <div>
                  <dt>Sisa untuk kebutuhan</dt>
                  <dd>{rupiah(Math.max(0, result.left))}</dd>
                </div>
                <div>
                  <dt>Perkiraan jatah harian</dt>
                  <dd>{rupiah(result.daily)}/hari</dd>
                </div>
                <div>
                  <dt>Alokasi target yang terpakai</dt>
                  <dd>{rupiah(result.reservedUsed)}</dd>
                </div>
              </dl>
              <p className="simulation-explanation">
                {result.shortfall
                  ? 'Uang tercatat masih kurang ' +
                    rupiah(result.shortfall) +
                    '. Kamu bisa menunda dan membicarakan rencana ini.'
                  : result.delay
                    ? 'Jika alokasi yang terpakai diganti melalui rencana tabungan mingguan, perkiraan target mundur ' +
                      result.delay +
                      ' minggu.'
                    : 'Pembelian ini masih di luar alokasi target. Pertimbangkan juga kebutuhan sampai uang saku berikutnya.'}
              </p>
              <Button variant="secondary" onClick={() => setOpen(true)}>
                <MessageCircle size={18} aria-hidden="true" />
                Simpan untuk dibicarakan
              </Button>
            </>
          ) : (
            <Empty title="Lihat gambaran sebelum memutuskan">
              Isi satu keinginan dan nominalnya. Hasil perhitungan akan muncul di sini.
            </Empty>
          )}
        </section>
      </div>
      <section className="panel">
        <SectionHead
          title="Rencana yang kamu simpan"
          description="Keinginan yang bisa dibicarakan bersama keluarga."
        />
        {p.plans.length ? (
          <div className="plan-list">
            {p.plans.map((plan) => (
              <article key={plan.id} className="plan-item">
                <div className="row-between">
                  <h3>{plan.name}</h3>
                  <strong>{rupiah(plan.amount)}</strong>
                </div>
                <span className={`status-label ${plan.status}`}>
                  {plan.status === 'discussed' ? (
                    <>
                      <Check size={14} aria-hidden="true" />
                      Sudah dibicarakan
                    </>
                  ) : (
                    'Belum dibicarakan'
                  )}
                </span>
                {plan.note && <p>{plan.note}</p>}
                {plan.message && (
                  <div className="discussion-message">
                    <strong>Hasil obrolan</strong>
                    <p>{plan.message}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <Empty title="Belum ada rencana tersimpan">
            Pilih satu keinginan untuk mulai membicarakannya.
          </Empty>
        )}
      </section>
      <p className="calculation-note">
        Perhitungan memakai catatan saat ini. Perkiraan tambahan waktu memakai rencana tabungan
        mingguan yang kamu isi.
      </p>
      <Dialog open={open} onClose={() => setOpen(false)} title="Rencana pembelian">
        {open && <PlanForm scenario={scenario} onClose={() => setOpen(false)} />}
      </Dialog>
    </>
  );
}
