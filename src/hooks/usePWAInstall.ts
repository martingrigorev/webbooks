import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const DISMISS_KEY_PREFIX = 'books_pwa_shortcut_prompt_v2';

function getDismissKey(userId?: string): string {
  return userId ? `${DISMISS_KEY_PREFIX}:${userId}` : DISMISS_KEY_PREFIX;
}

function readDismissed(userId?: string): boolean {
  if (!userId) return true;
  try {
    return localStorage.getItem(getDismissKey(userId)) === 'true';
  } catch {
    return false;
  }
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

function checkIsIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function checkIsMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
}

export function usePWAInstall(userId?: string) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [isMobile, setIsMobile] = useState<boolean>(() => checkIsMobileViewport());
  const [isDismissed, setIsDismissed] = useState<boolean>(() => readDismissed(userId));
  const [showGuide, setShowGuide] = useState(false);

  const isIOS = checkIsIOS();

  useEffect(() => {
    setIsDismissed(readDismissed(userId));
    setShowGuide(false);
  }, [userId]);

  useEffect(() => {
    const updateStatus = () => {
      setIsInstalled(checkIsStandalone());
      setIsMobile(checkIsMobileViewport());
    };

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
      if (userId) {
        try {
          localStorage.setItem(getDismissKey(userId), 'true');
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('resize', updateStatus);

    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', updateStatus);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('resize', updateStatus);
      mq.removeEventListener?.('change', updateStatus);
    };
  }, [userId]);

  const dismissPrompt = useCallback(() => {
    setIsDismissed(true);
    setShowGuide(false);
    try {
      localStorage.setItem(getDismissKey(userId), 'true');
    } catch {
      // ignore
    }
  }, [userId]);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredPrompt(null);
          dismissPrompt();
        }
        return;
      } catch {
        // Fallback to manual guide
      }
    }
    setShowGuide((prev) => !prev);
  }, [deferredPrompt, dismissPrompt]);

  return {
    isMobile,
    isIOS,
    isInstalled,
    isDismissed,
    hasNativePrompt: Boolean(deferredPrompt),
    showFirstLaunchPrompt: Boolean(userId) && !isInstalled && !isDismissed,
    showGuide,
    setShowGuide,
    triggerInstall,
    dismissPrompt,
  };
}
