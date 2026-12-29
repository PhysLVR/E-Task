import type { AccentId, ThemeMode, ThemePresetId } from '../types';

export interface ThemePresetMeta {
  id: ThemePresetId;
  labelFa: string;
  labelEn: string;
  hintFa: string;
  hintEn: string;
  tag: string;
  modes: ThemeMode[];
  allowsAccent: boolean;
  swatch: {
    bg: string;
    surface: string;
    accent: string;
    text: string;
    border: string;
    shadow?: string;
    radius: string;
  };
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'paper',
    labelFa: 'کاغذی',
    labelEn: 'Paper',
    hintFa: 'بافت واقعی خمیر و الیاف کاغذ با مهر قرمز و سایه تماس',
    hintEn: 'Warm tactile paper pulp, canvas fibers & crimson stamp',
    tag: 'Default',
    modes: ['light', 'dark'],
    allowsAccent: false,
    swatch: {
      bg: '#faf7f0',
      surface: '#fdfbf7',
      accent: '#b03a28',
      text: '#292017',
      border: 'rgba(98,76,48,0.2)',
      radius: '8px',
    },
  },
  {
    id: 'neumorph',
    labelFa: 'نئومورف',
    labelEn: 'Neumorph',
    hintFa: 'سطوح برجسته و فرورفته نرم با سایه دوگانه گرم و سفالی',
    hintEn: 'Soft extruded clay surfaces with dual sculpted shadows',
    tag: 'Tactile',
    modes: ['light', 'dark'],
    allowsAccent: true,
    swatch: {
      bg: '#efeae2',
      surface: '#f7f4ee',
      accent: '#c2572b',
      text: '#262019',
      border: 'rgba(255,255,255,0.65)',
      shadow: '3px 3px 7px rgba(160,138,112,0.3), -3px -3px 7px rgba(255,255,255,0.9)',
      radius: '12px',
    },
  },
  {
    id: 'glass',
    labelFa: 'شیشه‌ای',
    labelEn: 'Glass',
    hintFa: 'لایه شیشه مات شفاف با بلور عمیق و نور محیطی ملایم',
    hintEn: 'Frosted translucent panes over calm ambient light mesh',
    tag: 'Blur',
    modes: ['dark', 'light'],
    allowsAccent: true,
    swatch: {
      bg: '#0d1422',
      surface: 'rgba(255,255,255,0.12)',
      accent: '#38bdf8',
      text: '#eef4ff',
      border: 'rgba(255,255,255,0.24)',
      radius: '12px',
    },
  },
  {
    id: 'minimal',
    labelFa: 'مینیمال',
    labelEn: 'Minimal',
    hintFa: 'معماری خطی، گوشه‌های تیز ۳px، مرز دقیق و بدون سایه',
    hintEn: 'Sharp 3px editorial geometry, 1px rules, zero shadows',
    tag: 'Flat',
    modes: ['light', 'dark'],
    allowsAccent: true,
    swatch: {
      bg: '#fafafa',
      surface: '#ffffff',
      accent: '#18181b',
      text: '#09090b',
      border: '#d4d4d8',
      radius: '2px',
    },
  },
];

export const ACCENTS: { id: AccentId; labelFa: string; labelEn: string; hex: string }[] = [
  { id: 'terracotta', labelFa: 'سفالی', labelEn: 'Terracotta', hex: '#c2572b' },
  { id: 'emerald', labelFa: 'زمردی', labelEn: 'Emerald', hex: '#14968c' },
  { id: 'indigo', labelFa: 'نیلی', labelEn: 'Indigo', hex: '#5b6ef5' },
  { id: 'rose', labelFa: 'رز', labelEn: 'Rose', hex: '#d95370' },
  { id: 'amber', labelFa: 'کهربایی', labelEn: 'Amber', hex: '#c98a2c' },
];

let _paperFibersReady = false;
export function ensurePaperFibers(): void {
  if (_paperFibersReady || typeof document === 'undefined') return;
  _paperFibersReady = true;
  try {
    const S = 480;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const x = c.getContext('2d');
    if (!x) return;
    let seed = 20261225;
    const r = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 920; i++) {
      const a = 0.032 + r() * 0.05;
      x.fillStyle = `rgba(92,70,44,${a.toFixed(3)})`;
      x.beginPath();
      x.arc(r() * S, r() * S, 0.4 + r() * 0.85, 0, Math.PI * 2);
      x.fill();
    }
    x.lineCap = 'round';
    for (let i = 0; i < 220; i++) {
      const px = r() * S;
      const py = r() * S;
      const len = 3 + r() * 8;
      const ang = r() * Math.PI * 2;
      const a = 0.034 + r() * 0.052;
      x.strokeStyle = `rgba(98,76,50,${a.toFixed(3)})`;
      x.lineWidth = 0.5 + r() * 0.35;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      x.stroke();
    }
    for (let i = 0; i < 32; i++) {
      const px = r() * S;
      const py = r() * S;
      const len = 10 + r() * 15;
      const ang = r() * Math.PI * 2;
      const a = 0.032 + r() * 0.044;
      x.strokeStyle = `rgba(98,76,50,${a.toFixed(3)})`;
      x.lineWidth = 0.5 + r() * 0.3;
      x.beginPath();
      x.moveTo(px, py);
      x.quadraticCurveTo(
        px + Math.cos(ang) * len * 0.5 + (r() - 0.5) * 6,
        py + Math.sin(ang) * len * 0.5 + (r() - 0.5) * 6,
        px + Math.cos(ang) * len,
        py + Math.sin(ang) * len,
      );
      x.stroke();
    }
    document.documentElement.style.setProperty('--tex-fibers', `url(${c.toDataURL('image/png')})`);
  } catch {
    /* Canvas unavailable */
  }
}

export function applyTheme(
  preset: ThemePresetId,
  mode: ThemeMode,
  accent: AccentId,
  density: 'comfortable' | 'compact',
  reduceMotion: boolean,
): void {
  const root = document.documentElement;
  root.setAttribute('data-preset', preset);
  root.setAttribute('data-theme', mode);
  root.setAttribute('data-accent', accent);
  root.setAttribute('data-density', density);
  root.setAttribute('data-motion', reduceMotion ? 'reduced' : 'normal');
  if (preset === 'paper') ensurePaperFibers();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const colorMap: Record<ThemePresetId, Record<ThemeMode, string>> = {
      paper: { light: '#faf7f0', dark: '#261f18' },
      neumorph: { light: '#ebeff3', dark: '#141312' },
      glass: { dark: '#0b1220', light: '#e8eff9' },
      minimal: { light: '#fafafa', dark: '#0a0a0c' },
    };
    meta.setAttribute('content', colorMap[preset][mode]);
  }
}
