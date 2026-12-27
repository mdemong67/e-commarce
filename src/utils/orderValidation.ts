import type {
  AdvancePaymentInfo,
  Order,
  OrderCourierInfo,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingAddress,
} from '../types';
import { ALLOWED_ADVANCE_METHODS } from './advanceDeliveryValidation';

export const ORDER_ALLOWED_STATUSES: readonly OrderStatus[] = [
  'Needs Review',
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
];

export const ORDER_ALLOWED_PAYMENT_STATUSES: readonly string[] = [
  'Pending',
  'Paid',
  'Failed',
  'Refunded',
  'Partially Paid',
];

export const STOREFRONT_PAYMENT_METHODS = [
  'Cash on Delivery',
  'bKash',
  'Nagad',
  'Rocket',
  'SSLCommerz / Card',
] as const;

export const MANUAL_PAYMENT_METHODS = [
  ...STOREFRONT_PAYMENT_METHODS,
  'Bank Transfer',
] as const;

export const ORDER_MAX_ITEMS = 100;
export const ORDER_MAX_QTY_PER_ITEM = 500;
export const ORDER_MAX_AMOUNT = 9_999_999_999.99;
export const ORDER_MAX_BULK_DELETE = 100;
export const ORDER_MAX_NOTE_LENGTH = 2000;
export const ORDER_MAX_REASON_LENGTH = 500;

export const COURIER_PARTNERS: readonly string[] = [
  'Steadfast',
  'Pathao',
  'CarryBee',
  'RedX',
];

export const COURIER_BRAND_LOGOS: Record<string, string> = {
  steadfast: '/images/couriers/steadfast-icon.svg',
  pathao: '/images/couriers/pathao-icon.svg',
  carrybee: '/images/couriers/carrybee.png',
  redx: '/images/couriers/redx.svg',
};

export function getCourierLogo(name?: string): string | null {
  if (!name) return null;
  const key = name.toLowerCase().replace(/[^a-z]/g, '');
  for (const [cKey, logo] of Object.entries(COURIER_BRAND_LOGOS)) {
    if (key.includes(cKey)) return logo;
  }
  return null;
}

export const BD_DISTRICT_TO_DIVISION: Record<string, string> = {
  // Dhaka Division
  Dhaka: 'Dhaka',
  Faridpur: 'Dhaka',
  Gazipur: 'Dhaka',
  Gopalganj: 'Dhaka',
  Kishoreganj: 'Dhaka',
  Madaripur: 'Dhaka',
  Manikganj: 'Dhaka',
  Munshiganj: 'Dhaka',
  Narayanganj: 'Dhaka',
  Narsingdi: 'Dhaka',
  Rajbari: 'Dhaka',
  Shariatpur: 'Dhaka',
  Tangail: 'Dhaka',
  // Chattogram Division
  Bandarban: 'Chattogram',
  Brahmanbaria: 'Chattogram',
  Chandpur: 'Chattogram',
  Chattogram: 'Chattogram',
  "Cox's Bazar": 'Chattogram',
  Cumilla: 'Chattogram',
  Feni: 'Chattogram',
  Khagrachhari: 'Chattogram',
  Lakshmipur: 'Chattogram',
  Noakhali: 'Chattogram',
  Rangamati: 'Chattogram',
  // Rajshahi Division
  Bogura: 'Rajshahi',
  Chapainawabganj: 'Rajshahi',
  Joypurhat: 'Rajshahi',
  Naogaon: 'Rajshahi',
  Natore: 'Rajshahi',
  Pabna: 'Rajshahi',
  Rajshahi: 'Rajshahi',
  Sirajganj: 'Rajshahi',
  // Khulna Division
  Bagerhat: 'Khulna',
  Chuadanga: 'Khulna',
  Jashore: 'Khulna',
  Jhenaidah: 'Khulna',
  Khulna: 'Khulna',
  Kushtia: 'Khulna',
  Magura: 'Khulna',
  Meherpur: 'Khulna',
  Narail: 'Khulna',
  Satkhira: 'Khulna',
  // Barishal Division
  Barguna: 'Barishal',
  Barishal: 'Barishal',
  Bhola: 'Barishal',
  Jhalokathi: 'Barishal',
  Jhalokati: 'Barishal',
  Patuakhali: 'Barishal',
  Pirojpur: 'Barishal',
  // Sylhet Division
  Habiganj: 'Sylhet',
  Moulvibazar: 'Sylhet',
  Sunamganj: 'Sylhet',
  Sylhet: 'Sylhet',
  // Rangpur Division
  Dinajpur: 'Rangpur',
  Gaibandha: 'Rangpur',
  Kurigram: 'Rangpur',
  Lalmonirhat: 'Rangpur',
  Nilphamari: 'Rangpur',
  Panchagarh: 'Rangpur',
  Rangpur: 'Rangpur',
  Thakurgaon: 'Rangpur',
  // Mymensingh Division
  Jamalpur: 'Mymensingh',
  Mymensingh: 'Mymensingh',
  Netrokona: 'Mymensingh',
  Sherpur: 'Mymensingh',
};

