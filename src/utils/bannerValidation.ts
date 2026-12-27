import type { Banner } from '../types';

export const BANNER_ID_MAX_LEN = 120;
export const BANNER_TITLE_MAX_LEN = 160;
export const BANNER_SUBTITLE_MAX_LEN = 200;
export const BANNER_DESCRIPTION_MAX_LEN = 500;
export const BANNER_BADGE_MAX_LEN = 60;
export const BANNER_BUTTON_TEXT_MAX_LEN = 60;
export const BANNER_IMAGE_URL_MAX_LEN = 2048;
export const BANNER_LINK_URL_MAX_LEN = 1024;
export const BANNER_MAX_DISPLAY_ORDER = 100000;
export const BANNER_MAX_REORDER_ITEMS = 200;
export const BANNER_MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB (matches UPLOAD_FOLDER_RULES['uniqdrop_banners'])
export const DEFAULT_BANNER_OBJECT_POSITION = 'center 50%';

export const BANNER_ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

const UNSAFE_PROTOCOL_RE = /^\s*(javascript|data|vbscript|file|blob):/i;
const OBJECT_POSITION_RE = /^(left|center|right|(\d{1,3})%)\s+(top|center|bottom|(\d{1,3})%)$/i;

function stripSingleLine(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripMultiline(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

export function sanitizeBannerObjectPosition(
  raw: unknown,
  options?: { allowLegacyHomeHero?: boolean }
): string | null {
  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_BANNER_OBJECT_POSITION;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return DEFAULT_BANNER_OBJECT_POSITION;
  if (options?.allowLegacyHomeHero && trimmed.toLowerCase() === 'home_hero') {
    return DEFAULT_BANNER_OBJECT_POSITION;
  }
  const match = OBJECT_POSITION_RE.exec(trimmed);
  if (!match) return null;

  const xPct = match[2] !== undefined ? Number(match[2]) : null;
  const yPct = match[4] !== undefined ? Number(match[4]) : null;
  if (xPct !== null && (xPct < 0 || xPct > 100)) return null;
  if (yPct !== null && (yPct < 0 || yPct > 100)) return null;

  return `${match[1].toLowerCase()} ${match[3].toLowerCase()}`;
}

export function validateBannerImageUrl(
  raw: unknown,
  options: { required: boolean; label?: string }
): { valid: true; value: string; error?: string } | { valid: false; error: string; value?: undefined } {
  const label = options.label || 'Banner image URL';
  if (raw === undefined || raw === null || raw === '') {
    if (options.required) {
      return { valid: false, error: `${label} is required.` };
    }
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, error: `${label} must be a valid URL string.` };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    if (options.required) {
      return { valid: false, error: `${label} is required.` };
    }
    return { valid: true, value: '' };
  }

  if (trimmed.length > BANNER_IMAGE_URL_MAX_LEN) {
    return { valid: false, error: `${label} is too long (max ${BANNER_IMAGE_URL_MAX_LEN} characters).` };
  }
  if (/[\u0000-\u001F\u007F\s]/.test(trimmed)) {
    return { valid: false, error: `${label} contains invalid whitespace or control characters.` };
  }
  if (UNSAFE_PROTOCOL_RE.test(trimmed)) {
    return {
      valid: false,
      error: `${label} must be a hosted HTTPS/HTTP image URL (raw base64 data URLs and script schemes are not allowed).`,
    };
  }
  if (trimmed.startsWith('//') || trimmed.includes('\\')) {
    return { valid: false, error: `${label} must not use protocol-relative or backslash paths.` };
  }

  // Block SVG URLs as defense-in-depth (matches /api/upload SVG block)
  if (/\.svg(?:[?#]|$)/i.test(trimmed)) {
    return { valid: false, error: `${label} cannot be an SVG image. Use JPG, PNG, WebP, GIF, or AVIF.` };
  }

  if (trimmed.startsWith('/')) {
    return { valid: true, value: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: `${label} must use https:// or http://.` };
    }
    if (!parsed.hostname) {
      return { valid: false, error: `${label} must include a valid host.` };
    }
    return { valid: true, value: trimmed };
  } catch {
    return { valid: false, error: `${label} must be a valid https://, http://, or relative /path URL.` };
  }
}

export function validateBannerLinkUrl(
  raw: unknown
): { valid: true; value: string; error?: string } | { valid: false; error: string; value?: undefined } {
  if (raw === undefined || raw === null) {
    return { valid: true, value: 'none' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Destination link must be a string.' };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'none' || trimmed === '#' || trimmed === 'disabled') {
    return { valid: true, value: 'none' };
  }
  if (trimmed.length > BANNER_LINK_URL_MAX_LEN) {
    return { valid: false, error: `Destination link is too long (max ${BANNER_LINK_URL_MAX_LEN} characters).` };
  }
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return { valid: false, error: 'Destination link contains invalid control characters.' };
  }
  if (UNSAFE_PROTOCOL_RE.test(trimmed)) {
    return { valid: false, error: 'Destination link uses a disallowed URL scheme.' };
  }
  if (trimmed.startsWith('//') || trimmed.includes('\\')) {
    return { valid: false, error: 'Destination link must not be a protocol-relative URL.' };
  }

  if (trimmed.startsWith('/')) {
    return { valid: true, value: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: 'External destination link must use https:// or http://.' };
    }
    return { valid: true, value: trimmed };
  } catch {
    return {
      valid: false,
      error: 'Destination link must be "none", an internal path starting with "/", or a valid https:// URL.',
    };
  }
}

export function parseBannerDisplayOrder(
  raw: unknown,
  fallback: number
): { valid: true; value: number; error?: string } | { valid: false; error: string; value?: undefined } {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, value: Math.max(0, Math.min(BANNER_MAX_DISPLAY_ORDER, Math.floor(fallback))) };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > BANNER_MAX_DISPLAY_ORDER) {
    return {
      valid: false,
      error: `Display order must be a whole number between 0 and ${BANNER_MAX_DISPLAY_ORDER}.`,
    };
  }
  return { valid: true, value: num };
}

