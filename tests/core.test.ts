import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calDateToIso,
  daysInMonth,
  isGregorianLeap,
  isJalaliLeap,
  isoToCalDate,
} from '../src/lib/calendar.ts';
import {
  addDays,
  capacityFor,
  clampEnergy,
  nextRepeatDate,
  parseQuickTask,
  planDay,
  streakFrom,
} from '../src/lib/domain.ts';
import {
  buildBackup,
  buildLocalAiPlan,
  createEmptyState,
  createEmptyTask,
  mergeStates,
  parseBackup,
  stampStateDiff,
} from '../src/lib/store.ts';

test('Jalali and Gregorian leap years and exact month lengths', () => {
  assert.equal(isJalaliLeap(1403), true);
  assert.equal(daysInMonth(1403, 12, 'jalali'), 30);
  assert.equal(isJalaliLeap(1404), false);
  assert.equal(daysInMonth(1404, 12, 'jalali'), 29);

  for (let m = 1; m <= 6; m += 1) {
    assert.equal(daysInMonth(1404, m, 'jalali'), 31);
  }
  for (let m = 7; m <= 11; m += 1) {
    assert.equal(daysInMonth(1404, m, 'jalali'), 30);
  }

  assert.equal(isGregorianLeap(2024), true);
  assert.equal(daysInMonth(2024, 2, 'gregorian'), 29);
  assert.equal(isGregorianLeap(2026), false);
  assert.equal(daysInMonth(2026, 2, 'gregorian'), 28);
  assert.equal(daysInMonth(2026, 4, 'gregorian'), 30);
  assert.equal(daysInMonth(2026, 12, 'gregorian'), 31);
});

test('Jalali <-> Gregorian round-trips cleanly', () => {
  const samples = [
    { iso: '2025-03-20', jy: 1403, jm: 12, jd: 30 },
    { iso: '2025-03-21', jy: 1404, jm: 1, jd: 1 },
    { iso: '2026-12-28', jy: 1405, jm: 10, jd: 7 },
  ];

  for (const s of samples) {
    const j = isoToCalDate(s.iso, 'jalali');
    assert.equal(j.year, s.jy);
    assert.equal(j.month, s.jm);
    assert.equal(j.day, s.jd);
    assert.equal(calDateToIso(j.year, j.month, j.day, 'jalali'), s.iso);
  }
});

test('energy clamping and capacities', () => {
  assert.equal(clampEnergy(0), 1);
  assert.equal(clampEnergy(9), 5);
  assert.equal(clampEnergy(3.4), 3);
  assert.equal(capacityFor(1), 4);
  assert.equal(capacityFor(3), 11);
  assert.equal(capacityFor(5), 20);
});

test('nextRepeatDate handles daily, weekly, monthly clamping, weekdays, and custom', () => {
  assert.equal(nextRepeatDate({ repeat: 'none' }, '2026-12-28'), null);
  assert.equal(nextRepeatDate({ repeat: 'daily' }, '2026-12-28'), '2026-12-29');
  assert.equal(nextRepeatDate({ repeat: 'weekly' }, '2026-12-28'), '2027-01-04');
  // Jan 31 -> Feb 28 (non-leap 2026)
  assert.equal(nextRepeatDate({ repeat: 'monthly' }, '2026-01-31'), '2026-02-28');
  // Fri 2026-12-25 -> Mon 2026-12-28 for Mon-Fri weekdays
  assert.equal(nextRepeatDate({ repeat: 'weekdays' }, '2026-12-25'), '2026-12-28');
  // Custom interval of 3 days
  assert.equal(nextRepeatDate({ repeat: 'custom', repeatIntervalDays: 3 }, '2026-12-28'), '2026-12-31');
  // Custom weekday list: Wed (3) from Mon 2026-12-28 -> Wed 2026-12-30
  assert.equal(nextRepeatDate({ repeat: 'custom', repeatDays: [3] }, '2026-12-28'), '2026-12-30');
});

test('parseQuickTask parses Persian digits, priority, energy, estimate, and tags', () => {
  const parsed = parseQuickTask('طراحی صفحه فردا ۴۵ دقیقه #e4 #ui #design !', '2026-12-28');
  assert.ok(parsed);
  assert.equal(parsed.dueDate, '2026-12-29');
  assert.equal(parsed.estimate, 45);
  assert.equal(parsed.energy, 4);
  assert.equal(parsed.priority, 3);
  assert.deepEqual(parsed.tags, ['ui', 'design']);
});

test('streakFrom counts consecutive completion days', () => {
  const today = '2026-12-28';
  assert.equal(streakFrom([today, addDays(today, -1), addDays(today, -2)], today), 3);
  assert.equal(streakFrom([addDays(today, -1), addDays(today, -2)], today), 2);
  assert.equal(streakFrom([addDays(today, -3)], today), 0);
});

