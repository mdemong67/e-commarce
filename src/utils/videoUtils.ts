export interface ParsedVideo {
  type: 'html5' | 'youtube' | 'vimeo' | 'unknown';
  videoId?: string;
  embedUrl?: string;
  originalUrl: string;
}

/**
 * Extracts YouTube 11-char Video ID from various URL formats
 * (e.g. youtube.com/watch?v=..., youtu.be/..., shorts, embed, live, mobile)
 */
export function extractYouTubeId(url: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const cleanUrl = url.trim();
  const regExp = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))([\w-]{11})/;
  const match = cleanUrl.match(regExp);
  return match ? match[1] : null;
}

/**
 * Extracts Vimeo Video ID from various URL formats
 */
export function extractVimeoId(url: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const cleanUrl = url.trim();
  const regExp = /(?:vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/[^\/]*\/videos\/|album\/(?:\d+\/)?video\/|video\/|))(\d+)/;
  const match = cleanUrl.match(regExp);
  return match ? match[1] : null;
}

/**
 * Detects if a URL points directly to a video stream/file
 */
export function isDirectVideoUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim().toLowerCase();
  if (!clean || /[\u0000-\u001f\u007f]/.test(clean)) return false;
  if (clean.startsWith('data:video/') || clean.startsWith('blob:')) return true;
  if (!(clean.startsWith('https://') || clean.startsWith('http://') || (clean.startsWith('/') && !clean.startsWith('//')))) {
    return false;
  }
  return (
    clean.includes('/video/upload/') ||
    /\.(mp4|webm|ogg|mov|m4v)($|\?)/i.test(clean)
  );
}

/**
 * Parses any video URL and generates proper embed URL for iframes/players
 */
export function parseVideoUrl(url: string | undefined | null): ParsedVideo | null {
  if (!url || typeof url !== 'string') return null;
  const cleanUrl = url.trim();
  if (!cleanUrl) return null;

  // Direct video file or base64 data video
  if (isDirectVideoUrl(cleanUrl)) {
    return {
      type: 'html5',
      originalUrl: cleanUrl,
      embedUrl: cleanUrl,
    };
  }

  // YouTube
  const ytId = extractYouTubeId(cleanUrl);
  if (ytId) {
    return {
      type: 'youtube',
      videoId: ytId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1`,
      originalUrl: cleanUrl,
    };
  }

  // Vimeo
  const vimeoId = extractVimeoId(cleanUrl);
  if (vimeoId) {
    return {
      type: 'vimeo',
      videoId: vimeoId,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      originalUrl: cleanUrl,
    };
  }

  // AUD-24: Only permit HTTPS URLs for unknown external embeds (block plain http:// & dangerous schemes)
  if (cleanUrl.startsWith('https://')) {
    return {
      type: 'unknown',
      embedUrl: cleanUrl,
      originalUrl: cleanUrl,
    };
  }

  return null;
}

/**
 * Returns a high-quality preview thumbnail image URL for a video.
 * For YouTube: https://i.ytimg.com/vi/${ytId}/hqdefault.jpg
 * Fallback: provided fallback image or default placeholder
 */
export function getVideoThumbnail(url?: string, fallbackImage?: string): string {
  if (!url || typeof url !== 'string') return fallbackImage || '';
  const parsed = parseVideoUrl(url);
  if (parsed?.type === 'youtube' && parsed.videoId) {
    return `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`;
  }
  return fallbackImage || '';
}
