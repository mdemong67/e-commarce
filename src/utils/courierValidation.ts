import type { CourierConsignment, CourierSettings } from '../types';
import { stripControlChars } from './advanceDeliveryValidation';
import { normalizePaymentWalletNumber } from './paymentValidation';

export type CourierProviderKey = 'steadfast' | 'pathao' | 'carrybee' | 'redx';
export type CourierDisplayName = 'Steadfast' | 'Pathao' | 'CarryBee' | 'RedX';

export const ALLOWED_COURIER_NAMES: readonly CourierDisplayName[] = [
  'Steadfast',
  'Pathao',
  'CarryBee',
  'RedX',
];

export const COURIER_DEFAULT_URLS: Record<
  CourierProviderKey,
  { production: string; sandbox: string }
> = {
  steadfast: {
    production: 'https://portal.packzy.com/api/v1',
    sandbox: 'https://portal.packzy.com/api/v1',
  },
  pathao: {
    production: 'https://api-hermes.pathao.com',
    sandbox: 'https://hermes-client-aladdin.pathao.com',
  },
  carrybee: {
    production: 'https://api.carrybee.com',
    sandbox: 'https://stage-sandbox.carrybee.com',
  },
  redx: {
    production: 'https://openapi.redx.com.bd/v1.0.0-beta',
    sandbox: 'https://sandbox.redx.com.bd/v1.0.0-beta',
  },
};

export const COURIER_ALLOWED_HOSTS: Record<CourierProviderKey, readonly string[]> = {
  steadfast: ['portal.packzy.com', 'portal.steadfast.com.bd'],
  pathao: [
    'api-hermes.pathao.com',
    'hermes-client-aladdin.pathao.com',
    'courier-api-sandbox.pathao.com',
  ],
  carrybee: ['api.carrybee.com', 'stage-sandbox.carrybee.com'],
  redx: ['openapi.redx.com.bd', 'sandbox.redx.com.bd'],
};

const COURIER_SANDBOX_HOSTS: Record<CourierProviderKey, readonly string[]> = {
  steadfast: [],
  pathao: ['hermes-client-aladdin.pathao.com', 'courier-api-sandbox.pathao.com'],
  carrybee: ['stage-sandbox.carrybee.com'],
  redx: ['sandbox.redx.com.bd'],
};

export interface CourierValidationError {
  field: string;
  message: string;
}

export function normalizeCourierProviderKey(raw?: string): CourierProviderKey | null {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('steadfast')) return 'steadfast';
  if (s === 'pathao' || s.includes('pathao')) return 'pathao';
  if (s === 'carrybee' || s.includes('carrybee')) return 'carrybee';
  if (s === 'redx' || s.includes('redx')) return 'redx';
  return null;
}

export function sanitizeCourierText(raw: unknown, maxLen: number, fallback = ''): string {
  if (raw === undefined || raw === null) return fallback;
  return stripControlChars(String(raw)).trim().slice(0, maxLen);
}

/**
 * Validates that a custom courier Base URL uses HTTPS, has no embedded credentials,
 * and targets an official allowlisted hostname for that courier provider.
 * Prevents SSRF and decrypted credential exfiltration (COU-03).
 */
