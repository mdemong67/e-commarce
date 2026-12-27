import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useShop, findProductFromUrl } from '../../context/ShopContext';
import { Image as ImageIcon } from 'lucide-react';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer';
import { navigateStorefrontRoute } from '../../utils/navigation';
import { sanitizeBannerObjectPosition, DEFAULT_BANNER_OBJECT_POSITION } from '../../utils/bannerValidation';

const HERO_BANNER_HEIGHT_CLASSES =
  'h-[165px] min-[360px]:h-[185px] min-[375px]:h-[196px] min-[390px]:h-[206px] min-[430px]:h-[228px] min-[500px]:h-[264px] sm:h-[332px] md:h-[412px] lg:h-[472px] xl:h-[520px]';

export const HeroCarousel: React.FC = () => {
  const {
    banners,
    products,
    setActiveTab,
    openProductDetail,
    settings,
    navigateToCategory,
    navigateToCollection,
  } = useShop();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(
    () => (typeof document !== 'undefined' ? !document.hidden : true)
  );
  const [failedBannerIds, setFailedBannerIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const currentDragOffsetRef = useRef(0);
  const hasDraggedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Active, non-deleted banners filter sorted by displayOrder
  const activeBanners = banners
    .filter((b) => !b.isDeleted && b.isActive !== false)
    .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  // Keep currentIndex valid if banners are added/removed dynamically
  useEffect(() => {
    if (activeBanners.length > 0 && currentIndex >= activeBanners.length) {
      setCurrentIndex(0);
    }
  }, [activeBanners.length, currentIndex]);

  // Auto-slide every 4 seconds (paused while dragging, hovering, or browser tab hidden)
  useEffect(() => {
    if (activeBanners.length <= 1 || isDragging || isHovered || !isPageVisible) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeBanners.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [activeBanners.length, isDragging, isHovered, isPageVisible]);

  const handleNext = useCallback((e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (activeBanners.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % activeBanners.length);
  }, [activeBanners.length]);

  const handlePrev = useCallback((e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (activeBanners.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
  }, [activeBanners.length]);

  // Touch handlers for Mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    isMouseDownRef.current = true;
    startXRef.current = e.touches[0].clientX;
    hasDraggedRef.current = false;
    currentDragOffsetRef.current = 0;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isMouseDownRef.current) return;
    const currentX = e.touches[0].clientX;
    const diff = currentX - startXRef.current;
    currentDragOffsetRef.current = diff;
    setDragOffset(diff);
    if (Math.abs(diff) > 8) {
      hasDraggedRef.current = true;
    }
  };

  const handleTouchEnd = () => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;
    setIsDragging(false);

    const diff = currentDragOffsetRef.current;
    if (diff < -50) {
      handleNext();
    } else if (diff > 50) {
      handlePrev();
    }
    setDragOffset(0);
    currentDragOffsetRef.current = 0;
    setTimeout(() => {
      hasDraggedRef.current = false;
    }, 100);
  };

  // Mouse Drag Handlers for Desktop
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    isMouseDownRef.current = true;
    startXRef.current = e.clientX;
    hasDraggedRef.current = false;
    currentDragOffsetRef.current = 0;
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDownRef.current) return;
    e.preventDefault();
    const diff = e.clientX - startXRef.current;
    currentDragOffsetRef.current = diff;
    setDragOffset(diff);
    if (Math.abs(diff) > 8) {
      hasDraggedRef.current = true;
    }
  };

  const handleMouseUp = () => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;
    setIsDragging(false);

    const diff = currentDragOffsetRef.current;
    if (diff < -50) {
      handleNext();
    } else if (diff > 50) {
      handlePrev();
    }
    setDragOffset(0);
    currentDragOffsetRef.current = 0;
    setTimeout(() => {
      hasDraggedRef.current = false;
    }, 100);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (isMouseDownRef.current) {
      handleMouseUp();
    }
  };

  if (activeBanners.length === 0) {
    return (
      <div className="max-w-[1320px] mx-auto px-3 sm:px-4 mt-[15px] sm:mt-[27px] mb-4 sm:mb-7">
        <div className={`w-full ${HERO_BANNER_HEIGHT_CLASSES} rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 border-[2.5px] lg:border-[3px] border-white flex flex-col items-center justify-center text-white p-4 sm:p-6 text-center shadow-[0_4px_16px_rgba(0,0,0,0.045)]`}>
          <ImageIcon className="w-10 h-10 text-blue-400 mb-2 opacity-80" />
          <h3 className="text-lg sm:text-2xl font-bold">Welcome to {settings?.storeName || 'UniqDrop'} Bangladesh</h3>
          <p className="text-slate-400 text-xs sm:text-sm mt-1 max-w-md">
            Discover viral smart gadgets, tech accessories & home lifestyle essentials.
          </p>
        </div>
      </div>
    );
  }

  const currentBanner = activeBanners[currentIndex] || activeBanners[0];
  const link = (currentBanner?.buttonLink || 'none').trim();
  const isClickable = Boolean(link && link !== 'none' && link !== '#' && link !== 'disabled');

  const handleBannerClick = () => {
    if (hasDraggedRef.current || !isClickable) return;
    navigateStorefrontRoute(link, {
      products,
      findProductFromUrl,
      openProductDetail,
      navigateToCategory,
      navigateToCollection,
      setActiveTab,
    });
  };

  const handleBannerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' && activeBanners.length > 1) {
      e.preventDefault();
      handleNext();
      return;
    }
    if (e.key === 'ArrowLeft' && activeBanners.length > 1) {
      e.preventDefault();
      handlePrev();
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && isClickable) {
      e.preventDefault();
      handleBannerClick();
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-3 sm:px-4 mt-[15px] sm:mt-[27px] mb-4 sm:mb-7">
      {/* Fixed aspect-ratio / height container across website width */}
      <div
        ref={containerRef}
        role={isClickable ? 'link' : 'region'}
        tabIndex={isClickable || activeBanners.length > 1 ? 0 : undefined}
        aria-roledescription="carousel"
        aria-label={currentBanner?.title || 'Storefront promotional banners'}
        onClick={handleBannerClick}
        onKeyDown={handleBannerKeyDown}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={handleMouseLeave}
        className={`relative w-full ${HERO_BANNER_HEIGHT_CLASSES} rounded-2xl overflow-hidden border-[2.5px] lg:border-[3px] border-white shadow-[0_4px_16px_rgba(0,0,0,0.06)] bg-slate-100 group select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isDragging ? 'cursor-grabbing' : isClickable ? 'cursor-pointer' : 'cursor-grab'
        }`}
      >
        {/* Slides list using pure CSS flex translation + dragOffset for smooth drag */}
        <div
          className={`flex w-full h-full ${isDragging ? '' : 'transition-transform duration-500 ease-out'}`}
          style={{
            transform: `translateX(calc(-${currentIndex * 100}% + ${dragOffset}px))`,
          }}
        >
          {activeBanners.map((banner, idx) => {
            const desktopImg = banner.image || banner.imageUrl || (banner as any).image_url || '';
            const mobileImg = banner.mobileImageUrl || (banner as any).mobile_image_url || '';
            const desktopPos =
              sanitizeBannerObjectPosition(banner.objectPosition || banner.position, {
                allowLegacyHomeHero: true,
              }) || DEFAULT_BANNER_OBJECT_POSITION;
            const slideKey = banner.id || `slide-${idx}`;
            const isBroken = Boolean(failedBannerIds[slideKey]);

            return (
              <div key={slideKey} className="w-full h-full shrink-0 relative select-none bg-slate-100">
                {isBroken ? (
                  <div className="w-full h-full bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 flex flex-col items-center justify-center text-white p-4 text-center">
                    <span className="text-[11px] uppercase tracking-[0.2em] text-blue-300 font-bold">
                      {settings?.storeName || 'UniqDrop'}
                    </span>
                    <p className="text-base sm:text-xl font-bold mt-1 line-clamp-1">
                      {banner.title || 'Featured Storefront Offer'}
                    </p>
                  </div>
                ) : (
                  <picture className="block w-full h-full">
                    <source
                      media="(max-width: 639px)"
                      srcSet={getOptimizedImageUrl(mobileImg || desktopImg, 900)}
                    />
                    <img
                      src={getOptimizedImageUrl(desktopImg, 1920)}
                      alt={banner.title || 'UniqDrop Promo Banner'}
                      fetchPriority={idx === 0 ? 'high' : 'auto'}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      onError={() =>
                        setFailedBannerIds((prev) => (prev[slideKey] ? prev : { ...prev, [slideKey]: true }))
                      }
                      style={{ '--desktop-pos': desktopPos } as React.CSSProperties}
                      className={`w-full h-full object-cover pointer-events-none select-none ${
                        mobileImg
                          ? 'object-center sm:[object-position:var(--desktop-pos)]'
                          : '[object-position:var(--desktop-pos)]'
                      }`}
                      draggable={false}
                    />
                  </picture>
                )}
              </div>
            );
          })}
        </div>

        {/* Slide Indicators (Dots) */}
        {activeBanners.length > 1 && (
          <div className="absolute bottom-2.5 sm:bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-xs px-2.5 py-1 sm:px-3 sm:py-1 rounded-full shadow-xs">
            {activeBanners.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex(idx);
                }}
                className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  currentIndex === idx
                    ? 'bg-neutral-800'
                    : 'bg-neutral-300 hover:bg-neutral-400'
                }`}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
