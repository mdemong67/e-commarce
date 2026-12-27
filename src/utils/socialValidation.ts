export interface SocialValidationError {
  field: string;
  message: string;
}

export interface SocialValidationResult {
  valid: boolean;
  errors: SocialValidationError[];
  sanitized: Record<string, string>;
}

export type SocialLinkKey = 'facebookUrl' | 'instagramUrl' | 'tiktokUrl' | 'youtubeUrl';

export const SOCIAL_LINK_KEYS: readonly SocialLinkKey[] = [
  'facebookUrl',
  'instagramUrl',
  'tiktokUrl',
  'youtubeUrl',
] as const;

export const SOCIAL_LINK_LABELS: Record<SocialLinkKey, string> = {
  facebookUrl: 'Facebook Page URL',
  instagramUrl: 'Instagram Page URL',
  tiktokUrl: 'TikTok Profile URL',
  youtubeUrl: 'YouTube Channel URL',
};

/**
 * Validates and normalizes an optional social profile URL.
 * - Empty string is allowed (hides the channel on storefront).
 * - Rejects javascript:, data:, vbscript:, whitespace, control chars, or malformed URLs.
 * - Accepts explicit http(s):// URLs or bare domains (normalized to https://).
 */
export function normalizeSocialUrl(
  raw: unknown,
  label = 'Social Media URL'
): { valid: boolean; value: string; error?: string } {
  if (raw === '' || raw === null || raw === undefined) {
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '', error: `${label} must be a valid URL string.` };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  if (trimmed.length > 500) {
    return { valid: false, value: '', error: `${label} must be 500 characters or fewer.` };
  }
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { valid: false, value: '', error: `${label} cannot contain spaces or invalid characters.` };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    // Reject explicit non-http(s) schemes like javascript:, data:, mailto:, ftp:, or protocol-relative //
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate) || candidate.startsWith('/')) {
      return {
        valid: false,
        value: '',
        error: `${label} must start with https:// or http:// (unsafe schemes are not allowed).`,
      };
    }
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        value: '',
        error: `${label} must use https:// or http://.`,
      };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return {
        valid: false,
        value: '',
        error: `${label} must include a valid domain name (e.g. https://facebook.com/yourpage).`,
      };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return {
      valid: false,
      value: '',
      error: `Please enter a valid ${label} (e.g. https://facebook.com/yourpage).`,
    };
  }
}

/**
 * Returns a safe http(s):// social URL for rendering in <a href>,
 * or '' (empty string) when unset/invalid so the icon can be conditionally hidden (SM-01, SM-04).
 */
export function sanitizeOptionalSocialUrl(raw: unknown): string {
  const res = normalizeSocialUrl(raw);
  return res.valid ? res.value : '';
}

/**
 * Validates any Social Media URL fields present in a settings payload.
 */
export function validateSocialMediaLinks(input: Record<string, any>): SocialValidationResult {
  const errors: SocialValidationError[] = [];
  const sanitized: Record<string, string> = {};

  for (const key of SOCIAL_LINK_KEYS) {
    if (key in input && input[key] !== undefined) {
      const check = normalizeSocialUrl(input[key], SOCIAL_LINK_LABELS[key]);
      if (!check.valid) {
        errors.push({ field: key, message: check.error || `Invalid ${SOCIAL_LINK_LABELS[key]}.` });
      } else {
        sanitized[key] = check.value;
      }
    }
  }

  if ('facebookPageUrl' in input && input.facebookPageUrl !== undefined && !('facebookUrl' in input)) {
    const check = normalizeSocialUrl(input.facebookPageUrl, SOCIAL_LINK_LABELS.facebookUrl);
    if (!check.valid) {
      errors.push({ field: 'facebookUrl', message: check.error || 'Invalid Facebook Page URL.' });
    } else {
      sanitized.facebookPageUrl = check.value;
      sanitized.facebookUrl = check.value;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}
