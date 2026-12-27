import {
  WelcomePopupSettings,
  WelcomePopupType,
  WelcomePopupBannerMode,
  WelcomePopupFrequency,
  WelcomePopupPages,
  WelcomePopupDevices,
  WelcomePopupAnimation,
  WelcomePopupRadius,
  WelcomePopupButton,
  WelcomePopupSize,
  WelcomePopupProductItem,
  DEFAULT_WELCOME_POPUP_SETTINGS,
} from '../types';

export interface WelcomePopupValidationError {
  field: string;
  message: string;
}

export interface WelcomePopupValidationResult {
  valid: boolean;
  errors: WelcomePopupValidationError[];
  sanitized: WelcomePopupSettings;
}

const VALID_POPUP_TYPES = new Set<WelcomePopupType>(['offer_card', 'banner_image', 'notice_image', 'custom']);
const VALID_BANNER_MODES = new Set<WelcomePopupBannerMode>(['full', 'with_content']);
const VALID_BANNER_FITS = new Set<'cover' | 'contain'>(['cover', 'contain']);
const VALID_ICONS = new Set(['gift', 'sparkles', 'tag', 'bag', 'percent', 'flame', 'award', 'zap']);
const VALID_BUTTON_STYLES = new Set<WelcomePopupButton>(['solid', 'gradient', 'outline']);
const VALID_RADII = new Set<WelcomePopupRadius>(['none', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', 'full']);
const VALID_ANIMATIONS = new Set<WelcomePopupAnimation>(['scale-up', 'fade', 'slide-up', 'bounce']);
const VALID_SIZES = new Set<WelcomePopupSize>(['sm', 'md', 'lg']);
const VALID_FREQUENCIES = new Set<WelcomePopupFrequency>(['first_visit_only', 'once_per_session', 'every_hours', 'every_load']);
const VALID_TARGET_PAGES = new Set<WelcomePopupPages>(['home_only', 'all_pages']);
const VALID_TARGET_DEVICES = new Set<WelcomePopupDevices>(['all', 'desktop_only', 'mobile_only']);

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function clampNumber(val: unknown, fallback: number, min: number, max: number, integer = false): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  return integer ? Math.floor(clamped) : Math.round(clamped * 10) / 10;
}

function cleanText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

/**
 * Validates a navigation link (CTA, Banner click, or Product Grid item link).
 * Strictly allows empty string, safe relative paths (/shop, /product/...), or http(s):// URLs.
 * Blocks javascript:, data:, vbscript:, file:, protocol-relative //, and control characters.
 */
export function validateSafePopupLink(
  raw: unknown,
  label = 'Link'
): { valid: boolean; value: string; error?: string } {
  if (raw === '' || raw === null || raw === undefined) {
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '', error: `${label} must be a valid URL or path.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: '' };
  if (trimmed.length > 500) {
    return { valid: false, value: '', error: `${label} must be 500 characters or fewer.` };
  }
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { valid: false, value: '', error: `${label} cannot contain spaces or control characters.` };
  }

  // Relative internal path: must start with single "/" (reject protocol-relative "//evil.com" or "/\")
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
      return { valid: false, value: '', error: `${label} cannot use protocol-relative paths.` };
    }
    return { valid: true, value: trimmed };
  }

  // External URL: must be explicit http:// or https://
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { valid: false, value: '', error: `${label} must use https:// or http://.` };
      }
      if (!parsed.hostname || !parsed.hostname.includes('.')) {
        return { valid: false, value: '', error: `${label} must include a valid domain name.` };
      }
      return { valid: true, value: parsed.toString() };
    } catch {
      return { valid: false, value: '', error: `${label} is not a valid URL.` };
    }
  }

  return {
    valid: false,
    value: '',
    error: `${label} must start with "/" (internal path) or "https://" (unsafe schemes are blocked).`,
  };
}

/**
 * Validates an image URL for banner or product grid items.
 * Rejects javascript:, data: (including base64 & SVG), vbscript:, and malformed URLs.
 */
