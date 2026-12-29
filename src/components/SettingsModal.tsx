import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AccentId, AiProvider, AppState, CalendarType, Lang, Settings, ThemeMode, ThemePresetId } from '../types';
import { ACCENTS, THEME_PRESETS } from '../lib/themes';
import { getMessages } from '../lib/i18n';
import { formatDateLabel } from '../lib/calendar';
import { buildBackup, parseBackup } from '../lib/store';
import { buildCsvExport, buildMarkdownExport, downloadTextFile } from '../lib/exports';
import { requestNotificationPermission } from '../lib/feedback';
import { isoDate, num } from '../lib/domain';
import { SlidingTabs } from './SlidingTabs';
import { CustomSelect } from './CustomSelect';
import { ConfirmDialog } from './ConfirmDialog';
import {
  IconArchive,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconDownload,
  IconGlobe,
  IconPalette,
  IconSliders,
  IconSpark,
  IconUpload,
} from './Icons';

type SectionId = 'themes' | 'locale' | 'rhythm' | 'intelligence' | 'account' | 'storage';
type SubPageId =
  | null
  | 'appearance-more'
  | 'rhythm-timer'
  | 'rhythm-alerts'
  | 'storage-exports'
  | 'storage-shortcuts'
  | 'storage-danger';

interface SettingsModalProps {
  open: boolean;
  state: AppState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onRestoreBackup: (incoming: AppState, mode: 'merge' | 'replace') => void;
  onResetDemo: () => void;
  onClearAll: () => void;
  driveSignedIn: boolean;
  driveBusy: boolean;
  cloudEmail?: string | null;
  onDriveSignIn: () => void;
  onDriveSync: () => void;
  onDriveSignOut: () => void;
  onToast: (msg: string) => void;
}

