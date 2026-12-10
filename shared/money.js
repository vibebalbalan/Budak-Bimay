export const categories = ['Jajan', 'Transport', 'Game', 'Belanja'];
export const rupiah = (value) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
export function dateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
export function addDays(days, date = new Date()) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return dateKey(result);
}
export const activeRecords = (profile) => profile.records.filter((record) => !record.voidedAt);
export const cash = (profile) =>
  profile.opening +
  activeRecords(profile).reduce(
    (sum, record) =>
      sum + (['income', 'adjustment'].includes(record.type) ? record.amount : -record.amount),
    0,
  );
export const available = (profile) => cash(profile) - profile.reserve;
export function remainingDays(profile) {
  return Math.max(
    1,
    Math.round(
      (new Date(profile.allowance.next + 'T12:00:00') - new Date(dateKey() + 'T12:00:00')) /
        86400000,
    ),
  );
}
export const daily = (profile) =>
  Math.max(0, Math.floor(available(profile) / remainingDays(profile)));
export function inPeriod(record, period = 'week') {
  if (record.date > dateKey()) return false;
  if (period === 'all') return true;
  if (period === 'month') return record.date.slice(0, 7) === dateKey().slice(0, 7);
  const start = new Date();
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return record.date >= dateKey(start);
}
export const expense = (profile, category, period = 'week') =>
  activeRecords(profile)
    .filter(
      (r) => r.type === 'expense' && inPeriod(r, period) && (!category || r.category === category),
    )
    .reduce((sum, r) => sum + r.amount, 0);
export const goalWeeks = (profile) =>
  Math.ceil(Math.max(0, profile.goal.target - profile.goal.saved) / profile.goal.weekly);
export function simulate(profile, amount) {
  const left = available(profile) - amount;
  return {
    left,
    daily: Math.max(0, Math.floor(left / remainingDays(profile))),
    shortfall: Math.max(0, amount - cash(profile)),
    reservedUsed: Math.min(profile.reserve, Math.max(0, -left)),
    delay: Math.ceil(Math.min(profile.reserve, Math.max(0, -left)) / profile.goal.weekly),
  };
}
export function prettyDate(value) {
  return new Date(value + 'T12:00:00').toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
export function nextAllowance(profile) {
  const date = new Date(profile.allowance.next + 'T12:00:00');
  if (profile.allowance.frequency === 'Harian') date.setDate(date.getDate() + 1);
  else if (profile.allowance.frequency === 'Mingguan') date.setDate(date.getDate() + 7);
  else {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  }
  return dateKey(date);
}
