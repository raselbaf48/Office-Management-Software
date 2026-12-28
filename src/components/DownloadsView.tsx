import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Monitor,
  Smartphone,
  FileArchive,
  FileJson,
  FileSpreadsheet,
  FileText,
  File as FileIcon,
  Inbox,
  Share2,
} from 'lucide-react';
import {
  isNativeAppShell,
  isWailsShell,
  shareFileNative,
  triggerFileDownload,
} from '../utils/nativeBridge';
import {
  formatBytes,
  listDownloads,
  StoredDownload,
} from '../services/downloads';
import { DownloadPreviewModal } from './DownloadPreviewModal';

/**
 * Downloads safety-net page (adapted from OfficeMate): every exported
 * file is recorded in IndexedDB by triggerFileDownload, so it can be
 * downloaded again or shared here (latest 20 only, no clear/delete) — even if the original
 * save to the device silently failed inside the Android app.
 */

function kindIcon(kind: string) {
  switch (kind) {
    case 'ZIP':
      return FileArchive;
    case 'Backup':
      return FileJson;
    case 'CSV':
    case 'Excel':
      return FileSpreadsheet;
    case 'PDF':
    case 'Word':
      return FileText;
    default:
      return FileIcon;
  }
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DownloadsView: React.FC = () => {
  const [items, setItems] = useState<StoredDownload[]>([]);
  const [loading, setLoading] = useState(true);
  const [shareNotice, setShareNotice] = useState('');
  const [preview, setPreview] = useState<StoredDownload | null>(null);

  const refresh = useCallback(async () => {
    try {
      setItems(await listDownloads());
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const totalSize = useMemo(
    () => items.reduce((sum, it) => sum + (it.size || 0), 0),
    [items],
  );

  const handleDownloadAgain = (rec: StoredDownload) => {
    triggerFileDownload(rec.blob, rec.filename, { skipRecord: true });
  };

  const handleShare = async (rec: StoredDownload) => {
    setShareNotice('');
    try {
      // Android app v1.8+: native share sheet via the shell bridge.
      if (await shareFileNative(rec.blob, rec.filename)) return;
      const file = new File([rec.blob], rec.filename, { type: rec.mimeType });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title?: string }) => Promise<void>;
      };
      if (nav.canShare && nav.share && nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title: rec.filename });
      } else {
        // Android WebView (installed app) cannot share files and there is
        // no native share bridge yet. NEVER fall back to downloading here —
        // the user tapped Share, not Download.
        setShareNotice(
          'এই app version-এ সরাসরি Share হয় না। Download করে Files থেকে share করো — পরের APK update-এ সরাসরি Share আসবে। (Sharing is not supported in this app version yet — download the file, then share it from Files.)',
        );
      }
    } catch (err) {
      // User dismissed the share sheet — nothing to report. Other errors
      // get the same clear notice instead of a silent download.
      if ((err as { name?: string })?.name !== 'AbortError') {
        setShareNotice(
          'এই app version-এ সরাসরি Share হয় না। Download করে Files থেকে share করো — পরের APK update-এ সরাসরি Share আসবে। (Sharing is not supported in this app version yet — download the file, then share it from Files.)',
        );
      }
    }
  };


  // Always-available app install (reinstall path): the login-page Install
  // button hides permanently once tapped (flag + cookie) and the web
  // cannot detect that the installed PC/Android app was later
  // uninstalled — so Downloads always offers the installer again.
  // Hidden only inside the native Android app / Windows (Wails) app
  // themselves, where installing again makes no sense.
  const [iosHint, setIosHint] = useState('');
  const downloadPlatform: 'android' | 'ios' | 'desktop' = /Android/i.test(navigator.userAgent || '')
    ? 'android'
    : /iPhone|iPad|iPod/i.test(navigator.userAgent || '')
      ? 'ios'
      : 'desktop';
  const showInstallCard = !isNativeAppShell() && !isWailsShell();
  const installButtonClass =
    'flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer';

  const installCard = showInstallCard ? (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {downloadPlatform === 'android'
            ? 'Install Android App'
            : downloadPlatform === 'ios'
              ? 'Install iPhone App'
              : 'Install PC App'}
        </p>
        <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
          {iosHint ||
            (downloadPlatform === 'desktop'
              ? 'Download the setup and open it to install — use this to reinstall if the desktop app was uninstalled.'
              : 'Download the app and tap the download notification to install — use this to reinstall if the app was uninstalled.')}
        </p>
      </div>
      {downloadPlatform === 'android' ? (
        <a href="/OfficeManagement.apk" download className={installButtonClass}>
          <Smartphone className="h-4 w-4" />
          Install Android App
          <Download className="h-4 w-4" />
        </a>
      ) : downloadPlatform === 'ios' ? (
        <button
          type="button"
          onClick={() =>
            setIosHint(
              'In Safari, tap the Share button, then "Add to Home Screen" — Office Management will appear on your phone like an app.',
            )
          }
          className={installButtonClass}
        >
          <Smartphone className="h-4 w-4" />
          Install iPhone App
          <Download className="h-4 w-4" />
        </button>
      ) : (
        <a href="/OfficeManagement-Setup.exe" download className={installButtonClass}>
          <Monitor className="h-4 w-4" />
          Install PC App
          <Download className="h-4 w-4" />
        </a>
      )}
    </div>
  ) : null;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Downloads</h2>
          <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
            Files you exported from Office Management, saved inside the app on
            this device. Latest 20 files are shown.
            {items.length > 0
              ? ` ${items.length} file${items.length === 1 ? '' : 's'} · ${formatBytes(totalSize)}`
              : ''}
          </p>
        </div>
      </div>

      {installCard}

      {shareNotice ? (
        <div className="mb-4 rounded-2xl border px-4 py-3 text-[13px] border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          {shareNotice}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading…</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border px-6 py-14 text-center bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800">
          <Inbox className="h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">No downloads yet</p>
          <p className="max-w-sm text-[13px] text-slate-500 dark:text-slate-400">
            Whenever you export a document, spreadsheet or backup, a copy will
            be kept here so you can download or share it again later.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((rec) => {
            const Icon = kindIcon(rec.kind);
            return (
              <div
                key={rec.id}
                onClick={() => setPreview(rec)}
                title="Tap to preview"
                className="flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 bg-white border-slate-200 hover:border-emerald-300 dark:bg-slate-900 dark:border-slate-800 dark:hover:border-emerald-800"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-sm font-semibold text-slate-900 dark:text-white"
                    title={rec.filename}
                  >
                    {rec.filename}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {rec.kind} · {formatDateTime(rec.createdAt)} · {formatBytes(rec.size)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleDownloadAgain(rec); }}
                    title="Download again"
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Download</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); void handleShare(rec); }}
                    title="Share"
                    className="rounded-lg border p-2 transition-colors border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {preview ? (
        <DownloadPreviewModal
          rec={preview}
          onClose={() => setPreview(null)}
          onDownload={handleDownloadAgain}
          onShare={(r) => void handleShare(r)}
        />
      ) : null}
    </div>
  );
};
