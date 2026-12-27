export interface TopbarValidationError {
  field: string;
  message: string;
}

export interface TopbarValidationResult {
  valid: boolean;
  errors: TopbarValidationError[];
  sanitized: Record<string, any>;
}

export const DEFAULT_BADGE_GRADIENT = 'linear-gradient(135deg, #ff2a6d 0%, #ff5e62 100%)';

export const ALLOWED_TOPBAR_MODES = new Set(['standard', 'ticker']);
export const ALLOWED_TICKER_SPEEDS = new Set(['slow', 'normal', 'fast', 'superfast', 'turbo']);

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_GRADIENT_REGEX = /^(linear|radial)-gradient\(\s*[a-zA-Z0-9#%,.\s-]+\s*\)$/;

/**
 * Validates that a Topbar notice target link is either:
 * - empty string (no link)
 * - safe root-relative SPA route (e.g. "/shop", "/product/xyz", never "//evil.com")
 * - explicit http:// or https:// URL
 * Rejects javascript:, data:, vbscript:, and control characters (TB-01).
 */
export function isSafeNoticeLink(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 2048) return false;
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return false;

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeExternalUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // try prepending https:// only if it looks like a bare domain without any scheme
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !trimmed.startsWith('//')) {
      try {
        const parsed = new URL(`https://${trimmed.replace(/^\/+/, '')}`);
        if (parsed.protocol === 'https:') return parsed.toString();
      } catch {
        return fallback;
      }
    }
  }
  return fallback;
}

/**
 * Validates that a badge background value is strictly a safe CSS linear/radial gradient
 * or hex color — rejecting url(), expression(), semicolons, braces, and arbitrary CSS (TB-01).
 */
