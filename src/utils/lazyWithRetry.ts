import React from 'react';

/**
 * Enhanced React.lazy with automatic retry on chunk loading failure.
 * Solves "Failed to fetch dynamically imported module" and ChunkLoadErrors permanently
 * when deployments update chunk hashes or network connectivity fluctuates.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>,
  chunkName: string = 'component'
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    const sessionKey = `retry_lazy_${chunkName}`;
    let hasRetried: string | null = null;
    try {
      hasRetried = typeof window !== 'undefined' ? window.sessionStorage.getItem(sessionKey) : null;
    } catch {
      hasRetried = null;
    }

    try {
      const component = await componentImport();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(sessionKey);
        } catch { }
        // Clean up _v cache-busting query parameter from address bar if present
        if (window.location.search.includes('_v=')) {
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('_v');
            const cleanUrl = url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : '') + url.hash;
            window.history.replaceState({}, document.title, cleanUrl);
          } catch { }
        }
      }
      return component;
    } catch (error: any) {
      console.warn(`[LazyLoad] Error loading chunk "${chunkName}", attempting recovery:`, error);

      const errStr = (error?.message || error?.toString() || '').toLowerCase();
      const isDynamicImportError =
        errStr.includes('dynamically imported module') ||
        errStr.includes('loading chunk') ||
        errStr.includes('failed to fetch') ||
        errStr.includes('unexpected token') ||
        errStr.includes('mime type') ||
        errStr.includes('networkerror') ||
        error?.name === 'ChunkLoadError' ||
        error?.name === 'TypeError';

      if (isDynamicImportError && !hasRetried && typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(sessionKey, 'true');
        } catch { }
        // Force a hard cache-busting reload
        const currentUrl = new URL(window.location.href);
        currentUrl.searchParams.set('_v', Date.now().toString());
        window.location.replace(currentUrl.toString());
        return new Promise<{ default: T }>(() => { });
      }

      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(sessionKey);
        } catch { }
      }
      throw error;
    }
  });
}
