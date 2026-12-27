import {
  GuardSettings,
  BlockedIp,
  BlockedDevice,
  BlockedPhone,
  FraudLog,
  FraudGuardType,
  FraudEvaluationResult,
  Order,
  DEFAULT_GUARD_SETTINGS,
} from '../types';

// ============================================================================
// CONSTANTS & SAFE DEFAULTS
// ============================================================================
export { DEFAULT_GUARD_SETTINGS };

// Generic error message shown to customers (Never leak security rules)
export const GENERIC_BLOCKED_MESSAGE =
  'We could not place this order. Please contact support.';

// Valid Bangladeshi telecom operator 3-digit prefixes
export const VALID_BD_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'] as const;

// ============================================================================
// 1. DATA NORMALIZATION & SECURITY HASHING
// ============================================================================

/**
 * Normalizes any Bangladeshi phone number to the standard 11-digit format: "01XXXXXXXXX"
 * Handles:
 *   - "01712345678" -> "01712345678"
 *   - "+8801712345678" -> "01712345678"
 *   - "8801712345678" -> "01712345678"
 *   - "008801712345678" -> "01712345678"
 *   - "1712345678" -> "01712345678"
 *   - Strips all non-digit characters (spaces, dashes, parens)
 */
export function normalizeBdPhone(phoneInput?: string | null): string {
  if (!phoneInput || typeof phoneInput !== 'string') return '';
  // Convert Bengali numerals ০-৯ to 0-9
  const bengaliNumerals: { [key: string]: string } = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  };
  const converted = phoneInput.replace(/[০-৯]/g, (d) => bengaliNumerals[d] || d);
  let digits = converted.trim().replace(/\D/g, '');

  if (digits.startsWith('008801') && digits.length === 15) {
    digits = digits.slice(4); // 0088 -> 01...
  } else if (digits.startsWith('8801') && digits.length === 13) {
    digits = digits.slice(2); // 88 -> 01...
  } else if (digits.startsWith('88001') && digits.length === 14) {
    digits = digits.slice(3); // 88001... -> 01...
  } else if (digits.length === 10 && digits.startsWith('1')) {
    digits = '0' + digits; // 17... -> 017...
  }

  return digits;
}

/**
 * Masks a phone number for audit logging and privacy: e.g. "01712345678" -> "017****5678"
 */
export function maskPhone(phone?: string | null): string {
  if (!phone) return '01*********';
  const clean = normalizeBdPhone(phone);
  if (clean.length === 11) {
    return `${clean.slice(0, 3)}****${clean.slice(7)}`;
  }
  if (clean.length > 4) {
    return `${clean.slice(0, 2)}****${clean.slice(-2)}`;
  }
  return '****';
}

/**
 * Synchronous FIPS 180-4 SHA-256 implementation (works identically in Node.js and Browser bundles).
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8Encode(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return new Uint8Array(bytes);
}

/**
 * Creates a true 64-char hex SHA-256 hash for IP, device fingerprint, or phone number
 */
