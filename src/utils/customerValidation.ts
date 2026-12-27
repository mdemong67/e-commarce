import type { BlockedCustomer, Customer, ShippingAddress } from '../types';
import { isValidContactEmail } from './contactMessageValidation';

export const CUSTOMER_ID_MAX_LEN = 120;
export const CUSTOMER_NAME_MAX_LEN = 120;
export const CUSTOMER_EMAIL_MAX_LEN = 160;
export const CUSTOMER_PHONE_MAX_LEN = 24;
export const CUSTOMER_PASSWORD_MIN_LEN = 8;
export const CUSTOMER_PASSWORD_MAX_LEN = 128;
export const CUSTOMER_INTERNAL_NOTES_MAX_LEN = 4000;
export const CUSTOMER_MAX_ADDRESSES = 10;
export const CUSTOMER_MAX_WISHLIST_ITEMS = 200;
export const BLOCKED_REASON_MAX_LEN = 500;

export const VALID_CUSTOMER_STATUSES = ['Active', 'Suspended', 'Blocked'] as const;
export type CustomerAccountStatus = (typeof VALID_CUSTOMER_STATUSES)[number];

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

export function isValidCustomerEmail(raw: unknown): boolean {
  return isValidContactEmail(raw);
}

export function normalizeBdCustomerPhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 13 && digits.startsWith('8801')) return digits.slice(2);
  if (digits.length === 14 && digits.startsWith('88001')) return digits.slice(3);
  if (digits.length === 10 && digits.startsWith('1')) return `0${digits}`;
  return digits;
}

export function isValidBdCustomerPhone(raw: unknown): boolean {
  const norm = normalizeBdCustomerPhone(raw);
  return /^01[3-9]\d{8}$/.test(norm);
}

export function sanitizeCustomerAddresses(raw: unknown): ShippingAddress[] {
  if (!Array.isArray(raw)) return [];
  const clean: ShippingAddress[] = [];
  for (const item of raw) {
    if (clean.length >= CUSTOMER_MAX_ADDRESSES) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const address = typeof rec.address === 'string' ? stripSingleLine(rec.address).slice(0, 300) : '';
    const fullName = typeof rec.fullName === 'string' ? stripSingleLine(rec.fullName).slice(0, CUSTOMER_NAME_MAX_LEN) : '';
    const phone = typeof rec.phone === 'string' ? stripSingleLine(rec.phone).slice(0, CUSTOMER_PHONE_MAX_LEN) : '';
    const email = typeof rec.email === 'string' ? rec.email.trim().toLowerCase().slice(0, CUSTOMER_EMAIL_MAX_LEN) : '';
    const division = typeof rec.division === 'string' ? stripSingleLine(rec.division).slice(0, 80) : '';
    const district = typeof rec.district === 'string' ? stripSingleLine(rec.district).slice(0, 80) : '';
    const thana = typeof rec.thana === 'string' ? stripSingleLine(rec.thana).slice(0, 80) : '';
    if (!address && !district && !thana) continue;
    clean.push({
      fullName,
      phone,
      email,
      division,
      district,
      thana,
      address,
    });
  }
  return clean;
}

export function sanitizeCustomerWishlist(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (out.length >= CUSTOMER_MAX_WISHLIST_ITEMS) break;
    if (typeof item !== 'string') continue;
    const clean = stripSingleLine(item).slice(0, 120);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    const buf = new Uint32Array(1);
    let val = 0;
    do {
      cryptoObj.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  throw new Error('Cryptographically secure random generator (crypto.getRandomValues) is unavailable.');
}

export function generateSecureTemporaryPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const targetLen = Math.max(CUSTOMER_PASSWORD_MIN_LEN, Math.min(32, length));
  const picks = [
    upper[secureRandomInt(upper.length)],
    lower[secureRandomInt(lower.length)],
    digits[secureRandomInt(digits.length)],
    symbols[secureRandomInt(symbols.length)],
  ];
  while (picks.length < targetLen) {
    picks.push(all[secureRandomInt(all.length)]);
  }
  for (let i = picks.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [picks[i], picks[j]] = [picks[j], picks[i]];
  }
  return picks.join('');
}

export interface ValidatedCustomerCreate {
  name: string;
  email: string;
  phone: string;
  password: string;
  status: CustomerAccountStatus;
  addresses: ShippingAddress[];
  wishlist: string[];
  internalNotes: string;
  address?: string;
  division?: string;
  district?: string;
  thana?: string;
}

