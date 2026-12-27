import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer';
import { getVisibleStorefrontCategories } from '../../utils/categoryValidation';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Sparkles,
  Smartphone,
  Watch,
  Headphones,
  Home,
  ShoppingBag,
  Gift,
  Puzzle,
  Zap,
  Laptop,
  Camera,
  Tv,
  Speaker,
  Cpu,
  Layers,
  Lamp,
  Crown,
  Baby,
  Utensils,
  ChefHat,
} from 'lucide-react';

// Fallback Lucide Icon Resolver
const ICON_MAP: Record<string, any> = {
  layoutgrid: LayoutGrid,
  smartphone: Smartphone,
  watch: Watch,
  headphones: Headphones,
  home: Home,
  shoppingbag: ShoppingBag,
  gift: Gift,
  puzzle: Puzzle,
  zap: Zap,
  laptop: Laptop,
  camera: Camera,
  tv: Tv,
  speaker: Speaker,
  cpu: Cpu,
  layers: Layers,
  sparkles: Sparkles,
  lamp: Lamp,
  crown: Crown,
  baby: Baby,
  utensils: Utensils,
  chefhat: ChefHat,
};

export const ShopByCategorySection: React.FC = () => {
  const { categories, navigateToCategory } = useShop();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [canScroll, setCanScroll] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  // 1. Prepare visible storefront categories
  const displayCategories = useMemo(
    () => getVisibleStorefrontCategories(categories),
    [categories]
  );

  // Detect horizontal overflow so arrows only show when scrollable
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
  }, [displayCategories.length]);

  const scrollCategories = useCallback((direction: 'prev' | 'next') => {
    const container = scrollRef.current;
    if (!container) return;

    const firstChild = container.firstElementChild as HTMLElement | null;
    const gap = window.innerWidth >= 640 ? 12 : 8;
    const step = firstChild ? firstChild.getBoundingClientRect().width + gap : 160;
    const maxScroll = container.scrollWidth - container.clientWidth;

    if (maxScroll <= 5) return;

    if (direction === 'prev') {
      if (container.scrollLeft <= 15) {
        container.scrollTo({ left: maxScroll, behavior: 'smooth' });
      } else {
        container.scrollTo({
          left: Math.max(0, container.scrollLeft - step),
          behavior: 'smooth',
        });
      }
    } else {
      if (container.scrollLeft >= maxScroll - 15) {
        container.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        container.scrollTo({
          left: Math.min(maxScroll, container.scrollLeft + step),
          behavior: 'smooth',
        });
      }
    }
  }, []);

  // 2. Auto-scroll from right to left every 3.2 seconds if categories overflow
  useEffect(() => {
    if (isPaused || !canScroll || displayCategories.length <= 1) return;

    const autoSlideTimer = setInterval(() => {
      scrollCategories('next');
    }, 3200);

    return () => clearInterval(autoSlideTimer);
  }, [isPaused, canScroll, displayCategories.length, scrollCategories]);

  // 3. Click Handler: Navigate to the Category Page with that category selected
  const handleSelectCategory = (catSlug: string) => {
    navigateToCategory(catSlug);
  };

  const handleImageError = (id: string) => {
    setImageErrors((prev) => ({ ...prev, [id]: true }));
  };

  if (displayCategories.length === 0) {
    return null;
  }

  return (
    <section className="max-w-[1320px] mx-auto mt-8 sm:mt-12 md:mt-16 mb-8 sm:mb-12 px-3 sm:px-4">
      {/* Header Bar */}
      <div className="flex items-center justify-center mb-4 sm:mb-6">
        <h2 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 text-center">
          Shop By Category
        </h2>
      </div>

      {/* Categories Carousel Slider with Centered Left & Right Navigation Arrows */}
      <div
        className="relative px-1 sm:px-2"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => {
          setTimeout(() => setIsPaused(false), 2000);
        }}
      >
        {/* Left Navigation Arrow (Only rendered when scrollable) */}
        {canScroll && (
          <button
            onClick={() => scrollCategories('prev')}
            className="absolute -left-2 sm:-left-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white border border-slate-200/90 text-slate-700 hover:text-blue-600 hover:border-blue-400 hover:bg-blue-50/50 shadow-md flex items-center justify-center transition-all cursor-pointer active:scale-95"
            aria-label="Previous categories"
            title="Scroll Left"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}

        {/* Horizontal Carousel Track - Exactly N cards visible cleanly without cutoff */}
        <div
          ref={scrollRef}
          className="flex gap-2 sm:gap-3 overflow-x-auto no-scrollbar scroll-smooth py-2 px-0 snap-x touch-pan-x"
        >
        {displayCategories.map((cat) => {
          // Determine Image source (only custom uploaded image, no default stock images)
          const hasCustomImage = Boolean(cat.image && cat.image.trim() !== '');
          const imageSrc = hasCustomImage ? getOptimizedImageUrl(cat.image, 240) : '';
          const isImgFailed = imageErrors[cat.id];

          // Icon Fallback
          const IconComponent =
            ICON_MAP[(cat.iconName || '').toLowerCase()] ||
            ICON_MAP[(cat.slug || '').toLowerCase()] ||
            (cat.slug?.includes('decor') ? Lamp : cat.slug?.includes('kitchen') ? Utensils : cat.slug?.includes('kid') || cat.slug?.includes('baby') ? Baby : LayoutGrid);

          return (
            <button
              key={cat.id}
              onClick={() => handleSelectCategory(cat.slug)}
              className="group/cat shrink-0 w-[calc((100%-16px)/3)] min-w-[calc((100%-16px)/3)] max-w-[calc((100%-16px)/3)] sm:w-[calc((100%-36px)/4)] sm:min-w-[calc((100%-36px)/4)] sm:max-w-[calc((100%-36px)/4)] md:w-[calc((100%-48px)/5)] md:min-w-[calc((100%-48px)/5)] md:max-w-[calc((100%-48px)/5)] lg:w-[calc((100%-60px)/6)] lg:min-w-[calc((100%-60px)/6)] lg:max-w-[calc((100%-60px)/6)] xl:w-[calc((100%-72px)/7)] xl:min-w-[calc((100%-72px)/7)] xl:max-w-[calc((100%-72px)/7)] h-[140px] sm:h-[160px] md:h-[168px] rounded-2xl sm:rounded-3xl p-2 sm:p-2.5 flex flex-col items-center justify-center transition-all duration-300 cursor-pointer select-none text-center relative border snap-start bg-white border-blue-200/80 hover:border-blue-400 hover:bg-blue-50/20 text-slate-900"
            >
              {/* Standard Image / Icon Area - Clean Without Shadows */}
              <div className="w-full flex items-center justify-center">
                <div className="w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] md:w-[82px] md:h-[82px] flex items-center justify-center relative">
                  {imageSrc && !isImgFailed ? (
                    <div className="w-full h-full flex items-center justify-center relative">
                      <img
                        src={imageSrc}
                        alt={cat.name}
                        onError={() => handleImageError(cat.id)}
                        className="w-full h-full object-contain transition-transform duration-300 group-hover/cat:scale-110"
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <div className="w-full h-full rounded-2xl flex items-center justify-center transition-all duration-300 group-hover/cat:scale-110 bg-blue-50 text-blue-600 border border-blue-100/90 group-hover/cat:bg-blue-600 group-hover/cat:text-white">
                      <IconComponent className="w-[34px] h-[34px] sm:w-[38px] sm:h-[38px] md:w-[42px] md:h-[42px]" />
                    </div>
                  )}
                </div>
              </div>

              {/* Category Name Label - Standard 2-line height container, perfectly centered */}
              <div className="w-full max-w-[96px] sm:max-w-[108px] md:max-w-[118px] h-[32px] sm:h-[36px] md:h-[38px] flex items-center justify-center text-center mt-2.5 sm:mt-3 px-0.5">
                <span className="text-[11.5px] sm:text-[13px] md:text-sm font-semibold leading-tight sm:leading-snug line-clamp-2 break-words transition-colors text-slate-900 group-hover/cat:text-blue-600">
                  {cat.name}
                </span>
              </div>
            </button>
          );
        })}
        </div>

        {/* Right Navigation Arrow (Only rendered when scrollable) */}
        {canScroll && (
          <button
            onClick={() => scrollCategories('next')}
            className="absolute -right-2 sm:-right-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white border border-slate-200/90 text-slate-700 hover:text-blue-600 hover:border-blue-400 hover:bg-blue-50/50 shadow-md flex items-center justify-center transition-all cursor-pointer active:scale-95"
            aria-label="Next categories"
            title="Scroll Right"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}
      </div>
    </section>
  );
};
