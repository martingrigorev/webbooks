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
}

export function BookCover({
  book,
  className = '',
  compact = false,
  enable3D,
  onCoverClick,
  coverAriaLabel,
  overlay,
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
    ? 9
    : book.pageCount
    ? Math.min(26, Math.max(16, Math.round(14 + book.pageCount / 55)))
    : 20;

  const bookVars = {
    '--book-depth': `${depthPx}px`,
  } as CSSProperties;

  const artwork = showImage ? (
    <div className="relative h-full w-full bg-[var(--t-surface-alt)]">
      <ProtectedImage
        src={book.coverUrl}
        alt={`${book.title} by ${book.author}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onFinalError={() => setImgFailed(true)}
        className="h-full w-full object-cover"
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
        className={`relative aspect-[2/3] w-full overflow-hidden ${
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
      className={`book-3d-stage ${compact ? 'book-3d-stage--compact px-0.5 pb-1' : 'px-1 pb-2'} ${className}`}
      style={bookVars}
    >
      <div className={`book-3d ${compact ? 'book-3d--compact' : ''}`}>
        {/* Back Cover + Ambient Book Shadow */}
        <div
          aria-hidden="true"
          className="book-3d-back"
          style={{
            backgroundColor: accent,
            backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.25), rgba(0,0,0,0.5))',
          }}
        />

        {/* Left Binding Spine */}
        <div
          aria-hidden="true"
          className="book-3d-spine"
          style={{
            backgroundColor: accent,
            backgroundImage: 'linear-gradient(90deg, rgba(0,0,0,0.45), rgba(0,0,0,0.18))',
          }}
        />

        {/* Right Paper Page Stack */}
        <div aria-hidden="true" className="book-3d-pages" />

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
          {overlay}
        </div>
      </div>
    </div>
  );
}
