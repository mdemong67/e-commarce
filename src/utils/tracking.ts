// Centralized Storefront Event & Pixel Tracking Utility (Meta Pixel, Meta CAPI, GA4, GTM, TikTok & Custom Scripts)
import { TrackingSettings, Product, ProductVariant, CartItem, Order } from '../types';
import { getApiUrl } from './api';

declare global {
  interface Window {
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
    fbq?: (...args: any[]) => void;
    _fbq?: any;
    ttq?: any;
    TiktokAnalyticsObject?: string;
    __uniqdropActivePixelId?: string;
    __uniqdropActiveCapiEnabled?: boolean;
    __uniqdropActiveGaId?: string;
    __uniqdropActiveGtmId?: string;
    __uniqdropActiveTiktokPixelId?: string;
    __uniqdropCustomHeaderScript?: string;
    __uniqdropCustomFooterScript?: string;
  }
}

const GA_ID_REGEX = /^(G-[A-Z0-9]{4,20}|UA-\d{4,12}-\d{1,4}|AW-\d{6,15})$/i;
const GTM_ID_REGEX = /^GTM-[A-Z0-9]{4,15}$/i;
const META_ID_REGEX = /^\d{5,25}$/;
const TIKTOK_ID_REGEX = /^[A-Za-z0-9_-]{6,40}$/;

export const isAdminTrackingRoute = (): boolean => {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/uniqdrop-admin');
};

/**
 * Returns true if the current browser tab holds an active Admin Panel token in sessionStorage.
 * Used to block untrusted custom header/footer JS execution while an Admin/Super Admin
 * views the storefront in the same tab (TRK-01 defense-in-depth).
 */
export const hasActiveAdminSession = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(sessionStorage.getItem('uniqdrop_admin_token'));
  } catch {
    return false;
  }
};

export const cleanupInjectedCustomScripts = (): void => {
  if (typeof document === 'undefined') return;
  try {
    document.getElementById('uniqdrop-custom-header-script')?.remove();
    document.querySelectorAll('[data-uniqdrop-custom="header"]').forEach((node) => node.remove());
    document.getElementById('uniqdrop-custom-footer-script')?.remove();
    if (typeof window !== 'undefined') {
      window.__uniqdropCustomHeaderScript = undefined;
      window.__uniqdropCustomFooterScript = undefined;
    }
  } catch {
    // ignore
  }
};

export const getCatalogContentId = (product?: Product | null): string => {
  if (!product) return '';
  return String(product.sku || product.id || '').trim();
};

export const getMetaBrowserCookies = (): { fbp?: string; fbc?: string } => {
  if (typeof document === 'undefined' || !document.cookie) return {};
  const result: { fbp?: string; fbc?: string } = {};
  try {
    const pairs = document.cookie.split(';');
    for (const pair of pairs) {
      const idx = pair.indexOf('=');
      if (idx === -1) continue;
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      if (key === '_fbp' && val) result.fbp = decodeURIComponent(val);
      if (key === '_fbc' && val) result.fbc = decodeURIComponent(val);
    }
  } catch {
    // ignore
  }
  return result;
};

const injectCustomHeadNodes = (htmlContent: string): void => {
  document.getElementById('uniqdrop-custom-header-script')?.remove();
  document.querySelectorAll('[data-uniqdrop-custom="header"]').forEach((node) => node.remove());
  if (!htmlContent.trim()) return;

  // Use <template> so valid <meta>, <link>, <script>, <style> nodes are appended directly to <head>
  // without wrapping them in an HTML-invalid <div> inside <head> (TRK-11).
  const tpl = document.createElement('template');
  tpl.innerHTML = htmlContent;
  const nodes = Array.from(tpl.content.childNodes);
  for (const node of nodes) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.tagName.toLowerCase() === 'script') {
        const newScript = document.createElement('script');
        Array.from(el.attributes).forEach((attr) => newScript.setAttribute(attr.name, attr.value));
        newScript.setAttribute('data-uniqdrop-custom', 'header');
        newScript.appendChild(document.createTextNode(el.innerHTML));
        document.head.appendChild(newScript);
      } else {
        const clone = el.cloneNode(true) as HTMLElement;
        clone.setAttribute('data-uniqdrop-custom', 'header');
        Array.from(clone.querySelectorAll('script')).forEach((oldScript) => {
          const newScript = document.createElement('script');
          Array.from(oldScript.attributes).forEach((attr) => newScript.setAttribute(attr.name, attr.value));
          newScript.appendChild(document.createTextNode(oldScript.innerHTML));
          oldScript.parentNode?.replaceChild(newScript, oldScript);
        });
        document.head.appendChild(clone);
      }
    }
  }
};

