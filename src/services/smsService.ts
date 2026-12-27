import crypto from 'crypto';
import dns from 'dns';
import { SmsGatewaySettings, SmsLogEntry } from '../types';

// ============================================================================
// 1. AES-256-GCM / AES-256-CBC ENCRYPTION & DECRYPTION VAULT
// ============================================================================
// Resolved lazily at call time so ESM static import hoisting before dotenv.config()
// never misses ENCRYPTION_KEY / SMS_ENCRYPTION_KEY loaded from .env.
function getVaultKeyState(): {
  hasDedicatedKey: boolean;
  primaryKeyBuffer: Buffer;
  legacyKeyBuffers: Buffer[];
} {
  const dedicated = (process.env.ENCRYPTION_KEY || process.env.SMS_ENCRYPTION_KEY || '').trim();
  const hasDedicatedKey = Boolean(dedicated);
  const primarySecret = dedicated || 'uniqdrop-sms-encryption-key-32b-secret!';
  const primaryKeyBuffer = crypto.createHash('sha256').update(primarySecret).digest();

  const legacyKeyBuffers = [
    process.env.SMS_ENCRYPTION_KEY,
    process.env.JWT_SECRET,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    'uniqdrop-smtp-encryption-key-32b-secret!',
    'uniqdrop-sms-encryption-key-32b-secret!',
  ]
    .filter((k): k is string => Boolean(k && k.trim() && k.trim() !== primarySecret))
    .map((k) => crypto.createHash('sha256').update(k.trim()).digest());

  return { hasDedicatedKey, primaryKeyBuffer, legacyKeyBuffers };
}

/**
 * Encrypt sensitive API keys/tokens using AES-256-GCM with authentication tag.
 * Returns format: enc:gcm:<iv_hex>:<authTag_hex>:<ciphertext_hex>
 * Fails closed (throws) instead of falling back to plaintext storage or unrelated secrets.
 */
export function encryptSensitiveGcm(text: string): string {
  if (!text) return '';
  if (text.startsWith('enc:')) return text; // already encrypted
  const { hasDedicatedKey, primaryKeyBuffer } = getVaultKeyState();
  if (process.env.NODE_ENV === 'production' && !hasDedicatedKey) {
    throw new Error('Dedicated server encryption key (ENCRYPTION_KEY) is not configured in production.');
  }
  try {
    const iv = crypto.randomBytes(12); // 96-bit IV recommended for GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', primaryKeyBuffer, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return `enc:gcm:${iv.toString('hex')}:${authTag}:${encrypted}`;
  } catch (e) {
    console.error('[Vault Security] Encryption error:', e);
    throw new Error('Failed to encrypt sensitive credential.');
  }
}

/**
 * Decrypt sensitive API keys/tokens.
 * Supports both AES-256-GCM (enc:gcm:...) and legacy AES-256-CBC (enc:...).
 */
export function decryptSensitiveGcm(cipherText: string): string {
  if (!cipherText) return '';
  if (!cipherText.startsWith('enc:')) return cipherText;

  try {
    const { primaryKeyBuffer, legacyKeyBuffers } = getVaultKeyState();
    const parts = cipherText.split(':');
    if (parts[1] === 'gcm' && parts.length === 5) {
      // AES-256-GCM: enc:gcm:<iv>:<authTag>:<ciphertext>
      const iv = Buffer.from(parts[2], 'hex');
      const authTag = Buffer.from(parts[3], 'hex');
      const encrypted = parts[4];
      const candidateKeys = [primaryKeyBuffer, ...legacyKeyBuffers];
      for (const keyBuf of candidateKeys) {
        try {
          const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
          decipher.setAuthTag(authTag);
          let decrypted = decipher.update(encrypted, 'hex', 'utf8');
          decrypted += decipher.final('utf8');
          return decrypted;
        } catch {
          // Try next legacy fallback buffer
        }
      }
      return '';
    } else if (parts.length === 3) {
      // Legacy AES-256-CBC: enc:<iv>:<ciphertext>
      const iv = Buffer.from(parts[1], 'hex');
      const encrypted = parts[2];
      const candidateKeys = [primaryKeyBuffer, ...legacyKeyBuffers];
      for (const keyBuf of candidateKeys) {
        try {
          const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuf, iv);
          let decrypted = decipher.update(encrypted, 'hex', 'utf8');
          decrypted += decipher.final('utf8');
          return decrypted;
        } catch {
          // Try next legacy fallback buffer
        }
      }
      return '';
    }
    return cipherText;
  } catch (e) {
    console.error('[SMS Security] Decryption error:', e);
    return '';
  }
}

