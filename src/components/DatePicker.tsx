import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarType, Lang } from '../types';
import {
  calDateToIso,
  daysInMonth,
  firstWeekdayOffset,
  formatDateLabel,
  formatMonthTitle,
  isoToCalDate,
  weekdayHeaders,
} from '../lib/calendar';
import { addDays, isoDate, num } from '../lib/domain';
import { IconCalendar, IconChevronLeft, IconChevronRight, IconClose } from './Icons';

interface DatePickerProps {
  value: string;
  onChange: (iso: string) => void;
  calendar: CalendarType;
  lang: Lang;
  placeholder?: string;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  calendar,
  lang,
  placeholder,
}) => {
  const isFa = lang === 'fa';
  const todayIso = useMemo(() => isoDate(), []);
  const anchorIso = value || todayIso;

  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const c = isoToCalDate(anchorIso, calendar);
    return { year: c.year, month: c.month };
  });

  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const c = isoToCalDate(value || todayIso, calendar);
    setCursor({ year: c.year, month: c.month });
  }, [open, value, todayIso, calendar]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      let m = prev.month + delta;
      let y = prev.year;
      while (m < 1) {
        m += 12;
        y -= 1;
      }
      while (m > 12) {
        m -= 12;
        y += 1;
      }
      return { year: y, month: m };
    });
  };

  const days = useMemo(() => {
    const count = daysInMonth(cursor.year, cursor.month, calendar);
    const offset = firstWeekdayOffset(cursor.year, cursor.month, calendar);

    let prevY = cursor.year;
    let prevM = cursor.month - 1;
    if (prevM < 1) {
      prevM = 12;
      prevY -= 1;
    }
    const prevDays = daysInMonth(prevY, prevM, calendar);

    let nextY = cursor.year;
    let nextM = cursor.month + 1;
    if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }

    const cells: { iso: string; day: number; outside: boolean }[] = [];

    for (let i = offset - 1; i >= 0; i--) {
      const d = prevDays - i;
      cells.push({ iso: calDateToIso(prevY, prevM, d, calendar), day: d, outside: true });
    }
    for (let d = 1; d <= count; d++) {
      cells.push({ iso: calDateToIso(cursor.year, cursor.month, d, calendar), day: d, outside: false });
    }
    const remainder = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
    for (let d = 1; d <= remainder; d++) {
      cells.push({ iso: calDateToIso(nextY, nextM, d, calendar), day: d, outside: true });
    }
    return cells;
  }, [cursor, calendar]);

  const headers = useMemo(() => weekdayHeaders(calendar, lang), [calendar, lang]);
  const title = formatMonthTitle(cursor.year, cursor.month, calendar, lang);

  const PrevIcon = isFa ? IconChevronRight : IconChevronLeft;
  const NextIcon = isFa ? IconChevronLeft : IconChevronRight;

  const pick = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  return (
    <div className="dp-root">
      <button
        type="button"
        className={`input dp-trigger ${open ? 'open' : ''}`}
        onClick={() => setOpen(true)}
      >
        <span className={`dp-trigger-text ${value ? '' : 'muted'}`}>
          {value ? formatDateLabel(value, calendar, lang) : (placeholder ?? (isFa ? 'انتخاب تاریخ' : 'Select date'))}
        </span>
        <IconCalendar size={15} className="dp-trigger-icon" />
      </button>

      {open && (
        <div
          className="dp-backdrop"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <div
            ref={popRef}
            className="dp-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dp-head">
              <div className="dp-month-nav">
                <button
                  type="button"
                  className="icon-btn sm-icon"
                  onClick={() => shiftMonth(-1)}
                  aria-label={isFa ? 'ماه قبل' : 'Previous month'}
                >
                  <PrevIcon size={15} />
                </button>
                <strong className="dp-title">{title}</strong>
                <button
                  type="button"
                  className="icon-btn sm-icon"
                  onClick={() => shiftMonth(1)}
                  aria-label={isFa ? 'ماه بعد' : 'Next month'}
                >
                  <NextIcon size={15} />
                </button>
              </div>
              <button
                type="button"
                className="icon-btn sm-icon"
                onClick={() => setOpen(false)}
                aria-label={isFa ? 'بستن' : 'Close'}
              >
                <IconClose size={14} />
              </button>
            </div>

            <div className="dp-weekdays">
              {headers.map((h) => (
                <span key={h}>{h}</span>
              ))}
            </div>

            <div className="dp-grid">
              {days.map((cell) => {
                const isSelected = value === cell.iso;
                const isToday = todayIso === cell.iso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    className={`dp-cell ${cell.outside ? 'outside' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                    onClick={() => pick(cell.iso)}
                  >
                    {num(cell.day, lang)}
                  </button>
                );
              })}
            </div>

            <div className="dp-footer">
              <button type="button" className="btn sm" onClick={() => pick('')}>
                {isFa ? 'پاک کردن' : 'Clear'}
              </button>
              <div className="dp-quick">
                <button type="button" className="btn sm" onClick={() => pick(addDays(todayIso, 1))}>
                  {isFa ? 'فردا' : 'Tomorrow'}
                </button>
                <button type="button" className="btn primary sm" onClick={() => pick(todayIso)}>
                  {isFa ? 'امروز' : 'Today'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
