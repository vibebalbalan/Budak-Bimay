import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Target, Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { activeRecords, categories, inPeriod, rupiah, expense, dateKey } from '../../shared/money';
import { Button, Empty, PageHeading, Progress, SectionHead } from '../components/ui';
import { categoryIcons } from '../components/Records';
function exportCsv(profile, records) {
  const cell = (value) =>
    '"' +
    String(value)
      .replace(/^[=+\-@]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const csv =
    '\ufeff' +
    [
      ['Tanggal', 'Jenis', 'Kategori', 'Catatan', 'Nominal'],
      ...records.map((r) => [r.date, r.type, r.category, r.note, r.amount]),
    ]
      .map((row) => row.map(cell).join(','))
      .join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `myuang-${profile.name.toLowerCase()}-${dateKey()}.csv`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Report() {
  const { profile: p } = useApp(),
    [period, setPeriod] = useState('week');
  const records = activeRecords(p).filter((record) => inPeriod(record, period)),
    total = (type) => records.filter((r) => r.type === type).reduce((sum, r) => sum + r.amount, 0),
    spent = total('expense');
  const breakdown = categories
      .map((category) => ({ category, value: expense(p, category, period) }))
      .sort((a, b) => b.value - a.value),
    biggest = breakdown[0];
  return (
    <>
      <PageHeading
        title={'Cerita uang ' + p.name}
        subtitle="Bahan obrolan untuk mengenali kebiasaan dan menyusun rencana berikutnya."
      >
        <Button
          variant="secondary"
          disabled={!records.length}
          onClick={() => exportCsv(p, records)}
        >
          <Download size={18} aria-hidden="true" />
          Ekspor CSV
        </Button>
      </PageHeading>
      <div className="segmented period-switch">
        <button
          className={period === 'week' ? 'active' : ''}
          aria-pressed={period === 'week'}
          onClick={() => setPeriod('week')}
        >
          Minggu ini
        </button>
        <button
          className={period === 'month' ? 'active' : ''}
          aria-pressed={period === 'month'}
          onClick={() => setPeriod('month')}
        >
          Bulan ini
        </button>
      </div>
      <section className="report-totals" aria-label="Ringkasan periode">
        {[
          { label: 'Pengeluaran', value: spent, icon: ArrowUpRight },
          { label: 'Uang masuk', value: total('income'), icon: ArrowDownLeft },
          { label: 'Dikonfirmasi ditabung', value: total('saving'), icon: Target },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
            <strong>{rupiah(value)}</strong>
          </div>
        ))}
      </section>
      <div className="report-columns">
        <section className="panel">
          <SectionHead
            title="Ke mana uangnya?"
            description="Bagian setiap kategori dari pengeluaran periode ini."
          />
          {spent ? (
            <div className="report-breakdown">
              {breakdown.map(({ category, value }) => {
                const Icon = categoryIcons[category];
                return (
                  <div key={category}>
                    <div className="row-between">
                      <span className="inline-icon">
                        <Icon size={19} aria-hidden="true" />
                        <strong>{category}</strong>
                      </span>
                      <strong>{rupiah(value)}</strong>
                    </div>
                    <Progress
                      value={spent ? (value / spent) * 100 : 0}
                      label={'Persentase pengeluaran ' + category}
                    />
                    <small>{Math.round((value / spent) * 100)}% dari pengeluaran</small>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty title="Belum ada pengeluaran periode ini">
              Catatan akan membantu kamu mengenali kebiasaan uangmu.
            </Empty>
          )}
        </section>
        <aside className="report-reflection">
          <h2>Obrolan minggu ini</h2>
          <p className="reflection-question">
            {spent
              ? 'Apakah pengeluaran ' +
                biggest.category.toLowerCase() +
                ' sudah sesuai dengan kebutuhanmu?'
              : 'Apa satu hal yang ingin kamu rencanakan dengan uang sakumu?'}
          </p>
          <p>
            {spent
              ? biggest.category +
                ' menjadi pengeluaran terbesar, ' +
                rupiah(biggest.value) +
                '. Ceritakan mana yang paling bermanfaat dan apa yang ingin kamu ubah.'
              : 'Mulai dari satu target atau catatan kecil. Kalian bisa meninjaunya bersama minggu depan.'}
          </p>
          <div className="report-correction">
            <span>Koreksi uang periode ini</span>
            <strong>
              {total('adjustment') < 0 ? '−' : ''}
              {rupiah(Math.abs(total('adjustment')))}
            </strong>
            <small>Koreksi dipisahkan dari masuk dan keluar.</small>
          </div>
        </aside>
      </div>
      <p className="calculation-note">
        Ringkasan mengikuti catatan yang diisi dan tidak mengasumsikan seluruh pemasukan habis dalam
        periode yang sama.
      </p>
    </>
  );
}