const injectCustomContainer = (
  elementId: string,
  htmlContent: string,
  target: HTMLElement
): void => {
  const existing = document.getElementById(elementId);
  if (existing) existing.remove();
  if (!htmlContent.trim()) return;

  const container = document.createElement('div');
  container.id = elementId;
  container.innerHTML = htmlContent;
  Array.from(container.querySelectorAll('script')).forEach((oldScript) => {
    const newScript = document.createElement('script');
    Array.from(oldScript.attributes).forEach((attr) => newScript.setAttribute(attr.name, attr.value));
    newScript.appendChild(document.createTextNode(oldScript.innerHTML));
    oldScript.parentNode?.replaceChild(newScript, oldScript);
  });
  target.appendChild(container);
};

export const hasAnyActiveTrackingProvider = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.__uniqdropActiveGaId ||
      window.__uniqdropActiveGtmId ||
      window.__uniqdropActivePixelId ||
      window.__uniqdropActiveCapiEnabled ||
      window.__uniqdropActiveTiktokPixelId
  );
};

export const generateTrackingEventId = (prefix: 'pv' | 'vc' | 'atc' | 'ic'): string => {
  let rand = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback below
  }
  if (!rand) {
    rand = Math.random().toString(36).slice(2, 12);
  }
  return `${prefix}_${Date.now()}_${rand}`;
};

const sendServerMetaCapiEvent = (
  eventName: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout',
  eventId: string,
  customData?: Record<string, any>
): void => {
  if (typeof window === 'undefined' || isAdminTrackingRoute() || !window.__uniqdropActiveCapiEnabled) {
    return;
  }
  try {
    const cookies = getMetaBrowserCookies();
    fetch(getApiUrl('/api/tracking/event'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        eventName,
        eventId,
        eventSourceUrl: window.location.href,
        ...cookies,
        ...(customData ? { customData } : {}),
      }),
    }).catch(() => {});
  } catch {
    // never block storefront UX
  }
};

