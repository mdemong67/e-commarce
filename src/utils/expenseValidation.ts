import type { Expense } from '../types';

export const EXPENSE_MIN_AMOUNT = 0.01;
export const EXPENSE_MAX_AMOUNT = 9_999_999_999.99; // Matches PostgreSQL NUMERIC(12, 2)
export const EXPENSE_MAX_CATEGORY_LENGTH = 120;
export const EXPENSE_MAX_NOTE_LENGTH = 1000;
export const EXPENSE_MAX_PAYMENT_METHOD_LENGTH = 60;
export const EXPENSE_MAX_RECORDED_BY_LENGTH = 120;
export const EXPENSE_MAX_RECEIPT_URL_LENGTH = 1000;

export const COMMON_EXPENSE_CATEGORIES: readonly string[] = [
  'FB Marketing',
  'Salary',
  'Courier',
  'Packaging',
  'Office Rent',
  'Utilities',
  'Software / Tools',
  'Product Sourcing',
  'Other',
];

export const EXPENSE_PAYMENT_METHODS: readonly string[] = [
  'Cash',
  'bKash',
  'Nagad',
  'Bank Transfer',
  'Card',
  'Other',
];

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function stripControlChars(input: string): string {
  return input.replace(CONTROL_CHARS_RE, '');
}

export function getBangladeshTodayDateStr(nowMs: number = Date.now()): string {
  return new Date(nowMs + 6 * 3600000).toISOString().split('T')[0];
}

/**
 * Validates and normalizes an expense date into strict YYYY-MM-DD format.
 * Rejects impossible calendar dates like 2026-02-30 or malformed strings.
 */
export function normalizeExpenseDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Accept either YYYY-MM-DD or an ISO timestamp whose date prefix is YYYY-MM-DD
  const datePart = trimmed.includes('T') ? trimmed.split('T')[0] : trimmed;
  const match = ISO_DATE_RE.exec(datePart);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Validates optional receiptUrl against XSS/SVG/protocol injection.
 * Only https:// or http:// non-SVG URLs up to 1000 chars are accepted.
 */
export function validateExpenseReceiptUrl(
  raw: unknown
): { valid: boolean; url?: string; error?: string } {
  if (raw === undefined || raw === null) {
    return { valid: true, url: undefined };
  }
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Receipt URL must be a valid URL string' };
  }
  const trimmed = stripControlChars(raw).trim();
  if (!trimmed) {
    return { valid: true, url: undefined };
  }
  if (trimmed.length > EXPENSE_MAX_RECEIPT_URL_LENGTH) {
    return {
      valid: false,
      error: `Receipt URL must be ${EXPENSE_MAX_RECEIPT_URL_LENGTH} characters or fewer`,
    };
  }
  if (trimmed.startsWith('//')) {
    return { valid: false, error: 'Protocol-relative receipt URLs are not allowed' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Receipt URL must be a valid http(s) URL' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Receipt URL must use https:// or http://' };
  }
  if (/\.svg$/i.test(parsed.pathname)) {
    return { valid: false, error: 'SVG receipt URLs are not allowed for security reasons' };
  }
  return { valid: true, url: parsed.toString() };
}

export function validateExpenseAmount(
  raw: unknown
): { valid: boolean; amount?: number; error?: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: false, error: 'A valid expense amount greater than 0 is required' };
  }
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0) {
    return { valid: false, error: 'A valid expense amount greater than 0 is required' };
  }
  const rounded = Math.round(num * 100) / 100;
  if (rounded < EXPENSE_MIN_AMOUNT) {
    return { valid: false, error: `Expense amount must be at least ${EXPENSE_MIN_AMOUNT}` };
  }
  if (rounded > EXPENSE_MAX_AMOUNT) {
    return { valid: false, error: 'Expense amount exceeds the maximum allowed limit' };
  }
  return { valid: true, amount: rounded };
}

export interface ValidatedExpenseCreateData {
  date: string;
  category: string;
  amount: number;
  note: string | undefined;
  paymentMethod: string;
  recordedBy: string;
  receiptUrl: string | undefined;
}

