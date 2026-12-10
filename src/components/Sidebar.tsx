import { Pin, PinOff, X } from 'lucide-react';
import { useRef, useState, type SVGProps } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type { Profile, PublicUser } from '../types.ts';
import {
  BrandBooksIcon,
  IconAuthors,
  IconCollections,
  IconLibrary,
  IconReading,
  IconSeries,
  IconSettings,
  IconSignOut,
  IconUpload,
  IconUsersShield,
} from './AppIcons.tsx';

export type NavSection =
  | 'library'
  | 'reading'
  | 'authors'
  | 'series'
  | 'collections'
  | 'users'
  | 'settings';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  activeProfile: Profile;
  authUser: PublicUser;
  onOpenUpload: () => void;
  onSignOut: () => void;
  counts: {
    books: number;
    reading: number;
    authors: number;
    series: number;
    collections: number;
  };
  lang: LanguageCode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  desktopPinned: boolean;
  onToggleDesktopPin: () => void;
  desktopSlideOpen: boolean;
  onSetDesktopSlideOpen: (open: boolean) => void;
  appName?: string;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  activeProfile,
  authUser,
  onOpenUpload,
  onSignOut,
  counts,
  lang,
  mobileOpen,
  onCloseMobile,
  desktopPinned,
  onToggleDesktopPin,
  desktopSlideOpen,
  onSetDesktopSlideOpen,
  appName,
}: SidebarProps) {
  const t = translations[lang];
  const brandName = appName || t.brand;
  const [drawerDragX, setDrawerDragX] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: (props: SVGProps<SVGSVGElement>) => ReturnType<typeof IconLibrary>;
    count?: number;
  }> = [
    { id: 'library', label: t.nav.library, icon: IconLibrary, count: counts.books },
    { id: 'reading', label: t.nav.reading, icon: IconReading, count: counts.reading },
    { id: 'authors', label: t.nav.authors, icon: IconAuthors, count: counts.authors },
    { id: 'series', label: t.nav.series, icon: IconSeries, count: counts.series },
    { id: 'collections', label: t.nav.collections, icon: IconCollections, count: counts.collections },
    ...(authUser.role === 'admin'
      ? [{ id: 'users' as NavSection, label: t.nav.users, icon: IconUsersShield }]
      : []),
    { id: 'settings', label: t.nav.settings, icon: IconSettings },
  ];

  const renderPanelContent = (isDrawer: boolean, showDesktopPin: boolean) => (
    <div
      className={`relative flex h-full w-60 flex-col justify-between bg-[var(--t-surface)] border-r border-[var(--t-border)] ${
        isDrawer ? 'rounded-r-2xl shadow-2xl overflow-hidden' : ''
      }`}
    >
      {isDrawer && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-1 h-12 rounded-full bg-[var(--t-border-hover)] opacity-75"
        />
      )}

      <div className="overflow-y-auto no-scrollbar">
        <div className="flex items-center justify-between px-5 h-14 sm:h-16 border-b border-[var(--t-border)]">
          <button
            type="button"
            onClick={() => {
              onSelectSection('library');
              onCloseMobile();
              if (!desktopPinned) onSetDesktopSlideOpen(false);
            }}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)] rounded-md"
          >
            <BrandBooksIcon className="h-6 w-6 shrink-0" />
            <span className="font-display text-lg font-semibold tracking-tight text-[var(--t-text)] whitespace-nowrap">
              {brandName}
            </span>
          </button>

          {showDesktopPin && (
            <button
              type="button"
              onClick={onToggleDesktopPin}
              aria-label={desktopPinned ? t.nav.unpinSidebar : t.nav.pinSidebar}
              title={desktopPinned ? t.nav.unpinSidebar : t.nav.pinSidebar}
              className={`hidden lg:flex h-8 w-8 -mr-1.5 items-center justify-center rounded-lg transition-colors ${
                desktopPinned
                  ? 'text-[var(--t-text)] bg-[var(--t-nav-active)] hover:bg-[var(--t-hover-strong)]'
                  : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)]'
              }`}
            >
              {desktopPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-md text-[var(--t-text-muted)] hover:text-[var(--t-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="md:hidden px-3 pt-3">
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenUpload();
            }}
            className="w-full h-10 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <IconUpload className="h-4 w-4" />
            <span>{t.topbar.uploadBook}</span>
          </button>
        </div>

        <nav className="p-3 space-y-0.5" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                  if (!desktopPinned) onSetDesktopSlideOpen(false);
                }}
                className={`w-full min-h-[42px] flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)] ${
                  isActive
                    ? 'bg-[var(--t-nav-active)] text-[var(--t-text)]'
                    : 'text-[var(--t-text-secondary)] hover:bg-[var(--t-hover)] hover:text-[var(--t-text)]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`text-xs font-mono tabular-nums ml-2 ${
                      isActive ? 'text-[var(--t-text)]' : 'text-[var(--t-text-muted)]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-[var(--t-border)] space-y-1.5">
        <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[var(--t-surface-alt)] text-xs">
          <span className="truncate text-[var(--t-text-secondary)] font-mono">
            {authUser.username} · {authUser.role === 'admin' ? t.auth.adminBadge : t.auth.userBadge}
          </span>
          <button
            type="button"
            onClick={() => {
              onSignOut();
              onCloseMobile();
            }}
            aria-label={t.auth.signOut}
            title={t.auth.signOut}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[var(--t-text-secondary)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover-strong)] transition-colors"
          >
            <IconSignOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Pinned Dock */}
      {desktopPinned && (
        <aside className="hidden lg:block w-60 shrink-0 h-screen sticky top-0">
          {renderPanelContent(false, true)}
        </aside>
      )}

      {/* Desktop Unpinned Hover Trigger Strip + Slide-out Overlay */}
      {!desktopPinned && (
        <>
          <div
            aria-hidden="true"
            onMouseEnter={() => onSetDesktopSlideOpen(true)}
            className="hidden lg:block fixed left-0 top-16 bottom-0 w-3 z-30"
          />
          <div
            className={`hidden lg:block fixed inset-0 z-40 transition-opacity duration-200 ${
              desktopSlideOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
            }`}
            aria-hidden={!desktopSlideOpen}
          >
            <div
              className="fixed inset-0 bg-black/25 backdrop-blur-[1px]"
              onClick={() => onSetDesktopSlideOpen(false)}
            />
            <aside
              onMouseLeave={() => onSetDesktopSlideOpen(false)}
              className={`relative z-10 w-60 h-full transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                desktopSlideOpen ? 'translate-x-0' : '-translate-x-full'
              }`}
            >
              {renderPanelContent(true, true)}
            </aside>
          </div>
        </>
      )}

      {/* Mobile Slide-out Drawer */}
      <div
        className={`fixed inset-0 z-40 lg:hidden transition-opacity duration-250 ${
          mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className="fixed inset-0 bg-black/55 backdrop-blur-xs"
          onClick={onCloseMobile}
        />
        <aside
          onTouchStart={(e) => {
            swipeStartRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
              active: false,
            };
          }}
          onTouchMove={(e) => {
            if (!swipeStartRef.current) return;
            const dx = e.touches[0].clientX - swipeStartRef.current.x;
            const dy = e.touches[0].clientY - swipeStartRef.current.y;
            if (!swipeStartRef.current.active && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
              swipeStartRef.current.active = true;
            }
            if (swipeStartRef.current.active && dx < 0) {
              setDrawerDragX(dx);
            }
          }}
          onTouchEnd={() => {
            if (drawerDragX < -72) {
              onCloseMobile();
            }
            setDrawerDragX(0);
            swipeStartRef.current = null;
          }}
          className={`relative z-10 w-76 max-w-[84vw] h-full ${
            drawerDragX === 0 ? 'transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]' : ''
          }`}
          style={{
            transform: mobileOpen
              ? `translate3d(${drawerDragX}px, 0, 0)`
              : 'translate3d(-100%, 0, 0)',
          }}
        >
          {renderPanelContent(true, false)}
        </aside>
      </div>
    </>
  );
}
