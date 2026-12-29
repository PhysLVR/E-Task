import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Lang, Skill, Task } from '../types';
import { getMessages } from './i18n';
import { playChime, sendNotification } from './feedback';

export type TimerMode = 'focus' | 'shortBreak' | 'longBreak';

const FOCUS_RUNTIME_KEY = 'etask_focus_runtime_v1';

interface FocusRuntime {
  mode: TimerMode;
  focusMin: number;
  round: number;
  running: boolean;
  endAt: number | null;
  pausedLeftSec: number;
  taskId: string;
  skillId: string;
}

function loadRuntime(defaultMin: number): FocusRuntime | null {
  try {
    const raw = localStorage.getItem(FOCUS_RUNTIME_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<FocusRuntime>;
    if (!p || (p.mode !== 'focus' && p.mode !== 'shortBreak' && p.mode !== 'longBreak')) return null;
    const focusMin = typeof p.focusMin === 'number' && p.focusMin > 0 ? p.focusMin : defaultMin;
    return {
      mode: p.mode,
      focusMin,
      round: typeof p.round === 'number' && p.round >= 1 && p.round <= 4 ? p.round : 1,
      running: Boolean(p.running),
      endAt: typeof p.endAt === 'number' ? p.endAt : null,
      pausedLeftSec: typeof p.pausedLeftSec === 'number' && p.pausedLeftSec >= 0 ? p.pausedLeftSec : focusMin * 60,
      taskId: typeof p.taskId === 'string' ? p.taskId : '',
      skillId: typeof p.skillId === 'string' ? p.skillId : '',
    };
  } catch {
    return null;
  }
}

export interface UseFocusTimerOptions {
  lang: Lang;
  tasks: Task[];
  skills: Skill[];
  shortBreakMin: number;
  longBreakMin: number;
  autoSwitch: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  onCompleteSession: (
    minutes: number,
    kind: TimerMode,
    taskId: string | null,
    skillId: string | null,
  ) => void;
}

export interface FocusTimerController {
  mode: TimerMode;
  focusMin: number;
  round: number;
  secondsLeft: number;
  totalSec: number;
  extraSec: number;
  ratio: number;
  mm: string;
  ss: string;
  running: boolean;
  isBreak: boolean;
  isActiveSession: boolean;
  activeColor: string;
  taskId: string;
  skillId: string;
  linkedTask: Task | null;
  linkedSkill: Skill | null;
  setTaskId: (id: string) => void;
  setSkillId: (id: string) => void;
  setFocusDuration: (minutes: number) => void;
  switchMode: (next: TimerMode, autoStart?: boolean) => void;
  toggle: () => void;
  reset: () => void;
  finishCurrent: () => void;
  addMinutes: (minutes: number) => void;
}

export function useFocusTimer({
  lang,
  tasks,
  skills,
  shortBreakMin,
  longBreakMin,
  autoSwitch,
  soundEnabled,
  notificationsEnabled,
  onCompleteSession,
}: UseFocusTimerOptions): FocusTimerController {
  const m = getMessages(lang);
  const saved = useMemo(() => loadRuntime(25), []);
  const initialSec = useMemo(() => {
    if (!saved) return 25 * 60;
    if (saved.running && saved.endAt) {
      return Math.max(0, Math.round((saved.endAt - Date.now()) / 1000));
    }
    return saved.pausedLeftSec;
  }, [saved]);

  const [mode, setMode] = useState<TimerMode>(saved?.mode ?? 'focus');
  const [focusMin, setFocusMin] = useState(saved?.focusMin ?? 25);
  const [round, setRound] = useState(saved?.round ?? 1);
  const [secondsLeft, setSecondsLeft] = useState(initialSec);
  const [extraSec, setExtraSec] = useState(0);
  const [running, setRunning] = useState(Boolean(saved?.running && initialSec > 0));
  const [endAt, setEndAt] = useState<number | null>(
    saved?.running && initialSec > 0 ? saved.endAt : null,
  );
  const [taskId, setTaskId] = useState(saved?.taskId ?? '');
  const [skillId, setSkillId] = useState(saved?.skillId ?? '');

  const finishRef = useRef<() => void>(() => {});

  const durationFor = useCallback(
    (target: TimerMode, customFocus?: number) => {
      if (target === 'shortBreak') return Math.max(1, shortBreakMin);
      if (target === 'longBreak') return Math.max(1, longBreakMin);
      return customFocus ?? focusMin;
    },
    [shortBreakMin, longBreakMin, focusMin],
  );

  // Persist timer runtime across refresh
  useEffect(() => {
    try {
      const payload: FocusRuntime = {
        mode,
        focusMin,
        round,
        running,
        endAt: running ? endAt ?? Date.now() + secondsLeft * 1000 : null,
        pausedLeftSec: secondsLeft,
        taskId,
        skillId,
      };
      localStorage.setItem(FOCUS_RUNTIME_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [mode, focusMin, round, running, endAt, secondsLeft, taskId, skillId]);

  const switchMode = useCallback(
    (next: TimerMode, autoStart = false) => {
      const nextSec = durationFor(next) * 60;
      setMode(next);
      setExtraSec(0);
      setSecondsLeft(nextSec);
      setRunning(autoStart);
      setEndAt(autoStart ? Date.now() + nextSec * 1000 : null);
    },
    [durationFor],
  );

  const finishCurrent = useCallback(() => {
    const mins = durationFor(mode) + Math.round(extraSec / 60);
    if (soundEnabled) {
      playChime(mode === 'focus' ? 'focus' : 'break');
    }
    if (notificationsEnabled) {
      sendNotification(
        mode === 'focus' ? m.focus.finishedToast : m.focus.breakFinishedToast,
        `${mins} ${m.focus.minutes}`,
      );
    }
    onCompleteSession(mins, mode, taskId || null, skillId || null);

    if (mode === 'focus') {
      const nextRound = round >= 4 ? 1 : round + 1;
      const nextBreak: TimerMode = round >= 4 ? 'longBreak' : 'shortBreak';
      setRound(nextRound);
      switchMode(nextBreak, autoSwitch);
    } else {
      switchMode('focus', autoSwitch);
    }
  }, [
    mode,
    extraSec,
    round,
    autoSwitch,
    durationFor,
    onCompleteSession,
    switchMode,
    taskId,
    skillId,
    soundEnabled,
    notificationsEnabled,
    m.focus.finishedToast,
    m.focus.breakFinishedToast,
    m.focus.minutes,
  ]);

  finishRef.current = finishCurrent;

  // Accurate end-timestamp countdown loop (survives tab throttling & view switching)
  useEffect(() => {
    if (!running) return;
    const targetEnd = endAt ?? Date.now() + secondsLeft * 1000;
    if (!endAt) setEndAt(targetEnd);
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.round((targetEnd - Date.now()) / 1000));
      if (left <= 0) {
        setSecondsLeft(0);
        setRunning(false);
        setEndAt(null);
        window.setTimeout(() => finishRef.current(), 0);
      } else {
        setSecondsLeft(left);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [running, endAt]);

  const setFocusDuration = useCallback((next: number) => {
    setRunning(false);
    setEndAt(null);
    setExtraSec(0);
    setFocusMin(next);
    setSecondsLeft(next * 60);
  }, []);

  const toggle = useCallback(() => {
    if (running) {
      setRunning(false);
      setEndAt(null);
    } else {
      setEndAt(Date.now() + secondsLeft * 1000);
      setRunning(true);
    }
  }, [running, secondsLeft]);

  const reset = useCallback(() => {
    setRunning(false);
    setEndAt(null);
    setExtraSec(0);
    setSecondsLeft(durationFor(mode) * 60);
  }, [durationFor, mode]);

  const addMinutes = useCallback((minutes: number) => {
    const delta = minutes * 60;
    setExtraSec((prev) => prev + delta);
    setSecondsLeft((prev) => prev + delta);
    setEndAt((prev) => (prev ? prev + delta * 1000 : null));
  }, []);

  const baseSec = durationFor(mode) * 60;
  const totalSec = Math.max(60, baseSec + extraSec);
  const ratio = Math.max(0, Math.min(1, (totalSec - secondsLeft) / totalSec));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const isBreak = mode !== 'focus';
  const isActiveSession = running || secondsLeft < totalSec;
  const activeColor = isBreak ? 'var(--ok)' : 'var(--accent)';

  const linkedTask = useMemo(
    () => (taskId ? tasks.find((t) => t.id === taskId) ?? null : null),
    [tasks, taskId],
  );
  const linkedSkill = useMemo(
    () => (skillId ? skills.find((s) => s.id === skillId) ?? null : null),
    [skills, skillId],
  );

  return {
    mode,
    focusMin,
    round,
    secondsLeft,
    totalSec,
    extraSec,
    ratio,
    mm,
    ss,
    running,
    isBreak,
    isActiveSession,
    activeColor,
    taskId,
    skillId,
    linkedTask,
    linkedSkill,
    setTaskId,
    setSkillId,
    setFocusDuration,
    switchMode,
    toggle,
    reset,
    finishCurrent,
    addMinutes,
  };
}
