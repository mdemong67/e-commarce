import type { TrackingSettings } from '../types';

export const META_PIXEL_ID_REGEX = /^\d{5,25}$/;
export const GA_MEASUREMENT_ID_REGEX = /^(G-[A-Z0-9]{4,20}|UA-\d{4,12}-\d{1,4}|AW-\d{6,15})$/;
export const GTM_CONTAINER_ID_REGEX = /^GTM-[A-Z0-9]{4,15}$/;
export const TIKTOK_PIXEL_ID_REGEX = /^[A-Za-z0-9_-]{6,40}$/;
export const TEST_EVENT_CODE_REGEX = /^[A-Z0-9_-]{2,40}$/;
export const MAX_CUSTOM_SCRIPT_LENGTH = 16384; // 16 KB per custom script slot
export const MAX_TEST_EVENT_DATA_BYTES = 4096;

export const ALLOWED_CAPI_TEST_EVENTS = new Set<string>([
  'PageView',
  'ViewContent',
  'AddToCart',
  'InitiateCheckout',
  'Purchase',
  'Lead',
  'CompleteRegistration',
  'Search',
]);

// Purchase is strictly excluded from public storefront relay — it is dispatched server-authoritatively
// only upon real order creation / verified payment gateway confirmation.
export const ALLOWED_PUBLIC_CAPI_EVENTS = new Set<string>([
  'PageView',
  'ViewContent',
  'AddToCart',
  'InitiateCheckout',
]);

export const PUBLIC_CAPI_EVENT_ID_REGEX = /^[A-Za-z0-9_-]{8,96}$/;

export function stripNullBytes(value: string): string {
  return value.replace(/\0/g, '');
}

export function validateCustomScriptSlot(
  raw: unknown,
  label: 'Header Script' | 'Footer Script'
): { valid: boolean; sanitized: string; error?: string } {
  if (raw === undefined || raw === null) {
    return { valid: true, sanitized: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, sanitized: '', error: `${label} must be a string.` };
  }
  const cleaned = stripNullBytes(raw);
  if (cleaned.length > MAX_CUSTOM_SCRIPT_LENGTH) {
    return {
      valid: false,
      sanitized: '',
      error: `${label} exceeds the maximum allowed size (${MAX_CUSTOM_SCRIPT_LENGTH.toLocaleString()} characters / 16 KB).`,
    };
  }
  return { valid: true, sanitized: cleaned };
}

export function validateMetaCapiFields(params: {
  enabled: boolean;
  pixelId?: string;
  fallbackMetaPixelId?: string;
  accessToken?: string;
  testEventCode?: string;
  hasExistingSavedToken?: boolean;
  clearAccessToken?: boolean;
}): { valid: boolean; error?: string } {
  const capiId = String(params.pixelId || '').trim();
  const fallbackId = String(params.fallbackMetaPixelId || '').trim();
  const testCode = String(params.testEventCode || '').trim().toUpperCase();
  const token = String(params.accessToken || '').trim();

  if (fallbackId && !META_PIXEL_ID_REGEX.test(fallbackId)) {
    return {
      valid: false,
      error: 'Meta Pixel ID must be numeric (5-25 digits, e.g. 123456789012345).',
    };
  }
  if (capiId && !META_PIXEL_ID_REGEX.test(capiId)) {
    return {
      valid: false,
      error: 'Meta CAPI Dataset / Pixel ID must be numeric (5-25 digits).',
    };
  }
  if (testCode && !TEST_EVENT_CODE_REGEX.test(testCode)) {
    return {
      valid: false,
      error: 'Meta CAPI Test Event Code must be 2-40 characters (letters, digits, _ or -).',
    };
  }
  if (token && token.startsWith('enc:')) {
    return {
      valid: false,
      error: 'Invalid Meta System User Access Token format. Please paste a raw Meta token.',
    };
  }
  if (params.enabled) {
    if (!capiId && !fallbackId) {
      return {
        valid: false,
        error: 'Please enter a Meta Dataset / Pixel ID (or Meta Pixel ID) before enabling CAPI.',
      };
    }
    const willHaveToken =
      Boolean(token && !token.startsWith('****') && !token.startsWith('••••')) ||
      (Boolean(params.hasExistingSavedToken) && !params.clearAccessToken);
    if (!willHaveToken) {
      return {
        valid: false,
        error: 'Please enter a Meta System User Access Token before enabling CAPI.',
      };
    }
  }
  return { valid: true };
}

