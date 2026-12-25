import type { CSSProperties } from 'react';
import type { AppTheme } from '../types.ts';

export type PlatformKind = 'android' | 'ios' | 'desktop';

type RgbTuple = [number, number, number];

const DEFAULT_MATERIAL_SEED: RgbTuple = [103, 80, 164]; // Material You M3 violet #6750A4
const DEFAULT_IOS_LIGHT_ACCENT: RgbTuple = [0, 122, 255]; // iOS System Blue #007AFF
const DEFAULT_IOS_DARK_ACCENT: RgbTuple = [10, 132, 255]; // iOS Dark Blue #0A84FF
const DEFAULT_DESKTOP_LIGHT_ACCENT: RgbTuple = [23, 23, 23]; // Crisp Ink #171717
const DEFAULT_DESKTOP_DARK_ACCENT: RgbTuple = [245, 245, 245]; // Crisp Light #F5F5F5

export const AUTO_THEME_CSS_VARS = [
  '--t-bg',
  '--t-bg-glass',
  '--t-surface',
  '--t-surface-alt',
  '--t-nav-active',
  '--t-active-tab',
  '--t-segment-bg',
  '--t-hover',
  '--t-hover-strong',
  '--t-border',
  '--t-border-subtle',
  '--t-border-hover',
  '--t-text',
  '--t-text-secondary',
  '--t-text-muted',
  '--t-placeholder',
  '--t-accent',
  '--t-accent-hover',
  '--t-accent-ink',
  '--t-track',
  '--t-progress-done',
  '--t-ring',
] as const;

export function detectPlatformKind(): PlatformKind {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  ) {
    return 'ios';
  }
  return 'desktop';
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mixRgb(a: RgbTuple, b: RgbTuple, weightB: number): RgbTuple {
  const w = Math.max(0, Math.min(1, weightB));
  const inv = 1 - w;
  return [
    clampByte(a[0] * inv + b[0] * w),
    clampByte(a[1] * inv + b[1] * w),
    clampByte(a[2] * inv + b[2] * w),
  ];
}

