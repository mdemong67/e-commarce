import React, { useState, useMemo } from 'react';
import { useShop } from '../../context/ShopContext';
import { ProductCard } from '../product/ProductCard';
import { ItemVariantMeta } from '../common/ItemVariantMeta';
import {
  Home,
  User,
  Package,
  Heart,
  LogOut,
  Settings,
  MapPin,
  Truck,
  Phone,
  Mail,
  Edit3,
  Save,
  Plus,
  CheckCircle2,
  MessageSquare,
  Lock,
  ShoppingBag,
  ShoppingCart,
  Headphones,
  X,
  Sparkles,
  Download,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Crown,
  Award,
  Shield,
} from 'lucide-react';
import { Order, OrderStatus, ShippingAddress } from '../../types';
import { printOrderInvoice } from '../../utils/printInvoice';
import { getProductSlug } from '../../utils/slugify';
import { getCustomerRank } from '../../utils/customerRank';
import { getCustomerOrders, getCustomerTotalSpent } from '../../utils/customerStats';

interface CustomerDashboardProps {
  initialSubTab?: 'overview' | 'orders' | 'profile' | 'settings' | 'wishlist' | 'addresses' | 'tracking' | 'support';
}

export type CustomerSubTab = 'overview' | 'orders' | 'wishlist' | 'addresses' | 'tracking' | 'settings';

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({ initialSubTab = 'overview' }) => {
  const {
    user,
    logoutUser,
    orders,
    wishlist,
    products,
    setActiveTab,
    settings,
    showToast,
    updateUserProfile,
    registeredUsers,
    openProductDetail,
  } = useShop();

  const normalizeSubTab = (tab?: string): CustomerSubTab => {
    if (tab === 'overview' || tab === 'account') return 'overview';
    if (tab === 'orders') return 'orders';
    if (tab === 'wishlist') return 'wishlist';
    if (tab === 'addresses') return 'addresses';
    if (tab === 'tracking') return 'tracking';
    if (tab === 'settings' || tab === 'profile') return 'settings';
    if (tab === 'support') return 'overview';
    return 'overview';
  };

  const [activeSubTab, setActiveSubTab] = useState<CustomerSubTab>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlSub = (params.get('subtab') || params.get('section')) as string;
      if (urlSub) return normalizeSubTab(urlSub);
      if (initialSubTab) return normalizeSubTab(initialSubTab);
      const savedSub = sessionStorage.getItem('uniqdrop_customer_subtab');
      if (savedSub) return normalizeSubTab(savedSub);
    } catch {
      // ignore
    }
    return normalizeSubTab(initialSubTab);
  });

  const prevInitialRef = React.useRef(initialSubTab);
  React.useEffect(() => {
    if (initialSubTab && initialSubTab !== prevInitialRef.current) {
      prevInitialRef.current = initialSubTab;
      const normalized = normalizeSubTab(initialSubTab);
      setActiveSubTab(normalized);
      try {
        sessionStorage.setItem('uniqdrop_customer_subtab', normalized);
        sessionStorage.setItem('uniqdrop_active_tab', 'account');
        const url = new URL(window.location.href);
        url.pathname = '/account';
        url.searchParams.delete('tab');
        url.searchParams.set('subtab', normalized);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore
      }
    }
  }, [initialSubTab]);

  React.useEffect(() => {
    const handleSubTabEvent = (e?: Event) => {
      const customEvent = e as CustomEvent<string> | undefined;
      let targetSub = customEvent?.detail;
      if (!targetSub) {
        try {
          const params = new URLSearchParams(window.location.search);
          targetSub = params.get('subtab') || params.get('section') || sessionStorage.getItem('uniqdrop_customer_subtab') || 'overview';
        } catch {
          targetSub = 'overview';
        }
      }
      const normalized = normalizeSubTab(targetSub);
      setActiveSubTab(normalized);
      try {
        sessionStorage.setItem('uniqdrop_customer_subtab', normalized);
        const url = new URL(window.location.href);
        url.pathname = '/account';
        url.searchParams.delete('tab');
        url.searchParams.set('subtab', normalized);
        window.history.replaceState({}, '', url.toString());
      } catch { }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('uniqdrop_switch_customer_subtab', handleSubTabEvent);
    window.addEventListener('popstate', handleSubTabEvent);
    return () => {
      window.removeEventListener('uniqdrop_switch_customer_subtab', handleSubTabEvent);
      window.removeEventListener('popstate', handleSubTabEvent);
    };
  }, []);

  React.useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('subtab') !== activeSubTab || url.pathname !== '/account') {
        url.pathname = '/account';
        url.searchParams.delete('tab');
        url.searchParams.set('subtab', activeSubTab);
        window.history.replaceState({}, '', url.toString());
      }
    } catch { }
  }, [activeSubTab, user?.id]);

  const handleSelectSubTab = (tab: CustomerSubTab) => {
    setActiveSubTab(tab);
    try {
      sessionStorage.setItem('uniqdrop_customer_subtab', tab);
      sessionStorage.setItem('uniqdrop_active_tab', 'account');
      const url = new URL(window.location.href);
      url.pathname = '/account';
      url.searchParams.delete('tab');
      url.searchParams.set('subtab', tab);
      window.history.replaceState({}, '', url.toString());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      console.warn('Could not save customer subtab:', e);
    }
  };

  // Selected order for tracking / invoice modal
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [modalType, setModalType] = useState<'track' | 'invoice' | null>(null);

  // Profile Edit State
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  // Default Address State
  const defaultAddr = user?.addresses?.[0];
  const hasSavedAddress = Boolean(
    (defaultAddr && defaultAddr.address?.trim()) ||
    (user?.address && user.address.trim())
  );

  const [addressLine, setAddressLine] = useState(
    defaultAddr?.address || user?.address || ''
  );
  const [city, setCity] = useState(defaultAddr?.district || user?.district || '');
  const [thana, setThana] = useState(defaultAddr?.thana || user?.thana || '');
  const [isEditingAddress, setIsEditingAddress] = useState(false);

  // Collapsible Password Security Accordion & Saving States
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Sync edit state whenever user changes
  React.useEffect(() => {
    if (user) {
      setProfileName(user.name);
      setProfilePhone(user.phone || '');
      setProfileEmail(user.email || '');
      if (user.addresses && user.addresses.length > 0 && user.addresses[0]?.address?.trim()) {
        const addr = user.addresses[0];
        setAddressLine(addr.address || '');
        setCity(addr.district || '');
        setThana(addr.thana || '');
      } else if (user.address?.trim()) {
        setAddressLine(user.address);
        setCity(user.district || '');
        setThana(user.thana || '');
      } else {
        setAddressLine('');
        setCity('');
        setThana('');
      }
    }
  }, [user]);

  // Customer Orders Filter (shared helper ensures parity with Admin Customers view)
  const myOrders = useMemo(() => getCustomerOrders(user, orders), [orders, user]);

  const sortedOrders = useMemo(() => {
    return [...myOrders].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [myOrders]);

  // Open full tracker page with automatic order ID preselection
  const handleOpenFullTracker = (orderId?: string) => {
    const targetId = (orderId || sortedOrders[0]?.id || '').trim().replace(/^#/, '');
    if (targetId) {
      try {
        sessionStorage.setItem('uniqdrop_track_order_id', targetId);
      } catch { }
      try {
        const url = new URL(window.location.href);
        url.pathname = '/tracking';
        url.searchParams.set('id', targetId);
        window.history.pushState({}, '', url.toString());
      } catch { }
    }
    setActiveTab('tracking');
  };

  // Customer Stats (exclude Cancelled & Returned orders)
  const totalSpent = getCustomerTotalSpent(myOrders);

  // Filter Wishlisted Products (exclude soft-deleted or draft/archived products)
  const wishlistedProducts = products.filter(
    (p) =>
      p &&
      !p.isDeleted &&
      (!p.productStatus || p.productStatus === 'active') &&
      wishlist.includes(p.id)
  );

  // Save Profile Handler
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProfile) return;

    const cleanName = profileName.trim();
    const cleanEmail = profileEmail.trim().toLowerCase();
    const cleanPhone = profilePhone.trim();

    if (!cleanName) {
      showToast('Name cannot be empty', 'error');
      return;
    }
    if (cleanEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
      showToast('Please enter a valid email address', 'error');
      return;
    }
    if (cleanPhone) {
      const digits = cleanPhone.replace(/\D/g, '');
      if (digits.length !== 11 || !/^01[3-9]\d{8}$/.test(digits)) {
        showToast('Please enter a valid 11-digit Bangladeshi phone number (01XXXXXXXXX)', 'error');
        return;
      }
    }

    const updatedAddresses =
      Array.isArray(user?.addresses) && user.addresses.length > 0
        ? user.addresses.map((addr, i) =>
          i === 0
            ? {
              ...addr,
              fullName: cleanName,
              phone: cleanPhone || addr.phone || '',
              email: cleanEmail || addr.email || '',
            }
            : addr
        )
        : undefined;

    setIsSavingProfile(true);
    try {
      const success = await updateUserProfile({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        ...(updatedAddresses ? { addresses: updatedAddresses } : {}),
      });
      if (success) {
        setIsEditingProfile(false);
        showToast('Profile information updated successfully!', 'success');
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Save Address Handler
  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingAddress) return;
    if (!addressLine.trim()) {
      showToast('Address cannot be empty', 'error');
      return;
    }

    const newAddress: ShippingAddress = {
      fullName: user?.name || '',
      phone: user?.phone || '',
      email: user?.email || '',
      address: addressLine.trim(),
      district: city.trim(),
      thana: thana.trim(),
    };

    const existingExtra = Array.isArray(user?.addresses)
      ? user.addresses.slice(1).filter((a) => a && a.address && a.address.trim())
      : [];
    const updatedAddresses = [newAddress, ...existingExtra];

    setIsSavingAddress(true);
    try {
      const success = await updateUserProfile({
        addresses: updatedAddresses,
        address: addressLine.trim(),
        district: city.trim(),
        thana: thana.trim(),
      });

      if (success) {
        setIsEditingAddress(false);
        showToast('Delivery address saved successfully!', 'success');
      }
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleSetPrimaryAddress = async (targetIdx: number) => {
    if (!user?.addresses || targetIdx <= 0 || targetIdx >= user.addresses.length) return;
    const chosen = user.addresses[targetIdx];
    const reordered = [chosen, ...user.addresses.filter((_, i) => i !== targetIdx)];
    const success = await updateUserProfile({
      addresses: reordered,
      address: chosen.address || '',
      district: chosen.district || '',
      thana: chosen.thana || '',
    });
    if (success) {
      showToast('Primary delivery address updated!', 'success');
    }
  };

  const handleRemoveSavedAddress = async (targetIdx: number) => {
    if (!user?.addresses || targetIdx < 0 || targetIdx >= user.addresses.length) return;
    const updated = user.addresses.filter((_, i) => i !== targetIdx);
    const nextPrimary = updated[0];
    const success = await updateUserProfile({
      addresses: updated,
      address: nextPrimary?.address || '',
      district: nextPrimary?.district || '',
      thana: nextPrimary?.thana || '',
    });
    if (success) {
      showToast('Address removed from saved list.', 'info');
    }
  };

  // Password Update Handler
  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdatingPassword) return;
    if (!currentPassword.trim()) {
      showToast('Please enter your current password', 'error');
      return;
    }
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters long', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match', 'error');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const success = await updateUserProfile({}, newPassword, currentPassword);
      if (success) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setShowPasswordSection(false);
        showToast('Password updated successfully!', 'success');
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case 'Delivered':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Shipped':
      case 'Out for Delivery':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Cancelled':
      case 'Returned':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
  };

  // If Guest User
  if (!user) {
    if (activeSubTab === 'wishlist') {
      return (
        <div className="max-w-[1320px] mx-auto my-6 px-3 sm:px-4 space-y-6">
          <div className="bg-white rounded-2xl border border-blue-200 p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center font-bold border border-rose-100 shrink-0">
                <Heart className="w-6 h-6 fill-rose-500 text-rose-500" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900">My Saved Wishlist</h1>
                <p className="text-xs text-slate-500">
                  You have {wishlistedProducts.length} item{wishlistedProducts.length === 1 ? '' : 's'} saved in your wishlist.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('login')}
              className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <User className="w-3.5 h-3.5" />
              <span>Sign In to Sync</span>
            </button>
          </div>

          <div className="space-y-4">
            {wishlistedProducts.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-3.5">
                {wishlistedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-blue-200 p-10 text-center space-y-3 shadow-xs">
                <Heart className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="font-bold text-slate-900 text-base">Your Wishlist is Empty</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Click the heart icon on any product to save it here.
                </p>
                <button
                  onClick={() => setActiveTab('shop')}
                  className="bg-[#2563eb] text-white font-semibold px-6 py-2.5 rounded-xl text-xs cursor-pointer hover:bg-blue-700 shadow-xs"
                >
                  Browse Shop
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-[1320px] mx-auto my-6 sm:my-8 px-3 sm:px-4">
        <div className="max-w-md mx-auto my-6 sm:my-12 p-4 sm:p-8 bg-white rounded-2xl border border-blue-200 shadow-xs text-center space-y-4">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto border border-blue-100">
            <User className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900">Please Sign In / Register</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Sign in to view your orders, live tracking, addresses, and account details.
            </p>
          </div>
          <button
            onClick={() => setActiveTab('login')}
            className="w-full bg-[#2563eb] hover:bg-blue-700 text-white font-semibold py-3 rounded-xl text-xs shadow-xs transition-all cursor-pointer"
          >
            Sign In or Create Account
          </button>
        </div>
      </div>
    );
  }

  // Sidebar Menu Items
  const menuItems = [
    { id: 'overview' as CustomerSubTab, label: 'My Account', icon: Home },
    { id: 'orders' as CustomerSubTab, label: 'My Orders', icon: ShoppingBag, badge: myOrders.length > 0 ? myOrders.length : null },
    { id: 'wishlist' as CustomerSubTab, label: 'Wishlist', icon: Heart, badge: wishlistedProducts.length > 0 ? wishlistedProducts.length : null },
    { id: 'addresses' as CustomerSubTab, label: 'Addresses', icon: MapPin },
    { id: 'tracking' as CustomerSubTab, label: 'Track Order', icon: Truck },
    { id: 'settings' as CustomerSubTab, label: 'Settings', icon: Settings },
  ];

  return (
    <div className="max-w-[1320px] mx-auto my-4 sm:my-6 px-3 sm:px-4">
      {/* Mobile Top Navigation Horizontal Bar */}
      <div className="lg:hidden mb-4 overflow-x-auto scrollbar-none pb-1">
        <div className="flex items-center gap-1.5 min-w-max">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSubTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectSubTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${isActive
                  ? 'bg-[#2563eb] text-white shadow-xs'
                  : 'bg-white border border-blue-200 text-slate-700 hover:bg-blue-50/50'
                  }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{item.label}</span>
                {item.badge !== null && item.badge !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Sidebar (Desktop) */}
        <aside className="hidden lg:flex flex-col w-64 xl:w-72 shrink-0 space-y-6">
          {/* Navigation Card */}
          <div className="bg-white rounded-2xl border border-blue-200 p-3 shadow-xs space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSubTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectSubTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl transition-all cursor-pointer text-left text-[14px] relative ${isActive
                    ? 'bg-blue-50/90 text-blue-600 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Active Accent Indicator Bar */}
                    {isActive && (
                      <span className="w-1 h-6 bg-blue-600 rounded-r-full absolute left-0 top-1/2 -translate-y-1/2" />
                    )}
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-500'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== null && item.badge !== undefined && (
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Log Out Button */}
            <div className="pt-1.5 mt-1 border-t border-slate-100">
              <button
                onClick={() => logoutUser()}
                className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer text-left text-[14px] font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="w-[18px] h-[18px] text-slate-500 group-hover:text-rose-600 shrink-0" />
                <span>Log Out</span>
              </button>
            </div>
          </div>

          {/* Bottom Promotional Brand Card: Discover Something Unique */}
          <div className="bg-gradient-to-br from-blue-50/90 via-sky-50/60 to-blue-100/50 border border-blue-100/90 rounded-2xl p-5 sm:p-6 relative overflow-hidden shadow-2xs min-h-[195px] sm:min-h-[205px] flex flex-col justify-between group">
            {/* 3D Shopping Bag Floating Graphic with Drop Accent & Soft Ambient Glow */}
            <div className="absolute top-1.5 right-1 sm:right-2 w-24 h-24 sm:w-28 sm:h-28 pointer-events-none">
              {/* Soft ambient lighting bloom */}
              <div className="absolute inset-2 bg-blue-400/20 rounded-full blur-xl transform scale-90 pointer-events-none" />
              <img
                src="/shopping-bag-icon.png"
                alt="UniqDrop Shopping Bag"
                className="relative z-10 w-full h-full object-contain filter drop-shadow-[0_10px_22px_rgba(37,99,235,0.24)] select-none pointer-events-none transform group-hover:scale-105 transition-transform duration-300"
                loading="eager"
              />
            </div>

            <div className="relative z-10 pr-20 sm:pr-24 space-y-2 pt-1">
              <h4 className="font-bold text-slate-900 text-[18px] sm:text-[19px] leading-tight">
                Discover
                <br />
                Something Unique
              </h4>
              <p className="text-[13px] sm:text-[13.5px] text-slate-600 font-medium leading-relaxed">
                Shop smarter with
                <br />
                UniqDrop
              </p>
            </div>

            <div className="relative z-10 pt-3">
              <button
                onClick={() => setActiveTab('shop')}
                className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-blue-700 active:bg-blue-800 text-white text-[13px] font-semibold px-4.5 py-2.5 rounded-full shadow-xs cursor-pointer transition-all active:scale-98"
              >
                <span>Shop Now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 w-full space-y-5">
          {/* 1. SUBTAB: OVERVIEW (Exact Reference Image Redesign) */}
          {activeSubTab === 'overview' && (
            <div className="space-y-5 animate-fade-in">
              {/* Profile Header Banner Card */}
              <div className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 shadow-xs relative overflow-hidden">
                {/* Decorative Ambient Background Wave */}
                <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-blue-50/80 via-sky-50/30 to-transparent pointer-events-none rounded-r-2xl" />

                {/* Mobile / Tablet Logout Button in Right Corner */}
                <button
                  onClick={() => logoutUser()}
                  className="lg:hidden absolute top-4 right-4 sm:top-5 sm:right-6 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100/90 active:bg-rose-200/80 border border-rose-200/80 text-rose-600 transition-all cursor-pointer shadow-2xs active:scale-95"
                  title="Log Out"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-500" />
                  <span>Log Out</span>
                </button>

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Avatar & User Info */}
                  <div className="flex items-center gap-4 min-w-0 pr-24 sm:pr-0">
                    {/* Circle Avatar with Status Dot */}
                    <div className="relative shrink-0">
                      <div className="w-16 h-16 rounded-full bg-[#2563eb] text-white flex items-center justify-center font-bold text-2xl shadow-sm">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      {/* Active Online Indicator */}
                      <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full shadow-2xs" />
                    </div>

                    {/* Name and Phone */}
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-xl font-bold text-slate-900 tracking-tight leading-tight truncate">
                        {user.name}
                      </h2>
                      <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
                        {user.phone ? (
                          <>
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{user.phone}</span>
                          </>
                        ) : (
                          <>
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{user.email || 'Account Member'}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Edit Profile Button */}
                  <div className="shrink-0 self-start sm:self-center">
                    <button
                      onClick={() => handleSelectSubTab('settings')}
                      className="border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                      <span>Edit Profile</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 Stat / Metric Cards */}
              {(() => {
                const customerRank = getCustomerRank(myOrders.length);
                const RankIcon = customerRank.tier === 'Gold' ? Crown : customerRank.tier === 'Silver' ? Award : Shield;

                return (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                    {/* 1. Total Orders */}
                    <div
                      onClick={() => handleSelectSubTab('orders')}
                      className="bg-white rounded-2xl border border-blue-200 p-3 sm:p-5 shadow-xs flex items-center gap-2.5 sm:gap-4 relative hover:border-blue-400 transition-all cursor-pointer group"
                    >
                      <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-full bg-blue-50 border border-blue-100/80 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                        <ShoppingBag className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] sm:text-[13px] font-medium text-slate-500 block truncate">Total Orders</span>
                        <span className="text-lg sm:text-2xl font-bold text-slate-900 leading-tight block mt-0.5 truncate">
                          {myOrders.length}
                        </span>
                      </div>
                    </div>

                    {/* 2. Total Spent */}
                    <div
                      onClick={() => handleSelectSubTab('orders')}
                      className="bg-white rounded-2xl border border-blue-200 p-3 sm:p-5 shadow-xs flex items-center gap-2.5 sm:gap-4 relative hover:border-blue-400 transition-all cursor-pointer group"
                    >
                      <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-full bg-blue-50 border border-blue-100/80 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                        <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] sm:text-[13px] font-medium text-slate-500 block truncate">Total Spent</span>
                        <span className="text-lg sm:text-2xl font-bold text-slate-900 leading-tight block mt-0.5 truncate">
                          ৳{totalSpent.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* 3. Wishlist */}
                    <div
                      onClick={() => handleSelectSubTab('wishlist')}
                      className="bg-white rounded-2xl border border-blue-200 p-3 sm:p-5 shadow-xs flex items-center gap-2.5 sm:gap-4 relative hover:border-rose-300 transition-all cursor-pointer group"
                    >
                      <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-full bg-rose-50 border border-rose-100/80 text-rose-500 flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                        <Heart className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] sm:text-[13px] font-medium text-slate-500 block truncate">Wishlist</span>
                        <span className="text-lg sm:text-2xl font-bold text-slate-900 leading-tight block mt-0.5 truncate">
                          {wishlistedProducts.length}
                        </span>
                      </div>
                    </div>

                    {/* 4. Customer Rank */}
                    <div
                      onClick={() => handleSelectSubTab('settings')}
                      className="bg-white rounded-2xl border border-blue-200 p-3 sm:p-5 shadow-xs flex items-center gap-2.5 sm:gap-4 relative hover:border-amber-400 transition-all cursor-pointer group"
                    >
                      <div className={`w-10 h-10 sm:w-14 sm:h-14 rounded-full ${customerRank.iconBg} border ${customerRank.iconBorder} ${customerRank.iconText} flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform`}>
                        <RankIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] sm:text-[13px] font-medium text-slate-500 block truncate">Your Rank</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-bold border ${customerRank.badgeBg}`}>
                            <RankIcon className="w-3.5 h-3.5" />
                            <span>{customerRank.name}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Your Recent Orders Section (Single Latest Order) */}
              <div className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 shadow-xs space-y-4">
                {sortedOrders.length > 0 ? (
                  (() => {
                    const order = sortedOrders[0];
                    return (
                      <div className="space-y-4">
                        {/* Order Header: Title & Mobile Date on left, View all orders button on right */}
                        <div className="flex items-start sm:items-center justify-between gap-2.5 sm:gap-4">
                          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 border border-blue-100/80 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                              <Package className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                                Your Recent Orders
                              </h3>
                              {/* Mobile: Date placed directly underneath 'Your Recent Orders' text */}
                              <span className="text-[11px] text-slate-500 font-medium block sm:hidden mt-0.5 whitespace-nowrap">
                                Placed on{' '}
                                {new Date(order.createdAt).toLocaleDateString('en-GB', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                          </div>

                          {/* Top Right Corner / Right Side: View All Orders Button */}
                          <button
                            onClick={() => handleSelectSubTab('orders')}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 bg-white hover:bg-blue-50/70 border border-slate-200/90 hover:border-blue-200 px-3 sm:px-3.5 py-1.5 rounded-full transition-all cursor-pointer inline-flex items-center gap-1.5 shrink-0 shadow-2xs active:scale-98"
                          >
                            <span>View all orders</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Order Items: Strictly display only the single latest item/order card */}
                        <div className="space-y-3">
                          {order.items.slice(0, 1).map((item, idx) => {
                            const matchedProd = products.find(
                              (p) =>
                                (item.productId && p.id === item.productId) ||
                                (p.name && p.name.toLowerCase() === item.productName.toLowerCase())
                            );
                            const productSlug = matchedProd ? getProductSlug(matchedProd) : (item.productId || '');
                            const productUrl = productSlug ? `/product/${productSlug}` : '#';

                            const handleProductClick = (e: React.MouseEvent) => {
                              if (matchedProd) {
                                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                  e.preventDefault();
                                  openProductDetail(matchedProd);
                                }
                              } else if (item.productId) {
                                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                  e.preventDefault();
                                  const fallbackProd: any = {
                                    id: item.productId,
                                    name: item.productName,
                                    price: item.price,
                                    images: [item.image],
                                    category: 'General',
                                    stock: 10,
                                  };
                                  openProductDetail(fallbackProd);
                                }
                              }
                            };

                            return (
                              <div
                                key={`${order.id}-${idx}`}
                                className="group flex flex-col sm:grid sm:grid-cols-12 sm:items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-xl bg-slate-50/50 hover:bg-slate-50 border border-slate-200/60 transition-colors"
                              >
                                {/* 1. Left (Desktop Col 1-6): Thumbnail & Details */}
                                <div className="flex items-center gap-3.5 min-w-0 sm:col-span-6">
                                  {/* Clickable Product Thumbnail */}
                                  <a
                                    href={productUrl}
                                    onClick={handleProductClick}
                                    className="shrink-0 cursor-pointer"
                                    title={`View ${item.productName}`}
                                  >
                                    <img
                                      src={item.image || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e'}
                                      alt={item.productName}
                                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200/80 group-hover:border-blue-400 group-hover:scale-[1.02] transition-all shadow-2xs"
                                    />
                                  </a>

                                  {/* Title, Variant & Price */}
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <h4>
                                      <a
                                        href={productUrl}
                                        onClick={handleProductClick}
                                        className="font-semibold text-slate-900 hover:text-blue-600 text-sm leading-snug break-words transition-colors cursor-pointer block"
                                      >
                                        {item.productName}
                                      </a>
                                    </h4>

                                    {/* Variant / Color / Size matching Cart Drawer */}
                                    <ItemVariantMeta
                                      selectedVariant={item.selectedVariant}
                                      selectedVariation={item.selectedVariation}
                                      selectedColor={item.selectedColor}
                                      selectedSize={item.selectedSize}
                                      className="pt-0.5"
                                    />

                                    {/* Qty & Unit Price */}
                                    <div className="text-xs text-slate-500 font-medium pt-0.5">
                                      <span>Qty: <strong className="text-slate-700">{item.quantity}</strong></span>
                                      <span className="mx-1.5 text-slate-300">•</span>
                                      <span>Unit Price: <strong className="text-slate-700">৳{item.price.toLocaleString()}</strong></span>
                                    </div>
                                  </div>
                                </div>

                                {/* 2. Middle (Desktop Col 7-9): Order Status Badge & Date positioned in the middle */}
                                <div className="hidden sm:flex sm:col-span-3 flex-col items-center justify-center gap-1 text-center">
                                  <span
                                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 shrink-0 ${getStatusColor(
                                      order.orderStatus
                                    )}`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                    <span>{order.orderStatus}</span>
                                  </span>
                                  <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap">
                                    Placed on{' '}
                                    {new Date(order.createdAt).toLocaleDateString('en-GB', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </span>
                                </div>

                                {/* 3. Right (Desktop Col 10-12): Total Price */}
                                <div className="hidden sm:flex sm:col-span-3 flex-col items-end justify-center text-right pl-3">
                                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                                    Total
                                  </span>
                                  <span className="text-base font-bold text-blue-600 whitespace-nowrap leading-tight mt-0.5 block">
                                    ৳{(item.price * item.quantity).toLocaleString()}
                                  </span>
                                </div>

                                {/* 4. Bottom Row (Mobile Only): Order Status on Far Left, Total on Far Right */}
                                <div className="flex sm:hidden items-center justify-between gap-3 pt-2.5 border-t border-slate-200/60 pl-0">
                                  <span
                                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 shrink-0 ${getStatusColor(
                                      order.orderStatus
                                    )}`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                    <span>{order.orderStatus}</span>
                                  </span>

                                  <div className="flex items-center gap-1.5 text-right shrink-0">
                                    <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                                      Total:
                                    </span>
                                    <span className="text-sm font-bold text-blue-600 whitespace-nowrap leading-tight">
                                      ৳{(item.price * item.quantity).toLocaleString()}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {/* Subtle hint when order contains multiple items */}
                          {order.items.length > 1 && (
                            <div className="flex items-center justify-between pt-0.5 px-1">
                              <span className="text-xs text-slate-500 font-medium">
                                +{order.items.length - 1} more item{order.items.length - 1 > 1 ? 's' : ''} in this order
                              </span>
                              <button
                                onClick={() => handleSelectSubTab('orders')}
                                className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>View all in My Orders</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="text-center py-8 space-y-3 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    <Package className="w-10 h-10 text-slate-300 mx-auto" />
                    <div className="space-y-1">
                      <h4 className="font-bold text-slate-800 text-sm">No Recent Orders Found</h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Explore our trending catalog and place your first order today!
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('shop')}
                      className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs transition-colors cursor-pointer"
                    >
                      <span>Explore Catalog</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Need Help? Banner Card */}
              <div className="bg-gradient-to-r from-blue-50/90 via-sky-50/70 to-blue-100/50 border border-blue-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xs">
                {/* Left: Premium Support Headset Icon, Divider, Text */}
                <div className="flex items-center gap-3.5 sm:gap-4.5 w-full sm:w-auto">
                  <div className="relative shrink-0">
                    <svg
                      viewBox="0 0 100 100"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-12 h-12 sm:w-13 sm:h-13 drop-shadow-[0_4px_12px_rgba(37,99,235,0.28)] transition-transform duration-300 hover:scale-105"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="supportNeedHelpGrad" x1="12%" y1="10%" x2="88%" y2="92%">
                          <stop offset="0%" stopColor="#38bdf8" />
                          <stop offset="45%" stopColor="#2563eb" />
                          <stop offset="100%" stopColor="#1d4ed8" />
                        </linearGradient>
                      </defs>
                      {/* Base Gradient Circle */}
                      <circle cx="50" cy="50" r="48" fill="url(#supportNeedHelpGrad)" />

                      {/* Headband Arch */}
                      <path
                        d="M 31 45 C 31 23.5, 69 23.5, 69 45"
                        stroke="#ffffff"
                        strokeWidth="5.5"
                        strokeLinecap="round"
                        fill="none"
                      />

                      {/* Left Earcup */}
                      <path
                        d="M 35 43 C 23 43, 19 49, 19 57 C 19 65, 23 70, 35 70 Z"
                        fill="#ffffff"
                      />

                      {/* Right Earcup */}
                      <path
                        d="M 65 43 C 77 43, 81 49, 81 57 C 81 65, 77 70, 65 70 Z"
                        fill="#ffffff"
                      />

                      {/* Microphone Boom Arm */}
                      <path
                        d="M 65 67 C 65 75, 57 77, 51 76"
                        stroke="#ffffff"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        fill="none"
                      />

                      {/* Microphone Tip Ball */}
                      <circle cx="49" cy="76" r="4.5" fill="#ffffff" />
                    </svg>
                  </div>

                  <div className="hidden sm:block h-10 w-[1px] bg-blue-200/80 shrink-0" />

                  <div className="space-y-0.5">
                    <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">Need Help?</h4>
                    <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
                      Track your order, get support or explore more products.
                    </p>
                  </div>
                </div>

                {/* Right: Contact Support Button */}
                <a
                  href={`https://wa.me/${(settings?.whatsapp || '8801914575749').replace(
                    /[^0-9]/g,
                    ''
                  )}?text=Hi%20UniqDrop,%20I%20need%20help%20with%20my%20account%20or%20orders.`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full sm:w-auto text-center inline-flex items-center justify-center gap-2 bg-[#2563eb] hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap active:scale-98"
                >
                  <span>Contact Support</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* 2. SUBTAB: ORDERS (My Orders Full View) */}
          {activeSubTab === 'orders' && (
            <div className="space-y-4 animate-fade-in">
              {/* Full Orders List */}
              {sortedOrders.length > 0 ? (
                <div className="space-y-4">
                  {sortedOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-white rounded-2xl border border-blue-200 p-4 sm:p-5 shadow-xs space-y-4 hover:border-blue-400 transition-all"
                    >
                      {/* Order Top Summary Line */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 text-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                            <Package className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 text-sm block">#{order.id}</span>
                            <span className="text-[11px] text-slate-400 font-medium">
                              Placed on{' '}
                              {new Date(order.createdAt).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center">
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-full border inline-flex items-center gap-1 ${getStatusColor(
                              order.orderStatus
                            )}`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            <span>{order.orderStatus}</span>
                          </span>
                        </div>
                      </div>

                      {/* Items in this Order */}
                      <div className="space-y-3">
                        {order.items.map((item, idx) => {
                          const matchedProd = products.find(
                            (p) =>
                              (item.productId && p.id === item.productId) ||
                              (p.name && p.name.toLowerCase() === item.productName.toLowerCase())
                          );
                          const productSlug = matchedProd ? getProductSlug(matchedProd) : (item.productId || '');
                          const productUrl = productSlug ? `/product/${productSlug}` : '#';

                          const handleProductClick = (e: React.MouseEvent) => {
                            if (matchedProd) {
                              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                e.preventDefault();
                                openProductDetail(matchedProd);
                              }
                            } else if (item.productId) {
                              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                e.preventDefault();
                                const fallbackProd: any = {
                                  id: item.productId,
                                  name: item.productName,
                                  price: item.price,
                                  images: [item.image],
                                  category: 'General',
                                  stock: 10,
                                };
                                openProductDetail(fallbackProd);
                              }
                            }
                          };

                          return (
                            <div
                              key={idx}
                              className="flex items-start sm:items-center gap-3.5 sm:gap-4 bg-slate-50/70 hover:bg-slate-50 p-3 sm:p-3.5 rounded-xl border border-slate-200/60 transition-colors"
                            >
                              <a
                                href={productUrl}
                                onClick={handleProductClick}
                                className="shrink-0 cursor-pointer group"
                                title={`View ${item.productName}`}
                              >
                                <img
                                  src={item.image || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e'}
                                  alt={item.productName}
                                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200/80 group-hover:border-blue-400 group-hover:scale-[1.02] transition-all shadow-2xs mt-0.5 sm:mt-0"
                                />
                              </a>

                              <div className="flex-1 min-w-0 space-y-1">
                                <h4>
                                  <a
                                    href={productUrl}
                                    onClick={handleProductClick}
                                    className="font-semibold text-slate-900 hover:text-blue-600 text-sm leading-snug break-words transition-colors cursor-pointer block"
                                  >
                                    {item.productName}
                                  </a>
                                </h4>

                                <ItemVariantMeta
                                  selectedVariant={item.selectedVariant}
                                  selectedVariation={item.selectedVariation}
                                  selectedColor={item.selectedColor}
                                  selectedSize={item.selectedSize}
                                  className="pt-0.5"
                                />

                                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs sm:text-sm text-slate-600 font-medium">
                                  <span>
                                    Qty: <strong className="text-slate-800">{item.quantity}</strong>
                                  </span>
                                  <span className="text-slate-300">•</span>
                                  <span>
                                    Unit Price: <span className="font-semibold text-slate-700">৳{item.price.toLocaleString()}</span>
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-row sm:flex-col items-baseline sm:items-end gap-1.5 sm:gap-0.5 text-right shrink-0 self-start sm:self-center pl-2">
                                <span className="text-xs sm:text-[11px] font-semibold text-slate-500 sm:text-slate-400 sm:uppercase sm:tracking-wider whitespace-nowrap">
                                  Total<span className="inline sm:hidden">:</span>
                                </span>
                                <span className="font-bold text-sm sm:text-base text-blue-600 whitespace-nowrap leading-tight">
                                  ৳{(item.price * item.quantity).toLocaleString()}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Order Footer Actions */}
                      <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 text-xs">
                        <div className="text-xs text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {order.shippingAddress?.address}, {order.shippingAddress?.district}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setSelectedOrder(order);
                              setModalType('track');
                            }}
                            className="inline-flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold px-3 py-1.5 rounded-xl transition-colors cursor-pointer text-xs"
                          >
                            <Truck className="w-3.5 h-3.5" /> Track Order
                          </button>

                          <button
                            onClick={() => {
                              setSelectedOrder(order);
                              setModalType('invoice');
                            }}
                            className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-1.5 rounded-xl transition-colors cursor-pointer text-xs"
                          >
                            <Download className="w-3.5 h-3.5" /> Receipt
                          </button>

                          <a
                            href={`https://wa.me/${(settings?.whatsapp || '8801914575749').replace(
                              /[^0-9]/g,
                              ''
                            )}?text=Hi%20UniqDrop,%20I%20have%20a%20query%20regarding%20my%20Order%20%23${order.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold px-3 py-1.5 rounded-xl transition-colors cursor-pointer text-xs"
                          >
                            <MessageSquare className="w-3.5 h-3.5" /> Support
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-blue-200 p-10 text-center space-y-4 shadow-xs">
                  <Package className="w-12 h-12 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="font-bold text-slate-900 text-base">No Orders Found</h3>
                    <p className="text-xs text-slate-500">
                      You haven't placed any orders yet. Start exploring our trending catalog!
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('shop')}
                    className="inline-flex items-center gap-2 bg-[#2563eb] hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-xs shadow-xs transition-all cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4" /> Browse Catalog
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. SUBTAB: WISHLIST */}
          {activeSubTab === 'wishlist' && (
            <div className="space-y-4 animate-fade-in">
              {wishlistedProducts.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 lg:gap-3.5">
                  {wishlistedProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-blue-200 p-10 text-center space-y-3 shadow-xs">
                  <Heart className="w-12 h-12 text-slate-300 mx-auto" />
                  <h3 className="font-bold text-slate-900 text-base">Your Wishlist is Empty</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Keep track of items you love. Click the heart icon on any product to save it here.
                  </p>
                  <button
                    onClick={() => setActiveTab('shop')}
                    className="bg-[#2563eb] text-white font-semibold px-6 py-2.5 rounded-xl text-xs cursor-pointer hover:bg-blue-700 shadow-xs"
                  >
                    Browse Shop
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 4. SUBTAB: ADDRESSES */}
          {activeSubTab === 'addresses' && (
            <div className="space-y-4 animate-fade-in">
              <div className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 shadow-xs space-y-5">
                {/* Header: Icon, Title, Subtitle & Edit/Cancel Button */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 border border-blue-100/80 flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-slate-900 leading-tight">Default Delivery Address</h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">Your primary shipping destination for orders</p>
                    </div>
                  </div>
                  {!isEditingAddress ? (
                    <button
                      onClick={() => setIsEditingAddress(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer shadow-2xs self-start sm:self-center"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Address</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsEditingAddress(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer self-start sm:self-center"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>

                {!isEditingAddress ? (
                  hasSavedAddress ? (
                    <div className="space-y-3.5">
                      <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 sm:p-6 space-y-4 hover:border-blue-200 transition-all shadow-2xs">
                        {/* Card Top Row: Label badge & Primary status pill */}
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 border border-blue-100/80 flex items-center justify-center shrink-0">
                              <Home className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 text-sm leading-tight block">
                                Home Delivery
                              </span>
                            </div>
                          </div>

                          {/* Primary Badge */}
                          <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-200/80 text-xs font-semibold px-3 py-1 rounded-full shadow-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                            <span>Primary</span>
                          </span>
                        </div>

                        {/* Street Address */}
                        <div className="pt-1">
                          <p className="text-base font-semibold text-slate-900 leading-relaxed">
                            {addressLine}
                          </p>
                        </div>

                        {/* Location Pills / Chips */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {thana && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200/80 text-xs font-medium text-slate-700 shadow-2xs">
                              <span className="text-slate-400">Thana:</span>
                              <strong className="text-slate-900 font-semibold">{thana}</strong>
                            </span>
                          )}
                          {city && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200/80 text-xs font-medium text-slate-700 shadow-2xs">
                              <span className="text-slate-400">City:</span>
                              <strong className="text-slate-900 font-semibold">{city}</strong>
                            </span>
                          )}
                        </div>

                        {/* Recipient Contact Row */}
                        {(user?.name || user?.phone) && (
                          <div className="pt-3 border-t border-slate-200/60 flex flex-wrap items-center gap-4 text-xs text-slate-600 font-medium">
                            {user.name && (
                              <span className="inline-flex items-center gap-1.5">
                                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>Recipient: <strong className="text-slate-900 font-semibold">{user.name}</strong></span>
                              </span>
                            )}
                            {user.phone && (
                              <span className="inline-flex items-center gap-1.5">
                                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>Phone: <strong className="text-slate-900 font-semibold">{user.phone}</strong></span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Additional Saved Checkout Addresses */}
                      {Array.isArray(user?.addresses) && user.addresses.length > 1 && (
                        <div className="space-y-2.5 pt-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                            Other Saved Addresses ({user.addresses.length - 1})
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {user.addresses.slice(1).map((addr, offsetIdx) => {
                              const actualIdx = offsetIdx + 1;
                              return (
                                <div
                                  key={`${addr.address}-${actualIdx}`}
                                  className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-2 shadow-2xs"
                                >
                                  <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                                    {addr.address}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-medium">
                                    {[addr.thana, addr.district].filter(Boolean).join(', ')}
                                  </p>
                                  <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100">
                                    <button
                                      type="button"
                                      onClick={() => handleSetPrimaryAddress(actualIdx)}
                                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                                    >
                                      Set as Primary
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSavedAddress(actualIdx)}
                                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-10 text-center bg-slate-50/60 rounded-2xl border border-dashed border-slate-200 space-y-3">
                      <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto">
                        <MapPin className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-bold text-slate-900 text-base">No Delivery Address Saved Yet</h4>
                        <p className="text-xs sm:text-[13px] text-slate-500 max-w-sm mx-auto">
                          Add your delivery address to enjoy 1-click quick checkout on all your orders.
                        </p>
                      </div>
                      <button
                        onClick={() => setIsEditingAddress(true)}
                        className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-blue-700 text-white font-semibold px-5 py-2.5 rounded-xl text-xs sm:text-sm transition-all cursor-pointer shadow-xs active:scale-98"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Address</span>
                      </button>
                    </div>
                  )
                ) : (
                  <form onSubmit={handleSaveAddress} className="space-y-4 pt-1">
                    <div>
                      <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                        House / Street / Road / Area
                      </label>
                      <textarea
                        rows={2}
                        required
                        placeholder="e.g. House #10, Road #4, Sector #3"
                        value={addressLine}
                        onChange={(e) => setAddressLine(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                          Thana / Upazila
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Uttara / Mirpur"
                          value={thana}
                          onChange={(e) => setThana(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                        />
                      </div>
                      <div>
                        <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                          City / District
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Dhaka"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 pt-2">
                      <button
                        type="submit"
                        disabled={isSavingAddress}
                        className="bg-[#2563eb] hover:bg-blue-700 text-white font-semibold py-2.5 px-6 rounded-xl flex items-center justify-center gap-1.5 text-sm transition-all cursor-pointer shadow-xs active:scale-98 disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSavingAddress ? 'Saving...' : 'Save Address'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingAddress(false)}
                        className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* 5. SUBTAB: ORDER TRACKING */}
          {activeSubTab === 'tracking' && (
            <div className="space-y-4 animate-fade-in">
              {sortedOrders.length > 0 ? (
                <div className="space-y-4">
                  {sortedOrders.map((order) => {
                    const statuses: OrderStatus[] = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];
                    let currentIndex = statuses.indexOf(order.orderStatus);
                    if (order.orderStatus === 'Out for Delivery') currentIndex = statuses.indexOf('Shipped');

                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl border border-blue-200 p-3.5 min-[360px]:p-4 sm:p-6 shadow-xs space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                          <div>
                            <span className="text-xs font-bold text-slate-900">Order #{order.id}</span>
                            <span className="text-[11px] text-slate-400 block">
                              Placed on{' '}
                              {new Date(order.createdAt).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${getStatusColor(
                              order.orderStatus
                            )}`}
                          >
                            {order.orderStatus}
                          </span>
                        </div>

                        {/* Timeline */}
                        {order.orderStatus === 'Cancelled' || order.orderStatus === 'Returned' ? (
                          <div className="p-3.5 rounded-xl bg-rose-50/80 border border-rose-200 text-xs text-rose-800 font-medium flex items-center justify-between gap-2">
                            <span>
                              This order has been marked as <strong className="font-bold">{order.orderStatus}</strong>.
                            </span>
                            {(order.cancelReason || order.returnReason) && (
                              <span className="text-rose-700/90 text-[11px] truncate max-w-[200px]">
                                Reason: {order.cancelReason || order.returnReason}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="relative py-4">
                            <div className="flex items-start justify-between relative w-full">
                              <div className="absolute top-4 sm:top-5 left-4 sm:left-5 right-4 sm:right-5 h-1 sm:h-1.5 bg-slate-200 -translate-y-1/2 z-0 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-600 transition-all duration-700 ease-out rounded-full"
                                  style={{
                                    width:
                                      currentIndex <= 0
                                        ? '0%'
                                        : `${Math.min(100, (currentIndex / (statuses.length - 1)) * 100)}%`,
                                  }}
                                />
                              </div>

                              {statuses.map((step, idx) => {
                                const isCompleted = idx <= currentIndex;
                                const isCurrent = idx === currentIndex;
                                return (
                                  <div key={step} className="flex flex-col items-center gap-1.5 relative z-10">
                                    <div
                                      className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm transition-all duration-300 shrink-0 ${isCompleted
                                        ? 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-xs'
                                        : 'bg-white text-slate-400 border-2 border-slate-200'
                                        }`}
                                    >
                                      {isCompleted ? <CheckCircle2 className="w-4 h-4 text-white" /> : idx + 1}
                                    </div>
                                    <span
                                      className={`text-[11px] sm:text-xs text-center leading-tight ${isCurrent
                                        ? 'text-blue-600 font-bold'
                                        : isCompleted
                                          ? 'text-slate-800 font-semibold'
                                          : 'text-slate-400 font-medium'
                                        }`}
                                    >
                                      {step}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Order Items Preview */}
                        <div className="text-xs text-slate-600 bg-slate-50/70 p-3 rounded-xl border border-slate-200/60 flex items-center justify-between">
                          <span>
                            {order.items.length} item{order.items.length === 1 ? '' : 's'} (
                            {order.items.map((i) => i.productName).join(', ')})
                          </span>
                          <span className="font-bold text-slate-900">৳{order.totalAmount.toLocaleString()}</span>
                        </div>

                        <div className="flex items-center justify-end pt-1">
                          <button
                            onClick={() => handleOpenFullTracker(order.id)}
                            className="inline-flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>View on Full Tracker</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-blue-200 p-10 text-center space-y-3 shadow-xs">
                  <Truck className="w-12 h-12 text-slate-300 mx-auto" />
                  <h3 className="font-bold text-slate-900 text-base">No Orders to Track</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Place an order to track live delivery progress here.
                  </p>
                  <button
                    onClick={() => setActiveTab('shop')}
                    className="bg-[#2563eb] text-white font-semibold px-6 py-2.5 rounded-xl text-xs cursor-pointer hover:bg-blue-700 shadow-xs"
                  >
                    Browse Catalog
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 6. SUBTAB: SETTINGS */}
          {activeSubTab === 'settings' && (
            <div className="space-y-4 animate-fade-in">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Personal Details Card */}
                <div className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 border border-blue-100/80 flex items-center justify-center shrink-0">
                        <User className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-base text-slate-900 leading-tight">Personal Details</h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">Your profile and contact info</p>
                      </div>
                    </div>
                    {!isEditingProfile ? (
                      <button
                        onClick={() => setIsEditingProfile(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer shadow-2xs self-start sm:self-center"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Profile</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => setIsEditingProfile(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer self-start sm:self-center"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>

                  {!isEditingProfile ? (
                    <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 space-y-4 shadow-2xs">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                          <User className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Full Name</span>
                          <p className="font-bold text-slate-900 text-sm truncate">{user.name}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 pt-3 border-t border-slate-200/60">
                        <div className="w-8 h-8 rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                          <Phone className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Mobile Number</span>
                          <p className="font-semibold text-slate-900 text-sm truncate">{user.phone || 'Not provided'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 pt-3 border-t border-slate-200/60">
                        <div className="w-8 h-8 rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Email Address</span>
                          <p className="font-semibold text-slate-900 text-sm truncate">{user.email || 'Not provided'}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSaveProfile} className="space-y-4 pt-1">
                      <div>
                        <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                        />
                      </div>
                      <div>
                        <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                          Mobile Number
                        </label>
                        <input
                          type="tel"
                          value={profilePhone}
                          onChange={(e) => setProfilePhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                        />
                      </div>
                      <div>
                        <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={profileEmail}
                          onChange={(e) => setProfileEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                        />
                      </div>
                      <div className="flex items-center gap-2.5 pt-2">
                        <button
                          type="submit"
                          disabled={isSavingProfile}
                          className="bg-[#2563eb] hover:bg-blue-700 text-white font-semibold py-2.5 px-6 rounded-xl flex items-center justify-center gap-1.5 text-sm transition-all cursor-pointer shadow-xs active:scale-98 disabled:opacity-50"
                        >
                          <Save className="w-4 h-4" />
                          <span>{isSavingProfile ? 'Saving...' : 'Save Profile'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingProfile(false)}
                          className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Password & Security Card */}
                <div className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 border border-blue-100/80 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-slate-900 leading-tight">Security & Password</h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">Protect your account with a strong password</p>
                    </div>
                  </div>

                  <form onSubmit={handlePasswordUpdate} className="space-y-4 pt-1">
                    <div>
                      <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                        Current Password
                      </label>
                      <input
                        type="password"
                        required
                        placeholder="Enter current password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="At least 8 characters"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-xs sm:text-[13px] font-semibold text-slate-700 block mb-1.5">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Repeat new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isUpdatingPassword}
                        className="bg-[#2563eb] hover:bg-blue-700 text-white font-semibold py-2.5 px-6 rounded-xl flex items-center justify-center gap-1.5 text-sm transition-all cursor-pointer shadow-xs active:scale-98 disabled:opacity-50"
                      >
                        <Lock className="w-4 h-4" />
                        <span>{isUpdatingPassword ? 'Updating...' : 'Update Password'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* TRACKING MODAL */}
      {selectedOrder && modalType === 'track' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-blue-200 max-w-lg w-full p-6 space-y-4 relative">
            <button
              onClick={() => {
                setSelectedOrder(null);
                setModalType(null);
              }}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-800 rounded-full hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-blue-600">Live Timeline</span>
              <h2 className="text-lg font-bold text-slate-900">Order #{selectedOrder.id}</h2>
            </div>

            <div className="py-4 w-full">
              {selectedOrder.orderStatus === 'Cancelled' || selectedOrder.orderStatus === 'Returned' ? (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium space-y-1">
                  <p>
                    Order Status: <strong className="font-bold">{selectedOrder.orderStatus}</strong>
                  </p>
                  {(selectedOrder.cancelReason || selectedOrder.returnReason) && (
                    <p className="text-xs text-rose-700">
                      Reason: {selectedOrder.cancelReason || selectedOrder.returnReason}
                    </p>
                  )}
                </div>
              ) : (() => {
                const statuses: OrderStatus[] = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];
                let currentIndex = statuses.indexOf(selectedOrder.orderStatus);
                if (selectedOrder.orderStatus === 'Out for Delivery') currentIndex = statuses.indexOf('Shipped');

                return (
                  <div className="relative w-full py-2">
                    <div className="flex items-start justify-between relative w-full">
                      <div className="absolute top-4 sm:top-5 left-4 sm:left-5 right-4 sm:right-5 h-1 sm:h-1.5 bg-slate-200 -translate-y-1/2 z-0 rounded-full overflow-hidden pointer-events-none">
                        <div
                          className="h-full bg-blue-600 transition-all duration-700 ease-out rounded-full"
                          style={{
                            width:
                              currentIndex <= 0
                                ? '0%'
                                : `${Math.min(100, (currentIndex / (statuses.length - 1)) * 100)}%`,
                          }}
                        />
                      </div>

                      {statuses.map((step, idx) => {
                        const isCompleted = idx <= currentIndex;
                        const isCurrent = idx === currentIndex;
                        return (
                          <div key={step} className="flex flex-col items-center gap-1.5 sm:gap-2 relative z-10">
                            <div
                              className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm transition-all duration-300 shrink-0 ${isCompleted
                                ? 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-xs'
                                : 'bg-white text-slate-400 border-2 border-slate-200'
                                }`}
                            >
                              {isCompleted ? <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" /> : idx + 1}
                            </div>
                            <span
                              className={`text-xs text-center leading-tight transition-colors ${isCurrent
                                ? 'text-blue-600 font-bold'
                                : isCompleted
                                  ? 'text-slate-900 font-semibold'
                                  : 'text-slate-400 font-medium'
                                }`}
                            >
                              {step}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => {
                  const oid = selectedOrder.id;
                  setSelectedOrder(null);
                  setModalType(null);
                  handleOpenFullTracker(oid);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl text-xs cursor-pointer transition-colors"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Open Full Tracker Page</span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                onClick={() => {
                  setSelectedOrder(null);
                  setModalType(null);
                }}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2.5 px-4 rounded-xl text-xs cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT / INVOICE MODAL */}
      {selectedOrder && modalType === 'invoice' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-blue-200 max-w-xl w-full p-6 space-y-4 relative">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                {settings?.logoUrl && (
                  <img
                    src={settings.logoUrl}
                    alt={settings.storeName || 'UniqDrop'}
                    className="h-8 max-w-[120px] object-contain"
                  />
                )}
                <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  {(() => {
                    const name = settings?.storeName || 'UniqDrop';
                    const parts = name.split(/(drop)/i);
                    return parts.map((part, idx) =>
                      part.toLowerCase() === 'drop' ? (
                        <span key={idx} className="text-blue-600">
                          {part}
                        </span>
                      ) : (
                        part
                      )
                    );
                  })()}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    ORDER RECEIPT
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                    {selectedOrder.id}
                  </h3>
                </div>

                <div className="flex items-center gap-2 border-l border-slate-200 pl-2.5">
                  <button
                    onClick={() => printOrderInvoice(selectedOrder, settings)}
                    className="inline-flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                    title="Download Receipt (PDF)"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>

                  <button
                    onClick={() => {
                      setSelectedOrder(null);
                      setModalType(null);
                    }}
                    className="p-1.5 text-slate-400 hover:text-slate-800 rounded-full hover:bg-slate-100 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 rounded-xl">
                <div>
                  <span className="text-slate-400 font-semibold block text-[10px] uppercase">Customer Info</span>
                  <p className="font-bold text-slate-800">{selectedOrder.customerName}</p>
                  <p className="text-slate-600">{selectedOrder.customerPhone}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[10px] uppercase">Shipping Address</span>
                  <p className="font-medium text-slate-800">{selectedOrder.shippingAddress?.address}</p>
                  <p className="text-slate-600">{selectedOrder.shippingAddress?.district}</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-slate-400 font-semibold text-[10px] uppercase block">Items Purchased</span>
                {selectedOrder.items.map((item, i) => (
                  <div key={i} className="flex justify-between items-center py-1.5 border-b border-slate-100">
                    <div>
                      <span className="font-medium text-slate-800 block">
                        {item.productName} (x{item.quantity})
                      </span>
                      <ItemVariantMeta
                        selectedVariant={item.selectedVariant}
                        selectedVariation={item.selectedVariation}
                        selectedColor={item.selectedColor}
                        selectedSize={item.selectedSize}
                        className="mt-0.5 text-[12px]"
                      />
                    </div>
                    <span className="font-bold text-slate-900">
                      ৳{(item.price * item.quantity).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 space-y-1 text-right font-bold text-xs border-t border-slate-200">
                <div className="flex justify-between text-slate-600 font-normal">
                  <span>Subtotal</span>
                  <span>৳{selectedOrder.subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-600 font-normal">
                  <span>Delivery Fee</span>
                  <span>৳{selectedOrder.deliveryFee.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm text-[#2563eb] font-bold pt-1">
                  <span>Total</span>
                  <span>৳{selectedOrder.totalAmount.toLocaleString()}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center gap-2.5">
                <button
                  onClick={() => printOrderInvoice(selectedOrder, settings)}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download Receipt (PDF)
                </button>
                <button
                  onClick={() => {
                    setSelectedOrder(null);
                    setModalType(null);
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
