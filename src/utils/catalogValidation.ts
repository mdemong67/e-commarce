import type { BrandItem, Product, ProductAttribute, ProductVariant, AttributeValue } from '../types';

export const ALLOWED_PRODUCT_STATUSES = new Set(['active', 'draft', 'archived'] as const);
export const ALLOWED_ATTRIBUTE_TYPES = new Set(['button', 'color', 'select', 'radio'] as const);

export const MAX_PRODUCT_NAME_LENGTH = 200;
export const MAX_PRODUCT_SLUG_LENGTH = 160;
export const MAX_PRODUCT_SKU_LENGTH = 80;
export const MAX_PRODUCT_PRICE = 100000000;
export const MAX_PRODUCT_STOCK = 1000000;
export const MAX_PRODUCT_IMAGES = 20;
export const MAX_PRODUCT_VARIANTS = 100;
export const MAX_PRODUCT_DESCRIPTION_LENGTH = 100000;
export const MAX_BRAND_NAME_LENGTH = 100;
export const MAX_ATTRIBUTE_NAME_LENGTH = 100;
export const MAX_ATTRIBUTE_VALUES = 100;
export const MAX_URL_LENGTH = 2048;

const TRUSTED_IFRAME_SRC_RE =
  /^https:\/\/(?:www\.youtube\.com\/embed\/|www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)[a-zA-Z0-9_-]+(?:\?[a-zA-Z0-9_=&%-]*)?$/i;

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_CLASS_RE = /^[a-zA-Z0-9_\-\s:/[\].%]+$/;

export function escapeHtmlText(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonLdStringify(obj: unknown): string {
  return JSON.stringify(obj, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function decodeHtmlEntitiesForSchemeCheck(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);?/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);?/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/[\u0000-\u0020\u007f]+/g, '');
}

/**
 * Validates that a URL for product/brand media is either empty, root-relative (/... not //),
 * or an explicit http(s):// URL. Blocks javascript:, vbscript:, data:, file:, etc.
 */
export function isSafeCatalogAssetUrl(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_URL_LENGTH) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;

  const decodedNoWs = decodeHtmlEntitiesForSchemeCheck(trimmed).toLowerCase();
  if (/^(javascript|vbscript|data|file|blob):/i.test(decodedNoWs)) {
    return false;
  }

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !/\s/.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates href links (http/https, mailto, tel, or safe root-relative /...).
 */
export function isSafeCatalogLinkUrl(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_URL_LENGTH) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;

  const decodedNoWs = decodeHtmlEntitiesForSchemeCheck(trimmed).toLowerCase();
  if (/^(javascript|vbscript|data|file|blob):/i.test(decodedNoWs)) {
    return false;
  }

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }

  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

/**
 * Validates external http(s):// website URLs (e.g. Brand official website).
 */
export function isSafeExternalHttpUrl(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_URL_LENGTH) return false;
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return false;

  const decodedNoWs = decodeHtmlEntitiesForSchemeCheck(trimmed).toLowerCase();
  if (/^(javascript|vbscript|data|file):/i.test(decodedNoWs)) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// Strict allowlist-based rich HTML sanitizer (blocks <svg/onload>, <img src=x/onerror>, entity-encoded javascript:, etc.)
const ALLOWED_HTML_TAGS = new Set([
  'p',
  'br',
  'hr',
  'div',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'sub',
  'sup',
  'mark',
  'small',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'a',
  'img',
  'video',
  'source',
  'iframe',
]);

const VOID_HTML_TAGS = new Set(['br', 'hr', 'img', 'source']);

const STRIP_WITH_CONTENT_TAGS =
  'script|style|svg|math|object|embed|form|textarea|title|noscript|template|applet|audio|canvas|select|option|button|input';

const ALLOWED_STYLE_PROPS = new Set([
  'color',
  'background-color',
  'background',
  'text-align',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'line-height',
  'padding',
  'padding-top',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'margin',
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'border',
  'border-top',
  'border-bottom',
  'border-left',
  'border-right',
  'border-radius',
  'border-collapse',
  'width',
  'max-width',
  'min-width',
  'height',
  'max-height',
  'position',
  'top',
  'left',
  'overflow',
  'display',
  'vertical-align',
]);

function sanitizeInlineStyle(rawStyle: string): string {
  const safeDecls: string[] = [];
  for (const part of String(rawStyle || '').split(';')) {
    const colonIdx = part.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = part.slice(0, colonIdx).trim().toLowerCase();
    const val = part.slice(colonIdx + 1).trim();
    if (!prop || !val || !ALLOWED_STYLE_PROPS.has(prop)) continue;
    const lowerVal = decodeHtmlEntitiesForSchemeCheck(val).toLowerCase();
    if (
      lowerVal.includes('url(') ||
      lowerVal.includes('expression(') ||
      lowerVal.includes('javascript:') ||
      lowerVal.includes('vbscript:') ||
      lowerVal.includes('@import') ||
      lowerVal.includes('behavior:') ||
      lowerVal.includes('-moz-binding') ||
      /[<>]/.test(val)
    ) {
      continue;
    }
    // Enforce typography rule: disallow font-weight 900 (including "900 !important" / >= 900)
    if (prop === 'font-weight') {
      const numericWeight = Number.parseFloat(val.replace(/!important/gi, '').trim());
      if (Number.isFinite(numericWeight) && numericWeight >= 900) {
        safeDecls.push('font-weight: 700');
        continue;
      }
    }
    safeDecls.push(`${prop}: ${val.replace(/"/g, "'")}`);
  }
  return safeDecls.join('; ');
}

