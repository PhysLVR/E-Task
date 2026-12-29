import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, Settings, Task, ViewId } from './types';
import {
  addDays,
  clampEnergy,
  computeRebalanceTargets,
  formatClock,
  isoDate,
  levelProgress,
  nextRepeatDate,
  num,
  parseQuickTask,
  planDay,
  streakFrom,
  totalXpFrom,
  uid,
  xpForFocus,
  xpForTask,
} from './lib/domain';
import {
  createEmptyTask,
  createSeedState,
  loadState,
  mergeStates,
  requestAiPlan,
  saveState,
  stampStateDiff,
} from './lib/store';
import { formatDateLabel, formatShortDate } from './lib/calendar';
import { applyTheme } from './lib/themes';
import { getMessages } from './lib/i18n';
import { playChime, sendNotification } from './lib/feedback';
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutCloud,
  subscribeCloudAuth,
  syncStateWithCloud,
  type CloudUser,
} from './lib/firebaseSync';
import { BatteryWidget } from './components/BatteryWidget';
import { SlidingTabs } from './components/SlidingTabs';
import { TaskModal } from './components/TaskModal';
import { SettingsModal } from './components/SettingsModal';
import { WeekView } from './components/WeekView';
import { GraphView } from './components/GraphView';
import { MonthView } from './components/MonthView';
import { SkillsView } from './components/SkillsView';
import { FocusView } from './components/FocusView';
import { FocusPip, useDocumentPip } from './components/FocusPip';
import { useFocusTimer } from './lib/useFocusTimer';
import { AnalyticsView } from './components/AnalyticsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ContextMenu, type ContextMenuItem, type ContextMenuState } from './components/ContextMenu';
import { CommandPalette } from './components/CommandPalette';
import {
  IconArrowForward,
  IconBolt,
  IconCalendar,
  IconCheck,
  IconEdit,
  IconFocus,
  IconMoon,
  IconPlus,
  IconSearch,
  IconSettings,
  IconSpark,
  IconSun,
  IconTasks,
  IconToday,
  IconTrash,
  IconTree,
} from './components/Icons';

const FOLDER_COLORS = ['#b03a28', '#4f5f9e', '#3f6e3a', '#c98a2c', '#d95370', '#14968c'];

