import { Check, Copy, RefreshCw, Share2, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { MobileInstallPrompt } from './components/MobileInstallPrompt.tsx';
import { Sidebar, type NavSection } from './components/Sidebar.tsx';
import { TopBar } from './components/TopBar.tsx';
import { usePWAInstall } from './hooks/usePWAInstall.ts';
import type { LanguageCode } from './i18n.ts';
import { translations } from './i18n.ts';
import type {
  AppTheme,
  AuthStatusResponse,
  Book,
  BookChapter,
  Bookmark,
  Collection,
  GridPrefs,
  LibrarySnapshot,
  Profile,
  PublicUser,
  ReadingProgress,
  ReadingStatus,
  ShareClaimResult,
  ShareScope,
} from './types.ts';
import { getAppUiFont, normalizeAppUiFontSize } from './utils/appFonts.ts';

const AuthorsView = lazy(() =>
  import('./components/CatalogViews.tsx').then((m) => ({ default: m.AuthorsView }))
);
const SeriesView = lazy(() =>
  import('./components/CatalogViews.tsx').then((m) => ({ default: m.SeriesView }))
);
const CollectionsView = lazy(() =>
  import('./components/CatalogViews.tsx').then((m) => ({ default: m.CollectionsView }))
);
const BookDetailModal = lazy(() =>
  import('./components/BookDetailModal.tsx').then((m) => ({ default: m.BookDetailModal }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView.tsx').then((m) => ({ default: m.SettingsView }))
);
const UploadBookModal = lazy(() =>
  import('./components/UploadBookModal.tsx').then((m) => ({ default: m.UploadBookModal }))
);
const UsersView = lazy(() =>
  import('./components/UsersView.tsx').then((m) => ({ default: m.UsersView }))
);
const WebReader = lazy(() =>
  import('./components/WebReader.tsx').then((m) => ({ default: m.WebReader }))
);
import { setClientAuthToken } from './utils/authToken.ts';
import {
  applyAutoThemeTokens,
  applyWindowFrameTheme,
  clearAutoThemeTokens,
  getSystemPrefersDark,
  getThemeMetaColor,
  isAppThemeDark,
} from './utils/autoTheme.ts';
import {
  DisplayPrefsContext,
  ENABLE_3D_KEY,
  GRID_PREFS_KEY,
  loadEnable3DEffects,
  loadGridPrefs,
} from './utils/displayPrefs.ts';
import { getBookProgress } from './utils/format.ts';

function detectInitialLanguage(): LanguageCode {
  const saved = localStorage.getItem('books_lang') || localStorage.getItem('webbooks_lang');
  if (saved === 'en' || saved === 'es' || saved === 'ru') return saved;
  if (typeof navigator !== 'undefined') {
    const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const locale of candidates) {
      const lower = String(locale || '').toLowerCase();
      if (lower.startsWith('ru')) return 'ru';
      if (lower.startsWith('es')) return 'es';
      if (lower.startsWith('en')) return 'en';
    }
  }
  return 'en';
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to textarea + execCommand when permissions policy or async gesture blocks Clipboard API
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const [snapshot, setSnapshot] = useState<LibrarySnapshot | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(() => {
    return localStorage.getItem('webbooks_token') || localStorage.getItem('books_token');
  });
  const [authUser, setAuthUser] = useState<PublicUser | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeSection, setActiveSection] = useState<NavSection>('library');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopPinned, setDesktopPinned] = useState<boolean>(() => {
    return localStorage.getItem('books_sidebar_pinned') !== 'false';
  });
  const [desktopSlideOpen, setDesktopSlideOpen] = useState(false);



  const THEME_SEQUENCE: AppTheme[] = [
    'auto',
    'light',
    'coffee',
    'sage',
    'apple',
    'dark',
    'monokai',
    'dracula',
    'nord',
    'midnight',
  ];

  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemPrefersDark());
  const [autoProbeTick, setAutoProbeTick] = useState(0);

  const [appTheme, setAppTheme] = useState<AppTheme>(() => {
    const saved = localStorage.getItem('webbooks_theme');
    if (
      saved === 'auto' ||
      saved === 'dark' ||
      saved === 'coffee' ||
      saved === 'sage' ||
      saved === 'apple' ||
      saved === 'monokai' ||
      saved === 'dracula' ||
      saved === 'nord' ||
      saved === 'midnight'
    ) {
      return saved;
    }
    return 'light';
  });

  const [enable3DEffects, setEnable3DEffects] = useState<boolean>(() => loadEnable3DEffects());
  const [gridPrefs, setGridPrefs] = useState<GridPrefs>(() => loadGridPrefs());

  const [appFontId, setAppFontId] = useState<string>(() => {
    return localStorage.getItem('books_app_font') || 'modern';
  });
  const [appFontSize, setAppFontSize] = useState<number>(() =>
    normalizeAppUiFontSize(localStorage.getItem('books_app_font_size'))
  );

  const [appName, setAppName] = useState<string>(() => {
    return localStorage.getItem('webbooks_app_name') || 'WebBooks';
  });

  const [lang, setLang] = useState<LanguageCode>(() => detectInitialLanguage());

  const [libraryFilter, setLibraryFilter] = useState<
    | { type: 'author'; value: string }
    | { type: 'series'; value: string }
    | { type: 'collection'; value: Collection }
    | null
  >(null);

  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [readingBookId, setReadingBookId] = useState<string | null>(null);
  const [loadingBookId, setLoadingBookId] = useState<string | null>(null);
  const loadedChapterBookIdsRef = useRef<Set<string>>(new Set());
  const lastSyncAtRef = useRef<number>(0);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const inFlightProgressWritesRef = useRef<number>(0);
  const lastProgressWriteAtRef = useRef<number>(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [uploadModalFiles, setUploadModalFiles] = useState<File[] | null>(null);
  const [uploadResetNonce, setUploadResetNonce] = useState(0);

  const [pendingShareToken, setPendingShareToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('share');
  });
  const [shareToast, setShareToast] = useState<{
    message: string;
    url?: string;
    copied?: boolean;
    tone: 'ok' | 'info' | 'err';
  } | null>(null);
  const claimingShareTokenRef = useRef<string | null>(null);

  const activeUserIdForPrompt =
    authUser && !mustChangePassword && snapshot ? authUser.id : undefined;
  const pwaInstall = usePWAInstall(activeUserIdForPrompt);

  const hasHistoryAnchorRef = useRef(false);
  const suppressNextPopRef = useRef(false);
  const backStateRef = useRef({
    readingBookId: null as string | null,
    uploadOpen: false,
    selectedBookId: null as string | null,
    mobileNavOpen: false,
    hasFilter: false,
    activeSection: 'library' as NavSection,
  });

  backStateRef.current = {
    readingBookId,
    uploadOpen: uploadModalFiles !== null,
    selectedBookId,
    mobileNavOpen,
    hasFilter: libraryFilter !== null,
    activeSection,
  };

  const hasSubLayer =
    Boolean(readingBookId) ||
    uploadModalFiles !== null ||
    Boolean(selectedBookId) ||
    mobileNavOpen ||
    libraryFilter !== null ||
    activeSection !== 'library';

  useEffect(() => {
    if (hasSubLayer && !hasHistoryAnchorRef.current) {
      window.history.pushState({ booksNavAnchor: true }, '');
      hasHistoryAnchorRef.current = true;
    } else if (!hasSubLayer && hasHistoryAnchorRef.current) {
      hasHistoryAnchorRef.current = false;
      suppressNextPopRef.current = true;
      window.history.back();
    }
  }, [hasSubLayer]);

  useEffect(() => {
    const onPopState = () => {
      if (suppressNextPopRef.current) {
        suppressNextPopRef.current = false;
        return;
      }
      const s = backStateRef.current;
      let handled = false;
      let stillHasLayers = false;

      if (s.readingBookId) {
        setReadingBookId(null);
        handled = true;
        stillHasLayers =
          s.uploadOpen ||
          Boolean(s.selectedBookId) ||
          s.mobileNavOpen ||
          s.hasFilter ||
          s.activeSection !== 'library';
      } else if (s.uploadOpen) {
        setUploadModalFiles(null);
        handled = true;
        stillHasLayers =
          Boolean(s.selectedBookId) ||
          s.mobileNavOpen ||
          s.hasFilter ||
          s.activeSection !== 'library';
      } else if (s.selectedBookId) {
        setSelectedBookId(null);
        handled = true;
        stillHasLayers = s.mobileNavOpen || s.hasFilter || s.activeSection !== 'library';
      } else if (s.mobileNavOpen) {
        setMobileNavOpen(false);
        handled = true;
        stillHasLayers = s.hasFilter || s.activeSection !== 'library';
      } else if (s.hasFilter) {
        setLibraryFilter(null);
        handled = true;
        stillHasLayers = s.activeSection !== 'library';
      } else if (s.activeSection !== 'library') {
        setActiveSection('library');
        handled = true;
        stillHasLayers = false;
      }

      if (handled && stillHasLayers) {
        window.history.pushState({ booksNavAnchor: true }, '');
        hasHistoryAnchorRef.current = true;
      } else {
        hasHistoryAnchorRef.current = false;
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleSelectLang = useCallback((nextLang: LanguageCode) => {
    setLang(nextLang);
    localStorage.setItem('books_lang', nextLang);
  }, []);

  const authHeaders = useCallback(
    (tokenOverride?: string | null): Record<string, string> => {
      const h: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BooksApp',
      };
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : authToken;
      if (effectiveToken) h.Authorization = `Bearer ${effectiveToken}`;
      return h;
    },
    [authToken]
  );

  const mergeSyncedSnapshot = useCallback((incoming: LibrarySnapshot, preserveRecentProgress: boolean) => {
    setSnapshot((prev) => {
      if (!prev) return incoming;
      const prevBookMap = new Map(prev.books.map((b) => [b.id, b]));
      const mergedBooks = incoming.books.map((book) => {
        const old = prevBookMap.get(book.id);
        if (
          old &&
          loadedChapterBookIdsRef.current.has(book.id) &&
          old.chapters.some((ch) => Boolean(ch.content && ch.content.length > 0)) &&
          !book.chapters.some((ch) => Boolean(ch.content && ch.content.length > 0))
        ) {
          return { ...book, chapters: old.chapters };
        }
        return book;
      });

      let mergedProgress = incoming.progress;
      if (preserveRecentProgress) {
        const keyOf = (p: ReadingProgress) => `${p.bookId}::${p.profileId}`;
        const mergedMap = new Map<string, ReadingProgress>();
        for (const p of incoming.progress) {
          mergedMap.set(keyOf(p), p);
        }
        for (const localP of prev.progress) {
          const k = keyOf(localP);
          const remoteP = mergedMap.get(k);
          const localTime = Date.parse(localP.lastReadAt || '') || 0;
          const remoteTime = remoteP ? Date.parse(remoteP.lastReadAt || '') || 0 : 0;
          if (!remoteP || localTime >= remoteTime) {
            mergedMap.set(k, localP);
          }
        }
        mergedProgress = Array.from(mergedMap.values());
      }

      return {
        ...incoming,
        books: mergedBooks,
        progress: mergedProgress,
      };
    });
  }, []);

  const syncSnapshot = useCallback(
    async (opts?: { tokenOverride?: string | null; force?: boolean; showSpinner?: boolean }) => {
      const force = Boolean(opts?.force);
      const showSpinner = Boolean(opts?.showSpinner);
      const effectiveToken = opts?.tokenOverride !== undefined ? opts.tokenOverride : authToken;

      if (!force && Date.now() - lastSyncAtRef.current < 1500) {
        (
          window as Window & {
            WebBooksSyncBridge?: { onSyncFinished?: () => void };
          }
        ).WebBooksSyncBridge?.onSyncFinished?.();
        return;
      }

      if (syncInFlightRef.current && !force) {
        return syncInFlightRef.current;
      }

      const run = async () => {
        if (showSpinner) setIsRefreshing(true);
        try {
          const headers: Record<string, string> = {
            'X-Requested-With': 'BooksApp',
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          };
          if (effectiveToken) headers.Authorization = `Bearer ${effectiveToken}`;

          const url = force ? `/api/snapshot?_ts=${Date.now()}` : '/api/snapshot';
          const snapRes = await fetch(url, {
            cache: 'no-store',
            credentials: 'include',
            headers,
          });
          if (snapRes.status === 401) {
            setAuthUser(null);
            setAuthToken(null);
            setSnapshot(null);
            return;
          }
          if (!snapRes.ok) throw new Error('Failed to load library');
          const data = (await snapRes.json()) as LibrarySnapshot;
          lastSyncAtRef.current = Date.now();
          const hasRecentLocalWrite =
            inFlightProgressWritesRef.current > 0 ||
            Date.now() - lastProgressWriteAtRef.current < 2000;
          mergeSyncedSnapshot(data, hasRecentLocalWrite);
          if (data.appName) setAppName(data.appName);
          setError('');
        } catch {
          if (showSpinner) {
            setShareToast({
              message: translations[lang].topbar.refreshSync,
              tone: 'err',
            });
          }
        } finally {
          if (showSpinner) setIsRefreshing(false);
          (
            window as Window & {
              WebBooksSyncBridge?: { onSyncFinished?: () => void };
            }
          ).WebBooksSyncBridge?.onSyncFinished?.();
        }
      };

      const promise = run().finally(() => {
        if (syncInFlightRef.current === promise) {
          syncInFlightRef.current = null;
        }
      });
      syncInFlightRef.current = promise;
      return promise;
    },
    [authToken, lang, mergeSyncedSnapshot]
  );

  const loadSnapshot = useCallback(
    async (tokenOverride?: string | null) => {
      await syncSnapshot({ tokenOverride, force: true });
    },
    [syncSnapshot]
  );

  const bootstrapAuthAndLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const meHeaders: Record<string, string> = { 'X-Requested-With': 'BooksApp' };
      if (authToken) {
        meHeaders.Authorization = `Bearer ${authToken}`;
      }
      const [statusRes, meRes, snapRes] = await Promise.all([
        fetch('/api/auth/status', { cache: 'no-store', credentials: 'include' }),
        fetch('/api/auth/me', { cache: 'no-store', credentials: 'include', headers: meHeaders }),
        fetch('/api/snapshot', { cache: 'no-store', credentials: 'include', headers: meHeaders }),
      ]);
      if (statusRes.ok) {
        const statusData = (await statusRes.json()) as AuthStatusResponse;
        setAuthStatus(statusData);
        if (statusData.appName) setAppName(statusData.appName);
      }
      if (meRes.ok) {
        const meData = (await meRes.json()) as { user: PublicUser };
        setAuthUser(meData.user);
        setMustChangePassword(Boolean(meData.user.mustChangePassword));
        if (!meData.user.mustChangePassword) {
          if (snapRes.ok) {
            const snapData = (await snapRes.json()) as LibrarySnapshot;
            loadedChapterBookIdsRef.current.clear();
            lastSyncAtRef.current = Date.now();
            setSnapshot(snapData);
            if (snapData.appName) setAppName(snapData.appName);
          } else if (snapRes.status === 401) {
            setAuthUser(null);
            setAuthToken(null);
            setSnapshot(null);
          } else {
            throw new Error('Failed to load library');
          }
        }
      } else {
        setAuthUser(null);
        setAuthToken(null);
        setSnapshot(null);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Books server');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void bootstrapAuthAndLibrary();
  }, [bootstrapAuthAndLibrary]);

  const isAuthenticatedReady = Boolean(authUser && !mustChangePassword && snapshot);
  const canPullToRefresh =
    isAuthenticatedReady &&
    !readingBookId &&
    !selectedBookId &&
    uploadModalFiles === null &&
    !mobileNavOpen;

  useEffect(() => {
    const win = window as Window & {
      __wbTriggerSync?: (force?: boolean, silent?: boolean) => void;
      WebBooksSyncBridge?: {
        setPullRefreshAllowed?: (allowed: boolean) => void;
      };
    };
    win.__wbTriggerSync = (force = false, silent = false) => {
      if (!isAuthenticatedReady) {
        void bootstrapAuthAndLibrary();
        return;
      }
      void syncSnapshot({
        force: Boolean(force),
        showSpinner: Boolean(force) && !silent,
      });
    };
    win.WebBooksSyncBridge?.setPullRefreshAllowed?.(canPullToRefresh);
    return () => {
      if (win.__wbTriggerSync) delete win.__wbTriggerSync;
    };
  }, [bootstrapAuthAndLibrary, canPullToRefresh, isAuthenticatedReady, syncSnapshot]);

  useEffect(() => {
    if (!isAuthenticatedReady) return;

    const triggerAutoSync = () => {
      if (document.visibilityState === 'visible') {
        void syncSnapshot({ force: false });
      }
    };
    const triggerOnlineSync = () => {
      void syncSnapshot({ force: true });
    };

    window.addEventListener('focus', triggerAutoSync);
    window.addEventListener('pageshow', triggerAutoSync);
    window.addEventListener('online', triggerOnlineSync);
    document.addEventListener('visibilitychange', triggerAutoSync);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        void syncSnapshot({ force: false });
      }
    }, 25000);

    return () => {
      window.removeEventListener('focus', triggerAutoSync);
      window.removeEventListener('pageshow', triggerAutoSync);
      window.removeEventListener('online', triggerOnlineSync);
      document.removeEventListener('visibilitychange', triggerAutoSync);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticatedReady, syncSnapshot]);

  useEffect(() => {
    const win = window as Window & { WebBooksSyncBridge?: unknown };
    if (!canPullToRefresh || Boolean(win.WebBooksSyncBridge)) {
      setPullDistance(0);
      return;
    }

    let startY: number | null = null;
    let startX = 0;
    let activePull = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || window.scrollY > 1) {
        startY = null;
        return;
      }
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      activePull = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startY === null || e.touches.length !== 1) return;
      if (window.scrollY > 1) {
        startY = null;
        activePull = 0;
        setPullDistance(0);
        return;
      }
      const dy = e.touches[0].clientY - startY;
      const dx = Math.abs(e.touches[0].clientX - startX);
      if (dy <= 0 || (activePull === 0 && dy < dx * 1.35)) {
        if (dy <= 0) {
          activePull = 0;
          setPullDistance(0);
        }
        return;
      }
      activePull = Math.min(96, dy * 0.48);
      setPullDistance(activePull);
    };

    const onTouchEnd = () => {
      if (activePull >= 64) {
        void syncSnapshot({ force: true, showSpinner: true });
      }
      startY = null;
      activePull = 0;
      setPullDistance(0);
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [canPullToRefresh, syncSnapshot]);

  useEffect(() => {
    setClientAuthToken(authToken);
    if (authToken) {
      localStorage.setItem('webbooks_token', authToken);
    } else {
      localStorage.removeItem('webbooks_token');
      localStorage.removeItem('books_token');
    }
  }, [authToken]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (appTheme !== 'auto') return;
    const refreshAccent = () => setAutoProbeTick((n) => n + 1);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshAccent();
    };
    window.addEventListener('focus', refreshAccent);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', refreshAccent);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [appTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const effectiveDark = appTheme === 'auto' ? systemDark : appTheme === 'dark';
    root.classList.toggle('dark', effectiveDark);
    root.classList.toggle('auto-theme', appTheme === 'auto');

    const nonDarkClasses: Array<Exclude<AppTheme, 'auto' | 'light' | 'dark'>> = [
      'coffee',
      'sage',
      'apple',
      'monokai',
      'dracula',
      'nord',
      'midnight',
    ];
    for (const cls of nonDarkClasses) {
      root.classList.toggle(cls, appTheme === cls);
    }

    if (appTheme === 'auto') {
      applyAutoThemeTokens(systemDark);
    } else {
      clearAutoThemeTokens();
    }

    if (!readingBookId) {
      applyWindowFrameTheme(
        getThemeMetaColor(appTheme, systemDark),
        isAppThemeDark(appTheme, systemDark)
      );
    }

    localStorage.setItem('webbooks_theme', appTheme);
  }, [appTheme, systemDark, autoProbeTick, readingBookId]);

  useEffect(() => {
    localStorage.setItem(ENABLE_3D_KEY, enable3DEffects ? 'true' : 'false');
  }, [enable3DEffects]);

  useEffect(() => {
    localStorage.setItem(GRID_PREFS_KEY, JSON.stringify(gridPrefs));
  }, [gridPrefs]);



  useEffect(() => {
    localStorage.setItem('books_sidebar_pinned', desktopPinned ? 'true' : 'false');
  }, [desktopPinned]);

  useEffect(() => {
    const preset = getAppUiFont(appFontId);
    const root = document.documentElement;
    root.style.setProperty('--font-sans', preset.sans);
    root.style.setProperty('--font-display', preset.display);
    localStorage.setItem('books_app_font', preset.id);
  }, [appFontId]);

  useEffect(() => {
    const normalized = normalizeAppUiFontSize(appFontSize);
    document.documentElement.style.fontSize = readingBookId ? '16px' : `${normalized}px`;
    localStorage.setItem('books_app_font_size', String(normalized));
  }, [appFontSize, readingBookId]);

  const openBookInReader = useCallback(
    async (book: Book) => {
      if (
        loadedChapterBookIdsRef.current.has(book.id) ||
        book.chapters.some((ch) => Boolean(ch.content && ch.content.length > 0))
      ) {
        loadedChapterBookIdsRef.current.add(book.id);
        setReadingBookId(book.id);
        return;
      }

      setLoadingBookId(book.id);
      try {
        const headers: Record<string, string> = { 'X-Requested-With': 'BooksApp' };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch(`/api/books/${encodeURIComponent(book.id)}/chapters`, {
          cache: 'no-store',
          credentials: 'include',
          headers,
        });
        if (!res.ok) {
          throw new Error('Failed to load book content');
        }
        const data = (await res.json()) as { bookId: string; chapters: BookChapter[] };
        loadedChapterBookIdsRef.current.add(book.id);
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                books: prev.books.map((b) =>
                  b.id === book.id ? { ...b, chapters: data.chapters } : b
                ),
              }
            : prev
        );
        setReadingBookId(book.id);
      } catch (err) {
        setShareToast({
          message: err instanceof Error ? err.message : 'Failed to open book',
          tone: 'err',
        });
      } finally {
        setLoadingBookId((cur) => (cur === book.id ? null : cur));
      }
    },
    [authToken]
  );

  useEffect(() => {
    const clean = appName.trim() || 'WebBooks';
    document.title = clean;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', clean);
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', clean);
    localStorage.setItem('webbooks_app_name', clean);
  }, [appName]);

  const handleSaveAppName = useCallback(
    async (nextName: string) => {
      const res = await fetch('/api/settings/app-name', {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ appName: nextName }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Failed to save application name');
      }
      const data = (await res.json()) as { appName: string };
      const resolvedName = data.appName || 'WebBooks';
      setAppName(resolvedName);
      setSnapshot((prev) => (prev ? { ...prev, appName: resolvedName } : prev));
      setAuthStatus((prev) => (prev ? { ...prev, appName: resolvedName } : prev));
    },
    [authHeaders]
  );

  const activeProfile = useMemo(() => {
    const pId = authUser?.profileId || snapshot?.profiles?.[0]?.id || 'profile-alex';
    const existing = snapshot?.profiles?.find(
      (p) => p.id === pId || p.id === authUser?.profileId || (authUser?.id && p.ownerId === authUser.id)
    );
    return {
      id: existing?.id || pId,
      name: existing?.name || authUser?.displayName || authUser?.username || 'Reader',
      avatarColor: existing?.avatarColor || '#2563EB',
      createdAt: existing?.createdAt || authUser?.createdAt || new Date().toISOString(),
      dailyGoalMinutes: existing?.dailyGoalMinutes || 30,
      ownerId: existing?.ownerId || authUser?.id,
    };
  }, [authUser, snapshot?.profiles]);

  const counts = useMemo(() => {
    if (!snapshot || !activeProfile) {
      return { books: 0, reading: 0, authors: 0, series: 0, collections: 0 };
    }
    const authorsSet = new Set(snapshot.books.map((b) => b.author));
    const seriesSet = new Set(snapshot.books.map((b) => b.series).filter(Boolean));
    const readingCount = snapshot.progress.filter(
      (p) =>
        (p.profileId === activeProfile.id || p.profileId === authUser?.profileId) &&
        p.status === 'reading'
    ).length;

    return {
      books: snapshot.books.length,
      reading: readingCount,
      authors: authorsSet.size,
      series: seriesSet.size,
      collections: snapshot.collections.length,
    };
  }, [snapshot, activeProfile, authUser?.profileId]);

  const displayedBooks = useMemo(() => {
    if (!snapshot) return [];
    if (!libraryFilter) return snapshot.books;
    if (libraryFilter.type === 'author') {
      return snapshot.books.filter((b) => b.author === libraryFilter.value);
    }
    if (libraryFilter.type === 'series') {
      return snapshot.books
        .filter((b) => b.series === libraryFilter.value)
        .sort((a, b) => (a.seriesIndex || 0) - (b.seriesIndex || 0));
    }
    return snapshot.books.filter((b) => b.collectionIds.includes(libraryFilter.value.id));
  }, [snapshot, libraryFilter]);

  const t = translations[lang];
  const sectionTitles: Record<NavSection, string> = {
    library: t.brand,
    reading: t.nav.reading,
    authors: t.nav.authors,
    series: t.nav.series,
    collections: t.nav.collections,
    users: t.nav.users,
    settings: t.nav.settings,
  };

  // =========================================================================
  // Server Mutations (Authenticated via 30-day HttpOnly cookie + Bearer)
  // =========================================================================
  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'BooksApp' },
      });
    } finally {
      loadedChapterBookIdsRef.current.clear();
      setLoadingBookId(null);
      setAuthToken(null);
      setAuthUser(null);
      setMustChangePassword(false);
      setSnapshot(null);
      setSelectedBookId(null);
      setReadingBookId(null);
      setUploadModalFiles(null);

      setActiveSection('library');
    }
  };

  const handleUploadBook = async (payload: {
    filename: string;
    base64: string;
    title?: string;
    author?: string;
    series?: string;
    collectionIds?: string[];
  }) => {
    const res = await fetch('/api/books/upload', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      throw new Error(err.error || 'Upload failed');
    }
    const { book } = (await res.json()) as { book: Book };
    setSnapshot((prev) =>
      prev ? { ...prev, books: [book, ...prev.books.filter((b) => b.id !== book.id)] } : prev
    );
    setActiveSection('library');
    setLibraryFilter(null);
    setSearchQuery('');
    setUploadResetNonce((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveMetadata = async (
    bookId: string,
    updates: Partial<Book> & { coverBase64?: string }
  ) => {
    const res = await fetch(`/api/books/${bookId}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify(updates),
    });
    if (!res.ok) return;
    const { book } = (await res.json()) as { book: Book };
    setSnapshot((prev) =>
      prev ? { ...prev, books: prev.books.map((b) => (b.id === bookId ? book : b)) } : prev
    );
  };

  const handleImportCoverUrl = async (bookId: string, url: string, fallbackBase64?: string) => {
    const res = await fetch(`/api/books/${bookId}/import-cover-url`, {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ url, fallbackBase64 }),
    });
    if (!res.ok) return;
    const { book } = (await res.json()) as { book: Book };
    setSnapshot((prev) =>
      prev ? { ...prev, books: prev.books.map((b) => (b.id === bookId ? book : b)) } : prev
    );
  };

  const handleExtractBookCover = async (bookId: string): Promise<Book | null> => {
    const res = await fetch(`/api/books/${bookId}/extract-cover`, {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'NO_EMBEDDED_COVER');
    }
    const { book } = (await res.json()) as { book: Book };
    setSnapshot((prev) =>
      prev ? { ...prev, books: prev.books.map((b) => (b.id === bookId ? book : b)) } : prev
    );
    return book;
  };

  const handleDeleteBook = async (bookId: string) => {
    const res = await fetch(`/api/books/${bookId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    });
    if (!res.ok) return;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            books: prev.books.filter((b) => b.id !== bookId),
            progress: prev.progress.filter((p) => p.bookId !== bookId),
          }
        : prev
    );
  };

  const handleUpdateProgress = async (payload: {
    bookId: string;
    percentage: number;
    status?: ReadingStatus;
    currentChapterIndex?: number;
    chapterProgressFraction?: number;
    elapsedDeltaSeconds?: number;
    bookmarks?: Bookmark[];
  }) => {
    if (!activeProfile) return;
    setSnapshot((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const idx = prev.progress.findIndex(
        (p) =>
          p.bookId === payload.bookId &&
          (p.profileId === activeProfile.id || p.profileId === authUser?.profileId)
      );
      const nextProgress = [...prev.progress];
      const pct = Math.max(0, Math.min(100, Math.round(payload.percentage)));
      const status: ReadingStatus =
        payload.status || (pct >= 100 ? 'finished' : pct > 0 ? 'reading' : 'unread');
      if (idx >= 0) {
        const cur = nextProgress[idx];
        nextProgress[idx] = {
          ...cur,
          percentage: pct,
          status,
          currentChapterIndex: payload.currentChapterIndex ?? cur.currentChapterIndex,
          chapterProgressFraction:
            payload.chapterProgressFraction !== undefined
              ? payload.chapterProgressFraction
              : cur.chapterProgressFraction,
          elapsedSeconds: cur.elapsedSeconds + (payload.elapsedDeltaSeconds || 0),
          lastReadAt: now,
          bookmarks: payload.bookmarks !== undefined ? payload.bookmarks : cur.bookmarks,
        };
      } else {
        nextProgress.push({
          bookId: payload.bookId,
          profileId: activeProfile.id,
          percentage: pct,
          status,
          currentChapterIndex: payload.currentChapterIndex || 0,
          chapterProgressFraction: payload.chapterProgressFraction,
          elapsedSeconds: payload.elapsedDeltaSeconds || 0,
          startedAt: now,
          lastReadAt: now,
          bookmarks: payload.bookmarks || [],
        });
      }
      return { ...prev, progress: nextProgress };
    });

    inFlightProgressWritesRef.current += 1;
    lastProgressWriteAtRef.current = Date.now();
    try {
      const res = await fetch('/api/progress', {
        method: 'PUT',
        credentials: 'include',
        keepalive: true,
        headers: authHeaders(),
        body: JSON.stringify({
          ...payload,
          profileId: activeProfile.id,
        }),
      });
      if (!res.ok) return;
      const { progress } = (await res.json()) as { progress: ReadingProgress };
      setSnapshot((prev) => {
        if (!prev) return prev;
        const idx = prev.progress.findIndex(
          (p) =>
            p.bookId === progress.bookId &&
            (p.profileId === progress.profileId || p.profileId === activeProfile.id)
        );
        const nextProgress = [...prev.progress];
        if (idx >= 0) nextProgress[idx] = progress;
        else nextProgress.push(progress);
        return { ...prev, progress: nextProgress };
      });
    } catch {
      // background flush fallback
    } finally {
      inFlightProgressWritesRef.current = Math.max(0, inFlightProgressWritesRef.current - 1);
      lastProgressWriteAtRef.current = Date.now();
    }
  };

  const handleCreateCollection = async (
    name: string,
    description: string,
    coverBase64?: string
  ) => {
    const res = await fetch('/api/collections', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ name, description, coverBase64 }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to create collection');
    }
    const { collection } = (await res.json()) as { collection: Collection };
    setSnapshot((prev) =>
      prev ? { ...prev, collections: [...prev.collections, collection] } : prev
    );
  };

  const handleUpdateCollection = async (
    id: string,
    updates: { name: string; description: string; coverBase64?: string; coverUrl?: string }
  ) => {
    const res = await fetch(`/api/collections/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to save collection');
    }
    const { collection } = (await res.json()) as { collection: Collection };
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            collections: prev.collections.map((c) => (c.id === id ? collection : c)),
          }
        : prev
    );
  };

  const handleDeleteCollection = async (id: string) => {
    const res = await fetch(`/api/collections/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    });
    if (!res.ok) return;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            collections: prev.collections.filter((c) => c.id !== id),
            books: prev.books.map((b) => ({
              ...b,
              collectionIds: b.collectionIds.filter((cid) => cid !== id),
            })),
          }
        : prev
    );
  };

  const handleResetStats = async () => {
    if (!activeProfile) return;
    const res = await fetch('/api/progress/reset', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ profileId: activeProfile.id }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { progress: ReadingProgress[] };
    setSnapshot((prev) => (prev ? { ...prev, progress: data.progress } : prev));
  };



  const handleWipeLibrary = async () => {
    const res = await fetch('/api/library/wipe', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ confirm: 'WIPE_ALL' }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to clear library');
    }
    const wiped = (await res.json()) as LibrarySnapshot;
    loadedChapterBookIdsRef.current.clear();
    setLoadingBookId(null);
    setSnapshot(wiped);

    setLibraryFilter(null);
    setSelectedBookId(null);
    setReadingBookId(null);
  };

  useEffect(() => {
    if (!shareToast || shareToast.tone === 'err' || shareToast.copied === false) return;
    const timer = window.setTimeout(() => setShareToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [shareToast]);

  const handleCreateShareLink = useCallback(
    async (scope: ShareScope, value: string, label?: string): Promise<string | null> => {
      try {
        const res = await fetch('/api/shares', {
          method: 'POST',
          credentials: 'include',
          headers: authHeaders(),
          body: JSON.stringify({ scope, value }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          setShareToast({
            message: errData.error || translations[lang].share.createError,
            tone: 'err',
          });
          return null;
        }
        const data = (await res.json()) as { sharePath: string };
        const fullUrl = `${window.location.origin}${data.sharePath}`;
        const copied = await copyTextToClipboard(fullUrl);
        const curT = translations[lang];
        setShareToast({
          message: copied
            ? label
              ? `${curT.share.copiedToast} — ${label}`
              : curT.share.copiedToast
            : label
            ? `${curT.share.manualCopyHint} ${label}`
            : curT.share.manualCopyHint,
          url: fullUrl,
          copied,
          tone: copied ? 'ok' : 'info',
        });
        return fullUrl;
      } catch {
        setShareToast({
          message: translations[lang].share.createError,
          tone: 'err',
        });
        return null;
      }
    },
    [authHeaders, lang]
  );

  useEffect(() => {
    if (!pendingShareToken || !authUser || mustChangePassword || !snapshot) return;
    if (claimingShareTokenRef.current === pendingShareToken) return;
    claimingShareTokenRef.current = pendingShareToken;
    const tokenToClaim = pendingShareToken;

    const claim = async () => {
      try {
        const res = await fetch(`/api/shares/${encodeURIComponent(tokenToClaim)}/claim`, {
          method: 'POST',
          credentials: 'include',
          headers: authHeaders(),
        });
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('share');
        window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);

        if (!res.ok) {
          setShareToast({
            message: translations[lang].share.claimedError,
            tone: 'err',
          });
          return;
        }

        const result = (await res.json()) as ShareClaimResult;
        loadedChapterBookIdsRef.current.clear();
        setSnapshot(result.snapshot);
        const curT = translations[lang];
        if (result.addedCount > 0) {
          setShareToast({
            message: curT.share.claimedAdded
              .replace('{count}', String(result.addedCount))
              .replace('{label}', result.label),
            tone: 'ok',
          });
        } else {
          setShareToast({
            message: curT.share.claimedAlreadyHas.replace('{label}', result.label),
            tone: 'info',
          });
        }
      } catch {
        setShareToast({
          message: translations[lang].share.claimedError,
          tone: 'err',
        });
      } finally {
        claimingShareTokenRef.current = null;
        setPendingShareToken(null);
      }
    };

    void claim();
  }, [pendingShareToken, authUser, mustChangePassword, snapshot, authHeaders, lang]);

  const handleExportFullBackup = async () => {
    const headers: Record<string, string> = { 'X-Requested-With': 'BooksApp' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch('/api/backup/export', {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to export backup archive');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `books-full-backup-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreFullBackup = async (file: File) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/zip',
      'X-Requested-With': 'BooksApp',
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch('/api/backup/restore', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: file,
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to restore backup archive');
    }
    const data = (await res.json()) as {
      ok: boolean;
      counts: { books: number; users: number; collections: number; files: number };
      snapshot: LibrarySnapshot;
    };
    loadedChapterBookIdsRef.current.clear();
    setLoadingBookId(null);
    setSnapshot(data.snapshot);
    setAppName(data.snapshot.appName || 'WebBooks');
    setLibraryFilter(null);
    setSelectedBookId(null);
    setReadingBookId(null);

    return data.counts;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--t-bg)]">
        <div className="space-y-3 text-center">
          <div className="h-6 w-6 rounded-full border-2 border-[var(--t-text)] border-t-transparent animate-spin mx-auto" />
          <div className="text-xs font-medium text-[var(--t-text-muted)]">
            {appName}
          </div>
        </div>
      </div>
    );
  }

  if (error || !authStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--t-bg)]">
        <div className="max-w-md rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] p-6 text-center space-y-3">
          <h1 className="font-display text-lg font-semibold text-[var(--t-text)]">
            Unable to connect to {appName}
          </h1>
          <p className="text-sm text-[var(--t-text-muted)]">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void bootstrapAuthAndLibrary()}
            className="px-4 py-2 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Strictly closed page until authenticated & initial admin password configured
  const needsFirstStartAdmin = !authStatus.adminConfigured && !authStatus.envAdminOverride;
  if (needsFirstStartAdmin || !authUser || mustChangePassword) {
    return (
      <AuthGate
        authStatus={authStatus}
        mustChangeUser={mustChangePassword ? authUser : null}
        authToken={authToken}
        onAuthenticated={async (token, user, mustChange) => {
          setAuthToken(token);
          setAuthUser(user);
          setMustChangePassword(mustChange);
          setAuthStatus((prev) =>
            prev
              ? { ...prev, adminConfigured: true }
              : { adminConfigured: true, envAdminOverride: false, userCount: 1, appName }
          );

          if (!mustChange) {
            await loadSnapshot(token);
          }
        }}
        onPasswordChanged={async (user, refreshedToken) => {
          const effectiveToken = refreshedToken || authToken;
          if (refreshedToken) setAuthToken(refreshedToken);
          setAuthUser(user);
          setMustChangePassword(false);
          await loadSnapshot(effectiveToken);
        }}
        lang={lang}
        onSetLang={handleSelectLang}
        appName={appName}
      />
    );
  }

  if (!snapshot || !activeProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--t-bg)]">
        <div className="h-6 w-6 rounded-full border-2 border-[var(--t-text)] border-t-transparent animate-spin" />
      </div>
    );
  }

  const selectedBook = selectedBookId
    ? snapshot.books.find((b) => b.id === selectedBookId) || null
    : null;
  const readingBook = readingBookId
    ? snapshot.books.find((b) => b.id === readingBookId) || null
    : null;

  return (
    <DisplayPrefsContext.Provider value={{ enable3DEffects, gridPrefs }}>
      <div className="min-h-screen flex bg-[var(--t-bg)] text-[var(--t-text)]">
        <Sidebar
          activeSection={activeSection}
          onSelectSection={(sec) => {
            setActiveSection(sec);
            if (sec !== 'library') setLibraryFilter(null);
          }}
          activeProfile={activeProfile}
          authUser={authUser}
          onOpenUpload={() => setUploadModalFiles([])}
          onSignOut={() => void handleSignOut()}
          counts={counts}
          lang={lang}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          desktopPinned={desktopPinned}
          onToggleDesktopPin={() => {
            setDesktopPinned((prev) => {
              const next = !prev;
              setDesktopSlideOpen(false);
              return next;
            });
          }}
          desktopSlideOpen={desktopSlideOpen}
          onSetDesktopSlideOpen={setDesktopSlideOpen}
          appName={appName}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <TopBar
            title={sectionTitles[activeSection]}
            searchQuery={searchQuery}
            onSearchChange={(q) => {
              setSearchQuery(q);
              if (q && activeSection !== 'library' && activeSection !== 'reading') {
                setActiveSection('library');
              }
            }}
            onOpenUpload={() => setUploadModalFiles([])}
            appTheme={appTheme}
            onToggleTheme={() =>
              setAppTheme((prev) => {
                const idx = THEME_SEQUENCE.indexOf(prev);
                return THEME_SEQUENCE[(idx + 1) % THEME_SEQUENCE.length];
              })
            }
            onRefresh={() => void syncSnapshot({ force: true, showSpinner: true })}
            isRefreshing={isRefreshing}
            onOpenMobileNav={() => setMobileNavOpen(true)}
            desktopPinned={desktopPinned}
            onOpenDesktopSlide={() => setDesktopSlideOpen((o) => !o)}
            lang={lang}
          />

          {pullDistance > 10 && (
            <div
              aria-hidden="true"
              className="fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none transition-transform"
              style={{ top: `${Math.min(76, 12 + pullDistance * 0.6)}px` }}
            >
              <div className="h-9 w-9 rounded-full border border-[var(--t-border)] bg-[var(--t-surface)] shadow-lg flex items-center justify-center text-[var(--t-text)]">
                <RefreshCw
                  className={`h-4 w-4 ${pullDistance >= 64 ? 'animate-spin' : ''}`}
                  style={
                    pullDistance < 64
                      ? { transform: `rotate(${Math.round(pullDistance * 4)}deg)` }
                      : undefined
                  }
                />
              </div>
            </div>
          )}

          <main className="flex-1">
            <Suspense
              fallback={
                <div className="p-8 flex items-center justify-center">
                  <div className="h-5 w-5 rounded-full border-2 border-[var(--t-text)] border-t-transparent animate-spin" />
                </div>
              }
            >
              {(activeSection === 'library' || activeSection === 'reading') && (
                <LibraryView
                  books={displayedBooks}
                  progress={snapshot.progress}
                  activeProfileId={activeProfile.id}
                  searchQuery={searchQuery}
                  onlyReading={activeSection === 'reading'}
                  resetSignal={uploadResetNonce}
                  gridPrefs={gridPrefs}
                  filterBanner={
                    libraryFilter
                      ? {
                          label:
                            libraryFilter.type === 'collection'
                              ? `${t.nav.collections}: ${libraryFilter.value.name}`
                              : libraryFilter.type === 'author'
                              ? `${t.nav.authors}: ${libraryFilter.value}`
                              : `${t.nav.series}: ${libraryFilter.value}`,
                          onClear: () => setLibraryFilter(null),
                        }
                      : undefined
                  }
                  onOpenBook={(book) => setSelectedBookId(book.id)}
                  onReadBook={(book) => void openBookInReader(book)}
                  onOpenUpload={() => setUploadModalFiles([])}
                  onDropFiles={(fileList) => setUploadModalFiles(Array.from(fileList))}
                  lang={lang}
                />
              )}

              {activeSection === 'authors' && (
                <AuthorsView
                  books={snapshot.books}
                  onSelectAuthor={(author) => {
                    setLibraryFilter({ type: 'author', value: author });
                    setActiveSection('library');
                  }}
                  onShareScope={handleCreateShareLink}
                  lang={lang}
                />
              )}

              {activeSection === 'series' && (
                <SeriesView
                  books={snapshot.books}
                  progress={snapshot.progress}
                  activeProfileId={activeProfile.id}
                  onSelectSeries={(series) => {
                    setLibraryFilter({ type: 'series', value: series });
                    setActiveSection('library');
                  }}
                  onOpenBook={(book) => setSelectedBookId(book.id)}
                  onShareScope={handleCreateShareLink}
                  lang={lang}
                />
              )}

              {activeSection === 'collections' && (
                <CollectionsView
                  collections={snapshot.collections}
                  books={snapshot.books}
                  currentUser={authUser}
                  onCreateCollection={handleCreateCollection}
                  onUpdateCollection={handleUpdateCollection}
                  onDeleteCollection={handleDeleteCollection}
                  onSelectCollection={(col) => {
                    setLibraryFilter({ type: 'collection', value: col });
                    setActiveSection('library');
                  }}
                  onShareScope={handleCreateShareLink}
                  lang={lang}
                />
              )}

              {activeSection === 'users' && authUser.role === 'admin' && (
                <UsersView
                  authToken={authToken}
                  currentUser={authUser}
                  onUserCreated={() => loadSnapshot(null)}
                  lang={lang}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  books={snapshot.books}
                  progress={snapshot.progress}
                  activeProfile={activeProfile}
                  appTheme={appTheme}
                  onSetTheme={setAppTheme}
                  lang={lang}
                  onSetLang={handleSelectLang}
                  appFontId={appFontId}
                  onSetAppFont={setAppFontId}
                  appFontSize={appFontSize}
                  onSetAppFontSize={(sz) => setAppFontSize(normalizeAppUiFontSize(sz))}
                  enable3DEffects={enable3DEffects}
                  onSetEnable3DEffects={setEnable3DEffects}
                  gridPrefs={gridPrefs}
                  onSetGridPrefs={setGridPrefs}
                  onResetStats={handleResetStats}
                  onWipeLibrary={handleWipeLibrary}
                  appName={appName}
                  onSaveAppName={handleSaveAppName}
                  onExportFullBackup={handleExportFullBackup}
                  onRestoreFullBackup={handleRestoreFullBackup}
                  isAdmin={authUser.role === 'admin'}
                  pwaInstall={{
                    isMobile: pwaInstall.isMobile,
                    isInstalled: pwaInstall.isInstalled,
                    hasNativePrompt: pwaInstall.hasNativePrompt,
                    isIOS: pwaInstall.isIOS,
                    showGuide: pwaInstall.showGuide,
                    onInstall: () => void pwaInstall.triggerInstall(),
                  }}
                />
              )}
            </Suspense>
          </main>
        </div>

        {selectedBook && (
          <Suspense fallback={null}>
            <BookDetailModal
              book={selectedBook}
              progress={getBookProgress(
                snapshot.progress,
                selectedBook.id,
                activeProfile.id,
                authUser?.profileId
              )}
              collections={snapshot.collections}
              currentUser={authUser}
              onClose={() => setSelectedBookId(null)}
              onReadNow={(book) => {
                setSelectedBookId(null);
                void openBookInReader(book);
              }}
              onSaveMetadata={handleSaveMetadata}
              onImportCoverUrl={handleImportCoverUrl}
              onExtractCoverFromBook={handleExtractBookCover}
              onUpdateProgress={(bookId, percentage, status) =>
                handleUpdateProgress({ bookId, percentage, status })
              }
              onDeleteBook={handleDeleteBook}
              onShareBook={(bookId) => handleCreateShareLink('book', bookId, selectedBook.title)}
              lang={lang}
            />
          </Suspense>
        )}

        {loadingBookId && !readingBook && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/45 backdrop-blur-xs">
            <div className="rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] px-5 py-4 shadow-xl flex items-center gap-3">
              <div className="h-5 w-5 rounded-full border-2 border-[var(--t-text)] border-t-transparent animate-spin shrink-0" />
              <span className="text-sm font-medium text-[var(--t-text)]">
                {snapshot.books.find((b) => b.id === loadingBookId)?.title || appName}
              </span>
            </div>
          </div>
        )}

        {readingBook && (
          <Suspense
            fallback={
              <div className="fixed inset-0 z-[75] flex items-center justify-center bg-[var(--t-bg)]">
                <div className="h-6 w-6 rounded-full border-2 border-[var(--t-text)] border-t-transparent animate-spin" />
              </div>
            }
          >
            <WebReader
              book={readingBook}
              progress={getBookProgress(
                snapshot.progress,
                readingBook.id,
                activeProfile.id,
                authUser?.profileId
              )}
              onSaveProgress={handleUpdateProgress}
              onExit={() => {
                setReadingBookId(null);
                window.setTimeout(() => {
                  void syncSnapshot({ force: false });
                }, 400);
              }}
              lang={lang}
              enable3DEffects={enable3DEffects}
            />
          </Suspense>
        )}

        {uploadModalFiles !== null && (
          <Suspense fallback={null}>
            <UploadBookModal
              collections={snapshot.collections}
              initialFiles={uploadModalFiles}
              onUpload={handleUploadBook}
              onClose={() => setUploadModalFiles(null)}
              lang={lang}
            />
          </Suspense>
        )}

        {!readingBook && (
          <MobileInstallPrompt
            visible={pwaInstall.showFirstLaunchPrompt}
            isIOS={pwaInstall.isIOS}
            isMobile={pwaInstall.isMobile}
            hasNativePrompt={pwaInstall.hasNativePrompt}
            showGuide={pwaInstall.showGuide}
            onInstall={() => void pwaInstall.triggerInstall()}
            onDismiss={pwaInstall.dismissPrompt}
            lang={lang}
            appName={appName}
          />
        )}

        {shareToast && (
          <div className="fixed top-4 right-4 z-[80] max-w-md w-[calc(100vw-2rem)]">
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-4 py-3 shadow-2xl space-y-2.5 text-xs ${
                shareToast.tone === 'err'
                  ? 'bg-red-50 dark:bg-red-950 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
                  : 'bg-[var(--t-surface)] border-[var(--t-border)] text-[var(--t-text)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {shareToast.tone === 'ok' ? (
                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Share2 className="h-4 w-4 text-[var(--t-text-muted)] shrink-0" />
                  )}
                  <span className="font-medium leading-snug break-words">{shareToast.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShareToast(null)}
                  aria-label={t.share.dismiss}
                  className="p-1 rounded-md text-[var(--t-text-muted)] hover:text-[var(--t-text)] shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {shareToast.url && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareToast.url}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label={t.bookModal.shareLink}
                    className="h-8 px-2.5 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-[11px] font-mono text-[var(--t-text-secondary)] flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(shareToast.url || '');
                      setShareToast((prev) =>
                        prev
                          ? {
                              ...prev,
                              copied: ok,
                              tone: ok ? 'ok' : prev.tone,
                              message: ok ? t.share.copiedToast : prev.message,
                            }
                          : null
                      );
                    }}
                    className="h-8 px-3 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                  >
                    {shareToast.copied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {t.share.copyBtn}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DisplayPrefsContext.Provider>
  );
}