const ThemePreview: React.FC<{ id: ThemePresetId }> = ({ id }) => {
  if (id === 'paper') {
    return (
      <div className="tp-stage tp-paper" aria-hidden="true">
        <div className="tp-paper-sheet">
          <div className="tp-paper-head">
            <span className="tp-paper-stamp" />
            <span className="tp-bar w-50" />
          </div>
          <div className="tp-paper-row">
            <span className="tp-box done" />
            <span className="tp-bar w-70" />
          </div>
          <div className="tp-paper-row">
            <span className="tp-box" />
            <span className="tp-bar w-55" />
          </div>
        </div>
      </div>
    );
  }
  if (id === 'neumorph') {
    return (
      <div className="tp-stage tp-neumorph" aria-hidden="true">
        <div className="tp-neu-card">
          <div className="tp-neu-top">
            <span className="tp-neu-knob" />
            <span className="tp-neu-pill-track">
              <span className="tp-neu-pill-thumb" />
            </span>
          </div>
          <div className="tp-neu-lines">
            <span className="tp-bar w-65" />
            <span className="tp-bar w-45" />
          </div>
        </div>
      </div>
    );
  }
  if (id === 'glass') {
    return (
      <div className="tp-stage tp-glass" aria-hidden="true">
        <span className="tp-orb tp-orb-a" />
        <span className="tp-orb tp-orb-b" />
        <div className="tp-glass-pane">
          <div className="tp-glass-head">
            <span className="tp-glass-dot" />
            <span className="tp-bar w-55" />
          </div>
          <div className="tp-glass-row">
            <span className="tp-bar w-75" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="tp-stage tp-minimal" aria-hidden="true">
      <div className="tp-min-frame">
        <div className="tp-min-head">
          <span className="tp-bar w-45" />
          <span className="tp-min-tag" />
        </div>
        <div className="tp-min-row">
          <span className="tp-min-check" />
          <span className="tp-bar w-70" />
        </div>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  state,
  onClose,
  onUpdateSettings,
  onRestoreBackup,
  onResetDemo,
  onClearAll,
  driveSignedIn,
  driveBusy,
  cloudEmail,
  onDriveSignIn,
  onDriveSync,
  onDriveSignOut,
  onToast,
}) => {
  const { settings } = state;
  const m = getMessages(settings.lang);
  const isFa = settings.lang === 'fa';
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 900px)').matches : false,
  );
  const [shouldRender, setShouldRender] = useState(open);
  const [isClosing, setIsClosing] = useState(false);
  const [section, setSection] = useState<SectionId>('account');
  const [mobileInSection, setMobileInSection] = useState(false);
  const [subPage, setSubPage] = useState<SubPageId>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [aiStatus, setAiStatus] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle');
  const [confirmKind, setConfirmKind] = useState<'clear' | 'reset' | null>(null);
  const [installPrompt, setInstallPrompt] = useState<Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as { standalone?: boolean }).standalone === true),
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  const railRef = useRef<HTMLElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ y: number; h: number; ready: boolean; animate: boolean }>({
    y: 0,
    h: 36,
    ready: false,
    animate: false,
  });
  const mountedRef = useRef(false);

  const measureRail = useCallback(
    (allowAnimate: boolean) => {
      const btn = btnRefs.current[section];
      if (!btn) return;
      const y = btn.offsetTop;
      const h = btn.offsetHeight;
      if (h <= 0) return;
      setPill((prev) => {
        if (prev.ready && Math.abs(prev.y - y) < 0.5 && Math.abs(prev.h - h) < 0.5) return prev;
        return { y, h, ready: true, animate: allowAnimate && prev.ready };
      });
    },
    [section],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 900px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      setIsClosing(false);
      return;
    }
    if (!shouldRender) return;
    setIsClosing(true);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
      setIsClosing(false);
      setSubPage(null);
      setMobileInSection(false);
    }, isMobile ? 270 : 180);
    return () => window.clearTimeout(timer);
  }, [open, shouldRender, isMobile]);

  useLayoutEffect(() => {
    if (!open) {
      mountedRef.current = false;
      setPill((prev) => ({ ...prev, ready: false, animate: false }));
      return;
    }
    measureRail(mountedRef.current);
    if (!mountedRef.current) {
      const raf = requestAnimationFrame(() => {
        mountedRef.current = true;
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [open, measureRail]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => measureRail(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, measureRail]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> });
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (!shouldRender) return null;

  const activePreset = THEME_PRESETS.find((p) => p.id === settings.preset) ?? THEME_PRESETS[0];
  const todayIso = isoDate();

  const downloadFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const scrollStrip = (dir: number) => {
    const el = stripRef.current;
    if (!el) return;
    const delta = (isFa ? -dir : dir) * 210;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseBackup(text);
    if (!parsed) {
      onToast(m.settings.backup.importFail);
      return;
    }
    onRestoreBackup(parsed, importMode);
    onToast(m.settings.backup.importOk);
  };

  const testAi = async () => {
    if (settings.aiProvider === 'none' || !settings.aiApiKey.trim()) {
      setAiStatus('fail');
      return;
    }
    setAiStatus('testing');
    try {
      if (settings.aiProvider === 'openai') {
        const res = await fetch(`${settings.aiBaseUrl.replace(/\/$/, '')}/models`, {
          headers: { Authorization: `Bearer ${settings.aiApiKey.trim()}` },
        });
        setAiStatus(res.ok ? 'ok' : 'fail');
      } else {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.aiModel || 'gemini-2.0-flash')}?key=${encodeURIComponent(settings.aiApiKey.trim())}`;
        const res = await fetch(url);
        setAiStatus(res.ok ? 'ok' : 'fail');
      }
    } catch {
      setAiStatus('fail');
    }
  };

  const sections: { id: SectionId; label: string; summary: string; icon: React.ReactNode }[] = [
    {
      id: 'account',
      label: isFa ? 'حساب کاربری' : 'Account & sync',
      summary: driveSignedIn
        ? (cloudEmail ?? (isFa ? 'متصل به حساب گوگل' : 'Connected with Google'))
        : (isFa ? 'ورود با گوگل و همگام‌سازی ابری' : 'Sign in with Google & cloud sync'),
      icon: <IconGlobe size={17} />,
    },
    {
      id: 'themes',
      label: m.settings.tabs.themes,
      summary: `${isFa ? activePreset.labelFa : activePreset.labelEn} · ${settings.mode === 'dark' ? m.settings.appearance.dark : m.settings.appearance.light}`,
      icon: <IconPalette size={17} />,
    },
    {
      id: 'locale',
      label: m.settings.tabs.locale,
      summary: `${settings.lang === 'fa' ? 'فارسی' : 'English'} · ${settings.calendar === 'jalali' ? m.settings.locale.jalali : m.settings.locale.gregorian}`,
      icon: <IconGlobe size={17} />,
    },
    {
      id: 'rhythm',
      label: m.settings.tabs.rhythm,
      summary: `${num(settings.dailyGoalTasks, settings.lang)} ${isFa ? 'کار روزانه' : 'tasks/day'} · ${num(settings.startHour, settings.lang)}:00`,
      icon: <IconSliders size={17} />,
    },
    {
      id: 'intelligence',
      label: m.settings.tabs.intelligence,
      summary:
        settings.aiProvider === 'none'
          ? m.settings.ai.none
          : settings.aiProvider === 'gemini'
            ? m.settings.ai.gemini
            : m.settings.ai.openai,
      icon: <IconSpark size={17} />,
    },
    {
      id: 'storage',
      label: m.settings.tabs.storage,
      summary: settings.lastBackupAt
        ? `${isFa ? 'آخرین بکاپ: ' : 'Last backup: '}${formatDateLabel(isoDate(new Date(settings.lastBackupAt)), settings.calendar, settings.lang)}`
        : (isFa ? 'بکاپ و خروجی JSON / CSV' : 'JSON / CSV backup & export'),
      icon: <IconArchive size={17} />,
    },
  ];

  const activeSectionMeta = sections.find((s) => s.id === section) ?? sections[0];

  const subPageTitles: Record<Exclude<SubPageId, null>, string> = {
    'appearance-more': isFa ? 'چیدمان و حرکت' : 'Layout & motion',
    'rhythm-timer': isFa ? 'تایمر و استراحت' : 'Timer & breaks',
    'rhythm-alerts': isFa ? 'صدا و اعلان‌ها' : 'Sound & alerts',
    'storage-exports': isFa ? 'سایر فرمت‌های خروجی' : 'More export formats',
    'storage-shortcuts': m.settings.backup.shortcuts,
    'storage-danger': isFa ? 'مدیریت و پاک‌سازی داده‌ها' : 'Reset & clear data',
  };

  const BackIcon = isFa ? IconChevronRight : IconChevronLeft;
  const ForwardIcon = isFa ? IconChevronLeft : IconChevronRight;

  const selectSection = (id: SectionId) => {
    setSection(id);
    setSubPage(null);
    if (isMobile) setMobileInSection(true);
  };

  const showMobileRoot = isMobile && !mobileInSection;
  const canGoBack = Boolean(subPage) || (isMobile && mobileInSection);
  const headerTitle = showMobileRoot
    ? m.settings.title
    : subPage
      ? subPageTitles[subPage]
      : activeSectionMeta.label;

  const handleBack = () => {
    if (subPage) {
      setSubPage(null);
    } else if (isMobile && mobileInSection) {
      setMobileInSection(false);
    }
  };

  return (
    <div className={`modal-backdrop ${isClosing ? 'is-closing' : ''}`} onClick={onClose} role="dialog" aria-modal="true">
      <div className={`settings-shell ${showMobileRoot ? 'is-mobile-root' : ''} ${isClosing ? 'is-closing' : ''}`} onClick={(e) => e.stopPropagation()}>
        <aside className="ss-rail">
          <div className="ss-rail-head">
            <h2>{m.settings.title}</h2>
            <p className="muted">{m.settings.subtitle}</p>
          </div>
          <nav className="ss-nav" ref={railRef} aria-label={m.settings.title}>
            <span
              className="ss-nav-pill"
              aria-hidden="true"
              style={{
                transform: `translate3d(0, ${pill.y}px, 0)`,
                height: `${pill.h}px`,
                opacity: pill.ready ? 1 : 0,
                transition: pill.animate
                  ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), height 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease'
                  : 'none',
              }}
            />
            {sections.map((s) => {
              const active = section === s.id;
              return (
                <button
                  key={s.id}
                  ref={(el) => {
                    btnRefs.current[s.id] = el;
                  }}
                  type="button"
                  className={`ss-nav-btn ${active ? 'active' : ''}`}
                  onClick={() => selectSection(s.id)}
                >
                  {s.icon}
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="ss-main">
          <header className="ss-main-head">
            <div className="ss-head-title">
              {canGoBack && (
                <button
                  type="button"
                  className="ss-back-btn"
                  onClick={handleBack}
                  aria-label={isFa ? 'بازگشت' : 'Back'}
                >
                  <BackIcon size={16} />
                </button>
              )}
              <h3>{headerTitle}</h3>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={m.settings.close}>
              <IconClose size={17} />
            </button>
          </header>

          <div
            className={`ss-body ${canGoBack ? 'is-sub' : ''}`}
            key={showMobileRoot ? 'mobile-root' : `${section}-${subPage ?? 'root'}`}
          >
            {showMobileRoot ? (
              <div className="ss-pane">
                <div className="ss-rows ss-mobile-list">
                  {sections.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="ss-row ss-drill ss-section-row"
                      onClick={() => selectSection(s.id)}
                    >
                      <span className="ss-sec-lead">
                        <span className="ss-sec-icon" aria-hidden="true">{s.icon}</span>
                        <span className="ss-row-label">
                          <span className="ss-sec-title">{s.label}</span>
                          <small className="muted">{s.summary}</small>
                        </span>
                      </span>
                      <ForwardIcon size={16} className="ss-chevron" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
            {section === 'themes' && !subPage && (
              <div className="ss-pane">
                <div className="theme-strip-wrap">
                  <button
                    type="button"
                    className="theme-strip-arrow start"
                    onClick={() => scrollStrip(-1)}
                    aria-label={isFa ? 'قبلی' : 'Previous'}
                  >
                    <BackIcon size={14} />
                  </button>
                  <div className="theme-strip" ref={stripRef}>
                    {THEME_PRESETS.map((p) => {
                      const selected = settings.preset === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`theme-tile compact ${selected ? 'active' : ''}`}
                          onClick={() => onUpdateSettings({ preset: p.id as ThemePresetId })}
                        >
                          <ThemePreview id={p.id} />
                          <div className="theme-tile-meta">
                            <div className="theme-tile-top">
                              <strong>{isFa ? p.labelFa : p.labelEn}</strong>
                              {selected ? (
                                <span className="theme-check" aria-label="selected">
                                  <IconCheck size={11} />
                                </span>
                              ) : (
                                <span className="theme-tag">{p.tag}</span>
                              )}
                            </div>
                            <small>{isFa ? p.hintFa : p.hintEn}</small>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="theme-strip-arrow end"
                    onClick={() => scrollStrip(1)}
                    aria-label={isFa ? 'بعدی' : 'Next'}
                  >
                    <ForwardIcon size={14} />
                  </button>
                </div>

                <div className="ss-rows">
                  <div className="ss-row">
                    <span>{m.settings.appearance.mode}</span>
                    <div className="ss-row-ctrl">
                      <SlidingTabs<ThemeMode>
                        value={settings.mode}
                        onChange={(mode) => onUpdateSettings({ mode })}
                        options={[
                          { value: 'light', label: m.settings.appearance.light },
                          { value: 'dark', label: m.settings.appearance.dark },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="ss-row">
                    <div className="ss-row-label">
                      <span>{m.settings.appearance.accent}</span>
                      {!activePreset.allowsAccent && <small className="muted">{m.settings.appearance.accentLocked}</small>}
                    </div>
                    <div className="accent-row">
                      {ACCENTS.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          disabled={!activePreset.allowsAccent}
                          className={`accent-dot ${settings.accent === a.id ? 'active' : ''}`}
                          style={{ background: a.hex }}
                          title={isFa ? a.labelFa : a.labelEn}
                          onClick={() => onUpdateSettings({ accent: a.id as AccentId })}
                        />
                      ))}
                    </div>
                  </div>

                  <button type="button" className="ss-row ss-drill" onClick={() => setSubPage('appearance-more')}>
                    <div className="ss-row-label">
                      <span>{isFa ? 'چیدمان و حرکت' : 'Layout & motion'}</span>
                      <small className="muted">
                        {settings.density === 'compact' ? m.settings.appearance.compact : m.settings.appearance.comfortable}
                        {settings.reduceMotion ? ` · ${m.settings.appearance.motion}` : ''}
                      </small>
                    </div>
                    <ForwardIcon size={15} className="ss-chevron" />
                  </button>
                </div>
              </div>
            )}

            {section === 'themes' && subPage === 'appearance-more' && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <div className="ss-row">
                    <span>{m.settings.appearance.density}</span>
                    <div className="ss-row-ctrl">
                      <SlidingTabs<'comfortable' | 'compact'>
                        value={settings.density}
                        onChange={(density) => onUpdateSettings({ density })}
                        options={[
                          { value: 'comfortable', label: m.settings.appearance.comfortable },
                          { value: 'compact', label: m.settings.appearance.compact },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="ss-row">
                    <span>{m.settings.appearance.motion}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.reduceMotion}
                      className={`switch ${settings.reduceMotion ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ reduceMotion: !settings.reduceMotion })}
                    />
                  </div>
                </div>
              </div>
            )}

            {section === 'locale' && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <div className="ss-row">
                    <span>{m.settings.locale.language}</span>
                    <SlidingTabs<Lang>
                      value={settings.lang}
                      onChange={(lang) => onUpdateSettings({ lang })}
                      options={[
                        { value: 'fa', label: 'فارسی' },
                        { value: 'en', label: 'English' },
                      ]}
                    />
                  </div>

                  <div className="ss-row">
                    <span>{m.settings.locale.calendar}</span>
                    <SlidingTabs<CalendarType>
                      value={settings.calendar}
                      onChange={(calendar) => onUpdateSettings({ calendar })}
                      options={[
                        { value: 'jalali', label: m.settings.locale.jalali },
                        { value: 'gregorian', label: m.settings.locale.gregorian },
                      ]}
                    />
                  </div>

                  <div className="ss-row ss-preview">
                    <span className="muted">{m.settings.locale.previewLabel}</span>
                    <div className="ss-preview-val">
                      <strong>{formatDateLabel(todayIso, settings.calendar, settings.lang)}</strong>
                      <span className="mono muted">{todayIso}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'rhythm' && !subPage && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <div className="ss-row">
                    <span>{m.settings.planning.defaultBattery}</span>
                    <SlidingTabs
                      value={String(settings.defaultBattery)}
                      onChange={(v) => onUpdateSettings({ defaultBattery: Number(v) as 1 | 2 | 3 | 4 | 5 })}
                      options={(['1', '2', '3', '4', '5'] as const).map((n) => ({
                        value: n,
                        label: num(n, settings.lang),
                      }))}
                    />
                  </div>

                  <label className="ss-row">
                    <span>{m.settings.planning.startHour}</span>
                    <input
                      type="number"
                      className="input compact-num"
                      min={5}
                      max={18}
                      value={settings.startHour}
                      onChange={(e) => onUpdateSettings({ startHour: Number(e.target.value) || 9 })}
                    />
                  </label>

                  <label className="ss-row">
                    <span>{m.settings.planning.dailyGoal}</span>
                    <input
                      type="number"
                      className="input compact-num"
                      min={1}
                      max={20}
                      value={settings.dailyGoalTasks}
                      onChange={(e) => onUpdateSettings({ dailyGoalTasks: Number(e.target.value) || 4 })}
                    />
                  </label>

                  <button type="button" className="ss-row ss-drill" onClick={() => setSubPage('rhythm-timer')}>
                    <div className="ss-row-label">
                      <span>{isFa ? 'تایمر و استراحت' : 'Timer & breaks'}</span>
                      <small className="muted mono">
                        {num(settings.focusShortBreakMin, settings.lang)}m / {num(settings.focusLongBreakMin, settings.lang)}m · {num(settings.breakEvery, settings.lang)}m
                      </small>
                    </div>
                    <ForwardIcon size={15} className="ss-chevron" />
                  </button>

                  <button type="button" className="ss-row ss-drill" onClick={() => setSubPage('rhythm-alerts')}>
                    <div className="ss-row-label">
                      <span>{isFa ? 'صدا و اعلان‌ها' : 'Sound & alerts'}</span>
                      <small className="muted">
                        {settings.soundEnabled !== false ? (isFa ? 'صدا روشن' : 'Sound on') : (isFa ? 'بی‌صدا' : 'Muted')}
                        {' · '}
                        {settings.notificationsEnabled ? (isFa ? 'اعلان فعال' : 'Alerts on') : (isFa ? 'اعلان خاموش' : 'Alerts off')}
                      </small>
                    </div>
                    <ForwardIcon size={15} className="ss-chevron" />
                  </button>
                </div>
              </div>
            )}

            {section === 'rhythm' && subPage === 'rhythm-timer' && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <label className="ss-row">
                    <span>{m.settings.planning.shortBreak}</span>
                    <input
                      type="number"
                      className="input compact-num"
                      min={1}
                      max={30}
                      value={settings.focusShortBreakMin}
                      onChange={(e) => onUpdateSettings({ focusShortBreakMin: Number(e.target.value) || 5 })}
                    />
                  </label>

                  <label className="ss-row">
                    <span>{m.settings.planning.longBreak}</span>
                    <input
                      type="number"
                      className="input compact-num"
                      min={5}
                      max={60}
                      value={settings.focusLongBreakMin}
                      onChange={(e) => onUpdateSettings({ focusLongBreakMin: Number(e.target.value) || 15 })}
                    />
                  </label>

                  <label className="ss-row">
                    <span>{m.settings.planning.breakEvery}</span>
                    <input
                      type="number"
                      className="input compact-num"
                      min={25}
                      max={120}
                      step={5}
                      value={settings.breakEvery}
                      onChange={(e) => onUpdateSettings({ breakEvery: Number(e.target.value) || 50 })}
                    />
                  </label>

                  <div className="ss-row">
                    <span>{m.settings.planning.autoSwitch}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.autoSwitchBreak}
                      className={`switch ${settings.autoSwitchBreak ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ autoSwitchBreak: !settings.autoSwitchBreak })}
                    />
                  </div>
                </div>
              </div>
            )}

            {section === 'rhythm' && subPage === 'rhythm-alerts' && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <div className="ss-row">
                    <span>{isFa ? 'صدای پایان تایمر' : 'Timer chime sound'}</span>
                    <button
                      type="button"
                      className={`switch ${settings.soundEnabled !== false ? 'on' : ''}`}
                      role="switch"
                      aria-checked={settings.soundEnabled !== false}
                      onClick={() => onUpdateSettings({ soundEnabled: settings.soundEnabled === false })}
                    />
                  </div>

                  <div className="ss-row">
                    <span>{isFa ? 'اعلان مرورگر (تایمر و یادآور)' : 'Browser notifications'}</span>
                    <button
                      type="button"
                      className={`switch ${settings.notificationsEnabled ? 'on' : ''}`}
                      role="switch"
                      aria-checked={Boolean(settings.notificationsEnabled)}
                      onClick={async () => {
                        if (settings.notificationsEnabled) {
                          onUpdateSettings({ notificationsEnabled: false });
                          return;
                        }
                        const perm = await requestNotificationPermission();
                        if (perm === 'granted') {
                          onUpdateSettings({ notificationsEnabled: true });
                          onToast(isFa ? 'اعلان مرورگر فعال شد' : 'Browser notifications enabled');
                        } else {
                          onToast(
                            isFa
                              ? 'مجوز اعلان در مرورگر صادر نشد'
                              : 'Notification permission was not granted',
                          );
                        }
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {section === 'intelligence' && (
              <div className="ss-pane">
                <div className="ss-rows padded">
                  <div className="field">
                    <span>{m.settings.ai.provider}</span>
                    <CustomSelect
                      value={settings.aiProvider}
                      onChange={(v) => {
                        setAiStatus('idle');
                        onUpdateSettings({ aiProvider: v as AiProvider });
                      }}
                      options={[
                        { value: 'none', label: m.settings.ai.none },
                        { value: 'openai', label: m.settings.ai.openai },
                        { value: 'gemini', label: m.settings.ai.gemini },
                      ]}
                    />
                  </div>

                  {settings.aiProvider === 'openai' && (
                    <label className="field">
                      <span>{m.settings.ai.baseUrl}</span>
                      <input
                        type="url"
                        className="input ltr"
                        value={settings.aiBaseUrl}
                        onChange={(e) => onUpdateSettings({ aiBaseUrl: e.target.value })}
                      />
                    </label>
                  )}

                  {settings.aiProvider !== 'none' && (
                    <>
                      <div className="form-grid">
                        <label className="field">
                          <span>{m.settings.ai.model}</span>
                          <input
                            type="text"
                            className="input ltr"
                            placeholder={settings.aiProvider === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini'}
                            value={settings.aiModel}
                            onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}
                          />
                        </label>
                        <label className="field">
                          <span>{m.settings.ai.apiKey}</span>
                          <input
                            type="password"
                            className="input ltr"
                            value={settings.aiApiKey}
                            onChange={(e) => onUpdateSettings({ aiApiKey: e.target.value })}
                          />
                        </label>
                      </div>
                      <div className="inline-actions">
                        <button type="button" className="btn primary" onClick={testAi}>
                          {aiStatus === 'testing' ? m.settings.ai.testing : m.settings.ai.test}
                        </button>
                        {aiStatus === 'ok' && <span className="status-ok">{m.settings.ai.ok}</span>}
                        {aiStatus === 'fail' && <span className="status-bad">{m.settings.ai.fail}</span>}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {section === 'account' && (
              <div className="ss-pane">
                <div className={`acc-hero ${driveSignedIn ? 'is-connected' : ''}`}>
                  <div className="acc-hero-top">
                    <div className="acc-avatar" aria-hidden="true">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                        <path d="M21.8 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.52Z" fill="#4285F4"/>
                        <path d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10 10 0 0 0 12 22Z" fill="#34A853"/>
                        <path d="M6.3 13.74A6 6 0 0 1 6 12c0-.61.1-1.2.3-1.74V7.62H2.89A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.49l3.22-2.75Z" fill="#FBBC05"/>
                        <path d="M12 6.06c1.5 0 2.84.51 3.9 1.52l2.92-2.92A10 10 0 0 0 12 2a10 10 0 0 0-9.11 5.62l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2Z" fill="#EA4335"/>
                      </svg>
                    </div>
                    <div className="acc-hero-info">
                      <div className="acc-hero-title">
                        <strong>
                          {driveSignedIn
                            ? (cloudEmail ?? (isFa ? 'حساب گوگل متصل' : 'Google Account'))
                            : (isFa ? 'همگام‌سازی ابری E-Task' : 'E-Task Cloud Sync')}
                        </strong>
                        <span className={`acc-badge ${driveSignedIn ? 'ok' : ''}`}>
                          {driveBusy
                            ? (isFa ? 'در حال اتصال…' : 'Syncing…')
                            : driveSignedIn
                              ? (isFa ? 'متصل' : 'Connected')
                              : (isFa ? 'آفلاین' : 'Local')}
                        </span>
                      </div>
                      <small className="muted">
                        {driveSignedIn
                          ? (settings.driveLastSyncAt
                              ? `${isFa ? 'آخرین همگام‌سازی: ' : 'Last synced: '}${new Date(settings.driveLastSyncAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}`
                              : (isFa ? 'آماده همگام‌سازی بین گوشی و دسکتاپ' : 'Ready to sync across devices'))
                          : (isFa ? 'با حساب جیمیل وارد شوید تا کارها خودکار روی همه دستگاه‌ها ذخیره شوند' : 'Sign in with Gmail to keep your tasks synced across devices')}
                      </small>
                    </div>
                  </div>

                  <div className="acc-hero-actions">
                    {!driveSignedIn ? (
                      <button
                        type="button"
                        className="btn primary acc-main-btn"
                        disabled={driveBusy}
                        onClick={onDriveSignIn}
                      >
                        <span>{driveBusy ? (isFa ? 'در حال ورود…' : 'Signing in…') : (isFa ? 'ورود با حساب گوگل' : 'Sign in with Google')}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn primary acc-main-btn"
                          disabled={driveBusy}
                          onClick={onDriveSync}
                        >
                          <span>{driveBusy ? (isFa ? 'در حال همگام‌سازی…' : 'Syncing…') : (isFa ? 'رفرش و همگام‌سازی' : 'Refresh & sync')}</span>
                        </button>
                        <button
                          type="button"
                          className="btn"
                          disabled={driveBusy}
                          onClick={onDriveSignOut}
                        >
                          <span>{isFa ? 'خروج' : 'Sign out'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="ss-rows">
                  <div className="ss-row">
                    <div className="ss-row-label">
                      <span>{isFa ? 'همگام‌سازی خودکار پس از تغییرات' : 'Auto-sync after edits'}</span>
                      <small className="muted">
                        {isFa ? 'تغییرات جدید خودکار با فضای ابری ادغام می‌شوند' : 'Changes merge automatically with cloud'}
                      </small>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.driveAutoSync)}
                      className={`switch ${settings.driveAutoSync ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ driveAutoSync: !settings.driveAutoSync })}
                    />
                  </div>

                  <div className="ss-row">
                    <div className="ss-row-label">
                      <span>{isFa ? 'نصب برنامه (PWA)' : 'Install app (PWA)'}</span>
                      <small className="muted">
                        {isInstalled
                          ? (isFa ? 'برنامه روی این دستگاه نصب شده است' : 'Installed as a standalone app')
                          : installPrompt
                            ? (isFa ? 'آماده نصب روی گوشی یا دسکتاپ' : 'Ready to install on this device')
                            : (isFa ? 'از منوی مرورگر «Add to Home Screen» را بزنید' : 'Use browser menu → Add to Home Screen')}
                      </small>
                    </div>
                    {isInstalled ? (
                      <span className="status-ok">{isFa ? 'نصب‌شده' : 'Installed'}</span>
                    ) : installPrompt ? (
                      <button
                        type="button"
                        className="btn primary sm"
                        onClick={async () => {
                          await installPrompt.prompt();
                          const choice = await installPrompt.userChoice;
                          if (choice.outcome === 'accepted') {
                            setIsInstalled(true);
                            setInstallPrompt(null);
                            onToast(isFa ? 'برنامه با موفقیت نصب شد' : 'App installed successfully');
                          }
                        }}
                      >
                        <span>{isFa ? 'نصب برنامه' : 'Install'}</span>
                      </button>
                    ) : (
                      <span className="muted">{isFa ? 'PWA فعال' : 'PWA active'}</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {section === 'storage' && !subPage && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <div className="ss-row">
                    <span>{m.settings.backup.exportJson}</span>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        downloadFile(buildBackup(state, false), `etask-backup-${todayIso}.json`);
                        onUpdateSettings({ lastBackupAt: new Date().toISOString() });
                      }}
                    >
                      <IconDownload size={14} />
                      <span>JSON</span>
                    </button>
                  </div>

                  <div className="ss-row wrap-row">
                    <SlidingTabs<'merge' | 'replace'>
                      value={importMode}
                      onChange={setImportMode}
                      options={[
                        { value: 'merge', label: m.settings.backup.merge },
                        { value: 'replace', label: m.settings.backup.replace },
                      ]}
                    />
                    <button type="button" className="btn primary sm" onClick={() => fileRef.current?.click()}>
                      <IconUpload size={14} />
                      <span>{m.settings.backup.importLabel}</span>
                    </button>
                    <input ref={fileRef} type="file" accept=".json,.eytask" hidden onChange={handleImport} />
                  </div>

                  <button type="button" className="ss-row ss-drill" onClick={() => setSubPage('storage-exports')}>
                    <div className="ss-row-label">
                      <span>{isFa ? 'سایر فرمت‌های خروجی' : 'More export formats'}</span>
                      <small className="muted">.eytask · CSV · Markdown</small>
                    </div>
                    <ForwardIcon size={15} className="ss-chevron" />
                  </button>

                  <button type="button" className="ss-row ss-drill" onClick={() => setSubPage('storage-shortcuts')}>
                    <span>{m.settings.backup.shortcuts}</span>
                    <ForwardIcon size={15} className="ss-chevron" />
                  </button>

                  <button type="button" className="ss-row ss-drill" onClick={() => setSubPage('storage-danger')}>
                    <span className="text-danger">{isFa ? 'مدیریت و پاک‌سازی داده‌ها' : 'Reset & clear data'}</span>
                    <ForwardIcon size={15} className="ss-chevron" />
                  </button>
                </div>
              </div>
            )}

            {section === 'storage' && subPage === 'storage-exports' && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <div className="ss-row">
                    <span>{m.settings.backup.exportNative}</span>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        downloadFile(buildBackup(state, true), `etask-backup-${todayIso}.eytask`);
                        onUpdateSettings({ lastBackupAt: new Date().toISOString() });
                      }}
                    >
                      <IconDownload size={14} />
                      <span>.eytask</span>
                    </button>
                  </div>

                  <div className="ss-row">
                    <span>{isFa ? 'خروجی CSV (سازگار با اکسل)' : 'Export CSV (Excel)'}</span>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        downloadTextFile(`etask-tasks-${todayIso}.csv`, buildCsvExport(state), 'text/csv;charset=utf-8');
                        onUpdateSettings({ lastBackupAt: new Date().toISOString() });
                      }}
                    >
                      <IconDownload size={14} />
                      <span>CSV</span>
                    </button>
                  </div>

                  <div className="ss-row">
                    <span>{isFa ? 'خروجی Markdown' : 'Export Markdown'}</span>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        downloadTextFile(`etask-tasks-${todayIso}.md`, buildMarkdownExport(state, settings.lang), 'text/markdown;charset=utf-8');
                        onUpdateSettings({ lastBackupAt: new Date().toISOString() });
                      }}
                    >
                      <IconDownload size={14} />
                      <span>.md</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {section === 'storage' && subPage === 'storage-shortcuts' && (
              <div className="ss-pane">
                <div className="ss-rows sc-list">
                  <div className="ss-row"><span>{m.tasks.newTask}</span><kbd>N</kbd></div>
                  <div className="ss-row"><span>{m.settings.title}</span><kbd>,</kbd></div>
                  <div className="ss-row"><span>{m.tasks.search}</span><kbd>/</kbd></div>
                  <div className="ss-row"><span>{m.tasks.bulk.undo}</span><kbd>Ctrl+Z</kbd></div>
                  <div className="ss-row"><span>{m.tasks.bulk.redo}</span><kbd>Ctrl+Y</kbd></div>
                  <div className="ss-row"><span>{m.settings.close}</span><kbd>Esc</kbd></div>
                </div>
              </div>
            )}

            {section === 'storage' && subPage === 'storage-danger' && (
              <div className="ss-pane">
                <div className="ss-rows">
                  <div className="ss-row">
                    <div className="ss-row-label">
                      <span>{m.settings.backup.resetDemo}</span>
                      <small className="muted">
                        {isFa ? 'جایگزینی با داده‌های نمونه اولیه' : 'Replace current data with sample data'}
                      </small>
                    </div>
                    <button type="button" className="btn sm" onClick={() => setConfirmKind('reset')}>
                      {m.settings.backup.resetDemo}
                    </button>
                  </div>

                  <div className="ss-row">
                    <div className="ss-row-label">
                      <span className="text-danger">{m.settings.backup.clearAll}</span>
                      <small className="muted">
                        {isFa ? 'حذف دائمی همه کارها، پوشه‌ها و مهارت‌ها' : 'Permanently delete all tasks, folders, and skills'}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="btn danger sm"
                      onClick={() => setConfirmKind('clear')}
                    >
                      {m.settings.backup.clearAll}
                    </button>
                  </div>
                </div>
              </div>
            )}
              </>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmKind !== null}
        tone={confirmKind === 'clear' ? 'danger' : 'accent'}
        title={
          confirmKind === 'clear'
            ? m.settings.backup.clearAll
            : m.settings.backup.resetDemo
        }
        description={
          confirmKind === 'clear'
            ? m.settings.backup.confirmClear
            : isFa
              ? 'داده‌های فعلی با مجموعه نمونه جایگزین می‌شوند. قبل از ادامه می‌توانید بکاپ JSON بگیرید.'
              : 'Current data will be replaced with sample demo data. You can export a JSON backup first.'
        }
        confirmLabel={
          confirmKind === 'clear'
            ? (isFa ? 'بله، پاک شود' : 'Yes, clear all')
            : (isFa ? 'بله، بازنشانی شود' : 'Yes, restore demo')
        }
        cancelLabel={isFa ? 'انصراف' : 'Cancel'}
        onCancel={() => setConfirmKind(null)}
        onConfirm={() => {
          const kind = confirmKind;
          setConfirmKind(null);
          if (kind === 'clear') {
            onClearAll();
            onToast(isFa ? 'تمام داده‌ها پاک شدند' : 'All data cleared');
          } else if (kind === 'reset') {
            onResetDemo();
            onToast(isFa ? 'داده‌های نمونه بارگذاری شدند' : 'Demo data restored');
          }
        }}
      />
    </div>
  );
};
