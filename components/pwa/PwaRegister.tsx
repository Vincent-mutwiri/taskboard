'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, Copy, Download, Share, SquarePlus, X } from 'lucide-react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const INSTALL_DISMISS_KEY = 'workspace_install_dismissed_v1';
const INSTALLED_KEY = 'workspace_pwa_installed_v1';

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isStandaloneDisplay()) {
      try {
        window.localStorage.setItem(INSTALLED_KEY, '1');
      } catch {
        /* ignore */
      }
    }

    if (!('serviceWorker' in navigator)) return;

    let registration: ServiceWorkerRegistration | null = null;
    let refreshing = false;
    const cleanups: Array<() => void> = [];

    function reloadForUpdate() {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    }

    function onControllerChange() {
      reloadForUpdate();
    }
    function onSwMessage(event: MessageEvent) {
      if (event.data?.type === 'WORKSPACE_SW_ACTIVATED') reloadForUpdate();
    }

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    cleanups.push(() => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    });

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });

        const check = () => registration?.update().catch(() => undefined);
        check();

        const onVisible = () => {
          if (document.visibilityState === 'visible') check();
        };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('focus', check);
        window.addEventListener('online', check);
        window.addEventListener('pageshow', check);
        cleanups.push(() => {
          document.removeEventListener('visibilitychange', onVisible);
          window.removeEventListener('focus', check);
          window.removeEventListener('online', check);
          window.removeEventListener('pageshow', check);
        });

        // Poll often enough that a production deploy reaches open PWAs quickly.
        const intervalId = window.setInterval(check, 60 * 1000);
        cleanups.push(() => window.clearInterval(intervalId));

        const activateWaiting = (worker: ServiceWorker | null | undefined) => {
          worker?.postMessage({ type: 'SKIP_WAITING' });
        };
        activateWaiting(registration.waiting);

        registration.addEventListener('updatefound', () => {
          const worker = registration?.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              activateWaiting(worker);
            }
          });
        });
      } catch {
        /* SW optional in dev / unsupported browsers */
      }
    };

    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', () => void register(), { once: true });

    return () => {
      for (const fn of cleanups) fn();
    };
  }, []);

  return null;
}

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  if (window.matchMedia('(display-mode: window-controls-overlay)').matches) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(nav.standalone);
}

function detectIos(): { isIos: boolean; isSafari: boolean; isInApp: boolean } {
  if (typeof window === 'undefined') {
    return { isIos: false, isSafari: false, isInApp: false };
  }
  const ua = window.navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIosDevice) return { isIos: false, isSafari: false, isInApp: false };

  const isCriOS = /CriOS/i.test(ua);
  const isFxiOS = /FxiOS/i.test(ua);
  const isEdgiOS = /EdgiOS/i.test(ua);
  const isOPiOS = /OPiOS|OPT\//i.test(ua);
  const isInApp =
    /FBAN|FBAV|Instagram|Line\/|Twitter|LinkedInApp|TikTok|BytedanceWebview|GSA\//i.test(
      ua,
    );

  const isSafari =
    /Safari/i.test(ua) &&
    !isCriOS &&
    !isFxiOS &&
    !isEdgiOS &&
    !isOPiOS &&
    !isInApp &&
    !/Chrome|Chromium|Android/i.test(ua);

  return { isIos: true, isSafari, isInApp: isInApp || isCriOS || isFxiOS || isEdgiOS || isOPiOS };
}

