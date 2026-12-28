import type { CalendarType, Lang } from '../types';
import { num } from './domain';

/**
 * Exact Jalali (Solar Hijri) <-> Gregorian conversion using arithmetic Julian Day numbers.
 * Accurately computes leap years and exact month lengths (28/29/30/31) for both calendars.
 */

const JALALI_MONTHS_FA = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
];
const JALALI_MONTHS_EN = [
  'Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar',
  'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand',
];
const GREG_MONTHS_FA = [
  'ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن',
  'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر',
];
const GREG_MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - Math.trunc(a / b) * b;
}

const JALALI_BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];

function jalCal(jy: number) {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jump = 0;

  for (let i = 1; i < bl; i += 1) {
    const jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm: number;
  let jd: number;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function isJalaliLeap(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function isGregorianLeap(gy: number): boolean {
  return (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
}

/** Exact number of days in a month (1-indexed: month 1..12) for both calendars. */
export function daysInMonth(year: number, month: number, calendar: CalendarType): number {
  if (calendar === 'jalali') {
    if (month <= 6) return 31;
    if (month <= 11) return 30;
    return isJalaliLeap(year) ? 30 : 29;
  }
  if (month === 2) return isGregorianLeap(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

export function isoToCalDate(iso: string, calendar: CalendarType): { year: number; month: number; day: number } {
  const [gy, gm, gd] = iso.split('-').map(Number);
  if (calendar === 'jalali') {
    const j = d2j(g2d(gy, gm || 1, gd || 1));
    return { year: j.jy, month: j.jm, day: j.jd };
  }
  return { year: gy, month: gm || 1, day: gd || 1 };
}

export function calDateToIso(year: number, month: number, day: number, calendar: CalendarType): string {
  const g = calendar === 'jalali' ? d2g(j2d(year, month, day)) : { gy: year, gm: month, gd: day };
  return `${g.gy}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
}

export function monthName(month: number, calendar: CalendarType, lang: Lang): string {
  const idx = Math.max(0, Math.min(11, month - 1));
  if (calendar === 'jalali') return lang === 'fa' ? JALALI_MONTHS_FA[idx] : JALALI_MONTHS_EN[idx];
  return lang === 'fa' ? GREG_MONTHS_FA[idx] : GREG_MONTHS_EN[idx];
}

export function formatMonthTitle(year: number, month: number, calendar: CalendarType, lang: Lang): string {
  return `${monthName(month, calendar, lang)} ${num(year, lang)}`;
}

export function formatDateLabel(iso: string, calendar: CalendarType, lang: Lang): string {
  const d = isoToCalDate(iso, calendar);
  return `${num(d.day, lang)} ${monthName(d.month, calendar, lang)} ${num(d.year, lang)}`;
}

export function formatShortDate(iso: string, calendar: CalendarType, lang: Lang): string {
  const d = isoToCalDate(iso, calendar);
  return `${num(d.day, lang)} ${monthName(d.month, calendar, lang)}`;
}

export function weekdayHeaders(calendar: CalendarType, lang: Lang): string[] {
  if (calendar === 'jalali') {
    return lang === 'fa' ? ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] : ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  }
  return lang === 'fa' ? ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
}

export function firstWeekdayOffset(year: number, month: number, calendar: CalendarType): number {
  const firstIso = calDateToIso(year, month, 1, calendar);
  const [gy, gm, gd] = firstIso.split('-').map(Number);
  const dow = new Date(gy, gm - 1, gd).getDay(); // 0 = Sun, 6 = Sat
  if (calendar === 'jalali') {
    // Saturday = 0
    return (dow + 1) % 7;
  }
  return dow;
}
