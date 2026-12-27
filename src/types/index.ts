export type OrderStatus =
  | 'Needs Review'
  | 'Pending'
  | 'Confirmed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned'
  | string;

export type PaymentMethod =
  | 'Cash on Delivery'
  | 'bKash'
  | 'Nagad'
  | 'Rocket'
  | 'SSLCommerz / Card'
  | 'Bank Transfer';

export type PaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded';

export interface ProductVariation {
  id: string;
  name: string; // e.g. "Color", "Size"
  options: string[]; // e.g. ["Black", "Silver"], ["64GB", "128GB"]
}

export interface ProductVariant {
  id: string;
  name: string; // e.g. "Space Black (128GB)" or "Red Edition"
  title?: string;
  image?: string; // thumbnail image URL
  price?: number; // custom sale price for this variant
  regularPrice?: number; // custom regular price
  costPrice?: number;
  sku?: string; // variant specific SKU code
  barcode?: string;
  stockQuantity?: number; // variant stock count
  color?: string; // optional color name
  size?: string; // optional size name
  options?: Record<string, string>; // e.g. { color: 'Black', size: 'XL' }
}

export interface Review {
  id: string;
  productId: string;
  userName: string;
  userPhone?: string;
  userEmail?: string;
  rating: number;
  comment: string;
  photos?: string[];
  date: string;
  verifiedPurchase: boolean;
  userImage?: string;
  shopReply?: string;
  repliedAt?: string;
  status: 'Approved' | 'Pending' | 'Rejected';
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface CustomerReviewImage {
  id: string;
  image: string;
  title?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  category: string;
  subcategory?: string;
  brand?: string;
  sku: string;
  barcode?: string;
  regularPrice: number;
  salePrice: number;
  costPrice?: number;
  discountPercentage: number;
  stockQuantity: number;
  lowStockThreshold: number;
  rating: number;
  reviewCount: number;
  images: string[];
  videoUrl?: string;
  shortDescription: string;
  fullDescription: string;
  features: string[];
  specifications: Record<string, string> | { key: string; value: string }[];
  variants?: ProductVariant[];
  variations?: (ProductVariation | ProductVariant)[] | any[];
  colors?: string[];
  sizes?: string[];
  attributes?: { attributeId: string; name: string; values: string[] }[];
  weightKg?: number;
  dimensions?: { length: number; width: number; height: number };
  trackStock?: boolean;
  allowBackorder?: boolean;
  relatedProductIds?: string[];
  upsellProductIds?: string[];
  productStatus?: 'active' | 'draft' | 'archived';
  isNew?: boolean;
  isTrending?: boolean;
  isBestSeller?: boolean;
  isFeatured?: boolean;
  isFlashSale?: boolean;
  isFreeDelivery?: boolean;
  isFreeShipping?: boolean;
  requireAdvanceDelivery?: boolean;
  advanceDeliveryAmount?: number;
  tags: string[];
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  createdAt: string;
  updatedAt?: string;
  displayOrder?: number;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  description?: string;
  image?: string;
  bannerUrl?: string;
  iconName?: string;
  itemCount: number;
  subcategories?: string[];
  isFeatured?: boolean;
  displayOrder?: number;
  seoTitle?: string;
  seoDescription?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedColor?: string;
  selectedSize?: string;
  selectedSpec?: string;
  selectedVariant?: ProductVariant;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  email: string;
  division?: string;
  district: string;
  thana: string;
  address: string;
  orderNotes?: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  image: string;
  price: number;
  quantity: number;
  selectedVariation?: string;
  selectedVariant?: ProductVariant;
  selectedColor?: string;
  selectedSize?: string;
}

export interface AdvancePaymentInfo {
  required: boolean;
  amount: number;
  method: 'bKash' | 'Nagad' | 'Rocket' | string;
  senderNumber: string;
  trxId: string;
  verified?: boolean;
}

export interface OrderCourierInfo {
  courierName: 'Steadfast' | 'Pathao' | 'CarryBee' | 'RedX' | 'Manual' | string;
  trackingCode?: string;
  consignmentId?: string;
  courierStatus?: string;
  assignedAt?: string;
  deliveryFeeCharged?: number;
  codAmountToCollect?: number;
  deliveryNote?: string;
}

export interface OrderTrackingMeta {
  fbp?: string;
  fbc?: string;
  eventSourceUrl?: string;
  clientIp?: string;
  userAgent?: string;
  capturedAt?: string;
}

export interface Order {
  id: string; // e.g. "UD-89234"
  customerId?: string;
  createdAt: string;
  updatedAt?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress;
  deliveryLocation: 'Inside Dhaka' | 'Outside Dhaka';
  deliveryFee: number;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentToken?: string;
  orderStatus: OrderStatus;
  trackingHistory: {
    status: OrderStatus;
    timestamp: string;
    note?: string;
  }[];
  customerNotes?: string;
  internalNotes?: string;
  advancePayment?: AdvancePaymentInfo;
  courier?: OrderCourierInfo;
  cancelReason?: string;
  returnReason?: string;
  refundReason?: string;
  fraudRisk?: {
    level: 'low' | 'medium' | 'high';
    flags: string[];
  };
  ipAddress?: string;
  deviceFingerprint?: string;
  isFlaggedFraud?: boolean;
  trackingMeta?: OrderTrackingMeta;
  capiDispatchedAt?: string;
  mobileWalletNumber?: string;
  mobileTrxId?: string;
  stockRestored?: boolean;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed' | 'free_shipping';
  discountValue: number;
  minPurchase: number;
  maxDiscount?: number | null;
  startDate?: string;
  expiryDate: string;
  usageCount: number;
  maxUsage?: number | null;
  perCustomerLimit?: number | null;
  firstOrderOnly?: boolean;
  applicableCategoryIds?: string[];
  applicableProductIds?: string[];
  excludeSaleItems?: boolean;
  revenueGenerated?: number;
  discountGiven?: number;
  isActive: boolean;
  isDeleted?: boolean;
  deletedAt?: string | null;
  updatedAt?: string;
  createdAt?: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  image: string;
  imageUrl?: string;
  mobileImageUrl?: string;
  badge?: string;
  buttonText: string;
  buttonLink: string;
  isActive: boolean;
  displayOrder: number;
  objectPosition?: string;
  position?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  totalOrders: number;
  totalSpent: number;
  status: 'Active' | 'Suspended' | 'Blocked';
  joinedDate: string;
  addresses: ShippingAddress[];
  address?: string;
  division?: string;
  district?: string;
  thana?: string;
  wishlist?: string[];
  password?: string;
  resetPasswordToken?: string;
  resetPasswordExpires?: number;
  tokenVersion?: number;
  internalNotes?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  updatedAt?: string;
}

export interface PaymentMethodLogo {
  id: string;
  name: string;
  url: string;
}

export interface StoreSettings {
  storeName: string;
  tagline?: string;
  logoUrl?: string;
  darkLogoUrl?: string;
  footerLogoUrl?: string;
  footerDescription?: string;
  faviconUrl?: string;
  paymentMethodsLogos?: PaymentMethodLogo[];
  showPaymentMethods?: boolean;
  showTopBar?: boolean;
  phone: string;
  supportPhone?: string;
  whatsapp: string;
  email: string;
  supportEmail?: string;
  address: string;
  supportAddress?: string;
  businessHours?: string;
  currencySymbol?: string; // Default: '৳'
  timeZone?: string; // Default: 'Asia/Dhaka'
  defaultLanguage?: string; // Default: 'en'
  maintenanceMode?: boolean;
  shippingFeeInsideDhaka: number;
  shippingFeeOutsideDhaka: number;
  freeShippingThreshold: number;
  announcementText: string;
  // Topbar display mode: 'standard' (announcement + phone + whatsapp + socials) or 'ticker' (pure breaking news ticker notice)
  topbarMode?: 'standard' | 'ticker';
  showBreakingNotice?: boolean;
  breakingNoticeBadgeText?: string;
  breakingNoticeBadgeGradient?: string;
  breakingNoticeIcon?: string;
  breakingNoticeText?: string;
  breakingNoticeSpeed?: 'slow' | 'normal' | 'fast' | 'superfast' | 'turbo';
  breakingNoticePulseDot?: boolean;
  breakingNoticeLink?: string;
  breakingNoticeShowOnMobile?: boolean;
  flashSaleStartTime?: string;
  flashSaleEndTime: string;
  flashSaleActive: boolean;
  flashSaleAutoHideOnExpiry?: boolean;
  flashSaleBgGradient?: string;
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  tiktokUrl: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  dangerColor?: string;
  topbarBgColor?: string;
  topbarTextColor?: string;
  headerBgColor?: string;
  headerTextColor?: string;
  footerBgColor?: string;
  footerTextColor?: string;
  pageBgColor?: string;
  cardBgColor?: string;
  borderColor?: string;
  textColor?: string;
  textMutedColor?: string;
  buttonStyle?: 'rounded' | 'square' | 'pill';
  headerStyle?: 'default' | 'minimal' | 'centered';
  footerStyle?: 'default' | 'compact';
  advanceDeliveryAmount?: number;
  enableAdvanceDeliveryGlobally?: boolean;
  advanceDeliveryInstruction?: string;
  advancePaymentBkashNumber?: string;
  advancePaymentNagadNumber?: string;
  advancePaymentRocketNumber?: string;
  featureToggles?: {
    guestCheckout?: boolean;
    customerRegistration?: boolean;
    wishlist?: boolean;
    productReviews?: boolean;
    cashOnDelivery?: boolean;
    onlinePayment?: boolean;
    orderTracking?: boolean;
    whatsappOrderButton?: boolean;
    buyNowButton?: boolean;
    lowStockLabel?: boolean;
    liveChatButton?: boolean;
  };
  checkoutSettings?: {
    requireEmail?: boolean;
    phoneRuleDigits?: number; // 11
    orderNotesEnabled?: boolean;
    minOrderAmount?: number;
    maxQuantityPerProduct?: number;
    termsCheckbox?: boolean;
    thankYouMessage?: string;
  };
  appearanceSettings?: {
    homepageSectionsOrder?: string[];
    showHeroBanner?: boolean;
    showTrustFeatures?: boolean;
    showFlashSale?: boolean;
    showCategories?: boolean;
    showReviews?: boolean;
    aboutPage?: AboutPageSettings;
    [key: string]: any;
  };
  seoSettings?: {
    defaultMetaTitle?: string;
    defaultMetaDescription?: string;
    socialShareImage?: string;
  };
  legalPolicies?: {
    replacementPolicy?: string;
    shippingPolicy?: string;
    privacyPolicy?: string;
    termsAndConditions?: string;
    refundPolicy?: string;
    returnRefundPolicy?: string;
    aboutPage?: AboutPageSettings;
  };
  notificationSettings?: {
    orderPlacedEmail?: boolean;
    orderConfirmedEmail?: boolean;
    orderShippedEmail?: boolean;
    orderPlacedSms?: boolean;
    orderConfirmedSms?: boolean;
    telegramAlertsEnabled?: boolean;
    telegramChatId?: string;
    adminNotifications?: any[];
  };
  paymentSettings?: PaymentSettings;
  courierSettings?: CourierSettings;
  trackingSettings?: TrackingSettings;
  marketingSettings?: MarketingSettings;
  autoOffers?: AutoOffer[];
  flashSales?: FlashSale[];
  reviewSettings?: ReviewSettings;
  aboutPage?: AboutPageSettings;
  liveChat?: LiveChatSettings;
  welcomePopup?: WelcomePopupSettings;
  adminProfile?: AdminProfile;
  adminPassword?: string;
}

export interface LiveChatSettings {
  enabled: boolean;
  position?: 'bottom-right' | 'bottom-left';
  showGreetingPopup?: boolean;
  greetingMessage?: string;
  themeColor?: string;
  whatsapp: {
    enabled: boolean;
    phoneNumber: string;
    prefilledMessage?: string;
  };
  phoneCall: {
    enabled: boolean;
    phoneNumber: string;
    label?: string;
  };
  messenger: {
    enabled: boolean;
    pageUrlOrUsername: string;
  };
}

export const DEFAULT_LIVE_CHAT_SETTINGS: LiveChatSettings = {
  enabled: true,
  position: 'bottom-right',
  showGreetingPopup: true,
  greetingMessage: 'সাহায্য লাগবে?',
  themeColor: '#0160FD',
  whatsapp: {
    enabled: true,
    phoneNumber: '',
    prefilledMessage: 'Hello UniqDrop! I have a question about a product.',
  },
  phoneCall: {
    enabled: true,
    phoneNumber: '',
    label: 'Call Direct Support',
  },
  messenger: {
    enabled: true,
    pageUrlOrUsername: '',
  },
};

export type WelcomePopupType = 'offer_card' | 'banner_image' | 'notice_image' | 'custom';
export type WelcomePopupBannerMode = 'full' | 'with_content';
export type WelcomePopupFrequency = 'first_visit_only' | 'once_per_session' | 'every_hours' | 'every_load';
export type WelcomePopupPages = 'home_only' | 'all_pages';
export type WelcomePopupDevices = 'all' | 'desktop_only' | 'mobile_only';
export type WelcomePopupAnimation = 'scale-up' | 'fade' | 'slide-up' | 'bounce';
export type WelcomePopupRadius = 'none' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'full';
export type WelcomePopupButton = 'solid' | 'gradient' | 'outline';
export type WelcomePopupSize = 'sm' | 'md' | 'lg';

export interface WelcomePopupProductItem {
  id: string;
  image: string;
  title?: string;
  link?: string;
  badge?: string;
}

export interface WelcomePopupStyling {
  accentColor: string; // e.g. '#0160FD'
  buttonStyle: WelcomePopupButton;
  borderRadius: WelcomePopupRadius;
  overlayOpacity: number; // 20 to 90
  animationType: WelcomePopupAnimation;
  size: WelcomePopupSize;
}

export interface WelcomePopupTimer {
  durationSeconds: number; // default 8
  delaySeconds: number; // default 1.5
  showProgressBar: boolean; // default true
}

export interface WelcomePopupRules {
  frequency: WelcomePopupFrequency;
  hoursInterval?: number; // e.g. 24
  targetPages: WelcomePopupPages;
  targetDevices: WelcomePopupDevices;
  startDate?: string | null;
  endDate?: string | null;
}

export interface WelcomePopupSettings {
  id: string;
  isEnabled: boolean;
  popupType: WelcomePopupType;
  version: number;
  // Content & Text
  icon?: string;
  badge?: string;
  headline: string;
  highlightText?: string;
  subtext?: string;
  footerNote?: string;
  ctaText?: string;
  ctaLink?: string;
  ctaSubtext?: string;
  secondaryCtaText?: string;
  secondaryCtaLink?: string;
  // Media for Banner & Notice
  bannerImage?: string;
  bannerAlt?: string;
  bannerFit?: 'cover' | 'contain';
  bannerLink?: string;
  bannerMode?: WelcomePopupBannerMode;
  showDontShowAgain?: boolean;
  dontShowAgainText?: string;
  dontShowAgainBgColor?: string;
  dontShowAgainHours?: number;
  // Product grid up to 6 items
  productGrid: WelcomePopupProductItem[];
  styling: WelcomePopupStyling;
  timer: WelcomePopupTimer;
  rules: WelcomePopupRules;
  updatedAt?: string;
}

export const DEFAULT_WELCOME_POPUP_SETTINGS: WelcomePopupSettings = {
  id: 'default',
  isEnabled: true,
  popupType: 'offer_card',
  version: 1,
  icon: 'gift',
  badge: '✨ কম্বো অফার',
  headline: 'নিজের কম্বো বানান',
  highlightText: '৳৫০০ ছাড়',
  subtext: 'যেকোনো ৫টি পণ্য একসাথে নিলেই',
  footerNote: '',
  ctaText: 'পণ্য বেছে নিন',
  ctaLink: '/shop',
  bannerImage: '',
  bannerAlt: 'Special Store Offer',
  bannerFit: 'cover',
  bannerLink: '',
  bannerMode: 'full',
  showDontShowAgain: true,
  dontShowAgainText: "Don't show again",
  dontShowAgainBgColor: '#f97316',
  dontShowAgainHours: 1,
  productGrid: [
    {
      id: 'prod-item-1',
      image: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=360&q=80',
      title: 'Smart Watch Ultra',
      link: '/shop',
    },
    {
      id: 'prod-item-2',
      image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=360&q=80',
      title: 'Wireless Headphone',
      link: '/shop',
    },
    {
      id: 'prod-item-3',
      image: 'https://images.unsplash.com/photo-1572569511254-d8f925fe2cbb?auto=format&fit=crop&w=360&q=80',
      title: 'Type-C Fast Cable',
      link: '/shop',
    },
    {
      id: 'prod-item-4',
      image: 'https://images.unsplash.com/photo-1609081219090-a6d8173087ec?auto=format&fit=crop&w=360&q=80',
      title: 'Fast Charger 35W',
      link: '/shop',
    },
    {
      id: 'prod-item-5',
      image: 'https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=360&q=80',
      title: 'Mobile Gaming Trigger',
      link: '/shop',
    },
    {
      id: 'prod-item-6',
      image: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=360&q=80',
      title: 'Phone Cooler Fan',
      link: '/shop',
    },
  ],
  styling: {
    accentColor: '#0160FD',
    buttonStyle: 'solid',
    borderRadius: '2xl',
    overlayOpacity: 50,
    animationType: 'scale-up',
    size: 'md',
  },
  timer: {
    durationSeconds: 8,
    delaySeconds: 1.5,
    showProgressBar: true,
  },
  rules: {
    frequency: 'first_visit_only',
    hoursInterval: 24,
    targetPages: 'home_only',
    targetDevices: 'all',
    startDate: null,
    endDate: null,
  },
};

export interface AboutPageFeature {
  id: string;
  icon: 'shield' | 'diamond' | 'truck' | string;
  title: string;
  subtitle: string;
}

export interface AboutPageTrustItem {
  id: string;
  icon: string;
  label: string;
}

export interface AboutPageStat {
  id: string;
  value: string;
  label: string;
}

export interface AboutPageStep {
  id: string;
  title: string;
  subtitle: string;
}

export type AboutPageSectionKey = 'hero' | 'trustBar' | 'story' | 'whyChoose' | 'steps' | 'promise' | 'cta';

export type AboutPageSectionVisibility = Partial<Record<AboutPageSectionKey, boolean>>;

export interface AboutPageSettings {
  /** Per-section show/hide switches (missing key = visible). */
  sections?: AboutPageSectionVisibility;