export const initTrackingScripts = (settings?: TrackingSettings | null): void => {
  if (typeof window === 'undefined' || !settings) return;

  // Never load marketing/analytics pixels or custom JS inside the Admin Panel
  if (isAdminTrackingRoute()) {
    window.__uniqdropActiveCapiEnabled = false;
    cleanupInjectedCustomScripts();
    return;
  }

  window.__uniqdropActiveCapiEnabled = Boolean(settings.metaCapi?.enabled);

  // 1. Google Analytics 4 (GA4)
  const ga = settings.googleAnalytics;
  const gaId = (ga?.measurementId || '').trim().toUpperCase();
  if (ga?.enabled && gaId && GA_ID_REGEX.test(gaId)) {
    if (gaId !== window.__uniqdropActiveGaId) {
      window.__uniqdropActiveGaId = gaId;
      window.dataLayer = window.dataLayer || [];
      window.gtag =
        window.gtag ||
        function () {
          window.dataLayer?.push(arguments);
        };

      const scriptId = 'uniqdrop-ga4-script';
      const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;
      const expectedSrc = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      if (!existingScript) {
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = expectedSrc;
        document.head.appendChild(script);
        window.gtag('js', new Date());
      } else if (existingScript.src !== expectedSrc) {
        existingScript.remove();
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = expectedSrc;
        document.head.appendChild(script);
      }
      // send_page_view: false so TrackingScripts handles single accurate SPA page_view firing
      window.gtag('config', gaId, { send_page_view: false });
    }
  } else {
    window.__uniqdropActiveGaId = undefined;
  }

  // 2. Google Tag Manager (GTM)
  const gtm = settings.googleTagManager;
  const gtmId = (gtm?.containerId || '').trim().toUpperCase();
  if (gtm?.enabled && gtmId && GTM_ID_REGEX.test(gtmId)) {
    if (gtmId !== window.__uniqdropActiveGtmId) {
      window.__uniqdropActiveGtmId = gtmId;
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });

      const scriptId = 'uniqdrop-gtm-script';
      const existingGtm = document.getElementById(scriptId) as HTMLScriptElement | null;
      const expectedSrc = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
      if (!existingGtm) {
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = expectedSrc;
        document.head.appendChild(script);
      } else if (existingGtm.src !== expectedSrc) {
        existingGtm.remove();
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = expectedSrc;
        document.head.appendChild(script);
      }
    }
  } else {
    window.__uniqdropActiveGtmId = undefined;
  }

  // 3. Meta Pixel (Facebook Pixel)
  const meta = settings.metaPixel;
  const metaPixelId = (meta?.pixelId || '').trim();
  if (meta?.enabled && metaPixelId && META_ID_REGEX.test(metaPixelId)) {
    if (metaPixelId !== window.__uniqdropActivePixelId) {
      window.__uniqdropActivePixelId = metaPixelId;

      if (!window.fbq) {
        const fbq: any = function () {
          fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments);
        };
        if (!window._fbq) window._fbq = fbq;
        fbq.push = fbq;
        fbq.loaded = true;
        fbq.version = '2.0';
        fbq.queue = [];
        window.fbq = fbq;

        const script = document.createElement('script');
        script.id = 'uniqdrop-meta-pixel';
        script.async = true;
        script.src = 'https://connect.facebook.net/en_US/fbevents.js';
        document.head.appendChild(script);
      }

      try {
        window.fbq('init', metaPixelId);
      } catch {
        // ignore
      }
    }
  } else {
    window.__uniqdropActivePixelId = undefined;
  }

  // 4. TikTok Pixel
  const tiktok = settings.tiktokPixel;
  const tiktokPixelId = (tiktok?.pixelId || '').trim();
  if (tiktok?.enabled && tiktokPixelId && TIKTOK_ID_REGEX.test(tiktokPixelId)) {
    if (tiktokPixelId !== window.__uniqdropActiveTiktokPixelId) {
      window.__uniqdropActiveTiktokPixelId = tiktokPixelId;

      if (!window.ttq) {
        const w = window as any;
        const d = document;
        const t = 'ttq';
        w.TiktokAnalyticsObject = t;
        const ttq = (w[t] = w[t] || []);
        ttq.methods = [
          'page',
          'track',
          'identify',
          'instances',
          'debug',
          'on',
          'off',
          'once',
          'ready',
          'alias',
          'group',
          'enableCookie',
          'disableCookie',
          'holdConsent',
          'revokeConsent',
          'grantConsent',
        ];
        ttq.setAndDefer = function (target: any, method: string) {
          target[method] = function () {
            target.push([method].concat(Array.prototype.slice.call(arguments, 0)));
          };
        };
        for (let i = 0; i < ttq.methods.length; i++) {
          ttq.setAndDefer(ttq, ttq.methods[i]);
        }
        ttq.instance = function (tInstance: any) {
          for (let i = 0; i < ttq.methods.length; i++) {
            ttq.setAndDefer(tInstance, ttq.methods[i]);
          }
          return tInstance;
        };
        ttq.load = function (e: string, n?: any) {
          const r = 'https://analytics.tiktok.com/i18n/pixel/events.js';
          ttq._i = ttq._i || {};
          ttq._i[e] = [];
          ttq._i[e]._u = r;
          ttq._t = ttq._t || {};
          ttq._t[e] = +new Date();
          ttq._o = ttq._o || {};
          ttq._o[e] = n || {};
          const existingTtScript = d.getElementById('uniqdrop-tiktok-pixel');
          if (existingTtScript) existingTtScript.remove();
          const script = d.createElement('script');
          script.id = 'uniqdrop-tiktok-pixel';
          script.type = 'text/javascript';
          script.async = true;
          script.src = `${r}?sdkid=${encodeURIComponent(e)}&lib=${t}`;
          const first = d.getElementsByTagName('script')[0];
          if (first && first.parentNode) {
            first.parentNode.insertBefore(script, first);
          } else {
            d.head.appendChild(script);
          }
        };
      }

      try {
        window.ttq.load(tiktokPixelId);
      } catch {
        // ignore
      }
    }
  } else {
    window.__uniqdropActiveTiktokPixelId = undefined;
  }

  // 5. Custom Header & Footer Scripts (replace cleanly when changed or cleared)
  // Defense-in-depth (TRK-01): NEVER execute custom scripts when an active admin token is present in this tab
  if (hasActiveAdminSession()) {
    cleanupInjectedCustomScripts();
    return;
  }

  const custom = settings.customScripts;
  const nextHeader = custom?.headerScript || '';
  if (nextHeader !== (window.__uniqdropCustomHeaderScript || '')) {
    window.__uniqdropCustomHeaderScript = nextHeader;
    try {
      injectCustomHeadNodes(nextHeader);
    } catch {
      // ignore
    }
  }

  const nextFooter = custom?.footerScript || '';
  if (nextFooter !== (window.__uniqdropCustomFooterScript || '')) {
    window.__uniqdropCustomFooterScript = nextFooter;
    try {
      injectCustomContainer('uniqdrop-custom-footer-script', nextFooter, document.body);
    } catch {
      // ignore
    }
  }
};

