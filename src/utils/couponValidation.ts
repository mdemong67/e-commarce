import type { Coupon } from '../types';

export const COUPON_CODE_REGEX = /^[A-Z0-9_-]{2,64}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_COUPON_TARGET_IDS = 500;
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/**
 * Returns YYYY-MM-DD in Asia/Dhaka (+06:00) timezone with optional day offset.
 */
export function getDhakaDateString(offsetDays = 0): string {
  const nowDhaka = new Date(Date.now() + DHAKA_OFFSET_MS);
  if (offsetDays !== 0) {
    nowDhaka.setUTCDate(nowDhaka.getUTCDate() + offsetDays);
  }
  const y = nowDhaka.getUTCFullYear();
  const m = String(nowDhaka.getUTCMonth() + 1).padStart(2, '0');
  const d = String(nowDhaka.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidIsoDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!ISO_DATE_REGEX.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Parses a YYYY-MM-DD date string as start-of-day or end-of-day in Asia/Dhaka (+06:00).
 */
export function parseCouponBoundaryDate(dateStr: string, endOfDay: boolean): Date {
  const trimmed = String(dateStr || '').trim();
  if (ISO_DATE_REGEX.test(trimmed)) {
    return new Date(`${trimmed}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+06:00`);
  }
  return new Date(trimmed);
}

export function normalizeCouponCode(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .toUpperCase();
}

export function sanitizeCouponTargetIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!trimmed || trimmed === '__free_shipping__' || trimmed.length > 128) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
    if (clean.length >= MAX_COUPON_TARGET_IDS) break;
  }
  return clean;
}

export interface SanitizedCouponPayload {
  code: string;
  discountType: 'percentage' | 'fixed' | 'free_shipping';
  discountValue: number;
  minPurchase: number;
  maxDiscount: number | null;
  startDate: string;
  expiryDate: string;
  maxUsage: number | null;
  perCustomerLimit: number | null;
  firstOrderOnly: boolean;
  applicableCategoryIds: string[];
  applicableProductIds: string[];
  excludeSaleItems: boolean;
  isActive: boolean;
}

export interface CouponValidationOutcome {
  valid: boolean;
  error?: string;
  sanitized?: SanitizedCouponPayload;
}

/**
 * Validates and normalizes coupon create/update payloads consistently across client and server.
 */
