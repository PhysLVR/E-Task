import type { AiPlanResult, AppState, BackupEnvelope, DayLog, DeletedIdsMap, Folder, Settings, Skill, Task } from '../types';
import { addDays, isoDate, planDay, uid } from './domain';

const STORAGE_KEY = 'etask_unified_state_v2';
const LEGACY_KEY = 'etask_unified_state_v1';

export const DEFAULT_SETTINGS: Settings = {
  lang: 'fa',
  calendar: 'jalali',
  preset: 'paper',
  mode: 'light',
  accent: 'terracotta',
  density: 'comfortable',
  reduceMotion: false,
  defaultBattery: 3,
  startHour: 9,
  breakEvery: 50,
  breakLength: 10,
  focusShortBreakMin: 5,
  focusLongBreakMin: 15,
  autoSwitchBreak: true,
  soundEnabled: true,
  notificationsEnabled: false,
  lastBackupAt: null,
  driveClientId: '',
  driveAutoSync: false,
  driveLastSyncAt: null,
  dailyGoalTasks: 4,
  aiProvider: 'none',
  aiBaseUrl: 'https://api.openai.com/v1',
  aiModel: 'gpt-4o-mini',
  aiApiKey: '',
};

export function createSeedState(): AppState {
  const today = isoDate();
  const folders: Folder[] = [
    { id: 'fld_design', name: 'طراحی و رابط', color: '#b03a28', order: 0 },
    { id: 'fld_dev', name: 'توسعه و کد', color: '#4f5f9e', order: 1 },
    { id: 'fld_life', name: 'مطالعه و سلامت', color: '#3f6e3a', order: 2 },
  ];

  const skills: Skill[] = [
    { id: 'sk_root', name: 'رشد فردی', parentId: null, xp: 60, color: '#b03a28', description: 'شاخه اصلی مهارت‌های روزمره', createdAt: new Date().toISOString() },
    { id: 'sk_code', name: 'مهندسی نرم‌افزار', parentId: 'sk_root', xp: 125, color: '#4f5f9e', description: 'طراحی، پیاده‌سازی و دیباگ', createdAt: new Date().toISOString() },
    { id: 'sk_study', name: 'مطالعه عمیق', parentId: 'sk_root', xp: 85, color: '#c98a2c', description: 'کتاب، مقاله و یادداشت‌برداری', createdAt: new Date().toISOString() },
    { id: 'sk_health', name: 'سلامت و انرژی', parentId: 'sk_root', xp: 45, color: '#3f6e3a', description: 'ورزش، خواب و بازیابی', createdAt: new Date().toISOString() },
    { id: 'sk_ui', name: 'طراحی رابط کاربری', parentId: 'sk_code', xp: 70, color: '#d95370', description: 'سیستم طراحی و تایپوگرافی', createdAt: new Date().toISOString() },
  ];

  const tasks: Task[] = [
    {
      id: 't_1',
      title: 'بازبینی توکن‌های رنگ و بافت کاغذی',
      notes: 'تطبیق کنتراست تم کاغذی و نئومورف',
      energy: 2,
      priority: 3,
      estimate: 35,
      dueDate: today,
      repeat: 'none',
      status: 'open',
      completedOn: null,
      skillId: 'sk_ui',
      folderId: 'fld_design',
      dependsOn: [],
      order: 0,
      postponedCount: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: 't_2',
      title: 'نوشتن تست واحد برای برنامه‌ریز انرژی',
      notes: 'حالت‌های مرزی باتری ۱ و ۵ بررسی شوند',
      energy: 4,
      priority: 3,
      estimate: 60,
      dueDate: today,
      repeat: 'none',
      status: 'open',
      completedOn: null,
      skillId: 'sk_code',
      folderId: 'fld_dev',
      dependsOn: ['t_1'],
      order: 1,
      postponedCount: 1,
      createdAt: new Date().toISOString(),
    },
    {
      id: 't_3',
      title: '۲۰ دقیقه پیاده‌روی سبک بدون گوشی',
      energy: 1,
      priority: 2,
      estimate: 20,
      dueDate: today,
      repeat: 'daily',
      status: 'open',
      completedOn: null,
      skillId: 'sk_health',
      folderId: 'fld_life',
      dependsOn: [],
      order: 2,
      postponedCount: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: 't_4',
      title: 'خلاصه‌نویسی دو بخش از کتاب طراحی',
      energy: 3,
      priority: 2,
      estimate: 45,
      dueDate: addDays(today, 1),
      repeat: 'none',
      status: 'open',
      completedOn: null,
      skillId: 'sk_study',
      folderId: 'fld_life',
      dependsOn: ['t_3'],
      order: 3,
      postponedCount: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: 't_5',
      title: 'مرتب‌سازی فهرست کارهای هفته آینده',
      energy: 1,
      priority: 1,
      estimate: 15,
      dueDate: addDays(today, -1),
      repeat: 'weekly',
      status: 'open',
      completedOn: null,
      skillId: 'sk_root',
      folderId: 'fld_dev',
      dependsOn: ['t_2'],
      order: 4,
      postponedCount: 2,
      createdAt: new Date().toISOString(),
    },
    {
      id: 't_6',
      title: 'پاک‌سازی کدهای بلااستفاده تنظیمات',
      energy: 2,
      priority: 2,
      estimate: 25,
      dueDate: addDays(today, -1),
      repeat: 'none',
      status: 'done',
      completedOn: addDays(today, -1),
      skillId: 'sk_code',
      folderId: 'fld_dev',
      dependsOn: [],
      order: 5,
      postponedCount: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: 't_7',
      title: 'مطالعه ۲۰ صفحه‌ای قبل از خواب',
      energy: 1,
      priority: 2,
      estimate: 30,
      dueDate: addDays(today, -2),
      repeat: 'daily',
      status: 'done',
      completedOn: addDays(today, -2),
      skillId: 'sk_study',
      folderId: 'fld_life',
      dependsOn: [],
      order: 6,
      postponedCount: 0,
      createdAt: new Date().toISOString(),
    },
  ];

  const sessions = [
    { id: 'f_1', minutes: 25, kind: 'focus' as const, taskId: 't_6', skillId: 'sk_code', date: addDays(today, -1), completedAt: new Date().toISOString() },
    { id: 'f_2', minutes: 45, kind: 'focus' as const, taskId: 't_1', skillId: 'sk_ui', date: addDays(today, -2), completedAt: new Date().toISOString() },
    { id: 'f_3', minutes: 25, kind: 'focus' as const, taskId: 't_7', skillId: 'sk_study', date: addDays(today, -3), completedAt: new Date().toISOString() },
  ];

  const dayLogs = {
    [today]: { date: today, battery: 3 as const },
    [addDays(today, -1)]: { date: addDays(today, -1), battery: 4 as const },
    [addDays(today, -2)]: { date: addDays(today, -2), battery: 3 as const },
    [addDays(today, -3)]: { date: addDays(today, -3), battery: 2 as const },
  };

  return {
    version: 2,
    folders,
    tasks,
    skills,
    sessions,
    dayLogs,
    settings: { ...DEFAULT_SETTINGS },
    lastAiPlan: null,
  };
}