export const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => loadState());
  const [view, setView] = useState<ViewId>('today');
  const [planMode, setPlanMode] = useState<'list' | 'timeline'>('list');
  const [quickText, setQuickText] = useState('');
  const [search, setSearch] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'open' | 'done' | 'overdue'>('open');
  const [activeFolder, setActiveFolder] = useState<string>('all');
  const [activeTag, setActiveTag] = useState<string>('all');
  const [newFolderName, setNewFolderName] = useState('');
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dropFolderId, setDropFolderId] = useState<string | null>(null);
  const [dropTaskId, setDropTaskId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renamingFolderName, setRenamingFolderName] = useState('');
  const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<AppState[]>([]);
  const [redoStack, setRedoStack] = useState<AppState[]>([]);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [driveBusy, setDriveBusy] = useState(false);
  const driveSignedIn = Boolean(cloudUser);
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | null>(null);
  const syncTimer = useRef<number | null>(null);
  const stateRef = useRef(state);
  const remindedHours = useRef<Set<string>>(new Set());
  const togglePipRef = useRef<() => void>(() => {});

  const today = isoDate();
  const { settings } = state;
  const lang = settings.lang;
  const calendar = settings.calendar;
  const m = getMessages(lang);
  const battery = clampEnergy(state.dayLogs[today]?.battery ?? settings.defaultBattery);

  const showToast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const openContextMenu = useCallback((x: number, y: number, items: ContextMenuItem[]) => {
    setCtxMenu({ x, y, items });
  }, []);

  useEffect(() => {
    stateRef.current = state;
    saveState(state);
  }, [state]);

  useEffect(() => {
    return subscribeCloudAuth((user) => {
      setCloudUser(user);
    });
  }, []);

  const handleDriveSync = useCallback(
    async (silent = false) => {
      if (!isFirebaseConfigured()) {
        if (!silent) {
          showToast(
            lang === 'fa'
              ? 'فایربیس هنوز پیکربندی نشده است (فایل .env را بررسی کنید)'
              : 'Firebase is not configured yet (check .env)',
          );
          setSettingsOpen(true);
        }
        return;
      }
      if (!cloudUser) {
        if (!silent) {
          showToast(
            lang === 'fa'
              ? 'ابتدا با حساب گوگل خود وارد شوید'
              : 'Please sign in with Google first',
          );
        }
        return;
      }
      setDriveBusy(true);
      try {
        const merged = await syncStateWithCloud(cloudUser.uid, stateRef.current);
        setState(merged);
        if (!silent) {
          showToast(lang === 'fa' ? 'همگام‌سازی ابری انجام شد' : 'Synced with cloud');
        }
      } catch (err) {
        if (!silent) {
          const detail = err instanceof Error ? err.message : '';
          showToast(
            lang === 'fa'
              ? `خطا در همگام‌سازی${detail ? `: ${detail}` : ''}`
              : `Sync failed${detail ? `: ${detail}` : ''}`,
          );
        }
      } finally {
        setDriveBusy(false);
      }
    },
    [cloudUser, lang, showToast],
  );

  const handleDriveSignIn = useCallback(async () => {
    if (!isFirebaseConfigured()) {
      showToast(
        lang === 'fa'
          ? 'فایربیس هنوز پیکربندی نشده است (فایل .env را بررسی کنید)'
          : 'Firebase is not configured yet (check .env)',
      );
      setSettingsOpen(true);
      return;
    }
    setDriveBusy(true);
    try {
      const user = await signInWithGoogle();
      setCloudUser(user);
      const merged = await syncStateWithCloud(user.uid, stateRef.current);
      setState(merged);
      showToast(
        lang === 'fa'
          ? `وارد شدید: ${user.email ?? user.displayName ?? ''}`
          : `Signed in as ${user.email ?? user.displayName ?? ''}`,
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      showToast(
        lang === 'fa'
          ? `ورود انجام نشد${detail ? `: ${detail}` : ''}`
          : `Sign-in failed${detail ? `: ${detail}` : ''}`,
      );
    } finally {
      setDriveBusy(false);
    }
  }, [lang, showToast]);

  const handleDriveSignOut = useCallback(() => {
    void signOutCloud();
    setCloudUser(null);
    showToast(lang === 'fa' ? 'از حساب گوگل خارج شدید' : 'Signed out of Google');
  }, [lang, showToast]);

  // Debounced auto-sync when signed in and auto-sync is enabled
  useEffect(() => {
    if (!settings.driveAutoSync || !cloudUser || !state.updatedAt) {
      return;
    }
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      void handleDriveSync(true);
    }, 3000);
    return () => {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
    };
  }, [state.updatedAt, settings.driveAutoSync, cloudUser, handleDriveSync]);

  // Pull latest changes when returning to this tab
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && stateRef.current.settings.driveAutoSync && cloudUser) {
        void handleDriveSync(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [cloudUser, handleDriveSync]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    applyTheme(settings.preset, settings.mode, settings.accent, settings.density, settings.reduceMotion);
  }, [lang, settings.preset, settings.mode, settings.accent, settings.density, settings.reduceMotion]);

  // Lock background scroll whenever any modal is open
  useEffect(() => {
    document.body.classList.toggle('modal-open', settingsOpen || taskModalOpen || cmdOpen);
    return () => document.body.classList.remove('modal-open');
  }, [settingsOpen, taskModalOpen, cmdOpen]);

  const commitState = useCallback((updater: (prev: AppState) => AppState) => {
    setState((prev) => {
      const rawNext = updater(prev);
      if (rawNext === prev) return prev;
      const next = stampStateDiff(prev, rawNext);
      setUndoStack((stack) => [...stack.slice(-29), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const performUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setState((cur) => {
        setRedoStack((r) => [...r.slice(-29), cur]);
        return previous;
      });
      showToast(lang === 'fa' ? 'واگرد انجام شد' : 'Undone');
      return stack.slice(0, -1);
    });
  }, [lang, showToast]);

  const performRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setState((cur) => {
        setUndoStack((u) => [...u.slice(-29), cur]);
        return next;
      });
      showToast(lang === 'fa' ? 'ازنو انجام شد' : 'Redone');
      return stack.slice(0, -1);
    });
  }, [lang, showToast]);

  // Periodic reminder for today's tasks with startHour
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const hour = now.getHours();
      const dayKey = isoDate(now);
      for (const t of state.tasks) {
        if (t.status !== 'open' || t.dueDate !== dayKey || t.startHour !== hour) continue;
        const token = `${dayKey}:${hour}:${t.id}`;
        if (remindedHours.current.has(token)) continue;
        remindedHours.current.add(token);
        if (settings.soundEnabled !== false) playChime('reminder');
        if (settings.notificationsEnabled) {
          sendNotification(
            lang === 'fa' ? 'یادآور کار امروز' : 'Task reminder',
            t.title,
          );
        }
        showToast(`${lang === 'fa' ? 'یادآور:' : 'Reminder:'} ${t.title}`);
      }
    };
    checkReminders();
    const id = window.setInterval(checkReminders, 60_000);
    return () => window.clearInterval(id);
  }, [state.tasks, settings.soundEnabled, settings.notificationsEnabled, lang, showToast]);

  // Global keyboard shortcuts (capture phase + physical e.code so Ctrl+K works reliably and in Persian layout too)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyK' || e.key.toLowerCase() === 'k' || e.key === 'ن')) {
        e.preventDefault();
        e.stopPropagation();
        setCmdOpen((v) => !v);
        setCtxMenu(null);
        return;
      }
      if (!inInput && (e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) performRedo();
        else performUndo();
        return;
      }
      if (!inInput && (e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyY') {
        e.preventDefault();
        performRedo();
        return;
      }
      if (e.key === 'Escape') {
        setCtxMenu(null);
        setCmdOpen(false);
        setSettingsOpen(false);
        setTaskModalOpen(false);
        setBulkDeleteOpen(false);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyP') {
        e.preventDefault();
        togglePipRef.current();
        return;
      }
      if (inInput || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyN') {
        e.preventDefault();
        setEditingTask(null);
        setTaskModalOpen(true);
      } else if (e.code === 'Comma' || e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (e.code === 'Slash' || e.key === '/') {
        e.preventDefault();
        setView('tasks');
        setTimeout(() => searchRef.current?.focus(), 60);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [performUndo, performRedo]);

  // Suppress native browser context menu everywhere except editable inputs
  useEffect(() => {
    const onCtx = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, [contenteditable="true"]'))) return;
      e.preventDefault();
      if (e.defaultPrevented && (target?.closest('.task-row, .g-canvas-shell, .g-node-card, .ctx-menu'))) return;
      const isFa = settings.lang === 'fa';
      openContextMenu(e.clientX, e.clientY, [
        {
          id: 'ctx-new',
          label: m.tasks.newTask,
          icon: <IconPlus size={14} />,
          shortcut: 'N',
          onSelect: () => {
            setEditingTask(null);
            setTaskModalOpen(true);
          },
        },
        {
          id: 'ctx-cmd',
          label: isFa ? 'پالت فرمان سریع' : 'Command palette',
          icon: <IconSearch size={14} />,
          shortcut: 'Ctrl+K',
          onSelect: () => setCmdOpen(true),
        },
        {
          id: 'ctx-mode',
          label: settings.mode === 'light' ? (isFa ? 'حالت تاریک' : 'Switch to dark mode') : (isFa ? 'حالت روشن' : 'Switch to light mode'),
          icon: settings.mode === 'light' ? <IconMoon size={14} /> : <IconSun size={14} />,
          dividerBefore: true,
          onSelect: () => updateSettings({ mode: settings.mode === 'light' ? 'dark' : 'light' }),
        },
        {
          id: 'ctx-cal',
          label: settings.calendar === 'jalali' ? (isFa ? 'تقویم میلادی' : 'Switch to Gregorian') : (isFa ? 'تقویم شمسی' : 'Switch to Jalali'),
          icon: <IconCalendar size={14} />,
          onSelect: () => updateSettings({ calendar: settings.calendar === 'jalali' ? 'gregorian' : 'jalali' }),
        },
        {
          id: 'ctx-settings',
          label: m.settings.title,
          icon: <IconSettings size={14} />,
          shortcut: ',',
          dividerBefore: true,
          onSelect: () => setSettingsOpen(true),
        },
      ]);
    };
    window.addEventListener('contextmenu', onCtx);
    return () => window.removeEventListener('contextmenu', onCtx);
  }, [settings.lang, settings.mode, settings.calendar, m.tasks.newTask, m.settings.title, openContextMenu]);

  const plan = useMemo(
    () =>
      planDay(state.tasks, battery, today, {
        startHour: settings.startHour,
        breakEvery: settings.breakEvery,
        breakLength: settings.breakLength,
        aiOrder: state.lastAiPlan?.date === today ? state.lastAiPlan.order : undefined,
      }),
    [state.tasks, state.lastAiPlan, battery, today, settings.startHour, settings.breakEvery, settings.breakLength],
  );

  const sessionsMinutes = useMemo(
    () => state.sessions.filter((s) => s.kind === 'focus').reduce((s, x) => s + x.minutes, 0),
    [state.sessions],
  );
  const totalXp = useMemo(() => totalXpFrom(state.tasks, state.skills, sessionsMinutes), [state.tasks, state.skills, sessionsMinutes]);
  const lp = levelProgress(totalXp);
  const doneToday = state.tasks.filter((t) => t.status === 'done' && t.completedOn === today).length;
  const doneDays = Array.from(new Set(state.tasks.filter((t) => t.status === 'done' && t.completedOn).map((t) => t.completedOn as string)));
  const streak = streakFrom(doneDays, today);

  const updateSettings = (patch: Partial<Settings>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const setBattery = (level: 1 | 2 | 3 | 4 | 5) => {
    setState((prev) => ({
      ...prev,
      dayLogs: { ...prev.dayLogs, [today]: { date: today, battery: level } },
    }));
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickTask(quickText, today);
    if (!parsed) return;
    const task = createEmptyTask({
      ...parsed,
      folderId: activeFolder !== 'all' && activeFolder !== 'none' ? activeFolder : null,
      order: 0,
    });
    setState((prev) => ({ ...prev, tasks: [task, ...prev.tasks.map((t) => ({ ...t, order: t.order + 1 }))] }));
    setQuickText('');
  };

  const saveTask = (data: Partial<Task> & { title: string }, editingId: string | null) => {
    if (editingId) {
      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === editingId ? { ...t, ...data } : t)),
      }));
    } else {
      commitState((prev) => ({ ...prev, tasks: [createEmptyTask(data), ...prev.tasks] }));
    }
  };

  const toggleTask = (task: Task) => {
    const becomingDone = task.status === 'open';
    const delta = xpForTask(task) * (becomingDone ? 1 : -1);
    let spawned = false;
    commitState((prev) => {
      const updated = prev.tasks.map((t) =>
        t.id === task.id
          ? { ...t, status: becomingDone ? ('done' as const) : ('open' as const), completedOn: becomingDone ? today : null }
          : t,
      );
      if (becomingDone && task.repeat !== 'none') {
        const nextDue = nextRepeatDate(task, task.dueDate ?? today);
        if (nextDue) {
          spawned = true;
          const nextTask = createEmptyTask({
            title: task.title,
            notes: task.notes,
            energy: task.energy,
            priority: task.priority,
            estimate: task.estimate,
            dueDate: nextDue,
            startHour: task.startHour,
            repeat: task.repeat,
            repeatDays: task.repeatDays,
            repeatIntervalDays: task.repeatIntervalDays,
            skillId: task.skillId,
            folderId: task.folderId,
            dependsOn: task.dependsOn,
            tags: task.tags,
            subtasks: (task.subtasks ?? []).map((st) => ({ ...st, id: uid('st'), done: false })),
            order: 0,
          });
          updated.unshift(nextTask);
        }
      }
      return {
        ...prev,
        tasks: updated,
        skills: task.skillId
          ? prev.skills.map((s) => (s.id === task.skillId ? { ...s, xp: Math.max(0, s.xp + delta) } : s))
          : prev.skills,
      };
    });
    if (becomingDone) {
      showToast(
        spawned
          ? `+${num(xpForTask(task), lang)} XP · ${lang === 'fa' ? 'نوبت بعدی ساخته شد' : 'Next repeat created'}`
          : `+${num(xpForTask(task), lang)} XP · ${m.tasks.xpEarned}`,
      );
    }
  };

  const deleteTask = (task: Task) => {
    const backup = task;
    commitState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== task.id) }));
    showToast(m.tasks.deletedToast, () => {
      setState((prev) => ({ ...prev, tasks: [backup, ...prev.tasks] }));
      setToast(null);
    });
  };

  const postponeTask = (task: Task) => {
    const tomorrow = addDays(today, 1);
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, dueDate: tomorrow, postponedCount: t.postponedCount + 1 } : t,
      ),
    }));
  };

  const moveTaskToDate = (taskId: string, date: string) => {
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, dueDate: date } : t)),
    }));
  };

  const smartRebalance = () => {
    const ids = new Set(computeRebalanceTargets(state.tasks, battery, today));
    if (!ids.size) return;
    const tomorrow = addDays(today, 1);
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        ids.has(t.id) ? { ...t, dueDate: tomorrow, postponedCount: t.postponedCount + 1 } : t,
      ),
    }));
    showToast(`${num(ids.size, lang)} · ${m.today.rebalanceDone}`);
  };

  const moveTaskToFolder = (taskId: string, folderId: string | null) => {
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, folderId } : t)),
    }));
    showToast(m.tasks.movedToast);
  };

  const reorderTasks = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    commitState((prev) => {
      const sorted = [...prev.tasks].sort((a, b) => a.order - b.order);
      const fromIdx = sorted.findIndex((t) => t.id === sourceId);
      const toIdx = sorted.findIndex((t) => t.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const [moved] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, moved);
      return { ...prev, tasks: sorted.map((t, i) => ({ ...t, order: i })) };
    });
  };

  const toggleDependency = (taskId: string, prereqId: string) => {
    if (taskId === prereqId) return;
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const exists = t.dependsOn.includes(prereqId);
        return {
          ...t,
          dependsOn: exists ? t.dependsOn.filter((id) => id !== prereqId) : [...t.dependsOn, prereqId],
        };
      }),
    }));
  };

  const toggleSelectTask = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const bulkComplete = () => {
    if (!selectedIds.size) return;
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        selectedIds.has(t.id) ? { ...t, status: 'done' as const, completedOn: today } : t,
      ),
    }));
    showToast(`${num(selectedIds.size, lang)} · ${m.tasks.bulk.complete}`);
    clearSelection();
  };

  const bulkMoveDate = (date: string) => {
    if (!selectedIds.size) return;
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (selectedIds.has(t.id) ? { ...t, dueDate: date } : t)),
    }));
    clearSelection();
  };

  const bulkMoveFolder = (folderId: string | null) => {
    if (!selectedIds.size) return;
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (selectedIds.has(t.id) ? { ...t, folderId } : t)),
    }));
    clearSelection();
  };

  const bulkSetEnergy = (energy: 1 | 2 | 3 | 4 | 5) => {
    if (!selectedIds.size) return;
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (selectedIds.has(t.id) ? { ...t, energy } : t)),
    }));
    clearSelection();
  };

  const bulkDeleteConfirmed = () => {
    if (!selectedIds.size) return;
    const count = selectedIds.size;
    commitState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !selectedIds.has(t.id)),
    }));
    setBulkDeleteOpen(false);
    clearSelection();
    showToast(`${num(count, lang)} · ${m.tasks.deletedToast}`);
  };

  const runAiPlan = async () => {
    setAiBusy(true);
    const result = await requestAiPlan(state, battery, today);
    setState((prev) => ({ ...prev, lastAiPlan: result }));
    setAiBusy(false);
  };

  const handleCompleteFocus = useCallback(
    (minutes: number, kind: 'focus' | 'shortBreak' | 'longBreak', taskId: string | null, skillId: string | null) => {
      const gained = kind === 'focus' ? xpForFocus(minutes) : 0;
      setState((prev) => ({
        ...prev,
        sessions: [
          ...prev.sessions,
          { id: uid('f'), minutes, kind, taskId, skillId, date: today, completedAt: new Date().toISOString() },
        ],
        skills:
          kind === 'focus' && skillId
            ? prev.skills.map((s) => (s.id === skillId ? { ...s, xp: s.xp + gained } : s))
            : prev.skills,
      }));
      showToast(kind === 'focus' ? `${m.focus.finishedToast} (+${num(gained, lang)} XP)` : m.focus.breakFinishedToast);
    },
    [today, lang, m.focus.finishedToast, m.focus.breakFinishedToast, showToast],
  );

  const focusTimer = useFocusTimer({
    lang,
    tasks: state.tasks,
    skills: state.skills,
    shortBreakMin: settings.focusShortBreakMin,
    longBreakMin: settings.focusLongBreakMin,
    autoSwitch: settings.autoSwitchBreak,
    soundEnabled: settings.soundEnabled !== false,
    notificationsEnabled: Boolean(settings.notificationsEnabled),
    onCompleteSession: handleCompleteFocus,
  });

  const docPip = useDocumentPip();
  const [floatingDismissed, setFloatingDismissed] = useState(false);
  const [floatingPinned, setFloatingPinned] = useState(false);

  useEffect(() => {
    if (focusTimer.running) {
      setFloatingDismissed(false);
    }
  }, [focusTimer.running]);

  const handleTogglePip = useCallback(async () => {
    if (docPip.isOpen) {
      docPip.closePip();
      return;
    }
    if (floatingPinned) {
      setFloatingPinned(false);
      return;
    }
    if (docPip.supported) {
      const modeLabel =
        focusTimer.mode === 'focus'
          ? m.focus.modeFocus
          : focusTimer.mode === 'shortBreak'
            ? m.focus.modeShort
            : m.focus.modeLong;
      const ok = await docPip.openPip(`${focusTimer.mm}:${focusTimer.ss} · ${modeLabel}`);
      if (ok) {
        setFloatingPinned(false);
        setFloatingDismissed(false);
        return;
      }
    }
    setFloatingDismissed(false);
    setFloatingPinned(true);
    if (!docPip.supported) {
      showToast(m.focus.pipInAppHint);
    }
  }, [
    docPip,
    floatingPinned,
    focusTimer.mode,
    focusTimer.mm,
    focusTimer.ss,
    m.focus.modeFocus,
    m.focus.modeShort,
    m.focus.modeLong,
    m.focus.pipInAppHint,
    showToast,
  ]);

  togglePipRef.current = () => {
    void handleTogglePip();
  };

  const showFloatingPip =
    !docPip.isOpen && (floatingPinned || (!floatingDismissed && view !== 'focus' && focusTimer.isActiveSession));

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of state.tasks) {
      for (const tag of t.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [state.tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.tasks]
      .sort((a, b) => a.order - b.order)
      .filter((t) => {
        if (activeFolder === 'none' && t.folderId !== null) return false;
        if (activeFolder !== 'all' && activeFolder !== 'none' && t.folderId !== activeFolder) return false;
        if (activeTag !== 'all' && !(t.tags ?? []).includes(activeTag)) return false;
        if (taskFilter === 'open' && t.status !== 'open') return false;
        if (taskFilter === 'done' && t.status !== 'done') return false;
        if (taskFilter === 'overdue' && !(t.status === 'open' && t.dueDate && t.dueDate < today)) return false;
        if (
          q &&
          !t.title.toLowerCase().includes(q) &&
          !(t.notes ?? '').toLowerCase().includes(q) &&
          !(t.tags ?? []).some((tag) => tag.toLowerCase().includes(q))
        )
          return false;
        return true;
      });
  }, [state.tasks, search, taskFilter, activeFolder, activeTag, today]);

  const backupOverdue = useMemo(() => {
    if (state.tasks.length === 0) return false;
    if (!settings.lastBackupAt) return state.tasks.length >= 5;
    const diffDays = (Date.now() - new Date(settings.lastBackupAt).getTime()) / 86_400_000;
    return diffDays >= 7;
  }, [state.tasks.length, settings.lastBackupAt]);

  const skillName = (id: string | null) => state.skills.find((s) => s.id === id)?.name;
  const folderOf = (id: string | null) => state.folders.find((f) => f.id === id);

  const renderTaskRow = (task: Task, reasons?: string[], aiReason?: string) => {
    const folder = folderOf(task.folderId);
    return (
      <div
        key={task.id}
        draggable
        onDragStart={(e) => {
          setDragTaskId(task.id);
          e.dataTransfer.setData('text/plain', task.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDragTaskId(null);
          setDropFolderId(null);
          setDropTaskId(null);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragTaskId && dragTaskId !== task.id) setDropTaskId(task.id);
        }}
        onDragLeave={() => {
          if (dropTaskId === task.id) setDropTaskId(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const sid = e.dataTransfer.getData('text/plain') || dragTaskId;
          if (sid) reorderTasks(sid, task.id);
          setDropTaskId(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const isFa = lang === 'fa';
          openContextMenu(e.clientX, e.clientY, [
            {
              id: 'toggle',
              label: task.status === 'done' ? (isFa ? 'برگرداندن به باز' : 'Mark as open') : (isFa ? 'تکمیل کار' : 'Mark as done'),
              icon: <IconCheck size={14} />,
              onSelect: () => toggleTask(task),
            },
            {
              id: 'focus',
              label: isFa ? 'شروع تمرکز' : 'Focus on this',
              icon: <IconFocus size={14} />,
              onSelect: () => setView('focus'),
            },
            {
              id: 'edit',
              label: m.tasks.editTask,
              icon: <IconEdit size={14} />,
              onSelect: () => {
                setEditingTask(task);
                setTaskModalOpen(true);
              },
            },
            {
              id: 'postpone',
              label: m.tasks.postpone,
              icon: <IconArrowForward size={14} />,
              disabled: task.status === 'done',
              onSelect: () => postponeTask(task),
            },
            {
              id: 'dup',
              label: isFa ? 'تکثیر کار' : 'Duplicate',
              icon: <IconPlus size={14} />,
              dividerBefore: true,
              onSelect: () => {
                const copy = createEmptyTask({
                  ...task,
                  title: `${task.title} (${isFa ? 'کپی' : 'copy'})`,
                  status: 'open',
                  completedOn: null,
                  order: task.order + 1,
                });
                setState((prev) => ({ ...prev, tasks: [copy, ...prev.tasks] }));
                showToast(isFa ? 'کپی ایجاد شد' : 'Task duplicated');
              },
            },
            {
              id: 'del',
              label: m.tasks.delete,
              icon: <IconTrash size={14} />,
              danger: true,
              dividerBefore: true,
              onSelect: () => deleteTask(task),
            },
          ]);
        }}
        className={`task-row ${task.status === 'done' ? 'done' : ''} ${dragTaskId === task.id ? 'dragging' : ''} ${dropTaskId === task.id ? 'drop-target' : ''} ${selectedIds.has(task.id) ? 'selected' : ''}`}
      >
        {selectMode && (
          <input
            type="checkbox"
            className="bulk-checkbox"
            checked={selectedIds.has(task.id)}
            onChange={() => toggleSelectTask(task.id)}
            aria-label={task.title}
          />
        )}
        <button
          type="button"
          className={`check-btn ${task.status === 'done' ? 'checked' : ''}`}
          onClick={() => toggleTask(task)}
          aria-label={task.title}
        >
          <IconCheck size={13} />
        </button>
        <div className="task-body">
          <div className="task-title">{task.title}</div>
          <div className="task-meta">
            <span className="energy-pips" title={`${m.tasks.form.energy}: ${task.energy}/5`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={`energy-pip ${n <= task.energy ? 'on' : ''}`} />
              ))}
            </span>
            <span>{num(task.estimate, lang)}m</span>
            {task.dueDate && <span>{formatShortDate(task.dueDate, calendar, lang)}</span>}
            {task.repeat !== 'none' && (
              <span className="chip">{m.tasks.repeat[task.repeat] ?? task.repeat}</span>
            )}
            {(task.subtasks?.length ?? 0) > 0 && (
              <button
                type="button"
                className={`chip subtask-pill subtask-toggle-btn ${expandedTaskIds.has(task.id) ? 'open' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedTaskIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(task.id)) next.delete(task.id);
                    else next.add(task.id);
                    return next;
                  });
                }}
                title={m.tasks.form.subtasks}
              >
                {num(task.subtasks!.filter((s) => s.done).length, lang)}/{num(task.subtasks!.length, lang)}
              </button>
            )}
            {folder && (
              <span className="chip">
                <span className="swatch-dot" style={{ background: folder.color, width: 6, height: 6, marginInlineEnd: 4 }} />
                {folder.name}
              </span>
            )}
            {skillName(task.skillId) && <span className="chip">{skillName(task.skillId)}</span>}
            {(task.tags ?? []).slice(0, 3).map((tag) => (
              <span key={tag} className="chip tag-chip-mini">#{tag}</span>
            ))}
            {reasons?.slice(0, 2).map((r) => (
              <span key={r} className={`chip ${r}`}>
                {m.reasons[r as keyof typeof m.reasons]}
              </span>
            ))}
            {aiReason && <span className="muted">· {aiReason}</span>}
          </div>
          {(task.subtasks?.length ?? 0) > 0 && (
            <div
              className={`subtask-collapse ${expandedTaskIds.has(task.id) ? 'open' : ''}`}
              onClick={(e) => e.stopPropagation()}
              aria-hidden={!expandedTaskIds.has(task.id)}
            >
              <div className="subtask-collapse-inner">
                <div className="inline-subtasks">
                  {task.subtasks!.map((st) => (
                    <label key={st.id} className={`inline-subtask-item ${st.done ? 'done' : ''}`}>
                      <input
                        type="checkbox"
                        checked={st.done}
                        tabIndex={expandedTaskIds.has(task.id) ? 0 : -1}
                        onChange={() => {
                          commitState((prev) => ({
                            ...prev,
                            tasks: prev.tasks.map((t) =>
                              t.id === task.id
                                ? {
                                    ...t,
                                    subtasks: (t.subtasks ?? []).map((item) =>
                                      item.id === st.id ? { ...item, done: !item.done } : item,
                                    ),
                                  }
                                : t,
                            ),
                          }));
                        }}
                      />
                      <span>{st.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="task-actions">
          {task.status === 'open' && (
            <button type="button" className="icon-btn" title={m.tasks.postpone} onClick={() => postponeTask(task)}>
              <IconArrowForward size={14} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            title={m.tasks.editTask}
            onClick={() => {
              setEditingTask(task);
              setTaskModalOpen(true);
            }}
          >
            <IconEdit size={14} />
          </button>
          <button type="button" className="icon-btn" title={m.tasks.delete} onClick={() => deleteTask(task)}>
            <IconTrash size={14} />
          </button>
        </div>
      </div>
    );
  };

  const navItems: { id: ViewId; label: string; icon: React.ReactNode }[] = [
    { id: 'today', label: m.nav.today, icon: <IconToday size={17} /> },
    { id: 'tasks', label: m.nav.tasks, icon: <IconTasks size={17} /> },
    { id: 'week', label: m.nav.week, icon: <IconCalendar size={17} /> },
    { id: 'graph', label: m.nav.graph, icon: <IconTree size={17} /> },
    { id: 'month', label: m.nav.month, icon: <IconCalendar size={17} /> },
    { id: 'skills', label: m.nav.skills, icon: <IconSpark size={17} /> },
    { id: 'focus', label: m.nav.focus, icon: <IconFocus size={17} /> },
    { id: 'analytics', label: m.nav.analytics, icon: <IconBolt size={17} /> },
  ];
  const activeNavIdx = Math.max(0, navItems.findIndex((n) => n.id === view));

  const addFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    const color = FOLDER_COLORS[state.folders.length % FOLDER_COLORS.length];
    commitState((prev) => ({
      ...prev,
      folders: [...prev.folders, { id: uid('fld'), name, color, order: prev.folders.length }],
    }));
    setNewFolderName('');
  };

  const commitRenameFolder = (folderId: string) => {
    const clean = renamingFolderName.trim();
    if (clean) {
      commitState((prev) => ({
        ...prev,
        folders: prev.folders.map((f) => (f.id === folderId ? { ...f, name: clean } : f)),
      }));
      showToast(lang === 'fa' ? 'نام پوشه تغییر کرد' : 'Folder renamed');
    }
    setRenamingFolderId(null);
    setRenamingFolderName('');
  };

  const deleteFolderConfirmed = () => {
    if (!deletingFolderId) return;
    const fid = deletingFolderId;
    commitState((prev) => ({
      ...prev,
      folders: prev.folders.filter((f) => f.id !== fid),
      tasks: prev.tasks.map((t) => (t.folderId === fid ? { ...t, folderId: null } : t)),
    }));
    if (activeFolder === fid) setActiveFolder('all');
    setDeletingFolderId(null);
    showToast(lang === 'fa' ? 'پوشه حذف شد و کارها بدون پوشه ماندند' : 'Folder removed; tasks kept unfiled');
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" style={{ background: 'transparent', boxShadow: 'none', border: 'none', padding: 0 }}>
            <img
              src={settings.mode === 'dark' ? './favicon-dark.png' : './favicon-light.png'}
              alt=""
              width={26}
              height={26}
              style={{ display: 'block', objectFit: 'contain' }}
            />
          </div>
          <div>
            <div className="brand-title">{m.appName}</div>
            <div className="brand-sub">{m.appTagline}</div>
          </div>
        </div>

        <nav className="nav-list">
          <span
            className="nav-slide-pill"
            aria-hidden="true"
            style={{ transform: `translate3d(0, ${activeNavIdx * 44}px, 0)` }}
          />
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${view === item.id ? 'active' : ''}`}
              onClick={() => setView(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="xp-mini">
            <div className="xp-mini-top">
              <strong>{m.today.level} {num(lp.level, lang)}</strong>
              <span className="muted">{num(totalXp, lang)} {m.today.xp}</span>
            </div>
            <div className="xp-meter thin">
              <div className="xp-fill" style={{ width: `${lp.percent}%`, background: 'var(--accent)' }} />
            </div>
          </div>
          <div className="foot-toolbar">
            <button
              type="button"
              className="foot-icon-btn"
              onClick={() => updateSettings({ mode: settings.mode === 'dark' ? 'light' : 'dark' })}
              title={settings.mode === 'dark' ? m.settings.appearance.light : m.settings.appearance.dark}
              aria-label={settings.mode === 'dark' ? m.settings.appearance.light : m.settings.appearance.dark}
            >
              {settings.mode === 'dark' ? <IconSun size={15} /> : <IconMoon size={15} />}
            </button>
            <button
              type="button"
              className="foot-icon-btn"
              disabled={driveBusy}
              onClick={() => (driveSignedIn ? void handleDriveSync(false) : void handleDriveSignIn())}
              title={
                driveBusy
                  ? (lang === 'fa' ? 'در حال همگام‌سازی…' : 'Syncing…')
                  : driveSignedIn
                    ? (lang === 'fa' ? 'همگام‌سازی با گوگل‌درایو' : 'Refresh / Sync Google Drive')
                    : (lang === 'fa' ? 'ورود با گوگل و همگام‌سازی' : 'Sign in with Google & sync')
              }
              aria-label={driveSignedIn ? 'Sync Google Drive' : 'Sign in with Google'}
              style={driveSignedIn ? { color: 'var(--accent)' } : undefined}
            >
              <svg
                width={15}
                height={15}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={driveBusy ? { animation: 'spin 0.9s linear infinite' } : undefined}
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
            </button>
            <button type="button" className="foot-settings-btn" onClick={() => setSettingsOpen(true)}>
              <IconSettings size={15} />
              <span>{m.nav.settings}</span>
            </button>
          </div>
        </div>
      </aside>

      <header className="mobile-topbar">
        <div className="mobile-brand">
          <img
            src={settings.mode === 'dark' ? './favicon-dark.png' : './favicon-light.png'}
            alt=""
            width={22}
            height={22}
            style={{ display: 'block', objectFit: 'contain' }}
          />
          <span>{m.appName}</span>
        </div>
        <div className="mobile-topbar-actions">
          <button
            type="button"
            className="mobile-icon-btn"
            onClick={() => updateSettings({ mode: settings.mode === 'dark' ? 'light' : 'dark' })}
            aria-label={settings.mode === 'dark' ? m.settings.appearance.light : m.settings.appearance.dark}
          >
            {settings.mode === 'dark' ? <IconSun size={17} /> : <IconMoon size={17} />}
          </button>
          <button
            type="button"
            className="mobile-icon-btn"
            disabled={driveBusy}
            onClick={() => (driveSignedIn ? void handleDriveSync(false) : void handleDriveSignIn())}
            aria-label={driveSignedIn ? 'Sync Google Drive' : 'Sign in with Google'}
            style={driveSignedIn ? { color: 'var(--accent)' } : undefined}
          >
            <svg
              width={17}
              height={17}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={driveBusy ? { animation: 'spin 0.9s linear infinite' } : undefined}
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
          </button>
          <button
            type="button"
            className="mobile-icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label={m.nav.settings}
          >
            <IconSettings size={17} />
          </button>
        </div>
      </header>

      <main className="main">
        {view === 'today' && (
          <div className="page-stack" key="today">
            <div className="page-head">
              <div>
                <h1>{m.nav.today}</h1>
                <p className="muted">{formatDateLabel(today, calendar, lang)}</p>
              </div>
              <div className="inline-actions">
                <button type="button" className="btn" disabled={aiBusy} onClick={runAiPlan}>
                  <IconSpark size={15} />
                  <span>{aiBusy ? m.today.aiThinking : m.today.aiPlan}</span>
                </button>
                {plan.rebalanceCount > 0 && (
                  <button type="button" className="btn" onClick={smartRebalance}>
                    {m.today.rebalance} ({num(plan.rebalanceCount, lang)})
                  </button>
                )}
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    setEditingTask(null);
                    setTaskModalOpen(true);
                  }}
                >
                  <IconPlus size={15} />
                  <span>{m.tasks.newTask}</span>
                </button>
              </div>
            </div>

            {backupOverdue && (
              <div className="backup-banner" role="status">
                <span>
                  {lang === 'fa'
                    ? 'بیش از ۷ روز از آخرین نسخه پشتیبان گذشته است. برای حفظ داده‌ها یک خروجی بگیرید.'
                    : 'It has been over 7 days since your last backup. Export a copy to keep your data safe.'}
                </span>
                <button type="button" className="btn sm" onClick={() => setSettingsOpen(true)}>
                  {lang === 'fa' ? 'پشتیبان‌گیری' : 'Backup now'}
                </button>
              </div>
            )}

            <div className="hero-grid">
              <BatteryWidget
                lang={lang}
                battery={battery}
                capacity={plan.capacity}
                used={plan.used}
                remaining={plan.remaining}
                title={m.battery.title}
                levelLabel={m.battery.levels[battery]}
                capacityLabel={m.battery.capacity}
                usedLabel={m.battery.used}
                remainingLabel={m.battery.remaining}
                onChange={setBattery}
              />

              <div className="panel stats-card">
                <div className="mini-stat">
                  <span>{m.today.completedToday}</span>
                  <strong>{num(doneToday, lang)} / {num(settings.dailyGoalTasks, lang)}</strong>
                </div>
                <div className="mini-stat">
                  <span>{m.today.streak}</span>
                  <strong>{num(streak, lang)} {m.today.days}</strong>
                </div>
                <div className="mini-stat">
                  <span>{m.today.level}</span>
                  <strong>{num(lp.level, lang)}</strong>
                </div>
                <div className="mini-stat">
                  <span>{m.focus.sessions}</span>
                  <strong>{num(state.sessions.filter((s) => s.kind === 'focus').length, lang)}</strong>
                </div>
              </div>
            </div>

            <div className="panel">
              <form className="quick-add" onSubmit={handleQuickAdd}>
                <input
                  type="text"
                  className="input"
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder={m.quickAdd.placeholder}
                />
                <button type="submit" className="btn primary">{m.quickAdd.add}</button>
              </form>
              <div className="quick-hint">{m.quickAdd.hint}</div>
            </div>

            {state.lastAiPlan && state.lastAiPlan.date === today && (
              <div className="panel ai-banner">
                <div className="ai-banner-top">
                  <span>{state.lastAiPlan.source === 'ai' ? m.today.aiRemote : m.today.aiLocal}</span>
                </div>
                <p>{state.lastAiPlan.summary}</p>
                {state.lastAiPlan.tips.length > 0 && (
                  <div className="ai-tips">
                    {state.lastAiPlan.tips.map((tip, i) => (
                      <span key={i} className="chip">{tip}</span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="panel">
              <div className="panel-head">
                <h2>{m.today.suggested} ({num(plan.suggested.length, lang)})</h2>
                <SlidingTabs<'list' | 'timeline'>
                  value={planMode}
                  onChange={setPlanMode}
                  options={[
                    { value: 'list', label: m.today.listView },
                    { value: 'timeline', label: m.today.timelineView },
                  ]}
                />
              </div>

              {plan.suggested.length === 0 ? (
                <p className="muted small-empty">{m.today.emptyPlan}</p>
              ) : planMode === 'list' ? (
                <div className="task-list">
                  {plan.suggested.map((s) => renderTaskRow(s.task, s.reasons, s.aiReason))}
                </div>
              ) : (
                <div className="timeline">
                  {plan.blocks.map((block, i) =>
                    block.kind === 'break' ? (
                      <div key={`brk_${i}`} className="time-block break">
                        <span className="tb-clock">
                          {formatClock(block.start, lang)} – {formatClock(block.end, lang)}
                        </span>
                        <span>{m.today.break}</span>
                      </div>
                    ) : (
                      <div key={block.task!.id} className="time-block">
                        <span className="tb-clock">
                          {formatClock(block.start, lang)} – {formatClock(block.end, lang)}
                        </span>
                        <div className="row-gap" style={{ justifyContent: 'space-between' }}>
                          <strong>{block.task!.title}</strong>
                          <span className="muted">{num(block.task!.estimate, lang)}m</span>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>

            {plan.deferred.length > 0 && (
              <div className="panel">
                <div className="panel-head">
                  <h3>{m.today.deferred} ({num(plan.deferred.length, lang)})</h3>
                  <span className="muted" style={{ fontSize: 12 }}>{m.today.deferredHint}</span>
                </div>
                <div className="task-list">
                  {plan.deferred.map((s) => renderTaskRow(s.task, s.reasons))}
                </div>
              </div>
            )}
          </div>
        )}

        {view === 'tasks' && (
          <div className="page-stack" key="tasks">
            <div className="page-head">
              <div>
                <h1>{m.tasks.title}</h1>
                <p className="muted">{m.tasks.subtitle}</p>
              </div>
              <div className="row-gap">
                <button
                  type="button"
                  className="btn sm"
                  disabled={undoStack.length === 0}
                  onClick={performUndo}
                  title="Ctrl+Z"
                >
                  {m.tasks.bulk.undo}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  disabled={redoStack.length === 0}
                  onClick={performRedo}
                  title="Ctrl+Y"
                >
                  {m.tasks.bulk.redo}
                </button>
                <button
                  type="button"
                  className={`btn sm ${selectMode ? 'primary' : ''}`}
                  onClick={() => {
                    if (selectMode) clearSelection();
                    else setSelectMode(true);
                  }}
                >
                  {selectMode ? m.tasks.bulk.cancelSelect : m.tasks.bulk.select}
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    setEditingTask(null);
                    setTaskModalOpen(true);
                  }}
                >
                  <IconPlus size={15} />
                  <span>{m.tasks.newTask}</span>
                </button>
              </div>
            </div>

            {allTags.length > 0 && (
              <div className="tag-filter-strip">
                <button
                  type="button"
                  className={`chip tag-filter-btn ${activeTag === 'all' ? 'active' : ''}`}
                  onClick={() => setActiveTag('all')}
                >
                  {m.tasks.all}
                </button>
                {allTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    className={`chip tag-filter-btn ${activeTag === tag ? 'active' : ''}`}
                    onClick={() => setActiveTag((cur) => (cur === tag ? 'all' : tag))}
                  >
                    #{tag} <small>{num(count, lang)}</small>
                  </button>
                ))}
              </div>
            )}

            <div className="toolbar">
              <div className="search-wrap">
                <IconSearch size={15} />
                <input
                  ref={searchRef}
                  type="search"
                  className="input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={m.tasks.search}
                />
              </div>
              <SlidingTabs<'open' | 'overdue' | 'done' | 'all'>
                value={taskFilter}
                onChange={setTaskFilter}
                options={[
                  { value: 'open', label: m.tasks.open },
                  { value: 'overdue', label: m.tasks.overdue },
                  { value: 'done', label: m.tasks.done },
                  { value: 'all', label: m.tasks.all },
                ]}
              />
            </div>

            <div className="tasks-with-folders">
              <div className="panel folder-panel">
                <div className="sh-group-title">{m.tasks.folders}</div>
                <button
                  type="button"
                  className={`folder-chip ${activeFolder === 'all' ? 'active' : ''}`}
                  onClick={() => setActiveFolder('all')}
                >
                  <span>{m.tasks.allFolders}</span>
                  <span className="muted">{num(state.tasks.length, lang)}</span>
                </button>
                <button
                  type="button"
                  className={`folder-chip ${activeFolder === 'none' ? 'active' : ''} ${dropFolderId === 'none' ? 'drag-over' : ''}`}
                  onClick={() => setActiveFolder('none')}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropFolderId('none');
                  }}
                  onDragLeave={() => setDropFolderId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    const sid = e.dataTransfer.getData('text/plain') || dragTaskId;
                    if (sid) moveTaskToFolder(sid, null);
                    setDropFolderId(null);
                  }}
                >
                  <span>{m.tasks.noFolder}</span>
                  <span className="muted">{num(state.tasks.filter((t) => !t.folderId).length, lang)}</span>
                </button>

                {state.folders.map((f) =>
                  renamingFolderId === f.id ? (
                    <div key={f.id} className="folder-rename-row">
                      <span className="swatch-dot" style={{ background: f.color }} />
                      <input
                        type="text"
                        className="input input-sm"
                        autoFocus
                        value={renamingFolderName}
                        onChange={(e) => setRenamingFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRenameFolder(f.id);
                          if (e.key === 'Escape') {
                            setRenamingFolderId(null);
                            setRenamingFolderName('');
                          }
                        }}
                        onBlur={() => commitRenameFolder(f.id)}
                      />
                    </div>
                  ) : (
                    <button
                      key={f.id}
                      type="button"
                      className={`folder-chip ${activeFolder === f.id ? 'active' : ''} ${dropFolderId === f.id ? 'drag-over' : ''}`}
                      onClick={() => setActiveFolder(f.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openContextMenu(e.clientX, e.clientY, [
                          {
                            id: 'rename-fld',
                            label: lang === 'fa' ? 'تغییر نام پوشه' : 'Rename folder',
                            icon: <IconEdit size={14} />,
                            onSelect: () => {
                              setRenamingFolderId(f.id);
                              setRenamingFolderName(f.name);
                            },
                          },
                          {
                            id: 'del-fld',
                            label: lang === 'fa' ? 'حذف پوشه' : 'Delete folder',
                            icon: <IconTrash size={14} />,
                            danger: true,
                            dividerBefore: true,
                            onSelect: () => setDeletingFolderId(f.id),
                          },
                        ]);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropFolderId(f.id);
                      }}
                      onDragLeave={() => setDropFolderId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const sid = e.dataTransfer.getData('text/plain') || dragTaskId;
                        if (sid) moveTaskToFolder(sid, f.id);
                        setDropFolderId(null);
                      }}
                    >
                      <span className="row-gap">
                        <span className="swatch-dot" style={{ background: f.color }} />
                        <span>{f.name}</span>
                      </span>
                      <span className="muted">{num(state.tasks.filter((t) => t.folderId === f.id).length, lang)}</span>
                    </button>
                  ),
                )}

                <form className="folder-add-form" onSubmit={addFolder}>
                  <input
                    type="text"
                    className="input"
                    style={{ height: 32, fontSize: 12 }}
                    placeholder={m.tasks.folderPlaceholder}
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                  />
                  <button type="submit" className="btn sm" aria-label={m.tasks.newFolder}>
                    <IconPlus size={13} />
                  </button>
                </form>
              </div>

              <div className="task-list">
                {filteredTasks.length === 0 ? (
                  <div className="panel muted center-text">{m.tasks.empty}</div>
                ) : (
                  filteredTasks.map((t) => renderTaskRow(t))
                )}
              </div>
            </div>
          </div>
        )}

        {view === 'week' && (
          <WeekView
            key="week"
            lang={lang}
            calendar={calendar}
            tasks={state.tasks}
            folders={state.folders}
            battery={battery}
            onToggleTask={(id) => {
              const found = state.tasks.find((t) => t.id === id);
              if (found) toggleTask(found);
            }}
            onEditTask={(t) => {
              setEditingTask(t);
              setTaskModalOpen(true);
            }}
            onMoveTaskToDate={moveTaskToDate}
            onQuickAddForDate={(title, date) => {
              const task = createEmptyTask({ title, dueDate: date, order: 0 });
              commitState((prev) => ({
                ...prev,
                tasks: [task, ...prev.tasks.map((t) => ({ ...t, order: t.order + 1 }))],
              }));
            }}
          />
        )}

        {view === 'graph' && (
          <GraphView
            key="graph"
            lang={lang}
            tasks={state.tasks}
            folders={state.folders}
            onToggleDependency={toggleDependency}
            onEditTask={(t) => {
              setEditingTask(t);
              setTaskModalOpen(true);
            }}
            onToggleDone={toggleTask}
            onDeleteTask={deleteTask}
            onNewTask={() => {
              setEditingTask(null);
              setTaskModalOpen(true);
            }}
            onFocusTask={() => setView('focus')}
            onOpenContextMenu={openContextMenu}
          />
        )}

        {view === 'month' && (
          <MonthView
            key="month"
            lang={lang}
            calendar={calendar}
            tasks={state.tasks}
            sessions={state.sessions}
            dayLogs={state.dayLogs}
            onChangeCalendar={(cal) => updateSettings({ calendar: cal })}
          />
        )}

        {view === 'skills' && (
          <SkillsView
            key="skills"
            lang={lang}
            skills={state.skills}
            onAddSkill={(data) =>
              setState((prev) => ({
                ...prev,
                skills: [...prev.skills, { id: uid('sk'), xp: 0, createdAt: new Date().toISOString(), ...data }],
              }))
            }
            onLogXp={(skillId, delta) => {
              setState((prev) => ({
                ...prev,
                skills: prev.skills.map((s) => (s.id === skillId ? { ...s, xp: s.xp + delta } : s)),
              }));
              showToast(`+${num(delta, lang)} XP`);
            }}
            onDeleteSkill={(skillId) =>
              setState((prev) => ({
                ...prev,
                skills: prev.skills.filter((s) => s.id !== skillId && s.parentId !== skillId),
              }))
            }
          />
        )}

        {view === 'focus' && (
          <FocusView
            key="focus"
            lang={lang}
            tasks={state.tasks}
            skills={state.skills}
            sessions={state.sessions}
            timer={focusTimer}
            pipOpen={docPip.isOpen || floatingPinned}
            pipSupported={docPip.supported}
            onTogglePip={() => void handleTogglePip()}
          />
        )}

        {view === 'analytics' && (
          <AnalyticsView
            key="analytics"
            lang={lang}
            calendar={calendar}
            tasks={state.tasks}
            folders={state.folders}
            skills={state.skills}
            sessions={state.sessions}
            dayLogs={state.dayLogs}
            onEditTask={(t) => {
              setEditingTask(t);
              setTaskModalOpen(true);
            }}
            onMoveTaskToday={(id) => {
              moveTaskToDate(id, today);
              showToast(lang === 'fa' ? 'به امروز منتقل شد' : 'Moved to today');
            }}
          />
        )}
      </main>

      {selectMode && selectedIds.size > 0 && (
        <div className="bulk-bar" role="region" aria-label={m.tasks.bulk.select}>
          <span className="bulk-count">
            {num(selectedIds.size, lang)} {m.tasks.bulk.selected}
          </span>
          <button type="button" className="btn sm primary" onClick={bulkComplete}>
            <IconCheck size={14} />
            <span>{m.tasks.bulk.complete}</span>
          </button>
          <button type="button" className="btn sm" onClick={() => bulkMoveDate(today)}>
            {m.tasks.bulk.today}
          </button>
          <button type="button" className="btn sm" onClick={() => bulkMoveDate(addDays(today, 1))}>
            {m.tasks.bulk.tomorrow}
          </button>
          {state.folders.length > 0 && (
            <button
              type="button"
              className="btn sm"
              onClick={() => bulkMoveFolder(state.folders[0].id)}
              title={m.tasks.bulk.moveFolder}
            >
              {state.folders[0].name}
            </button>
          )}
          <div className="bulk-energy-group">
            {([1, 2, 3, 4, 5] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                className="btn sm"
                onClick={() => bulkSetEnergy(lv)}
                title={`${m.tasks.bulk.energy} ${lv}`}
              >
                E{num(lv, lang)}
              </button>
            ))}
          </div>
          <button type="button" className="btn sm danger" onClick={() => setBulkDeleteOpen(true)}>
            <IconTrash size={14} />
            <span>{m.tasks.bulk.delete}</span>
          </button>
        </div>
      )}

      <ConfirmDialog
        open={bulkDeleteOpen}
        tone="danger"
        title={m.tasks.bulk.delete}
        description={m.tasks.bulk.deleteConfirm}
        confirmLabel={m.tasks.bulk.delete}
        cancelLabel={m.tasks.form.cancel}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={bulkDeleteConfirmed}
      />

      <ConfirmDialog
        open={deletingFolderId !== null}
        tone="danger"
        title={lang === 'fa' ? 'حذف پوشه' : 'Delete folder'}
        description={
          lang === 'fa'
            ? 'این پوشه حذف می‌شود و کارهای داخل آن به «بدون پوشه» منتقل می‌شوند.'
            : 'This folder will be removed and its tasks will stay under Unfiled.'
        }
        confirmLabel={lang === 'fa' ? 'حذف پوشه' : 'Delete'}
        cancelLabel={m.tasks.form.cancel}
        onCancel={() => setDeletingFolderId(null)}
        onConfirm={deleteFolderConfirmed}
      />

      <nav className="mobile-nav">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={view === item.id ? 'active' : ''}
            onClick={() => setView(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
        <button type="button" onClick={() => setSettingsOpen(true)}>
          <IconSettings size={17} />
          <span>{m.nav.settings}</span>
        </button>
      </nav>

      <TaskModal
        open={taskModalOpen}
        lang={lang}
        calendar={state.settings.calendar}
        task={editingTask}
        skills={state.skills}
        folders={state.folders}
        onClose={() => setTaskModalOpen(false)}
        onSave={saveTask}
      />

      <SettingsModal
        open={settingsOpen}
        state={state}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onRestoreBackup={(incoming, mode) =>
          setState((prev) => (mode === 'merge' ? mergeStates(prev, incoming) : incoming))
        }
        onResetDemo={() => setState(createSeedState())}
        onClearAll={() =>
          setState((prev) => ({
            ...prev,
            folders: [],
            tasks: [],
            skills: [],
            sessions: [],
            dayLogs: {},
            lastAiPlan: null,
          }))
        }
        driveSignedIn={driveSignedIn}
        driveBusy={driveBusy}
        cloudEmail={cloudUser?.email ?? null}
        onDriveSignIn={() => void handleDriveSignIn()}
        onDriveSync={() => void handleDriveSync(false)}
        onDriveSignOut={handleDriveSignOut}
        onToast={(msg) => showToast(msg)}
      />

      <ContextMenu menu={ctxMenu} onClose={() => setCtxMenu(null)} />

      <CommandPalette
        open={cmdOpen}
        lang={lang}
        tasks={state.tasks}
        onClose={() => setCmdOpen(false)}
        onNavigate={(v) => setView(v)}
        onOpenSettings={() => setSettingsOpen(true)}
        onNewTask={() => {
          setEditingTask(null);
          setTaskModalOpen(true);
        }}
        onEditTask={(t) => {
          setEditingTask(t);
          setTaskModalOpen(true);
        }}
        onToggleMode={() => updateSettings({ mode: settings.mode === 'light' ? 'dark' : 'light' })}
        onToggleCalendar={() => updateSettings({ calendar: calendar === 'jalali' ? 'gregorian' : 'jalali' })}
        onToggleLang={() => updateSettings({ lang: lang === 'fa' ? 'en' : 'fa' })}
        onSetPreset={(preset) => updateSettings({ preset })}
      />

      <FocusPip
        lang={lang}
        timer={focusTimer}
        pipWindow={docPip.pipWindow}
        pipSupported={docPip.supported}
        showFloating={showFloatingPip}
        onPopOut={() => void handleTogglePip()}
        onClosePip={docPip.closePip}
        onDismissFloating={() => {
          setFloatingPinned(false);
          setFloatingDismissed(true);
        }}
        onReturnToFocus={() => {
          setFloatingPinned(false);
          setView('focus');
        }}
      />

      {toast && (
        <div className="toast" role="status">
          <span>{toast.msg}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo}>
              {m.tasks.undo}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
