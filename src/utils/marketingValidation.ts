import type { MarketingSettings } from '../types';

export interface MarketingValidationError {
  field: string;
  message: string;
}

export const ALLOWED_EMAIL_PROVIDERS = new Set(['smtp', 'brevo', 'resend'] as const);
export const ALLOWED_SMTP_ENCRYPTIONS = new Set(['none', 'starttls', 'ssl'] as const);
export const ALLOWED_SMS_PROVIDERS = new Set(['BulkSMSBD', 'Greenweb', 'AlphaNet', 'Onnorokom', 'Custom'] as const);
export const ALLOWED_SMS_HTTP_METHODS = new Set(['GET', 'POST'] as const);
export const ALLOWED_SMS_BODY_TYPES = new Set(['form', 'json', 'url-params'] as const);
export const ALLOWED_SMS_AUTH_TYPES = new Set(['param', 'bearer', 'basic', 'header'] as const);
export const ALLOWED_SMS_PHONE_FORMATS = new Set(['8801', '01', '+8801'] as const);
export const ALLOWED_SMS_SUCCESS_TYPES = new Set(['http_2xx', 'text_contains', 'json_field'] as const);

const FORBIDDEN_EXTRA_PARAM_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export function hasHeaderInjectionChars(val: string): boolean {
  return /[\r\n\0]/.test(val);
}

export function isValidEmailAddress(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254 || hasHeaderInjectionChars(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidHttpUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024 || hasHeaderInjectionChars(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidHexColor(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw.trim());
}

export function isValidTelegramBotToken(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || hasHeaderInjectionChars(trimmed)) return false;
  return /^\d{5,15}:[A-Za-z0-9_-]{20,60}$/.test(trimmed);
}

export function isValidTelegramChatId(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || hasHeaderInjectionChars(trimmed)) return false;
  return /^-?\d{5,20}$/.test(trimmed) || /^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(trimmed);
}

export function isValidTelegramTopicId(raw?: string | number): boolean {
  if (raw === undefined || raw === null || String(raw).trim() === '') return true;
  const str = String(raw).trim();
  if (!/^\d{1,10}$/.test(str)) return false;
  const num = Number(str);
  return Number.isInteger(num) && num >= 1 && num <= 2147483647;
}

export function isValidCustomHeaderName(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length >= 1 && trimmed.length <= 64 && /^[A-Za-z0-9-]+$/.test(trimmed);
}

export function isMaskedSecret(val?: string): boolean {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed.startsWith('****') || trimmed.startsWith('••••');
}

export function isAnyEmailProviderActive(smtp?: Partial<MarketingSettings['smtp']> | null): boolean {
  if (!smtp) return false;
  const ep = smtp.enabledProviders;
  if (ep && typeof ep === 'object') {
    return Boolean(ep.smtp || ep.brevo || ep.resend);
  }
  return smtp.enabled !== false;
}

export function getDhakaDateKey(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    // Fallback UTC+6 offset
    const bst = new Date(date.getTime() + 6 * 60 * 60 * 1000);
    return bst.toISOString().slice(0, 10);
  }
}

export function getDhakaDayStartIso(date: Date = new Date()): string {
  const dateKey = getDhakaDateKey(date); // YYYY-MM-DD in Asia/Dhaka (UTC+06:00, no DST)
  return new Date(`${dateKey}T00:00:00+06:00`).toISOString();
}

export function sanitizeExtraSmsParams(
  raw: unknown,
  reservedKeys: string[] = []
): { valid: boolean; value?: Record<string, string>; error?: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, value: undefined };
  }
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { valid: true, value: undefined };
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { valid: false, error: 'SMS Extra Parameters must be valid JSON.' };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { valid: false, error: 'SMS Extra Parameters must be a JSON object.' };
  }

  const entries = Object.entries(obj as Record<string, unknown>);
  if (entries.length > 20) {
    return { valid: false, error: 'SMS Extra Parameters cannot exceed 20 keys.' };
  }

  const reserved = new Set(reservedKeys.map((k) => k.toLowerCase()));
  const clean: Record<string, string> = {};
  for (const [k, v] of entries) {
    const key = String(k).trim();
    if (!key || key.length > 64 || FORBIDDEN_EXTRA_PARAM_KEYS.has(key) || !/^[A-Za-z0-9_.-]+$/.test(key)) {
      return { valid: false, error: `Invalid SMS extra parameter key: "${key}".` };
    }
    if (reserved.has(key.toLowerCase())) {
      return { valid: false, error: `SMS extra parameter "${key}" cannot override reserved gateway parameters.` };
    }
    const strVal = String(v ?? '').trim();
    if (strVal.length > 256 || hasHeaderInjectionChars(strVal)) {
      return { valid: false, error: `Invalid value for SMS extra parameter "${key}".` };
    }
    clean[key] = strVal;
  }
  return { valid: true, value: clean };
}

