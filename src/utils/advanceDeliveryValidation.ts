import type { AdvancePaymentInfo, Order, StoreSettings } from '../types';

export const DEFAULT_ADVANCE_DELIVERY_AMOUNT = 120;
export const MAX_ADVANCE_DELIVERY_AMOUNT = 50000;
export const MAX_ADVANCE_INSTRUCTION_LENGTH = 500;
export const DEFAULT_ADVANCE_DELIVERY_INSTRUCTION =
  'অর্ডার কনফার্ম করার জন্য বিকাশ/নগদে ডেলিভারি চার্জ অগ্রিম পরিশোধ করা বাধ্যতামূলক।';

export const ALLOWED_ADVANCE_METHODS = ['bKash', 'Nagad', 'Rocket'] as const;
export type AdvancePaymentMethod = (typeof ALLOWED_ADVANCE_METHODS)[number];

export interface AdvanceValidationError {
  field: string;
  message: string;
}

export interface AdvanceSettingsValidationResult {
  valid: boolean;
  errors: AdvanceValidationError[];
  sanitized: Partial<StoreSettings>;
  touched: boolean;
}

const ADVANCE_INPUT_KEYS = [
  'enableAdvanceDeliveryGlobally',
  'enableAdvanceDeliveryPayment',
  'advanceDeliveryAmount',
  'advanceDeliveryInstruction',
  'advancePaymentBkashNumber',
  'advancePaymentNagadNumber',
  'advancePaymentRocketNumber',
  'bkashNumber',
  'nagadNumber',
  'rocketNumber',
] as const;

export function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

/**
 * Validates and normalizes a Bangladesh mobile wallet number.
 * Empty strings are allowed (use separate requirement checks when enabled).
 * Accepts 01XXXXXXXXX, 8801XXXXXXXXX, or +8801XXXXXXXXX (with optional spaces/dashes).
 */
export function normalizeBdWalletNumber(raw: unknown): {
  valid: boolean;
  normalized: string;
  digits11: string;
  error?: string;
} {
  if (raw === undefined || raw === null) {
    return { valid: true, normalized: '', digits11: '' };
  }
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return { valid: false, normalized: '', digits11: '', error: 'Must be a valid Bangladesh mobile number.' };
  }
  const trimmed = stripControlChars(String(raw)).trim();
  if (!trimmed) {
    return { valid: true, normalized: '', digits11: '' };
  }

  // Only allow digits, optional leading +, spaces, hyphens, parentheses
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      digits11: '',
      error: 'Enter a valid BD mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX).',
    };
  }

  const digits = trimmed.replace(/\D/g, '');
  let digits11 = '';
  if (digits.length === 11 && /^01[3-9]\d{8}$/.test(digits)) {
    digits11 = digits;
  } else if (digits.length === 13 && /^8801[3-9]\d{8}$/.test(digits)) {
    digits11 = digits.slice(2);
  } else {
    return {
      valid: false,
      normalized: '',
      digits11: '',
      error: 'Must be a valid 11-digit BD mobile number starting with 013–019.',
    };
  }

  const normalized = trimmed.startsWith('+') || digits.startsWith('880') ? `+88${digits11}` : digits11;
  return { valid: true, normalized, digits11 };
}

export function normalizeAdvanceMethod(raw: unknown): AdvancePaymentMethod | null {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'bkash') return 'bKash';
  if (s === 'nagad') return 'Nagad';
  if (s === 'rocket') return 'Rocket';
  return null;
}

export function validateAdvancePaymentProof(proof: {
  method?: unknown;
  senderNumber?: unknown;
  trxId?: unknown;
}): {
  valid: boolean;
  error?: string;
  sanitized?: {
    method: AdvancePaymentMethod;
    senderNumber: string;
    trxId: string;
  };
} {
  const method = normalizeAdvanceMethod(proof?.method);
  if (!method) {
    return {
      valid: false,
      error: 'Select a valid advance payment method (bKash, Nagad, or Rocket).',
    };
  }

  const phoneCheck = normalizeBdWalletNumber(proof?.senderNumber);
  if (!phoneCheck.valid || !phoneCheck.digits11) {
    return {
      valid: false,
      error: 'Valid 11-digit advance payment sender number (01XXXXXXXXX) is required.',
    };
  }

  const rawTrx = typeof proof?.trxId === 'string' ? stripControlChars(proof.trxId).trim().toUpperCase() : '';
  if (!/^[A-Z0-9_-]{4,32}$/.test(rawTrx)) {
    return {
      valid: false,
      error: 'Valid Transaction ID (TrxID, 4–32 alphanumeric characters) is required.',
    };
  }

  return {
    valid: true,
    sanitized: {
      method,
      senderNumber: phoneCheck.digits11,
      trxId: rawTrx,
    },
  };
}

