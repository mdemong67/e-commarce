import type { Category } from '../types';

export const RESERVED_CATEGORY_SLUGS = new Set([
  'all',
  'reorder',
  'bulk-featured',
  'new',
  'create',
  'edit',
  'delete',
  'admin',
]);

export const MAX_CATEGORY_NAME_LENGTH = 120;
export const MAX_CATEGORY_SLUG_LENGTH = 100;
export const MAX_CATEGORY_DESCRIPTION_LENGTH = 500;
export const MAX_SUBCATEGORY_NAME_LENGTH = 80;
export const MAX_SUBCATEGORIES_PER_CATEGORY = 50;
export const MAX_CATEGORY_DISPLAY_ORDER = 10000;
export const MAX_CATEGORY_URL_LENGTH = 2048;

/**
 * Single source of truth for whether a category is visible across the public storefront
 * (Navbar dropdown, Mobile slide menu, Shop By Category carousel, Shop filter sidebar,
 * Product Detail breadcrumbs, public APIs, and sitemap.xml).
 */
export function isCategoryVisibleOnStorefront(
  cat?: { isDeleted?: boolean; isFeatured?: boolean } | null
): boolean {
  return Boolean(cat && !cat.isDeleted && cat.isFeatured !== false);
}

/**
 * Returns only storefront-visible (non-deleted, non-hidden) categories sorted deterministically
 * by displayOrder ASC, then name ASC.
 */
export function getVisibleStorefrontCategories<
  T extends {
    id?: string;
    name?: string;
    displayOrder?: number | null;
    isDeleted?: boolean;
    isFeatured?: boolean;
  },
>(categories?: T[] | null): T[] {
  if (!Array.isArray(categories)) return [];
  return categories
    .filter((cat) => isCategoryVisibleOnStorefront(cat))
    .sort((a, b) => {
      const ordA =
        a.displayOrder !== undefined && a.displayOrder !== null ? Number(a.displayOrder) : 0;
      const ordB =
        b.displayOrder !== undefined && b.displayOrder !== null ? Number(b.displayOrder) : 0;
      if (ordA !== ordB) return ordA - ordB;
      return (a.name || '').localeCompare(b.name || '');
    });
}

const SLUG_FORMAT_REGEX = /^[a-z0-9][a-z0-9-]*$/;
const ICON_NAME_REGEX = /^[a-zA-Z0-9_-]{1,60}$/;

/**
 * Validates that a category asset URL (thumbnail image or bannerUrl) is:
 * - empty / null / undefined (clears the field)
 * - a safe root-relative path (e.g. "/images/cat.png", never "//evil.com")
 * - an explicit http:// or https:// URL
 * Rejects javascript:, vbscript:, data: (raw base64 / SVG), and control/whitespace characters.
 */
export function isSafeCategoryAssetUrl(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_CATEGORY_URL_LENGTH) return false;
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

export function normalizeCategorySlug(rawSlug?: string | null, fallbackName?: string | null): string {
  const source = String(rawSlug || '').trim() || String(fallbackName || '').trim();
  const normalized = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_CATEGORY_SLUG_LENGTH)
    .replace(/-+$/g, '');
  if (!normalized || !SLUG_FORMAT_REGEX.test(normalized)) {
    return '';
  }
  return normalized;
}

export interface SubcategoryValidationResult {
  valid: boolean;
  error?: string;
  subcategories: string[];
}

export function validateAndSanitizeSubcategories(raw: unknown): SubcategoryValidationResult {
  if (!Array.isArray(raw)) {
    return { valid: false, error: 'Sub-categories must be an array of text names.', subcategories: [] };
  }
  if (raw.length > MAX_SUBCATEGORIES_PER_CATEGORY) {
    return {
      valid: false,
      error: `A category can have at most ${MAX_SUBCATEGORIES_PER_CATEGORY} sub-categories.`,
      subcategories: [],
    };
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') {
      return {
        valid: false,
        error: 'Every sub-category name must be a valid text string.',
        subcategories: [],
      };
    }
    const clean = item.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    if (clean.length > MAX_SUBCATEGORY_NAME_LENGTH) {
      return {
        valid: false,
        error: `Sub-category "${clean.slice(0, 24)}..." cannot exceed ${MAX_SUBCATEGORY_NAME_LENGTH} characters.`,
        subcategories: [],
      };
    }
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(clean);
    }
  }

  return { valid: true, subcategories: cleaned };
}

