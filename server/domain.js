import { randomUUID } from 'node:crypto';
import { categories, dateKey, addDays, cash, available, nextAllowance } from '../shared/money.js';

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function check(condition, message) {
  if (!condition) throw new AppError(message);
}
function amount(value, zero = false) {
  const number = Number(value);
  check(
    Number.isSafeInteger(number) && number >= (zero ? 0 : 1) && number <= 1_000_000_000,
    'Masukkan nominal Rupiah bulat yang valid.',
  );
  return number;
}
function text(value, label, max = 100, required = false) {
  const result = String(value ?? '').trim();
  check(
    result.length <= max && (!required || result.length > 0),
    `${label} ${required ? 'wajib diisi dan ' : ''}maksimal ${max} karakter.`,
  );
  return result;
}
function validDate(value, future = false) {
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Tanggal tidak valid.');
  const date = new Date(value + 'T12:00:00');
  check(!Number.isNaN(date.getTime()) && dateKey(date) === value, 'Tanggal tidak valid.');
  check(future || value <= dateKey(), 'Tanggal catatan tidak boleh di masa depan.');
  return value;
}
export function createProfile(id, name, age = 12, empty = false) {
  const nadia = id === 'nadia';
  return {
    id,
    name,
    age,
    opening: empty ? 0 : nadia ? 210000 : 140000,
    reserve: empty ? 0 : nadia ? 50000 : 30000,
    goal: {
      name: nadia ? 'Kamera pertamaku' : 'Sepatu impian',
      target: nadia ? 1200000 : 450000,
      saved: empty ? 0 : nadia ? 400000 : 270000,
      weekly: nadia ? 50000 : 20000,
    },
    budgets: { Jajan: 60000, Transport: 30000, Game: 25000, Belanja: 35000 },
    allowance: { amount: nadia ? 200000 : 150000, frequency: 'Mingguan', next: addDays(5) },
    records:
      empty || nadia
        ? []
        : [
            {
              id: 'seed-1',
              type: 'expense',
              amount: 12000,
              category: 'Jajan',
              note: 'Makan siang',
              date: dateKey(),
            },
            {
              id: 'seed-2',
              type: 'expense',
              amount: 8000,
              category: 'Transport',
              note: 'Angkot sekolah',
              date: addDays(-1),
            },
            {
              id: 'seed-3',
              type: 'expense',
              amount: 20000,
              category: 'Game',
              note: 'Voucher game',
              date: addDays(-1),
            },
            {
              id: 'seed-4',
              type: 'expense',
              amount: 10000,
              category: 'Jajan',
              note: 'Roti & susu',
              date: addDays(-2),
            },
          ],
    plans: [],
    reviews: [],
    lastReconciled: null,
    quiz: { index: 0, answer: null, score: 0, finished: false },
    receivedSchedules: [],
  };
}
export const questions = [
  {
    text: 'Uang saku berikutnya masih 5 hari. Apa yang perlu dilihat sebelum jajan?',
    options: [
      'Sisa uang dan kebutuhan sampai hari itu',
      'Barang yang sedang viral',
      'Uang saku teman',
    ],
    correct: 0,
    explanation: 'Sisa uang dan kebutuhan membantu kamu membuat keputusan sesuai rencana.',
  },
  {
    text: 'Kamu ingin sepatu baru, tetapi sepatu lama masih layak. Ini termasuk…',
    options: ['Kebutuhan mendesak', 'Keinginan yang bisa direncanakan', 'Pengeluaran wajib'],
    correct: 1,
    explanation: 'Keinginan boleh dimiliki. Buat target supaya uangnya siap saat kamu membelinya.',
  },
  {
    text: 'Catatan uang berbeda dengan isi dompet. Apa langkah yang membantu?',
    options: ['Biarkan saja', 'Hapus semua catatan', 'Periksa catatan dan cocokkan uang'],
    correct: 2,
    explanation: 'Mencocokkan uang membuat rencanamu kembali sesuai keadaan sebenarnya.',
  },
];
export function applyAction(original, action, user) {
  const p = structuredClone(original);
  check(action && typeof action.type === 'string', 'Aksi tidak valid.');
  if (['budget', 'allowance', 'discuss'].includes(action.type) && user.role !== 'parent')
    throw new AppError('Pengaturan ini hanya dapat diubah orang tua.', 403);
  const now = new Date().toISOString();
  switch (action.type) {
    case 'record': {
      check(['income', 'expense'].includes(action.kind), 'Pilih jenis catatan.');
      const value = amount(action.amount),
        date = validDate(action.date);
      check(
        action.kind !== 'expense' || categories.includes(action.category),
        'Pilih kategori pengeluaran.',
      );
      p.records.unshift({
        id: randomUUID(),
        type: action.kind,
        amount: value,
        category: action.kind === 'income' ? 'Uang masuk' : action.category,
        note:
          text(action.note, 'Catatan', 100) ||
          (action.kind === 'income' ? 'Uang masuk' : 'Pengeluaran'),
        date,
        createdAt: now,
        createdBy: user.id,
      });
      break;
    }
    case 'editRecord': {
      const record = p.records.find((r) => r.id === action.id && !r.voidedAt);
      check(
        record && ['income', 'expense'].includes(record.type),
        'Catatan ini tidak bisa diedit.',
      );
      record.amount = amount(action.amount);
      record.date = validDate(action.date);
      record.note = text(action.note, 'Catatan', 100, true);
      if (record.type === 'expense') {
        check(categories.includes(action.category), 'Pilih kategori.');
        record.category = action.category;
      }
      record.updatedAt = now;
      record.updatedBy = user.id;
      break;
    }
    case 'voidRecord': {
      const record = p.records.find((r) => r.id === action.id && !r.voidedAt);
      check(record, 'Catatan sudah dibatalkan atau tidak ditemukan.');
      if (record.type === 'saving') {
        check(p.goal.saved >= record.amount, 'Progres tabungan sudah berubah.');
        p.goal.saved -= record.amount;
        p.reserve += record.amount;
      }
      if (record.type === 'adjustment') p.lastReconciled = null;
      if (record.scheduleDate)
        p.receivedSchedules = p.receivedSchedules.filter((d) => d !== record.scheduleDate);
      record.voidedAt = now;
      record.voidedBy = user.id;
      break;
    }
    case 'restoreRecord': {
      const record = p.records.find((r) => r.id === action.id && r.voidedAt);
      check(record, 'Catatan tidak ditemukan.');
      if (record.type === 'saving') {
        check(
          p.reserve >= record.amount && p.goal.saved + record.amount <= p.goal.target,
          'Alokasi target sudah berubah. Catatan belum bisa dikembalikan.',
        );
        p.goal.saved += record.amount;
        p.reserve -= record.amount;
      }
      if (record.scheduleDate) {
        check(
          !p.receivedSchedules.includes(record.scheduleDate),
          'Penerimaan periode ini sudah dicatat.',
        );
        p.receivedSchedules.push(record.scheduleDate);
      }
      delete record.voidedAt;
      delete record.voidedBy;
      break;
    }
    case 'reserve': {
      const value = amount(action.amount);
      check(value <= available(p), 'Nominal melebihi uang yang belum dialokasikan.');
      check(p.goal.saved + p.reserve + value <= p.goal.target, 'Alokasi melebihi sisa target.');
      p.reserve += value;
      break;
    }
    case 'releaseReserve': {
      const value = amount(action.amount);
      check(value <= p.reserve, 'Nominal melebihi alokasi target.');
      p.reserve -= value;
      break;
    }
    case 'saveGoal': {
      const value = amount(action.amount);
      check(
        value <= p.reserve && value <= Math.max(0, cash(p)),
        'Nominal melebihi alokasi atau uang tersedia.',
      );
      check(p.goal.saved + value <= p.goal.target, 'Nominal melebihi sisa target.');
      p.reserve -= value;
      p.goal.saved += value;
      p.records.unshift({
        id: randomUUID(),
        type: 'saving',
        amount: value,
        category: 'Tabungan',
        note: 'Disimpan untuk ' + p.goal.name,
        date: dateKey(),
        createdAt: now,
        createdBy: user.id,
      });
      break;
    }
    case 'goal': {
      const target = amount(action.target),
        weekly = amount(action.weekly);
      check(
        target >= p.goal.saved + p.reserve,
        'Target tidak boleh kurang dari tabungan dan alokasi saat ini.',
      );
      p.goal = { ...p.goal, name: text(action.name, 'Nama target', 60, true), target, weekly };
      break;
    }
    case 'reconcile': {
      const value = amount(action.amount, true),
        difference = value - cash(p);
      if (difference)
        p.records.unshift({
          id: randomUUID(),
          type: 'adjustment',
          amount: difference,
          category: 'Koreksi',
          note: text(action.note, 'Catatan', 100) || 'Hasil cocokkan uang',
          date: dateKey(),
          createdAt: now,
          createdBy: user.id,
        });
      p.lastReconciled = dateKey();
      break;
    }
    case 'budget': {
      for (const cat of categories) p.budgets[cat] = amount(action.values?.[cat], true);
      break;
    }
    case 'allowance': {
      check(['Harian', 'Mingguan', 'Bulanan'].includes(action.frequency), 'Pilih frekuensi.');
      const next = validDate(action.next, true);
      check(next >= dateKey(), 'Tanggal berikutnya tidak boleh di masa lalu.');
      p.allowance = { amount: amount(action.amount), frequency: action.frequency, next };
      break;
    }
    case 'receiveAllowance': {
      const scheduled = p.allowance.next;
      check(
        scheduled <= dateKey(),
        'Uang saku belum jatuh tempo. Gunakan catatan uang masuk jika diberikan lebih awal.',
      );
      check(!p.receivedSchedules.includes(scheduled), 'Uang saku periode ini sudah dicatat.');
      p.records.unshift({
        id: randomUUID(),
        type: 'income',
        amount: p.allowance.amount,
        category: 'Uang masuk',
        note: 'Uang saku ' + p.allowance.frequency.toLowerCase(),
        date: dateKey(),
        scheduleDate: scheduled,
        createdAt: now,
        createdBy: user.id,
      });
      p.receivedSchedules.push(scheduled);
      p.allowance.next = nextAllowance(p);
      break;
    }
    case 'plan': {
      const plan = {
        id: randomUUID(),
        name: text(action.name, 'Nama rencana', 60, true),
        amount: amount(action.amount),
        note: text(action.note, 'Alasan', 300),
        status: 'pending',
        createdAt: now,
        date: dateKey(),
      };
      p.plans.unshift(plan);
      break;
    }
    case 'discuss': {
      const plan = p.plans.find((plan) => plan.id === action.id);
      check(plan, 'Rencana tidak ditemukan.');
      plan.message = text(action.message, 'Hasil obrolan', 300, true);
      plan.status = 'discussed';
      plan.discussedAt = now;
      break;
    }
    case 'review':
      if (!p.reviews.includes(dateKey())) p.reviews.push(dateKey());
      break;
    case 'quizAnswer': {
      const q = p.quiz;
      check(!q.finished && q.answer === null, 'Pertanyaan ini sudah dijawab.');
      check(
        Number.isInteger(action.answer) &&
          action.answer >= 0 &&
          action.answer < questions[q.index].options.length,
        'Pilih jawaban yang valid.',
      );
      q.answer = action.answer;
      if (action.answer === questions[q.index].correct) q.score += 20;
      break;
    }
    case 'quizNext': {
      check(p.quiz.answer !== null, 'Pilih jawaban dulu.');
      if (p.quiz.index === questions.length - 1) p.quiz.finished = true;
      else {
        p.quiz.index++;
        p.quiz.answer = null;
      }
      break;
    }
    case 'quizReset':
      p.quiz = { index: 0, answer: null, score: 0, finished: false };
      break;
    default:
      throw new AppError('Aksi tidak dikenal.');
  }
  return p;
}
