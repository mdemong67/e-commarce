import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { uploadImageToCdn } from '../../utils/imageUpload';
import { validateBrandIdentityFields } from '../../utils/brandValidation';
import {
  validateTopbarSettings,
  safeGradientOrFallback,
  DEFAULT_BADGE_GRADIENT,
} from '../../utils/topbarValidation';
import {
  validateSocialMediaLinks,
  sanitizeOptionalSocialUrl,
  SOCIAL_LINK_KEYS,
  SocialLinkKey,
} from '../../utils/socialValidation';
import {
  validateAdvanceDeliverySettings,
  DEFAULT_ADVANCE_DELIVERY_AMOUNT,
  MAX_ADVANCE_DELIVERY_AMOUNT,
  MAX_ADVANCE_INSTRUCTION_LENGTH,
  DEFAULT_ADVANCE_DELIVERY_INSTRUCTION,
  getConfiguredAdvanceWallets,
} from '../../utils/advanceDeliveryValidation';
import {
  validateFlashSaleSettings,
  validateFlashSaleGradient,
  safeFlashSaleGradientOrFallback,
  evaluateFlashSaleLifecycle,
  DEFAULT_FLASH_SALE_GRADIENT,
  MAX_FLASH_GRADIENT_LENGTH,
} from '../../utils/flashSaleValidation';
import { BKashLogo, NagadLogo, RocketLogo } from '../common/PaymentIcons';
import {
  THEME_COLOR_KEYS,
  DEFAULT_THEME_COLORS,
  ThemeColorKey,
  validateThemeColorFields,
  safeHexOrFallback,
  normalizeHexColor,
  getContrastRatio,
} from '../../utils/themeValidation';
import { initialSettings } from '../../data/initialData';
import { PaymentMethodLogo, DEFAULT_LIVE_CHAT_SETTINGS } from '../../types';
import { TickerMarquee } from '../common/TickerMarquee';
import {
  Settings,
  Store,
  Phone,
  MessageSquare,
  MessageCircle,
  Mail,
  MapPin,
  Truck,
  Flame,
  Zap,
  Globe,
  Save,
  RefreshCw,
  Palette,
  Gift,
  Sparkles,
  Upload,
  Image as ImageIcon,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  SlidersHorizontal,
  Menu,
  X,
  CreditCard,
  Plus,
  RotateCcw,
  Check,
  Loader2,
  PanelTop,
  Eye,
  Instagram,
  Radio,
  Megaphone,
  Ban,
  Smile,
  Copy,
  Trash2,
} from 'lucide-react';
import { FraudGuardManager } from './FraudGuardManager';
import { LiveChatManager } from './LiveChatManager';
import { WelcomePopupManager } from './WelcomePopupManager';

type SettingsTabId = 'general' | 'theme' | 'topbar' | 'social' | 'fraud-guard' | 'live-chat' | 'welcome-popup' | 'advance' | 'flash';

export interface SettingsManagerProps {
  initialTab?: string;
}

const SLUG_TO_SETTINGS_TAB: Record<string, SettingsTabId> = {
  general: 'general',
  brand: 'general',
  store: 'general',
  theme: 'theme',
  appearance: 'theme',
  colors: 'theme',
  topbar: 'topbar',
  'top-bar': 'topbar',
  'website-topbar': 'topbar',
  websitetopbar: 'topbar',
  announcement: 'topbar',
  advance: 'advance',
  delivery: 'advance',
  'advance-delivery': 'advance',
  social: 'social',
  'fraud-guard': 'fraud-guard',
  fraudguard: 'fraud-guard',
  'fake-order-guard': 'fraud-guard',
  fakeorderguard: 'fraud-guard',
  guard: 'fraud-guard',
  fraud: 'fraud-guard',
  'live-chat': 'live-chat',
  livechat: 'live-chat',
  chat: 'live-chat',
  'welcome-popup': 'welcome-popup',
  welcomepopup: 'welcome-popup',
  welcome: 'welcome-popup',
  popup: 'welcome-popup',
  modal: 'welcome-popup',
  flash: 'flash',
  sale: 'flash',
  offers: 'flash',
};

const resolveSettingsTab = (candidate?: string | null): SettingsTabId | null => {
  if (!candidate) return null;
  const clean = candidate.trim().toLowerCase();
  return SLUG_TO_SETTINGS_TAB[clean] || null;
};

const getInitialSettingsTab = (propInitialTab?: string): SettingsTabId => {
  // 1. Check direct prop from router
  const fromProp = resolveSettingsTab(propInitialTab);
  if (fromProp) return fromProp;

  if (typeof window !== 'undefined') {
    try {
      // 2. Check URL pathname /uniqdrop-admin/settings/<slug>
      const pathname = window.location.pathname;
      const settingsPrefix = '/uniqdrop-admin/settings';
      if (pathname.includes(settingsPrefix)) {
        const after = pathname.slice(pathname.indexOf(settingsPrefix) + settingsPrefix.length).replace(/^\/+/, '');
        const slug = after.split('/')[0];
        const fromPath = resolveSettingsTab(slug);
        if (fromPath) return fromPath;
      }

      // 3. Check URL query parameters ?tab=... or ?section=... or ?subtab=...
      const searchParams = new URLSearchParams(window.location.search);
      const fromQuery = resolveSettingsTab(
        searchParams.get('tab') || searchParams.get('section') || searchParams.get('subtab')
      );
      if (fromQuery) return fromQuery;

      // 4. Check sessionStorage (active subtab for this session only — resets on logout/new session)
      const fromSession = resolveSettingsTab(sessionStorage.getItem('uniqdrop_settings_active_tab'));
      if (fromSession) return fromSession;
    } catch { }
  }

  return 'general';
};

export interface FlashSaleGradientPreset {
  id: string;
  name: string;
  tag: string;
  category: 'brand' | 'campaign';
  gradient: string;
  stops: [string, string, string];
}

const FLASH_SALE_GRADIENT_PRESETS: FlashSaleGradientPreset[] = [
  // 1. BRAND SIGNATURE (UniqDrop Electric Blue & Minimal Obsidian)
  {
    id: 'uniqdrop-electric',
    name: 'UniqDrop Electric Cobalt',
    tag: 'Official Signature',
    category: 'brand',
    gradient: 'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)',
    stops: ['#0160FD', '#0052d4', '#002280'],
  },
  {
    id: 'cyber-midnight',
    name: 'Cyber Midnight Obsidian',
    tag: 'Minimal Dark Luxe',
    category: 'brand',
    gradient: 'linear-gradient(135deg, #090e17 0%, #0160FD 65%, #38bdf8 100%)',
    stops: ['#090e17', '#0160FD', '#38bdf8'],
  },
  {
    id: 'royal-azure-luxe',
    name: 'Royal Azure Luxe',
    tag: 'Pure Royal Luxe',
    category: 'brand',
    gradient: 'linear-gradient(135deg, #0c2454 0%, #0160FD 50%, #60a5fa 100%)',
    stops: ['#0c2454', '#0160FD', '#60a5fa'],
  },
  {
    id: 'neon-ice-cyan',
    name: 'Neon Ice Cyan',
    tag: 'High Contrast Clean',
    category: 'brand',
    gradient: 'linear-gradient(135deg, #0052d4 0%, #0284c7 50%, #06b6d4 100%)',
    stops: ['#0052d4', '#0284c7', '#06b6d4'],
  },
  {
    id: 'indigo-velvet',
    name: 'Indigo Velvet Glow',
    tag: 'Deep Tech Atmosphere',
    category: 'brand',
    gradient: 'linear-gradient(135deg, #0b1120 0%, #312e81 50%, #0160FD 100%)',
    stops: ['#0b1120', '#312e81', '#0160FD'],
  },
  {
    id: 'oceanic-neo-cobalt',
    name: 'Oceanic Neo Cobalt',
    tag: 'Vibrant Aqua Luxe',
    category: 'brand',
    gradient: 'linear-gradient(135deg, #022b69 0%, #0160FD 50%, #00e5ff 100%)',
    stops: ['#022b69', '#0160FD', '#00e5ff'],
  },

  // 2. CAMPAIGN & FESTIVAL (High Urgency)
  {
    id: 'sunset-blaze',
    name: 'Sunset Blaze',
    tag: 'Mega Deal Flame',
    category: 'campaign',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 50%, #e11d48 100%)',
    stops: ['#f59e0b', '#ea580c', '#e11d48'],
  },
  {
    id: 'crimson-ruby',
    name: 'Crimson Velvet',
    tag: 'Hot Deal / Velvet',
    category: 'campaign',
    gradient: 'linear-gradient(135deg, #881337 0%, #be123c 50%, #e11d48 100%)',
    stops: ['#881337', '#be123c', '#e11d48'],
  },
  {
    id: 'cyber-amethyst',
    name: 'Cyber Neon Amethyst',
    tag: 'Black Friday / Cyber',
    category: 'campaign',
    gradient: 'linear-gradient(135deg, #1e0836 0%, #7c3aed 52%, #ec4899 100%)',
    stops: ['#1e0836', '#7c3aed', '#ec4899'],
  },
  {
    id: 'golden-obsidian',
    name: 'Golden Obsidian VIP',
    tag: '24K VIP Edition',
    category: 'campaign',
    gradient: 'linear-gradient(135deg, #09090b 0%, #78350f 50%, #d97706 100%)',
    stops: ['#09090b', '#78350f', '#d97706'],
  },
  {
    id: 'festive-imperial-gold',
    name: 'Festive Imperial Gold',
    tag: 'Eid & Festive Gala',
    category: 'campaign',
    gradient: 'linear-gradient(135deg, #5b2203 0%, #d97706 48%, #facc15 100%)',
    stops: ['#5b2203', '#d97706', '#facc15'],
  },
  {
    id: 'aurora-emerald',
    name: 'Aurora Emerald',
    tag: 'Eco Mint Neon',
    category: 'campaign',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #059669 50%, #10b981 100%)',
    stops: ['#064e3b', '#059669', '#10b981'],
  },
];

const GRADIENT_ANGLES = [
  { label: 'Diagonal ↘', value: '135deg' },
  { label: 'Horizontal →', value: '90deg' },
  { label: 'Vertical ↓', value: '180deg' },
  { label: 'Diagonal ↗', value: '45deg' },
  { label: 'Radial Glow ⊙', value: 'radial' },
];

const GRADIENT_CATEGORY_TABS = [
  {
    id: 'brand' as const,
    label: 'UniqDrop Brand',
    icon: Sparkles,
    activeText: 'text-blue-700',
    activeIcon: 'text-blue-600',
    inactiveIcon: 'text-blue-500',
    barColor: 'bg-blue-600',
    activeBadge: 'bg-blue-100 text-blue-700',
  },
  {
    id: 'campaign' as const,
    label: 'Campaign & Festival',
    icon: Flame,
    activeText: 'text-rose-700',
    activeIcon: 'text-rose-600 fill-rose-500/20',
    inactiveIcon: 'text-rose-500',
    barColor: 'bg-rose-600',
    activeBadge: 'bg-rose-100 text-rose-700',
  },
];

const normalizeGradient = (str?: string): string => {
  if (!str) return '';
  return str.toLowerCase().replace(/\s+/g, '');
};

