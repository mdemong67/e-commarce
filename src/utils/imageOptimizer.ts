export function getOptimizedImageUrl(url: string, width = 1200): string {
  if (!url || typeof url !== 'string') return '';
  if (url.includes('images.unsplash.com')) {
    const cleanUrl = url.split('?')[0];
    const quality = width >= 1200 ? 90 : 80;
    return `${cleanUrl}?auto=format&fit=crop&w=${width}&q=${quality}`;
  }
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/')) {
    const [prefix, rest] = url.split('/image/upload/');
    if (rest && !/^(f_|q_|w_|c_|dpr_|ar_)/.test(rest)) {
      return `${prefix}/image/upload/f_auto,q_auto:good,w_${width},c_limit/${rest}`;
    }
  }
  return url;
}