export function validateClientTrackingSettings(
  localSettings: TrackingSettings,
  options: { hasSavedCapiToken: boolean; clearCapiToken: boolean }
): string | null {
  const metaId = (localSettings.metaPixel?.pixelId || '').trim();
  if (metaId && !META_PIXEL_ID_REGEX.test(metaId)) {
    return 'Meta Pixel ID must be numeric (5-25 digits, e.g. 123456789012345).';
  }
  if (localSettings.metaPixel?.enabled && !metaId) {
    return 'Please enter a valid Meta Pixel ID before enabling Meta Pixel.';
  }

  const capiCheck = validateMetaCapiFields({
    enabled: Boolean(localSettings.metaCapi?.enabled),
    pixelId: localSettings.metaCapi?.pixelId,
    fallbackMetaPixelId: metaId,
    accessToken: localSettings.metaCapi?.accessToken,
    testEventCode: localSettings.metaCapi?.testEventCode,
    hasExistingSavedToken: options.hasSavedCapiToken,
    clearAccessToken: options.clearCapiToken,
  });
  if (!capiCheck.valid) {
    return capiCheck.error || 'Invalid Meta CAPI settings.';
  }

  const gaId = (localSettings.googleAnalytics?.measurementId || '').trim().toUpperCase();
  if (gaId && !GA_MEASUREMENT_ID_REGEX.test(gaId)) {
    return 'Invalid GA4 Measurement ID format (expected e.g. G-ABC123XYZ).';
  }
  if (localSettings.googleAnalytics?.enabled && !gaId) {
    return 'Please enter a GA4 Measurement ID before enabling Google Analytics 4.';
  }

  const gtmId = (localSettings.googleTagManager?.containerId || '').trim().toUpperCase();
  if (gtmId && !GTM_CONTAINER_ID_REGEX.test(gtmId)) {
    return 'Invalid GTM Container ID format (expected e.g. GTM-XXXXXXX).';
  }
  if (localSettings.googleTagManager?.enabled && !gtmId) {
    return 'Please enter a GTM Container ID before enabling Google Tag Manager.';
  }

  const ttId = (localSettings.tiktokPixel?.pixelId || '').trim();
  if (ttId && !TIKTOK_PIXEL_ID_REGEX.test(ttId)) {
    return 'Invalid TikTok Pixel ID format (expected alphanumeric ID, e.g. C123456789012345).';
  }
  if (localSettings.tiktokPixel?.enabled && !ttId) {
    return 'Please enter a TikTok Pixel ID before enabling TikTok Pixel.';
  }

  const headerCheck = validateCustomScriptSlot(localSettings.customScripts?.headerScript, 'Header Script');
  if (!headerCheck.valid) return headerCheck.error || 'Invalid Header Script.';

  const footerCheck = validateCustomScriptSlot(localSettings.customScripts?.footerScript, 'Footer Script');
  if (!footerCheck.valid) return footerCheck.error || 'Invalid Footer Script.';

  return null;
}

export function validateTrackingTestEventInput(
  rawEventName: unknown,
  rawEventData: unknown
): { valid: boolean; eventName?: string; eventData?: Record<string, any>; error?: string } {
  const eventName = String(rawEventName || 'PageView').trim();
  if (!ALLOWED_CAPI_TEST_EVENTS.has(eventName)) {
    return {
      valid: false,
      error: `Unsupported test event name "${eventName}". Allowed: ${Array.from(ALLOWED_CAPI_TEST_EVENTS).join(', ')}.`,
    };
  }

  if (rawEventData === undefined || rawEventData === null) {
    return { valid: true, eventName, eventData: {} };
  }
  if (typeof rawEventData !== 'object' || Array.isArray(rawEventData)) {
    return { valid: false, error: 'eventData must be a plain JSON object.' };
  }

  let serialized = '';
  try {
    serialized = JSON.stringify(rawEventData);
  } catch {
    return { valid: false, error: 'eventData must be JSON-serializable.' };
  }
  if (serialized.length > MAX_TEST_EVENT_DATA_BYTES) {
    return {
      valid: false,
      error: `eventData exceeds maximum allowed size (${MAX_TEST_EVENT_DATA_BYTES} bytes).`,
    };
  }

  return { valid: true, eventName, eventData: rawEventData as Record<string, any> };
}

export function sanitizeMetaBrowserId(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val || val.length > 180) return '';
  // Meta _fbp / _fbc cookies are dot-delimited alphanumeric/underscore/hyphen strings (e.g. fb.1.123456789.987654321)
  if (!/^[A-Za-z0-9._-]{6,180}$/.test(val)) return '';
  return val;
}