export function createEmptyState(): AppState {
  return {
    version: 2,
    folders: [],
    tasks: [],
    skills: [],
    sessions: [],
    dayLogs: {},
    settings: { ...DEFAULT_SETTINGS },
    lastAiPlan: null,
  };
}

function normalizePreset(raw: unknown): Settings['preset'] {
  if (raw === 'paper' || raw === 'neumorph' || raw === 'glass' || raw === 'minimal') return raw;
  return 'paper';
}

function normalizeState(parsed: Partial<AppState>): AppState {
  const tasks = (Array.isArray(parsed.tasks) ? parsed.tasks : []).map((t, i) => ({
    ...t,
    folderId: t.folderId ?? null,
    dependsOn: Array.isArray(t.dependsOn) ? t.dependsOn : [],
    subtasks: Array.isArray(t.subtasks)
      ? t.subtasks
          .filter((st) => st && typeof st.title === 'string')
          .map((st, idx) => ({
            id: typeof st.id === 'string' && st.id ? st.id : `st_${i}_${idx}`,
            title: st.title,
            done: Boolean(st.done),
          }))
      : [],
    tags: Array.isArray(t.tags)
      ? [...new Set(t.tags.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim()))]
      : [],
    repeatDays: Array.isArray(t.repeatDays)
      ? [...new Set(t.repeatDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
      : undefined,
    repeatIntervalDays:
      typeof t.repeatIntervalDays === 'number' && Number.isFinite(t.repeatIntervalDays) && t.repeatIntervalDays >= 2
        ? Math.round(t.repeatIntervalDays)
        : undefined,
    order: typeof t.order === 'number' ? t.order : i,
    postponedCount: typeof t.postponedCount === 'number' ? t.postponedCount : 0,
    completedOn: t.completedOn ?? null,
    skillId: t.skillId ?? null,
  }));
  const sessions = (Array.isArray(parsed.sessions) ? parsed.sessions : []).map((s) => ({
    ...s,
    kind: s.kind ?? 'focus',
    taskId: s.taskId ?? null,
    skillId: s.skillId ?? null,
  }));
  const folders = (Array.isArray(parsed.folders) ? parsed.folders : []).map((f, i) => ({
    ...f,
    order: typeof f.order === 'number' ? f.order : i,
  }));
  const normalizeTombstones = (raw: unknown): Record<string, string> => {
    if (!raw || typeof raw !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [id, ts] of Object.entries(raw as Record<string, unknown>)) {
      if (id && typeof ts === 'string' && ts) out[id] = ts;
    }
    return out;
  };
  const rawDeleted = parsed.deletedIds;
  const deletedIds: DeletedIdsMap = {
    tasks: normalizeTombstones(rawDeleted?.tasks),
    folders: normalizeTombstones(rawDeleted?.folders),
    skills: normalizeTombstones(rawDeleted?.skills),
  };
  const skills = Array.isArray(parsed.skills) ? parsed.skills : [];
  const rawSettings = parsed.settings ?? ({} as Partial<Settings>);
  return {
    version: 2,
    folders,
    tasks,
    skills,
    sessions,
    dayLogs: parsed.dayLogs && typeof parsed.dayLogs === 'object' ? parsed.dayLogs : {},
    settings: {
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      preset: normalizePreset(rawSettings.preset),
      calendar: rawSettings.calendar === 'gregorian' ? 'gregorian' : 'jalali',
      lang: rawSettings.lang === 'en' ? 'en' : 'fa',
      mode: rawSettings.mode === 'dark' ? 'dark' : 'light',
    },
    lastAiPlan: parsed.lastAiPlan ?? null,
    deletedIds,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || typeof parsed !== 'object') return createEmptyState();
    const normalized = normalizeState(parsed);
    // Persist migrated legacy key to the new v2 key right away
    if (!localStorage.getItem(STORAGE_KEY) && localStorage.getItem(LEGACY_KEY)) {
      saveState(normalized);
    }
    return normalized;
  } catch {
    return createEmptyState();
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[E-Task] Failed to save state to localStorage:', err);
  }
}

