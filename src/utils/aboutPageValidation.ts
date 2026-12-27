import {
  AboutPageFeature,
  AboutPageSectionKey,
  AboutPageSectionVisibility,
  AboutPageSettings,
  AboutPageStat,
  AboutPageStep,
  AboutPageTrustItem,
} from '../types';
import { DEFAULT_ABOUT_PAGE } from '../data/initialData';

/**
 * Single source of truth for the About Us page data contract.
 * Shared by the storefront (render-time normalization), the admin editor
 * (save-time normalization) and the API server (request validation), so the
 * three layers can never drift apart.
 */

export const ABOUT_SECTION_KEYS: AboutPageSectionKey[] = [
  'hero',
  'trustBar',
  'story',
  'whyChoose',
  'steps',
  'promise',
  'cta',
];

/** Icon keys understood by the storefront renderer (see aboutIcons.tsx). */
export const ABOUT_ICON_KEYS = [
  'shield',
  'diamond',
  'truck',
  'support',
  'cash',
  'wallet',
  'card',
  'gift',
  'star',
  'heart',
  'clock',
  'refresh',
  'lock',
  'package',
  'sparkles',
  'thumbsup',
] as const;

export type AboutIconKey = (typeof ABOUT_ICON_KEYS)[number];

export const ABOUT_LIMITS = {
  trustItems: { min: 0, max: 6 },
  storyStats: { min: 0, max: 4 },
  features: { min: 0, max: 8 },
  steps: { min: 0, max: 6 },
  promiseItems: { min: 0, max: 6 },
  shortText: 120,
  title: 160,
  paragraph: 1200,
  statValue: 16,
  url: 2048,
} as const;

const ICON_ALIASES: Record<string, AboutIconKey> = {
  gem: 'diamond',
  delivery: 'truck',
  headset: 'support',
  headphones: 'support',
  money: 'cash',
  banknote: 'cash',
  creditcard: 'card',
};

export const normalizeAboutIcon = (raw: unknown, fallback: AboutIconKey = 'shield'): AboutIconKey => {
  if (typeof raw !== 'string') return fallback;
  const key = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if ((ABOUT_ICON_KEYS as readonly string[]).includes(key)) return key as AboutIconKey;
  return ICON_ALIASES[key] || fallback;
};

// Strip ASCII control characters (keeps \n and \t for paragraphs).
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const cleanText = (raw: unknown, maxLen: number, multiline = false): string => {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  let value = String(raw).replace(CONTROL_CHARS, '');
  value = multiline ? value.replace(/\r\n?/g, '\n') : value.replace(/[\r\n\t]+/g, ' ');
  return value.trim().slice(0, maxLen);
};

/**
 * Accepts absolute https:// URLs (plus http://localhost for local dev) and
 * sanitized same-origin root-relative paths. Rejects javascript:, data:,
 * mixed-content http:// external URLs, protocol-relative //, whitespace, and path traversal.
 */
