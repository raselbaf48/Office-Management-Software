import React, { useEffect, useMemo, useState } from 'react';
import { Download, Monitor, Smartphone } from 'lucide-react';
import { getNativeBridge, isNativeAppShell, isWailsShell } from '../utils/nativeBridge';

/**
 * Device-aware app download block for the login portal (adapted from
 * OfficeMate's UserLoginPortal): Android visitors get the APK button,
 * desktop visitors get the Windows installer, iPhone visitors get the
 * Add-to-Home-Screen hint. Hidden inside the native Android app, the
 * Windows (Wails) app, an installed PWA, or when the Android app is
 * already installed on the device (getInstalledRelatedApps, verified
 * through /.well-known/assetlinks.json). The version label always shows.
 */
export const AppDownloadBlock: React.FC = () => {
  const [appInstalled, setAppInstalled] = useState(false);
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

  const isStandalonePwa =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as Record<string, unknown>).standalone === true);

  const showDownload =
    typeof window !== 'undefined' &&
    !isNativeAppShell() &&
    !isWailsShell() &&
    !isStandalonePwa &&
    !appInstalled;

  const buttonClass =
    'w-full py-2.5 px-4 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer';

  return (
    <div>
      {showDownload ? (
        <div className="mt-1">
          {downloadPlatform === 'android' ? (
            <a href="/OfficeManagement.apk" download className={buttonClass}>
              <Smartphone className="w-4 h-4" />
              <span>Download Android App</span>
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
              <span>Get the iPhone App</span>
              <Download className="w-4 h-4" />
            </button>
          ) : (
            <a href="/OfficeManagement-Setup.exe" download className={buttonClass}>
              <Monitor className="w-4 h-4" />
              <span>Download PC App</span>
              <Download className="w-4 h-4" />
            </a>
          )}
          <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
            {downloadHint ||
              (downloadPlatform === 'desktop'
                ? 'Get the Office Management program for this computer — it installs with a desktop shortcut. Same account, your own private workspace.'
                : 'Get Office Management on your phone — same account, your own private workspace.')}
          </p>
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
