import { LiveChatSettings, DEFAULT_LIVE_CHAT_SETTINGS } from '../types';

export interface LiveChatValidationError {
  field: string;
  message: string;
}

export interface LiveChatValidationResult {
  valid: boolean;
  errors: LiveChatValidationError[];
  sanitized: LiveChatSettings;
}

const ALLOWED_MESSENGER_HOSTS = new Set([
  'm.me',
  'www.m.me',
  'messenger.com',
  'www.messenger.com',
  'facebook.com',
  'www.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.me',
  'www.fb.me',
]);

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

function convertBengaliDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => BENGALI_DIGITS[d] || d);
}

/**
 * Validates and normalizes an optional phone number (WhatsApp or Phone Call).
 * Allows empty string so a channel can be intentionally cleared/hidden.
 */
export function validateLiveChatPhone(
  raw: unknown,
  label = 'Phone Number'
): { valid: boolean; value: string; error?: string } {
  if (raw === '' || raw === null || raw === undefined) {
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '', error: `${label} must be a valid text value.` };
  }

  const trimmed = convertBengaliDigits(raw).trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  if (trimmed.length > 30) {
    return { valid: false, value: '', error: `${label} is too long.` };
  }
  // Allow only digits, optional leading +, spaces, hyphens, parentheses
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) {
    return { valid: false, value: '', error: `${label} can only contain digits, +, spaces, or hyphens.` };
  }
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return { valid: false, value: '', error: `${label} must contain between 7 and 15 digits.` };
  }

  const hasPlus = trimmed.startsWith('+');
  return { valid: true, value: hasPlus ? `+${digitsOnly}` : digitsOnly };
}

/**
 * Builds a safe WhatsApp wa.me link, or returns '' if phone number is invalid/empty.
 */
export function buildSafeWhatsAppUrl(rawPhone?: string, prefilledMessage?: string): string {
  const check = validateLiveChatPhone(rawPhone);
  if (!check.valid || !check.value) return '';
  const digits = check.value.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  const finalNumber = digits.startsWith('880')
    ? digits
    : digits.startsWith('01') && digits.length === 11
      ? `88${digits}`
      : digits;
  const cleanMsg = typeof prefilledMessage === 'string' ? prefilledMessage.trim().slice(0, 300) : '';
  return cleanMsg
    ? `https://wa.me/${finalNumber}?text=${encodeURIComponent(cleanMsg)}`
    : `https://wa.me/${finalNumber}`;
}

/**
 * Builds a safe tel: URI, or returns '' if phone number is invalid/empty.
 */
export function buildSafePhoneUrl(rawPhone?: string): string {
  const check = validateLiveChatPhone(rawPhone);
  if (!check.valid || !check.value) return '';
  return `tel:${check.value}`;
}

/**
 * Validates a Facebook Messenger Page Username or URL.
 * Strictly allows either a clean Page username/ID or an https:// URL on official Facebook/Messenger domains.
 * Prevents open redirects, javascript:/data: schemes, and malformed URLs.
 */
export function validateMessengerHandle(
  raw: unknown
): { valid: boolean; value: string; url: string; error?: string } {
  if (raw === '' || raw === null || raw === undefined) {
    return { valid: true, value: '', url: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '', url: '', error: 'Messenger Page URL or Username must be a string.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: '', url: '' };
  }
  if (trimmed.length > 200) {
    return { valid: false, value: '', url: '', error: 'Messenger Page URL or Username must be 200 characters or fewer.' };
  }
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { valid: false, value: '', url: '', error: 'Messenger Page URL or Username cannot contain spaces or control characters.' };
  }

  // Handle explicit scheme URLs
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    if (!/^https?:\/\//i.test(trimmed)) {
      return {
        valid: false,
        value: '',
        url: '',
        error: 'Only https:// Facebook/Messenger URLs or plain page usernames are allowed.',
      };
    }
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (!ALLOWED_MESSENGER_HOSTS.has(host)) {
        return {
          valid: false,
          value: '',
          url: '',
          error: 'Messenger URL must belong to m.me, messenger.com, or facebook.com.',
        };
      }
      const pathname = parsed.pathname.replace(/^\/+|\/+$/g, '');
      if (!pathname) {
        return {
          valid: false,
          value: '',
          url: '',
          error: 'Please include your Facebook Page username or ID in the URL (e.g. https://m.me/uniqdropbd).',
        };
      }
      // Normalize to canonical https:// URL
      parsed.protocol = 'https:';
      return { valid: true, value: trimmed.replace(/^http:\/\//i, 'https://'), url: parsed.toString() };
    } catch {
      return { valid: false, value: '', url: '', error: 'Invalid Messenger URL format.' };
    }
  }

  // Handle bare domain like m.me/uniqdropbd or facebook.com/uniqdropbd
  const bareDomainMatch = trimmed.match(/^(?:www\.)?(m\.me|messenger\.com|facebook\.com|fb\.com|fb\.me)\/(.+)$/i);
  if (bareDomainMatch) {
    const candidate = `https://${trimmed}`;
    return validateMessengerHandle(candidate);
  }

  // Reject slashes or protocol-relative paths if not an allowed domain
  if (trimmed.includes('/') || trimmed.includes('?') || trimmed.includes('#')) {
    return {
      valid: false,
      value: '',
      url: '',
      error: 'Enter a valid Messenger username (e.g. uniqdropbd) or official https://m.me/yourpage URL.',
    };
  }

  // Plain Facebook Page username or numeric page ID (optional leading @)
  const cleanHandle = trimmed.replace(/^@+/, '');
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(cleanHandle)) {
    return {
      valid: false,
      value: '',
      url: '',
      error: 'Messenger username must be 3–80 characters (letters, numbers, dots, underscores, or hyphens).',
    };
  }

  return {
    valid: true,
    value: cleanHandle,
    url: `https://m.me/${encodeURIComponent(cleanHandle)}`,
  };
}

