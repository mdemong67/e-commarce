import type { AbandonedCheckout, OrderItem, ShippingAddress } from '../types';

export const ABANDONED_ALLOWED_STATUSES = [
  'Abandoned',
  'Contacted',
  'Converted',
  'Dismissed',
] as const;

export type AbandonedStatus = (typeof ABANDONED_ALLOWED_STATUSES)[number];

export const ABANDONED_MAX_STORED_RECORDS = 1000;
export const ABANDONED_MAX_ITEMS = 50;
export const ABANDONED_MAX_NAME_LENGTH = 120;
export const ABANDONED_MAX_EMAIL_LENGTH = 200;
export const ABANDONED_MAX_ADDRESS_LENGTH = 400;
export const ABANDONED_MAX_LOCATION_LENGTH = 80;
export const ABANDONED_MAX_NOTES_LENGTH = 1000;
export const ABANDONED_MAX_AMOUNT = 9_999_999_999.99;

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_BASIC_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLen);
}

/**
 * Normalizes Bangladesh mobile phone numbers to canonical 11-digit `01XXXXXXXXX`.
 * Handles `+8801...`, `8801...`, `88001...` (14-digit), and `1XXXXXXXXX` (10-digit).
 */
export function normalizeBdAbandonedPhone(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  let digits = String(raw).replace(/\D/g, '');
  if (digits.startsWith('88001') && digits.length === 14) {
    digits = digits.slice(3);
  } else if (digits.startsWith('8801') && digits.length === 13) {
    digits = digits.slice(2);
  } else if (digits.startsWith('880') && digits.length >= 13) {
    digits = '0' + digits.slice(3);
  } else if (digits.length === 10 && digits.startsWith('1')) {
    digits = '0' + digits;
  }
  return digits;
}

export function isValidBdAbandonedPhone(raw: unknown): boolean {
  const normalized = normalizeBdAbandonedPhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}

/**
 * Produces a safe WhatsApp international BD phone (`8801XXXXXXXXX`) or `null` if invalid.
 */