/**
 * Mask sensitive string for UI and log safety (reveals only last 4 chars or ****).
 */
export function maskKey(key?: string): string {
  if (!key) return '';
  const clean = key.startsWith('enc:') ? decryptSensitiveGcm(key) : key;
  if (!clean) return '';
  if (clean.length <= 4) return '****';
  return '****' + clean.slice(-4);
}

// ============================================================================
// 2. BANGLADESHI MOBILE NUMBER VALIDATION & FORMATTING
// ============================================================================
// Matches 013, 014, 015, 016, 017, 018, 019 followed by 8 digits
export const BD_PHONE_REGEX = /^(?:\+?880|880|0)?(1[3-9]\d{8})$/;

export interface BdPhoneValidationResult {
  isValid: boolean;
  formatted: string;
  nationalFormat: string; // 01XXXXXXXXX (11 digits)
  e164Format: string;     // +8801XXXXXXXXX (14 digits)
  international880: string; // 8801XXXXXXXXX (13 digits)
  operator?: string;
  error?: string;
}

/**
 * Validates and formats Bangladeshi mobile numbers.
 */
export function validateAndFormatBdPhone(
  rawPhone: string,
  preferredFormat: '8801' | '01' | '+8801' = '8801'
): BdPhoneValidationResult {
  if (!rawPhone || typeof rawPhone !== 'string') {
    return {
      isValid: false,
      formatted: '',
      nationalFormat: '',
      e164Format: '',
      international880: '',
      error: 'Phone number is required.',
    };
  }

  // Strip spaces, dashes, parentheses
  const cleaned = rawPhone.trim().replace(/[\s\-()]/g, '');
  const match = cleaned.match(BD_PHONE_REGEX);

  if (!match) {
    return {
      isValid: false,
      formatted: cleaned,
      nationalFormat: '',
      e164Format: '',
      international880: '',
      error: `Invalid Bangladeshi mobile number: "${rawPhone}". Must be an 11-digit number starting with 01[3-9].`,
    };
  }

  const nineDigits = match[1]; // e.g. 1712345678
  const national = `0${nineDigits}`;
  const intl880 = `880${nineDigits}`;
  const e164 = `+880${nineDigits}`;

  // Operator detection
  let operator = 'Unknown BD Operator';
  const prefix = nineDigits.substring(0, 2);
  if (prefix === '17' || prefix === '13') operator = 'Grameenphone';
  else if (prefix === '19' || prefix === '14') operator = 'Banglalink';
  else if (prefix === '18') operator = 'Robi';
  else if (prefix === '16') operator = 'Airtel';
  else if (prefix === '15') operator = 'Teletalk';

  let formatted = intl880;
  if (preferredFormat === '01') formatted = national;
  else if (preferredFormat === '+8801') formatted = e164;

  return {
    isValid: true,
    formatted,
    nationalFormat: national,
    e164Format: e164,
    international880: intl880,
    operator,
  };
}

// ============================================================================
// 3. UNICODE & BANGLA DETECTION & CHARACTER COUNTER
// ============================================================================
/**
 * Detects if a text contains Bengali Unicode or non-GSM 7-bit characters.
 */
export function isUnicodeBangla(text: string): boolean {
  if (!text) return false;
  // Check for Bengali script block (0x0980 - 0x09FF) or any character code > 127
  return /[\u0980-\u09FF]/.test(text) || /[^\x20-\x7E\r\n]/.test(text);
}

export interface SmsLengthInfo {
  length: number;
  isUnicode: boolean;
  partCount: number;
  perPartLimit: number;
  remainingInPart: number;
  encoding: 'Unicode (Bangla / UTF-8)' | 'GSM-7 (Standard English)';
}

/**
 * Calculates character length and SMS parts count according to BTRC / GSM standards.
 */
