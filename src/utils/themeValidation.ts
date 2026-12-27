export interface ThemeColorValidationError {
  field: string;
  message: string;
}

export interface ThemeColorValidationResult {
  valid: boolean;
  errors: ThemeColorValidationError[];
  sanitized: Record<string, string>;
}

export type ThemeColorKey =
  | 'primaryColor'
  | 'secondaryColor'
  | 'accentColor'
  | 'dangerColor'
  | 'topbarBgColor'
  | 'topbarTextColor'
  | 'headerBgColor'
  | 'headerTextColor'
  | 'footerBgColor'
  | 'footerTextColor'
  | 'pageBgColor'
  | 'cardBgColor'
  | 'borderColor'
  | 'textColor'
  | 'textMutedColor';

export const THEME_COLOR_KEYS: readonly ThemeColorKey[] = [
  'primaryColor',
  'secondaryColor',
  'accentColor',
  'dangerColor',
  'topbarBgColor',
  'topbarTextColor',
  'headerBgColor',
  'headerTextColor',
  'footerBgColor',
  'footerTextColor',
  'pageBgColor',
  'cardBgColor',
  'borderColor',
  'textColor',
  'textMutedColor',
] as const;

export const THEME_COLOR_LABELS: Record<ThemeColorKey, string> = {
  primaryColor: 'Primary Brand',
  secondaryColor: 'Secondary Tone',
  accentColor: 'Accent & Success',
  dangerColor: 'Flash Sale & Deals',
  topbarBgColor: 'Top Bar Background',
  topbarTextColor: 'Top Bar Text & Icons',
  headerBgColor: 'Header Background',
  headerTextColor: 'Header Nav & Text',
  footerBgColor: 'Footer Background',
  footerTextColor: 'Footer Text & Links',
  pageBgColor: 'Page Canvas',
  cardBgColor: 'Card Surface',
  borderColor: 'Borders & Lines',
  textColor: 'Headings & Body Text',
  textMutedColor: 'Muted & Sub-Text',
};

export const DEFAULT_THEME_COLORS: Record<ThemeColorKey, string> = {
  primaryColor: '#0160fd',
  secondaryColor: '#0f172a',
  accentColor: '#10b981',
  dangerColor: '#e11d48',
  topbarBgColor: '#0052d4',
  topbarTextColor: '#ffffff',
  headerBgColor: '#ffffff',
  headerTextColor: '#0f172a',
  footerBgColor: '#0b1120',
  footerTextColor: '#cbd5e1',
  pageBgColor: '#f8fafc',
  cardBgColor: '#ffffff',
  borderColor: '#e2e8f0',
  textColor: '#0f172a',
  textMutedColor: '#64748b',
};

const HEX6_REGEX = /^#[0-9a-fA-F]{6}$/;
const HEX3_REGEX = /^#[0-9a-fA-F]{3}$/;

/**
 * Strictly validates and normalizes a CSS hex color (#RGB or #RRGGBB -> #rrggbb).
 * Rejects CSS functions, semicolons, named colors, url(), or arbitrary strings.
 */
export function normalizeHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (HEX6_REGEX.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (HEX3_REGEX.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

/**
 * Returns a safe 7-char hex string for <input type="color"> or CSS properties.
 */
export function safeHexOrFallback(raw: unknown, fallback: string): string {
  return normalizeHexColor(raw) || fallback;
}

/**
 * Validates any Theme color fields present in a settings payload.
 */
export function validateThemeColorFields(input: Record<string, any>): ThemeColorValidationResult {
  const errors: ThemeColorValidationError[] = [];
  const sanitized: Record<string, string> = {};

  for (const key of THEME_COLOR_KEYS) {
    if (key in input && input[key] !== undefined) {
      const normalized = normalizeHexColor(input[key]);
      if (!normalized) {
        errors.push({
          field: key,
          message: `${THEME_COLOR_LABELS[key]} must be a valid hex color (e.g. ${DEFAULT_THEME_COLORS[key].toUpperCase()}).`,
        });
      } else {
        sanitized[key] = normalized;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

function relativeLuminance(hex: string): number {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return 0;
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Calculates WCAG 2.1 contrast ratio (1 to 21) between two hex colors.
 */
export function getContrastRatio(bgHex: string, fgHex: string): number {
  const l1 = relativeLuminance(bgHex);
  const l2 = relativeLuminance(fgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
