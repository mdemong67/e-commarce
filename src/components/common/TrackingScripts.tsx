import React, { useEffect, useRef, useState } from 'react';
import { useShop } from '../../context/ShopContext';
import {
  initTrackingScripts,
  trackPageView,
  trackInitiateCheckout,
  isAdminTrackingRoute,
  hasAnyActiveTrackingProvider,
  cleanupInjectedCustomScripts,
} from '../../utils/tracking';

export const TrackingScripts: React.FC = () => {
  const { settings, activeTab, selectedProduct, cart, cartTotal } = useShop();
  const lastTrackedRouteKey = useRef<string | null>(null);
  const lastTrackedProviderSig = useRef<string>('');
  const checkoutTrackedRef = useRef<boolean>(false);
  const [locationUrl, setLocationUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/'
  );

  // Keep locationUrl synced with SPA pushState/replaceState/popstate so product-to-product
  // and shop category/search filter navigations trigger accurate PageView events (TRK-17)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncLocation = () => {
      const next = `${window.location.pathname}${window.location.search}`;
      setLocationUrl((prev) => (prev === next ? prev : next));
    };
    const origPushState = window.history.pushState.bind(window.history);
    const origReplaceState = window.history.replaceState.bind(window.history);
    window.history.pushState = function (...args: Parameters<History['pushState']>) {
      const res = origPushState(...args);
      syncLocation();
      return res;
    };
    window.history.replaceState = function (...args: Parameters<History['replaceState']>) {
      const res = origReplaceState(...args);
      syncLocation();
      return res;
    };
    window.addEventListener('popstate', syncLocation);
    return () => {
      window.history.pushState = origPushState;
      window.history.replaceState = origReplaceState;
      window.removeEventListener('popstate', syncLocation);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextLoc = `${window.location.pathname}${window.location.search}`;
    if (nextLoc !== locationUrl) {
      setLocationUrl(nextLoc);
    }
  }, [activeTab, selectedProduct?.id]);

  // Build stable signature of active tracking providers
  const ts = settings?.trackingSettings;
  const providerSignature = ts
    ? [
        ts.googleAnalytics?.enabled ? `ga:${ts.googleAnalytics.measurementId}` : '',
        ts.googleTagManager?.enabled ? `gtm:${ts.googleTagManager.containerId}` : '',
        ts.metaPixel?.enabled ? `fb:${ts.metaPixel.pixelId}` : '',
        ts.metaCapi?.enabled ? 'capi:1' : '',
        ts.tiktokPixel?.enabled ? `tt:${ts.tiktokPixel.pixelId}` : '',
      ]
        .filter(Boolean)
        .join('|')
    : '';

  // 1. Initialize tracking pixels / scripts whenever trackingSettings or route changes
  useEffect(() => {
    if (activeTab === 'admin' || isAdminTrackingRoute()) {
      cleanupInjectedCustomScripts();
      return;
    }
    if (ts) {
      initTrackingScripts(ts);
    }
  }, [ts, activeTab, locationUrl]);

  // 2. Track PageView once per route change (and once on initial load after providers initialize)
  useEffect(() => {
    if (activeTab === 'admin' || isAdminTrackingRoute()) {
      checkoutTrackedRef.current = false;
      return;
    }
    if (!hasAnyActiveTrackingProvider()) {
      return;
    }

    const currentPath =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : activeTab === 'home'
        ? '/'
        : `/${activeTab}`;
    const routeKey = `${activeTab}::${currentPath}`;

    if (
      lastTrackedRouteKey.current !== routeKey ||
      lastTrackedProviderSig.current !== providerSignature
    ) {
      lastTrackedRouteKey.current = routeKey;
      lastTrackedProviderSig.current = providerSignature;
      const title =
        (typeof document !== 'undefined' && document.title) ||
        `${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} | ${settings?.storeName || 'UniqDrop'}`;
      trackPageView(title, currentPath);
    }

    // Track InitiateCheckout once per checkout visit
    if (activeTab === 'checkout') {
      if (!checkoutTrackedRef.current && Array.isArray(cart) && cart.length > 0) {
        checkoutTrackedRef.current = true;
        trackInitiateCheckout(cart, cartTotal);
      }
    } else {
      checkoutTrackedRef.current = false;
    }
  }, [activeTab, locationUrl, providerSignature, cart, cartTotal, settings?.storeName]);

  return null;
};