export function isSafeCssGradientOrColor(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 240) return false;
  if (/[;{}<>\\]|url\s*\(|expression\s*\(|@import/i.test(trimmed)) return false;
  if (HEX_COLOR_REGEX.test(trimmed)) return true;
  if (SAFE_GRADIENT_REGEX.test(trimmed)) return true;
  // Also allow rgba()/rgb() stops inside linear/radial gradients safely
  const withRgba = /^(linear|radial)-gradient\(\s*(?:[a-zA-Z0-9#%,.\s-]|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))+\s*\)$/;
  return withRgba.test(trimmed);
}

export function safeGradientOrFallback(raw: unknown, fallback = DEFAULT_BADGE_GRADIENT): string {
  if (typeof raw === 'string' && raw.trim() && isSafeCssGradientOrColor(raw)) {
    return raw.trim();
  }
  return fallback;
}

export function validateTopbarSettings(input: Record<string, any>): TopbarValidationResult {
  const errors: TopbarValidationError[] = [];
  const sanitized: Record<string, any> = {};

  const boolFields: Array<{ key: string; label: string }> = [
    { key: 'showTopBar', label: 'Show Top Bar' },
    { key: 'showBreakingNotice', label: 'Show Breaking Notice' },
    { key: 'breakingNoticePulseDot', label: 'Live Pulse Dot' },
    { key: 'breakingNoticeShowOnMobile', label: 'Display on Mobile' },
  ];
  for (const { key, label } of boolFields) {
    if (key in input && input[key] !== undefined) {
      if (typeof input[key] !== 'boolean') {
        errors.push({ field: key, message: `${label} must be a boolean.` });
      } else {
        sanitized[key] = input[key];
      }
    }
  }

  if ('topbarMode' in input && input.topbarMode !== undefined) {
    if (typeof input.topbarMode !== 'string' || !ALLOWED_TOPBAR_MODES.has(input.topbarMode)) {
      errors.push({ field: 'topbarMode', message: 'Topbar Display Style must be "standard" or "ticker".' });
    } else {
      sanitized.topbarMode = input.topbarMode;
    }
  }

  if ('breakingNoticeSpeed' in input && input.breakingNoticeSpeed !== undefined) {
    if (typeof input.breakingNoticeSpeed !== 'string' || !ALLOWED_TICKER_SPEEDS.has(input.breakingNoticeSpeed)) {
      errors.push({
        field: 'breakingNoticeSpeed',
        message: 'Animation Speed must be one of: slow, normal, fast, superfast.',
      });
    } else {
      sanitized.breakingNoticeSpeed = input.breakingNoticeSpeed;
    }
  }

  if ('announcementText' in input && input.announcementText !== undefined) {
    if (typeof input.announcementText !== 'string') {
      errors.push({ field: 'announcementText', message: 'Announcement Text must be text.' });
    } else {
      const val = input.announcementText.trim();
      if (val.length > 300) {
        errors.push({ field: 'announcementText', message: 'Announcement Text must be 300 characters or fewer.' });
      } else {
        sanitized.announcementText = val;
      }
    }
  }

  if ('breakingNoticeText' in input && input.breakingNoticeText !== undefined) {
    if (typeof input.breakingNoticeText !== 'string') {
      errors.push({ field: 'breakingNoticeText', message: 'Notice Ticker Text must be text.' });
    } else {
      const val = input.breakingNoticeText.trim();
      if (val.length > 600) {
        errors.push({ field: 'breakingNoticeText', message: 'Notice Ticker Text must be 600 characters or fewer.' });
      } else {
        sanitized.breakingNoticeText = val;
      }
    }
  }

  if ('breakingNoticeBadgeText' in input && input.breakingNoticeBadgeText !== undefined) {
    if (typeof input.breakingNoticeBadgeText !== 'string') {
      errors.push({ field: 'breakingNoticeBadgeText', message: 'Badge Title must be text.' });
    } else {
      const val = input.breakingNoticeBadgeText.trim();
      if (val.length > 40) {
        errors.push({ field: 'breakingNoticeBadgeText', message: 'Badge Title must be 40 characters or fewer.' });
      } else {
        sanitized.breakingNoticeBadgeText = val;
      }
    }
  }

  if ('breakingNoticeIcon' in input && input.breakingNoticeIcon !== undefined) {
    if (typeof input.breakingNoticeIcon !== 'string') {
      errors.push({ field: 'breakingNoticeIcon', message: 'Badge Icon must be text or emoji.' });
    } else {
      const val = input.breakingNoticeIcon.trim();
      if (val.length > 16) {
        errors.push({ field: 'breakingNoticeIcon', message: 'Badge Icon must be 16 characters or fewer.' });
      } else {
        sanitized.breakingNoticeIcon = val;
      }
    }
  }

  if ('breakingNoticeLink' in input && input.breakingNoticeLink !== undefined) {
    if (typeof input.breakingNoticeLink !== 'string') {
      errors.push({ field: 'breakingNoticeLink', message: 'Click Target URL must be text.' });
    } else {
      const val = input.breakingNoticeLink.trim();
      if (!isSafeNoticeLink(val)) {
        errors.push({
          field: 'breakingNoticeLink',
          message: 'Click Target URL must be a safe internal route (e.g. /shop) or http(s):// URL.',
        });
      } else {
        sanitized.breakingNoticeLink = val;
      }
    }
  }

  if ('breakingNoticeBadgeGradient' in input && input.breakingNoticeBadgeGradient !== undefined) {
    if (typeof input.breakingNoticeBadgeGradient !== 'string') {
      errors.push({ field: 'breakingNoticeBadgeGradient', message: 'Badge Color Gradient must be text.' });
    } else {
      const val = input.breakingNoticeBadgeGradient.trim();
      if (!isSafeCssGradientOrColor(val)) {
        errors.push({
          field: 'breakingNoticeBadgeGradient',
          message: 'Badge Color Gradient must be a valid linear-gradient(...), radial-gradient(...), or hex color.',
        });
      } else {
        sanitized.breakingNoticeBadgeGradient = val;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}
