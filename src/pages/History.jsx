import { useMemo, useState } from 'react';
import { Plus, Search, PencilLine, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { activeRecords, inPeriod, prettyDate, rupiah } from '../../shared/money';
import Records, { RecordIcon } from '../components/Records';
import { Button, Dialog, Empty, Field, FormError, PageHeading, useSubmit } from '../components/ui';
function RecordDetail({ record, onClose, onEdit }) {
  const { perform, notify } = useApp(),
    [confirm, setConfirm] = useState(false);
  const { pending, error, submit } = useSubmit(async () => {
    await perform({ type: 'voidRecord', id: record.id });
    onClose();
    notify('Catatan dibatalkan.', {
      label: 'Urungkan',
      onClick: async () => {
        await perform({ type: 'restoreRecord', id: record.id });
        notify('Catatan dikembalikan.');
      },
    });
  });
  return (
    <div className="form-stack">
      <div className="record-detail-heading">
        <RecordIcon record={record} />
        <strong>
          {record.type === 'income' || (record.type === 'adjustment' && record.amount > 0)
            ? '+'
            : '−'}
          {rupiah(Math.abs(record.amount))}
        </strong>
      </div>
      <dl className="detail-list">
        <div>
          <dt>Catatan</dt>
          <dd>{record.note}</dd>
        </div>
        <div>
          <dt>Kategori</dt>
          <dd>{record.category}</dd>
        </div>
        <div>
          <dt>Tanggal</dt>
          <dd>{prettyDate(record.date)}</dd>
        </div>
        <div>
          <dt>Jenis</dt>
          <dd>
            {
              {
                income: 'Uang masuk',
                expense: 'Uang keluar',
                saving: 'Konfirmasi tabungan',
                adjustment: 'Koreksi uang',
              }[record.type]
            }
          </dd>
        </div>
      </dl>
      <FormError error={error} />
      {confirm ? (
        <form onSubmit={submit} className="confirm-inline">
          <h3>Batalkan catatan ini?</h3>
          <p>
            Pengaruhnya pada sisa uang dan target akan dikembalikan. Catatan tetap tersimpan sebagai
            riwayat pembatalan di server.
          </p>
          <div className="form-actions">
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={pending}>
              Kembali
            </Button>
            <Button type="submit" variant="danger" loading={pending}>
              Ya, batalkan
            </Button>
          </div>
        </form>
      ) : (
        <div className="detail-actions">
          {['expense', 'income'].includes(record.type) && !record.scheduleDate && (
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                onEdit(record);
              }}
            >
              <PencilLine size={17} aria-hidden="true" />
              Edit catatan
            </Button>
          )}
          <Button variant="ghost-danger" onClick={() => setConfirm(true)}>
            <Trash2 size={17} aria-hidden="true" />
            Batalkan catatan
          </Button>
        </div>
      )}
    </div>
  );
}
export default function History({ onRecord, onEdit }) {
  const { profile } = useApp(),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState('all'),
    [period, setPeriod] = useState('all'),
    [limit, setLimit] = useState(20),
    [selected, setSelected] = useState(null);
  const records = useMemo(
    () =>
      activeRecords(profile).filter(
        (r) =>
          (filter === 'all' || r.type === filter) &&
          inPeriod(r, period) &&
          (r.note + ' ' + r.category).toLowerCase().includes(search.toLowerCase()),
      ),
    [profile, search, filter, period],
  );
  return (
    <>
      <PageHeading
        title="Catatan uang"
        subtitle="Lihat jejak uangmu, perbaiki catatan yang terlewat."
      >
        <Button onClick={() => onRecord()}>
          <Plus size={18} aria-hidden="true" />
          Catat uang
        </Button>
      </PageHeading>
      <section className="panel">
        <div className="history-controls">
          <Field label="Cari catatan">
            {(id) => (
              <div className="search-input">
                <Search size={18} aria-hidden="true" />
                <input
                  id={id}
                  placeholder="Nama atau kategori"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setLimit(20);
                  }}
                  type="search"
                />
              </div>
            )}
          </Field>
          <Field label="Periode">
            {(id) => (
              <select
                id={id}
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value);
                  setLimit(20);
                }}
              >
                <option value="all">Semua waktu</option>
                <option value="week">Minggu ini</option>
                <option value="month">Bulan ini</option>
              </select>
            )}
          </Field>
        </div>
        <div className="filter-tabs" aria-label="Filter jenis catatan">
          {[
            ['all', 'Semua'],
            ['expense', 'Keluar'],
            ['income', 'Masuk'],
            ['saving', 'Tabungan'],
            ['adjustment', 'Koreksi'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={filter === value ? 'active' : ''}
              aria-pressed={filter === value}
              onClick={() => {
                setFilter(value);
                setLimit(20);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="history-count">{records.length} catatan ditemukan</div>
        {records.length ? (
          <Records records={records.slice(0, limit)} onSelect={setSelected} />
        ) : (
          <Empty title="Belum ada catatan yang cocok">
            Coba kata pencarian atau filter lain. Catatan baru akan tampil di sini.
          </Empty>
        )}
        {records.length > limit && (
          <Button variant="secondary" onClick={() => setLimit(limit + 20)}>
            Lihat catatan berikutnya
          </Button>
        )}
      </section>
      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} title="Detail catatan">
        {selected && (
          <RecordDetail
            key={selected.id}
            record={selected}
            onClose={() => setSelected(null)}
            onEdit={onEdit}
          />
        )}
      </Dialog>
    </>
  );
}
