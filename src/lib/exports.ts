import type { AppState, Lang } from '../types';
import { formatDateLabel, formatShortDate } from './calendar';
import { isoDate } from './domain';

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildCsvExport(state: AppState): string {
  const folderMap = new Map(state.folders.map((f) => [f.id, f.name]));
  const skillMap = new Map(state.skills.map((s) => [s.id, s.name]));
  const header = [
    'id',
    'title',
    'status',
    'energy',
    'priority',
    'estimate_min',
    'due_date',
    'start_hour',
    'repeat',
    'folder',
    'skill',
    'tags',
    'subtasks_done',
    'subtasks_total',
    'postponed_count',
    'completed_on',
    'notes',
  ];

  const rows = state.tasks.map((t) => {
    const subtasks = t.subtasks ?? [];
    const doneCount = subtasks.filter((st) => st.done).length;
    return [
      t.id,
      t.title,
      t.status,
      t.energy,
      t.priority,
      t.estimate,
      t.dueDate ?? '',
      t.startHour ?? '',
      t.repeat,
      t.folderId ? folderMap.get(t.folderId) ?? '' : '',
      t.skillId ? skillMap.get(t.skillId) ?? '' : '',
      (t.tags ?? []).join(' '),
      doneCount,
      subtasks.length,
      t.postponedCount,
      t.completedOn ?? '',
      t.notes ?? '',
    ]
      .map(csvEscape)
      .join(',');
  });

  // Prefix UTF-8 BOM so Excel opens Persian text cleanly
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

export function buildMarkdownExport(state: AppState, lang: Lang): string {
  const cal = state.settings.calendar;
  const today = isoDate();
  const folderMap = new Map(state.folders.map((f) => [f.id, f.name]));
  const lines: string[] = [];

  lines.push(`# ${lang === 'fa' ? 'گزارش کارهای ای‌تسک' : 'E-Task Export'}`);
  lines.push('');
  lines.push(`- ${lang === 'fa' ? 'تاریخ' : 'Date'}: ${formatDateLabel(today, cal, lang)}`);
  lines.push(`- ${lang === 'fa' ? 'کل کارها' : 'Total tasks'}: ${state.tasks.length}`);
  lines.push(
    `- ${lang === 'fa' ? 'انجام‌شده' : 'Completed'}: ${state.tasks.filter((t) => t.status === 'done').length}`,
  );
  lines.push(`- ${lang === 'fa' ? 'جلسه‌های تمرکز' : 'Focus sessions'}: ${state.sessions.filter((s) => s.kind === 'focus').length}`);
  lines.push('');

  const groups = new Map<string, typeof state.tasks>();
  for (const t of state.tasks) {
    const key = t.folderId ? folderMap.get(t.folderId) ?? (lang === 'fa' ? 'بدون پوشه' : 'Unfiled') : lang === 'fa' ? 'بدون پوشه' : 'Unfiled';
    const arr = groups.get(key) ?? [];
    arr.push(t);
    groups.set(key, arr);
  }

  for (const [folderName, list] of groups.entries()) {
    lines.push(`## ${folderName}`);
    lines.push('');
    for (const t of list) {
      const check = t.status === 'done' ? 'x' : ' ';
      const due = t.dueDate ? ` (${formatShortDate(t.dueDate, cal, lang)})` : '';
      const tags = (t.tags ?? []).map((tag) => `#${tag}`).join(' ');
      lines.push(`- [${check}] ${t.title} — E${t.energy}, ${t.estimate}m${due}${tags ? ` ${tags}` : ''}`);
      if (t.subtasks && t.subtasks.length > 0) {
        for (const st of t.subtasks) {
          lines.push(`  - [${st.done ? 'x' : ' '}] ${st.title}`);
        }
      }
      if (t.notes) {
        lines.push(`  > ${t.notes.replace(/\n/g, ' ')}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
