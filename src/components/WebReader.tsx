import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  FileText,
  List,
  Maximize2,
  Minimize2,
  Plus,
  Sliders,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type { Book, Bookmark, ReadingProgress, ReadingStatus } from '../types.ts';
import {
  applyWindowFrameTheme,
  getAutoReaderCssVars,
  getAutoReaderHexColors,
  getSystemPrefersDark,
} from '../utils/autoTheme.ts';
import { useDisplayPrefs } from '../utils/displayPrefs.ts';

const BUILTIN_READER_FONTS: Array<{ id: string; name: string; family: string }> = [
  { id: 'georgia', name: 'Georgia', family: 'Georgia, "Times New Roman", serif' },
  { id: 'charter', name: 'Charter', family: '"Charter", "Bitstream Charter", Georgia, serif' },
  { id: 'palatino', name: 'Palatino', family: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif' },
  { id: 'times', name: 'Times New Roman', family: '"Times New Roman", Times, serif' },
  { id: 'sans', name: 'System Sans', family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  { id: 'mono', name: 'System Mono', family: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
];

interface WebReaderProps {
  book: Book;
  progress?: ReadingProgress;
  enable3DEffects?: boolean;
  onSaveProgress: (payload: {
    bookId: string;
    percentage: number;
    status?: ReadingStatus;
    currentChapterIndex: number;
    chapterProgressFraction?: number;
    elapsedDeltaSeconds?: number;
    bookmarks?: Bookmark[];
  }) => Promise<void>;
  onExit: () => void;
  lang: LanguageCode;
}

type ReaderTheme =
  | 'auto'
  | 'paper'
  | 'sepia'
  | 'sage'
  | 'apple'
  | 'eink'
  | 'dark'
  | 'monokai'
  | 'dracula'
  | 'nord'
  | 'midnight';
type SpreadMode = 'single' | 'double';
type FlipMode = 'flipbook' | 'slide' | 'fade' | 'instant' | 'scroll';
type TextAlign = 'left' | 'justify';

const VALID_READER_THEMES: ReadonlySet<string> = new Set([
  'auto',
  'paper',
  'sepia',
  'sage',
  'apple',
  'eink',
  'dark',
  'monokai',
  'dracula',
  'nord',
  'midnight',
]);

function normalizeReaderTheme(val: unknown): ReaderTheme {
  return typeof val === 'string' && VALID_READER_THEMES.has(val)
    ? (val as ReaderTheme)
    : 'paper';
}

const READER_PREFS_KEY = 'webbooks_reader_prefs_v4';
const LEGACY_V3_PREFS_KEY = 'webbooks_reader_prefs_v3';
const LEGACY_READER_PREFS_KEY = 'webbooks_reader_prefs_v2';

const MIN_SIDE_MARGIN = 30;
const DEFAULT_DESKTOP_MARGIN = 50;
const DEFAULT_MOBILE_MARGIN = 32;

interface ReaderPrefs {
  theme: ReaderTheme;
  spreadMode: SpreadMode;
  flipMode: FlipMode;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  sideMargin: number;
  sideMarginMobile: number;
  verticalPadding: number;
  paraSpacing: number;
  textAlign: TextAlign;
}

interface PageParagraph {
  text: string;
  continued?: boolean;
}

interface MeasuredPage {
  showHeader: boolean;
  paragraphs: PageParagraph[];
  charStart?: number;
  charEnd?: number;
}

interface FlipAnimState {
  id: number;
  dir: 'next' | 'prev';
  isDouble: boolean;
  fromPages: MeasuredPage[];
  fromPageIndex: number;
  fromChapterIndex: number;
  fromChapterTitle: string;
  fromChapterCharTotal?: number;
}

function measureFittingWords(
  scratchP: HTMLParagraphElement,
  words: string[],
  maxHeight: number
): number {
  if (words.length === 0 || maxHeight <= 0) return 0;
  scratchP.textContent = words.join(' ');
  if (scratchP.offsetHeight <= maxHeight) return words.length;

  let low = 1;
  let high = words.length;
  let best = 0;
  while (low <= high) {
    const mid = (low + high) >> 1;
    scratchP.textContent = words.slice(0, mid).join(' ');
    if (scratchP.offsetHeight <= maxHeight) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}

export function WebReader({
  book,
  progress,
  enable3DEffects: enable3DProp,
  onSaveProgress,
  onExit,
  lang,
}: WebReaderProps) {
  const t = translations[lang];
  const { enable3DEffects: context3D } = useDisplayPrefs();
  const allow3D = enable3DProp ?? context3D;

  const [prefs, setPrefs] = useState<ReaderPrefs>(() => {
    try {
      const savedV4 = localStorage.getItem(READER_PREFS_KEY);
      if (savedV4) {
        const parsed = JSON.parse(savedV4) as Partial<ReaderPrefs>;
        return {
          theme: normalizeReaderTheme(parsed.theme),
          spreadMode: parsed.spreadMode || 'single',
          flipMode: parsed.flipMode || 'flipbook',
          fontFamily: parsed.fontFamily || BUILTIN_READER_FONTS[0].family,
          fontSize: parsed.fontSize || 18,
          lineHeight: parsed.lineHeight || 1.7,
          sideMargin: Math.max(MIN_SIDE_MARGIN, Number(parsed.sideMargin) || DEFAULT_DESKTOP_MARGIN),
          sideMarginMobile: Math.max(
            MIN_SIDE_MARGIN,
            Number(parsed.sideMarginMobile) || DEFAULT_MOBILE_MARGIN
          ),
          verticalPadding: parsed.verticalPadding || 24,
          paraSpacing: parsed.paraSpacing || 16,
          textAlign: parsed.textAlign || 'left',
        };
      }
      const savedLegacy =
        localStorage.getItem(LEGACY_V3_PREFS_KEY) || localStorage.getItem(LEGACY_READER_PREFS_KEY);
      if (savedLegacy) {
        const parsed = JSON.parse(savedLegacy) as Partial<ReaderPrefs>;
        return {
          theme: normalizeReaderTheme(parsed.theme),
          spreadMode: parsed.spreadMode || 'single',
          flipMode: parsed.flipMode === 'scroll' || parsed.flipMode === 'fade' || parsed.flipMode === 'instant' ? parsed.flipMode : 'flipbook',
          fontFamily: parsed.fontFamily || BUILTIN_READER_FONTS[0].family,
          fontSize: parsed.fontSize || 18,
          lineHeight: parsed.lineHeight || 1.7,
          sideMargin: DEFAULT_DESKTOP_MARGIN,
          sideMarginMobile: DEFAULT_MOBILE_MARGIN,
          verticalPadding: parsed.verticalPadding || 24,
          paraSpacing: parsed.paraSpacing || 16,
          textAlign: parsed.textAlign || 'left',
        };
      }
    } catch {
      // ignore
    }
    return {
      theme: 'paper',
      spreadMode: 'single',
      flipMode: 'flipbook',
      fontFamily: BUILTIN_READER_FONTS[0].family,
      fontSize: 18,
      lineHeight: 1.7,
      sideMargin: DEFAULT_DESKTOP_MARGIN,
      sideMarginMobile: DEFAULT_MOBILE_MARGIN,
      verticalPadding: 24,
      paraSpacing: 16,
      textAlign: 'left',
    };
  });

  const effectiveFlipMode: FlipMode =
    !allow3D && prefs.flipMode === 'flipbook' ? 'slide' : prefs.flipMode;

  const totalChapters = Math.max(1, book.chapters.length);
  const chapterCharLengths = useMemo(
    () => book.chapters.map((ch) => Math.max(1, (ch.content || '').trim().length)),
    [book.chapters]
  );
  const chapterWeights = useMemo(() => {
    const total = Math.max(1, chapterCharLengths.reduce((sum, len) => sum + len, 0));
    let acc = 0;
    return chapterCharLengths.map((len) => {
      const start = acc / total;
      const fraction = len / total;
      acc += len;
      return { start, end: acc / total, fraction };
    });
  }, [chapterCharLengths]);

  const initialResume = useMemo(() => {
    const savedCh = Math.min(book.chapters.length - 1, Math.max(0, progress?.currentChapterIndex || 0));
    const savedFraction =
      typeof progress?.chapterProgressFraction === 'number' && !isNaN(progress.chapterProgressFraction)
        ? Math.max(0, Math.min(1, progress.chapterProgressFraction))
        : null;
    if (savedFraction !== null) {
      return { chapterIndex: savedCh, inChapterFraction: savedFraction };
    }
    const savedPct = Math.max(0, Math.min(100, progress?.percentage || 0));
    if (savedPct <= 0 || chapterWeights.length === 0) {
      return { chapterIndex: savedCh, inChapterFraction: null as number | null };
    }
    const targetFrac = savedPct / 100;
    if (savedCh === 0 && chapterWeights.length > 1 && targetFrac > chapterWeights[0].end + 0.02) {
      let resolvedCh = chapterWeights.length - 1;
      for (let i = 0; i < chapterWeights.length; i += 1) {
        if (targetFrac <= chapterWeights[i].end || i === chapterWeights.length - 1) {
          resolvedCh = i;
          break;
        }
      }
      const w = chapterWeights[resolvedCh] || { start: 0, fraction: 1 };
      const inCh = w.fraction > 0 ? Math.max(0, Math.min(1, (targetFrac - w.start) / w.fraction)) : 0;
      return { chapterIndex: resolvedCh, inChapterFraction: inCh };
    }
    const w = chapterWeights[savedCh] || { start: 0, end: 1, fraction: 1 };
    const inCh = w.fraction > 0 ? Math.max(0, Math.min(1, (targetFrac - w.start) / w.fraction)) : 0;
    return { chapterIndex: savedCh, inChapterFraction: inCh > 0 ? inCh : null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [chapterIndex, setChapterIndex] = useState<number>(initialResume.chapterIndex);
  const [currentPage, setCurrentPage] = useState(0);
  const [scrollFraction, setScrollFraction] = useState(initialResume.inChapterFraction ?? 0);
  const [pages, setPages] = useState<MeasuredPage[]>([{ showHeader: true, paragraphs: [] }]);
  const [turnSeq, setTurnSeq] = useState(0);
  const [turnDir, setTurnDir] = useState<'next' | 'prev'>('next');
  const [skipNextAnim, setSkipNextAnim] = useState(false);
  const [flipAnim, setFlipAnim] = useState<FlipAnimState | null>(null);

  const [drawerTab, setDrawerTab] = useState<'none' | 'toc' | 'bookmarks' | 'typography'>('none');
  // Hidden by default on mobile so 100% of screen goes to reading text; overlay toggles on center tap
  const [hudVisible, setHudVisible] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [syncBadge, setSyncBadge] = useState(false);

  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });

  // Mobile interactive swipe carousel state
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [carouselTransition, setCarouselTransition] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemPrefersDark());
  const [autoProbeTick, setAutoProbeTick] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (prefs.theme !== 'auto') return;
    const bump = () => setAutoProbeTick((n) => n + 1);
    const onVis = () => {
      if (document.visibilityState === 'visible') bump();
    };
    window.addEventListener('focus', bump);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('focus', bump);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [prefs.theme]);

  const autoReaderStyle = useMemo(() => {
    void autoProbeTick;
    return prefs.theme === 'auto' ? getAutoReaderCssVars(systemDark) : undefined;
  }, [prefs.theme, systemDark, autoProbeTick]);

  const autoReaderHex = useMemo(() => {
    void autoProbeTick;
    return getAutoReaderHexColors(systemDark);
  }, [systemDark, autoProbeTick]);

  const sessionStartRef = useRef<number>(Date.now());
  const manualExitRef = useRef(false);
  const lastFlushedKeyRef = useRef<string>('');
  const lastAppliedRemoteAtRef = useRef<string | undefined>(progress?.lastReadAt);
  const lastLocalSaveAtRef = useRef<number>(0);
  const latestProgressRef = useRef<{
    bookId: string;
    chapterIndex: number;
    pct: number;
    chapterProgressFraction: number;
    onSaveProgress: typeof onSaveProgress;
  }>({
    bookId: book.id,
    chapterIndex,
    pct: progress?.percentage || 0,
    chapterProgressFraction: initialResume.inChapterFraction ?? 0,
    onSaveProgress,
  });
  const readerRootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const startAtEndOfChapterRef = useRef(false);
  const pendingChapterFractionRef = useRef<number | null>(initialResume.inChapterFraction);
  const charAnchorRef = useRef<number>(initialResume.inChapterFraction ?? 0);
  const prevChapterForLayoutRef = useRef<number>(initialResume.chapterIndex);
  const userNavigatedRef = useRef(false);
  const carouselTimerRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const touchRef = useRef<{
    x: number;
    y: number;
    time: number;
    lock: 'none' | 'horizontal' | 'vertical';
  } | null>(null);

  const isNativePdf = book.format === 'PDF' && Boolean(book.hasUploadedBinary);
  const isMobileViewport = windowWidth < 768;
  // Mobile is strictly single-page; desktop supports 1 or 2 pages
  const isDoubleSpread =
    !isMobileViewport && effectiveFlipMode !== 'scroll' && prefs.spreadMode === 'double';

  const currentChapter = book.chapters[chapterIndex] || book.chapters[0];
  const paragraphs = useMemo(
    () => (currentChapter?.content || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean),
    [currentChapter]
  );

  // Compute sheet dimensions (mobile uses full-bleed edge-to-edge canvas for maximum text space)
  const outerPadX = isMobileViewport ? 0 : 20;
  const outerPadY = isMobileViewport
    ? 0
    : Math.min(28, Math.max(8, Math.floor(stageSize.height * 0.04)));

  const spreadContainerWidth = isMobileViewport
    ? stageSize.width
    : isDoubleSpread
    ? Math.min(Math.max(360, stageSize.width - outerPadX * 2), 1360)
    : Math.min(Math.max(280, stageSize.width - outerPadX * 2), 780);

  const spineGap = isDoubleSpread ? 28 : 0;
  const sheetWidth = isDoubleSpread
    ? Math.max(180, Math.floor((spreadContainerWidth - spineGap) / 2))
    : spreadContainerWidth;

  const activeSideMargin = Math.max(
    MIN_SIDE_MARGIN,
    isMobileViewport ? prefs.sideMarginMobile : prefs.sideMargin
  );
  const effectiveMarginX = Math.max(
    MIN_SIDE_MARGIN,
    Math.min(activeSideMargin, Math.max(MIN_SIDE_MARGIN, Math.floor(sheetWidth * 0.28)))
  );
  const effectiveMarginY = isMobileViewport
    ? Math.max(14, Math.min(prefs.verticalPadding, 44))
    : Math.min(prefs.verticalPadding, Math.max(14, Math.floor(stageSize.height * 0.12)));

  const contentWidth = Math.max(120, sheetWidth - effectiveMarginX * 2);
  const sheetHeight = Math.max(240, stageSize.height - outerPadY * 2);
  const pageFooterHeight = isMobileViewport ? 22 : 30;
  const contentHeight = Math.max(160, sheetHeight - effectiveMarginY * 2 - pageFooterHeight);

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [effectiveFlipMode, isNativePdf, isMobileViewport]);

  useEffect(() => {
    try {
      localStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      if (carouselTimerRef.current) window.clearTimeout(carouselTimerRef.current);
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isMobileViewport) return;
    try {
      if (!document.fullscreenElement) {
        await readerRootRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore browser fullscreen restrictions
    }
  }, [isMobileViewport]);

  const handleExitReader = useCallback(async () => {
    manualExitRef.current = true;
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
    if (userNavigatedRef.current) {
      const now = Date.now();
      const deltaSec = Math.max(0, Math.round((now - sessionStartRef.current) / 1000));
      sessionStartRef.current = now;
      const {
        bookId,
        chapterIndex: chIdx,
        pct,
        chapterProgressFraction: chFrac,
        onSaveProgress: save,
      } = latestProgressRef.current;
      const key = `${chIdx}:${pct}:${Math.round(chFrac * 1000)}`;
      if (key !== lastFlushedKeyRef.current || deltaSec > 0) {
        lastFlushedKeyRef.current = key;
        try {
          await save({
            bookId,
            percentage: pct,
            status: pct >= 100 ? 'finished' : 'reading',
            currentChapterIndex: chIdx,
            chapterProgressFraction: chFrac,
            elapsedDeltaSeconds: deltaSec,
          });
        } catch {
          // ignore
        }
      }
    }
    onExit();
  }, [onExit]);

  // Exact DOM-measured pagination into discrete sheets
  useLayoutEffect(() => {
    const chapterChanged = prevChapterForLayoutRef.current !== chapterIndex;
    prevChapterForLayoutRef.current = chapterIndex;

    if (effectiveFlipMode === 'scroll' || isNativePdf) {
      setPages([{ showHeader: true, paragraphs: paragraphs.map((text) => ({ text })) }]);
      setCurrentPage(0);
      if (effectiveFlipMode === 'scroll') {
        let targetScrollFrac: number | null = pendingChapterFractionRef.current;
        pendingChapterFractionRef.current = null;
        if (targetScrollFrac === null) {
          targetScrollFrac = chapterChanged ? 0 : charAnchorRef.current;
        }
        setScrollFraction(targetScrollFrac);
        requestAnimationFrame(() => {
          const el = scrollContainerRef.current;
          if (!el) return;
          const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
          el.scrollTop = targetScrollFrac * maxScroll;
        });
      }
      return;
    }

    const measureEl = measureRef.current;
    if (!measureEl || contentWidth <= 0 || contentHeight <= 0) return;

    measureEl.innerHTML = '';

    const metaEl = document.createElement('div');
    metaEl.style.fontSize = '11px';
    metaEl.style.textTransform = 'uppercase';
    metaEl.style.letterSpacing = '0.06em';
    metaEl.style.marginBottom = '10px';
    metaEl.style.fontFamily = 'var(--font-sans)';
    metaEl.textContent = `${book.author} · ${chapterIndex + 1} / ${totalChapters}`;

    const titleEl = document.createElement('h2');
    titleEl.style.fontFamily = 'var(--font-display)';
    titleEl.style.fontSize = isMobileViewport ? '22px' : '24px';
    titleEl.style.fontWeight = '600';
    titleEl.style.lineHeight = '1.25';
    titleEl.style.marginBottom = '18px';
    titleEl.textContent = currentChapter?.title || '';

    measureEl.appendChild(metaEl);
    measureEl.appendChild(titleEl);
    const headerHeight = metaEl.offsetHeight + titleEl.offsetHeight + 28;
    measureEl.innerHTML = '';

    const scratchP = document.createElement('p');
    scratchP.style.margin = '0';
    scratchP.style.padding = '0';
    scratchP.style.fontFamily = prefs.fontFamily;
    scratchP.style.fontSize = `${prefs.fontSize}px`;
    scratchP.style.lineHeight = String(prefs.lineHeight);
    scratchP.style.textAlign = prefs.textAlign;
    scratchP.style.overflowWrap = 'break-word';
    measureEl.appendChild(scratchP);

    const minLinePx = Math.ceil(prefs.fontSize * prefs.lineHeight);
    const nextPages: MeasuredPage[] = [];
    let currentBlocks: PageParagraph[] = [];
    let showHeader = true;
    let usedHeight = Math.min(headerHeight, Math.floor(contentHeight * 0.45));
    let chapterCharsProcessed = 0;
    let pageCharStart = 0;

    const pushPage = () => {
      nextPages.push({
        showHeader,
        paragraphs: currentBlocks,
        charStart: pageCharStart,
        charEnd: chapterCharsProcessed,
      });
      pageCharStart = chapterCharsProcessed;
      currentBlocks = [];
      showHeader = false;
      usedHeight = 0;
    };

    for (let i = 0; i < paragraphs.length; i += 1) {
      let remainingWords = paragraphs[i].split(/\s+/).filter(Boolean);
      let isContinuation = false;

      while (remainingWords.length > 0) {
        const available = contentHeight - usedHeight;
        if (available < minLinePx && (currentBlocks.length > 0 || showHeader)) {
          pushPage();
          continue;
        }

        const fitCount = measureFittingWords(scratchP, remainingWords, Math.max(minLinePx, available));
        if (fitCount === 0) {
          if (currentBlocks.length > 0 || showHeader) {
            pushPage();
            continue;
          }
          scratchP.textContent = remainingWords[0];
          currentBlocks.push({ text: remainingWords[0], continued: isContinuation });
          chapterCharsProcessed += remainingWords[0].length + 1;
          remainingWords = remainingWords.slice(1);
          pushPage();
          isContinuation = true;
          continue;
        }

        const chunkText = remainingWords.slice(0, fitCount).join(' ');
        scratchP.textContent = chunkText;
        const chunkHeight = scratchP.offsetHeight;

        currentBlocks.push({ text: chunkText, continued: isContinuation });
        chapterCharsProcessed += chunkText.length + 1;

        if (fitCount === remainingWords.length) {
          usedHeight += chunkHeight + prefs.paraSpacing;
          remainingWords = [];
        } else {
          remainingWords = remainingWords.slice(fitCount);
          isContinuation = true;
          pushPage();
        }
      }
    }

    if (currentBlocks.length > 0 || nextPages.length === 0) {
      nextPages.push({
        showHeader,
        paragraphs: currentBlocks,
        charStart: pageCharStart,
        charEnd: chapterCharsProcessed,
      });
    }

    measureEl.innerHTML = '';

    setPages(nextPages);
    setCurrentPage(() => {
      if (pendingChapterFractionRef.current !== null) {
        const frac = Math.max(0, Math.min(1, pendingChapterFractionRef.current));
        pendingChapterFractionRef.current = null;
        const totalMeasured = Math.max(1, nextPages[nextPages.length - 1]?.charEnd || 1);
        const targetChar = frac * totalMeasured;
        let idx = Math.max(0, nextPages.length - 1);
        for (let p = 0; p < nextPages.length; p += 1) {
          const pEnd = nextPages[p].charEnd ?? 0;
          if (targetChar <= 0 ? p === 0 : pEnd > targetChar || pEnd >= targetChar) {
            idx = p;
            break;
          }
        }
        return isDoubleSpread ? idx - (idx % 2) : idx;
      }
      if (startAtEndOfChapterRef.current) {
        startAtEndOfChapterRef.current = false;
        const lastIdx = nextPages.length - 1;
        return isDoubleSpread ? lastIdx - (lastIdx % 2) : lastIdx;
      }
      if (chapterChanged) {
        return 0;
      }
      // Same chapter — preserve exact character position when font size, margins, or layout change
      const anchorFrac = Math.max(0, Math.min(1, charAnchorRef.current));
      const totalMeasured = Math.max(1, nextPages[nextPages.length - 1]?.charEnd || 1);
      const targetChar = anchorFrac * totalMeasured;
      let idx = Math.max(0, nextPages.length - 1);
      for (let p = 0; p < nextPages.length; p += 1) {
        const pEnd = nextPages[p].charEnd ?? 0;
        if (targetChar <= 0 ? p === 0 : pEnd > targetChar) {
          idx = p;
          break;
        }
      }
      return isDoubleSpread ? idx - (idx % 2) : idx;
    });
  }, [
    book.author,
    chapterIndex,
    contentHeight,
    contentWidth,
    currentChapter?.title,
    effectiveFlipMode,
    isDoubleSpread,
    isMobileViewport,
    isNativePdf,
    paragraphs,
    prefs.fontFamily,
    prefs.fontSize,
    prefs.lineHeight,
    prefs.paraSpacing,
    prefs.textAlign,
    totalChapters,
  ]);

  const totalPages = Math.max(1, pages.length);
  const stepSize = isDoubleSpread ? 2 : 1;
  const safePageIndex = isDoubleSpread
    ? Math.min(totalPages - 1, currentPage) - (Math.min(totalPages - 1, currentPage) % 2)
    : Math.min(totalPages - 1, currentPage);

  const visiblePageEnd = isDoubleSpread
    ? Math.min(totalPages, safePageIndex + 2)
    : safePageIndex + 1;

  const canCycle =
    effectiveFlipMode === 'scroll'
      ? totalChapters > 1
      : totalChapters > 1 || totalPages > stepSize;

  const hasPrev = canCycle;
  const hasNext = canCycle;

  const isPaginatedMode = effectiveFlipMode !== 'scroll' && !isNativePdf;

  const estimatedBookTotalPages = Math.max(
    1,
    book.pageCount || Math.round((book.wordCount || 260) / 260) || 1
  );

  const measuredChapterTotalChars = useMemo(
    () =>
      Math.max(
        1,
        pages[pages.length - 1]?.charEnd ||
          chapterCharLengths[chapterIndex] ||
          (currentChapter?.content || '').length ||
          1
      ),
    [chapterCharLengths, chapterIndex, currentChapter?.content, pages]
  );

  const getSheetBookPageRange = useCallback(
    (
      chIdx: number,
      page: MeasuredPage | undefined,
      pageNum: number,
      pgTotal: number,
      chCharTotal?: number
    ): { startPage: number; endPage: number } => {
      const w = chapterWeights[chIdx] || { start: 0, end: 1, fraction: 1 };
      const charTotal =
        chCharTotal ||
        (chIdx === chapterIndex ? measuredChapterTotalChars : 0) ||
        chapterCharLengths[chIdx] ||
        1;
      let inChStart: number;
      let inChEnd: number;
      if (
        isPaginatedMode &&
        page &&
        typeof page.charStart === 'number' &&
        typeof page.charEnd === 'number' &&
        charTotal > 0
      ) {
        inChStart = page.charStart / charTotal;
        inChEnd = page.charEnd / charTotal;
      } else {
        inChStart = Math.max(0, pageNum - 1) / Math.max(1, pgTotal);
        inChEnd = Math.min(1, pageNum / Math.max(1, pgTotal));
      }
      const bookStartFrac = Math.max(
        0,
        Math.min(0.999999, w.start + w.fraction * inChStart)
      );
      const bookEndFrac = Math.max(
        bookStartFrac,
        Math.min(0.999999, w.start + w.fraction * Math.max(inChStart, inChEnd - 0.00001))
      );
      const startPage = Math.max(
        1,
        Math.min(estimatedBookTotalPages, Math.floor(bookStartFrac * estimatedBookTotalPages) + 1)
      );
      const endPage = Math.max(
        startPage,
        Math.min(estimatedBookTotalPages, Math.floor(bookEndFrac * estimatedBookTotalPages) + 1)
      );
      return { startPage, endPage };
    },
    [
      chapterCharLengths,
      chapterIndex,
      chapterWeights,
      estimatedBookTotalPages,
      isPaginatedMode,
      measuredChapterTotalChars,
    ]
  );

  const getSheetBookPage = useCallback(
    (
      chIdx: number,
      page: MeasuredPage | undefined,
      pageNum: number,
      pgTotal: number,
      chCharTotal?: number
    ) => getSheetBookPageRange(chIdx, page, pageNum, pgTotal, chCharTotal).startPage,
    [getSheetBookPageRange]
  );

  const curWeight = chapterWeights[chapterIndex] || { start: 0, end: 1, fraction: 1 };
  const endMeasuredPage = pages[visiblePageEnd - 1];
  const inChapterFraction =
    effectiveFlipMode === 'scroll'
      ? scrollFraction
      : endMeasuredPage &&
        typeof endMeasuredPage.charEnd === 'number' &&
        measuredChapterTotalChars > 0
      ? endMeasuredPage.charEnd / measuredChapterTotalChars
      : visiblePageEnd / totalPages;

  useEffect(() => {
    if (effectiveFlipMode === 'scroll') {
      charAnchorRef.current = scrollFraction;
      return;
    }
    const curSheet = pages[safePageIndex];
    if (curSheet && typeof curSheet.charStart === 'number' && measuredChapterTotalChars > 0) {
      if (safePageIndex === 0) {
        charAnchorRef.current = 0;
      } else {
        const anchorChar = curSheet.charStart + 1;
        charAnchorRef.current = Math.max(0, Math.min(1, anchorChar / measuredChapterTotalChars));
      }
    }
  }, [effectiveFlipMode, measuredChapterTotalChars, pages, safePageIndex, scrollFraction]);

  const leftRange = getSheetBookPageRange(
    chapterIndex,
    pages[safePageIndex],
    safePageIndex + 1,
    totalPages,
    measuredChapterTotalChars
  );
  const globalLeftPage = leftRange.startPage;
  const hasRightSpreadPage = isPaginatedMode && isDoubleSpread && safePageIndex + 1 < totalPages;
  const rightRange = hasRightSpreadPage
    ? getSheetBookPageRange(
        chapterIndex,
        pages[safePageIndex + 1],
        safePageIndex + 2,
        totalPages,
        measuredChapterTotalChars
      )
    : null;

  const overallFraction = isNativePdf
    ? Math.max((progress?.percentage || 10) / 100, 0.1)
    : totalChapters === 1 && totalPages === 1
    ? Math.max((progress?.percentage || 15) / 100, 0.15)
    : Math.max(0, Math.min(1, curWeight.start + curWeight.fraction * inChapterFraction));

  const computedPct = isNativePdf
    ? Math.max(progress?.percentage || 10, 10)
    : Math.min(100, Math.max(1, Math.round(overallFraction * 100)));

  const globalCurrentPage = isPaginatedMode
    ? rightRange?.endPage ?? leftRange.endPage
    : Math.max(
        1,
        Math.min(
          estimatedBookTotalPages,
          Math.floor(Math.min(0.999999, overallFraction) * estimatedBookTotalPages) + 1
        )
      );
  const footerRangeEnd = isPaginatedMode
    ? rightRange?.endPage ?? leftRange.endPage
    : globalCurrentPage;
  const footerPageLabel = isPaginatedMode
    ? footerRangeEnd > globalLeftPage
      ? `${globalLeftPage}–${footerRangeEnd}`
      : `${globalLeftPage}`
    : `${globalCurrentPage}`;

  useEffect(() => {
    latestProgressRef.current = {
      bookId: book.id,
      chapterIndex,
      pct: computedPct,
      chapterProgressFraction: inChapterFraction,
      onSaveProgress,
    };
  }, [book.id, chapterIndex, computedPct, inChapterFraction, onSaveProgress]);

  useEffect(() => {
    if (!userNavigatedRef.current) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      const deltaSec = Math.max(0, Math.round((now - sessionStartRef.current) / 1000));
      sessionStartRef.current = now;
      lastLocalSaveAtRef.current = now;
      const {
        bookId,
        chapterIndex: chIdx,
        pct,
        chapterProgressFraction: chFrac,
        onSaveProgress: save,
      } = latestProgressRef.current;
      lastFlushedKeyRef.current = `${chIdx}:${pct}:${Math.round(chFrac * 1000)}`;
      void save({
        bookId,
        percentage: pct,
        status: pct >= 100 ? 'finished' : 'reading',
        currentChapterIndex: chIdx,
        chapterProgressFraction: chFrac,
        elapsedDeltaSeconds: deltaSec,
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [chapterIndex, computedPct, safePageIndex, scrollFraction]);

  useEffect(() => {
    const flushSave = () => {
      if (!userNavigatedRef.current) return;
      const now = Date.now();
      const deltaSec = Math.max(0, Math.round((now - sessionStartRef.current) / 1000));
      const {
        bookId,
        chapterIndex: chIdx,
        pct,
        chapterProgressFraction: chFrac,
        onSaveProgress: save,
      } = latestProgressRef.current;
      const key = `${chIdx}:${pct}:${Math.round(chFrac * 1000)}`;
      if (key === lastFlushedKeyRef.current && deltaSec === 0) return;
      sessionStartRef.current = now;
      lastLocalSaveAtRef.current = now;
      lastFlushedKeyRef.current = key;
      void save({
        bookId,
        percentage: pct,
        status: pct >= 100 ? 'finished' : 'reading',
        currentChapterIndex: chIdx,
        chapterProgressFraction: chFrac,
        elapsedDeltaSeconds: deltaSec,
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushSave();
      }
    };

    const handlePageHide = () => {
      flushSave();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      if (!manualExitRef.current) {
        flushSave();
      }
    };
  }, []);

  const syncProgress = useCallback(
    async (nextIdx: number, pctOverride?: number, statusOverride?: ReadingStatus) => {
      const now = Date.now();
      const deltaSec = Math.max(0, Math.round((now - sessionStartRef.current) / 1000));
      sessionStartRef.current = now;
      lastLocalSaveAtRef.current = now;
      const w = chapterWeights[nextIdx] || { start: 0, end: 1, fraction: 1 };
      const estimatedChapterStartPct = Math.min(
        100,
        Math.max(1, Math.round((w.start + (startAtEndOfChapterRef.current ? w.fraction : 0)) * 100))
      );
      const pct =
        pctOverride !== undefined
          ? pctOverride
          : nextIdx === chapterIndex
          ? latestProgressRef.current.pct
          : estimatedChapterStartPct;
      const chFrac = nextIdx === chapterIndex ? latestProgressRef.current.chapterProgressFraction : 0;
      lastFlushedKeyRef.current = `${nextIdx}:${pct}:${Math.round(chFrac * 1000)}`;
      await onSaveProgress({
        bookId: book.id,
        percentage: pct,
        status: statusOverride || (pct >= 100 ? 'finished' : 'reading'),
        currentChapterIndex: nextIdx,
        chapterProgressFraction: chFrac,
        elapsedDeltaSeconds: deltaSec,
      });
      setSyncBadge(true);
      setTimeout(() => setSyncBadge(false), 1200);
    },
    [book.id, chapterIndex, chapterWeights, onSaveProgress]
  );

  useEffect(() => {
    if (isNativePdf || !progress?.lastReadAt) return;
    if (progress.lastReadAt === lastAppliedRemoteAtRef.current) return;

    const remoteMs = Date.parse(progress.lastReadAt);
    lastAppliedRemoteAtRef.current = progress.lastReadAt;
    if (Number.isFinite(remoteMs) && remoteMs <= lastLocalSaveAtRef.current + 3000) {
      return;
    }

    const targetCh = Math.min(
      Math.max(0, totalChapters - 1),
      Math.max(0, progress.currentChapterIndex || 0)
    );
    const targetFrac =
      typeof progress.chapterProgressFraction === 'number' && !isNaN(progress.chapterProgressFraction)
        ? Math.max(0, Math.min(1, progress.chapterProgressFraction))
        : 0;

    if (targetCh === chapterIndex && Math.abs(targetFrac - inChapterFraction) <= 0.02) {
      return;
    }

    userNavigatedRef.current = false;
    lastFlushedKeyRef.current = `${targetCh}:${progress.percentage || 0}:${Math.round(targetFrac * 1000)}`;

    if (targetCh === chapterIndex) {
      if (effectiveFlipMode === 'scroll') {
        setScrollFraction(targetFrac);
        const el = scrollContainerRef.current;
        if (el) {
          const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
          el.scrollTop = targetFrac * maxScroll;
        }
      } else {
        const targetChar = targetFrac * measuredChapterTotalChars;
        let matchedIdx = Math.max(0, totalPages - 1);
        for (let p = 0; p < pages.length; p += 1) {
          if ((pages[p].charEnd ?? 0) >= targetChar) {
            matchedIdx = p;
            break;
          }
        }
        const aligned = isDoubleSpread ? matchedIdx - (matchedIdx % 2) : matchedIdx;
        charAnchorRef.current = targetFrac;
        setSkipNextAnim(true);
        setCurrentPage(aligned);
        setTurnSeq((k) => k + 1);
      }
    } else {
      startAtEndOfChapterRef.current = false;
      pendingChapterFractionRef.current = targetFrac;
      charAnchorRef.current = targetFrac;
      setSkipNextAnim(true);
      setTurnDir(targetCh >= chapterIndex ? 'next' : 'prev');
      setChapterIndex(targetCh);
      setCurrentPage(0);
      setScrollFraction(targetFrac);
      setTurnSeq((k) => k + 1);
    }

    setSyncBadge(true);
    const timer = window.setTimeout(() => setSyncBadge(false), 1400);
    return () => window.clearTimeout(timer);
  }, [
    chapterIndex,
    effectiveFlipMode,
    inChapterFraction,
    isDoubleSpread,
    isNativePdf,
    measuredChapterTotalChars,
    pages,
    progress?.chapterProgressFraction,
    progress?.currentChapterIndex,
    progress?.lastReadAt,
    progress?.percentage,
    totalChapters,
    totalPages,
  ]);

  const startFlipbookTurn = useCallback(
    (dir: 'next' | 'prev') => {
      if (effectiveFlipMode !== 'flipbook' || isNativePdf) return;
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
      const id = Date.now() + Math.random();
      setFlipAnim({
        id,
        dir,
        isDouble: isDoubleSpread,
        fromPages: pages,
        fromPageIndex: safePageIndex,
        fromChapterIndex: chapterIndex,
        fromChapterTitle: currentChapter?.title || '',
        fromChapterCharTotal: measuredChapterTotalChars,
      });
      const durationMs = isDoubleSpread ? 420 : 360;
      flipTimerRef.current = window.setTimeout(() => {
        setFlipAnim((cur) => (cur?.id === id ? null : cur));
      }, durationMs);
    },
    [
      chapterIndex,
      currentChapter?.title,
      effectiveFlipMode,
      isDoubleSpread,
      isNativePdf,
      measuredChapterTotalChars,
      pages,
      safePageIndex,
    ]
  );

  const goToChapter = useCallback(
    (nextIdx: number, startAtLastPage = false, skipAnim = false) => {
      const clamped = Math.max(0, Math.min(totalChapters - 1, nextIdx));
      userNavigatedRef.current = true;
      if (!skipAnim && effectiveFlipMode === 'flipbook') {
        startFlipbookTurn(startAtLastPage ? 'prev' : 'next');
      }
      pendingChapterFractionRef.current = null;
      startAtEndOfChapterRef.current = startAtLastPage;
      setSkipNextAnim(skipAnim);
      setTurnDir(startAtLastPage ? 'prev' : 'next');
      setChapterIndex(clamped);
      setCurrentPage(0);
      setScrollFraction(0);
      setTurnSeq((k) => k + 1);
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      void syncProgress(clamped);
    },
    [effectiveFlipMode, startFlipbookTurn, syncProgress, totalChapters]
  );

  const handleSeekBookPercent = useCallback(
    (targetPct: number) => {
      const clampedPct = Math.max(1, Math.min(100, targetPct));
      const targetFrac = clampedPct / 100;
      userNavigatedRef.current = true;

      let targetChIdx = Math.max(0, chapterWeights.length - 1);
      for (let i = 0; i < chapterWeights.length; i += 1) {
        if (targetFrac <= chapterWeights[i].end || i === chapterWeights.length - 1) {
          targetChIdx = i;
          break;
        }
      }

      const w = chapterWeights[targetChIdx] || { start: 0, end: 1, fraction: 1 };
      const inChFrac = Math.max(
        0,
        Math.min(1, w.fraction > 0 ? (targetFrac - w.start) / w.fraction : 0)
      );

      if (targetChIdx === chapterIndex) {
        if (effectiveFlipMode === 'scroll') {
          setScrollFraction(inChFrac);
          const el = scrollContainerRef.current;
          if (el) {
            const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
            el.scrollTop = inChFrac * maxScroll;
          }
          return;
        }
        const targetChar = inChFrac * measuredChapterTotalChars;
        let matchedIdx = Math.max(0, totalPages - 1);
        for (let p = 0; p < pages.length; p += 1) {
          if ((pages[p].charEnd ?? 0) >= targetChar) {
            matchedIdx = p;
            break;
          }
        }
        const aligned = isDoubleSpread ? matchedIdx - (matchedIdx % 2) : matchedIdx;
        setSkipNextAnim(false);
        setTurnDir(aligned >= safePageIndex ? 'next' : 'prev');
        setCurrentPage(aligned);
        setTurnSeq((k) => k + 1);
      } else {
        startAtEndOfChapterRef.current = false;
        pendingChapterFractionRef.current = inChFrac;
        setSkipNextAnim(false);
        setTurnDir(targetChIdx >= chapterIndex ? 'next' : 'prev');
        setChapterIndex(targetChIdx);
        setCurrentPage(0);
        setScrollFraction(inChFrac);
        setTurnSeq((k) => k + 1);
        void syncProgress(targetChIdx, clampedPct);
      }
    },
    [
      chapterIndex,
      chapterWeights,
      effectiveFlipMode,
      isDoubleSpread,
      measuredChapterTotalChars,
      pages,
      safePageIndex,
      syncProgress,
      totalPages,
    ]
  );

  const handleNext = useCallback(
    (skipAnim = false) => {
      userNavigatedRef.current = true;
      if (effectiveFlipMode === 'scroll') {
        if (totalChapters > 1) {
          goToChapter((chapterIndex + 1) % totalChapters, false, skipAnim);
        }
        return;
      }
      const nextIdx = safePageIndex + stepSize;
      if (nextIdx < totalPages) {
        if (!skipAnim && effectiveFlipMode === 'flipbook') startFlipbookTurn('next');
        setSkipNextAnim(skipAnim);
        setTurnDir('next');
        setCurrentPage(nextIdx);
        setTurnSeq((k) => k + 1);
      } else if (chapterIndex < totalChapters - 1) {
        goToChapter(chapterIndex + 1, false, skipAnim);
      } else if (totalChapters > 1) {
        goToChapter(0, false, skipAnim);
      } else if (totalPages > stepSize) {
        if (!skipAnim && effectiveFlipMode === 'flipbook') startFlipbookTurn('next');
        setSkipNextAnim(skipAnim);
        setTurnDir('next');
        setCurrentPage(0);
        setTurnSeq((k) => k + 1);
      }
    },
    [chapterIndex, effectiveFlipMode, goToChapter, safePageIndex, startFlipbookTurn, stepSize, totalChapters, totalPages]
  );

  const handlePrev = useCallback(
    (skipAnim = false) => {
      userNavigatedRef.current = true;
      if (effectiveFlipMode === 'scroll') {
        if (totalChapters > 1) {
          goToChapter((chapterIndex - 1 + totalChapters) % totalChapters, false, skipAnim);
        }
        return;
      }
      const prevIdx = safePageIndex - stepSize;
      if (prevIdx >= 0) {
        if (!skipAnim && effectiveFlipMode === 'flipbook') startFlipbookTurn('prev');
        setSkipNextAnim(skipAnim);
        setTurnDir('prev');
        setCurrentPage(prevIdx);
        setTurnSeq((k) => k + 1);
      } else if (chapterIndex > 0) {
        goToChapter(chapterIndex - 1, true, skipAnim);
      } else if (totalChapters > 1) {
        goToChapter(totalChapters - 1, true, skipAnim);
      } else if (totalPages > stepSize) {
        const lastIdx = totalPages - 1;
        if (!skipAnim && effectiveFlipMode === 'flipbook') startFlipbookTurn('prev');
        setSkipNextAnim(skipAnim);
        setTurnDir('prev');
        setCurrentPage(isDoubleSpread ? lastIdx - (lastIdx % 2) : lastIdx);
        setTurnSeq((k) => k + 1);
      }
    },
    [
      chapterIndex,
      effectiveFlipMode,
      goToChapter,
      isDoubleSpread,
      safePageIndex,
      startFlipbookTurn,
      stepSize,
      totalChapters,
      totalPages,
    ]
  );

  // Trigger smooth carousel or flipbook transition on mobile (used by both touch swipe & tap buttons)
  const triggerMobileCarouselTurn = useCallback(
    (dir: 'next' | 'prev') => {
      if (dir === 'next' && !hasNext) return;
      if (dir === 'prev' && !hasPrev) return;
      userNavigatedRef.current = true;

      if (effectiveFlipMode === 'flipbook') {
        setCarouselTransition(false);
        setDragOffsetX(0);
        if (dir === 'next') handleNext(false);
        else handlePrev(false);
        return;
      }

      if (carouselTimerRef.current) window.clearTimeout(carouselTimerRef.current);

      setCarouselTransition(true);
      setDragOffsetX(dir === 'next' ? -sheetWidth : sheetWidth);
      carouselTimerRef.current = window.setTimeout(() => {
        setCarouselTransition(false);
        setDragOffsetX(0);
        if (dir === 'next') handleNext(true);
        else handlePrev(true);
      }, 170);
    },
    [effectiveFlipMode, handleNext, handlePrev, hasNext, hasPrev, sheetWidth]
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawerTab !== 'none') {
          setDrawerTab('none');
          return;
        }
        if (document.fullscreenElement) return;
        void syncProgress(chapterIndex).then(handleExitReader);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [chapterIndex, drawerTab, handleExitReader, handleNext, handlePrev, syncProgress]);

  const handleAddBookmark = async () => {
    const existing = progress?.bookmarks || [];
    const nextBookmarks: Bookmark[] = [
      {
        id: `bm-${Date.now()}`,
        chapterIndex,
        chapterTitle: currentChapter.title,
        percentage: computedPct,
        createdAt: new Date().toISOString(),
      },
      ...existing,
    ];
    await onSaveProgress({
      bookId: book.id,
      percentage: computedPct,
      currentChapterIndex: chapterIndex,
      chapterProgressFraction: inChapterFraction,
      bookmarks: nextBookmarks,
    });
  };

  const handleRemoveBookmark = async (id: string) => {
    const nextBookmarks = (progress?.bookmarks || []).filter((b) => b.id !== id);
    await onSaveProgress({
      bookId: book.id,
      percentage: computedPct,
      currentChapterIndex: chapterIndex,
      chapterProgressFraction: inChapterFraction,
      bookmarks: nextBookmarks,
    });
  };

  const themeClasses: Record<
    ReaderTheme,
    {
      outerHex: string;
      sheetHex: string;
      outer: string;
      sheet: string;
      sheetBg: string;
      bar: string;
      text: string;
      muted: string;
      divider: string;
      spineShadow: string;
      drawerPanel: string;
      drawerHandle: string;
      activeBtn: string;
      idleBtn: string;
      hoverRow: string;
      inputBg: string;
      cardBg: string;
      rangeAccent: string;
      ring: string;
      primaryBtn: string;
      isDark: boolean;
    }
  > = {
    auto: {
      outerHex: autoReaderHex.outerHex,
      sheetHex: autoReaderHex.sheetHex,
      outer: 'bg-[var(--r-bg)] text-[var(--r-text)]',
      sheet: 'bg-[var(--r-sheet)] border-[var(--r-border)] shadow-xl',
      sheetBg: 'bg-[var(--r-sheet)]',
      bar: 'bg-[var(--r-bar)] border-[var(--r-border)] text-[var(--r-text)]',
      text: 'text-[var(--r-text)]',
      muted: 'text-[var(--r-muted)]',
      divider: 'border-[var(--r-border)]',
      spineShadow: systemDark
        ? 'from-black/35 via-transparent to-black/40'
        : 'from-black/[0.04] via-transparent to-black/[0.06]',
      drawerPanel: 'bg-[var(--r-sheet)] text-[var(--r-text)] border-[var(--r-border)]',
      drawerHandle: 'bg-[var(--r-handle)]',
      activeBtn: 'bg-[var(--r-accent)] text-[var(--r-accent-ink)] border-[var(--r-accent)]',
      idleBtn: 'border-[var(--r-border)] text-[var(--r-text)] hover:bg-[var(--r-hover)]',
      hoverRow: 'text-[var(--r-text)] hover:bg-[var(--r-hover)]',
      inputBg: 'bg-[var(--r-input-bg)] border-[var(--r-border)] text-[var(--r-text)]',
      cardBg: 'border-[var(--r-border)] bg-[var(--r-card-bg)]',
      rangeAccent: 'accent-[var(--r-accent)]',
      ring: 'ring-2 ring-[var(--r-accent)]',
      primaryBtn: 'bg-[var(--r-accent)] hover:bg-[var(--r-accent-hover)] text-[var(--r-accent-ink)]',
      isDark: systemDark,
    },
    paper: {
      outerHex: '#F0EFEA',
      sheetHex: '#FCFCFA',
      outer: 'bg-[#F0EFEA] text-neutral-900',
      sheet: 'bg-[#FCFCFA] border-neutral-200/90 shadow-md',
      sheetBg: 'bg-[#FCFCFA]',
      bar: 'bg-[#FCFCFA]/95 border-neutral-200 text-neutral-800',
      text: 'text-neutral-900',
      muted: 'text-neutral-500',
      divider: 'border-neutral-200',
      spineShadow: 'from-black/[0.04] via-transparent to-black/[0.06]',
      drawerPanel: 'bg-white text-neutral-900 border-neutral-200',
      drawerHandle: 'bg-neutral-300',
      activeBtn: 'bg-neutral-900 text-white border-neutral-900',
      idleBtn: 'border-neutral-200 text-neutral-700 hover:bg-neutral-100',
      hoverRow: 'text-neutral-700 hover:bg-neutral-100',
      inputBg: 'bg-neutral-50 border-neutral-200 text-neutral-900',
      cardBg: 'border-neutral-200 bg-neutral-50/70',
      rangeAccent: 'accent-neutral-900',
      ring: 'ring-2 ring-neutral-900',
      primaryBtn: 'bg-neutral-900 hover:bg-neutral-800 text-white',
      isDark: false,
    },
    sepia: {
      outerHex: '#EDE3D2',
      sheetHex: '#F7F1E5',
      outer: 'bg-[#EDE3D2] text-[#362819]',
      sheet: 'bg-[#F7F1E5] border-[#D8C9B2] shadow-md',
      sheetBg: 'bg-[#F7F1E5]',
      bar: 'bg-[#F7F1E5]/95 border-[#D8C9B2] text-[#362819]',
      text: 'text-[#362819]',
      muted: 'text-[#7A634C]',
      divider: 'border-[#D8C9B2]',
      spineShadow: 'from-[#362819]/[0.07] via-transparent to-[#362819]/[0.09]',
      drawerPanel: 'bg-[#F7F1E5] text-[#362819] border-[#D8C9B2]',
      drawerHandle: 'bg-[#D8C9B2]',
      activeBtn: 'bg-[#3B2A1A] text-[#FAF5EC] border-[#3B2A1A]',
      idleBtn: 'border-[#D8C9B2] text-[#362819] hover:bg-[#EDE3D2]',
      hoverRow: 'text-[#362819] hover:bg-[#EDE3D2]',
      inputBg: 'bg-[#EDE3D2] border-[#D8C9B2] text-[#362819]',
      cardBg: 'border-[#D8C9B2] bg-[#EDE3D2]/40',
      rangeAccent: 'accent-[#3B2A1A]',
      ring: 'ring-2 ring-[#3B2A1A]',
      primaryBtn: 'bg-[#3B2A1A] hover:bg-[#2B1E12] text-[#FAF5EC]',
      isDark: false,
    },
    sage: {
      outerHex: '#E3ECE4',
      sheetHex: '#EFF5F0',
      outer: 'bg-[#E3ECE4] text-[#1F2C22]',
      sheet: 'bg-[#EFF5F0] border-[#C2D3C4] shadow-md',
      sheetBg: 'bg-[#EFF5F0]',
      bar: 'bg-[#EFF5F0]/95 border-[#C2D3C4] text-[#1F2C22]',
      text: 'text-[#1F2C22]',
      muted: 'text-[#526956]',
      divider: 'border-[#C2D3C4]',
      spineShadow: 'from-[#1F2C22]/[0.06] via-transparent to-[#1F2C22]/[0.08]',
      drawerPanel: 'bg-[#EFF5F0] text-[#1F2C22] border-[#C2D3C4]',
      drawerHandle: 'bg-[#C2D3C4]',
      activeBtn: 'bg-[#233827] text-[#F4F8F4] border-[#233827]',
      idleBtn: 'border-[#C2D3C4] text-[#1F2C22] hover:bg-[#E3ECE4]',
      hoverRow: 'text-[#1F2C22] hover:bg-[#E3ECE4]',
      inputBg: 'bg-[#E3ECE4] border-[#C2D3C4] text-[#1F2C22]',
      cardBg: 'border-[#C2D3C4] bg-[#E3ECE4]/50',
      rangeAccent: 'accent-[#233827]',
      ring: 'ring-2 ring-[#233827]',
      primaryBtn: 'bg-[#233827] hover:bg-[#19291C] text-[#F4F8F4]',
      isDark: false,
    },
    apple: {
      outerHex: '#E8F3D9',
      sheetHex: '#F5FBE9',
      outer: 'bg-[#E8F3D9] text-[#1A2B12]',
      sheet: 'bg-[#F5FBE9] border-[#BBD896] shadow-md',
      sheetBg: 'bg-[#F5FBE9]',
      bar: 'bg-[#F5FBE9]/95 border-[#BBD896] text-[#1A2B12]',
      text: 'text-[#1A2B12]',
      muted: 'text-[#4D6F39]',
      divider: 'border-[#BBD896]',
      spineShadow: 'from-[#1A2B12]/[0.06] via-transparent to-[#1A2B12]/[0.08]',
      drawerPanel: 'bg-[#F5FBE9] text-[#1A2B12] border-[#BBD896]',
      drawerHandle: 'bg-[#BBD896]',
      activeBtn: 'bg-[#2D6A1B] text-[#F5FBE9] border-[#2D6A1B]',
      idleBtn: 'border-[#BBD896] text-[#1A2B12] hover:bg-[#E8F3D9]',
      hoverRow: 'text-[#1A2B12] hover:bg-[#E8F3D9]',
      inputBg: 'bg-[#E8F3D9] border-[#BBD896] text-[#1A2B12]',
      cardBg: 'border-[#BBD896] bg-[#E8F3D9]/55',
      rangeAccent: 'accent-[#2D6A1B]',
      ring: 'ring-2 ring-[#2D6A1B]',
      primaryBtn: 'bg-[#2D6A1B] hover:bg-[#215013] text-[#F5FBE9]',
      isDark: false,
    },
    eink: {
      outerHex: '#EAEAEA',
      sheetHex: '#FFFFFF',
      outer: 'bg-[#EAEAEA] text-black',
      sheet: 'bg-white border-neutral-300 shadow-xs',
      sheetBg: 'bg-white',
      bar: 'bg-white border-black/20 text-black',
      text: 'text-black',
      muted: 'text-neutral-600',
      divider: 'border-neutral-300',
      spineShadow: 'from-transparent via-transparent to-transparent',
      drawerPanel: 'bg-white text-black border-neutral-300',
      drawerHandle: 'bg-neutral-400',
      activeBtn: 'bg-black text-white border-black',
      idleBtn: 'border-neutral-300 text-black hover:bg-neutral-100',
      hoverRow: 'text-black hover:bg-neutral-100',
      inputBg: 'bg-white border-neutral-400 text-black',
      cardBg: 'border-neutral-300 bg-neutral-50',
      rangeAccent: 'accent-black',
      ring: 'ring-2 ring-black',
      primaryBtn: 'bg-black hover:bg-neutral-800 text-white',
      isDark: false,
    },
    dark: {
      outerHex: '#0F0F0F',
      sheetHex: '#171717',
      outer: 'bg-[#0F0F0F] text-neutral-200',
      sheet: 'bg-[#171717] border-neutral-800 shadow-xl',
      sheetBg: 'bg-[#171717]',
      bar: 'bg-[#171717]/95 border-neutral-800 text-neutral-200',
      text: 'text-neutral-200',
      muted: 'text-neutral-400',
      divider: 'border-neutral-800',
      spineShadow: 'from-black/35 via-transparent to-black/40',
      drawerPanel: 'bg-[#181818] text-neutral-100 border-neutral-800',
      drawerHandle: 'bg-neutral-700',
      activeBtn: 'bg-neutral-100 text-neutral-900 border-neutral-100',
      idleBtn: 'border-neutral-700 text-neutral-200 hover:bg-neutral-800',
      hoverRow: 'text-neutral-200 hover:bg-neutral-800',
      inputBg: 'bg-[#121212] border-neutral-700 text-neutral-100',
      cardBg: 'border-neutral-800 bg-[#202020]',
      rangeAccent: 'accent-neutral-200',
      ring: 'ring-2 ring-neutral-200',
      primaryBtn: 'bg-neutral-100 hover:bg-neutral-200 text-neutral-900',
      isDark: true,
    },
    monokai: {
      outerHex: '#272822',
      sheetHex: '#2F3029',
      outer: 'bg-[#272822] text-[#F8F8F2]',
      sheet: 'bg-[#2F3029] border-[#49483E] shadow-xl',
      sheetBg: 'bg-[#2F3029]',
      bar: 'bg-[#2F3029]/95 border-[#49483E] text-[#F8F8F2]',
      text: 'text-[#F8F8F2]',
      muted: 'text-[#A59F85]',
      divider: 'border-[#49483E]',
      spineShadow: 'from-black/30 via-transparent to-black/35',
      drawerPanel: 'bg-[#2F3029] text-[#F8F8F2] border-[#49483E]',
      drawerHandle: 'bg-[#75715E]',
      activeBtn: 'bg-[#A6E22E] text-[#1E1F1A] border-[#A6E22E]',
      idleBtn: 'border-[#49483E] text-[#F8F8F2] hover:bg-[#3E3D32]',
      hoverRow: 'text-[#F8F8F2] hover:bg-[#3E3D32]',
      inputBg: 'bg-[#21221D] border-[#49483E] text-[#F8F8F2]',
      cardBg: 'border-[#49483E] bg-[#272822]/70',
      rangeAccent: 'accent-[#A6E22E]',
      ring: 'ring-2 ring-[#A6E22E]',
      primaryBtn: 'bg-[#A6E22E] hover:bg-[#93CC25] text-[#1E1F1A]',
      isDark: true,
    },
    dracula: {
      outerHex: '#282A36',
      sheetHex: '#313442',
      outer: 'bg-[#282A36] text-[#F8F8F2]',
      sheet: 'bg-[#313442] border-[#44475A] shadow-xl',
      sheetBg: 'bg-[#313442]',
      bar: 'bg-[#313442]/95 border-[#44475A] text-[#F8F8F2]',
      text: 'text-[#F8F8F2]',
      muted: 'text-[#9AA8D6]',
      divider: 'border-[#44475A]',
      spineShadow: 'from-black/30 via-transparent to-black/35',
      drawerPanel: 'bg-[#313442] text-[#F8F8F2] border-[#44475A]',
      drawerHandle: 'bg-[#6272A4]',
      activeBtn: 'bg-[#BD93F9] text-[#1C1D26] border-[#BD93F9]',
      idleBtn: 'border-[#44475A] text-[#F8F8F2] hover:bg-[#44475A]',
      hoverRow: 'text-[#F8F8F2] hover:bg-[#44475A]',
      inputBg: 'bg-[#21222C] border-[#44475A] text-[#F8F8F2]',
      cardBg: 'border-[#44475A] bg-[#282A36]/75',
      rangeAccent: 'accent-[#BD93F9]',
      ring: 'ring-2 ring-[#BD93F9]',
      primaryBtn: 'bg-[#BD93F9] hover:bg-[#AB7DF7] text-[#1C1D26]',
      isDark: true,
    },
    nord: {
      outerHex: '#2E3440',
      sheetHex: '#3B4252',
      outer: 'bg-[#2E3440] text-[#ECEFF4]',
      sheet: 'bg-[#3B4252] border-[#4C566A] shadow-xl',
      sheetBg: 'bg-[#3B4252]',
      bar: 'bg-[#3B4252]/95 border-[#4C566A] text-[#ECEFF4]',
      text: 'text-[#ECEFF4]',
      muted: 'text-[#A8B3C5]',
      divider: 'border-[#4C566A]',
      spineShadow: 'from-black/28 via-transparent to-black/35',
      drawerPanel: 'bg-[#3B4252] text-[#ECEFF4] border-[#4C566A]',
      drawerHandle: 'bg-[#616E88]',
      activeBtn: 'bg-[#88C0D0] text-[#1F242D] border-[#88C0D0]',
      idleBtn: 'border-[#4C566A] text-[#ECEFF4] hover:bg-[#434C5E]',
      hoverRow: 'text-[#ECEFF4] hover:bg-[#434C5E]',
      inputBg: 'bg-[#272C36] border-[#4C566A] text-[#ECEFF4]',
      cardBg: 'border-[#4C566A] bg-[#2E3440]/70',
      rangeAccent: 'accent-[#88C0D0]',
      ring: 'ring-2 ring-[#88C0D0]',
      primaryBtn: 'bg-[#88C0D0] hover:bg-[#75B2C4] text-[#1F242D]',
      isDark: true,
    },
    midnight: {
      outerHex: '#080C17',
      sheetHex: '#111827',
      outer: 'bg-[#080C17] text-[#E2E8F0]',
      sheet: 'bg-[#111827] border-[#1E293B] shadow-xl',
      sheetBg: 'bg-[#111827]',
      bar: 'bg-[#111827]/95 border-[#1E293B] text-[#E2E8F0]',
      text: 'text-[#E2E8F0]',
      muted: 'text-[#8FA1B8]',
      divider: 'border-[#1E293B]',
      spineShadow: 'from-black/40 via-transparent to-black/45',
      drawerPanel: 'bg-[#111827] text-[#E2E8F0] border-[#1E293B]',
      drawerHandle: 'bg-[#3B4D6B]',
      activeBtn: 'bg-[#60A5FA] text-[#07101F] border-[#60A5FA]',
      idleBtn: 'border-[#1E293B] text-[#E2E8F0] hover:bg-[#1E293B]',
      hoverRow: 'text-[#E2E8F0] hover:bg-[#1E293B]',
      inputBg: 'bg-[#0B101E] border-[#1E293B] text-[#E2E8F0]',
      cardBg: 'border-[#1E293B] bg-[#0B101E]/75',
      rangeAccent: 'accent-[#60A5FA]',
      ring: 'ring-2 ring-[#60A5FA]',
      primaryBtn: 'bg-[#60A5FA] hover:bg-[#4B93EC] text-[#07101F]',
      isDark: true,
    },
  };

  const th = themeClasses[normalizeReaderTheme(prefs.theme)];

  useEffect(() => {
    const frameColor = isMobileViewport && !isNativePdf ? th.sheetHex : th.outerHex;
    applyWindowFrameTheme(frameColor, th.isDark);
  }, [th.sheetHex, th.outerHex, th.isDark, isMobileViewport, isNativePdf]);

  const renderPageContent = (
    page: MeasuredPage | undefined,
    pageNum: number,
    alignNum: 'left' | 'right' | 'center',
    chapterTransitionHint?: string,
    chapterCtx?: { index: number; title: string; pageTotal: number; charTotal?: number },
    hidePageNum = false
  ) => {
    const chIdx = chapterCtx ? chapterCtx.index : chapterIndex;
    const chTitle = chapterCtx ? chapterCtx.title : currentChapter?.title;
    const pgTotal = chapterCtx ? chapterCtx.pageTotal : totalPages;
    const pageRange =
      page && !hidePageNum
        ? getSheetBookPageRange(chIdx, page, pageNum, pgTotal, chapterCtx?.charTotal)
        : null;
    const displayedPageLabel = pageRange
      ? isDoubleSpread
        ? `${alignNum === 'right' ? pageRange.endPage : pageRange.startPage}`
        : pageRange.startPage === pageRange.endPage
        ? `${pageRange.startPage}`
        : `${pageRange.startPage}–${pageRange.endPage}`
      : null;

    return (
      <div
        className="flex flex-col justify-between h-full overflow-hidden"
        style={{
          paddingLeft: `${effectiveMarginX}px`,
          paddingRight: `${effectiveMarginX}px`,
          paddingTop: `${effectiveMarginY}px`,
          paddingBottom: isMobileViewport
            ? '6px'
            : `${Math.max(10, Math.floor(effectiveMarginY * 0.6))}px`,
        }}
      >
        <div className="overflow-hidden flex-1">
          {!page ? (
            <div className="h-full flex flex-col items-center justify-center text-center opacity-60 select-none px-4">
              <div className={`w-10 h-px border-t ${th.divider} mb-3`} />
              <div className={`text-xs font-sans ${th.muted}`}>
                {chapterTransitionHint || chTitle}
              </div>
              <div className={`w-10 h-px border-t ${th.divider} mt-3`} />
            </div>
          ) : (
            <div
              style={{
                fontFamily: prefs.fontFamily,
                fontSize: `${prefs.fontSize}px`,
                lineHeight: prefs.lineHeight,
                textAlign: prefs.textAlign,
              }}
            >
              {page.showHeader && (
                <div className="mb-[18px]">
                  <div
                    className={`text-[11px] font-sans uppercase tracking-[0.06em] mb-[10px] ${th.muted}`}
                  >
                    {book.author} · {chIdx + 1} / {totalChapters}
                  </div>
                  <h2
                    className={`font-display font-semibold leading-[1.25] ${
                      isMobileViewport ? 'text-[22px]' : 'text-[24px]'
                    }`}
                  >
                    {chTitle}
                  </h2>
                </div>
              )}

              {page.paragraphs.map((para, idx) => (
                <p
                  key={idx}
                  className={th.text}
                  style={{
                    marginBottom:
                      idx < page.paragraphs.length - 1 ? `${prefs.paraSpacing}px` : '0px',
                    overflowWrap: 'break-word',
                  }}
                >
                  {para.text}
                </p>
              ))}
            </div>
          )}
        </div>

        <div
          className={`pt-1 sm:pt-2 text-[11px] font-mono tabular-nums ${th.muted} ${
            alignNum === 'left'
              ? 'text-left'
              : alignNum === 'right'
              ? 'text-right'
              : 'text-center'
          }`}
        >
          {displayedPageLabel !== null ? `${displayedPageLabel} / ${estimatedBookTotalPages}` : ''}
        </div>
      </div>
    );
  };

  const flipAnimationClass =
    skipNextAnim || effectiveFlipMode === 'flipbook'
      ? ''
      : effectiveFlipMode === 'slide'
      ? turnDir === 'next'
        ? 'animate-[pageSlideNext_180ms_ease-out]'
        : 'animate-[pageSlidePrev_180ms_ease-out]'
      : effectiveFlipMode === 'fade'
      ? 'animate-[fadeIn_160ms_ease-out]'
      : '';

  const drawerLabelCls = th.muted;
  const drawerActiveBtnCls = th.activeBtn;
  const drawerIdleBtnCls = th.idleBtn;
  const drawerRangeCls = `w-full ${th.rangeAccent}`;
  const headerActiveIconCls = th.activeBtn;

  const flipModeOptions = (
    allow3D
      ? [
          ['flipbook', t.reader.flipFlipbook],
          ['slide', t.reader.flipSlide],
          ['fade', t.reader.flipFade],
          ['instant', t.reader.flipInstant],
          ['scroll', t.reader.flipScroll],
        ]
      : [
          ['slide', t.reader.flipSlide],
          ['fade', t.reader.flipFade],
          ['instant', t.reader.flipInstant],
          ['scroll', t.reader.flipScroll],
        ]
  ) as Array<readonly [FlipMode, string]>;

  const settingsContent = (
    <div className="space-y-5">
      {/* 1 Page / 2 Pages Spread (Desktop only — mobile is strictly 1 page) */}
      {!isMobileViewport && (
        <div className="space-y-2">
          <label className={`block text-xs font-medium ${drawerLabelCls}`}>
            {t.reader.layoutMode}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  spreadMode: 'single',
                  flipMode: p.flipMode === 'scroll' ? (allow3D ? 'flipbook' : 'slide') : p.flipMode,
                }))
              }
              className={`h-10 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 ${
                prefs.spreadMode === 'single' && effectiveFlipMode !== 'scroll'
                  ? drawerActiveBtnCls
                  : drawerIdleBtnCls
              }`}
            >
              <Square className="h-3.5 w-3.5" />
              {t.reader.onePage}
            </button>
            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  spreadMode: 'double',
                  flipMode: p.flipMode === 'scroll' ? (allow3D ? 'flipbook' : 'slide') : p.flipMode,
                }))
              }
              className={`h-10 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 ${
                prefs.spreadMode === 'double' && effectiveFlipMode !== 'scroll'
                  ? drawerActiveBtnCls
                  : drawerIdleBtnCls
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {t.reader.twoPages}
            </button>
          </div>
        </div>
      )}

      {/* Page Turn / Flip Type */}
      <div className="space-y-1.5">
        <label className={`block text-xs font-medium ${drawerLabelCls}`}>
          {t.reader.flipMode}
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {flipModeOptions.map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, flipMode: mode }))}
              className={`h-9 px-2 rounded-lg border text-xs font-medium truncate ${
                mode === 'flipbook' ? 'col-span-2' : ''
              } ${effectiveFlipMode === mode ? drawerActiveBtnCls : drawerIdleBtnCls}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Color Themes */}
      <div className="space-y-2">
        <label className={`block text-xs font-medium ${drawerLabelCls}`}>
          {t.reader.colorTheme}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, theme: 'auto' }))}
            className={`col-span-2 h-9 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 ${
              drawerIdleBtnCls
            } ${prefs.theme === 'auto' ? th.ring : ''}`}
          >
            <span
              aria-hidden="true"
              className="relative h-4 w-4 rounded-md border border-current/25 shrink-0 overflow-hidden"
              style={{ background: 'linear-gradient(135deg, #FAFAFA 50%, #1C1C22 50%)' }}
            >
              <span
                className="absolute right-0.5 bottom-0.5 h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: 'AccentColor' }}
              />
            </span>
            <span className="truncate">{t.reader.themeAuto}</span>
          </button>
          {(
            [
              ['paper', t.reader.themePaper, 'bg-[#FCFCFA] text-neutral-900 border-neutral-300'],
              ['sepia', t.reader.themeSepia, 'bg-[#F7F1E5] text-[#362819] border-[#D8C9B2]'],
              ['sage', t.reader.themeSage, 'bg-[#EFF5F0] text-[#1F2C22] border-[#C2D3C4]'],
              ['apple', t.reader.themeApple, 'bg-[#F5FBE9] text-[#1A2B12] border-[#BBD896]'],
              ['eink', t.reader.themeEink, 'bg-white text-black border-black'],
              ['dark', t.reader.themeDark, 'bg-[#171717] text-neutral-200 border-neutral-700'],
              ['monokai', t.reader.themeMonokai, 'bg-[#2F3029] text-[#F8F8F2] border-[#A6E22E]/60'],
              ['dracula', t.reader.themeDracula, 'bg-[#313442] text-[#F8F8F2] border-[#BD93F9]/60'],
              ['nord', t.reader.themeNord, 'bg-[#3B4252] text-[#ECEFF4] border-[#88C0D0]/60'],
              ['midnight', t.reader.themeMidnight, 'bg-[#111827] text-[#E2E8F0] border-[#60A5FA]/60'],
            ] as const
          ).map(([id, label, cls]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, theme: id }))}
              className={`h-9 px-2.5 rounded-lg border text-xs font-medium truncate ${cls} ${
                prefs.theme === id ? th.ring : ''
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Standard Font Family */}
      <div className="space-y-1.5">
        <label className={`block text-xs font-medium ${drawerLabelCls}`}>
          {t.reader.fontFamily}
        </label>
        <select
          value={prefs.fontFamily}
          onChange={(e) => setPrefs((p) => ({ ...p, fontFamily: e.target.value }))}
          className={`w-full h-10 px-2.5 rounded-lg border text-xs ${th.inputBg}`}
        >
          {BUILTIN_READER_FONTS.map((font) => (
            <option key={font.id} value={font.family}>
              {font.name}
            </option>
          ))}
        </select>
      </div>

      {/* Font Size */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className={drawerLabelCls}>{t.reader.fontSize}</span>
          <span className="font-mono tabular-nums">{prefs.fontSize}px</span>
        </div>
        <input
          type="range"
          min={12}
          max={28}
          value={prefs.fontSize}
          onChange={(e) => setPrefs((p) => ({ ...p, fontSize: Number(e.target.value) }))}
          className={drawerRangeCls}
        />
      </div>

      {/* Line Height */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className={drawerLabelCls}>{t.reader.lineHeight}</span>
          <span className="font-mono tabular-nums">{prefs.lineHeight.toFixed(2)}</span>
        </div>
        <input
          type="range"
          min={1.25}
          max={2.2}
          step={0.05}
          value={prefs.lineHeight}
          onChange={(e) => setPrefs((p) => ({ ...p, lineHeight: Number(e.target.value) }))}
          className={drawerRangeCls}
        />
      </div>

      {/* Side Margins (min 30px; default 50 desktop / 32 mobile) */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className={drawerLabelCls}>{t.reader.sideMargin}</span>
          <span className="font-mono tabular-nums">{activeSideMargin}px</span>
        </div>
        <input
          type="range"
          min={30}
          max={88}
          step={2}
          value={activeSideMargin}
          onChange={(e) => {
            const val = Math.max(MIN_SIDE_MARGIN, Number(e.target.value));
            setPrefs((p) =>
              isMobileViewport ? { ...p, sideMarginMobile: val } : { ...p, sideMargin: val }
            );
          }}
          className={drawerRangeCls}
        />
      </div>

      {/* Top/Bottom Padding */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className={drawerLabelCls}>{t.reader.verticalPadding}</span>
          <span className="font-mono tabular-nums">{prefs.verticalPadding}px</span>
        </div>
        <input
          type="range"
          min={12}
          max={64}
          step={4}
          value={prefs.verticalPadding}
          onChange={(e) => setPrefs((p) => ({ ...p, verticalPadding: Number(e.target.value) }))}
          className={drawerRangeCls}
        />
      </div>

      {/* Paragraph Spacing */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className={drawerLabelCls}>{t.reader.paraSpacing}</span>
          <span className="font-mono tabular-nums">{prefs.paraSpacing}px</span>
        </div>
        <input
          type="range"
          min={6}
          max={28}
          step={2}
          value={prefs.paraSpacing}
          onChange={(e) => setPrefs((p) => ({ ...p, paraSpacing: Number(e.target.value) }))}
          className={drawerRangeCls}
        />
      </div>

      {/* Alignment */}
      <div className="space-y-1.5">
        <label className={`block text-xs font-medium ${drawerLabelCls}`}>
          {t.reader.textAlign}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, textAlign: 'left' }))}
            className={`h-9 rounded-lg border text-xs font-medium ${
              prefs.textAlign === 'left' ? drawerActiveBtnCls : drawerIdleBtnCls
            }`}
          >
            {t.reader.alignLeft}
          </button>
          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, textAlign: 'justify' }))}
            className={`h-9 rounded-lg border text-xs font-medium ${
              prefs.textAlign === 'justify' ? drawerActiveBtnCls : drawerIdleBtnCls
            }`}
          >
            {t.reader.alignJustify}
          </button>
        </div>
      </div>
    </div>
  );

  const tocContent = (
    <div className="space-y-1">
      {book.chapters.map((ch, idx) => {
        const chStartPage = Math.max(
          1,
          Math.min(
            estimatedBookTotalPages,
            Math.floor(Math.min(0.999999, chapterWeights[idx]?.start || 0) * estimatedBookTotalPages) + 1
          )
        );
        return (
          <button
            key={ch.id}
            type="button"
            onClick={() => {
              goToChapter(idx);
              setDrawerTab('none');
            }}
            className={`w-full min-h-[42px] text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
              idx === chapterIndex ? `${th.activeBtn} font-medium` : th.hoverRow
            }`}
          >
            <span className="truncate">
              <span className="font-mono opacity-60 mr-2">{idx + 1}.</span>
              {ch.title}
            </span>
            <span className="font-mono text-[11px] opacity-60 shrink-0 tabular-nums">
              {chStartPage}
            </span>
          </button>
        );
      })}
    </div>
  );

  const bookmarksContent = (
    <div className="space-y-4">
      <button
        type="button"
        onClick={handleAddBookmark}
        className={`w-full h-10 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${th.primaryBtn}`}
      >
        <Plus className="h-3.5 w-3.5" />
        {t.reader.addBookmark}
      </button>

      <div className="space-y-2">
        {(progress?.bookmarks || []).length === 0 ? (
          <p className={`text-xs py-4 text-center ${drawerLabelCls}`}>—</p>
        ) : (
          (progress?.bookmarks || []).map((bm) => (
            <div
              key={bm.id}
              className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${th.cardBg}`}
            >
              <button
                type="button"
                onClick={() => {
                  goToChapter(bm.chapterIndex);
                  setDrawerTab('none');
                }}
                className="text-left min-w-0 flex-1"
              >
                <div className="text-xs font-medium truncate">{bm.chapterTitle}</div>
                <div className={`text-[11px] font-mono mt-0.5 ${drawerLabelCls}`}>
                  {bm.percentage}%
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleRemoveBookmark(bm.id)}
                aria-label="Remove bookmark"
                className={`p-2 hover:text-red-600 ${drawerLabelCls}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const prevMobilePage =
    safePageIndex > 0
      ? pages[safePageIndex - 1]
      : totalChapters === 1 && totalPages > 1
      ? pages[totalPages - 1]
      : undefined;
  const nextMobilePage =
    safePageIndex + 1 < totalPages
      ? pages[safePageIndex + 1]
      : totalChapters === 1 && totalPages > 1
      ? pages[0]
      : undefined;
  const prevChapterHint =
    safePageIndex === 0 && totalChapters > 1
      ? `← ${book.chapters[(chapterIndex - 1 + totalChapters) % totalChapters]?.title || ''}`
      : undefined;
  const nextChapterHint =
    safePageIndex === totalPages - 1 && totalChapters > 1
      ? `${book.chapters[(chapterIndex + 1) % totalChapters]?.title || ''} →`
      : undefined;

  return (
    <div
      ref={readerRootRef}
      style={
        {
          ...(autoReaderStyle || {}),
          '--r-bg': th.outerHex,
          '--r-sheet': th.sheetHex,
        } as CSSProperties
      }
      className={`fixed inset-0 z-50 flex flex-col ${
        isMobileViewport && !isNativePdf ? th.sheet : th.outer
      } transition-colors duration-200`}
    >
      {/* Offscreen Measurement Container for Exact Pagination */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 pointer-events-none opacity-0"
        style={{ width: `${contentWidth}px` }}
      />

      {/* Reader Header: Persistent on desktop; floating overlay on mobile toggled by center tap */}
      <header
        className={`h-14 border-b px-3 sm:px-6 flex items-center justify-between gap-2 backdrop-blur-md transition-all duration-200 ${th.bar} ${
          isMobileViewport
            ? `fixed top-0 inset-x-0 z-30 shadow-md ${
                hudVisible
                  ? 'translate-y-0 opacity-100'
                  : '-translate-y-full opacity-0 pointer-events-none'
              }`
            : 'shrink-0'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={async () => {
              await syncProgress(chapterIndex);
              await handleExitReader();
            }}
            className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-xs font-medium hover:opacity-75 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.reader.backToLibrary}</span>
          </button>
          <span className={`hidden sm:inline text-xs ${th.muted}`}>/</span>
          <span className="hidden sm:inline text-sm font-medium truncate max-w-xs">
            {book.title}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          {syncBadge && (
            <span className="hidden md:inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 mr-2">
              <Check className="h-3.5 w-3.5" />
              {t.reader.progressSaved}
            </span>
          )}

          {!isMobileViewport && !isNativePdf && (
            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  spreadMode: p.spreadMode === 'single' ? 'double' : 'single',
                  flipMode: p.flipMode === 'scroll' ? (allow3D ? 'flipbook' : 'slide') : p.flipMode,
                }))
              }
              title={t.reader.layoutMode}
              className="min-h-[38px] px-2.5 rounded-lg border border-current/15 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10"
            >
              {isDoubleSpread ? (
                <>
                  <Columns2 className="h-3.5 w-3.5" />
                  <span>{t.reader.twoPages}</span>
                </>
              ) : (
                <>
                  <Square className="h-3.5 w-3.5" />
                  <span>{t.reader.onePage}</span>
                </>
              )}
            </button>
          )}

          {!isNativePdf && (
            <>
              <button
                type="button"
                onClick={() => setDrawerTab(drawerTab === 'toc' ? 'none' : 'toc')}
                aria-label={t.reader.chapters}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                  drawerTab === 'toc'
                    ? headerActiveIconCls
                    : 'hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <List className="h-4 w-4" />
                <span className="hidden md:inline">{t.reader.chapters}</span>
              </button>

              <button
                type="button"
                onClick={() => setDrawerTab(drawerTab === 'bookmarks' ? 'none' : 'bookmarks')}
                aria-label={t.reader.bookmarks}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                  drawerTab === 'bookmarks'
                    ? headerActiveIconCls
                    : 'hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <BookmarkIcon className="h-4 w-4" />
                <span className="hidden md:inline">{t.reader.bookmarks}</span>
              </button>

              <button
                type="button"
                onClick={() => setDrawerTab(drawerTab === 'typography' ? 'none' : 'typography')}
                aria-label={t.reader.typography}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                  drawerTab === 'typography'
                    ? headerActiveIconCls
                    : 'hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Sliders className="h-4 w-4" />
                <span className="hidden md:inline">{t.reader.typography}</span>
              </button>
            </>
          )}

          {!isMobileViewport && (
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? t.reader.exitFullscreen : t.reader.fullscreen}
              aria-label={isFullscreen ? t.reader.exitFullscreen : t.reader.fullscreen}
              className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center ${
                isFullscreen ? headerActiveIconCls : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="relative flex-1 flex overflow-hidden">
        {isNativePdf ? (
          <div className="flex-1 flex flex-col">
            <div className={`px-4 py-2 border-b ${th.divider} flex items-center justify-between text-xs`}>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <FileText className="h-4 w-4" />
                {book.title} (PDF)
              </span>
              <a
                href={`/api/books/${book.id}/download`}
                className="inline-flex items-center gap-1.5 font-medium hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                {t.bookModal.downloadFile}
              </a>
            </div>
            <iframe
              title={book.title}
              src={`/api/books/${book.id}/pdf`}
              className="flex-1 w-full border-0 bg-neutral-200 dark:bg-neutral-900"
            />
          </div>
        ) : effectiveFlipMode === 'scroll' ? (
          /* Continuous Scroll Mode (respects >=30px side margins on all viewports) */
          <div
            ref={scrollContainerRef}
            onClick={() => isMobileViewport && setHudVisible((v) => !v)}
            onScroll={(e) => {
              userNavigatedRef.current = true;
              const el = e.currentTarget;
              const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
              setScrollFraction(maxScroll <= 0 ? 1 : Math.max(0, Math.min(1, el.scrollTop / maxScroll)));
            }}
            className="flex-1 overflow-y-auto"
            style={{
              paddingLeft: isMobileViewport ? '0px' : `${effectiveMarginX}px`,
              paddingRight: isMobileViewport ? '0px' : `${effectiveMarginX}px`,
              paddingTop: isMobileViewport ? '0px' : `${prefs.verticalPadding}px`,
              paddingBottom: isMobileViewport ? '40px' : `${prefs.verticalPadding + 40}px`,
            }}
          >
            <article
              className={`mx-auto max-w-3xl ${
                isMobileViewport ? 'py-6 min-h-full' : `rounded-xl border p-6 sm:p-10 ${th.sheet}`
              }`}
              style={{
                ...(isMobileViewport
                  ? {
                      paddingLeft: `${effectiveMarginX}px`,
                      paddingRight: `${effectiveMarginX}px`,
                    }
                  : {}),
                fontFamily: prefs.fontFamily,
                fontSize: `${prefs.fontSize}px`,
                lineHeight: prefs.lineHeight,
                textAlign: prefs.textAlign,
              }}
            >
              <div className={`text-xs font-sans uppercase tracking-wider mb-3 ${th.muted}`}>
                {book.author} · {chapterIndex + 1} / {totalChapters}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold mb-7 leading-snug">
                {currentChapter?.title}
              </h2>

              <div className="flex flex-col" style={{ gap: `${prefs.paraSpacing}px` }}>
                {paragraphs.map((para, i) => (
                  <p key={i} className={th.text}>
                    {para}
                  </p>
                ))}
              </div>

              <div className="mt-14 pt-6 border-t border-current/15 flex items-center justify-between gap-4 font-sans">
                <button
                  type="button"
                  disabled={chapterIndex === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    goToChapter(chapterIndex - 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-current/20 text-xs font-medium disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {t.reader.prevPage}
                </button>

                {chapterIndex < totalChapters - 1 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      goToChapter(chapterIndex + 1);
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-medium ${drawerActiveBtnCls}`}
                  >
                    {t.reader.nextPage}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await syncProgress(chapterIndex, 100, 'finished');
                      onExit();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                  >
                    <Check className="h-4 w-4" />
                    {t.reader.markComplete}
                  </button>
                )}
              </div>
            </article>
          </div>
        ) : (
          /* Paginated Stage: Mobile Fullscreen Sheet Carousel / Desktop 1 or 2 Page Book Spread */
          <div
            className="relative flex-1 flex items-stretch overflow-hidden select-none sm:select-text touch-pan-y"
            onTouchStart={(e) => {
              if (!isMobileViewport) return;
              const startX = e.touches[0].clientX;
              // Leave outer 24px OS screen-edge zones strictly free for browser/PWA back-swipe navigation
              if (startX <= 24 || startX >= window.innerWidth - 24) {
                touchRef.current = null;
                return;
              }
              if (carouselTimerRef.current) {
                window.clearTimeout(carouselTimerRef.current);
                carouselTimerRef.current = null;
              }
              setCarouselTransition(false);
              touchRef.current = {
                x: startX,
                y: e.touches[0].clientY,
                time: Date.now(),
                lock: 'none',
              };
            }}
            onTouchMove={(e) => {
              if (!isMobileViewport || !touchRef.current) return;
              const dx = e.touches[0].clientX - touchRef.current.x;
              const dy = e.touches[0].clientY - touchRef.current.y;

              if (touchRef.current.lock === 'none') {
                if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
                  touchRef.current.lock = 'horizontal';
                } else if (Math.abs(dy) > 12) {
                  touchRef.current.lock = 'vertical';
                }
              }

              if (touchRef.current.lock === 'horizontal') {
                if ((dx > 0 && !hasPrev) || (dx < 0 && !hasNext)) {
                  setDragOffsetX(dx * 0.22);
                } else {
                  setDragOffsetX(dx);
                }
              }
            }}
            onTouchEnd={(e) => {
              if (!isMobileViewport || !touchRef.current) return;
              const touch = touchRef.current;
              const dx = e.changedTouches[0].clientX - touch.x;
              const elapsed = Date.now() - touch.time;
              touchRef.current = null;

              if (touch.lock !== 'horizontal') {
                setDragOffsetX(0);
                return;
              }

              const isNextSwipe = (dx < -48 || (elapsed < 260 && dx < -22)) && hasNext;
              const isPrevSwipe = (dx > 48 || (elapsed < 260 && dx > 22)) && hasPrev;

              if (isNextSwipe) {
                triggerMobileCarouselTurn('next');
              } else if (isPrevSwipe) {
                triggerMobileCarouselTurn('prev');
              } else {
                setCarouselTransition(true);
                setDragOffsetX(0);
                carouselTimerRef.current = window.setTimeout(() => {
                  setCarouselTransition(false);
                }, 180);
              }
            }}
            onClick={(e) => {
              if (!isMobileViewport) return;
              if (Math.abs(dragOffsetX) > 6) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = (e.clientX - rect.left) / rect.width;
              if (relX < 0.22) {
                if (hasPrev) triggerMobileCarouselTurn('prev');
              } else if (relX > 0.78) {
                if (hasNext) triggerMobileCarouselTurn('next');
              } else {
                setHudVisible((v) => !v);
              }
            }}
          >
            {/* Desktop Left Turn Gutter */}
            <button
              type="button"
              onClick={() => handlePrev()}
              disabled={!hasPrev}
              aria-label={t.reader.prevPage}
              className="hidden md:flex w-12 lg:w-14 shrink-0 items-center justify-center opacity-45 hover:opacity-100 disabled:opacity-10 transition-opacity"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            {/* Stage Measured by ResizeObserver */}
            <div ref={stageRef} className="flex-1 flex items-center justify-center overflow-hidden">
              {isMobileViewport ? (
                effectiveFlipMode === 'flipbook' ? (
                  /* MOBILE 3D FLIPBOOK SINGLE SHEET */
                  <div
                    className="relative flipbook-stage overflow-hidden"
                    style={{ width: `${sheetWidth}px`, height: `${sheetHeight}px` }}
                  >
                    {(() => {
                      const activeFlip = flipAnim && !flipAnim.isDouble ? flipAnim : null;
                      const fromCtx = activeFlip
                        ? {
                            index: activeFlip.fromChapterIndex,
                            title: activeFlip.fromChapterTitle,
                            pageTotal: Math.max(1, activeFlip.fromPages.length),
                            charTotal: activeFlip.fromChapterCharTotal,
                          }
                        : undefined;
                      const basePage =
                        activeFlip?.dir === 'prev'
                          ? activeFlip.fromPages[activeFlip.fromPageIndex]
                          : pages[safePageIndex];
                      const baseNum =
                        activeFlip?.dir === 'prev'
                          ? activeFlip.fromPageIndex + 1
                          : safePageIndex + 1;
                      const baseCtx = activeFlip?.dir === 'prev' ? fromCtx : undefined;

                      const dragTiltDeg =
                        !activeFlip && dragOffsetX !== 0
                          ? Math.max(-22, Math.min(22, dragOffsetX * 0.08))
                          : 0;

                      return (
                        <>
                          <div
                            className={`relative h-full w-full overflow-hidden transition-transform duration-150 ${th.sheetBg}`}
                            style={
                              dragTiltDeg !== 0
                                ? {
                                    transform: `rotateY(${dragTiltDeg}deg)`,
                                    transformOrigin: dragTiltDeg < 0 ? 'left center' : 'right center',
                                  }
                                : undefined
                            }
                          >
                            {renderPageContent(basePage, baseNum, 'center', undefined, baseCtx)}
                            {activeFlip && (
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/22 via-black/8 to-transparent animate-[flipbookShadeFade_360ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]"
                              />
                            )}
                          </div>

                          {activeFlip && (
                            <div
                              key={activeFlip.id}
                              className={`pointer-events-none absolute inset-0 origin-left flipbook-leaf ${
                                activeFlip.dir === 'next'
                                  ? 'animate-[flipbookSingleNext_360ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]'
                                  : 'animate-[flipbookSinglePrev_360ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]'
                              }`}
                            >
                              <div
                                className={`flipbook-face absolute inset-0 overflow-hidden border-r ${th.divider} ${th.sheetBg}`}
                                style={{ backgroundColor: th.sheetHex }}
                              >
                                {activeFlip.dir === 'next'
                                  ? renderPageContent(
                                      activeFlip.fromPages[activeFlip.fromPageIndex],
                                      activeFlip.fromPageIndex + 1,
                                      'center',
                                      undefined,
                                      fromCtx
                                    )
                                  : renderPageContent(pages[safePageIndex], safePageIndex + 1, 'center')}
                                <div
                                  aria-hidden="true"
                                  className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${
                                    th.isDark
                                      ? 'from-black/22 via-white/[0.04] to-black/20'
                                      : 'from-black/14 via-white/15 to-black/12'
                                  } animate-[flipbookCurlShade_360ms_ease-in-out]`}
                                />
                              </div>
                              <div
                                className={`flipbook-face-back absolute inset-0 ${th.sheetBg}`}
                                style={{ backgroundColor: th.sheetHex }}
                              />
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  /* MOBILE FULL-SCREEN INTERACTIVE SHEET CAROUSEL */
                  <div
                    className="relative overflow-hidden"
                    style={{ width: `${sheetWidth}px`, height: `${sheetHeight}px` }}
                  >
                    <div
                      className={`flex h-full ${
                        carouselTransition ? 'transition-transform duration-175 ease-out' : ''
                      }`}
                      style={{
                        width: `${sheetWidth * 3}px`,
                        transform: `translate3d(${-sheetWidth + dragOffsetX}px, 0, 0)`,
                      }}
                    >
                      {/* Previous Sheet in Carousel */}
                      <div
                        className={`h-full overflow-hidden border-r ${th.divider}`}
                        style={{ width: `${sheetWidth}px` }}
                      >
                        {hasPrev &&
                          renderPageContent(
                            prevMobilePage,
                            safePageIndex,
                            'center',
                            prevChapterHint
                          )}
                      </div>

                      {/* Active Sheet */}
                      <div className="h-full overflow-hidden" style={{ width: `${sheetWidth}px` }}>
                        {renderPageContent(pages[safePageIndex], safePageIndex + 1, 'center')}
                      </div>

                      {/* Next Sheet in Carousel */}
                      <div
                        className={`h-full overflow-hidden border-l ${th.divider}`}
                        style={{ width: `${sheetWidth}px` }}
                      >
                        {hasNext &&
                          renderPageContent(
                            nextMobilePage,
                            safePageIndex + 2,
                            'center',
                            nextChapterHint
                          )}
                      </div>
                    </div>
                  </div>
                )
              ) : isDoubleSpread ? (
                /* DESKTOP 2-PAGE FACING BOOK SPREAD (with fast 3D Flipbook leaf when active) */
                <div
                  key={
                    effectiveFlipMode === 'instant' || effectiveFlipMode === 'flipbook'
                      ? 'static-spread'
                      : turnSeq
                  }
                  className={`relative flipbook-stage grid grid-cols-2 rounded-xl border ${th.sheet} ${flipAnimationClass}`}
                  style={{
                    width: `${sheetWidth * 2 + spineGap}px`,
                    height: `${sheetHeight}px`,
                  }}
                >
                  {(() => {
                    const activeFlip =
                      effectiveFlipMode === 'flipbook' && flipAnim && flipAnim.isDouble
                        ? flipAnim
                        : null;
                    const fromCtx = activeFlip
                      ? {
                          index: activeFlip.fromChapterIndex,
                          title: activeFlip.fromChapterTitle,
                          pageTotal: Math.max(1, activeFlip.fromPages.length),
                          charTotal: activeFlip.fromChapterCharTotal,
                        }
                      : undefined;

                    const leftPage =
                      activeFlip?.dir === 'next'
                        ? activeFlip.fromPages[activeFlip.fromPageIndex]
                        : pages[safePageIndex];
                    const leftNum =
                      activeFlip?.dir === 'next'
                        ? activeFlip.fromPageIndex + 1
                        : safePageIndex + 1;
                    const leftCtx = activeFlip?.dir === 'next' ? fromCtx : undefined;

                    const rightPage =
                      activeFlip?.dir === 'prev'
                        ? activeFlip.fromPages[activeFlip.fromPageIndex + 1]
                        : pages[safePageIndex + 1];
                    const rightNum =
                      activeFlip?.dir === 'prev'
                        ? activeFlip.fromPageIndex + 2
                        : safePageIndex + 2;
                    const rightCtx = activeFlip?.dir === 'prev' ? fromCtx : undefined;

                    const baseLeftBookNum = getSheetBookPage(
                      leftCtx ? leftCtx.index : chapterIndex,
                      leftPage,
                      leftNum,
                      leftCtx ? leftCtx.pageTotal : totalPages,
                      leftCtx?.charTotal
                    );
                    const baseRightBookNum = rightPage
                      ? getSheetBookPageRange(
                          rightCtx ? rightCtx.index : chapterIndex,
                          rightPage,
                          rightNum,
                          rightCtx ? rightCtx.pageTotal : totalPages,
                          rightCtx?.charTotal
                        ).endPage
                      : null;
                    const hideBaseRightNum =
                      baseRightBookNum !== null && baseRightBookNum <= baseLeftBookNum;

                    const flipPrevLeftBookNum = activeFlip
                      ? getSheetBookPage(
                          activeFlip.fromChapterIndex,
                          activeFlip.fromPages[activeFlip.fromPageIndex],
                          activeFlip.fromPageIndex + 1,
                          Math.max(1, activeFlip.fromPages.length),
                          activeFlip.fromChapterCharTotal
                        )
                      : null;
                    const flipPrevRightBookNum =
                      activeFlip && activeFlip.fromPages[activeFlip.fromPageIndex + 1]
                        ? getSheetBookPageRange(
                            activeFlip.fromChapterIndex,
                            activeFlip.fromPages[activeFlip.fromPageIndex + 1],
                            activeFlip.fromPageIndex + 2,
                            Math.max(1, activeFlip.fromPages.length),
                            activeFlip.fromChapterCharTotal
                          ).endPage
                        : null;
                    const hideFlipFrontRightNum =
                      flipPrevRightBookNum !== null &&
                      flipPrevLeftBookNum !== null &&
                      flipPrevRightBookNum <= flipPrevLeftBookNum;

                    const newLeftBookNum = getSheetBookPage(
                      chapterIndex,
                      pages[safePageIndex],
                      safePageIndex + 1,
                      totalPages,
                      measuredChapterTotalChars
                    );
                    const newRightBookNum = pages[safePageIndex + 1]
                      ? getSheetBookPageRange(
                          chapterIndex,
                          pages[safePageIndex + 1],
                          safePageIndex + 2,
                          totalPages,
                          measuredChapterTotalChars
                        ).endPage
                      : null;
                    const hideFlipBackRightNum =
                      newRightBookNum !== null && newRightBookNum <= newLeftBookNum;

                    return (
                      <>
                        {/* Left Base Page */}
                        <div className="relative h-full overflow-hidden rounded-l-xl">
                          {renderPageContent(leftPage, leftNum, 'left', undefined, leftCtx)}
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l ${th.spineShadow}`}
                          />
                          {activeFlip?.dir === 'prev' && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/24 via-black/6 to-transparent animate-[flipbookShadeFade_420ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]"
                            />
                          )}
                          {activeFlip?.dir === 'next' && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/18 via-transparent to-transparent animate-[flipbookShadeReveal_420ms_ease-out_forwards]"
                            />
                          )}
                        </div>

                        {/* Right Base Page */}
                        <div className={`relative h-full overflow-hidden rounded-r-xl border-l ${th.divider}`}>
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r ${th.spineShadow}`}
                          />
                          {renderPageContent(
                            rightPage,
                            rightNum,
                            'right',
                            undefined,
                            rightCtx,
                            hideBaseRightNum
                          )}
                          {activeFlip?.dir === 'next' && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/24 via-black/6 to-transparent animate-[flipbookShadeFade_420ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]"
                            />
                          )}
                          {activeFlip?.dir === 'prev' && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/18 via-transparent to-transparent animate-[flipbookShadeReveal_420ms_ease-out_forwards]"
                            />
                          )}
                        </div>

                        {/* 3D Flipping Leaf across Center Spine */}
                        {activeFlip && (
                          <div
                            key={activeFlip.id}
                            className={`pointer-events-none absolute top-0 bottom-0 w-1/2 z-20 flipbook-leaf ${
                              activeFlip.dir === 'next'
                                ? 'right-0 origin-left animate-[flipbookNextLeaf_420ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]'
                                : 'left-0 origin-right animate-[flipbookPrevLeaf_420ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]'
                            }`}
                          >
                            {/* Front Face of Turning Leaf */}
                            <div
                              className={`flipbook-face absolute inset-0 overflow-hidden ${
                                activeFlip.dir === 'next'
                                  ? `rounded-r-xl border-l ${th.divider}`
                                  : `rounded-l-xl border-r ${th.divider}`
                              } ${th.sheetBg}`}
                              style={{ backgroundColor: th.sheetHex }}
                            >
                              {activeFlip.dir === 'next'
                                ? renderPageContent(
                                    activeFlip.fromPages[activeFlip.fromPageIndex + 1],
                                    activeFlip.fromPageIndex + 2,
                                    'right',
                                    undefined,
                                    fromCtx,
                                    hideFlipFrontRightNum
                                  )
                                : renderPageContent(
                                    activeFlip.fromPages[activeFlip.fromPageIndex],
                                    activeFlip.fromPageIndex + 1,
                                    'left',
                                    undefined,
                                    fromCtx
                                  )}
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-y-0 ${
                                  activeFlip.dir === 'next' ? 'left-0 w-8 bg-gradient-to-r' : 'right-0 w-8 bg-gradient-to-l'
                                } ${th.spineShadow}`}
                              />
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${
                                  th.isDark
                                    ? 'from-black/22 via-white/[0.04] to-black/22'
                                    : 'from-black/14 via-white/15 to-black/14'
                                } animate-[flipbookCurlShade_420ms_ease-in-out]`}
                              />
                            </div>

                            {/* Back Face of Turning Leaf */}
                            <div
                              className={`flipbook-face-back absolute inset-0 overflow-hidden ${
                                activeFlip.dir === 'next'
                                  ? `rounded-l-xl border-r ${th.divider}`
                                  : `rounded-r-xl border-l ${th.divider}`
                              } ${th.sheetBg}`}
                              style={{ backgroundColor: th.sheetHex }}
                            >
                              {activeFlip.dir === 'next'
                                ? renderPageContent(pages[safePageIndex], safePageIndex + 1, 'left')
                                : renderPageContent(
                                    pages[safePageIndex + 1],
                                    safePageIndex + 2,
                                    'right',
                                    undefined,
                                    undefined,
                                    hideFlipBackRightNum
                                  )}
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-y-0 ${
                                  activeFlip.dir === 'next' ? 'right-0 w-8 bg-gradient-to-l' : 'left-0 w-8 bg-gradient-to-r'
                                } ${th.spineShadow}`}
                              />
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${
                                  th.isDark
                                    ? 'from-black/22 via-white/[0.04] to-black/22'
                                    : 'from-black/14 via-white/15 to-black/14'
                                } animate-[flipbookCurlShade_420ms_ease-in-out]`}
                              />
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              ) : (
                /* DESKTOP 1-PAGE SINGLE SHEET */
                <div
                  key={
                    effectiveFlipMode === 'instant' || effectiveFlipMode === 'flipbook'
                      ? 'static-single'
                      : turnSeq
                  }
                  className={`relative flipbook-stage rounded-xl border ${th.sheet} ${flipAnimationClass}`}
                  style={{
                    width: `${sheetWidth}px`,
                    height: `${sheetHeight}px`,
                  }}
                >
                  {(() => {
                    const activeFlip =
                      effectiveFlipMode === 'flipbook' && flipAnim && !flipAnim.isDouble
                        ? flipAnim
                        : null;
                    const fromCtx = activeFlip
                      ? {
                          index: activeFlip.fromChapterIndex,
                          title: activeFlip.fromChapterTitle,
                          pageTotal: Math.max(1, activeFlip.fromPages.length),
                          charTotal: activeFlip.fromChapterCharTotal,
                        }
                      : undefined;
                    const basePage =
                      activeFlip?.dir === 'prev'
                        ? activeFlip.fromPages[activeFlip.fromPageIndex]
                        : pages[safePageIndex];
                    const baseNum =
                      activeFlip?.dir === 'prev'
                        ? activeFlip.fromPageIndex + 1
                        : safePageIndex + 1;
                    const baseCtx = activeFlip?.dir === 'prev' ? fromCtx : undefined;

                    return (
                      <>
                        <div className="relative h-full w-full overflow-hidden rounded-xl">
                          {renderPageContent(basePage, baseNum, 'center', undefined, baseCtx)}
                          {activeFlip && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/22 via-black/8 to-transparent animate-[flipbookShadeFade_360ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]"
                            />
                          )}
                        </div>

                        {activeFlip && (
                          <div
                            key={activeFlip.id}
                            className={`pointer-events-none absolute inset-0 origin-left flipbook-leaf ${
                              activeFlip.dir === 'next'
                                ? 'animate-[flipbookSingleNext_360ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]'
                                : 'animate-[flipbookSinglePrev_360ms_cubic-bezier(0.645,0.045,0.355,1)_forwards]'
                            }`}
                          >
                            <div
                              className={`flipbook-face absolute inset-0 overflow-hidden rounded-xl border-r ${th.divider} ${th.sheetBg}`}
                              style={{ backgroundColor: th.sheetHex }}
                            >
                              {activeFlip.dir === 'next'
                                ? renderPageContent(
                                    activeFlip.fromPages[activeFlip.fromPageIndex],
                                    activeFlip.fromPageIndex + 1,
                                    'center',
                                    undefined,
                                    fromCtx
                                  )
                                : renderPageContent(pages[safePageIndex], safePageIndex + 1, 'center')}
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${
                                  th.isDark
                                    ? 'from-black/22 via-white/[0.04] to-black/20'
                                    : 'from-black/14 via-white/15 to-black/12'
                                } animate-[flipbookCurlShade_360ms_ease-in-out]`}
                              />
                            </div>
                            <div
                              className={`flipbook-face-back absolute inset-0 rounded-xl ${th.sheetBg}`}
                              style={{ backgroundColor: th.sheetHex }}
                            />
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Desktop Right Turn Gutter */}
            <button
              type="button"
              onClick={() => handleNext()}
              disabled={!hasNext}
              aria-label={t.reader.nextPage}
              className="hidden md:flex w-12 lg:w-14 shrink-0 items-center justify-center opacity-45 hover:opacity-100 disabled:opacity-10 transition-opacity"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>
        )}

        {/* Desktop Side Drawer */}
        {drawerTab !== 'none' && !isMobileViewport && (
          <aside className={`w-80 border-l p-5 overflow-y-auto shrink-0 shadow-xl ${th.drawerPanel}`}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-sm font-semibold">
                {drawerTab === 'toc'
                  ? t.reader.chapters
                  : drawerTab === 'bookmarks'
                  ? t.reader.bookmarks
                  : t.reader.typography}
              </h3>
              <button
                type="button"
                onClick={() => setDrawerTab('none')}
                className={`p-1.5 rounded-md ${th.muted} hover:opacity-80`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {drawerTab === 'toc' && tocContent}
            {drawerTab === 'bookmarks' && bookmarksContent}
            {drawerTab === 'typography' && settingsContent}
          </aside>
        )}

        {/* Mobile Bottom Sheet Drawer */}
        {drawerTab !== 'none' && isMobileViewport && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setDrawerTab('none')}
              aria-hidden="true"
            />
            <div className={`relative z-10 max-h-[78vh] rounded-t-2xl border-t flex flex-col overflow-hidden shadow-2xl ${th.drawerPanel}`}>
              <div className={`w-10 h-1 rounded-full mx-auto mt-2.5 ${th.drawerHandle}`} />
              <div className={`flex items-center justify-between px-5 py-3 border-b ${th.divider}`}>
                <h3 className="text-sm font-semibold">
                  {drawerTab === 'toc'
                    ? t.reader.chapters
                    : drawerTab === 'bookmarks'
                    ? t.reader.bookmarks
                    : t.reader.typography}
                </h3>
                <button
                  type="button"
                  onClick={() => setDrawerTab('none')}
                  className={`p-2 -mr-2 ${th.muted}`}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-5 overflow-y-auto">
                {drawerTab === 'toc' && tocContent}
                {drawerTab === 'bookmarks' && bookmarksContent}
                {drawerTab === 'typography' && settingsContent}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Progress & Turn Overlay (Floating over text on mobile when HUD is open) */}
      <footer
        className={`border-t backdrop-blur-md text-[11px] font-mono tabular-nums transition-all duration-200 ${th.bar} ${th.muted} ${
          isMobileViewport
            ? `fixed bottom-0 inset-x-0 z-30 px-3 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] ${
                hudVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-full opacity-0 pointer-events-none'
              }`
            : 'h-10 px-6 flex items-center justify-between gap-3 shrink-0'
        }`}
      >
        {isMobileViewport ? (
          <div className="space-y-2">
            {!isNativePdf && (
              <div className="flex items-center gap-3 px-1">
                <span className="shrink-0">
                  {footerPageLabel}/{estimatedBookTotalPages}
                </span>
                <input
                  type="range"
                  aria-label={t.bookModal.readingProgress}
                  min={1}
                  max={100}
                  step={1}
                  value={computedPct}
                  onChange={(e) => handleSeekBookPercent(Number(e.target.value))}
                  className={drawerRangeCls}
                />
                <span className="shrink-0">{computedPct}%</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (effectiveFlipMode === 'scroll') handlePrev();
                  else triggerMobileCarouselTurn('prev');
                }}
                disabled={!hasPrev}
                className="min-h-[40px] px-3 rounded-lg border border-current/15 inline-flex items-center gap-1 text-xs font-sans font-medium disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
                {t.reader.prevPage}
              </button>

              <span className="truncate text-center text-[11px] font-sans px-1">
                {currentChapter?.title}
                {isNativePdf ? ` · ${computedPct}%` : ''}
              </span>

              <button
                type="button"
                onClick={() => {
                  if (effectiveFlipMode === 'scroll') handleNext();
                  else triggerMobileCarouselTurn('next');
                }}
                disabled={!hasNext}
                className="min-h-[40px] px-3 rounded-lg border border-current/15 inline-flex items-center gap-1 text-xs font-sans font-medium disabled:opacity-30"
              >
                {t.reader.nextPage}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="truncate">{currentChapter?.title}</span>
            </div>

            {!isNativePdf && (
              <input
                type="range"
                aria-label={t.bookModal.readingProgress}
                min={1}
                max={100}
                step={1}
                value={computedPct}
                onChange={(e) => handleSeekBookPercent(Number(e.target.value))}
                className={`w-36 md:w-56 ${th.rangeAccent}`}
              />
            )}

            <div className="flex items-center gap-2 shrink-0">
              <span>
                {!isNativePdf
                  ? `${t.reader.pageOf} ${footerPageLabel}/${estimatedBookTotalPages} · `
                  : ''}
                {computedPct}%
              </span>
            </div>
          </>
        )}
      </footer>
    </div>
  );
}
