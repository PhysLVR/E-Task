import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

const base = (size = 18, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true,
});

export const IconSun: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M3 12h2M19 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

export const IconMoon: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
  </svg>
);

export const IconToday: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l2.8 1.6" />
  </svg>
);

export const IconTasks: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="m3.5 6 1.2 1.2L6.8 5M3.5 12l1.2 1.2L6.8 11M3.5 18l1.2 1.2L6.8 17" />
  </svg>
);

export const IconCalendar: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
);

export const IconTree: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="5" r="2.2" />
    <circle cx="6" cy="18" r="2.2" />
    <circle cx="18" cy="18" r="2.2" />
    <path d="M12 7.2V12m0 0-6 3.8m6-3.8 6 3.8" />
  </svg>
);

export const IconFocus: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </svg>
);

export const IconSettings: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="m5 12.5 4.2 4.2L19 7" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
  </svg>
);

export const IconEdit: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const IconBolt: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
  </svg>
);

export const IconPalette: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 22a10 10 0 1 1 10-10c0 2.5-1.8 4-4 4h-1.5a1.5 1.5 0 0 0-1.5 1.5c0 .4.2.8.4 1.1.3.4.6.9.6 1.4 0 1.1-.9 2-2 2Z" />
    <circle cx="7.5" cy="10.5" r=".9" fill="currentColor" stroke="none" />
    <circle cx="11.5" cy="7.5" r=".9" fill="currentColor" stroke="none" />
    <circle cx="16" cy="9.5" r=".9" fill="currentColor" stroke="none" />
  </svg>
);

export const IconSliders: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
  </svg>
);

export const IconSpark: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />
  </svg>
);

export const IconArchive: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
  </svg>
);

export const IconGlobe: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" />
  </svg>
);

export const IconArrowForward: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const IconDownload: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16" />
  </svg>
);

export const IconUpload: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 15V3m0 0-4 4m4-4 4 4M4 19h16" />
  </svg>
);

export const IconPlay: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />
  </svg>
);

export const IconPause: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
    <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
  </svg>
);

export const IconRefresh: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
    <path d="M21 3v5h-5" />
  </svg>
);

export const IconChevronLeft: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);

export const IconChevronRight: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="m9 18 6-6-6-6" />
  </svg>
);

export const IconPip: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <rect x="11" y="11.5" width="7" height="5.5" rx="1.2" fill="currentColor" stroke="none" opacity="0.9" />
  </svg>
);

export const IconPipExit: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M19 11V6.5A2.5 2.5 0 0 0 16.5 4h-11A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20H10" />
    <path d="M20 20l-6-6m0 0v4.5m0-4.5h4.5" />
  </svg>
);

export const IconExpand: React.FC<IconProps> = ({ size, className }) => (
  <svg {...base(size, className)}>
    <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
  </svg>
);