export const isSafeAboutImageUrl = (raw: string): boolean => {
  if (!raw) return true;
  if (raw.length > ABOUT_LIMITS.url) return false;
  if (/[\s\u0000-\u001F\u007F\\]/.test(raw)) return false;
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return !raw.includes('..');
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    if (parsed.protocol === 'http:') {
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
};

// Deterministic fallback ids keep React keys stable across renders.
const cleanId = (raw: unknown, prefix: string, index: number, seen: Set<string>): string => {
  let id = typeof raw === 'string' ? raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
  if (!id || seen.has(id)) {
    let n = index + 1;
    id = `${prefix}-${n}`;
    while (seen.has(id)) id = `${prefix}-${++n}`;
  }
  seen.add(id);
  return id;
};

/** Collision-resistant id for items created in the admin editor. */
export const createAboutItemId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const asArray = (raw: unknown): unknown[] | null => (Array.isArray(raw) ? raw : null);

export interface AboutPageValidationError {
  field: string;
  message: string;
}

export interface AboutPageValidationResult {
  valid: boolean;
  errors: AboutPageValidationError[];
  sanitized: AboutPageSettings;
}

/**
 * Validates and sanitizes an About Us payload.
 * - Unknown keys are dropped.
 * - Missing keys inherit DEFAULT_ABOUT_PAGE (backward compatible with older saves).
 * - Explicitly empty lists are preserved (an admin can intentionally clear a list).
 */
export function validateAboutPage(raw: unknown): AboutPageValidationResult {
  const errors: AboutPageValidationError[] = [];
  const src: Record<string, any> = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as any) : {};
  const D = DEFAULT_ABOUT_PAGE;

  const text = (key: keyof AboutPageSettings, maxLen: number, multiline = false): string => {
    if (!(key in src) || src[key] === null || src[key] === undefined) return (D[key] as string) || '';
    return cleanText(src[key], maxLen, multiline);
  };

  const image = (key: 'heroImage' | 'storyImage' | 'promiseIcon', label: string): string => {
    const value = typeof src[key] === 'string' ? src[key].trim() : '';
    if (!isSafeAboutImageUrl(value)) {
      errors.push({ field: key, message: `${label} must be an https:// image URL or uploaded image.` });
      return '';
    }
    return value;
  };

  const list = <T>(
    key: 'trustItems' | 'storyStats' | 'features' | 'steps',
    label: string,
    mapItem: (item: Record<string, any>, index: number, seen: Set<string>) => T | null
  ): T[] => {
    const arr = asArray(src[key]);
    if (!arr) return JSON.parse(JSON.stringify(D[key] || []));
    const limit = ABOUT_LIMITS[key].max;
    if (arr.length > limit) {
      errors.push({ field: key, message: `${label} supports at most ${limit} items.` });
    }
    const seen = new Set<string>();
    return arr
      .slice(0, limit)
      .map((item, index) => (item && typeof item === 'object' ? mapItem(item as Record<string, any>, index, seen) : null))
      .filter((item): item is T => item !== null);
  };

  const sections: AboutPageSectionVisibility = {};
  const rawSections = src.sections && typeof src.sections === 'object' ? src.sections : {};
  ABOUT_SECTION_KEYS.forEach((key) => {
    sections[key] = rawSections[key] !== false;
  });

  const trustItems = list<AboutPageTrustItem>('trustItems', 'Trust bar', (item, i, seen) => {
    const label = cleanText(item.label, ABOUT_LIMITS.shortText);
    if (!label) return null;
    return { id: cleanId(item.id, 'trust', i, seen), icon: normalizeAboutIcon(item.icon), label };
  });

  const storyStats = list<AboutPageStat>('storyStats', 'Story stats', (item, i, seen) => {
    const value = cleanText(item.value, ABOUT_LIMITS.statValue);
    const label = cleanText(item.label, ABOUT_LIMITS.shortText);
    if (!value && !label) return null;
    return { id: cleanId(item.id, 'stat', i, seen), value, label };
  });

  const features = list<AboutPageFeature>('features', 'Feature cards', (item, i, seen) => {
    const title = cleanText(item.title, ABOUT_LIMITS.shortText);
    const subtitle = cleanText(item.subtitle, ABOUT_LIMITS.title * 2);
    if (!title && !subtitle) return null;
    return { id: cleanId(item.id, 'feat', i, seen), icon: normalizeAboutIcon(item.icon), title, subtitle };
  });

  const steps = list<AboutPageStep>('steps', 'Steps', (item, i, seen) => {
    const title = cleanText(item.title, ABOUT_LIMITS.shortText);
    const subtitle = cleanText(item.subtitle, ABOUT_LIMITS.title * 2);
    if (!title && !subtitle) return null;
    return { id: cleanId(item.id, 'step', i, seen), title, subtitle };
  });

  let promiseItems: string[];
  const rawPromise = asArray(src.promiseItems);
  if (!rawPromise) {
    promiseItems = [...(D.promiseItems || [])];
  } else {
    if (rawPromise.length > ABOUT_LIMITS.promiseItems.max) {
      errors.push({ field: 'promiseItems', message: `Promise points support at most ${ABOUT_LIMITS.promiseItems.max} items.` });
    }
    promiseItems = rawPromise
      .slice(0, ABOUT_LIMITS.promiseItems.max)
      .map((item) => cleanText(item, ABOUT_LIMITS.shortText))
      .filter(Boolean);
  }

  const sanitized: AboutPageSettings = {
    sections,

    heroBadge: text('heroBadge', ABOUT_LIMITS.shortText),
    heroTitle: text('heroTitle', ABOUT_LIMITS.title),
    heroHighlightText: text('heroHighlightText', ABOUT_LIMITS.title),
    heroSubtitle: text('heroSubtitle', ABOUT_LIMITS.paragraph, true),
    heroBtnText: text('heroBtnText', ABOUT_LIMITS.shortText),
    heroImage: image('heroImage', 'Hero image'),

    trustItems,

    storyBadge: text('storyBadge', ABOUT_LIMITS.shortText),
    storyTitle: text('storyTitle', ABOUT_LIMITS.title, true),
    storyHighlightText: text('storyHighlightText', ABOUT_LIMITS.title),
    storyParagraph: text('storyParagraph', ABOUT_LIMITS.paragraph, true),
    storyImage: image('storyImage', 'Story image'),
    storyStats,

    whyChooseBadge: text('whyChooseBadge', ABOUT_LIMITS.shortText),
    whyChooseTitle: text('whyChooseTitle', ABOUT_LIMITS.title),
    whyChooseHighlightText: text('whyChooseHighlightText', ABOUT_LIMITS.title),
    features,

    stepsBadge: text('stepsBadge', ABOUT_LIMITS.shortText),
    stepsTitle: text('stepsTitle', ABOUT_LIMITS.title),
    steps,

    promiseBadge: text('promiseBadge', ABOUT_LIMITS.shortText),
    promiseTitle: text('promiseTitle', ABOUT_LIMITS.title, true),
    promiseDescription: text('promiseDescription', ABOUT_LIMITS.paragraph, true),
    promiseItems,
    promiseIcon: image('promiseIcon', 'Promise icon'),

    ctaTitle: text('ctaTitle', ABOUT_LIMITS.title),
    ctaSubtitle: text('ctaSubtitle', ABOUT_LIMITS.paragraph, true),
    ctaBtnText: text('ctaBtnText', ABOUT_LIMITS.shortText),
  };

  return { valid: errors.length === 0, errors, sanitized };
}

/** Lenient normalizer for rendering: never throws, always returns a complete object. */
export const normalizeAboutPage = (raw: unknown): AboutPageSettings => validateAboutPage(raw).sanitized;

/**
 * Picks the stored About Us object from any of the legacy storage locations
 * (dedicated column first, then the mirrored copies in JSON settings blobs).
 */
export const pickStoredAboutPage = (settings: any): AboutPageSettings | null => {
  if (!settings || typeof settings !== 'object') return null;
  const candidates = [
    settings.aboutPage,
    settings.about_page,
    settings.appearanceSettings?.aboutPage,
    settings.appearance_settings?.aboutPage,
    settings.legalPolicies?.aboutPage,
    settings.legal_policies?.aboutPage,
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate) && Object.keys(candidate).length > 0) {
      return candidate as AboutPageSettings;
    }
  }
  return null;
};

export const isAboutSectionVisible = (page: AboutPageSettings, key: AboutPageSectionKey): boolean =>
  page.sections?.[key] !== false;