const emitGoogleEcommerceEvent = (eventName: string, params: Record<string, any>): void => {
  if (window.gtag && window.__uniqdropActiveGaId) {
    window.gtag('event', eventName, params);
  }
  // Fire GTM dataLayer independently so enabling both GA4 and GTM never suppresses GTM tags (TRK-05)
  if (window.__uniqdropActiveGtmId) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({ event: eventName, ecommerce: params });
  }
};

// Event Trackers

export const trackPageView = (pageName: string, path: string): void => {
  if (typeof window === 'undefined' || isAdminTrackingRoute()) return;
  try {
    if (window.gtag && window.__uniqdropActiveGaId) {
      window.gtag('event', 'page_view', {
        page_title: pageName,
        page_location: window.location.href,
        page_path: path,
      });
    }
    // Emit virtual_page_view to GTM independently even when GA4 is also enabled (TRK-05)
    if (window.__uniqdropActiveGtmId) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: 'virtual_page_view',
        page_title: pageName,
        page_location: window.location.href,
        page_path: path,
      });
    }
    const shouldEmitMeta = Boolean((window.fbq && window.__uniqdropActivePixelId) || window.__uniqdropActiveCapiEnabled);
    if (shouldEmitMeta) {
      const eventId = generateTrackingEventId('pv');
      if (window.fbq && window.__uniqdropActivePixelId) {
        window.fbq('track', 'PageView', {}, { eventID: eventId });
      }
      sendServerMetaCapiEvent('PageView', eventId);
    }
    if (window.ttq && window.__uniqdropActiveTiktokPixelId) {
      window.ttq.page();
    }
  } catch {
    // ignore
  }
};

