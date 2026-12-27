import type { ContactMessage } from '../types';

export const CONTACT_ID_MAX_LEN = 120;
export const CONTACT_NAME_MAX_LEN = 120;
export const CONTACT_EMAIL_MAX_LEN = 160;
export const CONTACT_SUBJECT_MAX_LEN = 200;
export const CONTACT_MESSAGE_MAX_LEN = 3000;
export const CONTACT_ADMIN_NOTES_MAX_LEN = 2000;

export const VALID_CONTACT_MESSAGE_STATUSES = ['unread', 'read', 'replied'] as const;
export type ContactMessageStatus = (typeof VALID_CONTACT_MESSAGE_STATUSES)[number];

// Strict RFC-safe email regex that rejects whitespace, CRLF, quotes, angle brackets, and mailto query delimiters (? & # /)
const STRICT_CONTACT_EMAIL_REGEX =
  /^[^\s@<>()[\]\\,;:"?&#/]+@[^\s@<>()[\]\\,;:"?&#/]+\.[^\s@<>()[\]\\,;:"?&#/]{2,}$/i;

function stripControlCharsSingleLine(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripControlCharsMultiline(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

export function isValidContactEmail(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  if (/[\u0000-\u001F\u007F]/.test(raw)) return false;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > CONTACT_EMAIL_MAX_LEN) return false;
  return STRICT_CONTACT_EMAIL_REGEX.test(trimmed);
}

export function buildSafeMailtoHref(email: unknown, subject?: unknown): string | null {
  if (!isValidContactEmail(email)) return null;
  const cleanEmail = String(email).trim().toLowerCase();
  const encodedEmail = encodeURIComponent(cleanEmail).replace(/%40/g, '@');

  if (typeof subject === 'string' && subject.trim()) {
    const cleanSubject = stripControlCharsSingleLine(subject).slice(0, CONTACT_SUBJECT_MAX_LEN);
    const prefixed = /^re:\s/i.test(cleanSubject) ? cleanSubject : `Re: ${cleanSubject}`;
    return `mailto:${encodedEmail}?subject=${encodeURIComponent(prefixed)}`;
  }

  return `mailto:${encodedEmail}`;
}

export interface ValidatedContactSubmission {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export function validateContactSubmission(
  body: unknown
): { valid: true; data: ValidatedContactSubmission; error?: string } | { valid: false; error: string; data?: undefined } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid request payload' };
  }

  const raw = body as Record<string, unknown>;

  if (typeof raw.name !== 'string') {
    return { valid: false, error: 'Full name is required' };
  }
  const cleanName = stripControlCharsSingleLine(raw.name);
  if (!cleanName) {
    return { valid: false, error: 'Full name is required' };
  }
  if (cleanName.length > CONTACT_NAME_MAX_LEN) {
    return { valid: false, error: `Full name must be at most ${CONTACT_NAME_MAX_LEN} characters` };
  }

  if (typeof raw.email !== 'string') {
    return { valid: false, error: 'Valid email address is required' };
  }
  const cleanEmail = raw.email.trim().toLowerCase();
  if (!isValidContactEmail(cleanEmail)) {
    return { valid: false, error: 'Please enter a valid email address' };
  }

  let cleanSubject = 'General Inquiry';
  if (raw.subject !== undefined && raw.subject !== null) {
    if (typeof raw.subject !== 'string') {
      return { valid: false, error: 'Subject must be text' };
    }
    const normalizedSub = stripControlCharsSingleLine(raw.subject);
    if (normalizedSub.length > CONTACT_SUBJECT_MAX_LEN) {
      return { valid: false, error: `Subject must be at most ${CONTACT_SUBJECT_MAX_LEN} characters` };
    }
    if (normalizedSub) {
      cleanSubject = normalizedSub;
    }
  }

  if (typeof raw.message !== 'string') {
    return { valid: false, error: 'Message cannot be empty' };
  }
  const cleanMessage = stripControlCharsMultiline(raw.message);
  if (!cleanMessage) {
    return { valid: false, error: 'Message cannot be empty' };
  }
  if (cleanMessage.length > CONTACT_MESSAGE_MAX_LEN) {
    return { valid: false, error: `Message must be at most ${CONTACT_MESSAGE_MAX_LEN} characters` };
  }

  return {
    valid: true,
    data: {
      name: cleanName,
      email: cleanEmail,
      subject: cleanSubject,
      message: cleanMessage,
    },
  };
}

export interface ValidatedContactMessagePatch {
  status?: ContactMessageStatus;
  adminNotes?: string | null;
}

export function validateContactMessagePatch(
  body: unknown
): { valid: true; data: ValidatedContactMessagePatch; error?: string } | { valid: false; error: string; data?: undefined } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid update payload' };
  }

  const raw = body as Record<string, unknown>;
  const hasStatus = raw.status !== undefined;
  const hasAdminNotes = raw.adminNotes !== undefined;

  if (!hasStatus && !hasAdminNotes) {
    return { valid: false, error: 'At least one of status or adminNotes must be provided' };
  }

  const data: ValidatedContactMessagePatch = {};

  if (hasStatus) {
    if (
      typeof raw.status !== 'string' ||
      !(VALID_CONTACT_MESSAGE_STATUSES as readonly string[]).includes(raw.status)
    ) {
      return { valid: false, error: 'Status must be one of: unread, read, replied' };
    }
    data.status = raw.status as ContactMessageStatus;
  }

  if (hasAdminNotes) {
    if (raw.adminNotes === null) {
      data.adminNotes = null;
    } else if (typeof raw.adminNotes === 'string') {
      const cleanNotes = stripControlCharsMultiline(raw.adminNotes);
      if (cleanNotes.length > CONTACT_ADMIN_NOTES_MAX_LEN) {
        return {
          valid: false,
          error: `Internal notes must be at most ${CONTACT_ADMIN_NOTES_MAX_LEN} characters`,
        };
      }
      data.adminNotes = cleanNotes || null;
    } else {
      return { valid: false, error: 'Internal notes must be text' };
    }
  }

  return { valid: true, data };
}