export function buildBackup(state: AppState, signed: boolean): string {
  if (signed) {
    const env: BackupEnvelope = {
      signature: 'etask-backup-v2',
      exportedAt: new Date().toISOString(),
      state,
    };
    return JSON.stringify(env, null, 2);
  }
  return JSON.stringify(state, null, 2);
}

export function parseBackup(text: string): AppState | null {
  try {
    const raw = JSON.parse(text);
    const candidate =
      raw && (raw.signature === 'etask-backup-v2' || raw.signature === 'etask-backup-v1') && raw.state
        ? raw.state
        : raw;
    if (!candidate || !Array.isArray(candidate.tasks)) return null;
    return normalizeState(candidate);
  } catch {
    return null;
  }
}

const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function tsOf(item: { updatedAt?: string; createdAt?: string } | undefined): number {
  if (!item) return 0;
  const raw = item.updatedAt || item.createdAt || '';
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseTs(raw: string | undefined): number {
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function pruneTombstones(map: Record<string, string>, nowMs: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, ts] of Object.entries(map)) {
    const t = parseTs(ts);
    if (t > 0 && nowMs - t <= TOMBSTONE_TTL_MS) {
      out[id] = ts;
    }
  }
  return out;
}

/**
 * Automatically stamps `updatedAt` on any added/changed entity and records
 * deletion tombstones in `deletedIds` so offline multi-device sync merges cleanly.
 */
