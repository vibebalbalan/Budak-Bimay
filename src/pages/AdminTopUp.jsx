import { useEffect, useState } from 'react';
import { rupiah } from '../../shared/money';
import {
  Button,
  Empty,
  Field,
  FormError,
  Loading,
  MoneyInput,
  PageHeading,
  useSubmit,
} from '../components/ui';
import { api } from '../lib/api';
import { useDemoCommand } from '../lib/demo';
import { Link } from '../lib/router';

export default function AdminTopUp() {
  const [parents, setParents] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [parentId, setParentId] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const command = useDemoCommand();
  const parent = parents?.find(({ id }) => id === parentId);

  useEffect(() => {
    let active = true;
    api('/admin/parents').then(
      ({ parents }) => {
        if (active) setParents(parents);
      },
      (error) => {
        if (active) setLoadError(error.message);
      },
    );
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const topUp = useSubmit(async () => {
    if (!parent) throw new Error('Pilih akun orang tua terlebih dahulu.');
    setConfirmation(null);
    const result = await command('/admin/topups', { parentId, amount: Number(amount) });
    setParents((current) =>
      current.map((entry) =>
        entry.id === result.parentId ? { ...entry, balance: result.balanceAfter } : entry,
      ),
    );
    setAmount('');
    setConfirmation({ ...result, name: parent.name });
  });

  return (
    <>
      <PageHeading
        title="Isi saldo orang tua"
        subtitle="Tambahkan saldo demo ke dompet akun orang tua."
      >
        <Link className="btn btn-secondary" to="/akun">
          Kembali ke akun
        </Link>
      </PageHeading>
      <section className="panel demo-pay-card">
        {loadError ? (
          <Empty
            title="Daftar akun belum bisa dimuat"
            action={
              <Button
                onClick={() => {
                  setLoadError('');
                  setLoadAttempt((current) => current + 1);
                }}
              >
                Coba lagi
              </Button>
            }
          >
            {loadError}
          </Empty>
        ) : !parents ? (
          <Loading label="Memuat akun orang tua…" />
        ) : !parents.length ? (
          <Empty title="Belum ada akun orang tua" />
        ) : (
          <form className="form-stack" onSubmit={topUp.submit}>
            <Field label="Pilih akun orang tua">
              {(id) => (
                <select
                  id={id}
                  value={parentId}
                  onChange={(event) => {
                    setParentId(event.target.value);
                    topUp.clearError();
                  }}
                  disabled={topUp.pending}
                  required
                >
                  <option value="">Pilih akun</option>
                  {parents.map(({ id, name, username }) => (
                    <option key={id} value={id}>
                      {name} (@{username})
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {parent && (
              <dl className="detail-list">
                <div>
                  <dt>Saldo saat ini</dt>
                  <dd>{rupiah(parent.balance)}</dd>
                </div>
              </dl>
            )}
            <MoneyInput
              label="Nominal isi saldo"
              value={amount}
              onChange={(value) => {
                setAmount(value);
                topUp.clearError();
              }}
              disabled={topUp.pending}
            />
            <FormError error={topUp.error} />
            <Button type="submit" loading={topUp.pending}>
              Isi saldo
            </Button>
          </form>
        )}
        <div role="status">
          {confirmation && (
            <p>
              Saldo {confirmation.name} berhasil ditambah {rupiah(confirmation.amount)}. Saldo
              sekarang {rupiah(confirmation.balanceAfter)}.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
