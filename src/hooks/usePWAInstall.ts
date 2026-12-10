import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const DISMISS_KEY = 'books_pwa_install_dismissed';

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

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [isMobile, setIsMobile] = useState<boolean>(() => checkIsMobileViewport());
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  const isIOS = checkIsIOS();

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
  }, []);

  const dismissPrompt = useCallback(() => {
    setIsDismissed(true);
    setShowGuide(false);
    try {
      localStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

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
    showFirstLaunchPrompt: isMobile && !isInstalled && !isDismissed,
    showGuide,
    setShowGuide,
    triggerInstall,
    dismissPrompt,
  };
}