export function resolveDivisionForDistrict(district?: string): string {
  if (!district) return 'Dhaka';
  const trimmed = district.trim();
  if (BD_DISTRICT_TO_DIVISION[trimmed]) return BD_DISTRICT_TO_DIVISION[trimmed];
  const lower = trimmed.toLowerCase();
  for (const [dist, div] of Object.entries(BD_DISTRICT_TO_DIVISION)) {
    if (dist.toLowerCase() === lower) return div;
  }
  return 'Dhaka';
}

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_BASIC_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function cleanOrderText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLen);
}

/**
 * Normalizes Bangladesh phone numbers to canonical 11-digit `01XXXXXXXXX`.
 */
export function normalizeOrderPhone(raw: unknown): string {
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

export function isValidBdOrderPhone(raw: unknown): boolean {
  return /^01[3-9]\d{8}$/.test(normalizeOrderPhone(raw));
}

/**
 * Returns normalized WhatsApp phone (`8801XXXXXXXXX`) without double-`88` prefixing.
 */
export function formatOrderWhatsAppPhone(raw: unknown): string | null {
  const norm = normalizeOrderPhone(raw);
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
 * Returns safe `tel:` href stripping URI/DTMF injection suffixes.
 */
export function formatOrderTelHref(raw: unknown): string | null {
  const base = String(raw || '').split(/[;,#*]/)[0].trim();
  const norm = normalizeOrderPhone(base);
  if (/^01[3-9]\d{8}$/.test(norm)) {
    return `tel:${norm}`;
  }
  const cleaned = base.replace(/[^\d+]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) return null;
  const safe = cleaned.startsWith('+') ? `+${digitsOnly}` : digitsOnly;
  return `tel:${safe}`;
}

/**
 * Canonicalizes and validates paymentMethod against strict allowlist (ORD-02).
 * Prevents bypassing COD limits, zone rules, advance delivery charge, or TrxID verification
 * via casing/alias tricks like 'COD' or 'cash on delivery'.
 */
export function normalizeCanonicalPaymentMethod(
  raw: unknown,
  allowManualMethods: boolean = false
): string | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return 'Cash on Delivery';
  }
  if (typeof raw !== 'string') return null;
  const normalized = raw.replace(CONTROL_CHARS_RE, '').trim().toLowerCase();

  if (
    normalized === 'cash on delivery' ||
    normalized === 'cod' ||
    normalized === 'cash_on_delivery' ||
    normalized === 'cash-on-delivery'
  ) {
    return 'Cash on Delivery';
  }
  if (normalized === 'bkash') return 'bKash';
  if (normalized === 'nagad') return 'Nagad';
  if (normalized === 'rocket') return 'Rocket';
  if (
    normalized === 'sslcommerz / card' ||
    normalized === 'sslcommerz' ||
    normalized === 'card' ||
    normalized === 'online payment'
  ) {
    return 'SSLCommerz / Card';
  }
  if (allowManualMethods && (normalized === 'bank transfer' || normalized === 'bank')) {
    return 'Bank Transfer';
  }
  return null;
}

/**
 * Validates logo URLs for print templates (blocks javascript:, data:image/svg+xml, etc.) (ORD-04).
 */
export function sanitizePrintLogoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.replace(CONTROL_CHARS_RE, '').trim().slice(0, 2000);
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !/\.svg(\?|$)/i.test(parsed.pathname)
    ) {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return '';
}

/**
 * RFC-4180 CSV cell quoting + CWE-1236 spreadsheet formula neutralization (ORD-14).
 */
export function sanitizeOrderCsvCell(value: unknown): string {
  let str =
    value === undefined || value === null
      ? ''
      : typeof value === 'number'
      ? Number.isFinite(value)
        ? String(value)
        : ''
      : String(value);
  str = str.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  if (/^[\s]*[=+\-@\t]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function sanitizeOrderMoney(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n) || n < 0 || n > ORDER_MAX_AMOUNT) return null;
  return Math.round(n * 100) / 100;
}

export function sanitizeSafeEmail(raw: unknown): string {
  const cleaned = cleanOrderText(raw, 200).toLowerCase();
  return cleaned && EMAIL_BASIC_RE.test(cleaned) ? cleaned : '';
}

function sanitizeSafeImageUrl(raw: unknown): string {
  const cleaned = cleanOrderText(raw, 600);
  if (!cleaned) return '';
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) return cleaned;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // ignore
  }
  return '';
}