export function getSmsLengthInfo(text: string): SmsLengthInfo {
  const length = (text || '').length;
  const isUnicode = isUnicodeBangla(text || '');

  if (isUnicode) {
    // Unicode: 1 part = 70 chars, multi-part = 67 chars/part
    const perPartLimit = length <= 70 ? 70 : 67;
    const partCount = length === 0 ? 0 : Math.ceil(length / perPartLimit);
    const remainingInPart = length === 0 ? 70 : (perPartLimit * partCount) - length;
    return {
      length,
      isUnicode: true,
      partCount,
      perPartLimit,
      remainingInPart,
      encoding: 'Unicode (Bangla / UTF-8)',
    };
  } else {
    // GSM-7: 1 part = 160 chars, multi-part = 153 chars/part
    const perPartLimit = length <= 160 ? 160 : 153;
    const partCount = length === 0 ? 0 : Math.ceil(length / perPartLimit);
    const remainingInPart = length === 0 ? 160 : (perPartLimit * partCount) - length;
    return {
      length,
      isUnicode: false,
      partCount,
      perPartLimit,
      remainingInPart,
      encoding: 'GSM-7 (Standard English)',
    };
  }
}

// ============================================================================
// 4. SSRF SAFETY & ENDPOINT URL VALIDATOR
// ============================================================================
function extractIpv4FromMappedIpv6(ip: string): string | null {
  const lower = ip.toLowerCase().trim();
  // Dotted-quad form: ::ffff:127.0.0.1
  const dottedMatch = lower.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (dottedMatch) return dottedMatch[1];
  // Hex form produced by Node URL parser: ::ffff:7f00:1 or 0:0:0:0:0:ffff:7f00:0001
  const hexMatch = lower.match(/^(?:0:){0,5}:?ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMatch) {
    const hi = parseInt(hexMatch[1], 16);
    const lo = parseInt(hexMatch[2], 16);
    if (!isNaN(hi) && !isNaN(lo)) {
      return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    }
  }
  return null;
}

function isPrivateOrLoopbackIp(rawIp: string): boolean {
  if (!rawIp) return true;
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!ip) return true;

  // Unwrap IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1, ::ffff:7f00:1)
  const mappedV4 = extractIpv4FromMappedIpv6(ip);
  if (mappedV4) {
    return isPrivateOrLoopbackIp(mappedV4);
  }

  // IPv4 checks
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const octets = ip.split('.').map((o) => Number(o));
    if (octets.some((o) => isNaN(o) || o < 0 || o > 255)) return true;
    const [a, b] = octets;
    // 0.0.0.0/8 (Current network / unspecified)
    if (a === 0) return true;
    // 10.0.0.0/8 (RFC1918 Class A)
    if (a === 10) return true;
    // 100.64.0.0/10 (Carrier-Grade NAT / Shared Address Space)
    if (a === 100 && b >= 64 && b <= 127) return true;
    // 127.0.0.0/8 (Loopback)
    if (a === 127) return true;
    // 169.254.0.0/16 (Link-Local / Cloud Metadata 169.254.169.254)
    if (a === 169 && b === 254) return true;
    // 172.16.0.0/12 (RFC1918 Class B)
    if (a === 172 && b >= 16 && b <= 31) return true;
    // 192.0.0.0/24, 192.0.2.0/24, 192.168.0.0/16
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (octets[2] === 0 || octets[2] === 2)) return true;
    // 198.18.0.0/15 (Benchmarking)
    if (a === 198 && (b === 18 || b === 19)) return true;
    // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved / Broadcast 255.255.255.255)
    if (a >= 224) return true;
    return false;
  }

  // IPv6 Unspecified (::), Loopback (::1), Unique Local (fc00::/7), Link-Local (fe80::/10), Multicast (ff00::/8)
  if (
    ip === '::' ||
    ip === '::1' ||
    ip === '0:0:0:0:0:0:0:0' ||
    ip === '0:0:0:0:0:0:0:1'
  ) {
    return true;
  }
  if (/^f[cd][0-9a-f]{2}:/i.test(ip)) return true; // fc00::/7
  if (/^fe[89ab][0-9a-f]:/i.test(ip)) return true; // fe80::/10
  if (/^ff[0-9a-f]{2}:/i.test(ip)) return true; // ff00::/8 multicast
  return false;
}

