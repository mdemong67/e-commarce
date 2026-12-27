import type { FlashSale, StoreSettings } from '../types';

export const DEFAULT_FLASH_SALE_GRADIENT =
  'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)';
export const MAX_FLASH_GRADIENT_LENGTH = 300;
export const MAX_FLASH_SALES_CAMPAIGNS = 50;

export interface FlashSaleValidationError {
  field: string;
  message: string;
}

export interface FlashSaleSettingsValidationResult {
  valid: boolean;
  errors: FlashSaleValidationError[];
  sanitized: Partial<StoreSettings>;
  touched: boolean;
}

export interface FlashSaleTimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
  isValid: boolean;
}

const FLASH_SALE_KEYS = [
  'flashSaleActive',
  'flashSaleStartTime',
  'flashSaleEndTime',
  'flashSaleAutoHideOnExpiry',
  'flashSaleBgGradient',
] as const;

const DANGEROUS_CSS_PATTERN = /(url\s*\(|expression\s*\(|javascript:|data:|@import|behavior\s*:|[;{}<>'"\\])/i;

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_COLOR_RE = /^rgba?\(\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;

const LINEAR_DIR_RE = /^(?:-?\d{1,3}(?:\.\d+)?deg|to\s+(?:top|bottom|left|right)(?:\s+(?:top|bottom|left|right))?)$/i;
const RADIAL_SHAPE_RE = /^(?:(?:circle|ellipse)(?:\s+(?:closest-side|farthest-side|closest-corner|farthest-corner))?)?(?:\s*at\s+(?:center|top|bottom|left|right|\d{1,3}%)(?:\s+(?:center|top|bottom|left|right|\d{1,3}%))?)?$/i;

function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

/**
 * Splits a CSS argument list by top-level commas (respecting parentheses like rgba(...)).
 */
function splitTopLevelCommas(inner: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth < 0) return [];
    }
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (depth !== 0) return [];
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function isValidColorStop(stop: string): boolean {
  const trimmed = stop.trim();
  if (!trimmed) return false;

  // Match color (hex or rgb/rgba) optionally followed by 1 or 2 stop percentages (e.g. "0%" or "50%")
  const match = trimmed.match(
    /^(#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^)]+\))(?:\s+(\d{1,3}(?:\.\d+)?%))?(?:\s+(\d{1,3}(?:\.\d+)?%))?$/i
  );
  if (!match) return false;
  const colorPart = match[1].trim();
  const isHex = HEX_COLOR_RE.test(colorPart);
  const isRgb = RGB_COLOR_RE.test(colorPart);
  if (!isHex && !isRgb) return false;

  for (const pctStr of [match[2], match[3]]) {
    if (pctStr !== undefined) {
      const pct = parseFloat(pctStr);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) return false;
    }
  }
  return true;
}

/**
 * Strict CSS gradient validator blocking CSS injection (url(), expression(), semicolons, etc.).
 * Allows only safe linear-gradient(...) and radial-gradient(...) with valid hex/rgb color stops.
 */
export function validateFlashSaleGradient(raw: unknown): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return { valid: false, sanitized: DEFAULT_FLASH_SALE_GRADIENT, error: 'Gradient must be a CSS gradient string.' };
  }
  const cleaned = stripControlChars(raw).trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { valid: true, sanitized: DEFAULT_FLASH_SALE_GRADIENT };
  }
  if (cleaned.length > MAX_FLASH_GRADIENT_LENGTH) {
    return {
      valid: false,
      sanitized: DEFAULT_FLASH_SALE_GRADIENT,
      error: `Gradient cannot exceed ${MAX_FLASH_GRADIENT_LENGTH} characters.`,
    };
  }
  if (DANGEROUS_CSS_PATTERN.test(cleaned)) {
    return {
      valid: false,
      sanitized: DEFAULT_FLASH_SALE_GRADIENT,
      error: 'Unsafe CSS syntax detected. Use only standard linear-gradient() or radial-gradient() with hex/rgb colors.',
    };
  }

  const fnMatch = cleaned.match(/^(linear-gradient|radial-gradient)\((.+)\)$/i);
  if (!fnMatch) {
    return {
      valid: false,
      sanitized: DEFAULT_FLASH_SALE_GRADIENT,
      error: 'Must be a valid linear-gradient(...) or radial-gradient(...) expression.',
    };
  }

  const fnName = fnMatch[1].toLowerCase();
  const parts = splitTopLevelCommas(fnMatch[2]);
  if (parts.length < 2 || parts.length > 9) {
    return {
      valid: false,
      sanitized: DEFAULT_FLASH_SALE_GRADIENT,
      error: 'Gradient must include at least 2 and at most 8 color stops.',
    };
  }

  let stopStartIdx = 0;
  if (fnName === 'linear-gradient') {
    if (LINEAR_DIR_RE.test(parts[0])) {
      stopStartIdx = 1;
    } else if (!isValidColorStop(parts[0])) {
      return {
        valid: false,
        sanitized: DEFAULT_FLASH_SALE_GRADIENT,
        error: 'Invalid linear-gradient direction (e.g. 135deg, 90deg, to right).',
      };
    }
  } else {
    // radial-gradient
    if (!isValidColorStop(parts[0])) {
      if (parts[0].length > 0 && RADIAL_SHAPE_RE.test(parts[0])) {
        stopStartIdx = 1;
      } else {
        return {
          valid: false,
          sanitized: DEFAULT_FLASH_SALE_GRADIENT,
          error: 'Invalid radial-gradient shape/position (e.g. circle at center).',
        };
      }
    }
  }

  const colorStops = parts.slice(stopStartIdx);
  if (colorStops.length < 2 || colorStops.length > 8) {
    return {
      valid: false,
      sanitized: DEFAULT_FLASH_SALE_GRADIENT,
      error: 'Gradient must have between 2 and 8 valid color stops.',
    };
  }
  for (const stop of colorStops) {
    if (!isValidColorStop(stop)) {
      return {
        valid: false,
        sanitized: DEFAULT_FLASH_SALE_GRADIENT,
        error: `Invalid color stop "${stop}". Use hex (#RRGGBB) or rgb()/rgba() values.`,
      };
    }
  }

  return { valid: true, sanitized: `${fnName}(${parts.join(', ')})` };
}

/**
 * Always returns a guaranteed-safe CSS gradient for inline style rendering.
 */
export function safeFlashSaleGradientOrFallback(
  raw: unknown,
  fallback: string = DEFAULT_FLASH_SALE_GRADIENT
): string {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const check = validateFlashSaleGradient(raw);
  return check.valid ? check.sanitized : fallback;
}

/**
 * Shared client & server validator for Flash Sale Campaign settings (PUT /api/settings).
 */
export function validateFlashSaleSettings(
  input: Record<string, any>,
  current?: Partial<StoreSettings>
): FlashSaleSettingsValidationResult {
  const errors: FlashSaleValidationError[] = [];
  const sanitized: Partial<StoreSettings> = {};

  const touched = FLASH_SALE_KEYS.some((k) => k in input && input[k] !== undefined);
  if (!touched) {
    return { valid: true, errors: [], sanitized: {}, touched: false };
  }

  // 1. flashSaleActive
  if ('flashSaleActive' in input && input.flashSaleActive !== undefined) {
    if (typeof input.flashSaleActive !== 'boolean') {
      errors.push({
        field: 'flashSaleActive',
        message: 'Flash Sale active flag must be a boolean.',
      });
    } else {
      sanitized.flashSaleActive = input.flashSaleActive;
    }
  }

  const effectiveActive =
    sanitized.flashSaleActive !== undefined
      ? sanitized.flashSaleActive
      : current?.flashSaleActive !== false;

  // 2. flashSaleAutoHideOnExpiry
  if ('flashSaleAutoHideOnExpiry' in input && input.flashSaleAutoHideOnExpiry !== undefined) {
    if (typeof input.flashSaleAutoHideOnExpiry !== 'boolean') {
      errors.push({
        field: 'flashSaleAutoHideOnExpiry',
        message: 'Auto-hide on expiry setting must be a boolean.',
      });
    } else {
      sanitized.flashSaleAutoHideOnExpiry = input.flashSaleAutoHideOnExpiry;
    }
  }

  // 3. flashSaleStartTime (optional — empty means start immediately)
  let parsedStartMs: number | null = null;
  if ('flashSaleStartTime' in input && input.flashSaleStartTime !== undefined) {
    if (typeof input.flashSaleStartTime !== 'string') {
      errors.push({
        field: 'flashSaleStartTime',
        message: 'Flash Sale start time must be a valid ISO date string.',
      });
    } else {
      const trimmedStart = stripControlChars(input.flashSaleStartTime).trim();
      if (!trimmedStart) {
        sanitized.flashSaleStartTime = '';
      } else {
        const parsedStart = new Date(trimmedStart);
        const startYear = parsedStart.getUTCFullYear();
        if (isNaN(parsedStart.getTime()) || startYear < 2020 || startYear > 2100) {
          errors.push({
            field: 'flashSaleStartTime',
            message: 'Enter a valid start ISO date/time between year 2020 and 2100.',
          });
        } else {
          sanitized.flashSaleStartTime = parsedStart.toISOString();
          parsedStartMs = parsedStart.getTime();
        }
      }
    }
  } else if (current?.flashSaleStartTime) {
    const existingStart = new Date(current.flashSaleStartTime).getTime();
    if (!isNaN(existingStart)) parsedStartMs = existingStart;
  }

  // 4. flashSaleEndTime
  let parsedEndMs: number | null = null;
  if ('flashSaleEndTime' in input && input.flashSaleEndTime !== undefined) {
    if (typeof input.flashSaleEndTime !== 'string') {
      errors.push({
        field: 'flashSaleEndTime',
        message: 'Flash Sale end time must be a valid ISO date string.',
      });
    } else {
      const trimmed = stripControlChars(input.flashSaleEndTime).trim();
      if (!trimmed) {
        if (effectiveActive) {
          errors.push({
            field: 'flashSaleEndTime',
            message: 'Set a valid Flash Sale end date/time while Flash Sale is active.',
          });
        } else {
          sanitized.flashSaleEndTime = '';
        }
      } else {
        const parsed = new Date(trimmed);
        const year = parsed.getUTCFullYear();
        if (isNaN(parsed.getTime()) || year < 2020 || year > 2100) {
          errors.push({
            field: 'flashSaleEndTime',
            message: 'Enter a valid ISO date/time between year 2020 and 2100.',
          });
        } else {
          sanitized.flashSaleEndTime = parsed.toISOString();
          parsedEndMs = parsed.getTime();
        }
      }
    }
  } else if (current?.flashSaleEndTime) {
    const existingEnd = new Date(current.flashSaleEndTime).getTime();
    if (!isNaN(existingEnd)) parsedEndMs = existingEnd;
  } else if (effectiveActive) {
    errors.push({
      field: 'flashSaleEndTime',
      message: 'Set a valid Flash Sale end date/time while Flash Sale is active.',
    });
  }

  // Cross-field schedule integrity: End Time must be strictly after Start Time
  if (parsedStartMs !== null && parsedEndMs !== null && parsedEndMs <= parsedStartMs) {
    errors.push({
      field: 'flashSaleEndTime',
      message: 'Flash Sale end time must be later than the scheduled start time.',
    });
  }

  // 5. flashSaleBgGradient
  if ('flashSaleBgGradient' in input && input.flashSaleBgGradient !== undefined) {
    const gradCheck = validateFlashSaleGradient(input.flashSaleBgGradient);
    if (!gradCheck.valid) {
      errors.push({
        field: 'flashSaleBgGradient',
        message: gradCheck.error || 'Invalid CSS gradient.',
      });
    } else {
      sanitized.flashSaleBgGradient = gradCheck.sanitized;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
    touched: true,
  };
}

/**
 * Shared countdown calculator used by Storefront FlashSaleSection & Admin Live Preview.
 * Treats missing or invalid endTime as expired (isValid: false, isExpired: true).
 */
export function calculateFlashSaleTimeLeft(endTime?: string, nowMs: number = Date.now()): FlashSaleTimeLeft {
  if (!endTime || typeof endTime !== 'string' || !endTime.trim()) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true, isValid: false };
  }
  const target = new Date(endTime).getTime();
  if (isNaN(target)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true, isValid: false };
  }
  const diff = target - nowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true, isValid: true };
  }
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    minutes: Math.floor((diff / 60000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    isExpired: false,
    isValid: true,
  };
}

