import {
  Utensils,
  Bus,
  Gamepad2,
  ShoppingBag,
  ArrowDownLeft,
  PencilLine,
  Target,
  MoreHorizontal,
} from 'lucide-react';
import { prettyDate, rupiah } from '../../shared/money';
import { Empty } from './ui';
export const categoryIcons = {
  Jajan: Utensils,
  Transport: Bus,
  Game: Gamepad2,
  Belanja: ShoppingBag,
};
export function RecordIcon({ record }) {
  const Icon =
    record.type === 'income'
      ? ArrowDownLeft
      : record.type === 'saving'
        ? Target
        : record.type === 'adjustment'
          ? PencilLine
          : categoryIcons[record.category] || ShoppingBag;
  return (
    <span className={`record-icon ${record.type}`}>
      <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
    </span>
  );
}
export default function Records({ records, onSelect, compact = false }) {
  if (!records.length)
    return (
      <Empty title="Belum ada catatan">
        Mulai dari uang masuk atau pengeluaran kecil hari ini.
      </Empty>
    );
  return (
    <div className={`record-list ${compact ? 'compact' : ''}`}>
      {records.map((record) => (
        <div className="record-row" key={record.id}>
          <RecordIcon record={record} />
          <div className="record-description">
            <strong>{record.note}</strong>
            <span>
              {record.category} · {prettyDate(record.date)}
            </span>
          </div>
          <span className={`record-value ${record.type === 'income' ? 'income' : ''}`}>
            {record.type === 'income' || (record.type === 'adjustment' && record.amount > 0)
              ? '+'
              : record.type === 'adjustment'
                ? '−'
                : '−'}
            {rupiah(Math.abs(record.amount))}
          </span>
          {onSelect && (
            <button
              type="button"
              className="icon-button"
              aria-label={'Detail catatan ' + record.note}
              onClick={() => onSelect(record)}
            >
              <MoreHorizontal size={20} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
