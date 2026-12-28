import type { RepeatRule, Skill, Task } from '../types';

/* ------------------------------------------------------------------ dates */

export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
  return isoDate(dt);
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const da = Date.UTC(ay, (am || 1) - 1, ad || 1);
  const db = Date.UTC(by, (bm || 1) - 1, bd || 1);
  return Math.round((db - da) / 86_400_000);
}

export function formatMinutes(total: number, lang: 'fa' | 'en'): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (lang === 'fa') {
    if (h > 0 && m > 0) return `${toFaDigits(h)} ساعت و ${toFaDigits(m)} دقیقه`;
    if (h > 0) return `${toFaDigits(h)} ساعت`;
    return `${toFaDigits(m)} دقیقه`;
  }
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatClock(totalMinutes: number, lang: 'fa' | 'en'): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const s = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return lang === 'fa' ? toFaDigits(s) : s;
}

export function toFaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

export function num(value: string | number, lang: 'fa' | 'en'): string {
  return lang === 'fa' ? toFaDigits(value) : String(value);
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

/* ----------------------------------------------------------------- energy */

export const ENERGY_MIN = 1;
export const ENERGY_MAX = 5;

/** Daily energy coin capacity for each battery level (from build-gamified-etask-manager). */
const CAPACITY: Record<number, number> = { 1: 4, 2: 7, 3: 11, 4: 15, 5: 20 };

export function clampEnergy(value: number): 1 | 2 | 3 | 4 | 5 {
  const v = Math.min(ENERGY_MAX, Math.max(ENERGY_MIN, Math.round(Number.isFinite(value) ? value : 3)));
  return v as 1 | 2 | 3 | 4 | 5;
}

export function capacityFor(energy: number): number {
  return CAPACITY[clampEnergy(energy)];
}

export function capacityMinutesFor(energy: number): number {
  const level = clampEnergy(energy);
  const map: Record<number, number> = { 1: 90, 2: 150, 3: 240, 4: 330, 5: 420 };
  return map[level];
}

export function maxTaskEnergyFor(battery: number): number {
  const level = clampEnergy(battery);
  if (level >= 4) return 5;
  if (level === 3) return 4;
  if (level === 2) return 3;
  return 2;
}

/* ---------------------------------------------------------------- planner */

export type ReasonKey =
  | 'overdue'
  | 'dueToday'
  | 'dueSoon'
  | 'highPriority'
  | 'fits'
  | 'quick'
  | 'postponed'
  | 'aiPick';

export interface SuggestedTask {
  task: Task;
  score: number;
  fits: boolean;
  reasons: ReasonKey[];
  aiReason?: string;
}

export interface TimeBlock {
  kind: 'task' | 'break';
  start: number; // minutes from midnight
  end: number;
  task?: Task;
}

export interface DayPlan {
  energy: 1 | 2 | 3 | 4 | 5;
  capacity: number;
  used: number;
  remaining: number;
  suggested: SuggestedTask[];
  deferred: SuggestedTask[];
  overdue: Task[];
  blocks: TimeBlock[];
  rebalanceCount: number;
}

export function planDay(
  tasks: Task[],
  energy: number,
  today: string,
  opts?: {
    startHour?: number;
    breakEvery?: number;
    breakLength?: number;
    aiOrder?: { id: string; reason?: string }[];
  },
): DayPlan {
  const level = clampEnergy(energy);
  const capacity = capacityFor(level);
  const maxSingle = maxTaskEnergyFor(level);
  const aiMap = new Map((opts?.aiOrder ?? []).map((item, idx) => [item.id, { idx, reason: item.reason }]));

  const open = tasks.filter((t) => t.status === 'open');
  const scored: SuggestedTask[] = open
    .map((task) => {
      let score = 0;
      const reasons: ReasonKey[] = [];

      if (task.dueDate) {
        const diff = daysBetween(today, task.dueDate);
        if (diff < 0) {
          score += 55 + Math.min(25, -diff * 5);
          reasons.push('overdue');
        } else if (diff === 0) {
          score += 36;
          reasons.push('dueToday');
        } else if (diff <= 3) {
          score += 18 - diff * 3;
          reasons.push('dueSoon');
        }
      }

      score += task.priority * 10;
      if (task.priority === 3) reasons.push('highPriority');

      const fits = task.energy <= maxSingle;
      if (fits) {
        score += 14;
        reasons.push('fits');
      } else {
        score -= 22;
      }

      if (task.estimate <= 25 && level <= 2) {
        score += 12;
        reasons.push('quick');
      }

      if (task.postponedCount > 0) {
        score += Math.min(15, task.postponedCount * 3);
        reasons.push('postponed');
      }

      const aiEntry = aiMap.get(task.id);
      if (aiEntry) {
        score += 200 - aiEntry.idx * 5;
        reasons.push('aiPick');
      }

      return { task, score, fits, reasons, aiReason: aiEntry?.reason };
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits) || b.score - a.score || a.task.energy - b.task.energy);

  const suggested: SuggestedTask[] = [];
  const deferred: SuggestedTask[] = [];
  let used = 0;

  for (const item of scored) {
    if (used + item.task.energy <= capacity && (item.fits || suggested.length === 0)) {
      suggested.push(item);
      used += item.task.energy;
    } else {
      deferred.push(item);
    }
  }

  // Time-block schedule with automatic breaks (from gamified-energy-based-task-manager)
  const startMinute = Math.max(5, Math.min(20, opts?.startHour ?? 9)) * 60;
  const breakEvery = Math.max(25, opts?.breakEvery ?? 50);
  const breakLength = Math.max(5, opts?.breakLength ?? 10);

  const blockOrder = [...suggested].sort((a, b) =>
    level >= 4 ? b.task.energy - a.task.energy : a.task.energy - b.task.energy,
  );

  const blocks: TimeBlock[] = [];
  let cursor = startMinute;
  let sinceBreak = 0;
  for (const item of blockOrder) {
    if (sinceBreak >= breakEvery) {
      blocks.push({ kind: 'break', start: cursor, end: cursor + breakLength });
      cursor += breakLength;
      sinceBreak = 0;
    }
    const est = Math.max(10, item.task.estimate || 30);
    blocks.push({ kind: 'task', start: cursor, end: cursor + est, task: item.task });
    cursor += est;
    sinceBreak += est;
  }

  const overdue = open.filter((t) => t.dueDate !== null && t.dueDate < today);
  const rebalanceCount = computeRebalanceTargets(tasks, level, today).length;

  return {
    energy: level,
    capacity,
    used,
    remaining: Math.max(0, capacity - used),
    suggested,
    deferred,
    overdue,
    blocks,
    rebalanceCount,
  };
}

/** Heavy due-today tasks that should roll to tomorrow when battery is low. */
export function computeRebalanceTargets(tasks: Task[], battery: number, today: string): string[] {
  const maxSingle = maxTaskEnergyFor(battery);
  return tasks
    .filter((t) => t.status === 'open')
    .filter((t) => t.energy > maxSingle)
    .filter((t) => t.dueDate !== null && t.dueDate <= today)
    .filter((t) => !(t.priority === 3 && t.dueDate !== null && t.dueDate < today))
    .map((t) => t.id);
}

/* --------------------------------------------------------------------- xp */

export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return (30 * (n - 1) * n) / 2;
}

