import { Check, FolderPlus, ImagePlus, Layers, LayoutGrid, List, Pencil, Share2, Trash2, Users, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type { Book, Collection, PublicUser, ReadingProgress, ShareScope } from '../types.ts';
import { getBookProgress } from '../utils/format.ts';
import { BookCover } from './BookCover.tsx';
import { ProtectedImage } from './ProtectedImage.tsx';

function ShareActionBtn({
  scope,
  value,
  label,
  onShare,
  shareLabel,
  copiedLabel,
  compact = false,
}: {
  scope: ShareScope;
  value: string;
  label: string;
  onShare?: (scope: ShareScope, value: string, label: string) => Promise<string | null>;
  shareLabel: string;
  copiedLabel: string;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!onShare) return null;

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async (e) => {
        e.stopPropagation();
        setBusy(true);
        try {
          const url = await onShare(scope, value, label);
          if (url) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2200);
          }
        } finally {
          setBusy(false);
        }
      }}
      title={`${shareLabel}: ${label}`}
      aria-label={`${shareLabel}: ${label}`}
      className={`inline-flex items-center gap-1 rounded-md text-xs font-medium transition-colors shrink-0 ${
        compact ? 'p-1.5' : 'px-2 py-1 border border-[var(--t-border)] bg-[var(--t-surface-alt)] hover:bg-[var(--t-hover-strong)]'
      } ${copied ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)]'}`}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
      {!compact && <span>{copied ? copiedLabel : shareLabel}</span>}
    </button>
  );
}

