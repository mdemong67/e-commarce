export interface BrandValidationError {
  field: string;
  message: string;
}

export interface BrandValidationResult {
  valid: boolean;
  errors: BrandValidationError[];
  sanitized: Record<string, any>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_CHARS_REGEX = /^[+\d][\d\s\-()]{5,24}$/;

/**
 * Validates that a brand asset URL (logo, footer logo, favicon) is either:
 * - empty string (to clear the asset)
 * - a safe root-relative path (e.g. "/logo.png", never "//evil.com")
 * - an explicit http:// or https:// URL
 * Rejects javascript:, vbscript:, data: (base64/SVG), and control characters.
 */
export function isSafeBrandAssetUrl(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 2048) return false;
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return false;

  if (trimmed.startsWith('/')) {
    // Disallow protocol-relative URLs like //evil.com
    return !trimmed.startsWith('//');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidPhoneNumber(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!PHONE_CHARS_REGEX.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Validates any Brand & Identity fields present in a settings payload.
 * Returns normalized/trimmed values in `sanitized` and field-level `errors`.
 */
export function validateBrandIdentityFields(input: Record<string, any>): BrandValidationResult {
  const errors: BrandValidationError[] = [];
  const sanitized: Record<string, any> = {};

  if ('storeName' in input) {
    if (typeof input.storeName !== 'string') {
      errors.push({ field: 'storeName', message: 'Site Name must be a valid text string.' });
    } else {
      const val = input.storeName.trim();
      if (!val) {
        errors.push({ field: 'storeName', message: 'Site Name is required and cannot be empty.' });
      } else if (val.length > 100) {
        errors.push({ field: 'storeName', message: 'Site Name must be 100 characters or fewer.' });
      } else {
        sanitized.storeName = val;
      }
    }
  }

  if ('tagline' in input) {
    if (typeof input.tagline !== 'string') {
      errors.push({ field: 'tagline', message: 'Tagline must be a valid text string.' });
    } else {
      const val = input.tagline.trim();
      if (val.length > 160) {
        errors.push({ field: 'tagline', message: 'Tagline must be 160 characters or fewer.' });
      } else {
        sanitized.tagline = val;
      }
    }
  }

  if ('footerDescription' in input) {
    if (typeof input.footerDescription !== 'string') {
      errors.push({ field: 'footerDescription', message: 'Footer Description must be a valid text string.' });
    } else {
      const val = input.footerDescription.trim();
      if (val.length > 1000) {
        errors.push({ field: 'footerDescription', message: 'Footer Description must be 1000 characters or fewer.' });
      } else {
        sanitized.footerDescription = val;
      }
    }
  }

  const assetFields: Array<{ key: 'logoUrl' | 'footerLogoUrl' | 'faviconUrl'; label: string }> = [
    { key: 'logoUrl', label: 'Header Logo URL' },
    { key: 'footerLogoUrl', label: 'Footer Logo URL' },
    { key: 'faviconUrl', label: 'Favicon URL' },
  ];

  for (const { key, label } of assetFields) {
    if (key in input) {
      const raw = input[key];
      if (raw !== '' && raw !== null && raw !== undefined && typeof raw !== 'string') {
        errors.push({ field: key, message: `${label} must be a valid URL string.` });
        continue;
      }
      const val = typeof raw === 'string' ? raw.trim() : '';
      if (!isSafeBrandAssetUrl(val)) {
        errors.push({
          field: key,
          message: `${label} must be a valid http(s):// URL or root-relative path (data: and javascript: URLs are not allowed).`,
        });
      } else {
        sanitized[key] = val;
      }
    }
  }

  if ('email' in input) {
    if (typeof input.email !== 'string') {
      errors.push({ field: 'email', message: 'Official Email Address must be text.' });
    } else {
      const val = input.email.trim();
      if (val.length > 150) {
        errors.push({ field: 'email', message: 'Official Email Address must be 150 characters or fewer.' });
      } else if (val && !EMAIL_REGEX.test(val)) {
        errors.push({ field: 'email', message: 'Please enter a valid Official Email Address.' });
      } else {
        sanitized.email = val;
      }
    }
  }

  if ('phone' in input) {
    if (typeof input.phone !== 'string') {
      errors.push({ field: 'phone', message: 'Hotline Number must be text.' });
    } else {
      const val = input.phone.trim();
      if (val && !isValidPhoneNumber(val)) {
        errors.push({ field: 'phone', message: 'Please enter a valid Hotline Number (7-15 digits).' });
      } else {
        sanitized.phone = val;
      }
    }
  }

  if ('whatsapp' in input) {
    if (typeof input.whatsapp !== 'string') {
      errors.push({ field: 'whatsapp', message: 'WhatsApp Number must be text.' });
    } else {
      const val = input.whatsapp.trim();
      if (val && !isValidPhoneNumber(val)) {
        errors.push({ field: 'whatsapp', message: 'Please enter a valid WhatsApp Number (7-15 digits).' });
      } else {
        sanitized.whatsapp = val;
      }
    }
  }

  if ('address' in input) {
    if (typeof input.address !== 'string') {
      errors.push({ field: 'address', message: 'Physical Store / Office Address must be text.' });
    } else {
      const val = input.address.trim();
      if (val.length > 300) {
        errors.push({ field: 'address', message: 'Address must be 300 characters or fewer.' });
      } else {
        sanitized.address = val;
      }
    }
  }

  if ('showPaymentMethods' in input) {
    if (typeof input.showPaymentMethods !== 'boolean') {
      errors.push({ field: 'showPaymentMethods', message: 'Show Payment Methods must be a boolean.' });
    } else {
      sanitized.showPaymentMethods = input.showPaymentMethods;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}
