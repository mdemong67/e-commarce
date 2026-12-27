import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback, ReactNode } from 'react';
import { getApiUrl, setCustomerToken } from '../utils/api';
import { hasPermission, RbacModuleKey, RbacAction } from '../utils/rbac';
import { AdminProfile } from '../types';
import { supabase } from '../lib/supabase';
import { slugify, getProductSlug, getCategorySlug } from '../utils/slugify';
import { trackAddToCart, trackPurchase, getMetaBrowserCookies } from '../utils/tracking';
import { resolvePaymentStatusOnOrderStatusChange } from '../utils/orderStatus';
import { DEFAULT_THEME_COLORS, safeHexOrFallback } from '../utils/themeValidation';
import { normalizeAboutPage, pickStoredAboutPage } from '../utils/aboutPageValidation';
import { sanitizeLegalPoliciesForRead } from '../utils/legalPoliciesValidation';
import { compareExpensesByDateDesc } from '../utils/expenseValidation';
import { compareAbandonedByDateDesc } from '../utils/abandonedCheckoutValidation';
import { getDhakaDateString } from '../utils/couponValidation';
import { hasVariantLevelStock } from '../utils/productStock';
import { resolveShippingZone, sortShippingZones } from '../utils/shippingZoneValidation';
import {
  compareCustomerReviewsByOrder,
  normalizeCustomerReviewDisplayOrders,
  reorderCustomerReviewListByTargetOrder,
  sortCustomerReviewsByOrder,
} from '../utils/reviewValidation';
import {
  initialProducts,
  initialCategories,
  initialOrders,
  initialCustomers,
  initialReviews,
  initialCustomerReviewImages,
  DEFAULT_ABOUT_PAGE,
} from '../data/initialData';
import {
  Product,
  ProductVariant,
  Category,
  CartItem,
  Banner,
  Coupon,
  Order,
  OrderStatus,
  Customer,
  StoreSettings,
  FilterOptions,
  ShippingAddress,
  PaymentMethod,
  AdvancePaymentInfo,
  Review,
  CustomerReviewImage,
  ShippingZone,
  AbandonedCheckout,
  BlockedCustomer,
  PaymentSettings,
  PaymentTransaction,
  CourierSettings,
  CourierConsignment,
  AutoOffer,
  FlashSale,
  ReviewSettings,
  TrackingSettings,
  MarketingSettings,
  EmailLogEntry,
  SmsLogEntry,
  ContactMessage,
  Expense,
  StockMovement,
  GuardSettings,
  BlockedIp,
  BlockedDevice,
  BlockedPhone,
  FraudLog,
  LiveChatSettings,
  DEFAULT_LIVE_CHAT_SETTINGS,
  WelcomePopupSettings,
  DEFAULT_WELCOME_POPUP_SETTINGS,
} from '../types';
import { getOrCreateDeviceFingerprint } from '../utils/fingerprint';
import { DEFAULT_GUARD_SETTINGS, normalizeBdPhone } from '../services/fraudGuardService';

interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'error' | 'warning';
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt?: string;
  avatar?: string;
  address?: string;
  addresses?: ShippingAddress[];
  division?: string;
  district?: string;
  thana?: string;
  wishlist?: string[];
}

export interface RegisteredUser extends UserProfile {
  password?: string;
  status?: 'Active' | 'Suspended' | 'Blocked';
  ordersCount?: number;
}

const defaultRegisteredUsers: RegisteredUser[] = [];

interface ShopContextType {
  products: Product[];
  categories: Category[];
  banners: Banner[];
  coupons: Coupon[];
  orders: Order[];
  settings: StoreSettings;
  updateSettings: (newSettings: Partial<StoreSettings>, options?: { silent?: boolean }) => Promise<boolean>;
  updateAboutPage: (aboutPage: NonNullable<StoreSettings['aboutPage']>, options?: { silent?: boolean }) => Promise<boolean>;
  updateLegalPolicies: (legalPolicies: NonNullable<StoreSettings['legalPolicies']>, options?: { silent?: boolean }) => Promise<boolean>;
  loading: boolean;

  // Cart
  cart: CartItem[];
  addToCart: (
    product: Product,
    quantity?: number,
    selectedVar?: string,
    selectedColor?: string,
    selectedSize?: string,
    selectedVariant?: ProductVariant
  ) => void;
  removeFromCart: (
    productId: string,
    variantMatch?: {
      selectedVariantId?: string;
      selectedSpec?: string;
      selectedColor?: string;
      selectedSize?: string;
    }
  ) => void;
  updateCartQuantity: (
    productId: string,
    quantity: number,
    variantMatch?: {
      selectedVariantId?: string;
      selectedSpec?: string;
      selectedColor?: string;
      selectedSize?: string;
    }
  ) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  appliedCoupon: Coupon | null;
  applyCouponCode: (code: string, phone?: string, email?: string) => Promise<{ success: boolean; message: string }>;
  removeCoupon: () => void;
  discountAmount: number;
  deliveryLocation: 'Inside Dhaka' | 'Outside Dhaka';
  setDeliveryLocation: (loc: 'Inside Dhaka' | 'Outside Dhaka') => void;
  deliveryFee: number;
  isCartFreeDelivery: boolean;
  cartTotal: number;
  shippingZones: ShippingZone[];
  getShippingZoneForDistrict: (
    districtName?: string,
    locationHint?: 'Inside Dhaka' | 'Outside Dhaka'
  ) => ShippingZone | null;

  // Wishlist
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isInWishlist: (productId: string) => boolean;

  // Search & Filters
  filterState: FilterOptions;
  setFilterState: React.Dispatch<React.SetStateAction<FilterOptions>>;
  resetFilters: () => void;

  // Product Detail & Selection
  selectedProduct: Product | null;
  setSelectedProduct: (product: Product | null) => void;
  openProductDetail: (product: Product) => void;
  quickViewProduct: Product | null;
  setQuickViewProduct: (product: Product | null) => void;

  // User Auth
  user: UserProfile | null;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  registeredUsers: RegisteredUser[];
  registerUser: (
    name: string,
    email: string,
    phone: string,
    password: string
  ) => Promise<{ success: boolean; message: string }>;
  authenticateUser: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; message: string }>;
  sendVerificationCode: (
    email: string,
    name: string,
    phone: string
  ) => Promise<{ success: boolean; message: string; debugCode?: string }>;
  verifyVerificationCode: (
    email: string,
    code: string
  ) => Promise<{ success: boolean; message: string }>;
  loginUser: (email: string, name?: string, phone?: string) => void;
  logoutUser: () => void;
  updateUserProfile: (updatedData: Partial<UserProfile>, newPassword?: string, currentPassword?: string) => Promise<boolean>;
  requestPasswordReset: (
    identifier: string,
    channel?: 'email' | 'sms'
  ) => Promise<{ success: boolean; message: string; targetMasked?: string }>;
  verifyResetToken: (
    token: string
  ) => Promise<{ valid: boolean; email?: string; maskedEmail?: string; name?: string; error?: string }>;
  resetPasswordWithToken: (
    token: string,
    newPassword: string
  ) => Promise<{ success: boolean; message: string }>;

  // Admin Auth & RBAC
  isAdminLoggedIn: boolean;
  isAdminDataLoaded: boolean;
  adminUser: AdminProfile | null;
  setAdminUser: React.Dispatch<React.SetStateAction<AdminProfile | null>>;
  can: (module: RbacModuleKey, action?: RbacAction) => boolean;
  loginAdmin: (username: string, pass: string) => Promise<boolean>;
  logoutAdmin: () => void;

  // UI Navigation
  activeTab: string;
  setActiveTab: (tab: string) => void;
  navigateToCategory: (categorySlug: string, subcategory?: string) => void;
  navigateToCollection: (collection: 'top-trending' | 'best-sellers' | 'budget-deals' | 'flash-deals' | 'trending' | 'bestsellers' | 'flash-sale') => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;

  // Toasts
  toasts: ToastMessage[];
  showToast: (text: string, type?: 'success' | 'info' | 'error' | 'warning', duration?: number) => void;
  removeToast: (id: string) => void;

  // Customer Management (Admin & Storefront)
  customers: Customer[];
  addCustomer: (data: Partial<Customer>) => Promise<Customer | null>;
  updateCustomer: (id: string, updatedData: Partial<Customer>, silent?: boolean) => Promise<boolean>;
  deleteCustomer: (id: string) => Promise<boolean>;
  toggleCustomerStatus: (id: string, status: 'Active' | 'Suspended' | 'Blocked') => Promise<boolean>;
  resetCustomerPassword: (id: string, newPassword: string) => Promise<boolean>;

  // Reviews Management
  reviews: Review[];
  addReview: (data: Partial<Review>, options?: { silentToast?: boolean; asAdmin?: boolean }) => Promise<Review | null>;
  updateReview: (id: string, updatedData: Partial<Review>) => Promise<boolean>;
  updateReviewStatus: (id: string, status: 'Approved' | 'Pending' | 'Rejected') => Promise<boolean>;
  replyToReview: (id: string, reply: string) => Promise<boolean>;
  deleteReview: (id: string) => Promise<boolean>;

  // Coupons Management
  addCoupon: (data: Partial<Coupon>) => Promise<Coupon | null>;
  updateCoupon: (id: string, updatedData: Partial<Coupon>) => Promise<boolean>;
  deleteCoupon: (id: string) => Promise<boolean>;

  // Customer Review Images Management
  customerReviews: CustomerReviewImage[];
  addCustomerReview: (data: Partial<CustomerReviewImage>) => Promise<CustomerReviewImage | null>;
  updateCustomerReview: (id: string, updatedData: Partial<CustomerReviewImage>) => Promise<boolean>;
  reorderCustomerReviews: (items: Array<{ id: string; displayOrder: number }>) => Promise<boolean>;
  deleteCustomerReview: (id: string) => Promise<boolean>;

  // Category Management
  addCategory: (data: Partial<Category>, options?: { silentToast?: boolean }) => Promise<Category | null>;
  updateCategory: (id: string, updatedData: Partial<Category>, options?: { silentToast?: boolean }) => Promise<boolean>;
  deleteCategory: (
    id: string,
    options?: { silentToast?: boolean; reassignToCategoryId?: string }
  ) => Promise<{ ok: boolean; error?: string; code?: string; productCount?: number }>;
  reorderCategories: (newOrderedList: Category[]) => Promise<boolean>;
  bulkUpdateCategoryFeatured: (isFeatured: boolean, categoryIds?: string[]) => Promise<boolean>;

  // Product Management
  addProduct: (data: Partial<Product>) => Promise<Product | null>;
  updateProduct: (id: string, updatedData: Partial<Product>) => Promise<boolean>;
  adjustProductStock: (
    id: string,
    delta: number,
    variantId?: string,
    reason?: string,
    note?: string
  ) => Promise<{
    success: boolean;
    product?: Product;
    movement?: StockMovement;
    actualDelta?: number;
    newVariantStock?: number | null;
    error?: string;
  }>;
  deleteProduct: (id: string, options?: { silentToast?: boolean }) => Promise<boolean>;
  bulkDeleteProducts: (ids: string[], options?: { silentToast?: boolean }) => Promise<boolean>;

  // Banners Management
  addBanner: (data: Partial<Banner>) => Promise<Banner | null>;
  updateBanner: (id: string, updatedData: Partial<Banner>, options?: { silent?: boolean }) => Promise<boolean>;
  reorderBanners: (items: Array<{ id: string; displayOrder: number }>) => Promise<boolean>;
  deleteBanner: (id: string) => Promise<boolean>;

  // API Refreshes
  refreshData: () => Promise<void>;
  placeOrder: (
    shippingAddress: ShippingAddress,
    paymentMethod: PaymentMethod,
    advancePayment?: AdvancePaymentInfo,
    walletInfo?: { mobileWalletNumber?: string; mobileTrxId?: string }
  ) => Promise<Order | null>;
  trackOrderQuery: (query: string) => Promise<Order[]>;
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    note?: string
  ) => Promise<boolean>;
  deleteOrder: (orderId: string, silent?: boolean) => Promise<boolean>;
  bulkDeleteOrders: (orderIds: string[]) => Promise<boolean>;

  // Phase 3 Advanced Order Management
  abandonedCheckouts: AbandonedCheckout[];
  blockedCustomers: BlockedCustomer[];
  updateOrder: (id: string, updatedOrder: Partial<Order>, note?: string, silent?: boolean) => Promise<boolean>;
  cancelOrderWithReason: (id: string, reason: string, restock?: boolean) => Promise<boolean>;
  returnOrderWithReason: (id: string, reason: string, restock?: boolean) => Promise<boolean>;
  resendOrderNotification: (orderId: string, channel?: 'email' | 'sms') => Promise<{ success: boolean; message: string }>;
  saveManualOrder: (orderData: Partial<Order>) => Promise<Order | null>;
  updateAbandonedCheckout: (id: string, status: 'Abandoned' | 'Contacted' | 'Converted' | 'Dismissed', notes?: string) => Promise<boolean>;
  deleteAbandonedCheckout: (id: string) => Promise<boolean>;
  sendAbandonedRecoveryEmail: (id: string) => Promise<boolean>;
  blockCustomerPhone: (phone: string, reason: string, name?: string) => Promise<boolean>;
  unblockCustomerPhone: (idOrPhone: string) => Promise<boolean>;

  // Welcome Popup
  welcomePopup: WelcomePopupSettings;
  updateWelcomePopup: (newSettings: Partial<WelcomePopupSettings>, silent?: boolean) => Promise<boolean>;
  resetWelcomePopupVersion: () => Promise<boolean>;

  // Fake Order Guard & Fraud Prevention
  guardSettings: GuardSettings;
  updateGuardSettings: (newSettings: Partial<GuardSettings>, silent?: boolean) => Promise<boolean>;
  testFraudGuardTelegram: (payload?: { botToken?: string; chatId?: string }) => Promise<{ success: boolean; message: string }>;
  blockedIps: BlockedIp[];
  blockedDevices: BlockedDevice[];
  blockedPhones: BlockedPhone[];
  fraudLogs: FraudLog[];
  blockCustomerComprehensive: (params: {
    phone?: string;
    ipAddress?: string;
    deviceFingerprint?: string;
    reason?: string;
    orderId?: string;
  }) => Promise<boolean>;
  unblockCustomerComprehensive: (params: {
    phone?: string;
    ipAddress?: string;
    deviceFingerprint?: string;
  }) => Promise<boolean>;

  // Business Expenses Tracking
  expenses: Expense[];
  addExpense: (expenseData: Omit<Expense, 'id' | 'createdAt'>) => Promise<Expense | null>;
  updateExpense: (id: string, updates: Partial<Expense>) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;

  // Phase 4 Money & Delivery (Payments & Couriers)
  updatePaymentSettings: (settings: Partial<PaymentSettings>) => Promise<boolean>;
  testPaymentGateway: (gateway: string, payload?: any) => Promise<{ success: boolean; message: string }>;
  paymentTransactions: PaymentTransaction[];
  verifyPayment: (id: string, staffName?: string) => Promise<boolean>;
  updateCourierSettings: (settings: Partial<CourierSettings>) => Promise<boolean>;
  testCourierConnection: (courier: string, credentials?: any) => Promise<{ success: boolean; message: string }>;
  courierConsignments: CourierConsignment[];
  sendToCourier: (
    orderId: string,
    courierName?: string,
    weightKg?: number,
    note?: string,
    codAmount?: number
  ) => Promise<{ success: boolean; order?: Order; consignment?: CourierConsignment; message?: string }>;
  bulkSendToCourier: (
    orderIds: string[],
    courierName?: string
  ) => Promise<{ success: boolean; count: number; failedCount?: number; message?: string }>;
  syncCourierStatus: (consignmentId?: string, forceStatus?: string) => Promise<{ success: boolean; updatedCount: number; message: string }>;
  settleCourierCod: (id: string) => Promise<boolean>;
  checkCustomerCourierSuccessRate: (phone: string) => Promise<{
    phone: string;
    customerName?: string;
    customerAddress?: string;
    customerDistrict?: string;
    totalOrders: number;
    deliveredOrders: number;
    returnedOrders: number;
    cancelledOrders: number;
    inTransitOrders?: number;
    pendingOrders?: number;
    totalSpent?: number;
    successRatePercentage: number;
    isRisky: boolean;
    decision?: string;
    decisionLabel?: string;
    decisionColor?: string;
    recommendation?: string;
    isBlacklisted?: boolean;
    blacklistReason?: string;
    recentOrders?: any[];
    liveSteadfastRatio?: any;
    totalParcels?: number;
    deliveredParcels?: number;
    cancelledParcels?: number;
    deliveredPercentage?: number;
    cancelledPercentage?: number;
    courier?: string;
    maskedPhone?: string;
    merchantReports?: any[];
    error?: string;
    success?: boolean;
    message?: string;
  }>;

  // Phase 5 Growth & Marketing
  autoOffers: AutoOffer[];
  updateAutoOffers: (offers: AutoOffer[]) => Promise<boolean>;
  flashSales: FlashSale[];
  updateFlashSales: (sales: FlashSale[]) => Promise<boolean>;
  trackingSettings: TrackingSettings | undefined;
  updateTrackingSettings: (settings: Partial<TrackingSettings>) => Promise<boolean>;
  testTrackingEvent: (
    eventName: string,
    eventData?: any,
    trackingSettingsOverride?: Partial<TrackingSettings>
  ) => Promise<{ success: boolean; message: string }>;
  marketingSettings: MarketingSettings | undefined;
  updateMarketingSettings: (settings: Partial<MarketingSettings>, options?: { silentToast?: boolean }) => Promise<boolean>;
  testMarketingEmail: (to: string, smtpOverride?: any) => Promise<{ success: boolean; message: string }>;
  testMarketingSms: (phone: string, message?: string, smsOverride?: any) => Promise<{ success: boolean; message: string; data?: any }>;
  testMarketingTelegram: (eventType?: string, telegramOverride?: any) => Promise<{ success: boolean; message: string }>;
  contactMessages: ContactMessage[];
  unreadMessagesCount: number;
  fetchContactMessages: () => Promise<boolean>;
  updateContactMessageStatus: (id: string, status: 'unread' | 'read' | 'replied', adminNotes?: string) => Promise<boolean>;
  deleteContactMessage: (id: string) => Promise<boolean>;
  emailLogs: EmailLogEntry[];
  fetchEmailLogs: () => Promise<void>;
  resendEmail: (id: string) => Promise<{ success: boolean; message: string }>;
  clearEmailLogs: () => Promise<boolean>;
  deleteEmailLog: (id: string) => Promise<boolean>;
  smsLogs: SmsLogEntry[];
  fetchSmsLogs: (params?: { status?: string; search?: string; page?: number; limit?: number }) => Promise<any>;
  resendSms: (id: string) => Promise<{ success: boolean; message: string }>;
  clearSmsLogs: () => Promise<boolean>;
  deleteSmsLog: (id: string) => Promise<boolean>;
  testEmailTemplate: (params: {
    templateKey: string;
    to?: string;
    customSubject?: string;
    customBody?: string;
    customHeading?: string;
    customGreeting?: string;
    customButtonText?: string;
    customButtonUrl?: string;
    customFooterNote?: string;
    customAccentColor?: string;
  }) => Promise<{ success: boolean; message: string }>;
}

const defaultFilterState: FilterOptions = {
  category: 'All',
  subcategory: '',
  priceRange: [0, 10000],
  sortBy: 'default',
  onlyInStock: false,
  onlyTrending: false,
  onlyBestSeller: false,
  onlyFlashSale: false,
  searchQuery: '',
};

const ShopContext = createContext<ShopContextType | undefined>(undefined);

export function findProductFromUrl(pathname: string, search: string, productsList: Product[]): Product | null {
  if (!productsList || productsList.length === 0) return null;
  const params = new URLSearchParams(search);
  let identifier = '';

  const lowerPath = pathname.toLowerCase();
  if (lowerPath.includes('/product/')) {
    const match = pathname.match(/\/product\/([^\/\?#]+)/i);
    if (match && match[1]) {
      identifier = decodeURIComponent(match[1]);
    }
  } else if (lowerPath.includes('/p/')) {
    const match = pathname.match(/\/p\/([^\/\?#]+)/i);
    if (match && match[1]) {
      identifier = decodeURIComponent(match[1]);
    }
  }

  if (!identifier) {
    identifier = params.get('product') || params.get('id') || '';
  }

  if (!identifier) return null;

  const target = identifier.toLowerCase().trim();
  return (
    productsList.find((p) => {
      const pSlug = getProductSlug(p).toLowerCase();
      const rawSlug = (p.slug || '').toLowerCase();
      const nameSlug = slugify(p.name).toLowerCase();
      const id = p.id.toLowerCase();
      return id === target || rawSlug === target || pSlug === target || nameSlug === target;
    }) || null
  );
}

export function sortOrdersDesc(orderList: Order[]): Order[] {
  if (!Array.isArray(orderList)) return [];
  return [...orderList].sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeB - timeA;
  });
}

export function applyThemeColors(themeOrPrimary?: Partial<StoreSettings> | string, maybeAccent?: string) {
  let colors: Partial<StoreSettings> = {};
  if (typeof themeOrPrimary === 'string') {
    colors = {
      primaryColor: themeOrPrimary,
      accentColor: maybeAccent,
    };
  } else if (themeOrPrimary && typeof themeOrPrimary === 'object') {
    colors = themeOrPrimary;
  }

  const primary = safeHexOrFallback(colors.primaryColor, DEFAULT_THEME_COLORS.primaryColor);
  const secondary = safeHexOrFallback(colors.secondaryColor, DEFAULT_THEME_COLORS.secondaryColor);
  const accent = safeHexOrFallback(colors.accentColor, DEFAULT_THEME_COLORS.accentColor);
  const danger = safeHexOrFallback(colors.dangerColor, DEFAULT_THEME_COLORS.dangerColor);
  const topbarBg = safeHexOrFallback(colors.topbarBgColor, DEFAULT_THEME_COLORS.topbarBgColor);
  const topbarText = safeHexOrFallback(colors.topbarTextColor, DEFAULT_THEME_COLORS.topbarTextColor);
  const headerBg = safeHexOrFallback(colors.headerBgColor, DEFAULT_THEME_COLORS.headerBgColor);
  const headerText = safeHexOrFallback(colors.headerTextColor, DEFAULT_THEME_COLORS.headerTextColor);
  const footerBg = safeHexOrFallback(colors.footerBgColor, DEFAULT_THEME_COLORS.footerBgColor);
  const footerText = safeHexOrFallback(colors.footerTextColor, DEFAULT_THEME_COLORS.footerTextColor);
  const pageBg = safeHexOrFallback(colors.pageBgColor, DEFAULT_THEME_COLORS.pageBgColor);
  const cardBg = safeHexOrFallback(colors.cardBgColor, DEFAULT_THEME_COLORS.cardBgColor);
  const border = safeHexOrFallback(colors.borderColor, DEFAULT_THEME_COLORS.borderColor);
  const text = safeHexOrFallback(colors.textColor, DEFAULT_THEME_COLORS.textColor);
  const textMuted = safeHexOrFallback(colors.textMutedColor, DEFAULT_THEME_COLORS.textMutedColor);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;

    // Direct brand variables
    root.style.setProperty('--brand-primary', primary);
    root.style.setProperty('--brand-secondary', secondary);
    root.style.setProperty('--brand-accent', accent);
    root.style.setProperty('--brand-danger', danger);
    root.style.setProperty('--brand-topbar-bg', topbarBg);
    root.style.setProperty('--brand-topbar-text', topbarText);
    root.style.setProperty('--brand-header-bg', headerBg);
    root.style.setProperty('--brand-header-text', headerText);
    root.style.setProperty('--brand-footer-bg', footerBg);
    root.style.setProperty('--brand-footer-text', footerText);
    root.style.setProperty('--brand-page-bg', pageBg);
    root.style.setProperty('--brand-card-bg', cardBg);
    root.style.setProperty('--brand-border', border);
    root.style.setProperty('--brand-text', text);
    root.style.setProperty('--brand-text-muted', textMuted);

    // Dynamic Tailwind utility mappings for Blue (primary)
    root.style.setProperty('--color-blue-600', primary);
    root.style.setProperty('--color-blue-700', `color-mix(in srgb, ${primary} 85%, black)`);
    root.style.setProperty('--color-blue-800', `color-mix(in srgb, ${primary} 70%, black)`);
    root.style.setProperty('--color-blue-500', `color-mix(in srgb, ${primary} 90%, white)`);
    root.style.setProperty('--color-blue-400', `color-mix(in srgb, ${primary} 75%, white)`);
    root.style.setProperty('--color-blue-300', `color-mix(in srgb, ${primary} 50%, white)`);
    root.style.setProperty('--color-blue-200', `color-mix(in srgb, ${primary} 30%, white)`);
    root.style.setProperty('--color-blue-100', `color-mix(in srgb, ${primary} 18%, white)`);
    root.style.setProperty('--color-blue-50', `color-mix(in srgb, ${primary} 8%, white)`);

    // Dynamic Tailwind utility mappings for Emerald (accent)
    root.style.setProperty('--color-emerald-500', accent);
    root.style.setProperty('--color-emerald-600', accent);
    root.style.setProperty('--color-emerald-700', `color-mix(in srgb, ${accent} 85%, black)`);
    root.style.setProperty('--color-emerald-800', `color-mix(in srgb, ${accent} 70%, black)`);
    root.style.setProperty('--color-emerald-400', `color-mix(in srgb, ${accent} 75%, white)`);
    root.style.setProperty('--color-emerald-300', `color-mix(in srgb, ${accent} 50%, white)`);
    root.style.setProperty('--color-emerald-200', `color-mix(in srgb, ${accent} 30%, white)`);
    root.style.setProperty('--color-emerald-100', `color-mix(in srgb, ${accent} 20%, white)`);
    root.style.setProperty('--color-emerald-50', `color-mix(in srgb, ${accent} 10%, white)`);

    // Dynamic Tailwind utility mappings for Rose/Red (danger/offers)
    root.style.setProperty('--color-rose-500', danger);
    root.style.setProperty('--color-rose-600', danger);
    root.style.setProperty('--color-rose-700', `color-mix(in srgb, ${danger} 85%, black)`);
    root.style.setProperty('--color-red-500', danger);
    root.style.setProperty('--color-red-600', danger);

    // Apply background and text color to body (isolated on /uniqdrop-admin so storefront themes never leak into Admin)
    if (document.body) {
      const isAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/uniqdrop-admin');
      if (isAdminPath) {
        document.body.style.backgroundColor = '#f8fafc';
        document.body.style.color = '#0f172a';
      } else {
        document.body.style.backgroundColor = pageBg;
        document.body.style.color = text;
      }
    }

    // Keep mobile browser address bar theme-color synchronized with primary brand color (TH-09)
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', primary);
    }
  }
}

export const sortProductsDesc = (list: Product[]): Product[] => {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : Infinity;
    const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : Infinity;
    if (orderA !== orderB) return orderA - orderB;

    const timeA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (timeA !== timeB) return timeB - timeA;

    const getNum = (idStr: string) => {
      const match = (idStr || '').match(/\d+/);
      return match ? parseInt(match[0], 10) : 0;
    };
    const numA = getNum(a?.id || '');
    const numB = getNum(b?.id || '');
    if (numA !== numB) return numB - numA;

    return (b?.id || '').localeCompare(a?.id || '');
  });
};

export const normalizeProductDisplayOrders = (products: Product[]): Product[] => {
  if (!Array.isArray(products) || products.length === 0) return products;
  const activeProducts = products
    .filter((p) => p && !p.isDeleted)
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : Infinity;
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : Infinity;
      if (orderA !== orderB) return orderA - orderB;
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return (b.id || '').localeCompare(a.id || '');
    });

  const orderMap = new Map<string, number>();
  activeProducts.forEach((p, idx) => {
    orderMap.set(p.id, idx + 1);
  });

  const updatedList = products.map((p) => {
    if (orderMap.has(p.id)) {
      return { ...p, displayOrder: orderMap.get(p.id)! };
    }
    return p;
  });

  return sortProductsDesc(updatedList);
};

export const reorderProductListByTargetOrder = (
  products: Product[],
  targetItemOrId: Product | string,
  targetOrder: number
): Product[] => {
  if (!Array.isArray(products)) return [];

  const targetId = typeof targetItemOrId === 'string' ? targetItemOrId : targetItemOrId.id;
  let targetItem: Product | undefined = typeof targetItemOrId === 'object' ? { ...targetItemOrId } : undefined;

  const activeProducts = products
    .filter((p) => p && !p.isDeleted && p.id !== targetId)
    .map((p) => ({ ...p }))
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : Infinity;
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : Infinity;
      if (orderA !== orderB) return orderA - orderB;
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return (b.id || '').localeCompare(a.id || '');
    });

  if (!targetItem) {
    const found = products.find((p) => p.id === targetId);
    if (found) {
      targetItem = { ...found };
    }
  }

  if (!targetItem) return products;

  const targetPos = Math.max(1, Math.round(Number(targetOrder) || 1));
  const insertIndex = Math.min(Math.max(0, targetPos - 1), activeProducts.length);

  activeProducts.splice(insertIndex, 0, targetItem);

  const orderMap = new Map<string, number>();
  activeProducts.forEach((p, idx) => {
    orderMap.set(p.id, idx + 1);
  });

  const fullList = products
    .filter((p) => p.id !== targetId)
    .map((p) => {
      if (orderMap.has(p.id)) {
        return { ...p, displayOrder: orderMap.get(p.id)! };
      }
      return p;
    });

  const finalTargetOrder = orderMap.get(targetId) || insertIndex + 1;
  targetItem.displayOrder = finalTargetOrder;
  fullList.push(targetItem);

  return sortProductsDesc(fullList);
};

export const sortCategoriesByOrder = (cats: Category[]): Category[] => {
  return [...cats].sort((a, b) => {
    const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : Infinity;
    const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : Infinity;
    if (orderA !== orderB) return orderA - orderB;
    return (a?.name || '').localeCompare(b?.name || '');
  });
};

export const normalizeCategoryDisplayOrders = (categories: Category[]): Category[] => {
  if (!Array.isArray(categories) || categories.length === 0) return categories;
  const activeCategories = categories
    .filter((c) => c && !c.isDeleted)
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : Infinity;
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : Infinity;
      if (orderA !== orderB) return orderA - orderB;
      return (a?.name || '').localeCompare(b?.name || '');
    });

  const orderMap = new Map<string, number>();
  activeCategories.forEach((c, idx) => {
    orderMap.set(c.id, idx + 1);
  });

  const updatedList = categories.map((c) => {
    if (orderMap.has(c.id)) {
      return {
        ...c,
        displayOrder: orderMap.get(c.id)!,
      };
    }
    return c;
  });

  return sortCategoriesByOrder(updatedList);
};

export const reorderCategoryListByTargetOrder = (
  categories: Category[],
  targetItemOrId: Category | string,
  targetOrder: number
): Category[] => {
  if (!Array.isArray(categories)) return [];

  const targetId = typeof targetItemOrId === 'string' ? targetItemOrId : targetItemOrId.id;
  let targetItem: Category | undefined = typeof targetItemOrId === 'object' ? { ...targetItemOrId } : undefined;

  if (!targetItem) {
    const found = categories.find((c) => c.id === targetId || (targetId && c.slug === targetId));
    if (found) {
      targetItem = { ...found };
    }
  }

  if (!targetItem) return categories;

  const otherActive = categories
    .filter((c) => c && !c.isDeleted && c.id !== targetItem!.id)
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : Infinity;
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : Infinity;
      if (orderA !== orderB) return orderA - orderB;
      return (a?.name || '').localeCompare(b?.name || '');
    });

  const targetPos = Math.max(1, Math.round(Number(targetOrder) || 1));
  const insertIndex = Math.min(Math.max(0, targetPos - 1), otherActive.length);

  otherActive.splice(insertIndex, 0, targetItem);

  const reorderedActive = otherActive.map((c, idx) => ({
    ...c,
    displayOrder: idx + 1,
  }));

  const deletedCats = categories.filter((c) => c && c.isDeleted);
  return [...reorderedActive, ...deletedCats];
};

const DEFAULT_SHIPPING_ZONES: ShippingZone[] = [
  {
    id: 'zone-inside-dhaka',
    name: 'Inside Dhaka',
    code: 'inside_dhaka',
    rate: 80,
    freeShippingThreshold: 2500,
    estimatedDeliveryDays: '1-3 Days',
    codAvailable: true,
    extraKgRate: 20,
    districts: ['Dhaka'],
    isActive: true,
    displayOrder: 1,
  },
  {
    id: 'zone-dhaka-suburbs',
    name: 'Dhaka Suburbs',
    code: 'dhaka_suburbs',
    rate: 100,
    freeShippingThreshold: 2000,
    estimatedDeliveryDays: '2-3 Days',
    codAvailable: true,
    extraKgRate: 25,
    districts: ['Gazipur', 'Narayanganj', 'Savar', 'Keraniganj', 'Tongi'],
    isActive: true,
    displayOrder: 2,
  },
  {
    id: 'zone-outside-dhaka',
    name: 'Outside Dhaka',
    code: 'outside_dhaka',
    rate: 120,
    freeShippingThreshold: 2500,
    estimatedDeliveryDays: '2-4 Days',
    codAvailable: true,
    extraKgRate: 30,
    districts: [
      'Tangail', 'Faridpur', 'Gopalganj', 'Kishoreganj',
      'Madaripur', 'Manikganj', 'Munshiganj', 'Narsingdi', 'Rajbari', 'Shariatpur',
      'Chattogram', "Cox's Bazar", 'Cumilla', 'Feni', 'Brahmanbaria', 'Chandpur',
      'Lakshmipur', 'Noakhali', 'Khagrachhari', 'Rangamati', 'Bandarban',
      'Rajshahi', 'Bogura', 'Joypurhat', 'Naogaon', 'Natore', 'Chapainawabganj', 'Pabna', 'Sirajganj',
      'Khulna', 'Bagerhat', 'Chuadanga', 'Jashore', 'Jhenaidah', 'Kushtia', 'Magura', 'Meherpur', 'Narail', 'Satkhira',
      'Barishal', 'Barguna', 'Bhola', 'Jhalokati', 'Patuakhali', 'Pirojpur',
      'Sylhet', 'Moulvibazar', 'Habiganj', 'Sunamganj',
      'Rangpur', 'Dinajpur', 'Gaibandha', 'Kurigram', 'Lalmonirhat', 'Nilphamari', 'Panchagarh', 'Thakurgaon',
      'Mymensingh', 'Jamalpur', 'Netrokona', 'Sherpur'
    ],
    isActive: true,
    displayOrder: 3,
  },
];