export function levelFromXp(xp: number): number {
  let level = 1;
  while (level < 99 && xp >= xpForLevel(level + 1)) level += 1;
  return level;
}

export function levelProgress(xp: number) {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = levelFromXp(safeXp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const needed = Math.max(1, next - base);
  const current = safeXp - base;
  return {
    level,
    current,
    needed,
    percent: Math.min(100, Math.round((current / needed) * 100)),
  };
}

export function xpForTask(task: Pick<Task, 'energy' | 'priority' | 'estimate'>): number {
  const base = 8 + task.energy * 4 + (task.priority - 1) * 3;
  return base + (task.estimate >= 60 ? 4 : 0);
}

export function xpForFocus(minutes: number): number {
  return Math.max(2, Math.round(minutes / 3));
}

export function totalXpFrom(tasks: Task[], skills: Skill[], sessionsMinutes: number): number {
  const taskXp = tasks.filter((t) => t.status === 'done').reduce((s, t) => s + xpForTask(t), 0);
  const skillXp = skills.reduce((s, sk) => s + sk.xp, 0);
  const focusXp = Math.round(sessionsMinutes / 3);
  return Math.max(skillXp, taskXp + focusXp);
}

/* ----------------------------------------------------------------- garden */

export const GARDEN_STAGES = ['seed', 'sprout', 'sapling', 'young', 'bloom', 'elder', 'giant'] as const;
export const GARDEN_THRESHOLDS = [0, 1, 3, 6, 10, 16, 26];

export function gardenState(completedSessions: number) {
  const sessions = Math.max(0, Math.floor(completedSessions));
  let stage = 0;
  for (let i = 0; i < GARDEN_THRESHOLDS.length; i += 1) {
    if (sessions >= GARDEN_THRESHOLDS[i]) stage = i;
  }
  const floor = GARDEN_THRESHOLDS[stage];
  const ceiling = GARDEN_THRESHOLDS[Math.min(stage + 1, GARDEN_THRESHOLDS.length - 1)];
  const span = Math.max(1, ceiling - floor);
  const percent =
    stage >= GARDEN_THRESHOLDS.length - 1 ? 100 : Math.round(((sessions - floor) / span) * 100);
  return {
    stage,
    stageName: GARDEN_STAGES[stage],
    sessions,
    toNext: Math.max(0, ceiling - sessions),
    percent: Math.min(100, percent),
  };
}

/* ----------------------------------------------------------------- streak */

export function streakFrom(doneDays: string[], today: string): number {
  const set = new Set(doneDays);
  let cursor = set.has(today) ? today : '';
  if (!cursor) {
    const yesterday = addDays(today, -1);
    cursor = set.has(yesterday) ? yesterday : '';
  }
  if (!cursor) return 0;
  let streak = 0;
  let current = cursor;
  while (set.has(current)) {
    streak += 1;
    current = addDays(current, -1);
  }
  return streak;
}

/* ------------------------------------------------------ quick-add parser */

const WEEKDAYS_FA = [
  'یک[\\s\\u200c]?شنبه',
  'دو[\\s\\u200c]?شنبه',
  'سه[\\s\\u200c]?شنبه',
  'چهار[\\s\\u200c]?شنبه',
  'پنج[\\s\\u200c]?شنبه',
  'جمعه',
  'شنبه',
];

/** Preserves the existing E-Task Persian natural-language quick-add parser. */
export function parseQuickTask(raw: string, today: string): {
  title: string;
  dueDate: string;
  estimate: number;
  startHour: number | null;
  priority: 1 | 2 | 3;
  energy: 1 | 2 | 3 | 4 | 5;
  repeat: RepeatRule;
  tags: string[];
} | null {
  let s = raw.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).trim();
  if (!s) return null;

  let off = 0;
  let startHour: number | null = null;
  let estimate = 30;
  let priority: 1 | 2 | 3 = 2;
  let energy: 1 | 2 | 3 | 4 | 5 = 2;
  let repeat: RepeatRule = 'none';

  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = s.match(re);
    if (m) {
      fn(m);
      s = s.replace(m[0], ' ');
    }
  };

  take(/!!/, () => {
    priority = 3;
    energy = 4;
  });
  take(/!/, () => {
    priority = 3;
  });
  take(/هر\s*روز|daily/i, () => {
    repeat = 'daily';
  });
  take(/هر\s*هفته|weekly/i, () => {
    repeat = 'weekly';
  });
  take(/پس[\s\u200c]?فردا/, () => {
    off = 2;
  });
  take(/فردا|tomorrow/i, () => {
    off = 1;
  });
  take(/امروز|today/i, () => {
    off = 0;
  });
  WEEKDAYS_FA.some((w, i) => {
    const re = new RegExp(w);
    if (re.test(s)) {
      take(re, () => {
        off = (i - new Date().getDay() + 7) % 7;
      });
      return true;
    }
    return false;
  });
  take(/ساعت\s*(\d{1,2})\s*(صبح|ظهر|عصر|شب)?/, (m) => {
    startHour = Number(m[1]) % 24;
    if (/عصر|شب/.test(m[2] ?? '') && startHour < 12) startHour += 12;
  });
  take(/(\d+)\s*(?:دقیقه|min|m\b)/i, (m) => {
    estimate = Math.max(5, Number(m[1]));
  });
  take(/(\d+)\s*(?:ساعت|hr|h\b)/i, (m) => {
    estimate = Math.max(15, Number(m[1]) * 60);
  });
  const tags: string[] = [];
  take(/#e([1-5])/i, (m) => {
    energy = clampEnergy(Number(m[1]));
  });
  s = s.replace(/#([\p{L}\p{N}_-]+)/gu, (_full, tag: string) => {
    if (!/^e[1-5]$/i.test(tag)) tags.push(tag.trim());
    return ' ';
  });

  if (estimate >= 90) energy = Math.max(energy, 4) as 1 | 2 | 3 | 4 | 5;
  else if (estimate >= 60) energy = Math.max(energy, 3) as 1 | 2 | 3 | 4 | 5;
  else if (estimate <= 15) energy = 1;

  const title = s.replace(/\s+/g, ' ').trim();
  if (!title) return null;

  return {
    title,
    dueDate: addDays(today, off),
    estimate,
    startHour,
    priority,
    energy,
    repeat,
    tags: [...new Set(tags)],
  };
}