export function stampStateDiff(prev: AppState, next: AppState, nowIso = new Date().toISOString()): AppState {
  if (next === prev) return prev;
  const nowMs = parseTs(nowIso) || Date.now();
  let changed = false;

  const diffList = <T extends { id: string; updatedAt?: string }>(
    prevList: T[],
    nextList: T[],
    prevDel: Record<string, string> = {},
  ): { list: T[]; del: Record<string, string> } => {
    const prevMap = new Map(prevList.map((item) => [item.id, item]));
    const nextIds = new Set(nextList.map((item) => item.id));
    const del = pruneTombstones({ ...prevDel }, nowMs);
    let listChanged = false;

    const list = nextList.map((item) => {
      const old = prevMap.get(item.id);
      if (!old) {
        listChanged = true;
        delete del[item.id];
        return item.updatedAt ? item : { ...item, updatedAt: nowIso };
      }
      if (old !== item && JSON.stringify(old) !== JSON.stringify(item)) {
        listChanged = true;
        delete del[item.id];
        return { ...item, updatedAt: nowIso };
      }
      return item;
    });

    for (const old of prevList) {
      if (!nextIds.has(old.id)) {
        del[old.id] = nowIso;
        listChanged = true;
      }
    }

    if (listChanged) changed = true;
    return { list, del };
  };

  const tasksRes = diffList(prev.tasks, next.tasks, prev.deletedIds?.tasks);
  const foldersRes = diffList(prev.folders, next.folders, prev.deletedIds?.folders);
  const skillsRes = diffList(prev.skills, next.skills, prev.deletedIds?.skills);

  const dayLogs: Record<string, DayLog> = { ...next.dayLogs };
  let logsChanged = false;
  for (const [date, log] of Object.entries(next.dayLogs)) {
    const old = prev.dayLogs[date];
    if (!old || (old !== log && JSON.stringify(old) !== JSON.stringify(log))) {
      dayLogs[date] = log.updatedAt && old && old.updatedAt !== log.updatedAt ? log : { ...log, updatedAt: nowIso };
      logsChanged = true;
    }
  }
  if (logsChanged || next.sessions !== prev.sessions) {
    changed = true;
  }

  return {
    ...next,
    tasks: tasksRes.list,
    folders: foldersRes.list,
    skills: skillsRes.list,
    dayLogs,
    deletedIds: {
      tasks: tasksRes.del,
      folders: foldersRes.del,
      skills: skillsRes.del,
    },
    updatedAt: changed ? nowIso : next.updatedAt ?? prev.updatedAt,
  };
}

/**
 * Last-write-wins (LWW) per-item merge with deletion tombstones.
 * Newer `updatedAt` wins on conflicts; newer deletion timestamps prevent
 * deleted items from reappearing when syncing between mobile and desktop.
 */
export function mergeStates(current: AppState, incoming: AppState): AppState {
  const nowMs = Date.now();

  const mergeTombstones = (a: Record<string, string> = {}, b: Record<string, string> = {}): Record<string, string> => {
    const merged: Record<string, string> = { ...a };
    for (const [id, ts] of Object.entries(b)) {
      if (!merged[id] || parseTs(ts) >= parseTs(merged[id])) {
        merged[id] = ts;
      }
    }
    return pruneTombstones(merged, nowMs);
  };

  const mergeLwwList = <T extends { id: string; updatedAt?: string; createdAt?: string }>(
    a: T[],
    b: T[],
    tombstones: Record<string, string>,
  ): T[] => {
    const map = new Map<string, T>();
    for (const item of a) map.set(item.id, item);
    for (const item of b) {
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
        continue;
      }
      const existingTs = tsOf(existing);
      const incomingTs = tsOf(item);
      if (incomingTs > existingTs) {
        map.set(item.id, item);
      } else if (incomingTs === existingTs && existingTs === 0) {
        // Legacy records without timestamps: prefer incoming when non-empty
        map.set(item.id, item);
      }
    }
    return Array.from(map.values()).filter((item) => {
      const delTs = parseTs(tombstones[item.id]);
      if (delTs === 0) return true;
      return tsOf(item) > delTs;
    });
  };

  const deletedTasks = mergeTombstones(current.deletedIds?.tasks, incoming.deletedIds?.tasks);
  const deletedFolders = mergeTombstones(current.deletedIds?.folders, incoming.deletedIds?.folders);
  const deletedSkills = mergeTombstones(current.deletedIds?.skills, incoming.deletedIds?.skills);

  const bySessionId = new Map<string, AppState['sessions'][number]>();
  for (const s of current.sessions) bySessionId.set(s.id, s);
  for (const s of incoming.sessions) {
    if (!bySessionId.has(s.id)) bySessionId.set(s.id, s);
  }

  const dayLogs: Record<string, DayLog> = { ...current.dayLogs };
  for (const [date, log] of Object.entries(incoming.dayLogs)) {
    const existing = dayLogs[date];
    if (!existing) {
      dayLogs[date] = log;
      continue;
    }
    const existingTs = parseTs(existing.updatedAt);
    const incomingTs = parseTs(log.updatedAt);
    if (incomingTs > existingTs || (incomingTs === existingTs && existingTs === 0)) {
      dayLogs[date] = log;
    }
  }

  const curTime = parseTs(current.updatedAt);
  const incTime = parseTs(incoming.updatedAt);
  const latestUpdatedAt = incTime > curTime ? incoming.updatedAt : current.updatedAt;

  return {
    version: 2,
    folders: mergeLwwList(current.folders, incoming.folders, deletedFolders),
    tasks: mergeLwwList(current.tasks, incoming.tasks, deletedTasks),
    skills: mergeLwwList(current.skills, incoming.skills, deletedSkills),
    sessions: Array.from(bySessionId.values()),
    dayLogs,
    settings: current.settings,
    lastAiPlan:
      incoming.lastAiPlan && (!current.lastAiPlan || incoming.lastAiPlan.date >= current.lastAiPlan.date)
        ? incoming.lastAiPlan
        : current.lastAiPlan,
    deletedIds: {
      tasks: deletedTasks,
      folders: deletedFolders,
      skills: deletedSkills,
    },
    updatedAt: latestUpdatedAt,
  };
}

