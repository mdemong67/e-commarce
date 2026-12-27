import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer';
import { sortCustomerReviewsByOrder } from '../../utils/reviewValidation';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
} from 'lucide-react';

// Exact TopBar WhatsApp Vector Icon
const TopBarWhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    className={`${className} fill-white shrink-0`}
    viewBox="0 0 24 24"
  >
    <path d="M12.011 0C5.384 0 0 5.385 0 12.012c0 2.116.552 4.172 1.6 5.981L.055 24l6.183-1.62a11.982 11.982 0 005.773 1.488h.005c6.626 0 12.011-5.385 12.011-12.012C24 5.385 18.636 0 12.011 0zm6.99 17.004c-.288.811-1.42 1.484-2.348 1.684-.633.136-1.458.243-4.238-.913-3.558-1.478-5.852-5.093-6.03-5.331-.177-.238-1.442-1.92-1.442-3.662 0-1.742.91-2.598 1.233-2.951.324-.353.708-.442.943-.442.235 0 .471.002.678.012.218.01.511-.083.797.603.288.687.973 2.381 1.058 2.553.085.172.142.374.028.601-.113.228-.171.37-.342.571-.171.2-.361.447-.516.6-.172.171-.351.357-.151.7.201.343.89 1.469 1.91 2.379 1.313 1.171 2.42 1.534 2.763 1.706.343.172.544.143.744-.086.2-.228.857-1.002 1.086-1.345.228-.343.457-.285.771-.171.314.114 1.999.943 2.342 1.114.343.171.571.257.657.4.086.143.086.828-.202 1.639z" />
  </svg>
);