export const trackViewContent = (product: Product): void => {
  if (typeof window === 'undefined' || !product || isAdminTrackingRoute()) return;
  try {
    const price = product.salePrice ?? product.regularPrice ?? 0;
    const catalogId = getCatalogContentId(product);
    emitGoogleEcommerceEvent('view_item', {
      currency: 'BDT',
      value: price,
      items: [
        {
          item_id: catalogId,
          item_name: product.name,
          item_category: product.category,
          price,
        },
      ],
    });
    const shouldEmitMeta = Boolean((window.fbq && window.__uniqdropActivePixelId) || window.__uniqdropActiveCapiEnabled);
    if (shouldEmitMeta) {
      const eventId = generateTrackingEventId('vc');
      const fbPayload = {
        content_name: product.name,
        content_category: product.category,
        content_ids: [catalogId],
        contents: [{ id: catalogId, quantity: 1, item_price: price }],
        content_type: 'product',
        value: price,
        currency: 'BDT',
      };
      if (window.fbq && window.__uniqdropActivePixelId) {
        window.fbq('track', 'ViewContent', fbPayload, { eventID: eventId });
      }
      sendServerMetaCapiEvent('ViewContent', eventId, fbPayload);
    }
    if (window.ttq && window.__uniqdropActiveTiktokPixelId) {
      window.ttq.track('ViewContent', {
        content_id: catalogId,
        content_type: 'product',
        content_name: product.name,
        content_category: product.category,
        price,
        value: price,
        currency: 'BDT',
      });
    }
  } catch {
    // ignore
  }
};

export const trackAddToCart = (product: Product, quantity = 1, variant?: ProductVariant | null): void => {
  if (typeof window === 'undefined' || !product || isAdminTrackingRoute()) return;
  try {
    const price = variant?.price ?? product.salePrice ?? product.regularPrice ?? 0;
    const value = price * quantity;
    const catalogId = getCatalogContentId(product);
    const variantAwareId = variant?.sku || catalogId;

    emitGoogleEcommerceEvent('add_to_cart', {
      currency: 'BDT',
      value,
      items: [
        {
          item_id: variantAwareId,
          item_name: product.name,
          item_variant: variant?.title || variant?.name || '',
          item_category: product.category,
          price,
          quantity,
        },
      ],
    });
    const shouldEmitMeta = Boolean((window.fbq && window.__uniqdropActivePixelId) || window.__uniqdropActiveCapiEnabled);
    if (shouldEmitMeta) {
      const eventId = generateTrackingEventId('atc');
      const fbPayload = {
        content_name: product.name,
        content_category: product.category,
        content_ids: [catalogId],
        contents: [{ id: catalogId, quantity, item_price: price }],
        content_type: 'product',
        value,
        currency: 'BDT',
      };
      if (window.fbq && window.__uniqdropActivePixelId) {
        window.fbq('track', 'AddToCart', fbPayload, { eventID: eventId });
      }
      sendServerMetaCapiEvent('AddToCart', eventId, fbPayload);
    }
    if (window.ttq && window.__uniqdropActiveTiktokPixelId) {
      window.ttq.track('AddToCart', {
        content_id: variantAwareId,
        content_type: 'product',
        content_name: product.name,
        quantity,
        price,
        value,
        currency: 'BDT',
      });
    }
  } catch {
    // ignore
  }
};

export const trackInitiateCheckout = (cartItems: CartItem[], totalAmount: number): void => {
  if (typeof window === 'undefined' || !Array.isArray(cartItems) || isAdminTrackingRoute()) return;
  try {
    const items = cartItems.map((ci) => ({
      item_id: ci.selectedVariant?.sku || getCatalogContentId(ci.product),
      item_name: ci.product?.name || 'Item',
      item_category: ci.product?.category,
      price: ci.selectedVariant?.price ?? ci.product?.salePrice ?? ci.product?.regularPrice ?? 0,
      quantity: ci.quantity || 1,
    }));

    emitGoogleEcommerceEvent('begin_checkout', {
      currency: 'BDT',
      value: totalAmount,
      items,
    });
    const shouldEmitMeta = Boolean((window.fbq && window.__uniqdropActivePixelId) || window.__uniqdropActiveCapiEnabled);
    if (shouldEmitMeta) {
      const eventId = generateTrackingEventId('ic');
      const fbPayload = {
        content_ids: cartItems.map((ci) => getCatalogContentId(ci.product)).filter(Boolean),
        contents: cartItems
          .map((ci) => ({
            id: getCatalogContentId(ci.product),
            quantity: ci.quantity || 1,
            item_price: ci.selectedVariant?.price ?? ci.product?.salePrice ?? ci.product?.regularPrice ?? 0,
          }))
          .filter((c) => Boolean(c.id)),
        content_type: 'product',
        value: totalAmount,
        currency: 'BDT',
        num_items: cartItems.reduce((acc, ci) => acc + (ci.quantity || 1), 0),
      };
      if (window.fbq && window.__uniqdropActivePixelId) {
        window.fbq('track', 'InitiateCheckout', fbPayload, { eventID: eventId });
      }
      sendServerMetaCapiEvent('InitiateCheckout', eventId, fbPayload);
    }
    if (window.ttq && window.__uniqdropActiveTiktokPixelId) {
      window.ttq.track('InitiateCheckout', {
        contents: cartItems.map((ci) => ({
          content_id: ci.selectedVariant?.sku || getCatalogContentId(ci.product),
          content_name: ci.product?.name || 'Item',
          content_category: ci.product?.category,
          price: ci.selectedVariant?.price ?? ci.product?.salePrice ?? ci.product?.regularPrice ?? 0,
          quantity: ci.quantity || 1,
        })),
        value: totalAmount,
        currency: 'BDT',
      });
    }
  } catch {
    // ignore
  }
};