export function buildLocalAiPlan(state: AppState, battery: number, today: string): AiPlanResult {
  const isFa = state.settings.lang === 'fa';
  const fmt = (n: number | string) =>
    isFa ? String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]) : String(n);

  const openTasks = state.tasks.filter((t) => t.status === 'open');
  const openIds = new Set(openTasks.map((t) => t.id));

  // Dependency graph metrics: count how many open tasks each task unblocks, and whether it is blocked
  const unblockCount = new Map<string, number>();
  const blockedIds = new Set<string>();
  for (const t of openTasks) {
    const unresolvedDeps = t.dependsOn.filter((id) => openIds.has(id));
    if (unresolvedDeps.length > 0) blockedIds.add(t.id);
    for (const depId of unresolvedDeps) {
      unblockCount.set(depId, (unblockCount.get(depId) ?? 0) + 1);
    }
  }

  // Score open tasks intelligently: overdue, unblocker impact, priority, postponement, energy fit, quick wins
  const scored = openTasks
    .map((t) => {
      const isOverdue = Boolean(t.dueDate && t.dueDate < today);
      const isDueToday = t.dueDate === today;
      const isBlocked = blockedIds.has(t.id);
      const unlocks = unblockCount.get(t.id) ?? 0;
      let score = 0;
      if (isOverdue) score += 45;
      if (isDueToday) score += 26;
      score += t.priority * 14;
      score += unlocks * 20;
      if (t.postponedCount >= 2) score += 16;
      if (t.energy <= battery) score += 12;
      if (battery <= 2 && t.estimate <= 25 && t.energy <= 2) score += 22; // Quick win boost on low energy
      if (battery >= 4 && t.energy >= 3) score += 14; // Deep work boost on high energy
      if (isBlocked) score -= 32; // Push blocked tasks behind their prerequisites
      return { task: t, score, isOverdue, isBlocked, unlocks };
    })
    .sort((a, b) => b.score - a.score);

  const plan = planDay(state.tasks, battery, today, {
    startHour: state.settings.startHour,
    breakEvery: state.settings.breakEvery,
    breakLength: state.settings.breakLength,
  });

  // Order within capacity, prioritizing unblocked high-score tasks
  const order = scored.map(({ task, isOverdue, isBlocked, unlocks }) => {
    let reason = '';
    if (isBlocked) {
      reason = isFa ? 'وابسته به کار قبلی؛ پس از پیش‌نیاز شروع شود' : 'Waiting on prerequisite task';
    } else if (unlocks > 0) {
      reason = isFa
        ? `کلیدی: با اتمام این، ${fmt(unlocks)} کار بعدی باز می‌شود`
        : `Unlocks ${unlocks} downstream task${unlocks > 1 ? 's' : ''}`;
    } else if (isOverdue) {
      reason = isFa ? 'معوق شده — اولویت اول امروز' : 'Overdue — clear this first';
    } else if (task.postponedCount >= 2) {
      reason = isFa ? `${fmt(task.postponedCount)} بار عقب افتاده؛ کوچک‌سازی یا انجام فوری` : `Postponed ${task.postponedCount}× — break down or finish`;
    } else if (battery <= 2 && task.estimate <= 25) {
      reason = isFa ? 'برد سریع و کم‌فشار برای باتری امروز' : 'Low-friction quick win for today';
    } else if (battery >= 4 && task.energy >= 3) {
      reason = isFa ? 'فرصت عالی برای کار عمیق با انرژی بالا' : 'Great fit for high-energy deep work';
    } else {
      reason = isFa ? 'متناسب با ظرفیت انرژی فعلی' : 'Fits today’s energy budget';
    }
    return { id: task.id, reason };
  });

  // Historical 7-day average battery comparison
  const recentLogs = Object.values(state.dayLogs).slice(-7);
  const avgBat = recentLogs.length > 0
    ? recentLogs.reduce((acc, l) => acc + l.battery, 0) / recentLogs.length
    : battery;
  const totalMin = plan.suggested.reduce((s, x) => s + x.task.estimate, 0);
  const lastBlock = plan.blocks[plan.blocks.length - 1];
  const endClock = lastBlock
    ? `${fmt(String(Math.floor(lastBlock.end / 60)).padStart(2, '0'))}:${fmt(String(lastBlock.end % 60).padStart(2, '0'))}`
    : null;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  const durStr = isFa
    ? (hours > 0 ? `${fmt(hours)} ساعت و ${fmt(mins)} دقیقه` : `${fmt(mins)} دقیقه`)
    : (hours > 0 ? `${hours}h ${mins}m` : `${mins}m`);

  const topUnlocker = scored.find((x) => !x.isBlocked && x.unlocks > 0);
  const stuckTask = scored.find((x) => x.task.postponedCount >= 2);
  const blockedCount = blockedIds.size;

  const summary = openTasks.length === 0
    ? (isFa ? 'هیچ کار بازی در صف نداری. یک کار تازه اضافه کن یا داده‌های تست را وارد کن.' : 'No open tasks queued right now. Add a new task to plan your day.')
    : isFa
      ? `بر اساس باتری ${fmt(battery)} از ۵، ${fmt(plan.suggested.length)} کار با مجموع زمان ${durStr} (مصرف ${fmt(plan.used)} از ${fmt(plan.capacity)} واحد انرژی)${endClock ? ` تا حدود ساعت ${endClock}` : ''} چیده شد.`
      : `At battery ${battery}/5, ${plan.suggested.length} tasks totaling ${durStr} (${plan.used}/${plan.capacity} energy)${endClock ? ` finishing ~${endClock}` : ''} are scheduled.`;

  const tips: string[] = [];
  if (topUnlocker) {
    tips.push(
      isFa
        ? `گلوگاه اصلی: «${topUnlocker.task.title}» را اول بزن تا ${fmt(topUnlocker.unlocks)} کار دیگر آزاد شود`
        : `Key unblocker: finish “${topUnlocker.task.title}” first to unlock ${topUnlocker.unlocks} task${topUnlocker.unlocks > 1 ? 's' : ''}`,
    );
  }
  if (stuckTask) {
    tips.push(
      isFa
        ? `کار معطل‌مانده: «${stuckTask.task.title}» (${fmt(stuckTask.task.postponedCount)} بار تعویق) — بهتر است به دو گام ۱۵ دقیقه‌ای بشکنیش`
        : `Stuck item: “${stuckTask.task.title}” (${stuckTask.task.postponedCount}× postponed) — try splitting it into two 15m steps`,
    );
  }
  if (blockedCount > 0) {
    tips.push(
      isFa
        ? `${fmt(blockedCount)} کار هنوز وابسته به پیش‌نیاز است و عقب‌تر قرار گرفت`
        : `${blockedCount} task${blockedCount > 1 ? 's are' : ' is'} blocked by prerequisites and placed later`,
    );
  }
  if (battery < avgBat - 0.6) {
    tips.push(
      isFa
        ? `باتری امروز کمتر از میانگین هفته (${fmt(avgBat.toFixed(1))}) است؛ با بلوک‌های ۲۵ دقیقه‌ای و استراحت بیشتر جلو برو`
        : `Today’s battery is below your 7-day avg (${avgBat.toFixed(1)}) — use 25m focus blocks with longer breaks`,
    );
  } else if (battery >= 4 && tips.length < 3) {
    tips.push(
      isFa
        ? 'انرژی امروز بالاست؛ یک بلوک ۵۰ دقیقه‌ای بدون وقفه برای مهم‌ترین کار بگذار'
        : 'High energy today — protect a 50m uninterrupted block for your top priority',
    );
  }
  if (plan.overdue.length > 0 && tips.length < 4) {
    tips.push(
      isFa
        ? `${fmt(plan.overdue.length)} کار معوق داری؛ اگر وقت کم است از «تعدیل هوشمند» استفاده کن`
        : `${plan.overdue.length} overdue item${plan.overdue.length > 1 ? 's' : ''} — use Smart Rebalance if today feels tight`,
    );
  }

  return { date: today, summary, order, tips: tips.slice(0, 4), source: 'local' };
}