export interface EndpointValidationResult {
  valid: boolean;
  error?: string;
  warning?: string;
  resolvedIp?: string;
  isHttps: boolean;
}

/**
 * Validates SMS Endpoint URL against SSRF (Server-Side Request Forgery) attacks.
 * Blocks localhost, private LAN IPs, AWS/GCP metadata IP (169.254.x.x), and validates resolved DNS.
 */
export async function validateEndpointUrlSafe(urlStr: string): Promise<EndpointValidationResult> {
  if (!urlStr || typeof urlStr !== 'string') {
    return { valid: false, error: 'Endpoint URL is required.', isHttps: false };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlStr.trim());
  } catch {
    return { valid: false, error: 'Invalid URL format.', isHttps: false };
  }

  const protocol = parsed.protocol.toLowerCase();
  const isHttps = protocol === 'https:';

  if (protocol !== 'http:' && protocol !== 'https:') {
    return {
      valid: false,
      error: `Invalid protocol: "${protocol}". SMS gateway endpoints must use https:// (or http:// for legacy BD gateways).`,
      isHttps: false,
    };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Hostname string checks
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local')
  ) {
    return {
      valid: false,
      error: `SSRF Blocked: Localhost & loopback destinations are prohibited (${hostname}).`,
      isHttps,
    };
  }

  // Direct IP check
  if (isPrivateOrLoopbackIp(hostname)) {
    return {
      valid: false,
      error: `SSRF Blocked: Private/internal IP address prohibited (${hostname}).`,
      isHttps,
    };
  }

  // DNS Resolution check to prevent DNS rebinding attacks
  try {
    const lookupResult = await dns.promises.lookup(hostname, { all: true });
    for (const entry of lookupResult) {
      if (isPrivateOrLoopbackIp(entry.address)) {
        return {
          valid: false,
          error: `SSRF Blocked: Hostname "${hostname}" resolves to private/internal IP (${entry.address}).`,
          isHttps,
        };
      }
    }

    const primaryIp = lookupResult[0]?.address;
    const warning =
      !isHttps && (hostname.includes('bulksmsbd') || hostname.includes('greenweb'))
        ? 'Warning: You are using plain HTTP instead of HTTPS. While BulkSMSBD supports HTTP, HTTPS is strongly recommended for security.'
        : undefined;

    return {
      valid: true,
      resolvedIp: primaryIp,
      warning,
      isHttps,
    };
  } catch (dnsErr: any) {
    return {
      valid: false,
      error: `DNS resolution failed for hostname "${hostname}": ${dnsErr?.message || 'Host not found'}`,
      isHttps,
    };
  }
}

// ============================================================================
// 5. TEMPLATE COMPILER & VARIABLE REPLACER
// ============================================================================
/**
 * Safely renders SMS templates with variable replacement.
 * Handles both camelCase and snake_case variable names.
 * Ensures NO "undefined" or "null" appears in customer SMS.
 */
export function compileSmsTemplate(template: string, vars: Record<string, any>): string {
  if (!template) return '';

  const orderId = String(vars.orderId || vars.order_id || vars.order_number || vars.id || '').trim();
  const customerName = String(vars.customerName || vars.customer_name || vars.name || 'Valued Customer').trim();
  const totalAmount = String(vars.totalAmount || vars.total || vars.amount || '').trim();
  const courierName = String(vars.courierName || vars.courier || 'Courier').trim();
  const trackingCode = String(vars.trackingCode || vars.tracking_code || vars.tracking || '').trim();
  const codAmount = String(
    vars.codAmount !== undefined
      ? vars.codAmount
      : vars.cod_amount !== undefined
        ? vars.cod_amount
        : totalAmount
  ).trim();
  const storeName = String(vars.storeName || 'UniqDrop').trim();

  let rendered = template
    .replace(/{orderId}|{order_id}|{order_number}/gi, orderId)
    .replace(/{customerName}|{customer_name}|{name}/gi, customerName)
    .replace(/{totalAmount}|{total}|{amount}/gi, totalAmount)
    .replace(/{courierName}|{courier}/gi, courierName)
    .replace(/{trackingCode}|{tracking_code}|{tracking}/gi, trackingCode)
    .replace(/{codAmount}|{cod_amount}/gi, codAmount)
    .replace(/{storeName}/gi, storeName);

  // Clear any remaining un-substituted {tokens} safely
  rendered = rendered.replace(/{[a-zA-Z0-9_-]+}/g, '');

  return rendered.trim();
}