export const RealCustomerReviews: React.FC = () => {
  const { customerReviews, settings } = useShop();
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [canScroll, setCanScroll] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeReviews = useMemo(() => {
    return sortCustomerReviewsByOrder(
      (customerReviews || []).filter(
        (r) =>
          r &&
          !r.isDeleted &&
          r.isActive !== false &&
          typeof r.image === 'string' &&
          r.image.trim() !== '' &&
          !failedImages[r.id]
      )
    );
  }, [customerReviews, failedImages]);

  // Clear touch resume timer on unmount
  useEffect(() => {
    return () => {
      if (touchResumeTimerRef.current) clearTimeout(touchResumeTimerRef.current);
    };
  }, []);

  // Close lightbox on Escape key
  useEffect(() => {
    if (!lightboxImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxImage]);

  // Detect horizontal overflow so arrows & auto-scroll only activate when scrollable
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScroll(false);
      return;
    }

    const updateOverflow = () => {
      setCanScroll(el.scrollWidth > el.clientWidth + 5);
    };

    updateOverflow();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateOverflow);
      observer.observe(el);
    }
    window.addEventListener('resize', updateOverflow);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateOverflow);
    };
  }, [activeReviews.length]);

  const scrollByDirection = useCallback((direction: 'prev' | 'next') => {
    const container = scrollRef.current;
    if (!container) return;

    const firstChild = container.firstElementChild as HTMLElement | null;
    const computedGap = parseFloat(getComputedStyle(container).columnGap || '') || (window.innerWidth >= 1024 ? 20 : window.innerWidth >= 640 ? 16 : 12);
    const step = firstChild ? firstChild.getBoundingClientRect().width + computedGap : container.clientWidth;
    const maxScroll = container.scrollWidth - container.clientWidth;

    if (maxScroll <= 5) return;

    if (direction === 'prev') {
      if (container.scrollLeft <= 15) {
        container.scrollTo({ left: maxScroll, behavior: 'smooth' });
      } else {
        container.scrollTo({ left: Math.max(0, container.scrollLeft - step), behavior: 'smooth' });
      }
    } else {
      if (container.scrollLeft >= maxScroll - 15) {
        container.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        container.scrollTo({ left: Math.min(maxScroll, container.scrollLeft + step), behavior: 'smooth' });
      }
    }
  }, []);

  // Auto-scroll reviews every 3.5s only when overflowing and not paused/inspecting lightbox
  useEffect(() => {
    if (isPaused || !canScroll || activeReviews.length <= 1 || Boolean(lightboxImage)) return;

    const autoSlideTimer = setInterval(() => {
      scrollByDirection('next');
    }, 3500);

    return () => clearInterval(autoSlideTimer);
  }, [isPaused, canScroll, activeReviews.length, lightboxImage, scrollByDirection]);

  if (activeReviews.length === 0) {
    return null;
  }

  const rawWaNumber = (settings?.whatsapp || settings?.phone || '8801730655679').replace(/[^0-9]/g, '');
  const cleanWhatsAppNumber = rawWaNumber.startsWith('0') ? `88${rawWaNumber}` : rawWaNumber;
  const whatsappUrl = `https://wa.me/${cleanWhatsAppNumber}?text=${encodeURIComponent(
    'Hello UniqDrop! I saw your customer reviews and I want to know more about your products.'
  )}`;

  return (
    <section className="max-w-[1320px] mx-auto my-8 sm:my-12 lg:my-14 px-3 sm:px-4">
      {/* Light Background Box Container */}
      <div className="bg-slate-50 border border-blue-200/80 rounded-2xl p-2.5 sm:p-4.5 lg:p-5 shadow-xs">
        {/* Section Header: Title on Left, Chat on WhatsApp Button on Right */}
        <div className="flex items-center justify-between gap-2 sm:gap-4 mb-2.5 sm:mb-4 lg:mb-4.5 pb-2 sm:pb-3 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-base sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
              Customer Reviews
            </h2>
          </div>

          {/* Right Side: Chat on WhatsApp Button with Live Indicator (#00e58d) & Exact TopBar WhatsApp Icon */}
          <div className="flex items-center shrink-0">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 sm:gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-sm font-bold px-2.5 py-1.5 sm:px-4 sm:py-2.5 rounded-xl transition-all shadow-sm shadow-emerald-600/20 active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
            >
              {/* Blinking Live Circle (#00e58d) */}
              <span className="relative flex h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0">
                <span
                  className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-80"
                  style={{ backgroundColor: '#00e58d' }}
                />
                <span
                  className="relative inline-flex rounded-full h-2 w-2 sm:h-2.5 sm:w-2.5 shadow-xs"
                  style={{ backgroundColor: '#00e58d' }}
                />
              </span>

              <TopBarWhatsAppIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Review Cards Slider with Conditionally Rendered Navigation Arrows */}
        <div
          className="relative group px-0.5 sm:px-1"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={() => {
            if (touchResumeTimerRef.current) clearTimeout(touchResumeTimerRef.current);
            setIsPaused(true);
          }}
          onTouchEnd={() => {
            if (touchResumeTimerRef.current) clearTimeout(touchResumeTimerRef.current);
            touchResumeTimerRef.current = setTimeout(() => setIsPaused(false), 2000);
          }}
        >
          {/* Left Move Arrow (Only when scrollable) */}
          {canScroll && (
            <button
              type="button"
              onClick={() => scrollByDirection('prev')}
              className="absolute -left-2.5 sm:-left-4.5 lg:-left-5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white text-slate-900 shadow-xl border border-slate-200 flex items-center justify-center hover:bg-slate-100 hover:scale-105 transition-all cursor-pointer active:scale-95"
              aria-label="Previous Customer Reviews"
            >
              <ChevronLeft className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
          )}

          {/* Right Move Arrow (Only when scrollable) */}
          {canScroll && (
            <button
              type="button"
              onClick={() => scrollByDirection('next')}
              className="absolute -right-2.5 sm:-right-4.5 lg:-right-5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white text-slate-900 shadow-xl border border-slate-200 flex items-center justify-center hover:bg-slate-100 hover:scale-105 transition-all cursor-pointer active:scale-95"
              aria-label="Next Customer Reviews"
            >
              <ChevronRight className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
          )}

          <div
            ref={scrollRef}
            className="flex gap-3 sm:gap-4 lg:gap-5 overflow-x-auto scrollbar-none snap-x snap-mandatory scroll-smooth py-1"
          >
            {activeReviews.map((review) => (
              <button
                type="button"
                key={review.id}
                onClick={() => setLightboxImage(review.image)}
                aria-label={`Inspect ${review.title || 'Customer Review'}`}
                className="w-full sm:w-[calc(50%-8px)] md:w-[calc(33.333%-11px)] lg:w-[calc(25%-15px)] flex-none snap-start group/card cursor-pointer text-left"
              >
                <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 hover:border-slate-300/90 shadow-xs hover:shadow-xl transition-all duration-300 group-hover/card:-translate-y-1">
                  <img
                    src={getOptimizedImageUrl(review.image, 600)}
                    alt={review.title || 'Customer Review'}
                    onError={() => setFailedImages((prev) => ({ ...prev, [review.id]: true }))}
                    className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500 ease-out"
                    loading="lazy"
                    decoding="async"
                  />

                  {/* Hover Inspect Overlay */}
                  <div className="absolute inset-0 bg-black/20 opacity-0 group-hover/card:opacity-100 flex items-center justify-center transition-opacity duration-200 backdrop-blur-[1px]">
                    <span className="px-3.5 py-1.5 rounded-full bg-white/95 text-slate-900 text-xs font-semibold shadow-md flex items-center gap-1.5">
                      <Maximize2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>View</span>
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Lightbox Modal for Full Review Inspection */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-backdrop-in"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 p-2 sm:p-3 rounded-2xl max-w-xl w-full relative shadow-2xl animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-3 -right-3 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg hover:bg-rose-500 transition-colors cursor-pointer z-10"
              aria-label="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>

            <img
              src={getOptimizedImageUrl(lightboxImage, 1200)}
              alt="Customer Review Proof"
              className="w-full h-auto max-h-[82vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </section>
  );
};