export function validateBannerUploadFile(file: {
  type?: string;
  size?: number;
  name?: string;
}): { valid: true; error?: string } | { valid: false; error: string } {
  const mime = String(file?.type || '').trim().toLowerCase();
  const name = String(file?.name || '').trim().toLowerCase();
  if (mime === 'image/svg+xml' || name.endsWith('.svg')) {
    return { valid: false, error: 'SVG files are not allowed for banners. Please upload JPG, PNG, WebP, GIF, or AVIF.' };
  }
  if (mime && !(BANNER_ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
    return { valid: false, error: `Unsupported image format (${mime}). Allowed: JPG, PNG, WebP, GIF, AVIF.` };
  }
  const size = Number(file?.size || 0);
  if (!Number.isFinite(size) || size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }
  if (size > BANNER_MAX_UPLOAD_BYTES) {
    return { valid: false, error: 'Banner image exceeds the 8 MB maximum file size limit.' };
  }
  return { valid: true };
}

export interface ValidatedBannerCreateData {
  title: string;
  subtitle: string;
  description: string;
  badge?: string;
  image: string;
  imageUrl: string;
  mobileImageUrl?: string;
  buttonText: string;
  buttonLink: string;
  objectPosition: string;
  position: string;
  displayOrder: number;
  isActive: boolean;
  isDeleted: false;
}

export function validateBannerCreateInput(
  body: unknown,
  nextDisplayOrder = 1
): { valid: true; data: ValidatedBannerCreateData; error?: string } | { valid: false; error: string; data?: undefined } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid banner payload.' };
  }
  const rec = body as Record<string, unknown>;

  if (rec.isDeleted === true) {
    return { valid: false, error: 'Cannot create a banner in deleted state.' };
  }

  const rawImage = rec.image ?? rec.imageUrl ?? rec.image_url;
  const imgCheck = validateBannerImageUrl(rawImage, { required: true, label: 'Desktop banner image URL' });
  if (!imgCheck.valid) return { valid: false, error: imgCheck.error };

  const rawMobile = rec.mobileImageUrl ?? rec.mobile_image_url;
  const mobileCheck = validateBannerImageUrl(rawMobile, { required: false, label: 'Mobile banner image URL' });
  if (!mobileCheck.valid) return { valid: false, error: mobileCheck.error };

  const rawLink = rec.buttonLink ?? rec.linkUrl ?? rec.link_url;
  const linkCheck = validateBannerLinkUrl(rawLink);
  if (!linkCheck.valid) return { valid: false, error: linkCheck.error };

  const rawPos = rec.objectPosition ?? rec.position;
  const cleanPos = sanitizeBannerObjectPosition(rawPos, { allowLegacyHomeHero: true });
  if (!cleanPos) {
    return {
      valid: false,
      error: 'Invalid image focal position. Expected format like "center 50%" or "center top".',
    };
  }

  const orderCheck = parseBannerDisplayOrder(rec.displayOrder ?? rec.display_order, nextDisplayOrder);
  if (!orderCheck.valid) return { valid: false, error: orderCheck.error };

  const title = typeof rec.title === 'string' ? stripSingleLine(rec.title) : '';
  if (title.length > BANNER_TITLE_MAX_LEN) {
    return { valid: false, error: `Banner title must be ${BANNER_TITLE_MAX_LEN} characters or fewer.` };
  }

  const subtitle = typeof rec.subtitle === 'string' ? stripSingleLine(rec.subtitle) : '';
  if (subtitle.length > BANNER_SUBTITLE_MAX_LEN) {
    return { valid: false, error: `Banner subtitle must be ${BANNER_SUBTITLE_MAX_LEN} characters or fewer.` };
  }

  const description = typeof rec.description === 'string' ? stripMultiline(rec.description) : '';
  if (description.length > BANNER_DESCRIPTION_MAX_LEN) {
    return { valid: false, error: `Banner description must be ${BANNER_DESCRIPTION_MAX_LEN} characters or fewer.` };
  }

  const rawBadge = typeof rec.badge === 'string' ? stripSingleLine(rec.badge) : '';
  if (rawBadge.length > BANNER_BADGE_MAX_LEN) {
    return { valid: false, error: `Banner badge must be ${BANNER_BADGE_MAX_LEN} characters or fewer.` };
  }

  const rawBtnText = typeof rec.buttonText === 'string' ? stripSingleLine(rec.buttonText) : 'Shop Now';
  const buttonText = (rawBtnText || 'Shop Now').slice(0, BANNER_BUTTON_TEXT_MAX_LEN);

  const isActive = rec.isActive !== undefined ? Boolean(rec.isActive) : true;

  return {
    valid: true,
    data: {
      title,
      subtitle,
      description,
      badge: rawBadge || undefined,
      image: imgCheck.value,
      imageUrl: imgCheck.value,
      mobileImageUrl: mobileCheck.value || undefined,
      buttonText,
      buttonLink: linkCheck.value,
      objectPosition: cleanPos,
      position: cleanPos,
      displayOrder: orderCheck.value,
      isActive,
      isDeleted: false,
    },
  };
}

