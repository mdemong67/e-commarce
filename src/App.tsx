import React, { useState, useEffect, useRef } from 'react';
import { useShop } from './context/ShopContext';
import { Header } from './components/header/Header';
import { TopBar } from './components/header/TopBar';
import { Navbar } from './components/header/Navbar';
import { MobileNav } from './components/header/MobileNav';
import { HeroCarousel } from './components/home/HeroCarousel';
import { TrustFeatures } from './components/home/TrustFeatures';
import { FlashSaleSection } from './components/home/FlashSaleSection';
import { ShopByCategorySection } from './components/home/ShopByCategorySection';
import { RealCustomerReviews } from './components/home/RealCustomerReviews';
import { ProductCard } from './components/product/ProductCard';
import { QuickViewModal } from './components/product/QuickViewModal';
import { CartDrawer } from './components/cart/CartDrawer';
import { AuthModal } from './components/customer/AuthModal';
import { ToastContainer } from './components/common/Toast';
import { TrackingScripts } from './components/common/TrackingScripts';
import { FooterPaymentBadges } from './components/common/PaymentIcons';
import { sanitizeOptionalSocialUrl } from './utils/socialValidation';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LiveChatWidget } from './components/common/LiveChatWidget';
import { WelcomePopup } from './components/common/WelcomePopup';
import { motion } from 'motion/react';

import { lazyWithRetry } from './utils/lazyWithRetry';

