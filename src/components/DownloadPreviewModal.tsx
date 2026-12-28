import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Share2, X } from 'lucide-react';
import { formatBytes, StoredDownload } from '../services/downloads';

/**
 * In-app preview for a Downloads file. Row tap opens this; PDF pages are
 * rendered with pdf.js to canvas (Android WebView has no PDF plugin, so
 * an iframe would show blank), images/text render directly, everything
 * else shows file info with Download/Share.
 */
export const DownloadPreviewModal: React.FC<{
  rec: StoredDownload;
  onClose: () => void;
  onDownload: (rec: StoredDownload) => void;
  onShare: (rec: StoredDownload) => void;
}> = ({ rec, onClose, onDownload, onShare }) => {
  const [objectUrl, setObjectUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [pdfPages, setPdfPages] = useState(0);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  const isPdf = rec.kind === 'PDF' || rec.mimeType.includes('pdf');
  const isImage = rec.mimeType.startsWith('image/');
  const isText =
    rec.mimeType.startsWith('text/') ||
    rec.mimeType.includes('json') ||
    rec.mimeType.includes('csv');

  useEffect(() => {
    if (isImage) {
      const url = URL.createObjectURL(rec.blob);
      setObjectUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    if (isText) {
      let alive = true;
      rec.blob
        .text()
        .then((t) => {
          if (alive) setTextContent(t.slice(0, 200000));
        })
        .catch(() => {
          if (alive) setTextContent('');
        });
      return () => {
        alive = false;
      };
    }
    return undefined;
  }, [rec, isImage, isText]);

  useEffect(() => {
    if (!isPdf) return undefined;
    let cancelled = false;
    (async () => {
      try {
        // pdf.js from CDN (app shell is online anyway); bundling it made
        // the Cloudflare build fail, so it is loaded only on preview.
        const pdfjsUrl =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs';
        const pdfjs = await import(/* @vite-ignore */ pdfjsUrl);
        pdfjs.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
        const data = new Uint8Array(await rec.blob.arrayBuffer());
        const pdf = await pdfjs.getDocument({ data }).promise;
        if (cancelled) return;
        setPdfPages(pdf.numPages);
        const host = canvasHostRef.current;
        if (!host) return;
        host.innerHTML = '';
        const hostWidth = Math.min(host.clientWidth || 800, 900);
        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNo);
          const base = page.getViewport({ scale: 1 });
          const scale = (hostWidth / base.width) * Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';
          canvas.style.marginBottom = '12px';
          canvas.style.background = '#fff';
          canvas.style.borderRadius = '8px';
          host.appendChild(canvas);
          const ctx = canvas.getContext('2d');
          if (ctx) await page.render({ canvasContext: ctx, viewport }).promise;
        }
      } catch {
        if (!cancelled) {
          setPdfError(
            'Preview দেখানো যাচ্ছে না — Download করে Files থেকে খুলুন। (Preview unavailable — download the file to open it.)',
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rec, isPdf]);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border bg-white shadow-2xl border-slate-200 dark:bg-slate-900 dark:border-slate-700">
        <div className="flex items-center gap-2 border-b px-4 py-3 border-slate-200 dark:border-slate-800">
          <p
            className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900 dark:text-white"
            title={rec.filename}
          >
            {rec.filename}
          </p>
          <button
            type="button"
            onClick={() => onDownload(rec)}
            title="Download"
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>
          <button
            type="button"
            onClick={() => onShare(rec)}
            title="Share"
            className="shrink-0 rounded-lg border p-2 transition-colors border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Share2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="shrink-0 rounded-lg border p-2 transition-colors border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {isPdf ? (
            <>
              {pdfPages > 0 && !pdfError ? (
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                  {pdfPages} page{pdfPages === 1 ? '' : 's'} · {formatBytes(rec.size)}
                </p>
              ) : null}
              {pdfError ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  {pdfError}
                </p>
              ) : (
                <div ref={canvasHostRef}>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Loading preview…</p>
                </div>
              )}
            </>
          ) : isImage && objectUrl ? (
            <img src={objectUrl} alt={rec.filename} className="mx-auto max-w-full rounded-lg" />
          ) : isText ? (
            <pre className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {textContent || 'Loading preview…'}
            </pre>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <FileText className="h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="text-sm font-medium text-slate-900 dark:text-white">{rec.filename}</p>
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                {rec.kind} · {formatBytes(rec.size)}
              </p>
              <p className="max-w-sm text-[13px] text-slate-500 dark:text-slate-400">
                এই file-এর preview হয় না — Download বা Share করে খুলুন। (No preview for this
                file type — download or share it to open.)
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
