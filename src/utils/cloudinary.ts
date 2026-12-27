import { v2 as cloudinary } from 'cloudinary';

let isConfigured = false;

// Initialize and configure Cloudinary lazily to prevent server crashes if environment variables are missing
function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    console.log('⚠️ Cloudinary keys are missing in environment. Base64 media will be stored in database as fallback.');
    isConfigured = false;
    return false;
  }

  try {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    isConfigured = true;
    return true;
  } catch (error) {
    console.error('❌ Failed to configure Cloudinary:', error);
    isConfigured = false;
    return false;
  }
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

function hasValidImageMagicBytes(mime: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/gif') {
    return (
      buf[0] === 0x47 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x38
    );
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'image/x-icon' || mime === 'image/vnd.microsoft.icon') {
    // Standard ICO/CUR header or embedded PNG inside ICO
    const isIco = buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    return isIco || isPng;
  }
  return false;
}

function hasValidVideoMagicBytes(mime: string, buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (mime === 'video/webm') {
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  }
  if (mime === 'video/ogg') {
    return buf.toString('ascii', 0, 4) === 'OggS';
  }
  if (mime === 'video/mp4' || mime === 'video/quicktime') {
    const atom = buf.toString('ascii', 4, 8);
    return atom === 'ftyp' || atom === 'moov' || atom === 'mdat' || atom === 'wide' || atom === 'free';
  }
  return false;
}

export interface MediaValidationResult {
  valid: boolean;
  mime?: string;
  sizeBytes?: number;
  error?: string;
  statusCode?: number;
}

export function validateMediaDataUrl(
  dataUrl: string,
  kind: 'image' | 'video',
  maxBytes: number
): MediaValidationResult {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    return { valid: false, statusCode: 400, error: 'Invalid media payload: expected a base64 Data URL.' };
  }
  const match = dataUrl.match(/^data:([a-zA-Z0-9.+/-]*);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    return { valid: false, statusCode: 400, error: 'Malformed base64 Data URL.' };
  }
  let mime = match[1].toLowerCase().trim();
  const base64Body = match[2].replace(/\s+/g, '');

  // Handle browsers that report empty or application/octet-stream MIME for valid .ico files
  if (kind === 'image' && (mime === '' || mime === 'application/octet-stream')) {
    try {
      const headBytes = Buffer.from(base64Body.slice(0, 16), 'base64');
      if (headBytes.length >= 4 && headBytes[0] === 0x00 && headBytes[1] === 0x00 && headBytes[2] === 0x01 && headBytes[3] === 0x00) {
        mime = 'image/x-icon';
      }
    } catch { }
  }

  if (kind === 'image') {
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return {
        valid: false,
        statusCode: 400,
        error: `Unsupported image type "${mime}". Allowed: PNG, JPG, WEBP, GIF, ICO (SVG/HTML blocked for security).`,
      };
    }
  } else {
    if (!ALLOWED_VIDEO_MIMES.has(mime)) {
      return {
        valid: false,
        statusCode: 400,
        error: `Unsupported video type "${mime}". Allowed: MP4, WEBM, MOV.`,
      };
    }
  }

  const padding = base64Body.endsWith('==') ? 2 : base64Body.endsWith('=') ? 1 : 0;
  const approxBytes = Math.floor((base64Body.length * 3) / 4) - padding;
  if (approxBytes <= 0) {
    return { valid: false, statusCode: 400, error: 'Uploaded file is empty.' };
  }
  if (approxBytes > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(maxBytes < 1024 * 1024 ? 1 : 0);
    return {
      valid: false,
      statusCode: 413,
      error: `File size exceeds maximum limit of ${maxMb}MB.`,
    };
  }

  if (kind === 'image') {
    const headSample = Buffer.from(base64Body.slice(0, 64), 'base64');
    if (!hasValidImageMagicBytes(mime, headSample)) {
      return {
        valid: false,
        statusCode: 400,
        error: 'File content does not match the declared image format.',
      };
    }
  } else {
    const headSample = Buffer.from(base64Body.slice(0, 64), 'base64');
    if (!hasValidVideoMagicBytes(mime, headSample)) {
      return {
        valid: false,
        statusCode: 400,
        error: 'File content does not match the declared video format.',
      };
    }
  }

  return { valid: true, mime, sizeBytes: approxBytes };
}

export function isCloudinaryConfigured(): boolean {
  return isConfigured || configureCloudinary();
}

/**
 * Uploads a validated base64 string (Data URL) to Cloudinary.
 * Handles both images and videos with explicit resource_type (never 'auto').
 * When strict=true, throws on missing config or upload failure instead of returning raw base64.
 */
export async function uploadBase64(
  base64Str: string,
  folder: string = 'uniqdrop',
  options?: { strict?: boolean; resourceType?: 'image' | 'video' }
): Promise<string> {
  const strict = options?.strict === true;

  // Check/initialize configuration
  if (!isConfigured && !configureCloudinary()) {
    if (strict) {
      throw new Error('Media CDN (Cloudinary) is not configured on the server.');
    }
    return base64Str;
  }

  // Check if it is a valid base64 data URL
  if (!base64Str.startsWith('data:')) {
    return base64Str;
  }

  try {
    const isVideo = options?.resourceType === 'video' || base64Str.startsWith('data:video/');
    const resourceType: 'image' | 'video' = isVideo ? 'video' : 'image';

    const result = await cloudinary.uploader.upload(base64Str, {
      folder: folder,
      resource_type: resourceType,
      timeout: isVideo ? 180000 : 60000,
    });

    return result.secure_url;
  } catch (error: any) {
    console.error('[cloudinary] Upload failed:', error?.message || error);
    if (strict) {
      throw new Error(error?.message || 'Cloudinary upload failed');
    }
    return base64Str;
  }
}