export function formatAbandonedWhatsAppPhone(raw: unknown): string | null {
  const norm = normalizeBdAbandonedPhone(raw);
  if (/^01[3-9]\d{8}$/.test(norm)) {
    return `88${norm}`;
  }
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

/**
 * Produces a safe `tel:` URI value containing only digits and optional leading `+`.
 */
export function formatAbandonedTelHref(raw: unknown): string | null {
  // Strip any URI/DTMF injection suffixes like ';ext=1', ',123', '#...' before extracting digits
  const base = String(raw || '').split(/[;,#*]/)[0].trim();
  const norm = normalizeBdAbandonedPhone(base);
  if (/^01[3-9]\d{8}$/.test(norm)) {
    return `tel:${norm}`;
  }
  const cleaned = base.replace(/[^\d+]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) return null;
  const safe = cleaned.startsWith('+') ? `+${digitsOnly}` : digitsOnly;
  return `tel:${safe}`;
}

function sanitizeMoney(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return 0;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(ABANDONED_MAX_AMOUNT, Math.round(n * 100) / 100);
}

function sanitizeSafeEmail(raw: unknown): string | undefined {
  const cleaned = cleanText(raw, ABANDONED_MAX_EMAIL_LENGTH).toLowerCase();
  if (!cleaned || !EMAIL_BASIC_RE.test(cleaned)) return undefined;
  return cleaned;
}

function sanitizeSafeImageUrl(raw: unknown): string {
  const cleaned = cleanText(raw, 600);
  if (!cleaned) return '';
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) return cleaned;
  try {
    const parsed = new URL(cleaned);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !/\.svg$/i.test(parsed.pathname)) {
      return parsed.toString();
    }
  } catch {
    // ignore invalid image url
  }
  return '';
}

function sanitizeShippingAddress(raw: unknown, fallbackName: string, fallbackPhone: string, fallbackEmail?: string): Partial<ShippingAddress> {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const email = sanitizeSafeEmail(src.email) || fallbackEmail;
  const out: Partial<ShippingAddress> = {
    fullName: cleanText(src.fullName, ABANDONED_MAX_NAME_LENGTH) || fallbackName,
    phone: normalizeBdAbandonedPhone(src.phone) || fallbackPhone,
    ...(email ? { email } : {}),
    division: cleanText(src.division, 80) || 'Dhaka',
    district: cleanText(src.district, 80) || 'Dhaka',
    thana: cleanText(src.thana, 100),
    address: cleanText(src.address, ABANDONED_MAX_ADDRESS_LENGTH),
  };
  const orderNotes = cleanText(src.orderNotes, 500);
  if (orderNotes) out.orderNotes = orderNotes;
  return out;
}

function sanitizeItems(raw: unknown): OrderItem[] {
  if (!Array.isArray(raw)) return [];
  const clean: OrderItem[] = [];
  const limit = Math.min(raw.length, ABANDONED_MAX_ITEMS);
  for (let i = 0; i < limit; i++) {
    const it = raw[i] as any;
    if (!it || typeof it !== 'object') continue;
    const productName = cleanText(it.productName || it.name, 200);
    if (!productName) continue;
    const qtyRaw = Number(it.quantity);
    const quantity = Number.isFinite(qtyRaw) ? Math.min(999, Math.max(1, Math.floor(qtyRaw))) : 1;
    const price = sanitizeMoney(it.price);
    const item: OrderItem = {
      productId: cleanText(it.productId || it.id, 120) || `item-${i + 1}`,
      productName,
      image: sanitizeSafeImageUrl(it.image),
      price,
      quantity,
    };
    const selectedVariation = cleanText(it.selectedVariation, 120);
    if (selectedVariation) item.selectedVariation = selectedVariation;
    const selectedColor = cleanText(it.selectedColor, 60);
    if (selectedColor) item.selectedColor = selectedColor;
    const selectedSize = cleanText(it.selectedSize, 60);
    if (selectedSize) item.selectedSize = selectedSize;
    if (it.selectedVariant && typeof it.selectedVariant === 'object' && !Array.isArray(it.selectedVariant)) {
      const sv = it.selectedVariant;
      item.selectedVariant = {
        id: cleanText(sv.id, 120) || 'var',
        name: cleanText(sv.name, 120) || selectedVariation || '',
        price: sanitizeMoney(sv.price ?? price),
        ...(sv.sku ? { sku: cleanText(sv.sku, 80) } : {}),
        ...(sv.image ? { image: sanitizeSafeImageUrl(sv.image) } : {}),
      } as any;
    }
    clean.push(item);
  }
  return clean;
}

export interface ValidatedAbandonedCaptureData {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: Partial<ShippingAddress>;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  deliveryLocation: string;
}

/**
 * Validates and sanitizes public storefront capture payload (`POST /api/abandoned-checkouts`).
 * Deliberately ignores client-supplied `id`, `status`, and `notes` to prevent lead tampering.
 */
export function validateAbandonedCaptureInput(
  body: unknown
): { valid: boolean; data?: ValidatedAbandonedCaptureData; error?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid checkout capture payload' };
  }
  const input = body as Record<string, unknown>;
  const phone = normalizeBdAbandonedPhone(input.customerPhone);
  if (!isValidBdAbandonedPhone(phone)) {
    return { valid: false, error: 'Valid Bangladesh mobile number (01XXXXXXXXX) is required' };
  }

  const items = sanitizeItems(input.items);
  if (items.length === 0) {
    return { valid: false, error: 'At least one cart item is required' };
  }

  const customerName = cleanText(input.customerName, ABANDONED_MAX_NAME_LENGTH) || 'Guest Shopper';
  const customerEmail = sanitizeSafeEmail(input.customerEmail);
  const shippingAddress = sanitizeShippingAddress(input.shippingAddress, customerName, phone, customerEmail);
  const resolvedEmail = customerEmail || shippingAddress.email;

  const computedItemsSubtotal = Math.round(
    items.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0) * 100
  ) / 100;
  const subtotal = sanitizeMoney(input.subtotal) || computedItemsSubtotal;
  const discountAmount = Math.min(subtotal, sanitizeMoney(input.discountAmount));
  const rawTotal = sanitizeMoney(input.totalAmount);
  const totalAmount = rawTotal > 0 ? rawTotal : Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const deliveryLocation = cleanText(input.deliveryLocation, ABANDONED_MAX_LOCATION_LENGTH) || 'Inside Dhaka';

  return {
    valid: true,
    data: {
      customerName,
      customerPhone: phone,
      ...(resolvedEmail ? { customerEmail: resolvedEmail } : {}),
      shippingAddress,
      items,
      subtotal,
      discountAmount,
      totalAmount,
      deliveryLocation,
    },
  };
}

export interface ValidatedAbandonedAdminUpdate {
  status?: AbandonedStatus;
  notes?: string | undefined;
  hasNotesUpdate?: boolean;
}

/**
 * Validates admin status/notes patch payload (`PUT /api/abandoned-checkouts/:id`).
 */