export const ShopProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>(() => {
    try {
      const saved = localStorage.getItem('uniqdrop_shipping_zones');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_SHIPPING_ZONES;
  });
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem('uniqdrop_products');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed.filter((p: any) => p && !p.isDeleted);
          return normalizeProductDisplayOrders(cleaned);
        }
      }
    } catch {
      // ignore
    }
    // Production rule: On fresh devices, never fall back to hardcoded demo/initial products.
    // Instead start with empty array so deleted products NEVER flash before database fetch.
    return [];
  });
  const [categories, setCategories] = useState<Category[]>(() => {
    try {
      const saved = localStorage.getItem('uniqdrop_categories');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sortCategoriesByOrder(parsed.filter((c: any) => c && !c.isDeleted));
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [banners, setBanners] = useState<Banner[]>(() => {
    try {
      const saved = localStorage.getItem('uniqdrop_banners');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [customerReviews, setCustomerReviews] = useState<CustomerReviewImage[]>(() => {
    try {
      const saved = localStorage.getItem('uniqdrop_customer_reviews');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeCustomerReviewDisplayOrders(parsed.filter((r: any) => r && !r.isDeleted)).sort(
            compareCustomerReviewsByOrder
          );
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    try {
      const hasAdminAuth =
        typeof window !== 'undefined' &&
        (sessionStorage.getItem('uniqdrop_admin') === 'true' ||
          Boolean(sessionStorage.getItem('uniqdrop_admin_token')) ||
          window.location.pathname.startsWith('/uniqdrop-admin'));
      if (!hasAdminAuth) return [];
      const saved = localStorage.getItem('uniqdrop_coupons');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  // Never persist Orders (customer PII, internalNotes, ipAddress, deviceFingerprint, TrxID) in browser localStorage (ORD-12)
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      localStorage.removeItem('uniqdrop_orders');
      localStorage.removeItem('uniqdrop_admin_orders');
    } catch { }
    return [];
  });
  // Never persist admin customer directory (PII + internalNotes) in browser localStorage (CUST-08)
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(() => {
    let initialSettings: StoreSettings = {
      aboutPage: DEFAULT_ABOUT_PAGE,
      storeName: 'UniqDrop',
      logoUrl: '',
      phone: '+8801914575749',
      whatsapp: '+8801730655679',
      email: 'support@uniqdrop.com',
      address: 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh',
      shippingFeeInsideDhaka: 60,
      shippingFeeOutsideDhaka: 120,
      freeShippingThreshold: 3000,
      showTopBar: true,
      topbarMode: 'ticker',
      showBreakingNotice: true,
      announcementText: '🎉 Fast Cash on Delivery across all Bangladesh | Code: UNIQ10 for 10% OFF',
      flashSaleEndTime: new Date(Date.now() + 86400000 * 2.5).toISOString(),
      flashSaleActive: true,
      facebookUrl: 'https://facebook.com/uniqdrop.shop',
      instagramUrl: 'https://instagram.com/uniqdrop.shop',
      youtubeUrl: 'https://youtube.com/@uniqdrop',
      tiktokUrl: 'https://tiktok.com/@uniqdrop',
      primaryColor: '#0160FD',
      accentColor: '#10b981',
      advanceDeliveryAmount: 120,
      enableAdvanceDeliveryGlobally: false,
      advanceDeliveryInstruction: 'অর্ডার কনফার্ম করার জন্য বিকাশ/নগদে ডেলিভারি চার্জ অগ্রিম পরিশোধ করা বাধ্যতামূলক।',
      liveChat: DEFAULT_LIVE_CHAT_SETTINGS,
    };

    try {
      const saved = localStorage.getItem('uniqdrop_store_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.storeName) {
          if (!parsed.advanceDeliveryInstruction || !String(parsed.advanceDeliveryInstruction).trim()) {
            parsed.advanceDeliveryInstruction =
              'অর্ডার কনফার্ম করার জন্য বিকাশ/নগদে ডেলিভারি চার্জ অগ্রিম পরিশোধ করা বাধ্যতামূলক।';
          }
          if (parsed.liveChat && typeof parsed.liveChat === 'object') {
            initialSettings.liveChat = parsed.liveChat;
          }
          if (typeof parsed.showTopBar === 'boolean') {
            initialSettings.showTopBar = parsed.showTopBar;
          }
          if (parsed.topbarMode) {
            initialSettings.topbarMode = parsed.topbarMode;
          }
          if (typeof parsed.showBreakingNotice === 'boolean') {
            initialSettings.showBreakingNotice = parsed.showBreakingNotice;
          }
          initialSettings = { ...initialSettings, ...parsed };
        }
      }
    } catch (e) {
      // ignore
    }

    // Apply colors immediately during initialization to prevent load-time flickering
    applyThemeColors(initialSettings);
    return initialSettings;
  });
  const [loading, setLoading] = useState(true);

  // Cart & Wishlist local state (sessionStorage: persistent during active tab & refresh, clears on tab close / new tab)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = sessionStorage.getItem('uniqdrop_cart');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item) => item && item.product && typeof item.product === 'object' && item.product.id && typeof item.product.salePrice === 'number'
        );
      }
      return [];
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      // Check if user is already logged in
      const savedUserStr = sessionStorage.getItem('uniqdrop_user') || localStorage.getItem('uniqdrop_user');
      if (savedUserStr) {
        const parsedUser = JSON.parse(savedUserStr);
        if (parsedUser && parsedUser.id) {
          const userWishlistStr = localStorage.getItem(`uniqdrop_user_wishlist_${parsedUser.id}`);
          if (userWishlistStr) {
            const parsedList = JSON.parse(userWishlistStr);
            if (Array.isArray(parsedList)) return parsedList;
          }
          if (Array.isArray(parsedUser.wishlist)) {
            return parsedUser.wishlist;
          }
        }
      }
      const saved = sessionStorage.getItem('uniqdrop_wishlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [deliveryLocation, setDeliveryLocation] = useState<'Inside Dhaka' | 'Outside Dhaka'>(
    'Inside Dhaka'
  );

  // Search & Filters
  const [filterState, setFilterState] = useState<FilterOptions>(() => {
    let initialSearch = '';
    let initialCategory = 'All';
    let initialSubcategory = '';
    let isTrending = false;
    let isBestSeller = false;
    let isFlashSale = false;

    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        initialSearch = params.get('q') || params.get('search') || params.get('query') || '';
        const catParam = params.get('category');
        if (catParam) initialCategory = catParam;
        const subParam = params.get('sub') || params.get('subcategory');
        if (subParam) initialSubcategory = subParam;

        const lowerPath = window.location.pathname.toLowerCase();

        if (lowerPath === '/top-trending' || lowerPath.startsWith('/top-trending/') || lowerPath === '/trending' || lowerPath.startsWith('/trending/')) {
          isTrending = true;
        } else if (lowerPath === '/best-sellers' || lowerPath.startsWith('/best-sellers/') || lowerPath === '/bestsellers' || lowerPath.startsWith('/bestsellers/')) {
          isBestSeller = true;
        } else if (lowerPath === '/budget-deals' || lowerPath.startsWith('/budget-deals/') || lowerPath === '/flash-deals' || lowerPath.startsWith('/flash-deals/') || lowerPath === '/flash-sale' || lowerPath.startsWith('/flash-sale/')) {
          isFlashSale = true;
        } else if (lowerPath.startsWith('/product-category/') || lowerPath.startsWith('/category/')) {
          const rawCat = window.location.pathname
            .replace(/^\/product-category\//i, '')
            .replace(/^\/category\//i, '')
            .trim();
          const parts = rawCat.split('/').filter(Boolean);
          if (parts[0]) initialCategory = decodeURIComponent(parts[0]);
          if (parts[1]) initialSubcategory = decodeURIComponent(parts[1]);
        }
      } catch {
        // ignore
      }
    }
    return {
      ...defaultFilterState,
      category: initialCategory,
      subcategory: initialSubcategory,
      searchQuery: initialSearch,
      onlyTrending: isTrending,
      onlyBestSeller: isBestSeller,
      onlyFlashSale: isFlashSale,
    };
  });

  // Keep URL query parameter q in sync with filterState.searchQuery
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const currentQ = url.searchParams.get('q') || '';
      const newQ = filterState.searchQuery.trim();
      if (newQ !== currentQ) {
        if (newQ) {
          url.searchParams.set('q', newQ);
        } else {
          url.searchParams.delete('q');
        }
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
  }, [filterState.searchQuery]);

  // UI state
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quickViewProduct, setQuickViewProductState] = useState<Product | null>(null);
  const [activeTab, setActiveTabState] = useState<string>(() => {
    try {
      localStorage.removeItem('uniqdrop_active_tab');
      localStorage.removeItem('uniqdrop_admin');
      localStorage.removeItem('uniqdrop_admin_token');
      const isAdmin = sessionStorage.getItem('uniqdrop_admin') === 'true';

      const search = window.location.search.toLowerCase();
      const pathname = window.location.pathname.toLowerCase();
      const urlHasAdmin =
        pathname === '/uniqdrop-admin' ||
        pathname.startsWith('/uniqdrop-admin/') ||
        pathname.endsWith('/uniqdrop-admin') ||
        pathname.endsWith('/uniqdrop-admin/');

      // 1. Prioritize explicit URL signals first
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam && tabParam !== 'admin') {
        return tabParam;
      }

      if (urlHasAdmin) {
        return 'admin';
      }

      if (pathname.includes('/product/') || search.includes('product=') || params.get('id')) {
        return 'product-detail';
      }

      if (
        pathname === '/shop' ||
        pathname.startsWith('/shop/') ||
        pathname.startsWith('/product-category/') ||
        pathname.startsWith('/category/') ||
        pathname === '/top-trending' ||
        pathname.startsWith('/top-trending/') ||
        pathname === '/trending' ||
        pathname.startsWith('/trending/') ||
        pathname === '/best-sellers' ||
        pathname.startsWith('/best-sellers/') ||
        pathname === '/bestsellers' ||
        pathname.startsWith('/bestsellers/') ||
        pathname === '/budget-deals' ||
        pathname.startsWith('/budget-deals/') ||
        pathname === '/flash-deals' ||
        pathname.startsWith('/flash-deals/') ||
        pathname === '/flash-sale' ||
        pathname.startsWith('/flash-sale/')
      ) {
        return 'shop';
      }

      if (pathname === '/about' || pathname.startsWith('/about/')) {
        return 'about';
      }

      if (pathname === '/contact' || pathname.startsWith('/contact/')) {
        return 'contact';
      }

      if (pathname === '/replacement-policy' || pathname.startsWith('/replacement-policy/')) {
        return 'replacement-policy';
      }

      if (
        pathname === '/shipping-delivery' ||
        pathname.startsWith('/shipping-delivery/') ||
        pathname === '/shipping-policy' ||
        pathname.startsWith('/shipping-policy/')
      ) {
        return 'shipping-delivery';
      }

      if (pathname === '/privacy-policy' || pathname.startsWith('/privacy-policy/')) {
        return 'privacy-policy';
      }

      if (
        pathname === '/terms-conditions' ||
        pathname.startsWith('/terms-conditions/') ||
        pathname === '/terms-and-conditions' ||
        pathname.startsWith('/terms-and-conditions/') ||
        pathname === '/terms' ||
        pathname.startsWith('/terms/')
      ) {
        return 'terms-conditions';
      }

      if (pathname === '/refund-policy' || pathname.startsWith('/refund-policy/')) {
        return 'refund-policy';
      }

      if (pathname === '/tracking' || pathname.startsWith('/tracking/')) {
        return 'tracking';
      }

      if (pathname === '/order-success' || pathname.startsWith('/order-success/')) {
        return 'order-success';
      }

      if (
        pathname === '/account' ||
        pathname.startsWith('/account/') ||
        pathname === '/profile' ||
        pathname.startsWith('/profile/') ||
        pathname === '/settings' ||
        pathname.startsWith('/settings/') ||
        pathname === '/customer' ||
        pathname.startsWith('/customer/')
      ) {
        return 'account';
      }

      if (pathname === '/wishlist' || pathname.startsWith('/wishlist/')) {
        return 'wishlist';
      }

      if (pathname === '/checkout' || pathname.startsWith('/checkout/')) {
        return 'checkout';
      }

      if (pathname === '/cart' || pathname.startsWith('/cart/')) {
        return 'cart';
      }

      if (pathname === '/login' || pathname.startsWith('/login/')) {
        return 'login';
      }

      if (pathname === '/register' || pathname.startsWith('/register/') || pathname === '/signup' || pathname.startsWith('/signup/')) {
        return 'register';
      }

      if (
        pathname === '/reset-password' ||
        pathname.startsWith('/reset-password/') ||
        params.get('reset-token') ||
        params.get('resetToken') ||
        (params.get('token') && (pathname.includes('reset') || search.includes('reset') || search.includes('token')))
      ) {
        return 'reset-password';
      }

      const searchParam = params.get('q') || params.get('search') || params.get('query');
      if (searchParam) {
        return 'shop';
      }

      // 2. Check sessionStorage next (tab-isolated so fresh tabs / search engine entries default to home)
      const savedTab = sessionStorage.getItem('uniqdrop_active_tab');

      if (savedTab) {
        if (savedTab === 'admin') {
          if (isAdmin || urlHasAdmin) return 'admin';
          return 'home';
        }
        return savedTab;
      }
    } catch {
      // ignore
    }
    return 'home';
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpenState] = useState(false);
  const setIsAuthModalOpen = (open: boolean) => {
    if (open) {
      handleSetActiveTab('login');
    }
    setIsAuthModalOpenState(open);
  };

  const handleSetActiveTab = (tab: string) => {
    setQuickViewProductState(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      sessionStorage.setItem('uniqdrop_active_tab', tab);
      localStorage.removeItem('uniqdrop_active_tab');

      const url = new URL(window.location.href);

      const currentPath = window.location.pathname.toLowerCase();
      const currentlyHasAdmin =
        currentPath === '/uniqdrop-admin' ||
        currentPath.startsWith('/uniqdrop-admin/') ||
        currentPath.endsWith('/uniqdrop-admin') ||
        currentPath.endsWith('/uniqdrop-admin/');

      if (tab !== 'admin' && tab !== 'account' && tab !== 'customer' && tab !== 'profile' && tab !== 'settings' && tab !== 'wishlist') {
        localStorage.removeItem('uniqdrop_admin_subtab');
        localStorage.removeItem('uniqdrop_notifications_active_tab');
        sessionStorage.removeItem('uniqdrop_admin_subtab');
        url.searchParams.delete('section');
        url.searchParams.delete('subtab');
        url.searchParams.delete('view');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        sessionStorage.removeItem('uniqdrop_customer_subtab');
      }

      if (tab === 'home') {
        setFilterState((prev) => ({
          ...prev,
          category: 'All',
          subcategory: '',
          searchQuery: '',
          onlyFlashSale: false,
          onlyTrending: false,
          onlyBestSeller: false,
        }));
        url.searchParams.delete('tab');
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        url.searchParams.delete('category');
        url.searchParams.delete('sub');
        url.searchParams.delete('subtab');
        sessionStorage.removeItem('uniqdrop_customer_subtab');
        url.pathname = '/';
      } else if (tab === 'admin') {
        url.pathname = '/uniqdrop-admin';
        url.searchParams.delete('tab');
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        url.searchParams.delete('section');
        url.searchParams.delete('subtab');
        url.searchParams.delete('view');
      } else if (tab === 'shop') {
        if (filterState.onlyTrending) {
          url.pathname = '/top-trending';
        } else if (filterState.onlyBestSeller) {
          url.pathname = '/best-sellers';
        } else if (filterState.onlyFlashSale) {
          url.pathname = '/flash-sale';
        } else if (filterState.category && filterState.category !== 'All' && filterState.category !== 'all') {
          const catSlug = getCategorySlug(filterState.category, categories);
          if (filterState.subcategory) {
            const subSlug = slugify(filterState.subcategory);
            url.pathname = `/product-category/${catSlug}/${subSlug}`;
          } else {
            url.pathname = `/product-category/${catSlug}`;
          }
        } else {
          url.pathname = '/shop';
        }
        url.searchParams.delete('tab');
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        url.searchParams.delete('category');
        url.searchParams.delete('sub');
        url.searchParams.delete('subtab');
        sessionStorage.removeItem('uniqdrop_customer_subtab');
      } else if (
        tab === 'about' ||
        tab === 'contact' ||
        tab === 'tracking' ||
        tab === 'checkout' ||
        tab === 'cart' ||
        tab === 'login' ||
        tab === 'register' ||
        tab === 'order-success' ||
        tab === 'replacement-policy' ||
        tab === 'shipping-delivery' ||
        tab === 'privacy-policy' ||
        tab === 'terms-conditions' ||
        tab === 'refund-policy'
      ) {
        url.pathname = `/${tab}`;
        url.searchParams.delete('tab');
        if (tab !== 'tracking' && tab !== 'order-success') {
          url.searchParams.delete('id');
        }
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        url.searchParams.delete('subtab');
        sessionStorage.removeItem('uniqdrop_customer_subtab');
      } else if (tab === 'reset-password') {
        url.pathname = '/reset-password';
        url.searchParams.delete('tab');
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        url.searchParams.delete('subtab');
        sessionStorage.removeItem('uniqdrop_customer_subtab');
      } else if (tab === 'account' || tab === 'customer') {
        url.pathname = '/account';
        url.searchParams.delete('tab');
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        url.searchParams.delete('category');
        url.searchParams.delete('sub');
        // When entering account from home or other tabs without explicit subtab, default to 'overview'
        const explicitSavedSub = sessionStorage.getItem('uniqdrop_customer_subtab');
        const existingSub = url.searchParams.get('subtab') || url.searchParams.get('section');
        const targetSub = explicitSavedSub && ['overview', 'orders', 'profile', 'settings', 'wishlist', 'addresses', 'tracking', 'support'].includes(explicitSavedSub)
          ? explicitSavedSub
          : (existingSub && ['overview', 'orders', 'profile', 'settings', 'wishlist', 'addresses', 'tracking', 'support'].includes(existingSub) ? existingSub : 'overview');
        url.searchParams.set('subtab', targetSub);
        sessionStorage.setItem('uniqdrop_customer_subtab', targetSub);
        try {
          window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: targetSub }));
        } catch { }
      } else if (tab === 'profile' || tab === 'settings') {
        url.pathname = '/account';
        url.searchParams.delete('tab');
        url.searchParams.set('subtab', 'profile');
        sessionStorage.setItem('uniqdrop_customer_subtab', 'profile');
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        try {
          window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'settings' }));
        } catch { }
      } else if (tab === 'wishlist') {
        url.pathname = '/account';
        url.searchParams.delete('tab');
        url.searchParams.set('subtab', 'wishlist');
        sessionStorage.setItem('uniqdrop_customer_subtab', 'wishlist');
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        try {
          window.dispatchEvent(new CustomEvent('uniqdrop_switch_customer_subtab', { detail: 'wishlist' }));
        } catch { }

        // Immediately trigger fresh server sync for wishlist if user is logged in (skip if user just modified wishlist locally)
        if (user && Date.now() - lastWishlistMutationRef.current > 8000) {
          const syncKey = user.id || user.email || user.phone;
          if (syncKey) {
            const reqStartedAt = Date.now();
            const emailParam = user.email ? `&email=${encodeURIComponent(user.email)}` : '';
            const phoneParam = user.phone ? `&phone=${encodeURIComponent(user.phone)}` : '';
            fetch(getApiUrl(`/api/customers/${encodeURIComponent(syncKey)}/wishlist?_t=${Date.now()}${emailParam}${phoneParam}`))
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (lastWishlistMutationRef.current > reqStartedAt) return;
                if (data && Array.isArray(data.wishlist)) {
                  setWishlist(data.wishlist);
                  if (user.id) {
                    try {
                      localStorage.setItem(`uniqdrop_user_wishlist_${user.id}`, JSON.stringify(data.wishlist));
                    } catch { }
                  }
                }
              })
              .catch(() => { });
          }
        }
      } else {
        url.searchParams.set('tab', tab);
        url.searchParams.delete('id');
        url.searchParams.delete('product');
        url.searchParams.delete('portal');
        url.searchParams.delete('admin');
        if (url.pathname.includes('/product/') || url.pathname.includes('/admin') || url.pathname.includes('/uniqdrop-admin')) {
          url.pathname = '/';
        }
      }

      if (currentlyHasAdmin && tab !== 'admin') {
        setLoading(true);
        setActiveTabState(tab);
        window.history.pushState({}, '', url.toString());
        setTimeout(() => {
          setLoading(false);
        }, 500);
        return;
      }

      setActiveTabState(tab);
      window.history.pushState({}, '', url.toString());
    } catch (e) {
      setActiveTabState(tab);
    }
  };

  const navigateToCategory = (categoryInput: string, subcategoryInput?: string) => {
    setQuickViewProductState(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const isAll = !categoryInput || categoryInput.toLowerCase() === 'all';
    const targetCat = isAll ? 'All' : categoryInput;
    const targetSub = subcategoryInput ? subcategoryInput.trim() : '';

    setFilterState((prev) => ({
      ...prev,
      category: targetCat,
      subcategory: targetSub,
      searchQuery: '',
      onlyFlashSale: false,
      onlyTrending: false,
      onlyBestSeller: false,
    }));

    setActiveTabState('shop');
    sessionStorage.setItem('uniqdrop_active_tab', 'shop');
    localStorage.removeItem('uniqdrop_active_tab');

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('tab');
      url.searchParams.delete('id');
      url.searchParams.delete('product');
      url.searchParams.delete('portal');
      url.searchParams.delete('admin');
      url.searchParams.delete('category');
      url.searchParams.delete('sub');

      if (isAll) {
        url.pathname = '/shop';
      } else {
        const catSlug = getCategorySlug(targetCat, categories);
        if (targetSub) {
          const subSlug = slugify(targetSub);
          url.pathname = `/product-category/${catSlug}/${subSlug}`;
        } else {
          url.pathname = `/product-category/${catSlug}`;
        }
      }

      window.history.pushState({}, '', url.toString());
    } catch (e) {
      // ignore
    }
  };

  const navigateToCollection = (collection: 'top-trending' | 'best-sellers' | 'budget-deals' | 'flash-deals' | 'trending' | 'bestsellers' | 'flash-sale') => {
    setQuickViewProductState(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const isTrending = collection === 'top-trending' || collection === 'trending';
    const isBestSeller = collection === 'best-sellers' || collection === 'bestsellers';
    const isFlashSale = collection === 'budget-deals' || collection === 'flash-deals' || collection === 'flash-sale';

    setFilterState((prev) => ({
      ...prev,
      category: 'All',
      subcategory: '',
      searchQuery: '',
      onlyFlashSale: isFlashSale,
      onlyTrending: isTrending,
      onlyBestSeller: isBestSeller,
    }));

    setActiveTabState('shop');
    sessionStorage.setItem('uniqdrop_active_tab', 'shop');
    localStorage.removeItem('uniqdrop_active_tab');

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('tab');
      url.searchParams.delete('id');
      url.searchParams.delete('product');
      url.searchParams.delete('portal');
      url.searchParams.delete('admin');
      url.searchParams.delete('category');
      url.searchParams.delete('sub');

      if (isTrending) {
        url.pathname = '/top-trending';
      } else if (isBestSeller) {
        url.pathname = '/best-sellers';
      } else if (isFlashSale) {
        url.pathname = '/flash-sale';
      } else {
        url.pathname = '/shop';
      }

      window.history.pushState({}, '', url.toString());
    } catch (e) {
      // ignore
    }
  };

  const openProductDetail = (prod: Product) => {
    setSelectedProduct(prod);
    setQuickViewProductState(null);
    setActiveTabState('product-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      sessionStorage.setItem('uniqdrop_active_tab', 'product-detail');
      localStorage.removeItem('uniqdrop_active_tab');
      sessionStorage.setItem('uniqdrop_selected_product_id', prod.id);
      localStorage.setItem('uniqdrop_selected_product_id', prod.id);

      const slug = getProductSlug(prod);
      const url = new URL(window.location.href);
      url.pathname = `/product/${slug}`;
      url.searchParams.delete('tab');
      url.searchParams.delete('id');
      url.searchParams.delete('product');
      url.searchParams.delete('portal');
      url.searchParams.delete('admin');

      window.history.pushState({}, '', url.toString());
    } catch (e) {
      // ignore
    }
  };

  const setQuickViewProduct = (prod: Product | null) => {
    setQuickViewProductState(prod);
  };

  // Sync state with URL or sessionStorage during browser history actions (popstate)
  useEffect(() => {
    const handlePopState = () => {
      try {
        const search = window.location.search;
        const pathname = window.location.pathname;

        const matchedProd = findProductFromUrl(pathname, search, products);
        if (matchedProd) {
          setSelectedProduct(matchedProd);
          setActiveTabState('product-detail');
          sessionStorage.setItem('uniqdrop_active_tab', 'product-detail');
          sessionStorage.setItem('uniqdrop_selected_product_id', matchedProd.id);
          return;
        }

        const params = new URLSearchParams(search);
        let tabParam = params.get('tab');

        const pathLower = pathname.toLowerCase();
        const urlHasAdmin =
          pathLower === '/uniqdrop-admin' ||
          pathLower.startsWith('/uniqdrop-admin/') ||
          pathLower.endsWith('/uniqdrop-admin') ||
          pathLower.endsWith('/uniqdrop-admin/');
        const isAdmin = sessionStorage.getItem('uniqdrop_admin') === 'true';

        if (urlHasAdmin) {
          tabParam = 'admin';
        } else if (pathLower === '/' || pathLower === '' || pathLower === '/index.html') {
          tabParam = 'home';
        } else if (pathLower === '/top-trending' || pathLower.startsWith('/top-trending/') || pathLower === '/trending' || pathLower.startsWith('/trending/')) {
          tabParam = 'shop';
          setFilterState((prev) => ({
            ...prev,
            category: 'All',
            subcategory: '',
            searchQuery: '',
            onlyTrending: true,
            onlyBestSeller: false,
            onlyFlashSale: false,
          }));
        } else if (pathLower === '/best-sellers' || pathLower.startsWith('/best-sellers/') || pathLower === '/bestsellers' || pathLower.startsWith('/bestsellers/')) {
          tabParam = 'shop';
          setFilterState((prev) => ({
            ...prev,
            category: 'All',
            subcategory: '',
            searchQuery: '',
            onlyTrending: false,
            onlyBestSeller: true,
            onlyFlashSale: false,
          }));
        } else if (pathLower === '/budget-deals' || pathLower.startsWith('/budget-deals/') || pathLower === '/flash-deals' || pathLower.startsWith('/flash-deals/') || pathLower === '/flash-sale' || pathLower.startsWith('/flash-sale/')) {
          tabParam = 'shop';
          setFilterState((prev) => ({
            ...prev,
            category: 'All',
            subcategory: '',
            searchQuery: '',
            onlyTrending: false,
            onlyBestSeller: false,
            onlyFlashSale: true,
          }));
        } else if (pathLower.startsWith('/product-category/') || pathLower.startsWith('/category/')) {
          tabParam = 'shop';
          const raw = pathname
            .replace(/^\/product-category\//i, '')
            .replace(/^\/category\//i, '')
            .trim();
          const parts = raw.split('/').filter(Boolean);
          const catPart = parts[0] ? decodeURIComponent(parts[0]).toLowerCase() : 'All';
          const subPart = parts[1] ? decodeURIComponent(parts[1]).toLowerCase() : '';

          const matchedCategory = categories.find(
            (c) =>
              (c.slug && c.slug.toLowerCase() === catPart) ||
              (c.name && c.name.toLowerCase() === catPart) ||
              (c.name && slugify(c.name).toLowerCase() === catPart)
          );

          let matchedSub = subPart || '';
          if (matchedCategory && matchedCategory.subcategories && subPart) {
            const foundSub = matchedCategory.subcategories.find(
              (s) => slugify(s).toLowerCase() === subPart || s.toLowerCase() === subPart
            );
            if (foundSub) matchedSub = foundSub;
          }

          setFilterState((prev) => ({
            ...prev,
            category: matchedCategory ? matchedCategory.slug || matchedCategory.name : (catPart || 'All'),
            subcategory: matchedSub,
            onlyFlashSale: false,
            onlyTrending: false,
            onlyBestSeller: false,
          }));
        } else if (pathLower === '/shop' || pathLower.startsWith('/shop/')) {
          tabParam = 'shop';
          setFilterState((prev) => ({
            ...prev,
            category: 'All',
            subcategory: '',
            onlyFlashSale: false,
            onlyTrending: false,
            onlyBestSeller: false,
          }));
        } else if (pathLower === '/about' || pathLower.startsWith('/about/')) {
          tabParam = 'about';
        } else if (pathLower === '/contact' || pathLower.startsWith('/contact/')) {
          tabParam = 'contact';
        } else if (pathLower === '/wishlist' || pathLower.startsWith('/wishlist/')) {
          tabParam = 'wishlist';
        } else if (
          pathLower === '/reset-password' ||
          pathLower.startsWith('/reset-password/') ||
          params.get('reset-token') ||
          params.get('resetToken') ||
          (params.get('token') && (pathLower.includes('reset') || search.toLowerCase().includes('reset') || search.toLowerCase().includes('token')))
        ) {
          tabParam = 'reset-password';
        } else if (pathLower === '/replacement-policy' || pathLower.startsWith('/replacement-policy/')) {
          tabParam = 'replacement-policy';
        } else if (
          pathLower === '/shipping-delivery' ||
          pathLower.startsWith('/shipping-delivery/') ||
          pathLower === '/shipping-policy' ||
          pathLower.startsWith('/shipping-policy/')
        ) {
          tabParam = 'shipping-delivery';
        } else if (pathLower === '/privacy-policy' || pathLower.startsWith('/privacy-policy/')) {
          tabParam = 'privacy-policy';
        } else if (
          pathLower === '/terms-conditions' ||
          pathLower.startsWith('/terms-conditions/') ||
          pathLower === '/terms-and-conditions' ||
          pathLower.startsWith('/terms-and-conditions/') ||
          pathLower === '/terms' ||
          pathLower.startsWith('/terms/')
        ) {
          tabParam = 'terms-conditions';
        } else if (pathLower === '/refund-policy' || pathLower.startsWith('/refund-policy/')) {
          tabParam = 'refund-policy';
        } else if (
          pathLower === '/tracking' ||
          pathLower.startsWith('/tracking/') ||
          pathLower === '/track-order' ||
          pathLower.startsWith('/track-order/')
        ) {
          tabParam = 'tracking';
        } else if (pathLower === '/order-success' || pathLower.startsWith('/order-success/')) {
          tabParam = 'order-success';
        } else if (
          pathLower === '/account' ||
          pathLower.startsWith('/account/') ||
          pathLower === '/profile' ||
          pathLower.startsWith('/profile/') ||
          pathLower === '/customer' ||
          pathLower.startsWith('/customer/')
        ) {
          tabParam = 'account';
        } else if (pathLower === '/checkout' || pathLower.startsWith('/checkout/')) {
          tabParam = 'checkout';
        } else if (pathLower === '/cart' || pathLower.startsWith('/cart/')) {
          tabParam = 'cart';
        } else if (pathLower === '/login' || pathLower.startsWith('/login/')) {
          tabParam = 'login';
        } else if (pathLower === '/register' || pathLower.startsWith('/register/') || pathLower === '/signup' || pathLower.startsWith('/signup/')) {
          tabParam = 'register';
        } else if (!tabParam || tabParam === 'admin') {
          tabParam = 'home';
        }

        if (tabParam === 'admin' && !isAdmin && !urlHasAdmin) {
          tabParam = 'home';
        }

        const targetTab = tabParam || 'home';
        if (targetTab === 'home') {
          setFilterState((prev) => ({
            ...prev,
            category: 'All',
            subcategory: '',
            searchQuery: '',
            onlyFlashSale: false,
            onlyTrending: false,
            onlyBestSeller: false,
          }));
        }
        setActiveTabState(targetTab);
        sessionStorage.setItem('uniqdrop_active_tab', targetTab);
      } catch (e) {
        // ignore
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [products]);

  // Sync state with URL or sessionStorage when products are loaded on startup
  const hasInitializedFromUrlRef = useRef(false);

  useEffect(() => {
    if (products.length > 0) {
      try {
        const search = window.location.search;
        const pathname = window.location.pathname;

        const matchedProd = findProductFromUrl(pathname, search, products);
        if (matchedProd) {
          setSelectedProduct(matchedProd);
          setActiveTabState((prev) => (prev === 'product-detail' ? prev : 'product-detail'));

          // Cleanly normalize URL to canonical /product/:slug format
          const canonicalSlug = getProductSlug(matchedProd);
          const url = new URL(window.location.href);
          if (!url.pathname.includes(`/product/${canonicalSlug}`)) {
            url.pathname = `/product/${canonicalSlug}`;
            url.searchParams.delete('tab');
            url.searchParams.delete('id');
            url.searchParams.delete('product');
            window.history.replaceState({}, '', url.toString());
          }
          return;
        }

        if (!hasInitializedFromUrlRef.current) {
          hasInitializedFromUrlRef.current = true;
          const params = new URLSearchParams(search);
          let tabParam = params.get('tab');
          let idParam = params.get('id');

          const pathLower = pathname.toLowerCase();
          const urlHasAdmin =
            pathLower === '/uniqdrop-admin' ||
            pathLower.startsWith('/uniqdrop-admin/') ||
            pathLower.endsWith('/uniqdrop-admin') ||
            pathLower.endsWith('/uniqdrop-admin/');
          const isAdmin = sessionStorage.getItem('uniqdrop_admin') === 'true';

          if (urlHasAdmin) {
            tabParam = 'admin';
          } else if (pathLower === '/' || pathLower === '' || pathLower === '/index.html') {
            if (!tabParam || tabParam === 'admin') tabParam = 'home';
          } else if (pathLower === '/top-trending' || pathLower.startsWith('/top-trending/') || pathLower === '/trending' || pathLower.startsWith('/trending/')) {
            tabParam = 'shop';
            setFilterState((prev) => ({
              ...prev,
              category: 'All',
              subcategory: '',
              searchQuery: '',
              onlyTrending: true,
              onlyBestSeller: false,
              onlyFlashSale: false,
            }));
          } else if (pathLower === '/best-sellers' || pathLower.startsWith('/best-sellers/') || pathLower === '/bestsellers' || pathLower.startsWith('/bestsellers/')) {
            tabParam = 'shop';
            setFilterState((prev) => ({
              ...prev,
              category: 'All',
              subcategory: '',
              searchQuery: '',
              onlyTrending: false,
              onlyBestSeller: true,
              onlyFlashSale: false,
            }));
          } else if (pathLower === '/budget-deals' || pathLower.startsWith('/budget-deals/') || pathLower === '/flash-deals' || pathLower.startsWith('/flash-deals/') || pathLower === '/flash-sale' || pathLower.startsWith('/flash-sale/')) {
            tabParam = 'shop';
            setFilterState((prev) => ({
              ...prev,
              category: 'All',
              subcategory: '',
              searchQuery: '',
              onlyTrending: false,
              onlyBestSeller: false,
              onlyFlashSale: true,
            }));
          } else if (pathLower.startsWith('/product-category/') || pathLower.startsWith('/category/')) {
            tabParam = 'shop';
            const raw = pathname
              .replace(/^\/product-category\//i, '')
              .replace(/^\/category\//i, '')
              .trim();
            const parts = raw.split('/').filter(Boolean);
            const catSlug = parts[0] ? decodeURIComponent(parts[0]).toLowerCase() : '';
            const subSlug = parts[1] ? decodeURIComponent(parts[1]).toLowerCase() : '';

            const matchedCategory = categories.find(
              (c) =>
                (c.slug && c.slug.toLowerCase() === catSlug) ||
                (c.name && c.name.toLowerCase() === catSlug) ||
                (c.name && slugify(c.name).toLowerCase() === catSlug)
            );

            let matchedSub = subSlug || '';
            if (matchedCategory && matchedCategory.subcategories && subSlug) {
              const foundSub = matchedCategory.subcategories.find(
                (s) => slugify(s).toLowerCase() === subSlug || s.toLowerCase() === subSlug
              );
              if (foundSub) matchedSub = foundSub;
            }

            setFilterState((prev) => ({
              ...prev,
              category: matchedCategory ? matchedCategory.slug || matchedCategory.name : (catSlug || 'All'),
              subcategory: matchedSub,
            }));
          } else if (pathLower === '/shop' || pathLower.startsWith('/shop/')) {
            tabParam = 'shop';
          } else if (pathLower === '/about' || pathLower.startsWith('/about/')) {
            tabParam = 'about';
          } else if (pathLower === '/contact' || pathLower.startsWith('/contact/')) {
            tabParam = 'contact';
          } else if (pathLower === '/wishlist' || pathLower.startsWith('/wishlist/')) {
            tabParam = 'wishlist';
          } else if (
            pathLower === '/reset-password' ||
            pathLower.startsWith('/reset-password/') ||
            params.get('reset-token') ||
            params.get('resetToken') ||
            (params.get('token') && (pathLower.includes('reset') || search.toLowerCase().includes('reset') || search.toLowerCase().includes('token')))
          ) {
            tabParam = 'reset-password';
          } else if (pathLower === '/replacement-policy' || pathLower.startsWith('/replacement-policy/')) {
            tabParam = 'replacement-policy';
          } else if (
            pathLower === '/shipping-delivery' ||
            pathLower.startsWith('/shipping-delivery/') ||
            pathLower === '/shipping-policy' ||
            pathLower.startsWith('/shipping-policy/')
          ) {
            tabParam = 'shipping-delivery';
          } else if (pathLower === '/privacy-policy' || pathLower.startsWith('/privacy-policy/')) {
            tabParam = 'privacy-policy';
          } else if (
            pathLower === '/terms-conditions' ||
            pathLower.startsWith('/terms-conditions/') ||
            pathLower === '/terms-and-conditions' ||
            pathLower.startsWith('/terms-and-conditions/') ||
            pathLower === '/terms' ||
            pathLower.startsWith('/terms/')
          ) {
            tabParam = 'terms-conditions';
          } else if (pathLower === '/refund-policy' || pathLower.startsWith('/refund-policy/')) {
            tabParam = 'refund-policy';
          } else if (
            pathLower === '/tracking' ||
            pathLower.startsWith('/tracking/') ||
            pathLower === '/track-order' ||
            pathLower.startsWith('/track-order/')
          ) {
            tabParam = 'tracking';
          } else if (pathLower === '/order-success' || pathLower.startsWith('/order-success/')) {
            tabParam = 'order-success';
          } else if (
            pathLower === '/account' ||
            pathLower.startsWith('/account/') ||
            pathLower === '/profile' ||
            pathLower.startsWith('/profile/') ||
            pathLower === '/customer' ||
            pathLower.startsWith('/customer/')
          ) {
            tabParam = 'account';
          } else if (pathLower === '/checkout' || pathLower.startsWith('/checkout/')) {
            if (!tabParam) tabParam = 'checkout';
          } else if (pathLower === '/cart' || pathLower.startsWith('/cart/')) {
            if (!tabParam) tabParam = 'cart';
          } else if (pathLower === '/login' || pathLower.startsWith('/login/')) {
            if (!tabParam) tabParam = 'login';
          } else if (pathLower === '/register' || pathLower.startsWith('/register/') || pathLower === '/signup' || pathLower.startsWith('/signup/')) {
            if (!tabParam) tabParam = 'register';
          } else if (!tabParam) {
            tabParam = sessionStorage.getItem('uniqdrop_active_tab') || 'home';
          }

          if (tabParam === 'admin' && !urlHasAdmin && !isAdmin) {
            tabParam = 'home';
          }

          if (tabParam === 'product-detail' && !idParam) {
            idParam = sessionStorage.getItem('uniqdrop_selected_product_id') || localStorage.getItem('uniqdrop_selected_product_id');
          }

          if (tabParam === 'product-detail' && idParam) {
            const matched = products.find((p) => p.id === idParam || getProductSlug(p) === idParam);
            if (matched) {
              setSelectedProduct(matched);
              setActiveTabState('product-detail');
            }
          } else if (tabParam && tabParam !== 'product-detail') {
            setActiveTabState((prev) => (prev === tabParam ? prev : tabParam!));
          }
        }
      } catch (e) {
        // ignore
      }
    }
  }, [products]);

  // Reactive auto-sync: keep selectedProduct & quickViewProduct up to date whenever products array is modified
  useEffect(() => {
    if (products.length > 0) {
      if (selectedProduct?.id) {
        const live = products.find(
          (p) => p && (p.id === selectedProduct.id || (selectedProduct.slug && p.slug === selectedProduct.slug))
        );
        if (live && live !== selectedProduct) {
          setSelectedProduct(live);
        }
      }
      if (quickViewProduct?.id) {
        const liveQuick = products.find(
          (p) => p && (p.id === quickViewProduct.id || (quickViewProduct.slug && p.slug === quickViewProduct.slug))
        );
        if (liveQuick && liveQuick !== quickViewProduct) {
          setQuickViewProductState(liveQuick);
        }
      }
    }
  }, [products]);

  // Clean up legacy inactivity storage key
  useEffect(() => {
    try {
      localStorage.removeItem('uniqdrop_last_activity');
    } catch { }
  }, []);

  // Auth state
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>(() => {
    try {
      const saved = localStorage.getItem('uniqdrop_registered_users');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      return defaultRegisteredUsers;
    } catch {
      return defaultRegisteredUsers;
    }
  });

  useEffect(() => {
    localStorage.setItem('uniqdrop_registered_users', JSON.stringify(registeredUsers));
  }, [registeredUsers]);

  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const sessionSaved = sessionStorage.getItem('uniqdrop_user');
      if (sessionSaved) return JSON.parse(sessionSaved);
      const localSaved = localStorage.getItem('uniqdrop_user');
      if (localSaved) {
        sessionStorage.setItem('uniqdrop_user', localSaved);
        return JSON.parse(localSaved);
      }
      return null;
    } catch {
      return null;
    }
  });

  // Automatically keep user session synced to both sessionStorage and localStorage
  useEffect(() => {
    try {
      if (user) {
        sessionStorage.setItem('uniqdrop_user', JSON.stringify(user));
        localStorage.setItem('uniqdrop_user', JSON.stringify(user));
      }
    } catch (e) {
      console.warn('User storage sync error:', e);
    }
  }, [user]);

  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    try {
      // Security: Purge legacy permanent localStorage keys so admin login is strictly tab-session bound
      localStorage.removeItem('uniqdrop_admin');
      localStorage.removeItem('uniqdrop_admin_token');

      const isSessionAdmin = sessionStorage.getItem('uniqdrop_admin') === 'true';
      const lastActiveStr = sessionStorage.getItem('uniqdrop_admin_last_active');

      if (isSessionAdmin && lastActiveStr) {
        const elapsed = Date.now() - parseInt(lastActiveStr, 10);
        // 30 minutes session timeout check
        if (elapsed > 30 * 60 * 1000) {
          sessionStorage.removeItem('uniqdrop_admin');
          sessionStorage.removeItem('uniqdrop_admin_token');
          sessionStorage.removeItem('uniqdrop_admin_last_active');
          return false;
        }
      }

      return isSessionAdmin;
    } catch {
      return false;
    }
  });

  const [adminUser, setAdminUser] = useState<AdminProfile | null>(() => {
    try {
      localStorage.removeItem('uniqdrop_admin_user');
      const stored = sessionStorage.getItem('uniqdrop_admin_user');
      if (stored) return JSON.parse(stored);
    } catch { }
    return null;
  });

  const can = useCallback(
    (module: RbacModuleKey, action: RbacAction = 'view'): boolean => {
      return hasPermission(adminUser, module, action);
    },
    [adminUser]
  );

  // Instant Force-Logout listener when backend revokes a session (role/status/permission changed)
  useEffect(() => {
    const handleForceLogout = (evt: Event) => {
      const detail = (evt as CustomEvent)?.detail || {};
      setIsAdminLoggedIn(false);
      setAdminUser(null);
      try {
        sessionStorage.removeItem('uniqdrop_admin');
        sessionStorage.removeItem('uniqdrop_admin_token');
        sessionStorage.removeItem('uniqdrop_admin_last_active');
        sessionStorage.removeItem('uniqdrop_admin_user');
        sessionStorage.removeItem('uniqdrop_admin_subtab');
        sessionStorage.removeItem('uniqdrop_admin_staff_list');
        sessionStorage.removeItem('uniqdrop_admin_roles_list');
        sessionStorage.removeItem('uniqdrop_admin_audit_logs');
        localStorage.removeItem('uniqdrop_admin');
        localStorage.removeItem('uniqdrop_admin_token');
        localStorage.removeItem('uniqdrop_admin_user');
        localStorage.removeItem('uniqdrop_admin_subtab');
        localStorage.removeItem('uniqdrop_admin_staff_list');
        localStorage.removeItem('uniqdrop_admin_roles_list');
        localStorage.removeItem('uniqdrop_admin_audit_logs');
        localStorage.removeItem('uniqdrop_admin_orders');
        localStorage.removeItem('uniqdrop_orders');
        localStorage.removeItem('uniqdrop_courier_consignments');
        localStorage.removeItem('uniqdrop_payment_transactions');
        localStorage.removeItem('uniqdrop_blocked_ips');
        localStorage.removeItem('uniqdrop_blocked_devices');
        localStorage.removeItem('uniqdrop_blocked_phones');
        localStorage.removeItem('uniqdrop_fraud_logs');
        localStorage.removeItem('uniqdrop_admin_shipping_zones');
        localStorage.removeItem('uniqdrop_admin_notifications_cache');
        localStorage.removeItem('uniqdrop_notifications_active_tab');
        localStorage.removeItem('uniqdrop_contact_messages');
        localStorage.removeItem('uniqdrop_customers');
        localStorage.removeItem('uniqdrop_expenses');
        localStorage.removeItem('uniqdrop_abandoned_checkouts');
      } catch { }
      setOrders([]);
      setIsAdminDataLoaded(false);
      setCourierConsignments([]);
      setPaymentTransactions([]);
      setBlockedIps([]);
      setBlockedDevices([]);
      setBlockedPhones([]);
      setFraudLogs([]);
      setContactMessages([]);
      setCustomers([]);
      setBlockedCustomers([]);
      setExpenses([]);
      setAbandonedCheckouts([]);
      showToast(
        detail.message || 'Your admin session was revoked. Please sign in again.',
        'warning',
        6000
      );
    };

    window.addEventListener('uniqdrop-admin-force-logout', handleForceLogout);
    return () => window.removeEventListener('uniqdrop-admin-force-logout', handleForceLogout);
  }, []);

  // Admin Inactivity Auto-Logout Controller (30 Minutes Idle Timeout)
  useEffect(() => {
    if (!isAdminLoggedIn) return;

    const ADMIN_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes of inactivity
    let lastAdminWrite = 0;

    const updateAdminActivity = () => {
      const now = Date.now();
      if (now - lastAdminWrite > 30000) {
        lastAdminWrite = now;
        try {
          sessionStorage.setItem('uniqdrop_admin_last_active', now.toString());
        } catch {
          // ignore
        }
      }
    };

    const checkAdminTimeout = () => {
      try {
        const lastActiveStr = sessionStorage.getItem('uniqdrop_admin_last_active');
        if (lastActiveStr) {
          const elapsed = Date.now() - parseInt(lastActiveStr, 10);
          if (elapsed >= ADMIN_INACTIVITY_TIMEOUT_MS) {
            setIsAdminLoggedIn(false);
            setAdminUser(null);
            sessionStorage.removeItem('uniqdrop_admin');
            sessionStorage.removeItem('uniqdrop_admin_token');
            sessionStorage.removeItem('uniqdrop_admin_last_active');
            sessionStorage.removeItem('uniqdrop_admin_user');
            sessionStorage.removeItem('uniqdrop_admin_subtab');
            sessionStorage.removeItem('uniqdrop_admin_staff_list');
            sessionStorage.removeItem('uniqdrop_admin_roles_list');
            sessionStorage.removeItem('uniqdrop_admin_audit_logs');
            localStorage.removeItem('uniqdrop_admin');
            localStorage.removeItem('uniqdrop_admin_token');
            localStorage.removeItem('uniqdrop_admin_user');
            localStorage.removeItem('uniqdrop_admin_subtab');
            localStorage.removeItem('uniqdrop_admin_staff_list');
            localStorage.removeItem('uniqdrop_admin_roles_list');
            localStorage.removeItem('uniqdrop_admin_audit_logs');
            localStorage.removeItem('uniqdrop_admin_orders');
            localStorage.removeItem('uniqdrop_orders');
            localStorage.removeItem('uniqdrop_courier_consignments');
            localStorage.removeItem('uniqdrop_payment_transactions');
            localStorage.removeItem('uniqdrop_blocked_ips');
            localStorage.removeItem('uniqdrop_blocked_devices');
            localStorage.removeItem('uniqdrop_blocked_phones');
            localStorage.removeItem('uniqdrop_fraud_logs');
            localStorage.removeItem('uniqdrop_admin_notifications_cache');
            localStorage.removeItem('uniqdrop_notifications_active_tab');
            localStorage.removeItem('uniqdrop_contact_messages');
            localStorage.removeItem('uniqdrop_customers');
            localStorage.removeItem('uniqdrop_expenses');
            localStorage.removeItem('uniqdrop_abandoned_checkouts');
            setOrders([]);
            setIsAdminDataLoaded(false);
            setCourierConsignments([]);
            setPaymentTransactions([]);
            setBlockedIps([]);
            setBlockedDevices([]);
            setBlockedPhones([]);
            setFraudLogs([]);
            setContactMessages([]);
            setCustomers([]);
            setBlockedCustomers([]);
            setExpenses([]);
            setAbandonedCheckouts([]);
            showToast('Admin session expired due to 30 minutes of inactivity. Please log in again.', 'warning');
          }
        }
      } catch {
        // ignore
      }
    };

    let timer: any;

    const handleAdminUserInteraction = () => {
      updateAdminActivity();
      clearTimeout(timer);
      timer = setTimeout(checkAdminTimeout, ADMIN_INACTIVITY_TIMEOUT_MS);
    };

    updateAdminActivity();
    timer = setTimeout(checkAdminTimeout, ADMIN_INACTIVITY_TIMEOUT_MS);

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((evt) => window.addEventListener(evt, handleAdminUserInteraction, { passive: true }));

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleAdminUserInteraction));
      clearTimeout(timer);
    };
  }, [isAdminLoggedIn]);

  // Reviews state
  const [reviews, setReviews] = useState<Review[]>(() => initialReviews);

  // Toasts with smart deduplication and rapid-fire replacement
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const lastToastRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });
  const lastCategoryMutationTimeRef = useRef<number>(0);
  const lastProductMutationTimeRef = useRef<number>(0);
  const lastCustomerReviewMutationTimeRef = useRef<number>(0);
  const recentOrderMutationsRef = useRef<
    Map<string, Partial<Order> & { timestamp: number }>
  >(new Map());

  const showToast = (
    text: string,
    type: 'success' | 'info' | 'error' | 'warning' = 'info',
    duration = 2400
  ) => {
    if (!text) return;

    // Normalize and streamline notification text to be clean, short, and professional like reference image
    let cleanText = text.trim();
    cleanText = cleanText
      .replace(/^Product\s+"[^"]+"\s+(published|added)\s+successfully!?/i, 'Product saved successfully.')
      .replace(/^Product\s+"[^"]+"\s+updated\s+successfully!?/i, 'Product updated successfully.')
      .replace(/^Product\s+"[^"]+"\s+deleted\s+successfully!?/i, 'Product deleted successfully.')
      .replace(/^Category\s+"[^"]+"\s+(created|added)!?/i, 'Category saved successfully.')
      .replace(/^Category\s+"[^"]+"\s+updated!?/i, 'Category updated successfully.')
      .replace(/^Category\s+"[^"]+"\s+deleted!?/i, 'Category deleted successfully.')
      .replace(/^Banner\s+"[^"]+"\s+(created|added)!?/i, 'Banner saved successfully.')
      .replace(/^Banner\s+"[^"]+"\s+updated!?/i, 'Banner updated successfully.')
      .replace(/^Coupon\s+'[^']+'\s+created\s+successfully!?/i, 'Coupon created successfully.')
      .replace(/^Coupon\s+updated\s+successfully!?/i, 'Coupon updated successfully.')
      .replace(/^Settings\s+updated\s+successfully!?/i, 'Settings saved successfully.')
      .replace(/^Add to cart!?/i, 'Item added to cart.')
      .replace(/^Added to wishlist!?/i, 'Added to wishlist.')
      .replace(/^Removed from wishlist!?/i, 'Removed from wishlist.')
      .replace(/!+$/, '.');

    if (!/[.!?]$/.test(cleanText) && cleanText.length < 50) {
      cleanText += '.';
    }

    const now = Date.now();
    const prevTime = lastToastRef.current.time;
    const prevText = lastToastRef.current.text;

    // 1. Prevent duplicate notification with same text within 1200ms
    if (prevText === cleanText && now - prevTime < 1200) {
      return;
    }

    lastToastRef.current = { text: cleanText, time: now };
    const id = Math.random().toString(36).substring(2, 9);

    setToasts((prev) => {
      // 2. If a new toast is fired within 500ms of previous one, replace the older one
      // to avoid visual doubling/stacking of notifications
      if (prev.length > 0 && now - prevTime < 500) {
        return [...prev.slice(0, -1), { id, text: cleanText, type }];
      }
      const trimmed = prev.slice(-1);
      return [...trimmed, { id, text: cleanText, type }];
    });

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Save cart storage (tab session based)
  useEffect(() => {
    try {
      sessionStorage.setItem('uniqdrop_cart', JSON.stringify(cart));
      localStorage.removeItem('uniqdrop_cart');
    } catch (e) {
      // ignore
    }
  }, [cart]);

  const prevWishlistUserIdRef = useRef<string | null>(null);
  const lastWishlistMutationRef = useRef<number>(0);

  // Force customer logout listener (e.g., invalid/expired token or account suspended/blocked by admin)
  useEffect(() => {
    const handleForceCustomerLogout = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      setCustomerToken(null);
      prevWishlistUserIdRef.current = null;
      userRef.current = null;
      setUser(null);
      setWishlist([]);
      if (!isAdminLoggedInRef.current) setOrders([]);
      try {
        sessionStorage.removeItem('uniqdrop_user');
        localStorage.removeItem('uniqdrop_user');
        localStorage.removeItem('uniqdrop_orders');
        sessionStorage.removeItem('uniqdrop_customer_subtab');
        sessionStorage.removeItem('uniqdrop_wishlist');
      } catch { }
      if (detail?.message) {
        showToast(detail.message, 'warning');
      }
    };
    window.addEventListener('uniqdrop-customer-force-logout', handleForceCustomerLogout);
    return () => {
      window.removeEventListener('uniqdrop-customer-force-logout', handleForceCustomerLogout);
    };
  }, []);

  // Synchronize user wishlist from server & database across devices
  useEffect(() => {
    if (!user) {
      prevWishlistUserIdRef.current = null;
      return;
    }

    const currentUserId = user.id;
    const lookupKey = currentUserId || user.email || user.phone;

    const syncWishlistFromServer = () => {
      if (!lookupKey) return;
      if (Date.now() - lastWishlistMutationRef.current < 8000) return;
      const reqStartedAt = Date.now();
      const emailParam = user.email ? `&email=${encodeURIComponent(user.email)}` : '';
      const phoneParam = user.phone ? `&phone=${encodeURIComponent(user.phone)}` : '';
      fetch(getApiUrl(`/api/customers/${encodeURIComponent(lookupKey)}/wishlist?_t=${Date.now()}${emailParam}${phoneParam}`))
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (lastWishlistMutationRef.current > reqStartedAt) return;
          if (data && Array.isArray(data.wishlist)) {
            setWishlist(data.wishlist);
            if (currentUserId) {
              try {
                localStorage.setItem(`uniqdrop_user_wishlist_${currentUserId}`, JSON.stringify(data.wishlist));
              } catch { }
            }
          }
        })
        .catch((e) => console.warn('Could not fetch user wishlist from server:', e));
    };

    syncWishlistFromServer();

    // Listen for tab focus & visibility change (e.g. mobile user returning to browser)
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncWishlistFromServer();
      }
    };

    window.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [user?.id, user?.email, user?.phone]);

  // Save wishlist storage (permanent per logged-in user in localStorage, session-based for guests in sessionStorage)
  useEffect(() => {
    try {
      if (user && user.id) {
        localStorage.setItem(`uniqdrop_user_wishlist_${user.id}`, JSON.stringify(wishlist));
      } else {
        sessionStorage.setItem('uniqdrop_wishlist', JSON.stringify(wishlist));
        localStorage.removeItem('uniqdrop_wishlist');
      }
    } catch (e) {
      // ignore
    }
  }, [wishlist, user?.id]);

  // Apply all theme colors to document CSS variables dynamically
  useEffect(() => {
    applyThemeColors(settings);
  }, [
    settings.primaryColor,
    settings.secondaryColor,
    settings.accentColor,
    settings.dangerColor,
    settings.topbarBgColor,
    settings.topbarTextColor,
    settings.headerBgColor,
    settings.headerTextColor,
    settings.footerBgColor,
    settings.footerTextColor,
    settings.pageBgColor,
    settings.cardBgColor,
    settings.borderColor,
    settings.textColor,
    settings.textMutedColor,
  ]);

  // Persist products changes (e.g. from Admin Panel) to local storage
  useEffect(() => {
    try {
      localStorage.setItem('uniqdrop_products', JSON.stringify(products));
    } catch {
      // ignore
    }
  }, [products]);

  // Orders contain full customer PII and internal staff/fraud fields: keep strictly in memory (ORD-12)

  // Never persist admin Abandoned Checkouts (customer PII: name, phone, email, address) in browser localStorage (ABN-03)
  const [abandonedCheckouts, setAbandonedCheckouts] = useState<AbandonedCheckout[]>(() => {
    try {
      localStorage.removeItem('uniqdrop_abandoned_checkouts');
    } catch { }
    return [];
  });
  const [blockedCustomers, setBlockedCustomers] = useState<BlockedCustomer[]>([]);
  const [welcomePopup, setWelcomePopup] = useState<WelcomePopupSettings>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_welcome_popup');
      if (cached) return { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...JSON.parse(cached) };
    } catch { }
    return DEFAULT_WELCOME_POPUP_SETTINGS;
  });
  const [guardSettings, setGuardSettings] = useState<GuardSettings>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_guard_settings');
      if (cached) {
        const parsed = JSON.parse(cached);
        const { telegramBotToken: _ignoreToken, ...safeParsed } = parsed || {};
        return { ...DEFAULT_GUARD_SETTINGS, ...safeParsed, telegramBotToken: '' };
      }
    } catch { }
    return DEFAULT_GUARD_SETTINGS;
  });
  const [blockedIps, setBlockedIps] = useState<BlockedIp[]>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_blocked_ips');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [blockedDevices, setBlockedDevices] = useState<BlockedDevice[]>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_blocked_devices');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [blockedPhones, setBlockedPhones] = useState<BlockedPhone[]>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_blocked_phones');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [fraudLogs, setFraudLogs] = useState<FraudLog[]>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_fraud_logs');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [isAdminDataLoaded, setIsAdminDataLoaded] = useState<boolean>(() => {
    try {
      const hasAdminAuth =
        typeof window !== 'undefined' &&
        (sessionStorage.getItem('uniqdrop_admin') === 'true' ||
          Boolean(sessionStorage.getItem('uniqdrop_admin_token')));
      const cached = localStorage.getItem('uniqdrop_admin_orders');
      if (hasAdminAuth && cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return true;
      }
    } catch { }
    return false;
  });
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_payment_transactions');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [courierConsignments, setCourierConsignments] = useState<CourierConsignment[]>(() => {
    try {
      const cached = localStorage.getItem('uniqdrop_courier_consignments');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  // Never persist admin Inbox messages (customer PII & internal staff notes) in browser localStorage (INB-05)
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  // Never persist admin Business Expenses financial ledger in browser localStorage (EXP-07)
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    try {
      localStorage.removeItem('uniqdrop_expenses');
    } catch { }
    return [];
  });

  // Fetch initial data from server API with resilient timeout protection and cache-busting
  const fetchWithTimeout = (path: string, ms = 10000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    const cacheBuster = `_t=${Date.now()}`;
    const url = getApiUrl(path) + (path.includes('?') ? `&${cacheBuster}` : `?${cacheBuster}`);
    return fetch(url, {
      signal: controller.signal,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .finally(() => clearTimeout(timer));
  };

  // Cross-Tab and Local Device Instant Synchronization Helper
  const triggerGlobalSync = (message?: string, customData?: any) => {
    try {
      const payload = {
        type: customData?.type || 'SYNC_REFRESH',
        message: message || 'Store updated successfully.',
        timestamp: Date.now(),
        ...(customData || {}),
      };
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('uniqdrop_sync_channel');
        bc.postMessage(payload);
        bc.close();
      }
      localStorage.setItem('uniqdrop_sync_trigger', JSON.stringify(payload));
    } catch {
      // ignore
    }
  };

  const activeTabRef = useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const isAdminLoggedInRef = useRef(isAdminLoggedIn);
  useEffect(() => {
    isAdminLoggedInRef.current = isAdminLoggedIn;
  }, [isAdminLoggedIn]);

  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Modular Data Applicator Helpers for Atomic Store Updates
  const applyProductsData = (pRes: any[]) => {
    if (!Array.isArray(pRes)) return;
    if (Date.now() - lastProductMutationTimeRef.current < 30000) return;
    const serverProds = sortProductsDesc(pRes.filter((p: any) => p && !p.isDeleted));
    setProducts((prev) => {
      const serverMap = new Map<string, Product>(serverProds.map((p) => [p.id, p]));
      const merged = [...serverProds];

      prev.forEach((localProd) => {
        if (!localProd || localProd.isDeleted) return;
        const localTime = new Date(localProd.updatedAt || localProd.createdAt || 0).getTime();
        const serverProd = serverMap.get(localProd.id);

        if (serverProd) {
          const serverTime = new Date(serverProd.updatedAt || serverProd.createdAt || 0).getTime();
          if (localTime > serverTime) {
            const idx = merged.findIndex((p) => p.id === localProd.id);
            if (idx !== -1) {
              merged[idx] = {
                ...serverProd,
                ...localProd,
                displayOrder: serverProd.displayOrder !== undefined && serverProd.displayOrder !== null
                  ? serverProd.displayOrder
                  : localProd.displayOrder,
              };
            }
          }
        }
      });

      const finalSorted = normalizeProductDisplayOrders(merged);
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(finalSorted));
      } catch { }
      return finalSorted;
    });
  };

  const applyCategoriesData = (cRes: any[]) => {
    if (!Array.isArray(cRes)) return;
    if (Date.now() - lastCategoryMutationTimeRef.current < 15000) return;
    const validCats = sortCategoriesByOrder(cRes.filter((c: any) => c && !c.isDeleted));
    setCategories(validCats);
    try {
      localStorage.setItem('uniqdrop_categories', JSON.stringify(validCats));
    } catch { }
  };

  const cachePublicBannersLocally = (list: Banner[]) => {
    try {
      // Never persist inactive/draft admin banners into browser localStorage (BAN-04)
      const publicOnly = list
        .filter((b: any) => b && !b.isDeleted && b.isActive !== false)
        .sort((a: any, b: any) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
      localStorage.setItem('uniqdrop_banners', JSON.stringify(publicOnly));
    } catch { }
  };

  const applyBannersData = (bRes: any[]) => {
    if (!Array.isArray(bRes)) return;
    const validBanners = bRes
      .filter((b: any) => b && !b.isDeleted)
      .sort((a: any, b: any) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
    setBanners(validBanners);
    cachePublicBannersLocally(validBanners);
  };

  const applyCouponsData = (cpRes: any[]) => {
    if (!Array.isArray(cpRes)) return;
    setCoupons(cpRes);
    try {
      localStorage.setItem('uniqdrop_coupons', JSON.stringify(cpRes));
    } catch { }
  };

  const applyShippingZonesData = (szRes: any[]) => {
    if (!Array.isArray(szRes)) return;
    const sorted = sortShippingZones(szRes);
    setShippingZones(sorted);
    try {
      localStorage.setItem('uniqdrop_shipping_zones', JSON.stringify(sorted));
    } catch { }
  };

  const applyCustomerReviewsData = (crRes: any[], options?: { force?: boolean }) => {
    if (!Array.isArray(crRes)) return;
    if (!options?.force && Date.now() - lastCustomerReviewMutationTimeRef.current < 15000) return;
    const valid = normalizeCustomerReviewDisplayOrders(
      crRes.filter((r: any) => r && !r.isDeleted)
    ).sort(compareCustomerReviewsByOrder);
    setCustomerReviews(valid);
    try {
      localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(valid));
    } catch { }
  };

  const applyReviewsData = (revRes: any) => {
    if (Array.isArray(revRes)) {
      setReviews(revRes.filter((r: any) => !r.isDeleted));
    } else if (revRes && Array.isArray(revRes.reviews)) {
      setReviews(revRes.reviews.filter((r: any) => !r.isDeleted));
    }
  };

  const applySettingsData = (sRes: any) => {
    if (!sRes || !sRes.storeName) return;
    const resolvedShowTopBar =
      typeof sRes.showTopBar === 'boolean'
        ? sRes.showTopBar
        : typeof sRes.appearanceSettings?.showTopBar === 'boolean'
          ? sRes.appearanceSettings.showTopBar
          : typeof sRes.appearance_settings?.showTopBar === 'boolean'
            ? sRes.appearance_settings.showTopBar
            : true;

    const resolvedTopbarMode =
      sRes.topbarMode ||
      sRes.appearanceSettings?.topbarMode ||
      sRes.appearance_settings?.topbarMode ||
      (typeof sRes.showBreakingNotice === 'boolean'
        ? (sRes.showBreakingNotice ? 'ticker' : 'standard')
        : (sRes.appearanceSettings?.showBreakingNotice ? 'ticker' : 'standard'));

    const resolvedShowNotice =
      typeof sRes.showBreakingNotice === 'boolean'
        ? sRes.showBreakingNotice
        : typeof sRes.appearanceSettings?.showBreakingNotice === 'boolean'
          ? sRes.appearanceSettings.showBreakingNotice
          : typeof sRes.appearance_settings?.showBreakingNotice === 'boolean'
            ? sRes.appearance_settings.showBreakingNotice
            : (resolvedTopbarMode === 'ticker');

    const normalizedSettings = {
      ...sRes,
      topbarMode: resolvedTopbarMode,
      showBreakingNotice: resolvedShowNotice,
      showTopBar: resolvedShowTopBar,
      appearanceSettings: {
        ...(sRes.appearanceSettings || sRes.appearance_settings || {}),
        topbarMode: resolvedTopbarMode,
        showBreakingNotice: resolvedShowNotice,
        showTopBar: resolvedShowTopBar,
      },
      aboutPage: normalizeAboutPage(pickStoredAboutPage(sRes) || DEFAULT_ABOUT_PAGE),
      legalPolicies: sanitizeLegalPoliciesForRead(sRes.legalPolicies || sRes.legal_policies),
      liveChat:
        sRes.liveChat !== undefined
          ? sRes.liveChat
          : sRes.appearanceSettings?.liveChat !== undefined
            ? sRes.appearanceSettings.liveChat
            : sRes.appearance_settings?.liveChat !== undefined
              ? sRes.appearance_settings.liveChat
              : DEFAULT_LIVE_CHAT_SETTINGS,
      welcomePopup:
        sRes.welcomePopup !== undefined
          ? (sRes.welcomePopup === null
            ? { ...DEFAULT_WELCOME_POPUP_SETTINGS, isEnabled: false }
            : sRes.welcomePopup)
          : (sRes.featureToggles as any)?.welcomePopup !== undefined
            ? (sRes.featureToggles as any)?.welcomePopup
            : DEFAULT_WELCOME_POPUP_SETTINGS,
      topbarBgColor: sRes.topbarBgColor || '#0052d4',
      advanceDeliveryInstruction:
        sRes.advanceDeliveryInstruction && String(sRes.advanceDeliveryInstruction).trim()
          ? String(sRes.advanceDeliveryInstruction).trim()
          : 'অর্ডার কনফার্ম করার জন্য বিকাশ/নগদে ডেলিভারি চার্জ অগ্রিম পরিশোধ করা বাধ্যতামূলক।',
    };
    setSettings((prev) => {
      if (JSON.stringify(prev) === JSON.stringify(normalizedSettings)) return prev;
      return normalizedSettings;
    });
    persistStoreSettingsCache(normalizedSettings as StoreSettings);
    if ('welcomePopup' in sRes) {
      const wp = sRes.welcomePopup
        ? { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...sRes.welcomePopup }
        : { ...DEFAULT_WELCOME_POPUP_SETTINGS, isEnabled: false };
      setWelcomePopup(wp);
      try { localStorage.setItem('uniqdrop_welcome_popup', JSON.stringify(wp)); } catch { }
    } else if ((sRes.featureToggles as any)?.welcomePopup) {
      const wp = { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...(sRes.featureToggles as any).welcomePopup };
      setWelcomePopup(wp);
      try { localStorage.setItem('uniqdrop_welcome_popup', JSON.stringify(wp)); } catch { }
    }
  };

  const applyOrdersData = (oRes: any[], isAdminSource?: boolean) => {
    if (!Array.isArray(oRes)) return;
    const validOrders = sortOrdersDesc(
      oRes.filter((o: any) => !o.isDeleted).map((o: any) => {
        let mergedOrder = { ...o };
        const recent =
          recentOrderMutationsRef.current.get(o.id) ||
          recentOrderMutationsRef.current.get((o.id || '').toLowerCase());
        if (recent && Date.now() - recent.timestamp < 300000) {
          const { timestamp, ...restRecent } = recent;
          mergedOrder = { ...mergedOrder, ...restRecent };
        }

        let orderStatus = mergedOrder.orderStatus;
        let paymentStatus = mergedOrder.paymentStatus;
        if (!paymentStatus) {
          const mStr = (mergedOrder.paymentMethod || '').toLowerCase().trim();
          const isCod = !mStr || mStr.includes('cash') || mStr === 'cod';
          if (isCod) {
            paymentStatus =
              orderStatus === 'Delivered'
                ? 'Paid'
                : orderStatus === 'Cancelled' || orderStatus === 'Returned'
                  ? 'Failed'
                  : 'Pending';
          } else {
            paymentStatus = 'Pending';
          }
        }
        return { ...mergedOrder, orderStatus, paymentStatus };
      })
    );
    setOrders(validOrders);
  };

  const applyCustomerProfile = (matchedDbCust: any) => {
    if (!matchedDbCust || !matchedDbCust.id) return;
    // Guard: If customer is logged out, never re-apply or rehydrate profile into storage
    if (!userRef.current) return;

    // Immediately terminate session if admin suspended or blocked this account
    if (matchedDbCust.status === 'Blocked' || matchedDbCust.status === 'Suspended') {
      setCustomerToken(null);
      prevWishlistUserIdRef.current = null;
      userRef.current = null;
      setUser(null);
      setWishlist([]);
      if (!isAdminLoggedInRef.current) setOrders([]);
      try {
        sessionStorage.removeItem('uniqdrop_user');
        localStorage.removeItem('uniqdrop_user');
        localStorage.removeItem('uniqdrop_orders');
      } catch { }
      showToast(`Your account has been ${String(matchedDbCust.status).toLowerCase()} by admin.`, 'error');
      return;
    }

    const allowWishlistReplace = Date.now() - lastWishlistMutationRef.current > 8000;
    if (allowWishlistReplace && Array.isArray(matchedDbCust.wishlist)) {
      setWishlist(matchedDbCust.wishlist);
      try {
        localStorage.setItem(`uniqdrop_user_wishlist_${matchedDbCust.id}`, JSON.stringify(matchedDbCust.wishlist));
      } catch { }
    }
    setUser((currentUser) => {
      if (!currentUser) return null;
      const refreshedUser: UserProfile = {
        ...currentUser,
        id: matchedDbCust.id || currentUser.id,
        name: matchedDbCust.name || currentUser.name,
        email: matchedDbCust.email !== undefined ? matchedDbCust.email : currentUser.email,
        phone: matchedDbCust.phone !== undefined ? matchedDbCust.phone : currentUser.phone,
        addresses: Array.isArray(matchedDbCust.addresses)
          ? matchedDbCust.addresses
          : currentUser.addresses || [],
        address: matchedDbCust.address ?? currentUser.address,
        division: matchedDbCust.division ?? currentUser.division,
        district: matchedDbCust.district ?? currentUser.district,
        thana: matchedDbCust.thana ?? currentUser.thana,
        wishlist:
          allowWishlistReplace && Array.isArray(matchedDbCust.wishlist)
            ? matchedDbCust.wishlist
            : currentUser.wishlist,
      };
      try {
        sessionStorage.setItem('uniqdrop_user', JSON.stringify(refreshedUser));
        localStorage.setItem('uniqdrop_user', JSON.stringify(refreshedUser));
      } catch { }
      return refreshedUser;
    });
  };

  const applyAdminCollections = (adminData: any) => {
    if (!adminData) return;
    if (Array.isArray(adminData.customers)) {
      const activeCusts = adminData.customers.filter((c: any) => c && !c.isDeleted);
      setCustomers(activeCusts);
    }
    if (Array.isArray(adminData.abandonedCheckouts)) {
      setAbandonedCheckouts([...adminData.abandonedCheckouts].sort(compareAbandonedByDateDesc));
    }
    if (Array.isArray(adminData.blockedCustomers)) {
      setBlockedCustomers(adminData.blockedCustomers);
    }
    if (adminData.paymentTransactions) {
      const txs = Array.isArray(adminData.paymentTransactions)
        ? adminData.paymentTransactions
        : adminData.paymentTransactions.transactions || [];
      setPaymentTransactions(txs);
      try {
        localStorage.setItem('uniqdrop_payment_transactions', JSON.stringify(txs));
      } catch { }
    }
    if (adminData.courierConsignments) {
      const consignments = Array.isArray(adminData.courierConsignments)
        ? adminData.courierConsignments
        : adminData.courierConsignments.consignments || [];
      setCourierConsignments(consignments);
      try {
        localStorage.setItem('uniqdrop_courier_consignments', JSON.stringify(consignments));
      } catch { }
    }
    if (Array.isArray(adminData.expenses)) {
      const activeExp = adminData.expenses
        .filter((e: Expense) => e && !e.isDeleted)
        .sort(compareExpensesByDateDesc);
      setExpenses(activeExp);
    }
    if (adminData.contactMessages) {
      const msgs = Array.isArray(adminData.contactMessages)
        ? adminData.contactMessages
        : adminData.contactMessages.messages;
      if (Array.isArray(msgs)) {
        const activeMsgs = msgs.filter((m: any) => m && !m.isDeleted);
        setContactMessages(activeMsgs);
      }
    }
    if (adminData.guardSettings) {
      const merged = { ...DEFAULT_GUARD_SETTINGS, ...adminData.guardSettings };
      setGuardSettings(merged);
      try {
        const { telegramBotToken: _omitToken, ...safeCache } = merged;
        localStorage.setItem('uniqdrop_guard_settings', JSON.stringify(safeCache));
      } catch { }
    }
    if (Array.isArray(adminData.blockedIps)) {
      setBlockedIps(adminData.blockedIps);
      try { localStorage.setItem('uniqdrop_blocked_ips', JSON.stringify(adminData.blockedIps)); } catch { }
    }
    if (Array.isArray(adminData.blockedDevices)) {
      setBlockedDevices(adminData.blockedDevices);
      try { localStorage.setItem('uniqdrop_blocked_devices', JSON.stringify(adminData.blockedDevices)); } catch { }
    }
    if (Array.isArray(adminData.blockedPhones)) {
      setBlockedPhones(adminData.blockedPhones);
      try { localStorage.setItem('uniqdrop_blocked_phones', JSON.stringify(adminData.blockedPhones)); } catch { }
    }
    if (Array.isArray(adminData.fraudLogs)) {
      setFraudLogs(adminData.fraudLogs);
      try { localStorage.setItem('uniqdrop_fraud_logs', JSON.stringify(adminData.fraudLogs)); } catch { }
    }
    if (adminData.welcomePopup) {
      const mergedWp = { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...adminData.welcomePopup };
      setWelcomePopup(mergedWp);
      try { localStorage.setItem('uniqdrop_welcome_popup', JSON.stringify(mergedWp)); } catch { }
    }
  };

  const hydratingRetryCountRef = useRef(0);
  const hydratingRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleHydratingRetry = (delayMs: number, maxRetries: number) => {
    if (hydratingRetryCountRef.current >= maxRetries) return;
    if (hydratingRetryTimerRef.current) {
      clearTimeout(hydratingRetryTimerRef.current);
    }
    hydratingRetryCountRef.current += 1;
    hydratingRetryTimerRef.current = setTimeout(() => {
      hydratingRetryTimerRef.current = null;
      refreshDataRef.current();
    }, delayMs);
  };

  const clearHydratingRetry = () => {
    hydratingRetryCountRef.current = 0;
    if (hydratingRetryTimerRef.current) {
      clearTimeout(hydratingRetryTimerRef.current);
      hydratingRetryTimerRef.current = null;
    }
  };

  const refreshData = async () => {
    try {
      const hasAdminAuth =
        isAdminLoggedIn ||
        Boolean(
          typeof window !== 'undefined' &&
          sessionStorage.getItem('uniqdrop_admin_token')
        );
      const isOnAdmin =
        activeTab === 'admin' ||
        (typeof window !== 'undefined' && window.location.pathname.startsWith('/uniqdrop-admin'));

      if (hasAdminAuth && isOnAdmin) {
        // Authenticated Admin view: load full admin dataset via single /api/admin/init request
        const initData = await fetchWithTimeout('/api/admin/init');
        if (initData && initData.success) {
          if (Array.isArray(initData.products)) applyProductsData(initData.products);
          if (Array.isArray(initData.categories)) applyCategoriesData(initData.categories);
          if (Array.isArray(initData.banners)) applyBannersData(initData.banners);
          if (Array.isArray(initData.coupons)) applyCouponsData(initData.coupons);
          if (Array.isArray(initData.shippingZones)) applyShippingZonesData(initData.shippingZones);
          if (Array.isArray(initData.customerReviews)) applyCustomerReviewsData(initData.customerReviews);
          if (initData.reviews) applyReviewsData(initData.reviews);
          if (initData.settings) applySettingsData(initData.settings);
          if (Array.isArray(initData.orders)) {
            applyOrdersData(initData.orders, true);
          }
          applyAdminCollections(initData);
          setIsAdminDataLoaded(true);
          return;
        }

        // Fallback: parallel fetch if /api/admin/init fails
        await Promise.allSettled([
          fetchWithTimeout('/api/storefront/init').then((initRes) => {
            if (initRes) {
              if (Array.isArray(initRes.products)) applyProductsData(initRes.products);
              if (Array.isArray(initRes.categories)) applyCategoriesData(initRes.categories);
              if (Array.isArray(initRes.banners)) applyBannersData(initRes.banners);
              if (Array.isArray(initRes.coupons)) applyCouponsData(initRes.coupons);
              if (Array.isArray(initRes.shippingZones)) applyShippingZonesData(initRes.shippingZones);
              if (Array.isArray(initRes.customerReviews)) applyCustomerReviewsData(initRes.customerReviews);
              if (initRes.reviews) applyReviewsData(initRes.reviews);
              if (initRes.settings) applySettingsData(initRes.settings);
              if ('welcomePopup' in initRes) {
                const wp = initRes.welcomePopup
                  ? { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...initRes.welcomePopup }
                  : { ...DEFAULT_WELCOME_POPUP_SETTINGS, isEnabled: false };
                setWelcomePopup(wp);
                try { localStorage.setItem('uniqdrop_welcome_popup', JSON.stringify(wp)); } catch { }
              }
            }
          }),
          fetchWithTimeout('/api/orders').then((oRes) => {
            if (Array.isArray(oRes)) {
              applyOrdersData(oRes, true);
            }
          }),
          fetchWithTimeout('/api/customers').then((cRes) => Array.isArray(cRes) && setCustomers(cRes.filter((c: any) => !c.isDeleted))),
          fetchWithTimeout('/api/abandoned-checkouts').then((abRes) => {
            if (Array.isArray(abRes)) {
              setAbandonedCheckouts([...abRes].sort(compareAbandonedByDateDesc));
            }
          }),
          fetchWithTimeout('/api/blocked-customers').then((bRes) => Array.isArray(bRes) && setBlockedCustomers(bRes)),
          fetchWithTimeout('/api/payments').then((pRes) => setPaymentTransactions(Array.isArray(pRes) ? pRes : (pRes?.transactions || []))),
          fetchWithTimeout('/api/couriers/consignments').then((cRes) => setCourierConsignments(Array.isArray(cRes) ? cRes : (cRes?.consignments || []))),
          fetchWithTimeout('/api/expenses').then((eRes) => {
            if (Array.isArray(eRes)) {
              setExpenses(eRes.filter((e: Expense) => e && !e.isDeleted).sort(compareExpensesByDateDesc));
            }
          }),
          fetchWithTimeout('/api/contact-messages').then((mRes) => {
            const msgs = Array.isArray(mRes) ? mRes : mRes?.messages;
            if (Array.isArray(msgs)) {
              setContactMessages(msgs.filter((m: any) => m && !m.isDeleted));
            }
          }),
        ]);
        setIsAdminDataLoaded(true);
        return;
      }

      // Storefront Visitor: Fetch ONLY lightweight public storefront init (1 single fast request!)
      const storefrontInit = await fetchWithTimeout('/api/storefront/init', 12000);
      if (storefrontInit?.hydrating === true) {
        // Server is still finishing Stage 1 Supabase hydration right after cold-start:
        // Do NOT overwrite cached localStorage logo/banners/products with unhydrated defaults; retry quickly!
        scheduleHydratingRetry(2000, 6);
      } else if (storefrontInit) {
        clearHydratingRetry();
        if (Array.isArray(storefrontInit.products)) applyProductsData(storefrontInit.products);
        if (Array.isArray(storefrontInit.categories)) applyCategoriesData(storefrontInit.categories);
        if (Array.isArray(storefrontInit.banners)) applyBannersData(storefrontInit.banners);
        if (Array.isArray(storefrontInit.coupons)) applyCouponsData(storefrontInit.coupons);
        if (Array.isArray(storefrontInit.shippingZones)) applyShippingZonesData(storefrontInit.shippingZones);
        if (Array.isArray(storefrontInit.customerReviews)) applyCustomerReviewsData(storefrontInit.customerReviews);
        if (storefrontInit.reviews) applyReviewsData(storefrontInit.reviews);
        if (storefrontInit.settings) applySettingsData(storefrontInit.settings);
        if ('welcomePopup' in storefrontInit) {
          const wp = storefrontInit.welcomePopup
            ? { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...storefrontInit.welcomePopup }
            : { ...DEFAULT_WELCOME_POPUP_SETTINGS, isEnabled: false };
          setWelcomePopup(wp);
          try { localStorage.setItem('uniqdrop_welcome_popup', JSON.stringify(wp)); } catch { }
        }
      } else {
        // Transient wake-up/network failure: retry quickly instead of waiting for 60s background poll
        scheduleHydratingRetry(2500, 3);
      }

      // If a customer is logged in on storefront, refresh ONLY their own user data and orders (use live userRef to avoid stale closures)
      const currentActiveUser = userRef.current;
      if (currentActiveUser && (currentActiveUser.id || currentActiveUser.email || currentActiveUser.phone)) {
        const lookup = currentActiveUser.id || currentActiveUser.email || currentActiveUser.phone;
        const [userCust, userOrders] = await Promise.allSettled([
          fetchWithTimeout(`/api/customers/${encodeURIComponent(lookup)}`),
          fetchWithTimeout(`/api/orders?customerId=${encodeURIComponent(currentActiveUser.id || '')}&email=${encodeURIComponent(currentActiveUser.email || '')}&phone=${encodeURIComponent(currentActiveUser.phone || '')}`),
        ]);
        // Guard: If customer logged out while async request was in flight, abort immediately
        if (!userRef.current) return;

        if (userCust.status === 'fulfilled' && userCust.value && userCust.value.id) {
          applyCustomerProfile(userCust.value);
        }
        if (userOrders.status === 'fulfilled' && Array.isArray(userOrders.value)) {
          applyOrdersData(userOrders.value);
        }
      }
    } catch (err) {
      console.error('Error fetching data from API:', err);
    } finally {
      setLoading(false);
    }
  };

  const refreshDataRef = useRef(refreshData);
  useEffect(() => {
    refreshDataRef.current = refreshData;
  });

  // 1. Initial Load: Fetch latest server data immediately on mount with safety timer
  useEffect(() => {
    refreshData();
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1500);
    return () => {
      clearTimeout(timer);
      if (hydratingRetryTimerRef.current) {
        clearTimeout(hydratingRetryTimerRef.current);
        hydratingRetryTimerRef.current = null;
      }
    };
  }, []);

  // 1.1 Immediate admin fetch and instant cache hydration when navigating to admin panel
  useEffect(() => {
    if (activeTab === 'admin' && isAdminLoggedIn) {
      try {
        const cachedAdminOrders = localStorage.getItem('uniqdrop_admin_orders');
        if (cachedAdminOrders) {
          const parsed = JSON.parse(cachedAdminOrders);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setOrders((prev) => (prev.length === 0 || prev.length < parsed.length ? sortOrdersDesc(parsed) : prev));
            setIsAdminDataLoaded(true);
          }
        }
      } catch { }
      refreshData();
    }
  }, [activeTab, isAdminLoggedIn]);

  // Rehydrate logged-in customer data directly from database on mount / refresh
  useEffect(() => {
    try {
      const storedUserStr = sessionStorage.getItem('uniqdrop_user') || localStorage.getItem('uniqdrop_user');
      if (!storedUserStr) return;
      const parsedUser = JSON.parse(storedUserStr);
      const lookupKey = parsedUser?.id || parsedUser?.email || parsedUser?.phone;
      if (!lookupKey) return;

      fetch(getApiUrl(`/api/customers/${encodeURIComponent(lookupKey)}`))
        .then((res) => (res.ok ? res.json() : null))
        .then((dbCust: Customer | null) => {
          if (!dbCust) return;
          applyCustomerProfile(dbCust);
        })
        .catch(() => { });
    } catch { }
  }, []);

  // 2. Real-time Supabase WebSocket Sync across all devices and browsers (Scoped to relevant tables)
  useEffect(() => {
    if (!supabase) return;
    try {
      const channel = supabase
        .channel('public-db-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public' },
          (payload) => {
            const table = payload.table;
            console.log('⚡ Real-time database event received:', table, payload.eventType);

            const hasAdminAuth =
              isAdminLoggedInRef.current ||
              Boolean(
                typeof window !== 'undefined' &&
                sessionStorage.getItem('uniqdrop_admin_token')
              );
            const isOnAdmin =
              activeTabRef.current === 'admin' ||
              (typeof window !== 'undefined' && window.location.pathname.startsWith('/uniqdrop-admin'));
            const isViewingAdmin = hasAdminAuth && isOnAdmin;

            // Admin-only operational tables: ignore for storefront visitors
            const adminOnlyTables = [
              'staff_members',
              'activity_logs',
              'sms_logs',
              'expenses',
              'abandoned_checkouts',
              'courier_consignments',
              'payment_transactions',
            ];
            if (adminOnlyTables.includes(table)) {
              if (isViewingAdmin) {
                refreshDataRef.current();
              }
              return;
            }

            // Orders: if admin is viewing, refresh; if customer is logged in, refresh customer data
            if (table === 'orders') {
              if (isViewingAdmin) {
                refreshDataRef.current();
              } else if (userRef.current) {
                const u = userRef.current;
                fetchWithTimeout(
                  `/api/orders?customerId=${encodeURIComponent(u.id || '')}&email=${encodeURIComponent(u.email || '')}&phone=${encodeURIComponent(u.phone || '')}`
                ).then((oRes) => {
                  if (Array.isArray(oRes)) applyOrdersData(oRes);
                });
              }
              return;
            }

            // Catalog & storefront tables: products, categories, brands, shipping_zones, customer_reviews, store_settings, coupons
            refreshDataRef.current();
          }
        )
        .subscribe();

      return () => {
        supabase?.removeChannel(channel);
      };
    } catch (e) {
      // ignore
    }
  }, []);

  // 3. Multi-Tab Instant Sync on same device via BroadcastChannel & Storage events
  useEffect(() => {
    let broadcast: BroadcastChannel | null = null;
    const handleSyncPayload = (data: any) => {
      if (!data) return;
      if (data.type === 'CUSTOMER_LOGGED_OUT') {
        userRef.current = null;
        setUser(null);
        try {
          sessionStorage.removeItem('uniqdrop_user');
          localStorage.removeItem('uniqdrop_user');
          sessionStorage.removeItem('uniqdrop_customer_subtab');
          sessionStorage.removeItem('uniqdrop_wishlist');
        } catch { }
        setWishlist([]);
        return;
      }
      if (data.type === 'PRODUCTS_REORDERED' && Array.isArray(data.orderMap)) {
        const orderMap = new Map<string, number>(data.orderMap);
        setProducts((prev) => {
          const reordered = prev.map((p) => {
            if (orderMap.has(p.id)) {
              return { ...p, displayOrder: orderMap.get(p.id)! };
            }
            return p;
          });
          const sorted = sortProductsDesc(reordered);
          try {
            localStorage.setItem('uniqdrop_products', JSON.stringify(sorted));
          } catch { }
          return sorted;
        });
        return;
      }
      if (data.type === 'PRODUCT_UPDATED' && data.product && data.product.id) {
        const updatedP = data.product;
        setProducts((prev) => {
          const updatedList = prev.map((p) => (p.id === updatedP.id ? { ...p, ...updatedP } : p));
          const sorted = sortProductsDesc(updatedList);
          try {
            localStorage.setItem('uniqdrop_products', JSON.stringify(sorted));
          } catch { }
          return sorted;
        });
        return;
      }
      if (data.type === 'PRODUCT_DELETED' && data.productId) {
        setProducts((prev) => {
          const updatedList = prev.filter((p) => p.id !== data.productId);
          const sorted = sortProductsDesc(updatedList);
          try {
            localStorage.setItem('uniqdrop_products', JSON.stringify(sorted));
          } catch { }
          return sorted;
        });
        return;
      }
      if (data.type === 'ABOUT_PAGE_UPDATED' && data.aboutPage && typeof data.aboutPage === 'object') {
        const syncedAbout = normalizeAboutPage(data.aboutPage);
        setSettings((prev) => {
          const cleanAppearance =
            prev.appearanceSettings && typeof prev.appearanceSettings === 'object'
              ? (() => {
                const { aboutPage: _stripAppearanceAbout, ...rest } = prev.appearanceSettings as any;
                return rest;
              })()
              : prev.appearanceSettings;
          const cleanPolicies =
            prev.legalPolicies && typeof prev.legalPolicies === 'object'
              ? (() => {
                const { aboutPage: _stripPolicyAbout, ...rest } = prev.legalPolicies as any;
                return rest;
              })()
              : prev.legalPolicies;
          const updated: StoreSettings = {
            ...prev,
            appearanceSettings: cleanAppearance,
            legalPolicies: cleanPolicies,
            aboutPage: syncedAbout,
          };
          persistStoreSettingsCache(updated);
          return updated;
        });
        return;
      }
      refreshDataRef.current();
    };

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        broadcast = new BroadcastChannel('uniqdrop_sync_channel');
        broadcast.onmessage = (event) => {
          handleSyncPayload(event.data);
        };
      }
    } catch {
      // ignore
    }

    const handleStorage = (e: StorageEvent) => {
      // Listen for customer logout event across tabs
      if (e.key === 'uniqdrop_user' && !e.newValue) {
        userRef.current = null;
        setUser(null);
        try {
          sessionStorage.removeItem('uniqdrop_user');
          sessionStorage.removeItem('uniqdrop_customer_subtab');
          sessionStorage.removeItem('uniqdrop_wishlist');
        } catch { }
        setWishlist([]);
        return;
      }
      if (e.key === 'uniqdrop_sync_trigger' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          handleSyncPayload(parsed);
        } catch {
          refreshDataRef.current();
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      if (broadcast) broadcast.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // 4. Real-time Focus & Visibility Re-sync: Instantly sync when mobile user opens tab or switches to app
  useEffect(() => {
    const handleSyncOnVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshDataRef.current();
      }
    };
    let focusDebounceTimer: any = null;
    const handleSyncOnFocus = () => {
      if (focusDebounceTimer) clearTimeout(focusDebounceTimer);
      focusDebounceTimer = setTimeout(() => {
        refreshDataRef.current();
      }, 1500);
    };

    document.addEventListener('visibilitychange', handleSyncOnVisible);
    window.addEventListener('focus', handleSyncOnFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleSyncOnVisible);
      window.removeEventListener('focus', handleSyncOnFocus);
    };
  }, []);

  // 5. Periodic Background Polling: Sync every 60 seconds when active (optimized from 15s)
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshDataRef.current();
      }
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const getAdminAuthHeaders = (): Record<string, string> => {
    const token =
      typeof window !== 'undefined'
        ? sessionStorage.getItem('uniqdrop_admin_token')
        : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}`, 'x-admin-token': token } : {}),
    };
  };

  const addReview = async (
    data: Partial<Review>,
    options?: { silentToast?: boolean; asAdmin?: boolean }
  ): Promise<Review | null> => {
    try {
      const headers = options?.asAdmin
        ? getAdminAuthHeaders()
        : { 'Content-Type': 'application/json' };
      const res = await fetch(getApiUrl('/api/reviews'), {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const created: Review = await res.json();
        setReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
        if (!options?.silentToast) {
          showToast('Review submitted successfully!', 'success');
        }
        refreshData();
        triggerGlobalSync();
        return created;
      }
      const errData = await res.json().catch(() => null);
      showToast(errData?.error || 'Failed to submit review', 'error');
      return null;
    } catch (err) {
      console.error('Error posting review:', err);
      showToast('Error posting review', 'error');
      return null;
    }
  };

  const updateReview = async (id: string, updatedData: Partial<Review>): Promise<boolean> => {
    const prevSnapshot = reviews;
    setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, ...updatedData } : r)));
    triggerGlobalSync();
    try {
      const res = await fetch(getApiUrl(`/api/reviews/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(updatedData),
      });
      if (res.ok) {
        showToast('Review updated successfully', 'success');
        refreshData();
        triggerGlobalSync();
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      setReviews(prevSnapshot);
      showToast(errData.error || 'Failed to update review', 'error');
      return false;
    } catch (err) {
      console.error('Error updating review:', err);
      setReviews(prevSnapshot);
      showToast('Error updating review', 'error');
      return false;
    }
  };

  const updateReviewStatus = async (
    id: string,
    status: 'Approved' | 'Pending' | 'Rejected'
  ): Promise<boolean> => {
    const prevSnapshot = reviews;
    setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    triggerGlobalSync();
    try {
      const res = await fetch(getApiUrl(`/api/reviews/${encodeURIComponent(id)}/status`), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        showToast(`Review marked as ${status}`, 'success');
        refreshData();
        triggerGlobalSync();
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      setReviews(prevSnapshot);
      showToast(errData.error || 'Failed to update review status', 'error');
      return false;
    } catch (err) {
      console.error('Error updating review status:', err);
      setReviews(prevSnapshot);
      showToast('Error updating review', 'error');
      return false;
    }
  };

  const deleteReview = async (id: string): Promise<boolean> => {
    const prevSnapshot = reviews;
    setReviews((prev) => prev.filter((r) => r.id !== id));
    triggerGlobalSync();
    try {
      const res = await fetch(getApiUrl(`/api/reviews/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        showToast('Review removed successfully', 'success');
        refreshData();
        triggerGlobalSync();
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      setReviews(prevSnapshot);
      showToast(errData.error || 'Failed to delete review', 'error');
      return false;
    } catch (err) {
      console.error('Error deleting review:', err);
      setReviews(prevSnapshot);
      showToast('Error deleting review', 'error');
      return false;
    }
  };

  // --- BANNER MANAGEMENT ---
  const addBanner = async (data: Partial<Banner>): Promise<Banner | null> => {
    const activeNonDeleted = banners.filter((b) => b && !b.isDeleted);
    const maxOrder = activeNonDeleted.reduce((max, b) => Math.max(max, Number(b.displayOrder) || 0), 0);
    const resolvedOrder =
      data.displayOrder !== undefined && Number.isFinite(Number(data.displayOrder))
        ? Math.max(0, Math.floor(Number(data.displayOrder)))
        : maxOrder + 1;
    const resolvedPos = data.objectPosition || data.position || 'center 50%';
    const requestPayload = {
      title: (data.title || '').trim(),
      badge: (data.badge || '').trim(),
      image: (data.image || '').trim(),
      mobileImageUrl: (data.mobileImageUrl || '').trim(),
      buttonText: (data.buttonText || 'Shop Now').trim(),
      buttonLink: (data.buttonLink || 'none').trim() || 'none',
      displayOrder: resolvedOrder,
      isActive: data.isActive !== false,
      objectPosition: resolvedPos,
      position: resolvedPos,
    };

    const tempId = `temp-ban-${Date.now()}`;
    const optimisticBanner: Banner = {
      id: tempId,
      title: requestPayload.title,
      badge: requestPayload.badge || undefined,
      description: '',
      image: requestPayload.image,
      imageUrl: requestPayload.image,
      mobileImageUrl: requestPayload.mobileImageUrl || undefined,
      buttonText: requestPayload.buttonText,
      buttonLink: requestPayload.buttonLink,
      displayOrder: requestPayload.displayOrder,
      isActive: requestPayload.isActive,
      objectPosition: requestPayload.objectPosition,
      position: requestPayload.position,
      isDeleted: false,
    };

    const prevSnapshot = banners;
    setBanners((prev) => {
      const updated = [...prev, optimisticBanner].sort(
        (a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0)
      );
      cachePublicBannersLocally(updated);
      return updated;
    });

    try {
      const res = await fetch(getApiUrl('/api/banners'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify(requestPayload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setBanners(prevSnapshot);
        cachePublicBannersLocally(prevSnapshot);
        showToast(errBody?.error || 'Failed to add banner', 'error');
        return null;
      }
      const created: Banner = await res.json();
      setBanners((prev) => {
        const updated = prev
          .map((b) => (b.id === tempId ? created : b))
          .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
        cachePublicBannersLocally(updated);
        return updated;
      });
      triggerGlobalSync();
      showToast('New banner added successfully', 'success');
      return created;
    } catch (err) {
      console.error('Error adding banner:', err);
      setBanners(prevSnapshot);
      cachePublicBannersLocally(prevSnapshot);
      showToast('Network error while adding banner', 'error');
      return null;
    }
  };

  const updateBanner = async (
    id: string,
    updatedData: Partial<Banner>,
    options?: { silent?: boolean }
  ): Promise<boolean> => {
    const prevSnapshot = banners;
    // Preserve explicit clearing of optional fields (e.g. mobileImageUrl / badge set to '') (BAN-09)
    const wirePayload: Record<string, unknown> = { ...updatedData };
    if ('mobileImageUrl' in updatedData && !updatedData.mobileImageUrl) {
      wirePayload.mobileImageUrl = '';
    }
    if ('badge' in updatedData && !updatedData.badge) {
      wirePayload.badge = '';
    }
    delete wirePayload.id;
    delete wirePayload.isDeleted;

    setBanners((prev) => {
      const updated = prev
        .map((b) => {
          if (b.id !== id) return b;
          const merged: Banner = { ...b, ...updatedData };
          if ('mobileImageUrl' in updatedData && !updatedData.mobileImageUrl) {
            merged.mobileImageUrl = undefined;
          }
          if ('badge' in updatedData && !updatedData.badge) {
            merged.badge = undefined;
          }
          return merged;
        })
        .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
      cachePublicBannersLocally(updated);
      return updated;
    });

    try {
      const res = await fetch(getApiUrl(`/api/banners/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify(wirePayload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setBanners(prevSnapshot);
        cachePublicBannersLocally(prevSnapshot);
        if (!options?.silent) {
          showToast(errBody?.error || 'Failed to update banner', 'error');
        }
        return false;
      }
      const updated: Banner = await res.json();
      setBanners((prev) => {
        const list = prev
          .map((b) => (b.id === id ? updated : b))
          .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
        cachePublicBannersLocally(list);
        return list;
      });
      triggerGlobalSync();
      if (!options?.silent) {
        showToast('Banner updated successfully', 'success');
      }
      return true;
    } catch (err) {
      console.error('Error updating banner:', err);
      setBanners(prevSnapshot);
      cachePublicBannersLocally(prevSnapshot);
      if (!options?.silent) {
        showToast('Network error while updating banner', 'error');
      }
      return false;
    }
  };

  const reorderBanners = async (
    items: Array<{ id: string; displayOrder: number }>
  ): Promise<boolean> => {
    if (!Array.isArray(items) || items.length === 0) return false;
    const prevSnapshot = banners;
    const orderMap = new Map(items.map((item) => [item.id, item.displayOrder]));

    setBanners((prev) => {
      const reordered = prev
        .map((b) => (orderMap.has(b.id) ? { ...b, displayOrder: orderMap.get(b.id)! } : b))
        .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
      cachePublicBannersLocally(reordered);
      return reordered;
    });

    try {
      const res = await fetch(getApiUrl('/api/banners/reorder'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ items }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setBanners(prevSnapshot);
        cachePublicBannersLocally(prevSnapshot);
        showToast(errBody?.error || 'Failed to reorder banners', 'error');
        return false;
      }
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.banners)) {
        applyBannersData(data.banners);
      }
      triggerGlobalSync();
      showToast('Banner slide order updated!', 'success');
      return true;
    } catch (err) {
      console.error('Error reordering banners:', err);
      setBanners(prevSnapshot);
      cachePublicBannersLocally(prevSnapshot);
      showToast('Network error while reordering banners', 'error');
      return false;
    }
  };

  const deleteBanner = async (id: string): Promise<boolean> => {
    const prevSnapshot = banners;
    setBanners((prev) => {
      const updated = prev.filter((b) => b.id !== id);
      cachePublicBannersLocally(updated);
      return updated;
    });

    try {
      const res = await fetch(getApiUrl(`/api/banners/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setBanners(prevSnapshot);
        cachePublicBannersLocally(prevSnapshot);
        showToast(errBody?.error || 'Failed to delete banner', 'error');
        return false;
      }
      triggerGlobalSync();
      showToast('Banner deleted successfully', 'success');
      return true;
    } catch (err) {
      console.error('Error deleting banner:', err);
      setBanners(prevSnapshot);
      cachePublicBannersLocally(prevSnapshot);
      showToast('Network error while deleting banner', 'error');
      return false;
    }
  };

  // --- CUSTOMER REVIEW IMAGES MANAGEMENT ---
  const addCustomerReview = async (data: Partial<CustomerReviewImage>): Promise<CustomerReviewImage | null> => {
    const cleanImage = typeof data.image === 'string' ? data.image.trim() : '';
    if (!cleanImage) {
      showToast('Please provide a customer review image URL', 'error');
      return null;
    }

    lastCustomerReviewMutationTimeRef.current = Date.now();
    const tempOptimisticId = `rev-img-temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const activeCount = customerReviews.filter((r) => r && !r.isDeleted).length;

    const targetOrder =
      data.displayOrder !== undefined && data.displayOrder !== null && !isNaN(Number(data.displayOrder))
        ? Math.max(1, Math.round(Number(data.displayOrder)))
        : activeCount + 1;

    const requestPayload = {
      image: cleanImage,
      title: typeof data.title === 'string' ? data.title.trim() : '',
      displayOrder: targetOrder,
      isActive: data.isActive !== false,
    };

    const optimisticRev: CustomerReviewImage = {
      id: tempOptimisticId,
      ...requestPayload,
      createdAt: new Date().toISOString(),
    };

    const prevSnapshot = customerReviews;
    setCustomerReviews((prev) => {
      const updated = reorderCustomerReviewListByTargetOrder(
        [...prev.filter((r) => r.id !== tempOptimisticId), optimisticRev],
        optimisticRev,
        targetOrder
      ).filter((r) => !r.isDeleted);
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(updated)); } catch { }
      return updated;
    });

    try {
      const res = await fetch(getApiUrl('/api/customer-reviews'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(requestPayload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCustomerReviews(prevSnapshot);
        try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to add customer review image', 'error');
        return null;
      }

      lastCustomerReviewMutationTimeRef.current = Date.now();
      const resBody = await res.json();
      const { customerReviews: syncedList, ...created } = resBody as CustomerReviewImage & {
        customerReviews?: CustomerReviewImage[];
      };

      if (Array.isArray(syncedList)) {
        applyCustomerReviewsData(syncedList, { force: true });
      } else {
        setCustomerReviews((prev) => {
          const updated = reorderCustomerReviewListByTargetOrder(
            [...prev.filter((r) => r.id !== tempOptimisticId && r.id !== created.id), created],
            created,
            Number(created.displayOrder) || targetOrder
          ).filter((r) => !r.isDeleted);
          try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(updated)); } catch { }
          return updated;
        });
      }
      triggerGlobalSync();
      showToast('Customer review image added successfully', 'success');
      return created;
    } catch (err) {
      console.error('Error adding customer review image:', err);
      setCustomerReviews(prevSnapshot);
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while adding customer review image', 'error');
      return null;
    }
  };

  const updateCustomerReview = async (
    id: string,
    updatedData: Partial<CustomerReviewImage>
  ): Promise<boolean> => {
    lastCustomerReviewMutationTimeRef.current = Date.now();
    const targetOrder =
      updatedData.displayOrder !== undefined &&
      updatedData.displayOrder !== null &&
      !isNaN(Number(updatedData.displayOrder))
        ? Math.max(1, Math.round(Number(updatedData.displayOrder)))
        : null;

    const prevSnapshot = customerReviews;
    setCustomerReviews((prev) => {
      const mapped = prev.map((r) =>
        r.id === id
          ? { ...r, ...updatedData, ...(targetOrder !== null ? { displayOrder: targetOrder } : {}) }
          : r
      );
      const updated = (
        targetOrder !== null
          ? reorderCustomerReviewListByTargetOrder(mapped, id, targetOrder)
          : sortCustomerReviewsByOrder(mapped)
      ).filter((r) => !r.isDeleted);
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(updated)); } catch { }
      return updated;
    });

    try {
      const res = await fetch(getApiUrl(`/api/customer-reviews/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(updatedData),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCustomerReviews(prevSnapshot);
        try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to update customer review', 'error');
        return false;
      }

      lastCustomerReviewMutationTimeRef.current = Date.now();
      const resBody = await res.json();
      const { customerReviews: syncedList, ...saved } = resBody as CustomerReviewImage & {
        customerReviews?: CustomerReviewImage[];
      };

      if (Array.isArray(syncedList)) {
        applyCustomerReviewsData(syncedList, { force: true });
      } else {
        setCustomerReviews((prev) => {
          const mapped = prev.map((r) => (r.id === id ? saved : r));
          const updated = (
            targetOrder !== null
              ? reorderCustomerReviewListByTargetOrder(mapped, saved, Number(saved.displayOrder) || targetOrder)
              : sortCustomerReviewsByOrder(mapped)
          ).filter((r) => !r.isDeleted);
          try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(updated)); } catch { }
          return updated;
        });
      }
      triggerGlobalSync();
      showToast('Customer review updated', 'success');
      return true;
    } catch (err) {
      console.error('Error updating review image in API:', err);
      setCustomerReviews(prevSnapshot);
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while updating customer review', 'error');
      return false;
    }
  };

  const reorderCustomerReviews = async (
    items: Array<{ id: string; displayOrder: number }>
  ): Promise<boolean> => {
    if (!Array.isArray(items) || items.length === 0) return false;
    lastCustomerReviewMutationTimeRef.current = Date.now();
    const prevSnapshot = customerReviews;
    const orderMap = new Map(items.map((item, idx) => [item.id, Math.max(1, Math.round(Number(item.displayOrder) || idx + 1))]));

    setCustomerReviews((prev) => {
      const reordered = normalizeCustomerReviewDisplayOrders(
        prev
          .filter((r) => r && !r.isDeleted)
          .map((r) => (orderMap.has(r.id) ? { ...r, displayOrder: orderMap.get(r.id)! } : r))
      ).sort(compareCustomerReviewsByOrder);
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(reordered)); } catch { }
      return reordered;
    });

    try {
      const res = await fetch(getApiUrl('/api/customer-reviews/reorder'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ items }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCustomerReviews(prevSnapshot);
        try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to reorder review cards', 'error');
        return false;
      }

      lastCustomerReviewMutationTimeRef.current = Date.now();
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.customerReviews)) {
        applyCustomerReviewsData(data.customerReviews, { force: true });
      }
      triggerGlobalSync();
      showToast('Review card order updated!', 'success');
      return true;
    } catch (err) {
      console.error('Error reordering customer reviews:', err);
      setCustomerReviews(prevSnapshot);
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while reordering review cards', 'error');
      return false;
    }
  };

  const deleteCustomerReview = async (id: string): Promise<boolean> => {
    lastCustomerReviewMutationTimeRef.current = Date.now();
    const prevSnapshot = customerReviews;
    setCustomerReviews((prev) => {
      const filtered = normalizeCustomerReviewDisplayOrders(prev.filter((r) => r.id !== id && !r.isDeleted));
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(filtered)); } catch { }
      return filtered;
    });

    try {
      const res = await fetch(getApiUrl(`/api/customer-reviews/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCustomerReviews(prevSnapshot);
        try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to delete customer review', 'error');
        return false;
      }
      lastCustomerReviewMutationTimeRef.current = Date.now();
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.customerReviews)) {
        applyCustomerReviewsData(data.customerReviews, { force: true });
      }
      triggerGlobalSync();
      showToast('Customer review deleted', 'success');
      return true;
    } catch (err) {
      console.error('Error deleting review image from API:', err);
      setCustomerReviews(prevSnapshot);
      try { localStorage.setItem('uniqdrop_customer_reviews', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while deleting customer review', 'error');
      return false;
    }
  };

  // --- PRODUCT MANAGEMENT ---
  const addProduct = async (data: Partial<Product>): Promise<Product | null> => {
    lastProductMutationTimeRef.current = Date.now();
    const tempOptimisticId = `prod-temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const { id: _ignoredClientId, ...cleanInput } = data;
    const newProd: Product = {
      id: tempOptimisticId,
      name: cleanInput.name || 'New Product',
      slug: cleanInput.slug || (cleanInput.name ? cleanInput.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : tempOptimisticId),
      category: cleanInput.category || '',
      regularPrice: cleanInput.regularPrice || 0,
      salePrice: cleanInput.salePrice || 0,
      discountPercentage:
        cleanInput.regularPrice && cleanInput.salePrice && cleanInput.regularPrice > cleanInput.salePrice
          ? Math.round(((cleanInput.regularPrice - cleanInput.salePrice) / cleanInput.regularPrice) * 100)
          : (cleanInput.discountPercentage || 0),
      stockQuantity: cleanInput.stockQuantity !== undefined ? cleanInput.stockQuantity : 10,
      lowStockThreshold: cleanInput.lowStockThreshold || 2,
      rating: cleanInput.rating || 5,
      reviewCount: cleanInput.reviewCount || 0,
      images: cleanInput.images || [],
      shortDescription: cleanInput.shortDescription || '',
      fullDescription: cleanInput.fullDescription || '',
      features: cleanInput.features || [],
      specifications: cleanInput.specifications || {},
      sku: cleanInput.sku || `SKU-${Date.now()}`,
      tags: cleanInput.tags || [],
      isFlashSale: !!cleanInput.isFlashSale,
      isTrending: !!cleanInput.isTrending,
      isBestSeller: !!cleanInput.isBestSeller,
      requireAdvanceDelivery: !!cleanInput.requireAdvanceDelivery,
      isFreeDelivery: !!cleanInput.isFreeDelivery,
      isFreeShipping: !!cleanInput.isFreeDelivery || !!cleanInput.isFreeShipping,
      displayOrder:
        cleanInput.displayOrder !== undefined && cleanInput.displayOrder !== null && !isNaN(Number(cleanInput.displayOrder))
          ? Math.max(1, Math.round(Number(cleanInput.displayOrder)))
          : products.filter((p) => !p.isDeleted).length + 1,
      createdAt: cleanInput.createdAt || nowIso,
      updatedAt: nowIso,
      ...cleanInput,
    } as Product;
    newProd.id = tempOptimisticId;
    const { id: _stripTempId, ...requestPayload } = newProd;

    const prevSnapshot = products;

    setProducts((prev) => {
      let updated: Product[];
      if (cleanInput.displayOrder !== undefined && cleanInput.displayOrder !== null && !isNaN(Number(cleanInput.displayOrder))) {
        updated = reorderProductListByTargetOrder([newProd, ...prev.filter((p) => p.id !== newProd.id)], newProd, Number(cleanInput.displayOrder));
      } else {
        updated = sortProductsDesc([newProd, ...prev.filter((p) => p.id !== newProd.id)]);
      }
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(updated));
      } catch { }
      return updated;
    });

    // Note: showToast is intentionally handled by the calling form/action to prevent double toast notifications!

    try {
      const res = await fetch(getApiUrl('/api/products'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(requestPayload),
      });
      if (res.ok) {
        lastProductMutationTimeRef.current = Date.now();
        const created: Product = await res.json();
        setProducts((prev) => {
          const updated = sortProductsDesc(prev.map((p) => (p.id === tempOptimisticId ? created : p)));
          try {
            localStorage.setItem('uniqdrop_products', JSON.stringify(updated));
          } catch { }
          return updated;
        });
        if (selectedProduct?.id === tempOptimisticId) {
          setSelectedProduct(created);
        }
        triggerGlobalSync();
        return created;
      } else {
        const errData = await res.json().catch(() => ({}));
        console.error('API product creation failed:', res.status, errData);
        setProducts(prevSnapshot);
        try {
          localStorage.setItem('uniqdrop_products', JSON.stringify(prevSnapshot));
        } catch { }
        showToast(errData.error || 'Failed to save product on server', 'error');
        return null;
      }
    } catch (err) {
      console.error('Error saving product to API:', err);
      setProducts(prevSnapshot);
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(prevSnapshot));
      } catch { }
      showToast('Network error while saving product', 'error');
      return null;
    }
  };

  const updateProduct = async (id: string, updatedData: Partial<Product>): Promise<boolean> => {
    lastProductMutationTimeRef.current = Date.now();
    const nowIso = new Date().toISOString();
    const dataWithTimestamp = { ...updatedData, updatedAt: nowIso };

    const matchesId = (p: Product | null | undefined) =>
      Boolean(
        p &&
        (p.id === id ||
          (p.id && p.id.toLowerCase().trim() === id.toLowerCase().trim()) ||
          (p.slug && p.slug.toLowerCase().trim() === id.toLowerCase().trim()))
      );

    const prevSnapshot = products;
    const prevSelected = selectedProduct;
    const prevQuickView = quickViewProduct;

    setProducts((prev) => {
      let updated: Product[];
      if (updatedData.displayOrder !== undefined && updatedData.displayOrder !== null && !isNaN(Number(updatedData.displayOrder))) {
        const targetOrder = Math.max(1, Math.round(Number(updatedData.displayOrder)));
        const mapped = prev.map((p) => (matchesId(p) ? { ...p, ...dataWithTimestamp, displayOrder: targetOrder } : p));
        updated = reorderProductListByTargetOrder(mapped, id, targetOrder);
      } else {
        updated = sortProductsDesc(
          prev.map((p) => (matchesId(p) ? { ...p, ...dataWithTimestamp } : p))
        );
      }
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(updated));
      } catch { }
      return updated;
    });
    setSelectedProduct((prev) => (matchesId(prev) ? { ...prev!, ...dataWithTimestamp } : prev));
    setQuickViewProductState((prev) => (matchesId(prev) ? { ...prev!, ...dataWithTimestamp } : prev));

    try {
      const res = await fetch(getApiUrl(`/api/products/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(dataWithTimestamp),
      });
      if (res.ok) {
        lastProductMutationTimeRef.current = Date.now();
        const updated: Product = await res.json();
        setProducts((prev) => {
          let synced: Product[];
          if (updatedData.displayOrder !== undefined && updatedData.displayOrder !== null && !isNaN(Number(updatedData.displayOrder))) {
            const mapped = prev.map((p) => (matchesId(p) ? { ...p, ...dataWithTimestamp, ...updated } : p));
            synced = reorderProductListByTargetOrder(mapped, id, Number(updated.displayOrder ?? updatedData.displayOrder));
          } else {
            synced = sortProductsDesc(prev.map((p) => (matchesId(p) ? { ...p, ...dataWithTimestamp, ...updated } : p)));
          }
          try {
            localStorage.setItem('uniqdrop_products', JSON.stringify(synced));
          } catch { }
          return synced;
        });
        const finalUpdatedProduct = { ...dataWithTimestamp, ...updated };
        setSelectedProduct((prev) => (matchesId(prev) ? { ...prev!, ...finalUpdatedProduct } : prev));
        setQuickViewProductState((prev) => (matchesId(prev) ? { ...prev!, ...finalUpdatedProduct } : prev));
        triggerGlobalSync('Product updated', {
          type: 'PRODUCT_UPDATED',
          product: finalUpdatedProduct,
        });
        return true;
      } else {
        const errData = await res.json().catch(() => ({}));
        console.error('API product update failed:', res.status, errData);
        setProducts(prevSnapshot);
        try { localStorage.setItem('uniqdrop_products', JSON.stringify(prevSnapshot)); } catch { }
        setSelectedProduct(prevSelected);
        setQuickViewProductState(prevQuickView);
        showToast(errData.error || 'Failed to update product on server', 'error');
        return false;
      }
    } catch (err) {
      console.error('Error updating product in API:', err);
      setProducts(prevSnapshot);
      try { localStorage.setItem('uniqdrop_products', JSON.stringify(prevSnapshot)); } catch { }
      setSelectedProduct(prevSelected);
      setQuickViewProductState(prevQuickView);
      showToast('Network error while updating product', 'error');
      return false;
    }
  };

  const adjustProductStock = async (
    id: string,
    delta: number,
    variantId?: string,
    reason: string = 'restock',
    note?: string
  ): Promise<{
    success: boolean;
    product?: Product;
    movement?: StockMovement;
    actualDelta?: number;
    newVariantStock?: number | null;
    error?: string;
  }> => {
    lastProductMutationTimeRef.current = Date.now();
    const nowIso = new Date().toISOString();

    const matchesId = (p: Product | null | undefined) =>
      Boolean(
        p &&
        (p.id === id ||
          (p.id && p.id.toLowerCase().trim() === id.toLowerCase().trim()) ||
          (p.slug && p.slug.toLowerCase().trim() === id.toLowerCase().trim()))
      );

    let updatedProductRef: Product | null = null;
    let rollbackProducts: Product[] | null = null;
    let prevProductRef: Product | null = null;

    setProducts((prev) => {
      rollbackProducts = prev;
      const updated = sortProductsDesc(
        prev.map((p) => {
          if (!matchesId(p)) return p;
          prevProductRef = p;
          let newVariants = p.variants ? p.variants.map((v) => ({ ...v })) : undefined;
          let newTotal = Math.max(0, Number(p.stockQuantity) || 0);
          const usesVariantStocks = Array.isArray(newVariants) && hasVariantLevelStock(newVariants);

          if (variantId && usesVariantStocks && newVariants && newVariants.length > 0) {
            newVariants = newVariants.map((v) => {
              if (v.id === variantId || (v.id && v.id.toLowerCase() === variantId.toLowerCase())) {
                const curV = Math.max(0, Number(v.stockQuantity) || 0);
                return { ...v, stockQuantity: Math.max(0, curV + delta) };
              }
              return v;
            });
            newTotal = newVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stockQuantity) || 0), 0);
          } else if (!variantId) {
            const currentTotal = Math.max(0, Number(p.stockQuantity) || 0);
            newTotal = Math.max(0, currentTotal + delta);
          }

          const modProd: Product = {
            ...p,
            stockQuantity: newTotal,
            variants: newVariants,
            variations: newVariants,
            updatedAt: nowIso,
          };
          updatedProductRef = modProd;
          return modProd;
        })
      );
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(updated));
      } catch { }
      return updated;
    });

    if (updatedProductRef) {
      setSelectedProduct((prev) => (matchesId(prev) ? { ...prev!, ...updatedProductRef } : prev));
      setQuickViewProductState((prev) => (matchesId(prev) ? { ...prev!, ...updatedProductRef } : prev));
      triggerGlobalSync();
    }

    const rollbackOptimisticState = () => {
      if (rollbackProducts) {
        setProducts(rollbackProducts);
        try {
          localStorage.setItem('uniqdrop_products', JSON.stringify(rollbackProducts));
        } catch { }
      }
      if (prevProductRef) {
        const original = prevProductRef;
        setSelectedProduct((prev) => (matchesId(prev) ? original : prev));
        setQuickViewProductState((prev) => (matchesId(prev) ? original : prev));
      }
    };

    try {
      const res = await fetch(getApiUrl(`/api/products/${encodeURIComponent(id)}/adjust-stock`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          changeQty: delta,
          reason,
          note: note || undefined,
          variantId: variantId || undefined,
        }),
      });

      if (res.ok) {
        lastProductMutationTimeRef.current = Date.now();
        const data = await res.json();
        if (data.product) {
          setProducts((prev) => {
            const synced = sortProductsDesc(prev.map((p) => (matchesId(p) ? data.product : p)));
            try {
              localStorage.setItem('uniqdrop_products', JSON.stringify(synced));
            } catch { }
            return synced;
          });
          setSelectedProduct((prev) => (matchesId(prev) ? data.product : prev));
          setQuickViewProductState((prev) => (matchesId(prev) ? data.product : prev));
        }
        triggerGlobalSync();
        return {
          success: true,
          product: data.product,
          movement: data.movement,
          actualDelta: typeof data.actualDelta === 'number' ? data.actualDelta : data.movement?.changeQty,
          newVariantStock:
            data.newVariantStock !== undefined && data.newVariantStock !== null
              ? Number(data.newVariantStock)
              : null,
        };
      } else {
        const errData = await res.json().catch(() => ({}));
        console.error('API adjust-stock failed:', res.status, errData);
        rollbackOptimisticState();
        return {
          success: false,
          error:
            errData?.error ||
            errData?.message ||
            `Failed to adjust stock (HTTP ${res.status}).`,
        };
      }
    } catch (err: any) {
      console.error('adjust-stock network error:', err);
      rollbackOptimisticState();
      return {
        success: false,
        error: err?.message || 'Network error while adjusting stock. Please try again.',
      };
    }
  };

  const deleteProduct = async (
    id: string,
    options?: { silentToast?: boolean }
  ): Promise<boolean> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return false;

    const prevSnapshot = products;
    const prevSelected = selectedProduct;
    const prevQuickView = quickViewProduct;

    lastProductMutationTimeRef.current = Date.now();
    setProducts((prev) => {
      const updated = sortProductsDesc(prev.filter((p) => p.id !== cleanId));
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(updated));
      } catch { }
      return updated;
    });
    setSelectedProduct((prev) => (prev?.id === cleanId ? null : prev));
    setQuickViewProductState((prev) => (prev?.id === cleanId ? null : prev));

    const rollback = () => {
      setProducts(prevSnapshot);
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(prevSnapshot));
      } catch { }
      setSelectedProduct(prevSelected);
      setQuickViewProductState(prevQuickView);
    };

    try {
      const res = await fetch(getApiUrl(`/api/products/${encodeURIComponent(cleanId)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.error('API product delete failed:', res.status, errData);
        rollback();
        showToast(errData?.error || 'Failed to delete product on server.', 'error');
        return false;
      }
      lastProductMutationTimeRef.current = Date.now();
      triggerGlobalSync('Product deleted', { type: 'PRODUCT_DELETED', productId: cleanId });
      if (!options?.silentToast) {
        showToast('Product deleted successfully.', 'success');
      }
      return true;
    } catch (err) {
      console.error('Error deleting product from API:', err);
      rollback();
      showToast('Network error while deleting product.', 'error');
      return false;
    }
  };

  const bulkDeleteProducts = async (
    productIds: string[],
    options?: { silentToast?: boolean }
  ): Promise<boolean> => {
    if (!Array.isArray(productIds) || productIds.length === 0) return false;
    const cleanIds = Array.from(new Set(productIds.map((id) => String(id).trim()).filter(Boolean)));
    if (cleanIds.length === 0) return false;
    const idsSet = new Set(cleanIds);

    const prevSnapshot = products;
    const prevSelected = selectedProduct;
    const prevQuickView = quickViewProduct;

    lastProductMutationTimeRef.current = Date.now();
    setProducts((prev) => {
      const updated = sortProductsDesc(prev.filter((p) => !idsSet.has(String(p.id).trim())));
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(updated));
      } catch { }
      return updated;
    });
    setSelectedProduct((prev) => (prev && idsSet.has(prev.id) ? null : prev));
    setQuickViewProductState((prev) => (prev && idsSet.has(prev.id) ? null : prev));

    const rollback = () => {
      setProducts(prevSnapshot);
      try {
        localStorage.setItem('uniqdrop_products', JSON.stringify(prevSnapshot));
      } catch { }
      setSelectedProduct(prevSelected);
      setQuickViewProductState(prevQuickView);
    };

    try {
      const res = await fetch(getApiUrl('/api/products/bulk-delete'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ ids: cleanIds }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.error('API bulk product delete failed:', res.status, errData);
        rollback();
        showToast(errData?.error || 'Failed to delete selected products on server.', 'error');
        return false;
      }
      lastProductMutationTimeRef.current = Date.now();
      triggerGlobalSync('Products bulk deleted', { type: 'PRODUCTS_BULK_DELETED', productIds: cleanIds });
      if (!options?.silentToast) {
        showToast(`${cleanIds.length} products deleted successfully.`, 'success');
      }
      return true;
    } catch (err) {
      console.error('API error during bulk product deletion:', err);
      rollback();
      showToast('Network error while deleting selected products.', 'error');
      return false;
    }
  };

  // --- CATEGORY MANAGEMENT ---
  const addCategory = async (
    data: Partial<Category>,
    options?: { silentToast?: boolean }
  ): Promise<Category | null> => {
    lastCategoryMutationTimeRef.current = Date.now();
    const rawTargetOrder =
      data.displayOrder !== undefined && data.displayOrder !== null && !isNaN(Number(data.displayOrder))
        ? Math.max(1, Math.round(Number(data.displayOrder)))
        : categories.length + 1;

    const resolvedSlug = slugify(data.slug || data.name || '');
    const tempOptimisticId = `cat-temp-${Date.now()}`;
    const optimisticCategory: Category = {
      id: tempOptimisticId,
      name: data.name || 'New Category',
      slug: resolvedSlug,
      iconName: data.iconName || 'Layers',
      image: data.image || '',
      description: data.description || '',
      subcategories: data.subcategories || [],
      itemCount: 0,
      displayOrder: rawTargetOrder,
      isFeatured: data.isFeatured !== false,
    };

    // Never send client-generated `id` to POST /api/categories; server generates authoritative ID (CAT-02)
    const requestPayload = {
      name: data.name,
      slug: data.slug || resolvedSlug,
      iconName: data.iconName || 'Layers',
      image: data.image || '',
      description: data.description || '',
      subcategories: data.subcategories || [],
      displayOrder: rawTargetOrder,
      isFeatured: data.isFeatured !== false,
    };

    const prevSnapshot = categories;
    setCategories((prev) => {
      const updated = reorderCategoryListByTargetOrder([optimisticCategory, ...prev.filter((c) => c.id !== tempOptimisticId)], optimisticCategory, rawTargetOrder);
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(updated)); } catch { }
      return updated;
    });

    try {
      const res = await fetch(getApiUrl('/api/categories'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(requestPayload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCategories(prevSnapshot);
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to create category', 'error');
        return null;
      }

      lastCategoryMutationTimeRef.current = Date.now();
      const resData = await res.json();
      const created: Category = resData.category || resData;
      setCategories((prev) => {
        let updated: Category[];
        if (Array.isArray(resData.categories)) {
          updated = sortCategoriesByOrder(resData.categories);
        } else {
          const mapped = prev.map((c) => (c.id === tempOptimisticId ? created : c));
          updated = reorderCategoryListByTargetOrder(mapped, created.id, Number(created.displayOrder || rawTargetOrder));
        }
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(updated)); } catch { }
        return updated;
      });
      triggerGlobalSync('Category created', {
        type: 'CATEGORY_CREATED',
        category: created,
      });
      if (!options?.silentToast) {
        showToast(`Category "${created.name}" created!`, 'success');
      }
      return created;
    } catch (err) {
      console.error('Error creating category:', err);
      setCategories(prevSnapshot);
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while creating category', 'error');
      return null;
    }
  };

  const updateCategory = async (
    id: string,
    updatedData: Partial<Category>,
    options?: { silentToast?: boolean }
  ): Promise<boolean> => {
    lastCategoryMutationTimeRef.current = Date.now();
    const matchesId = (c?: Category | null) => Boolean(c && (c.id === id || c.slug === id));

    const targetOrder =
      updatedData.displayOrder !== undefined && updatedData.displayOrder !== null && !isNaN(Number(updatedData.displayOrder))
        ? Math.max(1, Math.round(Number(updatedData.displayOrder)))
        : null;

    const prevSnapshot = categories;

    // 1. Optimistic local & localStorage update
    setCategories((prev) => {
      let updated: Category[];
      if (targetOrder !== null) {
        const mapped = prev.map((c) => (matchesId(c) ? { ...c, ...updatedData, displayOrder: targetOrder } : c));
        updated = reorderCategoryListByTargetOrder(mapped, id, targetOrder);
      } else {
        updated = sortCategoriesByOrder(prev.map((c) => (matchesId(c) ? { ...c, ...updatedData } : c)));
      }
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(updated)); } catch { }
      return updated;
    });

    // 2. Await API sync
    try {
      const res = await fetch(getApiUrl(`/api/categories/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(updatedData),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCategories(prevSnapshot);
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to update category', 'error');
        return false;
      }

      lastCategoryMutationTimeRef.current = Date.now();
      const resData = await res.json();
      const savedCat: Category = resData.category || resData;
      setCategories((prev) => {
        let synced: Category[];
        if (Array.isArray(resData.categories)) {
          synced = sortCategoriesByOrder(resData.categories);
        } else if (targetOrder !== null) {
          const mapped = prev.map((c) => (matchesId(c) ? { ...c, ...updatedData, ...savedCat } : c));
          synced = reorderCategoryListByTargetOrder(mapped, savedCat.id || id, Number(savedCat.displayOrder ?? targetOrder));
        } else {
          synced = sortCategoriesByOrder(prev.map((c) => (matchesId(c) ? { ...c, ...updatedData, ...savedCat } : c)));
        }
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(synced)); } catch { }
        return synced;
      });

      // Keep local products state in sync when backend cascaded a category rename (CAT-08)
      if (Number(resData?.renamedProductsCount || 0) > 0) {
        const oldCat = prevSnapshot.find((c) => matchesId(c));
        if (oldCat && savedCat?.name && oldCat.name !== savedCat.name) {
          const oldKeys = new Set(
            [oldCat.id, oldCat.name, oldCat.slug].filter(Boolean).map((k) => String(k).trim().toLowerCase())
          );
          setProducts((prevProds) => {
            const updatedProds = prevProds.map((p) =>
              oldKeys.has(String(p.category || '').trim().toLowerCase())
                ? { ...p, category: savedCat.name }
                : p
            );
            try { localStorage.setItem('uniqdrop_products', JSON.stringify(updatedProds)); } catch { }
            return updatedProds;
          });
        }
      }

      triggerGlobalSync('Category updated', {
        type: 'CATEGORY_UPDATED',
        category: savedCat,
      });
      if (!options?.silentToast) {
        showToast('Category updated successfully', 'success');
      }
      return true;
    } catch (err) {
      console.error('Error updating category:', err);
      setCategories(prevSnapshot);
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while updating category', 'error');
      return false;
    }
  };

  const bulkUpdateCategoryFeatured = async (
    isFeatured: boolean,
    categoryIds?: string[]
  ): Promise<boolean> => {
    lastCategoryMutationTimeRef.current = Date.now();
    const prevSnapshot = categories;
    const idSet = Array.isArray(categoryIds) && categoryIds.length > 0 ? new Set(categoryIds) : null;

    setCategories((prev) => {
      const updated = prev.map((c) => (!idSet || idSet.has(c.id) ? { ...c, isFeatured } : c));
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(updated)); } catch { }
      return updated;
    });

    try {
      const res = await fetch(getApiUrl('/api/categories/bulk-featured'), {
        method: 'PATCH',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ isFeatured, ...(categoryIds ? { categoryIds } : {}) }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCategories(prevSnapshot);
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to update homepage visibility', 'error');
        return false;
      }

      lastCategoryMutationTimeRef.current = Date.now();
      const resData = await res.json().catch(() => null);
      if (resData && Array.isArray(resData.categories)) {
        const sorted = sortCategoriesByOrder(resData.categories);
        setCategories(sorted);
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(sorted)); } catch { }
      }
      triggerGlobalSync('Categories homepage visibility updated');
      return true;
    } catch (err) {
      console.error('Error bulk updating category visibility:', err);
      setCategories(prevSnapshot);
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while updating homepage visibility', 'error');
      return false;
    }
  };

  const reorderCategories = async (newOrderedList: Category[]): Promise<boolean> => {
    lastCategoryMutationTimeRef.current = Date.now();
    const prevSnapshot = categories;
    const updatedList = newOrderedList.map((cat, idx) => ({
      ...cat,
      displayOrder: idx + 1,
    }));
    const sorted = sortCategoriesByOrder(updatedList);
    setCategories(sorted);
    try {
      localStorage.setItem('uniqdrop_categories', JSON.stringify(sorted));
    } catch { }

    try {
      const res = await fetch(getApiUrl('/api/categories/reorder'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          categories: sorted.map((c) => ({ id: c.id, displayOrder: c.displayOrder })),
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setCategories(prevSnapshot);
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errBody?.error || 'Failed to reorder categories', 'error');
        return false;
      }

      lastCategoryMutationTimeRef.current = Date.now();
      const resData = await res.json().catch(() => null);
      if (resData && Array.isArray(resData.categories)) {
        const serverSorted = sortCategoriesByOrder(resData.categories);
        setCategories(serverSorted);
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(serverSorted)); } catch { }
      }
      triggerGlobalSync();
      return true;
    } catch (err) {
      console.error('Error syncing category order to API:', err);
      setCategories(prevSnapshot);
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while reordering categories', 'error');
      return false;
    }
  };

  const deleteCategory = async (
    id: string,
    options?: { silentToast?: boolean; reassignToCategoryId?: string }
  ): Promise<{ ok: boolean; error?: string; code?: string; productCount?: number }> => {
    lastCategoryMutationTimeRef.current = Date.now();
    const prevSnapshot = categories;
    const targetCat = categories.find((c) => c.id === id || c.slug === id);
    const reassignTarget = options?.reassignToCategoryId
      ? categories.find((c) => c.id === options.reassignToCategoryId)
      : undefined;

    try {
      const query = options?.reassignToCategoryId
        ? `?reassignTo=${encodeURIComponent(options.reassignToCategoryId)}`
        : '';
      const res = await fetch(getApiUrl(`/api/categories/${encodeURIComponent(id)}${query}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
        body: options?.reassignToCategoryId
          ? JSON.stringify({ reassignToCategoryId: options.reassignToCategoryId })
          : undefined,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        const errorMsg = errBody?.error || 'Failed to delete category';
        showToast(errorMsg, 'error');
        return {
          ok: false,
          error: errorMsg,
          code: errBody?.code,
          productCount: errBody?.productCount,
        };
      }

      lastCategoryMutationTimeRef.current = Date.now();
      const resData = await res.json().catch(() => null);
      if (resData && Array.isArray(resData.categories)) {
        const sorted = sortCategoriesByOrder(resData.categories);
        setCategories(sorted);
        try { localStorage.setItem('uniqdrop_categories', JSON.stringify(sorted)); } catch { }
      } else {
        setCategories((prev) => {
          const filtered = prev.filter((c) => c.id !== id && c.slug !== id);
          const reindexed = normalizeCategoryDisplayOrders(sortCategoriesByOrder(filtered));
          try { localStorage.setItem('uniqdrop_categories', JSON.stringify(reindexed)); } catch { }
          return reindexed;
        });
      }

      // Keep local products state in sync when linked products were reassigned on delete (CAT-05)
      if (targetCat && reassignTarget && Number(resData?.reassignedProductsCount || 0) > 0) {
        const oldKeys = new Set(
          [targetCat.id, targetCat.name, targetCat.slug].filter(Boolean).map((k) => String(k).trim().toLowerCase())
        );
        setProducts((prevProds) => {
          const updatedProds = prevProds.map((p) =>
            oldKeys.has(String(p.category || '').trim().toLowerCase())
              ? { ...p, category: reassignTarget.name, subcategory: undefined }
              : p
          );
          try { localStorage.setItem('uniqdrop_products', JSON.stringify(updatedProds)); } catch { }
          return updatedProds;
        });
      }

      triggerGlobalSync();
      if (!options?.silentToast) {
        showToast('Category removed', 'success');
      }
      return { ok: true };
    } catch (err) {
      console.error('Error deleting category:', err);
      setCategories(prevSnapshot);
      try { localStorage.setItem('uniqdrop_categories', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Network error while deleting category', 'error');
      return { ok: false, error: 'Network error while deleting category' };
    }
  };

  // Cart operations
  const getItemMaxStock = (product: Product, selectedVariant?: ProductVariant): number | null => {
    if (!product || product.trackStock === false || product.allowBackorder) {
      return null;
    }
    if (
      selectedVariant &&
      selectedVariant.stockQuantity !== undefined &&
      selectedVariant.stockQuantity !== null &&
      !isNaN(Number(selectedVariant.stockQuantity))
    ) {
      return Math.max(0, Number(selectedVariant.stockQuantity));
    }
    return Math.max(0, Number(product.stockQuantity) || 0);
  };

  const addToCart = (
    product: Product,
    quantity = 1,
    selectedVar?: string,
    selectedColor?: string,
    selectedSize?: string,
    selectedVariant?: ProductVariant
  ) => {
    if (!product || product.isDeleted || (product.productStatus && product.productStatus !== 'active')) {
      showToast('This product is currently unavailable.', 'warning', 2500);
      return;
    }

    const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
    const maxStock = getItemMaxStock(product, selectedVariant);
    const existingInCart = cart.find(
      (item) =>
        item.product.id === product.id &&
        (item.selectedVariant?.id === selectedVariant?.id || (!item.selectedVariant && !selectedVariant)) &&
        item.selectedSpec === selectedVar &&
        item.selectedColor === selectedColor &&
        item.selectedSize === selectedSize
    );

    if (maxStock !== null) {
      if (maxStock <= 0) {
        showToast('This item is currently out of stock.', 'warning', 2500);
        return;
      }
      const currentQty = existingInCart?.quantity || 0;
      if (currentQty >= maxStock) {
        showToast(`Maximum available stock (${maxStock}) already in cart.`, 'warning', 2500);
        return;
      }
    }

    setCart((prev) => {
      const existing = prev.find(
        (item) =>
          item.product.id === product.id &&
          (item.selectedVariant?.id === selectedVariant?.id || (!item.selectedVariant && !selectedVariant)) &&
          item.selectedSpec === selectedVar &&
          item.selectedColor === selectedColor &&
          item.selectedSize === selectedSize
      );
      if (existing) {
        const nextQty =
          maxStock !== null ? Math.min(existing.quantity + safeQty, maxStock) : existing.quantity + safeQty;
        return prev.map((item) =>
          item === existing
            ? { ...item, quantity: nextQty }
            : item
        );
      }
      const initialQty = maxStock !== null ? Math.min(safeQty, maxStock) : safeQty;
      return [
        ...prev,
        {
          product,
          quantity: initialQty,
          selectedSpec: selectedVar,
          selectedColor,
          selectedSize,
          selectedVariant,
        },
      ];
    });
    trackAddToCart(product, maxStock !== null ? Math.min(safeQty, maxStock) : safeQty, selectedVariant);
    showToast('Item added to cart.', 'success', 2000);
  };

  const isCartItemMatch = (
    item: CartItem,
    productId: string,
    variantMatch?: {
      selectedVariantId?: string;
      selectedSpec?: string;
      selectedColor?: string;
      selectedSize?: string;
    }
  ): boolean => {
    if (!item || !item.product || item.product.id !== productId) return false;
    if (!variantMatch) return true;
    const itemVarId = item.selectedVariant?.id || undefined;
    const matchVarId = variantMatch.selectedVariantId || undefined;
    return (
      itemVarId === matchVarId &&
      (item.selectedSpec || undefined) === (variantMatch.selectedSpec || undefined) &&
      (item.selectedColor || undefined) === (variantMatch.selectedColor || undefined) &&
      (item.selectedSize || undefined) === (variantMatch.selectedSize || undefined)
    );
  };

  const removeFromCart = (
    productId: string,
    variantMatch?: {
      selectedVariantId?: string;
      selectedSpec?: string;
      selectedColor?: string;
      selectedSize?: string;
    }
  ) => {
    setCart((prev) => prev.filter((item) => !isCartItemMatch(item, productId, variantMatch)));
    showToast('Item removed from cart.', 'info', 2000);
  };

  const updateCartQuantity = (
    productId: string,
    quantity: number,
    variantMatch?: {
      selectedVariantId?: string;
      selectedSpec?: string;
      selectedColor?: string;
      selectedSize?: string;
    }
  ) => {
    if (quantity <= 0) {
      removeFromCart(productId, variantMatch);
      return;
    }
    const targetItem = cart.find((item) => isCartItemMatch(item, productId, variantMatch));
    let safeQuantity = Math.max(1, Math.floor(Number(quantity) || 1));
    if (targetItem) {
      const freshProduct = products.find((p) => p.id === productId) || targetItem.product;
      const freshVariant =
        targetItem.selectedVariant && Array.isArray(freshProduct.variants)
          ? freshProduct.variants.find((v) => v.id === targetItem.selectedVariant?.id) || targetItem.selectedVariant
          : targetItem.selectedVariant;
      const maxStock = getItemMaxStock(freshProduct, freshVariant);
      if (maxStock !== null && maxStock > 0 && safeQuantity > maxStock) {
        safeQuantity = maxStock;
        showToast(`Only ${maxStock} item(s) available in stock.`, 'warning', 2500);
      } else if (maxStock === 0) {
        showToast('This item is currently out of stock.', 'warning', 2500);
        return;
      }
    }
    setCart((prev) =>
      prev.map((item) => (isCartItemMatch(item, productId, variantMatch) ? { ...item, quantity: safeQuantity } : item))
    );
  };

  const clearCart = () => {
    setCart([]);
    setAppliedCoupon(null);
    sessionStorage.removeItem('uniqdrop_cart');
    localStorage.removeItem('uniqdrop_cart');
  };

  const cartCount = Array.isArray(cart)
    ? cart.reduce((total, item) => total + (item?.quantity || 0), 0)
    : 0;

  const cartSubtotal = Array.isArray(cart)
    ? cart.reduce(
      (total, item) =>
        total +
        (Number(item?.selectedVariant?.price || item?.product?.salePrice) || 0) *
        (Number(item?.quantity) || 1),
      0
    )
    : 0;

  const isCouponFreeShipping = Boolean(
    appliedCoupon && appliedCoupon.discountType === 'free_shipping'
  );

  let discountAmount = 0;
  let couponEligibleCount = cart.length;
  let couponEligibleSubtotal = cartSubtotal;
  let couponHasItemConstraints = false;
  if (appliedCoupon) {
    const applicableIds = Array.isArray(appliedCoupon.applicableProductIds) ? appliedCoupon.applicableProductIds : [];
    const applicableCatIds = (Array.isArray(appliedCoupon.applicableCategoryIds) ? appliedCoupon.applicableCategoryIds : []).filter(
      (cid) => cid && cid !== '__free_shipping__'
    );
    const excludeSale = Boolean(appliedCoupon.excludeSaleItems);
    const hasItemConstraints = applicableIds.length > 0 || applicableCatIds.length > 0 || excludeSale;
    couponHasItemConstraints = hasItemConstraints;

    const matchingCartItems = hasItemConstraints
      ? cart.filter((item) => {
        const pid = item.product?.id;
        if (applicableIds.length > 0 && (!pid || !applicableIds.includes(pid))) return false;
        const rawCat = String(item.product?.category || '').trim();
        if (applicableCatIds.length > 0) {
          const matchesCat =
            Boolean(rawCat && applicableCatIds.includes(rawCat)) ||
            (categories || []).some(
              (c) =>
                applicableCatIds.includes(c.id) &&
                Boolean(rawCat) &&
                (c.name.trim().toLowerCase() === rawCat.toLowerCase() ||
                  (c.slug && c.slug.trim().toLowerCase() === rawCat.toLowerCase()))
            );
          if (!matchesCat) return false;
        }
        if (excludeSale) {
          const reg = Number(item.selectedVariant?.regularPrice ?? item.product?.regularPrice) || 0;
          const sale = Number(item.selectedVariant?.price ?? item.product?.salePrice) || 0;
          if (reg > 0 && sale > 0 && reg > sale) return false;
        }
        return true;
      })
      : cart;

    couponEligibleCount = matchingCartItems.length;
    const eligibleSubtotal = hasItemConstraints
      ? matchingCartItems.reduce((sum, item) => {
        const itemPrice = Number(item.selectedVariant?.price || item.product?.salePrice || item.product?.regularPrice) || 0;
        return sum + itemPrice * (item.quantity || 1);
      }, 0)
      : cartSubtotal;
    couponEligibleSubtotal = eligibleSubtotal;

    if (!hasItemConstraints || (matchingCartItems.length > 0 && eligibleSubtotal > 0)) {
      if (appliedCoupon.discountType === 'percentage') {
        const pct = Math.min(100, Math.max(0, Number(appliedCoupon.discountValue) || 0));
        discountAmount = Math.round((eligibleSubtotal * pct) / 100);
        if (appliedCoupon.maxDiscount && appliedCoupon.maxDiscount > 0 && discountAmount > appliedCoupon.maxDiscount) {
          discountAmount = appliedCoupon.maxDiscount;
        }
      } else if (appliedCoupon.discountType === 'free_shipping') {
        discountAmount = 0; // The discount is 100% free delivery, so no deduction from product subtotal
      } else {
        discountAmount = Math.min(Math.max(0, Number(appliedCoupon.discountValue) || 0), eligibleSubtotal);
      }
    }
  }

  // Auto-clear applied coupon if cart changes invalidate its conditions (empty, minPurchase, or eligible items removed)
  useEffect(() => {
    if (!appliedCoupon) return;
    if (cart.length === 0) {
      setAppliedCoupon(null);
      return;
    }
    const spendToCheck = couponHasItemConstraints ? couponEligibleSubtotal : cartSubtotal;
    if (appliedCoupon.minPurchase && spendToCheck < appliedCoupon.minPurchase) {
      const code = appliedCoupon.code;
      const minAmt = appliedCoupon.minPurchase;
      setAppliedCoupon(null);
      showToast(`Coupon '${code}' removed: minimum spend ৳${minAmt.toLocaleString()} required.`, 'info');
      return;
    }
    if (couponEligibleCount === 0) {
      const code = appliedCoupon.code;
      setAppliedCoupon(null);
      showToast(`Coupon '${code}' removed: no eligible items remain in your cart.`, 'info');
    }
  }, [cart.length, cartSubtotal, couponEligibleSubtotal, couponHasItemConstraints, appliedCoupon, couponEligibleCount]);

  const hasAdvanceRequiredInCart = Boolean(
    cart.some(
      (c) =>
        c.product?.requireAdvanceDelivery ||
        settings?.enableAdvanceDeliveryGlobally ||
        settings?.paymentSettings?.cod?.requireAdvanceFee
    )
  );

  const isCartFreeDelivery =
    isCouponFreeShipping ||
    (!hasAdvanceRequiredInCart &&
      Boolean(
        (settings.freeShippingThreshold > 0 && cartSubtotal >= settings.freeShippingThreshold) ||
        (cart.length > 0 &&
          cart.some((c) => {
            const prod = c.product;
            if (!prod || prod.requireAdvanceDelivery) return false;
            if (prod.isFreeDelivery || prod.isFreeShipping) return true;
            if (Array.isArray(prod.tags)) {
              return prod.tags.some((t) => {
                const tag = String(t).toLowerCase().trim();
                return tag === 'free-delivery' || tag === 'freedelivery' || tag === 'free delivery';
              });
            }
            return false;
          }))
      ));

  const getShippingZoneForDistrict = (
    districtName?: string,
    locationHint?: 'Inside Dhaka' | 'Outside Dhaka'
  ): ShippingZone | null => {
    return resolveShippingZone(shippingZones, districtName, locationHint);
  };

  const cartWeightKg = cart.reduce(
    (sum, item) => sum + (Number(item.product?.weightKg) || 0) * (Number(item.quantity) || 1),
    0
  );

  const computeShippingZoneFee = (zone: ShippingZone, weightKg: number): number => {
    const base = Number(zone.rate) || 0;
    const extraRate = Math.max(0, Number(zone.extraKgRate) || 0);
    const extraFee = weightKg > 1 && extraRate > 0 ? Math.ceil(weightKg - 1) * extraRate : 0;
    return base + extraFee;
  };

  const currentShippingZone = getShippingZoneForDistrict(undefined, deliveryLocation);
  const deliveryFee =
    isCartFreeDelivery || isCouponFreeShipping
      ? 0
      : currentShippingZone
        ? (!hasAdvanceRequiredInCart &&
          currentShippingZone.freeShippingThreshold &&
          currentShippingZone.freeShippingThreshold > 0 &&
          cartSubtotal >= currentShippingZone.freeShippingThreshold)
          ? 0
          : computeShippingZoneFee(currentShippingZone, cartWeightKg)
        : deliveryLocation === 'Inside Dhaka'
          ? (settings.shippingFeeInsideDhaka ?? 80)
          : (settings.shippingFeeOutsideDhaka ?? 120);

  const cartTotal = Math.max(0, cartSubtotal - discountAmount) + (cart.length > 0 ? deliveryFee : 0);

  const applyCouponCode = async (code: string, phone?: string, email?: string) => {
    try {
      const cartItemsPayload = cart.map((i) => ({
        productId: i.product?.id,
        category: i.product?.category,
        regularPrice: Number(i.selectedVariant?.regularPrice ?? i.product?.regularPrice) || 0,
        salePrice: Number(i.selectedVariant?.price ?? i.product?.salePrice) || 0,
        price: Number(i.selectedVariant?.price || i.product?.salePrice || i.product?.regularPrice) || 0,
        selectedVariant: i.selectedVariant,
        quantity: i.quantity || 1,
      }));

      const res = await fetch(getApiUrl('/api/coupons/validate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal: cartSubtotal,
          customerPhone: (phone || user?.phone || '').trim() || undefined,
          customerEmail: (email || user?.email || '').trim() || undefined,
          customerId: user?.id || undefined,
          items: cartItemsPayload,
        }),
      });
      const data = await res.json();
      if (res.ok && data.coupon) {
        setAppliedCoupon(data.coupon);
        return { success: true, message: data.message };
      } else {
        showToast(data.error || 'Failed to apply coupon', 'error');
        return { success: false, message: data.error || 'Failed to apply coupon' };
      }
    } catch {
      showToast('Error validating coupon', 'error');
      return { success: false, message: 'Server connection error' };
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
  };

  // Wishlist
  const toggleWishlist = (productId: string) => {
    const exists = wishlist.includes(productId);
    const updatedWishlist = exists
      ? wishlist.filter((id) => id !== productId)
      : [...wishlist, productId];

    const mutationAt = Date.now();
    lastWishlistMutationRef.current = mutationAt;
    setWishlist(updatedWishlist);
    showToast(exists ? 'Removed from wishlist.' : 'Added to wishlist.', exists ? 'info' : 'success', 2000);

    if (user && user.id) {
      setUser((prev) => (prev ? { ...prev, wishlist: updatedWishlist } : null));
      try {
        localStorage.setItem(`uniqdrop_user_wishlist_${user.id}`, JSON.stringify(updatedWishlist));
      } catch (e) {
        console.warn('Could not save user wishlist to localStorage:', e);
      }

      // Update customers in React state
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === user.id ||
            (user.email && c.email && c.email.toLowerCase() === user.email.toLowerCase()) ||
            (user.phone && c.phone && c.phone === user.phone)
            ? { ...c, wishlist: updatedWishlist }
            : c
        )
      );

      // Persist to backend database & Supabase immediately
      const targetCustId =
        customers.find(
          (c) =>
            c.id === user.id ||
            (user.email && c.email && c.email.toLowerCase() === user.email.toLowerCase()) ||
            (user.phone && c.phone && c.phone === user.phone)
        )?.id || user.id;

      fetch(getApiUrl(`/api/customers/${encodeURIComponent(targetCustId)}/wishlist`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wishlist: updatedWishlist,
          email: user.email,
          phone: user.phone,
          name: user.name,
        }),
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = await res.json().catch(() => null);
          lastWishlistMutationRef.current = Date.now();
          if (data && Array.isArray(data.wishlist) && lastWishlistMutationRef.current <= Date.now()) {
            // Only apply if no newer mutation occurred after this PUT started
            if (mutationAt >= lastWishlistMutationRef.current - 50) {
              setWishlist(data.wishlist);
              try {
                localStorage.setItem(`uniqdrop_user_wishlist_${user.id}`, JSON.stringify(data.wishlist));
              } catch { }
            }
          }
        })
        .catch((e) => console.warn('Could not sync wishlist to backend:', e));
    }
  };

  const isInWishlist = (productId: string) => wishlist.includes(productId);

  const resetFilters = () => {
    setFilterState(defaultFilterState);
  };

  // Auth User
  const registerUser = async (
    name: string,
    email: string,
    phone: string,
    password: string
  ): Promise<{ success: boolean; message: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();

    // 1. Email format check
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(cleanEmail)) {
      return {
        success: false,
        message: 'Please enter a valid email address (e.g. name@example.com)',
      };
    }

    // 2. Check if email already registered locally
    const existingEmailUser =
      registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail) ||
      customers.find((c) => c.email && c.email.toLowerCase() === cleanEmail);

    if (existingEmailUser) {
      return {
        success: false,
        message: 'An account with this email address already exists. Please Sign In.',
      };
    }

    // 3. Phone format check if provided
    if (cleanPhone) {
      const cleanDigits = cleanPhone.replace(/\D/g, '');
      if (cleanDigits.length !== 11 || !/^01[3-9]\d{8}$/.test(cleanDigits)) {
        return {
          success: false,
          message: 'Invalid phone number! Mobile number must be 11 digits starting with 01 (e.g. 01771031596)',
        };
      }
    }

    // 4. Password length check
    if (password.length < 8) {
      return {
        success: false,
        message: 'Password must be at least 8 characters long.',
      };
    }

    const candidateId = `usr-${Date.now()}`;
    const newCustPayload: Customer = {
      id: candidateId,
      name: cleanName || 'Customer',
      email: cleanEmail,
      phone: cleanPhone,
      totalOrders: 0,
      totalSpent: 0,
      status: 'Active',
      joinedDate: new Date().toISOString().split('T')[0],
      addresses: [],
      wishlist: [...wishlist],
    };

    try {
      const res = await fetch(getApiUrl('/api/customers'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newCustPayload, password }),
      });
      const resData = await res.json().catch(() => ({}));

      if (!res.ok) {
        return {
          success: false,
          message: resData.error || 'Failed to create account. Please try again.',
        };
      }

      if (resData.token) {
        setCustomerToken(resData.token);
      }

      const createdCust: Customer = {
        ...newCustPayload,
        ...resData,
      };
      delete (createdCust as any).token;
      delete (createdCust as any).password;

      const newUser: RegisteredUser = {
        id: createdCust.id,
        name: createdCust.name,
        email: createdCust.email,
        phone: createdCust.phone,
        addresses: createdCust.addresses || [],
      };

      setRegisteredUsers((prev) => [...prev.filter((u) => u.email.toLowerCase() !== cleanEmail), newUser]);
      setCustomers((prev) => [createdCust, ...prev.filter((c) => c.id !== createdCust.id)]);

      const userProfile: UserProfile = {
        id: createdCust.id,
        name: createdCust.name,
        email: createdCust.email,
        phone: createdCust.phone,
        addresses: createdCust.addresses || [],
        wishlist: Array.isArray(createdCust.wishlist) ? createdCust.wishlist : [...wishlist],
      };

      lastWishlistMutationRef.current = Date.now();
      prevWishlistUserIdRef.current = userProfile.id;
      setUser(userProfile);
      sessionStorage.setItem('uniqdrop_user', JSON.stringify(userProfile));
      localStorage.setItem('uniqdrop_user', JSON.stringify(userProfile));
      try {
        localStorage.setItem(`uniqdrop_user_wishlist_${userProfile.id}`, JSON.stringify(userProfile.wishlist || []));
      } catch { }

      // Fetch any linked historical orders now that we hold a valid customer session token
      fetchWithTimeout(
        `/api/orders?customerId=${encodeURIComponent(createdCust.id)}&email=${encodeURIComponent(createdCust.email || '')}&phone=${encodeURIComponent(createdCust.phone || '')}`
      ).then((linkedOrders) => {
        if (Array.isArray(linkedOrders) && linkedOrders.length > 0) {
          applyOrdersData(linkedOrders);
        }
      });

      showToast(`Account created successfully! Welcome, ${createdCust.name}.`, 'success');
      return { success: true, message: 'Account created successfully!' };
    } catch {
      return {
        success: false,
        message: 'Server connection error. Please check your internet connection and try again.',
      };
    }
  };

  const sendVerificationCode = async (
    email: string,
    name: string,
    phone: string
  ): Promise<{ success: boolean; message: string; debugCode?: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/auth/send-verification'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name, phone }),
      });
      const data = await res.json();
      if (res.ok) {
        return {
          success: true,
          message: data.emailSent
            ? 'A 6-digit verification code has been sent to your email.'
            : 'Verification code generated.',
          debugCode: data.debugCode,
        };
      } else {
        return { success: false, message: data.error || 'Failed to send code.' };
      }
    } catch (e) {
      return { success: false, message: 'Server connection error. Please try again.' };
    }
  };

  const verifyVerificationCode = async (
    email: string,
    code: string
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/auth/verify-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json();
      if (res.ok) {
        return { success: true, message: 'Code verified successfully.' };
      } else {
        return { success: false, message: data.error || 'Incorrect verification code.' };
      }
    } catch (e) {
      return { success: false, message: 'Server connection error. Please try again.' };
    }
  };

  const requestPasswordReset = async (
    identifier: string,
    channel: 'email' | 'sms' = 'email'
  ): Promise<{ success: boolean; message: string; targetMasked?: string }> => {
    try {
      const cleanId = identifier.trim().toLowerCase();
      const isEmail = cleanId.includes('@');
      const payload = isEmail
        ? { email: cleanId, channel }
        : { phone: cleanId.replace(/\D/g, ''), channel };

      const res = await fetch(getApiUrl('/api/auth/forgot-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        return {
          success: true,
          message: data.message || 'Password reset link sent successfully.',
          targetMasked: data.targetMasked,
        };
      } else {
        return { success: false, message: data.error || 'Failed to send password reset link.' };
      }
    } catch {
      return { success: false, message: 'Server connection error. Please try again.' };
    }
  };

  const verifyResetToken = useCallback(async (
    token: string
  ): Promise<{ valid: boolean; email?: string; maskedEmail?: string; name?: string; error?: string }> => {
    try {
      const res = await fetch(getApiUrl(`/api/auth/verify-reset-token?token=${encodeURIComponent(token)}`));
      const data = await res.json();
      if (res.ok && data.valid) {
        return {
          valid: true,
          email: data.email,
          maskedEmail: data.maskedEmail,
          name: data.name,
        };
      } else {
        return { valid: false, error: data.error || 'Invalid or expired reset token.' };
      }
    } catch {
      return { valid: false, error: 'Server connection error. Please check your network.' };
    }
  }, []);

  const resetPasswordWithToken = async (
    token: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/auth/reset-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        return { success: true, message: data.message || 'Password reset successfully!' };
      } else {
        return { success: false, message: data.error || 'Failed to reset password.' };
      }
    } catch {
      return { success: false, message: 'Server connection error. Please try again.' };
    }
  };

  const authenticateUser = async (
    identifier: string,
    password: string
  ): Promise<{ success: boolean; message: string }> => {
    const cleanId = identifier.trim().toLowerCase();
    if (!cleanId) {
      return { success: false, message: 'Please enter your email or phone number' };
    }

    const isEmail = cleanId.includes('@');
    if (isEmail) {
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(cleanId)) {
        return {
          success: false,
          message: 'Please enter a valid email address (e.g. name@example.com)',
        };
      }
    }

    try {
      const loginRes = await fetch(getApiUrl('/api/auth/customer-login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId, password }),
      });
      const loginData = await loginRes.json().catch(() => ({}));

      if (!loginRes.ok || !loginData.success) {
        return {
          success: false,
          message: loginData.error || 'Incorrect email/phone or password. Please check and try again.',
        };
      }

      const targetCust: Customer = loginData.customer;
      if (loginData.token) {
        setCustomerToken(loginData.token);
      }
      const serverOrders: Order[] = Array.isArray(loginData.orders) ? loginData.orders : [];

      const dbWishlist: string[] = Array.isArray(targetCust?.wishlist) ? targetCust.wishlist : [];
      const userId = targetCust?.id || `usr-${Date.now()}`;
      const userWishlistKey = `uniqdrop_user_wishlist_${userId}`;
      const guestWishlist = !userRef.current && Array.isArray(wishlist) ? wishlist : [];
      const restoredWishlist = Array.from(new Set([...dbWishlist, ...guestWishlist]));

      const userProfile: UserProfile = {
        id: userId,
        name: targetCust?.name || 'Customer',
        email: targetCust?.email || (isEmail ? cleanId : ''),
        phone: targetCust?.phone || (!isEmail ? identifier.replace(/\D/g, '') : ''),
        addresses: targetCust?.addresses || [],
        address: targetCust?.address,
        division: targetCust?.division,
        district: targetCust?.district,
        thana: targetCust?.thana,
        wishlist: restoredWishlist,
      };

      lastWishlistMutationRef.current = Date.now();
      prevWishlistUserIdRef.current = userProfile.id;
      setWishlist(restoredWishlist);
      try {
        localStorage.setItem(userWishlistKey, JSON.stringify(restoredWishlist));
      } catch { }

      setUser(userProfile);
      sessionStorage.setItem('uniqdrop_user', JSON.stringify(userProfile));
      localStorage.setItem('uniqdrop_user', JSON.stringify(userProfile));

      if (serverOrders.length > 0) {
        setOrders((prevOrders) => {
          const map = new Map<string, Order>();
          serverOrders.filter((o) => !o.isDeleted).forEach((o) => map.set(o.id, o));
          prevOrders.forEach((o) => {
            if (!o.isDeleted && !map.has(o.id)) map.set(o.id, o);
          });
          return sortOrdersDesc(Array.from(map.values()));
        });
      }

      if (targetCust && guestWishlist.length > 0 && JSON.stringify(targetCust.wishlist || []) !== JSON.stringify(restoredWishlist)) {
        fetch(getApiUrl(`/api/customers/${encodeURIComponent(targetCust.id)}/wishlist`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            wishlist: restoredWishlist,
            email: userProfile.email,
            phone: userProfile.phone,
            name: userProfile.name,
          }),
        }).catch(() => { });
      }

      showToast(`Welcome back, ${userProfile.name}!`, 'success');
      return { success: true, message: `Welcome back, ${userProfile.name}!` };
    } catch {
      return {
        success: false,
        message: 'Server connection error. Please check your internet connection and try again.',
      };
    }
  };

  // --- CUSTOMER MANAGEMENT API & STATE (Admin Panel) ---
  const addCustomer = async (data: Partial<Customer>): Promise<Customer | null> => {
    const cleanEmail = data.email?.trim().toLowerCase();
    const cleanPhone = data.phone?.trim();

    // Check duplicate email against active admin customer list
    if (cleanEmail) {
      const existingEmail = customers.find((c) => c.email && c.email.toLowerCase() === cleanEmail);
      if (existingEmail) {
        showToast('A customer account with this email address already exists', 'error');
        return null;
      }
    }

    // Check duplicate phone against active admin customer list
    if (cleanPhone) {
      const normPhone = cleanPhone.replace(/\D/g, '');
      if (normPhone) {
        const existingPhone = customers.find((c) => {
          if (!c.phone) return false;
          const cNorm = c.phone.replace(/\D/g, '');
          return (
            cNorm === normPhone ||
            (cNorm.length >= 10 && normPhone.length >= 10 && cNorm.slice(-10) === normPhone.slice(-10))
          );
        });

        if (existingPhone) {
          showToast('A customer account with this phone number already exists', 'error');
          return null;
        }
      }
    }

    try {
      const res = await fetch(getApiUrl('/api/customers'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
          'x-admin-context': '1',
        },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const created: Customer = await res.json();
        setCustomers((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
        showToast(`Customer account "${created.name}" created`, 'success');
        return created;
      } else {
        const errJson = await res.json().catch(() => ({}));
        showToast(errJson.error || 'Failed to create customer', 'error');
        return null;
      }
    } catch (e) {
      console.error(e);
    }
    showToast('Failed to create customer', 'error');
    return null;
  };

  const updateCustomer = async (id: string, updatedData: Partial<Customer>, silent = false): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/customers/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
          'x-admin-context': '1',
        },
        body: JSON.stringify(updatedData),
      });
      if (res.ok) {
        const updated: Customer = await res.json();
        setCustomers((prev) => prev.map((c) => (c.id === id ? updated : c)));

        if (!silent) {
          showToast('Customer information updated successfully', 'success');
        }
        return true;
      } else {
        const errJson = await res.json().catch(() => ({}));
        if (!silent) {
          showToast(errJson.error || 'Failed to update customer', 'error');
        }
        return false;
      }
    } catch (e) {
      console.error(e);
    }
    if (!silent) {
      showToast('Failed to update customer', 'error');
    }
    return false;
  };

  const deleteCustomer = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/customers/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: {
          ...getAdminAuthHeaders(),
          'x-admin-context': '1',
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCustomers((prev) => prev.filter((c) => c.id !== id));
        setRegisteredUsers((prev) => prev.filter((u) => u.id !== id));
        showToast('Customer account deleted', 'info');
        return true;
      }
      showToast(data?.error || 'Failed to delete customer account', 'error');
      return false;
    } catch (e) {
      console.error(e);
    }
    showToast('Failed to delete customer account', 'error');
    return false;
  };

  const toggleCustomerStatus = async (
    id: string,
    status: 'Active' | 'Suspended' | 'Blocked'
  ): Promise<boolean> => {
    return updateCustomer(id, { status });
  };

  const resetCustomerPassword = async (id: string, newPassword: string): Promise<boolean> => {
    return updateCustomer(id, { password: newPassword });
  };

  const loginUser = (email: string, name?: string, phone = '') => {
    let displayName = (name || '').trim();
    if ((!displayName || displayName.toLowerCase() === 'customer') && email) {
      const parts = email.split('@')[0].split('.')[0].replace(/[^a-zA-Z0-9]/g, '');
      if (parts) {
        displayName = parts.charAt(0).toUpperCase() + parts.slice(1);
      } else {
        displayName = 'Customer';
      }
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const existingCust = customers.find(
      (c) =>
        (cleanEmail && c.email && c.email.toLowerCase() === cleanEmail) ||
        (cleanPhone && c.phone && c.phone === cleanPhone)
    );
    const existingReg = registeredUsers.find(
      (u) =>
        (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail) ||
        (cleanPhone && u.phone && u.phone === cleanPhone)
    );
    const userId = existingReg?.id || existingCust?.id || `usr-${Date.now()}`;
    const dbWishlist: string[] = Array.isArray(existingCust?.wishlist)
      ? existingCust.wishlist
      : (Array.isArray(existingReg?.wishlist) ? existingReg.wishlist : []);
    const userWishlistKey = `uniqdrop_user_wishlist_${userId}`;
    const savedLocalWishlistStr = localStorage.getItem(userWishlistKey);
    const savedLocalWishlist: string[] = savedLocalWishlistStr ? JSON.parse(savedLocalWishlistStr) : [];
    const restoredWishlist = Array.from(new Set([...dbWishlist, ...savedLocalWishlist, ...wishlist]));

    const newUser: UserProfile = {
      id: userId,
      name: displayName || existingReg?.name || existingCust?.name || 'Customer',
      email: cleanEmail,
      phone: cleanPhone || existingReg?.phone || existingCust?.phone || '',
      addresses: existingReg?.addresses || existingCust?.addresses || [],
      wishlist: restoredWishlist,
    };

    prevWishlistUserIdRef.current = newUser.id;
    setWishlist(restoredWishlist);
    try {
      localStorage.setItem(userWishlistKey, JSON.stringify(restoredWishlist));
    } catch { }

    setUser(newUser);
    sessionStorage.setItem('uniqdrop_user', JSON.stringify(newUser));
    localStorage.setItem('uniqdrop_user', JSON.stringify(newUser));

    // Link customer's existing orders in memory so they are immediately visible
    setOrders((prevOrders) =>
      prevOrders.map((ord) => {
        if (ord.customerId === userId) return ord;
        const ordPhone = (ord.customerPhone || ord.shippingAddress?.phone || '').replace(/\D/g, '');
        const ordEmail = (ord.customerEmail || '').trim().toLowerCase();
        const userPhoneDigits = (cleanPhone || newUser.phone || '').replace(/\D/g, '');
        const isMatch =
          (cleanEmail && ordEmail && ordEmail === cleanEmail) ||
          (userPhoneDigits.length >= 10 && ordPhone.length >= 10 && (ordPhone === userPhoneDigits || ordPhone.slice(-10) === userPhoneDigits.slice(-10)));
        if (isMatch) {
          return { ...ord, customerId: userId };
        }
        return ord;
      })
    );

    if (existingCust && JSON.stringify(existingCust.wishlist || []) !== JSON.stringify(restoredWishlist)) {
      fetch(getApiUrl(`/api/customers/${existingCust.id}/wishlist`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wishlist: restoredWishlist }),
      }).catch((e) => console.warn(e));
    }

    showToast(`Welcome back, ${displayName}!`, 'success');
  };

  const updateUserProfile = async (
    updatedData: Partial<UserProfile>,
    newPassword?: string,
    currentPassword?: string
  ): Promise<boolean> => {
    if (!user) return false;

    // Capture previous identifiers before merging to preserve order links
    const previousUserId = user.id;
    const previousPhone = (user.phone || '').trim();
    const cleanPrevPhone = previousPhone.replace(/\D/g, '');
    const previousEmail = (user.email || '').trim().toLowerCase();
    const prevAddressPhones = (user.addresses || [])
      .map((a) => (a.phone || '').replace(/\D/g, ''))
      .filter((p) => p.length >= 10);

    const mergedUser: UserProfile = {
      ...user,
      ...updatedData,
      wishlist: updatedData.wishlist !== undefined ? updatedData.wishlist : (user.wishlist || wishlist),
    };

    // Sync to customers list and backend API first if changing password so currentPassword is verified
    const targetCust = customers.find(
      (c) =>
        c.id === user.id ||
        (user.email && c.email && c.email.toLowerCase() === user.email.toLowerCase()) ||
        (cleanPrevPhone.length >= 10 && (c.phone || '').replace(/\D/g, '').slice(-10) === cleanPrevPhone.slice(-10))
    );

    const customerApiId = targetCust?.id || user.id || user.email || user.phone;
    if (customerApiId) {
      try {
        const payload: any = {
          name: mergedUser.name,
          email: mergedUser.email,
          phone: mergedUser.phone,
          addresses: mergedUser.addresses || [],
          address: mergedUser.address,
          division: mergedUser.division,
          district: mergedUser.district,
          thana: mergedUser.thana,
          wishlist: mergedUser.wishlist !== undefined ? mergedUser.wishlist : wishlist,
          ...(newPassword ? { password: newPassword } : {}),
          ...(currentPassword ? { currentPassword } : {}),
        };
        const res = await fetch(getApiUrl(`/api/customers/${encodeURIComponent(customerApiId)}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const savedCustomer: Customer & { token?: string } = await res.json();
          if (savedCustomer.token) {
            setCustomerToken(savedCustomer.token);
            delete savedCustomer.token;
          }
          mergedUser.name = savedCustomer.name || mergedUser.name;
          mergedUser.email = savedCustomer.email !== undefined ? savedCustomer.email : mergedUser.email;
          mergedUser.phone = savedCustomer.phone !== undefined ? savedCustomer.phone : mergedUser.phone;
          mergedUser.addresses = Array.isArray(savedCustomer.addresses) ? savedCustomer.addresses : mergedUser.addresses;
          setCustomers((prev) => {
            const exists = prev.some((c) => c.id === savedCustomer.id);
            if (exists) {
              return prev.map((c) => (c.id === savedCustomer.id ? savedCustomer : c));
            }
            return [savedCustomer, ...prev];
          });
        } else {
          const errData = await res.json().catch(() => ({}));
          if (errData?.forceCustomerLogout) {
            window.dispatchEvent(
              new CustomEvent('uniqdrop-customer-force-logout', {
                detail: { code: errData.code, message: errData.error },
              })
            );
          } else {
            showToast(errData.error || 'Failed to update profile. Please check your details.', 'error');
          }
          return false;
        }
      } catch (err) {
        console.warn('Could not sync customer to backend:', err);
        showToast('Network error saving profile changes. Please try again.', 'error');
        return false;
      }
    }

    // 1. Update active user state and storage
    setUser(mergedUser);
    try {
      sessionStorage.setItem('uniqdrop_user', JSON.stringify(mergedUser));
      localStorage.setItem('uniqdrop_user', JSON.stringify(mergedUser));
    } catch (e) {
      console.warn('Error saving user storage:', e);
    }

    // 2. Cascade order associations so changing phone/email never removes past orders!
    setOrders((prevOrders) =>
      prevOrders.map((ord) => {
        let isMatch = false;
        if (ord.customerId && (ord.customerId === previousUserId || ord.customerId === mergedUser.id)) {
          isMatch = true;
        } else {
          const ordEmail = (ord.customerEmail || '').trim().toLowerCase();
          const ordPhone = (ord.customerPhone || ord.shippingAddress?.phone || '').replace(/\D/g, '');

          if (previousEmail && ordEmail && ordEmail === previousEmail) {
            isMatch = true;
          }
          if (cleanPrevPhone.length >= 10 && ordPhone.length >= 10 && (cleanPrevPhone === ordPhone || cleanPrevPhone.slice(-10) === ordPhone.slice(-10))) {
            isMatch = true;
          }
          if (!isMatch && ordPhone.length >= 10) {
            for (const ap of prevAddressPhones) {
              if (ap === ordPhone || ap.slice(-10) === ordPhone.slice(-10)) {
                isMatch = true;
                break;
              }
            }
          }
        }

        if (isMatch) {
          return {
            ...ord,
            customerId: mergedUser.id,
          };
        }
        return ord;
      })
    );

    // 3. Sync to registeredUsers in state and localStorage (without storing plaintext password)
    setRegisteredUsers((prev) => {
      const updated = prev.map((u) => {
        const uPhoneClean = (u.phone || '').replace(/\D/g, '');
        const isMatch =
          u.id === user.id ||
          (user.email && u.email && u.email.toLowerCase() === user.email.toLowerCase()) ||
          (cleanPrevPhone.length >= 10 && uPhoneClean.length >= 10 && (cleanPrevPhone === uPhoneClean || cleanPrevPhone.slice(-10) === uPhoneClean.slice(-10)));

        if (isMatch) {
          const { password: _omitted, ...safeReg } = u;
          return {
            ...safeReg,
            name: mergedUser.name,
            email: mergedUser.email,
            phone: mergedUser.phone,
            addresses: mergedUser.addresses || u.addresses,
          };
        }
        return u;
      });
      try {
        localStorage.setItem('uniqdrop_registered_users', JSON.stringify(updated));
      } catch (err) {
        console.warn('Error saving registered users:', err);
      }
      return updated;
    });

    return true;
  };

  const logoutUser = () => {
    setCustomerToken(null);
    const currentUserId = user?.id || userRef.current?.id;
    if (currentUserId) {
      try {
        localStorage.removeItem(`uniqdrop_user_wishlist_${currentUserId}`);
      } catch { }
    }
    prevWishlistUserIdRef.current = null;
    userRef.current = null;
    setUser(null);
    if (!isAdminLoggedInRef.current) setOrders([]);
    try {
      sessionStorage.removeItem('uniqdrop_user');
      localStorage.removeItem('uniqdrop_user');
      localStorage.removeItem('uniqdrop_orders');
      sessionStorage.removeItem('uniqdrop_last_order_id');
      localStorage.removeItem('uniqdrop_last_order_id');
      localStorage.removeItem('uniqdrop_last_placed_order');
      sessionStorage.removeItem('uniqdrop_customer_subtab');
      sessionStorage.removeItem('uniqdrop_wishlist');
    } catch { }
    setWishlist([]);
    handleSetActiveTab('home');

    // Broadcast customer logout across all open browser tabs and sync triggers
    try {
      triggerGlobalSync('CUSTOMER_LOGGED_OUT', { type: 'CUSTOMER_LOGGED_OUT' });
    } catch { }

    showToast('Logged out successfully', 'info');
  };

  // Admin Login - Strict Server-side Verification
  const loginAdmin = async (username: string, pass: string): Promise<boolean> => {
    try {
      const response = await fetch(getApiUrl('/api/auth/admin-login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password: pass.trim() }),
      });
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        setIsAdminLoggedIn(true);
        sessionStorage.setItem('uniqdrop_admin', 'true');
        sessionStorage.setItem('uniqdrop_admin_last_active', Date.now().toString());
        localStorage.removeItem('uniqdrop_admin');
        localStorage.removeItem('uniqdrop_admin_token');
        localStorage.removeItem('uniqdrop_admin_subtab');
        localStorage.removeItem('uniqdrop_notifications_active_tab');
        sessionStorage.removeItem('uniqdrop_admin_subtab');
        localStorage.setItem('uniqdrop_admin_subtab', 'dashboard');
        sessionStorage.setItem('uniqdrop_admin_subtab', 'dashboard');
        if (data.token) {
          sessionStorage.setItem('uniqdrop_admin_token', data.token);
        }
        if (data.admin) {
          setAdminUser(data.admin);
          localStorage.removeItem('uniqdrop_admin_user');
          sessionStorage.setItem('uniqdrop_admin_user', JSON.stringify(data.admin));
        }

        setTimeout(() => {
          refreshData();
        }, 50);
        showToast(`Welcome back, ${data.admin?.name || 'Admin'}!`, 'success');
        handleSetActiveTab('admin');
        return true;
      } else {
        const data = await response.json().catch(() => ({}));
        showToast(data.error || 'Invalid admin username or password', 'error');
        return false;
      }
    } catch (e) {
      showToast('Authentication server connection error. Please try again.', 'error');
      return false;
    }
  };

  const logoutAdmin = () => {
    const token = typeof window !== 'undefined' ? sessionStorage.getItem('uniqdrop_admin_token') : null;
    if (token) {
      fetch(getApiUrl('/api/auth/admin-logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'x-admin-token': token },
      }).catch(() => { });
    }
    setIsAdminLoggedIn(false);
    setAdminUser(null);
    sessionStorage.removeItem('uniqdrop_admin');
    sessionStorage.removeItem('uniqdrop_admin_token');
    sessionStorage.removeItem('uniqdrop_admin_last_active');
    sessionStorage.removeItem('uniqdrop_admin_user');
    sessionStorage.removeItem('uniqdrop_admin_subtab');
    sessionStorage.removeItem('uniqdrop_settings_active_tab');
    sessionStorage.removeItem('uniqdrop_guard_active_subtab');
    sessionStorage.removeItem('uniqdrop_guard_blocklist_cat');
    sessionStorage.removeItem('uniqdrop_marketing_active_tab');
    sessionStorage.removeItem('uniqdrop_tracking_active_tab');
    sessionStorage.removeItem('uniqdrop_system_active_tab');
    sessionStorage.removeItem('uniqdrop_notifications_active_tab');
    sessionStorage.removeItem('uniqdrop_admin_staff_list');
    sessionStorage.removeItem('uniqdrop_admin_roles_list');
    sessionStorage.removeItem('uniqdrop_admin_audit_logs');
    localStorage.removeItem('uniqdrop_admin');
    localStorage.removeItem('uniqdrop_admin_token');
    localStorage.removeItem('uniqdrop_admin_user');
    localStorage.removeItem('uniqdrop_admin_subtab');
    localStorage.removeItem('uniqdrop_settings_active_tab');
    localStorage.removeItem('uniqdrop_guard_active_subtab');
    localStorage.removeItem('uniqdrop_guard_blocklist_cat');
    localStorage.removeItem('uniqdrop_marketing_active_tab');
    localStorage.removeItem('uniqdrop_tracking_active_tab');
    localStorage.removeItem('uniqdrop_system_active_tab');
    localStorage.removeItem('uniqdrop_admin_staff_list');
    localStorage.removeItem('uniqdrop_admin_roles_list');
    localStorage.removeItem('uniqdrop_admin_audit_logs');
    localStorage.removeItem('uniqdrop_admin_orders');
    localStorage.removeItem('uniqdrop_orders');
    localStorage.removeItem('uniqdrop_expenses');
    localStorage.removeItem('uniqdrop_top10_cache');
    sessionStorage.removeItem('uniqdrop_top10_cache');
    localStorage.removeItem('uniqdrop_selected_product_report');
    localStorage.removeItem('uniqdrop_courier_consignments');
    localStorage.removeItem('uniqdrop_payment_transactions');
    localStorage.removeItem('uniqdrop_blocked_ips');
    localStorage.removeItem('uniqdrop_blocked_devices');
    localStorage.removeItem('uniqdrop_blocked_phones');
    localStorage.removeItem('uniqdrop_fraud_logs');
    localStorage.removeItem('uniqdrop_admin_shipping_zones');
    localStorage.removeItem('uniqdrop_admin_notifications_cache');
    localStorage.removeItem('uniqdrop_notifications_active_tab');
    localStorage.removeItem('uniqdrop_coupons');
    setCoupons([]);
    setOrders([]);
    setExpenses([]);
    setIsAdminDataLoaded(false);
    localStorage.removeItem('uniqdrop_email_logs_cache');
    localStorage.removeItem('uniqdrop_sms_logs_cache');
    localStorage.removeItem('uniqdrop_contact_messages');
    localStorage.removeItem('uniqdrop_customers');
    localStorage.removeItem('uniqdrop_abandoned_checkouts');
    localStorage.removeItem('uniqdrop_customer_reviews');
    localStorage.removeItem('uniqdrop_banners');
    localStorage.removeItem('uniqdrop_categories');
    setReviews((prev) =>
      prev
        .filter((r) => !r.isDeleted && r.status === 'Approved')
        .map(({ userPhone: _p, userEmail: _e, ...safe }) => safe)
    );
    setCustomerReviews((prev) => prev.filter((r) => !r.isDeleted && r.isActive !== false));
    setBanners((prev) => prev.filter((b) => !b.isDeleted && b.isActive !== false));
    setCategories((prev) => prev.filter((c) => !c.isDeleted && c.isFeatured !== false));
    setContactMessages([]);
    setCustomers([]);
    setBlockedCustomers([]);
    setAbandonedCheckouts([]);
    setEmailLogs([]);
    setSmsLogs([]);
    setCourierConsignments([]);
    setPaymentTransactions([]);
    setBlockedIps([]);
    setBlockedDevices([]);
    setBlockedPhones([]);
    setFraudLogs([]);
    handleSetActiveTab('home');
    showToast('Logged out of Admin Panel', 'info');
  };

  // Place Order API call
  const placeOrder = async (
    shippingAddress: ShippingAddress,
    paymentMethod: PaymentMethod,
    advancePayment?: AdvancePaymentInfo,
    walletInfo?: { mobileWalletNumber?: string; mobileTrxId?: string }
  ): Promise<Order | null> => {
    const cleanPhoneDigits = (shippingAddress.phone || '').trim().replace(/\D/g, '');
    if (cleanPhoneDigits.length !== 11 || !/^01[3-9]\d{8}$/.test(cleanPhoneDigits)) {
      showToast('Invalid phone number! Mobile number must be 11 digits starting with 01 (e.g. 01771031596)', 'error');
      return null;
    }

    try {
      const orderNoteStr = (shippingAddress.orderNotes || '').trim();

      const matchedZone = getShippingZoneForDistrict(shippingAddress.district, deliveryLocation);
      const effectiveLocation = matchedZone?.name || deliveryLocation;
      const isCouponFreeShipping = Boolean(
        appliedCoupon && appliedCoupon.discountType === 'free_shipping'
      );
      const effectiveDeliveryFee =
        isCartFreeDelivery || isCouponFreeShipping
          ? 0
          : matchedZone
            ? (!hasAdvanceRequiredInCart &&
              matchedZone.freeShippingThreshold &&
              matchedZone.freeShippingThreshold > 0 &&
              cartSubtotal >= matchedZone.freeShippingThreshold)
              ? 0
              : computeShippingZoneFee(matchedZone, cartWeightKg)
            : deliveryFee;
      const effectiveTotal = Math.max(0, cartSubtotal - discountAmount) + effectiveDeliveryFee;

      const clientDeviceFp = getOrCreateDeviceFingerprint();

      const orderPayload = {
        customerId: user?.id,
        customerName: shippingAddress.fullName,
        customerEmail: shippingAddress.email,
        customerPhone: shippingAddress.phone,
        shippingAddress,
        deliveryLocation: effectiveLocation,
        deliveryFee: effectiveDeliveryFee,
        items: cart.map((c) => ({
          productId: c.product?.id || '',
          productName: c.product?.name || 'Product',
          image: c.selectedVariant?.image || (c.product?.images && c.product.images[0]) || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e',
          price: Number(c.selectedVariant?.price || c.product?.salePrice) || 0,
          quantity: c.quantity || 1,
          selectedVariation: c.selectedVariant?.name || c.selectedSpec,
          selectedVariant: c.selectedVariant,
          selectedColor: c.selectedColor,
          selectedSize: c.selectedSize,
        })),
        subtotal: cartSubtotal,
        discountAmount,
        couponCode: appliedCoupon?.code,
        totalAmount: effectiveTotal,
        paymentMethod,
        customerNotes: orderNoteStr,
        internalNotes: orderNoteStr,
        advancePayment: advancePayment && advancePayment.required ? advancePayment : undefined,
        mobileWalletNumber: walletInfo?.mobileWalletNumber || undefined,
        mobileTrxId: walletInfo?.mobileTrxId || undefined,
        deviceFingerprint: clientDeviceFp,
        trackingContext: {
          ...getMetaBrowserCookies(),
          eventSourceUrl: typeof window !== 'undefined' ? window.location.href : undefined,
        },
      };

      const res = await fetch(getApiUrl('/api/orders'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-device-fingerprint': clientDeviceFp,
        },
        body: JSON.stringify(orderPayload),
      });

      if (res.ok) {
        const createdOrder: Order = await res.json();
        if (!createdOrder.customerId && user?.id) {
          createdOrder.customerId = user.id;
        }
        setOrders((prev) => sortOrdersDesc([createdOrder, ...prev.filter((o) => o.id !== createdOrder.id)]));

        try {
          sessionStorage.setItem('uniqdrop_last_order_id', createdOrder.id);
          localStorage.setItem('uniqdrop_last_order_id', createdOrder.id);
          localStorage.setItem('uniqdrop_last_placed_order', JSON.stringify(createdOrder));
        } catch { }

        recentOrderMutationsRef.current.set(createdOrder.id, {
          ...createdOrder,
          timestamp: Date.now(),
        });
        recentOrderMutationsRef.current.set((createdOrder.id || '').toLowerCase(), {
          ...createdOrder,
          timestamp: Date.now(),
        });

        // Note: Saving delivery address to customer profile is handled explicitly by CheckoutPage
        // only when the customer keeps "Save this delivery address to my account profile" checked.

        // Deduct stock for products and their specific variants in real-time
        setProducts((prev) => {
          const updated = prev.map((p) => {
            if (p.trackStock === false) return p;
            const orderedItems = cart.filter((c) => c.product?.id === p.id);
            if (orderedItems.length === 0) return p;

            let newStock = Number(p.stockQuantity) || 0;
            let newVariants = p.variants ? p.variants.map((v) => ({ ...v })) : undefined;
            const hasVariantStocks = Boolean(
              newVariants &&
              newVariants.some((v) => v.stockQuantity !== undefined && v.stockQuantity !== null && !isNaN(Number(v.stockQuantity)))
            );
            let matchedVariantLevel = false;

            orderedItems.forEach((item) => {
              if (!hasVariantStocks) {
                newStock = Math.max(0, newStock - item.quantity);
              }

              if (newVariants && newVariants.length > 0) {
                newVariants.forEach((v) => {
                  const isMatch =
                    (item.selectedVariant?.id && v.id === item.selectedVariant.id) ||
                    (item.selectedVariant?.name && v.name.trim().toLowerCase() === item.selectedVariant.name.trim().toLowerCase()) ||
                    (item.selectedSpec && v.name.trim().toLowerCase() === item.selectedSpec.trim().toLowerCase()) ||
                    (item.selectedColor && item.selectedSize && v.color === item.selectedColor && v.size === item.selectedSize) ||
                    (item.selectedColor && !item.selectedSize && v.color === item.selectedColor) ||
                    (item.selectedSize && !item.selectedColor && v.size === item.selectedSize);

                  if (isMatch) {
                    matchedVariantLevel = true;
                    const currentVarStock =
                      v.stockQuantity !== undefined && v.stockQuantity !== null && !isNaN(Number(v.stockQuantity))
                        ? Number(v.stockQuantity)
                        : (Number(p.stockQuantity) || 0);
                    v.stockQuantity = Math.max(0, currentVarStock - item.quantity);
                  }
                });
              }
            });

            if (newVariants && hasVariantStocks && matchedVariantLevel) {
              newStock = newVariants.reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0);
            } else if (hasVariantStocks && !matchedVariantLevel) {
              const fallbackOrdered = orderedItems.reduce((sum, item) => sum + item.quantity, 0);
              newStock = Math.max(0, newStock - fallbackOrdered);
            }

            return {
              ...p,
              stockQuantity: newStock,
              variants: newVariants,
              variations: newVariants,
            };
          });

          try {
            localStorage.setItem('uniqdrop_products', JSON.stringify(updated));
          } catch { }
          return updated;
        });

        clearCart();
        // TRK-06: Defer browser Purchase tracking for direct online payment gateways until payment succeeds on OrderSuccessPage
        const isDirectOnlineGateway =
          paymentMethod === 'SSLCommerz / Card' ||
          (paymentMethod === 'bKash' && settings?.paymentSettings?.bkash?.mode === 'api') ||
          (paymentMethod === 'Nagad' && settings?.paymentSettings?.nagad?.mode === 'api');
        if (!isDirectOnlineGateway || createdOrder.paymentStatus === 'Paid') {
          trackPurchase(createdOrder, products);
        }
        triggerGlobalSync();
        showToast(`Order #${createdOrder.id} placed successfully!`, 'success');
        return createdOrder;
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to place order', 'error');
        return null;
      }
    } catch {
      showToast('Network error placing order', 'error');
      return null;
    }
  };

  const trackOrderQuery = async (query: string): Promise<Order[]> => {
    const rawQ = (query || '').trim();
    if (!rawQ) return [];
    const q = rawQ.toLowerCase();
    const cleanQ = q.replace(/^#/, '');

    try {
      const res = await fetch(getApiUrl(`/api/orders/track?query=${encodeURIComponent(rawQ)}`));
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          return data;
        }
      }
    } catch {
      // ignore network errors and fallback to local state
    }

    // Fallback: search in local state orders
    return orders.filter((o) => {
      if (o.isDeleted) return false;
      const orderIdLower = (o.id || '').toLowerCase();
      const cleanOrderId = orderIdLower.replace(/^#/, '');
      const phone = (o.shippingAddress?.phone || o.customerPhone || '').toLowerCase();
      return (
        orderIdLower === q ||
        orderIdLower === cleanQ ||
        cleanOrderId === cleanQ ||
        cleanOrderId === q ||
        phone.includes(q)
      );
    });
  };

  const updateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    note?: string
  ): Promise<boolean> => {
    const cleanId = (orderId || '').trim();
    const idLower = cleanId.toLowerCase();
    const targetOrder = orders.find((o) => (o.id || '').toLowerCase() === idLower);
    const previousOrderSnapshot = targetOrder ? { ...targetOrder } : null;
    const prevMutationExact = recentOrderMutationsRef.current.get(cleanId);
    const prevMutationLower = recentOrderMutationsRef.current.get(idLower);

    const newPaymentStatus = resolvePaymentStatusOnOrderStatusChange({
      paymentMethod: targetOrder?.paymentMethod,
      currentPaymentStatus: targetOrder?.paymentStatus,
      previousOrderStatus: targetOrder?.orderStatus,
      nextOrderStatus: status,
    });

    const rollbackOptimisticUpdate = () => {
      if (prevMutationExact) {
        recentOrderMutationsRef.current.set(cleanId, prevMutationExact);
      } else {
        recentOrderMutationsRef.current.delete(cleanId);
      }
      if (prevMutationLower) {
        recentOrderMutationsRef.current.set(idLower, prevMutationLower);
      } else {
        recentOrderMutationsRef.current.delete(idLower);
      }
      if (previousOrderSnapshot) {
        setOrders((prev) =>
          prev.map((o) =>
            (o.id || '').toLowerCase() === idLower ? previousOrderSnapshot : o
          )
        );
      }
    };

    // 1. Immediately protect in mutation ref (both exact and lowercase ID)
    const mutationData = {
      orderStatus: status,
      paymentStatus: newPaymentStatus,
      timestamp: Date.now(),
    };
    recentOrderMutationsRef.current.set(cleanId, mutationData);
    recentOrderMutationsRef.current.set(idLower, mutationData);

    // 2. Synchronously update local React state
    if (previousOrderSnapshot) {
      setOrders((prev) =>
        prev.map((o) => {
          if ((o.id || '').toLowerCase() !== idLower) return o;
          return {
            ...o,
            orderStatus: status,
            paymentStatus: newPaymentStatus,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    }

    try {
      const res = await fetch(getApiUrl(`/api/orders/${encodeURIComponent(cleanId)}/status`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, note }),
      });

      if (res.ok) {
        const rawOrder: Order = await res.json();
        const rStr = (rawOrder.paymentMethod || '').toLowerCase().trim();
        const rawIsCod = !rStr || rStr.includes('cash') || rStr === 'cod';
        const updatedOrder: Order = rawOrder.paymentStatus
          ? rawOrder
          : rawIsCod
            ? {
              ...rawOrder,
              paymentStatus:
                rawOrder.orderStatus === 'Delivered'
                  ? 'Paid'
                  : rawOrder.orderStatus === 'Cancelled' || rawOrder.orderStatus === 'Returned'
                    ? 'Failed'
                    : 'Pending',
            }
            : rawOrder;

        setOrders((prev) => {
          const exists = prev.some((o) => (o.id || '').toLowerCase() === idLower);
          return exists
            ? prev.map((o) => ((o.id || '').toLowerCase() === idLower ? updatedOrder : o))
            : [updatedOrder, ...prev];
        });
        recentOrderMutationsRef.current.set(cleanId, {
          orderStatus: updatedOrder.orderStatus,
          paymentStatus: updatedOrder.paymentStatus,
          timestamp: Date.now(),
        });
        recentOrderMutationsRef.current.set(idLower, {
          orderStatus: updatedOrder.orderStatus,
          paymentStatus: updatedOrder.paymentStatus,
          timestamp: Date.now(),
        });
        triggerGlobalSync();
        return true;
      } else {
        const err = await res.json().catch(() => ({}));
        console.error(`[updateOrderStatus] Server error for #${cleanId}:`, err);
        rollbackOptimisticUpdate();
        showToast(err?.error || `Failed to update order #${cleanId} status.`, 'error');
        return false;
      }
    } catch (err) {
      console.error(`[updateOrderStatus] Network error for #${cleanId}:`, err);
      rollbackOptimisticUpdate();
      showToast(`Network error updating order #${cleanId}. Please try again.`, 'error');
      return false;
    }
  };

  const deleteOrder = async (orderId: string, silent = false): Promise<boolean> => {
    const cleanId = (orderId || '').trim();
    if (!cleanId) return false;
    const prevOrders = orders;
    setOrders((prev) => prev.filter((o) => o.id !== cleanId));

    try {
      const res = await fetch(getApiUrl(`/api/orders/${encodeURIComponent(cleanId)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setOrders(prevOrders);
        if (!silent) {
          showToast(data?.error || `Failed to delete Order #${cleanId}`, 'error');
        }
        return false;
      }
      triggerGlobalSync();
      refreshData();
      if (!silent) {
        showToast(
          data?.stockRestored
            ? `Order #${cleanId} deleted & stock restored`
            : `Order #${cleanId} deleted`,
          'success'
        );
      }
      return true;
    } catch {
      setOrders(prevOrders);
      if (!silent) {
        showToast(`Network error deleting Order #${cleanId}`, 'error');
      }
      return false;
    }
  };

  const bulkDeleteOrders = async (orderIds: string[]): Promise<boolean> => {
    if (!Array.isArray(orderIds) || orderIds.length === 0) return false;
    const idsSet = new Set(orderIds.map((id) => String(id).trim()));
    const prevOrders = orders;

    setOrders((prev) => prev.filter((o) => !idsSet.has(String(o.id).trim())));

    try {
      const res = await fetch(getApiUrl('/api/orders/bulk-delete'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ ids: orderIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setOrders(prevOrders);
        showToast(data?.error || 'Failed to delete selected orders', 'error');
        return false;
      }
      triggerGlobalSync('Orders bulk deleted', { type: 'ORDERS_BULK_DELETED', orderIds });
      refreshData();
      return true;
    } catch {
      setOrders(prevOrders);
      showToast('Network error while deleting selected orders', 'error');
      return false;
    }
  };

  const updateOrder = async (
    id: string,
    updatedFields: Partial<Order>,
    note?: string,
    silent: boolean = false
  ): Promise<boolean> => {
    const cleanId = (id || '').trim().replace(/^#/, '');
    const idLower = cleanId.toLowerCase();

    const matchesId = (o: Order) => {
      const oId = (o.id || '').trim().toLowerCase();
      const oClean = oId.replace(/^#/, '');
      return oId === idLower || oClean === idLower;
    };

    const previousOrderSnapshot = orders.find(matchesId) || null;
    const prevMutExact = recentOrderMutationsRef.current.get(cleanId);
    const prevMutLower = recentOrderMutationsRef.current.get(idLower);
    const prevMutHash = recentOrderMutationsRef.current.get(`#${cleanId}`);

    const rollbackUpdate = () => {
      if (prevMutExact) recentOrderMutationsRef.current.set(cleanId, prevMutExact);
      else recentOrderMutationsRef.current.delete(cleanId);
      if (prevMutLower) recentOrderMutationsRef.current.set(idLower, prevMutLower);
      else recentOrderMutationsRef.current.delete(idLower);
      if (prevMutHash) recentOrderMutationsRef.current.set(`#${cleanId}`, prevMutHash);
      else recentOrderMutationsRef.current.delete(`#${cleanId}`);
      if (previousOrderSnapshot) {
        setOrders((prev) => prev.map((o) => (matchesId(o) ? previousOrderSnapshot : o)));
      }
    };

    const existingMut = prevMutExact || prevMutLower || prevMutHash || {};
    const newMut = {
      ...existingMut,
      ...updatedFields,
      timestamp: Date.now(),
    };
    recentOrderMutationsRef.current.set(cleanId, newMut);
    recentOrderMutationsRef.current.set(idLower, newMut);
    recentOrderMutationsRef.current.set(`#${cleanId}`, newMut);

    setOrders((prev) => prev.map((o) => (matchesId(o) ? { ...o, ...updatedFields } : o)));

    try {
      const res = await fetch(getApiUrl(`/api/orders/${encodeURIComponent(cleanId)}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ ...updatedFields, note }),
      });
      if (res.ok) {
        const saved: Order = await res.json();
        setOrders((prev) => prev.map((o) => (matchesId(o) ? saved : o)));
        recentOrderMutationsRef.current.set(cleanId, { ...saved, timestamp: Date.now() });
        recentOrderMutationsRef.current.set(idLower, { ...saved, timestamp: Date.now() });
        recentOrderMutationsRef.current.set(`#${cleanId}`, { ...saved, timestamp: Date.now() });
        triggerGlobalSync();
        if (!silent) {
          showToast(`Order #${cleanId} updated successfully`, 'success');
        }
        return true;
      } else {
        const err = await res.json().catch(() => ({}));
        rollbackUpdate();
        if (!silent) {
          showToast(err.error || 'Failed to update order', 'error');
        }
        return false;
      }
    } catch {
      rollbackUpdate();
      if (!silent) {
        showToast('Network error while updating order', 'error');
      }
      return false;
    }
  };

  const cancelOrderWithReason = async (id: string, reason: string, restock: boolean = true): Promise<boolean> => {
    const cleanId = (id || '').trim();
    const idLower = cleanId.toLowerCase();
    const targetOrder = orders.find((o) => (o.id || '').toLowerCase() === idLower);
    const prevSnapshot = targetOrder ? { ...targetOrder } : null;
    const prevMutExact = recentOrderMutationsRef.current.get(cleanId);
    const prevMutLower = recentOrderMutationsRef.current.get(idLower);

    const nextPayStatus = resolvePaymentStatusOnOrderStatusChange({
      paymentMethod: targetOrder?.paymentMethod,
      currentPaymentStatus: targetOrder?.paymentStatus,
      previousOrderStatus: targetOrder?.orderStatus,
      nextOrderStatus: 'Cancelled',
    });

    const rollbackCancel = () => {
      if (prevMutExact) recentOrderMutationsRef.current.set(cleanId, prevMutExact);
      else recentOrderMutationsRef.current.delete(cleanId);
      if (prevMutLower) recentOrderMutationsRef.current.set(idLower, prevMutLower);
      else recentOrderMutationsRef.current.delete(idLower);
      if (prevSnapshot) {
        setOrders((prev) => prev.map((o) => ((o.id || '').toLowerCase() === idLower ? prevSnapshot : o)));
      }
    };

    const mut = {
      orderStatus: 'Cancelled' as OrderStatus,
      paymentStatus: nextPayStatus,
      timestamp: Date.now(),
    };
    recentOrderMutationsRef.current.set(cleanId, mut);
    recentOrderMutationsRef.current.set(idLower, mut);
    setOrders((prev) =>
      prev.map((o) =>
        (o.id || '').toLowerCase() === idLower
          ? { ...o, orderStatus: 'Cancelled' as OrderStatus, cancelReason: reason, paymentStatus: nextPayStatus }
          : o
      )
    );

    try {
      const res = await fetch(getApiUrl(`/api/orders/${encodeURIComponent(cleanId)}/cancel`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ reason, restock }),
      });
      if (res.ok) {
        const updated: Order = await res.json();
        setOrders((prev) => prev.map((o) => ((o.id || '').toLowerCase() === idLower ? updated : o)));
        recentOrderMutationsRef.current.set(cleanId, {
          orderStatus: updated.orderStatus,
          paymentStatus: updated.paymentStatus,
          timestamp: Date.now(),
        });
        recentOrderMutationsRef.current.set(idLower, {
          orderStatus: updated.orderStatus,
          paymentStatus: updated.paymentStatus,
          timestamp: Date.now(),
        });
        triggerGlobalSync();
        refreshData();
        showToast(`Order #${cleanId} cancelled${restock ? ' & stock restored' : ''}`, 'success');
        return true;
      } else {
        const err = await res.json().catch(() => ({}));
        rollbackCancel();
        showToast(err?.error || `Failed to cancel Order #${cleanId}`, 'error');
        return false;
      }
    } catch {
      rollbackCancel();
      showToast(`Network error cancelling Order #${cleanId}`, 'error');
      return false;
    }
  };

  const returnOrderWithReason = async (id: string, reason: string, restock: boolean = true): Promise<boolean> => {
    const cleanId = (id || '').trim();
    const idLower = cleanId.toLowerCase();
    const targetOrder = orders.find((o) => (o.id || '').toLowerCase() === idLower);
    const prevSnapshot = targetOrder ? { ...targetOrder } : null;
    const prevMutExact = recentOrderMutationsRef.current.get(cleanId);
    const prevMutLower = recentOrderMutationsRef.current.get(idLower);

    const nextPayStatus = resolvePaymentStatusOnOrderStatusChange({
      paymentMethod: targetOrder?.paymentMethod,
      currentPaymentStatus: targetOrder?.paymentStatus,
      previousOrderStatus: targetOrder?.orderStatus,
      nextOrderStatus: 'Returned',
    });

    const rollbackReturn = () => {
      if (prevMutExact) recentOrderMutationsRef.current.set(cleanId, prevMutExact);
      else recentOrderMutationsRef.current.delete(cleanId);
      if (prevMutLower) recentOrderMutationsRef.current.set(idLower, prevMutLower);
      else recentOrderMutationsRef.current.delete(idLower);
      if (prevSnapshot) {
        setOrders((prev) => prev.map((o) => ((o.id || '').toLowerCase() === idLower ? prevSnapshot : o)));
      }
    };

    const mut = {
      orderStatus: 'Returned' as OrderStatus,
      paymentStatus: nextPayStatus,
      timestamp: Date.now(),
    };
    recentOrderMutationsRef.current.set(cleanId, mut);
    recentOrderMutationsRef.current.set(idLower, mut);
    setOrders((prev) =>
      prev.map((o) =>
        (o.id || '').toLowerCase() === idLower
          ? { ...o, orderStatus: 'Returned' as OrderStatus, returnReason: reason, paymentStatus: nextPayStatus }
          : o
      )
    );

    try {
      const res = await fetch(getApiUrl(`/api/orders/${encodeURIComponent(cleanId)}/return`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ reason, restock }),
      });
      if (res.ok) {
        const updated: Order = await res.json();
        setOrders((prev) => prev.map((o) => ((o.id || '').toLowerCase() === idLower ? updated : o)));
        recentOrderMutationsRef.current.set(cleanId, {
          orderStatus: updated.orderStatus,
          paymentStatus: updated.paymentStatus,
          timestamp: Date.now(),
        });
        recentOrderMutationsRef.current.set(idLower, {
          orderStatus: updated.orderStatus,
          paymentStatus: updated.paymentStatus,
          timestamp: Date.now(),
        });
        triggerGlobalSync();
        refreshData();
        showToast(`Order #${cleanId} marked as Returned${restock ? ' & stock restored' : ''}`, 'success');
        return true;
      } else {
        const err = await res.json().catch(() => ({}));
        rollbackReturn();
        showToast(err?.error || `Failed to record return for Order #${cleanId}`, 'error');
        return false;
      }
    } catch {
      rollbackReturn();
      showToast(`Network error recording return for Order #${cleanId}`, 'error');
      return false;
    }
  };

  const resendOrderNotification = async (orderId: string, channel: 'email' | 'sms' = 'email'): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl(`/api/orders/${encodeURIComponent(orderId)}/resend-confirmation`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ channel }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(data.message || `Confirmation resent via ${channel}!`, 'success');
        return { success: true, message: data.message || 'Sent' };
      }
      const errMsg = data?.error || data?.message || 'Failed to resend confirmation';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch {
      showToast('Network error resending confirmation', 'error');
      return { success: false, message: 'Network error' };
    }
  };

  const saveManualOrder = async (orderData: Partial<Order>): Promise<Order | null> => {
    try {
      const res = await fetch(getApiUrl('/api/orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...orderData,
          isManualOrder: true,
        }),
      });
      if (res.ok) {
        const newOrder: Order = await res.json();
        setOrders((prev) => [newOrder, ...prev]);
        triggerGlobalSync();
        refreshData();
        showToast(`Order #${newOrder.id} manually created successfully!`, 'success');
        return newOrder;
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to create order', 'error');
        return null;
      }
    } catch {
      showToast('Network error creating manual order', 'error');
      return null;
    }
  };

  const updateAbandonedCheckout = async (
    id: string,
    status: 'Abandoned' | 'Contacted' | 'Converted' | 'Dismissed',
    notes?: string
  ): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/abandoned-checkouts/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ status, ...(notes !== undefined ? { notes } : {}) }),
      });
      if (res.ok) {
        const updated: AbandonedCheckout = await res.json();
        setAbandonedCheckouts((prev) =>
          prev.map((ab) => (ab.id === id ? updated : ab)).sort(compareAbandonedByDateDesc)
        );
        triggerGlobalSync('Abandoned checkout updated');
        showToast(`Abandoned checkout marked as ${status}`, 'success');
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || 'Failed to update abandoned checkout', 'error');
      return false;
    } catch {
      showToast('Network error while updating abandoned checkout', 'error');
      return false;
    }
  };

  const deleteAbandonedCheckout = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/abandoned-checkouts/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        setAbandonedCheckouts((prev) => prev.filter((ab) => ab.id !== id));
        triggerGlobalSync('Abandoned checkout deleted');
        showToast('Abandoned checkout removed', 'info');
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || 'Failed to delete abandoned checkout', 'error');
      return false;
    } catch {
      showToast('Network error deleting abandoned checkout', 'error');
      return false;
    }
  };

  const sendAbandonedRecoveryEmail = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/abandoned-checkouts/${encodeURIComponent(id)}/send-recovery`), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.item) {
          setAbandonedCheckouts((prev) =>
            prev.map((ab) => (ab.id === id ? data.item : ab)).sort(compareAbandonedByDateDesc)
          );
        }
        triggerGlobalSync('Abandoned recovery email queued');
        showToast(data.message || 'Recovery email queued successfully!', 'success');
        return true;
      }
      showToast(data.error || 'Failed to send recovery email', 'error');
      return false;
    } catch {
      showToast('Network error sending recovery email', 'error');
      return false;
    }
  };

  const addExpense = async (
    expenseData: Omit<Expense, 'id' | 'createdAt'>
  ): Promise<Expense | null> => {
    try {
      const res = await fetch(getApiUrl('/api/expenses'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(expenseData),
      });
      if (res.ok) {
        const created: Expense = await res.json();
        setExpenses((prev) =>
          [created, ...prev.filter((e) => e.id !== created.id)].sort(compareExpensesByDateDesc)
        );
        triggerGlobalSync('Expense recorded');
        showToast('Expense recorded successfully!', 'success');
        return created;
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to add expense', 'error');
      }
    } catch (err) {
      console.error('Error adding expense:', err);
      showToast('Error saving expense. Please try again.', 'error');
    }
    return null;
  };

  const updateExpense = async (
    id: string,
    updates: Partial<Expense>
  ): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/expenses/${encodeURIComponent(id)}`), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const updated: Expense = await res.json();
        setExpenses((prev) =>
          prev.map((e) => (e.id === id ? updated : e)).sort(compareExpensesByDateDesc)
        );
        triggerGlobalSync('Expense updated');
        showToast('Expense updated successfully!', 'success');
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || 'Failed to update expense', 'error');
      return false;
    } catch (err) {
      console.error('Error updating expense:', err);
      showToast('Failed to update expense', 'error');
      return false;
    }
  };

  const deleteExpense = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/expenses/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        setExpenses((prev) => prev.filter((e) => e.id !== id));
        triggerGlobalSync('Expense deleted');
        showToast('Expense deleted', 'info');
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || 'Failed to delete expense', 'error');
      return false;
    } catch (err) {
      console.error('Error deleting expense:', err);
      showToast('Network error deleting expense', 'error');
      return false;
    }
  };

  const blockCustomerPhone = async (phone: string, reason: string, name?: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/blocked-customers'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ phone, reason, name }),
      });
      if (res.ok) {
        const blocked: BlockedCustomer = await res.json();
        setBlockedCustomers((prev) => [blocked, ...prev.filter((b) => b.phone !== blocked.phone)]);
        showToast(`Phone ${phone} added to blacklist`, 'success');
        return true;
      }
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || 'Failed to block phone number', 'error');
      return false;
    } catch (err) {
      console.error('Error blocking customer phone:', err);
      showToast('Network error while blocking phone number', 'error');
      return false;
    }
  };

  const unblockCustomerPhone = async (idOrPhone: string): Promise<boolean> => {
    const prevList = blockedCustomers;
    setBlockedCustomers((prev) => prev.filter((b) => b.id !== idOrPhone && b.phone !== idOrPhone));
    try {
      const res = await fetch(getApiUrl(`/api/blocked-customers/${encodeURIComponent(idOrPhone)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        showToast(`Phone unblocked successfully`, 'success');
        return true;
      }
      setBlockedCustomers(prevList);
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || 'Failed to unblock phone number', 'error');
      return false;
    } catch (err) {
      console.error('Error unblocking customer phone:', err);
      setBlockedCustomers(prevList);
      showToast('Network error while unblocking phone number', 'error');
      return false;
    }
  };

  const updateWelcomePopup = async (newSettings: Partial<WelcomePopupSettings>, silent?: boolean): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/admin/welcome-popup'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(newSettings),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.popup) {
          const merged = { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...data.popup };
          setWelcomePopup(merged);
          setSettings((prev) => ({
            ...prev,
            welcomePopup: merged,
          }));
          try { localStorage.setItem('uniqdrop_welcome_popup', JSON.stringify(merged)); } catch { }
        }
        if (!silent) {
          showToast('Welcome Popup saved live successfully!', 'success');
        }
        return true;
      }
      showToast(data.error || data.message || 'Failed to save Welcome Popup settings', 'error');
      return false;
    } catch {
      showToast('Network error saving Welcome Popup settings', 'error');
      return false;
    }
  };

  const resetWelcomePopupVersion = async (): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/admin/welcome-popup/reset-version'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.popup) {
          const merged = { ...DEFAULT_WELCOME_POPUP_SETTINGS, ...data.popup };
          setWelcomePopup(merged);
          setSettings((prev) => ({
            ...prev,
            welcomePopup: merged,
          }));
          try { localStorage.setItem('uniqdrop_welcome_popup', JSON.stringify(merged)); } catch { }
        }
        showToast(`Welcome Popup version reset to v${data.version || ''}. It will now show again to all visitors!`, 'success');
        return true;
      }
      showToast(data.error || data.message || 'Failed to reset popup version', 'error');
      return false;
    } catch {
      showToast('Network error resetting popup version', 'error');
      return false;
    }
  };

  const updateGuardSettings = async (newSettings: Partial<GuardSettings>, silent?: boolean): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/guard/settings'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(newSettings),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.settings) {
          setGuardSettings(data.settings);
          try {
            const { telegramBotToken: _omitSecret, ...safeCache } = data.settings;
            localStorage.setItem('uniqdrop_guard_settings', JSON.stringify(safeCache));
          } catch { }
        }
        if (!silent) {
          showToast('Fake Order Guard settings saved successfully!', 'success');
        }
        return true;
      }
      showToast(data.error || 'Failed to update guard settings', 'error');
      return false;
    } catch {
      showToast('Network error updating guard settings', 'error');
      return false;
    }
  };

  const testFraudGuardTelegram = async (payload?: { botToken?: string; chatId?: string }): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/guard/test-telegram'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(payload || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(data.message || 'Telegram test alert delivered!', 'success');
        return { success: true, message: data.message };
      }
      showToast(data.error || 'Failed to deliver Telegram test alert', 'error');
      return { success: false, message: data.error || 'Failed to deliver alert' };
    } catch (err: any) {
      showToast('Network error testing Telegram alert', 'error');
      return { success: false, message: err?.message || 'Network error' };
    }
  };

  const blockCustomerComprehensive = async (params: {
    phone?: string;
    ipAddress?: string;
    deviceFingerprint?: string;
    reason?: string;
    orderId?: string;
  }): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/guard/block-customer'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(params),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.blockedPhone) {
          setBlockedPhones((prev) => {
            const next = [data.blockedPhone, ...prev.filter((p) => p.phone !== data.blockedPhone.phone)];
            try { localStorage.setItem('uniqdrop_blocked_phones', JSON.stringify(next)); } catch { }
            return next;
          });
          setBlockedCustomers((prev) => [
            { id: data.blockedPhone.id, phone: data.blockedPhone.phone, reason: data.blockedPhone.reason, createdAt: data.blockedPhone.createdAt },
            ...prev.filter((c) => c.phone !== data.blockedPhone.phone),
          ]);
        }
        if (data.blockedIp) {
          setBlockedIps((prev) => {
            const next = [data.blockedIp, ...prev.filter((i) => i.ipAddress !== data.blockedIp.ipAddress)];
            try { localStorage.setItem('uniqdrop_blocked_ips', JSON.stringify(next)); } catch { }
            return next;
          });
        }
        if (data.blockedDevice) {
          setBlockedDevices((prev) => {
            const next = [data.blockedDevice, ...prev.filter((d) => d.fingerprintHash !== data.blockedDevice.fingerprintHash)];
            try { localStorage.setItem('uniqdrop_blocked_devices', JSON.stringify(next)); } catch { }
            return next;
          });
        }
        showToast('Customer successfully blocked across Phone, IP, and Device!', 'success');
        return true;
      }
      showToast(data.error || 'Failed to block customer', 'error');
      return false;
    } catch {
      showToast('Network error blocking customer', 'error');
      return false;
    }
  };

  const unblockCustomerComprehensive = async (params: {
    phone?: string;
    ipAddress?: string;
    deviceFingerprint?: string;
  }): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/guard/unblock-customer'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(params),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (params.phone) {
          const normPhone = normalizeBdPhone(params.phone);
          setBlockedPhones((prev) => {
            const next = prev.filter((p) => normalizeBdPhone(p.phone) !== normPhone);
            try { localStorage.setItem('uniqdrop_blocked_phones', JSON.stringify(next)); } catch { }
            return next;
          });
          setBlockedCustomers((prev) => prev.filter((c) => normalizeBdPhone(c.phone) !== normPhone));
        }
        if (params.ipAddress) {
          const cleanIp = params.ipAddress.trim().replace(/^::ffff:/, '');
          setBlockedIps((prev) => {
            const next = prev.filter((i) => i.ipAddress.trim().replace(/^::ffff:/, '') !== cleanIp);
            try { localStorage.setItem('uniqdrop_blocked_ips', JSON.stringify(next)); } catch { }
            return next;
          });
        }
        if (params.deviceFingerprint) {
          const cleanFp = params.deviceFingerprint.trim();
          setBlockedDevices((prev) => {
            const next = prev.filter((d) => d.fingerprintHash !== cleanFp);
            try { localStorage.setItem('uniqdrop_blocked_devices', JSON.stringify(next)); } catch { }
            return next;
          });
        }
        showToast('Customer unblocked successfully', 'success');
        return true;
      }
      showToast(data.error || 'Failed to unblock customer', 'error');
      return false;
    } catch {
      showToast('Network error unblocking customer', 'error');
      return false;
    }
  };

  const updateSettings = async (newSettings: Partial<StoreSettings>, options?: { silent?: boolean }): Promise<boolean> => {
    try {
      const resolvedShowTopBar =
        typeof newSettings.showTopBar === 'boolean'
          ? newSettings.showTopBar
          : typeof (newSettings.appearanceSettings as any)?.showTopBar === 'boolean'
            ? (newSettings.appearanceSettings as any).showTopBar
            : typeof settings.showTopBar === 'boolean'
              ? settings.showTopBar
              : typeof (settings.appearanceSettings as any)?.showTopBar === 'boolean'
                ? (settings.appearanceSettings as any).showTopBar
                : true;

      const resolvedMode =
        newSettings.topbarMode ||
        (newSettings.appearanceSettings as any)?.topbarMode ||
        settings.topbarMode ||
        (settings.appearanceSettings as any)?.topbarMode ||
        (typeof newSettings.showBreakingNotice === 'boolean'
          ? (newSettings.showBreakingNotice ? 'ticker' : 'standard')
          : typeof settings.showBreakingNotice === 'boolean'
            ? (settings.showBreakingNotice ? 'ticker' : 'standard')
            : 'standard');

      const resolvedShowNotice =
        typeof newSettings.showBreakingNotice === 'boolean'
          ? newSettings.showBreakingNotice
          : typeof (newSettings.appearanceSettings as any)?.showBreakingNotice === 'boolean'
            ? (newSettings.appearanceSettings as any).showBreakingNotice
            : typeof settings.showBreakingNotice === 'boolean'
              ? settings.showBreakingNotice
              : typeof (settings.appearanceSettings as any)?.showBreakingNotice === 'boolean'
                ? (settings.appearanceSettings as any).showBreakingNotice
                : (resolvedMode === 'ticker');

      const hasExplicitAppearance = 'appearanceSettings' in newSettings;

      const payload: Partial<StoreSettings> = hasExplicitAppearance
        ? {
          ...newSettings,
          topbarMode: resolvedMode,
          showBreakingNotice: resolvedShowNotice,
          showTopBar: resolvedShowTopBar,
          appearanceSettings: {
            ...(settings.appearanceSettings || {}),
            ...(newSettings.appearanceSettings || {}),
            showTopBar: resolvedShowTopBar,
            topbarMode: resolvedMode,
            showBreakingNotice: resolvedShowNotice,
            ...(newSettings.breakingNoticeBadgeText !== undefined ? { breakingNoticeBadgeText: newSettings.breakingNoticeBadgeText } : {}),
            ...(newSettings.breakingNoticeBadgeGradient !== undefined ? { breakingNoticeBadgeGradient: newSettings.breakingNoticeBadgeGradient } : {}),
            ...(newSettings.breakingNoticeIcon !== undefined ? { breakingNoticeIcon: newSettings.breakingNoticeIcon } : {}),
            ...(newSettings.breakingNoticeText !== undefined ? { breakingNoticeText: newSettings.breakingNoticeText } : {}),
            ...(newSettings.breakingNoticeSpeed !== undefined ? { breakingNoticeSpeed: newSettings.breakingNoticeSpeed } : {}),
            ...(typeof newSettings.breakingNoticePulseDot === 'boolean' ? { breakingNoticePulseDot: newSettings.breakingNoticePulseDot } : {}),
            ...(newSettings.breakingNoticeLink !== undefined ? { breakingNoticeLink: newSettings.breakingNoticeLink } : {}),
            ...(typeof newSettings.breakingNoticeShowOnMobile === 'boolean' ? { breakingNoticeShowOnMobile: newSettings.breakingNoticeShowOnMobile } : {}),
          },
        }
        : { ...newSettings };

      // Single authoritative targeted save when updating ONLY Live Chat Widget (eliminates dual-write race & 54-col upsert)
      const incomingKeys = Object.keys(newSettings).filter((k) => (newSettings as any)[k] !== undefined);
      if (incomingKeys.length === 1 && incomingKeys[0] === 'liveChat' && newSettings.liveChat) {
        const lcRes = await fetch(getApiUrl('/api/settings/live-chat'), {
          method: 'PUT',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify(newSettings.liveChat),
        });
        const lcData = await lcRes.json().catch(() => ({}));
        if (lcRes.ok && lcData.liveChat) {
          const updatedLiveChat: LiveChatSettings = lcData.liveChat;
          const mergedUpdated: StoreSettings = {
            ...settings,
            liveChat: updatedLiveChat,
            appearanceSettings: {
              ...(settings.appearanceSettings || {}),
              liveChat: updatedLiveChat,
            },
          };
          setSettings(mergedUpdated);
          persistStoreSettingsCache(mergedUpdated);
          triggerGlobalSync();
          if (!options?.silent) {
            showToast('Live Chat Widget settings saved successfully!', 'success');
          }
          return true;
        }
        showToast(lcData.error || lcData.message || 'Failed to save Live Chat settings', 'error');
        return false;
      }

      if (newSettings.liveChat) {
        if (!payload.appearanceSettings) {
          payload.appearanceSettings = { ...(settings.appearanceSettings || {}) };
        }
        payload.appearanceSettings.liveChat = newSettings.liveChat;
        payload.liveChat = newSettings.liveChat;
      }

      const res = await fetch(getApiUrl('/api/settings'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const updated: StoreSettings = await res.json();
        const mergedUpdated: StoreSettings = {
          ...updated,
          topbarMode: updated.topbarMode || resolvedMode,
          showBreakingNotice: typeof updated.showBreakingNotice === 'boolean' ? updated.showBreakingNotice : resolvedShowNotice,
          showTopBar: typeof updated.showTopBar === 'boolean' ? updated.showTopBar : resolvedShowTopBar,
          liveChat: newSettings.liveChat !== undefined ? newSettings.liveChat : (updated.liveChat !== undefined ? updated.liveChat : settings.liveChat),
          appearanceSettings: {
            ...(updated.appearanceSettings || {}),
            topbarMode: (updated.appearanceSettings as any)?.topbarMode || resolvedMode,
            showBreakingNotice: (updated.appearanceSettings as any)?.showBreakingNotice ?? resolvedShowNotice,
            showTopBar: (updated.appearanceSettings as any)?.showTopBar ?? resolvedShowTopBar,
            liveChat: newSettings.liveChat !== undefined ? newSettings.liveChat : (updated.liveChat !== undefined ? updated.liveChat : (updated.appearanceSettings as any)?.liveChat ?? settings.liveChat),
          },
        };
        setSettings(mergedUpdated);
        persistStoreSettingsCache(mergedUpdated);
        triggerGlobalSync();
        if (!options?.silent) {
          showToast('Store settings saved & updated successfully!', 'success');
        }
        return true;
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || err.message || 'Failed to update store settings', 'error');
        return false;
      }
    } catch {
      showToast('Network error: failed to save store settings. Please check your connection and try again.', 'error');
      return false;
    }
  };

  const updateAboutPage = async (
    aboutPage: NonNullable<StoreSettings['aboutPage']>,
    options?: { silent?: boolean }
  ): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/settings/about'), {
        method: 'PUT',
        cache: 'no-store',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(aboutPage),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        const savedAbout = normalizeAboutPage(data.aboutPage || aboutPage);
        setSettings((prev) => {
          const cleanAppearance =
            prev.appearanceSettings && typeof prev.appearanceSettings === 'object'
              ? (() => {
                const { aboutPage: _stripAppearanceAbout, ...rest } = prev.appearanceSettings as any;
                return rest;
              })()
              : prev.appearanceSettings;
          const cleanPolicies =
            prev.legalPolicies && typeof prev.legalPolicies === 'object'
              ? (() => {
                const { aboutPage: _stripPolicyAbout, ...rest } = prev.legalPolicies as any;
                return rest;
              })()
              : prev.legalPolicies;
          const updated: StoreSettings = {
            ...prev,
            appearanceSettings: cleanAppearance,
            legalPolicies: cleanPolicies,
            aboutPage: savedAbout,
          };
          persistStoreSettingsCache(updated);
          return updated;
        });
        triggerGlobalSync('About Us page updated', {
          type: 'ABOUT_PAGE_UPDATED',
          aboutPage: savedAbout,
        });
        if (!options?.silent) {
          showToast('About Us page updated and permanently saved to database!', 'success');
        }
        return true;
      }
      showToast(data?.error || 'Failed to save About Us page settings', 'error');
      return false;
    } catch {
      showToast('Network error while saving About Us page', 'error');
      return false;
    }
  };

  const updateLegalPolicies = async (
    legalPolicies: NonNullable<StoreSettings['legalPolicies']>,
    options?: { silent?: boolean }
  ): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/settings/policies'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(legalPolicies),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        const savedLegal = data.legalPolicies || legalPolicies;
        setSettings((prev) => {
          const updated: StoreSettings = {
            ...prev,
            legalPolicies: savedLegal,
          };
          persistStoreSettingsCache(updated);
          return updated;
        });
        triggerGlobalSync();
        if (!options?.silent) {
          showToast('Store policies saved and synced to database!', 'success');
        }
        return true;
      }
      showToast(data?.error || 'Failed to save store policies', 'error');
      return false;
    } catch {
      showToast('Network error while saving policies', 'error');
      return false;
    }
  };

  const updatePaymentSettings = async (newPaySettings: Partial<PaymentSettings>): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/payment-settings'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(newPaySettings),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        const updatedPay: PaymentSettings = data.settings || data.paymentSettings || (newPaySettings as PaymentSettings);
        setSettings((prev) => {
          const next = {
            ...prev,
            paymentSettings: {
              ...(prev.paymentSettings || ({} as any)),
              ...updatedPay,
            },
            advancePaymentBkashNumber: updatedPay.bkash?.merchantNumber ?? prev.advancePaymentBkashNumber,
            advancePaymentNagadNumber: updatedPay.nagad?.merchantNumber ?? prev.advancePaymentNagadNumber,
            advancePaymentRocketNumber: updatedPay.rocket?.merchantNumber ?? prev.advancePaymentRocketNumber,
            enableAdvanceDeliveryGlobally: updatedPay.cod?.requireAdvanceFee ?? prev.enableAdvanceDeliveryGlobally,
            advanceDeliveryAmount: updatedPay.cod?.advanceFeeAmount ?? prev.advanceDeliveryAmount,
          };
          persistStoreSettingsCache(next);
          return next;
        });
        triggerGlobalSync();
        showToast(data?.message || 'Payment settings saved securely!', 'success');
        return true;
      }
      showToast(data?.error || data?.message || 'Failed to update payment settings', 'error');
      return false;
    } catch {
      showToast('Network error updating payment settings', 'error');
      return false;
    }
  };

  const testPaymentGateway = async (gateway: string, payload?: any): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/payments/test-gateway'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ gateway, payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(data.message || `${gateway} connection verified!`, 'success');
        return { success: true, message: data.message };
      }
      const errMsg = data?.message || data?.error || `Failed to verify ${gateway}`;
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch {
      showToast('Network error testing gateway', 'error');
      return { success: false, message: 'Network error testing gateway' };
    }
  };

  const verifyPayment = async (id: string, staffName?: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/payments/${encodeURIComponent(id)}/verify`), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ staffName: staffName || adminUser?.name || 'Admin' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        setPaymentTransactions((prev) =>
          prev.map((t) =>
            t.id === id || t.orderId === id
              ? { ...t, ...(data.transaction || {}), status: 'Paid', verifiedBy: data.transaction?.verifiedBy || staffName || adminUser?.name || 'Admin' }
              : t
          )
        );
        if (data.order) {
          setOrders((prev) => prev.map((o) => (o.id === data.order.id ? data.order : o)));
        }
        triggerGlobalSync();
        showToast('Payment marked as verified & paid!', 'success');
        return true;
      }
      showToast(data?.error || data?.message || 'Failed to verify payment', 'error');
      return false;
    } catch {
      showToast('Failed to verify payment', 'error');
      return false;
    }
  };

  const updateCourierSettings = async (newCourierSettings: Partial<CourierSettings>): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/courier-settings'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(newCourierSettings),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        const updatedCourierSettings: CourierSettings = data.settings || newCourierSettings;
        setSettings((prev) => {
          const next = {
            ...prev,
            courierSettings: {
              ...(prev.courierSettings || ({} as any)),
              ...updatedCourierSettings,
            },
          };
          persistStoreSettingsCache(next);
          return next;
        });
        triggerGlobalSync();
        showToast(data?.message || 'Courier settings saved successfully!', 'success');
        return true;
      }
      showToast(data?.error || data?.message || 'Failed to update courier settings', 'error');
      return false;
    } catch {
      showToast('Failed to update courier settings', 'error');
      return false;
    }
  };

  const testCourierConnection = async (courier: string, credentials?: any): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/couriers/test-connection'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ courier, credentials }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(data.message || `${courier} authenticated successfully!`, 'success');
        return { success: true, message: data.message };
      }
      const errMsg = data?.message || data?.error || `Failed to connect to ${courier}`;
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch {
      showToast('Network error testing courier connection', 'error');
      return { success: false, message: 'Network error' };
    }
  };

  const sendToCourier = async (
    orderId: string,
    courierName?: string,
    weightKg?: number,
    note?: string,
    codAmount?: number
  ): Promise<{ success: boolean; order?: Order; consignment?: CourierConsignment; message?: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/couriers/send-parcel'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ orderId, courierName, weightKg, note, codAmount }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        if (data.consignment) {
          setCourierConsignments((prev) => [
            data.consignment,
            ...prev.filter((c) => c.orderId !== data.consignment.orderId),
          ]);
        }
        if (data.order) {
          setOrders((prev) =>
            prev.map((o) => ((o.id || '').toLowerCase() === orderId.toLowerCase() ? data.order : o))
          );
          const mut = {
            orderStatus: data.order.orderStatus,
            paymentStatus: data.order.paymentStatus,
            timestamp: Date.now(),
          };
          recentOrderMutationsRef.current.set(orderId, mut);
          recentOrderMutationsRef.current.set(orderId.toLowerCase(), mut);
        }
        triggerGlobalSync();
        showToast(`Dispatched Order #${orderId} to ${courierName || 'Courier'}!`, 'success');
        return { success: true, order: data.order, consignment: data.consignment };
      }
      const errMsg = data?.error || data?.message || 'Failed to dispatch parcel to courier';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch {
      showToast('Network error dispatching parcel to courier', 'error');
      return { success: false, message: 'Network error dispatching parcel to courier' };
    }
  };

  const bulkSendToCourier = async (
    orderIds: string[],
    courierName?: string
  ): Promise<{ success: boolean; count: number; failedCount?: number; message?: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/couriers/bulk-send'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ orderIds, courierName }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        refreshData();
        triggerGlobalSync();
        const msg = data?.message || `Dispatched ${data.count} orders to ${courierName || 'Courier'}!`;
        showToast(msg, data?.failedCount ? 'warning' : 'success');
        return { success: true, count: data.count || 0, failedCount: data.failedCount || 0, message: msg };
      }
      const errMsg = data?.error || data?.message || 'Failed to bulk dispatch orders';
      showToast(errMsg, 'error');
      return { success: false, count: 0, failedCount: data?.failedCount || orderIds.length, message: errMsg };
    } catch {
      showToast('Network error bulk dispatching orders', 'error');
      return { success: false, count: 0, message: 'Network error' };
    }
  };

  const syncCourierStatus = async (
    consignmentId?: string,
    forceStatus?: string
  ): Promise<{ success: boolean; updatedCount: number; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/couriers/sync-status'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ consignmentId, forceStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        refreshData();
        triggerGlobalSync();
        showToast(data.message || `Synchronized ${data.updatedCount} shipments!`, 'success');
        return { success: true, updatedCount: data.updatedCount || 0, message: data.message };
      }
      const errMsg = data?.error || data?.message || 'Failed to sync courier tracking statuses';
      showToast(errMsg, 'error');
      return { success: false, updatedCount: 0, message: errMsg };
    } catch {
      showToast('Failed to sync courier tracking statuses', 'error');
      return { success: false, updatedCount: 0, message: 'Sync failed' };
    }
  };

  const settleCourierCod = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/couriers/settle-cod/${encodeURIComponent(id)}`), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCourierConsignments((prev) =>
          prev.map((c) => (c.id === id || c.consignmentId === id ? { ...c, settlementStatus: 'Settled', settledAt: new Date().toISOString() } : c))
        );
        triggerGlobalSync();
        showToast('Consignment COD marked as settled!', 'success');
        return true;
      }
      showToast(data?.error || 'Failed to settle consignment COD', 'error');
      return false;
    } catch { }
    showToast('Failed to settle consignment COD', 'error');
    return false;
  };

  const checkCustomerCourierSuccessRate = async (phone: string) => {
    try {
      const res = await fetch(getApiUrl(`/api/couriers/customer-success-rate/${encodeURIComponent(phone)}`), {
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        return data;
      }
      return {
        phone,
        totalOrders: 0,
        deliveredOrders: 0,
        returnedOrders: 0,
        cancelledOrders: 0,
        successRatePercentage: 0,
        isRisky: false,
        success: false,
        error: data?.error || data?.message || 'Failed to query courier risk check',
      };
    } catch {
      return {
        phone,
        totalOrders: 0,
        deliveredOrders: 0,
        returnedOrders: 0,
        cancelledOrders: 0,
        successRatePercentage: 0,
        isRisky: false,
        success: false,
        error: 'Network error checking customer courier history',
      };
    }
  };

  // Phase 5 Growth Handlers
  const replyToReview = async (id: string, reply: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/reviews/${encodeURIComponent(id)}/reply`), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ reply }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const savedReply = data?.review?.shopReply ?? reply;
        const savedRepliedAt = data?.review?.repliedAt ?? new Date().toISOString();
        setReviews((prev) =>
          prev.map((r) => (r.id === id ? { ...r, shopReply: savedReply, repliedAt: savedRepliedAt } : r))
        );
        triggerGlobalSync();
        showToast('Reply published successfully!', 'success');
        return true;
      }
      const errData = await res.json().catch(() => null);
      showToast(errData?.error || 'Failed to post reply', 'error');
      return false;
    } catch {
      showToast('Failed to post reply', 'error');
      return false;
    }
  };

  const addCoupon = async (data: Partial<Coupon>): Promise<Coupon | null> => {
    const prevSnapshot = coupons;
    const rawCode = (data.code || '').trim().toUpperCase();
    const tempId = `coup-${Date.now()}`;
    const optimisticCoupon: Coupon = {
      id: tempId,
      code: rawCode,
      discountType: data.discountType || 'percentage',
      discountValue: data.discountType === 'free_shipping' ? 0 : (Number(data.discountValue) || 0),
      minPurchase: Number(data.minPurchase) || 0,
      maxDiscount:
        data.discountType === 'percentage' && data.maxDiscount != null && Number(data.maxDiscount) > 0
          ? Number(data.maxDiscount)
          : null,
      startDate: data.startDate || getDhakaDateString(0),
      expiryDate: data.expiryDate || getDhakaDateString(30),
      maxUsage: data.maxUsage != null && Number(data.maxUsage) >= 1 ? Math.floor(Number(data.maxUsage)) : null,
      usageCount: 0,
      perCustomerLimit:
        data.perCustomerLimit != null && Number(data.perCustomerLimit) >= 1
          ? Math.floor(Number(data.perCustomerLimit))
          : null,
      firstOrderOnly: Boolean(data.firstOrderOnly),
      applicableCategoryIds: data.applicableCategoryIds || [],
      applicableProductIds: data.applicableProductIds || [],
      excludeSaleItems: Boolean(data.excludeSaleItems),
      isActive: data.isActive !== false,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Optimistically append at the LAST position without deleting existing coupons (so 409 rollback is lossless)
    setCoupons((prev) => [...prev, optimisticCoupon]);

    try {
      const res = await fetch(getApiUrl('/api/coupons'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const created: Coupon = await res.json();
        setCoupons((prev) => {
          const next = [
            ...prev.filter(
              (c) =>
                c.id !== tempId &&
                c.id !== created.id &&
                (!c.code || c.code.toUpperCase() !== created.code.toUpperCase())
            ),
            created,
          ];
          try {
            localStorage.setItem('uniqdrop_coupons', JSON.stringify(next));
          } catch { }
          return next;
        });
        triggerGlobalSync('Coupon created', { type: 'COUPON_CREATED', couponId: created.id });
        showToast(`Coupon '${created.code}' created successfully!`, 'success');
        return created;
      } else {
        const errJson = await res.json().catch(() => ({}));
        showToast(errJson.error || 'Failed to create coupon', 'error');
        setCoupons(prevSnapshot);
        try { localStorage.setItem('uniqdrop_coupons', JSON.stringify(prevSnapshot)); } catch { }
        return null;
      }
    } catch {
      showToast('Failed to create coupon', 'error');
      setCoupons(prevSnapshot);
      try { localStorage.setItem('uniqdrop_coupons', JSON.stringify(prevSnapshot)); } catch { }
      return null;
    }
  };

  const updateCoupon = async (id: string, updatedData: Partial<Coupon>): Promise<boolean> => {
    const prevSnapshot = coupons;
    // Optimistic update
    setCoupons((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updatedData, updatedAt: new Date().toISOString() } : c))
    );

    try {
      const res = await fetch(getApiUrl(`/api/coupons/${id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedData),
      });
      if (res.ok) {
        const saved: Coupon = await res.json();
        setCoupons((prev) => {
          const next = prev.map((c) => (c.id === id ? saved : c));
          try {
            localStorage.setItem('uniqdrop_coupons', JSON.stringify(next));
          } catch { }
          return next;
        });
        triggerGlobalSync('Coupon updated', { type: 'COUPON_UPDATED', couponId: id });
        showToast(`Coupon updated successfully!`, 'success');
        return true;
      } else {
        const errJson = await res.json().catch(() => ({}));
        setCoupons(prevSnapshot);
        try { localStorage.setItem('uniqdrop_coupons', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errJson.error || 'Failed to update coupon', 'error');
        return false;
      }
    } catch {
      setCoupons(prevSnapshot);
      try { localStorage.setItem('uniqdrop_coupons', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Failed to update coupon', 'error');
      return false;
    }
  };

  const deleteCoupon = async (id: string): Promise<boolean> => {
    const prevSnapshot = coupons;
    // Optimistic soft-delete: preserve record with isDeleted = true and isActive = false
    setCoupons((prev) =>
      prev.map((c) =>
        c.id === id || (c.code && id && c.code.toUpperCase() === id.toUpperCase())
          ? { ...c, isDeleted: true, isActive: false, deletedAt: new Date().toISOString() }
          : c
      )
    );

    try {
      const res = await fetch(getApiUrl(`/api/coupons/${id}`), { method: 'DELETE' });
      if (res.ok) {
        setCoupons((prev) => {
          const next = prev.map((c) =>
            c.id === id || (c.code && id && c.code.toUpperCase() === id.toUpperCase())
              ? { ...c, isDeleted: true, isActive: false, deletedAt: new Date().toISOString() }
              : c
          );
          try {
            localStorage.setItem('uniqdrop_coupons', JSON.stringify(next));
          } catch { }
          return next;
        });
        triggerGlobalSync('Coupon soft-deleted', { type: 'COUPON_DELETED', couponId: id });
        showToast('Coupon soft-deleted. Preserved in database.', 'info');
        return true;
      } else {
        const errJson = await res.json().catch(() => ({}));
        setCoupons(prevSnapshot);
        try { localStorage.setItem('uniqdrop_coupons', JSON.stringify(prevSnapshot)); } catch { }
        showToast(errJson.error || 'Failed to delete coupon', 'error');
        return false;
      }
    } catch {
      setCoupons(prevSnapshot);
      try { localStorage.setItem('uniqdrop_coupons', JSON.stringify(prevSnapshot)); } catch { }
      showToast('Failed to delete coupon', 'error');
      return false;
    }
  };

  const updateAutoOffers = async (offers: AutoOffer[]): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/offers/auto-offers'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(offers),
      });
      if (res.ok) {
        setSettings((prev) => ({ ...prev, autoOffers: offers }));
        triggerGlobalSync();
        showToast('Auto-apply tiered offers updated successfully!', 'success');
        return true;
      }
    } catch { }
    showToast('Failed to update auto offers', 'error');
    return false;
  };

  const updateFlashSales = async (sales: FlashSale[]): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/offers/flash-sales'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sales),
      });
      if (res.ok) {
        setSettings((prev) => ({ ...prev, flashSales: sales }));
        triggerGlobalSync();
        showToast('Flash sales campaigns saved!', 'success');
        return true;
      }
    } catch { }
    showToast('Failed to update flash sales', 'error');
    return false;
  };

  const updateTrackingSettings = async (newTracking: Partial<TrackingSettings>): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/tracking-settings'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(newTracking),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        const nextTracking = (data?.trackingSettings || newTracking) as TrackingSettings;
        setSettings((prev) => {
          const updatedSettings: StoreSettings = {
            ...prev,
            trackingSettings: {
              ...(prev.trackingSettings || ({} as any)),
              ...nextTracking,
              metaCapi: {
                ...(prev.trackingSettings?.metaCapi || ({} as any)),
                ...(nextTracking.metaCapi || {}),
              },
            },
          };
          persistStoreSettingsCache(updatedSettings);
          return updatedSettings;
        });
        triggerGlobalSync();
        showToast(data?.message || 'Tracking pixels and CAPI settings updated!', 'success');
        return true;
      }
      showToast(data?.error || data?.message || 'Failed to save tracking settings', 'error');
      return false;
    } catch {
      showToast('Failed to save tracking settings', 'error');
      return false;
    }
  };

  const testTrackingEvent = async (
    eventName: string,
    eventData: any = {},
    trackingSettingsOverride?: Partial<TrackingSettings>
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/tracking/test-event'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          eventName,
          eventData,
          ...(trackingSettingsOverride ? { trackingSettings: trackingSettingsOverride } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(data.message || 'Tracking test event dispatched!', 'success');
        return { success: true, message: data.message };
      }
      showToast(data.message || data.error || 'Failed to dispatch test event', 'error');
      return { success: false, message: data.message || data.error || 'Error sending test event' };
    } catch {
      showToast('Network error dispatching test event', 'error');
      return { success: false, message: 'Network error' };
    }
  };

  // Admin auth headers are defined centrally above as getAdminAuthHeaders

  function sanitizeMarketingForStorage(m?: MarketingSettings) {
    if (!m) return m;
    const { emailLogs: _e, smsLogs: _s, clearSecrets: _c, ...rest } = m as any;
    return {
      ...rest,
      smtp: m.smtp
        ? {
          ...m.smtp,
          pass: '',
          apiKey: '',
          brevoApiKey: '',
          resendApiKey: '',
        }
        : undefined,
      sms: m.sms
        ? {
          ...m.sms,
          apiKey: '',
          apiSecret: '',
        }
        : undefined,
      telegram: m.telegram
        ? {
          ...m.telegram,
          botToken: '',
        }
        : undefined,
    };
  }

  function sanitizePaymentForStorage(p?: PaymentSettings): PaymentSettings | undefined {
    if (!p) return p;
    return {
      ...p,
      bkash: p.bkash ? { ...p.bkash, appKey: '', appSecret: '', username: '', password: '' } : p.bkash,
      nagad: p.nagad ? { ...p.nagad, merchantId: '', publicKey: '', privateKey: '' } : p.nagad,
      sslcommerz: p.sslcommerz ? { ...p.sslcommerz, storeId: '', storePassword: '', ipnUrl: '' } : p.sslcommerz,
    };
  }

  function sanitizeCourierForStorage(c?: CourierSettings): CourierSettings | undefined {
    if (!c) return c;
    return {
      ...c,
      webhookSecret: '',
      steadfast: c.steadfast ? { ...c.steadfast, apiKey: '', secretKey: '' } : c.steadfast,
      pathao: c.pathao ? { ...c.pathao, apiKey: '', clientId: '', apiSecret: '', clientSecret: '', password: '' } : c.pathao,
      carrybee: c.carrybee ? { ...c.carrybee, clientId: '', clientSecret: '', clientContext: '' } : c.carrybee,
      redx: c.redx ? { ...c.redx, apiToken: '' } : c.redx,
    };
  }

  function persistStoreSettingsCache(nextSettings: StoreSettings) {
    try {
      const cleanFeatureToggles =
        nextSettings.featureToggles && typeof nextSettings.featureToggles === 'object'
          ? (() => {
            const {
              expenses: _stripExpenses,
              contactMessages: _stripMessages,
              guardSettings: _stripGuard,
              blockedIps: _stripIps,
              blockedDevices: _stripDevices,
              blockedPhones: _stripPhones,
              fraudLogs: _stripFraudLogs,
              ...restFt
            } = nextSettings.featureToggles as any;
            return restFt;
          })()
          : nextSettings.featureToggles;
      const sanitized: StoreSettings = {
        ...nextSettings,
        featureToggles: cleanFeatureToggles,
        marketingSettings: sanitizeMarketingForStorage(nextSettings.marketingSettings) as any,
        paymentSettings: sanitizePaymentForStorage(nextSettings.paymentSettings),
        courierSettings: sanitizeCourierForStorage(nextSettings.courierSettings),
        trackingSettings: nextSettings.trackingSettings
          ? {
            ...nextSettings.trackingSettings,
            metaCapi: nextSettings.trackingSettings.metaCapi
              ? {
                ...nextSettings.trackingSettings.metaCapi,
                accessToken: '',
              }
              : nextSettings.trackingSettings.metaCapi,
          }
          : undefined,
      };
      localStorage.setItem('uniqdrop_store_settings', JSON.stringify(sanitized));
    } catch { }
  }

  const updateMarketingSettings = async (
    newMarketing: Partial<MarketingSettings>,
    options?: { silentToast?: boolean }
  ): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/marketing-settings'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(newMarketing),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        const serverMarketing = data?.settings;
        setSettings((prev) => {
          const nextMarketing: MarketingSettings = serverMarketing
            ? serverMarketing
            : {
              ...(prev.marketingSettings || ({} as any)),
              ...newMarketing,
            };
          const updated: StoreSettings = {
            ...prev,
            marketingSettings: nextMarketing,
          };
          persistStoreSettingsCache(updated);
          return updated;
        });
        triggerGlobalSync();
        if (!options?.silentToast) {
          showToast('Marketing channels and notification settings updated!', 'success');
        }
        return true;
      }
      showToast(data?.message || data?.error || 'Failed to update marketing settings', 'error');
      return false;
    } catch {
      showToast('Failed to update marketing settings', 'error');
      return false;
    }
  };

  const testMarketingEmail = async (to: string, smtpOverride?: any): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/marketing/test-email'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ to, smtp: smtpOverride }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Test email sent to ${to}!`, 'success');
        fetchEmailLogs();
        return { success: true, message: data.message || `Test email sent to ${to}!` };
      }
      const errMsg = data.message || data.error || 'Failed to send test email';
      showToast(errMsg, 'error');
      fetchEmailLogs();
      return { success: false, message: errMsg };
    } catch (err: any) {
      const errMsg = err?.message || 'Network error sending test email';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    }
  };

  const testEmailTemplate = async (params: {
    templateKey: string;
    to?: string;
    customSubject?: string;
    customBody?: string;
    customHeading?: string;
    customGreeting?: string;
    customButtonText?: string;
    customButtonUrl?: string;
    customFooterNote?: string;
    customAccentColor?: string;
  }): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/marketing/test-template'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'Test template email sent successfully!', 'success');
        fetchEmailLogs();
        return { success: true, message: data.message || 'Test template email sent successfully!' };
      }
      const errMsg = data.message || data.error || 'Failed to send template test email';
      showToast(errMsg, 'error');
      fetchEmailLogs();
      return { success: false, message: errMsg };
    } catch (err: any) {
      const errMsg = err?.message || 'Network error sending template test email';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    }
  };

  const testMarketingSms = async (
    phone: string,
    message?: string,
    smsOverride?: any
  ): Promise<{ success: boolean; message: string; data?: any }> => {
    try {
      const res = await fetch(getApiUrl('/api/marketing/test-sms'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ phone, message, sms: smsOverride }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Test SMS dispatched!`, 'success');
        fetchSmsLogs();
        return { success: true, message: data.message, data };
      }
      const errMsg = data.error || data.message || 'Failed to send test SMS';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg, data };
    } catch (err: any) {
      const errMsg = err?.message || 'Network error sending test SMS';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    }
  };

  const testMarketingTelegram = async (
    eventType?: string,
    telegramOverride?: any
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/marketing/test-telegram'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ eventType, telegram: telegramOverride }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'Telegram alert delivered!', 'success');
        return { success: true, message: data.message };
      }
      showToast(data.message || data.error || 'Failed to deliver Telegram test', 'error');
      return { success: false, message: data.message || data.error || 'Failed' };
    } catch {
      showToast('Network error testing Telegram', 'error');
      return { success: false, message: 'Network error' };
    }
  };

  const fetchContactMessages = async (): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/contact-messages'), {
        headers: getAdminAuthHeaders(),
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.messages)) {
        setContactMessages(data.messages.filter((m: ContactMessage) => m && !m.isDeleted));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const updateContactMessageStatus = async (
    id: string,
    status: 'unread' | 'read' | 'replied',
    adminNotes?: string
  ): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/contact-messages/${encodeURIComponent(id)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify(adminNotes !== undefined ? { status, adminNotes } : { status }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const updatedMsg: ContactMessage | undefined = data.message;
        setContactMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? updatedMsg || { ...m, status, adminNotes: adminNotes !== undefined ? adminNotes : m.adminNotes }
              : m
          )
        );
        return true;
      }
      showToast(data?.error || 'Failed to update message status', 'error');
      return false;
    } catch {
      showToast('Network error updating message status', 'error');
      return false;
    }
  };

  const deleteContactMessage = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/contact-messages/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success !== false) {
        setContactMessages((prev) => prev.filter((m) => m.id !== id));
        showToast('Message deleted successfully', 'info');
        return true;
      }
      showToast(data?.error || 'Failed to delete message', 'error');
      return false;
    } catch {
      showToast('Network error deleting message', 'error');
      return false;
    }
  };

  const [emailLogs, setEmailLogs] = useState<EmailLogEntry[]>([]);

  // Purge any legacy browser-cached email/SMS/contact-message/customer PII caches on startup
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('uniqdrop_email_logs_cache');
        localStorage.removeItem('uniqdrop_sms_logs_cache');
        localStorage.removeItem('uniqdrop_contact_messages');
        localStorage.removeItem('uniqdrop_customers');
      }
    } catch { }
  }, []);

  const fetchEmailLogs = async () => {
    try {
      const res = await fetch(getApiUrl('/api/marketing/email-logs'), {
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.logs)) {
        setEmailLogs(data.logs);
      }
    } catch { }
  };

  const resendEmail = async (id: string): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl(`/api/marketing/email-logs/${id}/resend`), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'Email re-sent successfully!', 'success');
        fetchEmailLogs();
        return { success: true, message: data.message };
      }
      const errMsg = data.message || data.error || 'Failed to resend email';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch (err: any) {
      showToast(err?.message || 'Network error resending email', 'error');
      return { success: false, message: err?.message || 'Network error' };
    }
  };

  const clearEmailLogs = async (): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/marketing/email-logs'), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setEmailLogs([]);
        showToast('Email logs cleared', 'info');
        return true;
      }
      showToast(data?.message || data?.error || 'Failed to clear email logs', 'error');
      return false;
    } catch {
      showToast('Failed to clear email logs', 'error');
      return false;
    }
  };

  const deleteEmailLog = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/marketing/email-logs/${id}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setEmailLogs((prev) => prev.filter((l) => l.id !== id));
        showToast('Email log deleted', 'info');
        return true;
      }
      showToast(data?.message || data?.error || 'Failed to delete email log', 'error');
      return false;
    } catch {
      showToast('Failed to delete email log', 'error');
      return false;
    }
  };

  const [smsLogs, setSmsLogs] = useState<SmsLogEntry[]>([]);

  const fetchSmsLogs = async (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    try {
      const q = new URLSearchParams();
      if (params?.status) q.set('status', params.status);
      if (params?.search) q.set('search', params.search);
      if (params?.page) q.set('page', String(params.page));
      if (params?.limit) q.set('limit', String(params.limit));
      const queryStr = q.toString();
      const res = await fetch(getApiUrl(`/api/marketing/sms-logs${queryStr ? `?${queryStr}` : ''}`), {
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.logs)) {
        setSmsLogs(data.logs);
        return data;
      }
    } catch { }
    return null;
  };

  const resendSms = async (id: string): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch(getApiUrl(`/api/marketing/sms-logs/${id}/resend`), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'SMS resend initiated!', 'success');
        fetchSmsLogs();
        return { success: true, message: data.message };
      }
      const errMsg = data.message || data.error || 'Failed to resend SMS';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch (err: any) {
      showToast(err?.message || 'Network error resending SMS', 'error');
      return { success: false, message: err?.message || 'Network error' };
    }
  };

  const clearSmsLogs = async (): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl('/api/marketing/sms-logs'), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setSmsLogs([]);
        showToast('SMS logs cleared', 'info');
        return true;
      }
      showToast(data?.message || data?.error || 'Failed to clear SMS logs', 'error');
      return false;
    } catch {
      showToast('Failed to clear SMS logs', 'error');
      return false;
    }
  };

  const deleteSmsLog = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(getApiUrl(`/api/marketing/sms-logs/${id}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setSmsLogs((prev) => prev.filter((l) => l.id !== id));
        showToast('SMS log deleted', 'info');
        return true;
      }
      showToast(data?.message || data?.error || 'Failed to delete SMS log', 'error');
      return false;
    } catch {
      showToast('Failed to delete SMS log', 'error');
      return false;
    }
  };

  const unreadMessagesCount = useMemo(
    () => contactMessages.filter((m) => m.status === 'unread' && !m.isDeleted).length,
    [contactMessages]
  );

  const contextValue = useMemo(
    () => ({
      products,
      addProduct,
      updateProduct,
      adjustProductStock,
      deleteProduct,
      bulkDeleteProducts,
      categories,
      addCategory,
      updateCategory,
      deleteCategory,
      reorderCategories,
      bulkUpdateCategoryFeatured,
      banners,
      coupons,
      orders,
      settings,
      updateSettings,
      loading,
      cart,
      addToCart,
      removeFromCart,
      updateCartQuantity,
      clearCart,
      cartCount,
      cartSubtotal,
      appliedCoupon,
      applyCouponCode,
      removeCoupon,
      discountAmount,
      deliveryLocation,
      setDeliveryLocation,
      deliveryFee,
      isCartFreeDelivery,
      cartTotal,
      shippingZones,
      getShippingZoneForDistrict,
      wishlist,
      toggleWishlist,
      isInWishlist,
      filterState,
      setFilterState,
      resetFilters,
      selectedProduct,
      setSelectedProduct,
      openProductDetail,
      quickViewProduct,
      setQuickViewProduct,
      user,
      setUser,
      updateUserProfile,
      registeredUsers,
      registerUser,
      authenticateUser,
      sendVerificationCode,
      verifyVerificationCode,
      loginUser,
      logoutUser,
      requestPasswordReset,
      verifyResetToken,
      resetPasswordWithToken,
      customers,
      addCustomer,
      updateCustomer,
      deleteCustomer,
      toggleCustomerStatus,
      resetCustomerPassword,
      reviews,
      addReview,
      updateReview,
      updateReviewStatus,
      deleteReview,
      customerReviews,
      addCustomerReview,
      updateCustomerReview,
      reorderCustomerReviews,
      deleteCustomerReview,
      addBanner,
      updateBanner,
      reorderBanners,
      deleteBanner,
      isAdminLoggedIn,
      isAdminDataLoaded,
      adminUser,
      setAdminUser,
      can,
      loginAdmin,
      logoutAdmin,
      activeTab,
      setActiveTab: handleSetActiveTab,
      navigateToCategory,
      navigateToCollection,
      isCartOpen,
      setIsCartOpen,
      isAuthModalOpen,
      setIsAuthModalOpen,
      toasts,
      showToast,
      removeToast,
      refreshData,
      placeOrder,
      trackOrderQuery,
      updateOrderStatus,
      deleteOrder,
      bulkDeleteOrders,
      abandonedCheckouts,
      blockedCustomers,
      updateOrder,
      cancelOrderWithReason,
      returnOrderWithReason,
      resendOrderNotification,
      saveManualOrder,
      updateAbandonedCheckout,
      deleteAbandonedCheckout,
      sendAbandonedRecoveryEmail,
      blockCustomerPhone,
      unblockCustomerPhone,
      expenses,
      addExpense,
      updateExpense,
      deleteExpense,
      updatePaymentSettings,
      testPaymentGateway,
      paymentTransactions,
      verifyPayment,
      updateCourierSettings,
      testCourierConnection,
      courierConsignments,
      sendToCourier,
      bulkSendToCourier,
      syncCourierStatus,
      settleCourierCod,
      checkCustomerCourierSuccessRate,
      replyToReview,
      addCoupon,
      updateCoupon,
      deleteCoupon,
      autoOffers: settings.autoOffers || [],
      updateAutoOffers,
      flashSales: settings.flashSales || [],
      updateFlashSales,
      trackingSettings: settings.trackingSettings,
      updateTrackingSettings,
      testTrackingEvent,
      marketingSettings: settings.marketingSettings,
      updateMarketingSettings,
      testMarketingEmail,
      testMarketingSms,
      testMarketingTelegram,
      contactMessages,
      unreadMessagesCount,
      fetchContactMessages,
      updateContactMessageStatus,
      deleteContactMessage,
      emailLogs,
      fetchEmailLogs,
      resendEmail,
      clearEmailLogs,
      deleteEmailLog,
      testEmailTemplate,
      smsLogs,
      fetchSmsLogs,
      resendSms,
      clearSmsLogs,
      deleteSmsLog,
      guardSettings,
      updateGuardSettings,
      testFraudGuardTelegram,
      blockedIps,
      blockedDevices,
      blockedPhones,
      fraudLogs,
      blockCustomerComprehensive,
      unblockCustomerComprehensive,
      welcomePopup,
      updateWelcomePopup,
      resetWelcomePopupVersion,
      updateAboutPage,
      updateLegalPolicies,
    }),
    [
      products,
      categories,
      banners,
      coupons,
      orders,
      settings,
      loading,
      cart,
      cartCount,
      cartSubtotal,
      appliedCoupon,
      discountAmount,
      deliveryLocation,
      deliveryFee,
      isCartFreeDelivery,
      cartTotal,
      shippingZones,
      wishlist,
      filterState,
      selectedProduct,
      quickViewProduct,
      user,
      registeredUsers,
      customers,
      reviews,
      customerReviews,
      isAdminLoggedIn,
      isAdminDataLoaded,
      adminUser,
      can,
      activeTab,
      isCartOpen,
      isAuthModalOpen,
      toasts,
      abandonedCheckouts,
      blockedCustomers,
      expenses,
      paymentTransactions,
      courierConsignments,
      contactMessages,
      unreadMessagesCount,
      emailLogs,
      smsLogs,
      guardSettings,
      blockedIps,
      blockedDevices,
      blockedPhones,
      fraudLogs,
      welcomePopup,
    ]
  );

  return (
    <ShopContext.Provider value={contextValue}>
      {children}
    </ShopContext.Provider>
  );
};

export const useShop = () => {
  const context = useContext(ShopContext);
  if (!context) throw new Error('useShop must be used within a ShopProvider');
  return context;
};