export function validateBannerUpdateInput(
  body: unknown,
  existing: Banner
): { valid: true; data: Banner; error?: string } | { valid: false; error: string; data?: undefined } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid banner update payload.' };
  }
  const rec = body as Record<string, unknown>;

  // Block privilege escalation: cannot soft-delete a banner through PUT (requires DELETE + marketing:delete)
  if (rec.isDeleted === true || rec.is_deleted === true) {
    return { valid: false, error: 'Use DELETE /api/banners/:id to delete a banner.' };
  }

  let nextImage = existing.image || existing.imageUrl || '';
  if ('image' in rec || 'imageUrl' in rec || 'image_url' in rec) {
    const rawImage = rec.image ?? rec.imageUrl ?? rec.image_url;
    const imgCheck = validateBannerImageUrl(rawImage, { required: true, label: 'Desktop banner image URL' });
    if (!imgCheck.valid) return { valid: false, error: imgCheck.error };
    nextImage = imgCheck.value;
  }

  let nextMobileImage: string | undefined = existing.mobileImageUrl || undefined;
  if ('mobileImageUrl' in rec || 'mobile_image_url' in rec) {
    const rawMobile = 'mobileImageUrl' in rec ? rec.mobileImageUrl : rec.mobile_image_url;
    const mobileCheck = validateBannerImageUrl(rawMobile, { required: false, label: 'Mobile banner image URL' });
    if (!mobileCheck.valid) return { valid: false, error: mobileCheck.error };
    nextMobileImage = mobileCheck.value || undefined;
  }

  let nextLink = existing.buttonLink || 'none';
  if ('buttonLink' in rec || 'linkUrl' in rec || 'link_url' in rec) {
    const rawLink = 'buttonLink' in rec ? rec.buttonLink : ('linkUrl' in rec ? rec.linkUrl : rec.link_url);
    const linkCheck = validateBannerLinkUrl(rawLink);
    if (!linkCheck.valid) return { valid: false, error: linkCheck.error };
    nextLink = linkCheck.value;
  }

  let nextPosition =
    sanitizeBannerObjectPosition(existing.objectPosition || existing.position, { allowLegacyHomeHero: true }) ||
    DEFAULT_BANNER_OBJECT_POSITION;
  if ('objectPosition' in rec || 'position' in rec) {
    const rawPos = 'objectPosition' in rec ? rec.objectPosition : rec.position;
    const cleanPos = sanitizeBannerObjectPosition(rawPos, { allowLegacyHomeHero: true });
    if (!cleanPos) {
      return {
        valid: false,
        error: 'Invalid image focal position. Expected format like "center 50%" or "center top".',
      };
    }
    nextPosition = cleanPos;
  }

  let nextOrder = Number.isFinite(Number(existing.displayOrder)) ? Math.max(0, Math.floor(Number(existing.displayOrder))) : 0;
  if ('displayOrder' in rec || 'display_order' in rec) {
    const rawOrder = 'displayOrder' in rec ? rec.displayOrder : rec.display_order;
    const orderCheck = parseBannerDisplayOrder(rawOrder, nextOrder);
    if (!orderCheck.valid) return { valid: false, error: orderCheck.error };
    nextOrder = orderCheck.value;
  }

  let nextTitle = existing.title || '';
  if ('title' in rec) {
    if (rec.title !== null && rec.title !== undefined && typeof rec.title !== 'string') {
      return { valid: false, error: 'Banner title must be a string.' };
    }
    nextTitle = typeof rec.title === 'string' ? stripSingleLine(rec.title) : '';
    if (nextTitle.length > BANNER_TITLE_MAX_LEN) {
      return { valid: false, error: `Banner title must be ${BANNER_TITLE_MAX_LEN} characters or fewer.` };
    }
  }

  let nextSubtitle = existing.subtitle || '';
  if ('subtitle' in rec) {
    if (rec.subtitle !== null && rec.subtitle !== undefined && typeof rec.subtitle !== 'string') {
      return { valid: false, error: 'Banner subtitle must be a string.' };
    }
    nextSubtitle = typeof rec.subtitle === 'string' ? stripSingleLine(rec.subtitle) : '';
    if (nextSubtitle.length > BANNER_SUBTITLE_MAX_LEN) {
      return { valid: false, error: `Banner subtitle must be ${BANNER_SUBTITLE_MAX_LEN} characters or fewer.` };
    }
  }

  let nextDescription = existing.description || '';
  if ('description' in rec) {
    if (rec.description !== null && rec.description !== undefined && typeof rec.description !== 'string') {
      return { valid: false, error: 'Banner description must be a string.' };
    }
    nextDescription = typeof rec.description === 'string' ? stripMultiline(rec.description) : '';
    if (nextDescription.length > BANNER_DESCRIPTION_MAX_LEN) {
      return { valid: false, error: `Banner description must be ${BANNER_DESCRIPTION_MAX_LEN} characters or fewer.` };
    }
  }

  let nextBadge: string | undefined = existing.badge || undefined;
  if ('badge' in rec) {
    if (rec.badge !== null && rec.badge !== undefined && typeof rec.badge !== 'string') {
      return { valid: false, error: 'Banner badge must be a string.' };
    }
    const cleanBadge = typeof rec.badge === 'string' ? stripSingleLine(rec.badge) : '';
    if (cleanBadge.length > BANNER_BADGE_MAX_LEN) {
      return { valid: false, error: `Banner badge must be ${BANNER_BADGE_MAX_LEN} characters or fewer.` };
    }
    nextBadge = cleanBadge || undefined;
  }

  let nextButtonText = existing.buttonText || 'Shop Now';
  if ('buttonText' in rec) {
    if (rec.buttonText !== null && rec.buttonText !== undefined && typeof rec.buttonText !== 'string') {
      return { valid: false, error: 'Button text must be a string.' };
    }
    const cleanBtn = typeof rec.buttonText === 'string' ? stripSingleLine(rec.buttonText) : '';
    nextButtonText = (cleanBtn || 'Shop Now').slice(0, BANNER_BUTTON_TEXT_MAX_LEN);
  }

  const nextIsActive =
    'isActive' in rec
      ? Boolean(rec.isActive)
      : 'is_active' in rec
      ? Boolean(rec.is_active)
      : existing.isActive !== false;

  return {
    valid: true,
    data: {
      id: existing.id,
      title: nextTitle,
      subtitle: nextSubtitle,
      description: nextDescription,
      badge: nextBadge,
      image: nextImage,
      imageUrl: nextImage,
      mobileImageUrl: nextMobileImage,
      buttonText: nextButtonText,
      buttonLink: nextLink,
      objectPosition: nextPosition,
      position: nextPosition,
      displayOrder: nextOrder,
      isActive: nextIsActive,
      isDeleted: false,
    },
  };
}