/**
 * Explicit allowlist sanitizer for ShippingAddress (blocks advancePayment/prototype injection) (ORD-07, ORD-10).
 */
export function sanitizeOrderShippingAddress(
  raw: unknown,
  fallback?: Partial<ShippingAddress>
): ShippingAddress {
  const src =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const district = cleanOrderText(src.district, 80) || fallback?.district || 'Dhaka';
  const division =
    cleanOrderText(src.division, 80) ||
    fallback?.division ||
    resolveDivisionForDistrict(district);
  const fullName = cleanOrderText(src.fullName, 120) || fallback?.fullName || '';
  const phone = normalizeOrderPhone(src.phone) || cleanOrderText(src.phone, 30) || fallback?.phone || '';
  const email = sanitizeSafeEmail(src.email) || fallback?.email || '';
  const address = cleanOrderText(src.address, 400) || fallback?.address || '';
  const thana = cleanOrderText(src.thana, 80) || fallback?.thana || '';
  const orderNotes = cleanOrderText(src.orderNotes, ORDER_MAX_NOTE_LENGTH) || fallback?.orderNotes || undefined;

  return {
    fullName,
    phone,
    email,
    division,
    district,
    thana,
    address,
    ...(orderNotes ? { orderNotes } : {}),
  };
}

export function sanitizeOrderItem(raw: unknown): OrderItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const productId = cleanOrderText(src.productId, 120);
  const productName = cleanOrderText(src.productName, 240);
  if (!productId && !productName) return null;

  const price = sanitizeOrderMoney(src.price);
  if (price === null) return null;

  const rawQty = Number(src.quantity);
  if (!Number.isFinite(rawQty) || rawQty < 1 || rawQty > ORDER_MAX_QTY_PER_ITEM) return null;
  const quantity = Math.floor(rawQty);

  const selectedVariation = cleanOrderText(src.selectedVariation, 120) || undefined;
  const selectedColor = cleanOrderText(src.selectedColor, 80) || undefined;
  const selectedSize = cleanOrderText(src.selectedSize, 80) || undefined;

  let selectedVariant: OrderItem['selectedVariant'] = undefined;
  if (src.selectedVariant && typeof src.selectedVariant === 'object' && !Array.isArray(src.selectedVariant)) {
    const v = src.selectedVariant as Record<string, unknown>;
    const vPrice = sanitizeOrderMoney(v.price);
    selectedVariant = {
      id: cleanOrderText(v.id, 120),
      name: cleanOrderText(v.name, 120),
      ...(cleanOrderText(v.color, 80) ? { color: cleanOrderText(v.color, 80) } : {}),
      ...(cleanOrderText(v.size, 80) ? { size: cleanOrderText(v.size, 80) } : {}),
      ...(vPrice !== null ? { price: vPrice } : {}),
      ...(sanitizeSafeImageUrl(v.image) ? { image: sanitizeSafeImageUrl(v.image) } : {}),
      ...(cleanOrderText(v.sku, 80) ? { sku: cleanOrderText(v.sku, 80) } : {}),
    };
  }

  return {
    productId: productId || 'manual-item',
    productName: productName || 'Product',
    image: sanitizeSafeImageUrl(src.image),
    price,
    quantity,
    ...(selectedVariation ? { selectedVariation } : {}),
    ...(selectedColor ? { selectedColor } : {}),
    ...(selectedSize ? { selectedSize } : {}),
    ...(selectedVariant ? { selectedVariant } : {}),
  };
}