export function validateExpenseCreateInput(
  body: unknown,
  actorName?: string
): { valid: boolean; data?: ValidatedExpenseCreateData; error?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid expense request payload' };
  }
  const input = body as Record<string, unknown>;

  const amountCheck = validateExpenseAmount(input.amount);
  if (!amountCheck.valid || amountCheck.amount === undefined) {
    return { valid: false, error: amountCheck.error || 'A valid expense amount greater than 0 is required' };
  }

  if (typeof input.category !== 'string') {
    return { valid: false, error: 'Expense category is required' };
  }
  const category = stripControlChars(input.category).trim();
  if (!category) {
    return { valid: false, error: 'Expense category is required' };
  }
  if (category.length > EXPENSE_MAX_CATEGORY_LENGTH) {
    return {
      valid: false,
      error: `Expense category must be ${EXPENSE_MAX_CATEGORY_LENGTH} characters or fewer`,
    };
  }

  let date = getBangladeshTodayDateStr();
  if (input.date !== undefined && input.date !== null && String(input.date).trim() !== '') {
    const normalizedDate = normalizeExpenseDate(String(input.date));
    if (!normalizedDate) {
      return { valid: false, error: 'Invalid expense date. Use YYYY-MM-DD format.' };
    }
    date = normalizedDate;
  }

  let note: string | undefined = undefined;
  if (input.note !== undefined && input.note !== null) {
    if (typeof input.note !== 'string') {
      return { valid: false, error: 'Expense note must be a text string' };
    }
    const cleanNote = stripControlChars(input.note).trim();
    if (cleanNote.length > EXPENSE_MAX_NOTE_LENGTH) {
      return {
        valid: false,
        error: `Expense note must be ${EXPENSE_MAX_NOTE_LENGTH} characters or fewer`,
      };
    }
    note = cleanNote || undefined;
  }

  let paymentMethod = 'Cash';
  if (input.paymentMethod !== undefined && input.paymentMethod !== null && String(input.paymentMethod).trim() !== '') {
    if (typeof input.paymentMethod !== 'string') {
      return { valid: false, error: 'Payment method must be a valid string' };
    }
    const cleanMethod = stripControlChars(input.paymentMethod).trim();
    if (cleanMethod.length > EXPENSE_MAX_PAYMENT_METHOD_LENGTH) {
      return {
        valid: false,
        error: `Payment method must be ${EXPENSE_MAX_PAYMENT_METHOD_LENGTH} characters or fewer`,
      };
    }
    paymentMethod = cleanMethod || 'Cash';
  }

  const receiptCheck = validateExpenseReceiptUrl(input.receiptUrl);
  if (!receiptCheck.valid) {
    return { valid: false, error: receiptCheck.error || 'Invalid receipt URL' };
  }

  // Always derive recordedBy from the authenticated server actor to prevent audit spoofing
  const cleanActor = stripControlChars(String(actorName || 'Admin')).trim().slice(0, EXPENSE_MAX_RECORDED_BY_LENGTH) || 'Admin';

  return {
    valid: true,
    data: {
      date,
      category,
      amount: amountCheck.amount,
      note,
      paymentMethod,
      recordedBy: cleanActor,
      receiptUrl: receiptCheck.url,
    },
  };
}

export interface ValidatedExpenseUpdatePatch {
  date?: string;
  category?: string;
  amount?: number;
  note?: string | undefined;
  hasNoteUpdate?: boolean;
  paymentMethod?: string;
  receiptUrl?: string | undefined;
  hasReceiptUrlUpdate?: boolean;
}

export function validateExpenseUpdateInput(
  body: unknown
): { valid: boolean; patch?: ValidatedExpenseUpdatePatch; error?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid expense update payload' };
  }
  const input = body as Record<string, unknown>;
  const patch: ValidatedExpenseUpdatePatch = {};
  let hasAnyChange = false;

  if (input.amount !== undefined) {
    const amountCheck = validateExpenseAmount(input.amount);
    if (!amountCheck.valid || amountCheck.amount === undefined) {
      return { valid: false, error: amountCheck.error || 'Amount must be greater than 0' };
    }
    patch.amount = amountCheck.amount;
    hasAnyChange = true;
  }

  if (input.date !== undefined) {
    const normalizedDate = normalizeExpenseDate(typeof input.date === 'string' ? input.date : String(input.date ?? ''));
    if (!normalizedDate) {
      return { valid: false, error: 'Invalid expense date. Use YYYY-MM-DD format.' };
    }
    patch.date = normalizedDate;
    hasAnyChange = true;
  }

  if (input.category !== undefined) {
    if (typeof input.category !== 'string') {
      return { valid: false, error: 'Expense category must be a non-empty text string' };
    }
    const cleanCat = stripControlChars(input.category).trim();
    if (!cleanCat) {
      return { valid: false, error: 'Expense category cannot be empty' };
    }
    if (cleanCat.length > EXPENSE_MAX_CATEGORY_LENGTH) {
      return {
        valid: false,
        error: `Expense category must be ${EXPENSE_MAX_CATEGORY_LENGTH} characters or fewer`,
      };
    }
    patch.category = cleanCat;
    hasAnyChange = true;
  }

  if ('note' in input) {
    if (input.note !== null && input.note !== undefined && typeof input.note !== 'string') {
      return { valid: false, error: 'Expense note must be a text string' };
    }
    const cleanNote = input.note ? stripControlChars(String(input.note)).trim() : '';
    if (cleanNote.length > EXPENSE_MAX_NOTE_LENGTH) {
      return {
        valid: false,
        error: `Expense note must be ${EXPENSE_MAX_NOTE_LENGTH} characters or fewer`,
      };
    }
    patch.note = cleanNote || undefined;
    patch.hasNoteUpdate = true;
    hasAnyChange = true;
  }

  if (input.paymentMethod !== undefined) {
    if (typeof input.paymentMethod !== 'string') {
      return { valid: false, error: 'Payment method must be a valid string' };
    }
    const cleanMethod = stripControlChars(input.paymentMethod).trim();
    if (!cleanMethod) {
      return { valid: false, error: 'Payment method cannot be empty' };
    }
    if (cleanMethod.length > EXPENSE_MAX_PAYMENT_METHOD_LENGTH) {
      return {
        valid: false,
        error: `Payment method must be ${EXPENSE_MAX_PAYMENT_METHOD_LENGTH} characters or fewer`,
      };
    }
    patch.paymentMethod = cleanMethod;
    hasAnyChange = true;
  }

  if ('receiptUrl' in input) {
    const receiptCheck = validateExpenseReceiptUrl(input.receiptUrl);
    if (!receiptCheck.valid) {
      return { valid: false, error: receiptCheck.error || 'Invalid receipt URL' };
    }
    patch.receiptUrl = receiptCheck.url;
    patch.hasReceiptUrlUpdate = true;
    hasAnyChange = true;
  }

  if (!hasAnyChange) {
    return { valid: false, error: 'No valid expense fields provided to update' };
  }

  return { valid: true, patch };
}

