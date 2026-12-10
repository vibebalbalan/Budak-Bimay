import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, LoaderCircle, X, Inbox } from 'lucide-react';
export function Button({
  children,
  variant = 'primary',
  loading,
  type = 'button',
  className = '',
  ...props
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${className}`}
      {...props}
      disabled={props.disabled || loading}
    >
      {loading && <LoaderCircle size={18} className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
export function Field({ label, hint, error, id, children, ...props }) {
  const generated = useId(),
    inputId = id || generated;
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={inputId}>{label}</label>
      {children ? (
        children(inputId)
      ) : (
        <input
          id={inputId}
          {...props}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint || error ? inputId + '-hint' : undefined}
        />
      )}
      {(error || hint) && (
        <small id={inputId + '-hint'} className={error ? 'field-error' : 'field-hint'}>
          {error || hint}
        </small>
      )}
    </div>
  );
}
export function MoneyInput({
  label = 'Nominal',
  value,
  onChange,
  min = 1,
  max = 1_000_000_000,
  hint,
  ...props
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="money-input">
          <span>Rp</span>
          <input
            {...props}
            id={id}
            type="number"
            min={min}
            max={max}
            step="1"
            inputMode="numeric"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required
          />
        </div>
      )}
    </Field>
  );
}
export function FormError({ error }) {
  return error ? (
    <div className="alert alert-error" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <div>
        <p>{error}</p>
        {error.includes('perangkat lain') && (
          <button type="button" className="text-button" onClick={() => window.location.reload()}>
            Muat ulang data terbaru
          </button>
        )}
      </div>
    </div>
  ) : null;
}
export function Notice({ children, tone = '' }) {
  return (
    <div className={`notice ${tone}`}>
      <AlertCircle size={18} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
export function Empty({ title, children, action }) {
  return (
    <div className="empty-state">
      <Inbox size={30} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Loading({ label = 'Memuat catatan uang…' }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle size={28} className="spin" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}
export function Progress({ value, label, className = '' }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`progress ${className}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <span style={{ width: clamped + '%' }} />
    </div>
  );
}
export function Dialog({ open, onClose, title, description, children, className = '' }) {
  const ref = useRef(null),
    titleId = useId(),
    descriptionId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p id={descriptionId}>{description}</p>}
          </div>
          <button type="button" className="icon-button" aria-label="Tutup dialog" onClick={onClose}>
            <X size={21} aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function SectionHead({ title, children, description }) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}
export function PageHeading({ title, subtitle, children }) {
  return (
    <header className="page-heading">
      <div>
        <h1 tabIndex={-1}>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
export function useSubmit(callback) {
  const [error, setError] = useState(''),
    [pending, setPending] = useState(false),
    guard = useRef(false);
  return {
    error,
    pending,
    clearError: () => setError(''),
    submit: async (event) => {
      event?.preventDefault();
      if (guard.current) return;
      guard.current = true;
      setPending(true);
      setError('');
      try {
        await callback();
      } catch (e) {
        setError(e.message);
      } finally {
        guard.current = false;
        setPending(false);
      }
    },
  };
}