export function sanitizeOrderCourier(raw: unknown): OrderCourierInfo | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const courierName = cleanOrderText(src.courierName, 80) || undefined;
  const consignmentId = cleanOrderText(src.consignmentId, 120) || undefined;
  const trackingCode = cleanOrderText(src.trackingCode, 120) || undefined;
  const courierStatus = cleanOrderText(src.courierStatus, 80) || undefined;
  const assignedAt = cleanOrderText(src.assignedAt, 60) || undefined;
  const deliveryNote = cleanOrderText(src.deliveryNote, 500) || undefined;
  const codAmountToCollect = sanitizeOrderMoney(src.codAmountToCollect);
  const courierFee = sanitizeOrderMoney(src.courierFee);

  if (
    !courierName &&
    !consignmentId &&
    !trackingCode &&
    !courierStatus &&
    !assignedAt &&
    !deliveryNote &&
    codAmountToCollect === null &&
    courierFee === null
  ) {
    return undefined;
  }

  return {
    courierName: courierName || '',
    ...(consignmentId ? { consignmentId } : {}),
    ...(trackingCode ? { trackingCode } : {}),
    ...(courierStatus ? { courierStatus } : {}),
    ...(assignedAt ? { assignedAt } : {}),
    ...(deliveryNote ? { deliveryNote } : {}),
    ...(codAmountToCollect !== null ? { codAmountToCollect } : {}),
    ...(courierFee !== null ? { courierFee } : {}),
  };
}

export function sanitizeAdvancePaymentInfo(
  raw: unknown,
  allowVerifiedFlag: boolean
): AdvancePaymentInfo | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const amount = sanitizeOrderMoney(src.amount);
  const required = Boolean(src.required) && amount !== null && amount > 0;
  if (!required || amount === null) return undefined;

  const rawMethod = cleanOrderText(src.method, 40);
  const matchedMethod = ALLOWED_ADVANCE_METHODS.find(
    (m) => m.toLowerCase() === rawMethod.toLowerCase()
  );
  const method = matchedMethod || 'bKash';

  return {
    required: true,
    amount,
    method,
    senderNumber: normalizeOrderPhone(src.senderNumber) || cleanOrderText(src.senderNumber, 30),
    trxId: cleanOrderText(src.trxId, 60).toUpperCase(),
    verified: allowVerifiedFlag ? Boolean(src.verified) : false,
  };
}

/**
 * Strips internal staff/fraud/telemetry fields from an order before returning it to its owning customer (ORD-01, ORD-06).
 */
export function sanitizeOrderForCustomer(order: Order): Partial<Order> {
  const raw = order as any;
  const {
    internalNotes: _in,
    fraudRisk: _fr,
    isFlaggedFraud: _ff,
    deviceFingerprint: _df,
    ipAddress: _ip,
    trackingMeta: _tm,
    capiDispatchedAt: _cd,
    stockRestored: _sr,
    ...rest
  } = raw;

  const safeShippingAddress = rest.shippingAddress
    ? (({ advancePayment: _ap, ...addrRest }: any) => addrRest)(rest.shippingAddress)
    : undefined;

  return {
    ...rest,
    ...(safeShippingAddress ? { shippingAddress: safeShippingAddress } : {}),
  };
}

