/**
 * Client-Side Device Hardware Fingerprinting Utility for UniqDrop Fraud Guard
 * Generates a deterministic, privacy-conscious device fingerprint from hardware & canvas signals.
 */

const SESSION_HINT_KEY = 'uniqdrop_device_fp_hint';
let inMemoryFingerprint: string | null = null;

/**
 * Simple, fast 64-bit hash function for fingerprint entropy strings
 */
function fastHash(str: string): string {
  let h1 = 0xdeadbeef ^ 0;
  let h2 = 0x41c64e6d ^ 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

/**
 * Extracts a lightweight, reproducible canvas fingerprint
 */
function getCanvasFingerprint(): string {
  if (typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 50;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.textBaseline = 'top';
    ctx.font = "14px 'Arial', sans-serif";
    ctx.fillStyle = '#f60';
    ctx.fillRect(125, 1, 62, 20);

    ctx.fillStyle = '#069';
    ctx.fillText('UniqDrop,🛡️', 2, 15);
    ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.fillText('UniqDrop,🛡️', 4, 17);

    return canvas.toDataURL();
  } catch {
    return '';
  }
}

/**
 * Computes a deterministic device fingerprint from hardware/canvas signals
 * on every page session so tampering with localStorage cannot spoof a new ID.
 */
export function getOrCreateDeviceFingerprint(): string {
  if (typeof window === 'undefined') {
    return 'server-rendered-client';
  }

  if (inMemoryFingerprint) {
    return inMemoryFingerprint;
  }

  try {
    const screenInfo = `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 0}x${window.devicePixelRatio || 1}`;
    const tz = Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || String(new Date().getTimezoneOffset());
    const lang = navigator.language || (navigator.languages && navigator.languages[0]) || '';
    const platform = (navigator as any).userAgentData?.platform || navigator.platform || '';
    const cores = String(navigator.hardwareConcurrency || 2);
    const canvasHash = fastHash(getCanvasFingerprint());

    const entropy = [
      screenInfo,
      tz,
      lang,
      platform,
      cores,
      canvasHash,
      navigator.userAgent || '',
    ].join('|||');

    const generated = `fp_${fastHash(entropy)}`;
    inMemoryFingerprint = generated;

    try {
      sessionStorage.setItem(SESSION_HINT_KEY, generated);
    } catch {}

    return generated;
  } catch {
    try {
      const existingHint = sessionStorage.getItem(SESSION_HINT_KEY);
      if (existingHint && /^fp_[A-Za-z0-9_.-]{8,64}$/.test(existingHint)) {
        inMemoryFingerprint = existingHint;
        return existingHint;
      }
    } catch {}
    const fallback = `fp_fb_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;
    inMemoryFingerprint = fallback;
    try {
      sessionStorage.setItem(SESSION_HINT_KEY, fallback);
    } catch {}
    return fallback;
  }
}
