import {
  AlertTriangle,
  Archive,
  Check,
  Download,
  FileArchive,
  Monitor,
  PlusSquare,
  RotateCcw,
  Share,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type {
  AppTheme,
  Book,
  ContinueDesktopGridCols,
  DesktopGridCols,
  GridPrefs,
  MobileGridCols,
  Profile,
  ReadingProgress,
} from '../types.ts';
import { APP_UI_FONTS, APP_UI_FONT_SIZES, DEFAULT_APP_FONT_SIZE } from '../utils/appFonts.ts';
import { formatBytes, formatDuration } from '../utils/format.ts';
import { LanguageDropdown } from './LanguageDropdown.tsx';

interface SettingsViewProps {
  books: Book[];
  progress: ReadingProgress[];
  activeProfile: Profile;
  appTheme: AppTheme;
  onSetTheme: (theme: AppTheme) => void;
  lang: LanguageCode;
  onSetLang: (lang: LanguageCode) => void;
  appFontId: string;
  onSetAppFont: (fontId: string) => void;
  appFontSize: number;
  onSetAppFontSize: (size: number) => void;
  enable3DEffects: boolean;
  onSetEnable3DEffects: (enabled: boolean) => void;
  gridPrefs: GridPrefs;
  onSetGridPrefs: (prefs: GridPrefs) => void;
  onResetStats: () => Promise<void>;
  onWipeLibrary: () => Promise<void>;
  appName: string;
  onSaveAppName: (name: string) => Promise<void>;
  onExportFullBackup: () => Promise<void>;
  onRestoreFullBackup: (
    file: File
  ) => Promise<{ books: number; users: number; collections: number; files: number }>;
  isAdmin: boolean;
  pwaInstall?: {
    isMobile: boolean;
    isInstalled: boolean;
    hasNativePrompt: boolean;
    isIOS: boolean;
    showGuide: boolean;
    onInstall: () => void;
  };
}

const DESKTOP_COL_OPTIONS: DesktopGridCols[] = ['default', 3, 4, 5, 6, 7, 8];
const CONTINUE_DESKTOP_COL_OPTIONS: ContinueDesktopGridCols[] = ['default', 2, 3, 4, 5, 6];
const MOBILE_COL_OPTIONS: MobileGridCols[] = ['default', 1, 2, 3];

export function SettingsView({
  books,
  progress,
  activeProfile,
  appTheme,
  onSetTheme,
  lang,
  onSetLang,
  appFontId,
  onSetAppFont,
  appFontSize,
  onSetAppFontSize,
  enable3DEffects,
  onSetEnable3DEffects,
  gridPrefs,
  onSetGridPrefs,
  onResetStats,
  onWipeLibrary,
  appName,
  onSaveAppName,
  onExportFullBackup,
  onRestoreFullBackup,
  isAdmin,
  pwaInstall,
}: SettingsViewProps) {
  const t = translations[lang];
  const [appNameDraft, setAppNameDraft] = useState(appName);
  const [savingAppName, setSavingAppName] = useState(false);
  const [savedAppNameBadge, setSavedAppNameBadge] = useState(false);
  const [appNameError, setAppNameError] = useState('');

  useEffect(() => {
    setAppNameDraft(appName);
  }, [appName]);

  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeChecked, setWipeChecked] = useState(false);
  const [wipeKeyword, setWipeKeyword] = useState('');
  const [wiping, setWiping] = useState(false);
  const [confirmResetStats, setConfirmResetStats] = useState(false);

  const [exportingZip, setExportingZip] = useState(false);
  const [selectedZipFile, setSelectedZipFile] = useState<File | null>(null);
  const [restoringZip, setRestoringZip] = useState(false);
  const [backupError, setBackupError] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const zipInputRef = useRef<HTMLInputElement>(null);

  const submitAppName = async (nextRaw: string) => {
    setAppNameError('');
    setSavingAppName(true);
    try {
      await onSaveAppName(nextRaw);
      setSavedAppNameBadge(true);
      setTimeout(() => setSavedAppNameBadge(false), 2200);
    } catch (err) {
      setAppNameError(err instanceof Error ? err.message : 'Failed to save name');
    } finally {
      setSavingAppName(false);
    }
  };

  const profileProgress = progress.filter((p) => p.profileId === activeProfile.id);
  const finishedCount = profileProgress.filter((p) => p.status === 'finished').length;
  const readingCount = profileProgress.filter((p) => p.status === 'reading').length;
  const totalSeconds = profileProgress.reduce((acc, p) => acc + (p.elapsedSeconds || 0), 0);

  const cardSurface = 'bg-[var(--t-surface)] border border-[var(--t-border)]';
  const subTitleText = 'text-[var(--t-text-muted)]';
  const mainTitleText = 'text-[var(--t-text)]';
  const dividerBorder = 'border-[var(--t-border)]';
  const activeChipCls = 'bg-[var(--t-accent)] text-[var(--t-accent-ink)] border-[var(--t-accent)]';
  const idleChipCls =
    'bg-[var(--t-surface-alt)] border-[var(--t-border)] text-[var(--t-text-secondary)] hover:border-[var(--t-border-hover)]';

  const themeCards: Array<{
    id: AppTheme;
    label: string;
    bgSwatch: string;
    cardSwatch: string;
    inkSwatch: string;
    cardCls: string;
    isAuto?: boolean;
  }> = [
    {
      id: 'auto',
      label: t.settings.auto,
      bgSwatch: '#FAFAFA',
      cardSwatch: '#1C1C22',
      inkSwatch: '#6750A4',
      cardCls: 'bg-[var(--t-surface-alt)] text-[var(--t-text)] border-[var(--t-border)] col-span-2 sm:col-span-3',
      isAuto: true,
    },
    {
      id: 'light',
      label: t.settings.light,
      bgSwatch: '#F5F5F5',
      cardSwatch: '#FFFFFF',
      inkSwatch: '#171717',
      cardCls: 'bg-[#FAFAFA] text-neutral-900 border-neutral-300',
    },
    {
      id: 'coffee',
      label: t.settings.coffee,
      bgSwatch: '#EDE3D2',
      cardSwatch: '#F7F1E5',
      inkSwatch: '#3B2A1A',
      cardCls: 'bg-[#F7F1E5] text-[#362819] border-[#D8C9B2]',
    },
    {
      id: 'sage',
      label: t.settings.sage,
      bgSwatch: '#E3ECE4',
      cardSwatch: '#EFF5F0',
      inkSwatch: '#233827',
      cardCls: 'bg-[#EFF5F0] text-[#1F2C22] border-[#C2D3C4]',
    },
    {
      id: 'apple',
      label: t.settings.apple,
      bgSwatch: '#E8F3D9',
      cardSwatch: '#F5FBE9',
      inkSwatch: '#2D6A1B',
      cardCls: 'bg-[#F5FBE9] text-[#1A2B12] border-[#BBD896]',
    },
    {
      id: 'dark',
      label: t.settings.dark,
      bgSwatch: '#121212',
      cardSwatch: '#232323',
      inkSwatch: '#E5E5E5',
      cardCls: 'bg-[#1D1D1D] text-neutral-100 border-neutral-700',
    },
    {
      id: 'monokai',
      label: t.settings.monokai,
      bgSwatch: '#272822',
      cardSwatch: '#3E3D32',
      inkSwatch: '#A6E22E',
      cardCls: 'bg-[#2F3029] text-[#F8F8F2] border-[#49483E]',
    },
    {
      id: 'dracula',
      label: t.settings.dracula,
      bgSwatch: '#282A36',
      cardSwatch: '#44475A',
      inkSwatch: '#BD93F9',
      cardCls: 'bg-[#313442] text-[#F8F8F2] border-[#44475A]',
    },
    {
      id: 'nord',
      label: t.settings.nord,
      bgSwatch: '#2E3440',
      cardSwatch: '#434C5E',
      inkSwatch: '#88C0D0',
      cardCls: 'bg-[#3B4252] text-[#ECEFF4] border-[#4C566A]',
    },
    {
      id: 'midnight',
      label: t.settings.midnight,
      bgSwatch: '#080C17',
      cardSwatch: '#1E293B',
      inkSwatch: '#60A5FA',
      cardCls: 'bg-[#111827] text-[#E2E8F0] border-[#1E293B]',
    },
  ];

  const handleExportZip = async () => {
    setBackupError('');
    setBackupStatus('');
    setExportingZip(true);
    try {
      await onExportFullBackup();
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportingZip(false);
    }
  };

  const handleConfirmRestoreZip = async () => {
    if (!selectedZipFile) return;
    setBackupError('');
    setBackupStatus('');
    setRestoringZip(true);
    try {
      const counts = await onRestoreFullBackup(selectedZipFile);
      setBackupStatus(
        `${t.settings.restoreSuccess} (${counts.books} ${t.library.booksCount}, ${counts.users} · ${counts.files} files)`
      );
      setSelectedZipFile(null);
      if (zipInputRef.current) zipInputRef.current.value = '';
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setRestoringZip(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-8 max-w-4xl">
      <h2 className={`font-display text-xl font-semibold ${mainTitleText}`}>
        {t.settings.title}
      </h2>

      {/* Reading Statistics */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={`text-sm font-semibold ${mainTitleText}`}>
            {t.settings.statsHeading} — {activeProfile.name}
          </h3>
          {!confirmResetStats ? (
            <button
              type="button"
              onClick={() => setConfirmResetStats(true)}
              className="h-8 px-3 rounded-lg border border-[var(--t-border)] hover:bg-[var(--t-hover)] text-xs font-medium text-[var(--t-text-secondary)] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.settings.resetStats}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onResetStats();
                  setConfirmResetStats(false);
                }}
                className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
              >
                {t.settings.confirmResetStats}
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetStats(false)}
                className="h-8 px-2.5 rounded-lg border border-[var(--t-border)] text-xs text-[var(--t-text-secondary)]"
              >
                {t.upload.cancel}
              </button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            [t.settings.booksFinished, String(finishedCount)],
            [t.settings.inProgress, String(readingCount)],
            [t.settings.totalTime, formatDuration(totalSeconds)],
            [t.settings.totalBooks, String(books.length)],
          ].map(([label, val]) => (
            <div key={label} className={`rounded-xl p-4 ${cardSurface}`}>
              <div className={`text-xs ${subTitleText}`}>{label}</div>
              <div className={`mt-1.5 font-display text-2xl font-semibold font-mono tabular-nums ${mainTitleText}`}>
                {val}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Appearance, Language, 3D Effects & Grid Size */}
      <section className={`rounded-xl p-5 space-y-6 ${cardSurface}`}>
        <h3 className={`text-sm font-semibold ${mainTitleText}`}>
          {t.settings.appearance}
        </h3>

        <div className="space-y-6">
          {isAdmin && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitAppName(appNameDraft);
              }}
              className={`pb-5 border-b ${dividerBorder} space-y-2`}
            >
              <label
                htmlFor="settings-app-name"
                className={`block text-xs font-medium ${subTitleText}`}
              >
                {t.settings.appNameLabel}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="settings-app-name"
                  type="text"
                  maxLength={48}
                  value={appNameDraft}
                  onChange={(e) => {
                    setAppNameDraft(e.target.value);
                    setSavedAppNameBadge(false);
                    setAppNameError('');
                  }}
                  placeholder="WebBooks"
                  className="h-10 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)] flex-1 min-w-[200px] sm:max-w-xs"
                />
                <button
                  type="submit"
                  disabled={savingAppName}
                  className={`h-10 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${activeChipCls}`}
                >
                  {savedAppNameBadge && <Check className="h-3.5 w-3.5" />}
                  {savedAppNameBadge ? t.settings.appNameSaved : t.settings.appNameSave}
                </button>
                {(appName !== 'WebBooks' || appNameDraft.trim() !== 'WebBooks') && (
                  <button
                    type="button"
                    disabled={savingAppName}
                    onClick={() => {
                      setAppNameDraft('WebBooks');
                      void submitAppName('WebBooks');
                    }}
                    className={`h-10 px-3 rounded-lg border text-xs font-medium transition-colors disabled:opacity-50 ${idleChipCls}`}
                  >
                    {t.settings.appNameReset}
                  </button>
                )}
              </div>
              <p className={`text-xs ${subTitleText}`}>{t.settings.appNameHint}</p>
              {appNameError && (
                <p className="text-xs text-red-600 dark:text-red-400">{appNameError}</p>
              )}
            </form>
          )}

          {/* Refined Interface Theme Selector (9 themes) */}
          <div className="space-y-2.5">
            <div className={`text-xs font-medium ${subTitleText}`}>
              {t.settings.themeLabel}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {themeCards.map((item) => {
                const active = appTheme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSetTheme(item.id)}
                    aria-pressed={active}
                    className={`group relative h-12 px-3 rounded-xl border text-left flex items-center gap-2.5 transition-all ${item.cardCls} ${
                      active
                        ? 'ring-2 ring-[var(--t-ring)] shadow-sm'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="relative h-6 w-6 rounded-lg border border-black/15 dark:border-white/15 shrink-0 overflow-hidden shadow-2xs"
                      style={{
                        background: item.isAuto
                          ? 'linear-gradient(135deg, #FAFAFA 50%, #1C1C22 50%)'
                          : item.bgSwatch,
                      }}
                    >
                      {item.isAuto ? (
                        <span
                          className="absolute right-1 bottom-1 h-2 w-2 rounded-full ring-1 ring-white/70"
                          style={{ backgroundColor: 'AccentColor' }}
                        />
                      ) : (
                        <>
                          <span
                            className="absolute inset-x-1 bottom-1 top-2 rounded-xs border border-black/10"
                            style={{ backgroundColor: item.cardSwatch }}
                          />
                          <span
                            className="absolute left-1.5 top-2.5 h-0.5 w-2.5 rounded-full"
                            style={{ backgroundColor: item.inkSwatch }}
                          />
                        </>
                      )}
                    </span>
                    <span className="text-xs font-medium leading-tight truncate flex-1">
                      {item.label}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 opacity-90" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className={`text-xs font-medium ${subTitleText}`}>
                {t.settings.languageLabel}
              </div>
              <LanguageDropdown lang={lang} onSetLang={onSetLang} align="left" />
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className={`text-xs font-medium ${subTitleText}`}>
                {t.settings.appFontLabel}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {APP_UI_FONTS.map((f) => {
                  const selected = appFontId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onSetAppFont(f.id)}
                      style={{ fontFamily: f.sans }}
                      className={`h-10 px-3 rounded-lg border text-xs font-medium text-left truncate transition-colors ${
                        selected ? activeChipCls : idleChipCls
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className={`text-xs font-medium ${subTitleText}`}>
                {t.settings.appFontSizeLabel}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {APP_UI_FONT_SIZES.map((sz) => {
                  const selected = appFontSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onSetAppFontSize(sz)}
                      className={`h-9 px-3 rounded-lg border text-xs font-medium tabular-nums transition-colors inline-flex items-center gap-1.5 ${
                        selected ? activeChipCls : idleChipCls
                      }`}
                    >
                      <span>{sz}px</span>
                      {sz === DEFAULT_APP_FONT_SIZE && (
                        <span className="opacity-75 font-normal">
                          ({t.settings.appFontSizeDefault})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className={`text-xs ${subTitleText}`}>{t.settings.appFontSizeHint}</p>
            </div>
          </div>

          {/* 3D Effects Option */}
          <div className={`pt-4 border-t ${dividerBorder} space-y-2`}>
            <div className={`text-xs font-medium ${subTitleText}`}>
              {t.settings.effects3dLabel}
            </div>
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl bg-[var(--t-surface-alt)] border ${dividerBorder} cursor-pointer`}
            >
              <input
                type="checkbox"
                checked={enable3DEffects}
                onChange={(e) => onSetEnable3DEffects(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[var(--t-accent)] cursor-pointer shrink-0"
              />
              <div className="space-y-0.5">
                <div className={`text-xs font-semibold ${mainTitleText}`}>
                  {t.settings.effects3dCheckbox}
                </div>
                <p className={`text-xs ${subTitleText}`}>{t.settings.effects3dHint}</p>
              </div>
            </label>
          </div>

          {/* Library Grid Size Controls */}
          <div className={`pt-4 border-t ${dividerBorder} space-y-4`}>
            <div className={`text-xs font-semibold ${mainTitleText}`}>
              {t.settings.gridSettings}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className={`flex items-center justify-between text-xs ${subTitleText}`}>
                  <span>{t.settings.gridDesktopCols}</span>
                  <span className="font-mono text-[11px]">
                    {t.settings.gridLarge} ↔ {t.settings.gridCompact}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DESKTOP_COL_OPTIONS.map((opt) => {
                    const active = gridPrefs.desktopCols === opt;
                    return (
                      <button
                        key={String(opt)}
                        type="button"
                        onClick={() => onSetGridPrefs({ ...gridPrefs, desktopCols: opt })}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                          active ? activeChipCls : idleChipCls
                        }`}
                      >
                        {opt === 'default' ? t.settings.gridDefault : String(opt)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className={`flex items-center justify-between text-xs ${subTitleText}`}>
                  <span>{t.settings.gridMobileCols}</span>
                  <span className="font-mono text-[11px]">
                    {t.settings.gridLarge} ↔ {t.settings.gridCompact}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MOBILE_COL_OPTIONS.map((opt) => {
                    const active = gridPrefs.mobileCols === opt;
                    return (
                      <button
                        key={String(opt)}
                        type="button"
                        onClick={() => onSetGridPrefs({ ...gridPrefs, mobileCols: opt })}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                          active ? activeChipCls : idleChipCls
                        }`}
                      >
                        {opt === 'default' ? t.settings.gridDefault : String(opt)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Continue Reading Grid Size Controls */}
          <div className={`pt-4 border-t ${dividerBorder} space-y-4`}>
            <div className={`text-xs font-semibold ${mainTitleText}`}>
              {t.settings.continueGridSettings}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className={`flex items-center justify-between text-xs ${subTitleText}`}>
                  <span>{t.settings.gridDesktopCols}</span>
                  <span className="font-mono text-[11px]">
                    {t.settings.gridLarge} ↔ {t.settings.gridCompact}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CONTINUE_DESKTOP_COL_OPTIONS.map((opt) => {
                    const active = gridPrefs.continueDesktopCols === opt;
                    return (
                      <button
                        key={String(opt)}
                        type="button"
                        onClick={() => onSetGridPrefs({ ...gridPrefs, continueDesktopCols: opt })}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                          active ? activeChipCls : idleChipCls
                        }`}
                      >
                        {opt === 'default' ? t.settings.gridDefault : String(opt)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className={`flex items-center justify-between text-xs ${subTitleText}`}>
                  <span>{t.settings.gridMobileCols}</span>
                  <span className="font-mono text-[11px]">
                    {t.settings.gridLarge} ↔ {t.settings.gridCompact}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MOBILE_COL_OPTIONS.map((opt) => {
                    const active = gridPrefs.continueMobileCols === opt;
                    return (
                      <button
                        key={String(opt)}
                        type="button"
                        onClick={() => onSetGridPrefs({ ...gridPrefs, continueMobileCols: opt })}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                          active ? activeChipCls : idleChipCls
                        }`}
                      >
                        {opt === 'default' ? t.settings.gridDefault : String(opt)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* App Shortcut / PWA Install Section (Desktop & Mobile) */}
      {pwaInstall && (
        <section className={`rounded-xl p-5 space-y-3 ${cardSurface}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className={`text-sm font-semibold ${mainTitleText}`}>
                {t.pwaInstall.settingsCardTitle}
              </h3>
              <p className={`text-xs mt-0.5 ${subTitleText}`}>
                {pwaInstall.isInstalled ? t.pwaInstall.settingsInstalled : t.pwaInstall.desc}
              </p>
            </div>
            {!pwaInstall.isInstalled && (
              <button
                type="button"
                onClick={pwaInstall.onInstall}
                className={`h-9 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${activeChipCls}`}
              >
                {pwaInstall.isMobile ? (
                  <Smartphone className="h-3.5 w-3.5" />
                ) : (
                  <Monitor className="h-3.5 w-3.5" />
                )}
                {pwaInstall.hasNativePrompt ? t.pwaInstall.installBtn : t.pwaInstall.howToBtn}
              </button>
            )}
          </div>
          {!pwaInstall.isInstalled && pwaInstall.showGuide && (
            <div
              className={`rounded-xl bg-[var(--t-surface-alt)] border ${dividerBorder} p-3 text-xs ${subTitleText} space-y-2`}
            >
              {pwaInstall.isIOS ? (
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
              ) : pwaInstall.isMobile ? (
                <div>{t.pwaInstall.androidStep}</div>
              ) : (
                <div>{t.pwaInstall.desktopStep}</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Full Archive Backup, Restore & Full Wipe (Admin only) */}
      {isAdmin && (
        <section className={`rounded-xl p-5 space-y-5 ${cardSurface}`}>
          <h3 className={`text-sm font-semibold ${mainTitleText}`}>
            {t.settings.maintenance}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Export Full ZIP Archive */}
            <div className={`rounded-xl p-4 bg-[var(--t-surface-alt)] border ${dividerBorder} flex flex-col justify-between gap-4`}>
              <div className="space-y-1">
                <div className={`flex items-center gap-2 text-xs font-semibold ${mainTitleText}`}>
                  <Archive className="h-4 w-4 shrink-0" />
                  <span>{t.settings.exportFullZip}</span>
                </div>
                <p className={`text-xs leading-relaxed ${subTitleText}`}>
                  {t.settings.exportFullZipDesc}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  disabled={exportingZip}
                  onClick={() => void handleExportZip()}
                  className={`h-9 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-50 ${activeChipCls}`}
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingZip ? t.settings.downloadingBackup : t.settings.exportFullZip}
                </button>
              </div>
            </div>

            {/* Restore Full ZIP Archive */}
            <div className={`rounded-xl p-4 bg-[var(--t-surface-alt)] border ${dividerBorder} flex flex-col justify-between gap-4`}>
              <div className="space-y-1">
                <div className={`flex items-center gap-2 text-xs font-semibold ${mainTitleText}`}>
                  <FileArchive className="h-4 w-4 shrink-0" />
                  <span>{t.settings.restoreFullZip}</span>
                </div>
                <p className={`text-xs leading-relaxed ${subTitleText}`}>
                  {t.settings.restoreFullZipDesc}
                </p>
              </div>

              <div className="space-y-2.5">
                <input
                  ref={zipInputRef}
                  type="file"
                  accept=".zip,application/zip,application/x-zip-compressed"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setSelectedZipFile(f);
                    setBackupError('');
                    setBackupStatus('');
                  }}
                />

                {!selectedZipFile ? (
                  <button
                    type="button"
                    onClick={() => zipInputRef.current?.click()}
                    className={`h-9 px-4 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-colors ${idleChipCls}`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {t.settings.selectZipFile}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--t-surface)] border ${dividerBorder} text-xs`}>
                      <span className={`truncate font-mono ${mainTitleText}`}>
                        {selectedZipFile.name}
                      </span>
                      <span className={`shrink-0 font-mono ${subTitleText}`}>
                        {formatBytes(selectedZipFile.size)}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      {t.settings.restoreWarning}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={restoringZip}
                        onClick={() => void handleConfirmRestoreZip()}
                        className="h-8 px-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {restoringZip ? t.settings.restoring : t.settings.restoreConfirm}
                      </button>
                      <button
                        type="button"
                        disabled={restoringZip}
                        onClick={() => {
                          setSelectedZipFile(null);
                          if (zipInputRef.current) zipInputRef.current.value = '';
                        }}
                        className={`h-8 px-3 rounded-lg border text-xs ${idleChipCls}`}
                      >
                        {t.upload.cancel}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {backupError && (
            <p className="text-xs text-red-600 dark:text-red-400">{backupError}</p>
          )}
          {backupStatus && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{backupStatus}</p>
          )}

          {/* Full Library & Database Wipe with Extra Double Confirmation */}
          <div className={`pt-4 border-t ${dividerBorder} space-y-3`}>
            {!wipeOpen ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={`text-xs ${subTitleText}`}>{t.settings.wipeDesc}</p>
                <button
                  type="button"
                  onClick={() => {
                    setWipeOpen(true);
                    setWipeChecked(false);
                    setWipeKeyword('');
                    setBackupError('');
                    setBackupStatus('');
                  }}
                  className="h-9 px-4 rounded-lg border border-red-300 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium text-red-600 dark:text-red-400 inline-flex items-center gap-2 shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.settings.wipeLibrary}
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-red-300 dark:border-red-900/70 bg-red-50/60 dark:bg-red-950/20 p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-red-700 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <div className="text-xs font-semibold">{t.settings.wipeLibrary}</div>
                    <p className="text-xs opacity-90">{t.settings.wipeDesc}</p>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[var(--t-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wipeChecked}
                    onChange={(e) => setWipeChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-red-600 cursor-pointer shrink-0"
                  />
                  <span>{t.settings.wipeCheckboxLabel}</span>
                </label>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--t-text-secondary)]">
                    {t.settings.wipeKeywordLabel}
                  </label>
                  <input
                    type="text"
                    value={wipeKeyword}
                    onChange={(e) => setWipeKeyword(e.target.value)}
                    placeholder="DELETE"
                    className="w-full sm:w-56 h-9 px-3 rounded-lg bg-[var(--t-surface)] border border-red-300 dark:border-red-900/70 text-sm font-mono text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={
                      wiping ||
                      !wipeChecked ||
                      wipeKeyword.trim().toUpperCase() !== 'DELETE'
                    }
                    onClick={async () => {
                      setWiping(true);
                      setBackupError('');
                      try {
                        await onWipeLibrary();
                        setWipeOpen(false);
                        setWipeChecked(false);
                        setWipeKeyword('');
                        setBackupStatus(t.settings.wipeSuccess);
                      } catch (err) {
                        setBackupError(err instanceof Error ? err.message : 'Wipe failed');
                      } finally {
                        setWiping(false);
                      }
                    }}
                    className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {wiping ? t.settings.wiping : t.settings.wipeConfirmBtn}
                  </button>
                  <button
                    type="button"
                    disabled={wiping}
                    onClick={() => {
                      setWipeOpen(false);
                      setWipeChecked(false);
                      setWipeKeyword('');
                    }}
                    className="h-9 px-3 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] text-xs text-[var(--t-text-secondary)]"
                  >
                    {t.upload.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