export interface FlashSaleLifecycleStatus {
  state: 'disabled' | 'scheduled' | 'live' | 'expired' | 'invalid';
  isLive: boolean;
  shouldDisplayOnStorefront: boolean;
  autoHideOnExpiry: boolean;
  timeLeft: FlashSaleTimeLeft;
  startsIn: FlashSaleTimeLeft | null;
}

/**
 * Single authoritative lifecycle evaluator for Storefront (FlashSaleSection, Navbar, MobileNav)
 * and Admin Live Preview.
 * - Disabled when flashSaleActive === false
 * - Scheduled (hidden on storefront) when flashSaleStartTime is in the future
 * - Auto-hidden on storefront when expired and flashSaleAutoHideOnExpiry !== false (default true)
 */
export function evaluateFlashSaleLifecycle(
  settings?: Partial<StoreSettings> | null,
  nowMs: number = Date.now()
): FlashSaleLifecycleStatus {
  const autoHideOnExpiry = settings?.flashSaleAutoHideOnExpiry !== false;
  const timeLeft = calculateFlashSaleTimeLeft(settings?.flashSaleEndTime, nowMs);

  if (settings?.flashSaleActive === false) {
    return {
      state: 'disabled',
      isLive: false,
      shouldDisplayOnStorefront: false,
      autoHideOnExpiry,
      timeLeft,
      startsIn: null,
    };
  }

  const rawStart = settings?.flashSaleStartTime;
  if (rawStart && typeof rawStart === 'string' && rawStart.trim()) {
    const startMs = new Date(rawStart).getTime();
    if (!isNaN(startMs) && startMs > nowMs) {
      return {
        state: 'scheduled',
        isLive: false,
        shouldDisplayOnStorefront: false,
        autoHideOnExpiry,
        timeLeft,
        startsIn: calculateFlashSaleTimeLeft(rawStart, nowMs),
      };
    }
  }

  if (!timeLeft.isValid) {
    return {
      state: 'invalid',
      isLive: false,
      shouldDisplayOnStorefront: !autoHideOnExpiry,
      autoHideOnExpiry,
      timeLeft,
      startsIn: null,
    };
  }

  if (timeLeft.isExpired) {
    return {
      state: 'expired',
      isLive: false,
      shouldDisplayOnStorefront: !autoHideOnExpiry,
      autoHideOnExpiry,
      timeLeft,
      startsIn: null,
    };
  }

  return {
    state: 'live',
    isLive: true,
    shouldDisplayOnStorefront: true,
    autoHideOnExpiry,
    timeLeft,
    startsIn: null,
  };
}

