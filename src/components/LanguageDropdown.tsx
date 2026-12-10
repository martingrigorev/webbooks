import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import { IconLanguage } from './AppIcons.tsx';

const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; short: string; name: string }> = [
  { code: 'en', short: 'ENG', name: 'English' },
  { code: 'es', short: 'ESP', name: 'Español' },
  { code: 'ru', short: 'RU', name: 'Русский' },
];

interface LanguageDropdownProps {
  lang: LanguageCode;
  onSetLang: (lang: LanguageCode) => void;
  align?: 'left' | 'right';
}

export function LanguageDropdown({ lang, onSetLang, align = 'right' }: LanguageDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const t = translations[lang];
  const current = LANGUAGE_OPTIONS.find((item) => item.code === lang) || LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.topbar.language}
        title={t.topbar.language}
        className="h-9 px-2.5 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface-alt)] text-[var(--t-text)] hover:bg-[var(--t-hover)] inline-flex items-center gap-1.5 text-xs font-mono font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-ring)]"
      >
        <IconLanguage className="h-4 w-4 text-[var(--t-text-muted)] shrink-0" />
        <span>{current.short}</span>
        <ChevronDown className={`h-3 w-3 text-[var(--t-text-muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t.topbar.language}
          className={`absolute top-full mt-1.5 z-50 w-36 rounded-xl bg-[var(--t-surface)] border border-[var(--t-border)] shadow-lg py-1 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const active = option.code === lang;
            return (
              <button
                key={option.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onSetLang(option.code);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-[var(--t-nav-active)] text-[var(--t-text)] font-medium'
                    : 'text-[var(--t-text-secondary)] hover:bg-[var(--t-hover)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[var(--t-text-muted)] w-7">
                    {option.short}
                  </span>
                  <span>{option.name}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 text-[var(--t-text)] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