export function validateCustomerCreatePayload(
  body: unknown,
  options: { isAdmin: boolean }
): { valid: true; data: ValidatedCustomerCreate; error?: string } | { valid: false; error: string; data?: undefined } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid customer payload.' };
  }
  const raw = body as Record<string, unknown>;

  if (typeof raw.name !== 'string') {
    return { valid: false, error: 'Please enter a full name.' };
  }
  const cleanName = stripSingleLine(raw.name);
  if (!cleanName) {
    return { valid: false, error: 'Please enter a full name.' };
  }
  if (cleanName.length > CUSTOMER_NAME_MAX_LEN) {
    return { valid: false, error: `Full name must be at most ${CUSTOMER_NAME_MAX_LEN} characters.` };
  }

  let cleanEmail = '';
  if (raw.email !== undefined && raw.email !== null && raw.email !== '') {
    if (typeof raw.email !== 'string') {
      return { valid: false, error: 'Please enter a valid email address.' };
    }
    cleanEmail = raw.email.trim().toLowerCase();
    if (!isValidCustomerEmail(cleanEmail)) {
      return { valid: false, error: 'Please enter a valid email address.' };
    }
  } else if (!options.isAdmin) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  let cleanPhone = '';
  if (raw.phone !== undefined && raw.phone !== null && raw.phone !== '') {
    if (typeof raw.phone !== 'string') {
      return { valid: false, error: 'Please enter a valid 11-digit Bangladeshi phone number (01XXXXXXXXX).' };
    }
    const trimmedPhone = raw.phone.trim();
    if (trimmedPhone) {
      if (!isValidBdCustomerPhone(trimmedPhone)) {
        return { valid: false, error: 'Please enter a valid 11-digit Bangladeshi phone number (01XXXXXXXXX).' };
      }
      cleanPhone = normalizeBdCustomerPhone(trimmedPhone);
    }
  }

  if (options.isAdmin && !cleanEmail && !cleanPhone) {
    return { valid: false, error: 'At least an email address or a phone number is required.' };
  }

  let cleanPassword = '';
  if (raw.password !== undefined && raw.password !== null && raw.password !== '') {
    if (typeof raw.password !== 'string') {
      return { valid: false, error: 'Password must be text.' };
    }
    if (raw.password.length < CUSTOMER_PASSWORD_MIN_LEN) {
      return { valid: false, error: `Password must be at least ${CUSTOMER_PASSWORD_MIN_LEN} characters long.` };
    }
    if (raw.password.length > CUSTOMER_PASSWORD_MAX_LEN) {
      return { valid: false, error: `Password must be at most ${CUSTOMER_PASSWORD_MAX_LEN} characters long.` };
    }
    cleanPassword = raw.password;
  } else if (!options.isAdmin) {
    return { valid: false, error: `Password must be at least ${CUSTOMER_PASSWORD_MIN_LEN} characters long.` };
  }

  let status: CustomerAccountStatus = 'Active';
  if (options.isAdmin && raw.status !== undefined && raw.status !== null && raw.status !== '') {
    if (typeof raw.status !== 'string' || !(VALID_CUSTOMER_STATUSES as readonly string[]).includes(raw.status)) {
      return { valid: false, error: 'Status must be Active, Suspended, or Blocked.' };
    }
    status = raw.status as CustomerAccountStatus;
  }

  let internalNotes = '';
  if (options.isAdmin && raw.internalNotes !== undefined && raw.internalNotes !== null) {
    if (typeof raw.internalNotes !== 'string') {
      return { valid: false, error: 'Internal notes must be text.' };
    }
    internalNotes = stripMultiline(raw.internalNotes);
    if (internalNotes.length > CUSTOMER_INTERNAL_NOTES_MAX_LEN) {
      return { valid: false, error: `Internal notes must be at most ${CUSTOMER_INTERNAL_NOTES_MAX_LEN} characters.` };
    }
  }

  const addresses = sanitizeCustomerAddresses(raw.addresses);
  const wishlist = sanitizeCustomerWishlist(raw.wishlist);

  const address = typeof raw.address === 'string' ? stripSingleLine(raw.address).slice(0, 300) : undefined;
  const division = typeof raw.division === 'string' ? stripSingleLine(raw.division).slice(0, 80) : undefined;
  const district = typeof raw.district === 'string' ? stripSingleLine(raw.district).slice(0, 80) : undefined;
  const thana = typeof raw.thana === 'string' ? stripSingleLine(raw.thana).slice(0, 80) : undefined;

  return {
    valid: true,
    data: {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: cleanPassword,
      status,
      addresses,
      wishlist,
      internalNotes,
      ...(address ? { address } : {}),
      ...(division ? { division } : {}),
      ...(district ? { district } : {}),
      ...(thana ? { thana } : {}),
    },
  };
}

export interface ValidatedCustomerUpdate {
  name?: string;
  email?: string;
  phone?: string;
  status?: CustomerAccountStatus;
  password?: string;
  currentPassword?: string;
  addresses?: ShippingAddress[];
  wishlist?: string[];
  internalNotes?: string;
  address?: string;
  division?: string;
  district?: string;
  thana?: string;
}