function ViewModeToggle({
  viewMode,
  onChange,
  gridLabel,
  listLabel,
}: {
  viewMode: 'grid' | 'list';
  onChange: (mode: 'grid' | 'list') => void;
  gridLabel: string;
  listLabel: string;
}) {
  return (
    <div className="flex items-center p-0.5 rounded-lg bg-[var(--t-segment-bg)] border border-[var(--t-border)]">
      <button
        type="button"
        onClick={() => onChange('grid')}
        aria-label={gridLabel}
        title={gridLabel}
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
        onClick={() => onChange('list')}
        aria-label={listLabel}
        title={listLabel}
        className={`p-1.5 rounded-md transition-colors ${
          viewMode === 'list'
            ? 'bg-[var(--t-active-tab)] text-[var(--t-text)] shadow-xs'
            : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)]'
        }`}
      >
        <List className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface AuthorsViewProps {
  books: Book[];
  onSelectAuthor: (author: string) => void;
  onShareScope?: (scope: ShareScope, value: string, label: string) => Promise<string | null>;
  lang: LanguageCode;
}

export function AuthorsView({ books, onSelectAuthor, onShareScope, lang }: AuthorsViewProps) {
  const t = translations[lang];
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const authors = useMemo(() => {
    const map = new Map<string, Book[]>();
    for (const book of books) {
      const list = map.get(book.author) || [];
      list.push(book);
      map.set(book.author, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [books]);

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-xl font-semibold text-[var(--t-text)]">
            {t.catalog.authorsTitle}
          </h2>
          <span className="text-xs font-mono tabular-nums text-[var(--t-text-muted)]">
            {authors.length}
          </span>
        </div>
        <ViewModeToggle
          viewMode={viewMode}
          onChange={setViewMode}
          gridLabel={t.catalog.gridView}
          listLabel={t.catalog.listView}
        />
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {authors.map(([author, authorBooks]) => (
            <div
              key={author}
              className="group flex items-center gap-3 p-4 rounded-xl bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-border-hover)] transition-colors"
            >
              <button
                type="button"
                onClick={() => onSelectAuthor(author)}
                className="flex items-center gap-4 min-w-0 flex-1 text-left"
              >
                <div className="flex -space-x-3 shrink-0">
                  {authorBooks.slice(0, 3).map((b) => (
                    <div key={b.id} className="w-11">
                      <BookCover book={b} compact />
                    </div>
                  ))}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-[var(--t-text-muted)] shrink-0" />
                    <span className="text-sm font-semibold text-[var(--t-text)] truncate">
                      {author}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--t-text-muted)] mt-1 font-mono tabular-nums">
                    {authorBooks.length} {t.library.booksCount}
                  </div>
                </div>
              </button>
              <ShareActionBtn
                scope="author"
                value={author}
                label={author}
                onShare={onShareScope}
                shareLabel={t.catalog.share}
                copiedLabel={t.catalog.linkCopied}
                compact
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] divide-y divide-[var(--t-border-subtle)] overflow-hidden">
          {authors.map(([author, authorBooks]) => (
            <div
              key={author}
              className="w-full flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--t-hover)] transition-colors"
            >
              <button
                type="button"
                onClick={() => onSelectAuthor(author)}
                className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
              >
                <div className="flex -space-x-2 shrink-0">
                  {authorBooks.slice(0, 3).map((b) => (
                    <div key={b.id} className="w-8">
                      <BookCover book={b} compact />
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="h-3.5 w-3.5 text-[var(--t-text-muted)] shrink-0" />
                  <span className="text-sm font-medium text-[var(--t-text)] truncate">
                    {author}
                  </span>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-[var(--t-text-muted)] font-mono tabular-nums">
                  {authorBooks.length} {t.library.booksCount}
                </span>
                <ShareActionBtn
                  scope="author"
                  value={author}
                  label={author}
                  onShare={onShareScope}
                  shareLabel={t.catalog.share}
                  copiedLabel={t.catalog.linkCopied}
                  compact
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface SeriesViewProps {
  books: Book[];
  progress: ReadingProgress[];
  activeProfileId: string;
  onSelectSeries: (series: string) => void;
  onOpenBook: (book: Book) => void;
  onShareScope?: (scope: ShareScope, value: string, label: string) => Promise<string | null>;
  lang: LanguageCode;
}

export function SeriesView({
  books,
  progress,
  activeProfileId,
  onSelectSeries,
  onOpenBook,
  onShareScope,
  lang,
}: SeriesViewProps) {
  const t = translations[lang];
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const seriesList = useMemo(() => {
    const map = new Map<string, Book[]>();
    for (const book of books) {
      if (!book.series) continue;
      const list = map.get(book.series) || [];
      list.push(book);
      map.set(book.series, list);
    }
    return Array.from(map.entries())
      .map(([name, items]) => ({
        name,
        books: items.sort((a, b) => (a.seriesIndex || 0) - (b.seriesIndex || 0)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [books]);

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-xl font-semibold text-[var(--t-text)]">
            {t.catalog.seriesTitle}
          </h2>
          <span className="text-xs font-mono tabular-nums text-[var(--t-text-muted)]">
            {seriesList.length}
          </span>
        </div>
        <ViewModeToggle
          viewMode={viewMode}
          onChange={setViewMode}
          gridLabel={t.catalog.gridView}
          listLabel={t.catalog.listView}
        />
      </div>

      {seriesList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--t-border)] p-10 text-center text-sm text-[var(--t-text-muted)]">
          {t.catalog.noSeries}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {seriesList.map(({ name, books: seriesBooks }) => {
            const avgProgress = Math.round(
              seriesBooks.reduce((acc, b) => {
                const p = getBookProgress(progress, b.id, activeProfileId)?.percentage || 0;
                return acc + p;
              }, 0) / seriesBooks.length
            );
            return (
              <div
                key={name}
                className="rounded-xl bg-[var(--t-surface)] border border-[var(--t-border)] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectSeries(name)}
                      className="flex items-center gap-2 font-display text-lg font-semibold text-[var(--t-text)] hover:underline text-left"
                    >
                      <Layers className="h-4 w-4 text-[var(--t-text-muted)]" />
                      {name}
                    </button>
                    <p className="text-xs text-[var(--t-text-muted)] mt-0.5 font-mono tabular-nums">
                      {seriesBooks.length} {t.catalog.volumes} · {avgProgress}%
                    </p>
                  </div>
                  <ShareActionBtn
                    scope="series"
                    value={name}
                    label={name}
                    onShare={onShareScope}
                    shareLabel={t.catalog.share}
                    copiedLabel={t.catalog.linkCopied}
                    compact
                  />
                </div>

                <div className="h-1.5 w-full rounded-full bg-[var(--t-track)] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      avgProgress >= 100 ? 'bg-[var(--t-progress-done)]' : 'bg-[var(--t-accent)]'
                    }`}
                    style={{ width: `${avgProgress}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                  {seriesBooks.map((b) => {
                    const volPct = getBookProgress(progress, b.id, activeProfileId)?.percentage || 0;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onOpenBook(b)}
                        className="group flex items-center gap-2.5 p-2 rounded-lg border border-[var(--t-border)] hover:border-[var(--t-border-hover)] text-left"
                      >
                        <div className="w-10 shrink-0">
                          <BookCover book={b} compact progressPct={volPct} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1 text-[11px] font-mono text-[var(--t-text-muted)]">
                            <span>{t.catalog.volume} {b.seriesIndex || '—'}</span>
                            {volPct > 0 && (
                              <span className={volPct >= 100 ? 'text-[var(--t-progress-done)] font-medium' : 'text-[var(--t-text)]'}>
                                {volPct}%
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-medium text-[var(--t-text)] truncate">
                            {b.title}
                          </div>
                          {volPct > 0 && (
                            <div className="mt-1 h-1 w-full rounded-full bg-[var(--t-track)] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  volPct >= 100 ? 'bg-[var(--t-progress-done)]' : 'bg-[var(--t-accent)]'
                                }`}
                                style={{ width: `${Math.min(100, volPct)}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] divide-y divide-[var(--t-border-subtle)] overflow-hidden">
          {seriesList.map(({ name, books: seriesBooks }) => {
            const avgProgress = Math.round(
              seriesBooks.reduce((acc, b) => {
                const p = getBookProgress(progress, b.id, activeProfileId)?.percentage || 0;
                return acc + p;
              }, 0) / seriesBooks.length
            );
            return (
              <div key={name} className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectSeries(name)}
                    className="flex items-center gap-2 font-display text-base font-semibold text-[var(--t-text)] hover:underline text-left"
                  >
                    <Layers className="h-4 w-4 text-[var(--t-text-muted)] shrink-0" />
                    {name}
                  </button>
                  <div className="flex items-center gap-3">
                    <div className="w-24 h-1.5 rounded-full bg-[var(--t-track)] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          avgProgress >= 100 ? 'bg-[var(--t-progress-done)]' : 'bg-[var(--t-accent)]'
                        }`}
                        style={{ width: `${avgProgress}%` }}
                      />
                    </div>
                    <span className="text-xs text-[var(--t-text-muted)] font-mono tabular-nums">
                      {seriesBooks.length} {t.catalog.volumes} · {avgProgress}%
                    </span>
                    <ShareActionBtn
                      scope="series"
                      value={name}
                      label={name}
                      onShare={onShareScope}
                      shareLabel={t.catalog.share}
                      copiedLabel={t.catalog.linkCopied}
                      compact
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {seriesBooks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onOpenBook(b)}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] hover:border-[var(--t-border-hover)] text-xs transition-colors"
                    >
                      <span className="font-mono text-[11px] text-[var(--t-text-muted)]">
                        #{b.seriesIndex || '—'}
                      </span>
                      <span className="font-medium text-[var(--t-text)] truncate max-w-[200px]">
                        {b.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CollectionsViewProps {
  collections: Collection[];
  books: Book[];
  currentUser?: PublicUser | null;
  onCreateCollection: (name: string, description: string, coverBase64?: string) => Promise<void>;
  onUpdateCollection: (
    id: string,
    updates: { name: string; description: string; coverBase64?: string; coverUrl?: string }
  ) => Promise<void>;
  onDeleteCollection: (id: string) => Promise<void>;
  onSelectCollection: (col: Collection) => void;
  onShareScope?: (scope: ShareScope, value: string, label: string) => Promise<string | null>;
  lang: LanguageCode;
}

async function processCollectionImage(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  // Resize/re-encode oversized photos or non-standard image MIME types via canvas
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1024;
      let { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve(rawDataUrl);
        return;
      }
      if (w > maxDim || h > maxDim) {
        const scale = maxDim / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const keepPng = file.type === 'image/png' || file.type === 'image/webp';
      const encoded = canvas.toDataURL(keepPng ? 'image/png' : 'image/jpeg', 0.86);
      resolve(encoded.startsWith('data:image/') ? encoded : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export function CollectionsView({
  collections,
  books,
  currentUser,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onSelectCollection,
  onShareScope,
  lang,
}: CollectionsViewProps) {
  const canManageCollection = (col: Collection) =>
    !currentUser || currentUser.role === 'admin' || col.ownerId === currentUser.id;
  const t = translations[lang];
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [createImageBase64, setCreateImageBase64] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const createFileRef = useRef<HTMLInputElement>(null);

  const [editingCol, setEditingCol] = useState<Collection | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPreviewUrl, setEditPreviewUrl] = useState<string>('');
  const [editCoverBase64, setEditCoverBase64] = useState<string | undefined>(undefined);
  const [editClearImage, setEditClearImage] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [failedCoverMap, setFailedCoverMap] = useState<Record<string, boolean>>({});
  const editFileRef = useRef<HTMLInputElement>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setCreateError('');
    try {
      await onCreateCollection(
        name.trim(),
        description.trim(),
        createImageBase64 || undefined
      );
      setName('');
      setDescription('');
      setCreateImageBase64('');
      if (createFileRef.current) createFileRef.current.value = '';
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create collection');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (col: Collection) => {
    setEditingCol(col);
    setEditName(col.name);
    setEditDesc(col.description || '');
    setEditPreviewUrl(col.coverUrl || '');
    setEditCoverBase64(undefined);
    setEditClearImage(false);
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCol || !editName.trim()) return;
    setSavingEdit(true);
    setEditError('');
    try {
      await onUpdateCollection(editingCol.id, {
        name: editName.trim(),
        description: editDesc.trim(),
        ...(editCoverBase64 ? { coverBase64: editCoverBase64 } : {}),
        ...(editClearImage && !editCoverBase64 ? { coverUrl: '' } : {}),
      });
      setFailedCoverMap((prev) => {
        const next = { ...prev };
        delete next[editingCol.id];
        return next;
      });
      setEditingCol(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save collection');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-xl font-semibold text-[var(--t-text)]">
            {t.catalog.collectionsTitle}
          </h2>
          <span className="text-xs font-mono tabular-nums text-[var(--t-text-muted)]">
            {collections.length}
          </span>
        </div>
        <ViewModeToggle
          viewMode={viewMode}
          onChange={setViewMode}
          gridLabel={t.catalog.gridView}
          listLabel={t.catalog.listView}
        />
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-xl bg-[var(--t-surface)] border border-[var(--t-border)] p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
              {t.catalog.collectionName}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Weekend Reads"
              className="w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]"
            />
          </div>
          <div className="flex-[1.3]">
            <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
              {t.catalog.collectionDesc}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="..."
              className="w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={createFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const dataUrl = await processCollectionImage(file);
                setCreateImageBase64(dataUrl);
              }}
            />
            <button
              type="button"
              onClick={() => createFileRef.current?.click()}
              title={t.catalog.collectionImage}
              className="h-9 px-3 rounded-lg border border-[var(--t-border)] hover:bg-[var(--t-hover)] text-xs font-medium text-[var(--t-text)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {createImageBase64 ? (
                <img
                  src={createImageBase64}
                  alt=""
                  className="h-5 w-5 rounded object-cover"
                />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">{t.catalog.chooseImage}</span>
            </button>
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="h-9 px-4 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FolderPlus className="h-4 w-4" />
              {t.catalog.create}
            </button>
          </div>
        </div>
        {createError && <p className="text-xs text-red-600 dark:text-red-400">{createError}</p>}
      </form>

      {collections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--t-border)] p-10 text-center text-sm text-[var(--t-text-muted)]">
          {t.catalog.noCollections}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {collections.map((col) => {
            const colBooks = books.filter((b) => b.collectionIds.includes(col.id));
            const hasCustomCover = Boolean(col.coverUrl) && !failedCoverMap[`${col.id}:${col.coverUrl}`];
            return (
              <div
                key={col.id}
                className="group rounded-xl bg-[var(--t-surface)] border border-[var(--t-border)] overflow-hidden flex flex-col justify-between"
              >
                <div
                  onClick={() => onSelectCollection(col)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCollection(col);
                    }
                  }}
                  className="relative h-36 w-full bg-[var(--t-surface-alt)] border-b border-[var(--t-border)] overflow-hidden cursor-pointer"
                >
                  {hasCustomCover && col.coverUrl ? (
                    <ProtectedImage
                      src={col.coverUrl}
                      alt={col.name}
                      onFinalError={() =>
                        setFailedCoverMap((prev) => ({
                          ...prev,
                          [`${col.id}:${col.coverUrl}`]: true,
                        }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center gap-3 px-4">
                      {colBooks.length > 0 ? (
                        colBooks.slice(0, 4).map((b) => (
                          <div key={b.id} className="w-16">
                            <BookCover book={b} compact />
                          </div>
                        ))
                      ) : (
                        <ImagePlus className="h-6 w-6 text-[var(--t-text-muted)]" />
                      )}
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCollection(col)}
                        className="font-display text-lg font-semibold text-[var(--t-text)] hover:underline text-left"
                      >
                        {col.name}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <ShareActionBtn
                          scope="collection"
                          value={col.id}
                          label={col.name}
                          onShare={onShareScope}
                          shareLabel={t.catalog.share}
                          copiedLabel={t.catalog.linkCopied}
                          compact
                        />
                        {canManageCollection(col) && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(col)}
                              aria-label={`${t.catalog.editCollection} ${col.name}`}
                              className="p-1.5 rounded-md text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCollection(col.id)}
                              aria-label={`${t.catalog.delete} ${col.name}`}
                              className="p-1.5 rounded-md text-[var(--t-text-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {col.description && (
                      <p className="text-xs text-[var(--t-text-muted)] mt-1 line-clamp-2">
                        {col.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[var(--t-border-subtle)]">
                    <div className="flex -space-x-2">
                      {colBooks.slice(0, 4).map((b) => (
                        <div key={b.id} className="w-8">
                          <BookCover book={b} compact />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectCollection(col)}
                      className="text-xs font-mono tabular-nums font-medium text-[var(--t-text)] hover:underline"
                    >
                      {colBooks.length} {t.library.booksCount}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] divide-y divide-[var(--t-border-subtle)] overflow-hidden">
          {collections.map((col) => {
            const colBooks = books.filter((b) => b.collectionIds.includes(col.id));
            const hasCustomCover = Boolean(col.coverUrl) && !failedCoverMap[`${col.id}:${col.coverUrl}`];
            return (
              <div
                key={col.id}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--t-hover)] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectCollection(col)}
                    className="h-14 w-11 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] overflow-hidden shrink-0 flex items-center justify-center"
                    aria-label={col.name}
                  >
                    {hasCustomCover && col.coverUrl ? (
                      <ProtectedImage
                        src={col.coverUrl}
                        alt={col.name}
                        onFinalError={() =>
                          setFailedCoverMap((prev) => ({
                            ...prev,
                            [`${col.id}:${col.coverUrl}`]: true,
                          }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : colBooks[0] ? (
                      <div className="w-8">
                        <BookCover book={colBooks[0]} compact />
                      </div>
                    ) : (
                      <ImagePlus className="h-4 w-4 text-[var(--t-text-muted)]" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectCollection(col)}
                      className="font-display text-base font-semibold text-[var(--t-text)] hover:underline truncate block text-left"
                    >
                      {col.name}
                    </button>
                    {col.description && (
                      <p className="text-xs text-[var(--t-text-muted)] truncate mt-0.5">
                        {col.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectCollection(col)}
                    className="text-xs font-mono tabular-nums font-medium text-[var(--t-text-secondary)] hover:underline"
                  >
                    {colBooks.length} {t.library.booksCount}
                  </button>
                  <div className="flex items-center gap-1">
                    <ShareActionBtn
                      scope="collection"
                      value={col.id}
                      label={col.name}
                      onShare={onShareScope}
                      shareLabel={t.catalog.share}
                      copiedLabel={t.catalog.linkCopied}
                      compact
                    />
                    {canManageCollection(col) && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(col)}
                          aria-label={`${t.catalog.editCollection} ${col.name}`}
                          className="p-1.5 rounded-md text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCollection(col.id)}
                          aria-label={`${t.catalog.delete} ${col.name}`}
                          className="p-1.5 rounded-md text-[var(--t-text-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editingCol && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-[var(--t-surface)] border border-[var(--t-border)] shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[var(--t-text)]">
                {t.catalog.editCollection}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCol(null)}
                className="p-1.5 rounded-lg text-[var(--t-text-muted)] hover:text-[var(--t-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--t-text-muted)]">
                {t.catalog.collectionImage}
              </label>
              <div className="relative h-36 w-full rounded-xl border border-[var(--t-border)] bg-[var(--t-surface-alt)] overflow-hidden flex items-center justify-center">
                {editPreviewUrl ? (
                  <ProtectedImage
                    src={editPreviewUrl}
                    alt={editName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center gap-2 px-4">
                    {(() => {
                      const colBooks = books.filter((b) => b.collectionIds.includes(editingCol.id));
                      return colBooks.length > 0 ? (
                        colBooks.slice(0, 4).map((b) => (
                          <div key={b.id} className="w-14">
                            <BookCover book={b} compact />
                          </div>
                        ))
                      ) : (
                        <ImagePlus className="h-7 w-7 text-[var(--t-text-muted)]" />
                      );
                    })()}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={editFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const dataUrl = await processCollectionImage(file);
                    setEditCoverBase64(dataUrl);
                    setEditPreviewUrl(dataUrl);
                    setEditClearImage(false);
                  }}
                />
                <button
                  type="button"
                  onClick={() => editFileRef.current?.click()}
                  className="h-8 px-3 rounded-lg border border-[var(--t-border)] hover:bg-[var(--t-hover)] text-xs font-medium text-[var(--t-text)] inline-flex items-center gap-1.5"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {t.catalog.chooseImage}
                </button>
                {editPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditPreviewUrl('');
                      setEditCoverBase64(undefined);
                      setEditClearImage(true);
                      if (editFileRef.current) editFileRef.current.value = '';
                    }}
                    className="h-8 px-3 rounded-lg border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium text-red-600 dark:text-red-400"
                  >
                    {t.catalog.removeImage}
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
                {t.catalog.collectionName}
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
                {t.catalog.collectionDesc}
              </label>
              <textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] resize-none"
              />
            </div>

            {editError && <p className="text-xs text-red-600 dark:text-red-400">{editError}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingCol(null)}
                className="h-9 px-3.5 rounded-lg border border-[var(--t-border)] text-xs font-medium text-[var(--t-text-secondary)] hover:bg-[var(--t-hover)]"
              >
                {t.catalog.cancel}
              </button>
              <button
                type="submit"
                disabled={savingEdit || !editName.trim()}
                className="h-9 px-4 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium disabled:opacity-50"
              >
                {t.catalog.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