/**
 * Strict redaction for unauthenticated public `/api/orders/track` endpoint (ORD-16).
 * Preserves OrderTrackingPage & OrderSuccessPage display needs while removing raw PII & internal data.
 */
export function sanitizeOrderForPublicTracking(order: Order): Record<string, any> {
  const raw = order as any;
  const rawPhone = String(raw.customerPhone || '').replace(/\D/g, '');
  const maskedPhone =
    rawPhone.length >= 7
      ? `${rawPhone.slice(0, 3)}****${rawPhone.slice(-4)}`
      : rawPhone
      ? '****'
      : '';

  const safeShippingAddress = raw.shippingAddress
    ? {
        division: raw.shippingAddress.division || undefined,
        district: raw.shippingAddress.district || undefined,
        thana: raw.shippingAddress.thana || undefined,
      }
    : undefined;

  const safeAdvancePayment =
    raw.advancePayment && raw.advancePayment.required
      ? {
          required: true,
          amount: Number(raw.advancePayment.amount) || 0,
          method: raw.advancePayment.method || undefined,
          verified: Boolean(raw.advancePayment.verified),
        }
      : undefined;

  const safeCourier = raw.courier
    ? {
        courierName: raw.courier.courierName || undefined,
        consignmentId: raw.courier.consignmentId || undefined,
        trackingCode: raw.courier.trackingCode || undefined,
        courierStatus: raw.courier.courierStatus || undefined,
        assignedAt: raw.courier.assignedAt || undefined,
      }
    : undefined;

  // Strip staff names, TrxIDs, and internal audit details from public tracking timeline notes
  const safeTrackingHistory = Array.isArray(raw.trackingHistory)
    ? raw.trackingHistory.map((step: any) => ({
        status: step?.status || raw.orderStatus || 'Pending',
        timestamp: step?.timestamp || raw.createdAt,
        note: `Order status: ${step?.status || raw.orderStatus || 'Updated'}`,
      }))
    : [];

  return {
    id: raw.id,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    customerName: raw.customerName || 'Customer',
    customerPhone: maskedPhone,
    ...(safeShippingAddress ? { shippingAddress: safeShippingAddress } : {}),
    deliveryLocation: raw.deliveryLocation,
    deliveryFee: Number(raw.deliveryFee) || 0,
    items: Array.isArray(raw.items)
      ? raw.items.map((it: any) => ({
          productId: it.productId,
          productName: it.productName,
          image: it.image,
          price: Number(it.price) || 0,
          quantity: Number(it.quantity) || 1,
          selectedVariation: it.selectedVariation,
          selectedColor: it.selectedColor,
          selectedSize: it.selectedSize,
          selectedVariant: it.selectedVariant
            ? {
                id: it.selectedVariant.id,
                name: it.selectedVariant.name,
                color: it.selectedVariant.color,
                size: it.selectedVariant.size,
              }
            : undefined,
        }))
      : [],
    subtotal: Number(raw.subtotal) || 0,
    discountAmount: Number(raw.discountAmount) || 0,
    couponCode: raw.couponCode || undefined,
    totalAmount: Number(raw.totalAmount) || 0,
    paymentMethod: raw.paymentMethod,
    paymentStatus: raw.paymentStatus,
    orderStatus: raw.orderStatus,
    trackingHistory: safeTrackingHistory,
    ...(safeAdvancePayment ? { advancePayment: safeAdvancePayment } : {}),
    ...(safeCourier ? { courier: safeCourier } : {}),
  };
}

export interface ManualOrderValidationResult {
  valid: boolean;
  error?: string;
  data?: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    shippingAddress: ShippingAddress;
    deliveryLocation: Order['deliveryLocation'];
    deliveryFee: number;
    discountAmount: number;
    subtotal: number;
    totalAmount: number;
    items: OrderItem[];
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    orderStatus: OrderStatus;
    customerNotes?: string;
    internalNotes?: string;
    advancePayment?: AdvancePaymentInfo;
    courier?: OrderCourierInfo;
  };
}

