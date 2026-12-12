import { Monitor, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import { BrandBooksIcon } from './AppIcons.tsx';

interface MobileInstallPromptProps {
  visible: boolean;
  isMobile: boolean;
  isIOS: boolean;
  hasNativePrompt: boolean;
  showGuide: boolean;
  onInstall: () => void;
  onDismiss: () => void;
  lang: LanguageCode;
  appName?: string;
}

export function MobileInstallPrompt({
  visible,
  isMobile,
  isIOS,
  hasNativePrompt,
  showGuide,
  onInstall,
  onDismiss,
  lang,
  appName,
}: MobileInstallPromptProps) {
  if (!visible) return null;

  const t = translations[lang];
  const promptTitle = t.pwaInstall.title.replace('WebBooks', appName || t.brand);

  return (
    <div
      role="dialog"
      aria-label={promptTitle}
      className="fixed bottom-4 inset-x-4 md:inset-x-auto md:right-6 md:bottom-6 z-40"
    >
      <div className="mx-auto max-w-md md:w-[390px] rounded-2xl border border-[var(--t-border)] bg-[var(--t-surface)] backdrop-blur-md shadow-2xl p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-[var(--t-surface-alt)] border border-[var(--t-border)] flex items-center justify-center shrink-0">
            <BrandBooksIcon className="h-6 w-6" />
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-[var(--t-text)] leading-snug">
              {promptTitle}
            </h3>
            <p className="text-xs text-[var(--t-text-secondary)] mt-1 leading-relaxed">
              {t.pwaInstall.desc}
            </p>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label={t.pwaInstall.laterBtn}
            className="p-1.5 -mr-1 -mt-1 rounded-lg text-[var(--t-text-muted)] hover:text-[var(--t-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showGuide && (
          <div className="rounded-xl bg-[var(--t-surface-alt)] border border-[var(--t-border)] p-3 text-xs text-[var(--t-text-secondary)] space-y-2">
            {isIOS ? (
              <>
                <div className="flex items-center gap-2">
                  <Share className="h-4 w-4 shrink-0" />
                  <span>1. {t.pwaInstall.iosStep1}</span>
                </div>
                <div className="flex items-center gap-2">
                  <PlusSquare className="h-4 w-4 shrink-0" />
                  <span>2. {t.pwaInstall.iosStep2}</span>
                </div>
              </>
            ) : isMobile ? (
              <div className="flex items-start gap-2">
                <Smartphone className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{t.pwaInstall.androidStep}</span>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <Monitor className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{t.pwaInstall.desktopStep}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[40px] px-3.5 rounded-lg border border-[var(--t-border)] text-xs font-medium text-[var(--t-text-secondary)] hover:bg-[var(--t-hover)]"
          >
            {t.pwaInstall.laterBtn}
          </button>
          <button
            type="button"
            onClick={onInstall}
            className="min-h-[40px] px-4 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium inline-flex items-center gap-1.5"
          >
            {isMobile ? (
              <Smartphone className="h-3.5 w-3.5" />
            ) : (
              <Monitor className="h-3.5 w-3.5" />
            )}
            {hasNativePrompt ? t.pwaInstall.installBtn : t.pwaInstall.howToBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