export async function requestAiPlan(state: AppState, battery: number, today: string): Promise<AiPlanResult> {
  const { aiProvider, aiBaseUrl, aiModel, aiApiKey, lang } = state.settings;
  if (aiProvider === 'none' || !aiApiKey.trim()) {
    return buildLocalAiPlan(state, battery, today);
  }
  const openTasks = state.tasks
    .filter((t) => t.status === 'open')
    .map((t) => ({ id: t.id, title: t.title, energy: t.energy, priority: t.priority, dueDate: t.dueDate, estimate: t.estimate }));

  const prompt = `Return strict JSON: {"summary":"string","order":[{"id":"string","reason":"string"}],"tips":["string"]}. Language: ${lang === 'fa' ? 'Persian' : 'English'}. Battery: ${battery}/5. Today: ${today}. Tasks: ${JSON.stringify(openTasks)}`;

  try {
    let text = '';
    if (aiProvider === 'openai') {
      const url = `${aiBaseUrl.replace(/\/$/, '')}/chat/completions`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey.trim()}` },
        body: JSON.stringify({
          model: aiModel || 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
          temperature: 0.2,
        }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      text = data?.choices?.[0]?.message?.content ?? '';
    } else if (aiProvider === 'gemini') {
      const model = aiModel || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(aiApiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    }
    const parsed = JSON.parse(text);
    const validIds = new Set(openTasks.map((t) => t.id));
    return {
      date: today,
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      order: Array.isArray(parsed.order)
        ? parsed.order.filter((o: { id?: string }) => o && typeof o.id === 'string' && validIds.has(o.id))
        : [],
      tips: Array.isArray(parsed.tips) ? parsed.tips.filter((x: unknown) => typeof x === 'string') : [],
      source: 'ai',
    };
  } catch {
    return buildLocalAiPlan(state, battery, today);
  }
}

export function createEmptyTask(partial: Partial<Task> & { title: string }): Task {
  return {
    id: partial.id || uid('t'),
    title: partial.title.trim(),
    notes: partial.notes?.trim() || '',
    energy: partial.energy ?? 2,
    priority: partial.priority ?? 2,
    estimate: partial.estimate ?? 30,
    dueDate: partial.dueDate ?? isoDate(),
    startHour: partial.startHour ?? null,
    repeat: partial.repeat ?? 'none',
    repeatDays: partial.repeatDays ? [...partial.repeatDays] : undefined,
    repeatIntervalDays: partial.repeatIntervalDays,
    status: partial.status ?? 'open',
    completedOn: partial.completedOn ?? null,
    skillId: partial.skillId ?? null,
    folderId: partial.folderId ?? null,
    dependsOn: partial.dependsOn ?? [],
    subtasks: Array.isArray(partial.subtasks) ? partial.subtasks.map((st) => ({ ...st })) : [],
    tags: Array.isArray(partial.tags) ? [...new Set(partial.tags.map((t) => t.trim()).filter(Boolean))] : [],
    order: partial.order ?? 0,
    postponedCount: partial.postponedCount ?? 0,
    createdAt: partial.createdAt ?? new Date().toISOString(),
  };
}
