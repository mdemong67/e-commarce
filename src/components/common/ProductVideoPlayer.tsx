import React, { useState } from 'react';
import { Play, Loader2 } from 'lucide-react';
import { parseVideoUrl } from '../../utils/videoUtils';

interface ProductVideoPlayerProps {
  url?: string;
  title?: string;
  autoPlay?: boolean;
  className?: string;
}

export const ProductVideoPlayer: React.FC<ProductVideoPlayerProps> = ({
  url,
  title = 'Product Video',
  autoPlay = true,
  className = '',
}) => {
  const [isIframeLoaded, setIsIframeLoaded] = useState(false);
  const parsed = parseVideoUrl(url);

  if (!parsed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white bg-slate-900 space-y-3">
        <Play className="w-12 h-12 text-slate-500" />
        <p className="text-sm font-bold text-slate-400">No video available</p>
      </div>
    );
  }

  if (parsed.type === 'youtube' && parsed.videoId) {
    const embedSrc = `https://www.youtube-nocookie.com/embed/${parsed.videoId}?${
      autoPlay ? 'autoplay=1&' : ''
    }playsinline=1&rel=0&modestbranding=1&enablejsapi=0`;

    const posterUrl = `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`;

    return (
      <div className={`relative w-full h-full bg-slate-950 overflow-hidden select-none ${className}`}>
        {/* Instant High-Speed Poster & Spinner for Mobile/Slow Networks */}
        {!isIframeLoaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950 pointer-events-none transition-opacity duration-300">
            <img
              src={posterUrl}
              alt={title}
              className="absolute inset-0 w-full h-full object-cover opacity-60 scale-105 blur-[1px]"
              loading="eager"
              decoding="async"
            />
            <div className="relative z-20 flex flex-col items-center gap-2 bg-slate-900/85 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 shadow-xl">
              <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
              <span className="text-[11px] font-bold text-white tracking-wide">Loading Video...</span>
            </div>
          </div>
        )}

        <iframe
          src={embedSrc}
          title={title}
          loading="eager"
          onLoad={() => setIsIframeLoaded(true)}
          className={`w-full h-full border-0 absolute inset-0 z-20 transition-opacity duration-300 ${
            isIframeLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    );
  }

  if (parsed.type === 'vimeo' && parsed.videoId) {
    const embedSrc = `https://player.vimeo.com/video/${parsed.videoId}?${
      autoPlay ? 'autoplay=1&' : ''
    }playsinline=1&transparent=0`;

    return (
      <div className={`relative w-full h-full bg-slate-950 overflow-hidden ${className}`}>
        {!isIframeLoaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950 pointer-events-none">
            <div className="flex flex-col items-center gap-2 bg-slate-900/85 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 shadow-xl">
              <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
              <span className="text-[11px] font-bold text-white tracking-wide">Loading Video...</span>
            </div>
          </div>
        )}

        <iframe
          src={embedSrc}
          title={title}
          loading="eager"
          onLoad={() => setIsIframeLoaded(true)}
          className={`w-full h-full border-0 absolute inset-0 z-20 transition-opacity duration-300 ${
            isIframeLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (parsed.type === 'html5') {
    return (
      <video
        src={parsed.originalUrl}
        controls
        autoPlay={autoPlay}
        playsInline
        preload="metadata"
        className={`w-full h-full object-contain bg-black ${className}`}
      />
    );
  }

  const fallbackUrl = parsed.embedUrl || parsed.originalUrl;
  if (!fallbackUrl || !fallbackUrl.toLowerCase().startsWith('https://')) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white bg-slate-900 space-y-3">
        <Play className="w-12 h-12 text-slate-500" />
        <p className="text-sm font-bold text-slate-400">Unsupported video source</p>
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full bg-slate-950 ${className}`}>
      <iframe
        src={fallbackUrl}
        title={title}
        sandbox="allow-scripts allow-same-origin allow-presentation"
        referrerPolicy="no-referrer"
        className="w-full h-full border-0 absolute inset-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
};
