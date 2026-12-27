import { getApiUrl, getAdminAuthHeaders } from './api';

/**
 * Reads a File directly as a Data URL, preserving 100% byte-for-byte original quality,
 * sharpness, color accuracy, and native resolution without any lossy canvas re-compression.
 */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * High-definition image compressor for exceptionally large files (> 10MB).
 * Uses high-quality bicubic smoothing to prevent aliasing, jagged edges, or macroblock pixelation.
 */
export async function compressImage(
  file: File,
  maxDimension = 2560,
  quality = 0.95
): Promise<string> {
  return new Promise((resolve, reject) => {
    // If SVG or GIF, return as data URL directly without canvas rasterization
    if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;

        // Only scale down if image exceeds maxDimension (e.g. 2560px UHD)
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }

        // Enable highest-quality bicubic image smoothing to prevent aliasing / pixelation
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const isPng = file.type === 'image/png';
        if (!isPng) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);

        // Preserve original format with visually lossless compression (JPEG 0.95 / PNG lossless)
        let dataUrl = '';
        try {
          if (isPng) {
            dataUrl = canvas.toDataURL('image/png');
          } else if (file.type === 'image/webp') {
            dataUrl = canvas.toDataURL('image/webp', quality);
          } else {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
        } catch {
          dataUrl = isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality);
        }

        resolve(dataUrl);
      };
      img.onerror = () => {
        resolve(event.target?.result as string);
      };
      img.src = event.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

interface MediaPostResult {
  url: string | null;
  error?: string;
  status?: number;
}

/**
 * Sends a media payload ({ image | video, folder }) to /api/upload with admin auth headers
 * and real XHR upload progress updates.
 */
async function postMediaWithProgress(
  payload: Record<string, any>,
  onProgress?: (percent: number, stage?: string) => void
): Promise<MediaPostResult> {
  return new Promise<MediaPostResult>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', getApiUrl('/api/upload'), true);
    const headers = getAdminAuthHeaders({ 'Content-Type': 'application/json' });
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(90, 22 + Math.round((evt.loaded / evt.total) * 68));
        onProgress?.(pct, pct >= 88 ? 'Processing on server...' : 'Uploading to Cloud CDN...');
      }
    };

    xhr.upload.onload = () => {
      onProgress?.(92, 'Processing on server...');
    };

    xhr.onload = () => {
      let parsed: any = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (parsed && parsed.url) {
          onProgress?.(100, 'Upload complete!');
          resolve({ url: parsed.url, status: xhr.status });
          return;
        }
        resolve({ url: null, status: xhr.status, error: 'Upload server did not return a media URL.' });
        return;
      }

      const serverMsg =
        parsed?.error ||
        parsed?.message ||
        `Media upload failed with HTTP ${xhr.status}`;
      console.warn(`Cloudinary upload endpoint returned HTTP ${xhr.status}: ${serverMsg}`);
      resolve({ url: null, status: xhr.status, error: serverMsg });
    };

    xhr.onerror = () => resolve({ url: null, error: 'Network error while uploading media to CDN.' });
    xhr.send(JSON.stringify(payload));
  });
}

/**
 * Uploads an image file to Cloudinary via server API /api/upload.
 * Preserves 100% original full-resolution sharpness for standard files (<= 10MB).
 * When strictCdn is true (automatically enabled for uniqdrop_logos & uniqdrop_favicons),
 * throws an Error on CDN failure instead of silently falling back to raw base64.
 */
export async function uploadImageToCdn(
  file: File,
  folder = 'uniqdrop',
  onProgress?: (percent: number, stage?: string) => void,
  options?: { strictCdn?: boolean }
): Promise<string> {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) {
    throw new Error('SVG files are blocked for security. Please upload PNG, JPG, WEBP, GIF, or ICO.');
  }
  const isLargeFile = file.size > 10 * 1024 * 1024; // > 10MB
  // AUD-26: Default to strict CDN uploads so raw multi-MB base64 strings never silently bloat DB rows
  const strictCdn = options?.strictCdn !== false;

  let payloadBase64: string;
  try {
    onProgress?.(8, isLargeFile ? 'Optimizing image...' : 'Preparing image...');
    if (!isLargeFile) {
      // 100% original byte-for-byte fidelity without canvas downscaling or compression
      payloadBase64 = await readFileAsDataUrl(file);
    } else {
      // Only for oversized camera/RAW files (> 10MB), use high-definition 2560px smoothing
      const isBanner = folder.includes('banner');
      const maxDim = isBanner ? 3200 : 2560;
      payloadBase64 = await compressImage(file, maxDim, 0.96);
    }

    onProgress?.(22, 'Uploading image...');
    const result = await postMediaWithProgress({ image: payloadBase64, folder }, onProgress);

    if (result.url) {
      if (strictCdn && result.url.startsWith('data:')) {
        throw new Error('CDN upload unavailable: refusing to store raw base64 image in settings.');
      }
      return result.url;
    }

    if (strictCdn) {
      throw new Error(result.error || 'Failed to upload image to Cloud CDN.');
    }

    onProgress?.(100, 'Upload complete!');
    return payloadBase64;
  } catch (err) {
    if (strictCdn) {
      throw err instanceof Error ? err : new Error('Failed to upload image to Cloud CDN.');
    }
    console.warn('Direct CDN upload failed, using high-definition fallback:', err);
    try {
      const fallbackData = await readFileAsDataUrl(file);
      onProgress?.(100, 'Upload complete!');
      return fallbackData;
    } catch {
      return '';
    }
  }
}

/**
 * Uploads a video file to Cloudinary via server API /api/upload with live progress.
 */
export async function uploadVideoToCdn(
  file: File,
  folder = 'uniqdrop_videos',
  onProgress?: (percent: number, stage?: string) => void
): Promise<string> {
  onProgress?.(10, `Reading video "${file.name}"...`);
  const payloadBase64 = await readFileAsDataUrl(file);
  onProgress?.(22, 'Uploading video to Cloud CDN...');
  const result = await postMediaWithProgress({ video: payloadBase64, folder }, onProgress);
  if (result.url && !result.url.startsWith('data:')) {
    return result.url;
  }
  throw new Error(result.error || 'Video upload to Cloud CDN failed. Please check server connection or paste a YouTube/MP4 link.');
}

/**
 * Uploads multiple images in parallel with progress updates.
 */
export async function uploadMultipleImagesToCdn(
  files: File[],
  folder = 'uniqdrop',
  onProgress?: (completed: number, total: number) => void,
  options?: { strictCdn?: boolean }
): Promise<string[]> {
  let completed = 0;
  const total = files.length;

  const uploadPromises = files.map(async (file) => {
    const url = await uploadImageToCdn(file, folder, undefined, options);
    completed++;
    if (onProgress) onProgress(completed, total);
    return url;
  });

  return Promise.all(uploadPromises);
}