export function validateCourierBaseUrl(
  provider: CourierProviderKey,
  rawUrl?: string
): { valid: boolean; normalized: string; error?: string } {
  const cleaned = stripControlChars(String(rawUrl || '')).trim();
  if (!cleaned) {
    return { valid: true, normalized: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return {
      valid: false,
      normalized: '',
      error: `${provider.toUpperCase()} Base URL must be a valid https:// URL.`,
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalized: '',
      error: `${provider.toUpperCase()} Base URL must use https:// (plaintext http:// is prohibited for API credentials).`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalized: '',
      error: `${provider.toUpperCase()} Base URL must not contain embedded credentials.`,
    };
  }

  const host = parsed.hostname.toLowerCase();
  const allowedHosts = COURIER_ALLOWED_HOSTS[provider];
  if (!allowedHosts.includes(host)) {
    return {
      valid: false,
      normalized: '',
      error: `${provider.toUpperCase()} Base URL host "${host}" is not allowed. Allowed hosts: ${allowedHosts.join(', ')}.`,
    };
  }

  let normalized = cleaned.replace(/\/+$/, '');

  // Auto-normalize legacy RedX root URL (missing /v1.0.0-beta) to prevent 404 failures (COU-08)
  if (provider === 'redx' && (parsed.pathname === '' || parsed.pathname === '/')) {
    normalized = `${parsed.origin}/v1.0.0-beta`;
  }

  return { valid: true, normalized };
}

/**
 * Resolves the authoritative API Base URL for a courier provider.
 * Ensures isSandbox=true is NEVER silently overridden by a stored production baseUrl (COU-08).
 */
export function resolveCourierBaseUrl(
  provider: CourierProviderKey,
  config?: { baseUrl?: string; isSandbox?: boolean }
): string {
  const isSandbox = Boolean(config?.isSandbox);
  const defaults = COURIER_DEFAULT_URLS[provider];
  const rawBase = stripControlChars(String(config?.baseUrl || '')).trim().replace(/\/+$/, '');

  if (provider === 'steadfast') {
    if (rawBase) {
      const check = validateCourierBaseUrl('steadfast', rawBase);
      if (check.valid && check.normalized) return check.normalized;
    }
    return defaults.production;
  }

  if (isSandbox) {
    if (rawBase) {
      const check = validateCourierBaseUrl(provider, rawBase);
      if (check.valid && check.normalized) {
        try {
          const host = new URL(check.normalized).hostname.toLowerCase();
          if (COURIER_SANDBOX_HOSTS[provider].includes(host)) {
            return check.normalized;
          }
        } catch {
          // fall through to official sandbox default
        }
      }
    }
    return defaults.sandbox;
  }

  if (rawBase) {
    const check = validateCourierBaseUrl(provider, rawBase);
    if (check.valid && check.normalized) {
      try {
        const host = new URL(check.normalized).hostname.toLowerCase();
        // If user switched sandbox OFF, do not stay stuck on a sandbox host
        if (!COURIER_SANDBOX_HOSTS[provider].includes(host)) {
          return check.normalized;
        }
      } catch {
        // fall through to official production default
      }
    }
  }

  return defaults.production;
}

/**
 * Safely maps external courier status strings into canonical consignment statuses.
 * Prevents false "Delivered" (and premature COD "Paid") on "undelivered", "not_delivered",
 * "delivered_approval_pending", or "partial_delivered" statuses (COU-07).
 */
export function mapCourierStatusText(
  rawStatus?: string
): 'In Transit' | 'Delivered' | 'Returned' | 'Cancelled' {
  const s = stripControlChars(String(rawStatus || ''))
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (!s) return 'In Transit';

  if (s.includes('return')) {
    return 'Returned';
  }
  if (s.includes('cancel')) {
    return 'Cancelled';
  }

  // Explicitly keep failed, undelivered, pending-approval, and partial deliveries out of full "Delivered"
  if (
    s.includes('undeliver') ||
    s.includes('not_deliver') ||
    s.includes('un_deliver') ||
    s.includes('fail') ||
    s.includes('pending') ||
    s.includes('partial') ||
    s.includes('hold') ||
    s.includes('review') ||
    s.includes('transit')
  ) {
    return 'In Transit';
  }

  if (
    s === 'delivered' ||
    s === 'order_delivered' ||
    s === 'parcel_delivered' ||
    s === 'delivery_completed' ||
    s === 'completed'
  ) {
    return 'Delivered';
  }

  return 'In Transit';
}

/**
 * Validates whether a consignment is eligible for COD settlement (COU-10).
 */
export function canSettleConsignmentCod(
  consignment?: Partial<CourierConsignment> | null
): { ok: boolean; error?: string } {
  if (!consignment) {
    return { ok: false, error: 'Consignment not found.' };
  }
  if (consignment.settlementStatus === 'Settled') {
    return { ok: false, error: 'Consignment COD is already settled.' };
  }
  if (consignment.courierStatus !== 'Delivered') {
    return {
      ok: false,
      error: `Only Delivered consignments can be settled for COD (current status: ${consignment.courierStatus || 'Unknown'}).`,
    };
  }
  const cod = Number(consignment.codAmount || 0);
  if (!Number.isFinite(cod) || cod <= 0) {
    return { ok: false, error: 'No positive COD amount to settle for this consignment.' };
  }
  return { ok: true };
}

/**
 * Validates complete effective CourierSettings for both frontend and backend (COU-03, COU-13).
 */
export function validateEffectiveCourierSettings(
  effective: CourierSettings,
  presence: {
    hasSteadfastApiKey: boolean;
    hasSteadfastSecretKey: boolean;
    hasPathaoClientId: boolean;
    hasPathaoClientSecret: boolean;
    hasPathaoPassword: boolean;
    hasCarryBeeClientId: boolean;
    hasCarryBeeClientSecret: boolean;
    hasCarryBeeClientContext: boolean;
    hasRedxApiToken: boolean;
  }
): { valid: boolean; errors: CourierValidationError[] } {
  const errors: CourierValidationError[] = [];

  // Pickup address phone validation (optional, but must be valid BD phone if provided)
  const senderPhone = String(effective.pickupAddress?.senderPhone || '').trim();
  if (senderPhone) {
    const phoneCheck = normalizePaymentWalletNumber(senderPhone);
    if (!phoneCheck.valid) {
      errors.push({
        field: 'pickupAddress.senderPhone',
        message: 'Pickup Sender Phone must be a valid Bangladesh mobile number (e.g. 017XXXXXXXX).',
      });
    }
  }

  // Base URL allowlist checks (HTTPS-only official hosts)
  const sfUrl = validateCourierBaseUrl('steadfast', effective.steadfast?.baseUrl);
  if (!sfUrl.valid) {
    errors.push({ field: 'steadfast.baseUrl', message: sfUrl.error || 'Invalid Steadfast Base URL.' });
  }
  const ptUrl = validateCourierBaseUrl('pathao', effective.pathao?.baseUrl);
  if (!ptUrl.valid) {
    errors.push({ field: 'pathao.baseUrl', message: ptUrl.error || 'Invalid Pathao Base URL.' });
  }
  const cbUrl = validateCourierBaseUrl('carrybee', effective.carrybee?.baseUrl);
  if (!cbUrl.valid) {
    errors.push({ field: 'carrybee.baseUrl', message: cbUrl.error || 'Invalid CarryBee Base URL.' });
  }
  const rxUrl = validateCourierBaseUrl('redx', effective.redx?.baseUrl);
  if (!rxUrl.valid) {
    errors.push({ field: 'redx.baseUrl', message: rxUrl.error || 'Invalid RedX Base URL.' });
  }

  // Numeric Store ID validation
  const pathaoStoreId = String(effective.pathao?.storeId || '').trim();
  if (pathaoStoreId && !/^[1-9]\d{0,11}$/.test(pathaoStoreId)) {
    errors.push({
      field: 'pathao.storeId',
      message: 'Pathao Store ID must be a valid positive integer.',
    });
  }
  const redxPickupStoreId = String(effective.redx?.pickupStoreId || '').trim();
  if (redxPickupStoreId && !/^[1-9]\d{0,11}$/.test(redxPickupStoreId)) {
    errors.push({
      field: 'redx.pickupStoreId',
      message: 'RedX Pickup Store ID must be a valid positive integer.',
    });
  }

  // Enabled provider completeness checks
  if (effective.steadfast?.enabled) {
    if (!presence.hasSteadfastApiKey || !presence.hasSteadfastSecretKey) {
      errors.push({
        field: 'steadfast',
        message: 'Steadfast is enabled: API Key and Secret Key are required.',
      });
    }
  }

  if (effective.pathao?.enabled) {
    const username = String(effective.pathao?.username || '').trim();
    if (
      !presence.hasPathaoClientId ||
      !presence.hasPathaoClientSecret ||
      !username ||
      !presence.hasPathaoPassword ||
      !pathaoStoreId
    ) {
      errors.push({
        field: 'pathao',
        message:
          'Pathao is enabled: Client ID, Client Secret, API Username, API Password, and numeric Store ID are all required.',
      });
    }
  }

  if (effective.carrybee?.enabled) {
    if (
      !presence.hasCarryBeeClientId ||
      !presence.hasCarryBeeClientSecret ||
      !presence.hasCarryBeeClientContext
    ) {
      errors.push({
        field: 'carrybee',
        message:
          'CarryBee is enabled: Client ID, Client Secret, and Client Context are required.',
      });
    }
  }

  if (effective.redx?.enabled) {
    if (!presence.hasRedxApiToken) {
      errors.push({
        field: 'redx',
        message: 'RedX is enabled: API Access Token is required.',
      });
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Formats a Bangladesh phone number safely for wa.me links (always 8801XXXXXXXXX).
 */
export function formatBdPhoneForWhatsApp(rawPhone?: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length === 13) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  return digits;
}