export function validateCustomerUpdatePayload(
  body: unknown,
  options: { isAdmin: boolean }
): { valid: true; data: ValidatedCustomerUpdate; error?: string } | { valid: false; error: string; data?: undefined } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid update payload.' };
  }
  const raw = body as Record<string, unknown>;
  const data: ValidatedCustomerUpdate = {};

  if (raw.name !== undefined) {
    if (typeof raw.name !== 'string') {
      return { valid: false, error: 'Customer name must be text.' };
    }
    const cleanName = stripSingleLine(raw.name);
    if (!cleanName) {
      return { valid: false, error: 'Customer name cannot be empty.' };
    }
    if (cleanName.length > CUSTOMER_NAME_MAX_LEN) {
      return { valid: false, error: `Customer name must be at most ${CUSTOMER_NAME_MAX_LEN} characters.` };
    }
    data.name = cleanName;
  }

  if (raw.email !== undefined) {
    if (raw.email === null || raw.email === '') {
      data.email = '';
    } else if (typeof raw.email === 'string') {
      const cleanEmail = raw.email.trim().toLowerCase();
      if (cleanEmail && !isValidCustomerEmail(cleanEmail)) {
        return { valid: false, error: 'Please enter a valid email address.' };
      }
      data.email = cleanEmail;
    } else {
      return { valid: false, error: 'Please enter a valid email address.' };
    }
  }

  if (raw.phone !== undefined) {
    if (raw.phone === null || raw.phone === '') {
      data.phone = '';
    } else if (typeof raw.phone === 'string') {
      const trimmedPhone = raw.phone.trim();
      if (trimmedPhone && !isValidBdCustomerPhone(trimmedPhone)) {
        return { valid: false, error: 'Please enter a valid 11-digit Bangladeshi phone number (01XXXXXXXXX).' };
      }
      data.phone = trimmedPhone ? normalizeBdCustomerPhone(trimmedPhone) : '';
    } else {
      return { valid: false, error: 'Please enter a valid 11-digit Bangladeshi phone number (01XXXXXXXXX).' };
    }
  }

  if (raw.password !== undefined && raw.password !== null && raw.password !== '') {
    if (typeof raw.password !== 'string') {
      return { valid: false, error: 'Password must be text.' };
    }
    if (raw.password.length < CUSTOMER_PASSWORD_MIN_LEN) {
      return { valid: false, error: `Password must be at least ${CUSTOMER_PASSWORD_MIN_LEN} characters long.` };
    }
    if (raw.password.length > CUSTOMER_PASSWORD_MAX_LEN) {
      return { valid: false, error: `Password must be at most ${CUSTOMER_PASSWORD_MAX_LEN} characters long.` };
    }
    data.password = raw.password;
  }

  if (raw.currentPassword !== undefined && raw.currentPassword !== null) {
    if (typeof raw.currentPassword !== 'string' || raw.currentPassword.length > CUSTOMER_PASSWORD_MAX_LEN) {
      return { valid: false, error: 'Invalid current password.' };
    }
    data.currentPassword = raw.currentPassword;
  }

  if (options.isAdmin && raw.status !== undefined) {
    if (typeof raw.status !== 'string' || !(VALID_CUSTOMER_STATUSES as readonly string[]).includes(raw.status)) {
      return { valid: false, error: 'Status must be Active, Suspended, or Blocked.' };
    }
    data.status = raw.status as CustomerAccountStatus;
  }

  if (options.isAdmin && raw.internalNotes !== undefined) {
    if (raw.internalNotes === null) {
      data.internalNotes = '';
    } else if (typeof raw.internalNotes === 'string') {
      const cleanNotes = stripMultiline(raw.internalNotes);
      if (cleanNotes.length > CUSTOMER_INTERNAL_NOTES_MAX_LEN) {
        return { valid: false, error: `Internal notes must be at most ${CUSTOMER_INTERNAL_NOTES_MAX_LEN} characters.` };
      }
      data.internalNotes = cleanNotes;
    } else {
      return { valid: false, error: 'Internal notes must be text.' };
    }
  }

  if (raw.addresses !== undefined) {
    if (!Array.isArray(raw.addresses)) {
      return { valid: false, error: 'Addresses must be an array.' };
    }
    data.addresses = sanitizeCustomerAddresses(raw.addresses);
  }

  if (raw.wishlist !== undefined) {
    if (!Array.isArray(raw.wishlist)) {
      return { valid: false, error: 'Wishlist must be an array.' };
    }
    data.wishlist = sanitizeCustomerWishlist(raw.wishlist);
  }

  if (raw.address !== undefined) {
    data.address = typeof raw.address === 'string' ? stripSingleLine(raw.address).slice(0, 300) : '';
  }
  if (raw.division !== undefined) {
    data.division = typeof raw.division === 'string' ? stripSingleLine(raw.division).slice(0, 80) : '';
  }
  if (raw.district !== undefined) {
    data.district = typeof raw.district === 'string' ? stripSingleLine(raw.district).slice(0, 80) : '';
  }
  if (raw.thana !== undefined) {
    data.thana = typeof raw.thana === 'string' ? stripSingleLine(raw.thana).slice(0, 80) : '';
  }

  if (Object.keys(data).length === 0) {
    return { valid: false, error: 'No valid update fields provided.' };
  }

  return { valid: true, data };
}