/**
 * Builds a safe https://m.me/... (or official Facebook/Messenger) URL, or '' if invalid/empty.
 */
export function buildSafeMessengerUrl(raw?: string): string {
  const check = validateMessengerHandle(raw);
  return check.valid ? check.url : '';
}

/**
 * Strict allowlist validator & normalizer for LiveChatSettings (used by both API and Admin UI).
 */
export function validateAndNormalizeLiveChat(
  input: unknown,
  existing?: Partial<LiveChatSettings>
): LiveChatValidationResult {
  const errors: LiveChatValidationError[] = [];
  const src = input && typeof input === 'object' ? (input as Record<string, any>) : {};
  const base = existing && typeof existing === 'object' ? existing : {};

  const enabled =
    typeof src.enabled === 'boolean'
      ? src.enabled
      : typeof base.enabled === 'boolean'
        ? base.enabled
        : DEFAULT_LIVE_CHAT_SETTINGS.enabled;

  const rawPosition = src.position !== undefined ? src.position : (base.position || DEFAULT_LIVE_CHAT_SETTINGS.position);
  let position: 'bottom-right' | 'bottom-left' = 'bottom-right';
  if (rawPosition === 'bottom-left' || rawPosition === 'bottom-right') {
    position = rawPosition;
  } else if (src.position !== undefined) {
    errors.push({ field: 'position', message: 'Widget position must be either "bottom-right" or "bottom-left".' });
  }

  const showGreetingPopup =
    typeof src.showGreetingPopup === 'boolean'
      ? src.showGreetingPopup
      : typeof base.showGreetingPopup === 'boolean'
        ? base.showGreetingPopup
        : DEFAULT_LIVE_CHAT_SETTINGS.showGreetingPopup !== false;

  const rawGreeting =
    src.greetingMessage !== undefined
      ? src.greetingMessage
      : (base.greetingMessage ?? DEFAULT_LIVE_CHAT_SETTINGS.greetingMessage ?? 'সাহায্য লাগবে?');
  let greetingMessage = 'সাহায্য লাগবে?';
  if (typeof rawGreeting === 'string') {
    const trimmedGreeting = rawGreeting.trim();
    if (trimmedGreeting.length > 80) {
      errors.push({ field: 'greetingMessage', message: 'Greeting hint text must be 80 characters or fewer.' });
    }
    greetingMessage = trimmedGreeting.slice(0, 80);
  } else if (src.greetingMessage !== undefined && src.greetingMessage !== null) {
    errors.push({ field: 'greetingMessage', message: 'Greeting hint text must be a string.' });
  }

  const rawThemeColor = src.themeColor !== undefined ? src.themeColor : (base.themeColor || DEFAULT_LIVE_CHAT_SETTINGS.themeColor || '#0160FD');
  let themeColor = '#0160FD';
  if (typeof rawThemeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawThemeColor.trim())) {
    themeColor = rawThemeColor.trim();
  } else if (src.themeColor !== undefined && src.themeColor !== '') {
    errors.push({ field: 'themeColor', message: 'Theme color must be a valid 6-digit hex color (e.g. #0160FD).' });
  }

  // WhatsApp channel
  const waSrc = src.whatsapp && typeof src.whatsapp === 'object' ? src.whatsapp : {};
  const waBase = base.whatsapp && typeof base.whatsapp === 'object' ? base.whatsapp : DEFAULT_LIVE_CHAT_SETTINGS.whatsapp;
  const waEnabled =
    typeof waSrc.enabled === 'boolean'
      ? waSrc.enabled
      : typeof waBase.enabled === 'boolean'
        ? waBase.enabled
        : true;
  const waPhoneRaw = waSrc.phoneNumber !== undefined ? waSrc.phoneNumber : (waBase.phoneNumber ?? '');
  const waPhoneCheck = validateLiveChatPhone(waPhoneRaw, 'WhatsApp Number');
  if (!waPhoneCheck.valid) {
    errors.push({ field: 'whatsapp.phoneNumber', message: waPhoneCheck.error || 'Invalid WhatsApp number.' });
  }
  const waMsgRaw = waSrc.prefilledMessage !== undefined ? waSrc.prefilledMessage : (waBase.prefilledMessage ?? '');
  let waPrefilledMessage = '';
  if (typeof waMsgRaw === 'string') {
    const trimmedMsg = waMsgRaw.trim();
    if (trimmedMsg.length > 300) {
      errors.push({ field: 'whatsapp.prefilledMessage', message: 'WhatsApp pre-filled message must be 300 characters or fewer.' });
    }
    waPrefilledMessage = trimmedMsg.slice(0, 300);
  }

  // Phone Call channel
  const pcSrc = src.phoneCall && typeof src.phoneCall === 'object' ? src.phoneCall : {};
  const pcBase = base.phoneCall && typeof base.phoneCall === 'object' ? base.phoneCall : DEFAULT_LIVE_CHAT_SETTINGS.phoneCall;
  const pcEnabled =
    typeof pcSrc.enabled === 'boolean'
      ? pcSrc.enabled
      : typeof pcBase.enabled === 'boolean'
        ? pcBase.enabled
        : true;
  const pcPhoneRaw = pcSrc.phoneNumber !== undefined ? pcSrc.phoneNumber : (pcBase.phoneNumber ?? '');
  const pcPhoneCheck = validateLiveChatPhone(pcPhoneRaw, 'Call Number');
  if (!pcPhoneCheck.valid) {
    errors.push({ field: 'phoneCall.phoneNumber', message: pcPhoneCheck.error || 'Invalid Call Number.' });
  }
  const pcLabelRaw = pcSrc.label !== undefined ? pcSrc.label : (pcBase.label ?? '');
  let pcLabel = '';
  if (typeof pcLabelRaw === 'string') {
    const trimmedLabel = pcLabelRaw.trim();
    if (trimmedLabel.length > 40) {
      errors.push({ field: 'phoneCall.label', message: 'Phone Call button label must be 40 characters or fewer.' });
    }
    pcLabel = trimmedLabel.slice(0, 40);
  }

  // Facebook Messenger channel
  const msgSrc = src.messenger && typeof src.messenger === 'object' ? src.messenger : {};
  const msgBase = base.messenger && typeof base.messenger === 'object' ? base.messenger : DEFAULT_LIVE_CHAT_SETTINGS.messenger;
  const msgEnabled =
    typeof msgSrc.enabled === 'boolean'
      ? msgSrc.enabled
      : typeof msgBase.enabled === 'boolean'
        ? msgBase.enabled
        : true;
  const msgHandleRaw = msgSrc.pageUrlOrUsername !== undefined ? msgSrc.pageUrlOrUsername : (msgBase.pageUrlOrUsername ?? '');
  const msgCheck = validateMessengerHandle(msgHandleRaw);
  if (!msgCheck.valid) {
    errors.push({ field: 'messenger.pageUrlOrUsername', message: msgCheck.error || 'Invalid Messenger Page URL or Username.' });
  }

  const sanitized: LiveChatSettings = {
    enabled,
    position,
    showGreetingPopup,
    greetingMessage,
    themeColor,
    whatsapp: {
      enabled: waEnabled,
      phoneNumber: waPhoneCheck.valid ? waPhoneCheck.value : '',
      prefilledMessage: waPrefilledMessage,
    },
    phoneCall: {
      enabled: pcEnabled,
      phoneNumber: pcPhoneCheck.valid ? pcPhoneCheck.value : '',
      label: pcLabel,
    },
    messenger: {
      enabled: msgEnabled,
      pageUrlOrUsername: msgCheck.valid ? msgCheck.value : '',
    },
  };

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

/**
 * Non-throwing sanitizer for public API responses and Storefront Widget rendering.
 */
export function sanitizeLiveChatForDisplay(raw: unknown): LiveChatSettings {
  return validateAndNormalizeLiveChat(raw).sanitized;
}