export function sanitizeEventSourceUrl(raw: unknown, baseAppUrl: string): string {
  const fallback = `${baseAppUrl.replace(/\/$/, '')}/checkout`;
  const val = String(raw || '').trim();
  if (!val || val.length > 500) return fallback;
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    const allowedHosts = new Set<string>(['uniqdrop.shop', 'www.uniqdrop.shop', 'localhost', '127.0.0.1']);
    try {
      allowedHosts.add(new URL(baseAppUrl).hostname.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
      return fallback;
    }
    // Strip hash/credentials; keep clean origin + path + search
    return `${parsed.origin}${parsed.pathname}${parsed.search}`.slice(0, 500);
  } catch {
    return fallback;
  }
}

export function stripInvalidXmlChars(input: string): string {
  // Remove XML 1.0 illegal control characters (preserve TAB \x09, LF \x0A, CR \x0D)
  return input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '');
}

export interface SanitizedPublicCapiEvent {
  eventName: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout';
  eventId: string;
  eventSourceUrl: string;
  fbp: string;
  fbc: string;
  customData: Record<string, any>;
}

export function validatePublicCapiEventPayload(
  rawBody: unknown,
  baseAppUrl: string
): { valid: boolean; data?: SanitizedPublicCapiEvent; error?: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, error: 'Invalid tracking event payload.' };
  }
  const body = rawBody as Record<string, any>;
  const eventName = String(body.eventName || '').trim();
  if (!ALLOWED_PUBLIC_CAPI_EVENTS.has(eventName)) {
    return {
      valid: false,
      error: `Event "${eventName}" is not allowed on public tracking relay.`,
    };
  }

  const eventId = String(body.eventId || '').trim();
  if (!PUBLIC_CAPI_EVENT_ID_REGEX.test(eventId)) {
    return { valid: false, error: 'Invalid or missing eventId.' };
  }

  const eventSourceUrl = sanitizeEventSourceUrl(body.eventSourceUrl, baseAppUrl);
  const fbp = sanitizeMetaBrowserId(body.fbp);
  const fbc = sanitizeMetaBrowserId(body.fbc);

  const customData: Record<string, any> = {};
  if (eventName !== 'PageView' && body.customData && typeof body.customData === 'object' && !Array.isArray(body.customData)) {
    const cd = body.customData as Record<string, any>;
    customData.currency = 'BDT';
    if (cd.value !== undefined) {
      const val = Number(cd.value);
      if (Number.isFinite(val) && val >= 0 && val <= 10_000_000) {
        customData.value = Math.round(val * 100) / 100;
      }
    }
    if (typeof cd.content_name === 'string' && cd.content_name.trim()) {
      customData.content_name = stripNullBytes(cd.content_name.trim()).slice(0, 200);
    }
    if (typeof cd.content_category === 'string' && cd.content_category.trim()) {
      customData.content_category = stripNullBytes(cd.content_category.trim()).slice(0, 120);
    }
    if (cd.content_type === 'product' || cd.content_type === 'product_group') {
      customData.content_type = cd.content_type;
    } else if (Array.isArray(cd.content_ids) && cd.content_ids.length > 0) {
      customData.content_type = 'product';
    }
    if (Array.isArray(cd.content_ids)) {
      const cleanIds = cd.content_ids
        .slice(0, 50)
        .map((id) => stripNullBytes(String(id || '').trim()).slice(0, 80))
        .filter(Boolean);
      if (cleanIds.length > 0) {
        customData.content_ids = cleanIds;
      }
    }
    if (Array.isArray(cd.contents)) {
      const cleanContents = cd.contents
        .slice(0, 50)
        .filter((item) => item && typeof item === 'object')
        .map((item) => {
          const id = stripNullBytes(String(item.id || '').trim()).slice(0, 80);
          const qty = Math.max(1, Math.min(1000, Math.round(Number(item.quantity) || 1)));
          const price = Number(item.item_price);
          return {
            id,
            quantity: qty,
            ...(Number.isFinite(price) && price >= 0 && price <= 10_000_000
              ? { item_price: Math.round(price * 100) / 100 }
              : {}),
          };
        })
        .filter((item) => Boolean(item.id));
      if (cleanContents.length > 0) {
        customData.contents = cleanContents;
      }
    }
    if (cd.num_items !== undefined) {
      const num = Math.round(Number(cd.num_items));
      if (Number.isFinite(num) && num >= 0 && num <= 1000) {
        customData.num_items = num;
      }
    }
  }

  return {
    valid: true,
    data: {
      eventName: eventName as SanitizedPublicCapiEvent['eventName'],
      eventId,
      eventSourceUrl,
      fbp,
      fbc,
      customData,
    },
  };
}
