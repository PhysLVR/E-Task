import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Lang, Task, ThemePresetId, ViewId } from '../types';
import { IconSearch } from './Icons';

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  shortcut?: string;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  lang: Lang;
  tasks: Task[];
  onClose: () => void;
  onNavigate: (v: ViewId) => void;
  onOpenSettings: () => void;
  onNewTask: () => void;
  onEditTask: (t: Task) => void;
  onToggleMode: () => void;
  onToggleCalendar: () => void;
  onToggleLang: () => void;
  onSetPreset: (p: ThemePresetId) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  lang,
  tasks,
  onClose,
  onNavigate,
  onOpenSettings,
  onNewTask,
  onEditTask,
  onToggleMode,
  onToggleCalendar,
  onToggleLang,
  onSetPreset,
}) => {
  const isFa = lang === 'fa';
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const gNav = isFa ? 'ناوبری' : 'Navigation';
    const gAct = isFa ? 'عملیات سریع' : 'Quick actions';
    const gTheme = isFa ? 'ظاهر و تم' : 'Appearance';
    const gTask = isFa ? 'کارها' : 'Tasks';

    const list: CommandItem[] = [
      { id: 'act-new', group: gAct, label: isFa ? 'ایجاد کار تازه' : 'New task', shortcut: 'N', onRun: onNewTask },
      { id: 'act-mode', group: gAct, label: isFa ? 'تغییر حالت روشن / تاریک' : 'Toggle light / dark mode', onRun: onToggleMode },
      { id: 'act-cal', group: gAct, label: isFa ? 'تغییر تقویم (شمسی / میلادی)' : 'Switch calendar (Jalali / Gregorian)', onRun: onToggleCalendar },
      { id: 'act-lang', group: gAct, label: isFa ? 'تغییر زبان (فارسی / English)' : 'Switch language (FA / EN)', onRun: onToggleLang },

      { id: 'nav-today', group: gNav, label: isFa ? 'رفتن به امروز' : 'Go to Today', onRun: () => onNavigate('today') },
      { id: 'nav-tasks', group: gNav, label: isFa ? 'رفتن به کارها و پوشه‌ها' : 'Go to Tasks & Folders', onRun: () => onNavigate('tasks') },
      { id: 'nav-week', group: gNav, label: isFa ? 'رفتن به برنامه هفتگی' : 'Go to Weekly Planner', onRun: () => onNavigate('week') },
      { id: 'nav-graph', group: gNav, label: isFa ? 'رفتن به نمای گراف' : 'Go to Dependency Graph', onRun: () => onNavigate('graph') },
      { id: 'nav-month', group: gNav, label: isFa ? 'رفتن به تقویم ماهانه' : 'Go to Calendar', onRun: () => onNavigate('month') },
      { id: 'nav-skills', group: gNav, label: isFa ? 'رفتن به درخت مهارت' : 'Go to Skills Tree', onRun: () => onNavigate('skills') },
      { id: 'nav-focus', group: gNav, label: isFa ? 'رفتن به استودیوی تمرکز' : 'Go to Focus Studio', onRun: () => onNavigate('focus') },
      { id: 'nav-analytics', group: gNav, label: isFa ? 'رفتن به آمار و مرور' : 'Go to Analytics', onRun: () => onNavigate('analytics') },
      { id: 'nav-set', group: gNav, label: isFa ? 'باز کردن تنظیمات' : 'Open Settings', shortcut: ',', onRun: onOpenSettings },

      { id: 'thm-paper', group: gTheme, label: isFa ? 'تم: کاغذی (Paper)' : 'Theme: Paper', onRun: () => onSetPreset('paper') },
      { id: 'thm-neu', group: gTheme, label: isFa ? 'تم: نئومورف (Neumorph)' : 'Theme: Neumorph', onRun: () => onSetPreset('neumorph') },
      { id: 'thm-glass', group: gTheme, label: isFa ? 'تم: شیشه‌ای (Glass)' : 'Theme: Glass', onRun: () => onSetPreset('glass') },
      { id: 'thm-min', group: gTheme, label: isFa ? 'تم: مینیمال (Minimal)' : 'Theme: Minimal', onRun: () => onSetPreset('minimal') },
    ];

    for (const t of tasks.slice(0, 25)) {
      list.push({
        id: `task-${t.id}`,
        group: gTask,
        label: t.title,
        hint: `E${t.energy} · ${t.estimate}m`,
        onRun: () => onEditTask(t),
      });
    }
    return list;
  }, [isFa, tasks, onNewTask, onToggleMode, onToggleCalendar, onToggleLang, onNavigate, onOpenSettings, onSetPreset, onEditTask]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 14);
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    ).slice(0, 16);
  }, [commands, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      onClose();
      filtered[activeIdx].onRun();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div className="modal-backdrop cmd-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="cmd-palette" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <div className="cmd-input-row">
          <IconSearch size={16} />
          <input
            ref={inputRef}
            className="cmd-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isFa ? 'جست‌وجوی فرمان، تم یا کار...' : 'Search commands, themes, or tasks...'}
          />
          <kbd className="ctx-kbd">Esc</kbd>
        </div>

        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div className="cmd-empty muted">{isFa ? 'موردی پیدا نشد.' : 'No matching commands.'}</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`cmd-item ${idx === activeIdx ? 'active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  onClose();
                  item.onRun();
                }}
              >
                <div className="cmd-item-main">
                  <span className="cmd-group">{item.group}</span>
                  <strong>{item.label}</strong>
                </div>
                {item.shortcut ? (
                  <kbd className="ctx-kbd">{item.shortcut}</kbd>
                ) : (
                  item.hint && <span className="muted mono" style={{ fontSize: 11 }}>{item.hint}</span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