export function validateCouponInput(
  body: Record<string, any>,
  options?: { isUpdate?: boolean; current?: Partial<Coupon> }
): CouponValidationOutcome {
  const isUpdate = Boolean(options?.isUpdate);
  const current = options?.current;

  const rawCode =
    body.code !== undefined ? normalizeCouponCode(body.code) : normalizeCouponCode(current?.code);

  if (!rawCode) {
    return { valid: false, error: 'Coupon code is required.' };
  }
  if (!COUPON_CODE_REGEX.test(rawCode)) {
    return {
      valid: false,
      error: 'Coupon code must be 2–64 characters using only letters, numbers, hyphens (-), or underscores (_), with no spaces.',
    };
  }

  const discountType =
    body.discountType !== undefined
      ? body.discountType
      : (current?.discountType || 'percentage');
  if (!['percentage', 'fixed', 'free_shipping'].includes(discountType)) {
    return { valid: false, error: 'Invalid discount type.' };
  }

  const rawDiscountValue =
    discountType === 'free_shipping'
      ? 0
      : body.discountValue !== undefined
        ? Number(body.discountValue)
        : Number(current?.discountValue);

  if (discountType === 'percentage') {
    if (!Number.isFinite(rawDiscountValue) || rawDiscountValue <= 0 || rawDiscountValue > 100) {
      return { valid: false, error: 'Percentage discount must be greater than 0% and at most 100%.' };
    }
  } else if (discountType === 'fixed') {
    if (!Number.isFinite(rawDiscountValue) || rawDiscountValue <= 0 || rawDiscountValue > 10000000) {
      return { valid: false, error: 'Fixed discount amount must be greater than 0.' };
    }
  }
  const discountValue = discountType === 'free_shipping' ? 0 : Math.round(rawDiscountValue * 100) / 100;

  const rawMinPurchase =
    body.minPurchase !== undefined ? body.minPurchase : (current?.minPurchase ?? 0);
  const parsedMinPurchase = rawMinPurchase === '' || rawMinPurchase === null ? 0 : Number(rawMinPurchase);
  if (!Number.isFinite(parsedMinPurchase) || parsedMinPurchase < 0 || parsedMinPurchase > 100000000) {
    return { valid: false, error: 'Minimum spend must be 0 or greater.' };
  }
  const minPurchase = Math.round(parsedMinPurchase * 100) / 100;

  let maxDiscount: number | null = null;
  if (discountType === 'percentage') {
    const hasExplicitMaxDiscount = Object.prototype.hasOwnProperty.call(body, 'maxDiscount');
    const rawMaxDiscount = hasExplicitMaxDiscount ? body.maxDiscount : current?.maxDiscount;
    if (rawMaxDiscount !== null && rawMaxDiscount !== undefined && rawMaxDiscount !== '') {
      const parsedMax = Number(rawMaxDiscount);
      if (!Number.isFinite(parsedMax) || parsedMax <= 0 || parsedMax > 10000000) {
        return { valid: false, error: 'Max discount cap must be greater than 0 (or leave blank for no limit).' };
      }
      maxDiscount = Math.round(parsedMax * 100) / 100;
    } else {
      maxDiscount = null;
    }
  }

  const rawStartDate =
    body.startDate !== undefined
      ? String(body.startDate ?? '').trim()
      : String(current?.startDate ?? '').trim();
  const startDate = rawStartDate || getDhakaDateString(0);
  if (!isValidIsoDateString(startDate)) {
    return { valid: false, error: 'Start date must be a valid date in YYYY-MM-DD format.' };
  }

  const rawExpiryDate =
    body.expiryDate !== undefined
      ? String(body.expiryDate ?? '').trim()
      : String(current?.expiryDate ?? '').trim();
  const expiryDate = rawExpiryDate || (isUpdate ? String(current?.expiryDate || getDhakaDateString(30)) : getDhakaDateString(30));
  if (!isValidIsoDateString(expiryDate)) {
    return { valid: false, error: 'Expiry date must be a valid date in YYYY-MM-DD format.' };
  }
  if (expiryDate < startDate) {
    return { valid: false, error: 'Expiry date cannot be earlier than start date.' };
  }

  let maxUsage: number | null;
  if (Object.prototype.hasOwnProperty.call(body, 'maxUsage')) {
    const rawMaxUsage = body.maxUsage;
    if (rawMaxUsage === null || rawMaxUsage === '') {
      maxUsage = null;
    } else {
      const parsed = Number(rawMaxUsage);
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1 || parsed > 10000000) {
        return { valid: false, error: 'Total usage limit must be a whole number of at least 1 (or leave blank for unlimited).' };
      }
      maxUsage = parsed;
    }
  } else if (isUpdate) {
    maxUsage = current?.maxUsage != null && Number(current.maxUsage) >= 1 ? Math.floor(Number(current.maxUsage)) : null;
  } else {
    maxUsage = null;
  }

  let perCustomerLimit: number | null;
  if (Object.prototype.hasOwnProperty.call(body, 'perCustomerLimit')) {
    const rawPerCust = body.perCustomerLimit;
    if (rawPerCust === null || rawPerCust === '') {
      perCustomerLimit = null;
    } else {
      const parsed = Number(rawPerCust);
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1 || parsed > 100000) {
        return { valid: false, error: 'Per-customer limit must be a whole number of at least 1 (or leave blank for unlimited).' };
      }
      perCustomerLimit = parsed;
    }
  } else if (isUpdate) {
    perCustomerLimit =
      current?.perCustomerLimit != null && Number(current.perCustomerLimit) >= 1
        ? Math.floor(Number(current.perCustomerLimit))
        : null;
  } else {
    perCustomerLimit = 1;
  }

  const applicableCategoryIds =
    body.applicableCategoryIds !== undefined
      ? sanitizeCouponTargetIds(body.applicableCategoryIds)
      : sanitizeCouponTargetIds(current?.applicableCategoryIds);
  const applicableProductIds =
    body.applicableProductIds !== undefined
      ? sanitizeCouponTargetIds(body.applicableProductIds)
      : sanitizeCouponTargetIds(current?.applicableProductIds);

  if (applicableCategoryIds.length > 0 && applicableProductIds.length > 0) {
    return {
      valid: false,
      error: 'A coupon can target either specific products or specific categories, not both at the same time.',
    };
  }

  const firstOrderOnly =
    body.firstOrderOnly !== undefined ? Boolean(body.firstOrderOnly) : Boolean(current?.firstOrderOnly);
  const excludeSaleItems =
    body.excludeSaleItems !== undefined ? Boolean(body.excludeSaleItems) : Boolean(current?.excludeSaleItems);
  const isActive =
    body.isActive !== undefined ? Boolean(body.isActive) : (current?.isActive !== false);

  return {
    valid: true,
    sanitized: {
      code: rawCode,
      discountType,
      discountValue,
      minPurchase,
      maxDiscount,
      startDate,
      expiryDate,
      maxUsage,
      perCustomerLimit,
      firstOrderOnly,
      applicableCategoryIds,
      applicableProductIds,
      excludeSaleItems,
      isActive,
    },
  };
}

export interface PublicCouponDto {
  code: string;
  discountType: 'percentage' | 'fixed' | 'free_shipping';
  discountValue: number;
  minPurchase: number;
  maxDiscount?: number | null;
  applicableProductIds: string[];
  applicableCategoryIds: string[];
  excludeSaleItems: boolean;
  expiryDate: string;
}

/**
 * Minimal public-safe coupon representation returned by POST /api/coupons/validate.
 * Strips internal IDs, usage counters, limits, timestamps, and analytics fields.
 */
export function buildPublicCouponDto(coupon: Coupon): PublicCouponDto {
  return {
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    minPurchase: Number(coupon.minPurchase) || 0,
    maxDiscount: coupon.discountType === 'percentage' && coupon.maxDiscount ? Number(coupon.maxDiscount) : null,
    applicableProductIds: sanitizeCouponTargetIds(coupon.applicableProductIds),
    applicableCategoryIds: sanitizeCouponTargetIds(coupon.applicableCategoryIds),
    excludeSaleItems: Boolean(coupon.excludeSaleItems),
    expiryDate: coupon.expiryDate,
  };
}