function toHex([r, g, b]: RgbTuple): string {
  const h = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function toRgba([r, g, b]: RgbTuple, alpha: number): string {
  return `rgba(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)}, ${alpha})`;
}

function relativeLuminance([r, g, b]: RgbTuple): number {
  const linearize = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function pickContrastInk(bg: RgbTuple): RgbTuple {
  return relativeLuminance(bg) > 0.38 ? [20, 20, 22] : [255, 255, 255];
}

function parseCssColor(raw: string): RgbTuple | null {
  const m = raw.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (!m) return null;
  const r = clampByte(Number(m[1]));
  const g = clampByte(Number(m[2]));
  const b = clampByte(Number(m[3]));
  return [r, g, b];
}

function isPureBlackWhiteOrGray([r, g, b]: RgbTuple): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Treat near-achromatic fallback colors (white, black, neutral gray) as absent accent
  return max - min < 10;
}

/**
 * Probes the browser's CSS `AccentColor` system keyword, which on Android Chrome reflects
 * Material You wallpaper colors and on Windows/macOS/iOS reflects the user's OS accent tint.
 */
export function probeSystemAccentRgb(): RgbTuple | null {
  if (typeof document === 'undefined' || !window.getComputedStyle) return null;
  const host = document.body || document.documentElement;
  if (!host) return null;

  const probe = document.createElement('span');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.color = 'AccentColor';
  host.appendChild(probe);

  try {
    const computed = window.getComputedStyle(probe).color;
    const rgb = parseCssColor(computed);
    if (!rgb || isPureBlackWhiteOrGray(rgb)) return null;
    return rgb;
  } catch {
    return null;
  } finally {
    probe.remove();
  }
}

function resolveAdaptivePalette(isDark: boolean): {
  platform: PlatformKind;
  bg: RgbTuple;
  surface: RgbTuple;
  surfaceAlt: RgbTuple;
  navActive: RgbTuple;
  activeTab: RgbTuple;
  segmentBg: RgbTuple;
  hover: RgbTuple;
  hoverStrong: RgbTuple;
  border: RgbTuple;
  borderHover: RgbTuple;
  text: RgbTuple;
  textSecondary: RgbTuple;
  textMuted: RgbTuple;
  placeholder: RgbTuple;
  accent: RgbTuple;
  accentHover: RgbTuple;
  accentInk: RgbTuple;
  track: RgbTuple;
  progressDone: RgbTuple;
  ring: RgbTuple;
} {
  const platform = detectPlatformKind();
  const probed = probeSystemAccentRgb();

  if (platform === 'android') {
    // Android Material You dynamic color palette
    const seed = probed || DEFAULT_MATERIAL_SEED;

    if (isDark) {
      const bg = mixRgb([18, 19, 22], seed, 0.08);
      const surface = mixRgb([28, 29, 34], seed, 0.11);
      const surfaceAlt = mixRgb([23, 24, 28], seed, 0.09);
      const navActive = mixRgb([36, 38, 46], seed, 0.22);
      const activeTab = mixRgb([44, 46, 54], seed, 0.2);
      const segmentBg = mixRgb([24, 25, 30], seed, 0.11);
      const hover = mixRgb([35, 36, 43], seed, 0.16);
      const hoverStrong = mixRgb([44, 46, 54], seed, 0.2);
      const border = mixRgb([52, 54, 64], seed, 0.2);
      const borderHover = mixRgb([96, 98, 114], seed, 0.28);
      const text = mixRgb([238, 237, 244], seed, 0.04);
      const textSecondary = mixRgb([204, 202, 214], seed, 0.08);
      const textMuted = mixRgb([162, 160, 174], seed, 0.12);
      const placeholder = mixRgb([126, 124, 138], seed, 0.12);
      // Lighten seed for Material You M3 dark Primary tone
      const accent =
        relativeLuminance(seed) < 0.34 ? mixRgb(seed, [255, 255, 255], 0.42) : seed;
      const accentHover = mixRgb(accent, [255, 255, 255], 0.14);
      const accentInk = mixRgb([20, 18, 28], seed, 0.22);
      const track = mixRgb([48, 50, 58], seed, 0.18);
      return {
        platform,
        bg,
        surface,
        surfaceAlt,
        navActive,
        activeTab,
        segmentBg,
        hover,
        hoverStrong,
        border,
        borderHover,
        text,
        textSecondary,
        textMuted,
        placeholder,
        accent,
        accentHover,
        accentInk,
        track,
        progressDone: [129, 201, 149],
        ring: accent,
      };
    }

    // Android Material You Light
    const bg = mixRgb([252, 250, 254], seed, 0.05);
    const surface = mixRgb([255, 255, 255], seed, 0.025);
    const surfaceAlt = mixRgb([242, 240, 247], seed, 0.08);
    const navActive = mixRgb([232, 227, 243], seed, 0.16);
    const activeTab = surface;
    const segmentBg = mixRgb([230, 227, 238], seed, 0.1);
    const hover = mixRgb([242, 239, 248], seed, 0.08);
    const hoverStrong = mixRgb([233, 229, 243], seed, 0.13);
    const border = mixRgb([220, 217, 230], seed, 0.14);
    const borderHover = mixRgb([168, 163, 182], seed, 0.24);
    const text = mixRgb([28, 27, 32], seed, 0.04);
    const textSecondary = mixRgb([70, 68, 78], seed, 0.08);
    const textMuted = mixRgb([112, 109, 122], seed, 0.1);
    const placeholder = mixRgb([148, 144, 158], seed, 0.1);
    const accent =
      relativeLuminance(seed) > 0.45 ? mixRgb(seed, [20, 18, 28], 0.35) : seed;
    const accentHover = mixRgb(accent, [15, 14, 22], 0.16);
    const accentInk = pickContrastInk(accent);
    const track = mixRgb([225, 222, 234], seed, 0.14);
    return {
      platform,
      bg,
      surface,
      surfaceAlt,
      navActive,
      activeTab,
      segmentBg,
      hover,
      hoverStrong,
      border,
      borderHover,
      text,
      textSecondary,
      textMuted,
      placeholder,
      accent,
      accentHover,
      accentInk,
      track,
      progressDone: [30, 142, 62],
      ring: accent,
    };
  }

  if (platform === 'ios') {
    // iOS Native Grouped Light / OLED Dark System Colors
    if (isDark) {
      const accent = probed
        ? relativeLuminance(probed) < 0.28
          ? mixRgb(probed, [255, 255, 255], 0.3)
          : probed
        : DEFAULT_IOS_DARK_ACCENT;
      const accentHover = mixRgb(accent, [255, 255, 255], 0.15);
      return {
        platform,
        bg: [0, 0, 0],
        surface: [28, 28, 30],
        surfaceAlt: [44, 44, 46],
        navActive: [44, 44, 46],
        activeTab: [58, 58, 60],
        segmentBg: [28, 28, 30],
        hover: [38, 38, 40],
        hoverStrong: [50, 50, 54],
        border: [56, 56, 58],
        borderHover: [99, 99, 102],
        text: [255, 255, 255],
        textSecondary: [235, 235, 245],
        textMuted: [152, 152, 157],
        placeholder: [110, 110, 115],
        accent,
        accentHover,
        accentInk: pickContrastInk(accent),
        track: [44, 44, 46],
        progressDone: [48, 209, 88],
        ring: accent,
      };
    }

    const accent = probed
      ? relativeLuminance(probed) > 0.55
        ? mixRgb(probed, [0, 20, 50], 0.35)
        : probed
      : DEFAULT_IOS_LIGHT_ACCENT;
    const accentHover = mixRgb(accent, [0, 0, 0], 0.14);
    return {
      platform,
      bg: [242, 242, 247],
      surface: [255, 255, 255],
      surfaceAlt: [229, 229, 234],
      navActive: [229, 229, 234],
      activeTab: [255, 255, 255],
      segmentBg: [227, 227, 232],
      hover: [235, 235, 240],
      hoverStrong: [224, 224, 230],
      border: [209, 209, 214],
      borderHover: [174, 174, 178],
      text: [0, 0, 0],
      textSecondary: [60, 60, 67],
      textMuted: [110, 110, 115],
      placeholder: [142, 142, 147],
      accent,
      accentHover,
      accentInk: pickContrastInk(accent),
      track: [222, 222, 228],
      progressDone: [52, 199, 89],
      ring: accent,
    };
  }

  // Desktop (PC): Follows OS Light/Dark + OS AccentColor when exposed
  if (isDark) {
    const accent = probed
      ? relativeLuminance(probed) < 0.25
        ? mixRgb(probed, [255, 255, 255], 0.36)
        : probed
      : DEFAULT_DESKTOP_DARK_ACCENT;
    const accentHover: RgbTuple = probed
      ? mixRgb(accent, [255, 255, 255], 0.14)
      : [229, 229, 229];
    const tintWeight = probed ? 0.04 : 0;
    const bg: RgbTuple = probed ? mixRgb([18, 18, 20], probed, tintWeight) : [18, 18, 18];
    const surface: RgbTuple = probed ? mixRgb([30, 30, 32], probed, tintWeight * 1.4) : [30, 30, 30];
    const surfaceAlt: RgbTuple = probed ? mixRgb([22, 22, 24], probed, tintWeight) : [22, 22, 22];
    const navActive: RgbTuple = probed ? mixRgb([38, 38, 42], probed, 0.12) : [38, 38, 38];
    const border: RgbTuple = probed ? mixRgb([45, 45, 49], probed, 0.1) : [45, 45, 45];

    return {
      platform,
      bg,
      surface,
      surfaceAlt,
      navActive,
      activeTab: [44, 44, 46],
      segmentBg: [27, 27, 29],
      hover: [38, 38, 40],
      hoverStrong: [46, 46, 50],
      border,
      borderHover: [82, 82, 86],
      text: [245, 245, 245],
      textSecondary: [212, 212, 216],
      textMuted: [163, 163, 168],
      placeholder: [115, 115, 120],
      accent,
      accentHover,
      accentInk: pickContrastInk(accent),
      track: [38, 38, 40],
      progressDone: [16, 185, 129],
      ring: probed ? accent : [163, 163, 163],
    };
  }

  const accent: RgbTuple = probed
    ? relativeLuminance(probed) > 0.5
      ? mixRgb(probed, [15, 15, 20], 0.35)
      : probed
    : DEFAULT_DESKTOP_LIGHT_ACCENT;
  const accentHover: RgbTuple = probed
    ? mixRgb(accent, [0, 0, 0], 0.16)
    : [38, 38, 38];
  const tintWeight = probed ? 0.025 : 0;
  const bg: RgbTuple = probed ? mixRgb([250, 250, 251], probed, tintWeight) : [250, 250, 250];
  const surface: RgbTuple = [255, 255, 255];
  const surfaceAlt: RgbTuple = probed ? mixRgb([244, 244, 246], probed, tintWeight * 1.4) : [245, 245, 245];
  const navActive: RgbTuple = probed ? mixRgb([238, 239, 242], probed, 0.1) : [240, 240, 240];
  const border: RgbTuple = probed ? mixRgb([228, 229, 233], probed, 0.08) : [229, 229, 229];

  return {
    platform,
    bg,
    surface,
    surfaceAlt,
    navActive,
    activeTab: [255, 255, 255],
    segmentBg: [229, 229, 229],
    hover: [244, 244, 246],
    hoverStrong: [234, 234, 237],
    border,
    borderHover: [163, 163, 163],
    text: [23, 23, 23],
    textSecondary: [64, 64, 64],
    textMuted: [115, 115, 115],
    placeholder: [163, 163, 163],
    accent,
    accentHover,
    accentInk: pickContrastInk(accent),
    track: [229, 229, 229],
    progressDone: [5, 150, 105],
    ring: probed ? accent : [115, 115, 115],
  };
}

export function applyAutoThemeTokens(isDark: boolean): { themeColor: string; platform: PlatformKind } {
  const root = document.documentElement;
  const p = resolveAdaptivePalette(isDark);

  const entries: Array<[string, string]> = [
    ['--t-bg', toHex(p.bg)],
    ['--t-bg-glass', toRgba(p.bg, 0.92)],
    ['--t-surface', toHex(p.surface)],
    ['--t-surface-alt', toHex(p.surfaceAlt)],
    ['--t-nav-active', toHex(p.navActive)],
    ['--t-active-tab', toHex(p.activeTab)],
    ['--t-segment-bg', toHex(p.segmentBg)],
    ['--t-hover', toHex(p.hover)],
    ['--t-hover-strong', toHex(p.hoverStrong)],
    ['--t-border', toHex(p.border)],
    ['--t-border-subtle', toRgba(p.border, 0.7)],
    ['--t-border-hover', toHex(p.borderHover)],
    ['--t-text', toHex(p.text)],
    ['--t-text-secondary', toHex(p.textSecondary)],
    ['--t-text-muted', toHex(p.textMuted)],
    ['--t-placeholder', toHex(p.placeholder)],
    ['--t-accent', toHex(p.accent)],
    ['--t-accent-hover', toHex(p.accentHover)],
    ['--t-accent-ink', toHex(p.accentInk)],
    ['--t-track', toHex(p.track)],
    ['--t-progress-done', toHex(p.progressDone)],
    ['--t-ring', toHex(p.ring)],
  ];

  for (const [key, value] of entries) {
    root.style.setProperty(key, value);
  }
  root.style.colorScheme = isDark ? 'dark' : 'light';

  return { themeColor: toHex(p.bg), platform: p.platform };
}

export function clearAutoThemeTokens(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const key of AUTO_THEME_CSS_VARS) {
    root.style.removeProperty(key);
  }
  root.style.removeProperty('color-scheme');
}

