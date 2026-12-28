import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface TabOption<T extends string> {
  value: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
}

interface SlidingTabsProps<T extends string> {
  options: TabOption<T>[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
  fullWidth?: boolean;
  ariaLabel?: string;
}

/**
 * Smooth animated sliding-pill segmented control.
 * Uses offsetLeft/offsetWidth (immune to ancestor CSS transforms such as modal scale animations)
 * and snaps cleanly on first paint before enabling spring transitions.
 */
export function SlidingTabs<T extends string>({
  options,
  value,
  onChange,
  className = '',
  fullWidth = false,
  ariaLabel,
}: SlidingTabsProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = useState<{ x: number; w: number; ready: boolean; animate: boolean }>({
    x: 0,
    w: 0,
    ready: false,
    animate: false,
  });
  const mountedRef = useRef(false);

  const measure = useCallback(
    (allowAnimate: boolean) => {
      const track = trackRef.current;
      const active = btnRefs.current[value];
      if (!track || !active) return;
      const x = active.offsetLeft;
      const w = active.offsetWidth;
      if (w <= 0) return;
      setThumb((prev) => {
        if (prev.ready && Math.abs(prev.x - x) < 0.5 && Math.abs(prev.w - w) < 0.5) return prev;
        return { x, w, ready: true, animate: allowAnimate && prev.ready };
      });
    },
    [value],
  );

  useLayoutEffect(() => {
    measure(mountedRef.current);
    if (!mountedRef.current) {
      const raf = requestAnimationFrame(() => {
        mountedRef.current = true;
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [measure, options.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onResize = () => measure(false);
    window.addEventListener('resize', onResize);

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measure(false));
      ro.observe(track);
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => measure(false)).catch(() => {});
    }

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [measure]);

  return (
    <div
      ref={trackRef}
      className={`slide-tabs ${fullWidth ? 'full' : ''} ${className}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span
        className="slide-thumb"
        aria-hidden="true"
        style={{
          transform: `translate3d(${thumb.x}px, 0, 0)`,
          width: `${thumb.w}px`,
          opacity: thumb.ready ? 1 : 0,
          transition: thumb.animate
            ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease'
            : 'none',
        }}
      />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            className={`slide-tab ${active ? 'active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && <span className="slide-badge">{opt.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
