import type { PaymentSettings } from '../types';
import {
  MAX_ADVANCE_DELIVERY_AMOUNT,
  stripControlChars,
} from './advanceDeliveryValidation';

export const MAX_PAYMENT_INSTRUCTION_LENGTH = 500;
export const MAX_GATEWAY_SURCHARGE_PERCENT = 20;
export const MAX_COD_LIMIT = 5000000;

export interface PaymentValidationError {
  field: string;
  message: string;
}

/**
 * Validates Bangladesh mobile wallet numbers.
 * - bKash / Nagad: strictly 11 digits (01[3-9]XXXXXXXX), optional +880/880 prefix
 * - Rocket: 11 or 12 digits (01[3-9]XXXXXXXX or 01[3-9]XXXXXXXXX with DBBL check digit)
 */
export function normalizePaymentWalletNumber(
  raw: unknown,
  options?: { allowTwelveDigitRocket?: boolean }
): { valid: boolean; normalized: string; digits: string; error?: string } {
  if (raw === undefined || raw === null) {
    return { valid: true, normalized: '', digits: '' };
  }
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return { valid: false, normalized: '', digits: '', error: 'Must be a valid Bangladesh mobile number.' };
  }
  const trimmed = stripControlChars(String(raw)).trim();
  if (!trimmed) {
    return { valid: true, normalized: '', digits: '' };
  }
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).',
    };
  }

  const rawDigits = trimmed.replace(/\D/g, '');
  let localDigits = rawDigits;
  if (rawDigits.startsWith('880') && (rawDigits.length === 13 || (options?.allowTwelveDigitRocket && rawDigits.length === 14))) {
    localDigits = rawDigits.slice(2);
  }

  const pattern = options?.allowTwelveDigitRocket ? /^01[3-9]\d{8,9}$/ : /^01[3-9]\d{8}$/;
  if (!pattern.test(localDigits)) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: options?.allowTwelveDigitRocket
        ? 'Must be a valid 11 or 12-digit Rocket number starting with 013–019.'
        : 'Must be a valid 11-digit mobile number starting with 013–019.',
    };
  }

  const normalized = trimmed.startsWith('+') || rawDigits.startsWith('880') ? `+88${localDigits}` : localDigits;
  return { valid: true, normalized, digits: localDigits };
}

/**
 * Validates customer manual wallet payment proof (bKash / Nagad / Rocket full checkout payment).
 */
export function validateManualWalletProof(input: {
  method: string;
  walletNumber?: unknown;
  trxId?: unknown;
}): {
  valid: boolean;
  error?: string;
  sanitized?: { walletNumber: string; trxId: string };
} {
  const isRocket = String(input.method || '').trim().toLowerCase() === 'rocket';
  const phoneCheck = normalizePaymentWalletNumber(input.walletNumber, {
    allowTwelveDigitRocket: isRocket,
  });
  if (!phoneCheck.valid || !phoneCheck.digits) {
    return {
      valid: false,
      error: isRocket
        ? 'Please provide a valid 11 or 12-digit Rocket mobile number (01XXXXXXXXX).'
        : `Please provide a valid 11-digit ${input.method} mobile number (01XXXXXXXXX).`,
    };
  }

  const rawTrx = typeof input.trxId === 'string' ? stripControlChars(input.trxId).trim().toUpperCase() : '';
  if (!/^[A-Z0-9_-]{4,32}$/.test(rawTrx)) {
    return {
      valid: false,
      error: `Please provide a valid ${input.method} Transaction ID (TrxID, 4–32 alphanumeric characters).`,
    };
  }

  return {
    valid: true,
    sanitized: {
      walletNumber: phoneCheck.digits,
      trxId: rawTrx,
    },
  };
}

export function sanitizePaymentInstruction(raw: unknown, fallback: string): string {
  if (raw === undefined || raw === null) return fallback;
  const cleaned = stripControlChars(String(raw)).trim();
  return cleaned.slice(0, MAX_PAYMENT_INSTRUCTION_LENGTH);
}