const TRACKED_PURCHASES_KEY = 'uniqdrop_tracked_purchases';

const markPurchaseTracked = (orderId: string): boolean => {
  if (!orderId) return false;
  try {
    const raw = sessionStorage.getItem(TRACKED_PURCHASES_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    if (safeList.includes(orderId)) {
      return false; // already tracked in this session
    }
    const next = [...safeList.slice(-49), orderId];
    sessionStorage.setItem(TRACKED_PURCHASES_KEY, JSON.stringify(next));
    return true;
  } catch {
    return true;
  }
};

export const trackPurchase = (order: Order, catalogProducts?: Product[]): void => {
  if (typeof window === 'undefined' || !order || !order.id || isAdminTrackingRoute()) return;
  if (!markPurchaseTracked(order.id)) return;
  try {
    const resolveCatalogId = (productId: string): string => {
      if (Array.isArray(catalogProducts)) {
        const matched = catalogProducts.find((p) => p.id === productId);
        if (matched) return getCatalogContentId(matched);
      }
      return productId;
    };

    const items = (order.items || []).map((item) => ({
      item_id: item.selectedVariant?.sku || resolveCatalogId(item.productId),
      item_name: item.productName || 'Product',
      price: item.price || 0,
      quantity: item.quantity || 1,
    }));

    emitGoogleEcommerceEvent('purchase', {
      transaction_id: order.id,
      value: order.totalAmount,
      currency: 'BDT',
      shipping: order.deliveryFee || 0,
      items,
    });
    if (window.fbq && window.__uniqdropActivePixelId) {
      window.fbq(
        'track',
        'Purchase',
        {
          content_ids: (order.items || []).map((i) => resolveCatalogId(i.productId)).filter(Boolean),
          content_type: 'product',
          value: order.totalAmount,
          currency: 'BDT',
          num_items: (order.items || []).reduce((acc, i) => acc + (i.quantity || 1), 0),
        },
        { eventID: `purchase_${order.id}` }
      );
    }
    if (window.ttq && window.__uniqdropActiveTiktokPixelId) {
      window.ttq.track('CompletePayment', {
        contents: (order.items || []).map((item) => ({
          content_id: item.selectedVariant?.sku || resolveCatalogId(item.productId),
          content_name: item.productName || 'Product',
          price: item.price || 0,
          quantity: item.quantity || 1,
        })),
        value: order.totalAmount,
        currency: 'BDT',
      });
      window.ttq.track('PlaceAnOrder', {
        contents: (order.items || []).map((item) => ({
          content_id: item.selectedVariant?.sku || resolveCatalogId(item.productId),
          content_name: item.productName || 'Product',
          price: item.price || 0,
          quantity: item.quantity || 1,
        })),
        value: order.totalAmount,
        currency: 'BDT',
      });
    }
  } catch {
    // ignore
  }
};