export function sortContactMessagesDesc(list: ContactMessage[]): ContactMessage[] {
  return [...list].sort((a, b) => {
    const tA = a?.createdAt ? Date.parse(a.createdAt) : 0;
    const tB = b?.createdAt ? Date.parse(b.createdAt) : 0;
    const safeA = Number.isFinite(tA) ? tA : 0;
    const safeB = Number.isFinite(tB) ? tB : 0;
    return safeB - safeA;
  });
}

export function sanitizeImportedContactMessages(rawList: unknown): ContactMessage[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const result: ContactMessage[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;

    const rawId = typeof rec.id === 'string' ? stripControlCharsSingleLine(rec.id).slice(0, CONTACT_ID_MAX_LEN) : '';
    const id = rawId || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (seen.has(id)) continue;

    const cleanName =
      typeof rec.name === 'string'
        ? stripControlCharsSingleLine(rec.name).slice(0, CONTACT_NAME_MAX_LEN)
        : '';
    const cleanEmail = typeof rec.email === 'string' ? rec.email.trim().toLowerCase() : '';
    const cleanMessage =
      typeof rec.message === 'string'
        ? stripControlCharsMultiline(rec.message).slice(0, CONTACT_MESSAGE_MAX_LEN)
        : '';

    if (!cleanName || !isValidContactEmail(cleanEmail) || !cleanMessage) continue;

    const cleanSubject =
      typeof rec.subject === 'string' && stripControlCharsSingleLine(rec.subject)
        ? stripControlCharsSingleLine(rec.subject).slice(0, CONTACT_SUBJECT_MAX_LEN)
        : 'General Inquiry';

    const status: ContactMessageStatus =
      typeof rec.status === 'string' &&
      (VALID_CONTACT_MESSAGE_STATUSES as readonly string[]).includes(rec.status)
        ? (rec.status as ContactMessageStatus)
        : 'unread';

    const parsedCreated =
      typeof rec.createdAt === 'string' && Number.isFinite(Date.parse(rec.createdAt))
        ? new Date(rec.createdAt).toISOString()
        : new Date().toISOString();

    const parsedUpdated =
      typeof rec.updatedAt === 'string' && Number.isFinite(Date.parse(rec.updatedAt))
        ? new Date(rec.updatedAt).toISOString()
        : parsedCreated;

    const parsedReplied =
      status === 'replied' &&
      typeof rec.repliedAt === 'string' &&
      Number.isFinite(Date.parse(rec.repliedAt))
        ? new Date(rec.repliedAt).toISOString()
        : undefined;

    const cleanNotes =
      typeof rec.adminNotes === 'string' && stripControlCharsMultiline(rec.adminNotes)
        ? stripControlCharsMultiline(rec.adminNotes).slice(0, CONTACT_ADMIN_NOTES_MAX_LEN)
        : undefined;

    seen.add(id);
    result.push({
      id,
      name: cleanName,
      email: cleanEmail,
      subject: cleanSubject,
      message: cleanMessage,
      status,
      createdAt: parsedCreated,
      updatedAt: parsedUpdated,
      repliedAt: parsedReplied,
      adminNotes: cleanNotes,
      isDeleted: Boolean(rec.isDeleted),
    });
  }

  return sortContactMessagesDesc(result);
}
