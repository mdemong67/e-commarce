import type { CustomerReviewImage, Review, ReviewSettings } from '../types';

export const ALLOWED_REVIEW_STATUSES = ['Approved', 'Pending', 'Rejected'] as const;
export type ReviewStatusValue = (typeof ALLOWED_REVIEW_STATUSES)[number];

export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = {
  autoApprove: false,
  requireVerifiedPurchase: false,
  profanityFilterEnabled: true,
  bannedWords: ['fake', 'scam', 'fraud', 'cheat', 'bastard', 'butpar', 'foul'],
};

export const MAX_REVIEW_USER_NAME_LENGTH = 100;
export const MAX_REVIEW_COMMENT_LENGTH = 2000;
export const MAX_REVIEW_REPLY_LENGTH = 2000;
export const MAX_REVIEW_PHOTOS = 5;
export const MAX_REVIEW_URL_LENGTH = 2048;
export const MAX_REVIEW_PHONE_LENGTH = 30;
export const MAX_REVIEW_EMAIL_LENGTH = 160;
export const MAX_CUSTOMER_REVIEW_TITLE_LENGTH = 160;
export const MAX_CUSTOMER_REVIEW_DISPLAY_ORDER = 10000;
export const MAX_BANNED_WORDS_COUNT = 200;
export const MAX_BANNED_WORD_LENGTH = 50;

type OrderableCustomerReview = {
  id: string;
  displayOrder?: number | null;
  display_order?: number | null;
  createdAt?: string | null;
  created_at?: string | null;
  isDeleted?: boolean;
};

function getResolvedReviewOrder(item?: OrderableCustomerReview | null): number {
  if (!item) return Number.POSITIVE_INFINITY;
  const raw =
    item.displayOrder !== undefined && item.displayOrder !== null
      ? Number(item.displayOrder)
      : item.display_order !== undefined && item.display_order !== null
        ? Number(item.display_order)
        : Number.NaN;
  return Number.isFinite(raw) ? raw : Number.POSITIVE_INFINITY;
}