export function getAutoReaderCssVars(isDark: boolean): CSSProperties {
  const p = resolveAdaptivePalette(isDark);
  const outerBg = p.platform === 'desktop' && !isDark ? [240, 239, 234] as RgbTuple : p.bg;
  const sheetBg = p.platform === 'desktop' && !isDark ? [252, 252, 250] as RgbTuple : p.surface;

  return {
    '--r-bg': toHex(outerBg),
    '--r-sheet': toHex(sheetBg),
    '--r-bar': toRgba(sheetBg, 0.95),
    '--r-text': toHex(p.text),
    '--r-muted': toHex(p.textMuted),
    '--r-border': toHex(p.border),
    '--r-hover': toHex(p.hover),
    '--r-handle': toHex(p.borderHover),
    '--r-input-bg': toHex(p.surfaceAlt),
    '--r-card-bg': toRgba(p.bg, 0.72),
    '--r-accent': toHex(p.accent),
    '--r-accent-hover': toHex(p.accentHover),
    '--r-accent-ink': toHex(p.accentInk),
  } as CSSProperties;
}

const STATIC_THEME_COLORS: Record<Exclude<AppTheme, 'auto'>, string> = {
  light: '#FAFAFA',
  coffee: '#EDE3D2',
  sage: '#E3ECE4',
  apple: '#E8F3D9',
  dark: '#121212',
  monokai: '#272822',
  dracula: '#282A36',
  nord: '#2E3440',
  midnight: '#080C17',
};

