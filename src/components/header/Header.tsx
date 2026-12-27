import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useShop } from '../../context/ShopContext';
import { getCustomerRank } from '../../utils/customerRank';
import { SearchBar } from './SearchBar';
import {
  Search,
  ShoppingCart,
  Heart,
  User,
  Menu,
  X,
  Sparkles,
  Package,
  LogOut,
  ChevronDown,
  ChevronRight,
  Crown,
  Award,
  Shield,
  Settings,
  Home,
} from 'lucide-react';

interface HeaderProps {
  onToggleMobileMenu: () => void;
  isMobileMenuOpen: boolean;
}

export const Header: React.FC<HeaderProps> = ({ onToggleMobileMenu, isMobileMenuOpen }) => {
  const {
    cartCount,
    wishlist,
    setActiveTab,
    setIsCartOpen,
    user,
    logoutUser,
    setIsAuthModalOpen,
    settings,
    orders,
  } = useShop();

  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // Customer Orders Count & Rank for Dropdown Profile Header
  const myOrdersCount = useMemo(() => {
    if (!user) return 0;
    const userEmail = (user.email || '').trim().toLowerCase();
    const userPhoneClean = (user.phone || '').replace(/\D/g, '');
    const userPhoneDigits = new Set<string>();
    if (userPhoneClean.length >= 10) userPhoneDigits.add(userPhoneClean.slice(-10));
    if (Array.isArray(user.addresses)) {
      user.addresses.forEach((addr) => {
        const p = (addr.phone || '').replace(/\D/g, '');
        if (p.length >= 10) userPhoneDigits.add(p.slice(-10));
      });
    }

    return (orders || []).filter((o) => {
      if (o.customerId && user.id && o.customerId === user.id) return true;
      if (userEmail.length > 0 && o.customerEmail && o.customerEmail.trim().toLowerCase() === userEmail) return true;
      const orderPhoneClean = (o.customerPhone || o.shippingAddress?.phone || '').replace(/\D/g, '');
      if (orderPhoneClean.length >= 10 && userPhoneDigits.has(orderPhoneClean.slice(-10))) return true;
      return false;
    }).length;
  }, [user, orders]);

  const customerRank = getCustomerRank(myOrdersCount);
  const RankIcon = customerRank.tier === 'Gold' ? Crown : customerRank.tier === 'Silver' ? Award : Shield;

  useEffect(() => {
    setLogoError(false);
  }, [settings?.logoUrl]);

  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const handleLogout = () => {
    logoutUser();
    setShowUserDropdown(false);
  };

  return (
    <div
      className="border-b border-slate-200/80 lg:border-b-0 transition-colors"
      style={{
        backgroundColor: 'var(--brand-header-bg, #ffffff)',
        color: 'var(--brand-header-text, #0f172a)',
      }}
    >
      <div className="max-w-[1320px] mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2.5 sm:gap-6">
        {/* Mobile Hamburger Menu Toggle - Tech Jhuli Circle Design */}
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden w-[37px] h-[37px] rounded-full bg-white border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50 text-slate-800 flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95 shrink-0"
          aria-label="Toggle menu"
        >
          {isMobileMenuOpen ? (
            <X className="w-[18.5px] h-[18.5px] text-slate-800 stroke-[2.2]" />
          ) : (
            <Menu className="w-[18.5px] h-[18.5px] text-slate-800 stroke-[2.2]" />
          )}
        </button>

        {/* Brand Logo - Enhanced Prominent Sizing */}
        <button
          onClick={() => {
            setActiveTab('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2 text-left group shrink-0 cursor-pointer"
        >
          {settings?.logoUrl && !logoError ? (
            <img
              src={settings.logoUrl}
              alt={settings.storeName || 'UniqDrop'}
              className="h-[37px] sm:h-12 w-auto max-w-[96px] object-contain shrink-0 py-0.5"
              onError={() => setLogoError(true)}
            />
          ) : (
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-white" />
            </div>
          )}
          <span className="text-[20.5px] sm:text-[25px] font-extrabold flex items-center m-0 p-0 leading-tight tracking-tight" style={{ color: 'inherit' }}>
            {settings?.storeName ? (
              settings.storeName.toLowerCase() === 'uniqdrop' ? (
                <span>Uniq<span className="text-blue-600 font-extrabold">Drop</span></span>
              ) : (
                <span>{settings.storeName}</span>
              )
            ) : (
              <span>Uniq<span className="text-blue-600 font-extrabold">Drop</span></span>
            )}
          </span>
        </button>

        {/* Live Search Bar (Desktop) - Kept Clean & Preserved */}
        <div className="hidden md:block flex-1 max-w-xl lg:max-w-[560px] xl:max-w-[620px] mx-2 lg:mx-4 relative">
          <SearchBar variant="desktop" />
        </div>

        {/* Action Controls - Harmoniously Balanced Sizes */}
        <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
          {/* Mobile Search Toggle Button */}
          <button
            onClick={() => setIsMobileSearchOpen((prev) => !prev)}
            className={`md:hidden p-1.5 sm:p-2 rounded-xl transition-all cursor-pointer ${
              isMobileSearchOpen
                ? 'bg-blue-50 text-blue-600'
                : 'hover:text-blue-600 hover:bg-black/5'
            }`}
            style={isMobileSearchOpen ? undefined : { color: 'inherit' }}
            title="Search Products"
            aria-label="Toggle Search"
          >
            {isMobileSearchOpen ? <X className="w-[21.5px] h-[21.5px] sm:w-[22px] sm:h-[22px]" /> : <Search className="w-[21.5px] h-[21.5px] sm:w-[22px] sm:h-[22px]" />}
          </button>

          {/* Customer Account Button with Dropdown - Modern, Minimal & Premium Pill (Hidden on mobile as Account is in bottom nav) */}
          <div ref={userMenuRef} className="relative hidden md:block">
            {user ? (
              <button
                onClick={() => setShowUserDropdown(!showUserDropdown)}
                className={`flex items-center gap-2 sm:gap-2.5 pl-1.5 pr-3 sm:pr-3.5 py-1 sm:py-1.5 bg-white border ${showUserDropdown
                    ? 'border-blue-400 ring-2 ring-blue-50'
                    : 'border-slate-200/90 hover:border-blue-300'
                  } rounded-full transition-all cursor-pointer group`}
                title={user.name}
                aria-label={`Account menu for ${user.name}`}
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm sm:text-base shrink-0">
                  {user.name ? user.name.trim().charAt(0).toUpperCase() : 'U'}
                </div>
                <div className="hidden lg:block text-left min-w-0 max-w-[125px] xl:max-w-[155px]">
                  <p className="text-[13px] font-bold text-slate-800 truncate leading-tight">
                    {user.name}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 truncate leading-tight mt-0.5">
                    {user.phone || user.email || 'Customer'}
                  </p>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-blue-600 stroke-[2.5] ml-0.5 shrink-0 transition-transform duration-200 ${showUserDropdown ? 'rotate-180' : ''
                    }`}
                />
              </button>
            ) : (
              <button
                onClick={() => setActiveTab('login')}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border border-slate-200/90 hover:border-blue-400/80 hover:bg-blue-50/40 text-slate-700 hover:text-blue-600 flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95"
                title="Sign In or Account Login"
                aria-label="Sign In or Account Login"
              >
                <User className="w-[19px] h-[19px] sm:w-5 sm:h-5 stroke-[1.8]" />
              </button>
            )}

            {/* Account Quick Dropdown */}
            {user && showUserDropdown && (
              <div className="absolute top-full right-0 mt-2.5 w-[285px] sm:w-[295px] bg-white rounded-3xl shadow-2xl shadow-slate-300/60 border border-slate-100/90 p-3.5 z-50 animate-fade-in space-y-2.5">
                {/* Header Profile Box */}
                <div className="bg-[#f8faff] rounded-2xl p-3 border border-blue-50/80 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Circle Avatar with Status Dot */}
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xl shadow-xs">
                        {user.name ? user.name.trim().charAt(0).toUpperCase() : 'U'}
                      </div>
                      {/* Active Status Green Dot */}
                      <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full shadow-2xs" />
                    </div>

                    {/* User Name & Phone */}
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[14.5px] text-slate-900 truncate leading-tight">
                        {user.name}
                      </p>
                      <p className="text-xs text-slate-500 font-medium truncate leading-tight mt-1">
                        {user.phone || user.email || 'Customer Account'}
                      </p>
                    </div>
                  </div>

                  {/* Customer Rank Button */}
                  <button
                    onClick={() => {
                      sessionStorage.setItem('uniqdrop_customer_subtab', 'overview');
                      try {
                        window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'overview' }));
                      } catch {}
                      setActiveTab('account');
                      setShowUserDropdown(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full shrink-0 border text-[11px] font-bold transition-transform active:scale-95 cursor-pointer ${customerRank.badgeBg}`}
                    title={`Customer Rank: ${customerRank.name} (${customerRank.description})`}
                  >
                    <RankIcon className="w-3.5 h-3.5" />
                    <span>{customerRank.name}</span>
                  </button>
                </div>

                {/* Subtle Divider */}
                <div className="border-t border-slate-100/90 my-1" />

                {/* Navigation Menu Items */}
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      sessionStorage.setItem('uniqdrop_customer_subtab', 'overview');
                      try {
                        window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'overview' }));
                      } catch {}
                      setActiveTab('account');
                      setShowUserDropdown(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-all cursor-pointer group text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Home className="w-[19px] h-[19px] text-blue-600 stroke-[2] shrink-0" />
                      <span className="text-[13.5px] font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                        My Account
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>

                  <button
                    onClick={() => {
                      sessionStorage.setItem('uniqdrop_customer_subtab', 'orders');
                      try {
                        window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'orders' }));
                      } catch {}
                      setActiveTab('account');
                      setShowUserDropdown(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-all cursor-pointer group text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Package className="w-[19px] h-[19px] text-blue-600 stroke-[2] shrink-0" />
                      <span className="text-[13.5px] font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                        My Orders
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>

                  <button
                    onClick={() => {
                      sessionStorage.setItem('uniqdrop_customer_subtab', 'settings');
                      try {
                        window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'settings' }));
                      } catch {}
                      setActiveTab('profile');
                      setShowUserDropdown(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-all cursor-pointer group text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Settings className="w-[19px] h-[19px] text-blue-600 stroke-[2] shrink-0" />
                      <span className="text-[13.5px] font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                        Settings
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                </div>

                {/* Subtle Divider before Logout */}
                <div className="border-t border-slate-100/90 my-1.5" />

                {/* Logout Button */}
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-2.5 bg-rose-50/80 hover:bg-rose-100/90 text-rose-600 rounded-2xl transition-all cursor-pointer text-left"
                >
                  <LogOut className="w-[18px] h-[18px] text-rose-600 stroke-[2.2] shrink-0" />
                  <span className="text-[13.5px] font-bold text-rose-600">Log Out</span>
                </button>
              </div>
            )}
          </div>

          {/* Wishlist Button (Visible on Desktop) */}
          <button
            onClick={() => setActiveTab('wishlist')}
            className="hidden md:flex relative p-2.5 hover:text-rose-600 hover:bg-rose-50/80 rounded-xl transition-all cursor-pointer"
            style={{ color: 'inherit' }}
            title="Wishlist"
            aria-label="View Wishlist"
          >
            <Heart className="w-[22px] h-[22px]" />
            {wishlist.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center ring-2 ring-white">
                {wishlist.length}
              </span>
            )}
          </button>

          {/* Shopping Cart Button - Consistent Tech Jhuli Aesthetic Across Mobile & Desktop */}
          <button
            onClick={() => setIsCartOpen(true)}
            className="relative flex items-center justify-center w-[37px] h-[37px] sm:w-auto sm:h-[38px] sm:px-4 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 hover:border-slate-300 rounded-full transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
            title="Shopping Cart"
            aria-label="View Shopping Cart"
          >
            <ShoppingCart className="w-[18.5px] h-[18.5px] sm:w-[19px] sm:h-[19px] stroke-[2] text-slate-800" />
            <span className="hidden sm:inline font-semibold text-[13.5px] ml-2 tracking-wide text-slate-800">
              Cart
            </span>
            <span className="absolute -top-1.5 -right-1.5 bg-[#2563eb] text-white text-[9.5px] sm:text-[10px] font-bold w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full flex items-center justify-center ring-2 ring-white pointer-events-none">
              {cartCount}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Search Bar (Expandable via Navbar Search Icon) */}
      {isMobileSearchOpen && (
        <div className="md:hidden px-3 sm:px-4 pb-3 pt-2 border-t border-slate-200 bg-white">
          <SearchBar
            variant="mobile"
            autoFocus
            onSearchSubmitted={() => setIsMobileSearchOpen(false)}
          />
        </div>
      )}
    </div>
  );
};