export function validateSafePopupImageUrl(
  raw: unknown,
  label = 'Image URL'
): { valid: boolean; value: string; error?: string } {
  if (raw === '' || raw === null || raw === undefined) {
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '', error: `${label} must be a valid URL string.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: '' };
  if (/^data:/i.test(trimmed)) {
    return {
      valid: false,
      value: '',
      error: `${label} cannot be a raw Base64 data URI. Please upload the image to CDN instead.`,
    };
  }
  if (/\.svg(?:$|[?#])/i.test(trimmed)) {
    return {
      valid: false,
      value: '',
      error: `SVG images are not allowed for ${label} due to XSS security policy.`,
    };
  }
  return validateSafePopupLink(trimmed, label);
}

/**
 * Runtime safe link sanitizer for WelcomePopup component (returns '' if unsafe).
 */
export function sanitizeSafePopupLink(raw?: unknown): string {
  const res = validateSafePopupLink(raw);
  return res.valid ? res.value : '';
}

/**
 * Runtime safe image URL sanitizer for WelcomePopup component (returns '' if unsafe).
 */
export function sanitizeSafePopupImageUrl(raw?: unknown): string {
  const res = validateSafePopupImageUrl(raw);
  return res.valid ? res.value : '';
}

/**
 * Parses a schedule date string into UTC epoch milliseconds.
 * Naive `datetime-local` strings (YYYY-MM-DDTHH:mm) are interpreted in Bangladesh Standard Time (+06:00)
 * so schedules match the store's local clock instead of shifting by 6 hours against UTC.
 */
export function parsePopupScheduleMs(raw?: string | null): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // If already has timezone indicator (Z or +HH:MM / -HH:MM), parse directly
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }

  // Naive datetime-local format: YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH:mm:ss -> interpret as Asia/Dhaka (+06:00)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)) {
    const normalized = trimmed.length === 16 ? `${trimmed}:00+06:00` : `${trimmed}+06:00`;
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) ? ms : null;
  }

  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Checks whether a Welcome Popup is currently active (enabled + within optional startDate/endDate window).
 */
export function isWelcomePopupScheduleActive(
  popup?: WelcomePopupSettings | null,
  nowMs: number = Date.now()
): boolean {
  if (!popup || !popup.isEnabled) return false;
  const startMs = parsePopupScheduleMs(popup.rules?.startDate);
  if (startMs !== null && nowMs < startMs) return false;
  const endMs = parsePopupScheduleMs(popup.rules?.endDate);
  if (endMs !== null && nowMs > endMs) return false;
  return true;
}

/**
 * Strict allowlist validator & normalizer for WelcomePopupSettings (used by backend APIs and Admin UI).
 */
export function validateAndNormalizeWelcomePopup(
  input: unknown,
  existing?: Partial<WelcomePopupSettings>
): WelcomePopupValidationResult {
  const errors: WelcomePopupValidationError[] = [];
  const src = input && typeof input === 'object' ? (input as Record<string, any>) : {};
  const base = existing && typeof existing === 'object' ? existing : {};

  const isEnabled =
    typeof src.isEnabled === 'boolean'
      ? src.isEnabled
      : typeof base.isEnabled === 'boolean'
        ? base.isEnabled
        : DEFAULT_WELCOME_POPUP_SETTINGS.isEnabled;

  const rawType = src.popupType !== undefined ? src.popupType : (base.popupType || DEFAULT_WELCOME_POPUP_SETTINGS.popupType);
  let popupType: WelcomePopupType = 'offer_card';
  if (VALID_POPUP_TYPES.has(rawType)) {
    popupType = rawType === 'notice_image' ? 'banner_image' : rawType;
  } else if (src.popupType !== undefined) {
    errors.push({ field: 'popupType', message: 'Invalid popup layout type.' });
  }

  const version = clampNumber(
    src.version !== undefined ? src.version : (base.version ?? DEFAULT_WELCOME_POPUP_SETTINGS.version),
    1,
    1,
    100000,
    true
  );

  const rawIcon = src.icon !== undefined ? src.icon : (base.icon || 'gift');
  const icon = typeof rawIcon === 'string' && VALID_ICONS.has(rawIcon) ? rawIcon : 'gift';

  const badge = cleanText(src.badge !== undefined ? src.badge : (base.badge ?? ''), '', 80);
  const headline = cleanText(src.headline !== undefined ? src.headline : (base.headline ?? ''), '', 160);
  const highlightText = cleanText(src.highlightText !== undefined ? src.highlightText : (base.highlightText ?? ''), '', 80);
  const subtext = cleanText(src.subtext !== undefined ? src.subtext : (base.subtext ?? ''), '', 400);
  const footerNote = cleanText(src.footerNote !== undefined ? src.footerNote : (base.footerNote ?? ''), '', 200);
  const ctaText = cleanText(src.ctaText !== undefined ? src.ctaText : (base.ctaText ?? ''), '', 60);
  const ctaSubtext = cleanText(src.ctaSubtext !== undefined ? src.ctaSubtext : (base.ctaSubtext ?? ''), '', 120);
  const secondaryCtaText = cleanText(src.secondaryCtaText !== undefined ? src.secondaryCtaText : (base.secondaryCtaText ?? ''), '', 60);

  const ctaLinkCheck = validateSafePopupLink(
    src.ctaLink !== undefined ? src.ctaLink : (base.ctaLink ?? '/shop'),
    'CTA Link'
  );
  if (!ctaLinkCheck.valid) {
    errors.push({ field: 'ctaLink', message: ctaLinkCheck.error || 'Invalid CTA Link.' });
  }

  const secondaryCtaLinkCheck = validateSafePopupLink(
    src.secondaryCtaLink !== undefined ? src.secondaryCtaLink : (base.secondaryCtaLink ?? ''),
    'Secondary CTA Link'
  );
  if (!secondaryCtaLinkCheck.valid) {
    errors.push({ field: 'secondaryCtaLink', message: secondaryCtaLinkCheck.error || 'Invalid Secondary CTA Link.' });
  }

  const bannerImageCheck = validateSafePopupImageUrl(
    src.bannerImage !== undefined ? src.bannerImage : (base.bannerImage ?? ''),
    'Banner Image URL'
  );
  if (!bannerImageCheck.valid) {
    errors.push({ field: 'bannerImage', message: bannerImageCheck.error || 'Invalid Banner Image URL.' });
  }

  const bannerLinkCheck = validateSafePopupLink(
    src.bannerLink !== undefined ? src.bannerLink : (base.bannerLink ?? ''),
    'Banner Redirect Link'
  );
  if (!bannerLinkCheck.valid) {
    errors.push({ field: 'bannerLink', message: bannerLinkCheck.error || 'Invalid Banner Redirect Link.' });
  }

  const bannerAlt = cleanText(src.bannerAlt !== undefined ? src.bannerAlt : (base.bannerAlt ?? 'Special Store Offer'), 'Special Store Offer', 160);
  const rawFit = src.bannerFit !== undefined ? src.bannerFit : (base.bannerFit || 'cover');
  const bannerFit: 'cover' | 'contain' = VALID_BANNER_FITS.has(rawFit) ? rawFit : 'cover';

  const rawBannerMode = src.bannerMode !== undefined ? src.bannerMode : (base.bannerMode || 'full');
  const bannerMode: WelcomePopupBannerMode = VALID_BANNER_MODES.has(rawBannerMode) ? rawBannerMode : 'full';

  const showDontShowAgain =
    typeof src.showDontShowAgain === 'boolean'
      ? src.showDontShowAgain
      : typeof base.showDontShowAgain === 'boolean'
        ? base.showDontShowAgain
        : true;
  const dontShowAgainText = cleanText(
    src.dontShowAgainText !== undefined ? src.dontShowAgainText : (base.dontShowAgainText ?? "Don't show again"),
    "Don't show again",
    60
  );
  const rawDontShowBg = src.dontShowAgainBgColor !== undefined ? src.dontShowAgainBgColor : (base.dontShowAgainBgColor || '#f97316');
  const dontShowAgainBgColor =
    typeof rawDontShowBg === 'string' && HEX_COLOR_REGEX.test(rawDontShowBg.trim()) ? rawDontShowBg.trim() : '#f97316';
  const dontShowAgainHours = clampNumber(
    src.dontShowAgainHours !== undefined ? src.dontShowAgainHours : (base.dontShowAgainHours ?? 1),
    1,
    1,
    720,
    true
  );

  // Product Grid (up to 6 items)
  const rawGrid = Array.isArray(src.productGrid)
    ? src.productGrid
    : Array.isArray(base.productGrid)
      ? base.productGrid
      : [];
  const productGrid: WelcomePopupProductItem[] = [];
  rawGrid.slice(0, 6).forEach((item: any, idx: number) => {
    if (!item || typeof item !== 'object') return;
    const imgCheck = validateSafePopupImageUrl(item.image ?? '', `Product #${idx + 1} Image`);
    if (!imgCheck.valid) {
      errors.push({ field: `productGrid.${idx}.image`, message: imgCheck.error || `Invalid image for item #${idx + 1}.` });
    }
    const linkCheck = validateSafePopupLink(item.link ?? '', `Product #${idx + 1} Link`);
    if (!linkCheck.valid) {
      errors.push({ field: `productGrid.${idx}.link`, message: linkCheck.error || `Invalid link for item #${idx + 1}.` });
    }
    productGrid.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `item-${idx + 1}`,
      image: imgCheck.valid ? imgCheck.value : '',
      title: cleanText(item.title ?? '', '', 120),
      link: linkCheck.valid ? linkCheck.value : '',
      badge: cleanText(item.badge ?? '', '', 32) || undefined,
    });
  });

  // Styling
  const stSrc = src.styling && typeof src.styling === 'object' ? src.styling : {};
  const stBase = base.styling && typeof base.styling === 'object' ? base.styling : DEFAULT_WELCOME_POPUP_SETTINGS.styling;
  const rawAccent = stSrc.accentColor !== undefined ? stSrc.accentColor : (stBase.accentColor || '#0160FD');
  let accentColor = '#0160FD';
  if (typeof rawAccent === 'string' && HEX_COLOR_REGEX.test(rawAccent.trim())) {
    accentColor = rawAccent.trim();
  } else if (stSrc.accentColor !== undefined) {
    errors.push({ field: 'styling.accentColor', message: 'Accent color must be a valid 6-digit hex color (e.g. #0160FD).' });
  }
  const styling = {
    accentColor,
    buttonStyle: VALID_BUTTON_STYLES.has(stSrc.buttonStyle) ? stSrc.buttonStyle : (VALID_BUTTON_STYLES.has(stBase.buttonStyle) ? stBase.buttonStyle : 'solid'),
    borderRadius: VALID_RADII.has(stSrc.borderRadius) ? stSrc.borderRadius : (VALID_RADII.has(stBase.borderRadius) ? stBase.borderRadius : '2xl'),
    overlayOpacity: clampNumber(stSrc.overlayOpacity !== undefined ? stSrc.overlayOpacity : (stBase.overlayOpacity ?? 50), 50, 10, 90, true),
    animationType: VALID_ANIMATIONS.has(stSrc.animationType) ? stSrc.animationType : (VALID_ANIMATIONS.has(stBase.animationType) ? stBase.animationType : 'scale-up'),
    size: VALID_SIZES.has(stSrc.size) ? stSrc.size : (VALID_SIZES.has(stBase.size) ? stBase.size : 'md'),
  };

  // Timer
  const tmSrc = src.timer && typeof src.timer === 'object' ? src.timer : {};
  const tmBase = base.timer && typeof base.timer === 'object' ? base.timer : DEFAULT_WELCOME_POPUP_SETTINGS.timer;
  const timer = {
    durationSeconds: clampNumber(tmSrc.durationSeconds !== undefined ? tmSrc.durationSeconds : (tmBase.durationSeconds ?? 8), 8, 3, 60, true),
    delaySeconds: clampNumber(tmSrc.delaySeconds !== undefined ? tmSrc.delaySeconds : (tmBase.delaySeconds ?? 1.5), 1.5, 0, 30, false),
    showProgressBar:
      typeof tmSrc.showProgressBar === 'boolean'
        ? tmSrc.showProgressBar
        : typeof tmBase.showProgressBar === 'boolean'
          ? tmBase.showProgressBar
          : true,
  };

  // Rules & Schedule
  const rlSrc = src.rules && typeof src.rules === 'object' ? src.rules : {};
  const rlBase = base.rules && typeof base.rules === 'object' ? base.rules : DEFAULT_WELCOME_POPUP_SETTINGS.rules;
  const rawStartDate = rlSrc.startDate !== undefined ? rlSrc.startDate : (rlBase.startDate ?? null);
  const rawEndDate = rlSrc.endDate !== undefined ? rlSrc.endDate : (rlBase.endDate ?? null);
  const startDate = typeof rawStartDate === 'string' && rawStartDate.trim() ? rawStartDate.trim().slice(0, 40) : null;
  const endDate = typeof rawEndDate === 'string' && rawEndDate.trim() ? rawEndDate.trim().slice(0, 40) : null;

  const startMs = parsePopupScheduleMs(startDate);
  const endMs = parsePopupScheduleMs(endDate);
  if (startDate && startMs === null) {
    errors.push({ field: 'rules.startDate', message: 'Invalid schedule Start Date.' });
  }
  if (endDate && endMs === null) {
    errors.push({ field: 'rules.endDate', message: 'Invalid schedule End Date.' });
  }
  if (startMs !== null && endMs !== null && endMs < startMs) {
    errors.push({ field: 'rules.endDate', message: 'End Date & Time must be after Start Date & Time.' });
  }

  const rules = {
    frequency: VALID_FREQUENCIES.has(rlSrc.frequency) ? rlSrc.frequency : (VALID_FREQUENCIES.has(rlBase.frequency) ? rlBase.frequency : 'first_visit_only'),
    hoursInterval: clampNumber(rlSrc.hoursInterval !== undefined ? rlSrc.hoursInterval : (rlBase.hoursInterval ?? 24), 24, 1, 720, true),
    targetPages: VALID_TARGET_PAGES.has(rlSrc.targetPages) ? rlSrc.targetPages : (VALID_TARGET_PAGES.has(rlBase.targetPages) ? rlBase.targetPages : 'home_only'),
    targetDevices: VALID_TARGET_DEVICES.has(rlSrc.targetDevices) ? rlSrc.targetDevices : (VALID_TARGET_DEVICES.has(rlBase.targetDevices) ? rlBase.targetDevices : 'all'),
    startDate,
    endDate,
  };

  const sanitized: WelcomePopupSettings = {
    id: 'default',
    isEnabled,
    popupType,
    version,
    icon,
    badge,
    headline,
    highlightText,
    subtext,
    footerNote,
    ctaText,
    ctaLink: ctaLinkCheck.valid ? ctaLinkCheck.value : '/shop',
    ctaSubtext,
    secondaryCtaText,
    secondaryCtaLink: secondaryCtaLinkCheck.valid ? secondaryCtaLinkCheck.value : '',
    bannerImage: bannerImageCheck.valid ? bannerImageCheck.value : '',
    bannerAlt,
    bannerFit,
    bannerLink: bannerLinkCheck.valid ? bannerLinkCheck.value : '',
    bannerMode,
    showDontShowAgain,
    dontShowAgainText,
    dontShowAgainBgColor,
    dontShowAgainHours,
    productGrid,
    styling,
    timer,
    rules,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : base.updatedAt,
  };

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

export function sanitizeWelcomePopupForDisplay(raw: unknown): WelcomePopupSettings {
  return validateAndNormalizeWelcomePopup(raw).sanitized;
}
