import React, { useMemo, useState } from 'react';
import type { CalendarType, DayLog, FocusSession, Lang, Task } from '../types';
import { getMessages } from '../lib/i18n';
import { isoDate, num, streakFrom } from '../lib/domain';
import {
  calDateToIso,
  daysInMonth,
  firstWeekdayOffset,
  formatDateLabel,
  formatMonthTitle,
  isoToCalDate,
  weekdayHeaders,
} from '../lib/calendar';
import { SlidingTabs } from './SlidingTabs';
import { IconCheck, IconChevronLeft, IconChevronRight } from './Icons';

interface MonthViewProps {
  lang: Lang;
  calendar: CalendarType;
  tasks: Task[];
  sessions: FocusSession[];
  dayLogs: Record<string, DayLog>;
  onChangeCalendar: (cal: CalendarType) => void;
}

export const MonthView: React.FC<MonthViewProps> = ({
  lang,
  calendar,
  tasks,
  sessions,
  dayLogs,
  onChangeCalendar,
}) => {
  const m = getMessages(lang);
  const todayIso = isoDate();
  const todayCal = useMemo(() => isoToCalDate(todayIso, calendar), [todayIso, calendar]);

  // Offset in months from current month so switching calendar system stays anchored accurately!
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState(todayIso);

  const viewYM = useMemo(() => {
    let y = todayCal.year;
    let mo = todayCal.month + monthOffset;
    while (mo > 12) {
      mo -= 12;
      y += 1;
    }
    while (mo < 1) {
      mo += 12;
      y -= 1;
    }
    return { year: y, month: mo };
  }, [todayCal, monthOffset]);

  const monthData = useMemo(() => {
    const totalDays = daysInMonth(viewYM.year, viewYM.month, calendar);
    const leadEmpty = firstWeekdayOffset(viewYM.year, viewYM.month, calendar);

    const cells: ({ date: string; day: number; done: number; focusMin: number; battery?: number } | null)[] = [];
    for (let i = 0; i < leadEmpty; i++) cells.push(null);

    let totalDone = 0;
    let totalFocus = 0;
    const batteries: number[] = [];

    for (let d = 1; d <= totalDays; d++) {
      const dateStr = calDateToIso(viewYM.year, viewYM.month, d, calendar);
      const done = tasks.filter((t) => t.status === 'done' && t.completedOn === dateStr).length;
      const focusMin = sessions
        .filter((s) => s.kind === 'focus' && s.date === dateStr)
        .reduce((acc, s) => acc + s.minutes, 0);
      const battery = dayLogs[dateStr]?.battery;
      totalDone += done;
      totalFocus += focusMin;
      if (battery) batteries.push(battery);
      cells.push({ date: dateStr, day: d, done, focusMin, battery });
    }

    const avgBattery = batteries.length
      ? (batteries.reduce((a, b) => a + b, 0) / batteries.length).toFixed(1)
      : '—';

    const doneDays = Array.from(
      new Set(tasks.filter((t) => t.status === 'done' && t.completedOn).map((t) => t.completedOn as string)),
    );
    const streak = streakFrom(doneDays, todayIso);

    return {
      cells,
      totalDays,
      totalDone,
      totalFocus,
      avgBattery,
      streak,
      title: formatMonthTitle(viewYM.year, viewYM.month, calendar, lang),
      weekdays: weekdayHeaders(calendar, lang),
    };
  }, [viewYM, calendar, tasks, sessions, dayLogs, lang, todayIso]);

  const dayDone = tasks.filter((t) => t.status === 'done' && t.completedOn === selectedDay);
  const dayDue = tasks.filter((t) => t.status === 'open' && t.dueDate === selectedDay);
  const dayFocus = sessions
    .filter((s) => s.kind === 'focus' && s.date === selectedDay)
    .reduce((acc, s) => acc + s.minutes, 0);
  const dayBattery = dayLogs[selectedDay]?.battery;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>{m.month.title}</h1>
          <p className="muted">
            {m.month.subtitle} ({num(monthData.totalDays, lang)} {m.today.days})
          </p>
        </div>

        <div className="inline-actions">
          <SlidingTabs<CalendarType>
            value={calendar}
            onChange={(cal) => {
              onChangeCalendar(cal);
              setMonthOffset(0);
            }}
            options={[
              { value: 'jalali', label: m.month.jalali },
              { value: 'gregorian', label: m.month.gregorian },
            ]}
          />
          <div className="month-nav">
            <button type="button" className="icon-btn" onClick={() => setMonthOffset((v) => v - 1)} aria-label={m.month.prev}>
              {lang === 'fa' ? <IconChevronRight size={16} /> : <IconChevronLeft size={16} />}
            </button>
            <button
              type="button"
              className="month-label"
              onClick={() => {
                setMonthOffset(0);
                setSelectedDay(todayIso);
              }}
              title={m.month.today}
            >
              {monthData.title}
            </button>
            <button type="button" className="icon-btn" onClick={() => setMonthOffset((v) => v + 1)} aria-label={m.month.next}>
              {lang === 'fa' ? <IconChevronLeft size={16} /> : <IconChevronRight size={16} />}
            </button>
          </div>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">{m.month.completed}</span>
          <strong className="kpi-val">{num(monthData.totalDone, lang)}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{m.month.focusMin}</span>
          <strong className="kpi-val">{num(monthData.totalFocus, lang)}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{m.month.avgBattery}</span>
          <strong className="kpi-val">{num(monthData.avgBattery, lang)}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{m.month.streak}</span>
          <strong className="kpi-val">
            {num(monthData.streak, lang)} {m.today.days}
          </strong>
        </div>
      </div>

      <div className="month-layout">
        <div className="panel cal-panel">
          <div className="cal-weekdays">
            {monthData.weekdays.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>
          <div className="cal-grid">
            {monthData.cells.map((cell, i) => {
              if (!cell) return <div key={`e_${i}`} className="cal-cell empty" />;
              const heat = cell.done + (cell.focusMin >= 25 ? 1 : 0);
              const level = Math.min(4, heat);
              const isToday = cell.date === todayIso;
              const isSel = cell.date === selectedDay;
              return (
                <button
                  key={cell.date}
                  type="button"
                  className={`cal-cell heat-${level} ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}`}
                  onClick={() => setSelectedDay(cell.date)}
                >
                  <span className="cal-day">{num(cell.day, lang)}</span>
                  {cell.battery && (
                    <span className="cal-bat" title={`${m.battery.title}: ${cell.battery}`}>
                      {num(cell.battery, lang)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel day-detail">
          <div className="panel-head">
            <h3>{m.month.dayTasks}</h3>
            <span className="pill">{formatDateLabel(selectedDay, calendar, lang)}</span>
          </div>
          <div className="detail-meta">
            <span>
              {m.battery.title}: <strong>{dayBattery ? `${num(dayBattery, lang)}/5` : '—'}</strong>
            </span>
            <span>
              {m.month.focusMin}: <strong>{num(dayFocus, lang)}</strong>
            </span>
          </div>
          {dayDone.length === 0 && dayDue.length === 0 ? (
            <p className="muted small-empty">{m.month.noActivity}</p>
          ) : (
            <div className="detail-list">
              {dayDone.map((t) => (
                <div key={t.id} className="detail-item done">
                  <IconCheck size={14} />
                  <span>{t.title}</span>
                </div>
              ))}
              {dayDue.map((t) => (
                <div key={t.id} className="detail-item">
                  <span className="dot-open" />
                  <span>{t.title}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