function getResolvedReviewCreatedTime(item?: OrderableCustomerReview | null): number {
  const raw = item?.createdAt || item?.created_at;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Deterministic comparator for homepage customer review image cards.
 * Primary: displayOrder ASC -> Tie-breaker 1: createdAt ASC -> Tie-breaker 2: id ASC.
 */
export function compareCustomerReviewsByOrder(
  a?: OrderableCustomerReview | null,
  b?: OrderableCustomerReview | null
): number {
  const orderA = getResolvedReviewOrder(a);
  const orderB = getResolvedReviewOrder(b);
  if (orderA !== orderB) return orderA - orderB;

  const timeA = getResolvedReviewCreatedTime(a);
  const timeB = getResolvedReviewCreatedTime(b);
  if (timeA !== timeB) return timeA - timeB;

  return String(a?.id || '').localeCompare(String(b?.id || ''));
}

export function sortCustomerReviewsByOrder<T extends OrderableCustomerReview>(list: T[]): T[] {
  if (!Array.isArray(list)) return [];
  return [...list].sort(compareCustomerReviewsByOrder);
}

/**
 * Checks whether active (non-deleted) customer review images have duplicate, missing,
 * or non-contiguous displayOrder values (anything other than clean 1..N).
 */
export function hasCustomerReviewOrderAnomaly<T extends OrderableCustomerReview>(list: T[]): boolean {
  if (!Array.isArray(list)) return false;
  const active = list.filter((r) => r && !r.isDeleted);
  const seen = new Set<number>();
  for (const item of active) {
    const ord = getResolvedReviewOrder(item);
    if (!Number.isInteger(ord) || ord < 1 || ord > active.length || seen.has(ord)) {
      return true;
    }
    seen.add(ord);
  }
  return false;
}

/**
 * Normalizes active (non-deleted) customer review images to contiguous displayOrder 1..N
 * while preserving deterministic ordering and keeping soft-deleted items untouched.
 */
export function normalizeCustomerReviewDisplayOrders<T extends OrderableCustomerReview>(list: T[]): T[] {
  if (!Array.isArray(list) || list.length === 0) return Array.isArray(list) ? [...list] : [];
  const active = sortCustomerReviewsByOrder(list.filter((r) => r && !r.isDeleted));
  const orderMap = new Map<string, number>();
  active.forEach((item, idx) => {
    orderMap.set(item.id, idx + 1);
  });

  const normalizedActive = active.map((item) => {
    const newOrder = orderMap.get(item.id)!;
    return {
      ...item,
      displayOrder: newOrder,
      ...(item.display_order !== undefined ? { display_order: newOrder } : {}),
    };
  });

  const deleted = list.filter((r) => r && r.isDeleted);
  return [...normalizedActive, ...deleted];
}

/**
 * Inserts/moves a customer review image card to `targetOrder` (1-based) and shifts all other
 * active cards cleanly so every active card has a unique contiguous displayOrder 1..N.
 */
export function reorderCustomerReviewListByTargetOrder<T extends OrderableCustomerReview>(
  list: T[],
  targetItemOrId: T | string,
  targetOrder: number
): T[] {
  if (!Array.isArray(list)) return [];

  const targetId = typeof targetItemOrId === 'string' ? targetItemOrId : targetItemOrId.id;
  let targetItem: T | undefined = typeof targetItemOrId === 'object' ? { ...targetItemOrId } : undefined;
  if (!targetItem) {
    const found = list.find((r) => r && r.id === targetId && !r.isDeleted);
    if (found) targetItem = { ...found };
  }
  if (!targetItem) return normalizeCustomerReviewDisplayOrders(list);

  const otherActive = sortCustomerReviewsByOrder(
    list.filter((r) => r && !r.isDeleted && r.id !== targetId)
  );

  const parsedTarget = Number(targetOrder);
  const clampedTargetPos = Number.isFinite(parsedTarget)
    ? Math.max(1, Math.round(parsedTarget))
    : otherActive.length + 1;
  const insertIndex = Math.min(Math.max(0, clampedTargetPos - 1), otherActive.length);

  otherActive.splice(insertIndex, 0, targetItem);

  const reorderedActive = otherActive.map((item, idx) => {
    const newOrder = idx + 1;
    return {
      ...item,
      displayOrder: newOrder,
      ...(item.display_order !== undefined ? { display_order: newOrder } : {}),
    };
  });

  const deleted = list.filter((r) => r && r.isDeleted);
  return [...reorderedActive, ...deleted];
}

export function validateCustomerReviewReorderInput(rawBody: any): {
  valid: boolean;
  error?: string;
  items?: Array<{ id: string; displayOrder: number }>;
} {
  const rawItems = Array.isArray(rawBody?.items)
    ? rawBody.items
    : Array.isArray(rawBody?.customerReviews)
      ? rawBody.customerReviews
      : null;

  if (!rawItems || rawItems.length === 0) {
    return { valid: false, error: 'A non-empty items array is required for reordering.' };
  }
  if (rawItems.length > 500) {
    return { valid: false, error: 'Too many review images in a single reorder request.' };
  }

  const seen = new Set<string>();
  const items: Array<{ id: string; displayOrder: number }> = [];
  for (let i = 0; i < rawItems.length; i++) {
    const entry = rawItems[i];
    if (!entry || typeof entry !== 'object') {
      return { valid: false, error: `Invalid reorder item at index ${i}.` };
    }
    const id = sanitizeReviewSingleLine(entry.id, 120);
    if (!id) {
      return { valid: false, error: `Missing review image id at index ${i}.` };
    }
    if (seen.has(id)) {
      return { valid: false, error: `Duplicate review image id "${id}" in reorder payload.` };
    }
    seen.add(id);

    const parsedOrder = Number(entry.displayOrder ?? i + 1);
    if (
      !Number.isFinite(parsedOrder) ||
      parsedOrder < 1 ||
      parsedOrder > MAX_CUSTOMER_REVIEW_DISPLAY_ORDER
    ) {
      return {
        valid: false,
        error: `Display order for "${id}" must be between 1 and ${MAX_CUSTOMER_REVIEW_DISPLAY_ORDER}.`,
      };
    }
    items.push({ id, displayOrder: Math.round(parsedOrder) });
  }

  return { valid: true, items };
}

function decodeHtmlEntitiesForSchemeCheck(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(Math.min(code, 0x10ffff)) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(Math.min(code, 0x10ffff)) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/[\u0000-\u0020\u007f]+/g, '');
}

