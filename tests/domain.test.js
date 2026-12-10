import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createProfile } from '../server/domain.js';
import {
  cash,
  available,
  daily,
  simulate,
  dateKey,
  addDays,
  activeRecords,
  nextAllowance,
} from '../shared/money.js';
const child = { id: 'raka', role: 'child' },
  parent = { id: 'sari', role: 'parent' };
const seed = () => createProfile('raka', 'Raka', 12);
test('Money available, allocated funds and saved funds remain separate', () => {
  const p = seed();
  assert.equal(cash(p), 90000);
  assert.equal(available(p), 60000);
  assert.equal(daily(p), 12000);
  assert.equal(p.goal.saved, 270000);
});
test('Actual over-budget expense is recorded and a simulation never changes the profile', () => {
  const p = seed(),
    before = JSON.stringify(p);
  assert.equal(simulate(p, 75000).delay, 1);
  assert.equal(JSON.stringify(p), before);
  const next = applyAction(
    p,
    {
      type: 'record',
      kind: 'expense',
      amount: 100000,
      category: 'Jajan',
      date: dateKey(),
      note: 'Actual expense',
    },
    child,
  );
  assert.equal(cash(next), -10000);
  assert.equal(cash(p), 90000);
});
test('Saving confirmation and cancellation restore all three money values', () => {
  let p = applyAction(seed(), { type: 'saveGoal', amount: 10000 }, child);
  assert.equal(cash(p), 80000);
  assert.equal(available(p), 60000);
  assert.equal(p.goal.saved, 280000);
  const id = p.records[0].id;
  p = applyAction(p, { type: 'voidRecord', id }, child);
  assert.equal(cash(p), 90000);
  assert.equal(p.reserve, 30000);
  assert.equal(p.goal.saved, 270000);
  p = applyAction(p, { type: 'restoreRecord', id }, child);
  assert.equal(cash(p), 80000);
  assert.equal(p.goal.saved, 280000);
});
test('Reserve allocation and release do not create or move money', () => {
  let p = applyAction(seed(), { type: 'reserve', amount: 10000 }, child);
  assert.equal(cash(p), 90000);
  assert.equal(available(p), 50000);
  p = applyAction(p, { type: 'releaseReserve', amount: 20000 }, child);
  assert.equal(cash(p), 90000);
  assert.equal(available(p), 70000);
  assert.throws(() => applyAction(p, { type: 'reserve', amount: 80000 }, child));
});
test('Cannot save money that has been spent even when a reserve was previously made', () => {
  const p = applyAction(
    seed(),
    { type: 'record', kind: 'expense', amount: 85000, category: 'Jajan', date: dateKey() },
    child,
  );
  assert.throws(() => applyAction(p, { type: 'saveGoal', amount: 10000 }, child));
});
test('Reconciliation is a signed adjustment and repeating the same count is idempotent', () => {
  let p = applyAction(seed(), { type: 'reconcile', amount: 75000 }, child);
  assert.equal(cash(p), 75000);
  assert.equal(p.records[0].amount, -15000);
  assert.equal(p.records[0].type, 'adjustment');
  const count = p.records.length;
  p = applyAction(p, { type: 'reconcile', amount: 75000 }, child);
  assert.equal(p.records.length, count);
});
test('Dates, integer amounts, categories and target bounds are validated', () => {
  for (const amount of [0, -1, 1.5, Infinity, 'bad'])
    assert.throws(() =>
      applyAction(
        seed(),
        { type: 'record', kind: 'expense', amount, category: 'Jajan', date: dateKey() },
        child,
      ),
    );
  for (const date of ['2026-02-31', addDays(1), 'bad'])
    assert.throws(() =>
      applyAction(
        seed(),
        { type: 'record', kind: 'expense', amount: 1000, category: 'Jajan', date },
        child,
      ),
    );
  assert.throws(() =>
    applyAction(seed(), { type: 'goal', name: 'Too small', target: 100000, weekly: 1000 }, child),
  );
});
test('Editing an expense recalculates money and canceled entries retain an audit record', () => {
  let p = applyAction(
    seed(),
    {
      type: 'editRecord',
      id: 'seed-1',
      amount: 5000,
      category: 'Jajan',
      note: 'Roti',
      date: dateKey(),
    },
    child,
  );
  assert.equal(cash(p), 97000);
  p = applyAction(p, { type: 'voidRecord', id: 'seed-1' }, child);
  assert.equal(cash(p), 102000);
  assert.equal(p.records.length, 4);
  assert.equal(activeRecords(p).length, 3);
});
test('Child cannot change budget, allowance, or a discussion result', () => {
  for (const type of ['budget', 'allowance', 'discuss'])
    assert.throws(() => applyAction(seed(), { type }, child), /orang tua/);
});
test('Allowance receipt happens once per period and advances the schedule', () => {
  let p = seed();
  p.allowance.next = dateKey();
  const expected = p.allowance.amount;
  p = applyAction(p, { type: 'receiveAllowance' }, child);
  assert.equal(cash(p), 90000 + expected);
  assert.equal(p.allowance.next, addDays(7));
  assert.throws(() => applyAction(p, { type: 'receiveAllowance' }, child));
});
test('Monthly allowance clamps dates to the end of the following month', () => {
  const p = seed();
  p.allowance = { amount: 1, frequency: 'Bulanan', next: '2026-01-31' };
  assert.equal(nextAllowance(p), '2026-02-28');
});
test('A purchase plan and parent discussion never change cash', () => {
  let p = applyAction(
    seed(),
    { type: 'plan', name: 'Buku', amount: 30000, note: 'Menggambar' },
    child,
  );
  p = applyAction(
    p,
    { type: 'discuss', id: p.plans[0].id, message: 'Kita rencanakan pekan depan.' },
    parent,
  );
  assert.equal(p.plans[0].status, 'discussed');
  assert.equal(cash(p), 90000);
});
test('Quiz scoring and daily review cannot be claimed twice', () => {
  let p = applyAction(seed(), { type: 'quizAnswer', answer: 0 }, child);
  assert.equal(p.quiz.score, 20);
  assert.throws(() => applyAction(p, { type: 'quizAnswer', answer: 0 }, child));
  p = applyAction(p, { type: 'review' }, child);
  p = applyAction(p, { type: 'review' }, child);
  assert.equal(p.reviews.length, 1);
});
