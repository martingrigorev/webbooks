import { createContext, useContext } from 'react';
import type { ContinueDesktopGridCols, DesktopGridCols, GridPrefs, MobileGridCols } from '../types.ts';

export const ENABLE_3D_KEY = 'books_3d_effects';
export const GRID_PREFS_KEY = 'books_grid_prefs';

export const DEFAULT_GRID_PREFS: GridPrefs = {
  desktopCols: 'default',
  mobileCols: 'default',
  continueDesktopCols: 'default',
  continueMobileCols: 'default',
};

export function loadEnable3DEffects(): boolean {
  try {
    return localStorage.getItem(ENABLE_3D_KEY) === 'true';
  } catch {
    return false;
  }
}

export function loadGridPrefs(): GridPrefs {
  try {
    const raw = localStorage.getItem(GRID_PREFS_KEY);
    if (!raw) return DEFAULT_GRID_PREFS;
    const parsed = JSON.parse(raw) as Partial<GridPrefs>;
    const validDesktop: DesktopGridCols[] = ['default', 3, 4, 5, 6, 7, 8];
    const validContinueDesktop: ContinueDesktopGridCols[] = ['default', 2, 3, 4, 5, 6];
    const validMobile: MobileGridCols[] = ['default', 1, 2, 3];
    return {
      desktopCols: validDesktop.includes(parsed.desktopCols as DesktopGridCols)
        ? (parsed.desktopCols as DesktopGridCols)
        : 'default',
      mobileCols: validMobile.includes(parsed.mobileCols as MobileGridCols)
        ? (parsed.mobileCols as MobileGridCols)
        : 'default',
      continueDesktopCols: validContinueDesktop.includes(parsed.continueDesktopCols as ContinueDesktopGridCols)
        ? (parsed.continueDesktopCols as ContinueDesktopGridCols)
        : 'default',
      continueMobileCols: validMobile.includes(parsed.continueMobileCols as MobileGridCols)
        ? (parsed.continueMobileCols as MobileGridCols)
        : 'default',
    };
  } catch {
    return DEFAULT_GRID_PREFS;
  }
}

const MOBILE_GRID_CLASS_MAP: Record<MobileGridCols, string> = {
  default: 'grid-cols-2 sm:grid-cols-3 gap-x-4 sm:gap-x-6 gap-y-6 sm:gap-y-8',
  1: 'grid-cols-1 gap-x-4 gap-y-7',
  2: 'grid-cols-2 gap-x-4 gap-y-6',
  3: 'grid-cols-3 gap-x-2.5 gap-y-5',
};

const DESKTOP_GRID_CLASS_MAP: Record<DesktopGridCols, string> = {
  default: 'md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 md:gap-x-6 md:gap-y-8',
  3: 'md:grid-cols-3 md:gap-x-7 md:gap-y-9',
  4: 'md:grid-cols-4 md:gap-x-6 md:gap-y-8',
  5: 'md:grid-cols-5 md:gap-x-5 md:gap-y-7',
  6: 'md:grid-cols-6 md:gap-x-4 md:gap-y-6',
  7: 'md:grid-cols-7 md:gap-x-3.5 md:gap-y-5',
  8: 'md:grid-cols-8 md:gap-x-3 md:gap-y-5',
};

export function getLibraryGridClasses(prefs: GridPrefs): string {
  return `grid ${MOBILE_GRID_CLASS_MAP[prefs.mobileCols]} ${DESKTOP_GRID_CLASS_MAP[prefs.desktopCols]}`;
}

const CONTINUE_MOBILE_GRID_MAP: Record<Exclude<MobileGridCols, 'default'>, string> = {
  1: 'grid-cols-1 gap-3.5',
  2: 'grid-cols-2 gap-3',
  3: 'grid-cols-3 gap-2.5',
};

const CONTINUE_DESKTOP_GRID_MAP: Record<ContinueDesktopGridCols, string> = {
  default: 'md:grid-cols-2 xl:grid-cols-3 md:gap-6',
  2: 'md:grid-cols-2 md:gap-6',
  3: 'md:grid-cols-3 md:gap-5',
  4: 'md:grid-cols-4 md:gap-4',
  5: 'md:grid-cols-5 md:gap-3.5',
  6: 'md:grid-cols-6 md:gap-3',
};

export function getContinueReadingLayout(prefs: GridPrefs): {
  containerClass: string;
  isMobileCarousel: boolean;
  compactCardDesktop: boolean;
  compactCardMobile: boolean;
  maxVisible: number;
} {
  const isMobileCarousel = prefs.continueMobileCols === 'default';
  const mobileBase = isMobileCarousel
    ? 'flex overflow-x-auto gap-4 snap-x snap-mandatory pt-1 pb-3 -mx-4 px-4 sm:mx-0 sm:px-0 md:grid md:overflow-visible md:pt-0 md:pb-0'
    : `grid ${CONTINUE_MOBILE_GRID_MAP[prefs.continueMobileCols as Exclude<MobileGridCols, 'default'>]}`;

  const desktopPart = CONTINUE_DESKTOP_GRID_MAP[prefs.continueDesktopCols];
  const maxVisible =
    prefs.continueDesktopCols === 'default' && prefs.continueMobileCols === 'default'
      ? 3
      : Math.max(4, (typeof prefs.continueDesktopCols === 'number' ? prefs.continueDesktopCols : 3) * 2);

  return {
    containerClass: `${mobileBase} ${desktopPart}`,
    isMobileCarousel,
    compactCardDesktop:
      prefs.continueDesktopCols !== 'default' && prefs.continueDesktopCols >= 4,
    compactCardMobile:
      prefs.continueMobileCols !== 'default' && prefs.continueMobileCols >= 2,
    maxVisible,
  };
}

export const DisplayPrefsContext = createContext<{
  enable3DEffects: boolean;
  gridPrefs: GridPrefs;
}>({
  enable3DEffects: false,
  gridPrefs: DEFAULT_GRID_PREFS,
});

export function useDisplayPrefs() {
  return useContext(DisplayPrefsContext);
}