/**
 * Shared client & server validation for Advance Delivery Charge settings.
 * Maps legacy alias keys to canonical StoreSettings keys so no split-brain occurs.
 */
export function validateAdvanceDeliverySettings(
  input: Record<string, any>,
  current?: Partial<StoreSettings>
): AdvanceSettingsValidationResult {
  const errors: AdvanceValidationError[] = [];
  const sanitized: Partial<StoreSettings> & Record<string, any> = {};

  const touched = ADVANCE_INPUT_KEYS.some((k) => k in input && input[k] !== undefined);
  if (!touched) {
    return { valid: true, errors: [], sanitized: {}, touched: false };
  }

  // 1. Global enable flag (supports legacy alias enableAdvanceDeliveryPayment)
  const rawEnable =
    'enableAdvanceDeliveryGlobally' in input && input.enableAdvanceDeliveryGlobally !== undefined
      ? input.enableAdvanceDeliveryGlobally
      : 'enableAdvanceDeliveryPayment' in input && input.enableAdvanceDeliveryPayment !== undefined
        ? input.enableAdvanceDeliveryPayment
        : undefined;

  if (rawEnable !== undefined) {
    if (typeof rawEnable !== 'boolean') {
      errors.push({
        field: 'enableAdvanceDeliveryGlobally',
        message: 'Global advance delivery toggle must be a boolean.',
      });
    } else {
      sanitized.enableAdvanceDeliveryGlobally = rawEnable;
      sanitized.enableAdvanceDeliveryPayment = rawEnable;
    }
  }

  const effectiveEnabled =
    sanitized.enableAdvanceDeliveryGlobally !== undefined
      ? sanitized.enableAdvanceDeliveryGlobally
      : Boolean(current?.enableAdvanceDeliveryGlobally);

  // 2. Advance delivery amount
  if ('advanceDeliveryAmount' in input && input.advanceDeliveryAmount !== undefined) {
    const rawVal = input.advanceDeliveryAmount;
    const parsed =
      typeof rawVal === 'number'
        ? rawVal
        : typeof rawVal === 'string' && rawVal.trim() !== ''
          ? Number(rawVal.trim())
          : NaN;

    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
      errors.push({
        field: 'advanceDeliveryAmount',
        message: 'Advance delivery charge must be a whole number (integer).',
      });
    } else if (parsed < 0 || parsed > MAX_ADVANCE_DELIVERY_AMOUNT) {
      errors.push({
        field: 'advanceDeliveryAmount',
        message: `Advance delivery charge must be between ৳0 and ৳${MAX_ADVANCE_DELIVERY_AMOUNT.toLocaleString()}.`,
      });
    } else if (effectiveEnabled && parsed < 1) {
      errors.push({
        field: 'advanceDeliveryAmount',
        message: 'Advance delivery charge must be at least ৳1 when enabled globally.',
      });
    } else {
      sanitized.advanceDeliveryAmount = parsed;
    }
  } else if (effectiveEnabled) {
    const existingAmt = Number(current?.advanceDeliveryAmount ?? 0);
    if (!Number.isFinite(existingAmt) || existingAmt < 1) {
      errors.push({
        field: 'advanceDeliveryAmount',
        message: 'Set a valid advance delivery charge (৳1 or more) before enabling globally.',
      });
    }
  }

  // 3. Instruction note
  if ('advanceDeliveryInstruction' in input && input.advanceDeliveryInstruction !== undefined) {
    if (typeof input.advanceDeliveryInstruction !== 'string') {
      errors.push({
        field: 'advanceDeliveryInstruction',
        message: 'Customer instruction must be text.',
      });
    } else {
      const cleaned = stripControlChars(input.advanceDeliveryInstruction).trim();
      if (cleaned.length > MAX_ADVANCE_INSTRUCTION_LENGTH) {
        errors.push({
          field: 'advanceDeliveryInstruction',
          message: `Instruction note cannot exceed ${MAX_ADVANCE_INSTRUCTION_LENGTH} characters.`,
        });
      } else {
        sanitized.advanceDeliveryInstruction = cleaned;
      }
    }
  }

  // 4. Wallet numbers (map legacy aliases bkashNumber / nagadNumber / rocketNumber to canonical keys)
  const walletPairs: Array<{
    canonical: 'advancePaymentBkashNumber' | 'advancePaymentNagadNumber' | 'advancePaymentRocketNumber';
    legacy: 'bkashNumber' | 'nagadNumber' | 'rocketNumber';
    label: string;
  }> = [
    { canonical: 'advancePaymentBkashNumber', legacy: 'bkashNumber', label: 'bKash' },
    { canonical: 'advancePaymentNagadNumber', legacy: 'nagadNumber', label: 'Nagad' },
    { canonical: 'advancePaymentRocketNumber', legacy: 'rocketNumber', label: 'Rocket' },
  ];

  for (const { canonical, legacy, label } of walletPairs) {
    const rawWallet =
      canonical in input && input[canonical] !== undefined
        ? input[canonical]
        : legacy in input && input[legacy] !== undefined
          ? input[legacy]
          : undefined;

    if (rawWallet !== undefined) {
      const check = normalizeBdWalletNumber(rawWallet);
      if (!check.valid) {
        errors.push({
          field: canonical,
          message: `${label} number: ${check.error}`,
        });
      } else {
        sanitized[canonical] = check.normalized;
        sanitized[legacy] = check.normalized;
      }
    }
  }

  // 5. Require at least one configured wallet number when enabled globally
  if (effectiveEnabled) {
    const effectiveBkash =
      sanitized.advancePaymentBkashNumber !== undefined
        ? sanitized.advancePaymentBkashNumber
        : (current?.advancePaymentBkashNumber || current?.paymentSettings?.bkash?.merchantNumber || '').trim();
    const effectiveNagad =
      sanitized.advancePaymentNagadNumber !== undefined
        ? sanitized.advancePaymentNagadNumber
        : (current?.advancePaymentNagadNumber || current?.paymentSettings?.nagad?.merchantNumber || '').trim();
    const effectiveRocket =
      sanitized.advancePaymentRocketNumber !== undefined
        ? sanitized.advancePaymentRocketNumber
        : (current?.advancePaymentRocketNumber || current?.paymentSettings?.rocket?.merchantNumber || '').trim();

    if (!effectiveBkash && !effectiveNagad && !effectiveRocket) {
      errors.push({
        field: 'advancePaymentBkashNumber',
        message: 'Configure at least one valid wallet number (bKash, Nagad, or Rocket) before enabling advance delivery globally.',
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
    touched: true,
  };
}

function positiveInt(value: unknown): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export interface AdvanceCalculationItem {
  requireAdvanceDelivery?: boolean;
  advanceDeliveryAmount?: number;
}

/**
 * Single authoritative advance delivery charge calculator shared by CheckoutPage and server.ts.
 * Advance delivery charge applies ONLY to Cash on Delivery orders (never full upfront online payment).
 */
export function computeRequiredAdvanceAmount(params: {
  items: AdvanceCalculationItem[];
  settings?: Partial<StoreSettings> | null;
  deliveryFee?: number;
  paymentMethod?: string;
  totalAmount?: number;
  fraudRequireAdvance?: boolean;
}): { required: boolean; amount: number; reason: 'none' | 'global' | 'product' | 'fraud_guard' } {
  const { items, settings, deliveryFee, paymentMethod, totalAmount, fraudRequireAdvance } = params;

  // Full upfront online payments (bKash, Nagad, Rocket, SSLCommerz / Card) never require a separate advance delivery fee
  const isCod = !paymentMethod || paymentMethod === 'Cash on Delivery';
  if (!isCod) {
    return { required: false, amount: 0, reason: 'none' };
  }

  const isGlobalRequired = Boolean(
    settings?.enableAdvanceDeliveryGlobally || settings?.paymentSettings?.cod?.requireAdvanceFee
  );
  const hasProductAdvance = Array.isArray(items) && items.some((it) => Boolean(it?.requireAdvanceDelivery));

  if (!isGlobalRequired && !hasProductAdvance && !fraudRequireAdvance) {
    return { required: false, amount: 0, reason: 'none' };
  }

  const globalFallback =
    positiveInt(settings?.advanceDeliveryAmount) ||
    positiveInt(settings?.paymentSettings?.cod?.advanceFeeAmount) ||
    positiveInt(deliveryFee) ||
    DEFAULT_ADVANCE_DELIVERY_AMOUNT;

  let maxProductAmount = 0;
  if (Array.isArray(items)) {
    for (const item of items) {
      if (item?.requireAdvanceDelivery) {
        const itemAmt = positiveInt(item.advanceDeliveryAmount) || globalFallback;
        if (itemAmt > maxProductAmount) maxProductAmount = itemAmt;
      }
    }
  }

  let amount = Math.max(maxProductAmount, isGlobalRequired || fraudRequireAdvance ? globalFallback : 0);
  amount = Math.min(Math.max(1, amount), MAX_ADVANCE_DELIVERY_AMOUNT);

  const safeTotal = positiveInt(totalAmount);
  if (safeTotal > 0 && amount > safeTotal) {
    amount = safeTotal;
  }

  const reason = hasProductAdvance ? 'product' : isGlobalRequired ? 'global' : 'fraud_guard';
  return { required: true, amount, reason };
}

/**
 * Returns the verified advance payment amount that is safe to deduct from COD due.
 * Unverified customer claims (verified !== true) NEVER reduce due amount or courier COD.
 */
export function getVerifiedAdvanceAmount(order?: Partial<Order> | null): number {
  const adv: AdvancePaymentInfo | undefined = order?.advancePayment;
  if (!adv || !adv.required || adv.verified !== true) return 0;
  const amt = Math.round(Number(adv.amount) || 0);
  return amt > 0 ? amt : 0;
}

/**
 * Returns the authoritative remaining COD amount to collect on delivery.
 */
export function getNetDueOnDelivery(order?: Partial<Order> | null, overrideTotal?: number): number {
  if (!order) return 0;
  if (order.paymentStatus === 'Paid') return 0;
  const total = Math.max(0, Number(overrideTotal !== undefined ? overrideTotal : order.totalAmount) || 0);
  const verifiedAdvance = getVerifiedAdvanceAmount(order);
  return Math.max(0, total - verifiedAdvance);
}

/**
 * Returns configured advance payment wallets for storefront Checkout display.
 * Respects canonical advancePayment*Number and falls back to paymentSettings.*.merchantNumber.
 * Never returns hardcoded personal phone numbers.
 */
export function getConfiguredAdvanceWallets(settings?: Partial<StoreSettings> | null): Array<{
  method: AdvancePaymentMethod;
  number: string;
  accountType: 'personal' | 'merchant';
  actionLabel: 'Send Money' | 'Payment';
}> {
  const wallets: Array<{
    method: AdvancePaymentMethod;
    number: string;
    accountType: 'personal' | 'merchant';
    actionLabel: 'Send Money' | 'Payment';
  }> = [];

  const bkashNum = (
    settings?.advancePaymentBkashNumber ||
    settings?.paymentSettings?.bkash?.merchantNumber ||
    ''
  ).trim();
  if (bkashNum) {
    const accountType = settings?.paymentSettings?.bkash?.accountType === 'merchant' ? 'merchant' : 'personal';
    wallets.push({
      method: 'bKash',
      number: bkashNum,
      accountType,
      actionLabel: accountType === 'merchant' ? 'Payment' : 'Send Money',
    });
  }

  const nagadNum = (
    settings?.advancePaymentNagadNumber ||
    settings?.paymentSettings?.nagad?.merchantNumber ||
    ''
  ).trim();
  if (nagadNum) {
    const accountType = settings?.paymentSettings?.nagad?.accountType === 'merchant' ? 'merchant' : 'personal';
    wallets.push({
      method: 'Nagad',
      number: nagadNum,
      accountType,
      actionLabel: accountType === 'merchant' ? 'Payment' : 'Send Money',
    });
  }

  const rocketNum = (
    settings?.advancePaymentRocketNumber ||
    settings?.paymentSettings?.rocket?.merchantNumber ||
    ''
  ).trim();
  if (rocketNum) {
    const accountType = (settings?.paymentSettings?.rocket as any)?.accountType === 'merchant' ? 'merchant' : 'personal';
    wallets.push({
      method: 'Rocket',
      number: rocketNum,
      accountType,
      actionLabel: accountType === 'merchant' ? 'Payment' : 'Send Money',
    });
  }

  return wallets;
}
