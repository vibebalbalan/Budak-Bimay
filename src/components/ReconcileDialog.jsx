import { useState } from 'react';
import { cash, rupiah } from '../../shared/money';
import { useApp } from '../context/AppContext';
import { Button, Dialog, Field, MoneyInput, Notice, FormError, useSubmit } from './ui';
function ReconcileForm({ onClose }) {
  const { profile, version, perform, notify } = useApp();
  const [baseVersion] = useState(version),
    [currentCash] = useState(cash(profile)),
    [amount, setAmount] = useState(Math.max(0, cash(profile))),
    [note, setNote] = useState('');
  const difference = Number(amount) - currentCash;
  const { submit, pending, error } = useSubmit(async () => {
    await perform({ type: 'reconcile', amount: Number(amount), note }, baseVersion);
    notify(
      difference
        ? 'Selisih dicatat sebagai koreksi. Uangmu sudah dicocokkan.'
        : 'Jumlahnya sesuai. Waktu cocokkan uang diperbarui.',
    );
    onClose();
  });
  return (
    <form className="form-stack" onSubmit={submit}>
      <div className="reconcile-summary">
        <span>Uang yang tercatat</span>
        <strong>{rupiah(currentCash)}</strong>
      </div>
      <Notice>
        Hitung uang yang masih tersedia, termasuk alokasi target yang belum dipisahkan. Tabungan
        yang sudah dikonfirmasi tersimpan tidak ikut dihitung.
      </Notice>
      <MoneyInput label="Uang yang sebenarnya ada" value={amount} onChange={setAmount} min={0} />
      <Field
        label="Catatan selisih (opsional)"
        placeholder="Misalnya, ada jajan yang belum dicatat"
        maxLength={100}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="row-between reconcile-difference">
        <span>Selisih catatan</span>
        <strong>
          {difference > 0 ? '+' : difference < 0 ? '−' : ''}
          {rupiah(Math.abs(difference))}
        </strong>
      </div>
      <p className="helper-text">
        Selisih dicatat sebagai koreksi, terpisah dari pemasukan dan pengeluaran.
      </p>
      <FormError error={error} />
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" loading={pending}>
          Cocokkan uang
        </Button>
      </div>
    </form>
  );
}
export default function ReconcileDialog({ open, onClose }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Cocokkan uang"
      description="Sesuaikan catatan dengan uang yang benar-benar ada."
    >
      {open && <ReconcileForm onClose={onClose} />}
    </Dialog>
  );
}
