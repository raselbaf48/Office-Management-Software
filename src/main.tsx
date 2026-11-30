import React, { Component, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installApiInterceptor } from './services/apiBridge';
import { installSafeStorageProtection } from './utils/safeStorage';
import { initLiveAppUpdater } from './utils/liveAppUpdater';

// Initialize Universal API Bridge and Safe Storage Protection
try {
  installSafeStorageProtection();
  installApiInterceptor();
  initLiveAppUpdater();

  // Suppress false-positive Vite HMR WebSocket connection notices in iframe preview
  if (typeof window !== 'undefined') {
    window.addEventListener('unhandledrejection', (event) => {
      const reason = event?.reason;
      const msg = String(reason?.message || reason || '');
      if (
        msg.includes('WebSocket closed without opened') ||
        msg.includes('failed to connect to websocket') ||
        msg.includes('@vite/client') ||
        msg.includes('resource-exhausted') ||
        msg.includes('Quota limit exceeded') ||
        msg.includes('Quota exceeded') ||
        msg.includes('maximum backoff delay') ||
        msg.includes('INTERNAL ASSERTION FAILED') ||
        msg.includes('ID: c050') ||
        msg.includes('ID: b815')
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    });
  }
} catch (err) {
  console.warn('Initialization skipped:', err);
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: ErrorBoundaryProps;
  declare state: ErrorBoundaryState;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('App Error Caught:', error, errorInfo);
  }

  handleReset = () => {
    // Safe restart: only session (temporary) state is cleared. localStorage is
    // intentionally preserved — it holds the app's local database and the
    // pending cloud-sync queue, so clearing it would destroy unsynced data.
    try {
      sessionStorage.clear();
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto text-2xl font-bold">
              !
            </div>
            <h2 className="text-xl font-bold tracking-wide">Office Management Application</h2>
            <p className="text-sm text-slate-300">
              দুঃখিত, অ্যাপে একটি সমস্যা হয়েছে। (Something went wrong.)
            </p>
            <p className="text-xs text-slate-400">
              নিচের বোতামে অ্যাপটি আবার চালু করুন — আপনার সব ডেটা ও pending sync নিরাপদে থাকবে, কিছুই মুছবে না।
            </p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-500 text-white font-medium rounded-lg transition-colors cursor-pointer"
              >
                Reload Application
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                className="w-full py-2 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition-colors cursor-pointer"
              >
                Safe Restart (ডেটা মুছবে না)
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);