export function InstallPrompt({ appName = 'Workspace' }: { appName?: string }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'hidden' | 'android' | 'ios'>('hidden');
  const [copied, setCopied] = useState(false);
  const ios = useMemo(() => detectIos(), []);
  const shortLabel = appName.split(/\s+/)[0] || 'App';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isStandaloneDisplay()) return;

    let cancelled = false;
    let installTimer: number | undefined;
    let bipCleanup: (() => void) | undefined;

    try {
      if (window.localStorage.getItem(INSTALL_DISMISS_KEY) === '1') return;
      if (window.localStorage.getItem(INSTALLED_KEY) === '1') return;
    } catch {
      return;
    }

    if (ios.isIos) {
      installTimer = window.setTimeout(() => {
        if (!cancelled) setMode('ios');
      }, 4500);
      return () => {
        cancelled = true;
        if (installTimer) window.clearTimeout(installTimer);
      };
    }

    function onPrompt(event: Event) {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      window.setTimeout(() => {
        if (!cancelled) setMode('android');
      }, 4500);
    }

    window.addEventListener('beforeinstallprompt', onPrompt);
    bipCleanup = () => window.removeEventListener('beforeinstallprompt', onPrompt);

    return () => {
      cancelled = true;
      if (installTimer) window.clearTimeout(installTimer);
      bipCleanup?.();
    };
  }, [ios.isIos]);

  function dismiss() {
    try {
      window.localStorage.setItem(INSTALL_DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
    setMode('hidden');
  }

  async function installAndroid() {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === 'accepted') {
      try {
        window.localStorage.setItem(INSTALLED_KEY, '1');
      } catch {
        /* ignore */
      }
    }
    setMode('hidden');
    setDeferred(null);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  if (mode === 'hidden') return null;

  const shell =
    'pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4';
  const card =
    'pointer-events-auto w-full max-w-md rounded-2xl border border-white/10 bg-[rgba(11,15,18,0.94)] p-4 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.85)] backdrop-blur-xl';

  if (mode === 'ios') {
    return (
      <div className={shell}>
        <div className={card}>
          <div className="flex items-start gap-3">
            <BrandMark label={shortLabel} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold tracking-tight text-[var(--g-on-surface)]">
                Add {appName} on iPhone
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--g-on-surface-variant)]">
                Use Safari → Share → Add to Home Screen for the full-screen app.
              </p>
            </div>
            <DismissButton onClick={dismiss} />
          </div>

          {!ios.isSafari ? (
            <div className="mt-3 space-y-2 rounded-xl bg-white/[0.04] px-3 py-3 ring-1 ring-white/10">
              <p className="text-[12px] font-medium text-[var(--g-on-surface)]">
                {ios.isInApp
                  ? 'Open this link in Safari (not an in-app browser).'
                  : 'Open this site in Safari to install.'}
              </p>
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--g-accent)] text-xs font-semibold text-[var(--g-on-primary)]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          ) : (
            <ol className="mt-3 space-y-2.5">
              <IosStep
                n={1}
                icon={<Share className="h-3.5 w-3.5" />}
                title="Tap Share"
                detail="Square with an arrow — usually bottom of Safari."
              />
              <IosStep
                n={2}
                icon={<SquarePlus className="h-3.5 w-3.5" />}
                title="Add to Home Screen"
                detail="Scroll the sheet if needed, then tap Add to Home Screen."
              />
              <IosStep
                n={3}
                icon={<Download className="h-3.5 w-3.5" />}
                title="Tap Add"
                detail={`Confirm “${appName}”, then Add.`}
              />
            </ol>
          )}

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={dismiss}
              className="rounded-lg px-3 py-1.5 text-xs text-[var(--g-on-surface-variant)] hover:bg-white/5 hover:text-[var(--g-on-surface)]"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={shell}>
      <div className={`${card} flex items-start gap-3`}>
        <BrandMark label={shortLabel} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold tracking-tight text-[var(--g-on-surface)]">
            Install {appName}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--g-on-surface-variant)]">
            Add to your home screen for one-tap dashboard, projects, and meetings.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={installAndroid}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--g-accent)] px-3 text-xs font-semibold text-[var(--g-on-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              Install
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex h-9 items-center rounded-lg px-3 text-xs text-[var(--g-on-surface-variant)] hover:bg-white/5 hover:text-[var(--g-on-surface)]"
            >
              Not now
            </button>
          </div>
        </div>
        <DismissButton onClick={dismiss} />
      </div>
    </div>
  );
}

function BrandMark({ label }: { label: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.svg?v=3"
      alt=""
      width={40}
      height={40}
      className="h-10 w-10 shrink-0 rounded-[10px]"
      aria-hidden
      data-label={label}
    />
  );
}

function DismissButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full p-1.5 text-[var(--g-outline)] hover:bg-white/5 hover:text-[var(--g-on-surface)]"
      aria-label="Dismiss"
    >
      <X className="h-4 w-4" />
    </button>
  );
}

function IosStep({
  n,
  icon,
  title,
  detail,
}: {
  n: number;
  icon: ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <li className="flex gap-2.5">
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
        style={{ background: 'rgba(62,140,130,0.18)', color: '#57A79C' }}
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--g-on-surface)]">
          <span style={{ color: '#57A79C' }}>{icon}</span>
          {title}
        </p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--g-on-surface-variant)]">
          {detail}
        </p>
      </div>
    </li>
  );
}