/**
 * Computes the next Gregorian ISO due date for a repeating task.
 * Supports daily, weekly, monthly (clamped to end of month), weekdays (Sat-Wed / Mon-Fri aware via repeatDays),
 * and custom (explicit weekday list or interval in days).
 */
export function nextRepeatDate(
  task: Pick<Task, 'repeat' | 'repeatDays' | 'repeatIntervalDays'>,
  fromDate: string,
): string | null {
  if (task.repeat === 'none') return null;
  if (task.repeat === 'daily') return addDays(fromDate, 1);
  if (task.repeat === 'weekly') return addDays(fromDate, 7);
  if (task.repeat === 'monthly') {
    const [y, m, d] = fromDate.split('-').map(Number);
    const targetMonth = m; // 0-indexed next month is current 1-indexed m
    const nextYear = y + Math.floor(targetMonth / 12);
    const nextMonthIdx = targetMonth % 12;
    const daysInNext = new Date(nextYear, nextMonthIdx + 1, 0).getDate();
    return isoDate(new Date(nextYear, nextMonthIdx, Math.min(d || 1, daysInNext)));
  }
  if (task.repeat === 'weekdays') {
    // Advance until a weekday (Mon..Fri by default, or use repeatDays if provided)
    const allowed =
      task.repeatDays && task.repeatDays.length > 0 ? task.repeatDays : [1, 2, 3, 4, 5];
    for (let i = 1; i <= 7; i += 1) {
      const candidate = addDays(fromDate, i);
      const [cy, cm, cd] = candidate.split('-').map(Number);
      const dow = new Date(cy, (cm || 1) - 1, cd || 1).getDay();
      if (allowed.includes(dow)) return candidate;
    }
    return addDays(fromDate, 1);
  }
  if (task.repeat === 'custom') {
    if (task.repeatDays && task.repeatDays.length > 0) {
      for (let i = 1; i <= 7; i += 1) {
        const candidate = addDays(fromDate, i);
        const [cy, cm, cd] = candidate.split('-').map(Number);
        const dow = new Date(cy, (cm || 1) - 1, cd || 1).getDay();
        if (task.repeatDays.includes(dow)) return candidate;
      }
    }
    const interval = Math.max(2, Math.round(task.repeatIntervalDays ?? 2));
    return addDays(fromDate, interval);
  }
  return null;
}
