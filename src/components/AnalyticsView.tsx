import React, { useMemo } from 'react';
import type { CalendarType, DayLog, FocusSession, Folder, Lang, Skill, Task } from '../types';
import { addDays, formatMinutes, isoDate, num, streakFrom } from '../lib/domain';
import { formatShortDate } from '../lib/calendar';

interface AnalyticsViewProps {
  lang: Lang;
  calendar: CalendarType;
  tasks: Task[];
  folders: Folder[];
  skills: Skill[];
  sessions: FocusSession[];
  dayLogs: Record<string, DayLog>;
  onEditTask: (task: Task) => void;
  onMoveTaskToday: (id: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  lang,
  calendar,
  tasks,
  folders,
  skills,
  sessions,
  dayLogs,
  onEditTask,
  onMoveTaskToday,
}) => {
  const today = isoDate();

  const stats = useMemo(() => {
    const doneTasks = tasks.filter((t) => t.status === 'done');
    const openTasks = tasks.filter((t) => t.status === 'open');
    const focusSessions = sessions.filter((s) => s.kind === 'focus');
    const totalFocusMin = focusSessions.reduce((s, f) => s + f.minutes, 0);
    const doneEstimateMin = doneTasks.reduce((s, t) => s + (t.estimate || 0), 0);

    const doneDays = doneTasks
      .map((t) => t.completedOn)
      .filter((d): d is string => Boolean(d));
    const streak = streakFrom(doneDays, today);

    // Last 14 days battery trend
    const trend14 = Array.from({ length: 14 }, (_, i) => {
      const date = addDays(today, i - 13);
      const battery = dayLogs[date]?.battery ?? null;
      return { date, battery };
    });
    const loggedBatteries = trend14.map((d) => d.battery).filter((b): b is 1 | 2 | 3 | 4 | 5 => b != null);
    const avgBattery =
      loggedBatteries.length > 0
        ? (loggedBatteries.reduce((s, v) => s + v, 0) / loggedBatteries.length).toFixed(1)
        : '—';

    // Last 28 days completion heatmap
    const doneCountByDate = new Map<string, number>();
    for (const d of doneDays) doneCountByDate.set(d, (doneCountByDate.get(d) ?? 0) + 1);
    const heat28 = Array.from({ length: 28 }, (_, i) => {
      const date = addDays(today, i - 27);
      return { date, count: doneCountByDate.get(date) ?? 0 };
    });

    // Most postponed open tasks
    const postponed = [...openTasks]
      .filter((t) => t.postponedCount > 0)
      .sort((a, b) => b.postponedCount - a.postponedCount)
      .slice(0, 5);

    // Folder breakdown
    const folderRows = folders.map((f) => {
      const list = tasks.filter((t) => t.folderId === f.id);
      const done = list.filter((t) => t.status === 'done').length;
      const pct = list.length > 0 ? Math.round((done / list.length) * 100) : 0;
      return { id: f.id, name: f.name, color: f.color, total: list.length, done, pct };
    });

    // Skill focus minutes
    const skillRows = skills
      .map((sk) => {
        const min = focusSessions
          .filter((s) => s.skillId === sk.id)
          .reduce((sum, s) => sum + s.minutes, 0);
        return { id: sk.id, name: sk.name, color: sk.color, xp: sk.xp, minutes: min };
      })
      .sort((a, b) => b.minutes - a.minutes || b.xp - a.xp)
      .slice(0, 6);

    return {
      totalTasks: tasks.length,
      doneCount: doneTasks.length,
      completionRate: tasks.length > 0 ? Math.round((doneTasks.length / tasks.length) * 100) : 0,
      totalFocusMin,
      doneEstimateMin,
      streak,
      trend14,
      avgBattery,
      heat28,
      postponed,
      folderRows,
      skillRows,
    };
  }, [tasks, folders, skills, sessions, dayLogs, today]);

  // SVG line path for 14-day battery trend
  const linePts = useMemo(() => {
    const w = 360;
    const h = 110;
    const padX = 14;
    const padY = 14;
    const step = (w - padX * 2) / 13;
    const coords = stats.trend14.map((item, i) => {
      if (item.battery == null) return null;
      const x = padX + i * step;
      const y = padY + ((5 - item.battery) / 4) * (h - padY * 2);
      return { x, y, val: item.battery, date: item.date };
    });
    const valid = coords.filter((c): c is { x: number; y: number; val: 1 | 2 | 3 | 4 | 5; date: string } => c != null);
    const path = valid.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    return { w, h, path, valid };
  }, [stats.trend14]);

  const maxCompare = Math.max(60, stats.doneEstimateMin, stats.totalFocusMin);
  const maxHeat = Math.max(1, ...stats.heat28.map((d) => d.count));
  const maxSkillMin = Math.max(30, ...stats.skillRows.map((s) => s.minutes));

  return (
    <div className="view-stack">
      <div className="section-head">
        <div>
          <h1 className="page-title">{lang === 'fa' ? 'آمار و مرور عملکرد' : 'Analytics & review'}</h1>
          <p className="page-subtitle">
            {lang === 'fa'
              ? 'روند انرژی، نرخ تکمیل، تمرکز واقعی در برابر تخمین و کارهای پرمعوق.'
              : 'Track your energy trend, completion rate, focus vs estimates, and postponed items.'}
          </p>
        </div>
      </div>

      <div className="analytics-kpi-grid">
        <div className="surface-card kpi-card">
          <span>{lang === 'fa' ? 'نرخ تکمیل' : 'Completion rate'}</span>
          <strong>{num(stats.completionRate, lang)}%</strong>
          <small>
            {num(stats.doneCount, lang)} / {num(stats.totalTasks, lang)}
          </small>
        </div>
        <div className="surface-card kpi-card">
          <span>{lang === 'fa' ? 'کل تمرکز' : 'Total focus'}</span>
          <strong>{formatMinutes(stats.totalFocusMin, lang)}</strong>
          <small>{lang === 'fa' ? 'در جلسه‌های ثبت‌شده' : 'logged sessions'}</small>
        </div>
        <div className="surface-card kpi-card">
          <span>{lang === 'fa' ? 'میانگین باتری' : 'Avg battery'}</span>
          <strong>{stats.avgBattery === '—' ? '—' : num(stats.avgBattery, lang)}</strong>
          <small>{lang === 'fa' ? '۱۴ روز اخیر' : 'last 14 days'}</small>
        </div>
        <div className="surface-card kpi-card">
          <span>{lang === 'fa' ? 'زنجیره فعلی' : 'Current streak'}</span>
          <strong>
            {num(stats.streak, lang)} {lang === 'fa' ? 'روز' : 'd'}
          </strong>
          <small>{lang === 'fa' ? 'تکمیل پیوسته' : 'consecutive days'}</small>
        </div>
      </div>

      <div className="analytics-grid">
        <div className="surface-card analytics-panel">
          <h3>{lang === 'fa' ? 'روند باتری (۱۴ روز اخیر)' : 'Battery trend (14 days)'}</h3>
          {linePts.valid.length === 0 ? (
            <div className="empty-inline">
              {lang === 'fa' ? 'هنوز باتری روزانه‌ای ثبت نشده است.' : 'No daily battery logs yet.'}
            </div>
          ) : (
            <svg viewBox={`0 0 ${linePts.w} ${linePts.h}`} className="analytics-svg" role="img">
              {[1, 2, 3, 4, 5].map((lv) => {
                const y = 14 + ((5 - lv) / 4) * (linePts.h - 28);
                return (
                  <line
                    key={lv}
                    x1={14}
                    y1={y}
                    x2={linePts.w - 14}
                    y2={y}
                    className="chart-grid-line"
                  />
                );
              })}
              <path d={linePts.path} fill="none" className="chart-line" />
              {linePts.valid.map((p) => (
                <circle key={p.date} cx={p.x} cy={p.y} r={3.8} className="chart-dot">
                  <title>{`${formatShortDate(p.date, calendar, lang)}: ${p.val}/5`}</title>
                </circle>
              ))}
            </svg>
          )}
        </div>

        <div className="surface-card analytics-panel">
          <h3>{lang === 'fa' ? 'تمرکز واقعی در برابر زمان تخمینی' : 'Actual focus vs estimate'}</h3>
          <div className="compare-bars">
            <div className="compare-row">
              <div className="compare-meta">
                <span>{lang === 'fa' ? 'زمان تخمینی کارهای انجام‌شده' : 'Estimated (done tasks)'}</span>
                <strong>{formatMinutes(stats.doneEstimateMin, lang)}</strong>
              </div>
              <div className="compare-track">
                <div
                  className="compare-fill soft"
                  style={{ width: `${Math.round((stats.doneEstimateMin / maxCompare) * 100)}%` }}
                />
              </div>
            </div>
            <div className="compare-row">
              <div className="compare-meta">
                <span>{lang === 'fa' ? 'دقایق واقعی تمرکز' : 'Logged focus time'}</span>
                <strong>{formatMinutes(stats.totalFocusMin, lang)}</strong>
              </div>
              <div className="compare-track">
                <div
                  className="compare-fill accent"
                  style={{ width: `${Math.round((stats.totalFocusMin / maxCompare) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="surface-card analytics-panel">
          <h3>{lang === 'fa' ? 'نقشه گرمایی ۲۸ روز اخیر' : '28-day completion heatmap'}</h3>
          <div className="analytics-heat-grid">
            {stats.heat28.map((d) => {
              const lvl =
                d.count === 0 ? 0 : d.count >= maxHeat ? 4 : d.count >= Math.ceil(maxHeat * 0.66) ? 3 : d.count >= Math.ceil(maxHeat * 0.33) ? 2 : 1;
              return (
                <div
                  key={d.date}
                  className={`heat-tile heat-l${lvl}`}
                  title={`${formatShortDate(d.date, calendar, lang)}: ${d.count}`}
                />
              );
            })}
          </div>
        </div>

        <div className="surface-card analytics-panel">
          <h3>{lang === 'fa' ? 'کارهای پرمعوق' : 'Most postponed tasks'}</h3>
          {stats.postponed.length === 0 ? (
            <div className="empty-inline">
              {lang === 'fa' ? 'فعلاً کار پرمعوقی نداری.' : 'No postponed open tasks.'}
            </div>
          ) : (
            <div className="postponed-list">
              {stats.postponed.map((t) => (
                <div key={t.id} className="postponed-row">
                  <div className="postponed-info" onClick={() => onEditTask(t)}>
                    <span className="postponed-title">{t.title}</span>
                    <small>
                      {num(t.postponedCount, lang)} {lang === 'fa' ? 'بار عقب‌افتاده' : 'times postponed'}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onMoveTaskToday(t.id)}
                  >
                    {lang === 'fa' ? 'بیاور امروز' : 'Today'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card analytics-panel">
          <h3>{lang === 'fa' ? 'پیشرفت پوشه‌ها' : 'Folder progress'}</h3>
          {stats.folderRows.length === 0 ? (
            <div className="empty-inline">{lang === 'fa' ? 'پوشه‌ای ساخته نشده است.' : 'No folders yet.'}</div>
          ) : (
            <div className="compare-bars">
              {stats.folderRows.map((f) => (
                <div key={f.id} className="compare-row">
                  <div className="compare-meta">
                    <span className="row-dot-label">
                      <span className="dot" style={{ background: f.color }} />
                      {f.name}
                    </span>
                    <strong>
                      {num(f.done, lang)}/{num(f.total, lang)} ({num(f.pct, lang)}%)
                    </strong>
                  </div>
                  <div className="compare-track">
                    <div
                      className="compare-fill"
                      style={{ width: `${f.pct}%`, background: f.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card analytics-panel">
          <h3>{lang === 'fa' ? 'زمان تمرکز بر اساس مهارت' : 'Focus time by skill'}</h3>
          {stats.skillRows.length === 0 ? (
            <div className="empty-inline">{lang === 'fa' ? 'مهارتی ثبت نشده است.' : 'No skills yet.'}</div>
          ) : (
            <div className="compare-bars">
              {stats.skillRows.map((sk) => (
                <div key={sk.id} className="compare-row">
                  <div className="compare-meta">
                    <span className="row-dot-label">
                      <span className="dot" style={{ background: sk.color }} />
                      {sk.name}
                    </span>
                    <strong>{formatMinutes(sk.minutes, lang)}</strong>
                  </div>
                  <div className="compare-track">
                    <div
                      className="compare-fill"
                      style={{
                        width: `${Math.round((sk.minutes / maxSkillMin) * 100)}%`,
                        background: sk.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