/**
 * Validates full merged PaymentSettings (post-secret resolution) for both frontend and backend.
 */
export function validateEffectivePaymentSettings(
  effective: PaymentSettings,
  options?: {
    hasBkashAppSecret?: boolean;
    hasBkashPassword?: boolean;
    hasNagadPrivateKey?: boolean;
    hasSslStorePassword?: boolean;
  }
): { valid: boolean; errors: PaymentValidationError[] } {
  const errors: PaymentValidationError[] = [];

  const anyEnabled =
    Boolean(effective.cod?.enabled) ||
    Boolean(effective.bkash?.enabled) ||
    Boolean(effective.nagad?.enabled) ||
    Boolean(effective.rocket?.enabled) ||
    Boolean(effective.sslcommerz?.enabled);

  if (!anyEnabled) {
    errors.push({
      field: 'general',
      message: 'At least one payment method must remain enabled for storefront checkout.',
    });
  }

  // COD checks
  const codMin = Number(effective.cod?.minOrderAmount ?? 0);
  const codMax = Number(effective.cod?.maxOrderAmount ?? 0);
  if (!Number.isFinite(codMin) || codMin < 0 || codMin > MAX_COD_LIMIT) {
    errors.push({
      field: 'cod.minOrderAmount',
      message: `COD Minimum Order Amount must be between ৳0 and ৳${MAX_COD_LIMIT.toLocaleString()}.`,
    });
  }
  if (!Number.isFinite(codMax) || codMax < 0 || codMax > MAX_COD_LIMIT) {
    errors.push({
      field: 'cod.maxOrderAmount',
      message: `COD Maximum Limit must be between ৳0 (unlimited) and ৳${MAX_COD_LIMIT.toLocaleString()}.`,
    });
  }
  if (codMax > 0 && codMin > codMax) {
    errors.push({
      field: 'cod.minOrderAmount',
      message: 'COD Minimum Order Amount cannot exceed Maximum COD Limit.',
    });
  }
  if (effective.cod?.enabled && (!Array.isArray(effective.cod.allowedZones) || effective.cod.allowedZones.length === 0)) {
    errors.push({
      field: 'cod.allowedZones',
      message: 'Cash on Delivery is enabled: select at least one allowed delivery zone.',
    });
  }
  const advAmt = Number(effective.cod?.advanceFeeAmount ?? 0);
  if (!Number.isFinite(advAmt) || advAmt < 0 || advAmt > MAX_ADVANCE_DELIVERY_AMOUNT) {
    errors.push({
      field: 'cod.advanceFeeAmount',
      message: `Advance Delivery Charge must be between ৳0 and ৳${MAX_ADVANCE_DELIVERY_AMOUNT.toLocaleString()}.`,
    });
  }
  if (effective.cod?.requireAdvanceFee) {
    if (!Number.isFinite(advAmt) || advAmt < 1) {
      errors.push({
        field: 'cod.advanceFeeAmount',
        message: 'Advance Delivery Charge must be at least ৳1 when required for COD.',
      });
    }
    const hasAnyWallet = Boolean(
      (effective.bkash?.merchantNumber || '').trim() ||
        (effective.nagad?.merchantNumber || '').trim() ||
        (effective.rocket?.merchantNumber || '').trim()
    );
    if (!hasAnyWallet) {
      errors.push({
        field: 'cod.requireAdvanceFee',
        message: 'Configure at least one valid wallet number (bKash, Nagad, or Rocket) before requiring COD advance delivery charge.',
      });
    }
  }

  // Wallet number format checks when non-empty (or required when manual mode enabled)
  const bkPhone = normalizePaymentWalletNumber(effective.bkash?.merchantNumber);
  if (!bkPhone.valid) {
    errors.push({ field: 'bkash.merchantNumber', message: `bKash wallet number: ${bkPhone.error}` });
  }
  if (effective.bkash?.enabled) {
    if (effective.bkash.mode === 'manual') {
      if (!bkPhone.valid || !bkPhone.digits) {
        errors.push({
          field: 'bkash.merchantNumber',
          message: 'bKash is enabled (Send Money mode): enter a valid 11-digit mobile number (01XXXXXXXXX).',
        });
      }
    } else if (effective.bkash.mode === 'api') {
      const hasSecret = options?.hasBkashAppSecret !== undefined ? options.hasBkashAppSecret : Boolean(effective.bkash.appSecret?.trim());
      const hasPass = options?.hasBkashPassword !== undefined ? options.hasBkashPassword : Boolean(effective.bkash.password?.trim());
      if (!effective.bkash.appKey?.trim() || !hasSecret || !effective.bkash.username?.trim() || !hasPass) {
        errors.push({
          field: 'bkash.appKey',
          message: 'bKash API mode is enabled: App Key, App Secret, Username, and Password are required.',
        });
      }
    }
  }

  const ngPhone = normalizePaymentWalletNumber(effective.nagad?.merchantNumber);
  if (!ngPhone.valid) {
    errors.push({ field: 'nagad.merchantNumber', message: `Nagad wallet number: ${ngPhone.error}` });
  }
  if (effective.nagad?.enabled) {
    if (effective.nagad.mode === 'manual') {
      if (!ngPhone.valid || !ngPhone.digits) {
        errors.push({
          field: 'nagad.merchantNumber',
          message: 'Nagad is enabled (Send Money mode): enter a valid 11-digit mobile number (01XXXXXXXXX).',
        });
      }
    } else if (effective.nagad.mode === 'api') {
      const hasPriv = options?.hasNagadPrivateKey !== undefined ? options.hasNagadPrivateKey : Boolean(effective.nagad.privateKey?.trim());
      if (!effective.nagad.merchantId?.trim() || !effective.nagad.publicKey?.trim() || !hasPriv) {
        errors.push({
          field: 'nagad.merchantId',
          message: 'Nagad API mode is enabled: Merchant ID, PG Public Key, and Merchant Private Key are required.',
        });
      }
    }
  }

  const rkPhone = normalizePaymentWalletNumber(effective.rocket?.merchantNumber, {
    allowTwelveDigitRocket: true,
  });
  if (!rkPhone.valid) {
    errors.push({ field: 'rocket.merchantNumber', message: `Rocket wallet number: ${rkPhone.error}` });
  }
  if (effective.rocket?.enabled && (!rkPhone.valid || !rkPhone.digits)) {
    errors.push({
      field: 'rocket.merchantNumber',
      message: 'Rocket is enabled: enter a valid 11 or 12-digit Rocket mobile number (01XXXXXXXXX).',
    });
  }

  if (effective.sslcommerz?.enabled) {
    const hasSslPass = options?.hasSslStorePassword !== undefined
      ? options.hasSslStorePassword
      : Boolean(effective.sslcommerz.storePassword?.trim());
    if (!effective.sslcommerz.storeId?.trim() || !hasSslPass) {
      errors.push({
        field: 'sslcommerz.storeId',
        message: 'SSLCommerz is enabled: Store ID and Store Password are required.',
      });
    }
  }

  // Surcharge bounds
  const surcharges: Array<[string, unknown]> = [
    ['bkash.extraFeePercent', effective.bkash?.extraFeePercent],
    ['nagad.extraFeePercent', effective.nagad?.extraFeePercent],
    ['rocket.extraFeePercent', effective.rocket?.extraFeePercent],
    ['sslcommerz.extraFeePercent', effective.sslcommerz?.extraFeePercent],
  ];
  for (const [field, val] of surcharges) {
    const n = Number(val ?? 0);
    if (!Number.isFinite(n) || n < 0 || n > MAX_GATEWAY_SURCHARGE_PERCENT) {
      errors.push({
        field,
        message: `Extra Gateway Surcharge must be between 0% and ${MAX_GATEWAY_SURCHARGE_PERCENT}%.`,
      });
    }
  }

  return { valid: errors.length === 0, errors };
}
