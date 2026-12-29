import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Lang } from '../types';
import type { FocusTimerController } from '../lib/useFocusTimer';
import { getMessages } from '../lib/i18n';
import { num } from '../lib/domain';
import {
  IconCheck,
  IconClose,
  IconExpand,
  IconPause,
  IconPip,
  IconPipExit,
  IconPlay,
  IconRefresh,
} from './Icons';

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number; disallowReturnToOpener?: boolean }) => Promise<Window>;
  window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPictureApi;
  }
}

export function isDocumentPipSupported(): boolean {
  return typeof window !== 'undefined' && 'documentPictureInPicture' in window && Boolean(window.documentPictureInPicture?.requestWindow);
}

function syncDocumentAttrs(targetDoc: Document) {
  const src = document.documentElement;
  const dst = targetDoc.documentElement;
  const attrs = ['lang', 'dir', 'data-preset', 'data-theme', 'data-accent', 'data-density', 'data-motion'];
  for (const attr of attrs) {
    const val = src.getAttribute(attr);
    if (val !== null) dst.setAttribute(attr, val);
    else dst.removeAttribute(attr);
  }
}

function copyStyles(targetDoc: Document) {
  const head = targetDoc.head;
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      const rules = Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
      if (rules) {
        const style = targetDoc.createElement('style');
        style.textContent = rules;
        head.appendChild(style);
        return;
      }
    } catch {
      // Cross-origin or unreadable sheet: fall back to <link>
    }
    if (sheet.href) {
      const link = targetDoc.createElement('link');
      link.rel = 'stylesheet';
      link.href = sheet.href;
      head.appendChild(link);
    }
  });
}

export function useDocumentPip() {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const supported = isDocumentPipSupported();

  const closePip = useCallback(() => {
    setPipWindow((prev) => {
      if (prev && !prev.closed) {
        try {
          prev.close();
        } catch {
          // Ignore close errors
        }
      }
      return null;
    });
  }, []);

  const openPip = useCallback(async (title = 'E-Task'): Promise<boolean> => {
    if (!isDocumentPipSupported() || !window.documentPictureInPicture) return false;
    try {
      const existing = window.documentPictureInPicture.window;
      if (existing && !existing.closed) {
        existing.focus();
        setPipWindow(existing);
        return true;
      }
      const win = await window.documentPictureInPicture.requestWindow({
        width: 312,
        height: 152,
      });
      syncDocumentAttrs(win.document);
      copyStyles(win.document);
      win.document.title = title;
      win.document.body.className = 'fpip-window-body';
      win.document.body.innerHTML = '';

      win.addEventListener('pagehide', () => {
        setPipWindow(null);
      });

      setPipWindow(win);
      return true;
    } catch {
      return false;
    }
  }, []);

  // Keep theme preset, light/dark, accent, lang & dir synced live inside the PiP window
  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    syncDocumentAttrs(pipWindow.document);
    const observer = new MutationObserver(() => {
      if (!pipWindow.closed) syncDocumentAttrs(pipWindow.document);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang', 'dir', 'data-preset', 'data-theme', 'data-accent', 'data-density', 'data-motion'],
    });
    return () => observer.disconnect();
  }, [pipWindow]);

  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        try {
          pipWindow.close();
        } catch {
          // Ignore
        }
      }
    };
  }, [pipWindow]);

  return {
    supported,
    pipWindow,
    isOpen: Boolean(pipWindow && !pipWindow.closed),
    openPip,
    closePip,
  };
}

interface FocusPipSurfaceProps {
  lang: Lang;
  timer: FocusTimerController;
  variant: 'window' | 'floating';
  canPopOut?: boolean;
  onPopOut?: () => void;
  onReturnToFocus: () => void;
  onClose?: () => void;
  onPointerDownDrag?: (e: React.PointerEvent<HTMLDivElement>) => void;
}

