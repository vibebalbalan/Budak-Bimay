import { useEffect, useState } from 'react';
import { Check, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { categories, dateKey, rupiah } from '../../shared/money';
import { useApp } from '../context/AppContext';
import { Button, Dialog, Field, MoneyInput, FormError, useSubmit } from './ui';
function RecordForm({ initial, defaultKind, onClose }) {
  const { perform, version, notify, busy } = useApp();
  const [baseVersion] = useState(version),
    [kind, setKind] = useState(initial?.type || defaultKind || 'expense'),
    [amount, setAmount] = useState(initial?.amount || ''),
    [category, setCategory] = useState(initial?.category || 'Jajan'),
    [note, setNote] = useState(initial?.note || ''),
    [date, setDate] = useState(initial?.date || dateKey());
  const { submit, error, pending } = useSubmit(async () => {
    await perform(
      {
        type: initial ? 'editRecord' : 'record',
        id: initial?.id,
        kind,
        amount: Number(amount),
        category,
        note,
        date,
      },
      baseVersion,
    );
    notify(
      initial ? 'Perubahan catatan disimpan.' : 'Catatan disimpan. Sisa uangmu sudah diperbarui.',
    );
    onClose();
  });
  return (
    <form onSubmit={submit} className="form-stack">
      <fieldset disabled={pending || busy}>
        <legend className="sr-only">Detail catatan uang</legend>
        {!initial && (
          <div className="segmented" aria-label="Jenis catatan">
            <button
              type="button"
              className={kind === 'expense' ? 'active' : ''}
              aria-pressed={kind === 'expense'}
              onClick={() => setKind('expense')}
            >
              <ArrowUpRight size={17} aria-hidden="true" />
              Uang keluar
            </button>
            <button
              type="button"
              className={kind === 'income' ? 'active' : ''}
              aria-pressed={kind === 'income'}
              onClick={() => setKind('income')}
            >
              <ArrowDownLeft size={17} aria-hidden="true" />
              Uang masuk
            </button>
          </div>
        )}
        <MoneyInput value={amount} onChange={setAmount} autoFocus placeholder="0" />
        <div className="quick-amounts">
          {[5000, 10000, 20000, 50000].map((value) => (
            <button type="button" key={value} onClick={() => setAmount(value)}>
              {rupiah(value)}
            </button>
          ))}
        </div>
        {kind === 'expense' && (
          <Field label="Kategori">
            {(id) => (
              <select id={id} value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Field
          label={initial ? 'Catatan' : 'Untuk apa? (opsional)'}
          name="note"
          placeholder={
            kind === 'expense' ? 'Misalnya, makan siang di sekolah' : 'Misalnya, uang saku dari Ibu'
          }
          maxLength={100}
          required={Boolean(initial)}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Field
          label="Tanggal"
          name="date"
          type="date"
          max={dateKey()}
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </fieldset>
      <FormError error={error} />
      <p className="helper-text">
        {kind === 'income'
          ? 'Catat setelah uang benar-benar kamu terima di luar aplikasi.'
          : 'Tetap catat pengeluaran yang sudah terjadi, termasuk jika melewati anggaran.'}
      </p>
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" loading={pending} disabled={busy}>
          <Check size={18} aria-hidden="true" />
          {initial ? 'Simpan perubahan' : 'Simpan catatan'}
        </Button>
      </div>
    </form>
  );
}
export default function RecordDialog({ open, onClose, initial, defaultKind }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? 'Edit catatan' : 'Catat uang'}
      description="Catatan kecil untuk mengenali uangmu."
    >
      {open && <RecordForm initial={initial} defaultKind={defaultKind} onClose={onClose} />}
    </Dialog>
  );
}
