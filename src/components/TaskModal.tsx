import React, { useEffect, useState } from 'react';
import type { CalendarType, Folder, Lang, Priority, RepeatRule, Skill, Subtask, Task } from '../types';
import { getMessages } from '../lib/i18n';
import { isoDate, num, uid } from '../lib/domain';
import { SlidingTabs } from './SlidingTabs';
import { CustomSelect } from './CustomSelect';
import { DatePicker } from './DatePicker';
import { IconClose, IconPlus, IconTrash } from './Icons';

interface TaskModalProps {
  open: boolean;
  lang: Lang;
  calendar: CalendarType;
  task: Task | null;
  skills: Skill[];
  folders: Folder[];
  onClose: () => void;
  onSave: (data: Partial<Task> & { title: string }, editingId: string | null) => void;
}

const WEEKDAY_LABELS_FA = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'];
const WEEKDAY_LABELS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_ORDER_FA = [6, 0, 1, 2, 3, 4, 5];
const WEEKDAY_ORDER_EN = [0, 1, 2, 3, 4, 5, 6];

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  lang,
  calendar,
  task,
  skills,
  folders,
  onClose,
  onSave,
}) => {
  const m = getMessages(lang);
  const isFa = lang === 'fa';
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [energy, setEnergy] = useState<1 | 2 | 3 | 4 | 5>(2);
  const [priority, setPriority] = useState<Priority>(2);
  const [estimate, setEstimate] = useState(30);
  const [dueDate, setDueDate] = useState(isoDate());
  const [startHour, setStartHour] = useState('');
  const [repeat, setRepeat] = useState<RepeatRule>('none');
  const [repeatDays, setRepeatDays] = useState<number[]>([6, 1, 3]);
  const [repeatIntervalDays, setRepeatIntervalDays] = useState(2);
  const [skillId, setSkillId] = useState('');
  const [folderId, setFolderId] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setNotes(task.notes ?? '');
      setEnergy(task.energy);
      setPriority(task.priority);
      setEstimate(task.estimate);
      setDueDate(task.dueDate ?? '');
      setStartHour(task.startHour != null ? String(task.startHour) : '');
      setRepeat(task.repeat);
      setRepeatDays(task.repeatDays && task.repeatDays.length > 0 ? task.repeatDays : [6, 1, 3]);
      setRepeatIntervalDays(task.repeatIntervalDays ?? 2);
      setSkillId(task.skillId ?? '');
      setFolderId(task.folderId ?? '');
      setSubtasks(task.subtasks ?? []);
      setTags(task.tags ?? []);
    } else {
      setTitle('');
      setNotes('');
      setEnergy(2);
      setPriority(2);
      setEstimate(30);
      setDueDate(isoDate());
      setStartHour('');
      setRepeat('none');
      setRepeatDays([6, 1, 3]);
      setRepeatIntervalDays(2);
      setSkillId('');
      setFolderId('');
      setSubtasks([]);
      setTags([]);
    }
    setNewSubtask('');
    setTagInput('');
  }, [open, task]);

  if (!open) return null;

  const addSubtask = () => {
    const clean = newSubtask.trim();
    if (!clean) return;
    setSubtasks((prev) => [...prev, { id: uid('st'), title: clean, done: false }]);
    setNewSubtask('');
  };

  const addTag = () => {
    const clean = tagInput.trim().replace(/^#+/, '');
    if (!clean) return;
    if (!tags.includes(clean)) setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const toggleRepeatDay = (day: number) => {
    setRepeatDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsedHour = startHour.trim() === '' ? null : Math.max(0, Math.min(23, Number(startHour)));
    onSave(
      {
        title: title.trim(),
        notes: notes.trim(),
        energy,
        priority,
        estimate: Math.max(5, Number(estimate) || 30),
        dueDate: dueDate || null,
        startHour: Number.isFinite(parsedHour as number) ? parsedHour : null,
        repeat,
        repeatDays: repeat === 'custom' || repeat === 'weekdays' ? repeatDays : undefined,
        repeatIntervalDays: repeat === 'custom' && repeatDays.length === 0 ? Math.max(2, repeatIntervalDays) : undefined,
        skillId: skillId || null,
        folderId: folderId || null,
        subtasks,
        tags,
      },
      task?.id ?? null,
    );
    onClose();
  };

  const dayOrder = isFa ? WEEKDAY_ORDER_FA : WEEKDAY_ORDER_EN;
  const dayLabels = isFa ? WEEKDAY_LABELS_FA : WEEKDAY_LABELS_EN;
  const doneSubs = subtasks.filter((s) => s.done).length;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <form onSubmit={submit} className="modal-card task-modal-shell" onClick={(e) => e.stopPropagation()}>
        <header className="tm-head">
          <div className="tm-head-info">
            <h2>{task ? m.tasks.editTask : m.tasks.newTask}</h2>
            <p className="muted">
              {isFa
                ? 'جزئیات اصلی و زیرکارها در یک سمت، زمان‌بندی و انرژی در سمت دیگر.'
                : 'Title and subtasks on one side, schedule and energy on the other.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={m.settings.close}>
            <IconClose size={16} />
          </button>
        </header>

        <div className="tm-columns">
          {/* Primary Column: Content & Subtasks */}
          <div className="tm-col tm-col-main">
            <label className="field">
              <span className="tm-label">{m.tasks.form.title}</span>
              <input
                type="text"
                className="input tm-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isFa ? 'عنوان کار...' : 'Task title...'}
                autoFocus
                required
              />
            </label>

            <label className="field">
              <span className="tm-label">{m.tasks.form.notes}</span>
              <textarea
                className="input tm-notes"
                rows={3}
                value={notes}
                placeholder={isFa ? 'توضیحات یا نکات کلیدی...' : 'Details or key notes...'}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>

            <div className="tm-section">
              <div className="tm-section-head">
                <span className="tm-label">{m.tasks.form.subtasks}</span>
                {subtasks.length > 0 && (
                  <span className="tm-count-badge mono">
                    {num(doneSubs, lang)}/{num(subtasks.length, lang)}
                  </span>
                )}
              </div>
              <div className="subtask-editor tm-subtask-list">
                {subtasks.map((st) => (
                  <div key={st.id} className="subtask-edit-row">
                    <input
                      type="checkbox"
                      checked={st.done}
                      onChange={() =>
                        setSubtasks((prev) =>
                          prev.map((item) => (item.id === st.id ? { ...item, done: !item.done } : item)),
                        )
                      }
                    />
                    <input
                      type="text"
                      className={`input input-sm ${st.done ? 'subtask-done-text' : ''}`}
                      value={st.title}
                      onChange={(e) =>
                        setSubtasks((prev) =>
                          prev.map((item) => (item.id === st.id ? { ...item, title: e.target.value } : item)),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn sm-icon"
                      onClick={() => setSubtasks((prev) => prev.filter((item) => item.id !== st.id))}
                      aria-label={m.tasks.delete}
                    >
                      <IconTrash size={13} />
                    </button>
                  </div>
                ))}
                <div className="subtask-add-row">
                  <input
                    type="text"
                    className="input input-sm"
                    placeholder={m.tasks.form.addSubtask}
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSubtask();
                      }
                    }}
                  />
                  <button type="button" className="btn sm" onClick={addSubtask} aria-label={m.tasks.form.addSubtask}>
                    <IconPlus size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Secondary Column: Energy, Timing, Organization, Tags */}
          <div className="tm-col tm-col-meta">
            <div className="field">
              <span className="tm-label">{m.tasks.form.energy}</span>
              <SlidingTabs
                fullWidth
                value={String(energy)}
                onChange={(v) => setEnergy(Number(v) as 1 | 2 | 3 | 4 | 5)}
                options={(['1', '2', '3', '4', '5'] as const).map((n) => ({
                  value: n,
                  label: num(n, lang),
                }))}
              />
            </div>

            <div className="tm-pair">
              <label className="field">
                <span className="tm-label">{m.tasks.form.priority}</span>
                <CustomSelect
                  value={String(priority)}
                  onChange={(v) => setPriority(Number(v) as Priority)}
                  options={[
                    { value: '1', label: m.tasks.priority[1] },
                    { value: '2', label: m.tasks.priority[2] },
                    { value: '3', label: m.tasks.priority[3] },
                  ]}
                />
              </label>
              <label className="field">
                <span className="tm-label">{m.tasks.form.estimate}</span>
                <input
                  type="number"
                  className="input"
                  min={5}
                  max={480}
                  step={5}
                  value={estimate}
                  onChange={(e) => setEstimate(Number(e.target.value))}
                />
              </label>
            </div>

            <div className="tm-pair">
              <div className="field">
                <span className="tm-label">{m.tasks.form.dueDate}</span>
                <DatePicker
                  value={dueDate}
                  onChange={setDueDate}
                  calendar={calendar}
                  lang={lang}
                />
              </div>
              <label className="field">
                <span className="tm-label">{m.tasks.form.startHour}</span>
                <input
                  type="number"
                  className="input"
                  min={0}
                  max={23}
                  placeholder="0..23"
                  value={startHour}
                  onChange={(e) => setStartHour(e.target.value)}
                />
              </label>
            </div>

            <div className="tm-pair">
              <label className="field">
                <span className="tm-label">{m.tasks.form.folder}</span>
                <CustomSelect
                  value={folderId}
                  onChange={setFolderId}
                  options={[
                    { value: '', label: m.tasks.noFolder },
                    ...folders.map((f) => ({ value: f.id, label: f.name, color: f.color })),
                  ]}
                />
              </label>
              <label className="field">
                <span className="tm-label">{m.tasks.form.skill}</span>
                <CustomSelect
                  value={skillId}
                  onChange={setSkillId}
                  options={[
                    { value: '', label: m.tasks.form.noSkill },
                    ...skills.map((s) => ({ value: s.id, label: s.name, color: s.color })),
                  ]}
                />
              </label>
            </div>

            <label className="field">
              <span className="tm-label">{m.tasks.form.repeat}</span>
              <CustomSelect
                value={repeat}
                onChange={(v) => setRepeat(v as RepeatRule)}
                options={[
                  { value: 'none', label: m.tasks.repeat.none },
                  { value: 'daily', label: m.tasks.repeat.daily },
                  { value: 'weekly', label: m.tasks.repeat.weekly },
                  { value: 'monthly', label: m.tasks.repeat.monthly },
                  { value: 'weekdays', label: m.tasks.repeat.weekdays },
                  { value: 'custom', label: m.tasks.repeat.custom },
                ]}
              />
            </label>

            {repeat === 'custom' && (
              <div className="field repeat-custom-box tm-repeat-box">
                <span className="tm-label">{m.tasks.form.repeatDays}</span>
                <div className="weekday-picker">
                  {dayOrder.map((d) => {
                    const active = repeatDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        className={`weekday-pill ${active ? 'active' : ''}`}
                        onClick={() => toggleRepeatDay(d)}
                      >
                        {dayLabels[d]}
                      </button>
                    );
                  })}
                </div>
                {repeatDays.length === 0 && (
                  <label className="inline-interval">
                    <span>{m.tasks.form.repeatEveryDays}</span>
                    <input
                      type="number"
                      className="input"
                      min={2}
                      max={90}
                      value={repeatIntervalDays}
                      onChange={(e) => setRepeatIntervalDays(Math.max(2, Number(e.target.value) || 2))}
                    />
                  </label>
                )}
              </div>
            )}

            <div className="tm-section">
              <span className="tm-label">{m.tasks.form.tags}</span>
              <div className="tags-editor">
                {tags.length > 0 && (
                  <div className="tags-list">
                    {tags.map((tag) => (
                      <span key={tag} className="tag-chip">
                        #{tag}
                        <button
                          type="button"
                          className="tag-remove"
                          onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                          aria-label={m.tasks.delete}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="subtask-add-row">
                  <input
                    type="text"
                    className="input input-sm"
                    placeholder={m.tasks.form.tagsPlaceholder}
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                  />
                  <button type="button" className="btn sm" onClick={addTag} aria-label={m.tasks.form.tags}>
                    <IconPlus size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <footer className="tm-footer">
          <div className="tm-footer-meta muted mono">
            {`E${num(energy, lang)} · ${num(estimate, lang)}m`}
            {subtasks.length > 0 ? ` · ${num(doneSubs, lang)}/${num(subtasks.length, lang)}` : ''}
          </div>
          <div className="inline-actions">
            <button type="button" className="btn" onClick={onClose}>
              {m.tasks.form.cancel}
            </button>
            <button type="submit" className="btn primary">
              {m.tasks.form.save}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
};
