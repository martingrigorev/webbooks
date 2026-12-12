import { BookOpen, Info, LayoutGrid, List, SlidersHorizontal, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type { Book, BookFormat, GridPrefs, ReadingProgress, ReadingStatus } from '../types.ts';
import {
  getContinueReadingLayout,
  getLibraryGridClasses,
  useDisplayPrefs,
} from '../utils/displayPrefs.ts';
import { formatBytes, getBookProgress } from '../utils/format.ts';
import { BookCover } from './BookCover.tsx';

interface LibraryViewProps {
  books: Book[];
  progress: ReadingProgress[];
  activeProfileId: string;
  searchQuery: string;
  onlyReading?: boolean;
  resetSignal?: number;
  gridPrefs?: GridPrefs;
  filterBanner?: { label: string; onClear: () => void };
  onOpenBook: (book: Book) => void;
  onReadBook: (book: Book) => void;
  onOpenUpload: () => void;
  onDropFiles: (files: FileList) => void;
  lang: LanguageCode;
}

type SortKey = 'title' | 'author' | 'recent' | 'progress';

export function LibraryView({
  books,
  progress,
  activeProfileId,
  searchQuery,
  onlyReading = false,
  resetSignal = 0,
  gridPrefs,
  filterBanner,
  onOpenBook,
  onReadBook,
  onOpenUpload,
  onDropFiles,
  lang,
}: LibraryViewProps) {
  const t = translations[lang];
  const displayPrefs = useDisplayPrefs();
  const effectiveGridPrefs = gridPrefs || displayPrefs.gridPrefs;
  const [statusFilter, setStatusFilter] = useState<'all' | ReadingStatus>(
    onlyReading ? 'reading' : 'all'
  );
  const [formatFilter, setFormatFilter] = useState<'all' | BookFormat>('all');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [isDragging, setIsDragging] = useState(false);

  const INITIAL_BATCH = 36;
  const BATCH_STEP = 36;
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_BATCH);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const isCompactDesktop =
    effectiveGridPrefs.desktopCols !== 'default' && effectiveGridPrefs.desktopCols >= 7;
  const isCompactMobile = effectiveGridPrefs.mobileCols === 3;
  const continueLayout = getContinueReadingLayout(effectiveGridPrefs);
  const effectiveGridClasses = onlyReading
    ? getLibraryGridClasses({
        ...effectiveGridPrefs,
        desktopCols:
          effectiveGridPrefs.continueDesktopCols !== 'default'
            ? (effectiveGridPrefs.continueDesktopCols === 2
                ? 3
                : effectiveGridPrefs.continueDesktopCols)
            : effectiveGridPrefs.desktopCols,
        mobileCols:
          effectiveGridPrefs.continueMobileCols !== 'default'
            ? effectiveGridPrefs.continueMobileCols
            : effectiveGridPrefs.mobileCols,
      })
    : getLibraryGridClasses(effectiveGridPrefs);

  useEffect(() => {
    if (resetSignal > 0) {
      setStatusFilter('all');
      setFormatFilter('all');
      setSortBy('recent');
    }
  }, [resetSignal]);

  const effectiveStatus = onlyReading ? 'reading' : statusFilter;

  const continueReadingBooks = useMemo(() => {
    return books
      .map((book) => ({
        book,
        prog: getBookProgress(progress, book.id, activeProfileId),
      }))
      .filter(({ prog }) => prog && prog.status === 'reading' && prog.percentage > 0 && prog.percentage < 100)
      .sort((a, b) => (b.prog?.lastReadAt || '').localeCompare(a.prog?.lastReadAt || ''));
  }, [books, progress, activeProfileId]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books
      .filter((book) => {
        if (q) {
          const hay = `${book.title} ${book.subtitle || ''} ${book.author} ${book.series || ''} ${book.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (formatFilter !== 'all' && book.format !== formatFilter) return false;
        const prog = getBookProgress(progress, book.id, activeProfileId);
        const bookStatus: ReadingStatus = prog?.status || 'unread';
        if (effectiveStatus !== 'all' && bookStatus !== effectiveStatus) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'author') return a.author.localeCompare(b.author);
        if (sortBy === 'progress') {
          const pa = getBookProgress(progress, a.id, activeProfileId)?.percentage || 0;
          const pb = getBookProgress(progress, b.id, activeProfileId)?.percentage || 0;
          return pb - pa;
        }
        return b.addedAt.localeCompare(a.addedAt);
      });
  }, [books, progress, activeProfileId, searchQuery, formatFilter, effectiveStatus, sortBy]);

  useEffect(() => {
    setVisibleLimit(INITIAL_BATCH);
  }, [searchQuery, formatFilter, effectiveStatus, sortBy, viewMode, filterBanner?.label]);

  const visibleBooks = useMemo(
    () => filteredBooks.slice(0, visibleLimit),
    [filteredBooks, visibleLimit]
  );
  const hasMoreBooks = visibleBooks.length < filteredBooks.length;

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMoreBooks || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleLimit((prev) => Math.min(filteredBooks.length, prev + BATCH_STEP));
        }
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreBooks, filteredBooks.length]);

  return (
    <div
      className="relative min-h-[calc(100vh-4rem)] p-4 sm:p-6 space-y-6 sm:space-y-8"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-black/25 backdrop-blur-xs border-2 border-dashed border-[var(--t-border-hover)] flex items-center justify-center pointer-events-none">
          <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl px-8 py-6 shadow-lg flex items-center gap-3">
            <Upload className="h-6 w-6 text-[var(--t-text)]" />
            <span className="text-base font-medium text-[var(--t-text)]">
              {t.library.dropHere}
            </span>
          </div>
        </div>
      )}

      {filterBanner && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-[var(--t-surface)] border border-[var(--t-border)]">
          <span className="text-sm font-medium text-[var(--t-text)]">
            {filterBanner.label}
          </span>
          <button
            type="button"
            onClick={filterBanner.onClear}
            className="text-xs font-medium text-[var(--t-text-secondary)] hover:underline whitespace-nowrap"
          >
            {t.library.filterAll}
          </button>
        </div>
      )}

      {/* Continue Reading Shelf */}
      {!onlyReading && !filterBanner && !searchQuery && continueReadingBooks.length > 0 && (
        <section aria-labelledby="continue-reading-heading" className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2
              id="continue-reading-heading"
              className="font-display text-base sm:text-lg font-semibold text-[var(--t-text)]"
            >
              {t.library.continueReading}
            </h2>
            <span className="text-xs text-[var(--t-text-muted)] font-mono tabular-nums">
              {continueReadingBooks.length}
            </span>
          </div>

          <div className={continueLayout.containerClass}>
            {continueReadingBooks.slice(0, continueLayout.maxVisible).map(({ book, prog }) => {
              const pct = prog?.percentage || 0;
              const isStackedCard =
                continueLayout.compactCardMobile || continueLayout.compactCardDesktop;
              const cardLayoutCls =
                continueLayout.compactCardMobile && continueLayout.compactCardDesktop
                  ? 'flex-col gap-2.5 p-2.5'
                  : continueLayout.compactCardMobile
                  ? 'flex-col md:flex-row gap-2.5 md:gap-3 p-2.5 md:p-3'
                  : continueLayout.compactCardDesktop
                  ? 'flex-row md:flex-col gap-3 md:gap-2.5 p-3'
                  : 'flex-row gap-3 p-3';

              return (
                <div
                  key={book.id}
                  className={`group flex items-stretch ${cardLayoutCls} ${
                    continueLayout.isMobileCarousel
                      ? 'w-[78vw] max-w-[290px] shrink-0 snap-start md:w-auto md:max-w-none'
                      : 'w-full'
                  } rounded-xl bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-border-hover)] shadow-xs transition-colors`}
                >
                  <button
                    type="button"
                    onClick={() => onReadBook(book)}
                    className={`shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)] rounded-md ${
                      continueLayout.compactCardMobile && continueLayout.compactCardDesktop
                        ? 'w-full'
                        : continueLayout.compactCardMobile
                        ? 'w-full md:w-20'
                        : continueLayout.compactCardDesktop
                        ? 'w-16 sm:w-20 md:w-full'
                        : 'w-16 sm:w-20'
                    }`}
                  >
                    <BookCover book={book} compact={!isStackedCard} progressPct={pct} />
                  </button>
                  <div className="flex flex-col justify-between min-w-0 flex-1 py-0.5">
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenBook(book)}
                        className={`text-left font-medium text-[var(--t-text)] hover:underline line-clamp-1 ${
                          continueLayout.compactCardMobile ? 'text-xs' : 'text-sm'
                        } ${continueLayout.compactCardDesktop ? 'md:text-xs' : 'md:text-sm'}`}
                      >
                        {book.title}
                      </button>
                      <p
                        className={`text-[var(--t-text-muted)] truncate mt-0.5 ${
                          continueLayout.compactCardMobile ? 'text-[11px]' : 'text-xs'
                        }`}
                      >
                        {book.author}
                      </p>
                    </div>

                    <div className="space-y-2 mt-2">
                      <div className="flex items-center justify-between text-xs text-[var(--t-text-muted)]">
                        <span className="truncate">
                          {book.chapters[prog?.currentChapterIndex || 0]?.title || ''}
                        </span>
                        <span className="font-mono tabular-nums font-medium text-[var(--t-text)] ml-2">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--t-track)] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-200 ${
                            pct >= 100 ? 'bg-[var(--t-progress-done)]' : 'bg-[var(--t-accent)]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-end pt-0.5">
                        <button
                          type="button"
                          onClick={() => onReadBook(book)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--t-text)] hover:underline whitespace-nowrap"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          {t.library.resume}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter & View Toolbar (Desktop only; mobile remains pure book grid) */}
      <section className="space-y-4">
        <div className="hidden md:flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          {!onlyReading ? (
            <div className="flex items-center gap-1 p-1 bg-[var(--t-segment-bg)] border border-[var(--t-border)] rounded-lg overflow-x-auto max-w-full">
              {(['all', 'reading', 'unread', 'finished'] as const).map((status) => {
                const labelMap = {
                  all: t.library.filterAll,
                  reading: t.library.filterReading,
                  unread: t.library.filterUnread,
                  finished: t.library.filterFinished,
                };
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[var(--t-active-tab)] text-[var(--t-text)] shadow-xs'
                        : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)]'
                    }`}
                  >
                    {labelMap[status]}
                  </button>
                );
              })}
            </div>
          ) : (
            <h2 className="font-display text-lg font-semibold text-[var(--t-text)]">
              {t.nav.reading}
            </h2>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Format filter"
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as 'all' | BookFormat)}
              className="h-8 px-2.5 rounded-lg bg-[var(--t-surface)] border border-[var(--t-border)] text-xs font-medium text-[var(--t-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--t-ring)]"
            >
              <option value="all">{t.library.formatAll}</option>
              <option value="EPUB">EPUB</option>
              <option value="FB2">FB2</option>
              <option value="MOBI">MOBI</option>
              <option value="PDF">PDF</option>
            </select>

            <div className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[var(--t-surface)] border border-[var(--t-border)]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--t-text-muted)]" />
              <select
                aria-label="Sort books"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="bg-transparent text-xs font-medium text-[var(--t-text-secondary)] focus:outline-none"
              >
                <option value="recent">{t.library.sortRecent}</option>
                <option value="title">{t.library.sortTitle}</option>
                <option value="author">{t.library.sortAuthor}</option>
                <option value="progress">{t.library.sortProgress}</option>
              </select>
            </div>

            <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-[var(--t-segment-bg)] border border-[var(--t-border)]">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label={t.library.gridView}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[var(--t-active-tab)] text-[var(--t-text)] shadow-xs'
                    : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label={t.library.tableView}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[var(--t-active-tab)] text-[var(--t-text)] shadow-xs'
                    : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filteredBooks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--t-border)] bg-[var(--t-surface)] py-16 px-6 text-center max-w-xl mx-auto">
            <h3 className="font-display text-lg font-semibold text-[var(--t-text)]">
              {t.library.emptyTitle}
            </h3>
            <p className="mt-1.5 text-sm text-[var(--t-text-muted)]">
              {t.library.emptyDesc}
            </p>
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-sm font-medium transition-colors"
            >
              <Upload className="h-4 w-4" />
              {t.topbar.uploadBook}
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className={effectiveGridClasses}>
            {visibleBooks.map((book) => {
              const prog = getBookProgress(progress, book.id, activeProfileId);
              const pct = prog?.percentage || 0;
              return (
                <article key={book.id} className="book-card-perf group flex flex-col">
                  <BookCover
                    book={book}
                    progressPct={pct}
                    onCoverClick={() => onReadBook(book)}
                    coverAriaLabel={`${t.library.read}: ${book.title}`}
                    overlay={
                      <div className="hidden sm:flex pointer-events-none absolute inset-x-0 bottom-1.5 px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150 items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => onReadBook(book)}
                          className="pointer-events-auto inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-[11px] font-semibold shadow-[0_4px_14px_rgba(0,0,0,0.32)] ring-1 ring-white/20 transition-colors whitespace-nowrap"
                        >
                          {!isCompactDesktop && <BookOpen className="h-3 w-3 shrink-0" />}
                          <span>{t.library.read}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenBook(book)}
                          className="pointer-events-auto inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--t-surface)]/95 hover:bg-[var(--t-surface)] text-[var(--t-text)] text-[11px] font-semibold border border-[var(--t-border)] shadow-[0_4px_14px_rgba(0,0,0,0.28)] backdrop-blur-sm transition-colors whitespace-nowrap"
                        >
                          {!isCompactDesktop && <Info className="h-3 w-3 shrink-0" />}
                          <span>{t.library.details}</span>
                        </button>
                      </div>
                    }
                  />

                  <div className="mt-2 space-y-1 px-1">
                    <div className="flex items-start justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book)}
                        className={`block text-left font-medium text-[var(--t-text)] hover:underline line-clamp-1 ${
                          isCompactMobile ? 'text-xs' : 'text-sm'
                        } ${isCompactDesktop ? 'md:text-xs' : 'md:text-sm'}`}
                      >
                        {book.title}
                      </button>
                    </div>
                    <p
                      className={`text-[var(--t-text-muted)] truncate ${
                        isCompactMobile ? 'text-[11px]' : 'text-xs'
                      } ${isCompactDesktop ? 'md:text-[11px]' : 'md:text-xs'}`}
                    >
                      {book.author}
                      {book.series ? ` · ${book.series}${book.seriesIndex ? ` #${book.seriesIndex}` : ''}` : ''}
                    </p>
                    <div
                      className={`flex items-center justify-between gap-1.5 text-[var(--t-text-muted)] font-mono tabular-nums ${
                        isCompactMobile ? 'text-[10px]' : 'text-xs'
                      } ${isCompactDesktop ? 'md:text-[11px]' : 'md:text-xs'}`}
                    >
                      <span className="truncate">
                        {book.format} · {book.pageCount} {t.library.pages}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {pct > 0 && (
                          <span
                            className={`font-medium ${
                              pct >= 100 ? 'text-[var(--t-progress-done)]' : 'text-[var(--t-text)]'
                            }`}
                          >
                            {pct}%
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenBook(book)}
                          className="sm:hidden text-[11px] font-sans font-medium text-[var(--t-text-secondary)] underline shrink-0"
                        >
                          {t.library.details}
                        </button>
                      </div>
                    </div>
                    {pct > 0 && (
                      <div
                        className="h-1 w-full rounded-full bg-[var(--t-track)] overflow-hidden"
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            pct >= 100 ? 'bg-[var(--t-progress-done)]' : 'bg-[var(--t-accent)]'
                          }`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--t-border)] text-xs font-medium text-[var(--t-text-muted)]">
                  <th className="py-2.5 px-4">{t.bookModal.title}</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">{t.bookModal.author}</th>
                  <th className="py-2.5 px-3 hidden md:table-cell">{t.bookModal.series}</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">{t.library.formatAll}</th>
                  <th className="py-2.5 px-3 text-right hidden sm:table-cell">Size</th>
                  <th className="py-2.5 px-3 text-right">{t.library.sortProgress}</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--t-border-subtle)] text-sm">
                {visibleBooks.map((book) => {
                  const prog = getBookProgress(progress, book.id, activeProfileId);
                  const pct = prog?.percentage || 0;
                  return (
                    <tr
                      key={book.id}
                      className="group hover:bg-[var(--t-hover)] transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-10 shrink-0">
                            <BookCover
                              book={book}
                              compact
                              progressPct={pct}
                              onCoverClick={() => onReadBook(book)}
                              coverAriaLabel={`${t.library.read}: ${book.title}`}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenBook(book)}
                            className="font-medium text-[var(--t-text)] hover:underline truncate text-left"
                          >
                            {book.title}
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--t-text-secondary)] hidden sm:table-cell truncate max-w-[180px]">
                        {book.author}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--t-text-muted)] hidden md:table-cell">
                        {book.series ? `${book.series}${book.seriesIndex ? ` #${book.seriesIndex}` : ''}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-[var(--t-text-muted)] hidden sm:table-cell whitespace-nowrap">
                        {book.format} · {book.pageCount} {t.library.pages}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[var(--t-text-muted)] hidden sm:table-cell">
                        {formatBytes(book.fileSizeBytes)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[var(--t-text)]">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className="hidden sm:block w-14 h-1.5 rounded-full bg-[var(--t-track)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                pct >= 100 ? 'bg-[var(--t-progress-done)]' : 'bg-[var(--t-accent)]'
                              }`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className={pct >= 100 ? 'text-[var(--t-progress-done)] font-medium' : ''}>
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onReadBook(book)}
                          className="text-xs font-medium text-[var(--t-text)] hover:underline mr-3"
                        >
                          {t.library.read}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenBook(book)}
                          className="text-xs font-medium text-[var(--t-text-muted)] hover:text-[var(--t-text)]"
                        >
                          {t.library.details}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {hasMoreBooks && (
          <div ref={loadMoreRef} className="flex justify-center pt-2 pb-4">
            <button
              type="button"
              onClick={() =>
                setVisibleLimit((prev) => Math.min(filteredBooks.length, prev + BATCH_STEP))
              }
              className="h-9 px-5 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-hover)] text-xs font-medium text-[var(--t-text-secondary)] transition-colors"
            >
              {t.library.loadMore} ({visibleBooks.length} / {filteredBooks.length})
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