export function validateMarketingSettingsPayload(incoming: Partial<MarketingSettings>): {
  valid: boolean;
  errors: MarketingValidationError[];
} {
  const errors: MarketingValidationError[] = [];

  if (incoming.smtp && typeof incoming.smtp === 'object') {
    const smtp = incoming.smtp;
    if (smtp.provider !== undefined && !ALLOWED_EMAIL_PROVIDERS.has(smtp.provider as any)) {
      errors.push({ field: 'smtp.provider', message: 'Invalid email delivery provider.' });
    }
    if (smtp.encryption !== undefined && !ALLOWED_SMTP_ENCRYPTIONS.has(smtp.encryption as any)) {
      errors.push({ field: 'smtp.encryption', message: 'Invalid SMTP encryption protocol.' });
    }
    if (smtp.port !== undefined && (smtp.port as any) !== '' && smtp.port !== null) {
      const p = Number(smtp.port);
      if (!Number.isInteger(p) || p < 1 || p > 65535) {
        errors.push({ field: 'smtp.port', message: 'SMTP Port must be a valid integer between 1 and 65535.' });
      }
    }
    if (smtp.fromName !== undefined && (String(smtp.fromName).length > 120 || hasHeaderInjectionChars(String(smtp.fromName)))) {
      errors.push({ field: 'smtp.fromName', message: 'Sender Name contains invalid characters or exceeds 120 characters.' });
    }
    if (smtp.fromEmail && !isValidEmailAddress(smtp.fromEmail)) {
      errors.push({ field: 'smtp.fromEmail', message: 'From Email must be a valid email address.' });
    }
    if (smtp.replyTo && !isValidEmailAddress(smtp.replyTo)) {
      errors.push({ field: 'smtp.replyTo', message: 'Reply-To Email must be a valid email address.' });
    }
    if (smtp.adminEmail && !isValidEmailAddress(smtp.adminEmail)) {
      errors.push({ field: 'smtp.adminEmail', message: 'Admin Notification Email must be a valid email address.' });
    }
  }

  if (incoming.emailBranding && typeof incoming.emailBranding === 'object') {
    const b = incoming.emailBranding;
    if (b.storeName !== undefined && String(b.storeName).length > 120) {
      errors.push({ field: 'emailBranding.storeName', message: 'Email store name must be 120 characters or fewer.' });
    }
    if (b.logoUrl && b.logoUrl.trim() !== '') {
      const trimmedLogo = b.logoUrl.trim();
      const isSafeRelativeImage =
        /^\/(?:uploads|images)\/[A-Za-z0-9._\-\/]+$/.test(trimmedLogo) &&
        !trimmedLogo.includes('..') &&
        !hasHeaderInjectionChars(trimmedLogo);
      if (!isValidHttpUrl(trimmedLogo) && !isSafeRelativeImage) {
        errors.push({ field: 'emailBranding.logoUrl', message: 'Brand Logo URL must be a valid https:// or http:// URL.' });
      } else if (/\.svg(?:\?.*)?$/i.test(trimmedLogo)) {
        errors.push({ field: 'emailBranding.logoUrl', message: 'SVG logos are not supported in email clients. Please use PNG, JPG, or WEBP.' });
      }
    }
    if (b.brandColor && !isValidHexColor(b.brandColor)) {
      errors.push({ field: 'emailBranding.brandColor', message: 'Brand color must be a valid hex color (e.g. #2563eb).' });
    }
    if (b.supportEmail && b.supportEmail.trim() !== '' && !isValidEmailAddress(b.supportEmail)) {
      errors.push({ field: 'emailBranding.supportEmail', message: 'Support Email must be a valid email address.' });
    }
    if (b.supportPhone && String(b.supportPhone).length > 40) {
      errors.push({ field: 'emailBranding.supportPhone', message: 'Support Phone must be 40 characters or fewer.' });
    }
    if (b.footerText && String(b.footerText).length > 300) {
      errors.push({ field: 'emailBranding.footerText', message: 'Footer Tagline must be 300 characters or fewer.' });
    }
    if (b.footerAddress && String(b.footerAddress).length > 300) {
      errors.push({ field: 'emailBranding.footerAddress', message: 'Physical Address must be 300 characters or fewer.' });
    }
    if (b.socialLinks && typeof b.socialLinks === 'object') {
      const networks = ['facebook', 'instagram', 'whatsapp', 'youtube', 'tiktok'] as const;
      for (const net of networks) {
        const val = (b.socialLinks as any)[net];
        if (val && typeof val === 'string' && val.trim() !== '' && !isValidHttpUrl(val)) {
          errors.push({
            field: `emailBranding.socialLinks.${net}`,
            message: `${net.charAt(0).toUpperCase() + net.slice(1)} link must start with https:// or http://.`,
          });
        }
      }
    }
  }

  if (incoming.emailTemplates && typeof incoming.emailTemplates === 'object') {
    const entries = Object.entries(incoming.emailTemplates);
    if (entries.length > 30) {
      errors.push({ field: 'emailTemplates', message: 'Too many email templates supplied.' });
    }
    for (const [key, tpl] of entries) {
      if (!tpl || typeof tpl !== 'object') continue;
      if (tpl.subject && (String(tpl.subject).length > 300 || hasHeaderInjectionChars(String(tpl.subject)))) {
        errors.push({ field: `emailTemplates.${key}.subject`, message: `Template "${key}" subject is invalid or exceeds 300 characters.` });
      }
      if (tpl.heading && String(tpl.heading).length > 300) {
        errors.push({ field: `emailTemplates.${key}.heading`, message: `Template "${key}" heading exceeds 300 characters.` });
      }
      if (tpl.greeting && String(tpl.greeting).length > 200) {
        errors.push({ field: `emailTemplates.${key}.greeting`, message: `Template "${key}" greeting exceeds 200 characters.` });
      }
      if (tpl.body && String(tpl.body).length > 8000) {
        errors.push({ field: `emailTemplates.${key}.body`, message: `Template "${key}" body exceeds 8,000 characters.` });
      }
      if (tpl.buttonText && String(tpl.buttonText).length > 100) {
        errors.push({ field: `emailTemplates.${key}.buttonText`, message: `Template "${key}" button text exceeds 100 characters.` });
      }
      if (tpl.buttonUrl && tpl.buttonUrl.trim() !== '') {
        const trimmedBtn = tpl.buttonUrl.trim();
        const isPlaceholder = /^\{[a-zA-Z0-9_]+\}$/.test(trimmedBtn);
        if (!isPlaceholder && !isValidHttpUrl(trimmedBtn)) {
          errors.push({
            field: `emailTemplates.${key}.buttonUrl`,
            message: `Template "${key}" button URL must be an https:// URL or a valid template variable like {trackingUrl}.`,
          });
        }
      }
      if (tpl.footerNote && String(tpl.footerNote).length > 500) {
        errors.push({ field: `emailTemplates.${key}.footerNote`, message: `Template "${key}" footer note exceeds 500 characters.` });
      }
      if (tpl.accentColor && tpl.accentColor.trim() !== '' && !isValidHexColor(tpl.accentColor)) {
        errors.push({ field: `emailTemplates.${key}.accentColor`, message: `Template "${key}" accent color must be a valid hex code (e.g. #f15a24).` });
      }
    }
  }

  if (incoming.sms && typeof incoming.sms === 'object') {
    const sms = incoming.sms;
    if (sms.provider !== undefined && !ALLOWED_SMS_PROVIDERS.has(sms.provider as any)) {
      errors.push({ field: 'sms.provider', message: 'Invalid SMS gateway provider.' });
    }
    if (sms.httpMethod !== undefined && !ALLOWED_SMS_HTTP_METHODS.has(String(sms.httpMethod).toUpperCase() as any)) {
      errors.push({ field: 'sms.httpMethod', message: 'Invalid SMS HTTP method (GET or POST only).' });
    }
    if (sms.bodyType !== undefined && !ALLOWED_SMS_BODY_TYPES.has(sms.bodyType as any)) {
      errors.push({ field: 'sms.bodyType', message: 'Invalid SMS payload body type.' });
    }
    if (sms.authType !== undefined && !ALLOWED_SMS_AUTH_TYPES.has(sms.authType as any)) {
      errors.push({ field: 'sms.authType', message: 'Invalid SMS authentication type.' });
    }
    if (sms.phoneFormat !== undefined && !ALLOWED_SMS_PHONE_FORMATS.has(sms.phoneFormat as any)) {
      errors.push({ field: 'sms.phoneFormat', message: 'Invalid SMS phone format.' });
    }
    if (sms.senderId !== undefined && (String(sms.senderId).length > 64 || hasHeaderInjectionChars(String(sms.senderId)))) {
      errors.push({ field: 'sms.senderId', message: 'SMS Sender ID is invalid or exceeds 64 characters.' });
    }
    if (sms.authType === 'header' && sms.customHeaderName && !isValidCustomHeaderName(sms.customHeaderName)) {
      errors.push({ field: 'sms.customHeaderName', message: 'Custom Header Name must contain only letters, numbers, and hyphens.' });
    }
    if (sms.dailyLimit !== undefined) {
      const dl = Number(sms.dailyLimit);
      if (!Number.isFinite(dl) || dl < 0 || dl > 50000) {
        errors.push({ field: 'sms.dailyLimit', message: 'Daily SMS limit must be between 0 and 50,000.' });
      }
    }
    if (sms.successCondition && typeof sms.successCondition === 'object') {
      if (sms.successCondition.type && !ALLOWED_SMS_SUCCESS_TYPES.has(sms.successCondition.type as any)) {
        errors.push({ field: 'sms.successCondition.type', message: 'Invalid SMS success detection type.' });
      }
    }
    if (sms.extraParams !== undefined) {
      const reserved = [
        sms.apiKeyParam || 'api_key',
        sms.phoneParam || 'number',
        sms.messageParam || 'message',
      ];
      const extraCheck = sanitizeExtraSmsParams(sms.extraParams, reserved);
      if (!extraCheck.valid) {
        errors.push({ field: 'sms.extraParams', message: extraCheck.error || 'Invalid SMS extra parameters.' });
      }
    }
  }

  if (incoming.smsTemplates && typeof incoming.smsTemplates === 'object') {
    for (const [key, tpl] of Object.entries(incoming.smsTemplates)) {
      if (!tpl || typeof tpl !== 'object') continue;
      if (tpl.body && String(tpl.body).length > 1000) {
        errors.push({ field: `smsTemplates.${key}.body`, message: `SMS template "${key}" exceeds 1,000 characters.` });
      }
    }
  }

  if (incoming.telegram && typeof incoming.telegram === 'object') {
    const tg = incoming.telegram;
    if (tg.botToken && tg.botToken.trim() !== '' && !isMaskedSecret(tg.botToken) && !tg.botToken.startsWith('enc:')) {
      if (!isValidTelegramBotToken(tg.botToken)) {
        errors.push({
          field: 'telegram.botToken',
          message: 'Invalid Telegram Bot Token format (expected 123456789:ABCdef...).',
        });
      }
    }
    if (tg.chatId && tg.chatId.trim() !== '' && !isValidTelegramChatId(tg.chatId)) {
      errors.push({
        field: 'telegram.chatId',
        message: 'Invalid Telegram Chat ID (expected numeric ID like -1001234567890 or @channelname).',
      });
    }
    if (!isValidTelegramTopicId(tg.topicId)) {
      errors.push({
        field: 'telegram.topicId',
        message: 'Topic ID must be a positive integer.',
      });
    }
  }

  return { valid: errors.length === 0, errors };
}