export function validateManualOrderPayload(
  raw: unknown,
  canEditPayments: boolean
): ManualOrderValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Invalid manual order payload.' };
  }
  const src = raw as Record<string, unknown>;

  const customerName =
    cleanOrderText(src.customerName, 120) ||
    cleanOrderText((src.shippingAddress as any)?.fullName, 120);
  if (!customerName || customerName.length < 2) {
    return { valid: false, error: 'Customer name is required (at least 2 characters).' };
  }

  const rawPhone =
    src.customerPhone !== undefined && src.customerPhone !== null && String(src.customerPhone).trim() !== ''
      ? src.customerPhone
      : (src.shippingAddress as any)?.phone;
  const customerPhone = normalizeOrderPhone(rawPhone);
  if (!/^01[3-9]\d{8}$/.test(customerPhone)) {
    return { valid: false, error: 'Valid 11-digit Bangladeshi mobile number is required (01XXXXXXXXX).' };
  }

  const customerEmail =
    sanitizeSafeEmail(src.customerEmail) || sanitizeSafeEmail((src.shippingAddress as any)?.email);

  const shippingAddress = sanitizeOrderShippingAddress(src.shippingAddress, {
    fullName: customerName,
    phone: customerPhone,
    email: customerEmail || undefined,
  });
  if (!shippingAddress.address || shippingAddress.address.length < 3) {
    return { valid: false, error: 'Delivery address is required.' };
  }

  if (!Array.isArray(src.items) || src.items.length === 0) {
    return { valid: false, error: 'At least one valid product item is required.' };
  }
  if (src.items.length > ORDER_MAX_ITEMS) {
    return { valid: false, error: `Maximum ${ORDER_MAX_ITEMS} items allowed per order.` };
  }

  const items: OrderItem[] = [];
  for (const rawIt of src.items) {
    const cleanIt = sanitizeOrderItem(rawIt);
    if (!cleanIt) {
      return { valid: false, error: 'One or more order items have invalid price or quantity.' };
    }
    items.push(cleanIt);
  }

  const subtotal = Math.round(items.reduce((sum, it) => sum + it.price * it.quantity, 0) * 100) / 100;
  const deliveryFee =
    src.deliveryFee === undefined || src.deliveryFee === null ? 0 : sanitizeOrderMoney(src.deliveryFee);
  if (deliveryFee === null) {
    return { valid: false, error: 'Delivery fee must be a valid non-negative number.' };
  }
  const discountAmount =
    src.discountAmount === undefined || src.discountAmount === null
      ? 0
      : sanitizeOrderMoney(src.discountAmount);
  if (discountAmount === null) {
    return { valid: false, error: 'Discount amount must be a valid non-negative number.' };
  }
  if (discountAmount > subtotal + deliveryFee) {
    return { valid: false, error: 'Discount amount cannot exceed subtotal plus delivery fee.' };
  }

  const totalAmount = Math.max(0, Math.round((subtotal + deliveryFee - discountAmount) * 100) / 100);

  const paymentMethod = normalizeCanonicalPaymentMethod(src.paymentMethod, true) as PaymentMethod | null;
  if (!paymentMethod) {
    return { valid: false, error: 'Invalid payment method.' };
  }

  const requestedOrderStatus = cleanOrderText(src.orderStatus, 40) || 'Confirmed';
  if (!ORDER_ALLOWED_STATUSES.includes(requestedOrderStatus as OrderStatus)) {
    return { valid: false, error: `Invalid order status "${requestedOrderStatus}".` };
  }

  const requestedPaymentStatus = cleanOrderText(src.paymentStatus, 40) || 'Pending';
  if (!ORDER_ALLOWED_PAYMENT_STATUSES.includes(requestedPaymentStatus as PaymentStatus)) {
    return { valid: false, error: `Invalid payment status "${requestedPaymentStatus}".` };
  }
  const paymentStatus: PaymentStatus =
    requestedPaymentStatus !== 'Pending' && !canEditPayments
      ? 'Pending'
      : (requestedPaymentStatus as PaymentStatus);

  const deliveryLocation =
    (cleanOrderText(src.deliveryLocation, 80) as Order['deliveryLocation']) ||
    (shippingAddress.district.toLowerCase() === 'dhaka' ? 'Inside Dhaka' : 'Outside Dhaka');

  const advancePayment = sanitizeAdvancePaymentInfo(src.advancePayment, canEditPayments);
  if (advancePayment && advancePayment.amount > totalAmount) {
    return { valid: false, error: 'Advance payment amount cannot exceed total order amount.' };
  }

  const courier = sanitizeOrderCourier(src.courier);
  const customerNotes = cleanOrderText(src.customerNotes, ORDER_MAX_NOTE_LENGTH) || undefined;
  const internalNotes = cleanOrderText(src.internalNotes, ORDER_MAX_NOTE_LENGTH) || undefined;

  return {
    valid: true,
    data: {
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      deliveryLocation,
      deliveryFee,
      discountAmount,
      subtotal,
      totalAmount,
      items,
      paymentMethod,
      paymentStatus,
      orderStatus: requestedOrderStatus as OrderStatus,
      customerNotes,
      internalNotes,
      advancePayment,
      courier,
    },
  };
}

