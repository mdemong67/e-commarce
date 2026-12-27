import React, { useState, useRef, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { evaluateFlashSaleLifecycle } from '../../utils/flashSaleValidation';
import { getVisibleStorefrontCategories } from '../../utils/categoryValidation';
import {
  Menu,
  ChevronDown,
  ChevronRight,
  Zap,
  Truck,
  PhoneCall,
  Layers,
} from 'lucide-react';

// Speech Bubble Info Icon matching user design
const SpeechInfoIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" />
    <path d="M12 11.5v4.5" />
    <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const Navbar: React.FC = () => {
  const { categories, products, settings, activeTab, setActiveTab, filterState, navigateToCategory, navigateToCollection } = useShop();
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [flashNavVisible, setFlashNavVisible] = useState<boolean>(
    () => evaluateFlashSaleLifecycle(settings).shouldDisplayOnStorefront
  );
  const hasActiveFlashProducts = (products || []).some((p) => !p.isDeleted && p.isFlashSale);

  useEffect(() => {
    const checkFlash = () => {
      setFlashNavVisible(evaluateFlashSaleLifecycle(settings).shouldDisplayOnStorefront);
    };
    checkFlash();
    const timer = setInterval(checkFlash, 15000);
    return () => clearInterval(timer);
  }, [
    settings?.flashSaleActive,
    settings?.flashSaleStartTime,
    settings?.flashSaleEndTime,
    settings?.flashSaleAutoHideOnExpiry,
  ]);
  const categoryMenuRef = useRef<HTMLDivElement>(null);
  const enterTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const leaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = () => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    // Smooth hover-intent delay so menu doesn't pop open abruptly on casual mouse movement
    enterTimeoutRef.current = setTimeout(() => {
      setIsCategoryOpen(true);
    }, 120);
  };

  const handleMouseLeave = () => {
    if (enterTimeoutRef.current) {
      clearTimeout(enterTimeoutRef.current);
      enterTimeoutRef.current = null;
    }
    leaveTimeoutRef.current = setTimeout(() => {
      setIsCategoryOpen(false);
    }, 180);
  };

  const handleToggleClick = () => {
    if (enterTimeoutRef.current) clearTimeout(enterTimeoutRef.current);
    if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
    setIsCategoryOpen((prev) => !prev);
  };

  useEffect(() => {
    return () => {
      if (enterTimeoutRef.current) clearTimeout(enterTimeoutRef.current);
      if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
    };
  }, []);

  // Close category dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (categoryMenuRef.current && !categoryMenuRef.current.contains(e.target as Node)) {
        setIsCategoryOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const handleCategoryNav = (catName: string) => {
    navigateToCategory(catName);
    setIsCategoryOpen(false);
  };

  const handleFilterNav = (filterKey: 'onlyFlashSale' | 'onlyTrending' | 'onlyBestSeller') => {
    if (filterKey === 'onlyTrending') {
      navigateToCollection('top-trending');
    } else if (filterKey === 'onlyBestSeller') {
      navigateToCollection('best-sellers');
    } else if (filterKey === 'onlyFlashSale') {
      navigateToCollection('flash-sale');
    }
    setIsCategoryOpen(false);
  };

  const isHomeActive = activeTab === 'home';

  const isShopDefaultActive =
    activeTab === 'shop' &&
    !filterState.onlyFlashSale &&
    !filterState.onlyTrending &&
    !filterState.onlyBestSeller &&
    (!filterState.category ||
      filterState.category.toLowerCase() === 'all' ||
      filterState.category === '');

  const isTrendingActive = activeTab === 'shop' && filterState.onlyTrending;
  const isBestSellerActive = activeTab === 'shop' && filterState.onlyBestSeller;
  const isFlashSaleActive = activeTab === 'shop' && filterState.onlyFlashSale;

  const validCategories = React.useMemo(
    () => getVisibleStorefrontCategories(categories),
    [categories]
  );

  return (
    <nav
      className="hidden lg:block border-t border-b border-slate-200/80 font-sans text-[14px] h-[40px] relative z-40 antialiased transition-colors"
      style={{
        backgroundColor: 'var(--brand-header-bg, #ffffff)',
        color: 'var(--brand-header-text, #0f172a)',
      }}
    >
      <div className="max-w-[1320px] mx-auto px-3 sm:px-4 h-full flex items-center justify-between">
        {/* Left Side: Browse Categories Button + Main Navigation Links */}
        <div className="flex items-center gap-5 xl:gap-8 h-full">
          {/* Browse Categories Dropdown Trigger (Hover & Click Supported) */}
          <div
            ref={categoryMenuRef}
            className="relative h-full flex items-center"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            <button
              onClick={handleToggleClick}
              className="w-64 h-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white px-4 rounded-t-2xl flex items-center justify-between font-semibold text-[14px] tracking-normal transition-colors cursor-pointer shrink-0 select-none antialiased"
              aria-expanded={isCategoryOpen}
              aria-label="Browse Categories"
            >
              <div className="flex items-center gap-2.5">
                {/* Pixel-aligned, razor-sharp 3-line hamburger icon */}
                <svg
                  className="w-[18px] h-[18px] shrink-0 text-white"
                  viewBox="0 0 16 16"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    d="M2 3.75H14M2 8H14M2 12.25H14"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="font-semibold text-white tracking-normal text-[14px]">Browse Categories</span>
              </div>
              <svg
                className={`w-4 h-4 shrink-0 text-white/95 transition-transform duration-200 ${
                  isCategoryOpen ? 'rotate-180' : ''
                }`}
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M3.5 6L8 10.5L12.5 6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {/* Categories Dropdown Menu with Smooth Hover Transition */}
            <div
              className={`absolute top-full left-0 w-64 bg-white rounded-b-2xl shadow-2xl border border-slate-200/90 py-2 z-50 transition-all duration-200 ease-out origin-top ${
                isCategoryOpen
                  ? 'opacity-100 visible translate-y-0 pointer-events-auto'
                  : 'opacity-0 invisible translate-y-2.5 pointer-events-none'
              }`}
            >
              <div className="max-h-[400px] overflow-y-auto py-1 scrollbar-thin scrollbar-thumb-slate-200">
                {validCategories.length > 0 ? (
                  validCategories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => handleCategoryNav(cat.name)}
                      className="w-full flex items-center justify-between px-4 py-2.5 text-[14px] font-semibold text-slate-800 hover:text-blue-600 hover:bg-blue-50/80 transition-all duration-150 text-left cursor-pointer group"
                    >
                      <span className="truncate group-hover:translate-x-1 transition-transform tracking-normal text-[14px]">
                        {cat.name}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all shrink-0" />
                    </button>
                  ))
                ) : (
                  <div className="px-4 py-3 text-xs text-slate-500 text-center">
                    No categories available
                  </div>
                )}
              </div>

              {/* View All Products Link */}
              <div className="pt-2 px-3 border-t border-slate-100 mt-1">
                <button
                  onClick={() => {
                    navigateToCategory('All');
                    setIsCategoryOpen(false);
                  }}
                  className="w-full py-2 text-center text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50/70 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>View All Products</span>
                </button>
              </div>
            </div>
          </div>

          {/* Navigation Links with Active Bottom Indicator matching reference */}
          <div className="flex items-center gap-5 xl:gap-8 h-full">
            {/* Home */}
            <button
              onClick={() => setActiveTab('home')}
              className={`h-full flex items-center text-[14px] transition-colors cursor-pointer shrink-0 relative group ${
                isHomeActive
                  ? 'text-blue-600 font-semibold'
                  : 'text-inherit hover:text-blue-600 font-semibold'
              }`}
            >
              <span className="relative py-1">
                Home
                <span
                  className={`absolute bottom-0 left-0 h-[2px] bg-blue-600 rounded-full transition-all duration-300 ease-out ${
                    isHomeActive ? 'w-full' : 'w-0 group-hover:w-full'
                  }`}
                />
              </span>
            </button>

            {/* Shop */}
            <button
              onClick={() => {
                navigateToCategory('All');
              }}
              className={`h-full flex items-center text-[14px] transition-colors cursor-pointer shrink-0 relative group ${
                isShopDefaultActive
                  ? 'text-blue-600 font-semibold'
                  : 'text-inherit hover:text-blue-600 font-semibold'
              }`}
            >
              <span className="relative py-1">
                Shop
                <span
                  className={`absolute bottom-0 left-0 h-[2px] bg-blue-600 rounded-full transition-all duration-300 ease-out ${
                    isShopDefaultActive ? 'w-full' : 'w-0 group-hover:w-full'
                  }`}
                />
              </span>
            </button>

            {/* Top Trending */}
            <button
              onClick={() => handleFilterNav('onlyTrending')}
              className={`h-full flex items-center text-[14px] transition-colors cursor-pointer shrink-0 relative group ${
                isTrendingActive
                  ? 'text-blue-600 font-semibold'
                  : 'text-inherit hover:text-blue-600 font-semibold'
              }`}
            >
              <span className="relative py-1">
                Top Trending
                <span
                  className={`absolute bottom-0 left-0 h-[2px] bg-blue-600 rounded-full transition-all duration-300 ease-out ${
                    isTrendingActive ? 'w-full' : 'w-0 group-hover:w-full'
                  }`}
                />
              </span>
            </button>

            {/* Best Sellers */}
            <button
              onClick={() => handleFilterNav('onlyBestSeller')}
              className={`h-full flex items-center text-[14px] transition-colors cursor-pointer shrink-0 relative group ${
                isBestSellerActive
                  ? 'text-blue-600 font-semibold'
                  : 'text-inherit hover:text-blue-600 font-semibold'
              }`}
            >
              <span className="relative py-1">
                Best Sellers
                <span
                  className={`absolute bottom-0 left-0 h-[2px] bg-blue-600 rounded-full transition-all duration-300 ease-out ${
                    isBestSellerActive ? 'w-full' : 'w-0 group-hover:w-full'
                  }`}
                />
              </span>
            </button>

            {/* Flash Sale */}
            {flashNavVisible && hasActiveFlashProducts && (
              <button
                onClick={() => handleFilterNav('onlyFlashSale')}
                className={`h-full flex items-center gap-1.5 text-[14px] transition-colors cursor-pointer shrink-0 relative group ${
                  isFlashSaleActive
                    ? 'text-amber-600 font-semibold'
                    : 'text-amber-600 hover:text-amber-700 font-semibold'
                }`}
              >
                <Zap className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />
                <span className="relative py-1">
                  Flash Sale
                  <span
                    className={`absolute bottom-0 left-0 h-[2px] bg-amber-600 rounded-full transition-all duration-300 ease-out ${
                      isFlashSaleActive ? 'w-full' : 'w-0 group-hover:w-full'
                    }`}
                  />
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Right Side: Informational & Tracking Quick Links */}
        <div className="flex items-center gap-5 xl:gap-8 h-full text-[14px]">
          <button
            onClick={() => setActiveTab('about')}
            className={`h-full flex items-center gap-1.5 text-[14px] transition-colors cursor-pointer relative group ${
              activeTab === 'about'
                ? 'text-blue-600 font-semibold'
                : 'text-inherit hover:text-blue-600 font-semibold'
            }`}
          >
            <SpeechInfoIcon
              className={`w-3.5 h-3.5 transition-all ${
                activeTab === 'about'
                  ? 'text-blue-600 opacity-100'
                  : 'opacity-70 group-hover:opacity-100 group-hover:text-blue-600'
              }`}
            />
            <span className="relative py-1">
              About Us
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-blue-600 rounded-full transition-all duration-300 ease-out ${
                  activeTab === 'about' ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </span>
          </button>

          <button
            onClick={() => setActiveTab('contact')}
            className={`h-full flex items-center gap-1.5 text-[14px] transition-colors font-semibold cursor-pointer relative group ${
              activeTab === 'contact'
                ? 'text-blue-600'
                : 'text-inherit hover:text-blue-600'
            }`}
          >
            <PhoneCall
              className={`w-3.5 h-3.5 transition-all ${
                activeTab === 'contact'
                  ? 'text-blue-600 opacity-100'
                  : 'opacity-70 group-hover:opacity-100 group-hover:text-blue-600'
              }`}
            />
            <span className="relative py-1">
              Contact Us
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-blue-600 rounded-full transition-all duration-300 ease-out ${
                  activeTab === 'contact' ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </span>
          </button>

          <button
            onClick={() => setActiveTab('tracking')}
            className={`h-full flex items-center gap-1.5 text-[14px] transition-colors cursor-pointer relative group ${
              activeTab === 'tracking'
                ? 'text-blue-600 font-semibold'
                : 'text-inherit hover:text-blue-600 font-semibold'
            }`}
          >
            <Truck
              className={`w-3.5 h-3.5 transition-all ${
                activeTab === 'tracking'
                  ? 'text-blue-600 opacity-100'
                  : 'opacity-70 group-hover:opacity-100 group-hover:text-blue-600'
              }`}
            />
            <span className="relative py-1">
              Track Order
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-blue-600 rounded-full transition-all duration-300 ease-out ${
                  activeTab === 'tracking' ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
};
