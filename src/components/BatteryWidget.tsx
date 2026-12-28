import React, { useRef, useState } from 'react';
import type { Lang } from '../types';
import { num } from '../lib/domain';

interface BatteryWidgetProps {
  lang: Lang;
  battery: 1 | 2 | 3 | 4 | 5;
  capacity: number;
  used: number;
  remaining: number;
  title: string;
  levelLabel: string;
  capacityLabel: string;
  usedLabel: string;
  remainingLabel: string;
  onChange: (level: 1 | 2 | 3 | 4 | 5) => void;
}

/** Precision SVG Battery gauge paired with a TRUE draggable 1–5 charge slider. */
export const BatteryWidget: React.FC<BatteryWidgetProps> = ({
  lang,
  battery,
  capacity,
  used,
  remaining,
  title,
  levelLabel,
  capacityLabel,
  usedLabel,
  remainingLabel,
  onChange,
}) => {
  const isRtl = lang === 'fa';
  const railRef = useRef<HTMLDivElement>(null);
  const [dragPct, setDragPct] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const liveLevel = dragPct !== null
    ? (Math.min(5, Math.max(1, Math.round(1 + dragPct * 4))) as 1 | 2 | 3 | 4 | 5)
    : battery;

  const pct = Math.round((liveLevel / 5) * 100);
  const fillPct = dragPct !== null ? dragPct * 100 : ((battery - 1) / 4) * 100;
  const usedRatio = capacity > 0 ? Math.min(1, used / capacity) : 0;
  const ringR = 31;
  const ringC = 2 * Math.PI * ringR;
  const ringDash = ringC * usedRatio;

  const tone = liveLevel <= 1 ? 'var(--danger)' : liveLevel === 2 ? 'var(--warn)' : 'var(--accent)';

  const ratioFromClientX = (clientX: number): number => {
    const rail = railRef.current;
    if (!rail) return (battery - 1) / 4;
    const rect = rail.getBoundingClientRect();
    const pad = 20;
    const usable = Math.max(1, rect.width - pad * 2);
    const raw = isRtl
      ? (rect.right - pad - clientX) / usable
      : (clientX - rect.left - pad) / usable;
    return Math.min(1, Math.max(0, raw));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = ratioFromClientX(e.clientX);
    setDragging(true);
    setDragPct(r);
    const lvl = Math.min(5, Math.max(1, Math.round(1 + r * 4))) as 1 | 2 | 3 | 4 | 5;
    if (lvl !== battery) onChange(lvl);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const r = ratioFromClientX(e.clientX);
    setDragPct(r);
    const lvl = Math.min(5, Math.max(1, Math.round(1 + r * 4))) as 1 | 2 | 3 | 4 | 5;
    if (lvl !== battery) onChange(lvl);
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    setDragPct(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const inc = isRtl ? e.key === 'ArrowLeft' || e.key === 'ArrowUp' : e.key === 'ArrowRight' || e.key === 'ArrowUp';
    const dec = isRtl ? e.key === 'ArrowRight' || e.key === 'ArrowDown' : e.key === 'ArrowLeft' || e.key === 'ArrowDown';
    if (inc) {
      e.preventDefault();
      onChange(Math.min(5, battery + 1) as 1 | 2 | 3 | 4 | 5);
    } else if (dec) {
      e.preventDefault();
      onChange(Math.max(1, battery - 1) as 1 | 2 | 3 | 4 | 5);
    }
  };

  return (
    <div className="panel bat-pro">
      <div className="bat-pro-top">
        <div className="bat-pro-lead">
          {/* Detailed multi-cell SVG battery */}
          <svg
            className="bat-svg"
            viewBox="0 0 116 54"
            width="104"
            height="48"
            aria-hidden="true"
          >
            <rect
              x="2"
              y="4"
              width="100"
              height="46"
              rx="10"
              fill="var(--bg-2)"
              stroke="var(--border-2)"
              strokeWidth="2"
            />
            <path
              d="M104 19h4a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-4V19Z"
              fill="var(--border-2)"
            />
            {([1, 2, 3, 4, 5] as const).map((cell, i) => {
              const filled = cell <= liveLevel;
              const x = 9 + i * 18;
              return (
                <rect
                  key={cell}
                  x={x}
                  y="11"
                  width="14"
                  height="32"
                  rx="4"
                  fill={filled ? tone : 'var(--panel-2)'}
                  opacity={filled ? 0.48 + cell * 0.1 : 0.58}
                  style={{
                    transition: 'fill 220ms var(--ease-out), opacity 220ms var(--ease-out)',
                    cursor: 'pointer',
                  }}
                  onClick={() => onChange(cell)}
                />
              );
            })}
            <rect x="10" y="9" width="84" height="3" rx="1.5" fill="rgba(255,255,255,0.22)" />
          </svg>

          <div className="bat-pro-titles">
            <div className="bat-pro-kicker">{title}</div>
            <div className="bat-pro-value">
              <span>{num(pct, lang)}%</span>
              <small className="muted" dir="ltr">({num(liveLevel, lang)}/{num(5, lang)})</small>
            </div>
            <div className="bat-pro-desc">{levelLabel}</div>
          </div>
        </div>

        {/* Consumption precision ring (fixed LTR fraction) */}
        <div className="bat-ring-wrap" title={`${usedLabel}: ${used}/${capacity}`}>
          <svg viewBox="0 0 80 80" width="76" height="76" aria-hidden="true">
            <circle cx="40" cy="40" r={ringR} fill="none" stroke="var(--panel-2)" strokeWidth="6" />
            <circle
              cx="40"
              cy="40"
              r={ringR}
              fill="none"
              stroke={tone}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${ringDash} ${ringC}`}
              transform="rotate(-90 40 40)"
              style={{ transition: 'stroke-dasharray 380ms var(--ease-out), stroke 240ms var(--ease-out)' }}
            />
            <text x="40" y="38" textAnchor="middle" fill="var(--text)" fontSize="14" fontWeight="700" direction="ltr">
              {num(used, lang)}
            </text>
            <text x="40" y="52" textAnchor="middle" fill="var(--muted)" fontSize="10" direction="ltr">
              / {num(capacity, lang)}
            </text>
          </svg>
        </div>
      </div>

      {/* Real draggable smooth range slider */}
      <div
        ref={railRef}
        className={`bat-slider ${dragging ? 'is-dragging' : ''}`}
        role="slider"
        tabIndex={0}
        aria-label={title}
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={liveLevel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
      >
        <div className="bat-slider-track">
          <div
            className="bat-slider-fill"
            style={{
              width: `${fillPct}%`,
              background: tone,
              transition: dragging ? 'none' : 'width 260ms cubic-bezier(0.22, 1, 0.36, 1), background 220ms ease',
            }}
          />
          <div className="bat-slider-ticks" aria-hidden="true">
            {([1, 2, 3, 4, 5] as const).map((lvl) => (
              <span key={lvl} className={`bat-tick ${lvl <= liveLevel ? 'on' : ''}`}>
                {num(lvl, lang)}
              </span>
            ))}
          </div>
          <span
            className="bat-slider-thumb"
            aria-hidden="true"
            style={{
              [isRtl ? 'right' : 'left']: `calc(20px + (100% - 40px) * ${fillPct / 100})`,
              background: tone,
              transition: dragging ? 'transform 120ms ease, background 200ms ease' : 'right 260ms cubic-bezier(0.22, 1, 0.36, 1), left 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease, background 200ms ease',
            }}
          >
            {num(liveLevel, lang)}
          </span>
        </div>
      </div>

      <div className="bat-pro-foot">
        <div className="bat-stat">
          <span>{capacityLabel}</span>
          <strong>{num(capacity, lang)}</strong>
        </div>
        <div className="bat-stat">
          <span>{usedLabel}</span>
          <strong>{num(used, lang)}</strong>
        </div>
        <div className="bat-stat">
          <span>{remainingLabel}</span>
          <strong>{num(remaining, lang)}</strong>
        </div>
      </div>
    </div>
  );
};