/**
 * Validates and sanitizes the FlashSale[] array for PUT /api/offers/flash-sales (FLS-05).
 */
export function validateFlashSalesArray(raw: unknown): {
  valid: boolean;
  error?: string;
  sanitized: FlashSale[];
} {
  if (!Array.isArray(raw)) {
    return { valid: false, error: 'Flash sales payload must be an array.', sanitized: [] };
  }
  if (raw.length > MAX_FLASH_SALES_CAMPAIGNS) {
    return {
      valid: false,
      error: `Cannot configure more than ${MAX_FLASH_SALES_CAMPAIGNS} flash sale campaigns.`,
      sanitized: [],
    };
  }

  const sanitized: FlashSale[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { valid: false, error: `Flash sale item #${i + 1} must be an object.`, sanitized: [] };
    }
    const id = stripControlChars(String((item as any).id || `flash-${Date.now()}-${i}`)).trim().slice(0, 80);
    const title = stripControlChars(String((item as any).title || '')).trim();
    if (!title || title.length > 120) {
      return {
        valid: false,
        error: `Flash sale item #${i + 1}: title is required (1–120 characters).`,
        sanitized: [],
      };
    }
    const bannerText = stripControlChars(String((item as any).bannerText || '')).trim().slice(0, 240);
    const discountPercentage = Math.round(Number((item as any).discountPercentage));
    if (!Number.isFinite(discountPercentage) || discountPercentage < 0 || discountPercentage > 95) {
      return {
        valid: false,
        error: `Flash sale "${title}": discountPercentage must be between 0 and 95.`,
        sanitized: [],
      };
    }

    const startParsed = new Date(String((item as any).startTime || ''));
    const endParsed = new Date(String((item as any).endTime || ''));
    if (isNaN(startParsed.getTime()) || isNaN(endParsed.getTime())) {
      return {
        valid: false,
        error: `Flash sale "${title}": startTime and endTime must be valid ISO timestamps.`,
        sanitized: [],
      };
    }
    if (endParsed.getTime() < startParsed.getTime()) {
      return {
        valid: false,
        error: `Flash sale "${title}": endTime must be after startTime.`,
        sanitized: [],
      };
    }

    const rawProductIds = Array.isArray((item as any).productIds) ? (item as any).productIds : [];
    const productIds = Array.from(
      new Set(
        rawProductIds
          .map((pid: unknown) => stripControlChars(String(pid || '')).trim())
          .filter((pid: string) => pid.length > 0 && pid.length <= 120)
      )
    ).slice(0, 500) as string[];

    sanitized.push({
      id,
      title,
      bannerText: bannerText || undefined,
      discountPercentage,
      startTime: startParsed.toISOString(),
      endTime: endParsed.toISOString(),
      productIds,
      isActive: Boolean((item as any).isActive),
    });
  }

  return { valid: true, sanitized };
}
