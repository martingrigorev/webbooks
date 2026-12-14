import { Coffee, Leaf, MonitorSmartphone, MoonStar, RefreshCw, Snowflake, Terminal, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type { AppTheme } from '../types.ts';
import { IconApple, IconMenu, IconMoon, IconSearch, IconSun, IconUpload } from './AppIcons.tsx';

interface TopBarProps {
  title: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenUpload: () => void;
  appTheme: AppTheme;
  onToggleTheme: () => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
  onOpenMobileNav: () => void;
  desktopPinned: boolean;
  onOpenDesktopSlide: () => void;
  lang: LanguageCode;
}

export function TopBar({
  title,
  searchQuery,
  onSearchChange,
  onOpenUpload,
  appTheme,
  onToggleTheme,
  onRefresh,
  isRefreshing = false,
  onOpenMobileNav,
  desktopPinned,
  onOpenDesktopSlide,
  lang,
}: TopBarProps) {
  const t = translations[lang];
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const themeTitle = t.settings[appTheme] || t.settings.light;

  const renderThemeIcon = () => {
    switch (appTheme) {
      case 'auto':
        return <MonitorSmartphone className="h-4 w-4" />;
      case 'coffee':
        return <Coffee className="h-4 w-4" />;
      case 'sage':
        return <Leaf className="h-4 w-4" />;
      case 'apple':
        return <IconApple className="h-4 w-4" />;
      case 'monokai':
        return <Terminal className="h-4 w-4" />;
      case 'dracula':
        return <MoonStar className="h-4 w-4" />;
      case 'nord':
        return <Snowflake className="h-4 w-4" />;
      case 'midnight':
      case 'dark':
        return <IconMoon className="h-4 w-4" />;
      default:
        return <IconSun className="h-4 w-4" />;
    }
  };

  return (
    <header className="sticky top-0 z-20 bg-[var(--t-bg-glass)] backdrop-blur-md border-b border-[var(--t-border)] px-3 sm:px-6">
      <div className="h-14 sm:h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label={t.nav.openSidebar}
            className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-lg text-[var(--t-text)] hover:bg-[var(--t-hover-strong)]"
          >
            <IconMenu className="h-5 w-5" />
          </button>
          {!desktopPinned && (
            <button
              type="button"
              onClick={onOpenDesktopSlide}
              aria-label={t.nav.openSidebar}
              title={t.nav.openSidebar}
              className="hidden lg:flex h-9 w-9 -ml-1 items-center justify-center rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] text-[var(--t-text)] hover:bg-[var(--t-hover)] transition-colors"
            >
              <IconMenu className="h-4 w-4" />
            </button>
          )}
          <h1
            className={`font-display text-base sm:text-xl font-semibold text-[var(--t-text)] truncate whitespace-nowrap ${
              desktopPinned ? 'lg:hidden' : ''
            }`}
          >
            {title}
          </h1>
        </div>

        {/* Desktop Compact Search + Theme + Upload */}
        <div className="flex items-center gap-2 sm:gap-2.5 justify-end">
          <div className="relative hidden md:block w-40 lg:w-52">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--t-text-muted)]" />
            <input
              ref={inputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.topbar.searchPlaceholder}
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-[var(--t-surface)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--t-ring)] focus:border-transparent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--t-text-muted)] hover:text-[var(--t-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? t.topbar.refreshing : t.topbar.refreshSync}
            title={isRefreshing ? t.topbar.refreshing : t.topbar.refreshSync}
            className="min-h-[36px] min-w-[36px] sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] text-[var(--t-text-secondary)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)] disabled:opacity-60 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)]"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`${t.topbar.switchTheme} (${themeTitle})`}
            title={`${t.topbar.switchTheme}: ${themeTitle}`}
            className="min-h-[36px] min-w-[36px] sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] text-[var(--t-text-secondary)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)]"
          >
            {renderThemeIcon()}
          </button>

          <button
            type="button"
            onClick={onOpenUpload}
            className="hidden md:inline-flex h-9 px-3.5 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-sm font-medium items-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)]"
          >
            <IconUpload className="h-4 w-4 shrink-0" />
            <span>{t.topbar.uploadBook}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