// Lazy-loaded views with automatic chunk recovery
const ShopPage = lazyWithRetry(() => import('./components/product/ShopPage').then(m => ({ default: m.ShopPage })), 'ShopPage');
const ProductDetailPage = lazyWithRetry(() => import('./components/product/ProductDetailPage').then(m => ({ default: m.ProductDetailPage })), 'ProductDetailPage');
const CheckoutPage = lazyWithRetry(() => import('./components/checkout/CheckoutPage').then(m => ({ default: m.CheckoutPage })), 'CheckoutPage');
const CartPage = lazyWithRetry(() => import('./components/cart/CartPage').then(m => ({ default: m.CartPage })), 'CartPage');
const OrderSuccessPage = lazyWithRetry(() => import('./components/checkout/OrderSuccessPage').then(m => ({ default: m.OrderSuccessPage })), 'OrderSuccessPage');
const OrderTrackingPage = lazyWithRetry(() => import('./components/tracking/OrderTrackingPage').then(m => ({ default: m.OrderTrackingPage })), 'OrderTrackingPage');
const CustomerDashboard = lazyWithRetry(() => import('./components/customer/CustomerDashboard').then(m => ({ default: m.CustomerDashboard })), 'CustomerDashboard');
const AdminLayout = lazyWithRetry(() => import('./components/admin/AdminLayout').then(m => ({ default: m.AdminLayout })), 'AdminLayout');
const AboutPage = lazyWithRetry(() => import('./components/common/AboutPage').then(m => ({ default: m.AboutPage })), 'AboutPage');
const ContactPage = lazyWithRetry(() => import('./components/common/ContactPage').then(m => ({ default: m.ContactPage })), 'ContactPage');
const AuthPage = lazyWithRetry(() => import('./components/auth/AuthPage').then(m => ({ default: m.AuthPage })), 'AuthPage');
const ResetPasswordPage = lazyWithRetry(() => import('./components/auth/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })), 'ResetPasswordPage');
const PolicyPage = lazyWithRetry(() => import('./components/common/PolicyPage').then(m => ({ default: m.PolicyPage })), 'PolicyPage');
import {
  LayoutGrid,
  Sparkles,
  Zap,
  Flame,
  Award,
  ArrowRight,
  ShieldCheck,
  Truck,
  RotateCcw,
  PhoneCall,
  Mail,
  MapPin,
  Heart,
  Instagram,
  CreditCard,
} from 'lucide-react';

export default App;
export function App() {
  const {
    activeTab,
    setActiveTab,
    products,
    setFilterState,
    filterState,
    categories,
    settings,
    loading,
    navigateToCategory,
    navigateToCollection,
  } = useShop();

  const [placedOrderId, setPlacedOrderId] = useState<string | null>(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      return (
        urlParams.get('id') ||
        urlParams.get('orderId') ||
        sessionStorage.getItem('uniqdrop_last_order_id') ||
        localStorage.getItem('uniqdrop_last_order_id') ||
        null
      );
    } catch {
      return null;
    }
  });
  const [featuredTab, setFeaturedTab] = useState<'all' | 'trending' | 'bestseller'>('all');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [footerLogoError, setFooterLogoError] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const prevTabRef = useRef(activeTab);

  useEffect(() => {
    setFooterLogoError(false);
  }, [settings?.logoUrl, settings?.footerLogoUrl]);

  // Disable browser automatic scroll restoration so page reloads/navigations start from top
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    // Clean up cache-busting `_v` query parameter silently from address bar if present
    if (typeof window !== 'undefined' && window.location.search.includes('_v=')) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('_v');
        const cleanUrl = url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : '') + url.hash;
        window.history.replaceState({}, document.title, cleanUrl);
      } catch { }
    }
  }, []);

  // Auto scroll to top on user tab transition (only when tab actually changes)
  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [activeTab]);

  useEffect(() => {
    // Fast dismiss for returning users with cached products; on brand new devices, allow database hydration to complete without flashing deleted products
    const hasCachedProducts = typeof window !== 'undefined' && Boolean(localStorage.getItem('uniqdrop_products'));
    const maxWait = hasCachedProducts ? 400 : 1800;

    const maxTimer = setTimeout(() => {
      setShowSplash(false);
    }, maxWait);

    if (!loading) {
      const timer = setTimeout(() => setShowSplash(false), 150);
      return () => {
        clearTimeout(timer);
        clearTimeout(maxTimer);
      };
    }
    return () => clearTimeout(maxTimer);
  }, [loading]);

  // Synchronize document.title & SEO meta tags across page navigation
  React.useEffect(() => {
    const store = settings?.storeName || 'UniqDrop';
    const tagline = settings?.tagline?.trim() || 'Discover Something Unique';
    let newTitle = '';
    let newDesc = '';

    switch (activeTab) {
      case 'home':
        newTitle = `${store} – ${tagline}`;
        newDesc = `Discover unique & trending gadgets, tech accessories, and lifestyle products at ${store} Bangladesh. Fast delivery & verified quality.`;
        break;
      case 'about':
        newTitle = `About Us - ${store} Bangladesh`;
        newDesc = `Learn more about ${store} Bangladesh - your trusted online destination for innovative gadgets and lifestyle essentials.`;
        break;
      case 'contact':
        newTitle = `Contact Us - ${store} Bangladesh`;
        newDesc = `Get in touch with ${store} Bangladesh for order inquiries, support, and questions. Fast customer service.`;
        break;
      case 'replacement-policy':
        newTitle = `Replacement Policy - ${store} Bangladesh`;
        newDesc = `Read the official 7-Day Replacement Policy of ${store} Bangladesh. Easy 1-to-1 replacement for manufacturing defects.`;
        break;
      case 'shipping-delivery':
        newTitle = `Shipping & Delivery - ${store} Bangladesh`;
        newDesc = `Learn about delivery charges, express shipping timelines, and cash on delivery across Bangladesh at ${store}.`;
        break;
      case 'privacy-policy':
        newTitle = `Privacy Policy - ${store} Bangladesh`;
        newDesc = `Learn how ${store} protects customer privacy, order information, and payment transactions.`;
        break;
      case 'terms-conditions':
        newTitle = `Terms & Conditions - ${store} Bangladesh`;
        newDesc = `Official Terms & Conditions and customer shopping guidelines for ${store} Bangladesh.`;
        break;
      case 'refund-policy':
        newTitle = `Refund Policy - ${store} Bangladesh`;
        newDesc = `Understand ${store} refund terms, bKash/Nagad refund timelines, and order cancellation guidelines.`;
        break;
      case 'tracking':
        newTitle = `Track Order - ${store} Bangladesh`;
        newDesc = `Track your order status real-time with your tracking number at ${store} Bangladesh.`;
        break;
      case 'checkout':
        newTitle = `Checkout - ${store} Bangladesh`;
        newDesc = `Fast and secure checkout with cash on delivery at ${store} Bangladesh.`;
        break;
      case 'order-success':
        newTitle = `Order Confirmed - ${store} Bangladesh`;
        newDesc = `Thank you for your order at ${store} Bangladesh.`;
        break;
      case 'account':
      case 'customer':
      case 'profile':
      case 'settings':
        newTitle = `My Account & Orders - ${store} Bangladesh`;
        newDesc = `Manage your orders, account settings, and wishlist at ${store} Bangladesh.`;
        break;
      case 'wishlist':
        newTitle = `My Wishlist - ${store} Bangladesh`;
        newDesc = `View and manage your wishlist at ${store} Bangladesh.`;
        break;
      case 'login':
        newTitle = `Sign In - ${store} Bangladesh`;
        newDesc = `Sign in to your ${store} account to track orders, manage your wishlist, and checkout faster.`;
        break;
      case 'reset-password':
        newTitle = `Reset Password - ${store} Bangladesh`;
        newDesc = `Reset your ${store} customer account password securely.`;
        break;
      case 'register':
      case 'signup':
        newTitle = `Create Account - ${store} Bangladesh`;
        newDesc = `Create an account with ${store} Bangladesh to enjoy member benefits, quick checkout, and fast order delivery.`;
        break;
      case 'admin':
      case 'shop':
      case 'product-detail':
        // These views handle their own specific and granular dynamic titles
        return;
      default:
        newTitle = `${store} – ${tagline}`;
        newDesc = `Discover unique & trending gadgets, tech accessories, and lifestyle products at ${store} Bangladesh.`;
        break;
    }

    if (newTitle) {
      document.title = newTitle;
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute('content', newTitle);
      const metaTitle = document.querySelector('meta[name="title"]');
      if (metaTitle) metaTitle.setAttribute('content', newTitle);
    }
    if (newDesc) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) metaDesc.setAttribute('content', newDesc);
      const ogDesc = document.querySelector('meta[property="og:description"]');
      if (ogDesc) ogDesc.setAttribute('content', newDesc);
    }
  }, [activeTab, settings?.storeName, settings?.tagline]);

  // Synchronize custom favicon via dedicated <link> without mutating static PNG/apple-touch-icon tags (BI-10)
  React.useEffect(() => {
    const customUrl = settings?.faviconUrl?.trim() || '';
    const existingCustom = document.getElementById('uniqdrop-custom-favicon') as HTMLLinkElement | null;
    if (!customUrl) {
      if (existingCustom) existingCustom.remove();
      return;
    }
    const linkEl = existingCustom || document.createElement('link');
    linkEl.id = 'uniqdrop-custom-favicon';
    linkEl.rel = 'icon';
    linkEl.href = customUrl;
    if (!existingCustom && document.head) {
      document.head.appendChild(linkEl);
    }
  }, [settings?.faviconUrl]);

  const handleOrderSuccess = (orderId: string) => {
    setPlacedOrderId(orderId);
    try {
      sessionStorage.setItem('uniqdrop_last_order_id', orderId);
      localStorage.setItem('uniqdrop_last_order_id', orderId);
      const url = new URL(window.location.href);
      url.pathname = '/order-success';
      url.searchParams.set('id', orderId);
      window.history.pushState({}, '', url.toString());
    } catch { }
    setActiveTab('order-success');
  };

  const activeCatalogProducts = React.useMemo(
    () =>
      Array.isArray(products)
        ? products.filter((p) => p && !p.isDeleted && (p.productStatus || 'active') === 'active')
        : [],
    [products]
  );

  // Filter & prioritize featured products first for homepage grid
  const homepageProducts = React.useMemo(() => {
    let list = activeCatalogProducts;
    if (filterState?.category && filterState.category !== 'All' && filterState.category !== 'all') {
      const filterCat = filterState.category.toLowerCase().trim();
      const selectedCat = Array.isArray(categories)
        ? categories.find(
            (c) =>
              c &&
              ((c.slug && c.slug.toLowerCase().trim() === filterCat) ||
                (c.name && c.name.toLowerCase().trim() === filterCat))
          )
        : null;

      list = list.filter((p) => {
        const pCat = (p.category || '').toLowerCase().trim();
        if (pCat === filterCat) return true;
        if (selectedCat) {
          return (
            (selectedCat.name && pCat === selectedCat.name.toLowerCase().trim()) ||
            (selectedCat.slug && pCat === selectedCat.slug.toLowerCase().trim())
          );
        }
        return false;
      });
    }
    if (filterState?.priceRange && filterState.priceRange.length === 2) {
      const [minP, maxP] = filterState.priceRange;
      if (maxP > 0) {
        list = list.filter((p) => Number(p.salePrice) >= minP && Number(p.salePrice) <= maxP);
      }
    }
    if (featuredTab === 'trending') {
      list = list.filter((p) => p.isTrending);
    } else if (featuredTab === 'bestseller') {
      list = list.filter((p) => p.isBestSeller);
    }

    // Prioritize "Featured on Home" (isFeatured) products first, keeping displayOrder within each group
    return [...list].sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [activeCatalogProducts, categories, filterState?.category, filterState?.priceRange, featuredTab]);

  const logoSrc = settings?.logoUrl || '/uniqdrop_web.png';

  return (
    <div
      className={`min-h-screen min-h-[100dvh] flex flex-col font-sans antialiased selection:bg-blue-600 selection:text-white ${activeTab === 'admin' ? 'admin-theme-isolated' : 'storefront-theme-scope'}`}
      style={
        activeTab === 'admin'
          ? { backgroundColor: '#f8fafc', color: '#0f172a' }
          : {
              backgroundColor: 'var(--brand-page-bg, #f8fafc)',
              color: 'var(--brand-text, #0f172a)',
            }
      }
    >
      {/* Branded Startup Loading Screen (Layered Smooth Fade-Out) */}
      {showSplash && (
        <div
          className={`fixed inset-0 w-full z-50 flex flex-col items-center justify-center bg-white text-slate-900 p-4 transition-opacity duration-400 ease-out ${loading ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
        >
          <div className="flex flex-col items-center gap-1.5 -mt-6 sm:-mt-8">
            <div className="flex items-center justify-center p-0.5">
              <img
                src={logoSrc}
                alt={settings?.storeName || 'UniqDrop'}
                className="h-16 sm:h-18 w-auto max-w-[100px] object-contain"
                style={{ opacity: 1 }}
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  if (target.src !== window.location.origin + '/uniqdrop_web.png') {
                    target.src = '/uniqdrop_web.png';
                  }
                }}
              />
            </div>
            <h1 className="text-[19px] sm:text-[22px] font-bold text-slate-900 leading-tight" style={{ letterSpacing: '-0.01em' }}>
              {settings?.storeName ? (
                settings.storeName.toLowerCase() === 'uniqdrop' ? (
                  <span>Uniq<span className="text-blue-600 font-bold">Drop</span></span>
                ) : (
                  <span>{settings.storeName}</span>
                )
              ) : (
                <span>Uniq<span className="text-blue-600 font-bold">Drop</span></span>
              )}
            </h1>
            <div
              className="w-8 h-8 border-3 border-t-transparent rounded-full animate-spin mt-2.5"
              style={{
                borderColor: settings?.primaryColor || '#0160FD',
                borderTopColor: 'transparent',
              }}
            />
          </div>
        </div>
      )}

      {/* Dynamic Tracking Scripts (Meta Pixel, GA4, GTM, TikTok & Custom Scripts — storefront only) */}
      {activeTab !== 'admin' && <TrackingScripts />}

      {/* Toast Notifications */}
      <ToastContainer />

      {/* Global Modals & Drawers */}
      <QuickViewModal />
      <CartDrawer />
      <AuthModal />

      {/* Hide standard store header on Admin page for full focus */}
      {activeTab !== 'admin' && (
        <header
          className="sticky top-0 z-40"
          style={{
            backgroundColor: 'var(--brand-header-bg, #ffffff)',
            color: 'var(--brand-header-text, #0f172a)',
          }}
        >
          {settings?.showTopBar !== false && <TopBar />}
          <Header
            onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
            isMobileMenuOpen={isMobileMenuOpen}
          />
          <Navbar />
        </header>
      )}

      {/* Main View Router Content */}
      <main className="flex-1 pb-0">
        {/* 1. HOME VIEW */}
        {activeTab === 'home' && (
          <div className="pb-0">
            {settings?.appearanceSettings?.showHeroBanner !== false && <HeroCarousel />}
            <TrustFeatures />
            <FlashSaleSection />
            {settings?.appearanceSettings?.showCategories !== false && <ShopByCategorySection />}

            {/* Main Products Section */}
            <section id="products-section" className="max-w-[1320px] mx-auto px-3 sm:px-4 scroll-mt-24">
              <div className="w-full space-y-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3 sm:gap-4 border-b border-slate-200/90 pb-0">
                  <div className="pb-3 sm:pb-3.5">
                    <span className="text-xs font-semibold tracking-wider uppercase text-blue-600">
                      Handpicked Deals
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-0.5">
                      Trending & Viral Discoveries
                    </h1>
                  </div>

                  {/* Tab Switcher - Premium browser-like tabs with smooth center-outward animated line */}
                  <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full sm:w-auto overflow-x-auto no-scrollbar -mb-[1px]">
                    {[
                      {
                        id: 'all' as const,
                        label: 'All Products',
                        icon: LayoutGrid,
                        activeText: 'text-blue-700',
                        activeIcon: 'text-blue-600',
                        inactiveIcon: 'text-blue-500',
                        barColor: 'bg-blue-600',
                      },
                      {
                        id: 'trending' as const,
                        label: 'Trending',
                        icon: Flame,
                        activeText: 'text-rose-600',
                        activeIcon: 'text-rose-500 fill-rose-500',
                        inactiveIcon: 'text-rose-500',
                        barColor: 'bg-rose-500',
                      },
                      {
                        id: 'bestseller' as const,
                        label: 'Best Sellers',
                        icon: Award,
                        activeText: 'text-emerald-700',
                        activeIcon: 'text-emerald-600',
                        inactiveIcon: 'text-emerald-500',
                        barColor: 'bg-emerald-500',
                      },
                    ].map((tab) => {
                      const isActive = featuredTab === tab.id;
                      const IconComponent = tab.icon;

                      return (
                        <button
                          key={tab.id}
                          onClick={() => setFeaturedTab(tab.id)}
                          className={`relative flex items-center justify-center flex-1 sm:flex-initial min-w-[96px] sm:min-w-[126px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4.5 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive
                            ? 'bg-white text-slate-900 z-10'
                            : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/40'
                            }`}
                        >
                          <div className="flex items-center gap-1.5 sm:gap-2">
                            <IconComponent
                              className={`w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0 ${isActive ? tab.activeIcon : tab.inactiveIcon
                                }`}
                            />
                            <span
                              className={`text-[13px] sm:text-[14px] font-bold tracking-tight whitespace-nowrap ${isActive ? tab.activeText : 'text-slate-600'
                                }`}
                            >
                              {tab.label}
                            </span>
                          </div>

                          {/* Smooth horizontal line animation - absolutely positioned at bottom so text NEVER shifts */}
                          {isActive && (
                            <div className="absolute bottom-1 left-0 right-0 flex justify-center pointer-events-none">
                              <motion.span
                                key={`accent-line-${tab.id}`}
                                initial={{ scaleX: 0, opacity: 0 }}
                                animate={{ scaleX: 1, opacity: 1 }}
                                transition={{
                                  duration: 0.35,
                                  ease: [0.19, 1, 0.22, 1],
                                }}
                                style={{ originX: 0.5 }}
                                className={`h-[3px] sm:h-[3.5px] w-[58%] sm:w-[64%] max-w-[82px] rounded-full ${tab.barColor}`}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Product Grid - 14 items (7 full rows) on mobile, 15 items (5 cols x 3 rows) on desktop */}
                {loading && homepageProducts.length === 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-3.5">
                    {[...Array(10)].map((_, i) => (
                      <div
                        key={`home-skel-${i}`}
                        className="bg-white rounded-2xl border border-slate-100 p-2.5 sm:p-3 shadow-xs space-y-2.5 animate-pulse"
                      >
                        <div className="w-full aspect-square bg-slate-100 rounded-xl" />
                        <div className="h-2.5 bg-slate-100 rounded-md w-1/3" />
                        <div className="h-3.5 bg-slate-100 rounded-md w-4/5" />
                        <div className="flex items-center justify-between pt-1">
                          <div className="h-4 bg-slate-100 rounded-md w-1/2" />
                          <div className="h-7 w-7 bg-slate-100 rounded-lg" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : homepageProducts.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-3.5">
                    {homepageProducts.slice(0, 15).map((product, index) => (
                      <div key={product.id} className={index === 14 ? 'hidden sm:flex' : 'flex'}>
                        <ProductCard product={product} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
                    <p className="text-sm font-bold text-slate-700">
                      {featuredTab === 'trending'
                        ? 'No trending products available right now.'
                        : featuredTab === 'bestseller'
                        ? 'No best-selling products available right now.'
                        : 'No products found in this category.'}
                    </p>
                    <button
                      onClick={() => {
                        setFeaturedTab('all');
                        setFilterState((prev) => ({ ...prev, category: 'All' }));
                      }}
                      className="bg-blue-600 text-white px-4 py-2 rounded-lg text-xs font-bold cursor-pointer hover:bg-blue-700"
                    >
                      View All Products
                    </button>
                  </div>
                )}

                {/* View All / Active Collection CTA Button */}
                <div className="text-center pt-2">
                  <button
                    onClick={() => {
                      if (featuredTab === 'trending') {
                        navigateToCollection('top-trending');
                      } else if (featuredTab === 'bestseller') {
                        navigateToCollection('best-sellers');
                      } else {
                        navigateToCategory('All');
                      }
                    }}
                    style={{ backgroundColor: 'var(--brand-secondary, #0f172a)' }}
                    className="inline-flex items-center gap-2 hover:opacity-90 text-white font-extrabold px-8 py-3.5 rounded-xl transition-all shadow-md text-xs active:scale-95 cursor-pointer"
                  >
                    <span>
                      {featuredTab === 'trending'
                        ? `Explore All Trending Products (${homepageProducts.length} Items)`
                        : featuredTab === 'bestseller'
                        ? `Explore All Best Sellers (${homepageProducts.length} Items)`
                        : `Explore Full UniqDrop Catalog (${activeCatalogProducts.length} Items)`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>

            <RealCustomerReviews />
          </div>
        )}

        <ErrorBoundary>
          <React.Suspense fallback={<div className="min-h-[400px] flex items-center justify-center p-8"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div></div>}>
            {/* 2. SHOP CATALOG VIEW */}
            {activeTab === 'shop' && <ShopPage />}

            {/* PRODUCT DETAIL DEDICATED PAGE VIEW */}
            {activeTab === 'product-detail' && <ProductDetailPage />}

            {/* 3. CHECKOUT VIEW */}
            {activeTab === 'checkout' && (
              <CheckoutPage onOrderPlacedSuccess={handleOrderSuccess} />
            )}

            {/* DEDICATED VIEW CART PAGE */}
            {activeTab === 'cart' && <CartPage />}

            {/* 4. ORDER SUCCESS CONFIRMATION VIEW */}
            {activeTab === 'order-success' && (
              <OrderSuccessPage orderId={placedOrderId || undefined} />
            )}

            {/* 5. ORDER TRACKING VIEW */}
            {activeTab === 'tracking' && <OrderTrackingPage />}

            {/* 6. CUSTOMER DASHBOARD (Orders, Profile, Wishlist) */}
            {(activeTab === 'account' ||
              activeTab === 'customer' ||
              activeTab === 'profile' ||
              activeTab === 'settings' ||
              activeTab === 'wishlist') && (
                <CustomerDashboard
                  initialSubTab={
                    (() => {
                      try {
                        const params = new URLSearchParams(window.location.search);
                        const subParam = params.get('subtab') || params.get('section');
                        if (subParam && ['overview', 'orders', 'profile', 'settings', 'wishlist', 'addresses', 'tracking', 'support'].includes(subParam)) {
                          return subParam as any;
                        }
                        if (activeTab === 'wishlist') return 'wishlist';
                        if (activeTab === 'profile' || activeTab === 'settings') return 'settings';
                        const savedSub = sessionStorage.getItem('uniqdrop_customer_subtab');
                        if (savedSub && ['overview', 'orders', 'profile', 'settings', 'wishlist', 'addresses', 'tracking', 'support'].includes(savedSub)) {
                          return savedSub as any;
                        }
                      } catch {
                        // ignore
                      }
                      return 'overview';
                    })()
                  }
                />
              )}

            {/* 7. ABOUT US PAGE VIEW */}
            {activeTab === 'about' && <AboutPage />}

            {/* CONTACT US PAGE VIEW */}
            {activeTab === 'contact' && <ContactPage />}

            {/* CUSTOMER CARE POLICY PAGES */}
            {(activeTab === 'replacement-policy' ||
              activeTab === 'shipping-delivery' ||
              activeTab === 'privacy-policy' ||
              activeTab === 'terms-conditions' ||
              activeTab === 'refund-policy') && <PolicyPage />}

            {/* AUTH (LOGIN & REGISTER) PAGE VIEW */}
            {(activeTab === 'login' || activeTab === 'register' || activeTab === 'signup') && (
              <AuthPage />
            )}

            {/* RESET PASSWORD VIEW */}
            {activeTab === 'reset-password' && <ResetPasswordPage />}

            {/* 8. ADMIN PANEL VIEW */}
            {activeTab === 'admin' && <AdminLayout />}
          </React.Suspense>
        </ErrorBoundary>
      </main>

      {/* Global Footer (Storefront only) */}
      {activeTab !== 'admin' && (() => {
        const storeDisplayName = settings?.storeName || 'UniqDrop';
        const footerTagline = settings?.tagline?.trim() || 'Discover Something Unique';
        const fbHref = sanitizeOptionalSocialUrl(settings?.facebookUrl);
        const igHref = sanitizeOptionalSocialUrl(settings?.instagramUrl);
        const ytHref = sanitizeOptionalSocialUrl(settings?.youtubeUrl);
        const ttHref = sanitizeOptionalSocialUrl(settings?.tiktokUrl);
        const rawPhone = settings?.phone?.trim() || '+8801914575749';
        const telHref = `tel:${rawPhone.replace(/[^\d+]/g, '') || '+8801914575749'}`;
        const rawEmail = settings?.email?.trim() || 'support@uniqdrop.com';
        const handleFooterSpaClick = (e: React.MouseEvent<HTMLAnchorElement>, action: () => void) => {
          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
            e.preventDefault();
            action();
          }
        };

        return (
        <footer
          id="footer"
          className="border-t border-slate-800/60 pt-12 pb-4 sm:pb-5"
          style={{
            backgroundColor: 'var(--brand-footer-bg, #0b1120)',
            color: 'var(--brand-footer-text, #cbd5e1)',
          }}
        >
          <div className="max-w-[1320px] mx-auto px-3 sm:px-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 pb-10 border-b border-white/10 text-sm">
            {/* Brand Intro Column */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center gap-2.5">
                {(settings?.footerLogoUrl || settings?.logoUrl) && !footerLogoError && (
                  <img
                    src={settings?.footerLogoUrl || settings?.logoUrl}
                    alt={storeDisplayName}
                    className="h-9 sm:h-11 w-auto max-w-[70px] object-contain shrink-0"
                    onError={() => setFooterLogoError(true)}
                  />
                )}
                <div className="flex flex-col">
                  <span className="font-bold text-[20px] leading-none text-white" style={{ letterSpacing: '0.005em' }}>
                    {settings?.storeName ? (
                      settings.storeName.toLowerCase() === 'uniqdrop' ? (
                        <span>Uniq<span className="text-blue-500 font-bold">Drop</span></span>
                      ) : (
                        <span>{settings.storeName}</span>
                      )
                    ) : (
                      <span>Uniq<span className="text-blue-500 font-bold">Drop</span></span>
                    )}
                  </span>
                  <span className="text-[11px] sm:text-xs opacity-75 font-bold uppercase tracking-wider mt-1 md:mt-1.5">
                    {footerTagline}
                  </span>
                </div>
              </div>

              <p className="text-sm leading-relaxed max-w-sm opacity-90">
                {settings?.footerDescription?.trim() || "Bangladesh’s trusted destination for trending gadgets, smart home products, tech accessories, and unique gifts. Quality-verified, competitively priced, and delivered fast nationwide with Cash on Delivery."}
              </p>

              {(fbHref || igHref || ytHref || ttHref) && (
              <div className="flex items-center gap-3 pt-2">
                {fbHref && (
                  <a
                    href={fbHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${storeDisplayName} on Facebook`}
                    title="Facebook"
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-inherit hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M9 8H6v4h3v12h5V12h3.642L18 8h-4V6.333C14 5.374 14.5 5 15.5 5H18V0h-3.808C10.592 0 9 1.583 9 4.615V8z" />
                    </svg>
                  </a>
                )}
                {igHref && (
                  <a
                    href={igHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${storeDisplayName} on Instagram`}
                    title="Instagram"
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-inherit hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Instagram className="w-4 h-4" />
                  </a>
                )}
                {ytHref && (
                  <a
                    href={ytHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${storeDisplayName} on YouTube`}
                    title="YouTube"
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-inherit hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                    </svg>
                  </a>
                )}
                {ttHref && (
                  <a
                    href={ttHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${storeDisplayName} on TikTok`}
                    title="TikTok"
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-inherit hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M19.589 6.686a4.793 4.793 0 0 1-3.77-4.245V2h-3.445v13.672a2.896 2.896 0 0 1-2.901 2.87 2.897 2.897 0 0 1-2.892-2.87 2.896 2.896 0 0 1 2.892-2.87c.28 0 .546.046.797.126V9.457a6.294 6.294 0 0 0-.797-.052A6.337 6.337 0 0 0 3.13 15.742a6.337 6.337 0 0 0 6.342 6.342c3.503 0 6.342-2.839 6.342-6.342V8.374a8.196 8.196 0 0 0 4.887 1.589V6.518a4.832 4.832 0 0 1-1.112.168z" />
                    </svg>
                  </a>
                )}
              </div>
              )}
            </div>

            {/* Quick Links */}
            <div className="space-y-3">
              <h3 className="font-semibold text-white text-[15px] sm:text-base uppercase tracking-wider">
                Quick Navigation
              </h3>
              <ul className="space-y-2.5 text-sm opacity-90">
                <li>
                  <a
                    href="/shop"
                    onClick={(e) => handleFooterSpaClick(e, () => navigateToCategory('All'))}
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    All Products Catalog
                  </a>
                </li>
                <li>
                  <a
                    href="/shop?filter=flash-sale"
                    onClick={(e) => handleFooterSpaClick(e, () => navigateToCollection('flash-sale'))}
                    className="text-amber-500 hover:text-amber-400 font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                    <span>Flash Deals</span>
                  </a>
                </li>
                <li>
                  <a
                    href="/tracking"
                    onClick={(e) =>
                      handleFooterSpaClick(e, () => {
                        setActiveTab('tracking');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      })
                    }
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    Track Shipment Status
                  </a>
                </li>
                <li>
                  <a
                    href="/account"
                    onClick={(e) =>
                      handleFooterSpaClick(e, () => {
                        setActiveTab('account');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      })
                    }
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    Customer Account
                  </a>
                </li>
              </ul>
            </div>

            {/* Customer Care */}
            <div className="space-y-3">
              <h3 className="font-semibold text-white text-[15px] sm:text-base uppercase tracking-wider">
                Customer Care
              </h3>
              <ul className="space-y-2.5 text-sm opacity-90">
                <li>
                  <a
                    href="/replacement-policy"
                    onClick={(e) =>
                      handleFooterSpaClick(e, () => {
                        setActiveTab('replacement-policy');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      })
                    }
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    Replacement Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/shipping-delivery"
                    onClick={(e) =>
                      handleFooterSpaClick(e, () => {
                        setActiveTab('shipping-delivery');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      })
                    }
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    Shipping & Delivery
                  </a>
                </li>
                <li>
                  <a
                    href="/privacy-policy"
                    onClick={(e) =>
                      handleFooterSpaClick(e, () => {
                        setActiveTab('privacy-policy');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      })
                    }
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms-conditions"
                    onClick={(e) =>
                      handleFooterSpaClick(e, () => {
                        setActiveTab('terms-conditions');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      })
                    }
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    Terms & Conditions
                  </a>
                </li>
                <li>
                  <a
                    href="/refund-policy"
                    onClick={(e) =>
                      handleFooterSpaClick(e, () => {
                        setActiveTab('refund-policy');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      })
                    }
                    className="hover:text-blue-400 transition-colors cursor-pointer inline-block"
                  >
                    Refund Policy
                  </a>
                </li>
              </ul>
            </div>

            {/* Contact Info */}
            <div className="space-y-3">
              <h3 className="font-semibold text-white text-[15px] sm:text-base uppercase tracking-wider">
                Contact {storeDisplayName}
              </h3>
              <div className="space-y-2.5 text-sm opacity-90">
                <p className="flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-blue-500 shrink-0" />
                  <a href={telHref} className="font-medium text-inherit hover:text-white hover:underline transition-colors">
                    {rawPhone}
                  </a>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-blue-500 shrink-0" />
                  <a href={`mailto:${rawEmail}`} className="font-medium text-inherit hover:text-white hover:underline transition-colors">
                    {rawEmail}
                  </a>
                </p>
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                  <span>{settings?.address?.trim() || 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh'}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Payment Methods Section */}
          {(settings?.showPaymentMethods ?? true) && (
            <div className="max-w-[1320px] mx-auto px-3 sm:px-4 pt-8 pb-8 border-b border-white/10 flex flex-col items-center justify-center gap-3 text-center">
              <span className="text-xs sm:text-sm font-semibold uppercase tracking-wider opacity-90">
                Accepted Payment Methods
              </span>
              <FooterPaymentBadges />
            </div>
          )}

          {/* Copyright */}
          <div className="max-w-[1320px] mx-auto px-3 sm:px-4 pt-4 pb-2 mb-8 lg:mb-0">
            <div className="text-center flex items-center justify-center">
              <p className="text-[13px] sm:text-[14px] opacity-75 font-medium select-none tracking-normal">
                Copyright © {new Date().getFullYear()} | {storeDisplayName}
              </p>
            </div>
          </div>
        </footer>
        );
      })()}

      {/* Customer Storefront Floating Live Chat Widget */}
      {activeTab !== 'admin' && (typeof window === 'undefined' || !window.location.pathname.toLowerCase().includes('uniqdrop-admin')) && (
        <LiveChatWidget />
      )}

      {/* Customer Storefront Welcome Popup (Never shown on cart, checkout, or admin) */}
      {activeTab !== 'admin' &&
        activeTab !== 'checkout' &&
        activeTab !== 'cart' &&
        !window.location.pathname.toLowerCase().includes('uniqdrop-admin') &&
        !window.location.pathname.toLowerCase().includes('/checkout') &&
        !window.location.pathname.toLowerCase().includes('/cart') && (
          <WelcomePopup />
        )}

      {/* Mobile Navigation Drawer & Fixed Bottom Bar */}
      {activeTab !== 'admin' && !window.location.pathname.toLowerCase().includes('uniqdrop-admin') && (
        <MobileNav
          isOpen={isMobileMenuOpen}
          onClose={() => setIsMobileMenuOpen(false)}
        />
      )}
    </div>
  );
}