/**
 * Sanitizes an array of expense objects during admin backup import (`POST /api/admin/import-db`).
 * Drops malformed, deleted, or invalid records and deduplicates by ID.
 */
export function sanitizeImportedExpenses(rawList: unknown): Expense[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const sanitized: Expense[] = [];
  const fallbackToday = getBangladeshTodayDateStr();

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as any;
    if (!item || typeof item !== 'object' || item.isDeleted === true || item.is_deleted === true) {
      continue;
    }

    const amountCheck = validateExpenseAmount(item.amount);
    if (!amountCheck.valid) continue;

    const rawCategory = typeof item.category === 'string' ? stripControlChars(item.category).trim() : '';
    if (!rawCategory) continue;
    const category = rawCategory.slice(0, EXPENSE_MAX_CATEGORY_LENGTH);

    const rawId = typeof item.id === 'string' ? stripControlChars(item.id).trim() : '';
    const id = rawId && rawId.length <= 120 ? rawId : `EXP-IMP-${Date.now()}-${i}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const normalizedDate = normalizeExpenseDate(typeof item.date === 'string' ? item.date : '') || fallbackToday;
    const rawNote = typeof item.note === 'string' ? stripControlChars(item.note).trim().slice(0, EXPENSE_MAX_NOTE_LENGTH) : '';
    const rawPm =
      typeof item.paymentMethod === 'string'
        ? item.paymentMethod
        : typeof item.payment_method === 'string'
          ? item.payment_method
          : 'Cash';
    const paymentMethod = stripControlChars(rawPm).trim().slice(0, EXPENSE_MAX_PAYMENT_METHOD_LENGTH) || 'Cash';
    const rawRec =
      typeof item.recordedBy === 'string'
        ? item.recordedBy
        : typeof item.recorded_by === 'string'
          ? item.recorded_by
          : 'Admin';
    const recordedBy = stripControlChars(rawRec).trim().slice(0, EXPENSE_MAX_RECORDED_BY_LENGTH) || 'Admin';

    const receiptCheck = validateExpenseReceiptUrl(item.receiptUrl ?? item.receipt_url);
    const receiptUrl = receiptCheck.valid ? receiptCheck.url : undefined;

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

    sanitized.push({
      id,
      date: normalizedDate,
      category,
      amount: amountCheck.amount,
      note: rawNote || undefined,
      paymentMethod,
      recordedBy,
      receiptUrl,
      isDeleted: false,
      createdAt,
      updatedAt,
    });
  }

  return sanitized.sort(compareExpensesByDateDesc);
}

/**
 * Escapes and neutralizes a CSV cell against spreadsheet formula injection (CWE-1236).
 */
export function sanitizeExpenseCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const cleaned = raw.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const neutralized = /^[ \t]*[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Deterministic comparator: sorts expenses by date descending, then createdAt descending, then id descending.
 */
export function compareExpensesByDateDesc(a: Partial<Expense>, b: Partial<Expense>): number {
  const dateA = (a.date || '').slice(0, 10);
  const dateB = (b.date || '').slice(0, 10);
  if (dateA !== dateB) {
    return dateB.localeCompare(dateA);
  }
  const tsA = Date.parse(a.createdAt || '') || 0;
  const tsB = Date.parse(b.createdAt || '') || 0;
  if (tsA !== tsB) {
    return tsB - tsA;
  }
  return String(b.id || '').localeCompare(String(a.id || ''));
}