/**
 * Allows only https://, http://, or clean root-relative /... image paths.
 * Blocks javascript:, vbscript:, data:, file:, blob:, and protocol-relative // URLs.
 */
export function isSafeReviewImageUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_REVIEW_URL_LENGTH) return false;
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return false;

  const decodedNoWs = decodeHtmlEntitiesForSchemeCheck(trimmed).toLowerCase();
  if (/^(javascript|vbscript|data|file|blob):/i.test(decodedNoWs)) {
    return false;
  }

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

export function sanitizeReviewSingleLine(raw: unknown, maxLength: number): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeReviewMultiLine(raw: unknown, maxLength: number): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLength);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Word-boundary profanity checker (Unicode-aware for English & Bangla) to avoid substring false positives
 * such as matching "ass" inside "classic" or "glass".
 */
export function containsBannedWord(text: string, bannedWords?: string[]): boolean {
  const haystack = String(text || '').trim();
  if (!haystack) return false;
  const list = Array.isArray(bannedWords) ? bannedWords : DEFAULT_REVIEW_SETTINGS.bannedWords || [];
  for (const rawWord of list) {
    const word = sanitizeReviewSingleLine(rawWord, MAX_BANNED_WORD_LENGTH).toLowerCase();
    if (!word) continue;
    try {
      const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escapeRegExp(word)}(?:$|[^\\p{L}\\p{N}_])`, 'iu');
      if (pattern.test(haystack)) return true;
    } catch {
      const fallback = new RegExp(`(?:^|\\W)${escapeRegExp(word)}(?:$|\\W)`, 'i');
      if (fallback.test(haystack)) return true;
    }
  }
  return false;
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection (=, +, -, @, TAB, CR).
 */
export function escapeReviewCsvCell(value: unknown): string {
  const cleaned = String(value ?? '').replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const safe = /^[\s]*[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function isValidReviewDateString(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const parsed = Date.parse(`${trimmed}T00:00:00Z`);
  return Number.isFinite(parsed);
}

export function validateReviewSettingsPayload(
  rawBody: any,
  current?: ReviewSettings
): { valid: boolean; status?: number; error?: string; data?: ReviewSettings } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid review moderation settings payload.' };
  }
  const base = current || DEFAULT_REVIEW_SETTINGS;

  let bannedWords = Array.isArray(base.bannedWords) ? [...base.bannedWords] : [...(DEFAULT_REVIEW_SETTINGS.bannedWords || [])];
  if (rawBody.bannedWords !== undefined) {
    if (!Array.isArray(rawBody.bannedWords)) {
      return { valid: false, status: 400, error: 'Banned words must be an array of strings.' };
    }
    const dedup = new Set<string>();
    const cleanWords: string[] = [];
    for (const item of rawBody.bannedWords) {
      const clean = sanitizeReviewSingleLine(item, MAX_BANNED_WORD_LENGTH).toLowerCase();
      if (!clean || dedup.has(clean)) continue;
      dedup.add(clean);
      cleanWords.push(clean);
      if (cleanWords.length > MAX_BANNED_WORDS_COUNT) {
        return {
          valid: false,
          status: 400,
          error: `Banned words list cannot exceed ${MAX_BANNED_WORDS_COUNT} entries.`,
        };
      }
    }
    bannedWords = cleanWords;
  }

  return {
    valid: true,
    data: {
      autoApprove:
        rawBody.autoApprove !== undefined ? Boolean(rawBody.autoApprove) : Boolean(base.autoApprove),
      requireVerifiedPurchase:
        rawBody.requireVerifiedPurchase !== undefined
          ? Boolean(rawBody.requireVerifiedPurchase)
          : Boolean(base.requireVerifiedPurchase),
      profanityFilterEnabled:
        rawBody.profanityFilterEnabled !== undefined
          ? Boolean(rawBody.profanityFilterEnabled)
          : Boolean(base.profanityFilterEnabled),
      bannedWords,
    },
  };
}

export function validateProductReviewPayload(
  rawBody: any,
  options: {
    mode: 'create' | 'update';
    isAdmin: boolean;
    existingReview?: Review;
    fallbackUserName?: string;
    fallbackUserPhone?: string;
    fallbackUserEmail?: string;
  }
): {
  valid: boolean;
  status?: number;
  error?: string;
  data?: {
    productId: string;
    userName: string;
    userPhone?: string;
    userEmail?: string;
    rating: number;
    comment: string;
    photos: string[];
    date?: string;
    verifiedPurchase?: boolean;
    status?: ReviewStatusValue;
    shopReply?: string;
  };
} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid review payload.' };
  }

  const { mode, isAdmin, existingReview } = options;

  const rawProductId =
    rawBody.productId !== undefined
      ? sanitizeReviewSingleLine(rawBody.productId, 120)
      : existingReview?.productId || '';
  if (!rawProductId) {
    return { valid: false, status: 400, error: 'A valid target product is required.' };
  }

  const rawUserName =
    rawBody.userName !== undefined
      ? sanitizeReviewSingleLine(rawBody.userName, MAX_REVIEW_USER_NAME_LENGTH)
      : existingReview?.userName || sanitizeReviewSingleLine(options.fallbackUserName, MAX_REVIEW_USER_NAME_LENGTH);
  if (!rawUserName) {
    return { valid: false, status: 400, error: 'Customer name is required.' };
  }

  const rawComment =
    rawBody.comment !== undefined
      ? sanitizeReviewMultiLine(rawBody.comment, MAX_REVIEW_COMMENT_LENGTH)
      : existingReview?.comment || '';
  if (!rawComment) {
    return { valid: false, status: 400, error: 'Review comment cannot be empty.' };
  }
  if (typeof rawBody.comment === 'string' && rawBody.comment.trim().length > MAX_REVIEW_COMMENT_LENGTH) {
    return {
      valid: false,
      status: 400,
      error: `Review comment must be ${MAX_REVIEW_COMMENT_LENGTH} characters or fewer.`,
    };
  }

  let rating = existingReview?.rating ?? 5;
  if (rawBody.rating !== undefined || mode === 'create') {
    const parsedRating = Number(rawBody.rating ?? (mode === 'create' ? 5 : rating));
    if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return { valid: false, status: 400, error: 'Rating must be a number between 1 and 5.' };
    }
    rating = Math.round(parsedRating);
  }

  let status: ReviewStatusValue | undefined = existingReview?.status;
  if (rawBody.status !== undefined) {
    if (!ALLOWED_REVIEW_STATUSES.includes(rawBody.status)) {
      return { valid: false, status: 400, error: 'Review status must be Approved, Pending, or Rejected.' };
    }
    if (isAdmin) {
      status = rawBody.status;
    }
  }

  let photos: string[] = Array.isArray(existingReview?.photos)
    ? existingReview!.photos.filter((u) => isSafeReviewImageUrl(u)).slice(0, MAX_REVIEW_PHOTOS)
    : [];
  if (rawBody.photos !== undefined) {
    if (!Array.isArray(rawBody.photos)) {
      return { valid: false, status: 400, error: 'Review photos must be an array of URLs.' };
    }
    if (rawBody.photos.length > MAX_REVIEW_PHOTOS) {
      return { valid: false, status: 400, error: `At most ${MAX_REVIEW_PHOTOS} review photos are allowed.` };
    }
    const cleanPhotos: string[] = [];
    for (const item of rawBody.photos) {
      const candidate = typeof item === 'string' ? item.trim() : '';
      if (!candidate) continue;
      if (!isSafeReviewImageUrl(candidate)) {
        return {
          valid: false,
          status: 400,
          error: 'Each review photo must be a valid http(s):// URL or root-relative path.',
        };
      }
      if (!cleanPhotos.includes(candidate)) cleanPhotos.push(candidate);
    }
    photos = cleanPhotos;
  }

  const userPhone =
    rawBody.userPhone !== undefined
      ? sanitizeReviewSingleLine(rawBody.userPhone, MAX_REVIEW_PHONE_LENGTH) || undefined
      : existingReview?.userPhone || sanitizeReviewSingleLine(options.fallbackUserPhone, MAX_REVIEW_PHONE_LENGTH) || undefined;

  const rawEmail =
    rawBody.userEmail !== undefined
      ? sanitizeReviewSingleLine(rawBody.userEmail, MAX_REVIEW_EMAIL_LENGTH).toLowerCase()
      : existingReview?.userEmail || sanitizeReviewSingleLine(options.fallbackUserEmail, MAX_REVIEW_EMAIL_LENGTH).toLowerCase();
  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return { valid: false, status: 400, error: 'Please provide a valid email address.' };
  }

  let date = existingReview?.date;
  if (isAdmin && rawBody.date !== undefined && String(rawBody.date).trim() !== '') {
    const cleanDate = String(rawBody.date).trim();
    if (!isValidReviewDateString(cleanDate)) {
      return { valid: false, status: 400, error: 'Review date must be in YYYY-MM-DD format.' };
    }
    date = cleanDate;
  }

  let shopReply = existingReview?.shopReply;
  if (isAdmin && rawBody.shopReply !== undefined) {
    const cleanReply = sanitizeReviewMultiLine(rawBody.shopReply, MAX_REVIEW_REPLY_LENGTH);
    shopReply = cleanReply || undefined;
  }

  const verifiedPurchase =
    isAdmin && rawBody.verifiedPurchase !== undefined
      ? Boolean(rawBody.verifiedPurchase)
      : existingReview?.verifiedPurchase;

  return {
    valid: true,
    data: {
      productId: rawProductId,
      userName: rawUserName,
      userPhone,
      userEmail: rawEmail || undefined,
      rating,
      comment: rawComment,
      photos,
      date,
      verifiedPurchase,
      status,
      shopReply,
    },
  };
}

export function validateReviewReplyPayload(rawBody: any): {
  valid: boolean;
  status?: number;
  error?: string;
  reply?: string;
} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid reply payload.' };
  }
  if (rawBody.reply !== undefined && typeof rawBody.reply !== 'string') {
    return { valid: false, status: 400, error: 'Reply must be a text string.' };
  }
  const rawStr = String(rawBody.reply ?? '');
  if (rawStr.trim().length > MAX_REVIEW_REPLY_LENGTH) {
    return {
      valid: false,
      status: 400,
      error: `Official store reply must be ${MAX_REVIEW_REPLY_LENGTH} characters or fewer.`,
    };
  }
  return {
    valid: true,
    reply: sanitizeReviewMultiLine(rawStr, MAX_REVIEW_REPLY_LENGTH),
  };
}

export function validateCustomerReviewImagePayload(
  rawBody: any,
  options: {
    mode: 'create' | 'update';
    existing?: CustomerReviewImage;
    defaultDisplayOrder?: number;
  }
): {
  valid: boolean;
  status?: number;
  error?: string;
  data?: {
    image: string;
    title: string;
    displayOrder: number;
    isActive: boolean;
  };
} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid customer review image payload.' };
  }

  const { existing, defaultDisplayOrder = 1 } = options;

  const image =
    rawBody.image !== undefined
      ? String(rawBody.image ?? '').trim()
      : String(existing?.image ?? '').trim();

  if (!image) {
    return { valid: false, status: 400, error: 'Customer review image URL is required.' };
  }
  if (!isSafeReviewImageUrl(image)) {
    return {
      valid: false,
      status: 400,
      error: 'Customer review image must be a valid http(s):// URL or root-relative path (raw base64/SVG data URLs are not allowed).',
    };
  }

  const title =
    rawBody.title !== undefined
      ? sanitizeReviewSingleLine(rawBody.title, MAX_CUSTOMER_REVIEW_TITLE_LENGTH)
      : sanitizeReviewSingleLine(existing?.title ?? '', MAX_CUSTOMER_REVIEW_TITLE_LENGTH);

  let displayOrder = existing?.displayOrder ?? defaultDisplayOrder;
  if (rawBody.displayOrder !== undefined && rawBody.displayOrder !== null && rawBody.displayOrder !== '') {
    const parsedOrder = Number(rawBody.displayOrder);
    if (
      !Number.isFinite(parsedOrder) ||
      parsedOrder < 1 ||
      parsedOrder > MAX_CUSTOMER_REVIEW_DISPLAY_ORDER
    ) {
      return {
        valid: false,
        status: 400,
        error: `Display order must be a number between 1 and ${MAX_CUSTOMER_REVIEW_DISPLAY_ORDER}.`,
      };
    }
    displayOrder = Math.round(parsedOrder);
  } else {
    displayOrder = Math.min(
      MAX_CUSTOMER_REVIEW_DISPLAY_ORDER,
      Math.max(1, Math.round(Number(displayOrder) || 1))
    );
  }

  const isActive =
    rawBody.isActive !== undefined
      ? Boolean(rawBody.isActive)
      : existing
        ? existing.isActive !== false
        : true;

  return {
    valid: true,
    data: {
      image,
      title,
      displayOrder,
      isActive,
    },
  };
}

export function sanitizeImportedReviews(rawList: unknown): Review[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: Review[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as any;
    if (!item || typeof item !== 'object') continue;
    const id = sanitizeReviewSingleLine(item.id, 120) || `rev-imp-${Date.now()}-${i + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const productId = sanitizeReviewSingleLine(item.productId, 120);
    const userName = sanitizeReviewSingleLine(item.userName, MAX_REVIEW_USER_NAME_LENGTH);
    const comment = sanitizeReviewMultiLine(item.comment, MAX_REVIEW_COMMENT_LENGTH);
    if (!productId || !userName || !comment) continue;

    const parsedRating = Number(item.rating);
    const rating = Number.isFinite(parsedRating) ? Math.min(5, Math.max(1, Math.round(parsedRating))) : 5;
    const status: ReviewStatusValue = ALLOWED_REVIEW_STATUSES.includes(item.status)
      ? item.status
      : 'Pending';
    const photos = Array.isArray(item.photos)
      ? item.photos
          .map((u: any) => (typeof u === 'string' ? u.trim() : ''))
          .filter((u: string) => isSafeReviewImageUrl(u))
          .slice(0, MAX_REVIEW_PHOTOS)
      : [];
    const shopReply = sanitizeReviewMultiLine(item.shopReply, MAX_REVIEW_REPLY_LENGTH) || undefined;
    const userImage = isSafeReviewImageUrl(item.userImage) ? String(item.userImage).trim() : undefined;

    out.push({
      id,
      productId,
      userName,
      userPhone: sanitizeReviewSingleLine(item.userPhone, MAX_REVIEW_PHONE_LENGTH) || undefined,
      userEmail: sanitizeReviewSingleLine(item.userEmail, MAX_REVIEW_EMAIL_LENGTH).toLowerCase() || undefined,
      rating,
      comment,
      photos,
      date: isValidReviewDateString(item.date) ? String(item.date).trim() : new Date().toISOString().slice(0, 10),
      verifiedPurchase: Boolean(item.verifiedPurchase),
      userImage,
      shopReply,
      repliedAt: shopReply && typeof item.repliedAt === 'string' && item.repliedAt.trim() ? item.repliedAt.trim() : undefined,
      status,
      isDeleted: Boolean(item.isDeleted),
      deletedAt: item.isDeleted && typeof item.deletedAt === 'string' ? item.deletedAt : undefined,
    });
  }
  return out;
}

export function sanitizeImportedCustomerReviews(rawList: unknown): CustomerReviewImage[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: CustomerReviewImage[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as any;
    if (!item || typeof item !== 'object') continue;
    const image = typeof item.image === 'string' ? item.image.trim() : '';
    if (!isSafeReviewImageUrl(image)) continue;

    const id = sanitizeReviewSingleLine(item.id, 120) || `rev-img-imp-${Date.now()}-${i + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const parsedOrder = Number(item.displayOrder);
    const displayOrder = Number.isFinite(parsedOrder)
      ? Math.min(MAX_CUSTOMER_REVIEW_DISPLAY_ORDER, Math.max(1, Math.round(parsedOrder)))
      : i + 1;

    out.push({
      id,
      image,
      title: sanitizeReviewSingleLine(item.title ?? item.customerName ?? '', MAX_CUSTOMER_REVIEW_TITLE_LENGTH),
      displayOrder,
      isActive: item.isActive !== false,
      createdAt: typeof item.createdAt === 'string' && item.createdAt.trim() ? item.createdAt.trim() : new Date().toISOString(),
      isDeleted: Boolean(item.isDeleted),
      deletedAt: item.isDeleted && typeof item.deletedAt === 'string' ? item.deletedAt : undefined,
    });
  }
  return normalizeCustomerReviewDisplayOrders(out);
}