export function sanitizeImportedCustomers(
  rawList: unknown,
  existingPassMap: Map<string, { password?: string; resetPasswordToken?: string; resetPasswordExpires?: number; tokenVersion?: number }>
): Customer[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: Customer[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.id === 'string' ? stripSingleLine(rec.id).slice(0, CUSTOMER_ID_MAX_LEN) : '';
    const id = rawId || `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (seen.has(id)) continue;

    const name =
      typeof rec.name === 'string' && stripSingleLine(rec.name)
        ? stripSingleLine(rec.name).slice(0, CUSTOMER_NAME_MAX_LEN)
        : 'Customer';

    const rawEmail = typeof rec.email === 'string' ? rec.email.trim().toLowerCase() : '';
    const email = rawEmail && isValidCustomerEmail(rawEmail) ? rawEmail : '';

    const rawPhone = typeof rec.phone === 'string' ? rec.phone.trim() : '';
    const phone = rawPhone ? normalizeBdCustomerPhone(rawPhone).slice(0, CUSTOMER_PHONE_MAX_LEN) : '';

    const status: CustomerAccountStatus =
      typeof rec.status === 'string' && (VALID_CUSTOMER_STATUSES as readonly string[]).includes(rec.status)
        ? (rec.status as CustomerAccountStatus)
        : 'Active';

    const joinedDate =
      typeof rec.joinedDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rec.joinedDate.trim())
        ? rec.joinedDate.trim().slice(0, 10)
        : new Date().toISOString().split('T')[0];

    const prev = existingPassMap.get(id);
    seen.add(id);

    out.push({
      id,
      name,
      email,
      phone,
      totalOrders: Math.max(0, Number(rec.totalOrders) || 0),
      totalSpent: Math.max(0, Number(rec.totalSpent) || 0),
      status,
      joinedDate,
      addresses: sanitizeCustomerAddresses(rec.addresses),
      wishlist: sanitizeCustomerWishlist(rec.wishlist),
      internalNotes:
        typeof rec.internalNotes === 'string'
          ? stripMultiline(rec.internalNotes).slice(0, CUSTOMER_INTERNAL_NOTES_MAX_LEN)
          : '',
      password: prev?.password || undefined,
      resetPasswordToken: prev?.resetPasswordToken,
      resetPasswordExpires: prev?.resetPasswordExpires,
      tokenVersion: Math.max(1, Number(prev?.tokenVersion || rec.tokenVersion) || 1),
      isDeleted: Boolean(rec.isDeleted),
      deletedAt: typeof rec.deletedAt === 'string' ? rec.deletedAt : undefined,
    });
  }

  return out;
}

export function sanitizeImportedBlockedCustomers(rawList: unknown): BlockedCustomer[] {
  if (!Array.isArray(rawList)) return [];
  const seenPhones = new Set<string>();
  const out: BlockedCustomer[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const phone = normalizeBdCustomerPhone(rec.phone);
    if (!isValidBdCustomerPhone(phone) || seenPhones.has(phone)) continue;
    seenPhones.add(phone);

    const id =
      typeof rec.id === 'string' && stripSingleLine(rec.id)
        ? stripSingleLine(rec.id).slice(0, CUSTOMER_ID_MAX_LEN)
        : `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const reason =
      typeof rec.reason === 'string' && stripSingleLine(rec.reason)
        ? stripSingleLine(rec.reason).slice(0, BLOCKED_REASON_MAX_LEN)
        : 'Blocked by Admin';
    const name =
      typeof rec.name === 'string' && stripSingleLine(rec.name)
        ? stripSingleLine(rec.name).slice(0, CUSTOMER_NAME_MAX_LEN)
        : undefined;
    const blockedBy =
      typeof rec.blockedBy === 'string' && stripSingleLine(rec.blockedBy)
        ? stripSingleLine(rec.blockedBy).slice(0, 120)
        : 'Admin';
    const createdAt =
      typeof rec.createdAt === 'string' && Number.isFinite(Date.parse(rec.createdAt))
        ? new Date(rec.createdAt).toISOString()
        : new Date().toISOString();

    out.push({ id, phone, name, reason, blockedBy, createdAt });
  }

  return out;
}