export function validateAbandonedUpdateInput(
  body: unknown
): { valid: boolean; patch?: ValidatedAbandonedAdminUpdate; error?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid update payload' };
  }
  const input = body as Record<string, unknown>;
  const patch: ValidatedAbandonedAdminUpdate = {};
  let hasAny = false;

  if (input.status !== undefined) {
    if (typeof input.status !== 'string' || !(ABANDONED_ALLOWED_STATUSES as readonly string[]).includes(input.status)) {
      return {
        valid: false,
        error: `Invalid status. Allowed values: ${ABANDONED_ALLOWED_STATUSES.join(', ')}`,
      };
    }
    patch.status = input.status as AbandonedStatus;
    hasAny = true;
  }

  if ('notes' in input) {
    if (input.notes !== null && input.notes !== undefined && typeof input.notes !== 'string') {
      return { valid: false, error: 'Notes must be a text string' };
    }
    const cleaned = input.notes ? cleanText(input.notes, ABANDONED_MAX_NOTES_LENGTH + 1) : '';
    if (cleaned.length > ABANDONED_MAX_NOTES_LENGTH) {
      return { valid: false, error: `Notes must be ${ABANDONED_MAX_NOTES_LENGTH} characters or fewer` };
    }
    patch.notes = cleaned || undefined;
    patch.hasNotesUpdate = true;
    hasAny = true;
  }

  if (!hasAny) {
    return { valid: false, error: 'Provide status or notes to update' };
  }

  return { valid: true, patch };
}

/**
 * Sanitizes imported abandoned checkouts during admin backup restore (`POST /api/admin/import-db`).
 */
export function sanitizeImportedAbandonedCheckouts(rawList: unknown): AbandonedCheckout[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const result: AbandonedCheckout[] = [];

  for (let i = 0; i < rawList.length && result.length < ABANDONED_MAX_STORED_RECORDS; i++) {
    const item = rawList[i] as any;
    if (!item || typeof item !== 'object') continue;
    const phone = normalizeBdAbandonedPhone(item.customerPhone ?? item.customer_phone);
    if (!phone || phone.length < 10) continue;

    const rawId = cleanText(item.id, 120);
    const id = rawId || `AB-IMP-${Date.now()}-${i}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const customerName = cleanText(item.customerName ?? item.customer_name, ABANDONED_MAX_NAME_LENGTH) || 'Guest Shopper';
    const customerEmail = sanitizeSafeEmail(item.customerEmail ?? item.customer_email);
    const shippingAddress = sanitizeShippingAddress(
      item.shippingAddress ?? item.shipping_address,
      customerName,
      phone,
      customerEmail
    );
    const items = sanitizeItems(item.items);
    const subtotal = sanitizeMoney(item.subtotal);
    const discountAmount = Math.min(subtotal || ABANDONED_MAX_AMOUNT, sanitizeMoney(item.discountAmount ?? item.discount_amount));
    const totalAmount = sanitizeMoney(item.totalAmount ?? item.total_amount);
    const rawStatus = String(item.status || 'Abandoned');
    const status: AbandonedStatus = (ABANDONED_ALLOWED_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as AbandonedStatus)
      : 'Abandoned';
    const notes = cleanText(item.notes, ABANDONED_MAX_NOTES_LENGTH) || undefined;
    const deliveryLocation =
      cleanText(item.deliveryLocation ?? item.delivery_location, ABANDONED_MAX_LOCATION_LENGTH) || 'Inside Dhaka';

    const createdAtRaw = item.createdAt || item.created_at;
    const createdAt =
      typeof createdAtRaw === 'string' && !Number.isNaN(Date.parse(createdAtRaw))
        ? new Date(createdAtRaw).toISOString()
        : new Date().toISOString();
    const updatedAtRaw = item.updatedAt || item.updated_at;
    const updatedAt =
      typeof updatedAtRaw === 'string' && !Number.isNaN(Date.parse(updatedAtRaw))
        ? new Date(updatedAtRaw).toISOString()
        : createdAt;

    result.push({
      id,
      customerName,
      customerPhone: phone,
      ...(customerEmail || shippingAddress.email ? { customerEmail: customerEmail || shippingAddress.email } : {}),
      shippingAddress,
      items,
      subtotal,
      discountAmount,
      totalAmount,
      deliveryLocation: deliveryLocation as any,
      status,
      ...(notes ? { notes } : {}),
      createdAt,
      updatedAt,
    });
  }

  return result.sort(compareAbandonedByDateDesc);
}

export function compareAbandonedByDateDesc(a: Partial<AbandonedCheckout>, b: Partial<AbandonedCheckout>): number {
  const tsA = Date.parse(a.createdAt || '') || 0;
  const tsB = Date.parse(b.createdAt || '') || 0;
  if (tsA !== tsB) return tsB - tsA;
  return String(b.id || '').localeCompare(String(a.id || ''));
}