  heroBadge?: string;
  heroTitle?: string;
  heroHighlightText?: string;
  heroSubtitle?: string;
  heroBtnText?: string;
  heroImage?: string;

  trustItems?: AboutPageTrustItem[];

  storyBadge?: string;
  storyTitle?: string;
  storyHighlightText?: string;
  storyParagraph?: string;
  storyImage?: string;
  storyStats?: AboutPageStat[];

  whyChooseBadge?: string;
  whyChooseTitle?: string;
  whyChooseHighlightText?: string;
  features?: AboutPageFeature[];

  stepsBadge?: string;
  stepsTitle?: string;
  steps?: AboutPageStep[];

  promiseBadge?: string;
  promiseTitle?: string;
  promiseDescription?: string;
  promiseItems?: string[];
  promiseIcon?: string;

  ctaTitle?: string;
  ctaSubtitle?: string;
  ctaBtnText?: string;
}

export interface AdminProfile {
  id?: string;
  name: string;
  email: string;
  phone?: string;
  role?: string;
  roleId?: string;
  hierarchyLevel?: number;
  isSuperAdmin?: boolean;
  designation?: string;
  avatarUrl?: string;
  permissions?: StaffPermissions;
  mustChangePassword?: boolean;
  lastActive?: string;
  updatedAt?: string;
}

export type StaffRole =
  | 'Super Admin'
  | 'Owner'
  | 'Admin'
  | 'Manager'
  | 'Order Handler'
  | 'Inventory Manager'
  | 'Inventory Staff'
  | 'Marketing'
  | 'Support'
  | string;

export type StaffStatus = 'Active' | 'Inactive' | 'Suspended' | 'Disabled';

export interface StaffPermissionAction {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
}

export type StaffPermissions = Record<string, StaffPermissionAction>;

export interface RoleDefinition {
  id: string;
  name: string;
  slug: string;
  description?: string;
  color?: 'purple' | 'danger' | 'info' | 'warning' | 'success' | 'neutral' | string;
  hierarchyLevel: number;
  isSystem?: boolean;
  isProtected?: boolean;
  permissions: StaffPermissions;
  staffCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRole;
  roleId?: string;
  hierarchyLevel?: number;
  status: StaffStatus;
  permissions: StaffPermissions;
  customPermissions?: StaffPermissions | null;
  lastLogin?: string;
  lastActive?: string;
  tokenVersion?: number;
  mustChangePassword?: boolean;
  inviteStatus?: 'pending' | 'accepted';
  invitedAt?: string;
  invitedBy?: string;
  password?: string;
  passwordHash?: string;
  avatarUrl?: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted?: boolean;
}

export interface StaffSession {
  id: string;
  staffId: string;
  tokenHash: string;
  tokenVersion: number;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  revokedAt?: string;
  revokedReason?: string;
}

export interface ActivityLog {
  id: string;
  staffId?: string;
  staffName: string;
  role?: string;
  action: string;
  actionType?: string;
  module: string;
  targetType?: string;
  targetId?: string;
  details?: string | Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

export interface FilterOptions {
  category: string;
  subcategory?: string;
  priceRange: [number, number];
  sortBy: 'default' | 'newest' | 'price-low' | 'price-high' | 'popular' | 'rating' | 'discount';
  onlyInStock: boolean;
  onlyTrending: boolean;
  onlyBestSeller: boolean;
  onlyFlashSale: boolean;
  searchQuery: string;
}

export interface AttributeValue {
  id: string;
  label: string;
  value: string;
  colorCode?: string;
}

export interface BrandItem {
  id: string;
  name: string;
  logoUrl?: string;
  origin?: string;
  description?: string;
  website?: string;
  isOfficial?: boolean;
}

export interface ProductAttribute {
  id: string;
  name: string;
  slug: string;
  type: 'button' | 'color' | 'select' | 'radio';
  values: AttributeValue[];
  isActive: boolean;
  displayOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShippingZone {
  id: string;
  name: string;
  code: string;
  rate: number;
  freeShippingThreshold: number;
  estimatedDeliveryDays: string;
  codAvailable: boolean;
  extraKgRate?: number;
  districts: string[];
  isActive: boolean;
  displayOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  variantId?: string;
  variantTitle?: string;
  changeQty: number;
  balanceQty: number;
  reason: 'manual_adjustment' | 'order_placed' | 'order_cancelled' | 'restock' | 'damaged' | 'return';
  note?: string;
  staffName?: string;
  createdAt: string;
}

export interface AbandonedCheckout {
  id: string; // e.g. "AB-10293"
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress?: Partial<ShippingAddress>;
  items: OrderItem[];
  subtotal: number;
  discountAmount?: number;
  totalAmount: number;
  deliveryLocation?: 'Inside Dhaka' | 'Outside Dhaka';
  status: 'Abandoned' | 'Contacted' | 'Converted' | 'Dismissed';
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BlockedCustomer {
  id: string;
  phone: string;
  name?: string;
  customerName?: string;
  reason: string;
  blockedBy?: string;
  createdAt: string;
}

export interface GuardSettings {
  isEnabled: boolean; // Master switch
  ipBlockEnabled: boolean;
  autoBlockIpOnCancel: boolean;
  phoneBlacklistEnabled: boolean;
  fakeNumberDetectionEnabled: boolean;
  deviceFingerprintBlockEnabled: boolean;
  velocityLimitEnabled: boolean;
  velocityMaxOrders: number; // Max orders allowed in window (e.g. 3)
  velocityWindowMinutes: number; // Time window in minutes (e.g. 15)
  duplicateOrderDetectionEnabled: boolean;
  duplicateWindowHours: number; // Same phone + same product window in hours (e.g. 24)
  // Feature 1: Customer History Check
  customerHistoryCheckEnabled: boolean;
  customerHistoryThreshold: number; // e.g. 2
  customerHistoryAction: 'needs_review' | 'require_advance' | 'block';
  // Feature 2: COD Limit for New Customers
  codLimitForNewCustomersEnabled: boolean;
  maxCodAmountForNewCustomers: number; // default 2000 BDT
  codLimitAction: 'require_advance' | 'needs_review' | 'block';
  // Feature 3: Telegram Alert for Fraud & Needs Review Orders
  telegramAlertsEnabled: boolean;
  telegramBotToken?: string;
  hasTelegramBotToken?: boolean;
  telegramChatId?: string;
  updatedAt?: string;
}

export const DEFAULT_GUARD_SETTINGS: GuardSettings = {
  isEnabled: true,
  ipBlockEnabled: true,
  autoBlockIpOnCancel: false,
  phoneBlacklistEnabled: true,
  fakeNumberDetectionEnabled: true,
  deviceFingerprintBlockEnabled: true,
  velocityLimitEnabled: true,
  velocityMaxOrders: 3,
  velocityWindowMinutes: 15,
  duplicateOrderDetectionEnabled: true,
  duplicateWindowHours: 24,
  customerHistoryCheckEnabled: true,
  customerHistoryThreshold: 2,
  customerHistoryAction: 'needs_review',
  codLimitForNewCustomersEnabled: true,
  maxCodAmountForNewCustomers: 2000,
  codLimitAction: 'needs_review',
  telegramAlertsEnabled: true,
  telegramBotToken: '',
  hasTelegramBotToken: false,
  telegramChatId: '',
};

export interface BlockedIp {
  id: string;
  ipAddress: string;
  reason: string;
  createdAt: string;
  createdBy?: string;
}

export interface BlockedDevice {
  id: string;
  fingerprintHash: string;
  deviceInfo?: string;
  reason: string;
  createdAt: string;
  createdBy?: string;
}

export interface BlockedPhone {
  id: string;
  phone: string; // Normalized 11 digits: 01XXXXXXXXX
  reason: string;
  createdAt: string;
  createdBy?: string;
}

export type FraudGuardType =
  | 'ip_block'
  | 'phone_blacklist'
  | 'fake_number'
  | 'device_block'
  | 'velocity_limit'
  | 'duplicate_order'
  | 'customer_history'
  | 'cod_limit_new_customer'
  | 'system_failsafe';

export type FraudAction = 'blocked' | 'needs_review';

export interface FraudLog {
  id: string;
  createdAt: string;
  guardType: FraudGuardType;
  action: FraudAction;
  maskedPhone?: string;
  phoneHash?: string;
  ipHash?: string;
  deviceHash?: string;
  reason: string;
  orderId?: string;
  metadata?: Record<string, any>;
}

export interface FraudEvaluationResult {
  isBlocked: boolean;
  needsReview: boolean;
  requireAdvancePayment?: boolean;
  guardType?: FraudGuardType;
  reason?: string;
  publicMessage?: string;
  riskFlags: string[];
}

export interface PaymentSettings {
  cod: {
    enabled: boolean;
    allowedZones: string[];
    minOrderAmount?: number;
    maxOrderAmount?: number;
    requireAdvanceFee: boolean;
    advanceFeeAmount?: number;
  };
  bkash: {
    enabled: boolean;
    mode: 'manual' | 'api';
    merchantNumber: string;
    accountType: 'personal' | 'agent' | 'merchant';
    instruction: string;
    appKey?: string;
    appSecret?: string;
    username?: string;
    password?: string;
    isSandbox: boolean;
    extraFeePercent: number;
  };
  nagad: {
    enabled: boolean;
    mode: 'manual' | 'api';
    merchantNumber: string;
    accountType: 'personal' | 'merchant';
    instruction: string;
    merchantId?: string;
    publicKey?: string;
    privateKey?: string;
    isSandbox: boolean;
    extraFeePercent: number;
  };
  rocket: {
    enabled: boolean;
    merchantNumber: string;
    instruction: string;
    extraFeePercent: number;
  };
  sslcommerz: {
    enabled: boolean;
    storeId: string;
    storePassword?: string;
    isSandbox: boolean;
    ipnUrl?: string;
    extraFeePercent: number;
  };
}

export interface PaymentTransaction {
  id: string;
  orderId: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: string;
  amount: number;
  trxId?: string;
  senderNumber?: string;
  status: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
  verifiedBy?: string;
  verifiedAt?: string;
  gatewayReference?: string;
  refundAmount?: number;
  refundReason?: string;
  refundedAt?: string;
  notes?: string;
  createdAt: string;
}

export interface CourierSettings {
  defaultCourier: 'Steadfast' | 'Pathao' | 'CarryBee' | 'RedX' | 'Manual' | string;
  webhookSecret?: string;
  pickupAddress: {
    senderName: string;
    senderPhone: string;
    pickupAddress: string;
    pickupCity: string;
  };
  steadfast: {
    enabled: boolean;
    apiKey: string;
    secretKey: string;
    baseUrl?: string;
    isSandbox: boolean;
  };
  pathao: {
    enabled: boolean;
    apiKey: string;
    apiSecret: string;
    clientId?: string;
    clientSecret?: string;
    username?: string;
    password?: string;
    storeId: string;
    baseUrl?: string;
    isSandbox: boolean;
  };
  carrybee: {
    enabled: boolean;
    clientId: string;
    clientSecret: string;
    clientContext?: string;
    storeId?: string;
    baseUrl?: string;
    isSandbox: boolean;
  };
  redx: {
    enabled: boolean;
    apiToken: string;
    pickupStoreId?: string;
    baseUrl?: string;
    isSandbox: boolean;
  };
}

export interface CourierConsignment {
  id: string;
  orderId: string;
  courierName: string;
  consignmentId?: string;
  trackingCode?: string;
  trackingUrl?: string;
  codAmount: number;
  deliveryCharge: number;
  courierStatus: 'Created' | 'In Transit' | 'Delivered' | 'Cancelled' | 'Returned';
  settlementStatus: 'Unsettled' | 'Settled';
  settledAt?: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  district?: string;
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AutoOffer {
  id: string;
  title: string;
  type?: 'threshold_discount' | 'free_shipping' | 'buy_x_get_y' | 'percentage' | 'fixed';
  discountType?: 'percentage' | 'fixed' | 'free_shipping';
  minSpend?: number;
  minItems?: number;
  discountPercent?: number;
  discountValue?: number;
  discountAmount?: number;
  maxDiscount?: number;
  buyQuantity?: number;
  getQuantity?: number;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  createdAt?: string;
}

export interface FlashSale {
  id: string;
  title: string;
  productIds: string[];
  discountPercent?: number;
  discountPercentage?: number;
  discountPrice?: Record<string, number>;
  startTime: string;
  endTime: string;
  isActive: boolean;
  bannerText?: string;
}

export interface ReviewSettings {
  autoApprove: boolean;
  requireVerifiedPurchase: boolean;
  profanityFilterEnabled: boolean;
  bannedWords?: string[];
}

export interface TrackingSettings {
  metaPixel: {
    enabled: boolean;
    pixelId: string;
    testEventCode?: string;
  };
  metaCapi: {
    enabled: boolean;
    pixelId: string;
    accessToken?: string;
    testEventCode?: string;
  };
  tiktokPixel?: {
    enabled: boolean;
    pixelId: string;
    testEventCode?: string;
  };
  googleAnalytics: {
    enabled: boolean;
    measurementId: string;
  };
  googleTagManager: {
    enabled: boolean;
    containerId: string;
  };
  customScripts: {
    headerScript: string;
    footerScript: string;
  };
  cookieConsent?: {
    enabled: boolean;
    bannerText: string;
  };
}

export interface EmailTemplateConfig {
  subject: string;
  body: string;
  enabled?: boolean;
  accentColor?: string;
  heading?: string;
  greeting?: string;
  buttonText?: string;
  buttonUrl?: string;
  footerNote?: string;
}

export interface EmailBrandingSettings {
  logoUrl?: string;
  brandColor?: string;
  storeName?: string;
  footerText?: string;
  footerAddress?: string;
  supportEmail?: string;
  supportPhone?: string;
  socialLinks?: {
    facebook?: string;
    instagram?: string;
    whatsapp?: string;
    youtube?: string;
    tiktok?: string;
  };
}

export interface MarketingSettings {
  smtp: {
    enabled?: boolean;
    enabledProviders?: {
      smtp?: boolean;
      brevo?: boolean;
      resend?: boolean;
    };
    provider?: 'smtp' | 'brevo' | 'resend';
    apiKey?: string;
    brevoApiKey?: string;
    resendApiKey?: string;
    host: string;
    port: number;
    encryption?: 'none' | 'starttls' | 'ssl';
    user: string;
    pass?: string;
    fromEmail: string;
    fromName: string;
    replyTo?: string;
    adminEmail?: string;
    secure: boolean;
  };
  sms: SmsGatewaySettings;
  telegram: {
    enabled: boolean;
    botToken?: string;
    chatId: string;
    topicId?: string;
    notifyOnOrder: boolean;
    notifyOnPayment: boolean;
    notifyOnLowStock: boolean;
    notifyOnFailedCourier: boolean;
    notifyOnNewReview: boolean;
    notifyOnFraudRisk: boolean;
    notifyOnCustomerRegistration?: boolean;
  };
  emailBranding?: EmailBrandingSettings;
  emailTemplates?: Record<string, EmailTemplateConfig>;
  smsTemplates?: {
    orderPlaced?: { body: string; enabled?: boolean };
    orderConfirmed?: { body: string; enabled?: boolean };
    orderConfirmation?: { body: string; enabled?: boolean };
    orderShipped?: { body: string; enabled?: boolean };
    [key: string]: { body: string; enabled?: boolean } | undefined;
  };
  emailLogs?: EmailLogEntry[];
  smsLogs?: SmsLogEntry[];
  smsLogsClearedAt?: number;
  clearSecrets?: string[];
}

export interface SmsGatewaySettings {
  provider: 'BulkSMSBD' | 'Greenweb' | 'AlphaNet' | 'Onnorokom' | 'Custom';
  apiKey?: string;
  apiSecret?: string;
  senderId: string;
  apiUrl?: string;
  enabled: boolean;
  balance?: number;
  httpMethod?: 'GET' | 'POST';
  bodyType?: 'form' | 'json' | 'url-params';
  authType?: 'param' | 'bearer' | 'basic' | 'header';
  customHeaderName?: string;
  apiKeyParam?: string;
  senderIdParam?: string;
  phoneParam?: string;
  messageParam?: string;
  unicodeParam?: string;
  phoneFormat?: '8801' | '01' | '+8801';
  extraParams?: Record<string, string> | string;
  successCondition?: {
    type: 'http_2xx' | 'text_contains' | 'json_field';
    expectedText?: string;
    jsonField?: string;
    expectedValue?: string;
  };
  dailyLimit?: number;
}

export interface SmsLogEntry {
  id: string;
  orderId?: string;
  phone: string;
  templateKey: string;
  message: string;
  status: 'sent' | 'failed' | 'simulated' | 'retrying' | 'pending';
  provider?: string;
  providerResponse?: string;
  httpStatus?: number;
  attempts: number;
  maxAttempts: number;
  error?: string;
  createdAt: string;
  sentAt?: string;
  failedAt?: string;
  requestPreview?: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    payloadMasked?: any;
  };
}

export interface EmailLogEntry {
  id: string;
  to: string;
  subject: string;
  template: string;
  status: 'sent' | 'failed' | 'retrying' | 'pending';
  error?: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  sentAt?: string;
  failedAt?: string;
  html?: string;
  replyTo?: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'unread' | 'read' | 'replied';
  createdAt: string;
  updatedAt?: string;
  repliedAt?: string;
  adminNotes?: string;
  isDeleted?: boolean;
}

export interface Expense {
  id: string;
  date: string;
  category: string;
  amount: number;
  note?: string;
  paymentMethod?: 'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer' | 'Card' | string;
  recordedBy?: string;
  receiptUrl?: string;
  isDeleted?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminNotification {
  id: string;
  type: 'order' | 'stock' | 'message' | 'review' | 'courier' | 'system';
  title: string;
  subtitle: string;
  time: string;
  isRead: boolean;
  link?: string;
  targetId?: string;
  metadata?: Record<string, any>;
}