const MiniRing: React.FC<{ ratio: number; color: string; running: boolean; isBreak: boolean }> = ({
  ratio,
  color,
  running,
  isBreak,
}) => {
  const size = 46;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = ratio * circ;
  return (
    <div className={`fpip-ring ${running ? 'is-running' : ''} ${isBreak ? 'is-break' : ''}`} aria-hidden="true">
      <svg viewBox={`0 0 ${size} ${size}`} className="fpip-ring-svg">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--panel-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 450ms linear, stroke 240ms ease' }}
        />
      </svg>
      <span
        className="fpip-ring-dot"
        style={{ background: color }}
      />
    </div>
  );
};

export const FocusPipSurface: React.FC<FocusPipSurfaceProps> = ({
  lang,
  timer,
  variant,
  canPopOut = false,
  onPopOut,
  onReturnToFocus,
  onClose,
  onPointerDownDrag,
}) => {
  const m = getMessages(lang);
  const modeLabel =
    timer.mode === 'focus'
      ? m.focus.modeFocus
      : timer.mode === 'shortBreak'
        ? m.focus.modeShort
        : m.focus.modeLong;
  const contextText = timer.linkedTask
    ? timer.linkedTask.title
    : timer.linkedSkill
      ? timer.linkedSkill.name
      : `${modeLabel} · ${m.focus.round} ${num(timer.round, lang)}/${num(4, lang)}`;

  const progressPct = Math.round(timer.ratio * 100);

  return (
    <div
      className={`fpip-card is-${variant} ${timer.isBreak ? 'is-break' : ''} ${timer.running ? 'is-running' : ''}`}
      data-testid="focus-pip-card"
    >
      {/* Top hairline progress */}
      <div className="fpip-hairline" aria-hidden="true">
        <div
          className="fpip-hairline-fill"
          style={{ width: `${progressPct}%`, background: timer.activeColor }}
        />
      </div>

      {/* Main compact row */}
      <div
        className={`fpip-head ${variant === 'floating' ? 'is-draggable' : ''}`}
        onPointerDown={variant === 'floating' ? onPointerDownDrag : undefined}
        title={variant === 'floating' ? m.focus.pipDragHint : undefined}
      >
        <div className="fpip-main">
          <MiniRing
            ratio={timer.ratio}
            color={timer.activeColor}
            running={timer.running}
            isBreak={timer.isBreak}
          />
          <div className="fpip-meta">
            <div className="fpip-clock-row">
              <span className="fpip-clock" dir="ltr">
                {num(`${timer.mm}:${timer.ss}`, lang)}
              </span>
              <span className="fpip-mode-pill" style={{ color: timer.activeColor }}>
                {modeLabel}
              </span>
            </div>
            <div className="fpip-sub" title={contextText}>
              {timer.linkedSkill && (
                <span className="fpip-skill-dot" style={{ background: timer.linkedSkill.color }} />
              )}
              <span className="fpip-sub-text">{contextText}</span>
            </div>
          </div>
        </div>

        <div className="fpip-win-actions" onPointerDown={(e) => e.stopPropagation()}>
          {variant === 'floating' && canPopOut && onPopOut && (
            <button
              type="button"
              className="fpip-icon-btn"
              title={m.focus.pipOpen}
              aria-label={m.focus.pipOpen}
              onClick={onPopOut}
            >
              <IconPip size={14} />
            </button>
          )}
          <button
            type="button"
            className="fpip-icon-btn"
            title={m.focus.pipBack}
            aria-label={m.focus.pipBack}
            onClick={onReturnToFocus}
          >
            <IconExpand size={13} />
          </button>
          {onClose && (
            <button
              type="button"
              className="fpip-icon-btn is-close"
              title={variant === 'window' ? m.focus.pipClose : m.focus.pipDismiss}
              aria-label={variant === 'window' ? m.focus.pipClose : m.focus.pipDismiss}
              onClick={onClose}
            >
              {variant === 'window' ? <IconPipExit size={13} /> : <IconClose size={13} />}
            </button>
          )}
        </div>
      </div>

      {/* Compact control bar */}
      <div className="fpip-controls">
        <div className="fpip-rounds" aria-label={`${m.focus.round} ${timer.round}/4`}>
          {[1, 2, 3, 4].map((rIdx) => (
            <span
              key={rIdx}
              className={`fpip-round-dot ${rIdx === timer.round ? 'current' : ''}`}
              style={
                rIdx <= timer.round
                  ? { background: timer.activeColor, borderColor: timer.activeColor }
                  : undefined
              }
            />
          ))}
        </div>

        <div className="fpip-btns">
          <button
            type="button"
            className="fpip-chip-btn"
            title={m.focus.pipAddFiveTitle}
            aria-label={m.focus.pipAddFiveTitle}
            onClick={() => timer.addMinutes(5)}
          >
            <span dir="ltr">{m.focus.pipAddFive}</span>
          </button>
          <button
            type="button"
            className="fpip-btn-icon"
            title={m.focus.reset}
            aria-label={m.focus.reset}
            onClick={timer.reset}
          >
            <IconRefresh size={14} />
          </button>
          <button
            type="button"
            className="fpip-btn-icon"
            title={m.focus.completeNow}
            aria-label={m.focus.completeNow}
            onClick={timer.finishCurrent}
          >
            <IconCheck size={14} />
          </button>
          <button
            type="button"
            className={`fpip-play-btn ${timer.isBreak ? 'is-break' : ''}`}
            onClick={timer.toggle}
            aria-label={timer.running ? m.focus.pause : timer.secondsLeft < timer.totalSec ? m.focus.resume : m.focus.start}
          >
            {timer.running ? <IconPause size={14} /> : <IconPlay size={14} />}
            <span>
              {timer.running
                ? m.focus.pause
                : timer.secondsLeft < timer.totalSec
                  ? m.focus.resume
                  : m.focus.start}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface FocusPipProps {
  lang: Lang;
  timer: FocusTimerController;
  pipWindow: Window | null;
  pipSupported: boolean;
  showFloating: boolean;
  onPopOut: () => void;
  onClosePip: () => void;
  onDismissFloating: () => void;
  onReturnToFocus: () => void;
}

export const FocusPip: React.FC<FocusPipProps> = ({
  lang,
  timer,
  pipWindow,
  pipSupported,
  showFloating,
  onPopOut,
  onClosePip,
  onDismissFloating,
  onReturnToFocus,
}) => {
  const m = getMessages(lang);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  // Sync live countdown into the Document PiP window title
  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    const modeLabel =
      timer.mode === 'focus'
        ? m.focus.modeFocus
        : timer.mode === 'shortBreak'
          ? m.focus.modeShort
          : m.focus.modeLong;
    pipWindow.document.title = `${timer.mm}:${timer.ss} · ${modeLabel}`;
  }, [pipWindow, timer.mm, timer.ss, timer.mode, m.focus.modeFocus, m.focus.modeShort, m.focus.modeLong]);

  const handlePointerDownDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: offset.x,
        origY: offset.y,
      };
      const onMove = (ev: PointerEvent) => {
        if (!dragRef.current) return;
        const dx = ev.clientX - dragRef.current.startX;
        const dy = ev.clientY - dragRef.current.startY;
        const maxX = Math.max(0, window.innerWidth - 320);
        const maxY = Math.max(0, window.innerHeight - 160);
        setOffset({
          x: Math.max(-maxX, Math.min(maxX, dragRef.current.origX + dx)),
          y: Math.max(-maxY, Math.min(20, dragRef.current.origY + dy)),
        });
      };
      const onUp = () => {
        dragRef.current = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [offset.x, offset.y],
  );

  // 1) OS-level Document Picture-in-Picture portal
  if (pipWindow && !pipWindow.closed) {
    return createPortal(
      <FocusPipSurface
        lang={lang}
        timer={timer}
        variant="window"
        onReturnToFocus={() => {
          window.focus();
          onReturnToFocus();
        }}
        onClose={onClosePip}
      />,
      pipWindow.document.body,
    );
  }

  // 2) Smart draggable in-app floating mini-timer
  if (!showFloating) return null;

  return (
    <div
      className="fpip-floating-anchor"
      style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
    >
      <FocusPipSurface
        lang={lang}
        timer={timer}
        variant="floating"
        canPopOut={pipSupported}
        onPopOut={onPopOut}
        onReturnToFocus={onReturnToFocus}
        onClose={onDismissFloating}
        onPointerDownDrag={handlePointerDownDrag}
      />
    </div>
  );
};
