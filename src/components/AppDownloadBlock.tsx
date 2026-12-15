import React, { useEffect, useMemo, useState } from 'react';
import { Download, Monitor, Smartphone } from 'lucide-react';
import { getNativeBridge, isNativeAppShell, isWailsShell } from '../utils/nativeBridge';

/**
 * Device-aware app download block for the login portal (adapted from
 * OfficeMate's UserLoginPortal): Android visitors get the APK button,
 * desktop visitors get the Windows installer, iPhone visitors get the
 * Add-to-Home-Screen hint. Shown in the browser tab AND inside the
 * installed PWA. Hidden only inside the native Android app, the
 * Windows (Wails) app, or when the Android app is already installed
 * on the device (getInstalledRelatedApps, verified through
 * /.well-known/assetlinks.json) — including inside the PWA.
 * The version label always shows.
 */
// Fallback for getInstalledRelatedApps silently failing (old cached PWA
// manifest / non-Chrome): once Install is tapped in this browser/PWA, the
// button hides immediately and on every later open.
const INSTALL_TAPPED_KEY = 'office_management_install_tapped_v1';

export const AppDownloadBlock: React.FC = () => {
  const [appInstalled, setAppInstalled] = useState(false);
  const [installTapped, setInstallTapped] = useState<boolean>(() => {
    // Cookie backup: localStorage alone did not stick on some devices.
    try {
      if (window.localStorage.getItem(INSTALL_TAPPED_KEY) === '1') return true;
    } catch {}
    try {
      return document.cookie
        .split(';')
        .some((c) => c.trim() === `${INSTALL_TAPPED_KEY}=1`);
    } catch {
      return false;
    }
  });
  const markInstallTapped = () => {
    try {
      window.localStorage.setItem(INSTALL_TAPPED_KEY, '1');
    } catch {}
    try {
      document.cookie = `${INSTALL_TAPPED_KEY}=1; max-age=${365 * 24 * 60 * 60}; path=/; SameSite=Lax`;
    } catch {}
    setInstallTapped(true);
  };
  const [downloadHint, setDownloadHint] = useState('');
  const [appVersionLabel, setAppVersionLabel] = useState('');

  useEffect(() => {
    const nav = navigator as unknown as {
      getInstalledRelatedApps?: () => Promise<Array<{ id?: string }>>;
    };
    if (typeof nav.getInstalledRelatedApps !== 'function') return;
    void nav
      .getInstalledRelatedApps()
      .then((apps) => {
        if (apps?.some((a) => a.id === 'baf.officemanagement.app')) {
          setAppInstalled(true);
        }
      })
      .catch(() => {});
  }, []);

  // Version label: inside the Android app it shows the installed app's
  // version (from the native bridge); on the web the published version.
  useEffect(() => {
    const bridge = getNativeBridge();
    try {
      const name = bridge?.getVersionName?.();
      if (name) {
        setAppVersionLabel(`App Version ${name}`);
        return;
      }
      const code = bridge?.getVersionCode?.();
      if (code) {
        setAppVersionLabel(`App Version ${code}`);
        return;
      }
    } catch {
      // fall through to the published version
    }
    void fetch(`/app-version.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((info: { versionName?: string } | null) => {
        setAppVersionLabel(`Version ${info?.versionName || '1.0'}`);
      })
      .catch(() => setAppVersionLabel('Version 1.0'));
  }, []);

  const downloadPlatform = useMemo<'android' | 'ios' | 'desktop'>(() => {
    if (typeof navigator === 'undefined') return 'desktop';
    const ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
    return 'desktop';
  }, []);

  // NOTE: never hide via `'Capacitor' in window` — the web bundle imports
  // @capacitor/core, which sets window.Capacitor on plain web too.
  // isNativeAppShell() checks the native bridge / isNativePlatform() only.
  const showDownload =
    typeof window !== 'undefined' &&
    !isNativeAppShell() &&
    !isWailsShell() &&
    !appInstalled &&
    !installTapped;

  const buttonClass =
    'w-full py-2.5 px-4 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer';

  return (
    <div>
      {showDownload ? (
        <div className="mt-1">
          {downloadPlatform === 'android' ? (
            <a href="/OfficeManagement.apk" download onClick={markInstallTapped} className={buttonClass}>
              <Smartphone className="w-4 h-4" />
              <span>Install Android App</span>
              <Download className="w-4 h-4" />
            </a>
          ) : downloadPlatform === 'ios' ? (
            <button
              type="button"
              onClick={() =>
                setDownloadHint(
                  'In Safari, tap the Share button, then "Add to Home Screen" — Office Management will appear on your phone like an app.',
                )
              }
              className={buttonClass}
            >
              <Smartphone className="w-4 h-4" />
              <span>Install iPhone App</span>
              <Download className="w-4 h-4" />
            </button>
          ) : (
            <a href="/OfficeManagement-Setup.exe" download onClick={markInstallTapped} className={buttonClass}>
              <Monitor className="w-4 h-4" />
              <span>Install PC App</span>
              <Download className="w-4 h-4" />
            </a>
          )}
          <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
            {downloadHint ||
              (downloadPlatform === 'desktop'
                ? 'Tap Install — the setup will download; when it finishes, open it to install with a desktop shortcut. Same account, your own private workspace.'
                : 'Tap Install — the app will download; when it finishes, tap the download notification to install. Same account, your own private workspace.')}
          </p>
          {/* Manual hide only inside the installed PWA, where auto-detect
              can silently fail. On the web/browser tab auto-detect works,
              so no manual option there. */}
          {(window.matchMedia?.('(display-mode: standalone)').matches ||
            (navigator as unknown as Record<string, unknown>).standalone === true) ? (
            <button
              type="button"
              onClick={markInstallTapped}
              className="mt-1.5 block w-full text-center text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-500 dark:text-slate-500 dark:hover:text-slate-400 cursor-pointer"
            >
              Already installed the app? Tap to hide this option
            </button>
          ) : null}
        </div>
      ) : null}
      {appVersionLabel ? (
        <p className="mt-3 text-center text-[11px] tracking-widest text-slate-400 dark:text-slate-500 uppercase">
          {appVersionLabel}
        </p>
      ) : null}
    </div>
  );
};
