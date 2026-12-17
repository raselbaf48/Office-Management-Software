import React, { useEffect, useMemo, useState } from 'react';
import { Download, Monitor, Smartphone } from 'lucide-react';
import { isNativeAppShell, isWailsShell } from '../utils/nativeBridge';

/**
 * Device-aware app download block for the login portal: Android visitors
 * get the APK button, desktop visitors get the Windows installer, iPhone
 * visitors get the Add-to-Home-Screen hint.
 *
 * Detection-first (user rule 2026-12-17): the button stays on the login
 * portal, hides only while the app is actually installed on the device,
 * and reappears after uninstall. No permanent tap flag — the old
 * localStorage/cookie flag is cleared on load so previously hidden
 * buttons come back. Detection via navigator.getInstalledRelatedApps():
 * the manifest lists the Play app (Android native, verified through
 * /.well-known/assetlinks.json) and this PWA itself (platform 'webapp'),
 * so Chrome on desktop/Android reports whichever is installed.
 *
 * Inside the installed PWA (standalone) the webapp detection is ignored:
 * the PWA being installed is exactly where the user stands, and the
 * button there is for installing the native Android/PC app. Only the
 * native Android app detection hides it there. The Windows Setup.exe
 * app cannot be detected from the web (installed or uninstalled), so on
 * desktop the button stays visible in the PWA/browser and the Downloads
 * page always offers the installer as a fallback.
 *
 * No app version text on the login portal (user rule).
 */
const LEGACY_INSTALL_TAPPED_KEY = 'office_management_install_tapped_v1';

function clearLegacyInstallFlag() {
  try {
    window.localStorage.removeItem(LEGACY_INSTALL_TAPPED_KEY);
  } catch {}
  try {
    document.cookie = `${LEGACY_INSTALL_TAPPED_KEY}=; max-age=0; path=/; SameSite=Lax`;
  } catch {}
}

function isStandalonePwa(): boolean {
  try {
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as unknown as Record<string, unknown>).standalone === true
    );
  } catch {
    return false;
  }
}

export const AppDownloadBlock: React.FC = () => {
  const [nativeAppInstalled, setNativeAppInstalled] = useState(false);
  const [pwaInstalled, setPwaInstalled] = useState(false);
  const [downloadHint, setDownloadHint] = useState('');

  useEffect(() => {
    clearLegacyInstallFlag();

    let active = true;
    const checkInstalled = () => {
      const nav = navigator as unknown as {
        getInstalledRelatedApps?: () => Promise<
          Array<{ id?: string; platform?: string; url?: string }>
        >;
      };
      if (typeof nav.getInstalledRelatedApps !== 'function') return;
      void nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (!active || !Array.isArray(apps)) return;
          setNativeAppInstalled(
            apps.some((a) => a.id === 'baf.officemanagement.app' || a.platform === 'play'),
          );
          setPwaInstalled(apps.some((a) => a.platform === 'webapp'));
        })
        .catch(() => {});
    };

    checkInstalled();
    // Re-check when the user returns to the tab/PWA: an uninstall done
    // meanwhile makes the button reappear without a reload.
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkInstalled();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', checkInstalled);
    // PWA just installed from this page: hide immediately.
    // (beforeinstallprompt firing means NOT installed — never hides.)
    const onAppInstalled = () => setPwaInstalled(true);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', checkInstalled);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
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
    !nativeAppInstalled &&
    // In a browser tab, an installed PWA hides the button; uninstalling
    // the PWA makes it visible again. Inside the PWA itself the button
    // is for the native app, so webapp detection does not hide it there.
    !(pwaInstalled && !isStandalonePwa());

  const buttonClass =
    'w-full py-2.5 px-4 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer';

  if (!showDownload) return null;

  return (
    <div className="mt-1">
      {downloadPlatform === 'android' ? (
        <a href="/OfficeManagement.apk" download className={buttonClass}>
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
        <a href="/OfficeManagement-Setup.exe" download className={buttonClass}>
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
    </div>
  );
};