export function sha256Hash(value?: string | null): string {
  if (!value) return '';
  const bytes = utf8Encode(value.trim());
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Returns true for loopback, link-local, RFC1918 private, CGNAT (100.64.0.0/10),
 * and IPv6 ULA/link-local addresses used by internal cloud load balancers (e.g., Render 10.x.x.x).
 */
export function isPrivateOrInternalIp(ip?: string | null): boolean {
  if (!ip || typeof ip !== 'string') return true;
  const cleaned = cleanIpString(ip).toLowerCase();
  if (!cleaned) return true;
  if (
    cleaned === '127.0.0.1' ||
    cleaned === '0.0.0.0' ||
    cleaned === '::1' ||
    cleaned === '::' ||
    cleaned === 'localhost' ||
    cleaned === 'unknown' ||
    cleaned.startsWith('127.') ||
    cleaned.startsWith('10.') ||
    cleaned.startsWith('192.168.') ||
    cleaned.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(cleaned) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(cleaned) ||
    cleaned.startsWith('fe80:') ||
    cleaned.startsWith('fc') ||
    cleaned.startsWith('fd')
  ) {
    return true;
  }
  return false;
}

/**
 * Safely extracts the real public client IP address from an Express request behind
 * multi-hop cloud proxies (Render 10.x.x.x load balancers + optional Cloudflare edge).
 *
 * Anti-spoofing guarantees:
 * - Never trusts client-mutable body fields (e.g. req.body.clientIp) or custom headers (x-client-ip).
 * - If direct socket peer is a public IP (or missing/unparseable), ignores X-Forwarded-For & CF headers (fail-closed).
 * - Walks X-Forwarded-For RIGHT-TO-LEFT stripping only private/internal proxy hops, returning the
 *   rightmost public IP so attacker-injected leftmost X-Forwarded-For entries are always ignored.
 * - Only when TRUST_CLOUDFLARE=true behind a verified private socket peer, prefers Cloudflare's
 *   cf-connecting-ip when it is a valid public IP (never trust spoofable cf-ray headers on origin).
 */
export function resolveClientIp(req: any): string {
  if (!req) return '127.0.0.1';

  const rawSocketIp = req.socket?.remoteAddress || req.connection?.remoteAddress || '';
  const cleanedSocketIp = cleanIpString(String(rawSocketIp));
  const socketIsValid = isValidIpFormat(cleanedSocketIp);
  const behindInternalProxy = socketIsValid && isPrivateOrInternalIp(cleanedSocketIp);

  // Fail-closed: if socket peer is missing/invalid or is directly a public IP (not behind an internal proxy),
  // never trust client-supplied proxy headers (X-Forwarded-For / CF-Connecting-IP).
  if (!behindInternalProxy) {
    if (socketIsValid) return cleanedSocketIp;
    if (typeof req.ip === 'string' && req.ip.trim()) {
      const expressIp = cleanIpString(req.ip);
      if (isValidIpFormat(expressIp)) return expressIp;
    }
    return '127.0.0.1';
  }

  // 1. Trusted Cloudflare edge header ONLY when explicitly enabled via TRUST_CLOUDFLARE=true (AUD-10)
  const trustCloudflare =
    typeof process !== 'undefined' && process.env?.TRUST_CLOUDFLARE === 'true';

  if (trustCloudflare) {
    const rawCf = req.headers?.['cf-connecting-ip'] || req.headers?.['true-client-ip'];
    if (typeof rawCf === 'string' && rawCf.trim()) {
      const cfIp = cleanIpString(rawCf);
      if (isValidIpFormat(cfIp) && !isPrivateOrInternalIp(cfIp)) {
        return cfIp;
      }
    }
  }

  // 2. Right-to-left X-Forwarded-For walk: peel all internal cloud proxy hops (e.g. Render 10.x.x.x)
  //    and return the rightmost public IP (immune to client-prepended spoofed leftmost entries).
  const rawXff = req.headers?.['x-forwarded-for'];
  const xffStr = Array.isArray(rawXff) ? rawXff.join(',') : typeof rawXff === 'string' ? rawXff : '';
  if (xffStr.trim()) {
    const hops = xffStr
      .split(',')
      .map((h) => cleanIpString(h))
      .filter((h) => isValidIpFormat(h));
    for (let i = hops.length - 1; i >= 0; i--) {
      if (!isPrivateOrInternalIp(hops[i])) {
        return hops[i];
      }
    }
  }

  // 3. Express req.ip (configured with `app.set('trust proxy', 'loopback, linklocal, uniquelocal')`)
  if (typeof req.ip === 'string' && req.ip.trim()) {
    const expressIp = cleanIpString(req.ip);
    if (isValidIpFormat(expressIp)) return expressIp;
  }

  return socketIsValid ? cleanedSocketIp : '127.0.0.1';
}

export function isValidIpAddress(ip: string): boolean {
  return isValidIpFormat(cleanIpString(ip));
}

export function isBlockablePublicIp(ip?: string | null): boolean {
  if (!ip || typeof ip !== 'string') return false;
  const cleaned = cleanIpString(ip);
  if (!isValidIpFormat(cleaned)) return false;
  return !isPrivateOrInternalIp(cleaned);
}

function isValidIpFormat(ip: string): boolean {
  if (!ip || ip.length > 45) return false;
  // IPv4
  if (/^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(ip)) {
    return true;
  }
  // IPv6 (must have at least 2 colons, valid hex groups, at most one :: compression, not just colons)
  if (ip.includes(':')) {
    if (!/^[0-9a-fA-F:]+$/.test(ip)) return false;
    if (ip === '::') return true;
    const doubleColons = ip.match(/::/g);
    if (doubleColons && doubleColons.length > 1) return false;
    if (/:::/.test(ip)) return false;
    const parts = ip.split(':').filter((p) => p.length > 0);
    if (parts.length === 0 || parts.length > 8) return false;
    if (!doubleColons && ip.split(':').length !== 8) return false;
    return parts.every((part) => /^[0-9a-fA-F]{1,4}$/.test(part));
  }
  return false;
}

function cleanIpString(ip: string): string {
  let cleaned = (ip || '').trim();
  if (cleaned.startsWith('::ffff:')) {
    cleaned = cleaned.slice(7);
  }
  if (cleaned === '::1') {
    cleaned = '127.0.0.1';
  }
  return cleaned || '127.0.0.1';
}

// ============================================================================
// 2. FAKE BD MOBILE NUMBER DETECTION
// ============================================================================

export interface FakeNumberCheckResult {
  isFake: boolean;
  reason?: string;
  prefix?: string;
}

/**
 * Checks for fake, dummy, or fraudulent Bangladeshi phone numbers:
 * 1. Wrong length (not 11 digits)
 * 2. Invalid prefixes (outside 013 - 019, such as 010, 011, 012, or foreign)
 * 3. Repeated-digit dummy patterns (e.g. 01777777777, 01888888888, 01711111111)
 * 4. 6 or more consecutive identical digits
 * 5. Dummy sequences (e.g. 01712345678, 01787654321)
 */
export function detectFakeBdNumber(phoneInput?: string | null): FakeNumberCheckResult {
  if (!phoneInput) {
    return { isFake: true, reason: 'Phone number is missing or empty' };
  }

  const normalized = normalizeBdPhone(phoneInput);

  // 1. Length Check
  if (normalized.length !== 11) {
    return {
      isFake: true,
      reason: `Invalid length (${normalized.length} digits). Bangladeshi mobile numbers must be exactly 11 digits.`,
    };
  }

  // 2. Prefix Check (Must be 013 - 019)
  const prefix = normalized.substring(0, 3);
  if (!VALID_BD_PREFIXES.includes(prefix as any)) {
    if (prefix === '011') {
      return { isFake: true, prefix, reason: 'Prefix 011 is defunct/discontinued (Citycell).' };
    }
    if (prefix === '010' || prefix === '012') {
      return { isFake: true, prefix, reason: `Prefix ${prefix} is unassigned in Bangladesh.` };
    }
    return {
      isFake: true,
      prefix,
      reason: `Invalid prefix "${prefix}". Allowed BD mobile prefixes are 013, 014, 015, 016, 017, 018, 019.`,
    };
  }

  const subscriberPart = normalized.substring(3); // 8 digits after 01X

  // 3. Repeated-digit pattern: e.g. 01777777777, 01888888888, 01700000000, 01711111111
  // All 8 subscriber digits identical
  if (/^(\d)\1{7}$/.test(subscriberPart)) {
    return {
      isFake: true,
      prefix,
      reason: `Repeated-digit dummy pattern detected (${normalized}).`,
    };
  }

  // 4. Six or more identical consecutive digits anywhere in number
  if (/(\d)\1{5,}/.test(normalized)) {
    return {
      isFake: true,
      prefix,
      reason: `Excessive consecutive identical digits in phone number (${normalized}).`,
    };
  }

  // 5. Common test/dummy ascending or descending sequential patterns
  const dummySequences = [
    '12345678',
    '87654321',
    '01234567',
    '76543210',
    '11223344',
    '12121212',
    '00000000',
  ];
  if (dummySequences.includes(subscriberPart)) {
    return {
      isFake: true,
      prefix,
      reason: `Known test/dummy sequence pattern detected (${normalized}).`,
    };
  }

  return { isFake: false, prefix };
}

// ============================================================================
// 3. CORE FRAUD GUARD EVALUATION ENGINE
// ============================================================================

export interface OrderFraudContext {
  orderId?: string;
  customerName?: string;
  customerPhone?: string;
  paymentMethod?: string;
  clientIp?: string;
  deviceFingerprint?: string;
  items?: Array<{ productId?: string; [key: string]: any }>;
  totalAmount?: number;
}

export interface EvaluateFraudGuardParams {
  context: OrderFraudContext;
  guardSettings?: GuardSettings | null;
  blockedIps?: BlockedIp[];
  blockedDevices?: BlockedDevice[];
  blockedPhones?: BlockedPhone[];
  existingOrders?: Order[];
  onLogFraud?: (log: Omit<FraudLog, 'id' | 'createdAt'>) => Promise<void> | void;
}

/**
 * Server-side Fraud Guard Evaluator
 * Runs all enabled security checks sequentially.
 * Wraps everything in a strict fail-safe:
 * - If evaluation succeeds and triggers a block -> returns isBlocked=true with generic error message.
 * - If an unexpected server error occurs -> returns isBlocked=false, needsReview=true (Fail-safe).
 */
export async function evaluateFraudGuard({
  context = {},
  guardSettings,
  blockedIps = [],
  blockedDevices = [],
  blockedPhones = [],
  existingOrders = [],
  onLogFraud,
}: EvaluateFraudGuardParams): Promise<FraudEvaluationResult> {
  try {
    const settings: GuardSettings = {
      ...DEFAULT_GUARD_SETTINGS,
      ...(guardSettings || {}),
    };

    const riskFlags: string[] = [];

    // If master guard is turned off, immediately allow through
    if (settings.isEnabled === false) {
      return {
        isBlocked: false,
        needsReview: false,
        riskFlags: [],
      };
    }

    const rawPhone = context?.customerPhone || '';
    const normalizedPhone = normalizeBdPhone(rawPhone);
    const clientIp = (context?.clientIp || '127.0.0.1').trim();
    const deviceFp = (context?.deviceFingerprint || '').trim();
    const deviceHash = sha256Hash(deviceFp);
    const ipHash = sha256Hash(clientIp);
    const phoneHash = sha256Hash(normalizedPhone);
    const maskedPhoneStr = maskPhone(normalizedPhone);

    // ------------------------------------------------------------------------
    // CHECK 1: IP Address Block
    // ------------------------------------------------------------------------
    if (settings.ipBlockEnabled) {
      const isIpBlocked = blockedIps.some((entry) => {
        const entryIp = (entry.ipAddress || '').trim().replace(/^::ffff:/i, '').toLowerCase();
        const currentIp = clientIp.trim().replace(/^::ffff:/i, '').toLowerCase();
        if (!entryIp) return false;
        if (entryIp === currentIp) return true;
        if (
          (entryIp === '127.0.0.1' || entryIp === 'localhost') &&
          (currentIp === '127.0.0.1' || currentIp === '::1' || currentIp === 'localhost')
        ) {
          return true;
        }
        return false;
      });

      if (isIpBlocked) {
        const reason = `Client IP "${clientIp}" is in the fraud blocklist.`;
        if (onLogFraud) {
          await onLogFraud({
            guardType: 'ip_block',
            action: 'blocked',
            maskedPhone: maskedPhoneStr,
            phoneHash,
            ipHash,
            deviceHash,
            reason,
            orderId: context.orderId,
            metadata: { clientIp, totalAmount: context.totalAmount },
          });
        }
        return {
          isBlocked: true,
          needsReview: false,
          guardType: 'ip_block',
          reason,
          publicMessage: GENERIC_BLOCKED_MESSAGE,
          riskFlags: ['🚨 Blocked: Client IP is blocklisted'],
        };
      }
    }

    // ------------------------------------------------------------------------
    // CHECK 2: BD Phone Blacklist
    // ------------------------------------------------------------------------
    if (settings.phoneBlacklistEnabled && normalizedPhone) {
      const isPhoneBlocked = blockedPhones.some((entry) => {
        const entryPhone = normalizeBdPhone(entry.phone);
        const rawDigits = (entry.phone || '').trim().replace(/\D/g, '');
        return (
          (entryPhone && entryPhone === normalizedPhone) ||
          (rawDigits && rawDigits === normalizedPhone.replace(/\D/g, ''))
        );
      });

      if (isPhoneBlocked) {
        const reason = `Phone number "${maskedPhoneStr}" is permanently blacklisted.`;
        if (onLogFraud) {
          await onLogFraud({
            guardType: 'phone_blacklist',
            action: 'blocked',
            maskedPhone: maskedPhoneStr,
            phoneHash,
            ipHash,
            deviceHash,
            reason,
            orderId: context.orderId,
            metadata: { clientIp, totalAmount: context.totalAmount },
          });
        }
        return {
          isBlocked: true,
          needsReview: false,
          guardType: 'phone_blacklist',
          reason,
          publicMessage: GENERIC_BLOCKED_MESSAGE,
          riskFlags: ['🚨 Blocked: Customer phone is blacklisted'],
        };
      }
    }

    // ------------------------------------------------------------------------
    // CHECK 3: Fake BD Number Detection (Smart Prefix, Length & Repeated Digits)
    // ------------------------------------------------------------------------
    if (settings.fakeNumberDetectionEnabled) {
      const fakeCheck = detectFakeBdNumber(rawPhone);
      if (fakeCheck.isFake) {
        const reason = `Fake BD Number detected: ${fakeCheck.reason || 'Invalid format'}`;
        if (onLogFraud) {
          await onLogFraud({
            guardType: 'fake_number',
            action: 'blocked',
            maskedPhone: maskedPhoneStr,
            phoneHash,
            ipHash,
            deviceHash,
            reason,
            orderId: context.orderId,
            metadata: { rawPhone, clientIp, fakeReason: fakeCheck.reason },
          });
        }
        return {
          isBlocked: true,
          needsReview: false,
          guardType: 'fake_number',
          reason,
          publicMessage: GENERIC_BLOCKED_MESSAGE,
          riskFlags: [`🚨 Blocked: Fake Bangladeshi phone number (${fakeCheck.reason})`],
        };
      }
    }

    // ------------------------------------------------------------------------
    // CHECK 4: Device Fingerprint Block
    // ------------------------------------------------------------------------
    if (settings.deviceFingerprintBlockEnabled && deviceFp) {
      const isDeviceBlocked = blockedDevices.some((entry) => {
        const entryFp = (entry.fingerprintHash || '').trim();
        return entryFp && (entryFp === deviceFp || entryFp === deviceHash);
      });

      if (isDeviceBlocked) {
        const reason = `Device hardware fingerprint is in the fraud blocklist.`;
        if (onLogFraud) {
          await onLogFraud({
            guardType: 'device_block',
            action: 'blocked',
            maskedPhone: maskedPhoneStr,
            phoneHash,
            ipHash,
            deviceHash,
            reason,
            orderId: context.orderId,
            metadata: { clientIp, deviceHash },
          });
        }
        return {
          isBlocked: true,
          needsReview: false,
          guardType: 'device_block',
          reason,
          publicMessage: GENERIC_BLOCKED_MESSAGE,
          riskFlags: ['🚨 Blocked: Device fingerprint is blocklisted'],
        };
      }
    }

    // ------------------------------------------------------------------------
    // CHECK 5: Velocity Limit (Max N orders per IP / Device / Phone in M minutes)
    // ------------------------------------------------------------------------
    if (settings.velocityLimitEnabled) {
      const windowMs = (settings.velocityWindowMinutes || 15) * 60 * 1000;
      const maxAllowed = settings.velocityMaxOrders || 3;
      const now = Date.now();

      const recentMatchingOrders = existingOrders.filter((o) => {
        if (o.isDeleted) return false;
        const orderTime = new Date(o.createdAt).getTime();
        if (now - orderTime > windowMs) return false;

        const orderPhone = normalizeBdPhone(o.customerPhone || o.shippingAddress?.phone);
        const orderIp = cleanIpString(o.ipAddress || '');
        const orderDevice = (o.deviceFingerprint || '').trim();

        const matchPhone = normalizedPhone && orderPhone && normalizedPhone === orderPhone;
        const matchIp = clientIp && clientIp !== '127.0.0.1' && orderIp && clientIp === orderIp;
        const matchDevice = deviceFp && orderDevice && (deviceFp === orderDevice || deviceHash === orderDevice);

        return matchPhone || matchIp || matchDevice;
      });

      if (recentMatchingOrders.length >= maxAllowed) {
        const reason = `Velocity limit exceeded: ${recentMatchingOrders.length} orders placed within the last ${settings.velocityWindowMinutes} minutes (Max allowed: ${maxAllowed}).`;
        if (onLogFraud) {
          await onLogFraud({
            guardType: 'velocity_limit',
            action: 'blocked',
            maskedPhone: maskedPhoneStr,
            phoneHash,
            ipHash,
            deviceHash,
            reason,
            orderId: context.orderId,
            metadata: {
              recentOrderCount: recentMatchingOrders.length,
              maxAllowed,
              windowMinutes: settings.velocityWindowMinutes,
            },
          });
        }
        return {
          isBlocked: true,
          needsReview: false,
          guardType: 'velocity_limit',
          reason,
          publicMessage: GENERIC_BLOCKED_MESSAGE,
          riskFlags: [
            `🚨 Blocked: Velocity limit exceeded (${recentMatchingOrders.length} orders in ${settings.velocityWindowMinutes}m)`,
          ],
        };
      }
    }

    // ------------------------------------------------------------------------
    // CHECK 6: Duplicate Order Detection (Same phone + same product within H hours)
    // ------------------------------------------------------------------------
    if (settings.duplicateOrderDetectionEnabled && normalizedPhone && Array.isArray(context.items)) {
      const windowMs = (settings.duplicateWindowHours || 24) * 60 * 60 * 1000;
      const now = Date.now();
      const currentProductIds = new Set(
        context.items.map((i) => i.productId || (i as any).id).filter(Boolean)
      );

      const duplicateOrder = existingOrders.find((o) => {
        if (o.isDeleted) return false;
        if (o.orderStatus === 'Cancelled') return false; // Ignore cancelled orders for duplicate block
        const orderTime = new Date(o.createdAt).getTime();
        if (now - orderTime > windowMs) return false;

        const orderPhone = normalizeBdPhone(o.customerPhone || o.shippingAddress?.phone);
        if (orderPhone !== normalizedPhone) return false;

        // Check if any product ID matches (supporting both productId and id)
        return Array.isArray(o.items) && o.items.some((item) => {
          const pId = item.productId || (item as any).id;
          return pId && currentProductIds.has(pId);
        });
      });

      if (duplicateOrder) {
        const reason = `Duplicate order detected: Same customer phone placed an order for the same item within ${settings.duplicateWindowHours} hours (Order #${duplicateOrder.id}).`;
        if (onLogFraud) {
          await onLogFraud({
            guardType: 'duplicate_order',
            action: 'blocked',
            maskedPhone: maskedPhoneStr,
            phoneHash,
            ipHash,
            deviceHash,
            reason,
            orderId: context.orderId,
            metadata: {
              duplicateWithOrderId: duplicateOrder.id,
              duplicateWindowHours: settings.duplicateWindowHours,
            },
          });
        }
        return {
          isBlocked: true,
          needsReview: false,
          guardType: 'duplicate_order',
          reason,
          publicMessage: GENERIC_BLOCKED_MESSAGE,
          riskFlags: [
            `🚨 Blocked: Duplicate order for same item within ${settings.duplicateWindowHours}h (Order #${duplicateOrder.id})`,
          ],
        };
      }
    }

    // ------------------------------------------------------------------------
    // CHECK 7: Customer History Check (Past Cancelled / Returned Orders)
    // ------------------------------------------------------------------------
    let historyReviewTriggered = false;
    let historyReason = '';
    let requireAdvanceTriggered = false;
    if (settings.customerHistoryCheckEnabled && normalizedPhone) {
      const threshold = Number(settings.customerHistoryThreshold) || 2;
      const action = settings.customerHistoryAction || 'needs_review';

      const pastCancelledOrReturned = existingOrders.filter((o) => {
        if (o.isDeleted) return false;
        const orderPhone = normalizeBdPhone(o.customerPhone || o.shippingAddress?.phone);
        if (orderPhone !== normalizedPhone) return false;
        const st = (o.orderStatus || '').trim().toLowerCase();
        return st === 'cancelled' || st === 'returned';
      });

      if (pastCancelledOrReturned.length >= threshold) {
        historyReviewTriggered = true;
        if (action === 'require_advance') requireAdvanceTriggered = true;
        historyReason = `Customer history threshold reached: ${pastCancelledOrReturned.length} past cancelled/returned orders on file (Threshold: ${threshold}). Action: ${action === 'block' ? 'Blocked' : action === 'require_advance' ? 'Require advance payment' : 'Needs Review'}.`;
        
        if (action === 'block') {
          if (onLogFraud) {
            await onLogFraud({
              guardType: 'customer_history',
              action: 'blocked',
              maskedPhone: maskedPhoneStr,
              phoneHash,
              ipHash,
              deviceHash,
              reason: historyReason,
              orderId: context.orderId,
              metadata: {
                pastCancelledCount: pastCancelledOrReturned.length,
                threshold,
                historyAction: action,
                totalAmount: context.totalAmount,
              },
            });
          }
          return {
            isBlocked: true,
            needsReview: false,
            guardType: 'customer_history',
            reason: historyReason,
            publicMessage: GENERIC_BLOCKED_MESSAGE,
            riskFlags: [
              `🚨 Blocked: Customer history threshold reached (${pastCancelledOrReturned.length} past cancelled/returned orders)`,
            ],
          };
        }

        riskFlags.push(
          `⚠️ Customer History: ${pastCancelledOrReturned.length} past cancelled/returned orders (${action === 'require_advance' ? 'Requires Advance Payment' : 'Needs Review'})`
        );

        if (onLogFraud) {
          await onLogFraud({
            guardType: 'customer_history',
            action: 'needs_review',
            maskedPhone: maskedPhoneStr,
            phoneHash,
            ipHash,
            deviceHash,
            reason: historyReason,
            orderId: context.orderId,
            metadata: {
              pastCancelledCount: pastCancelledOrReturned.length,
              threshold,
              historyAction: action,
              totalAmount: context.totalAmount,
            },
          });
        }
      }
    }

    // ------------------------------------------------------------------------
    // CHECK 8: COD Limit for New Customers (0 delivered orders on file)
    // ------------------------------------------------------------------------
    let codLimitTriggered = false;
    let codLimitReason = '';
    if (settings.codLimitForNewCustomersEnabled && normalizedPhone) {
      const rawMethod = (context.paymentMethod || 'Cash on Delivery').trim().toLowerCase();
      const isCod = !rawMethod || rawMethod.includes('cash') || rawMethod === 'cod';

      if (isCod) {
        const isReturningCustomer = existingOrders.some((o) => {
          if (o.isDeleted) return false;
          const orderPhone = normalizeBdPhone(o.customerPhone || o.shippingAddress?.phone);
          if (orderPhone !== normalizedPhone) return false;
          return (o.orderStatus || '').trim().toLowerCase() === 'delivered';
        });

        const maxCodAmount = Number(settings.maxCodAmountForNewCustomers) || 2000;
        const orderTotal = Number(context.totalAmount) || 0;
        const action = settings.codLimitAction || 'needs_review';

        if (!isReturningCustomer && orderTotal > maxCodAmount) {
          codLimitTriggered = true;
          if (action === 'require_advance') requireAdvanceTriggered = true;
          codLimitReason = `COD limit exceeded for new customer: Order total ৳${orderTotal.toLocaleString()} exceeds maximum COD threshold of ৳${maxCodAmount.toLocaleString()} (New customer with 0 delivered orders). Action: ${action === 'block' ? 'Blocked' : action === 'require_advance' ? 'Require advance payment' : 'Needs Review'}.`;
          
          if (action === 'block') {
            if (onLogFraud) {
              await onLogFraud({
                guardType: 'cod_limit_new_customer',
                action: 'blocked',
                maskedPhone: maskedPhoneStr,
                phoneHash,
                ipHash,
                deviceHash,
                reason: codLimitReason,
                orderId: context.orderId,
                metadata: {
                  orderTotal,
                  maxCodAmount,
                  action: 'block',
                  isReturningCustomer: false,
                },
              });
            }
            return {
              isBlocked: true,
              needsReview: false,
              guardType: 'cod_limit_new_customer',
              reason: codLimitReason,
              publicMessage: `নতুন গ্রাহকদের জন্য সর্বোচ্চ ক্যাশ অন ডেলিভারি লিমিট ৳${maxCodAmount.toLocaleString()}। অনুগ্রহ করে অগ্রিম পেমেন্ট বা অনলাইন পেমেন্ট ব্যবহার করুন।`,
              riskFlags: [
                `🚨 Blocked: COD limit exceeded for new customer (৳${orderTotal.toLocaleString()} > ৳${maxCodAmount.toLocaleString()})`,
              ],
            };
          }

          riskFlags.push(
            `⚠️ COD Limit Exceeded: New customer COD ৳${orderTotal.toLocaleString()} > ৳${maxCodAmount.toLocaleString()} (${action === 'require_advance' ? 'Requires Advance Payment' : 'Needs Review'})`
          );

          if (onLogFraud) {
            await onLogFraud({
              guardType: 'cod_limit_new_customer',
              action: 'needs_review',
              maskedPhone: maskedPhoneStr,
              phoneHash,
              ipHash,
              deviceHash,
              reason: codLimitReason,
              orderId: context.orderId,
              metadata: {
                orderTotal,
                maxCodAmount,
                action,
                isReturningCustomer: false,
              },
            });
          }
        }
      }
    }

    // If either check 7 or check 8 triggered Needs Review / Require Advance, route order safely
    if (historyReviewTriggered || codLimitTriggered) {
      const primaryReason = [historyReason, codLimitReason].filter(Boolean).join(' | ');
      const primaryType: FraudGuardType = historyReviewTriggered
        ? 'customer_history'
        : 'cod_limit_new_customer';

      return {
        isBlocked: false,
        needsReview: true,
        requireAdvancePayment: requireAdvanceTriggered,
        guardType: primaryType,
        reason: primaryReason,
        riskFlags,
      };
    }

    // All active guards passed cleanly!
    return {
      isBlocked: false,
      needsReview: false,
      riskFlags,
    };
  } catch (error: any) {
    // ------------------------------------------------------------------------
    // FAIL-SAFE HANDLER:
    // "Fail-safe: if the guard throws an error, mark the order 'Needs Review';
    // do not silently pass or hard-block it."
    // ------------------------------------------------------------------------
    const errorMessage = error?.message || 'Unknown evaluation exception';
    console.error('[Fraud Guard Failsafe Triggered]:', error);

    if (onLogFraud) {
      try {
        await onLogFraud({
          guardType: 'system_failsafe',
          action: 'needs_review',
          maskedPhone: maskPhone(context?.customerPhone),
          phoneHash: sha256Hash(normalizeBdPhone(context?.customerPhone)),
          ipHash: sha256Hash(cleanIpString(context?.clientIp || '')),
          deviceHash: sha256Hash(context?.deviceFingerprint),
          reason: `Guard exception during checkout: ${errorMessage}. Marked for manual review.`,
          orderId: context?.orderId,
          metadata: { error: errorMessage },
        });
      } catch (logErr) {
        console.error('[Fraud Guard] Failed to write failsafe log:', logErr);
      }
    }

    return {
      isBlocked: false,
      needsReview: true,
      guardType: 'system_failsafe',
      reason: `System error during fraud verification: ${errorMessage}`,
      riskFlags: [
        '⚠️ Fraud Guard Failsafe: Evaluation encountered an error; order flagged for manual review.',
      ],
    };
  }
}
