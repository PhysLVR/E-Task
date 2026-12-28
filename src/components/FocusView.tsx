import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { FocusSession, Lang, Skill, Task } from '../types';
import { getMessages } from '../lib/i18n';
import { gardenState, num } from '../lib/domain';
import { Garden } from './Garden';
import { SlidingTabs } from './SlidingTabs';
import { CustomSelect } from './CustomSelect';
import { IconCheck, IconPause, IconPlay, IconRefresh } from './Icons';

import { playChime, sendNotification } from '../lib/feedback';

type TimerMode = 'focus' | 'shortBreak' | 'longBreak';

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

interface FocusViewProps {
  lang: Lang;
  tasks: Task[];
  skills: Skill[];
  sessions: FocusSession[];
  shortBreakMin: number;
  longBreakMin: number;
  autoSwitch: boolean;
  soundEnabled?: boolean;
  notificationsEnabled?: boolean;
  onCompleteSession: (
    minutes: number,
    kind: TimerMode,
    taskId: string | null,
    skillId: string | null,
  ) => void;
}

const FOCUS_PRESETS = ['15', '25', '45', '60'] as const;
const DIAL_TICKS = Array.from({ length: 24 }, (_, i) => i);

export const FocusView: React.FC<FocusViewProps> = ({
  lang,
  tasks,
  skills,
  sessions,
  shortBreakMin,
  longBreakMin,
  autoSwitch,
  soundEnabled = true,
  notificationsEnabled = false,
  onCompleteSession,
}) => {
  const m = getMessages(lang);
  const isFa = lang === 'fa';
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
  const [running, setRunning] = useState(Boolean(saved?.running && initialSec > 0));
  const [endAt, setEndAt] = useState<number | null>(
    saved?.running && initialSec > 0 ? saved.endAt : null,
  );
  const [taskId, setTaskId] = useState(saved?.taskId ?? '');
  const [skillId, setSkillId] = useState(saved?.skillId ?? '');

  const focusSessions = useMemo(() => sessions.filter((s) => s.kind === 'focus'), [sessions]);
  const totalFocusMinutes = useMemo(() => focusSessions.reduce((s, x) => s + x.minutes, 0), [focusSessions]);
  const garden = gardenState(focusSessions.length);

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
      setSecondsLeft(nextSec);
      setRunning(autoStart);
      setEndAt(autoStart ? Date.now() + nextSec * 1000 : null);
    },
    [durationFor],
  );

  const finishCurrent = useCallback(() => {
    const mins = durationFor(mode);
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
        window.setTimeout(finishCurrent, 0);
      } else {
        setSecondsLeft(left);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [running, endAt, finishCurrent]);

  const totalSec = durationFor(mode) * 60;
  const ratio = Math.max(0, Math.min(1, (totalSec - secondsLeft) / totalSec));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const isBreak = mode !== 'focus';
  const openTasks = tasks.filter((t) => t.status === 'open');
  const activeColor = isBreak ? 'var(--ok)' : 'var(--accent)';

  const cx = 128;
  const cy = 128;
  const r = 104;
  const circ = 2 * Math.PI * r;
  const dash = ratio * circ;
  const headAngle = (-90 + ratio * 360) * (Math.PI / 180);
  const headX = cx + r * Math.cos(headAngle);
  const headY = cy + r * Math.sin(headAngle);

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>{m.focus.title}</h1>
          <p className="muted">{m.focus.subtitle}</p>
        </div>
        <span className="pill">
          {m.focus.round} {num(round, lang)} / {num(4, lang)}
        </span>
      </div>

      <div className="fc-studio">
        {/* Primary Timer Dial Panel */}
        <section className={`panel fc-timer-card ${isBreak ? 'is-break' : ''} ${running ? 'is-running' : ''}`}>
          <div className="fc-top-controls">
            <SlidingTabs<TimerMode>
              value={mode}
              onChange={(next) => switchMode(next, false)}
              options={[
                { value: 'focus', label: m.focus.modeFocus },
                { value: 'shortBreak', label: m.focus.modeShort },
                { value: 'longBreak', label: m.focus.modeLong },
              ]}
            />

            {mode === 'focus' && (
              <div className="fc-dur-wrap">
                <SlidingTabs
                  value={String(focusMin)}
                  onChange={(val) => {
                    const next = Number(val);
                    setRunning(false);
                    setFocusMin(next);
                    setSecondsLeft(next * 60);
                  }}
                  options={FOCUS_PRESETS.map((p) => ({
                    value: p,
                    label: `${num(p, lang)}${isFa ? '′' : 'm'}`,
                  }))}
                />
              </div>
            )}
          </div>

          <div className="fc-dial-wrap">
            <div className="fc-dial-halo" style={{ background: activeColor }} aria-hidden="true" />
            <svg viewBox="0 0 256 256" className="fc-dial-svg" aria-hidden="true">
              {/* Subtle radial clock tick marks */}
              {DIAL_TICKS.map((idx) => {
                const a = (idx / DIAL_TICKS.length) * 2 * Math.PI - Math.PI / 2;
                const major = idx % 6 === 0;
                const r1 = major ? 84 : 88;
                const r2 = 93;
                return (
                  <line
                    key={idx}
                    x1={cx + r1 * Math.cos(a)}
                    y1={cy + r1 * Math.sin(a)}
                    x2={cx + r2 * Math.cos(a)}
                    y2={cy + r2 * Math.sin(a)}
                    stroke={major ? 'var(--border-2)' : 'var(--border)'}
                    strokeWidth={major ? 2 : 1.25}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Base track */}
              <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--panel-2)" strokeWidth="10" />

              {/* Progress arc */}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={activeColor}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circ}`}
                transform={`rotate(-90 ${cx} ${cy})`}
                style={{ transition: 'stroke-dasharray 450ms linear, stroke 260ms ease' }}
              />

              {/* Live arc head indicator */}
              <circle
                cx={headX}
                cy={headY}
                r={running ? 6 : 4.5}
                fill={activeColor}
                stroke="var(--panel)"
                strokeWidth="2.5"
                style={{ transition: 'r 220ms ease, fill 260ms ease' }}
              />
            </svg>

            <div className="fc-dial-center">
              <span className="fc-mode-tag">
                {mode === 'focus'
                  ? m.focus.modeFocus
                  : mode === 'shortBreak'
                    ? m.focus.modeShort
                    : m.focus.modeLong}
              </span>
              <span className="fc-clock" dir="ltr">{num(`${mm}:${ss}`, lang)}</span>
              <div className="fc-rounds" aria-label={`${m.focus.round} ${round}/4`}>
                {[1, 2, 3, 4].map((rIdx) => (
                  <span
                    key={rIdx}
                    className={`fc-round-dot ${rIdx < round ? 'done' : ''} ${rIdx === round ? 'current' : ''}`}
                    style={rIdx <= round ? { background: activeColor, borderColor: activeColor } : undefined}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="fc-controls">
            <button
              type="button"
              className="fc-sec-btn"
              title={m.focus.reset}
              aria-label={m.focus.reset}
              onClick={() => {
                setRunning(false);
                setEndAt(null);
                setSecondsLeft(totalSec);
              }}
            >
              <IconRefresh size={17} />
            </button>

            <button
              type="button"
              className={`btn primary fc-play-btn ${isBreak ? 'break-btn' : ''}`}
              onClick={() => {
                if (running) {
                  setRunning(false);
                  setEndAt(null);
                } else {
                  setEndAt(Date.now() + secondsLeft * 1000);
                  setRunning(true);
                }
              }}
            >
              {running ? <IconPause size={19} /> : <IconPlay size={19} />}
              <span>{running ? m.focus.pause : secondsLeft < totalSec ? m.focus.resume : m.focus.start}</span>
            </button>

            <button
              type="button"
              className="fc-sec-btn"
              title={m.focus.completeNow}
              aria-label={m.focus.completeNow}
              onClick={finishCurrent}
            >
              <IconCheck size={17} />
            </button>
          </div>

          <div className="fc-links">
            <label className="field">
              <span>{m.focus.linkedTask}</span>
              <CustomSelect
                value={taskId}
                onChange={setTaskId}
                options={[
                  { value: '', label: m.focus.none },
                  ...openTasks.map((t) => ({ value: t.id, label: t.title })),
                ]}
              />
            </label>
            <label className="field">
              <span>{m.focus.linkedSkill}</span>
              <CustomSelect
                value={skillId}
                onChange={setSkillId}
                options={[
                  { value: '', label: m.focus.none },
                  ...skills.map((s) => ({ value: s.id, label: s.name, color: s.color })),
                ]}
              />
            </label>
          </div>
        </section>

        {/* Botanical Garden Companion Panel */}
        <aside className="panel fc-garden-card">
          <div className="fc-garden-head">
            <div>
              <div className="fc-garden-kicker">{m.focus.gardenStage}</div>
              <h3>{m.focus.stages[garden.stageName]}</h3>
            </div>
            <span className="pill">{num(garden.stage, lang)} / {num(7, lang)}</span>
          </div>

          <div className={`fc-garden-stage ${running && !isBreak ? 'is-running' : ''}`}>
            <Garden stage={garden.stage} running={running && !isBreak} />
          </div>

          <div className="fc-garden-progress">
            <div className="xp-meter thin">
              <div className="xp-fill" style={{ width: `${garden.percent}%`, background: activeColor }} />
            </div>
            <p className="muted fc-garden-hint">
              {garden.toNext > 0
                ? `${num(garden.toNext, lang)} ${m.focus.toNext}`
                : m.focus.maxStage}
            </p>
          </div>

          <div className="fc-garden-stats">
            <div className="fc-stat">
              <span>{m.focus.sessions}</span>
              <strong>{num(garden.sessions, lang)}</strong>
            </div>
            <div className="fc-stat">
              <span>{isFa ? 'دقیقه تمرکز' : 'Focus min'}</span>
              <strong>{num(totalFocusMinutes, lang)}</strong>
            </div>
            <div className="fc-stat">
              <span>{m.focus.round}</span>
              <strong dir="ltr">{num(round, lang)}/{num(4, lang)}</strong>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