/**
 * Sanitizes imported orders array for `/api/admin/import-db` (ORD-11).
 */
export function sanitizeImportedOrders(rawOrders: unknown): Order[] {
  if (!Array.isArray(rawOrders)) return [];
  const seenIds = new Set<string>();
  const sanitized: Order[] = [];

  for (const raw of rawOrders) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const src = raw as Record<string, unknown>;
    const id = cleanOrderText(src.id, 120);
    if (!id || seenIds.has(id.toLowerCase())) continue;
    seenIds.add(id.toLowerCase());

    const items = Array.isArray(src.items)
      ? src.items.map(sanitizeOrderItem).filter((it): it is OrderItem => it !== null).slice(0, ORDER_MAX_ITEMS)
      : [];

    const computedSubtotal = items.reduce((s, it) => s + it.price * it.quantity, 0);
    const subtotal = sanitizeOrderMoney(src.subtotal) ?? computedSubtotal;
    const deliveryFee = sanitizeOrderMoney(src.deliveryFee) ?? 0;
    const discountAmount = sanitizeOrderMoney(src.discountAmount) ?? 0;
    const totalAmount =
      sanitizeOrderMoney(src.totalAmount) ?? Math.max(0, subtotal + deliveryFee - discountAmount);

    const rawStatus = cleanOrderText(src.orderStatus, 40);
    const orderStatus: OrderStatus = ORDER_ALLOWED_STATUSES.includes(rawStatus as OrderStatus)
      ? (rawStatus as OrderStatus)
      : 'Pending';

    const rawPayStatus = cleanOrderText(src.paymentStatus, 40);
    const paymentStatus: PaymentStatus = ORDER_ALLOWED_PAYMENT_STATUSES.includes(rawPayStatus)
      ? (rawPayStatus as PaymentStatus)
      : 'Pending';

    const paymentMethod = (normalizeCanonicalPaymentMethod(src.paymentMethod, true) ||
      'Cash on Delivery') as PaymentMethod;

    const customerName = cleanOrderText(src.customerName, 120) || 'Customer';
    const customerPhone = normalizeOrderPhone(src.customerPhone) || cleanOrderText(src.customerPhone, 30);
    const customerEmail = sanitizeSafeEmail(src.customerEmail);

    const shippingAddress = sanitizeOrderShippingAddress(src.shippingAddress, {
      fullName: customerName,
      phone: customerPhone,
      email: customerEmail || undefined,
    });

    const createdAtRaw = cleanOrderText(src.createdAt, 60);
    const createdAt =
      createdAtRaw && !Number.isNaN(new Date(createdAtRaw).getTime())
        ? createdAtRaw
        : new Date().toISOString();
    const updatedAtRaw = cleanOrderText(src.updatedAt, 60);
    const updatedAt =
      updatedAtRaw && !Number.isNaN(new Date(updatedAtRaw).getTime()) ? updatedAtRaw : createdAt;

    const trackingHistory = Array.isArray(src.trackingHistory)
      ? src.trackingHistory
          .filter((t) => t && typeof t === 'object')
          .slice(0, 200)
          .map((t: any) => ({
            status: ORDER_ALLOWED_STATUSES.includes(t.status) ? t.status : orderStatus,
            timestamp: cleanOrderText(t.timestamp, 60) || createdAt,
            note: cleanOrderText(t.note, 500) || undefined,
          }))
      : [];

    sanitized.push({
      id,
      ...(cleanOrderText(src.customerId, 120) ? { customerId: cleanOrderText(src.customerId, 120) } : {}),
      createdAt,
      updatedAt,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      deliveryLocation:
        (cleanOrderText(src.deliveryLocation, 80) as Order['deliveryLocation']) || 'Inside Dhaka',
      deliveryFee,
      items,
      subtotal,
      discountAmount,
      ...(cleanOrderText(src.couponCode, 60) ? { couponCode: cleanOrderText(src.couponCode, 60) } : {}),
      totalAmount,
      paymentMethod,
      paymentStatus,
      orderStatus,
      trackingHistory,
      ...(cleanOrderText(src.customerNotes, ORDER_MAX_NOTE_LENGTH)
        ? { customerNotes: cleanOrderText(src.customerNotes, ORDER_MAX_NOTE_LENGTH) }
        : {}),
      ...(cleanOrderText(src.internalNotes, ORDER_MAX_NOTE_LENGTH)
        ? { internalNotes: cleanOrderText(src.internalNotes, ORDER_MAX_NOTE_LENGTH) }
        : {}),
      ...(sanitizeAdvancePaymentInfo(src.advancePayment, true)
        ? { advancePayment: sanitizeAdvancePaymentInfo(src.advancePayment, true) }
        : {}),
      ...(sanitizeOrderCourier(src.courier) ? { courier: sanitizeOrderCourier(src.courier) } : {}),
      ...(cleanOrderText(src.cancelReason, ORDER_MAX_REASON_LENGTH)
        ? { cancelReason: cleanOrderText(src.cancelReason, ORDER_MAX_REASON_LENGTH) }
        : {}),
      ...(cleanOrderText(src.returnReason, ORDER_MAX_REASON_LENGTH)
        ? { returnReason: cleanOrderText(src.returnReason, ORDER_MAX_REASON_LENGTH) }
        : {}),
      ...(cleanOrderText(src.refundReason, ORDER_MAX_REASON_LENGTH)
        ? { refundReason: cleanOrderText(src.refundReason, ORDER_MAX_REASON_LENGTH) }
        : {}),
      ...(cleanOrderText(src.ipAddress, 80) ? { ipAddress: cleanOrderText(src.ipAddress, 80) } : {}),
      ...(cleanOrderText(src.deviceFingerprint, 128)
        ? { deviceFingerprint: cleanOrderText(src.deviceFingerprint, 128) }
        : {}),
      ...(src.trackingMeta && typeof src.trackingMeta === 'object' && !Array.isArray(src.trackingMeta)
        ? { trackingMeta: src.trackingMeta as any }
        : {}),
      ...(cleanOrderText(src.capiDispatchedAt, 60)
        ? { capiDispatchedAt: cleanOrderText(src.capiDispatchedAt, 60) }
        : {}),
      isFlaggedFraud: Boolean(src.isFlaggedFraud),
      ...(src.fraudRisk && typeof src.fraudRisk === 'object' && !Array.isArray(src.fraudRisk)
        ? { fraudRisk: src.fraudRisk as any }
        : {}),
      stockRestored: Boolean(src.stockRestored),
      isDeleted: Boolean(src.isDeleted),
    } as Order);
  }

  return sanitized;
}