test('planDay enforces battery capacity and identifies overdue items', () => {
  const today = '2026-12-28';
  const t1 = createEmptyTask({ id: 't1', title: 'Overdue heavy', energy: 4, priority: 3, dueDate: '2026-12-20' });
  const t2 = createEmptyTask({ id: 't2', title: 'Light quick', energy: 1, priority: 2, dueDate: today });
  const t3 = createEmptyTask({ id: 't3', title: 'Medium task', energy: 2, priority: 2, dueDate: today });

  const plan = planDay([t1, t2, t3], 2, today); // capacity = 7, maxSingle = 3
  assert.equal(plan.capacity, 7);
  assert.equal(plan.overdue.length, 1);
  assert.ok(plan.suggested.every((s) => s.task.energy <= 3));
  assert.equal(plan.used, 3);
});

test('backup, parseBackup, and mergeStates preserve subtasks and tags', () => {
  const state = createEmptyState();
  const task = createEmptyTask({
    id: 't_sub',
    title: 'With subtasks',
    tags: ['alpha', 'beta'],
    subtasks: [{ id: 's1', title: 'step 1', done: true }],
  });
  state.tasks.push(task);

  const json = buildBackup(state, true);
  const restored = parseBackup(json);
  assert.ok(restored);
  assert.equal(restored.tasks.length, 1);
  assert.deepEqual(restored.tasks[0].tags, ['alpha', 'beta']);
  assert.equal(restored.tasks[0].subtasks?.[0].done, true);

  const other = createEmptyState();
  other.tasks.push(createEmptyTask({ id: 't_other', title: 'Second task' }));
  const merged = mergeStates(restored, other);
  assert.equal(merged.tasks.length, 2);
});

test('buildLocalAiPlan prioritizes dependency blockers before blocked tasks', () => {
  const state = createEmptyState();
  const today = '2026-12-28';
  const prereq = createEmptyTask({ id: 'p1', title: 'Prerequisite', energy: 2, priority: 2, dueDate: today });
  const blocked = createEmptyTask({
    id: 'b1',
    title: 'Blocked task',
    energy: 2,
    priority: 3,
    dueDate: today,
    dependsOn: ['p1'],
  });
  state.tasks.push(prereq, blocked);

  const ai = buildLocalAiPlan(state, 4, today);
  assert.equal(ai.source, 'local');
  assert.ok(ai.order.length >= 1);
  assert.equal(ai.order[0].id, 'p1');
});

test('mergeStates resolves conflicts by updatedAt (LWW) and respects deletion tombstones', () => {
  const base = createEmptyState();
  const initialTask = createEmptyTask({
    id: 't_sync',
    title: 'Initial',
    createdAt: '2026-12-28T08:00:00.000Z',
    updatedAt: '2026-12-28T08:00:00.000Z',
  });
  const baseWithTask = stampStateDiff(
    base,
    { ...base, tasks: [initialTask] },
    '2026-12-28T08:00:00.000Z',
  );

  // Device A edits the task later (10:00)
  const deviceA = stampStateDiff(
    baseWithTask,
    {
      ...baseWithTask,
      tasks: [{ ...initialTask, title: 'Edited on Desktop' }],
    },
    '2026-12-28T10:00:00.000Z',
  );

  // Device B edits the same task earlier (09:00)
  const deviceB = stampStateDiff(
    baseWithTask,
    {
      ...baseWithTask,
      tasks: [{ ...initialTask, title: 'Edited on Mobile' }],
    },
    '2026-12-28T09:00:00.000Z',
  );

  // Regardless of merge order, Desktop (10:00) wins
  assert.equal(mergeStates(deviceA, deviceB).tasks[0].title, 'Edited on Desktop');
  assert.equal(mergeStates(deviceB, deviceA).tasks[0].title, 'Edited on Desktop');

  // Device B deletes the task at 11:00 -> should stay deleted even when merging with Device A (10:00)
  const deviceBDeleted = stampStateDiff(
    deviceB,
    { ...deviceB, tasks: [] },
    '2026-12-28T11:00:00.000Z',
  );
  assert.equal(mergeStates(deviceA, deviceBDeleted).tasks.length, 0);
  assert.equal(mergeStates(deviceBDeleted, deviceA).tasks.length, 0);

  // If Device A edits the task at 12:00 (after deletion at 11:00), newer edit wins
  const deviceANewer = stampStateDiff(
    baseWithTask,
    {
      ...baseWithTask,
      tasks: [{ ...initialTask, title: 'Restored on Desktop' }],
    },
    '2026-12-28T12:00:00.000Z',
  );
  const revived = mergeStates(deviceBDeleted, deviceANewer);
  assert.equal(revived.tasks.length, 1);
  assert.equal(revived.tasks[0].title, 'Restored on Desktop');
});