const DARK_APP_THEMES = new Set<AppTheme>(['dark', 'monokai', 'dracula', 'nord', 'midnight']);

export function isAppThemeDark(theme: AppTheme, systemDark: boolean): boolean {
  if (theme === 'auto') return systemDark;
  return DARK_APP_THEMES.has(theme);
}

export function getThemeMetaColor(theme: AppTheme, systemDark: boolean): string {
  if (theme === 'auto') {
    return toHex(resolveAdaptivePalette(systemDark).bg);
  }
  return STATIC_THEME_COLORS[theme] || '#171717';
}

export function getAutoReaderHexColors(isDark: boolean): { outerHex: string; sheetHex: string } {
  const p = resolveAdaptivePalette(isDark);
  const outerBg = p.platform === 'desktop' && !isDark ? ([240, 239, 234] as RgbTuple) : p.bg;
  const sheetBg = p.platform === 'desktop' && !isDark ? ([252, 252, 250] as RgbTuple) : p.surface;
  return { outerHex: toHex(outerBg), sheetHex: toHex(sheetBg) };
}

export function applyWindowFrameTheme(color: string, isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.backgroundColor = color;
  root.style.colorScheme = isDark ? 'dark' : 'light';
  if (document.body) {
    document.body.style.backgroundColor = color;
  }

  let themeMetas = Array.from(document.querySelectorAll('meta[name="theme-color"]'));
  if (themeMetas.length === 0) {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
    themeMetas = [meta];
  }
  for (const meta of themeMetas) {
    meta.removeAttribute('media');
    meta.setAttribute('content', color);
  }

  const appleBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleBar) {
    appleBar.setAttribute('content', isDark ? 'black-translucent' : 'default');
  }

  try {
    const win = window as unknown as {
      chrome?: { webview?: { postMessage?: (msg: string) => void } };
    };
    if (typeof win.chrome?.webview?.postMessage === 'function') {
      const cs = getComputedStyle(root);
      const bg = color || cs.getPropertyValue('--t-bg').trim() || (isDark ? '#121212' : '#FAFAFA');
      const text = cs.getPropertyValue('--t-text').trim() || (isDark ? '#F5F5F7' : '#18181B');
      const border = cs.getPropertyValue('--t-border').trim() || '';
      win.chrome.webview.postMessage(JSON.stringify({ type: 'theme', bg, text, border, isDark }));
    }
  } catch {
    // Ignore outside desktop wrapper
  }
}