const extractHexColors = (str?: string): string[] => {
  if (!str) return [];
  const matches = str.toLowerCase().match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/g);
  if (!matches) return [];
  return matches.map((h) => {
    if (h.length === 4) {
      return `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
    }
    return h;
  });
};

const checkIsPresetActive = (
  currentVal: string | undefined,
  preset: { gradient: string; stops?: string[]; id: string }
): boolean => {
  if (!currentVal) return false;

  // 1. Direct match
  if (currentVal === preset.gradient) return true;

  // 2. Normalized match (case-insensitive & whitespace removed)
  const normCurrent = normalizeGradient(currentVal);
  const normPreset = normalizeGradient(preset.gradient);
  if (normCurrent === normPreset) return true;

  // 3. Require identical gradient type (radial vs linear) & angle before matching hex stops (FLS-10)
  const isCurrentRadial = normCurrent.startsWith('radial-gradient(');
  const isPresetRadial = normPreset.startsWith('radial-gradient(');
  if (isCurrentRadial !== isPresetRadial) return false;

  if (!isCurrentRadial) {
    const curDeg = normCurrent.match(/(-?\d+(?:\.\d+)?deg)/)?.[1] || '';
    const preDeg = normPreset.match(/(-?\d+(?:\.\d+)?deg)/)?.[1] || '';
    if (curDeg && preDeg && curDeg !== preDeg) return false;
  }

  // 4. Hex stops sequence match (only when type & angle match)
  const currentHexes = extractHexColors(currentVal);
  const presetHexes = extractHexColors(preset.gradient);
  if (
    currentHexes.length >= 2 &&
    presetHexes.length >= 2 &&
    currentHexes.length === presetHexes.length &&
    currentHexes.every((hex, idx) => hex === presetHexes[idx])
  ) {
    return true;
  }

  // 5. Match against defined stops
  if (preset.stops && preset.stops.length > 0) {
    const definedStops = preset.stops.map((s) => s.toLowerCase());
    if (
      currentHexes.length === definedStops.length &&
      currentHexes.every((hex, idx) => hex === definedStops[idx])
    ) {
      return true;
    }
  }

  return false;
};

export const SettingsManager: React.FC<SettingsManagerProps> = ({ initialTab: propInitialTab }) => {
  const { settings, updateSettings, showToast, can, products } = useShop();
  const canEditSettings = can('site_settings', 'edit');

  const logoFileRef = useRef<HTMLInputElement>(null);
  const footerLogoFileRef = useRef<HTMLInputElement>(null);
  const faviconFileRef = useRef<HTMLInputElement>(null);
  const noticeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const isDirtyRef = useRef(false);
  const dirtyTabsRef = useRef<Set<SettingsTabId>>(new Set());

  const [formData, setFormData] = useState({
    storeName: settings?.storeName ?? 'UniqDrop',
    tagline: settings?.tagline ?? 'Discover Something Unique',
    logoUrl: settings?.logoUrl ?? '',
    footerLogoUrl: settings?.footerLogoUrl ?? '',
    faviconUrl: settings?.faviconUrl ?? '',
    footerDescription:
      settings?.footerDescription ??
      "Bangladesh’s trusted destination for trending gadgets, smart home products, tech accessories, and unique gifts. Quality-verified, competitively priced, and delivered fast nationwide with Cash on Delivery.",
    phone: settings?.phone ?? '+8801914575749',
    whatsapp: settings?.whatsapp ?? '+8801730655679',
    email: settings?.email ?? 'support@uniqdrop.com',
    address: settings?.address ?? 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh',
    shippingFeeInsideDhaka: settings?.shippingFeeInsideDhaka ?? 60,
    shippingFeeOutsideDhaka: settings?.shippingFeeOutsideDhaka ?? 120,
    freeShippingThreshold: settings?.freeShippingThreshold ?? 3000,
    announcementText:
      settings?.announcementText ??
      '🎉 Fast Cash on Delivery across all Bangladesh | Code: UNIQ10 for 10% OFF',
    topbarMode: (settings?.topbarMode || (settings?.appearanceSettings as any)?.topbarMode || (settings?.showBreakingNotice ? 'ticker' : 'standard')) as 'standard' | 'ticker',
    showBreakingNotice: settings?.showBreakingNotice ?? (settings?.appearanceSettings as any)?.showBreakingNotice ?? (settings?.topbarMode === 'ticker'),
    breakingNoticeBadgeText: settings?.breakingNoticeBadgeText ?? 'ব্রেকিং নিউজ',
    breakingNoticeBadgeGradient: settings?.breakingNoticeBadgeGradient ?? DEFAULT_BADGE_GRADIENT,
    breakingNoticeIcon: settings?.breakingNoticeIcon !== undefined ? settings.breakingNoticeIcon : '📢',
    breakingNoticeText: settings?.breakingNoticeText ?? 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি',
    breakingNoticeSpeed: settings?.breakingNoticeSpeed ?? 'normal',
    breakingNoticePulseDot: settings?.breakingNoticePulseDot ?? true,
    breakingNoticeLink: settings?.breakingNoticeLink ?? '',
    breakingNoticeShowOnMobile: settings?.breakingNoticeShowOnMobile ?? true,
    flashSaleStartTime:
      settings?.flashSaleStartTime ?? (settings?.appearanceSettings as any)?.flashSaleStartTime ?? '',
    flashSaleEndTime: settings?.flashSaleEndTime ?? '',
    flashSaleActive: settings?.flashSaleActive ?? true,
    flashSaleAutoHideOnExpiry:
      typeof settings?.flashSaleAutoHideOnExpiry === 'boolean'
        ? settings.flashSaleAutoHideOnExpiry
        : typeof (settings?.appearanceSettings as any)?.flashSaleAutoHideOnExpiry === 'boolean'
          ? (settings?.appearanceSettings as any).flashSaleAutoHideOnExpiry
          : true,
    flashSaleBgGradient:
      (settings as any)?.flashSaleBgGradient ||
      (settings?.appearanceSettings as any)?.colors?.flashSaleBgGradient ||
      DEFAULT_FLASH_SALE_GRADIENT,
    facebookUrl: settings?.facebookUrl ?? 'https://facebook.com/uniqdrop.shop',
    instagramUrl: settings?.instagramUrl ?? 'https://instagram.com/uniqdrop.shop',
    youtubeUrl: settings?.youtubeUrl ?? '',
    tiktokUrl: settings?.tiktokUrl ?? 'https://tiktok.com/@uniqdrop',
    primaryColor: settings?.primaryColor ?? DEFAULT_THEME_COLORS.primaryColor,
    secondaryColor: settings?.secondaryColor ?? DEFAULT_THEME_COLORS.secondaryColor,
    accentColor: settings?.accentColor ?? DEFAULT_THEME_COLORS.accentColor,
    dangerColor: settings?.dangerColor ?? DEFAULT_THEME_COLORS.dangerColor,
    topbarBgColor: settings?.topbarBgColor ?? DEFAULT_THEME_COLORS.topbarBgColor,
    topbarTextColor: settings?.topbarTextColor ?? DEFAULT_THEME_COLORS.topbarTextColor,
    headerBgColor: settings?.headerBgColor ?? DEFAULT_THEME_COLORS.headerBgColor,
    headerTextColor: settings?.headerTextColor ?? DEFAULT_THEME_COLORS.headerTextColor,
    footerBgColor: settings?.footerBgColor ?? DEFAULT_THEME_COLORS.footerBgColor,
    footerTextColor: settings?.footerTextColor ?? DEFAULT_THEME_COLORS.footerTextColor,
    pageBgColor: settings?.pageBgColor ?? DEFAULT_THEME_COLORS.pageBgColor,
    cardBgColor: settings?.cardBgColor ?? DEFAULT_THEME_COLORS.cardBgColor,
    borderColor: settings?.borderColor ?? DEFAULT_THEME_COLORS.borderColor,
    textColor: settings?.textColor ?? DEFAULT_THEME_COLORS.textColor,
    textMutedColor: settings?.textMutedColor ?? DEFAULT_THEME_COLORS.textMutedColor,
    advanceDeliveryAmount:
      Number(settings?.advanceDeliveryAmount) > 0
        ? Number(settings?.advanceDeliveryAmount)
        : Number(settings?.paymentSettings?.cod?.advanceFeeAmount) > 0
          ? Number(settings?.paymentSettings?.cod?.advanceFeeAmount)
          : (settings?.advanceDeliveryAmount ?? DEFAULT_ADVANCE_DELIVERY_AMOUNT),
    enableAdvanceDeliveryGlobally: Boolean(
      settings?.enableAdvanceDeliveryGlobally || settings?.paymentSettings?.cod?.requireAdvanceFee
    ),
    advanceDeliveryInstruction:
      settings?.advanceDeliveryInstruction?.trim() || DEFAULT_ADVANCE_DELIVERY_INSTRUCTION,
    advancePaymentBkashNumber:
      settings?.advancePaymentBkashNumber ?? settings?.paymentSettings?.bkash?.merchantNumber ?? '',
    advancePaymentNagadNumber:
      settings?.advancePaymentNagadNumber ?? settings?.paymentSettings?.nagad?.merchantNumber ?? '',
    advancePaymentRocketNumber:
      settings?.advancePaymentRocketNumber ?? settings?.paymentSettings?.rocket?.merchantNumber ?? '',
    paymentMethodsLogos:
      settings?.paymentMethodsLogos && settings.paymentMethodsLogos.length > 0
        ? settings.paymentMethodsLogos
        : initialSettings.paymentMethodsLogos || [],
    showPaymentMethods: settings?.showPaymentMethods ?? true,
    showTopBar: settings?.showTopBar ?? true,
    liveChat: settings?.liveChat || DEFAULT_LIVE_CHAT_SETTINGS,
  });

  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [subTabDirty, setSubTabDirty] = useState<Record<string, boolean>>({});
  const [uploadingAsset, setUploadingAsset] = useState<null | 'logo' | 'footerLogo' | 'favicon'>(null);
  const [previewErrors, setPreviewErrors] = useState({ logo: false, footerLogo: false, favicon: false });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => getInitialSettingsTab(propInitialTab));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync unsaved state from delegated sub-managers (Fraud Guard, Live Chat, Welcome Popup)
  useEffect(() => {
    const handleSubTabDirty = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: string; dirty?: boolean }>).detail;
      if (!detail?.tab) return;
      setSubTabDirty((prev) =>
        prev[detail.tab!] === Boolean(detail.dirty) ? prev : { ...prev, [detail.tab!]: Boolean(detail.dirty) }
      );
    };
    window.addEventListener('uniqdrop_settings_subtab_dirty', handleSubTabDirty);
    return () => window.removeEventListener('uniqdrop_settings_subtab_dirty', handleSubTabDirty);
  }, []);

  const effectiveHasUnsavedChanges =
    activeTab === 'fraud-guard'
      ? Boolean(subTabDirty['fraud-guard'])
      : activeTab === 'live-chat'
        ? Boolean(subTabDirty['live-chat'])
        : activeTab === 'welcome-popup'
          ? Boolean(subTabDirty['welcome-popup'])
          : hasUnsavedChanges;

  // Warn before closing/reloading browser tab when there are unsaved settings changes (BI-15)
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Reset preview image error flags when corresponding URL changes (BI-12)
  useEffect(() => {
    setPreviewErrors((prev) => (prev.logo ? { ...prev, logo: false } : prev));
  }, [formData.logoUrl]);
  useEffect(() => {
    setPreviewErrors((prev) => (prev.footerLogo ? { ...prev, footerLogo: false } : prev));
  }, [formData.footerLogoUrl]);
  useEffect(() => {
    setPreviewErrors((prev) => (prev.favicon ? { ...prev, favicon: false } : prev));
  }, [formData.faviconUrl]);

  // Prevent background body scroll when mobile settings features modal is open
  useEffect(() => {
    if (mobileMenuOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [mobileMenuOpen]);

  const [gradientAngle, setGradientAngle] = useState('135deg');
  const [gradientColor1, setGradientColor1] = useState('#0160FD');
  const [gradientColor2, setGradientColor2] = useState('#0052d4');
  const [gradientColor3, setGradientColor3] = useState('#002280');

  // Sync custom picker colors when initial settings or preset changes
  useEffect(() => {
    const targetGrad =
      (settings as any)?.flashSaleBgGradient ||
      formData.flashSaleBgGradient ||
      'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)';
    if (targetGrad) {
      const hexMatches = targetGrad.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g);
      if (hexMatches && hexMatches.length >= 3) {
        setGradientColor1(hexMatches[0]);
        setGradientColor2(hexMatches[1]);
        setGradientColor3(hexMatches[2]);
      } else if (hexMatches && hexMatches.length === 2) {
        setGradientColor1(hexMatches[0]);
        setGradientColor2(hexMatches[0]);
        setGradientColor3(hexMatches[1]);
      }
      if (targetGrad.includes('radial')) {
        setGradientAngle('radial');
      } else {
        const degMatch = targetGrad.match(/(\d+deg)/);
        if (degMatch) setGradientAngle(degMatch[1]);
      }

      // Automatically align category tab to the category that owns the active preset
      const matched = FLASH_SALE_GRADIENT_PRESETS.find((p) => checkIsPresetActive(targetGrad, p));
      if (matched && matched.category) {
        setActivePresetCategory(matched.category);
      }
    }
  }, [settings?.flashSaleBgGradient]);

  const [activePresetCategory, setActivePresetCategory] = useState<'brand' | 'campaign'>('brand');
  const [gradientSavedNotice, setGradientSavedNotice] = useState<string | null>(null);
  const gradientNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flashPreviewNowMs, setFlashPreviewNowMs] = useState<number>(() => Date.now());

  // Live 1Hz clock for Flash Sale tab status badge & preview countdown (FLS-04, FLS-08)
  useEffect(() => {
    if (activeTab !== 'flash') return;
    setFlashPreviewNowMs(Date.now());
    const id = setInterval(() => setFlashPreviewNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeTab]);

  // Clean up gradient notice timeout on unmount (FLS-07)
  useEffect(() => {
    return () => {
      if (gradientNoticeTimerRef.current) {
        clearTimeout(gradientNoticeTimerRef.current);
      }
    };
  }, []);

  const handleUpdateCustomGradient = (
    c1 = gradientColor1,
    c2 = gradientColor2,
    c3 = gradientColor3,
    angle = gradientAngle
  ) => {
    if (!canEditSettings) return;
    const hexRe = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
    if (!hexRe.test(c1.trim()) || !hexRe.test(c2.trim()) || !hexRe.test(c3.trim())) {
      return;
    }
    isDirtyRef.current = true;
    setHasUnsavedChanges(true);
    setFieldErrors((prev) => {
      if (!prev.flashSaleBgGradient) return prev;
      const next = { ...prev };
      delete next.flashSaleBgGradient;
      return next;
    });
    const grad =
      angle === 'radial'
        ? `radial-gradient(circle at center, ${c1.trim()} 0%, ${c2.trim()} 50%, ${c3.trim()} 100%)`
        : `linear-gradient(${angle}, ${c1.trim()} 0%, ${c2.trim()} 50%, ${c3.trim()} 100%)`;
    setFormData((prev) => ({ ...prev, flashSaleBgGradient: grad }));
  };

  const handleApplyAndSaveGradient = (gradientString: string, presetName?: string) => {
    if (!canEditSettings) return;
    const safeGrad = safeFlashSaleGradientOrFallback(gradientString);
    isDirtyRef.current = true;
    setHasUnsavedChanges(true);
    setFieldErrors((prev) => {
      if (!prev.flashSaleBgGradient) return prev;
      const next = { ...prev };
      delete next.flashSaleBgGradient;
      return next;
    });
    setFormData((prev) => ({ ...prev, flashSaleBgGradient: safeGrad }));

    // Extract stops for color pickers
    const hexMatches = safeGrad.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g);
    if (hexMatches && hexMatches.length >= 3) {
      setGradientColor1(hexMatches[0]);
      setGradientColor2(hexMatches[1]);
      setGradientColor3(hexMatches[2]);
    } else if (hexMatches && hexMatches.length === 2) {
      setGradientColor1(hexMatches[0]);
      setGradientColor2(hexMatches[0]);
      setGradientColor3(hexMatches[1]);
    }
    if (safeGrad.includes('radial')) {
      setGradientAngle('radial');
    } else {
      const degMatch = safeGrad.match(/(\d+deg)/);
      if (degMatch) setGradientAngle(degMatch[1]);
    }

    const msg = presetName
      ? `Preset "${presetName}" applied. Click "Save Changes" at the top to save.`
      : 'Gradient applied. Click "Save Changes" at the top to save.';
    setGradientSavedNotice(msg);
    showToast(msg, 'info');
    if (gradientNoticeTimerRef.current) {
      clearTimeout(gradientNoticeTimerRef.current);
    }
    gradientNoticeTimerRef.current = setTimeout(() => {
      setGradientSavedNotice(null);
      gradientNoticeTimerRef.current = null;
    }, 3500);
  };

  const handleTabChange = (tabId: SettingsTabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('uniqdrop_settings_active_tab', tabId);
        localStorage.removeItem('uniqdrop_settings_active_tab');

        const url = new URL(window.location.href);
        url.pathname = `/uniqdrop-admin/settings/${tabId}`;
        url.searchParams.delete('tab');
        url.searchParams.delete('section');
        url.searchParams.delete('subtab');
        window.history.replaceState({ ...window.history.state, settingsTab: tabId }, '', url.toString());
      } catch { }
    }
  };

  // Sync tab if prop changes
  useEffect(() => {
    if (propInitialTab) {
      const resolved = resolveSettingsTab(propInitialTab);
      if (resolved && resolved !== activeTab) {
        setActiveTab(resolved);
      }
    }
  }, [propInitialTab]);

  // Sync tab on browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const resolved = getInitialSettingsTab(propInitialTab);
      setActiveTab((prev) => (prev !== resolved ? resolved : prev));
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [propInitialTab]);

  // Track which tab has unsaved local edits so saving one tab never wipes edits on another tab
  useEffect(() => {
    if (isDirtyRef.current && activeTab !== 'fraud-guard' && activeTab !== 'live-chat' && activeTab !== 'welcome-popup') {
      dirtyTabsRef.current.add(activeTab);
    }
  }, [formData, activeTab]);

  // Synchronize with store settings updates only if user has NOT made unsaved edits
  useEffect(() => {
    if (settings && !isDirtyRef.current && dirtyTabsRef.current.size === 0) {
      setFormData({
        storeName: settings.storeName ?? 'UniqDrop',
        tagline: settings.tagline ?? 'Discover Something Unique',
        logoUrl: settings.logoUrl ?? '',
        footerLogoUrl: settings.footerLogoUrl ?? '',
        faviconUrl: settings.faviconUrl ?? '',
        footerDescription:
          settings.footerDescription ??
          "Bangladesh’s trusted destination for trending gadgets, smart home products, tech accessories, and unique gifts. Quality-verified, competitively priced, and delivered fast nationwide with Cash on Delivery.",
        phone: settings.phone ?? '+8801914575749',
        whatsapp: settings.whatsapp ?? '+8801730655679',
        email: settings.email ?? 'support@uniqdrop.com',
        address: settings.address ?? 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh',
        shippingFeeInsideDhaka: settings.shippingFeeInsideDhaka ?? 60,
        shippingFeeOutsideDhaka: settings.shippingFeeOutsideDhaka ?? 120,
        freeShippingThreshold: settings.freeShippingThreshold ?? 3000,
        announcementText:
          settings.announcementText ??
          '🎉 Fast Cash on Delivery across all Bangladesh | Code: UNIQ10 for 10% OFF',
        topbarMode: (settings.topbarMode || (settings.appearanceSettings as any)?.topbarMode || (settings.showBreakingNotice ? 'ticker' : 'standard')) as 'standard' | 'ticker',
        showBreakingNotice: settings.showBreakingNotice ?? (settings.appearanceSettings as any)?.showBreakingNotice ?? (settings.topbarMode === 'ticker'),
        breakingNoticeBadgeText: settings.breakingNoticeBadgeText ?? 'ব্রেকিং নিউজ',
        breakingNoticeBadgeGradient: settings.breakingNoticeBadgeGradient ?? 'linear-gradient(135deg, #ff2a6d 0%, #ff5e62 100%)',
        breakingNoticeIcon: settings.breakingNoticeIcon !== undefined ? settings.breakingNoticeIcon : '📢',
        breakingNoticeText: settings.breakingNoticeText ?? 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি',
        breakingNoticeSpeed: settings.breakingNoticeSpeed ?? 'normal',
        breakingNoticePulseDot: settings.breakingNoticePulseDot ?? true,
        breakingNoticeLink: settings.breakingNoticeLink ?? '',
        breakingNoticeShowOnMobile: settings.breakingNoticeShowOnMobile ?? true,
        flashSaleStartTime:
          settings.flashSaleStartTime ?? (settings.appearanceSettings as any)?.flashSaleStartTime ?? '',
        flashSaleEndTime: settings.flashSaleEndTime ?? '',
        flashSaleActive: settings.flashSaleActive ?? true,
        flashSaleAutoHideOnExpiry:
          typeof settings.flashSaleAutoHideOnExpiry === 'boolean'
            ? settings.flashSaleAutoHideOnExpiry
            : typeof (settings.appearanceSettings as any)?.flashSaleAutoHideOnExpiry === 'boolean'
              ? (settings.appearanceSettings as any).flashSaleAutoHideOnExpiry
              : true,
        flashSaleBgGradient:
          (settings as any).flashSaleBgGradient ||
          (settings.appearanceSettings as any)?.colors?.flashSaleBgGradient ||
          DEFAULT_FLASH_SALE_GRADIENT,
        facebookUrl: settings.facebookUrl ?? 'https://facebook.com/uniqdrop.shop',
        instagramUrl: settings.instagramUrl ?? 'https://instagram.com/uniqdrop.shop',
        youtubeUrl: settings.youtubeUrl ?? '',
        tiktokUrl: settings.tiktokUrl ?? 'https://tiktok.com/@uniqdrop',
        primaryColor: settings.primaryColor ?? DEFAULT_THEME_COLORS.primaryColor,
        secondaryColor: settings.secondaryColor ?? DEFAULT_THEME_COLORS.secondaryColor,
        accentColor: settings.accentColor ?? DEFAULT_THEME_COLORS.accentColor,
        dangerColor: settings.dangerColor ?? DEFAULT_THEME_COLORS.dangerColor,
        topbarBgColor: settings.topbarBgColor ?? DEFAULT_THEME_COLORS.topbarBgColor,
        topbarTextColor: settings.topbarTextColor ?? DEFAULT_THEME_COLORS.topbarTextColor,
        headerBgColor: settings.headerBgColor ?? DEFAULT_THEME_COLORS.headerBgColor,
        headerTextColor: settings.headerTextColor ?? DEFAULT_THEME_COLORS.headerTextColor,
        footerBgColor: settings.footerBgColor ?? DEFAULT_THEME_COLORS.footerBgColor,
        footerTextColor: settings.footerTextColor ?? DEFAULT_THEME_COLORS.footerTextColor,
        pageBgColor: settings.pageBgColor ?? DEFAULT_THEME_COLORS.pageBgColor,
        cardBgColor: settings.cardBgColor ?? DEFAULT_THEME_COLORS.cardBgColor,
        borderColor: settings.borderColor ?? DEFAULT_THEME_COLORS.borderColor,
        textColor: settings.textColor ?? DEFAULT_THEME_COLORS.textColor,
        textMutedColor: settings.textMutedColor ?? DEFAULT_THEME_COLORS.textMutedColor,
        advanceDeliveryAmount:
          Number(settings.advanceDeliveryAmount) > 0
            ? Number(settings.advanceDeliveryAmount)
            : Number(settings.paymentSettings?.cod?.advanceFeeAmount) > 0
              ? Number(settings.paymentSettings?.cod?.advanceFeeAmount)
              : (settings.advanceDeliveryAmount ?? DEFAULT_ADVANCE_DELIVERY_AMOUNT),
        enableAdvanceDeliveryGlobally: Boolean(
          settings.enableAdvanceDeliveryGlobally || settings.paymentSettings?.cod?.requireAdvanceFee
        ),
        advanceDeliveryInstruction:
          settings.advanceDeliveryInstruction?.trim() || DEFAULT_ADVANCE_DELIVERY_INSTRUCTION,
        advancePaymentBkashNumber:
          settings.advancePaymentBkashNumber ?? settings.paymentSettings?.bkash?.merchantNumber ?? '',
        advancePaymentNagadNumber:
          settings.advancePaymentNagadNumber ?? settings.paymentSettings?.nagad?.merchantNumber ?? '',
        advancePaymentRocketNumber:
          settings.advancePaymentRocketNumber ?? settings.paymentSettings?.rocket?.merchantNumber ?? '',
        paymentMethodsLogos: settings.paymentMethodsLogos ?? initialSettings.paymentMethodsLogos ?? [],
        showPaymentMethods: settings.showPaymentMethods ?? true,
        showTopBar: settings.showTopBar ?? true,
        liveChat: settings.liveChat ?? DEFAULT_LIVE_CHAT_SETTINGS,
      });
    }
  }, [settings]);

  // Note: Live theme preview is rendered inside the isolated Storefront Mini-Preview card
  // so Admin Panel CSS variables and document.body are never polluted by unsaved edits (TH-04).

  const ALLOWED_LOGO_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
  const ALLOWED_FAVICON_MIMES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'image/x-icon',
    'image/vnd.microsoft.icon',
  ]);
  const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB
  const MAX_FAVICON_BYTES = 1 * 1024 * 1024; // 1MB

  const handleHeaderLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) {
      showToast('Read-only access: you do not have permission to edit site settings.', 'error');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_LOGO_MIMES.has(file.type.toLowerCase())) {
      showToast('Please select a valid raster image (PNG, JPG, WEBP, GIF). SVG is blocked for security.', 'error');
      if (logoFileRef.current) logoFileRef.current.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      showToast('Header logo must be 2MB or smaller.', 'error');
      if (logoFileRef.current) logoFileRef.current.value = '';
      return;
    }

    setUploadingAsset('logo');
    try {
      showToast('Uploading logo to CDN...', 'info');
      const url = await uploadImageToCdn(file, 'uniqdrop_logos', undefined, { strictCdn: true });
      isDirtyRef.current = true;
      setHasUnsavedChanges(true);
      setFieldErrors((prev) => { const next = { ...prev }; delete next.logoUrl; return next; });
      setFormData((prev) => ({ ...prev, logoUrl: url }));
      showToast('Header logo uploaded! Click "Save Changes" to publish.', 'success');
    } catch (err: any) {
      console.error('Error uploading logo:', err);
      showToast(err?.message || 'Failed to upload logo to CDN', 'error');
    } finally {
      setUploadingAsset(null);
      if (logoFileRef.current) logoFileRef.current.value = '';
    }
  };

  const handleFooterLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) {
      showToast('Read-only access: you do not have permission to edit site settings.', 'error');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_LOGO_MIMES.has(file.type.toLowerCase())) {
      showToast('Please select a valid raster image (PNG, JPG, WEBP, GIF). SVG is blocked for security.', 'error');
      if (footerLogoFileRef.current) footerLogoFileRef.current.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      showToast('Footer logo must be 2MB or smaller.', 'error');
      if (footerLogoFileRef.current) footerLogoFileRef.current.value = '';
      return;
    }

    setUploadingAsset('footerLogo');
    try {
      showToast('Uploading footer logo to CDN...', 'info');
      const url = await uploadImageToCdn(file, 'uniqdrop_logos', undefined, { strictCdn: true });
      isDirtyRef.current = true;
      setHasUnsavedChanges(true);
      setFieldErrors((prev) => { const next = { ...prev }; delete next.footerLogoUrl; return next; });
      setFormData((prev) => ({ ...prev, footerLogoUrl: url }));
      showToast('Footer logo uploaded! Click "Save Changes" to publish.', 'success');
    } catch (err: any) {
      console.error('Error uploading footer logo:', err);
      showToast(err?.message || 'Failed to upload footer logo to CDN', 'error');
    } finally {
      setUploadingAsset(null);
      if (footerLogoFileRef.current) footerLogoFileRef.current.value = '';
    }
  };

  const handleFaviconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) {
      showToast('Read-only access: you do not have permission to edit site settings.', 'error');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    const mime = file.type.toLowerCase();
    const isIcoExt = file.name.toLowerCase().endsWith('.ico');
    if (!ALLOWED_FAVICON_MIMES.has(mime) && !(isIcoExt && !mime)) {
      showToast('Please select a valid favicon image (PNG, ICO, JPG, WEBP, GIF). SVG is blocked for security.', 'error');
      if (faviconFileRef.current) faviconFileRef.current.value = '';
      return;
    }
    if (file.size > MAX_FAVICON_BYTES) {
      showToast('Favicon must be 1MB or smaller.', 'error');
      if (faviconFileRef.current) faviconFileRef.current.value = '';
      return;
    }

    setUploadingAsset('favicon');
    try {
      showToast('Uploading favicon to CDN...', 'info');
      const url = await uploadImageToCdn(file, 'uniqdrop_favicons', undefined, { strictCdn: true });
      isDirtyRef.current = true;
      setHasUnsavedChanges(true);
      setFieldErrors((prev) => { const next = { ...prev }; delete next.faviconUrl; return next; });
      setFormData((prev) => ({ ...prev, faviconUrl: url }));
      showToast('Favicon uploaded! Click "Save Changes" to publish.', 'success');
    } catch (err: any) {
      console.error('Error uploading favicon:', err);
      showToast(err?.message || 'Failed to upload favicon to CDN', 'error');
    } finally {
      setUploadingAsset(null);
      if (faviconFileRef.current) faviconFileRef.current.value = '';
    }
  };

  const presetThemes: Array<{
    name: string;
    description: string;
    colors: {
      primaryColor: string;
      secondaryColor: string;
      accentColor: string;
      dangerColor: string;
      topbarBgColor: string;
      topbarTextColor: string;
      headerBgColor: string;
      headerTextColor: string;
      footerBgColor: string;
      footerTextColor: string;
      pageBgColor: string;
      cardBgColor: string;
      borderColor: string;
      textColor: string;
      textMutedColor: string;
    };
  }> = [
      {
        name: 'Uniq Modern Blue',
        description: 'Classic tech & gadget palette with vivid blue',
        colors: {
          primaryColor: '#0160fd',
          secondaryColor: '#0f172a',
          accentColor: '#10b981',
          dangerColor: '#e11d48',
          topbarBgColor: '#0052d4',
          topbarTextColor: '#ffffff',
          headerBgColor: '#ffffff',
          headerTextColor: '#0f172a',
          footerBgColor: '#0b1120',
          footerTextColor: '#cbd5e1',
          pageBgColor: '#f8fafc',
          cardBgColor: '#ffffff',
          borderColor: '#e2e8f0',
          textColor: '#0f172a',
          textMutedColor: '#64748b',
        },
      },
      {
        name: 'Royal Sapphire',
        description: 'Deep royal blue with golden warm amber',
        colors: {
          primaryColor: '#2563eb',
          secondaryColor: '#1e293b',
          accentColor: '#f59e0b',
          dangerColor: '#ef4444',
          topbarBgColor: '#1e40af',
          topbarTextColor: '#ffffff',
          headerBgColor: '#ffffff',
          headerTextColor: '#0f172a',
          footerBgColor: '#0f172a',
          footerTextColor: '#cbd5e1',
          pageBgColor: '#f8fafc',
          cardBgColor: '#ffffff',
          borderColor: '#e2e8f0',
          textColor: '#0f172a',
          textMutedColor: '#64748b',
        },
      },
      {
        name: 'Emerald Forest',
        description: 'Eco mint green & deep emerald aesthetic',
        colors: {
          primaryColor: '#059669',
          secondaryColor: '#064e3b',
          accentColor: '#0284c7',
          dangerColor: '#e11d48',
          topbarBgColor: '#047857',
          topbarTextColor: '#ffffff',
          headerBgColor: '#ffffff',
          headerTextColor: '#064e3b',
          footerBgColor: '#064e3b',
          footerTextColor: '#d1fae5',
          pageBgColor: '#f0fdf4',
          cardBgColor: '#ffffff',
          borderColor: '#d1fae5',
          textColor: '#064e3b',
          textMutedColor: '#047857',
        },
      },
      {
        name: 'Deep Violet',
        description: 'Modern luxury purple & vibrant rose tones',
        colors: {
          primaryColor: '#7c3aed',
          secondaryColor: '#312e81',
          accentColor: '#ec4899',
          dangerColor: '#f43f5e',
          topbarBgColor: '#6d28d9',
          topbarTextColor: '#ffffff',
          headerBgColor: '#ffffff',
          headerTextColor: '#1e1b4b',
          footerBgColor: '#1e1b4b',
          footerTextColor: '#e0e7ff',
          pageBgColor: '#faf5ff',
          cardBgColor: '#ffffff',
          borderColor: '#ede9fe',
          textColor: '#1e1b4b',
          textMutedColor: '#6b21a8',
        },
      },
      {
        name: 'Sunset Orange',
        description: 'Warm energetic orange with charcoal contrast',
        colors: {
          primaryColor: '#ea580c',
          secondaryColor: '#1e293b',
          accentColor: '#0284c7',
          dangerColor: '#dc2626',
          topbarBgColor: '#c2410c',
          topbarTextColor: '#ffffff',
          headerBgColor: '#ffffff',
          headerTextColor: '#1c1917',
          footerBgColor: '#1c1917',
          footerTextColor: '#e7e5e4',
          pageBgColor: '#fff7ed',
          cardBgColor: '#ffffff',
          borderColor: '#fed7aa',
          textColor: '#1c1917',
          textMutedColor: '#78716c',
        },
      },
      {
        name: 'Midnight Dark',
        description: 'Sleek dark mode with electric blue highlights',
        colors: {
          primaryColor: '#3b82f6',
          secondaryColor: '#64748b',
          accentColor: '#10b981',
          dangerColor: '#ef4444',
          topbarBgColor: '#0f172a',
          topbarTextColor: '#94a3b8',
          headerBgColor: '#1e293b',
          headerTextColor: '#f8fafc',
          footerBgColor: '#0f172a',
          footerTextColor: '#94a3b8',
          pageBgColor: '#0b1120',
          cardBgColor: '#1e293b',
          borderColor: '#334155',
          textColor: '#f8fafc',
          textMutedColor: '#94a3b8',
        },
      },
    ];

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!canEditSettings) return;
    isDirtyRef.current = true;
    setHasUnsavedChanges(true);
    const { name, value, type } = e.target;
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else if (type === 'number') {
      setFormData((prev) => ({ ...prev, [name]: parseFloat(value) || 0 }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const insertNoticeTextAtCursor = (textToInsert: string) => {
    if (!canEditSettings) return;
    const textarea = noticeTextareaRef.current;
    if (!textarea) {
      setFormData((prev) => ({
        ...prev,
        breakingNoticeText: (prev.breakingNoticeText || '') + textToInsert,
      }));
      isDirtyRef.current = true;
      setHasUnsavedChanges(true);
      return;
    }

    const start = textarea.selectionStart ?? (formData.breakingNoticeText || '').length;
    const end = textarea.selectionEnd ?? start;
    const currentVal = formData.breakingNoticeText || '';
    const newVal = currentVal.substring(0, start) + textToInsert + currentVal.substring(end);

    setFormData((prev) => ({ ...prev, breakingNoticeText: newVal }));
    isDirtyRef.current = true;
    setHasUnsavedChanges(true);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + textToInsert.length, start + textToInsert.length);
    }, 10);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canEditSettings) {
      showToast('Read-only access: your role does not have permission to edit site settings.', 'error');
      return;
    }
    if (uploadingAsset) {
      showToast('Please wait for the current media upload to finish before saving.', 'info');
      return;
    }
    setSaving(true);

    if (activeTab === 'fraud-guard' || activeTab === 'live-chat' || activeTab === 'welcome-popup') {
      const startTime = Date.now();
      const eventName =
        activeTab === 'fraud-guard'
          ? 'uniqdrop_save_guard_settings'
          : activeTab === 'live-chat'
            ? 'uniqdrop_save_live_chat_settings'
            : 'uniqdrop_save_welcome_popup';

      try {
        await new Promise<void>((resolve) => {
          let resolved = false;
          const finish = () => {
            if (!resolved) {
              resolved = true;
              resolve();
            }
          };

          window.dispatchEvent(
            new CustomEvent(eventName, {
              detail: { onComplete: finish },
            })
          );

          // Fallback safety timeout so button never hangs on slow networks
          setTimeout(finish, 15000);
        });

        // Ensure smooth loading animation feedback (at least 400ms duration)
        const elapsed = Date.now() - startTime;
        if (elapsed < 400) {
          await new Promise((r) => setTimeout(r, 400 - elapsed));
        }
      } finally {
        setSaving(false);
      }
      return;
    }

    let payloadToSave: Partial<typeof formData> = formData;
    if (activeTab === 'general') {
      const brandPayload = {
        storeName: formData.storeName,
        tagline: formData.tagline,
        footerDescription: formData.footerDescription,
        logoUrl: formData.logoUrl,
        footerLogoUrl: formData.footerLogoUrl,
        faviconUrl: formData.faviconUrl,
        email: formData.email,
        phone: formData.phone,
        whatsapp: formData.whatsapp,
        address: formData.address,
        showPaymentMethods: formData.showPaymentMethods,
      };
      const check = validateBrandIdentityFields(brandPayload);
      if (!check.valid) {
        const nextFieldErrors: Record<string, string> = {};
        for (const err of check.errors) {
          nextFieldErrors[err.field] = err.message;
        }
        setFieldErrors(nextFieldErrors);
        setSaving(false);
        showToast(check.errors[0]?.message || 'Please fix the invalid Brand & Identity fields.', 'error');
        return;
      }
      setFieldErrors({});
      // Send ONLY Brand & Identity fields to avoid unrelated PUT /api/settings/live-chat and 54-column overwrite (BI-11)
      payloadToSave = check.sanitized as Partial<typeof formData>;
    } else if (activeTab === 'theme') {
      const themePayload: Record<string, string> = {};
      for (const key of THEME_COLOR_KEYS) {
        themePayload[key] = formData[key];
      }
      const themeCheck = validateThemeColorFields(themePayload);
      if (!themeCheck.valid) {
        const nextFieldErrors: Record<string, string> = {};
        for (const err of themeCheck.errors) {
          nextFieldErrors[err.field] = err.message;
        }
        setFieldErrors(nextFieldErrors);
        setSaving(false);
        showToast(themeCheck.errors[0]?.message || 'Please fix the invalid hex color values.', 'error');
        return;
      }
      setFieldErrors({});
      // Send ONLY the 15 normalized Theme color fields so live-chat & unrelated DB columns are untouched (TH-06)
      payloadToSave = themeCheck.sanitized as Partial<typeof formData>;
    } else if (activeTab === 'topbar') {
      const topbarCore = {
        showTopBar: formData.showTopBar !== false,
        topbarMode: formData.topbarMode,
        showBreakingNotice: formData.topbarMode === 'ticker',
        announcementText: formData.announcementText,
        breakingNoticeBadgeText: formData.breakingNoticeBadgeText,
        breakingNoticeBadgeGradient: formData.breakingNoticeBadgeGradient,
        breakingNoticeIcon: formData.breakingNoticeIcon,
        breakingNoticeText: formData.breakingNoticeText,
        breakingNoticeSpeed: formData.breakingNoticeSpeed,
        breakingNoticePulseDot: formData.breakingNoticePulseDot !== false,
        breakingNoticeLink: formData.breakingNoticeLink,
        breakingNoticeShowOnMobile: formData.breakingNoticeShowOnMobile !== false,
      };
      const topbarCheck = validateTopbarSettings(topbarCore);
      const contactCheck = validateBrandIdentityFields({
        phone: formData.phone,
        whatsapp: formData.whatsapp,
      });
      const colorCheck = validateThemeColorFields({
        topbarBgColor: formData.topbarBgColor,
        topbarTextColor: formData.topbarTextColor,
      });

      const allErrors = [...topbarCheck.errors, ...contactCheck.errors, ...colorCheck.errors];
      if (allErrors.length > 0) {
        const nextFieldErrors: Record<string, string> = {};
        for (const err of allErrors) {
          nextFieldErrors[err.field] = err.message;
        }
        setFieldErrors(nextFieldErrors);
        setSaving(false);
        showToast(allErrors[0]?.message || 'Please fix the invalid Topbar & Announcement fields.', 'error');
        return;
      }
      setFieldErrors({});
      // Send ONLY scoped Topbar & Announcement fields (TB-04)
      payloadToSave = {
        ...topbarCheck.sanitized,
        ...contactCheck.sanitized,
        ...colorCheck.sanitized,
      } as Partial<typeof formData>;
    } else if (activeTab === 'social') {
      const socialPayload: Record<string, string> = {};
      for (const key of SOCIAL_LINK_KEYS) {
        socialPayload[key] = formData[key];
      }
      const socialCheck = validateSocialMediaLinks(socialPayload);
      if (!socialCheck.valid) {
        const nextFieldErrors: Record<string, string> = {};
        for (const err of socialCheck.errors) {
          nextFieldErrors[err.field] = err.message;
        }
        setFieldErrors(nextFieldErrors);
        setSaving(false);
        showToast(socialCheck.errors[0]?.message || 'Please enter valid http(s):// social media URLs.', 'error');
        return;
      }
      setFieldErrors({});
      // Send ONLY the 4 sanitized Social Media fields (SM-02)
      payloadToSave = socialCheck.sanitized as Partial<typeof formData>;
    } else if (activeTab === 'advance') {
      const advancePayload = {
        enableAdvanceDeliveryGlobally: Boolean(formData.enableAdvanceDeliveryGlobally),
        advanceDeliveryAmount: formData.advanceDeliveryAmount,
        advanceDeliveryInstruction: formData.advanceDeliveryInstruction,
        advancePaymentBkashNumber: formData.advancePaymentBkashNumber,
        advancePaymentNagadNumber: formData.advancePaymentNagadNumber,
        advancePaymentRocketNumber: formData.advancePaymentRocketNumber,
      };
      const advanceCheck = validateAdvanceDeliverySettings(advancePayload, settings);
      if (!advanceCheck.valid) {
        const nextFieldErrors: Record<string, string> = {};
        for (const err of advanceCheck.errors) {
          nextFieldErrors[err.field] = err.message;
        }
        setFieldErrors(nextFieldErrors);
        setSaving(false);
        showToast(advanceCheck.errors[0]?.message || 'Please fix the invalid Advance Delivery Charge fields.', 'error');
        return;
      }
      setFieldErrors({});
      // Send ONLY scoped Advance Delivery Charge fields (ADV-06)
      payloadToSave = advanceCheck.sanitized as Partial<typeof formData>;
    } else if (activeTab === 'flash') {
      const flashPayload = {
        flashSaleActive: Boolean(formData.flashSaleActive),
        flashSaleStartTime: formData.flashSaleStartTime,
        flashSaleEndTime: formData.flashSaleEndTime,
        flashSaleAutoHideOnExpiry: Boolean(formData.flashSaleAutoHideOnExpiry),
        flashSaleBgGradient: formData.flashSaleBgGradient,
      };
      const flashCheck = validateFlashSaleSettings(flashPayload, settings);
      if (!flashCheck.valid) {
        const nextFieldErrors: Record<string, string> = {};
        for (const err of flashCheck.errors) {
          nextFieldErrors[err.field] = err.message;
        }
        setFieldErrors(nextFieldErrors);
        setSaving(false);
        showToast(flashCheck.errors[0]?.message || 'Please fix the invalid Flash Sale Campaign fields.', 'error');
        return;
      }
      setFieldErrors({});
      // Send ONLY scoped Flash Sale Campaign fields (FLS-03)
      payloadToSave = flashCheck.sanitized as Partial<typeof formData>;
    }

    const success = await updateSettings(payloadToSave, { silent: true });
    setSaving(false);
    if (success) {
      dirtyTabsRef.current.delete(activeTab);
      const stillDirtyElsewhere = dirtyTabsRef.current.size > 0;
      isDirtyRef.current = stillDirtyElsewhere;
      setHasUnsavedChanges(stillDirtyElsewhere);
      // Immediately reflect server/sanitized normalized values (e.g. https:// URLs, trimmed text, hex) in inputs
      setFormData((prev) => ({ ...prev, ...payloadToSave }));
      showToast(
        stillDirtyElsewhere
          ? 'This tab saved live! You still have unsaved edits on another tab.'
          : 'Settings saved live successfully!',
        'success'
      );
    } else {
      isDirtyRef.current = true;
    }
  };

  // Left sidebar feature tabs definition
  const settingsTabs: Array<{
    id: SettingsTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
      { id: 'general', label: 'Brand & Identity', icon: Store },
      { id: 'theme', label: 'Theme & Appearance', icon: Palette },
      { id: 'topbar', label: 'Topbar Announcement', icon: PanelTop },
      { id: 'social', label: 'Social Media Links', icon: Globe },
      { id: 'fraud-guard', label: 'Fake Order Guard', icon: ShieldAlert },
      { id: 'live-chat', label: 'Live Chat Widget', icon: MessageCircle },
      { id: 'welcome-popup', label: 'Welcome Popup', icon: Gift },
      { id: 'advance', label: 'Advance Delivery Fee', icon: ShieldCheck },
      { id: 'flash', label: 'Flash Sale Campaign', icon: Flame },
    ];

  const currentActiveTab = settingsTabs.find((t) => t.id === activeTab) || settingsTabs[0];

  const isTickerActive =
    formData.showTopBar !== false &&
    (formData.topbarMode === 'ticker' || (!formData.topbarMode && formData.showBreakingNotice === true));
  const isAnnouncementActive = formData.showTopBar !== false && !isTickerActive;

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2 flex-wrap">
                <span>Settings</span>
                {effectiveHasUnsavedChanges && canEditSettings && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold tracking-normal">
                    Unsaved changes
                  </span>
                )}
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!canEditSettings && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold">
              Read-only
            </span>
          )}
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={saving || !canEditSettings || uploadingAsset !== null}
            title={!canEditSettings ? 'You only have view access to Site Settings' : undefined}
            className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {effectiveHasUnsavedChanges && !saving && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden="true" />
            )}
            <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              )}
            </span>
            <span className="inline-flex items-center leading-none">
              {saving
                ? 'Saving...'
                : activeTab === 'fraud-guard'
                  ? 'Save Guard'
                  : activeTab === 'live-chat'
                    ? 'Save Chat'
                    : activeTab === 'welcome-popup'
                      ? 'Save Popup'
                      : 'Save Changes'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Layout (Vertical Tabs on Left, Content Cards on Right) */}
      <div className="flex flex-col lg:flex-row items-start gap-6">
        {/* MOBILE SETTINGS HAMBURGER NAV (Mobile & Tablet: < lg screens) */}
        <div className="w-full lg:hidden">
          {/* Compact Bar showing Settings Menu + Hamburger Button */}
          <div className="bg-white p-4 sm:p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/70 shadow-2xs">
                <SlidersHorizontal className="w-5 h-5 text-blue-600" />
              </div>
              <div className="min-w-0 flex flex-col justify-center">
                <span className="text-[11px] font-semibold text-slate-500 leading-tight block">
                  Settings
                </span>
                <span className="text-[14px] font-bold text-slate-900 leading-tight truncate block">
                  {currentActiveTab.label}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open Settings Menu"
              className="w-10 h-10 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-700 hover:text-blue-600 border border-slate-200/90 flex items-center justify-center transition-all cursor-pointer select-none shrink-0"
            >
              <Menu className="w-5 h-5 stroke-[2.2]" />
            </button>
          </div>
        </div>

        {/* Smooth Animation Popup Modal for Settings Features (Portaled to document.body to prevent layout shift / extra space) */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setMobileMenuOpen(false)}
                  className="admin-theme-isolated fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 14 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 14 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
                  >
                    {/* Popup Header */}
                    <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 select-none">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/60">
                          <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 leading-tight">Settings Menu</h3>
                          <p className="text-[11px] text-slate-500 leading-tight">Select a feature to manage</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileMenuOpen(false)}
                        aria-label="Close menu"
                        className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200/80 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer"
                      >
                        <X className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>

                    {/* Feature List Items */}
                    <div className="p-2 space-y-1 overflow-y-auto overscroll-contain">
                      {settingsTabs.map((tab) => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => handleTabChange(tab.id)}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl flex items-center justify-between text-[14px] font-medium transition-all cursor-pointer select-none ${isActive
                              ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-200/80'
                              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                              }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isActive ? 'bg-blue-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-500'
                                  }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                              <span className="truncate text-[14px]">{tab.label}</span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {tab.badge && (
                                <span className="text-[9.5px] px-2 py-0.5 rounded-full font-bold bg-amber-100 text-amber-800 border border-amber-200/60">
                                  {tab.badge}
                                </span>
                              )}
                              {isActive && (
                                <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* LEFT SIDEBAR: Settings Features Navigation (Visible on lg+ screens) */}
        <aside className="hidden lg:block w-[268px] xl:w-[286px] shrink-0 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-none space-y-1 lg:sticky lg:top-20">
          <div className="px-3 pt-2 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 select-none">
            <span>Settings Menu</span>
          </div>
          <div className="space-y-1 relative">
            {settingsTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`group relative w-full text-left px-3.5 py-2.5 rounded-xl flex items-center justify-between text-[14px] font-medium transition-colors duration-150 cursor-pointer select-none border border-transparent ${isActive
                    ? 'text-blue-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  {/* Smooth sliding active background pill */}
                  {isActive && (
                    <motion.div
                      layoutId="activeSettingsTabPill"
                      className="absolute inset-0 bg-blue-50 border border-blue-200/80 rounded-xl shadow-2xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}

                  <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 transition-colors ${isActive ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-600'
                        }`}
                    />
                    <span className="truncate text-[14px]">{tab.label}</span>
                  </div>

                  <div className="relative z-10 flex items-center gap-2 shrink-0">
                    {tab.badge ? (
                      <span className="text-[9.5px] px-2 py-0.5 rounded-full font-bold bg-amber-100 text-amber-800 border border-amber-200/60 shrink-0">
                        {tab.badge}
                      </span>
                    ) : isActive ? (
                      <motion.span
                        layoutId="activeSettingsTabDot"
                        className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0"
                        transition={{
                          type: 'spring',
                          stiffness: 450,
                          damping: 35,
                        }}
                      />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* RIGHT CONTENT PANEL: Active Feature Forms */}
        <div className="flex-1 w-full min-w-0">
          <div className={activeTab === 'fraud-guard' ? 'block' : 'hidden'}>
            <FraudGuardManager isActive={activeTab === 'fraud-guard'} />
          </div>
          <div className={activeTab === 'live-chat' ? 'block' : 'hidden'}>
            <LiveChatManager />
          </div>
          <div className={activeTab === 'welcome-popup' ? 'block' : 'hidden'}>
            <WelcomePopupManager />
          </div>
          {activeTab !== 'fraud-guard' && activeTab !== 'live-chat' && activeTab !== 'welcome-popup' && (
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {/* 1. BRAND & IDENTITY TAB */}
              {activeTab === 'general' && (
                <div className="space-y-6">
                  {!canEditSettings && (
                    <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                      <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                      <span>You have view-only access to Site Settings. Editing and uploading brand assets are disabled for your role.</span>
                    </div>
                  )}

                  {/* Brand & Identity Card */}
                  <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-5">
                    <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-3">
                      Brand & Identity
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="brand-store-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                          Site Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="brand-store-name"
                          type="text"
                          name="storeName"
                          value={formData.storeName}
                          onChange={handleChange}
                          disabled={!canEditSettings}
                          maxLength={100}
                          placeholder="e.g. UniqDrop"
                          className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.storeName ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                        />
                        {fieldErrors.storeName && (
                          <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.storeName}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="brand-tagline" className="block text-sm font-medium text-slate-700 mb-1.5">
                          Tagline / Slogan
                        </label>
                        <input
                          id="brand-tagline"
                          type="text"
                          name="tagline"
                          value={formData.tagline}
                          onChange={handleChange}
                          disabled={!canEditSettings}
                          maxLength={160}
                          placeholder="e.g. Discover Something Unique"
                          className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.tagline ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                        />
                        {fieldErrors.tagline && (
                          <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.tagline}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="brand-footer-description" className="block text-sm font-medium text-slate-700 mb-1.5">
                        Footer Description
                      </label>
                      <textarea
                        id="brand-footer-description"
                        name="footerDescription"
                        rows={3}
                        value={formData.footerDescription}
                        onChange={handleChange}
                        disabled={!canEditSettings}
                        maxLength={1000}
                        placeholder="Short description under footer logo..."
                        className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none leading-relaxed disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.footerDescription ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                      />
                      {fieldErrors.footerDescription && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.footerDescription}</p>
                      )}
                    </div>

                    {/* Logo & Favicon row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      {/* Header Logo */}
                      <div className="space-y-2.5 bg-slate-50/70 p-3 sm:p-4 rounded-xl border border-slate-200/80 overflow-hidden">
                        <label htmlFor="brand-logo-url" className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-blue-600 shrink-0" /> Header Logo
                        </label>
                        <div className="flex items-center gap-2 min-w-0 w-full">
                          <input
                            id="brand-logo-url"
                            type="text"
                            name="logoUrl"
                            value={formData.logoUrl}
                            onChange={handleChange}
                            disabled={!canEditSettings || uploadingAsset === 'logo'}
                            placeholder="Logo image URL or choose file"
                            className={`min-w-0 flex-1 bg-white border rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.logoUrl ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                          />
                          <input
                            type="file"
                            ref={logoFileRef}
                            onChange={handleHeaderLogoUpload}
                            accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={!canEditSettings || uploadingAsset !== null}
                            onClick={() => logoFileRef.current?.click()}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-semibold transition-all shadow-none cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {uploadingAsset === 'logo' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> Uploading...
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5 shrink-0" /> Choose File
                              </>
                            )}
                          </button>
                        </div>
                        {fieldErrors.logoUrl && (
                          <p className="text-xs font-medium text-rose-600">{fieldErrors.logoUrl}</p>
                        )}

                        {formData.logoUrl && (
                          <div className="flex items-center justify-between gap-3 pt-1 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="h-9 w-9 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0">
                                {previewErrors.logo ? (
                                  <ImageIcon className="w-4 h-4 text-rose-400" />
                                ) : (
                                  <img
                                    src={formData.logoUrl}
                                    alt="Header Logo"
                                    onError={() => setPreviewErrors((prev) => ({ ...prev, logo: true }))}
                                    className="max-h-full max-w-full object-contain"
                                  />
                                )}
                              </div>
                              <span className={`text-xs font-bold truncate ${previewErrors.logo ? 'text-rose-600' : 'text-slate-800'}`}>
                                {previewErrors.logo ? 'Invalid image URL' : formData.storeName}
                              </span>
                            </div>
                            {canEditSettings && (
                              <button
                                type="button"
                                onClick={() => {
                                  isDirtyRef.current = true;
                                  setHasUnsavedChanges(true);
                                  setFormData((prev) => ({ ...prev, logoUrl: '' }));
                                }}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer flex items-center gap-1 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" /> Remove
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Favicon */}
                      <div className="space-y-2.5 bg-slate-50/70 p-3 sm:p-4 rounded-xl border border-slate-200/80 overflow-hidden">
                        <label htmlFor="brand-favicon-url" className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Favicon
                        </label>
                        <div className="flex items-center gap-2 min-w-0 w-full">
                          <input
                            id="brand-favicon-url"
                            type="text"
                            name="faviconUrl"
                            value={formData.faviconUrl}
                            onChange={handleChange}
                            disabled={!canEditSettings || uploadingAsset === 'favicon'}
                            placeholder="Favicon URL or choose file"
                            className={`min-w-0 flex-1 bg-white border rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.faviconUrl ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                          />
                          <input
                            type="file"
                            ref={faviconFileRef}
                            onChange={handleFaviconUpload}
                            accept=".png,.ico,.jpg,.jpeg,.webp,.gif,image/png,image/x-icon,image/vnd.microsoft.icon,image/jpeg,image/webp,image/gif"
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={!canEditSettings || uploadingAsset !== null}
                            onClick={() => faviconFileRef.current?.click()}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold transition-all shadow-none cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {uploadingAsset === 'favicon' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> Uploading...
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5 shrink-0" /> Choose File
                              </>
                            )}
                          </button>
                        </div>
                        {fieldErrors.faviconUrl && (
                          <p className="text-xs font-medium text-rose-600">{fieldErrors.faviconUrl}</p>
                        )}

                        {formData.faviconUrl && (
                          <div className="flex items-center justify-between gap-3 pt-1 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="h-9 w-9 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0">
                                {previewErrors.favicon ? (
                                  <ImageIcon className="w-4 h-4 text-rose-400" />
                                ) : (
                                  <img
                                    src={formData.faviconUrl}
                                    alt="Favicon"
                                    onError={() => setPreviewErrors((prev) => ({ ...prev, favicon: true }))}
                                    className="max-h-full max-w-full object-contain"
                                  />
                                )}
                              </div>
                              <span className={`text-xs font-medium truncate ${previewErrors.favicon ? 'text-rose-600' : 'text-slate-600'}`}>
                                {previewErrors.favicon ? 'Invalid image URL' : 'Active Favicon'}
                              </span>
                            </div>
                            {canEditSettings && (
                              <button
                                type="button"
                                onClick={() => {
                                  isDirtyRef.current = true;
                                  setHasUnsavedChanges(true);
                                  setFormData((prev) => ({ ...prev, faviconUrl: '' }));
                                }}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer flex items-center gap-1 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" /> Remove
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Logo & Accepted Payment Methods Side-by-Side Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Footer Logo Card */}
                      <div className="space-y-2.5 bg-slate-50/70 p-3 sm:p-4 rounded-xl border border-slate-200/80 flex flex-col justify-between overflow-hidden">
                        <div className="space-y-2.5">
                          <label htmlFor="brand-footer-logo-url" className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                            <ImageIcon className="w-3.5 h-3.5 text-slate-900 shrink-0" /> Footer Logo
                          </label>
                          <div className="flex items-center gap-2 min-w-0 w-full">
                            <input
                              id="brand-footer-logo-url"
                              type="text"
                              name="footerLogoUrl"
                              value={formData.footerLogoUrl}
                              onChange={handleChange}
                              disabled={!canEditSettings || uploadingAsset === 'footerLogo'}
                              placeholder="Footer logo image URL or choose file"
                              className={`min-w-0 flex-1 bg-white border rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.footerLogoUrl ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                            />
                            <input
                              type="file"
                              ref={footerLogoFileRef}
                              onChange={handleFooterLogoUpload}
                              accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
                              className="hidden"
                            />
                            <button
                              type="button"
                              disabled={!canEditSettings || uploadingAsset !== null}
                              onClick={() => footerLogoFileRef.current?.click()}
                              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 rounded-xl text-xs font-semibold transition-all shadow-none cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {uploadingAsset === 'footerLogo' ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> Uploading...
                                </>
                              ) : (
                                <>
                                  <Upload className="w-3.5 h-3.5 shrink-0" /> Choose File
                                </>
                              )}
                            </button>
                          </div>
                          {fieldErrors.footerLogoUrl && (
                            <p className="text-xs font-medium text-rose-600">{fieldErrors.footerLogoUrl}</p>
                          )}
                        </div>

                        {formData.footerLogoUrl ? (
                          <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between text-white shadow-none mt-2 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {previewErrors.footerLogo ? (
                                <ImageIcon className="w-4 h-4 text-rose-400 shrink-0" />
                              ) : (
                                <img
                                  src={formData.footerLogoUrl}
                                  alt="Footer Logo"
                                  onError={() => setPreviewErrors((prev) => ({ ...prev, footerLogo: true }))}
                                  className="h-7 w-auto max-w-[50px] object-contain shrink-0"
                                />
                              )}
                              <span className={`font-bold text-xs truncate ${previewErrors.footerLogo ? 'text-rose-400' : 'text-white'}`}>
                                {previewErrors.footerLogo ? 'Invalid image URL' : formData.storeName}
                              </span>
                            </div>
                            {canEditSettings && (
                              <button
                                type="button"
                                onClick={() => {
                                  isDirtyRef.current = true;
                                  setHasUnsavedChanges(true);
                                  setFormData((prev) => ({ ...prev, footerLogoUrl: '' }));
                                }}
                                className="text-xs font-medium text-rose-400 hover:text-rose-300 hover:underline cursor-pointer flex items-center gap-1 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" /> Remove
                              </button>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400 italic pt-1">Default: Uses header logo or store name in footer</p>
                        )}
                      </div>

                      {/* Accepted Payment Methods Toggle Card */}
                      <div className="space-y-2.5 bg-slate-50/70 p-3 sm:p-4 rounded-xl border border-slate-200/80 flex flex-col justify-between overflow-hidden">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="brand-show-payment-methods" className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                              <CreditCard className="w-3.5 h-3.5 text-blue-600 shrink-0" /> Accepted Payment Methods
                            </label>
                            <span
                              className={`text-xs sm:text-sm font-bold px-2 sm:px-2.5 py-0.5 rounded-full border ${formData.showPaymentMethods !== false
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                            >
                              {formData.showPaymentMethods !== false ? 'Enabled' : 'Disabled'}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            Show accepted payment methods section in website footer.
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 flex-wrap sm:flex-nowrap">
                          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 opacity-90">
                            {(Array.isArray(formData.paymentMethodsLogos) && formData.paymentMethodsLogos.length > 0
                              ? formData.paymentMethodsLogos.slice(0, 5).map((item: any, idx: number) => ({
                                key: item?.id || `pm-${idx}`,
                                label: typeof item === 'string' ? `Method ${idx + 1}` : item?.name || `Method ${idx + 1}`,
                              }))
                              : [
                                { key: 'bkash', label: 'bKash' },
                                { key: 'nagad', label: 'Nagad' },
                                { key: 'cards', label: 'Cards' },
                                { key: 'cod', label: 'COD' },
                              ]
                            ).map((badge) => (
                              <span
                                key={badge.key}
                                className="px-1.5 sm:px-2 py-0.5 bg-white text-slate-700 font-semibold text-xs rounded border border-slate-200"
                              >
                                {badge.label}
                              </span>
                            ))}
                          </div>
                          <label className={`relative inline-flex items-center shrink-0 ${canEditSettings ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                            <input
                              id="brand-show-payment-methods"
                              type="checkbox"
                              name="showPaymentMethods"
                              disabled={!canEditSettings}
                              checked={formData.showPaymentMethods !== false}
                              onChange={(e) => {
                                if (!canEditSettings) return;
                                setFormData((prev) => ({ ...prev, showPaymentMethods: e.target.checked }));
                                isDirtyRef.current = true;
                                setHasUnsavedChanges(true);
                              }}
                              className="sr-only peer"
                            />
                            <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Contact Information Card */}
                  <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-5">
                    <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-3">
                      Contact Information
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="brand-phone" className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-blue-600" /> Hotline Number
                        </label>
                        <input
                          id="brand-phone"
                          type="text"
                          name="phone"
                          value={formData.phone}
                          onChange={handleChange}
                          disabled={!canEditSettings}
                          placeholder="+8801914575749"
                          className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.phone ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                        />
                        {fieldErrors.phone && (
                          <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.phone}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="brand-email" className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-blue-600" /> Official Email Address
                        </label>
                        <input
                          id="brand-email"
                          type="email"
                          name="email"
                          value={formData.email}
                          onChange={handleChange}
                          disabled={!canEditSettings}
                          placeholder="support@uniqdrop.com"
                          className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.email ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                        />
                        {fieldErrors.email && (
                          <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.email}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="brand-whatsapp" className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp Number
                        </label>
                        <input
                          id="brand-whatsapp"
                          type="text"
                          name="whatsapp"
                          value={formData.whatsapp}
                          onChange={handleChange}
                          disabled={!canEditSettings}
                          placeholder="+8801730655679"
                          className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.whatsapp ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                        />
                        {fieldErrors.whatsapp && (
                          <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.whatsapp}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="brand-address" className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-rose-600" /> Physical Store / Office Address
                        </label>
                        <input
                          id="brand-address"
                          type="text"
                          name="address"
                          value={formData.address}
                          onChange={handleChange}
                          disabled={!canEditSettings}
                          maxLength={300}
                          placeholder="Kazi Office, 27 Road, Tongi West, Gazipur - 1751"
                          className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.address ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                        />
                        {fieldErrors.address && (
                          <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.address}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. THEME & APPEARANCE TAB */}
              {activeTab === 'theme' && (() => {
                const pvPrimary = safeHexOrFallback(formData.primaryColor, DEFAULT_THEME_COLORS.primaryColor);
                const pvSecondary = safeHexOrFallback(formData.secondaryColor, DEFAULT_THEME_COLORS.secondaryColor);
                const pvAccent = safeHexOrFallback(formData.accentColor, DEFAULT_THEME_COLORS.accentColor);
                const pvDanger = safeHexOrFallback(formData.dangerColor, DEFAULT_THEME_COLORS.dangerColor);
                const pvTopbarBg = safeHexOrFallback(formData.topbarBgColor, DEFAULT_THEME_COLORS.topbarBgColor);
                const pvTopbarText = safeHexOrFallback(formData.topbarTextColor, DEFAULT_THEME_COLORS.topbarTextColor);
                const pvHeaderBg = safeHexOrFallback(formData.headerBgColor, DEFAULT_THEME_COLORS.headerBgColor);
                const pvHeaderText = safeHexOrFallback(formData.headerTextColor, DEFAULT_THEME_COLORS.headerTextColor);
                const pvFooterBg = safeHexOrFallback(formData.footerBgColor, DEFAULT_THEME_COLORS.footerBgColor);
                const pvFooterText = safeHexOrFallback(formData.footerTextColor, DEFAULT_THEME_COLORS.footerTextColor);
                const pvPageBg = safeHexOrFallback(formData.pageBgColor, DEFAULT_THEME_COLORS.pageBgColor);
                const pvCardBg = safeHexOrFallback(formData.cardBgColor, DEFAULT_THEME_COLORS.cardBgColor);
                const pvBorder = safeHexOrFallback(formData.borderColor, DEFAULT_THEME_COLORS.borderColor);
                const pvText = safeHexOrFallback(formData.textColor, DEFAULT_THEME_COLORS.textColor);
                const pvTextMuted = safeHexOrFallback(formData.textMutedColor, DEFAULT_THEME_COLORS.textMutedColor);

                const contrastPairs = [
                  { label: 'Top Bar', ratio: getContrastRatio(pvTopbarBg, pvTopbarText) },
                  { label: 'Header', ratio: getContrastRatio(pvHeaderBg, pvHeaderText) },
                  { label: 'Page Text', ratio: getContrastRatio(pvPageBg, pvText) },
                  { label: 'Card Text', ratio: getContrastRatio(pvCardBg, pvText) },
                  { label: 'Footer', ratio: getContrastRatio(pvFooterBg, pvFooterText) },
                ];
                const lowContrastPairs = contrastPairs.filter((p) => p.ratio < 4.5);

                const renderColorControl = (cfg: {
                  key: ThemeColorKey;
                  label: string;
                  badge: string;
                  cssVar: string;
                }) => {
                  const fallback = DEFAULT_THEME_COLORS[cfg.key];
                  const pickerVal = safeHexOrFallback(formData[cfg.key], fallback);
                  const errMsg = fieldErrors[cfg.key];
                  return (
                    <div
                      key={cfg.key}
                      className={`bg-slate-50/70 p-3 sm:p-3.5 rounded-xl border transition-colors flex flex-col gap-1.5 ${errMsg ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200/80 hover:border-slate-300'}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <label
                              htmlFor={`theme-hex-${cfg.key}`}
                              className="text-sm font-medium text-slate-800"
                            >
                              {cfg.label}
                            </label>
                            <span className="text-[11px] font-normal text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                              {cfg.badge}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400 font-mono block mt-0.5">{cfg.cssVar}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="color"
                            name={cfg.key}
                            aria-label={`${cfg.label} color picker`}
                            disabled={!canEditSettings}
                            value={pickerVal}
                            onChange={handleChange}
                            className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white hover:scale-105 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                          />
                          <input
                            id={`theme-hex-${cfg.key}`}
                            type="text"
                            name={cfg.key}
                            aria-label={`${cfg.label} hex code`}
                            disabled={!canEditSettings}
                            value={formData[cfg.key] || ''}
                            onChange={handleChange}
                            placeholder={fallback.toUpperCase()}
                            maxLength={7}
                            className={`w-24 bg-white border rounded-lg px-2 py-1.5 text-sm font-medium uppercase tracking-wider text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors font-mono text-center disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${errMsg ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                          />
                        </div>
                      </div>
                      {errMsg && <p className="text-xs font-medium text-rose-600">{errMsg}</p>}
                    </div>
                  );
                };

                return (
                  <div className="space-y-6">
                    {!canEditSettings && (
                      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                        <span>You have view-only access to Site Settings. Theme presets and color pickers are disabled for your role.</span>
                      </div>
                    )}

                    {/* Header & Presets */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-4">
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <h2 className="text-lg font-bold text-slate-900 leading-tight">
                          Storefront Theme & Colors
                        </h2>
                        <button
                          type="button"
                          disabled={!canEditSettings}
                          onClick={() => {
                            if (!canEditSettings) return;
                            isDirtyRef.current = true;
                            setHasUnsavedChanges(true);
                            setFieldErrors({});
                            setFormData((prev) => ({
                              ...prev,
                              ...presetThemes[0].colors,
                            }));
                          }}
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-xl text-sm font-normal transition-all cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                          <span>Reset Default</span>
                        </button>
                      </div>

                      {/* Curated Presets Grid */}
                      <div>
                        <span className="text-sm font-medium text-slate-600 block mb-2.5">
                          Curated Palettes
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                          {presetThemes.map((preset) => {
                            const isSelected = THEME_COLOR_KEYS.every(
                              (k) => normalizeHexColor(formData[k]) === normalizeHexColor(preset.colors[k])
                            );

                            return (
                              <button
                                key={preset.name}
                                type="button"
                                disabled={!canEditSettings}
                                onClick={() => {
                                  if (!canEditSettings) return;
                                  isDirtyRef.current = true;
                                  setHasUnsavedChanges(true);
                                  setFieldErrors({});
                                  setFormData((prev) => ({
                                    ...prev,
                                    ...preset.colors,
                                  }));
                                }}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 disabled:opacity-60 disabled:cursor-not-allowed ${isSelected
                                  ? 'border-blue-600 ring-2 ring-blue-100 bg-blue-50/40'
                                  : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                                  }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-sm font-medium text-slate-900 truncate">
                                    {preset.name}
                                  </span>
                                  {isSelected && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                                  )}
                                </div>
                                {/* Color Swatch Dots */}
                                <div className="flex items-center gap-1 pt-1 border-t border-slate-100">
                                  <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: preset.colors.primaryColor }} title="Primary" />
                                  <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: preset.colors.secondaryColor }} title="Secondary" />
                                  <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: preset.colors.accentColor }} title="Accent" />
                                  <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: preset.colors.dangerColor }} title="Sale/Deal" />
                                  <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: preset.colors.topbarBgColor }} title="Top Bar" />
                                  <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: preset.colors.footerBgColor }} title="Footer" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Isolated Live Storefront Mini-Preview & WCAG Contrast Check (TH-04, TH-08) */}
                      <div className="pt-2 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-sm font-medium text-slate-600">
                            Isolated Live Storefront Preview
                          </span>
                          {lowContrastPairs.length === 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                              <Check className="w-3 h-3" /> WCAG AA Contrast OK
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                              <ShieldAlert className="w-3 h-3" /> Low contrast: {lowContrastPairs.map((p) => `${p.label} (${p.ratio.toFixed(1)}:1)`).join(', ')}
                            </span>
                          )}
                        </div>

                        <div
                          className="rounded-xl overflow-hidden border"
                          style={{ borderColor: pvBorder, backgroundColor: pvPageBg }}
                        >
                          {/* Mini Topbar */}
                          <div
                            className="px-3 py-1.5 text-[11px] font-medium flex items-center justify-between"
                            style={{ backgroundColor: pvTopbarBg, color: pvTopbarText }}
                          >
                            <span className="truncate">Fast Cash on Delivery across Bangladesh</span>
                            <span className="shrink-0 opacity-90">{formData.phone || '+8801914575749'}</span>
                          </div>

                          {/* Mini Header */}
                          <div
                            className="px-3 py-2 flex items-center justify-between border-b"
                            style={{ backgroundColor: pvHeaderBg, color: pvHeaderText, borderColor: pvBorder }}
                          >
                            <span className="font-bold text-xs">{formData.storeName || 'UniqDrop'}</span>
                            <div className="flex items-center gap-3 text-[11px] font-medium opacity-85">
                              <span>Home</span>
                              <span>Shop</span>
                              <span>Deals</span>
                            </div>
                          </div>

                          {/* Mini Canvas + Product Card */}
                          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                            <div className="space-y-1">
                              <div className="text-xs font-bold" style={{ color: pvText }}>
                                Trending Smart Gadgets
                              </div>
                              <div className="text-[11px]" style={{ color: pvTextMuted }}>
                                SKU: UD-104 • Quality verified nationwide delivery
                              </div>
                              <div className="flex items-center gap-2 pt-1">
                                <span
                                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                  style={{ backgroundColor: pvDanger }}
                                >
                                  -25% SALE
                                </span>
                                <span
                                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                  style={{ backgroundColor: pvAccent }}
                                >
                                  In Stock
                                </span>
                              </div>
                            </div>

                            <div
                              className="p-2.5 rounded-lg border flex items-center justify-between gap-2"
                              style={{ backgroundColor: pvCardBg, borderColor: pvBorder }}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate" style={{ color: pvText }}>
                                  Smart Watch Pro
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <span className="font-bold" style={{ color: pvPrimary }}>৳1,490</span>
                                  <span className="line-through" style={{ color: pvTextMuted }}>৳1,990</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className="px-2 py-1 rounded-md text-[10px] font-semibold text-white"
                                  style={{ backgroundColor: pvSecondary }}
                                >
                                  Cart
                                </span>
                                <span
                                  className="px-2 py-1 rounded-md text-[10px] font-semibold text-white"
                                  style={{ backgroundColor: pvPrimary }}
                                >
                                  Buy Now
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Mini Footer */}
                          <div
                            className="px-3 py-1.5 text-[11px] flex items-center justify-between"
                            style={{ backgroundColor: pvFooterBg, color: pvFooterText }}
                          >
                            <span>© {new Date().getFullYear()} {formData.storeName || 'UniqDrop'}</span>
                            <span className="opacity-80">Privacy • Terms</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 1. Brand & Core Actions */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-4">
                      <div className="border-b border-slate-100 pb-3">
                        <h3 className="text-lg font-bold text-slate-900">Brand & Core Actions</h3>
                        <p className="text-sm text-slate-500 mt-1">
                          Main branding, call-to-action buttons, trust indicators, and promotion tags
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {renderColorControl({ key: 'primaryColor', label: 'Primary Brand', badge: 'Buy Now & Cart', cssVar: '--brand-primary' })}
                        {renderColorControl({ key: 'secondaryColor', label: 'Secondary Tone', badge: 'Secondary Actions & Contrast', cssVar: '--brand-secondary' })}
                        {renderColorControl({ key: 'accentColor', label: 'Accent & Success', badge: 'In-Stock & Badges', cssVar: '--brand-accent' })}
                        {renderColorControl({ key: 'dangerColor', label: 'Flash Sale & Deals', badge: 'Discount Badges', cssVar: '--brand-danger' })}
                      </div>
                    </div>

                    {/* 2. Top Bar & Navigation */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-4">
                      <div className="border-b border-slate-100 pb-3">
                        <h3 className="text-lg font-bold text-slate-900">Navigation & Headers</h3>
                        <p className="text-sm text-slate-500 mt-1">
                          Top announcement strip, sticky navbar, search bar background, and navigation links
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {renderColorControl({ key: 'topbarBgColor', label: 'Top Bar Background', badge: 'Banner Strip', cssVar: '--brand-topbar-bg' })}
                        {renderColorControl({ key: 'topbarTextColor', label: 'Top Bar Text & Icons', badge: 'Contact & Notice', cssVar: '--brand-topbar-text' })}
                        {renderColorControl({ key: 'headerBgColor', label: 'Header Background', badge: 'Sticky Navbar', cssVar: '--brand-header-bg' })}
                        {renderColorControl({ key: 'headerTextColor', label: 'Header Nav & Text', badge: 'Links & Icons', cssVar: '--brand-header-text' })}
                      </div>
                    </div>

                    {/* 3. Canvas, Surfaces & Borders */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-4">
                      <div className="border-b border-slate-100 pb-3">
                        <h3 className="text-lg font-bold text-slate-900">Canvas, Surfaces & Borders</h3>
                        <p className="text-sm text-slate-500 mt-1">
                          Storefront page background, product card containers, and structural dividers
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {renderColorControl({ key: 'pageBgColor', label: 'Page Canvas', badge: 'Body', cssVar: '--brand-page-bg' })}
                        {renderColorControl({ key: 'cardBgColor', label: 'Card Surface', badge: 'Products', cssVar: '--brand-card-bg' })}
                        {renderColorControl({ key: 'borderColor', label: 'Borders & Lines', badge: 'Dividers', cssVar: '--brand-border' })}
                      </div>
                    </div>

                    {/* 4. Typography & Footer */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-4">
                      <div className="border-b border-slate-100 pb-3">
                        <h3 className="text-lg font-bold text-slate-900">Typography & Footer</h3>
                        <p className="text-sm text-slate-500 mt-1">
                          Main body text, subtitles, strikethrough prices, and footer container colors
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {renderColorControl({ key: 'textColor', label: 'Headings & Body Text', badge: 'Main Text', cssVar: '--brand-text' })}
                        {renderColorControl({ key: 'textMutedColor', label: 'Muted & Sub-Text', badge: 'Original Price & SKU', cssVar: '--brand-text-muted' })}
                        {renderColorControl({ key: 'footerBgColor', label: 'Footer Background', badge: 'Bottom Section', cssVar: '--brand-footer-bg' })}
                        {renderColorControl({ key: 'footerTextColor', label: 'Footer Text & Links', badge: 'Copyright & Info', cssVar: '--brand-footer-text' })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 3. TOPBAR ANNOUNCEMENT TAB */}
              {activeTab === 'topbar' && (() => {
                const isTopbarMasterEnabled = formData.showTopBar !== false;
                const safeTopbarBg = safeHexOrFallback(formData.topbarBgColor, DEFAULT_THEME_COLORS.topbarBgColor);
                const safeTopbarText = safeHexOrFallback(formData.topbarTextColor, DEFAULT_THEME_COLORS.topbarTextColor);
                const safeBadgeGrad = safeGradientOrFallback(formData.breakingNoticeBadgeGradient, DEFAULT_BADGE_GRADIENT);
                const storeLabel = formData.storeName || 'UniqDrop';
                const phoneLabel = formData.phone || '+8801914575749';
                const whatsappLabel = formData.whatsapp || '+8801730655679';
                const isStandardModeSelected = formData.topbarMode !== 'ticker';

                return (
                  <div className="space-y-6">
                    {!canEditSettings && (
                      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                        <span>You have view-only access to Site Settings. Topbar and announcement controls are disabled for your role.</span>
                      </div>
                    )}

                    {/* Header & Master Visibility Switch */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h2 className="text-lg font-bold text-slate-900 leading-tight">
                            Topbar & Announcement
                          </h2>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto">
                          <span
                            className={`text-sm font-bold px-3 py-1 rounded-full border ${isTopbarMasterEnabled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                          >
                            {isTopbarMasterEnabled ? 'Active' : 'Disabled'}
                          </span>
                          <label className={`relative inline-flex items-center ${canEditSettings ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                            <input
                              id="topbar-master-toggle"
                              type="checkbox"
                              name="showTopBar"
                              aria-label="Enable or disable website topbar"
                              disabled={!canEditSettings}
                              checked={isTopbarMasterEnabled}
                              onChange={(e) => {
                                if (!canEditSettings) return;
                                setFormData((prev) => ({
                                  ...prev,
                                  showTopBar: e.target.checked,
                                }));
                                isDirtyRef.current = true;
                                setHasUnsavedChanges(true);
                              }}
                              className="sr-only peer"
                            />
                            <div className="w-10 h-5.5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-blue-600"></div>
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Topbar Display Style Selector */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900 leading-tight">Topbar Display Style</h3>
                        </div>
                        <span className="text-sm font-medium text-slate-600">
                          Currently Active:{' '}
                          <strong className={!isTopbarMasterEnabled ? 'text-slate-500 font-bold' : isTickerActive ? 'text-pink-600 font-bold' : 'text-blue-600 font-bold'}>
                            {!isTopbarMasterEnabled
                              ? 'None (Topbar Disabled)'
                              : isTickerActive
                                ? 'Notice & Ticker Bar'
                                : 'Standard Announcement'}
                          </strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {/* Option 1: Standard Announcement */}
                        <button
                          type="button"
                          disabled={!canEditSettings}
                          onClick={() => {
                            if (!canEditSettings) return;
                            setFormData((prev) => ({
                              ...prev,
                              topbarMode: 'standard',
                              showBreakingNotice: false,
                            }));
                            isDirtyRef.current = true;
                            setHasUnsavedChanges(true);
                          }}
                          className={`p-4 rounded-xl border-2 text-left transition-all select-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${isAnnouncementActive
                            ? 'border-blue-600 bg-blue-50/50 shadow-xs ring-2 ring-blue-500/20'
                            : isStandardModeSelected && !isTopbarMasterEnabled
                              ? 'border-slate-300 bg-slate-50/60'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 ${isAnnouncementActive ? 'bg-blue-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-600'
                                  }`}
                              >
                                <Truck className="w-4.5 h-4.5" />
                              </div>
                              <div>
                                <h4 className="text-sm font-bold text-slate-900">Standard Announcement</h4>
                                <p className="text-[11px] text-slate-500">Notice text + Phone & WhatsApp + Social links</p>
                              </div>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isStandardModeSelected ? (isTopbarMasterEnabled ? 'border-blue-600 bg-blue-600' : 'border-slate-400 bg-slate-400') : 'border-slate-300 bg-white'
                                }`}
                            >
                              {isStandardModeSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                            </div>
                          </div>
                          <div className="mt-3.5 flex items-center justify-between text-[11px] font-semibold border-t border-slate-200/60 pt-2.5">
                            <span className="flex items-center gap-1.5 text-slate-600">
                              <span
                                className={`w-2 h-2 rounded-full ${isAnnouncementActive ? 'bg-emerald-500' : 'bg-slate-300'
                                  }`}
                              />
                              {isAnnouncementActive ? 'Selected for Storefront' : !isTopbarMasterEnabled && isStandardModeSelected ? 'Selected (Topbar Disabled)' : 'Click to select'}
                            </span>
                            {isAnnouncementActive && (
                              <span className="text-blue-700 font-bold bg-blue-100/80 px-2 py-0.5 rounded-md text-[10px]">
                                ACTIVE
                              </span>
                            )}
                          </div>
                        </button>

                        {/* Option 2: Notice & Ticker Bar */}
                        <button
                          type="button"
                          disabled={!canEditSettings}
                          onClick={() => {
                            if (!canEditSettings) return;
                            setFormData((prev) => ({
                              ...prev,
                              topbarMode: 'ticker',
                              showBreakingNotice: true,
                            }));
                            isDirtyRef.current = true;
                            setHasUnsavedChanges(true);
                          }}
                          className={`p-4 rounded-xl border-2 text-left transition-all select-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${isTickerActive
                            ? 'border-pink-600 bg-pink-50/50 shadow-xs ring-2 ring-pink-500/20'
                            : !isStandardModeSelected && !isTopbarMasterEnabled
                              ? 'border-slate-300 bg-slate-50/60'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 ${isTickerActive ? 'bg-pink-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-600'
                                  }`}
                              >
                                <Radio className="w-4.5 h-4.5 animate-pulse" />
                              </div>
                              <div>
                                <h4 className="text-sm font-bold text-slate-900">Notice & Ticker Bar</h4>
                                <p className="text-[11px] text-slate-500">Animated capsule marquee with live pulsing badge</p>
                              </div>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${!isStandardModeSelected ? (isTopbarMasterEnabled ? 'border-pink-600 bg-pink-600' : 'border-slate-400 bg-slate-400') : 'border-slate-300 bg-white'
                                }`}
                            >
                              {!isStandardModeSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                            </div>
                          </div>
                          <div className="mt-3.5 flex items-center justify-between text-[11px] font-semibold border-t border-slate-200/60 pt-2.5">
                            <span className="flex items-center gap-1.5 text-slate-600">
                              <span
                                className={`w-2 h-2 rounded-full ${isTickerActive ? 'bg-pink-500' : 'bg-slate-300'
                                  }`}
                              />
                              {isTickerActive ? 'Selected for Storefront' : !isTopbarMasterEnabled && !isStandardModeSelected ? 'Selected (Topbar Disabled)' : 'Click to select'}
                            </span>
                            {isTickerActive && (
                              <span className="text-pink-700 font-bold bg-pink-100/80 px-2 py-0.5 rounded-md text-[10px]">
                                ACTIVE
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Announcement Info */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-5">
                      <div className="border-b border-slate-100 pb-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900 leading-tight">
                            Announcement Info
                          </h3>
                        </div>

                        <div className="flex items-center gap-3">
                          {!isTopbarMasterEnabled ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                              Topbar Disabled
                            </span>
                          ) : isAnnouncementActive ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                              Active on Website
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canEditSettings}
                              onClick={() => {
                                if (!canEditSettings) return;
                                setFormData((prev) => ({
                                  ...prev,
                                  topbarMode: 'standard',
                                  showBreakingNotice: false,
                                }));
                                isDirtyRef.current = true;
                                setHasUnsavedChanges(true);
                              }}
                              className="text-sm font-normal px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Select Standard Style
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Dedicated Interactive Live Demo Strip matching TopBar.tsx on Mobile & Desktop (TB-07) */}
                      <div className="space-y-1.5">
                        <div className="rounded-xl overflow-hidden border border-slate-200/80 shadow-2xs">
                          <div
                            style={{
                              backgroundColor: safeTopbarBg,
                              color: safeTopbarText,
                            }}
                            className="w-full text-[11px] sm:text-xs py-2 px-3 sm:px-4 border-b border-black/10 font-medium tracking-wide transition-colors select-none"
                          >
                            <div className="flex items-center justify-between gap-2 sm:gap-4 w-full box-border">
                              {/* Left Side: Announcement Text (matches TopBar.tsx: hidden on < sm, shown on sm+) */}
                              <div className="hidden sm:flex items-center gap-1.5 min-w-0" style={{ color: 'inherit' }}>
                                <span className="font-medium whitespace-nowrap text-[11px] sm:text-xs truncate" style={{ color: 'inherit' }}>
                                  {formData.announcementText || `🎉 Welcome to ${storeLabel}! Fast Cash on Delivery across all Bangladesh | Extra 10% OFF with code UNIQ10`}
                                </span>
                              </div>

                              {/* Right Side: Support Phone, WhatsApp Number & Social Icons (always visible on mobile & desktop) */}
                              <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3.5 w-full sm:w-auto shrink-0" style={{ color: 'inherit' }}>
                                <div className="flex items-center gap-1 sm:gap-1.5 opacity-90 shrink-0" style={{ color: 'inherit' }}>
                                  <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                                    <path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.06-.24c1.12.37 2.33.57 3.53.57a1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.2.2 2.41.57 3.53a1 1 0 01-.25 1.06l-2.2 2.2z" />
                                  </svg>
                                  <span className="font-semibold text-[11px] sm:text-xs whitespace-nowrap" style={{ color: 'inherit' }}>
                                    {phoneLabel}
                                  </span>
                                </div>

                                <span className="opacity-25 text-[11px] sm:text-xs select-none shrink-0" aria-hidden="true" style={{ color: 'inherit' }}>|</span>

                                <div className="flex items-center gap-1 sm:gap-1.5 opacity-90 shrink-0" style={{ color: 'inherit' }}>
                                  <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                                    <path d="M12.011 0C5.384 0 0 5.385 0 12.012c0 2.116.552 4.172 1.6 5.981L.055 24l6.183-1.62a11.982 11.982 0 005.773 1.488h.005c6.626 0 12.011-5.385 12.011-12.012C24 5.385 18.636 0 12.011 0zm6.99 17.004c-.288.811-1.42 1.484-2.348 1.684-.633.136-1.458.243-4.238-.913-3.558-1.478-5.852-5.093-6.03-5.331-.177-.238-1.442-1.92-1.442-3.662 0-1.742.91-2.598 1.233-2.951.324-.353.708-.442.943-.442.235 0 .471.002.678.012.218.01.511-.083.797.603.288.687.973 2.381 1.058 2.553.085.172.142.374.028.601-.113.228-.171.37-.342.571-.171.2-.361.447-.516.6-.172.171-.351.357-.151.7.201.343.89 1.469 1.91 2.379 1.313 1.171 2.42 1.534 2.763 1.706.343.172.544.143.744-.086.2-.228.857-1.002 1.086-1.345.228-.343.457-.285.771-.171.314.114 1.999.943 2.342 1.114.343.171.571.257.657.4.086.143.086.828-.202 1.639z" />
                                  </svg>
                                  <span className="font-semibold text-[11px] sm:text-xs whitespace-nowrap" style={{ color: 'inherit' }}>
                                    {whatsappLabel}
                                  </span>
                                </div>

                                {(() => {
                                  const hasFb = Boolean(sanitizeOptionalSocialUrl(formData.facebookUrl));
                                  const hasIg = Boolean(sanitizeOptionalSocialUrl(formData.instagramUrl));
                                  const hasYt = Boolean(sanitizeOptionalSocialUrl(formData.youtubeUrl));
                                  const hasTt = Boolean(sanitizeOptionalSocialUrl(formData.tiktokUrl));
                                  if (!hasFb && !hasIg && !hasYt && !hasTt) return null;
                                  return (
                                    <>
                                      <span className="opacity-25 text-[11px] sm:text-xs select-none shrink-0" aria-hidden="true" style={{ color: 'inherit' }}>|</span>
                                      <div className="flex items-center gap-1 sm:gap-2 shrink-0" style={{ color: 'inherit' }}>
                                        {hasFb && (
                                          <span title="Facebook" className="p-0.5 sm:p-1 opacity-90 rounded flex items-center justify-center shrink-0 cursor-default" style={{ color: 'inherit' }}>
                                            <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                                              <path d="M9 8H6v4h3v12h5V12h3.642L18 8h-4V6.333C14 5.374 14.5 5 15.5 5H18V0h-3.808C10.592 0 9 1.583 9 4.615V8z" />
                                            </svg>
                                          </span>
                                        )}
                                        {hasIg && (
                                          <span title="Instagram" className="p-0.5 sm:p-1 opacity-90 rounded flex items-center justify-center shrink-0 cursor-default" style={{ color: 'inherit' }}>
                                            <Instagram className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" style={{ color: 'inherit' }} />
                                          </span>
                                        )}
                                        {hasYt && (
                                          <span title="YouTube" className="p-0.5 sm:p-1 opacity-90 rounded flex items-center justify-center shrink-0 cursor-default" style={{ color: 'inherit' }}>
                                            <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                                              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                                            </svg>
                                          </span>
                                        )}
                                        {hasTt && (
                                          <span title="TikTok" className="p-0.5 sm:p-1 opacity-90 rounded flex items-center justify-center shrink-0 cursor-default" style={{ color: 'inherit' }}>
                                            <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" viewBox="0 0 24 24">
                                              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .56.04.83.12V9.37a6.26 6.26 0 0 0-1-.08 6.34 6.34 0 1 0 6.34 6.34V9.6a8.16 8.16 0 0 0 4.94 1.64V7.78a4.85 4.85 0 0 1-1-.09z" />
                                            </svg>
                                          </span>
                                        )}
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 sm:hidden">
                          Note: On mobile (&lt;640px), Standard mode displays Hotline, WhatsApp &amp; Social icons.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        {/* Left Column: Announcement Text & Presets */}
                        <div className="lg:col-span-7 space-y-3">
                          <div>
                            <label htmlFor="topbar-announcement-text" className="block text-sm font-medium text-slate-700 mb-1.5">
                              Announcement Text
                            </label>
                            <input
                              id="topbar-announcement-text"
                              type="text"
                              name="announcementText"
                              value={formData.announcementText}
                              onChange={handleChange}
                              disabled={!canEditSettings || !isTopbarMasterEnabled}
                              maxLength={300}
                              placeholder="🎉 Fast Cash on Delivery across all Bangladesh | Code: UNIQ10 for 10% OFF"
                              className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:opacity-60 disabled:bg-slate-100 disabled:cursor-not-allowed ${fieldErrors.announcementText ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                            />
                            {fieldErrors.announcementText && (
                              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.announcementText}</p>
                            )}
                          </div>

                          {/* Quick Preset */}
                          <div>
                            <span className="text-sm font-medium text-slate-600 block mb-1.5">
                              Quick Preset
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {[
                                {
                                  label: '🎉 Welcome & 10% Coupon',
                                  text: `🎉 Welcome to ${storeLabel}! Fast Cash on Delivery across all Bangladesh | Extra 10% OFF with code UNIQ10`,
                                },
                                {
                                  label: '🚚 Free Delivery Promo',
                                  text: '🚚 Free Delivery on all orders over ৳3,000 across Bangladesh | Cash on Delivery Available',
                                },
                                {
                                  label: '⚡ Mega Flash Sale',
                                  text: '⚡ MEGA FLASH SALE IS LIVE! Up to 50% OFF on trending items | Limited Time Offer',
                                },
                                {
                                  label: '📞 24/7 Hotline Support',
                                  text: `📞 Customer Care Hotline: ${phoneLabel} | Fast Delivery & Easy Return Policy`,
                                },
                              ].map((preset, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={!canEditSettings || !isTopbarMasterEnabled}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, announcementText: preset.text }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-blue-300 bg-slate-50/70 hover:bg-blue-50/50 text-xs font-normal text-slate-700 hover:text-blue-700 transition-colors cursor-pointer text-left leading-snug disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Right Column: Contact Numbers */}
                        <div className="lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 sm:gap-3">
                            <div>
                              <label htmlFor="topbar-phone" className="text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                                <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <span className="truncate">Hotline Number</span>
                              </label>
                              <input
                                id="topbar-phone"
                                type="text"
                                name="phone"
                                value={formData.phone}
                                onChange={handleChange}
                                disabled={!canEditSettings}
                                placeholder="+8801914575749"
                                className={`w-full bg-white border rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.phone ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                              />
                              {fieldErrors.phone && (
                                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.phone}</p>
                              )}
                            </div>

                            <div>
                              <label htmlFor="topbar-whatsapp" className="text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span className="truncate">WhatsApp Number</span>
                              </label>
                              <input
                                id="topbar-whatsapp"
                                type="text"
                                name="whatsapp"
                                value={formData.whatsapp}
                                onChange={handleChange}
                                disabled={!canEditSettings}
                                placeholder="+8801730655679"
                                className={`w-full bg-white border rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.whatsapp ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                              />
                              {fieldErrors.whatsapp && (
                                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.whatsapp}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Topbar Color Scheme */}
                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm sm:text-base font-bold text-slate-900">
                            Topbar Color Scheme
                          </h4>
                          <span className="text-xs sm:text-sm font-medium text-slate-500 hidden sm:inline">
                            Customize background &amp; text colors
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {/* Background Color */}
                          <div className={`bg-slate-50/70 p-4 rounded-xl border space-y-3 ${fieldErrors.topbarBgColor ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200/80'}`}>
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <label htmlFor="topbar-bg-hex" className="text-sm font-medium text-slate-800 block">Top Bar Background</label>
                                <span className="text-xs text-slate-400 font-mono block mt-0.5">--brand-topbar-bg</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  name="topbarBgColor"
                                  aria-label="Top Bar Background color picker"
                                  disabled={!canEditSettings}
                                  value={safeTopbarBg}
                                  onChange={handleChange}
                                  className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white hover:scale-105 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <input
                                  id="topbar-bg-hex"
                                  type="text"
                                  name="topbarBgColor"
                                  aria-label="Top Bar Background hex code"
                                  disabled={!canEditSettings}
                                  value={formData.topbarBgColor || ''}
                                  onChange={handleChange}
                                  placeholder="#0052D4"
                                  maxLength={7}
                                  className={`w-24 bg-white border rounded-lg px-2 py-1.5 text-sm font-medium uppercase tracking-wider text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors font-mono text-center disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.topbarBgColor ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                                />
                              </div>
                            </div>
                            {fieldErrors.topbarBgColor && (
                              <p className="text-xs font-medium text-rose-600">{fieldErrors.topbarBgColor}</p>
                            )}

                            <div className="pt-2 border-t border-slate-200/70 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Presets:</span>
                              {[
                                { name: 'Cobalt', hex: '#0052d4' },
                                { name: 'Electric', hex: '#0160fd' },
                                { name: 'Obsidian', hex: '#090e17' },
                                { name: 'Royal', hex: '#1e40af' },
                                { name: 'Emerald', hex: '#047857' },
                                { name: 'Crimson', hex: '#e11d48' },
                                { name: 'Violet', hex: '#6d28d9' },
                              ].map((swatch) => (
                                <button
                                  key={swatch.hex}
                                  type="button"
                                  disabled={!canEditSettings}
                                  title={swatch.name}
                                  aria-label={`Set Top Bar Background to ${swatch.name}`}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, topbarBgColor: swatch.hex }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                  }}
                                  className="w-5 h-5 rounded-md border border-slate-300 hover:scale-115 transition-transform cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  style={{ backgroundColor: swatch.hex }}
                                />
                              ))}
                            </div>
                          </div>

                          {/* Text & Icons Color */}
                          <div className={`bg-slate-50/70 p-4 rounded-xl border space-y-3 ${fieldErrors.topbarTextColor ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200/80'}`}>
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <label htmlFor="topbar-text-hex" className="text-sm font-medium text-slate-800 block">Top Bar Text &amp; Icons</label>
                                <span className="text-xs text-slate-400 font-mono block mt-0.5">--brand-topbar-text</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  name="topbarTextColor"
                                  aria-label="Top Bar Text color picker"
                                  disabled={!canEditSettings}
                                  value={safeTopbarText}
                                  onChange={handleChange}
                                  className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white hover:scale-105 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <input
                                  id="topbar-text-hex"
                                  type="text"
                                  name="topbarTextColor"
                                  aria-label="Top Bar Text hex code"
                                  disabled={!canEditSettings}
                                  value={formData.topbarTextColor || ''}
                                  onChange={handleChange}
                                  placeholder="#FFFFFF"
                                  maxLength={7}
                                  className={`w-24 bg-white border rounded-lg px-2 py-1.5 text-sm font-medium uppercase tracking-wider text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors font-mono text-center disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.topbarTextColor ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                                />
                              </div>
                            </div>
                            {fieldErrors.topbarTextColor && (
                              <p className="text-xs font-medium text-rose-600">{fieldErrors.topbarTextColor}</p>
                            )}

                            <div className="pt-2 border-t border-slate-200/70 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Presets:</span>
                              {[
                                { name: 'White', hex: '#ffffff' },
                                { name: 'Ice Slate', hex: '#f8fafc' },
                                { name: 'Cyan Glow', hex: '#e0f2fe' },
                                { name: 'Warm Amber', hex: '#fef3c7' },
                                { name: 'Dark Slate', hex: '#0f172a' },
                              ].map((swatch) => (
                                <button
                                  key={swatch.hex}
                                  type="button"
                                  disabled={!canEditSettings}
                                  title={swatch.name}
                                  aria-label={`Set Top Bar Text to ${swatch.name}`}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, topbarTextColor: swatch.hex }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                  }}
                                  className="w-5 h-5 rounded-md border border-slate-300 hover:scale-115 transition-transform cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  style={{ backgroundColor: swatch.hex }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Notice & Ticker Bar Section */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-5">
                      <div className="border-b border-slate-100 pb-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900 leading-tight">
                            Notice &amp; Ticker Bar
                          </h3>
                        </div>

                        <div className="flex items-center gap-3">
                          {!isTopbarMasterEnabled ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                              Topbar Disabled
                            </span>
                          ) : isTickerActive ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-bold bg-pink-50 text-pink-700 border border-pink-200">
                              <span className="w-2 h-2 rounded-full bg-pink-500 animate-pulse" />
                              Active on Website
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canEditSettings}
                              onClick={() => {
                                if (!canEditSettings) return;
                                setFormData((prev) => ({
                                  ...prev,
                                  topbarMode: 'ticker',
                                  showBreakingNotice: true,
                                }));
                                isDirtyRef.current = true;
                                setHasUnsavedChanges(true);
                              }}
                              className="text-sm font-normal px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-pink-50 text-slate-700 hover:text-pink-700 border border-slate-200 hover:border-pink-300 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Select Ticker Style
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Dedicated Interactive Live Demo Strip inside Notice & Ticker Bar card */}
                      <div className="rounded-xl overflow-hidden shadow-2xs">
                        <div
                          style={{
                            backgroundColor: safeTopbarBg,
                            color: safeTopbarText,
                          }}
                          className="w-full py-2 px-2.5 sm:px-4 font-medium tracking-wide transition-colors select-none overflow-hidden"
                        >
                          <div className="w-full flex items-center justify-center box-border">
                            <div
                              className="relative flex items-center border-[1.5px] border-transparent rounded-[14px] sm:rounded-[16px] p-0.5 pr-3.5 sm:pr-4 select-none overflow-hidden h-[39px] sm:h-[43px] w-full max-w-[1320px] shadow-[0_0_12px_rgba(255,42,109,0.2)]"
                              style={{
                                backgroundImage: `linear-gradient(#ffffff, #ffffff), ${safeBadgeGrad.includes('gradient(') ? safeBadgeGrad : `linear-gradient(${safeBadgeGrad}, ${safeBadgeGrad})`}`,
                                backgroundOrigin: 'border-box',
                                backgroundClip: 'padding-box, border-box',
                              }}
                            >
                              <div
                                className="relative flex items-center justify-center gap-1.5 ml-[2px] px-[12px] sm:px-[14px] h-[28px] sm:h-[32px] rounded-[10px] sm:rounded-[12px] text-white font-semibold text-[14px] sm:text-[15px] shrink-0 select-none shadow-xs text-center"
                                style={{ background: safeBadgeGrad }}
                              >
                                {formData.breakingNoticePulseDot !== false && (
                                  <span className="relative flex h-2 w-2 items-center justify-center shrink-0">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white"></span>
                                  </span>
                                )}
                                {formData.breakingNoticeIcon && formData.breakingNoticeIcon !== 'none' && (
                                  <span className="text-[13px] sm:text-[15px] leading-none shrink-0 flex items-center justify-center" aria-hidden="true">
                                    {formData.breakingNoticeIcon}
                                  </span>
                                )}
                                <span className="whitespace-nowrap tracking-tight font-semibold text-center leading-none flex items-center justify-center">
                                  {formData.breakingNoticeBadgeText || 'ব্রেকিং নিউজ'}
                                </span>
                              </div>

                              <TickerMarquee
                                text={formData.breakingNoticeText}
                                speed={formData.breakingNoticeSpeed}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Form Fields Grid */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        {/* Notice Text & Presets (7 cols) */}
                        <div className="lg:col-span-7 space-y-4">
                          <div>
                            <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
                              <label htmlFor="topbar-breaking-text" className="text-sm font-medium text-slate-700">
                                Notice Ticker Text
                              </label>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={!canEditSettings || !isTopbarMasterEnabled}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({
                                      ...prev,
                                      breakingNoticeText: 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি',
                                    }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                    showToast('Default notice text restored', 'info');
                                  }}
                                  title="Restore default text"
                                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-normal text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 px-2.5 py-1 rounded-md transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Default</span>
                                </button>
                              </div>
                            </div>

                            <div className={`border rounded-xl overflow-hidden focus-within:ring-1 bg-white transition-all ${fieldErrors.breakingNoticeText ? 'border-rose-400 focus-within:border-rose-500 focus-within:ring-rose-500/20' : 'border-slate-200 focus-within:border-pink-500 focus-within:ring-pink-500/20'}`}>
                              <div className="bg-slate-50/90 border-b border-slate-200/80 px-2.5 py-1.5 flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mr-1">
                                  <Smile className="w-3.5 h-3.5 text-pink-500" />
                                  <span>Emoji:</span>
                                </span>
                                {['🔥', '⚡', '🎉', '📢', '🚚', '🏷️', '🎁', '✨', '⭐', '৳', '🛍️', '⏰', '🔔', '💥'].map((emo) => (
                                  <button
                                    key={emo}
                                    type="button"
                                    disabled={!canEditSettings || !isTopbarMasterEnabled}
                                    onClick={() => insertNoticeTextAtCursor(emo)}
                                    title={`Insert ${emo}`}
                                    className="w-7 h-7 rounded-md hover:bg-white border border-transparent hover:border-slate-200 text-sm flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {emo}
                                  </button>
                                ))}
                              </div>

                              <textarea
                                id="topbar-breaking-text"
                                ref={noticeTextareaRef}
                                rows={3}
                                name="breakingNoticeText"
                                disabled={!canEditSettings || !isTopbarMasterEnabled}
                                maxLength={600}
                                value={formData.breakingNoticeText || ''}
                                onChange={handleChange}
                                placeholder="প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি"
                                className="w-full bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none resize-none leading-relaxed border-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                              />
                            </div>
                            {fieldErrors.breakingNoticeText && (
                              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.breakingNoticeText}</p>
                            )}
                          </div>

                          {/* Quick Presets */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium text-slate-600">
                                Quick Preset
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {[
                                {
                                  label: '📢 প্রি-অর্ডার',
                                  text: 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি',
                                },
                                {
                                  label: '🔥 মেগা ডিল',
                                  text: 'মেগা সেল চলছে! নির্দিষ্ট পণ্যে ৫০% পর্যন্ত আকর্ষণীয় মূল্যছাড় — স্টক দ্রুত শেষ হচ্ছে!',
                                },
                                {
                                  label: '🚚 ফ্রি ডেলিভারি',
                                  text: 'সারা দেশে ফ্রি হোম ডেলিভারি ও ক্যাশ অন ডেলিভারি সুবিধা চালু রয়েছে!',
                                },
                                {
                                  label: '🏷️ কুপন ছাড়',
                                  text: 'আজকের স্পেশাল অফার! UNIQ10 কুপন কোড ব্যবহারে পাচ্ছেন যেকোনো অর্ডারে ফ্ল্যাট ১০% ডিসকাউন্ট',
                                },
                                {
                                  label: '🎁 বিশেষ উপহার',
                                  text: 'ঈদ স্পেশাল মেগা অফার — প্রতিটি অর্ডারের সাথে পাচ্ছেন নিশ্চিত সারপ্রাইজ গিফট!',
                                },
                                {
                                  label: '✨ নতুন কালেকশন',
                                  text: 'নতুন ট্রেন্ডিং গ্যাজেট কালেকশন এখন লাইভ! সেরা কোয়ালিটিতে এখনই অর্ডার করুন।',
                                },
                                {
                                  label: '📞 হেল্পলাইন',
                                  text: `যেকোনো তথ্যের জন্য কল করুন আমাদের হেল্পলাইনে: ${phoneLabel} (সকাল ৯টা - রাত ১১টা)`,
                                },
                              ].map((preset, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={!canEditSettings || !isTopbarMasterEnabled}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, breakingNoticeText: preset.text }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-pink-300 bg-slate-50/70 hover:bg-pink-50/50 text-xs font-normal text-slate-700 hover:text-pink-700 transition-colors cursor-pointer text-left leading-snug disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Target Link Input & Mobile Toggle */}
                          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label htmlFor="topbar-notice-link" className="block text-sm font-medium text-slate-700 mb-1.5">
                                Click Target URL / Route (Optional)
                              </label>
                              <input
                                id="topbar-notice-link"
                                type="text"
                                name="breakingNoticeLink"
                                disabled={!canEditSettings || !isTopbarMasterEnabled}
                                value={formData.breakingNoticeLink || ''}
                                onChange={handleChange}
                                placeholder="e.g. /shop or https://..."
                                className={`w-full h-[42px] bg-white border rounded-xl px-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.breakingNoticeLink ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-pink-500'}`}
                              />
                              {fieldErrors.breakingNoticeLink && (
                                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.breakingNoticeLink}</p>
                              )}
                            </div>

                            <div>
                              <label htmlFor="topbar-show-mobile" className="block text-sm font-medium text-slate-700 mb-1.5">
                                Display on Mobile
                              </label>
                              <div className="flex items-center justify-between h-[42px] px-3.5 bg-white border border-slate-200 rounded-xl">
                                <span className="text-sm font-medium text-slate-700">
                                  {formData.breakingNoticeShowOnMobile !== false ? 'Show on Mobile' : 'Hidden on Mobile'}
                                </span>
                                <label className={`relative inline-flex items-center shrink-0 ${canEditSettings && isTopbarMasterEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                                  <input
                                    id="topbar-show-mobile"
                                    type="checkbox"
                                    name="breakingNoticeShowOnMobile"
                                    disabled={!canEditSettings || !isTopbarMasterEnabled}
                                    checked={formData.breakingNoticeShowOnMobile !== false}
                                    onChange={(e) => {
                                      if (!canEditSettings) return;
                                      setFormData((prev) => ({ ...prev, breakingNoticeShowOnMobile: e.target.checked }));
                                      isDirtyRef.current = true;
                                      setHasUnsavedChanges(true);
                                    }}
                                    className="sr-only peer"
                                  />
                                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-pink-600"></div>
                                </label>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Badge Customization & Controls (5 cols) */}
                        <div className="lg:col-span-5 space-y-3.5 lg:border-l lg:border-slate-100 lg:pl-5">
                          {/* Badge Text & Pulsing Dot */}
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label htmlFor="topbar-badge-title" className="block text-sm font-medium text-slate-700 mb-1.5">Badge Title</label>
                              <input
                                id="topbar-badge-title"
                                type="text"
                                name="breakingNoticeBadgeText"
                                disabled={!canEditSettings || !isTopbarMasterEnabled}
                                maxLength={40}
                                value={formData.breakingNoticeBadgeText || ''}
                                onChange={handleChange}
                                placeholder="ব্রেকিং নিউজ"
                                className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.breakingNoticeBadgeText ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-pink-500'}`}
                              />
                              {fieldErrors.breakingNoticeBadgeText && (
                                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.breakingNoticeBadgeText}</p>
                              )}
                            </div>

                            <div>
                              <span className="block text-sm font-medium text-slate-700 mb-1.5">Live Pulse Dot</span>
                              <label htmlFor="topbar-pulse-dot" className={`flex items-center gap-1.5 mt-2.5 ${canEditSettings && isTopbarMasterEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                                <input
                                  id="topbar-pulse-dot"
                                  type="checkbox"
                                  name="breakingNoticePulseDot"
                                  disabled={!canEditSettings || !isTopbarMasterEnabled}
                                  checked={formData.breakingNoticePulseDot !== false}
                                  onChange={(e) => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, breakingNoticePulseDot: e.target.checked }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                  }}
                                  className="w-4 h-4 text-pink-600 rounded border-slate-300 focus:ring-pink-500 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-pink-500 animate-ping"></span> Active Dot
                                </span>
                              </label>
                            </div>
                          </div>

                          {/* Badge Icon Selector */}
                          <div>
                            <label htmlFor="topbar-badge-icon" className="block text-sm font-medium text-slate-700 mb-1.5">
                              Badge Icon
                            </label>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                disabled={!canEditSettings || !isTopbarMasterEnabled}
                                onClick={() => {
                                  if (!canEditSettings) return;
                                  setFormData((prev) => ({ ...prev, breakingNoticeIcon: '' }));
                                  isDirtyRef.current = true;
                                  setHasUnsavedChanges(true);
                                }}
                                title="Remove emoji / No icon"
                                className={`h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${!formData.breakingNoticeIcon || formData.breakingNoticeIcon === 'none'
                                  ? 'border-pink-500 bg-pink-50 text-pink-700'
                                  : 'border-slate-200 hover:border-slate-300 bg-white text-slate-600'
                                  }`}
                              >
                                <Ban className="w-3 h-3 opacity-70" />
                                <span>None</span>
                              </button>

                              {['📢', '🔥', '⚡', '🔔', '🎉', '🎁', '🏷️'].map((icon) => (
                                <button
                                  key={icon}
                                  type="button"
                                  disabled={!canEditSettings || !isTopbarMasterEnabled}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, breakingNoticeIcon: icon }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                  }}
                                  className={`w-8.5 h-8.5 rounded-lg border text-[15px] flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${formData.breakingNoticeIcon === icon
                                    ? 'border-pink-500 bg-pink-50 scale-110 ring-1 ring-pink-500/30'
                                    : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                                    }`}
                                >
                                  {icon}
                                </button>
                              ))}

                              <input
                                id="topbar-badge-icon"
                                type="text"
                                name="breakingNoticeIcon"
                                disabled={!canEditSettings || !isTopbarMasterEnabled}
                                maxLength={16}
                                value={formData.breakingNoticeIcon || ''}
                                onChange={handleChange}
                                placeholder="Custom"
                                className={`w-24 bg-white border rounded-lg px-2.5 py-1.5 text-sm font-medium text-center text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.breakingNoticeIcon ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-pink-500'}`}
                              />
                            </div>
                            {fieldErrors.breakingNoticeIcon && (
                              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.breakingNoticeIcon}</p>
                            )}
                          </div>

                          {/* Scroll Speed Selection */}
                          <div>
                            <span className="block text-sm font-medium text-slate-700 mb-1.5">
                              Animation Speed
                            </span>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {[
                                { id: 'slow', label: 'Slow' },
                                { id: 'normal', label: 'Normal' },
                                { id: 'fast', label: 'Fast' },
                                { id: 'superfast', label: 'Super Fast' },
                              ].map((spd) => (
                                <button
                                  key={spd.id}
                                  type="button"
                                  disabled={!canEditSettings || !isTopbarMasterEnabled}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, breakingNoticeSpeed: spd.id as any }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                  }}
                                  className={`py-1.5 px-2 rounded-xl border text-center transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${(formData.breakingNoticeSpeed || 'normal') === spd.id
                                    ? 'border-pink-500 bg-pink-50/80 text-pink-700 font-semibold'
                                    : 'border-slate-200 hover:border-slate-300 bg-white text-slate-600 font-medium'
                                    }`}
                                >
                                  <div className="text-xs leading-tight">{spd.label}</div>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Badge Gradient Presets */}
                          <div>
                            <label htmlFor="topbar-badge-gradient" className="block text-sm font-medium text-slate-700 mb-1.5">Badge Color Gradient</label>
                            <div className="grid grid-cols-2 gap-1.5 mb-2">
                              {[
                                {
                                  name: 'Pink Rose (Ref)',
                                  gradient: 'linear-gradient(135deg, #ff2a6d 0%, #ff5e62 100%)',
                                },
                                {
                                  name: 'Electric Blue',
                                  gradient: 'linear-gradient(135deg, #0160FD 0%, #0052d4 100%)',
                                },
                                {
                                  name: 'Sunset Orange',
                                  gradient: 'linear-gradient(135deg, #ff5e3a 0%, #ff2a68 100%)',
                                },
                                {
                                  name: 'Emerald Mint',
                                  gradient: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                                },
                              ].map((preset) => (
                                <button
                                  key={preset.name}
                                  type="button"
                                  disabled={!canEditSettings || !isTopbarMasterEnabled}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setFormData((prev) => ({ ...prev, breakingNoticeBadgeGradient: preset.gradient }));
                                    isDirtyRef.current = true;
                                    setHasUnsavedChanges(true);
                                    setFieldErrors((prev) => { const next = { ...prev }; delete next.breakingNoticeBadgeGradient; return next; });
                                  }}
                                  className={`flex items-center gap-2 p-1.5 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${formData.breakingNoticeBadgeGradient === preset.gradient
                                    ? 'border-pink-500 ring-1 ring-pink-500/30 bg-slate-50'
                                    : 'border-slate-200 hover:border-slate-300 bg-white'
                                    }`}
                                >
                                  <span
                                    className="w-4 h-4 rounded-full shrink-0 shadow-2xs border border-white"
                                    style={{ background: preset.gradient }}
                                  />
                                  <span className="text-xs font-semibold text-slate-700 truncate">{preset.name}</span>
                                </button>
                              ))}
                            </div>
                            <input
                              id="topbar-badge-gradient"
                              type="text"
                              name="breakingNoticeBadgeGradient"
                              disabled={!canEditSettings || !isTopbarMasterEnabled}
                              maxLength={240}
                              value={formData.breakingNoticeBadgeGradient || ''}
                              onChange={handleChange}
                              placeholder="linear-gradient(135deg, #ff2a6d 0%, #ff5e62 100%)"
                              className={`w-full bg-white border rounded-lg px-3 py-2 text-sm font-mono text-slate-700 placeholder:text-slate-400 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${fieldErrors.breakingNoticeBadgeGradient ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-pink-500'}`}
                            />
                            {fieldErrors.breakingNoticeBadgeGradient && (
                              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.breakingNoticeBadgeGradient}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 4. SOCIAL MEDIA LINKS TAB */}
              {activeTab === 'social' && (() => {
                const socialFields: Array<{
                  key: SocialLinkKey;
                  id: string;
                  label: string;
                  placeholder: string;
                }> = [
                    {
                      key: 'facebookUrl',
                      id: 'social-facebook-url',
                      label: 'Facebook Page URL',
                      placeholder: 'https://facebook.com/uniqdropbd',
                    },
                    {
                      key: 'instagramUrl',
                      id: 'social-instagram-url',
                      label: 'Instagram Page URL',
                      placeholder: 'https://instagram.com/uniqdropbd',
                    },
                    {
                      key: 'tiktokUrl',
                      id: 'social-tiktok-url',
                      label: 'TikTok Profile URL',
                      placeholder: 'https://tiktok.com/@uniqdrop',
                    },
                    {
                      key: 'youtubeUrl',
                      id: 'social-youtube-url',
                      label: 'YouTube Channel URL',
                      placeholder: 'https://youtube.com/@uniqdrop',
                    },
                  ];

                return (
                  <div className="space-y-4">
                    {!canEditSettings && (
                      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                        <span>You have view-only access to Site Settings. Social media links cannot be edited by your role.</span>
                      </div>
                    )}

                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-5">
                      <div className="border-b border-slate-100 pb-3">
                        <h2 className="text-lg font-bold text-slate-900">
                          Social Media Page Links
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1">
                          Leave a link blank to hide that social icon from the Topbar, Footer, and Contact page.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {socialFields.map((field) => {
                          const rawVal = formData[field.key] || '';
                          const safeTestHref = sanitizeOptionalSocialUrl(rawVal);
                          const errMsg = fieldErrors[field.key];
                          return (
                            <div key={field.key}>
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <label htmlFor={field.id} className="block text-sm font-medium text-slate-700">
                                  {field.label}
                                </label>
                                <div className="flex items-center gap-2">
                                  {safeTestHref && (
                                    <a
                                      href={safeTestHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
                                    >
                                      <Globe className="w-3 h-3" /> Test
                                    </a>
                                  )}
                                  {canEditSettings && rawVal && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFormData((prev) => ({ ...prev, [field.key]: '' }));
                                        isDirtyRef.current = true;
                                        setHasUnsavedChanges(true);
                                        setFieldErrors((prev) => {
                                          const next = { ...prev };
                                          delete next[field.key];
                                          return next;
                                        });
                                      }}
                                      className="inline-flex items-center gap-0.5 text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                    >
                                      <X className="w-3 h-3" /> Clear
                                    </button>
                                  )}
                                </div>
                              </div>
                              <input
                                id={field.id}
                                type="url"
                                name={field.key}
                                disabled={!canEditSettings}
                                maxLength={500}
                                value={rawVal}
                                onChange={handleChange}
                                placeholder={field.placeholder}
                                className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${errMsg ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-blue-500'}`}
                              />
                              {errMsg && (
                                <p className="mt-1 text-xs font-medium text-rose-600">{errMsg}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 5. ADVANCE DELIVERY CHARGE TAB */}
              {activeTab === 'advance' && (() => {
                const perProductAdvanceCount = (products || []).filter(
                  (p) => !p.isDeleted && Boolean(p.requireAdvanceDelivery)
                ).length;
                const previewWallets = getConfiguredAdvanceWallets({
                  ...settings,
                  advancePaymentBkashNumber: formData.advancePaymentBkashNumber,
                  advancePaymentNagadNumber: formData.advancePaymentNagadNumber,
                  advancePaymentRocketNumber: formData.advancePaymentRocketNumber,
                  paymentSettings: {
                    ...(settings?.paymentSettings || ({} as any)),
                    bkash: { ...(settings?.paymentSettings?.bkash || ({} as any)), merchantNumber: formData.advancePaymentBkashNumber },
                    nagad: { ...(settings?.paymentSettings?.nagad || ({} as any)), merchantNumber: formData.advancePaymentNagadNumber },
                    rocket: { ...(settings?.paymentSettings?.rocket || ({} as any)), merchantNumber: formData.advancePaymentRocketNumber },
                  },
                });
                const previewAmount =
                  Number(formData.advanceDeliveryAmount) > 0
                    ? Math.round(Number(formData.advanceDeliveryAmount))
                    : DEFAULT_ADVANCE_DELIVERY_AMOUNT;
                const instructionLength = (formData.advanceDeliveryInstruction || '').length;

                return (
                  <div className="space-y-6">
                    {!canEditSettings && (
                      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                        <span>
                          You have view-only access to Site Settings. Advance Delivery Charge controls are disabled for your role.
                        </span>
                      </div>
                    )}

                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-6">
                      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-3">
                        <h2 className="text-lg text-[18px] font-bold text-slate-900 leading-tight flex items-center gap-2">
                          <AlertCircle className="w-5 h-5 text-amber-600" /> Advance Delivery Charge
                        </h2>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200/70 font-semibold text-[11px] rounded-full">
                            COD Orders Only
                          </span>
                          <span className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200/70 font-semibold text-[11px] rounded-full uppercase tracking-wide">
                            Fraud Order Prevention
                          </span>
                        </div>
                      </div>

                      <p className="text-sm text-[14px] font-medium text-slate-600 leading-relaxed">
                        নির্দিষ্ট প্রোডাক্টের জন্য অথবা পুরো শপের সকল Cash on Delivery (COD) অর্ডারের জন্য অগ্রিম ডেলিভারি চার্জ নির্ধারণ করতে পারবেন। ফুল অনলাইন পেমেন্ট (bKash/Nagad/Rocket/Card) বেছে নিলে আলাদা অগ্রিম চার্জ চাওয়া হবে না। এই সেটিংস স্বয়ংক্রিয়ভাবে Payment Settings-এর সাথে সিঙ্ক থাকে।
                      </p>

                      {/* Global Enable Switch */}
                      <div className="flex items-center justify-between gap-3 bg-amber-50/70 p-4 rounded-xl border border-amber-200/80">
                        <div>
                          <label
                            htmlFor="enableAdvanceDeliveryGlobally"
                            className="text-sm text-[14px] font-semibold text-slate-900 block cursor-pointer"
                          >
                            Enable Advance Delivery Charge Globally
                          </label>
                          <span
                            id="enableAdvanceDeliveryGlobally-desc"
                            className="text-xs sm:text-sm text-amber-800 font-medium block mt-0.5"
                          >
                            সিস্টেমের সকল Cash on Delivery (COD) অর্ডারে বাধ্যতামূলকভাবে অগ্রিম চার্জ প্রয়োগ করুন
                          </span>
                        </div>
                        <label
                          className={`relative inline-flex items-center shrink-0 ${
                            canEditSettings ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            role="switch"
                            aria-checked={Boolean(formData.enableAdvanceDeliveryGlobally)}
                            aria-describedby="enableAdvanceDeliveryGlobally-desc"
                            id="enableAdvanceDeliveryGlobally"
                            name="enableAdvanceDeliveryGlobally"
                            checked={Boolean(formData.enableAdvanceDeliveryGlobally)}
                            onChange={handleChange}
                            disabled={!canEditSettings}
                            className="sr-only peer"
                          />
                          <div className="w-10 h-5 bg-slate-200 peer-focus:ring-2 peer-focus:ring-amber-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                          <label
                            htmlFor="advance-delivery-amount"
                            className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5"
                          >
                            Default Advance Delivery Charge Amount (৳)
                          </label>
                          <input
                            id="advance-delivery-amount"
                            type="number"
                            name="advanceDeliveryAmount"
                            min={0}
                            max={MAX_ADVANCE_DELIVERY_AMOUNT}
                            step={1}
                            value={formData.advanceDeliveryAmount}
                            onChange={(e) => {
                              if (!canEditSettings) return;
                              isDirtyRef.current = true;
                              setHasUnsavedChanges(true);
                              if (fieldErrors.advanceDeliveryAmount) {
                                setFieldErrors((prev) => {
                                  const next = { ...prev };
                                  delete next.advanceDeliveryAmount;
                                  return next;
                                });
                              }
                              const raw = e.target.value;
                              const num = raw === '' ? 0 : Math.max(0, Math.min(MAX_ADVANCE_DELIVERY_AMOUNT, Math.floor(Number(raw) || 0)));
                              setFormData((prev) => ({ ...prev, advanceDeliveryAmount: num }));
                            }}
                            disabled={!canEditSettings}
                            aria-invalid={Boolean(fieldErrors.advanceDeliveryAmount)}
                            aria-describedby={fieldErrors.advanceDeliveryAmount ? 'advance-delivery-amount-error' : undefined}
                            placeholder="120"
                            className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none font-mono disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                              fieldErrors.advanceDeliveryAmount
                                ? 'border-rose-400 focus:border-rose-500'
                                : 'border-slate-200 focus:border-amber-500'
                            }`}
                          />
                          <div className="flex items-center gap-1.5 flex-wrap mt-2">
                            {[80, 100, 120, 150, 200].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                disabled={!canEditSettings}
                                onClick={() => {
                                  if (!canEditSettings) return;
                                  isDirtyRef.current = true;
                                  setHasUnsavedChanges(true);
                                  setFormData((prev) => ({ ...prev, advanceDeliveryAmount: preset }));
                                  setFieldErrors((prev) => {
                                    const next = { ...prev };
                                    delete next.advanceDeliveryAmount;
                                    return next;
                                  });
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                  Number(formData.advanceDeliveryAmount) === preset
                                    ? 'bg-amber-600 text-white border-amber-600'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50 hover:border-amber-300'
                                }`}
                              >
                                ৳{preset}
                              </button>
                            ))}
                          </div>
                          {fieldErrors.advanceDeliveryAmount && (
                            <p id="advance-delivery-amount-error" className="mt-1.5 text-xs font-medium text-rose-600">
                              {fieldErrors.advanceDeliveryAmount}
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                              htmlFor="advance-delivery-instruction"
                              className="block text-sm text-[14px] font-medium text-slate-700"
                            >
                              Customer Notice / Instruction Note
                            </label>
                            <span
                              className={`text-[11px] font-medium ${
                                instructionLength > MAX_ADVANCE_INSTRUCTION_LENGTH ? 'text-rose-600' : 'text-slate-400'
                              }`}
                            >
                              {instructionLength}/{MAX_ADVANCE_INSTRUCTION_LENGTH}
                            </span>
                          </div>
                          <textarea
                            id="advance-delivery-instruction"
                            name="advanceDeliveryInstruction"
                            rows={3}
                            maxLength={MAX_ADVANCE_INSTRUCTION_LENGTH}
                            value={formData.advanceDeliveryInstruction}
                            onChange={handleChange}
                            disabled={!canEditSettings}
                            aria-invalid={Boolean(fieldErrors.advanceDeliveryInstruction)}
                            aria-describedby={fieldErrors.advanceDeliveryInstruction ? 'advance-delivery-instruction-error' : undefined}
                            placeholder={DEFAULT_ADVANCE_DELIVERY_INSTRUCTION}
                            className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none leading-relaxed disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                              fieldErrors.advanceDeliveryInstruction
                                ? 'border-rose-400 focus:border-rose-500'
                                : 'border-slate-200 focus:border-amber-500'
                            }`}
                          />
                          {fieldErrors.advanceDeliveryInstruction && (
                            <p id="advance-delivery-instruction-error" className="mt-1 text-xs font-medium text-rose-600">
                              {fieldErrors.advanceDeliveryInstruction}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Wallet Numbers */}
                      <div className="border-t border-slate-100 pt-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <h4 className="text-sm text-[14px] font-bold text-slate-900">
                              Advance Delivery Charge Accounts
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Only configured wallet numbers will appear on Checkout. Empty wallets are hidden automatically.
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                            Two-way synced with Payment Settings
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <label
                              htmlFor="advance-bkash-number"
                              className="block text-sm text-[14px] font-medium text-pink-700 mb-1.5"
                            >
                              bKash Number
                            </label>
                            <input
                              id="advance-bkash-number"
                              type="tel"
                              name="advancePaymentBkashNumber"
                              maxLength={18}
                              value={formData.advancePaymentBkashNumber}
                              onChange={handleChange}
                              disabled={!canEditSettings}
                              aria-invalid={Boolean(fieldErrors.advancePaymentBkashNumber)}
                              aria-describedby={fieldErrors.advancePaymentBkashNumber ? 'advance-bkash-error' : undefined}
                              placeholder="01XXXXXXXXX or +8801XXXXXXXXX"
                              className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none font-mono disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                fieldErrors.advancePaymentBkashNumber
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-pink-200 focus:border-pink-500'
                              }`}
                            />
                            {fieldErrors.advancePaymentBkashNumber && (
                              <p id="advance-bkash-error" className="mt-1 text-xs font-medium text-rose-600">
                                {fieldErrors.advancePaymentBkashNumber}
                              </p>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor="advance-nagad-number"
                              className="block text-sm text-[14px] font-medium text-orange-700 mb-1.5"
                            >
                              Nagad Number
                            </label>
                            <input
                              id="advance-nagad-number"
                              type="tel"
                              name="advancePaymentNagadNumber"
                              maxLength={18}
                              value={formData.advancePaymentNagadNumber}
                              onChange={handleChange}
                              disabled={!canEditSettings}
                              aria-invalid={Boolean(fieldErrors.advancePaymentNagadNumber)}
                              aria-describedby={fieldErrors.advancePaymentNagadNumber ? 'advance-nagad-error' : undefined}
                              placeholder="01XXXXXXXXX or +8801XXXXXXXXX"
                              className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none font-mono disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                fieldErrors.advancePaymentNagadNumber
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-orange-200 focus:border-orange-500'
                              }`}
                            />
                            {fieldErrors.advancePaymentNagadNumber && (
                              <p id="advance-nagad-error" className="mt-1 text-xs font-medium text-rose-600">
                                {fieldErrors.advancePaymentNagadNumber}
                              </p>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor="advance-rocket-number"
                              className="block text-sm text-[14px] font-medium text-purple-700 mb-1.5"
                            >
                              Rocket Number <span className="text-xs font-normal text-slate-400">(Optional)</span>
                            </label>
                            <input
                              id="advance-rocket-number"
                              type="tel"
                              name="advancePaymentRocketNumber"
                              maxLength={18}
                              value={formData.advancePaymentRocketNumber}
                              onChange={handleChange}
                              disabled={!canEditSettings}
                              aria-invalid={Boolean(fieldErrors.advancePaymentRocketNumber)}
                              aria-describedby={fieldErrors.advancePaymentRocketNumber ? 'advance-rocket-error' : undefined}
                              placeholder="01XXXXXXXXX (leave empty to hide)"
                              className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none font-mono disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                fieldErrors.advancePaymentRocketNumber
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-purple-200 focus:border-purple-500'
                              }`}
                            />
                            {fieldErrors.advancePaymentRocketNumber && (
                              <p id="advance-rocket-error" className="mt-1 text-xs font-medium text-rose-600">
                                {fieldErrors.advancePaymentRocketNumber}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Specific Product Advance Info + Count */}
                      <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200/80 flex items-start justify-between gap-4 flex-wrap">
                        <div className="space-y-1 flex-1 min-w-[220px]">
                          <h4 className="text-sm text-[14px] font-bold text-slate-800 flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Specific Product Advance Delivery:
                          </h4>
                          <p className="text-sm text-[14px] text-slate-500 leading-relaxed">
                            আপনি <strong>Product Catalog</strong> থেকে যেকোনো নির্দিষ্ট পণ্যের এডিট ফর্মে গিয়ে <em>"Require Advance Delivery Charge"</em> টিক চিহ্ন দিয়ে নির্দিষ্ট পণ্যে আলাদাভাবে অগ্রিম ফি সক্রিয় বা কাস্টম ফি নির্ধারণ করতে পারবেন।
                          </p>
                        </div>
                        <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-center shrink-0">
                          <span className="block text-lg font-bold text-slate-900 leading-tight">{perProductAdvanceCount}</span>
                          <span className="text-[11px] font-medium text-slate-500">Active Product Overrides</span>
                        </div>
                      </div>
                    </div>

                    {/* Live Storefront Checkout Preview */}
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                          <Eye className="w-4 h-4 text-blue-600" />
                          <h3 className="text-sm sm:text-base font-bold text-slate-900">
                            Live Checkout Preview (COD Order)
                          </h3>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            formData.enableAdvanceDeliveryGlobally
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : perProductAdvanceCount > 0
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {formData.enableAdvanceDeliveryGlobally
                            ? 'Active Globally (All COD Orders)'
                            : perProductAdvanceCount > 0
                              ? `Per-Product Only (${perProductAdvanceCount} products)`
                              : 'Inactive (Preview Only)'}
                        </span>
                      </div>

                      <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-300 space-y-3">
                        <div className="flex items-center justify-between gap-2 border-b border-amber-200/80 pb-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                              <Zap className="w-3.5 h-3.5 fill-current" />
                            </div>
                            <span className="text-sm font-bold text-amber-950">
                              Advance Delivery Charge (৳{previewAmount.toLocaleString()})
                            </span>
                          </div>
                          <span className="text-xs font-bold text-amber-900 bg-white px-2.5 py-0.5 rounded-full border border-amber-200">
                            {previewWallets.length > 0 ? previewWallets.map((w) => w.method).join(' / ') : 'No Wallet Set'}
                          </span>
                        </div>

                        <p className="text-xs sm:text-[13px] text-amber-950 font-medium leading-relaxed">
                          {formData.advanceDeliveryInstruction?.trim() || DEFAULT_ADVANCE_DELIVERY_INSTRUCTION}
                        </p>

                        {previewWallets.length > 0 ? (
                          <div
                            className={`grid grid-cols-1 gap-2 ${
                              previewWallets.length === 1
                                ? 'sm:grid-cols-1'
                                : previewWallets.length === 3
                                  ? 'sm:grid-cols-3'
                                  : 'sm:grid-cols-2'
                            }`}
                          >
                            {previewWallets.map((w) => (
                              <div
                                key={w.method}
                                className={`bg-white px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                                  w.method === 'bKash'
                                    ? 'border-pink-200'
                                    : w.method === 'Nagad'
                                      ? 'border-orange-200'
                                      : 'border-purple-200'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {w.method === 'bKash' && <BKashLogo className="h-3.5 w-auto shrink-0" />}
                                  {w.method === 'Nagad' && <NagadLogo className="h-3.5 w-auto shrink-0" />}
                                  {w.method === 'Rocket' && <RocketLogo className="h-3.5 w-auto shrink-0" />}
                                  <div className="min-w-0">
                                    <p
                                      className={`text-[10px] font-bold uppercase ${
                                        w.method === 'bKash'
                                          ? 'text-pink-700'
                                          : w.method === 'Nagad'
                                            ? 'text-orange-700'
                                            : 'text-purple-700'
                                      }`}
                                    >
                                      {w.method} ({w.actionLabel})
                                    </p>
                                    <p className="text-xs font-bold text-slate-900 truncate font-mono">{w.number}</p>
                                  </div>
                                </div>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                  Copy
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="bg-white/90 px-3 py-2 rounded-lg border border-rose-200 text-xs font-medium text-rose-700">
                            Add at least one wallet number (bKash, Nagad, or Rocket) above so customers know where to send the advance delivery charge.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 6. FLASH SALE CAMPAIGN TAB */}
              {activeTab === 'flash' && (() => {
                const activeFlashProductsCount = (products || []).filter(
                  (p) => p && !p.isDeleted && (p.productStatus || 'active') === 'active' && Boolean(p.isFlashSale)
                ).length;
                const flashLifecycle = evaluateFlashSaleLifecycle(
                  {
                    flashSaleActive: Boolean(formData.flashSaleActive),
                    flashSaleStartTime: formData.flashSaleStartTime,
                    flashSaleEndTime: formData.flashSaleEndTime,
                    flashSaleAutoHideOnExpiry: Boolean(formData.flashSaleAutoHideOnExpiry),
                  },
                  flashPreviewNowMs
                );
                const liveCountdown = flashLifecycle.timeLeft;
                const safePreviewGradient = safeFlashSaleGradientOrFallback(formData.flashSaleBgGradient);
                const rawGradValidation = validateFlashSaleGradient(formData.flashSaleBgGradient || '');
                const hexInputRe = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
                const toLocalDateTimeValue = (iso?: string) => {
                  if (!iso) return '';
                  const d = new Date(iso);
                  if (isNaN(d.getTime())) return '';
                  const pad = (n: number) => String(n).padStart(2, '0');
                  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                };

                return (
                  <div className="space-y-6">
                    {!canEditSettings && (
                      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                        <span>
                          You have view-only access to Site Settings. Flash Sale Campaign controls are disabled for your role.
                        </span>
                      </div>
                    )}

                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-none space-y-6">
                      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-3">
                        <h2 className="text-lg text-[18px] font-bold text-slate-900 leading-tight flex items-center gap-2">
                          <Flame className="w-5 h-5 text-orange-600" /> Flash Sale Timer & Campaign
                        </h2>
                        <span
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${
                            activeFlashProductsCount > 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {activeFlashProductsCount} Active Flash {activeFlashProductsCount === 1 ? 'Product' : 'Products'}
                        </span>
                      </div>

                      {activeFlashProductsCount === 0 && (
                        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium">
                          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                          <span>
                            No active products currently have the <strong>Flash Sale</strong> badge enabled. The Homepage Flash Sale banner stays hidden until at least 1 active product is marked as Flash Sale in Product Catalog.
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="flex items-center justify-between gap-3 bg-orange-50/70 p-4 rounded-xl border border-orange-200/80">
                          <div>
                            <label
                              htmlFor="flashSaleActive"
                              className="text-sm text-[14px] font-semibold text-slate-900 block cursor-pointer"
                            >
                              Enable Flash Sale Campaign
                            </label>
                            <span
                              id="flashSaleActive-desc"
                              className="text-xs text-orange-800 font-medium block mt-0.5"
                            >
                              হোমপেজে ফ্ল্যাশ সেল কাউন্টডাউন ও প্রোডাক্ট সেকশন চালু রাখুন
                            </span>
                          </div>
                          <label
                            className={`relative inline-flex items-center shrink-0 ${
                              canEditSettings ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                            }`}
                          >
                            <input
                              type="checkbox"
                              role="switch"
                              aria-checked={Boolean(formData.flashSaleActive)}
                              aria-describedby="flashSaleActive-desc"
                              id="flashSaleActive"
                              name="flashSaleActive"
                              checked={Boolean(formData.flashSaleActive)}
                              onChange={handleChange}
                              disabled={!canEditSettings}
                              className="sr-only peer"
                            />
                            <div className="w-10 h-5 bg-slate-200 peer-focus:ring-2 peer-focus:ring-orange-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-orange-600"></div>
                          </label>
                        </div>

                        <div className="flex items-center justify-between gap-3 bg-slate-50/90 p-4 rounded-xl border border-slate-200/90">
                          <div>
                            <label
                              htmlFor="flashSaleAutoHideOnExpiry"
                              className="text-sm text-[14px] font-semibold text-slate-900 block cursor-pointer"
                            >
                              Auto-Hide When Expired
                            </label>
                            <span
                              id="flashSaleAutoHideOnExpiry-desc"
                              className="text-xs text-slate-600 font-medium block mt-0.5"
                            >
                              মেয়াদ শেষ হলে হোমপেজ ব্যানার ও মেনু লিংক স্বয়ংক্রিয়ভাবে লুকিয়ে যাবে
                            </span>
                          </div>
                          <label
                            className={`relative inline-flex items-center shrink-0 ${
                              canEditSettings ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                            }`}
                          >
                            <input
                              type="checkbox"
                              role="switch"
                              aria-checked={Boolean(formData.flashSaleAutoHideOnExpiry)}
                              aria-describedby="flashSaleAutoHideOnExpiry-desc"
                              id="flashSaleAutoHideOnExpiry"
                              name="flashSaleAutoHideOnExpiry"
                              checked={Boolean(formData.flashSaleAutoHideOnExpiry)}
                              onChange={handleChange}
                              disabled={!canEditSettings}
                              className="sr-only peer"
                            />
                            <div className="w-10 h-5 bg-slate-200 peer-focus:ring-2 peer-focus:ring-blue-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                          </label>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="flash-sale-end-picker"
                            className="block text-sm text-[14px] font-medium text-slate-700"
                          >
                            Campaign Schedule (Start & End Time)
                          </label>
                          {flashLifecycle.state === 'disabled' ? (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                              Disabled (Hidden on Storefront)
                            </span>
                          ) : flashLifecycle.state === 'scheduled' && flashLifecycle.startsIn ? (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 tabular-nums">
                              Scheduled: Starts in {flashLifecycle.startsIn.days > 0 ? `${flashLifecycle.startsIn.days}d ` : ''}
                              {String(flashLifecycle.startsIn.hours).padStart(2, '0')}h{' '}
                              {String(flashLifecycle.startsIn.minutes).padStart(2, '0')}m
                            </span>
                          ) : flashLifecycle.state === 'invalid' ? (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                              {formData.flashSaleEndTime ? 'Invalid Date' : 'Not Scheduled'}
                            </span>
                          ) : flashLifecycle.state === 'expired' ? (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                              {flashLifecycle.autoHideOnExpiry
                                ? 'Expired — Auto-Hidden on Storefront'
                                : 'Expired — Showing Ended State'}
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                              Live: {liveCountdown.days > 0 ? `${liveCountdown.days}d ` : ''}
                              {String(liveCountdown.hours).padStart(2, '0')}h {String(liveCountdown.minutes).padStart(2, '0')}m{' '}
                              {String(liveCountdown.seconds).padStart(2, '0')}s remaining
                            </span>
                          )}
                        </div>

                        {/* Optional Start Time */}
                        <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <label
                              htmlFor="flash-sale-start-picker"
                              className="text-xs font-semibold text-slate-700"
                            >
                              Scheduled Start Time <span className="font-normal text-slate-400">(Optional — leave empty to start immediately)</span>
                            </label>
                            {formData.flashSaleStartTime && (
                              <button
                                type="button"
                                disabled={!canEditSettings}
                                onClick={() => {
                                  if (!canEditSettings) return;
                                  isDirtyRef.current = true;
                                  setHasUnsavedChanges(true);
                                  setFormData((prev) => ({ ...prev, flashSaleStartTime: '' }));
                                  setFieldErrors((prev) => {
                                    if (!prev.flashSaleStartTime) return prev;
                                    const next = { ...prev };
                                    delete next.flashSaleStartTime;
                                    return next;
                                  });
                                }}
                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                Clear (Start Immediately)
                              </button>
                            )}
                          </div>
                          <input
                            id="flash-sale-start-picker"
                            type="datetime-local"
                            disabled={!canEditSettings}
                            aria-invalid={Boolean(fieldErrors.flashSaleStartTime)}
                            value={toLocalDateTimeValue(formData.flashSaleStartTime)}
                            onChange={(e) => {
                              if (!canEditSettings) return;
                              const val = e.target.value;
                              isDirtyRef.current = true;
                              setHasUnsavedChanges(true);
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.flashSaleStartTime;
                                delete next.flashSaleEndTime;
                                return next;
                              });
                              if (!val) {
                                setFormData((prev) => ({ ...prev, flashSaleStartTime: '' }));
                                return;
                              }
                              const parsed = new Date(val);
                              if (!isNaN(parsed.getTime())) {
                                setFormData((prev) => ({ ...prev, flashSaleStartTime: parsed.toISOString() }));
                              }
                            }}
                            className={`w-full sm:max-w-sm bg-white border rounded-xl px-3.5 py-2 text-sm font-medium text-slate-800 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                              fieldErrors.flashSaleStartTime
                                ? 'border-rose-400 focus:border-rose-500'
                                : 'border-slate-200 focus:border-blue-500'
                            }`}
                          />
                          {fieldErrors.flashSaleStartTime && (
                            <p className="text-xs font-medium text-rose-600">{fieldErrors.flashSaleStartTime}</p>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="flash-sale-end-picker"
                              className="text-[11px] font-medium text-slate-500 block mb-1"
                            >
                              End Date & Time Picker (Local Time)
                            </label>
                            <input
                              id="flash-sale-end-picker"
                              type="datetime-local"
                              disabled={!canEditSettings}
                              aria-invalid={Boolean(fieldErrors.flashSaleEndTime)}
                              value={toLocalDateTimeValue(formData.flashSaleEndTime)}
                              onChange={(e) => {
                                if (!canEditSettings) return;
                                const val = e.target.value;
                                isDirtyRef.current = true;
                                setHasUnsavedChanges(true);
                                setFieldErrors((prev) => {
                                  if (!prev.flashSaleEndTime) return prev;
                                  const next = { ...prev };
                                  delete next.flashSaleEndTime;
                                  return next;
                                });
                                if (!val) {
                                  setFormData((prev) => ({ ...prev, flashSaleEndTime: '' }));
                                  return;
                                }
                                const parsed = new Date(val);
                                if (!isNaN(parsed.getTime())) {
                                  setFormData((prev) => ({ ...prev, flashSaleEndTime: parsed.toISOString() }));
                                }
                              }}
                              className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                fieldErrors.flashSaleEndTime
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-slate-200 focus:border-blue-500'
                              }`}
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="flash-sale-end-iso"
                              className="text-[11px] font-medium text-slate-500 block mb-1"
                            >
                              ISO Timestamp (Auto-synced)
                            </label>
                            <input
                              id="flash-sale-end-iso"
                              type="text"
                              name="flashSaleEndTime"
                              value={formData.flashSaleEndTime}
                              onChange={handleChange}
                              disabled={!canEditSettings}
                              aria-invalid={Boolean(fieldErrors.flashSaleEndTime)}
                              aria-describedby={fieldErrors.flashSaleEndTime ? 'flash-sale-end-error' : undefined}
                              placeholder="e.g. 2026-12-31T17:59:00.000Z"
                              className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none font-mono disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                fieldErrors.flashSaleEndTime
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-slate-200 focus:border-blue-500'
                              }`}
                            />
                          </div>
                        </div>
                        {fieldErrors.flashSaleEndTime && (
                          <p id="flash-sale-end-error" className="text-xs font-medium text-rose-600">
                            {fieldErrors.flashSaleEndTime}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-slate-500 mr-1">Set From Now:</span>
                          {[
                            { label: '+6 Hours', ms: 6 * 3600 * 1000 },
                            { label: '+12 Hours', ms: 12 * 3600 * 1000 },
                            { label: '+24 Hours', ms: 24 * 3600 * 1000 },
                            { label: '+3 Days', ms: 3 * 86400 * 1000 },
                            { label: '+7 Days', ms: 7 * 86400 * 1000 },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              disabled={!canEditSettings}
                              onClick={() => {
                                if (!canEditSettings) return;
                                isDirtyRef.current = true;
                                setHasUnsavedChanges(true);
                                setFieldErrors((prev) => {
                                  if (!prev.flashSaleEndTime) return prev;
                                  const next = { ...prev };
                                  delete next.flashSaleEndTime;
                                  return next;
                                });
                                setFormData((prev) => {
                                  const startMs = prev.flashSaleStartTime ? new Date(prev.flashSaleStartTime).getTime() : NaN;
                                  const baseMs = !isNaN(startMs) && startMs > Date.now() ? startMs : Date.now();
                                  return {
                                    ...prev,
                                    flashSaleEndTime: new Date(baseMs + preset.ms).toISOString(),
                                  };
                                });
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-blue-300 bg-slate-50 hover:bg-blue-50 text-xs font-medium text-slate-700 hover:text-blue-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* FLASH SALE CAMPAIGN GRADIENT COLOR THEME */}
                      <div className="pt-6 border-t border-slate-200/80 space-y-6">
                        {/* Header & Quick Brand Buttons */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80 p-4 sm:p-5 rounded-2xl border border-slate-200/80">
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">
                              Flash Sale Theme & Gradient Colors
                            </h3>
                          </div>

                          {/* Quick Brand Reset Buttons */}
                          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                            <button
                              type="button"
                              disabled={!canEditSettings}
                              onClick={() =>
                                handleApplyAndSaveGradient(
                                  DEFAULT_FLASH_SALE_GRADIENT,
                                  'UniqDrop Electric Cobalt'
                                )
                              }
                              className="h-8.5 px-3.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <span>UniqDrop Brand</span>
                            </button>

                            <button
                              type="button"
                              disabled={!canEditSettings}
                              onClick={() =>
                                handleApplyAndSaveGradient(
                                  'linear-gradient(135deg, #f59e0b 0%, #ea580c 50%, #e11d48 100%)',
                                  'Sunset Blaze'
                                )
                              }
                              className="h-8.5 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                              <span>Classic Flame</span>
                            </button>
                          </div>
                        </div>

                        {/* Saved Notification Banner */}
                        {gradientSavedNotice && (
                          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center justify-between">
                            <span className="flex items-center gap-2">
                              <Check className="w-4 h-4 text-emerald-600" /> {gradientSavedNotice}
                            </span>
                            <button
                              type="button"
                              onClick={() => setGradientSavedNotice(null)}
                              aria-label="Dismiss notification"
                              className="text-emerald-700 hover:text-emerald-900 cursor-pointer text-xs"
                            >
                              ✕
                            </button>
                          </div>
                        )}

                        {/* 1. Live Storefront Banner Preview */}
                        <div className="bg-slate-50/80 p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-3">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-800">
                              Live Storefront Banner Preview
                            </span>
                            <div className="flex items-center gap-2 flex-wrap">
                              {!flashLifecycle.shouldDisplayOnStorefront && (
                                <span className="text-[11px] font-semibold text-slate-700 bg-slate-200/80 px-2.5 py-0.5 rounded-md">
                                  {flashLifecycle.state === 'scheduled'
                                    ? 'Scheduled (Hidden until start)'
                                    : flashLifecycle.state === 'expired'
                                      ? 'Expired (Auto-hidden on storefront)'
                                      : 'Hidden on Storefront'}
                                </span>
                              )}
                              <span className="text-[11px] font-medium text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping"></span>
                                হোমপেজের লাইভ লুক
                              </span>
                            </div>
                          </div>

                          <div
                            className={`relative overflow-hidden rounded-2xl p-4 sm:p-6 text-white shadow-md border-[2.5px] lg:border-[3px] border-white transition-all duration-300 ${
                              !flashLifecycle.shouldDisplayOnStorefront ? 'opacity-65' : ''
                            }`}
                            style={{
                              background: safePreviewGradient,
                            }}
                          >
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-white/20">
                              <div className="flex items-center gap-2.5 sm:gap-3">
                                <div className="w-10.5 h-10.5 sm:w-[52px] sm:h-[52px] rounded-xl bg-white/20 border border-white/25 backdrop-blur-md flex items-center justify-center shrink-0 shadow-xs">
                                  <svg className="w-0 h-0 absolute pointer-events-none" aria-hidden="true" focusable="false">
                                    <defs>
                                      <linearGradient id="admin-flash-zap-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stopColor="#FFFFFF" />
                                        <stop offset="22%" stopColor="#FFF275" />
                                        <stop offset="60%" stopColor="#FFD000" />
                                        <stop offset="100%" stopColor="#FFA000" />
                                      </linearGradient>
                                    </defs>
                                  </svg>
                                  <Zap
                                    className="w-6 h-6 sm:w-[30px] sm:h-[30px] shrink-0"
                                    fill="url(#admin-flash-zap-gradient)"
                                    stroke="url(#admin-flash-zap-gradient)"
                                    strokeWidth="1.2"
                                  />
                                </div>
                                <div className="flex flex-col justify-center">
                                  <span className="inline-flex items-center self-start gap-1 sm:gap-1.5 px-2 py-0.5 sm:px-2.5 sm:py-0.5 rounded-full bg-white/15 border border-white/20 text-[#FFF275] text-[9px] sm:text-[11px] font-bold tracking-wider uppercase mb-1 shadow-2xs backdrop-blur-md">
                                    <span
                                      className={`w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-[#FFF275] ${
                                        liveCountdown.isExpired
                                          ? 'opacity-60'
                                          : 'animate-pulse shadow-[0_0_5px_rgba(255,242,117,0.85)]'
                                      }`}
                                    />
                                    {liveCountdown.isExpired ? 'Flash Deal Ended' : 'Limited Time Deals'}
                                  </span>
                                  <h4 className="text-[20px] sm:text-xl font-bold tracking-tight text-white leading-tight">
                                    {liveCountdown.isExpired ? 'Flash Sale Ended' : 'Flash Sale Live'}
                                  </h4>
                                </div>
                              </div>

                              {/* Real Live Countdown Preview */}
                              <div className="flex items-center gap-2 bg-black/25 backdrop-blur-md px-3.5 py-1.5 rounded-xl border border-white/20 shadow-xs shrink-0">
                                <span className="text-xs font-bold text-[#FFF275] uppercase tracking-wider shrink-0">
                                  {liveCountdown.isExpired ? 'Ended:' : 'Ends In:'}
                                </span>
                                <div className="flex items-center gap-1 sm:gap-1.5 font-bold text-xs sm:text-sm text-white tabular-nums shrink-0">
                                  {liveCountdown.days > 0 && (
                                    <>
                                      <span className="min-w-[28px] h-[26px] sm:min-w-[32px] sm:h-[28px] px-1 flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums">
                                        {liveCountdown.days}d
                                      </span>
                                      <span className="text-white/80 w-1.5 flex items-center justify-center shrink-0 select-none">:</span>
                                    </>
                                  )}
                                  <span className="w-[28px] h-[26px] sm:w-[32px] sm:h-[28px] flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums">
                                    {String(liveCountdown.hours).padStart(2, '0')}
                                  </span>
                                  <span className="text-white/80 w-1.5 flex items-center justify-center shrink-0 select-none">:</span>
                                  <span className="w-[28px] h-[26px] sm:w-[32px] sm:h-[28px] flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums">
                                    {String(liveCountdown.minutes).padStart(2, '0')}
                                  </span>
                                  <span className="text-white/80 w-1.5 flex items-center justify-center shrink-0 select-none">:</span>
                                  <span className="w-[28px] h-[26px] sm:w-[32px] sm:h-[28px] flex items-center justify-center shrink-0 bg-white/20 border border-white/25 rounded-md text-center shadow-inner select-none tabular-nums">
                                    {String(liveCountdown.seconds).padStart(2, '0')}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="mt-3.5 flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-white/90">
                                ⚡ {activeFlashProductsCount} Active Flash Deals Ready
                              </span>
                              <span className="bg-white text-slate-900 font-bold px-3.5 py-1.5 rounded-xl text-xs shadow-sm flex items-center gap-1">
                                <span>Explore All Flash Deals</span>
                                <span className="text-blue-600">→</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 2. Curated Premium Gradient Presets with Categories */}
                        <div className="space-y-4">
                          {/* Header + Browser-Style Sub-Tabs */}
                          <div className="border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-0">
                            <div className="pb-2.5 sm:pb-3">
                              <span className="text-sm font-bold text-slate-800">
                                Curated Gradient Presets
                              </span>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Select an official UniqDrop signature or promotional campaign theme
                              </p>
                            </div>

                            {/* Navigation Sub-Tabs */}
                            <div
                              role="tablist"
                              aria-label="Flash sale gradient categories"
                              className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar -mb-[1px]"
                            >
                              {GRADIENT_CATEGORY_TABS.map((tab) => {
                                const isActive = activePresetCategory === tab.id;
                                const IconComponent = tab.icon;
                                const count = FLASH_SALE_GRADIENT_PRESETS.filter((p) => p.category === tab.id).length;

                                return (
                                  <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    onClick={() => setActivePresetCategory(tab.id)}
                                    className={`relative flex items-center justify-center shrink-0 min-w-[110px] sm:min-w-[130px] h-[38px] sm:h-[42px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive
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
                                        className={`text-[13px] font-medium tracking-tight whitespace-nowrap ${isActive ? tab.activeText : 'text-slate-600'
                                          }`}
                                      >
                                        {tab.label}
                                      </span>
                                      <span
                                        className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${isActive
                                          ? tab.activeBadge
                                          : 'bg-slate-200/80 text-slate-600'
                                          }`}
                                      >
                                        {count}
                                      </span>
                                    </div>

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

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {FLASH_SALE_GRADIENT_PRESETS.filter((preset) => preset.category === activePresetCategory).map((preset) => {
                              const currentActiveGradient =
                                formData.flashSaleBgGradient ||
                                (settings as any)?.flashSaleBgGradient ||
                                DEFAULT_FLASH_SALE_GRADIENT;
                              const isSelected = checkIsPresetActive(currentActiveGradient, preset);

                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  disabled={!canEditSettings}
                                  aria-pressed={isSelected}
                                  onClick={() => handleApplyAndSaveGradient(preset.gradient, preset.name)}
                                  className={`group relative text-left p-3 rounded-2xl border transition-all cursor-pointer active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed ${isSelected
                                    ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/25'
                                    : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/70'
                                    }`}
                                >
                                  <div
                                    className="w-full h-14 rounded-xl mb-2.5 relative overflow-hidden shadow-xs transition-transform group-hover:scale-[1.01]"
                                    style={{ background: preset.gradient }}
                                  >
                                    {isSelected && (
                                      <div className="absolute inset-0 bg-black/25 backdrop-blur-[1.5px] flex items-center justify-center">
                                        <div className="px-3 py-1 rounded-full bg-white text-blue-700 flex items-center gap-1.5 shadow-md text-xs font-bold ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-150">
                                          <Check className="w-3.5 h-3.5 stroke-[3] text-blue-600" />
                                          <span>Active</span>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="block text-xs font-bold text-slate-900 truncate">
                                      {preset.name}
                                    </span>
                                    {isSelected ? (
                                      <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-600 text-white flex items-center gap-1 shadow-xs">
                                        <Check className="w-3 h-3 stroke-[3]" />
                                        <span>Active</span>
                                      </span>
                                    ) : (
                                      <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                        {preset.tag}
                                      </span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 3. Custom Gradient Builder */}
                        <div className="bg-slate-50/70 p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-4">
                          <div className="border-b border-slate-200 pb-3">
                            <span className="text-sm text-[14px] font-bold text-slate-800 block">
                              Custom Gradient Builder
                            </span>
                          </div>

                          {/* Gradient Stops Color Pickers */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {/* Color 1: Start */}
                            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-none">
                              <label
                                htmlFor="flash-grad-color-1"
                                className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5 flex items-center gap-1.5"
                              >
                                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block"></span>
                                Start Color
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  aria-label="Start color picker"
                                  disabled={!canEditSettings}
                                  value={hexInputRe.test(gradientColor1) ? gradientColor1 : '#0160FD'}
                                  onChange={(e) => {
                                    if (!canEditSettings) return;
                                    const val = e.target.value;
                                    setGradientColor1(val);
                                    handleUpdateCustomGradient(val, gradientColor2, gradientColor3, gradientAngle);
                                  }}
                                  className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5 shrink-0 bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <input
                                  id="flash-grad-color-1"
                                  type="text"
                                  maxLength={7}
                                  disabled={!canEditSettings}
                                  value={gradientColor1}
                                  onChange={(e) => {
                                    if (!canEditSettings) return;
                                    const val = e.target.value;
                                    setGradientColor1(val);
                                    if (hexInputRe.test(val.trim())) {
                                      handleUpdateCustomGradient(val.trim(), gradientColor2, gradientColor3, gradientAngle);
                                    }
                                  }}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm text-[14px] font-mono font-medium text-slate-800 uppercase focus:bg-white focus:outline-none focus:border-blue-500 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                              </div>
                            </div>

                            {/* Color 2: Middle */}
                            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-none">
                              <label
                                htmlFor="flash-grad-color-2"
                                className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5 flex items-center gap-1.5"
                              >
                                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block"></span>
                                Middle Color
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  aria-label="Middle color picker"
                                  disabled={!canEditSettings}
                                  value={hexInputRe.test(gradientColor2) ? gradientColor2 : '#0052d4'}
                                  onChange={(e) => {
                                    if (!canEditSettings) return;
                                    const val = e.target.value;
                                    setGradientColor2(val);
                                    handleUpdateCustomGradient(gradientColor1, val, gradientColor3, gradientAngle);
                                  }}
                                  className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5 shrink-0 bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <input
                                  id="flash-grad-color-2"
                                  type="text"
                                  maxLength={7}
                                  disabled={!canEditSettings}
                                  value={gradientColor2}
                                  onChange={(e) => {
                                    if (!canEditSettings) return;
                                    const val = e.target.value;
                                    setGradientColor2(val);
                                    if (hexInputRe.test(val.trim())) {
                                      handleUpdateCustomGradient(gradientColor1, val.trim(), gradientColor3, gradientAngle);
                                    }
                                  }}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm text-[14px] font-mono font-medium text-slate-800 uppercase focus:bg-white focus:outline-none focus:border-blue-500 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                              </div>
                            </div>

                            {/* Color 3: End */}
                            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-none">
                              <label
                                htmlFor="flash-grad-color-3"
                                className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5 flex items-center gap-1.5"
                              >
                                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block"></span>
                                End Color
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  aria-label="End color picker"
                                  disabled={!canEditSettings}
                                  value={hexInputRe.test(gradientColor3) ? gradientColor3 : '#002280'}
                                  onChange={(e) => {
                                    if (!canEditSettings) return;
                                    const val = e.target.value;
                                    setGradientColor3(val);
                                    handleUpdateCustomGradient(gradientColor1, gradientColor2, val, gradientAngle);
                                  }}
                                  className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5 shrink-0 bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <input
                                  id="flash-grad-color-3"
                                  type="text"
                                  maxLength={7}
                                  disabled={!canEditSettings}
                                  value={gradientColor3}
                                  onChange={(e) => {
                                    if (!canEditSettings) return;
                                    const val = e.target.value;
                                    setGradientColor3(val);
                                    if (hexInputRe.test(val.trim())) {
                                      handleUpdateCustomGradient(gradientColor1, gradientColor2, val.trim(), gradientAngle);
                                    }
                                  }}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm text-[14px] font-mono font-medium text-slate-800 uppercase focus:bg-white focus:outline-none focus:border-blue-500 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Angle / Direction Selector */}
                          <div>
                            <span className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                              Gradient Direction & Angle
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {GRADIENT_ANGLES.map((ang) => (
                                <button
                                  key={ang.value}
                                  type="button"
                                  disabled={!canEditSettings}
                                  aria-pressed={gradientAngle === ang.value}
                                  onClick={() => {
                                    if (!canEditSettings) return;
                                    setGradientAngle(ang.value);
                                    handleUpdateCustomGradient(
                                      gradientColor1,
                                      gradientColor2,
                                      gradientColor3,
                                      ang.value
                                    );
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-sm text-[14px] font-normal transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${gradientAngle === ang.value
                                    ? 'bg-blue-600 text-white font-medium'
                                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                  {ang.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Direct CSS Gradient Code Output & Editor */}
                          <div>
                            <label
                              htmlFor="flash-sale-bg-gradient"
                              className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5 flex items-center justify-between gap-2 flex-wrap"
                            >
                              <span>Raw CSS Gradient</span>
                              <span className="text-xs text-slate-500">
                                (Only safe linear-gradient / radial-gradient allowed — click top Save Changes to publish)
                              </span>
                            </label>
                            <input
                              id="flash-sale-bg-gradient"
                              type="text"
                              name="flashSaleBgGradient"
                              maxLength={MAX_FLASH_GRADIENT_LENGTH}
                              disabled={!canEditSettings}
                              aria-invalid={Boolean(fieldErrors.flashSaleBgGradient || (!rawGradValidation.valid && formData.flashSaleBgGradient))}
                              aria-describedby="flash-sale-bg-gradient-error"
                              value={formData.flashSaleBgGradient || ''}
                              onChange={(e) => {
                                if (!canEditSettings) return;
                                isDirtyRef.current = true;
                                setHasUnsavedChanges(true);
                                const nextVal = e.target.value;
                                setFormData((prev) => ({ ...prev, flashSaleBgGradient: nextVal }));
                                const check = validateFlashSaleGradient(nextVal);
                                if (check.valid && nextVal.trim()) {
                                  const hexes = nextVal.match(/#[0-9a-fA-F]{6}/g);
                                  if (hexes && hexes.length >= 2) {
                                    setGradientColor1(hexes[0]);
                                    setGradientColor2(hexes[1]);
                                    if (hexes[2]) setGradientColor3(hexes[2]);
                                  }
                                  const degMatch = nextVal.match(/(-?\d+(?:\.\d+)?deg)/);
                                  if (degMatch) setGradientAngle(degMatch[1]);
                                }
                                setFieldErrors((prev) => {
                                  const next = { ...prev };
                                  if (check.valid) delete next.flashSaleBgGradient;
                                  else next.flashSaleBgGradient = check.error || 'Invalid CSS gradient.';
                                  return next;
                                });
                              }}
                              placeholder={DEFAULT_FLASH_SALE_GRADIENT}
                              className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-mono font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                fieldErrors.flashSaleBgGradient || (!rawGradValidation.valid && formData.flashSaleBgGradient)
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-slate-200 focus:border-blue-500'
                              }`}
                            />
                            {(fieldErrors.flashSaleBgGradient || (!rawGradValidation.valid && formData.flashSaleBgGradient)) && (
                              <p id="flash-sale-bg-gradient-error" className="mt-1 text-xs font-medium text-rose-600">
                                {fieldErrors.flashSaleBgGradient || rawGradValidation.error}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
