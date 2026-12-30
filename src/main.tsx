import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

const SW_CACHE_VERSION = 'loopreel-v3';
const LEGACY_PREVIEW_STORAGE_KEYS = [
  'loopreel_home_preview_v1',
  'loopreel_home_preview_v2',
  'loopreel_pending_idea_v1',
] as const;

function purgeLegacyPreviewStorageKeys() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    for (const key of LEGACY_PREVIEW_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Non-fatal in restricted storage contexts
  }
}

function purgeOldServiceWorkerCaches() {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  window.caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter((k) => !k.startsWith(SW_CACHE_VERSION) && (k.startsWith('workbox-') || k.startsWith('loopreel-')))
          .map((k) => window.caches.delete(k))
      )
    )
    .catch(() => {});
}

if (typeof window !== 'undefined') {
  purgeLegacyPreviewStorageKeys();
  purgeOldServiceWorkerCaches();
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let isTopWindow = true;
  try {
    isTopWindow = window.self === window.top;
  } catch {
    isTopWindow = false;
  }

  if (import.meta.env.PROD && isTopWindow) {
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          purgeOldServiceWorkerCaches();
          void updateSW(true);
        },
        onRegisteredSW(_swUrl, reg) {
          reg?.update().catch(() => {});
        },
      });
    } catch {
      // Non-fatal in environments that restrict service workers
    }
  } else {
    // Proactively remove any previously registered dev service worker / workbox cache
    // that can hijack the preview iframe with stale module hashes or reload loops.
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    purgeOldServiceWorkerCaches();
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