function parseAttributes(attrString: string): Array<{ name: string; value: string }> {
  const attrs: Array<{ name: string; value: string }> = [];
  const re = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`/]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(attrString)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs.push({ name, value });
  }
  return attrs;
}

function sanitizeRichHtmlSinglePass(rawHtml: string): string {
  let html = String(rawHtml || '');
  // Remove HTML comments
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  // Strip dangerous container elements along with their inner content
  const dangerousBlockRe = new RegExp(
    `<(${STRIP_WITH_CONTENT_TAGS})(?:[\\s/][^>]*)?>[\\s\\S]*?<\\/\\1\\s*>`,
    'gi'
  );
  html = html.replace(dangerousBlockRe, '');
  const dangerousSelfRe = new RegExp(`<\\/?(${STRIP_WITH_CONTENT_TAGS})(?:[\\s/][^>]*)?>`, 'gi');
  html = html.replace(dangerousSelfRe, '');

  // Reconstruct every remaining tag strictly via allowlist
  return html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([\s/][^>]*)?>/g, (_full, closingSlash: string, rawTag: string, rawAttrs = '') => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) {
      return '';
    }

    if (closingSlash === '/') {
      if (VOID_HTML_TAGS.has(tag)) return '';
      return `</${tag}>`;
    }

    const parsedAttrs = parseAttributes(rawAttrs.replace(/^\/+|\/+$/g, ' '));
    const attrMap = new Map<string, string>();
    for (const a of parsedAttrs) {
      if (a.name.startsWith('on') || a.name === 'srcdoc' || a.name === 'formaction') continue;
      if (!attrMap.has(a.name)) {
        attrMap.set(a.name, a.value);
      }
    }

    // Special strict handling for <iframe>: ONLY allow trusted YouTube/Vimeo embed URLs
    if (tag === 'iframe') {
      const src = (attrMap.get('src') || '').trim();
      if (!TRUSTED_IFRAME_SRC_RE.test(src)) {
        return '';
      }
      const rawStyle = attrMap.get('style') || 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; border-radius: 12px;';
      const safeStyle = sanitizeInlineStyle(rawStyle) || 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; border-radius: 12px;';
      return `<iframe src="${escapeHtmlText(src)}" style="${escapeHtmlText(safeStyle)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy">`;
    }

    const outAttrs: string[] = [];

    const cls = (attrMap.get('class') || '').trim();
    if (cls && SAFE_CLASS_RE.test(cls)) {
      // Remove forbidden 900-weight utility class if injected
      const forbiddenWeightClassRe = new RegExp('\\bfont-' + 'black\\b', 'g');
      const safeCls = cls.replace(forbiddenWeightClassRe, 'font-bold');
      outAttrs.push(`class="${escapeHtmlText(safeCls)}"`);
    }

    const rawStyle = attrMap.get('style');
    if (rawStyle) {
      const safeStyle = sanitizeInlineStyle(rawStyle);
      if (safeStyle) {
        outAttrs.push(`style="${escapeHtmlText(safeStyle)}"`);
      }
    }

    if (tag === 'a') {
      const href = (attrMap.get('href') || '').trim();
      if (href && isSafeCatalogLinkUrl(href)) {
        outAttrs.push(`href="${escapeHtmlText(href)}"`);
      } else {
        outAttrs.push('href="#"');
      }
      if ((attrMap.get('target') || '').trim() === '_blank') {
        outAttrs.push('target="_blank"');
        outAttrs.push('rel="noopener noreferrer"');
      }
    } else if (tag === 'img') {
      const src = (attrMap.get('src') || '').trim();
      if (!src || !isSafeCatalogAssetUrl(src)) {
        return '';
      }
      outAttrs.push(`src="${escapeHtmlText(src)}"`);
      const alt = (attrMap.get('alt') || 'Product Image').trim().slice(0, 200);
      outAttrs.push(`alt="${escapeHtmlText(alt)}"`);
      const title = (attrMap.get('title') || '').trim().slice(0, 200);
      if (title) outAttrs.push(`title="${escapeHtmlText(title)}"`);
      const w = (attrMap.get('width') || '').trim();
      if (/^\d{1,4}$/.test(w)) outAttrs.push(`width="${w}"`);
      const h = (attrMap.get('height') || '').trim();
      if (/^\d{1,4}$/.test(h)) outAttrs.push(`height="${h}"`);
      outAttrs.push('loading="lazy"');
    } else if (tag === 'video' || tag === 'source') {
      const src = (attrMap.get('src') || '').trim();
      if (src) {
        if (!isSafeCatalogAssetUrl(src)) return '';
        outAttrs.push(`src="${escapeHtmlText(src)}"`);
      }
      if (tag === 'video') {
        outAttrs.push('controls');
        outAttrs.push('playsinline');
        const poster = (attrMap.get('poster') || '').trim();
        if (poster && isSafeCatalogAssetUrl(poster)) {
          outAttrs.push(`poster="${escapeHtmlText(poster)}"`);
        }
      } else {
        const mime = (attrMap.get('type') || '').trim();
        if (/^video\/(mp4|webm|ogg)$/i.test(mime)) {
          outAttrs.push(`type="${mime}"`);
        }
      }
    } else if (tag === 'td' || tag === 'th') {
      const colspan = (attrMap.get('colspan') || '').trim();
      if (/^\d{1,2}$/.test(colspan)) outAttrs.push(`colspan="${colspan}"`);
      const rowspan = (attrMap.get('rowspan') || '').trim();
      if (/^\d{1,2}$/.test(rowspan)) outAttrs.push(`rowspan="${rowspan}"`);
    }

    const attrStr = outAttrs.length > 0 ? ` ${outAttrs.join(' ')}` : '';
    return VOID_HTML_TAGS.has(tag) ? `<${tag}${attrStr} />` : `<${tag}${attrStr}>`;
  });
}

export function sanitizeProductRichHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  let current = rawHtml.slice(0, MAX_PRODUCT_DESCRIPTION_LENGTH);
  for (let pass = 0; pass < 3; pass++) {
    const next = sanitizeRichHtmlSinglePass(current);
    if (next === current) break;
    current = next;
  }
  return current;
}

/**
 * Strips internal cost/margin fields (costPrice) from product objects before returning to public storefront clients (CATLG-04).
 */
export function sanitizeProductForPublic(product: Product): Product {
  if (!product || typeof product !== 'object') return product;
  const { costPrice: _hiddenCost, ...publicProduct } = product;
  const sanitizedVariants = Array.isArray(publicProduct.variants)
    ? publicProduct.variants.map((v) => {
        if (!v || typeof v !== 'object') return v;
        const { costPrice: _vCost, ...publicV } = v;
        return publicV;
      })
    : publicProduct.variants;

  return {
    ...publicProduct,
    variants: sanitizedVariants,
    variations: Array.isArray(publicProduct.variations) ? sanitizedVariants : publicProduct.variations,
  };
}

export interface ProductValidationResult {
  valid: boolean;
  status?: number;
  error?: string;
  data?: Partial<Product>;
}

function sanitizeStringArray(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function validateProductPayload(
  rawBody: Record<string, any>,
  options: {
    existingProducts: Product[];
    currentProduct?: Product;
    mode: 'create' | 'update';
  }
): ProductValidationResult {
  const { existingProducts, currentProduct, mode } = options;

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid product payload.' };
  }

  // 1. Name
  if (rawBody.name !== undefined && typeof rawBody.name !== 'string') {
    return { valid: false, status: 400, error: 'Product name must be a text string.' };
  }
  const name =
    rawBody.name !== undefined
      ? rawBody.name.replace(/[\u0000-\u001f\u007f]/g, '').trim()
      : String(currentProduct?.name || '').trim();
  if (!name) {
    return { valid: false, status: 400, error: 'Product title is required.' };
  }
  if (name.length > MAX_PRODUCT_NAME_LENGTH) {
    return { valid: false, status: 400, error: `Product title cannot exceed ${MAX_PRODUCT_NAME_LENGTH} characters.` };
  }

  // 2. Category
  if (rawBody.category !== undefined && typeof rawBody.category !== 'string') {
    return { valid: false, status: 400, error: 'Category must be a valid text string.' };
  }
  const category =
    rawBody.category !== undefined
      ? rawBody.category.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120)
      : String(currentProduct?.category || '').trim();
  if (!category) {
    return { valid: false, status: 400, error: 'Product category is required.' };
  }

  const subcategory =
    rawBody.subcategory !== undefined
      ? (typeof rawBody.subcategory === 'string'
        ? rawBody.subcategory.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100) || undefined
        : undefined)
      : currentProduct?.subcategory;

  const brand =
    rawBody.brand !== undefined
      ? (typeof rawBody.brand === 'string'
        ? rawBody.brand.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_BRAND_NAME_LENGTH) || undefined
        : undefined)
      : currentProduct?.brand;

  // 3. Slug
  if (rawBody.slug !== undefined && typeof rawBody.slug !== 'string') {
    return { valid: false, status: 400, error: 'Product slug must be a string.' };
  }
  const rawSlugSource =
    rawBody.slug !== undefined
      ? rawBody.slug.trim()
      : currentProduct?.slug || name;
  let baseSlug = rawSlugSource
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_PRODUCT_SLUG_LENGTH);
  if (!baseSlug) {
    baseSlug = `product-${Date.now().toString(36)}`;
  }
  let finalSlug = baseSlug;
  let slugCounter = 1;
  while (
    (existingProducts || []).some(
      (p) => p && p.id !== currentProduct?.id && p.slug && p.slug.toLowerCase() === finalSlug.toLowerCase()
    )
  ) {
    finalSlug = `${baseSlug.slice(0, MAX_PRODUCT_SLUG_LENGTH - 8)}-${slugCounter++}`;
  }

  // 4. SKU
  if (rawBody.sku !== undefined && typeof rawBody.sku !== 'string') {
    return { valid: false, status: 400, error: 'Product SKU must be a string.' };
  }
  const rawSku =
    rawBody.sku !== undefined
      ? rawBody.sku.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_PRODUCT_SKU_LENGTH)
      : String(currentProduct?.sku || '').trim();
  let finalSku = rawSku || `SKU-${Date.now().toString(36).toUpperCase()}`;
  let skuCounter = 1;
  while (
    (existingProducts || []).some(
      (p) => p && p.id !== currentProduct?.id && p.sku && p.sku.toLowerCase() === finalSku.toLowerCase()
    )
  ) {
    finalSku = `${finalSku.slice(0, MAX_PRODUCT_SKU_LENGTH - 6)}-${skuCounter++}`;
  }

  // 5. Prices
  const salePrice =
    rawBody.salePrice !== undefined
      ? Number(rawBody.salePrice)
      : Number(currentProduct?.salePrice ?? 0);
  if (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > MAX_PRODUCT_PRICE) {
    return { valid: false, status: 400, error: 'Sale price must be a valid non-negative number.' };
  }
  if (mode === 'create' && salePrice <= 0) {
    return { valid: false, status: 400, error: 'Sale price must be greater than 0.' };
  }

  const regularPriceRaw =
    rawBody.regularPrice !== undefined
      ? Number(rawBody.regularPrice)
      : Number(currentProduct?.regularPrice ?? salePrice);
  if (!Number.isFinite(regularPriceRaw) || regularPriceRaw < 0 || regularPriceRaw > MAX_PRODUCT_PRICE) {
    return { valid: false, status: 400, error: 'Regular price must be a valid non-negative number.' };
  }
  const regularPrice = regularPriceRaw > 0 ? regularPriceRaw : salePrice;

  let costPrice: number | undefined = currentProduct?.costPrice;
  if (rawBody.costPrice !== undefined) {
    if (rawBody.costPrice === '' || rawBody.costPrice === null) {
      costPrice = undefined;
    } else {
      const cp = Number(rawBody.costPrice);
      if (!Number.isFinite(cp) || cp < 0 || cp > MAX_PRODUCT_PRICE) {
        return { valid: false, status: 400, error: 'Cost price must be a valid non-negative number.' };
      }
      costPrice = Math.round(cp * 100) / 100;
    }
  }

  const discountPercentage =
    regularPrice > salePrice && regularPrice > 0
      ? Math.min(100, Math.max(0, Math.round(((regularPrice - salePrice) / regularPrice) * 100)))
      : 0;

  // 6. Stock & Threshold
  const stockQuantity =
    rawBody.stockQuantity !== undefined
      ? Number(rawBody.stockQuantity)
      : Number(currentProduct?.stockQuantity ?? (mode === 'create' ? 10 : 0));
  if (!Number.isFinite(stockQuantity) || stockQuantity < 0 || stockQuantity > MAX_PRODUCT_STOCK) {
    return { valid: false, status: 400, error: `Stock quantity must be a valid number between 0 and ${MAX_PRODUCT_STOCK}.` };
  }

  const lowStockThreshold =
    rawBody.lowStockThreshold !== undefined && rawBody.lowStockThreshold !== '' && rawBody.lowStockThreshold !== null
      ? Number(rawBody.lowStockThreshold)
      : Number(currentProduct?.lowStockThreshold ?? 5);
  if (!Number.isFinite(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > MAX_PRODUCT_STOCK) {
    return { valid: false, status: 400, error: 'Low stock threshold must be a valid non-negative number.' };
  }

  // 7. Status
  const rawStatus =
    rawBody.productStatus !== undefined
      ? String(rawBody.productStatus || '').trim().toLowerCase()
      : String(currentProduct?.productStatus || 'active').trim().toLowerCase();
  if (!ALLOWED_PRODUCT_STATUSES.has(rawStatus as any)) {
    return { valid: false, status: 400, error: 'Product status must be "active", "draft", or "archived".' };
  }
  const productStatus = rawStatus as 'active' | 'draft' | 'archived';

  // 8. Images & Video
  let images: string[] = Array.isArray(currentProduct?.images) ? [...currentProduct!.images] : [];
  if (rawBody.images !== undefined) {
    if (!Array.isArray(rawBody.images)) {
      return { valid: false, status: 400, error: 'Product images must be an array of URLs.' };
    }
    if (rawBody.images.length > MAX_PRODUCT_IMAGES) {
      return { valid: false, status: 400, error: `A product can have at most ${MAX_PRODUCT_IMAGES} images.` };
    }
    const cleanImages: string[] = [];
    for (const img of rawBody.images) {
      if (typeof img !== 'string') {
        return { valid: false, status: 400, error: 'Each product image must be a valid URL string.' };
      }
      const trimmedImg = img.trim();
      if (!trimmedImg) continue;
      if (trimmedImg.startsWith('data:')) {
        return { valid: false, status: 400, error: 'Raw base64 images are not allowed. Please upload via the CDN uploader.' };
      }
      if (!isSafeCatalogAssetUrl(trimmedImg)) {
        return { valid: false, status: 400, error: 'Product image must be a valid http(s):// URL or root-relative path.' };
      }
      cleanImages.push(trimmedImg);
    }
    images = cleanImages;
  }

  let videoUrl: string | undefined = currentProduct?.videoUrl;
  if (rawBody.videoUrl !== undefined) {
    if (rawBody.videoUrl === '' || rawBody.videoUrl === null) {
      videoUrl = undefined;
    } else if (typeof rawBody.videoUrl !== 'string') {
      return { valid: false, status: 400, error: 'Video URL must be a valid string.' };
    } else {
      const trimmedVideo = rawBody.videoUrl.trim();
      if (trimmedVideo.startsWith('data:')) {
        return { valid: false, status: 400, error: 'Raw base64 videos are not allowed. Please upload via the CDN uploader.' };
      }
      if (trimmedVideo && !isSafeCatalogAssetUrl(trimmedVideo)) {
        return { valid: false, status: 400, error: 'Video URL must be a valid http(s):// link.' };
      }
      videoUrl = trimmedVideo || undefined;
    }
  }

  // 9. Rich Descriptions (strictly sanitized server-side too!)
  const shortDescription =
    rawBody.shortDescription !== undefined
      ? sanitizeProductRichHtml(typeof rawBody.shortDescription === 'string' ? rawBody.shortDescription : '')
      : String(currentProduct?.shortDescription || '');

  const fullDescription =
    rawBody.fullDescription !== undefined
      ? sanitizeProductRichHtml(typeof rawBody.fullDescription === 'string' ? rawBody.fullDescription : '')
      : String(currentProduct?.fullDescription || '');

  // 10. Variants
  let variants: ProductVariant[] = Array.isArray(currentProduct?.variants) ? currentProduct!.variants : [];
  const rawVariantsInput = rawBody.variants !== undefined ? rawBody.variants : rawBody.variations;
  if (rawVariantsInput !== undefined) {
    if (!Array.isArray(rawVariantsInput)) {
      return { valid: false, status: 400, error: 'Product variants must be an array.' };
    }
    if (rawVariantsInput.length > MAX_PRODUCT_VARIANTS) {
      return { valid: false, status: 400, error: `A product can have at most ${MAX_PRODUCT_VARIANTS} variants.` };
    }
    const cleanVariants: ProductVariant[] = [];
    for (let i = 0; i < rawVariantsInput.length; i++) {
      const v = rawVariantsInput[i];
      if (!v || typeof v !== 'object') continue;
      const vName = String(v.name || v.title || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
      if (!vName) continue;
      const vImg = typeof v.image === 'string' ? v.image.trim() : '';
      if (vImg) {
        if (vImg.startsWith('data:') || !isSafeCatalogAssetUrl(vImg)) {
          return { valid: false, status: 400, error: `Variant "${vName}" has an invalid image URL.` };
        }
      }
      const vPrice = v.price !== undefined && v.price !== null && v.price !== '' ? Number(v.price) : undefined;
      if (vPrice !== undefined && (!Number.isFinite(vPrice) || vPrice < 0 || vPrice > MAX_PRODUCT_PRICE)) {
        return { valid: false, status: 400, error: `Variant "${vName}" has an invalid sale price.` };
      }
      const vRegPrice =
        v.regularPrice !== undefined && v.regularPrice !== null && v.regularPrice !== '' ? Number(v.regularPrice) : undefined;
      if (vRegPrice !== undefined && (!Number.isFinite(vRegPrice) || vRegPrice < 0 || vRegPrice > MAX_PRODUCT_PRICE)) {
        return { valid: false, status: 400, error: `Variant "${vName}" has an invalid regular price.` };
      }
      const vStock =
        v.stockQuantity !== undefined && v.stockQuantity !== null && v.stockQuantity !== ''
          ? Number(v.stockQuantity)
          : undefined;
      if (vStock !== undefined && (!Number.isFinite(vStock) || vStock < 0 || vStock > MAX_PRODUCT_STOCK)) {
        return { valid: false, status: 400, error: `Variant "${vName}" has an invalid stock quantity.` };
      }
      cleanVariants.push({
        id: typeof v.id === 'string' && v.id.trim() ? v.id.trim().slice(0, 80) : `var-${Date.now()}-${i + 1}`,
        name: vName,
        ...(vImg ? { image: vImg } : {}),
        ...(vPrice !== undefined ? { price: vPrice } : {}),
        ...(vRegPrice !== undefined ? { regularPrice: vRegPrice } : {}),
        ...(typeof v.sku === 'string' && v.sku.trim() ? { sku: v.sku.trim().slice(0, 80) } : {}),
        ...(vStock !== undefined ? { stockQuantity: Math.round(vStock) } : {}),
        ...(typeof v.color === 'string' && v.color.trim() ? { color: v.color.trim().slice(0, 60) } : {}),
        ...(typeof v.size === 'string' && v.size.trim() ? { size: v.size.trim().slice(0, 60) } : {}),
      });
    }
    variants = cleanVariants;
  }

  // 11. Specifications
  let specifications = currentProduct?.specifications ?? {};
  if (rawBody.specifications !== undefined) {
    if (Array.isArray(rawBody.specifications)) {
      specifications = rawBody.specifications
        .filter((s: any) => s && typeof s === 'object' && typeof s.key === 'string' && s.key.trim())
        .slice(0, 100)
        .map((s: any) => ({
          key: String(s.key).trim().slice(0, 120),
          value: String(s.value ?? '').trim().slice(0, 300),
        }));
    } else if (rawBody.specifications && typeof rawBody.specifications === 'object') {
      const cleanSpecObj: Record<string, string> = {};
      for (const [k, val] of Object.entries(rawBody.specifications).slice(0, 100)) {
        const ck = String(k || '').trim().slice(0, 120);
        if (!ck) continue;
        cleanSpecObj[ck] = String(val ?? '').trim().slice(0, 300);
      }
      specifications = cleanSpecObj;
    }
  }

  // 12. Flags, Delivery, Display Order, Misc
  const requireAdvanceDelivery =
    rawBody.requireAdvanceDelivery !== undefined
      ? Boolean(rawBody.requireAdvanceDelivery)
      : Boolean(currentProduct?.requireAdvanceDelivery);

  let advanceDeliveryAmount = currentProduct?.advanceDeliveryAmount ?? 0;
  if (rawBody.advanceDeliveryAmount !== undefined) {
    const adv = Number(rawBody.advanceDeliveryAmount || 0);
    if (!Number.isFinite(adv) || adv < 0 || adv > MAX_PRODUCT_PRICE) {
      return { valid: false, status: 400, error: 'Advance delivery amount must be a valid non-negative number.' };
    }
    advanceDeliveryAmount = Math.round(adv);
  }

  const rawFreeDel =
    rawBody.isFreeDelivery !== undefined
      ? Boolean(rawBody.isFreeDelivery)
      : rawBody.isFreeShipping !== undefined
        ? Boolean(rawBody.isFreeShipping)
        : Boolean(currentProduct?.isFreeDelivery || currentProduct?.isFreeShipping);
  const isFreeDelivery = !requireAdvanceDelivery && rawFreeDel;

  let tags =
    rawBody.tags !== undefined
      ? sanitizeStringArray(rawBody.tags, 40, 60)
      : Array.isArray(currentProduct?.tags)
        ? [...currentProduct!.tags]
        : [];
  if (isFreeDelivery && !tags.includes('free-delivery')) {
    tags.push('free-delivery');
  } else if (!isFreeDelivery) {
    tags = tags.filter((t) => t.toLowerCase() !== 'free-delivery');
  }

  const features =
    rawBody.features !== undefined
      ? sanitizeStringArray(rawBody.features, 40, 200)
      : Array.isArray(currentProduct?.features)
        ? currentProduct!.features
        : [];
  const colors =
    rawBody.colors !== undefined
      ? sanitizeStringArray(rawBody.colors, 50, 60)
      : Array.isArray(currentProduct?.colors)
        ? currentProduct!.colors
        : [];
  const sizes =
    rawBody.sizes !== undefined
      ? sanitizeStringArray(rawBody.sizes, 50, 60)
      : Array.isArray(currentProduct?.sizes)
        ? currentProduct!.sizes
        : [];
  const seoKeywords =
    rawBody.seoKeywords !== undefined
      ? sanitizeStringArray(rawBody.seoKeywords, 30, 80)
      : Array.isArray(currentProduct?.seoKeywords)
        ? currentProduct!.seoKeywords
        : [];

  const displayOrderInput =
    rawBody.displayOrder !== undefined && rawBody.displayOrder !== null && rawBody.displayOrder !== ''
      ? Number(rawBody.displayOrder)
      : currentProduct?.displayOrder;
  if (displayOrderInput !== undefined && (!Number.isFinite(displayOrderInput) || displayOrderInput < 1 || displayOrderInput > 100000)) {
    return { valid: false, status: 400, error: 'Display order must be a valid number between 1 and 100,000.' };
  }

  const weightKg =
    rawBody.weightKg !== undefined && rawBody.weightKg !== '' && rawBody.weightKg !== null
      ? Number(rawBody.weightKg)
      : currentProduct?.weightKg;
  if (weightKg !== undefined && (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 10000)) {
    return { valid: false, status: 400, error: 'Weight (kg) must be a valid non-negative number.' };
  }

  const barcode =
    rawBody.barcode !== undefined
      ? (typeof rawBody.barcode === 'string' ? rawBody.barcode.trim().slice(0, 80) || undefined : undefined)
      : currentProduct?.barcode;
  const seoTitle =
    rawBody.seoTitle !== undefined
      ? (typeof rawBody.seoTitle === 'string' ? rawBody.seoTitle.trim().slice(0, 160) || undefined : undefined)
      : currentProduct?.seoTitle;
  const seoDescription =
    rawBody.seoDescription !== undefined
      ? (typeof rawBody.seoDescription === 'string' ? rawBody.seoDescription.trim().slice(0, 320) || undefined : undefined)
      : currentProduct?.seoDescription;

  return {
    valid: true,
    data: {
      name,
      slug: finalSlug,
      sku: finalSku,
      barcode,
      category,
      subcategory,
      brand,
      regularPrice,
      salePrice,
      costPrice,
      discountPercentage,
      stockQuantity: Math.round(stockQuantity),
      lowStockThreshold: Math.round(lowStockThreshold),
      images,
      videoUrl,
      shortDescription,
      fullDescription,
      features,
      specifications,
      variants,
      variations: variants,
      colors,
      sizes,
      tags,
      weightKg,
      trackStock: rawBody.trackStock !== undefined ? Boolean(rawBody.trackStock) : (currentProduct?.trackStock ?? true),
      allowBackorder: rawBody.allowBackorder !== undefined ? Boolean(rawBody.allowBackorder) : Boolean(currentProduct?.allowBackorder),
      productStatus,
      isNew: rawBody.isNew !== undefined ? Boolean(rawBody.isNew) : Boolean(currentProduct?.isNew),
      isTrending: rawBody.isTrending !== undefined ? Boolean(rawBody.isTrending) : Boolean(currentProduct?.isTrending),
      isBestSeller: rawBody.isBestSeller !== undefined ? Boolean(rawBody.isBestSeller) : Boolean(currentProduct?.isBestSeller),
      isFeatured: rawBody.isFeatured !== undefined ? Boolean(rawBody.isFeatured) : Boolean(currentProduct?.isFeatured),
      isFlashSale: rawBody.isFlashSale !== undefined ? Boolean(rawBody.isFlashSale) : Boolean(currentProduct?.isFlashSale),
      isFreeDelivery,
      isFreeShipping: isFreeDelivery,
      requireAdvanceDelivery,
      advanceDeliveryAmount,
      seoTitle,
      seoDescription,
      seoKeywords,
      ...(displayOrderInput !== undefined ? { displayOrder: Math.round(displayOrderInput) } : {}),
    },
  };
}

export interface BrandValidationResult {
  valid: boolean;
  status?: number;
  error?: string;
  data?: Omit<BrandItem, 'id'>;
}

export function validateBrandPayload(
  rawBody: Record<string, any>,
  options: { existingBrands: BrandItem[]; currentBrand?: BrandItem }
): BrandValidationResult {
  const { existingBrands, currentBrand } = options;
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid brand payload.' };
  }

  if (rawBody.name !== undefined && typeof rawBody.name !== 'string') {
    return { valid: false, status: 400, error: 'Brand name must be a valid text string.' };
  }
  const name =
    rawBody.name !== undefined
      ? rawBody.name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
      : String(currentBrand?.name || '').trim();
  if (!name) {
    return { valid: false, status: 400, error: 'Brand name is required.' };
  }
  if (name.length > MAX_BRAND_NAME_LENGTH) {
    return { valid: false, status: 400, error: `Brand name cannot exceed ${MAX_BRAND_NAME_LENGTH} characters.` };
  }

  const duplicate = (existingBrands || []).find(
    (b) => b && b.id !== currentBrand?.id && String(b.name || '').trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return { valid: false, status: 409, error: `A brand named "${duplicate.name}" already exists.` };
  }

  if (rawBody.origin !== undefined && rawBody.origin !== null && typeof rawBody.origin !== 'string') {
    return { valid: false, status: 400, error: 'Origin must be a valid text string.' };
  }
  const origin =
    rawBody.origin !== undefined
      ? (rawBody.origin ? String(rawBody.origin).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80) : 'Bangladesh')
      : String(currentBrand?.origin || 'Bangladesh').trim();

  if (rawBody.logoUrl !== undefined && rawBody.logoUrl !== null && typeof rawBody.logoUrl !== 'string') {
    return { valid: false, status: 400, error: 'Logo URL must be a valid string.' };
  }
  const logoUrl =
    rawBody.logoUrl !== undefined
      ? String(rawBody.logoUrl || '').trim() || undefined
      : currentBrand?.logoUrl;
  if (logoUrl && !isSafeCatalogAssetUrl(logoUrl)) {
    return { valid: false, status: 400, error: 'Brand logo must be a valid http(s):// URL or root-relative path.' };
  }

  if (rawBody.website !== undefined && rawBody.website !== null && typeof rawBody.website !== 'string') {
    return { valid: false, status: 400, error: 'Website URL must be a valid string.' };
  }
  const website =
    rawBody.website !== undefined
      ? String(rawBody.website || '').trim() || undefined
      : currentBrand?.website;
  if (website && !isSafeExternalHttpUrl(website)) {
    return { valid: false, status: 400, error: 'Brand website must be a valid http:// or https:// URL.' };
  }

  if (rawBody.description !== undefined && rawBody.description !== null && typeof rawBody.description !== 'string') {
    return { valid: false, status: 400, error: 'Description must be a valid text string.' };
  }
  const description =
    rawBody.description !== undefined
      ? String(rawBody.description || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 500) || undefined
      : currentBrand?.description;

  const isOfficial =
    rawBody.isOfficial !== undefined ? Boolean(rawBody.isOfficial) : currentBrand?.isOfficial !== false;

  return {
    valid: true,
    data: { name, origin, logoUrl, website, description, isOfficial },
  };
}

export interface AttributeValidationResult {
  valid: boolean;
  status?: number;
  error?: string;
  data?: Omit<ProductAttribute, 'id' | 'createdAt' | 'updatedAt'>;
}

export function validateAttributePayload(
  rawBody: Record<string, any>,
  options: { existingAttributes: ProductAttribute[]; currentAttribute?: ProductAttribute; defaultDisplayOrder?: number }
): AttributeValidationResult {
  const { existingAttributes, currentAttribute, defaultDisplayOrder = 1 } = options;
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, status: 400, error: 'Invalid attribute payload.' };
  }

  if (rawBody.name !== undefined && typeof rawBody.name !== 'string') {
    return { valid: false, status: 400, error: 'Attribute name must be a valid text string.' };
  }
  const name =
    rawBody.name !== undefined
      ? rawBody.name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
      : String(currentAttribute?.name || '').trim();
  if (!name) {
    return { valid: false, status: 400, error: 'Attribute name is required.' };
  }
  if (name.length > MAX_ATTRIBUTE_NAME_LENGTH) {
    return { valid: false, status: 400, error: `Attribute name cannot exceed ${MAX_ATTRIBUTE_NAME_LENGTH} characters.` };
  }

  if (rawBody.slug !== undefined && typeof rawBody.slug !== 'string') {
    return { valid: false, status: 400, error: 'Attribute slug must be a valid text string.' };
  }
  const slugSource =
    rawBody.slug !== undefined ? rawBody.slug.trim() : currentAttribute?.slug || name;
  const slug = slugSource
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    return { valid: false, status: 400, error: 'Attribute slug must contain English letters or numbers (e.g. color, size).' };
  }

  const duplicate = (existingAttributes || []).find(
    (a) =>
      a &&
      a.id !== currentAttribute?.id &&
      (String(a.slug || '').trim().toLowerCase() === slug.toLowerCase() ||
        String(a.name || '').trim().toLowerCase() === name.toLowerCase())
  );
  if (duplicate) {
    return {
      valid: false,
      status: 409,
      error: `An attribute named "${duplicate.name}" (/${duplicate.slug}) already exists.`,
    };
  }

  const rawType =
    rawBody.type !== undefined ? String(rawBody.type || '').trim().toLowerCase() : currentAttribute?.type || 'button';
  if (!ALLOWED_ATTRIBUTE_TYPES.has(rawType as any)) {
    return { valid: false, status: 400, error: 'Attribute type must be "button", "color", "select", or "radio".' };
  }
  const type = rawType as 'button' | 'color' | 'select' | 'radio';

  let values: AttributeValue[] = Array.isArray(currentAttribute?.values) ? currentAttribute!.values : [];
  if (rawBody.values !== undefined) {
    if (!Array.isArray(rawBody.values)) {
      return { valid: false, status: 400, error: 'Attribute values must be an array.' };
    }
    if (rawBody.values.length > MAX_ATTRIBUTE_VALUES) {
      return { valid: false, status: 400, error: `An attribute can have at most ${MAX_ATTRIBUTE_VALUES} values.` };
    }
    const seen = new Set<string>();
    const cleanValues: AttributeValue[] = [];
    for (let i = 0; i < rawBody.values.length; i++) {
      const item = rawBody.values[i];
      if (!item || typeof item !== 'object') {
        return { valid: false, status: 400, error: `Invalid attribute value at index ${i}.` };
      }
      const label = String(item.label || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
      if (!label) continue;
      const valSlug =
        String(item.value || label)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 80) || label.toLowerCase();
      const dedupKey = `${label.toLowerCase()}|${valSlug}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      let colorCode: string | undefined = undefined;
      if (type === 'color' && item.colorCode !== undefined && item.colorCode !== null && String(item.colorCode).trim() !== '') {
        const cleanHex = String(item.colorCode).trim();
        if (!HEX_COLOR_RE.test(cleanHex)) {
          return { valid: false, status: 400, error: `Invalid hex color code "${cleanHex}" for "${label}".` };
        }
        colorCode = cleanHex;
      }

      cleanValues.push({
        id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 80) : `val-${Date.now()}-${i + 1}`,
        label,
        value: valSlug,
        ...(colorCode ? { colorCode } : {}),
      });
    }
    values = cleanValues;
  }

  const displayOrderRaw =
    rawBody.displayOrder !== undefined && rawBody.displayOrder !== null && rawBody.displayOrder !== ''
      ? Number(rawBody.displayOrder)
      : Number(currentAttribute?.displayOrder ?? defaultDisplayOrder);
  if (!Number.isFinite(displayOrderRaw) || displayOrderRaw < 0 || displayOrderRaw > 10000) {
    return { valid: false, status: 400, error: 'Display order must be a valid number between 0 and 10,000.' };
  }

  const isActive = rawBody.isActive !== undefined ? Boolean(rawBody.isActive) : currentAttribute?.isActive !== false;

  return {
    valid: true,
    data: {
      name,
      slug,
      type,
      values,
      isActive,
      displayOrder: Math.round(displayOrderRaw),
    },
  };
}