// ============================================================================
// 6. SECRET REDACTION & MASKING IN LOGS/REQUESTS
// ============================================================================
export function redactSecretInString(str: string, secret?: string): string {
  if (!str) return '';
  if (!secret || secret.length < 3) return str;
  const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return str.replace(new RegExp(escaped, 'gi'), '••••••••');
}

// ============================================================================
// 7. SMS DISPATCHER ENGINE (LIVE & DRY-RUN)
// ============================================================================
export interface SmsDispatchOptions {
  config: SmsGatewaySettings;
  phone: string;
  message: string;
  orderId?: string;
  templateKey?: string;
  isDryRun?: boolean;
}

export interface SmsDispatchResult {
  success: boolean;
  status: 'sent' | 'failed' | 'simulated';
  phone: string;
  httpStatus?: number;
  provider: string;
  providerResponse?: string;
  error?: string;
  requestPreview: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    payloadMasked?: any;
  };
  durationMs: number;
}

/**
 * Dispatches an SMS or executes a Dry-run simulation.
 */
export async function executeSmsDispatch(options: SmsDispatchOptions): Promise<SmsDispatchResult> {
  const startTime = Date.now();
  const { config, phone, message, orderId, templateKey, isDryRun } = options;

  const provider = config.provider || 'BulkSMSBD';
  const rawApiKey = (config.apiKey || '').trim();
  const plainApiKey = rawApiKey.startsWith('enc:') ? decryptSensitiveGcm(rawApiKey) : rawApiKey;
  const senderId = (config.senderId || 'UniqDrop').trim();
  const preferredFormat = config.phoneFormat || (provider === 'BulkSMSBD' ? '8801' : '8801');

  // 1. Validate Bangladeshi Phone Number
  const phoneValidation = validateAndFormatBdPhone(phone, preferredFormat);
  if (!phoneValidation.isValid) {
    return {
      success: false,
      status: 'failed',
      phone: phone || '',
      provider,
      error: phoneValidation.error || 'Invalid phone number format.',
      durationMs: Date.now() - startTime,
      requestPreview: {
        url: config.apiUrl || 'https://bulksmsbd.net/api/smsapi',
        method: config.httpMethod || 'POST',
        payloadMasked: { phone, message },
      },
    };
  }

  const destinationNumber = phoneValidation.formatted;
  const isUnicode = isUnicodeBangla(message);

  // 2. Resolve Gateway Endpoint URL
  let targetUrl = (config.apiUrl || '').trim();
  if (!targetUrl) {
    if (provider === 'BulkSMSBD') {
      targetUrl = 'https://bulksmsbd.net/api/smsapi';
    } else {
      targetUrl = 'https://bulksmsbd.net/api/smsapi';
    }
  }

  // 3. Check Dry-Run Mode
  const isRealDispatchEnabled = Boolean(config.enabled && !isDryRun);

  // Prepare Param Keys (Preset or Custom)
  const apiKeyParam = config.apiKeyParam || 'api_key';
  const senderIdParam = config.senderIdParam || (provider === 'BulkSMSBD' ? 'senderid' : 'senderid');
  const phoneParam = config.phoneParam || (provider === 'BulkSMSBD' ? 'number' : 'number');
  const messageParam = config.messageParam || 'message';
  const httpMethod = (config.httpMethod || 'POST').toUpperCase() as 'GET' | 'POST';
  const bodyType = config.bodyType || 'form'; // form | json | url-params
  const authType = config.authType || 'param'; // param | bearer | header

  // Build payload
  const payloadData: Record<string, string> = {
    [phoneParam]: destinationNumber,
    [messageParam]: message,
  };

  if (senderId && senderIdParam) {
    payloadData[senderIdParam] = senderId;
  }

  if (authType === 'param') {
    payloadData[apiKeyParam] = plainApiKey;
  }

  if (isUnicode && config.unicodeParam) {
    payloadData[config.unicodeParam] = '1';
  }

  // Merge extra static parameters safely (blocking prototype pollution and reserved keys)
  if (config.extraParams) {
    let parsedExtra: Record<string, unknown> | null = null;
    if (typeof config.extraParams === 'object' && !Array.isArray(config.extraParams)) {
      parsedExtra = config.extraParams as Record<string, unknown>;
    } else if (typeof config.extraParams === 'string') {
      try {
        const parsed = JSON.parse(config.extraParams);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedExtra = parsed;
        }
      } catch { }
    }
    if (parsedExtra) {
      const forbidden = new Set(['__proto__', 'constructor', 'prototype', phoneParam, messageParam, apiKeyParam]);
      for (const [k, v] of Object.entries(parsedExtra)) {
        if (!k || forbidden.has(k)) continue;
        payloadData[k] = String(v ?? '');
      }
    }
  }

  // Create masked payload for preview / logging
  const maskedPayload = { ...payloadData };
  if (maskedPayload[apiKeyParam]) {
    maskedPayload[apiKeyParam] = maskKey(plainApiKey) || '••••••••';
  }

  const previewHeaders: Record<string, string> = {};
  if (authType === 'bearer') {
    previewHeaders['Authorization'] = 'Bearer ••••••••';
  } else if (authType === 'basic') {
    previewHeaders['Authorization'] = 'Basic ••••••••';
  } else if (authType === 'header' && config.customHeaderName && /^[A-Za-z0-9-]+$/.test(config.customHeaderName.trim())) {
    previewHeaders[config.customHeaderName.trim()] = '••••••••';
  }

  const requestPreview = {
    url: targetUrl,
    method: httpMethod,
    headers: previewHeaders,
    payloadMasked: maskedPayload,
  };

  // If DRY-RUN (Real dispatch disabled or simulation requested):
  if (!isRealDispatchEnabled) {
    return {
      success: true,
      status: 'simulated',
      phone: destinationNumber,
      httpStatus: 200,
      provider,
      providerResponse: JSON.stringify({
        simulation: true,
        status: 'Simulated Successfully',
        operator: phoneValidation.operator,
        recipient: destinationNumber,
        characterCount: message.length,
        isUnicode,
        note: 'Real dispatches disabled in SMS Settings. Flow executed cleanly in dry-run mode.',
      }),
      durationMs: Date.now() - startTime,
      requestPreview,
    };
  }

  // LIVE MODE: API Key and Sender ID must be present
  if (!plainApiKey) {
    return {
      success: false,
      status: 'failed',
      phone: destinationNumber,
      provider,
      error: 'Missing API Key. Please enter your SMS Gateway API Key in settings.',
      durationMs: Date.now() - startTime,
      requestPreview,
    };
  }

  // SSRF Check on Endpoint URL
  const ssrfCheck = await validateEndpointUrlSafe(targetUrl);
  if (!ssrfCheck.valid) {
    return {
      success: false,
      status: 'failed',
      phone: destinationNumber,
      provider,
      error: ssrfCheck.error || 'Endpoint URL failed security validation.',
      durationMs: Date.now() - startTime,
      requestPreview,
    };
  }

  // Execute Live HTTP Request with 10s Timeout & Redirect Prevention
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  async function readResponseTextCapped(response: Response, maxBytes = 65536): Promise<string> {
    if (!response.body || typeof response.body.getReader !== 'function') {
      return (await response.text()).slice(0, maxBytes);
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (totalBytes < maxBytes) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        const remaining = maxBytes - totalBytes;
        if (value.byteLength > remaining) {
          chunks.push(value.subarray(0, remaining));
          totalBytes += remaining;
          await reader.cancel().catch(() => { });
          break;
        }
        chunks.push(value);
        totalBytes += value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(combined);
  }

  const plainApiSecret = config.apiSecret
    ? (config.apiSecret.startsWith('enc:') ? decryptSensitiveGcm(config.apiSecret) : config.apiSecret)
    : '';

  try {
    const headers: Record<string, string> = {};
    let fetchUrl = targetUrl;
    let fetchBody: string | undefined = undefined;

    if (authType === 'bearer') {
      headers['Authorization'] = `Bearer ${plainApiKey}`;
    } else if (authType === 'basic') {
      headers['Authorization'] = `Basic ${Buffer.from(`${plainApiKey}:${plainApiSecret}`).toString('base64')}`;
    } else if (authType === 'header' && config.customHeaderName && /^[A-Za-z0-9-]+$/.test(config.customHeaderName.trim())) {
      headers[config.customHeaderName.trim()] = plainApiKey;
    }

    if (httpMethod === 'GET' || bodyType === 'url-params') {
      const urlObj = new URL(targetUrl);
      for (const [k, v] of Object.entries(payloadData)) {
        urlObj.searchParams.set(k, v);
      }
      fetchUrl = urlObj.toString();
    } else if (bodyType === 'json') {
      headers['Content-Type'] = 'application/json';
      fetchBody = JSON.stringify(payloadData);
    } else {
      // application/x-www-form-urlencoded
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      const formParams = new URLSearchParams();
      for (const [k, v] of Object.entries(payloadData)) {
        formParams.set(k, v);
      }
      fetchBody = formParams.toString();
    }

    const response = await fetch(fetchUrl, {
      method: httpMethod,
      headers,
      body: fetchBody,
      signal: controller.signal,
      redirect: 'manual', // Strictly avoid following redirects (SSRF mitigation)
    });

    clearTimeout(timeoutId);

    // AUD-30: Stream-read response strictly capped at 64KB (prevents OOM from unbounded gateway responses)
    const truncatedResponse = await readResponseTextCapped(response, 65536);
    // Mask any accidental API key or secret echo in provider response
    const sanitizedResponse = redactSecretInString(
      redactSecretInString(truncatedResponse, plainApiKey),
      plainApiSecret
    );

    // Success Detection Logic
    let isSuccess = false;
    let failureReason: string | undefined = undefined;

    if (config.successCondition) {
      const { type, expectedText, jsonField, expectedValue } = config.successCondition;
      if (type === 'http_2xx') {
        isSuccess = response.ok;
      } else if (type === 'text_contains' && expectedText) {
        isSuccess = response.ok && sanitizedResponse.toLowerCase().includes(expectedText.toLowerCase());
      } else if (type === 'json_field' && jsonField && expectedValue !== undefined) {
        try {
          const parsedJson = JSON.parse(sanitizedResponse);
          const actualVal = String(parsedJson[jsonField]);
          if (provider === 'BulkSMSBD' && (jsonField === 'response_code' || jsonField === 'responseCode')) {
            isSuccess = actualVal === '202' || actualVal === '200';
          } else {
            isSuccess = actualVal.toLowerCase() === String(expectedValue).toLowerCase();
          }
        } catch {
          isSuccess = false;
        }
      } else {
        isSuccess = response.ok;
      }
    } else if (provider === 'BulkSMSBD') {
      // BulkSMSBD standard success check
      try {
        const parsed = JSON.parse(sanitizedResponse);
        if (parsed.response_code === 202 || parsed.response_code === '202') {
          isSuccess = true;
        } else if (parsed.success_message && parsed.success_message.includes('Successfully')) {
          isSuccess = true;
        } else {
          isSuccess = false;
          failureReason = parsed.error_message || `BulkSMSBD response_code: ${parsed.response_code}`;
        }
      } catch {
        isSuccess = response.ok && sanitizedResponse.toLowerCase().includes('success');
      }
    } else {
      // Default: HTTP 2xx status
      isSuccess = response.ok;
    }

    if (!isSuccess && !failureReason) {
      failureReason = `HTTP status ${response.status}: ${sanitizedResponse.slice(0, 200) || 'Unknown error'}`;
    }

    return {
      success: isSuccess,
      status: isSuccess ? 'sent' : 'failed',
      phone: destinationNumber,
      httpStatus: response.status,
      provider,
      providerResponse: sanitizedResponse,
      error: isSuccess ? undefined : failureReason,
      durationMs: Date.now() - startTime,
      requestPreview,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const isTimeout = err?.name === 'AbortError';
    const rawErrMessage = isTimeout
      ? 'Gateway request timed out after 10 seconds.'
      : err?.message || 'Network error transmitting SMS.';
    const errMessage = redactSecretInString(
      redactSecretInString(rawErrMessage, plainApiKey),
      plainApiSecret
    );

    return {
      success: false,
      status: 'failed',
      phone: destinationNumber,
      provider,
      error: errMessage,
      durationMs: Date.now() - startTime,
      requestPreview,
    };
  }
}