export interface ValidatedCategoryFields {
  name: string;
  slug: string;
  iconName: string;
  image: string;
  description: string;
  subcategories: string[];
  parentId: string | null;
  bannerUrl: string;
  seoTitle: string;
  seoDescription: string;
  displayOrder: number;
  isFeatured: boolean;
}

export interface CategoryValidationResult {
  valid: boolean;
  status?: number;
  error?: string;
  data?: ValidatedCategoryFields;
}

export function validateCategoryPayload(
  rawBody: Record<string, any>,
  options: {
    existingCategories: Category[];
    currentCategory?: Category;
    defaultDisplayOrder?: number;
  }
): CategoryValidationResult {
  const { existingCategories, currentCategory, defaultDisplayOrder = 1 } = options;

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid category payload.' };
  }

  // 1. Name
  if (rawBody.name !== undefined && typeof rawBody.name !== 'string') {
    return { valid: false, status: 400, error: 'Category name must be a valid text string.' };
  }
  const rawName =
    rawBody.name !== undefined
      ? rawBody.name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
      : String(currentCategory?.name || '').trim();

  if (!rawName) {
    return { valid: false, status: 400, error: 'Category name is required.' };
  }
  if (rawName.length > MAX_CATEGORY_NAME_LENGTH) {
    return {
      valid: false,
      status: 400,
      error: `Category name cannot exceed ${MAX_CATEGORY_NAME_LENGTH} characters.`,
    };
  }

  // 2. Slug
  if (rawBody.slug !== undefined && typeof rawBody.slug !== 'string') {
    return { valid: false, status: 400, error: 'URL slug must be a valid text string.' };
  }
  const slugSource =
    rawBody.slug !== undefined
      ? rawBody.slug.trim()
      : currentCategory
        ? currentCategory.slug
        : '';
  const slug = normalizeCategorySlug(slugSource, rawName);
  if (!slug) {
    return {
      valid: false,
      status: 400,
      error: 'URL slug must contain English letters or numbers (e.g. smart-gadgets). Please enter a valid URL slug.',
    };
  }
  if (RESERVED_CATEGORY_SLUGS.has(slug)) {
    return {
      valid: false,
      status: 400,
      error: `The URL slug "/${slug}" is reserved. Please choose a different slug.`,
    };
  }

  // 3. Uniqueness (case-insensitive name & slug across active categories)
  const duplicate = (existingCategories || []).find(
    (c) =>
      c &&
      !c.isDeleted &&
      c.id !== currentCategory?.id &&
      (String(c.name || '').trim().toLowerCase() === rawName.toLowerCase() ||
        String(c.slug || '').trim().toLowerCase() === slug.toLowerCase())
  );
  if (duplicate) {
    return {
      valid: false,
      status: 409,
      error: `A category named "${duplicate.name}" (/${duplicate.slug}) already exists.`,
    };
  }

  // 4. Image URL
  if (rawBody.image !== undefined && rawBody.image !== null && typeof rawBody.image !== 'string') {
    return { valid: false, status: 400, error: 'Category thumbnail URL must be a valid string.' };
  }
  const image =
    rawBody.image !== undefined
      ? String(rawBody.image || '').trim()
      : String(currentCategory?.image || '').trim();
  if (image.startsWith('data:')) {
    return {
      valid: false,
      status: 400,
      error: 'Raw base64 images are not allowed. Please upload the thumbnail via the CDN uploader or provide a valid https:// URL.',
    };
  }
  if (!isSafeCategoryAssetUrl(image)) {
    return {
      valid: false,
      status: 400,
      error: 'Category thumbnail must be a valid http(s):// URL or root-relative path.',
    };
  }

  // 5. Banner URL
  if (rawBody.bannerUrl !== undefined && rawBody.bannerUrl !== null && typeof rawBody.bannerUrl !== 'string') {
    return { valid: false, status: 400, error: 'Category banner URL must be a valid string.' };
  }
  const bannerUrl =
    rawBody.bannerUrl !== undefined
      ? String(rawBody.bannerUrl || '').trim()
      : String(currentCategory?.bannerUrl || '').trim();
  if (bannerUrl.startsWith('data:')) {
    return {
      valid: false,
      status: 400,
      error: 'Raw base64 banners are not allowed. Please provide a valid https:// URL.',
    };
  }
  if (!isSafeCategoryAssetUrl(bannerUrl)) {
    return {
      valid: false,
      status: 400,
      error: 'Category banner must be a valid http(s):// URL or root-relative path.',
    };
  }

  // 6. Description
  if (rawBody.description !== undefined && rawBody.description !== null && typeof rawBody.description !== 'string') {
    return { valid: false, status: 400, error: 'Category description must be a valid text string.' };
  }
  const description =
    rawBody.description !== undefined
      ? String(rawBody.description || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()
      : String(currentCategory?.description || '').trim();
  if (description.length > MAX_CATEGORY_DESCRIPTION_LENGTH) {
    return {
      valid: false,
      status: 400,
      error: `Category description cannot exceed ${MAX_CATEGORY_DESCRIPTION_LENGTH} characters.`,
    };
  }

  // 7. Sub-categories
  let subcategories: string[];
  if (rawBody.subcategories !== undefined) {
    const subRes = validateAndSanitizeSubcategories(rawBody.subcategories);
    if (!subRes.valid) {
      return { valid: false, status: 400, error: subRes.error };
    }
    subcategories = subRes.subcategories;
  } else {
    const existingSubRes = validateAndSanitizeSubcategories(
      Array.isArray(currentCategory?.subcategories) ? currentCategory!.subcategories : []
    );
    subcategories = existingSubRes.subcategories;
  }

  // 8. Icon Name
  if (rawBody.iconName !== undefined && rawBody.iconName !== null && typeof rawBody.iconName !== 'string') {
    return { valid: false, status: 400, error: 'Icon name must be a valid string.' };
  }
  const rawIcon =
    rawBody.iconName !== undefined
      ? String(rawBody.iconName || '').trim()
      : String(currentCategory?.iconName || 'Layers').trim();
  const iconName = rawIcon && ICON_NAME_REGEX.test(rawIcon) ? rawIcon : 'Layers';

  // 9. Parent ID (optional)
  if (rawBody.parentId !== undefined && rawBody.parentId !== null && typeof rawBody.parentId !== 'string') {
    return { valid: false, status: 400, error: 'Parent category ID must be a valid string or null.' };
  }
  const rawParentId =
    rawBody.parentId !== undefined
      ? (rawBody.parentId ? String(rawBody.parentId).trim() : null)
      : (currentCategory?.parentId || null);
  if (rawParentId && rawParentId.length > 80) {
    return { valid: false, status: 400, error: 'Parent category ID is too long.' };
  }
  if (rawParentId && currentCategory?.id && rawParentId === currentCategory.id) {
    return { valid: false, status: 400, error: 'A category cannot be its own parent.' };
  }

  // 10. SEO Fields (optional)
  if (rawBody.seoTitle !== undefined && rawBody.seoTitle !== null && typeof rawBody.seoTitle !== 'string') {
    return { valid: false, status: 400, error: 'SEO title must be a valid string.' };
  }
  const seoTitle =
    rawBody.seoTitle !== undefined
      ? String(rawBody.seoTitle || '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
      : String(currentCategory?.seoTitle || '').trim();
  if (seoTitle.length > 160) {
    return { valid: false, status: 400, error: 'SEO title cannot exceed 160 characters.' };
  }

  if (rawBody.seoDescription !== undefined && rawBody.seoDescription !== null && typeof rawBody.seoDescription !== 'string') {
    return { valid: false, status: 400, error: 'SEO description must be a valid string.' };
  }
  const seoDescription =
    rawBody.seoDescription !== undefined
      ? String(rawBody.seoDescription || '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
      : String(currentCategory?.seoDescription || '').trim();
  if (seoDescription.length > 320) {
    return { valid: false, status: 400, error: 'SEO description cannot exceed 320 characters.' };
  }

  // 11. Display Order
  const hasDisplayOrderInput =
    rawBody.displayOrder !== undefined && rawBody.displayOrder !== null && rawBody.displayOrder !== '';
  const rawDisplayOrder = hasDisplayOrderInput
    ? Number(rawBody.displayOrder)
    : Number(currentCategory?.displayOrder ?? defaultDisplayOrder);

  if (!Number.isFinite(rawDisplayOrder) || rawDisplayOrder < 1 || rawDisplayOrder > MAX_CATEGORY_DISPLAY_ORDER) {
    return {
      valid: false,
      status: 400,
      error: `Display order must be a valid number between 1 and ${MAX_CATEGORY_DISPLAY_ORDER}.`,
    };
  }
  const displayOrder = Math.round(rawDisplayOrder);

  // 12. Featured / Homepage Visibility
  const isFeatured =
    rawBody.isFeatured !== undefined
      ? Boolean(rawBody.isFeatured)
      : currentCategory?.isFeatured !== false;

  return {
    valid: true,
    data: {
      name: rawName,
      slug,
      iconName,
      image,
      description,
      subcategories,
      parentId: rawParentId,
      bannerUrl,
      seoTitle,
      seoDescription,
      displayOrder,
      isFeatured,
    },
  };
}

export interface ReorderValidationResult {
  valid: boolean;
  status?: number;
  error?: string;
  items?: Array<{ id: string; displayOrder: number }>;
}

export function validateCategoryReorderPayload(
  rawBody: Record<string, any>,
  existingCategories: Category[]
): ReorderValidationResult {
  const list = rawBody?.categories;
  if (!Array.isArray(list) || list.length === 0) {
    return { valid: false, status: 400, error: 'A non-empty categories list is required for reordering.' };
  }
  if (list.length > 500) {
    return { valid: false, status: 400, error: 'Too many categories in reorder payload.' };
  }

  const activeById = new Map<string, Category>();
  const activeBySlug = new Map<string, Category>();
  for (const cat of existingCategories || []) {
    if (!cat || cat.isDeleted) continue;
    activeById.set(cat.id, cat);
    if (cat.slug) activeBySlug.set(cat.slug.toLowerCase(), cat);
  }

  const seenIds = new Set<string>();
  const items: Array<{ id: string; displayOrder: number }> = [];

  for (let i = 0; i < list.length; i++) {
    const raw = list[i];
    if (!raw || typeof raw !== 'object') {
      return { valid: false, status: 400, error: `Invalid category item at index ${i}.` };
    }
    const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
    const rawSlug = typeof raw.slug === 'string' ? raw.slug.trim().toLowerCase() : '';
    const matched =
      (rawId ? activeById.get(rawId) : undefined) ||
      (rawId ? activeBySlug.get(rawId.toLowerCase()) : undefined) ||
      (rawSlug ? activeBySlug.get(rawSlug) : undefined);

    if (!matched) {
      continue;
    }
    if (seenIds.has(matched.id)) continue;
    seenIds.add(matched.id);

    const parsedOrder =
      raw.displayOrder !== undefined && raw.displayOrder !== null && raw.displayOrder !== ''
        ? Number(raw.displayOrder)
        : i + 1;
    if (!Number.isFinite(parsedOrder) || parsedOrder < 1 || parsedOrder > MAX_CATEGORY_DISPLAY_ORDER) {
      return {
        valid: false,
        status: 400,
        error: `Display order for "${matched.name}" must be between 1 and ${MAX_CATEGORY_DISPLAY_ORDER}.`,
      };
    }
    items.push({ id: matched.id, displayOrder: Math.round(parsedOrder) });
  }

  if (items.length === 0) {
    return { valid: false, status: 400, error: 'No valid active categories found in reorder payload.' };
  }

  return { valid: true, items };
}
