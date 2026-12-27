import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useShop } from '../../context/ShopContext';
import { ProductCard } from '../product/ProductCard';
import { Zap, ArrowRight, Timer, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  evaluateFlashSaleLifecycle,
  safeFlashSaleGradientOrFallback,
  type FlashSaleLifecycleStatus,
} from '../../utils/flashSaleValidation';

export const FlashSaleSection: React.FC = () => {
  const { products, settings, navigateToCollection } = useShop();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [canScroll, setCanScroll] = useState(false);

  const flashProducts = useMemo(() => {
    return (products || []).filter(
      (p) => p && !p.isDeleted && (p.productStatus || 'active') === 'active' && Boolean(p.isFlashSale)
    );
  }, [products]);

  const [lifecycle, setLifecycle] = useState<FlashSaleLifecycleStatus>(() =>
    evaluateFlashSaleLifecycle(settings)
  );

  const hasVisibleProducts =
    settings?.appearanceSettings?.showFlashSale !== false && flashProducts.length > 0;
  const isSectionVisible = hasVisibleProducts && lifecycle.shouldDisplayOnStorefront;
  const timeLeft = lifecycle.timeLeft;

  useEffect(() => {
    const initial = evaluateFlashSaleLifecycle(settings);
    setLifecycle(initial);

    if (!hasVisibleProducts || initial.state === 'disabled') return;
    // Stop ticking when already expired/invalid
    if (initial.state === 'expired' || initial.state === 'invalid') return;

    // Tick every 1s when live, or every 5s when scheduled; dependency on lifecycle.state re-arms at 1s upon scheduled -> live launch
    const intervalMs = initial.state === 'live' ? 1000 : 5000;
    const interval = setInterval(() => {
      const next = evaluateFlashSaleLifecycle(settings);
      setLifecycle(next);
      if (next.state === 'expired' || next.state === 'invalid' || next.state === 'disabled') {
        clearInterval(interval);
      }
    }, intervalMs);

    return () => clearInterval(interval);
  }, [
    settings?.flashSaleActive,
    settings?.flashSaleStartTime,
    settings?.flashSaleEndTime,
    settings?.flashSaleAutoHideOnExpiry,
    hasVisibleProducts,
    lifecycle.state,
  ]);

  // Detect horizontal overflow so navigation arrows only appear when scrollable
  useEffect(() => {
    if (!isSectionVisible) {
      setCanScroll(false);
      return;
    }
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
  }, [flashProducts.length, isSectionVisible]);

  const animationFrameRef = useRef<number | null>(null);
  const targetIndexRef = useRef<number | null>(null);

  // Top-notch crisp, fast & fluid scrolling without any lingering end slow-down or delay
  const smoothScrollTo = useCallback((
    container: HTMLElement,
    targetLeft: number,
    targetIndex: number,
    duration = 270
  ) => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    targetIndexRef.current = targetIndex;

    const startLeft = container.scrollLeft;
    const distance = targetLeft - startLeft;
    if (Math.abs(distance) < 1) {
      targetIndexRef.current = null;
      return;
    }

    // Always keep scrollSnapType 'none' during animation so browser does not jitter, bounce or fight
    container.style.scrollSnapType = 'none';

    const startTime = performance.now();

    // Crisp fluid curve with zero lingering tail or end-delay:
    // Moves briskly and finishes cleanly right on target without trailing slow-down
    const easeFluid = (t: number) => 1 - Math.pow(1 - t, 1.8);

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeFluid(progress);

      container.scrollLeft = startLeft + distance * easedProgress;

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate);
      } else {
        container.scrollLeft = targetLeft;
        animationFrameRef.current = null;
        targetIndexRef.current = null;
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);
  }, []);

  // Clean up animation on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  // Find current card index based on true viewport geometry (immune to parent padding/offsets)
  const getCardIndex = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return 0;
    const cards = Array.from(container.children) as HTMLElement[];
    if (cards.length === 0) return 0;

    const containerRect = container.getBoundingClientRect();
    let closestIndex = 0;
    let minDiff = Infinity;
    cards.forEach((card, idx) => {
      const cardRect = card.getBoundingClientRect();
      const diff = Math.abs(cardRect.left - containerRect.left);
      if (diff < minDiff) {
        minDiff = diff;
        closestIndex = idx;
      }
    });
    return closestIndex;
  }, []);

  // Calculate target scroll: exactly 1 product per move across all devices (mobile & desktop)
  const getTargetScroll = useCallback((direction: 'next' | 'prev') => {
    const container = scrollRef.current;
    if (!container) return { target: 0, index: 0, isWrap: false };
    const cards = Array.from(container.children) as HTMLElement[];
    if (cards.length === 0) return { target: 0, index: 0, isWrap: false };

    const maxScroll = container.scrollWidth - container.clientWidth;
    if (maxScroll <= 5) return { target: 0, index: 0, isWrap: false };

    const activeIndex = targetIndexRef.current ?? getCardIndex();
    const containerRect = container.getBoundingClientRect();

    if (direction === 'next') {
      // If container is at maxScroll or activeIndex is last card, wrap smoothly to start
      if (container.scrollLeft >= maxScroll - 6 || activeIndex >= cards.length - 1) {
        return { target: 0, index: 0, isWrap: true };
      }
      const nextIndex = activeIndex + 1;
      const targetCard = cards[Math.min(nextIndex, cards.length - 1)];
      const cardRect = targetCard.getBoundingClientRect();
      const rawTarget = container.scrollLeft + (cardRect.left - containerRect.left);
      const target = Math.max(0, Math.min(maxScroll, Math.round(rawTarget)));

      // If already at maxScroll boundary, wrap around to beginning
      if (target <= container.scrollLeft + 2 && container.scrollLeft > 50) {
        return { target: 0, index: 0, isWrap: true };
      }

      return { target, index: nextIndex, isWrap: false };
    } else {
      // If container is at start or activeIndex is 0, wrap smoothly to end
      if (container.scrollLeft <= 6 || activeIndex <= 0) {
        return { target: maxScroll, index: cards.length - 1, isWrap: true };
      }
      const prevIndex = activeIndex - 1;
      const targetCard = cards[Math.max(0, prevIndex)];
      const cardRect = targetCard.getBoundingClientRect();
      const rawTarget = container.scrollLeft + (cardRect.left - containerRect.left);
      const target = Math.max(0, Math.min(maxScroll, Math.round(rawTarget)));

      // If already at 0 boundary, wrap around to end
      if (target >= container.scrollLeft - 2 && container.scrollLeft < 50) {
        return { target: maxScroll, index: cards.length - 1, isWrap: true };
      }

      return { target, index: prevIndex, isWrap: false };
    }
  }, [getCardIndex]);

  // Auto-scroll Flash Sale products: 1 by 1 across all devices every 3.0s (pauses when hidden or reduced-motion — FLS-09)
  useEffect(() => {
    if (!isSectionVisible || isPaused || flashProducts.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const autoSlideTimer = setInterval(() => {
      const container = scrollRef.current;
      if (!container) return;

      const maxScroll = container.scrollWidth - container.clientWidth;
      if (maxScroll <= 5) return;

      const { target, index, isWrap } = getTargetScroll('next');
      smoothScrollTo(container, target, index, isWrap ? 380 : 270);
    }, 3000);

    return () => clearInterval(autoSlideTimer);
  }, [isSectionVisible, isPaused, flashProducts.length, getTargetScroll, smoothScrollTo]);

  const handleScrollLeft = () => {
    const container = scrollRef.current;
    if (!container) return;
    const { target, index, isWrap } = getTargetScroll('prev');
    smoothScrollTo(container, target, index, isWrap ? 380 : 270);
  };

  const handleScrollRight = () => {
    const container = scrollRef.current;
    if (!container) return;
    const { target, index, isWrap } = getTargetScroll('next');
    smoothScrollTo(container, target, index, isWrap ? 380 : 270);
  };

  const handleTouchStart = () => {
    setIsPaused(true);
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    targetIndexRef.current = null;
    if (scrollRef.current && window.innerWidth < 640) {
      scrollRef.current.style.scrollSnapType = 'x proximity';
    }
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
  };

  if (!isSectionVisible) {
    return null;
  }

  const safeBannerBackground = safeFlashSaleGradientOrFallback(
    settings?.flashSaleBgGradient || (settings?.appearanceSettings as any)?.colors?.flashSaleBgGradient
  );

  return (
    <section className="max-w-[1320px] mx-auto my-4 sm:my-7 px-3 sm:px-4">
      <div
        className="relative overflow-hidden rounded-2xl px-3 pt-4 pb-4 sm:p-7 text-white shadow-[0_4px_24px_rgba(0,0,0,0.12),0_1px_4px_rgba(0,0,0,0.08)] border-[2.5px] lg:border-[3px] border-white transition-all duration-300"
        style={{
          background: safeBannerBackground,
        }}
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 mb-2.5 sm:mb-6 pb-2.5 sm:pb-5 border-b border-white/20">
          <div className="flex items-center justify-between gap-2.5 w-full sm:w-auto">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="w-10.5 h-10.5 sm:w-[52px] sm:h-[52px] rounded-xl bg-white/20 border border-white/25 backdrop-blur-md flex items-center justify-center shrink-0 shadow-xs">
                <svg className="w-0 h-0 absolute pointer-events-none" aria-hidden="true" focusable="false">
                  <defs>
                    <linearGradient id="flash-sale-zap-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="22%" stopColor="#FFF275" />
                      <stop offset="60%" stopColor="#FFD000" />
                      <stop offset="100%" stopColor="#FFA000" />
                    </linearGradient>
                  </defs>
                </svg>
                <Zap
                  className="w-6 h-6 sm:w-[30px] sm:h-[30px] shrink-0"
                  fill="url(#flash-sale-zap-gradient)"
                  stroke="url(#flash-sale-zap-gradient)"
                  strokeWidth="1.2"
                />
              </div>
              <div className="flex flex-col justify-center">
                <span className="inline-flex items-center self-start gap-1 sm:gap-1.5 px-2 py-0.5 sm:px-2.5 sm:py-0.5 rounded-full bg-white/15 border border-white/20 text-[#FFF275] text-[9px] sm:text-[11px] font-bold tracking-wider uppercase mb-1 shadow-2xs backdrop-blur-md">
                  <span
                    className={`w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-[#FFF275] ${
                      timeLeft.isExpired ? 'opacity-60' : 'animate-pulse shadow-[0_0_5px_rgba(255,242,117,0.85)]'
                    }`}
                  />
                  {timeLeft.isExpired ? 'Flash Deal Ended' : 'Limited Time Deals'}
                </span>
                <h2 className="text-[20px] sm:text-2xl md:text-3xl font-bold tracking-tight leading-none text-white drop-shadow-xs">
                  {timeLeft.isExpired ? 'Flash Sale Ended' : 'Flash Sale Live'}
                </h2>
              </div>
            </div>

            {/* Top-Right Transparent Border Button for Mobile */}
            <button
              onClick={() => {
                navigateToCollection('flash-sale');
              }}
              className="sm:hidden px-3 py-1.5 text-xs font-bold text-white bg-transparent border border-white/40 hover:border-white hover:bg-white/10 rounded-xl flex items-center gap-0.5 transition-all active:scale-95 cursor-pointer shrink-0"
              aria-label="See all flash deals"
            >
              <span>See All</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Countdown Timer Display */}
          <div className="flex items-center gap-2 bg-black/25 backdrop-blur-md px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl border border-white/20 self-stretch sm:self-auto justify-between sm:justify-start shadow-xs shrink-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <Timer
                className={`w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#FFF275] shrink-0 ${
                  timeLeft.isExpired ? 'opacity-70' : 'animate-pulse drop-shadow-[0_0_6px_rgba(255,242,117,0.6)]'
                }`}
              />
              <span className="text-xs sm:text-[13px] font-bold text-[#FFF275] uppercase tracking-wider whitespace-nowrap">
                {timeLeft.isExpired ? 'Ended:' : 'Ends In:'}
              </span>
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 font-bold text-sm sm:text-base text-white tabular-nums shrink-0">
              {timeLeft.days > 0 && (
                <>
                  <span
                    className="min-w-[30px] h-[28px] sm:min-w-[36px] sm:h-[32px] px-1 flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums"
                    title={`${timeLeft.days} days`}
                  >
                    {timeLeft.days}d
                  </span>
                  <span className="text-white/80 w-1.5 flex items-center justify-center shrink-0 select-none">:</span>
                </>
              )}
              <span className="w-[30px] h-[28px] sm:w-[36px] sm:h-[32px] flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums">
                {String(timeLeft.hours).padStart(2, '0')}
              </span>
              <span className="text-white/80 w-1.5 flex items-center justify-center shrink-0 select-none">:</span>
              <span className="w-[30px] h-[28px] sm:w-[36px] sm:h-[32px] flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums">
                {String(timeLeft.minutes).padStart(2, '0')}
              </span>
              <span className="text-white/80 w-1.5 flex items-center justify-center shrink-0 select-none">:</span>
              <span className="w-[30px] h-[28px] sm:w-[36px] sm:h-[32px] flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums">
                {String(timeLeft.seconds).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>

        {/* Single Row Slider with Side Arrow Navigation */}
        <div
          className="relative px-0 sm:px-3"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Left Arrow Button */}
          {canScroll && (
            <button
              onClick={handleScrollLeft}
              className="absolute -left-3 sm:-left-5 lg:-left-5.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white text-slate-900 shadow-xl border border-slate-200 flex items-center justify-center hover:bg-slate-100 hover:text-blue-600 transition-all cursor-pointer active:scale-95"
              aria-label="Previous Flash Sale Products"
            >
              <ChevronLeft className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
          )}

          {/* Single Row Horizontal Scroll Container with Hardware-Accelerated 120Hz Smooth Scrolling */}
          <div
            ref={scrollRef}
            className="relative flex items-stretch gap-2.5 sm:gap-3 lg:gap-3.5 overflow-x-auto scrollbar-none snap-x snap-proximity sm:snap-none py-1 overscroll-x-contain"
            style={{
              scrollBehavior: 'auto',
              willChange: 'scroll-position',
            }}
          >
            {flashProducts.map((product) => (
              <div
                key={product.id}
                className="w-[calc(50%-5px)] sm:w-[calc(33.333%-8px)] lg:w-[calc(25%-10.5px)] xl:w-[calc(20%-11.2px)] flex-none snap-start text-slate-900 flex"
              >
                <ProductCard product={product} borderless disableLift />
              </div>
            ))}
          </div>

          {/* Right Arrow Button */}
          {canScroll && (
            <button
              onClick={handleScrollRight}
              className="absolute -right-3 sm:-right-5 lg:-right-5.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white text-slate-900 shadow-xl border border-slate-200 flex items-center justify-center hover:bg-slate-100 hover:text-blue-600 transition-all cursor-pointer active:scale-95"
              aria-label="Next Flash Sale Products"
            >
              <ChevronRight className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
          )}
        </div>

        {/* View All Flash Products Link (Desktop only, hidden on mobile to reduce vertical space) */}
        <div className="mt-4 sm:mt-6 text-center hidden sm:block">
          <button
            onClick={() => {
              navigateToCollection('flash-sale');
            }}
            className="inline-flex items-center gap-1.5 sm:gap-2 bg-white text-slate-900 hover:bg-amber-50 font-bold px-5 py-2 sm:px-6 sm:py-2.5 rounded-xl transition-all shadow-md text-xs sm:text-sm cursor-pointer group/btn"
          >
            <span>Explore All Flash Deals</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform group-hover/btn:translate-x-0.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
