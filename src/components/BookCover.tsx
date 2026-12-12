import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { Book } from '../types.ts';
import { useDisplayPrefs } from '../utils/displayPrefs.ts';
import { ProtectedImage } from './ProtectedImage.tsx';

interface BookCoverProps {
  book: Pick<Book, 'title' | 'author' | 'coverUrl' | 'coverAccent' | 'format'> & {
    pageCount?: number;
  };
  className?: string;
  compact?: boolean;
  enable3D?: boolean;
  onCoverClick?: () => void;
  coverAriaLabel?: string;
  overlay?: ReactNode;
  progressPct?: number;
}

export function BookCover({
  book,
  className = '',
  compact = false,
  enable3D,
  onCoverClick,
  coverAriaLabel,
  overlay,
  progressPct = 0,
}: BookCoverProps) {
  const { enable3DEffects } = useDisplayPrefs();
  const use3D = enable3D ?? enable3DEffects;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [book.coverUrl]);

  const showImage = Boolean(book.coverUrl) && !imgFailed;
  const accent = book.coverAccent || '#1E3A5F';

  const depthPx = compact
    ? 16
    : book.pageCount
    ? Math.min(44, Math.max(28, Math.round(26 + book.pageCount / 38)))
    : 34;

  const pct = Math.max(0, Math.min(100, Math.round(progressPct || 0)));
  const ribbonLeftPct = Math.min(92, Math.max(8, pct));

  const bookVars = {
    '--book-depth': `${depthPx}px`,
  } as CSSProperties;

  const artwork = showImage ? (
    <div className="relative h-full w-full bg-[var(--t-surface-alt)] flex items-center justify-center overflow-hidden">
      <ProtectedImage
        src={book.coverUrl}
        alt={`${book.title} by ${book.author}`}
        width={compact ? 160 : 300}
        height={compact ? 256 : 480}
        referrerPolicy="no-referrer"
        loading="lazy"
        fetchPriority={compact ? 'low' : 'auto'}
        onFinalError={() => setImgFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  ) : (
    <div
      className={`relative h-full w-full flex flex-col justify-between select-none ${
        compact ? 'p-1.5' : 'p-4'
      }`}
      style={{
        backgroundColor: accent,
        backgroundImage:
          'radial-gradient(circle at 85% 15%, rgba(255,255,255,0.14), transparent 55%), linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.28) 100%)',
      }}
    >
      <div
        className={`border border-white/25 h-full w-full flex flex-col justify-between ${
          compact ? 'p-1' : 'p-2.5'
        }`}
      >
        <div
          className={`flex items-center justify-between tracking-wider text-white/75 font-mono ${
            compact ? 'text-[7px]' : 'text-[10px]'
          }`}
        >
          <span>{book.format}</span>
          <span>B</span>
        </div>
        <div className="my-auto">
          <div
            className={`font-display font-semibold text-white leading-tight line-clamp-3 ${
              compact ? 'text-[8px]' : 'text-base'
            }`}
          >
            {book.title}
          </div>
          {!compact && (
            <div className="mt-1.5 text-xs text-white/80 line-clamp-2">{book.author}</div>
          )}
        </div>
        {!compact && <div className="h-px w-8 bg-white/40" />}
      </div>
    </div>
  );

  if (!use3D) {
    return (
      <div
        className={`relative aspect-[5/8] w-full overflow-hidden ${
          compact ? 'rounded-md' : 'rounded-lg shadow-xs group-hover:shadow-md transition-all duration-200 group-hover:-translate-y-0.5'
        } border border-[var(--t-border)] bg-[var(--t-surface-alt)] ${className}`}
      >
        {onCoverClick ? (
          <button
            type="button"
            onClick={onCoverClick}
            aria-label={coverAriaLabel || book.title}
            className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)]"
          >
            {artwork}
          </button>
        ) : (
          artwork
        )}
        {overlay}
      </div>
    );
  }

  return (
    <div
      className={`book-3d-stage relative ${compact ? 'book-3d-stage--compact px-0.5 pb-1' : 'px-1.5 pb-2.5'} ${className}`}
      style={bookVars}
    >
      <div className={`book-3d relative z-10 ${compact ? 'book-3d--compact' : ''}`}>
        {/* Back Cover + Ambient Book Shadow */}
        <div
          aria-hidden="true"
          className="book-3d-back"
          style={{
            backgroundColor: accent,
            backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.28), rgba(0,0,0,0.56))',
          }}
        />

        {/* Left Binding Spine */}
        <div
          aria-hidden="true"
          className="book-3d-spine"
          style={{
            backgroundColor: accent,
            backgroundImage:
              'linear-gradient(90deg, rgba(0,0,0,0.52) 0%, rgba(255,255,255,0.14) 24%, rgba(0,0,0,0.18) 76%, rgba(0,0,0,0.42) 100%)',
          }}
        />

        {/* Right Paper Page Stack + 3D Reading Bookmark */}
        <div aria-hidden="true" className="book-3d-pages">
          {pct > 0 && (
            <div
              className={`book-3d-bookmark ${pct >= 100 ? 'book-3d-bookmark--done' : ''}`}
              style={{ left: `calc(${ribbonLeftPct}% - ${compact ? 1.5 : 2}px)` }}
            />
          )}
        </div>

        {/* Front Cover Face */}
        <div className="book-3d-front">
          {onCoverClick ? (
            <button
              type="button"
              onClick={onCoverClick}
              aria-label={coverAriaLabel || book.title}
              className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)]"
            >
              {artwork}
            </button>
          ) : (
            artwork
          )}
          <div aria-hidden="true" className="book-3d-spine-sheen" />
        </div>
      </div>

      {overlay && (
        <div
          className={`pointer-events-none absolute z-30 overflow-hidden ${
            compact ? 'inset-x-0.5 top-0 bottom-1 rounded-md' : 'inset-x-1.5 top-0 bottom-2.5 rounded-lg'
          }`}
        >
          {overlay}
        </div>
      )}
    </div>
  );
}
