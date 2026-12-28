import React from 'react';

interface GardenProps {
  stage: number; // 0..6
  running: boolean;
}

/** Seven progressive botanical shapes unlocked as focus sessions complete. */
export const Garden: React.FC<GardenProps> = ({ stage, running }) => {
  return (
    <div className={`garden-stage ${running ? 'is-running' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 240 200" width="240" height="200">
        {/* Horizon & soil */}
        <line x1="28" y1="168" x2="212" y2="168" stroke="var(--border-2)" strokeWidth="1.5" />
        <path d="M56 168 Q120 156 184 168" fill="none" stroke="var(--accent)" strokeWidth="1" opacity="0.3" />

        {/* Stage 0: Seed */}
        <ellipse cx="120" cy="162" rx="7" ry="4.5" fill="var(--accent)" opacity={stage === 0 ? 0.95 : 0.45} />

        {/* Stage 1+: Sprout */}
        {stage >= 1 && (
          <g className="g-grow">
            <path d="M120 162 Q120 144 120 132" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <path d="M120 140 Q108 134 104 124 Q116 124 120 138" fill="var(--accent)" opacity="0.72" />
            <path d="M120 136 Q132 130 136 120 Q124 120 120 134" fill="var(--accent)" opacity="0.58" />
          </g>
        )}

        {/* Stage 2+: Sapling */}
        {stage >= 2 && (
          <g className="g-grow">
            <path d="M120 134 Q118 112 120 96" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" fill="none" />
            <circle cx="120" cy="88" r="18" fill="var(--accent)" opacity="0.22" />
            <circle cx="120" cy="90" r="12" fill="none" stroke="var(--accent)" strokeWidth="1.5" opacity="0.7" />
          </g>
        )}

        {/* Stage 3+: Young tree */}
        {stage >= 3 && (
          <g className="g-grow">
            <path d="M120 126 Q102 114 88 100" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.85" />
            <circle cx="84" cy="96" r="14" fill="var(--accent)" opacity="0.2" />
            <path d="M120 120 Q138 108 152 96" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.85" />
            <circle cx="156" cy="92" r="15" fill="var(--accent)" opacity="0.18" />
          </g>
        )}

        {/* Stage 4+: Bloom */}
        {stage >= 4 && (
          <g className="g-grow">
            <circle cx="120" cy="64" r="24" fill="var(--accent)" opacity="0.14" />
            <circle cx="104" cy="70" r="3" fill="var(--text)" opacity="0.8" />
            <circle cx="136" cy="66" r="3" fill="var(--text)" opacity="0.8" />
            <circle cx="120" cy="54" r="3.5" fill="var(--warn)" opacity="0.9" />
          </g>
        )}

        {/* Stage 5+: Elder side flora */}
        {stage >= 5 && (
          <g className="g-grow" opacity="0.75">
            <path d="M72 168 Q70 150 62 142" stroke="var(--accent)" strokeWidth="1.75" fill="none" strokeLinecap="round" />
            <circle cx="60" cy="138" r="6" fill="var(--accent)" opacity="0.35" />
            <path d="M168 168 Q170 150 178 142" stroke="var(--accent)" strokeWidth="1.75" fill="none" strokeLinecap="round" />
            <circle cx="180" cy="138" r="6" fill="var(--accent)" opacity="0.35" />
          </g>
        )}

        {/* Stage 6: Canopy */}
        {stage >= 6 && (
          <g className="g-grow">
            <circle cx="120" cy="84" r="56" fill="none" stroke="var(--accent)" strokeWidth="1" strokeDasharray="3 5" opacity="0.45" />
            <circle cx="88" cy="60" r="2.2" fill="var(--warn)" opacity="0.8" />
            <circle cx="152" cy="58" r="2.2" fill="var(--warn)" opacity="0.8" />
          </g>
        )}
      </svg>
    </div>
  );
};
