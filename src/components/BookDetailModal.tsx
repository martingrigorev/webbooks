import {
  BookOpen,
  Check,
  Crop,
  Download,
  FileImage,
  Globe,
  ImagePlus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type {
  Book,
  Collection,
  InternetMetadataResult,
  PublicUser,
  ReadingProgress,
  ReadingStatus,
} from '../types.ts';
import { getClientAuthToken } from '../utils/authToken.ts';
import { cleanMetadataText, formatBytes, formatDuration, formatShortDate } from '../utils/format.ts';
import { optimizeImageFile } from '../utils/imageOptimize.ts';
import { BookCover } from './BookCover.tsx';
import { CoverCropModal } from './CoverCropModal.tsx';

interface BookDetailModalProps {
  book: Book;
  progress?: ReadingProgress;
  collections: Collection[];
  currentUser?: PublicUser | null;
  onClose: () => void;
  onReadNow: (book: Book) => void;
  onSaveMetadata: (bookId: string, updates: Partial<Book> & { coverBase64?: string }) => Promise<void>;
  onImportCoverUrl: (bookId: string, url: string, fallbackBase64?: string) => Promise<void>;
  onExtractCoverFromBook?: (bookId: string) => Promise<Book | null>;
  onUpdateProgress: (bookId: string, percentage: number, status?: ReadingStatus) => Promise<void>;
  onDeleteBook: (bookId: string) => Promise<void>;
  onShareBook?: (bookId: string) => Promise<string | null>;
  lang: LanguageCode;
}

export function BookDetailModal({
  book,
  progress,
  collections,
  currentUser,
  onClose,
  onReadNow,
  onSaveMetadata,
  onImportCoverUrl,
  onExtractCoverFromBook,
  onUpdateProgress,
  onDeleteBook,
  onShareBook,
  lang,
}: BookDetailModalProps) {
  const t = translations[lang];
  const canManageBook =
    !currentUser || currentUser.role === 'admin' || book.ownerId === currentUser.id;

  const [activeTab, setActiveTab] = useState<'overview' | 'edit'>('overview');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const [title, setTitle] = useState(book.title);
  const [subtitle, setSubtitle] = useState(book.subtitle || '');
  const [author, setAuthor] = useState(book.author);
  const [series, setSeries] = useState(book.series || '');
  const [seriesIndex, setSeriesIndex] = useState(book.seriesIndex ? String(book.seriesIndex) : '');
  const [publisher, setPublisher] = useState(book.publisher || '');
  const [publishedYear, setPublishedYear] = useState(book.publishedYear || '');
  const [isbn, setIsbn] = useState(book.isbn || '');
  const [language, setLanguage] = useState(book.language || 'en');
  const [tagsText, setTagsText] = useState(book.tags.join(', '));
  const [description, setDescription] = useState(() => cleanMetadataText(book.description));
  const [coverBase64, setCoverBase64] = useState<string | undefined>(undefined);
  const [previewCoverUrl, setPreviewCoverUrl] = useState<string>(book.coverUrl);
  const [saving, setSaving] = useState(false);

  const defaultOnlineQuery =
    book.author && book.author !== 'Unknown Author'
      ? `${book.title} ${book.author}`.replace(/[_]+/g, ' ').trim()
      : book.title.replace(/[_]+/g, ' ').trim();

  const [onlineQuery, setOnlineQuery] = useState(defaultOnlineQuery);
  const [onlineResults, setOnlineResults] = useState<InternetMetadataResult[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [searchFeedback, setSearchFeedback] = useState<'none' | 'empty' | 'error'>('none');
  const [appliedKey, setAppliedKey] = useState<string | null>(null);
  const [pendingRemoteCover, setPendingRemoteCover] = useState<{
    url?: string;
    fallbackBase64?: string;
  } | null>(null);
  const [cropModalState, setCropModalState] = useState<{
    src: string;
    allowSkipFull: boolean;
  } | null>(null);
  const [preparingCrop, setPreparingCrop] = useState(false);
  const [extractingFromBook, setExtractingFromBook] = useState(false);
  const [cropError, setCropError] = useState('');

  const pct = progress?.percentage || 0;

  const handleCoverFile = async (file?: File) => {
    if (!file) return;
    setCropError('');
    try {
      const optimized = await optimizeImageFile(file, {
        maxWidth: 1200,
        maxHeight: 1800,
        quality: 0.92,
      });
      if (!optimized) return;
      setCoverBase64(optimized);
      setPreviewCoverUrl(optimized);
      setPendingRemoteCover(null);
      setCropModalState({ src: optimized, allowSkipFull: true });
    } catch {
      setCropError(t.bookModal.cropError);
    }
  };

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read image'));
      };
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });

  const handleOpenCropCurrentCover = async () => {
    const targetSrc = coverBase64 || previewCoverUrl || book.coverUrl;
    if (!targetSrc) return;
    setCropError('');

    if (coverBase64) {
      setCropModalState({ src: coverBase64, allowSkipFull: false });
      return;
    }

    if (targetSrc.startsWith('data:image/') && !pendingRemoteCover?.url) {
      setCropModalState({ src: targetSrc, allowSkipFull: false });
      return;
    }

    setPreparingCrop(true);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'BooksApp' };
      const token = getClientAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      if (targetSrc.startsWith('/')) {
        const res = await fetch(targetSrc, { credentials: 'include', headers });
        if (!res.ok) throw new Error('Failed to load cover');
        const blob = await res.blob();
        const dataUrl = await blobToDataUrl(blob);
        setCropModalState({ src: dataUrl, allowSkipFull: false });
        return;
      }

      const res = await fetch('/api/metadata/fetch-cover-data', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: pendingRemoteCover?.url || targetSrc,
          fallbackBase64:
            pendingRemoteCover?.fallbackBase64 ||
            (targetSrc.startsWith('data:image/') ? targetSrc : undefined),
        }),
      });
      if (!res.ok) throw new Error('Failed to fetch remote cover');
      const data = (await res.json()) as { dataUrl?: string };
      if (!data.dataUrl) throw new Error('No image data');
      setCropModalState({ src: data.dataUrl, allowSkipFull: false });
    } catch {
      setCropError(t.bookModal.cropError);
    } finally {
      setPreparingCrop(false);
    }
  };

  const handleConfirmCroppedCover = async (croppedDataUrl: string) => {
    await onSaveMetadata(book.id, { coverBase64: croppedDataUrl });
    setPreviewCoverUrl(croppedDataUrl);
    setCoverBase64(undefined);
    setPendingRemoteCover(null);
    setCropModalState(null);
  };

  const handleUseFullUploadedCover = async () => {
    if (!cropModalState?.src) return;
    await onSaveMetadata(book.id, { coverBase64: cropModalState.src });
    setPreviewCoverUrl(cropModalState.src);
    setCoverBase64(undefined);
    setPendingRemoteCover(null);
    setCropModalState(null);
  };

  const handleExtractFromBook = async () => {
    if (!onExtractCoverFromBook) return;
    setCropError('');
    setExtractingFromBook(true);
    try {
      const updated = await onExtractCoverFromBook(book.id);
      if (updated?.coverUrl) {
        setPreviewCoverUrl(updated.coverUrl);
        setCoverBase64(undefined);
        setPendingRemoteCover(null);
        setAppliedKey(null);
      } else {
        setCropError(t.bookModal.extractCoverNotFound);
      }
    } catch {
      setCropError(t.bookModal.extractCoverNotFound);
    } finally {
      setExtractingFromBook(false);
    }
  };

  const handleSearchOnline = async () => {
    if (!onlineQuery.trim()) return;
    setSearchingOnline(true);
    setSearchFeedback('none');
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'BooksApp' };
      const token = getClientAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`/api/metadata/search?q=${encodeURIComponent(onlineQuery.trim())}`, {
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        setOnlineResults([]);
        setSearchFeedback('error');
        return;
      }
      const data = (await res.json()) as { results?: InternetMetadataResult[]; offline?: boolean };
      const list = data.results || [];
      setOnlineResults(list);
      if (list.length === 0) {
        setSearchFeedback(data.offline ? 'error' : 'empty');
      }
    } catch {
      setOnlineResults([]);
      setSearchFeedback('error');
    } finally {
      setSearchingOnline(false);
    }
  };

  const handleApplyOnlineResult = (item: InternetMetadataResult) => {
    if (item.title) setTitle(cleanMetadataText(item.title));
    if (item.author) setAuthor(cleanMetadataText(item.author));
    if (item.publisher) setPublisher(cleanMetadataText(item.publisher));
    if (item.publishedYear) setPublishedYear(item.publishedYear);
    if (item.isbn) setIsbn(item.isbn);
    if (item.language) setLanguage(item.language);
    if (item.description) setDescription(cleanMetadataText(item.description));
    if (item.subjects && item.subjects.length > 0) {
      setTagsText(item.subjects.join(', '));
    }
    const displayImg = item.previewDataUrl || item.coverUrl;
    if (displayImg) {
      setPreviewCoverUrl(displayImg);
      setPendingRemoteCover({
        url: item.coverUrl,
        fallbackBase64: item.previewDataUrl,
      });
      setCoverBase64(undefined);
    }
    setAppliedKey(item.key);
  };

  const handleApplyCoverOnly = (item: InternetMetadataResult) => {
    const displayImg = item.previewDataUrl || item.coverUrl;
    if (displayImg) {
      setPreviewCoverUrl(displayImg);
      setPendingRemoteCover({
        url: item.coverUrl,
        fallbackBase64: item.previewDataUrl,
      });
      setCoverBase64(undefined);
      setAppliedKey(`cover:${item.key}`);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBook) return;
    setSaving(true);
    try {
      await onSaveMetadata(book.id, {
        title: title.trim() || book.title,
        subtitle: subtitle.trim() || undefined,
        author: author.trim() || book.author,
        series: series.trim() || undefined,
        seriesIndex: seriesIndex ? Number(seriesIndex) : undefined,
        publisher: publisher.trim() || undefined,
        publishedYear: publishedYear.trim() || undefined,
        isbn: isbn.trim() || undefined,
        language: language.trim() || 'en',
        tags: tagsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        description: cleanMetadataText(description),
        coverBase64,
      });
      if (pendingRemoteCover && (pendingRemoteCover.url || pendingRemoteCover.fallbackBase64)) {
        await onImportCoverUrl(
          book.id,
          pendingRemoteCover.url || '',
          pendingRemoteCover.fallbackBase64
        );
        setPendingRemoteCover(null);
      }
      setActiveTab('overview');
    } finally {
      setSaving(false);
    }
  };

  const canToggleCollection = (col: Collection) =>
    canManageBook || Boolean(currentUser && col.ownerId === currentUser.id);

  const toggleCollection = async (col: Collection) => {
    if (!canToggleCollection(col)) return;
    const exists = book.collectionIds.includes(col.id);
    const next = exists
      ? book.collectionIds.filter((c) => c !== col.id)
      : [...book.collectionIds, col.id];
    await onSaveMetadata(book.id, { collectionIds: next });
  };

  const inputCls =
    'w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)]';
  const labelCls = 'block text-xs font-medium text-[var(--t-text-muted)] mb-1';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-[var(--t-surface)] border border-[var(--t-border)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-b border-[var(--t-border)]">
          <div className="flex items-center gap-1 p-1 bg-[var(--t-segment-bg)] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'bg-[var(--t-active-tab)] text-[var(--t-text)] shadow-xs'
                  : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)]'
              }`}
            >
              {t.bookModal.overview}
            </button>
            {canManageBook && (
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'edit'
                    ? 'bg-[var(--t-active-tab)] text-[var(--t-text)] shadow-xs'
                    : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)]'
                }`}
              >
                {t.bookModal.editMetadata}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-6">
          {activeTab === 'overview' || !canManageBook ? (
            <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 sm:gap-8">
              <div className="space-y-4">
                <div className="w-40 sm:w-full mx-auto">
                  <BookCover book={{ ...book, coverUrl: previewCoverUrl || book.coverUrl }} />
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onReadNow(book)}
                    className="w-full h-10 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <BookOpen className="h-4 w-4" />
                    {t.bookModal.readNow}
                  </button>

                  <a
                    href={`/api/books/${book.id}/download`}
                    className="w-full h-9 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface-alt)] hover:bg-[var(--t-hover-strong)] text-[var(--t-text)] text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {book.format === 'EPUB'
                      ? t.bookModal.downloadEpub
                      : `${t.bookModal.downloadFile} (${book.format})`}
                  </a>

                  {onShareBook && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={sharing}
                        onClick={async () => {
                          setSharing(true);
                          try {
                            const url = await onShareBook(book.id);
                            if (url) {
                              setSharedUrl(url);
                              setCopiedShare(true);
                              setTimeout(() => setCopiedShare(false), 2500);
                            }
                          } finally {
                            setSharing(false);
                          }
                        }}
                        className="w-full h-9 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface-alt)] hover:bg-[var(--t-hover-strong)] text-[var(--t-text)] text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {copiedShare ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5" />
                        )}
                        {copiedShare ? t.bookModal.linkCopied : t.bookModal.shareLink}
                      </button>
                      {sharedUrl && (
                        <input
                          type="text"
                          readOnly
                          value={sharedUrl}
                          onFocus={(e) => e.currentTarget.select()}
                          aria-label={t.bookModal.shareLink}
                          className="w-full h-8 px-2.5 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-[11px] font-mono text-[var(--t-text-secondary)]"
                        />
                      )}
                    </div>
                  )}

                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="w-full h-9 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {canManageBook ? t.bookModal.deleteBook : t.bookModal.removeFromLibrary}
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteBook(book.id);
                          onClose();
                        }}
                        className="flex-1 h-9 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
                      >
                        {t.bookModal.confirmDelete}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 h-9 rounded-lg border border-[var(--t-border)] text-xs text-[var(--t-text-secondary)]"
                      >
                        {t.upload.cancel}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-6 min-w-0">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[var(--t-text)]">
                    {book.title}
                  </h2>
                  {book.subtitle && (
                    <p className="text-sm text-[var(--t-text-muted)] mt-0.5">{book.subtitle}</p>
                  )}
                  <p className="text-base font-medium text-[var(--t-text-secondary)] mt-1.5">
                    {book.author}
                  </p>
                  {!canManageBook && (
                    <p className="text-[11px] text-[var(--t-text-muted)] mt-1.5">
                      {t.bookModal.sharedByAdminNote}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--t-text-muted)]">
                    <span>{book.format}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(book.fileSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {book.pageCount} {t.library.pages}
                    </span>
                    {book.publishedYear && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{book.publishedYear}</span>
                      </>
                    )}
                    {book.series && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {book.series}
                          {book.seriesIndex ? ` #${book.seriesIndex}` : ''}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[var(--t-text-secondary)] whitespace-pre-line">
                  {cleanMetadataText(book.description)}
                </p>

                {book.tags.length > 0 && (
                  <div className="text-xs text-[var(--t-text-muted)]">
                    {book.tags.join('  ·  ')}
                  </div>
                )}

                <div className="pt-4 border-t border-[var(--t-border)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--t-text-secondary)]">
                      {t.bookModal.readingProgress}
                    </span>
                    <span className="text-sm font-mono tabular-nums font-semibold text-[var(--t-text)]">
                      {pct}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={pct}
                    aria-label={t.bookModal.readingProgress}
                    onChange={(e) => onUpdateProgress(book.id, Number(e.target.value))}
                    className="w-full accent-[var(--t-accent)] cursor-pointer"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--t-text-muted)]">
                    <div className="flex items-center gap-4">
                      <span>
                        {t.bookModal.readingTime}:{' '}
                        <strong className="font-mono tabular-nums text-[var(--t-text)]">
                          {formatDuration(progress?.elapsedSeconds || 0)}
                        </strong>
                      </span>
                      <span>
                        {t.bookModal.lastRead}:{' '}
                        <strong className="text-[var(--t-text)]">
                          {progress?.lastReadAt ? formatShortDate(progress.lastReadAt) : t.bookModal.never}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateProgress(book.id, 0, 'unread')}
                        className="px-2.5 py-1 rounded-md border border-[var(--t-border)] hover:bg-[var(--t-hover)] text-[var(--t-text-secondary)]"
                      >
                        {t.bookModal.markUnread}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProgress(book.id, 100, 'finished')}
                        className="px-2.5 py-1 rounded-md border border-[var(--t-border)] hover:bg-[var(--t-hover)] text-[var(--t-text-secondary)]"
                      >
                        {t.bookModal.markFinished}
                      </button>
                    </div>
                  </div>
                </div>

                {collections.length > 0 && (
                  <div className="pt-4 border-t border-[var(--t-border)] space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--t-text-secondary)]">
                      {t.bookModal.collections}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {collections.map((col) => {
                        const checked = book.collectionIds.includes(col.id);
                        const editable = canToggleCollection(col);
                        return (
                          <button
                            key={col.id}
                            type="button"
                            disabled={!editable}
                            onClick={() => void toggleCollection(col)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              checked
                                ? 'bg-[var(--t-accent)] border-[var(--t-accent)] text-[var(--t-accent-ink)]'
                                : 'bg-[var(--t-surface-alt)] border-[var(--t-border)] text-[var(--t-text-secondary)] hover:border-[var(--t-border-hover)]'
                            } ${!editable ? 'opacity-65 cursor-default' : ''}`}
                          >
                            {checked && <Check className="h-3.5 w-3.5" />}
                            {col.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-[var(--t-border)] grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-[var(--t-text-muted)]">{t.bookModal.publisher}</div>
                    <div className="text-[var(--t-text)] mt-0.5 truncate">
                      {book.publisher || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--t-text-muted)]">{t.bookModal.isbn}</div>
                    <div className="font-mono text-[var(--t-text)] mt-0.5">
                      {book.isbn || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--t-text-muted)]">{t.bookModal.language}</div>
                    <div className="font-mono uppercase text-[var(--t-text)] mt-0.5">
                      {book.language || 'en'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-[var(--t-surface-alt)] border border-[var(--t-border)] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--t-text)]">
                  <Globe className="h-4 w-4 text-[var(--t-text-muted)]" />
                  {t.bookModal.fetchOnline}
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--t-text-muted)]" />
                    <input
                      type="text"
                      value={onlineQuery}
                      onChange={(e) => setOnlineQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSearchOnline();
                        }
                      }}
                      placeholder={t.bookModal.searchOpenLibrary}
                      className="w-full h-9 pl-8 pr-3 rounded-lg bg-[var(--t-surface)] border border-[var(--t-border)] text-xs text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchOnline}
                    disabled={searchingOnline}
                    className="h-9 px-4 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                  >
                    {searchingOnline ? t.bookModal.searching : t.bookModal.searchBtn}
                  </button>
                </div>

                {searchFeedback !== 'none' && onlineResults.length === 0 && (
                  <p className="text-xs text-[var(--t-text-muted)] pt-1">
                    {searchFeedback === 'error' ? t.bookModal.searchError : t.bookModal.noResults}
                  </p>
                )}

                {onlineResults.length > 0 && (() => {
                  const seenCoverKeys = new Set<string>();
                  const yandexCovers: InternetMetadataResult[] = [];
                  const coverOptions: InternetMetadataResult[] = [];
                  for (const res of onlineResults) {
                    const img = res.previewDataUrl || res.coverUrl;
                    if (!img) continue;
                    const sig = res.coverUrl || img;
                    if (seenCoverKeys.has(sig)) continue;
                    seenCoverKeys.add(sig);
                    if (res.source === 'Yandex Images') {
                      yandexCovers.push(res);
                    } else {
                      coverOptions.push(res);
                    }
                  }
                  const metaOptions = onlineResults.filter((res) => !res.coverOnly);
                  const yandexSearchUrl = `https://yandex.ru/images/search?text=${encodeURIComponent(
                    `${onlineQuery.trim()} обложка книги`
                  )}`;
                  const googleSearchUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                    `${onlineQuery.trim()} book cover`
                  )}`;

                  return (
                    <div className="space-y-3 pt-1">
                      {yandexCovers.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-[var(--t-text-muted)] font-medium">
                            <span>{t.bookModal.yandexImages}</span>
                            <a
                              href={yandexSearchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] underline hover:text-[var(--t-text)]"
                            >
                              {t.bookModal.yandexImages} ↗
                            </a>
                          </div>
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {yandexCovers.map((res) => {
                              const isCoverApplied = appliedKey === `cover:${res.key}`;
                              const thumbSrc = res.previewDataUrl || res.coverUrl;
                              return (
                                <button
                                  key={`ya:${res.key}`}
                                  type="button"
                                  onClick={() => handleApplyCoverOnly(res)}
                                  title={`${res.source || ''} · ${res.title}`}
                                  className={`relative w-14 aspect-[5/8] rounded-md overflow-hidden shrink-0 border transition-transform hover:scale-105 bg-[var(--t-surface)] ${
                                    isCoverApplied
                                      ? 'ring-2 ring-[var(--t-accent)] border-[var(--t-accent)]'
                                      : 'border-[var(--t-border)]'
                                  }`}
                                >
                                  <img
                                    src={thumbSrc}
                                    alt={res.title}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-fill"
                                  />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {coverOptions.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs text-[var(--t-text-muted)] font-medium">
                            <span>{t.bookModal.altCovers}</span>
                            <div className="flex items-center gap-3">
                              {yandexCovers.length === 0 && (
                                <a
                                  href={yandexSearchUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] underline hover:text-[var(--t-text)]"
                                >
                                  {t.bookModal.yandexImages} ↗
                                </a>
                              )}
                              <a
                                href={googleSearchUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] underline hover:text-[var(--t-text)]"
                              >
                                {t.bookModal.googleImages} ↗
                              </a>
                            </div>
                          </div>
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {coverOptions.map((res) => {
                              const isCoverApplied = appliedKey === `cover:${res.key}`;
                              const thumbSrc = res.previewDataUrl || res.coverUrl;
                              return (
                                <button
                                  key={`cov:${res.key}`}
                                  type="button"
                                  onClick={() => handleApplyCoverOnly(res)}
                                  title={`${res.source || ''} · ${res.title}`}
                                  className={`relative w-14 aspect-[5/8] rounded-md overflow-hidden shrink-0 border transition-transform hover:scale-105 bg-[var(--t-surface)] ${
                                    isCoverApplied
                                      ? 'ring-2 ring-[var(--t-accent)] border-[var(--t-accent)]'
                                      : 'border-[var(--t-border)]'
                                  }`}
                                >
                                  <img
                                    src={thumbSrc}
                                    alt={res.title}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-fill"
                                  />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {metaOptions.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-[var(--t-text-muted)] font-medium">
                            <span>{t.bookModal.foundCandidates}</span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--t-surface)] font-mono border border-[var(--t-border)]">
                              {metaOptions.length}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto p-1 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)]/40">
                            {metaOptions.map((res) => {
                              const isAllApplied = appliedKey === res.key;
                              const isCoverApplied = appliedKey === `cover:${res.key}`;
                              const hasCover = Boolean(res.previewDataUrl || res.coverUrl);

                              return (
                                <div
                                  key={res.key}
                                  className="flex items-start gap-2.5 p-2 rounded-lg bg-[var(--t-surface)] border border-[var(--t-border)]"
                                >
                                  <button
                                    type="button"
                                    onClick={() => hasCover && handleApplyCoverOnly(res)}
                                    title={hasCover ? t.bookModal.applyCoverOnly : undefined}
                                    disabled={!hasCover}
                                    className={`w-11 aspect-[5/8] rounded overflow-hidden bg-[var(--t-surface-alt)] shrink-0 border border-[var(--t-border)] ${
                                      hasCover ? 'hover:opacity-85 cursor-pointer' : 'cursor-default'
                                    } ${isCoverApplied ? 'ring-2 ring-[var(--t-accent)]' : ''}`}
                                  >
                                    {hasCover ? (
                                      <img
                                        src={res.previewDataUrl || res.coverUrl}
                                        alt={res.title}
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full object-fill"
                                      />
                                    ) : (
                                      <div className="h-full w-full flex items-center justify-center text-[10px] text-[var(--t-text-muted)]">
                                        —
                                      </div>
                                    )}
                                  </button>

                                  <div className="min-w-0 flex-1 flex flex-col justify-between self-stretch">
                                    <div>
                                      <div className="flex items-center gap-1.5 text-[10px] text-[var(--t-text-muted)]">
                                        {res.source && <span className="font-medium">{res.source}</span>}
                                        {res.language && <span className="uppercase">· {res.language}</span>}
                                      </div>
                                      <div className="text-xs font-semibold text-[var(--t-text)] line-clamp-1" title={res.title}>
                                        {res.title}
                                      </div>
                                      <div className="text-[11px] text-[var(--t-text-muted)] line-clamp-1">
                                        {res.author} {res.publishedYear ? `· ${res.publishedYear}` : ''}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 pt-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleApplyOnlineResult(res)}
                                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                                          isAllApplied
                                            ? 'bg-[var(--t-accent)] text-[var(--t-accent-ink)] font-semibold'
                                            : 'bg-[var(--t-surface-alt)] text-[var(--t-text)] hover:bg-[var(--t-hover-strong)]'
                                        }`}
                                      >
                                        {isAllApplied ? t.bookModal.applied : t.bookModal.applyAll}
                                      </button>
                                      {hasCover && (
                                        <button
                                          type="button"
                                          onClick={() => handleApplyCoverOnly(res)}
                                          className={`px-2 py-0.5 rounded text-[11px] font-medium border border-[var(--t-border)] transition-colors ${
                                            isCoverApplied
                                              ? 'bg-[var(--t-accent)] text-[var(--t-accent-ink)] font-semibold'
                                              : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-surface-alt)]'
                                          }`}
                                        >
                                          {isCoverApplied ? t.bookModal.applied : t.bookModal.applyCoverOnly}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-6">
                <div className="space-y-2.5">
                  <div className="w-36 sm:w-full mx-auto">
                    <BookCover book={{ ...book, title, author, coverUrl: previewCoverUrl }} />
                  </div>
                  <label className="w-full h-9 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface-alt)] hover:bg-[var(--t-hover-strong)] text-xs font-medium text-[var(--t-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {t.bookModal.uploadCover}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = '';
                        void handleCoverFile(f);
                      }}
                    />
                  </label>
                  {(previewCoverUrl || book.coverUrl) && (
                    <button
                      type="button"
                      disabled={preparingCrop || extractingFromBook}
                      onClick={() => void handleOpenCropCurrentCover()}
                      className="w-full h-9 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface-alt)] hover:bg-[var(--t-hover-strong)] text-xs font-medium text-[var(--t-text)] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      {preparingCrop ? t.bookModal.loadingCoverForCrop : t.bookModal.cropCover}
                    </button>
                  )}
                  {onExtractCoverFromBook && (
                    <button
                      type="button"
                      disabled={extractingFromBook || preparingCrop}
                      onClick={() => void handleExtractFromBook()}
                      className="w-full h-9 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface-alt)] hover:bg-[var(--t-hover-strong)] text-xs font-medium text-[var(--t-text)] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <FileImage className="h-3.5 w-3.5" />
                      {extractingFromBook
                        ? t.bookModal.extractingFromBook
                        : t.bookModal.extractFromBook}
                    </button>
                  )}
                  {cropError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 leading-snug">
                      {cropError}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className={labelCls}>{t.bookModal.title}</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.bookModal.subtitle}</label>
                    <input
                      type="text"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.bookModal.author}</label>
                    <input
                      type="text"
                      required
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.bookModal.series}</label>
                    <input
                      type="text"
                      value={series}
                      onChange={(e) => setSeries(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.bookModal.seriesIndex}</label>
                    <input
                      type="number"
                      step="0.5"
                      value={seriesIndex}
                      onChange={(e) => setSeriesIndex(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.bookModal.publisher}</label>
                    <input
                      type="text"
                      value={publisher}
                      onChange={(e) => setPublisher(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>{t.bookModal.year}</label>
                      <input
                        type="text"
                        value={publishedYear}
                        onChange={(e) => setPublishedYear(e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>{t.bookModal.language}</label>
                      <input
                        type="text"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>{t.bookModal.isbn}</label>
                    <input
                      type="text"
                      value={isbn}
                      onChange={(e) => setIsbn(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.bookModal.tags}</label>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelCls}>{t.bookModal.description}</label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full p-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)]"
                    />
                  </div>

                  <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('overview')}
                      className="px-4 h-9 rounded-lg border border-[var(--t-border)] text-xs font-medium text-[var(--t-text-secondary)] hover:bg-[var(--t-hover)]"
                    >
                      {t.upload.cancel}
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 h-9 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium disabled:opacity-50"
                    >
                      {saving ? t.bookModal.saving : t.bookModal.saveChanges}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {cropModalState && (
        <CoverCropModal
          imageSrc={cropModalState.src}
          allowSkipFull={cropModalState.allowSkipFull}
          onConfirm={handleConfirmCroppedCover}
          onUseFull={cropModalState.allowSkipFull ? handleUseFullUploadedCover : undefined}
          onCancel={() => setCropModalState(null)}
          lang={lang}
        />
      )}
    </div>
  );
}