export function validateBannerReorderInput(
  body: unknown
):
  | { valid: true; items: Array<{ id: string; displayOrder: number }>; error?: string }
  | { valid: false; error: string; items?: undefined } {
  const rawItems =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>).items
      : null;

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { valid: false, error: 'Reorder payload must include a non-empty items array.' };
  }
  if (rawItems.length > BANNER_MAX_REORDER_ITEMS) {
    return { valid: false, error: `Cannot reorder more than ${BANNER_MAX_REORDER_ITEMS} banners at once.` };
  }

  const seenIds = new Set<string>();
  const items: Array<{ id: string; displayOrder: number }> = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { valid: false, error: 'Each reorder entry must be an object with id and displayOrder.' };
    }
    const rec = entry as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    if (!id || id.length > BANNER_ID_MAX_LEN) {
      return { valid: false, error: 'Each reorder entry must have a valid banner id.' };
    }
    if (seenIds.has(id)) {
      return { valid: false, error: `Duplicate banner id "${id}" in reorder request.` };
    }
    const orderCheck = parseBannerDisplayOrder(rec.displayOrder, -1);
    if (!orderCheck.valid || rec.displayOrder === undefined || rec.displayOrder === null || rec.displayOrder === '') {
      return { valid: false, error: `Invalid displayOrder for banner "${id}".` };
    }
    seenIds.add(id);
    items.push({ id, displayOrder: orderCheck.value });
  }

  return { valid: true, items };
}

export function sanitizeImportedBanners(raw: unknown): Banner[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const sanitized: Banner[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (rec.isDeleted === true || rec.is_deleted === true) continue;

    const rawId = typeof rec.id === 'string' ? stripSingleLine(rec.id).slice(0, BANNER_ID_MAX_LEN) : '';
    const id = rawId || `ban-import-${i + 1}`;
    if (seen.has(id)) continue;

    const validated = validateBannerCreateInput(rec, i + 1);
    if (!validated.valid) continue;

    seen.add(id);
    sanitized.push({
      id,
      ...validated.data,
    });
  }

  return sanitized.sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
}
