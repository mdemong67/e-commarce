import React from 'react';
import { useShop } from '../../context/ShopContext';
import { evaluateFlashSaleLifecycle } from '../../utils/flashSaleValidation';
import { getVisibleStorefrontCategories } from '../../utils/categoryValidation';
import {
  Home,
  Store,
  Heart,
  ShoppingCart,
  User,
  Sparkles,
  Zap,
  Flame,
  Award,
  ShieldCheck,
  X,
  ChevronRight,
  Compass,
} from 'lucide-react';

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ isOpen, onClose }) => {
  const {
    activeTab,
    setActiveTab,
    categories,
    products,
    cartCount,
    wishlist,
    setIsCartOpen,
    user,
    settings,
    navigateToCategory,
    navigateToCollection,
  } = useShop();

  const [logoError, setLogoError] = React.useState(false);

  const sortedCategories = React.useMemo(
    () => getVisibleStorefrontCategories(categories),
    [categories]
  );

  React.useEffect(() => {
    setLogoError(false);
  }, [settings?.logoUrl, settings?.footerLogoUrl]);

  const hasActiveFlashProducts = React.useMemo(
    () => (products || []).some((p) => !p.isDeleted && p.isFlashSale),
    [products]
  );
  const [flashNavVisible, setFlashNavVisible] = React.useState<boolean>(
    () => evaluateFlashSaleLifecycle(settings).shouldDisplayOnStorefront
  );
  React.useEffect(() => {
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

  const handleCategoryClick = (slug: string) => {
    navigateToCategory(slug);
    onClose();
  };

  const isHomeActive = activeTab === 'home';
  const isShopActive = activeTab === 'shop';
  const isAccountActive =
    activeTab === 'customer' ||
    activeTab === 'account' ||
    activeTab === 'login' ||
    activeTab === 'register' ||
    activeTab === 'profile';
  const isWishlistActive = activeTab === 'wishlist';

  const whatsappClean = React.useMemo(() => {
    const raw = (settings?.whatsapp || settings?.phone || '+8801730655679').replace(/\D/g, '');
    if (!raw.startsWith('88') && raw.length === 11) {
      return '88' + raw;
    }
    return raw || '8801730655679';
  }, [settings?.whatsapp, settings?.phone]);

  const whatsappUrl = `https://wa.me/${whatsappClean}?text=${encodeURIComponent(
    `Hello ${settings?.storeName || 'UniqDrop'}! I need some assistance.`
  )}`;

  if (
    activeTab === 'admin' ||
    (typeof window !== 'undefined' && window.location.pathname.toLowerCase().includes('uniqdrop-admin'))
  ) {
    return null;
  }

  return (
    <>
      {/* Drawer Overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/30 z-50 lg:hidden transition-opacity"
        />
      )}

      {/* Mobile Drawer Menu */}
      <div
        className={`fixed top-0 left-0 bottom-0 w-[72%] max-w-[280px] bg-white z-50 lg:hidden shadow-2xl transform transition-transform duration-300 ease-in-out flex flex-col ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Drawer Header */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-1.5">
            {(settings?.footerLogoUrl || settings?.logoUrl) && !logoError ? (
              <img
                src={settings?.footerLogoUrl || settings?.logoUrl}
                alt={settings?.storeName || 'UniqDrop'}
                className="h-8 sm:h-9 w-auto max-w-[60px] object-contain shrink-0"
                onError={() => setLogoError(true)}
              />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </div>
            )}
            <span className="font-bold text-[17px] leading-tight text-white" style={{ letterSpacing: '-0.01em' }}>
              {settings?.storeName ? (
                settings.storeName.toLowerCase() === 'uniqdrop' ? (
                  <span>Uniq<span className="text-blue-400 font-bold">Drop</span></span>
                ) : (
                  <span>{settings.storeName}</span>
                )
              ) : (
                <span>Uniq<span className="text-blue-400 font-bold">Drop</span></span>
              )}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-8">
          {/* Special Quick Highlights */}
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Discover
            </p>
            <button
              onClick={() => {
                navigateToCategory('All');
                onClose();
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl text-slate-900 hover:bg-slate-100 font-semibold text-sm cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Compass className="w-4 h-4 text-blue-600" />
                All Products
              </span>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </button>

            {flashNavVisible && hasActiveFlashProducts && (
              <button
                onClick={() => {
                  navigateToCollection('flash-sale');
                  onClose();
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-amber-600 bg-amber-50 hover:bg-amber-100 font-bold text-sm cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Zap className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />
                  Flash Sale
                </span>
                <span className="text-[10px] bg-amber-200 text-amber-950 font-extrabold px-2 py-0.5 rounded-full uppercase">
                  Hot
                </span>
              </button>
            )}

            <button
              onClick={() => {
                navigateToCollection('top-trending');
                onClose();
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl text-rose-950 bg-rose-50 hover:bg-rose-100 font-bold text-sm cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Flame className="w-4 h-4 text-rose-600 fill-rose-500" />
                Top Trending
              </span>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </button>

            <button
              onClick={() => {
                navigateToCollection('best-sellers');
                onClose();
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl text-emerald-950 bg-emerald-50 hover:bg-emerald-100 font-bold text-sm cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Award className="w-4 h-4 text-emerald-600" />
                Best Sellers
              </span>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </button>
          </div>

          {/* Categories List */}
          <div className="pt-2 space-y-1">
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Categories
            </p>
            {sortedCategories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => handleCategoryClick(cat.slug)}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-slate-900 hover:bg-slate-100 hover:text-blue-600 text-sm font-semibold transition-all cursor-pointer"
              >
                <span className="font-semibold text-slate-900">{cat.name}</span>
                <ChevronRight className="w-4 h-4 text-slate-500" />
              </button>
            ))}
          </div>

          {/* Static Pages Links with Horizontal Divider */}
          <div className="pt-3 border-t border-slate-200/90 space-y-1">
            <button
              onClick={() => {
                setActiveTab('tracking');
                onClose();
              }}
              className="w-full flex items-center gap-2.5 p-2 text-slate-900 hover:text-blue-600 text-sm font-semibold cursor-pointer rounded-lg hover:bg-slate-50 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Track Order
            </button>
            <button
              onClick={() => {
                setActiveTab('about');
                onClose();
              }}
              className="w-full flex items-center gap-2.5 p-2 text-slate-900 hover:text-blue-600 text-sm font-semibold cursor-pointer rounded-lg hover:bg-slate-50 transition-colors"
            >
              About Us
            </button>
            <button
              onClick={() => {
                setActiveTab('contact');
                onClose();
              }}
              className={`w-full flex items-center gap-2.5 p-2 text-sm font-semibold cursor-pointer rounded-lg transition-colors ${
                activeTab === 'contact' ? 'text-blue-600 font-bold bg-blue-50/60' : 'text-slate-900 hover:text-blue-600 hover:bg-slate-50'
              }`}
            >
              Contact Us
            </button>
          </div>
        </div>
      </div>

      {/* Fixed Bottom Navigation Bar (Mobile Only) */}
      <nav
        aria-label="Mobile Navigation Bar"
        className="fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] px-2 h-[62px] lg:hidden flex items-center"
      >
        <div className="grid grid-cols-5 items-center justify-items-center w-full max-w-md mx-auto">
          {/* 1. Home Button */}
          <button
            onClick={() => {
              setActiveTab('home');
            }}
            aria-label="Navigate to Home Page"
            className={`flex flex-col items-center justify-center w-full py-1 cursor-pointer select-none ${
              isHomeActive ? 'text-blue-600' : 'text-slate-800 hover:text-slate-950'
            }`}
          >
            <div className={`w-6 h-6 flex items-center justify-center origin-center transition-transform duration-200 ease-out ${isHomeActive ? 'scale-110' : 'scale-100'}`}>
              <Home className="w-5 h-5 stroke-2" />
            </div>
            <span className={`text-[11px] leading-tight tracking-tight mt-0.5 font-semibold transition-colors duration-200 ${isHomeActive ? 'text-blue-600' : 'text-slate-800'}`}>
              Home
            </span>
          </button>

          {/* 2. Shop Button */}
          <button
            onClick={() => {
              navigateToCategory('All');
            }}
            aria-label="Navigate to Shop Catalog"
            className={`flex flex-col items-center justify-center w-full py-1 cursor-pointer select-none ${
              isShopActive ? 'text-blue-600' : 'text-slate-800 hover:text-slate-950'
            }`}
          >
            <div className={`w-6 h-6 flex items-center justify-center origin-center transition-transform duration-200 ease-out ${isShopActive ? 'scale-110' : 'scale-100'}`}>
              <Store className="w-5 h-5 stroke-2" />
            </div>
            <span className={`text-[11px] leading-tight tracking-tight mt-0.5 font-semibold transition-colors duration-200 ${isShopActive ? 'text-blue-600' : 'text-slate-800'}`}>
              Shop
            </span>
          </button>

          {/* 3. Account Button (Centered) */}
          <button
            onClick={() => {
              if (user) {
                sessionStorage.setItem('uniqdrop_customer_subtab', 'overview');
                try {
                  const url = new URL(window.location.href);
                  url.pathname = '/account';
                  url.searchParams.delete('tab');
                  url.searchParams.set('subtab', 'overview');
                  window.history.pushState({}, '', url.toString());
                } catch {}
                try {
                  window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'overview' }));
                } catch {}
                setActiveTab('account');
              } else {
                setActiveTab('login');
              }
            }}
            aria-label={user ? 'View Account Dashboard' : 'Sign In or Login'}
            className={`flex flex-col items-center justify-center w-full py-1 cursor-pointer select-none ${
              isAccountActive ? 'text-blue-600' : 'text-slate-800 hover:text-slate-950'
            }`}
          >
            <div className={`w-6 h-6 flex items-center justify-center relative origin-center transition-transform duration-200 ease-out ${isAccountActive ? 'scale-110' : 'scale-100'}`}>
              <User className="w-5 h-5 stroke-2" />
            </div>
            <span className={`text-[11px] leading-tight tracking-tight mt-0.5 font-semibold transition-colors duration-200 ${isAccountActive ? 'text-blue-600' : 'text-slate-800'}`}>
              Account
            </span>
          </button>

          {/* 4. Wishlist Button */}
          <button
            onClick={() => {
              sessionStorage.setItem('uniqdrop_customer_subtab', 'wishlist');
              try {
                const url = new URL(window.location.href);
                url.pathname = '/account';
                url.searchParams.delete('tab');
                url.searchParams.set('subtab', 'wishlist');
                window.history.pushState({}, '', url.toString());
              } catch {}
              try {
                window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'wishlist' }));
              } catch {}
              setActiveTab('wishlist');
            }}
            aria-label="View Wishlist"
            className={`flex flex-col items-center justify-center w-full py-1 cursor-pointer select-none ${
              isWishlistActive ? 'text-blue-600' : 'text-slate-800 hover:text-slate-950'
            }`}
          >
            <div className={`w-6 h-6 flex items-center justify-center relative origin-center transition-transform duration-200 ease-out ${isWishlistActive ? 'scale-110' : 'scale-100'}`}>
              <Heart className="w-5 h-5 stroke-2" />
              {wishlist.length > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-rose-500 text-white text-[9px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center ring-2 ring-white shadow-xs pointer-events-none">
                  {wishlist.length}
                </span>
              )}
            </div>
            <span className={`text-[11px] leading-tight tracking-tight mt-0.5 font-semibold transition-colors duration-200 ${isWishlistActive ? 'text-blue-600' : 'text-slate-800'}`}>
              Wishlist
            </span>
          </button>

          {/* 5. WhatsApp Support Button */}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with us on WhatsApp"
            className="flex flex-col items-center justify-center w-full py-1 cursor-pointer select-none text-slate-800 hover:text-slate-950 active:scale-95 transition-all group"
          >
            <div className="w-6 h-6 flex items-center justify-center relative origin-center transition-transform duration-200 ease-out group-hover:scale-110">
              <svg
                className="w-5 h-5 stroke-2"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" />
                <path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" />
              </svg>
            </div>
            <span className="text-[11px] leading-tight tracking-tight mt-0.5 font-semibold text-slate-800 group-hover:text-slate-950 transition-colors duration-200">
              WhatsApp
            </span>
          </a>
        </div>
      </nav>
    </>
  );
};
