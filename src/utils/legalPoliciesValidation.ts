import { DEFAULT_POLICIES } from '../data/defaultPolicies';

/**
 * Single source of truth for Pages & Policies (legalPolicies) validation and sanitization.
 * Shared across ContentManager (admin UI), PolicyPage (storefront), and Express API routes.
 */

export const CANONICAL_POLICY_KEYS = [
  'replacementPolicy',
  'shippingPolicy',
  'privacyPolicy',
  'termsAndConditions',
  'refundPolicy',
] as const;

export type CanonicalPolicyKey = (typeof CANONICAL_POLICY_KEYS)[number];

export type CanonicalLegalPolicies = Record<CanonicalPolicyKey, string>;

export const POLICY_LABELS: Record<CanonicalPolicyKey, string> = {
  replacementPolicy: 'Replacement Policy',
  shippingPolicy: 'Shipping & Delivery Policy',
  privacyPolicy: 'Privacy Policy',
  termsAndConditions: 'Terms & Conditions',
  refundPolicy: 'Refund Policy',
};

export const POLICY_MAX_LENGTH = 50000;

// Strip ASCII control characters while preserving \n and \t for policy formatting.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanPolicyText(raw: string): string {
  return raw
    .replace(CONTROL_CHARS, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

export interface LegalPoliciesValidationError {
  field: string;
  message: string;
}

export interface LegalPoliciesValidationResult {
  valid: boolean;
  errors: LegalPoliciesValidationError[];
  sanitized: CanonicalLegalPolicies;
  providedKeys: CanonicalPolicyKey[];
}

/**
 * Leniently extracts only the 5 canonical string policies for read/display paths.
 * Never throws; ignores non-strings, whitespace-only strings, and legacy/unknown keys
 * (such as aboutPage, aboutUs, faqs, returnRefundPolicy).
 */
export function sanitizeLegalPoliciesForRead(
  raw: unknown,
  fallback: Partial<Record<CanonicalPolicyKey, string>> = DEFAULT_POLICIES
): CanonicalLegalPolicies {
  const src: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};

  const pick = (key: CanonicalPolicyKey, legacyAlias?: string): string => {
    const primary = src[key];
    if (typeof primary === 'string') {
      const cleaned = cleanPolicyText(primary);
      if (cleaned.length > 0) return cleaned.slice(0, POLICY_MAX_LENGTH);
    }
    if (legacyAlias) {
      const aliasVal = src[legacyAlias];
      if (typeof aliasVal === 'string') {
        const cleaned = cleanPolicyText(aliasVal);
        if (cleaned.length > 0) return cleaned.slice(0, POLICY_MAX_LENGTH);
      }
    }
    const fb = fallback[key] ?? DEFAULT_POLICIES[key];
    return typeof fb === 'string' ? cleanPolicyText(fb) : '';
  };

  return {
    replacementPolicy: pick('replacementPolicy', 'returnRefundPolicy'),
    shippingPolicy: pick('shippingPolicy'),
    privacyPolicy: pick('privacyPolicy'),
    termsAndConditions: pick('termsAndConditions'),
    refundPolicy: pick('refundPolicy'),
  };
}

/**
 * Strict server/client validator for saving legal policies.
 * - Rejects non-object payloads.
 * - Enforces strict allowlist of the 5 canonical keys (drops unknown/injected keys).
 * - Rejects non-string values (prevents storefront PolicyPage crash via type confusion).
 * - Rejects empty/whitespace-only policy values.
 * - Rejects oversized strings (> POLICY_MAX_LENGTH) to prevent DB/cache bloat DoS.
 * - Merges missing keys from existing stored policies (or defaults) cleanly.
 */
export function validateLegalPolicies(
  raw: unknown,
  existing?: unknown,
  options?: { requireAll?: boolean }
): LegalPoliciesValidationResult {
  const errors: LegalPoliciesValidationError[] = [];
  const base = sanitizeLegalPoliciesForRead(existing, DEFAULT_POLICIES);

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      errors: [{ field: 'legalPolicies', message: 'Invalid policies payload.' }],
      sanitized: base,
      providedKeys: [],
    };
  }

  const src = raw as Record<string, unknown>;
  const sanitized: CanonicalLegalPolicies = { ...base };
  const providedKeys: CanonicalPolicyKey[] = [];

  for (const key of CANONICAL_POLICY_KEYS) {
    const hasKey = Object.prototype.hasOwnProperty.call(src, key);
    if (!hasKey) {
      if (options?.requireAll) {
        errors.push({
          field: key,
          message: `${POLICY_LABELS[key]} is required.`,
        });
      }
      continue;
    }

    providedKeys.push(key);
    const val = src[key];

    if (typeof val !== 'string') {
      errors.push({
        field: key,
        message: `${POLICY_LABELS[key]} must be valid text.`,
      });
      continue;
    }

    const cleaned = cleanPolicyText(val);
    if (!cleaned) {
      errors.push({
        field: key,
        message: `${POLICY_LABELS[key]} cannot be empty.`,
      });
      continue;
    }

    if (cleaned.length > POLICY_MAX_LENGTH) {
      errors.push({
        field: key,
        message: `${POLICY_LABELS[key]} cannot exceed ${POLICY_MAX_LENGTH.toLocaleString()} characters.`,
      });
      continue;
    }

    sanitized[key] = cleaned;
  }

  if (providedKeys.length === 0 && errors.length === 0) {
    errors.push({
      field: 'legalPolicies',
      message: 'At least one valid policy field must be provided.',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
    providedKeys,
  };
}
