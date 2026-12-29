import React, { useMemo, useState } from 'react';
import type { CalendarType, Folder, Lang, Task } from '../types';
import { addDays, capacityFor, formatMinutes, isoDate, num } from '../lib/domain';
import { formatShortDate } from '../lib/calendar';
import { IconCheck, IconChevronLeft, IconChevronRight, IconPlus } from './Icons';

interface WeekViewProps {
  lang: Lang;
  calendar: CalendarType;
  tasks: Task[];
  folders: Folder[];
  battery: 1 | 2 | 3 | 4 | 5;
  onToggleTask: (id: string) => void;
  onEditTask: (task: Task) => void;
  onMoveTaskToDate: (id: string, date: string) => void;
  onQuickAddForDate: (title: string, date: string) => void;
}

const WEEKDAY_NAMES_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
const WEEKDAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function startOfWeek(dateStr: string, lang: Lang): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, (m || 1) - 1, d || 1).getDay(); // 0=Sun..6=Sat
  // Persian week starts Saturday (6); English week starts Monday (1)
  const startDow = lang === 'fa' ? 6 : 1;
  const diff = (dow - startDow + 7) % 7;
  return addDays(dateStr, -diff);
}

export const WeekView: React.FC<WeekViewProps> = ({
  lang,
  calendar,
  tasks,
  folders,
  battery,
  onToggleTask,
  onEditTask,
  onMoveTaskToDate,
  onQuickAddForDate,
}) => {
  const today = isoDate();
  const [weekOffset, setWeekOffset] = useState(0);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [addingDate, setAddingDate] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const capacity = capacityFor(battery);

  const days = useMemo(() => {
    const start = addDays(startOfWeek(today, lang), weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      const [y, m, d] = date.split('-').map(Number);
      const dow = new Date(y, (m || 1) - 1, d || 1).getDay();
      const dayTasks = tasks
        .filter((t) => t.dueDate === date)
        .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.order - b.order);
      const openEnergy = dayTasks
        .filter((t) => t.status === 'open')
        .reduce((sum, t) => sum + t.energy, 0);
      const totalMinutes = dayTasks
        .filter((t) => t.status === 'open')
        .reduce((sum, t) => sum + (t.estimate || 0), 0);
      return {
        date,
        dow,
        label: lang === 'fa' ? WEEKDAY_NAMES_FA[dow] : WEEKDAY_NAMES_EN[dow],
        isToday: date === today,
        tasks: dayTasks,
        openEnergy,
        totalMinutes,
      };
    });
  }, [today, lang, weekOffset, tasks]);

  const weekRangeLabel = useMemo(() => {
    if (days.length === 0) return '';
    return `${formatShortDate(days[0].date, calendar, lang)} — ${formatShortDate(days[6].date, calendar, lang)}`;
  }, [days, calendar, lang]);

  const submitQuick = (date: string) => {
    const clean = draftTitle.trim();
    if (clean) onQuickAddForDate(clean, date);
    setDraftTitle('');
    setAddingDate(null);
  };

  return (
    <div className="page-stack week-page">
      <div className="page-head">
        <div>
          <h1>{lang === 'fa' ? 'برنامه هفتگی' : 'Weekly planner'}</h1>
          <p className="muted">
            {lang === 'fa'
              ? 'کارها را بین روزهای هفته بکش و رها کن تا بار انرژی متعادل بماند.'
              : 'Drag tasks across days to keep your daily energy load balanced.'}
          </p>
        </div>
        <div className="week-nav-wrap">
          <span className="week-range-pill">{weekRangeLabel}</span>
          <div className="week-nav">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setWeekOffset((v) => v - 1)}
              aria-label={lang === 'fa' ? 'هفته قبل' : 'Previous week'}
            >
              {lang === 'fa' ? <IconChevronRight size={15} /> : <IconChevronLeft size={15} />}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setWeekOffset(0)}>
              {lang === 'fa' ? 'این هفته' : 'This week'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setWeekOffset((v) => v + 1)}
              aria-label={lang === 'fa' ? 'هفته بعد' : 'Next week'}
            >
              {lang === 'fa' ? <IconChevronLeft size={15} /> : <IconChevronRight size={15} />}
            </button>
          </div>
        </div>
      </div>

      <div className="week-grid">
        {days.map((day) => {
          const loadPct = Math.min(100, Math.round((day.openEnergy / Math.max(1, capacity)) * 100));
          const overloaded = day.openEnergy > capacity;
          return (
            <div
              key={day.date}
              className={`surface-card week-col ${day.isToday ? 'is-today' : ''} ${
                dragOverDate === day.date ? 'is-drag-over' : ''
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverDate(day.date);
              }}
              onDragLeave={() => {
                if (dragOverDate === day.date) setDragOverDate(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/task-id') || dragTaskId;
                if (id) onMoveTaskToDate(id, day.date);
                setDragTaskId(null);
                setDragOverDate(null);
              }}
            >
              <div className="week-col-head">
                <div>
                  <div className="week-day-name">{day.label}</div>
                  <div className="week-day-date">{formatShortDate(day.date, calendar, lang)}</div>
                </div>
                <span className={`week-load-badge ${overloaded ? 'over' : ''}`}>
                  {num(day.openEnergy, lang)}/{num(capacity, lang)}
                </span>
              </div>

              <div className="week-load-bar" aria-hidden="true">
                <div
                  className={`week-load-fill ${overloaded ? 'over' : ''}`}
                  style={{ width: `${loadPct}%` }}
                />
              </div>

              <div className="week-col-tasks">
                {day.tasks.map((task) => {
                  const folder = task.folderId ? folderMap.get(task.folderId) : null;
                  const subDone = (task.subtasks ?? []).filter((s) => s.done).length;
                  const subTotal = (task.subtasks ?? []).length;
                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDragTaskId(task.id);
                        e.dataTransfer.setData('text/task-id', task.id);
                      }}
                      onDragEnd={() => {
                        setDragTaskId(null);
                        setDragOverDate(null);
                      }}
                      className={`week-task-card ${task.status === 'done' ? 'done' : ''}`}
                      onClick={() => onEditTask(task)}
                    >
                      <button
                        type="button"
                        className={`week-check ${task.status === 'done' ? 'checked' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTask(task.id);
                        }}
                        aria-label={task.title}
                      >
                        {task.status === 'done' && <IconCheck size={11} />}
                      </button>
                      <div className="week-task-body">
                        <div className="week-task-title">{task.title}</div>
                        <div className="week-task-meta">
                          <span>E{num(task.energy, lang)}</span>
                          <span>{num(task.estimate, lang)}m</span>
                          {subTotal > 0 && (
                            <span>
                              {num(subDone, lang)}/{num(subTotal, lang)}
                            </span>
                          )}
                          {folder && (
                            <span
                              className="week-folder-dot"
                              style={{ background: folder.color }}
                              title={folder.name}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {day.tasks.length === 0 && (
                  <div className="week-empty-hint">{lang === 'fa' ? 'آزاد' : 'Clear'}</div>
                )}
              </div>

              <div className="week-col-foot">
                {addingDate === day.date ? (
                  <input
                    type="text"
                    className="input input-sm"
                    autoFocus
                    placeholder={lang === 'fa' ? 'عنوان کار...' : 'Task title...'}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitQuick(day.date);
                      if (e.key === 'Escape') {
                        setAddingDate(null);
                        setDraftTitle('');
                      }
                    }}
                    onBlur={() => submitQuick(day.date)}
                  />
                ) : (
                  <>
                    {day.totalMinutes > 0 && (
                      <div className="week-foot-min">{formatMinutes(day.totalMinutes, lang)}</div>
                    )}
                    <button
                      type="button"
                      className="week-add-btn"
                      onClick={() => {
                        setAddingDate(day.date);
                        setDraftTitle('');
                      }}
                    >
                      <IconPlus size={13} />
                      <span>{lang === 'fa' ? 'افزودن' : 'Add'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
