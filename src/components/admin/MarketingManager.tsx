import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Mail,
  MessageSquare,
  Send,
  Bell,
  Check,
  Loader2,
  CheckCircle2,
  Smartphone,
  ShieldAlert,
  Plus,
  Eye,
  EyeOff,
  AlertCircle,
  X,
  History,
  RotateCw,
  RefreshCw,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Inbox,
  Clock,
  RotateCcw,
  Sparkles,
  Palette,
  Share2,
  LayoutTemplate,
  ShoppingBag,
  KeyRound,
  ShieldCheck,
  AlertTriangle,
  Monitor,
  Upload,
  CreditCard,
  Truck,
  PackageCheck,
  Star,
  XCircle,
  ShoppingCart,
} from 'lucide-react';
import { uploadImageToCdn } from '../../utils/imageUpload';
import { useShop } from '../../context/ShopContext';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { MarketingSettings, SmsLogEntry } from '../../types';
import {
  validateAndFormatBdPhone,
  getSmsLengthInfo,
  SMS_PROVIDER_PRESETS,
} from '../../utils/smsClientUtils';
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  compileTemplateText,
  getTemplateMockVariables,
  DEFAULT_EMAIL_TEMPLATES_MAP,
  DEFAULT_EMAIL_BRANDING,
  EmailTemplateDefinition,
} from '../../data/emailTemplateDefaults';
import {
  validateMarketingSettingsPayload,
  isMaskedSecret,
  isValidHttpUrl,
} from '../../utils/marketingValidation';

export const MarketingManager: React.FC = () => {
  const {
    marketingSettings,
    updateMarketingSettings,
    testMarketingEmail,
    testMarketingSms,
    testMarketingTelegram,
    emailLogs,
    fetchEmailLogs,
    resendEmail,
    clearEmailLogs,
    deleteEmailLog,
    smsLogs,
    fetchSmsLogs,
    resendSms,
    clearSmsLogs,
    deleteSmsLog,
    testEmailTemplate,
    showToast,
    can,
  } = useShop();

  const canEditMarketing = can('marketing', 'edit');
  const canCreateMarketing = can('marketing', 'create');
  const canDeleteMarketing = can('marketing', 'delete');
  const canTestMarketing = canCreateMarketing || canEditMarketing;
  const [showTelegramToken, setShowTelegramToken] = useState(false);
  const [clearSecrets, setClearSecrets] = useState<string[]>([]);
  const markSecretCleared = (field: string) => {
    setClearSecrets((prev) => (prev.includes(field) ? prev : [...prev, field]));
  };
  const unmarkSecretCleared = (field: string) => {
    setClearSecrets((prev) => (prev.includes(field) ? prev.filter((k) => k !== field) : prev));
  };
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const [confirmLoading, setConfirmLoading] = useState(false);

  type MarketingTab = 'email' | 'email-templates' | 'email-logs' | 'sms' | 'sms-logs' | 'telegram';

  const MARKETING_TAB_TO_SLUG: Record<MarketingTab, string> = {
    'email': 'smtp-server',
    'email-templates': 'email-templates',
    'email-logs': 'email-logs',
    'sms': 'sms-gateway',
    'sms-logs': 'sms-logs',
    'telegram': 'telegram-bot',
  };

  const SLUG_TO_MARKETING_TAB: Record<string, MarketingTab> = {
    'smtp-server': 'email',
    'smtp': 'email',
    'email': 'email',
    'email-templates': 'email-templates',
    'templates': 'email-templates',
    'email-logs': 'email-logs',
    'sms-gateway': 'sms',
    'sms': 'sms',
    'sms-logs': 'sms-logs',
    'telegram-bot': 'telegram',
    'telegram': 'telegram',
  };

  const getMarketingTabFromLocation = (): MarketingTab | null => {
    if (typeof window === 'undefined') return null;
    try {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      const match = pathname.match(/\/uniqdrop-admin\/(?:marketing|notifications)\/([^/?#]+)/i);
      if (match && match[1]) {
        const slug = match[1].toLowerCase();
        if (SLUG_TO_MARKETING_TAB[slug]) {
          return SLUG_TO_MARKETING_TAB[slug];
        }
      }

      // Query param fallback (?tab=...)
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab') as string | null;
      if (tabParam && SLUG_TO_MARKETING_TAB[tabParam.toLowerCase()]) {
        return SLUG_TO_MARKETING_TAB[tabParam.toLowerCase()];
      }

      // Session storage fallback if user refreshed on bare /uniqdrop-admin/marketing
      const sessionTab = sessionStorage.getItem('uniqdrop_marketing_active_tab') as string | null;
      if (sessionTab && SLUG_TO_MARKETING_TAB[sessionTab.toLowerCase()]) {
        return SLUG_TO_MARKETING_TAB[sessionTab.toLowerCase()];
      }
    } catch {}
    return null;
  };

  // Default active tab is 'email' (SMTP Server). If refreshed on another subtab (via URL /marketing/<slug> or ?tab= or sessionStorage), preserve that subtab
  const [activeTab, setActiveTab] = useState<MarketingTab>(() => {
    const fromUrl = getMarketingTabFromLocation();
    return fromUrl || 'email';
  });

  // Handle subtab switching: updates state, URL pathname (/uniqdrop-admin/marketing/<slug>), and sessionStorage for reload persistence
  const handleTabChange = (tabId: MarketingTab) => {
    setActiveTab(tabId);
    if (typeof window !== 'undefined') {
      try {
        const slug = MARKETING_TAB_TO_SLUG[tabId] || 'smtp-server';
        const targetPath = `/uniqdrop-admin/marketing/${slug}`;
        sessionStorage.setItem('uniqdrop_marketing_active_tab', slug);

        const url = new URL(window.location.href);
        url.pathname = targetPath;
        url.searchParams.delete('tab');
        url.searchParams.delete('subtab');
        url.searchParams.delete('section');

        if (tabId !== 'email-templates') {
          url.searchParams.delete('template');
        } else {
          const currentTpl = selectedTemplateKey || localStorage.getItem('uniqdrop_notifications_selected_template');
          if (currentTpl) {
            url.searchParams.set('template', currentTpl);
          }
        }

        if (window.location.pathname.toLowerCase() !== targetPath.toLowerCase()) {
          window.history.pushState(
            { adminTab: 'marketing', marketingTab: tabId },
            '',
            url.toString()
          );
        }
      } catch { }
    }
  };

  // Sync tab on browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const tabFromUrl = getMarketingTabFromLocation();
      if (tabFromUrl) {
        setActiveTab(tabFromUrl);
      } else {
        setActiveTab('email');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Normalize URL on mount if on bare /uniqdrop-admin/marketing -> /uniqdrop-admin/marketing/smtp-server
  useEffect(() => {
    try {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      const tabFromUrl = getMarketingTabFromLocation();
      const url = new URL(window.location.href);
      let changed = false;

      // Clean template param if not active on email-templates
      if (tabFromUrl !== 'email-templates' && url.searchParams.has('template')) {
        url.searchParams.delete('template');
        changed = true;
      }
      if (url.searchParams.has('tab')) {
        url.searchParams.delete('tab');
        changed = true;
      }
      if (url.searchParams.has('subtab')) {
        url.searchParams.delete('subtab');
        changed = true;
      }
      if (url.searchParams.has('section')) {
        url.searchParams.delete('section');
        changed = true;
      }

      if (pathname === '/uniqdrop-admin/marketing' || pathname === '/uniqdrop-admin/notifications') {
        url.pathname = '/uniqdrop-admin/marketing/smtp-server';
        changed = true;
      }

      if (changed) {
        window.history.replaceState({ adminTab: 'marketing', marketingTab: tabFromUrl || 'email' }, '', url.toString());
      }
    } catch {}
  }, []);

  // Reset to default 'email' (SMTP Server) when user exits and re-enters Marketing section
  useEffect(() => {
    const handleReset = () => {
      setActiveTab('email');
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem('uniqdrop_marketing_active_tab');
          const url = new URL(window.location.href);
          url.pathname = '/uniqdrop-admin/marketing/smtp-server';
          url.searchParams.delete('tab');
          url.searchParams.delete('subtab');
          url.searchParams.delete('section');
          url.searchParams.delete('template');
          window.history.replaceState({ adminTab: 'marketing', marketingTab: 'email' }, '', url.toString());
        } catch {}
      }
    };

    window.addEventListener('marketing-subtab-reset', handleReset);
    return () => {
      window.removeEventListener('marketing-subtab-reset', handleReset);
    };
  }, []);

  // Clean up template query param when leaving Marketing section
  useEffect(() => {
    return () => {
      try {
        if (typeof window !== 'undefined' && window.location.search.includes('template=')) {
          const url = new URL(window.location.href);
          url.searchParams.delete('template');
          window.history.replaceState(window.history.state, '', url.toString());
        }
      } catch {}
    };
  }, []);
  const [saving, setSaving] = useState(false);

  // Email Logs State (Task 3)
  const [logsStatusFilter, setLogsStatusFilter] = useState<'all' | 'sent' | 'failed'>('all');
  const [logsSearch, setLogsSearch] = useState('');
  const [logsPage, setLogsPage] = useState(1);
  const [resendingLogId, setResendingLogId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [refreshingLogs, setRefreshingLogs] = useState(false);
  const logsPerPage = 10;

  // Local settings state
  const [localSettings, setLocalSettings] = useState<MarketingSettings>({
    smtp: {
      enabled: false,
      enabledProviders: {
        smtp: false,
        brevo: false,
        resend: false,
      },
      provider: 'smtp',
      apiKey: '',
      brevoApiKey: '',
      resendApiKey: '',
      host: '',
      port: '' as any,
      encryption: 'starttls',
      user: '',
      pass: '',
      fromEmail: '',
      fromName: '',
      replyTo: '',
      adminEmail: '',
      secure: false,
    },
    sms: {
      provider: 'BulkSMSBD',
      apiKey: '',
      apiSecret: '',
      senderId: 'UniqDrop',
      apiUrl: 'https://bulksmsbd.net/api/smsapi',
      enabled: false,
      httpMethod: 'POST',
      bodyType: 'form',
      authType: 'param',
      apiKeyParam: 'api_key',
      senderIdParam: 'senderid',
      phoneParam: 'number',
      messageParam: 'message',
      phoneFormat: '8801',
      dailyLimit: 500,
    },
    telegram: {
      enabled: true,
      botToken: '',
      chatId: '',
      topicId: '',
      notifyOnOrder: true,
      notifyOnPayment: true,
      notifyOnLowStock: true,
      notifyOnFailedCourier: true,
      notifyOnNewReview: true,
      notifyOnFraudRisk: true,
      notifyOnCustomerRegistration: true,
    },
    emailBranding: {
      ...DEFAULT_EMAIL_BRANDING,
    },
    emailTemplates: {
      ...DEFAULT_EMAIL_TEMPLATES_MAP,
    },
    smsTemplates: {
      orderPlaced: {
        enabled: true,
        body: 'UniqDrop: Order #{orderId} placed successfully! Total: Tk {totalAmount}. We are processing your order.',
      },
      orderConfirmed: {
        enabled: true,
        body: 'UniqDrop: Order #{orderId} confirmed! Total: Tk {totalAmount}. We are preparing your parcel for dispatch.',
      },
      orderShipped: {
        enabled: true,
        body: 'Dear {customerName}, your UniqDrop order #{orderId} has been dispatched via {courierName}. Tracking: {trackingCode}. COD: ৳{codAmount}.',
      },
    },
  });

  // Active email provider resolution & toggle helper
  const currentSmtpProvider = (localSettings.smtp.provider || 'smtp') as 'smtp' | 'brevo' | 'resend';
  const isCurrentProviderActive = Boolean(
    localSettings.smtp.enabledProviders
      ? localSettings.smtp.enabledProviders[currentSmtpProvider]
      : (localSettings.smtp.provider === currentSmtpProvider && localSettings.smtp.enabled !== false)
  );

  const handleToggleCurrentSmtpProvider = () => {
    if (!canEditMarketing) return;
    const curP = currentSmtpProvider;
    const curStatus = isCurrentProviderActive;
    const newStatus = !curStatus;

    setLocalSettings((prev) => {
      const curProviders = prev.smtp.enabledProviders || {
        smtp: prev.smtp.provider === 'smtp' ? prev.smtp.enabled !== false : false,
        brevo: prev.smtp.provider === 'brevo' ? prev.smtp.enabled !== false : false,
        resend: prev.smtp.provider === 'resend' ? prev.smtp.enabled !== false : false,
      };

      const updatedProviders = {
        ...curProviders,
        [curP]: newStatus,
      };

      const isAnyActive = Object.values(updatedProviders).some(Boolean);

      return {
        ...prev,
        smtp: {
          ...prev.smtp,
          enabledProviders: updatedProviders,
          enabled: isAnyActive,
        },
      };
    });
  };

  // Diagnostics & Broadcast state
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{
    success: boolean;
    message: string;
    timestamp?: string;
  } | null>(null);
  const [testSmsPhone, setTestSmsPhone] = useState('');
  const [testingSms, setTestingSms] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [testingTelegramEvent, setTestingTelegramEvent] = useState<string | null>(null);

  // SMS Logs & Diagnostics State
  const [smsLogsStatusFilter, setSmsLogsStatusFilter] = useState<'all' | 'sent' | 'simulated' | 'failed'>('all');
  const [smsLogsSearch, setSmsLogsSearch] = useState('');
  const [smsLogsPage, setSmsLogsPage] = useState(1);
  const [resendingSmsLogId, setResendingSmsLogId] = useState<string | null>(null);
  const [deletingSmsLogId, setDeletingSmsLogId] = useState<string | null>(null);
  const [refreshingSmsLogs, setRefreshingSmsLogs] = useState(false);
  const [selectedSmsLogForView, setSelectedSmsLogForView] = useState<SmsLogEntry | null>(null);
  const [showSmsApiKey, setShowSmsApiKey] = useState(false);
  const [testSmsMessage, setTestSmsMessage] = useState('UniqDrop: Verification test message. Your SMS Gateway is fully operational!');
  const [testSmsResult, setTestSmsResult] = useState<{
    success: boolean;
    message: string;
    status?: 'sent' | 'simulated' | 'failed';
    httpStatus?: number;
    recipient?: string;
    operator?: string;
    provider?: string;
    providerResponse?: any;
    requestPreview?: any;
    timestamp: string;
  } | null>(null);

  const orderPlacedSmsTextareaRef = useRef<HTMLTextAreaElement>(null);
  const orderConfirmedSmsTextareaRef = useRef<HTMLTextAreaElement>(null);
  const orderShippedSmsTextareaRef = useRef<HTMLTextAreaElement>(null);

  const isPrivateOrLocalSmsUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl.trim());
      const h = parsed.hostname.toLowerCase();
      if (
        h === 'localhost' ||
        h === '127.0.0.1' ||
        h === '::1' ||
        h === '0.0.0.0' ||
        h.endsWith('.localhost') ||
        h.endsWith('.local')
      ) {
        return true;
      }
      if (
        /^127\./.test(h) ||
        /^10\./.test(h) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
        /^192\.168\./.test(h) ||
        /^169\.254\./.test(h) ||
        /^fe80:/i.test(h) ||
        /^f[cd]00:/i.test(h)
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  // Template Editor State (Tasks 4 & 5)
  const getInitialTemplateKey = (): string => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const paramKey = params.get('template');
        if (paramKey && EMAIL_TEMPLATE_DEFINITIONS.some((d) => d.key === paramKey)) {
          return paramKey;
        }
        const stored = localStorage.getItem('uniqdrop_notifications_selected_template');
        if (stored && EMAIL_TEMPLATE_DEFINITIONS.some((d) => d.key === stored)) {
          return stored;
        }
      }
    } catch { }
    return 'orderPlaced';
  };

  const [selectedTemplateKey, setSelectedTemplateKeyState] = useState<string>(getInitialTemplateKey);

  const setSelectedTemplateKey = (key: string) => {
    setSelectedTemplateKeyState(key);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('uniqdrop_notifications_selected_template', key);
        if (activeTab === 'email-templates') {
          const url = new URL(window.location.href);
          url.searchParams.set('template', key);
          window.history.replaceState(window.history.state, '', url.toString());
        }
      }
    } catch { }
  };
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [templateTestRecipient, setTemplateTestRecipient] = useState<string>('');
  const [testingTemplateKey, setTestingTemplateKey] = useState<string | null>(null);
  const [copiedVarKey, setCopiedVarKey] = useState<string | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const subjectInputRef = useRef<HTMLInputElement>(null);
  const buttonUrlInputRef = useRef<HTMLInputElement>(null);

  // Brand Logo Upload State & Handlers with Instant Database Persistence
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditMarketing) {
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedLogoMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    if (!allowedLogoMimes.has(file.type.toLowerCase()) || /\.svg$/i.test(file.name)) {
      showToast('SVG logos are not supported by email clients. Please upload a PNG, JPG, WEBP, or GIF image.', 'error');
      e.target.value = '';
      return;
    }

    const previousBranding = localSettings.emailBranding;
    try {
      setIsUploadingLogo(true);
      showToast('Uploading brand logo...', 'info');
      const url = await uploadImageToCdn(file, 'uniqdrop_logos');
      if (!url) {
        throw new Error('Upload returned empty URL');
      }

      const updatedBranding = {
        ...DEFAULT_EMAIL_BRANDING,
        ...(localSettings.emailBranding || {}),
        logoUrl: url,
      };

      setLocalSettings((prev) => ({
        ...prev,
        emailBranding: updatedBranding,
      }));

      // Persist ONLY emailBranding patch so unsaved changes in other tabs are never accidentally committed
      const ok = await updateMarketingSettings({ emailBranding: updatedBranding }, { silentToast: true });
      if (ok) {
        setSavedBaseline((prevBase) => {
          if (!prevBase) return prevBase;
          try {
            const parsed = JSON.parse(prevBase);
            return JSON.stringify({ ...parsed, emailBranding: updatedBranding });
          } catch {
            return prevBase;
          }
        });
        showToast('Brand logo uploaded and permanently saved!', 'success');
      } else {
        setLocalSettings((prev) => ({ ...prev, emailBranding: previousBranding }));
      }
    } catch (err: any) {
      console.error('Error uploading logo:', err);
      setLocalSettings((prev) => ({ ...prev, emailBranding: previousBranding }));
      showToast('Failed to upload logo. Please try again.', 'error');
    } finally {
      setIsUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    if (!canEditMarketing) return;
    const previousBranding = localSettings.emailBranding;
    const updatedBranding = {
      ...DEFAULT_EMAIL_BRANDING,
      ...(localSettings.emailBranding || {}),
      logoUrl: '',
    };
    setLocalSettings((prev) => ({
      ...prev,
      emailBranding: updatedBranding,
    }));
    const ok = await updateMarketingSettings({ emailBranding: updatedBranding }, { silentToast: true });
    if (ok) {
      setSavedBaseline((prevBase) => {
        if (!prevBase) return prevBase;
        try {
          const parsed = JSON.parse(prevBase);
          return JSON.stringify({ ...parsed, emailBranding: updatedBranding });
        } catch {
          return prevBase;
        }
      });
      showToast('Brand logo removed and updated in database!', 'info');
    } else {
      setLocalSettings((prev) => ({ ...prev, emailBranding: previousBranding }));
    }
  };

  // Drag-to-Scroll for Template Selector Pills (No Scrollbar)
  const templatePillsRef = useRef<HTMLDivElement>(null);
  const isDraggingPillsRef = useRef(false);
  const startXPillsRef = useRef(0);
  const scrollLeftPillsRef = useRef(0);
  const hasDraggedPillsRef = useRef(false);

  const handlePillsMouseDown = (e: React.MouseEvent) => {
    if (!templatePillsRef.current) return;
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) return;
    isDraggingPillsRef.current = true;
    hasDraggedPillsRef.current = false;
    startXPillsRef.current = e.pageX - templatePillsRef.current.offsetLeft;
    scrollLeftPillsRef.current = templatePillsRef.current.scrollLeft;
  };

  const handlePillsMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingPillsRef.current || !templatePillsRef.current) return;
    e.preventDefault();
    const x = e.pageX - templatePillsRef.current.offsetLeft;
    const walk = (x - startXPillsRef.current) * 1.5;
    if (Math.abs(walk) > 4) {
      hasDraggedPillsRef.current = true;
    }
    templatePillsRef.current.scrollLeft = scrollLeftPillsRef.current - walk;
  };

  const handlePillsMouseUpOrLeave = () => {
    isDraggingPillsRef.current = false;
    setTimeout(() => {
      hasDraggedPillsRef.current = false;
    }, 50);
  };

  const [savedBaseline, setSavedBaseline] = useState<string>(() => JSON.stringify(localSettings));
  const syncBaselineNextRenderRef = useRef(false);
  const isDirty = useMemo(
    () => Boolean(savedBaseline) && (JSON.stringify(localSettings) !== savedBaseline || clearSecrets.length > 0),
    [localSettings, savedBaseline, clearSecrets.length]
  );

  useEffect(() => {
    if (syncBaselineNextRenderRef.current) {
      syncBaselineNextRenderRef.current = false;
      setSavedBaseline(JSON.stringify(localSettings));
    }
  }, [localSettings]);

  useEffect(() => {
    if (marketingSettings) {
      syncBaselineNextRenderRef.current = true;
      const incomingSmtp: Partial<MarketingSettings['smtp']> = marketingSettings.smtp || {};
      const resolvedEncryption: 'none' | 'starttls' | 'ssl' =
        incomingSmtp.encryption ||
        (incomingSmtp.secure ? 'ssl' : incomingSmtp.port === 465 ? 'ssl' : 'starttls');

      // Filter out any raw encrypted ciphertext 'enc:' so it never shows in admin UI
      const sanitizeKeyForInput = (key?: string) => {
        if (!key) return '';
        if (key.startsWith('enc:')) return '';
        return key.trim();
      };

      const cleanBrevoKey = sanitizeKeyForInput(
        incomingSmtp.brevoApiKey ||
        (incomingSmtp.provider === 'brevo' || incomingSmtp.apiKey?.startsWith('xkeysib-') ? incomingSmtp.apiKey : '')
      );
      const cleanResendKey = sanitizeKeyForInput(
        incomingSmtp.resendApiKey ||
        (incomingSmtp.provider === 'resend' || incomingSmtp.apiKey?.startsWith('re_') ? incomingSmtp.apiKey : '')
      );
      const cleanApiKey = sanitizeKeyForInput(incomingSmtp.apiKey);
      const cleanPass = sanitizeKeyForInput(incomingSmtp.pass);

      const rawProviders = incomingSmtp.enabledProviders;
      const initialProviders = rawProviders || {
        smtp: incomingSmtp.provider === 'smtp' ? incomingSmtp.enabled !== false : false,
        brevo: incomingSmtp.provider === 'brevo' ? incomingSmtp.enabled !== false : false,
        resend: incomingSmtp.provider === 'resend' ? incomingSmtp.enabled !== false : false,
      };

      setLocalSettings((prev) => ({
        ...prev,
        ...marketingSettings,
        smtp: {
          ...prev.smtp,
          ...incomingSmtp,
          enabled: incomingSmtp.enabled !== undefined ? incomingSmtp.enabled : false,
          enabledProviders: initialProviders,
          provider: incomingSmtp.provider || 'smtp',
          apiKey: cleanApiKey,
          brevoApiKey: cleanBrevoKey,
          resendApiKey: cleanResendKey,
          encryption: resolvedEncryption,
          host: incomingSmtp.host || '',
          port: incomingSmtp.port ? incomingSmtp.port : ('' as any),
          user: incomingSmtp.user || '',
          pass: cleanPass,
          fromName: incomingSmtp.fromName || '',
          fromEmail: incomingSmtp.fromEmail || '',
          replyTo: incomingSmtp.replyTo || '',
          adminEmail: incomingSmtp.adminEmail || '',
        },
        sms: {
          provider: 'BulkSMSBD',
          apiUrl: 'https://bulksmsbd.net/api/smsapi',
          senderId: 'UniqDrop',
          enabled: false,
          httpMethod: 'POST',
          bodyType: 'form',
          authType: 'param',
          apiKeyParam: 'api_key',
          senderIdParam: 'senderid',
          phoneParam: 'number',
          messageParam: 'message',
          phoneFormat: '8801',
          dailyLimit: 500,
          ...prev.sms,
          ...(marketingSettings.sms || {}),
        },
        telegram: { ...prev.telegram, ...(marketingSettings.telegram || {}) },
        emailBranding: {
          ...DEFAULT_EMAIL_BRANDING,
          ...prev.emailBranding,
          ...(marketingSettings.emailBranding || {}),
          socialLinks: {
            ...DEFAULT_EMAIL_BRANDING.socialLinks,
            ...(prev.emailBranding?.socialLinks || {}),
            ...(marketingSettings.emailBranding?.socialLinks || {}),
          },
        },
        emailTemplates: {
          ...DEFAULT_EMAIL_TEMPLATES_MAP,
          ...prev.emailTemplates,
          ...(marketingSettings.emailTemplates || {}),
        },
        smsTemplates: {
          ...prev.smsTemplates,
          ...(marketingSettings.smsTemplates || {}),
          orderPlaced: {
            enabled:
              marketingSettings.smsTemplates?.orderPlaced?.enabled !== undefined
                ? marketingSettings.smsTemplates.orderPlaced.enabled
                : (marketingSettings.smsTemplates?.orderConfirmation?.enabled !== undefined
                    ? marketingSettings.smsTemplates.orderConfirmation.enabled
                    : (prev.smsTemplates?.orderPlaced?.enabled ?? true)),
            body:
              marketingSettings.smsTemplates?.orderPlaced?.body ||
              marketingSettings.smsTemplates?.orderConfirmation?.body ||
              prev.smsTemplates?.orderPlaced?.body ||
              'UniqDrop: Order #{orderId} placed successfully! Total: Tk {totalAmount}. We are processing your order.',
          },
          orderConfirmed: {
            enabled:
              marketingSettings.smsTemplates?.orderConfirmed?.enabled !== undefined
                ? marketingSettings.smsTemplates.orderConfirmed.enabled
                : (prev.smsTemplates?.orderConfirmed?.enabled ?? true),
            body:
              marketingSettings.smsTemplates?.orderConfirmed?.body ||
              prev.smsTemplates?.orderConfirmed?.body ||
              'UniqDrop: Order #{orderId} confirmed! Total: Tk {totalAmount}. We are preparing your parcel for dispatch.',
          },
          orderShipped: {
            enabled:
              marketingSettings.smsTemplates?.orderShipped?.enabled !== undefined
                ? marketingSettings.smsTemplates.orderShipped.enabled
                : (prev.smsTemplates?.orderShipped?.enabled ?? true),
            body:
              marketingSettings.smsTemplates?.orderShipped?.body ||
              prev.smsTemplates?.orderShipped?.body ||
              'Dear {customerName}, your UniqDrop order #{orderId} has been dispatched via {courierName}. Tracking: {trackingCode}. COD: ৳{codAmount}.',
          },
        },
      }));
    }
  }, [marketingSettings]);

  const currentDef: EmailTemplateDefinition =
    EMAIL_TEMPLATE_DEFINITIONS.find((d) => d.key === selectedTemplateKey) || EMAIL_TEMPLATE_DEFINITIONS[0];

  const rawSubject = localSettings.emailTemplates?.[currentDef.key]?.subject;
  const rawBody = localSettings.emailTemplates?.[currentDef.key]?.body;
  const rawButtonUrl = localSettings.emailTemplates?.[currentDef.key]?.buttonUrl;

  const currentTemplate = {
    subject: (rawSubject !== undefined && rawSubject !== null && rawSubject.trim() !== '')
      ? rawSubject
      : currentDef.defaultSubject,
    heading: localSettings.emailTemplates?.[currentDef.key]?.heading ?? (currentDef.defaultHeading || ''),
    greeting: localSettings.emailTemplates?.[currentDef.key]?.greeting ?? (currentDef.defaultGreeting || ''),
    body: (rawBody !== undefined && rawBody !== null && rawBody.trim() !== '')
      ? rawBody
      : currentDef.defaultBody,
    buttonText: localSettings.emailTemplates?.[currentDef.key]?.buttonText ?? (currentDef.defaultButtonText || ''),
    buttonUrl: (rawButtonUrl !== undefined && rawButtonUrl !== null && rawButtonUrl.trim() !== '')
      ? rawButtonUrl
      : (currentDef.defaultButtonUrl || ''),
    footerNote: localSettings.emailTemplates?.[currentDef.key]?.footerNote ?? (currentDef.defaultFooterNote || ''),
    accentColor: localSettings.emailTemplates?.[currentDef.key]?.accentColor ?? (currentDef.defaultAccentColor || '#f15a24'),
    enabled: localSettings.emailTemplates?.[currentDef.key]?.enabled !== false,
  };

  const handleUpdateTemplate = (updates: Partial<typeof currentTemplate>) => {
    if (!canEditMarketing) return;
    setLocalSettings((prev) => {
      const existing = prev.emailTemplates?.[currentDef.key] || {
        subject: currentDef.defaultSubject,
        heading: currentDef.defaultHeading || '',
        greeting: currentDef.defaultGreeting || '',
        body: currentDef.defaultBody,
        buttonText: currentDef.defaultButtonText || '',
        buttonUrl: currentDef.defaultButtonUrl || '',
        footerNote: currentDef.defaultFooterNote || '',
        accentColor: currentDef.defaultAccentColor || '#f15a24',
        enabled: true,
      };
      return {
        ...prev,
        emailTemplates: {
          ...prev.emailTemplates,
          [currentDef.key]: {
            ...existing,
            ...updates,
          },
        },
      };
    });
  };

  const handleInsertVariable = (variableKey: string) => {
    if (!canEditMarketing) return;
    const textarea = bodyTextareaRef.current;
    const currentBody = currentTemplate.body || '';
    if (!textarea) {
      handleUpdateTemplate({ body: currentBody + (currentBody ? '\n' : '') + variableKey });
      return;
    }
    const start = textarea.selectionStart ?? currentBody.length;
    const end = textarea.selectionEnd ?? currentBody.length;
    const newBody = currentBody.substring(0, start) + variableKey + currentBody.substring(end);
    handleUpdateTemplate({ body: newBody });

    setCopiedVarKey(variableKey);
    setTimeout(() => setCopiedVarKey(null), 1500);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + variableKey.length, start + variableKey.length);
    }, 40);
  };

  const handleInsertTagToSubject = (tagKey: string) => {
    if (!canEditMarketing) return;
    const input = subjectInputRef.current;
    const currentSubject = currentTemplate.subject || '';
    if (!input) {
      handleUpdateTemplate({ subject: currentSubject + (currentSubject ? ' ' : '') + tagKey });
      return;
    }
    const start = input.selectionStart ?? currentSubject.length;
    const end = input.selectionEnd ?? currentSubject.length;
    const newSubject = currentSubject.substring(0, start) + tagKey + currentSubject.substring(end);
    handleUpdateTemplate({ subject: newSubject });

    setCopiedVarKey(tagKey);
    setTimeout(() => setCopiedVarKey(null), 1500);

    setTimeout(() => {
      input.focus();
      input.setSelectionRange(start + tagKey.length, start + tagKey.length);
    }, 40);
  };

  const handleInsertTagToButtonUrl = (tagKey: string) => {
    if (!canEditMarketing) return;
    const input = buttonUrlInputRef.current;
    const currentUrl = currentTemplate.buttonUrl || '';
    if (!input) {
      handleUpdateTemplate({ buttonUrl: tagKey });
      return;
    }
    const start = input.selectionStart ?? currentUrl.length;
    const end = input.selectionEnd ?? currentUrl.length;
    const newUrl = currentUrl.substring(0, start) + tagKey + currentUrl.substring(end);
    handleUpdateTemplate({ buttonUrl: newUrl });

    setCopiedVarKey(tagKey);
    setTimeout(() => setCopiedVarKey(null), 1500);

    setTimeout(() => {
      input.focus();
      input.setSelectionRange(start + tagKey.length, start + tagKey.length);
    }, 40);
  };

  const handleResetTemplate = () => {
    if (!canEditMarketing) return;
    handleUpdateTemplate({
      subject: currentDef.defaultSubject,
      heading: currentDef.defaultHeading || '',
      greeting: currentDef.defaultGreeting || '',
      body: currentDef.defaultBody,
      buttonText: currentDef.defaultButtonText || '',
      buttonUrl: currentDef.defaultButtonUrl || '',
      footerNote: currentDef.defaultFooterNote || '',
      accentColor: currentDef.defaultAccentColor || '#f15a24',
      enabled: true,
    });
    showToast(`Template "${currentDef.name}" reset to defaults. Remember to save changes!`, 'info');
  };

  const handleToggleTemplate = () => {
    if (!canEditMarketing) return;
    const isCurrentlyEnabled = currentTemplate.enabled !== false;
    handleUpdateTemplate({ enabled: !isCurrentlyEnabled });
    showToast(
      `Template "${currentDef.name}" ${!isCurrentlyEnabled ? 'enabled' : 'disabled'}. Remember to save changes!`,
      'info'
    );
  };

  const handleSendTestTemplate = async () => {
    if (!canTestMarketing) return;
    const recipient = (templateTestRecipient || localSettings.smtp.adminEmail || localSettings.smtp.fromEmail || '').trim();
    if (!recipient || !recipient.includes('@')) {
      showToast('Please enter a valid recipient email for the test send.', 'warning');
      return;
    }
    setTestingTemplateKey(currentDef.key);
    try {
      await testEmailTemplate({
        templateKey: currentDef.key,
        to: recipient,
        customSubject: currentTemplate.subject,
        customBody: currentTemplate.body,
        customHeading: currentTemplate.heading,
        customGreeting: currentTemplate.greeting,
        customButtonText: currentTemplate.buttonText,
        customButtonUrl: currentTemplate.buttonUrl,
        customFooterNote: currentTemplate.footerNote,
        customAccentColor: currentTemplate.accentColor,
      });
    } finally {
      setTestingTemplateKey(null);
    }
  };

  const filteredTemplates = EMAIL_TEMPLATE_DEFINITIONS;

  const renderTemplateIcon = (key: string, isSelected: boolean) => {
    const iconClass = `w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-slate-500 group-hover:text-slate-700'}`;
    switch (key) {
      case 'orderPlaced':
        return <ShoppingBag className={iconClass} />;
      case 'orderConfirmation':
        return <CheckCircle2 className={iconClass} />;
      case 'orderShipped':
        return <Truck className={iconClass} />;
      case 'orderDelivered':
        return <PackageCheck className={iconClass} />;
      case 'paymentReceived':
        return <CreditCard className={iconClass} />;
      case 'paymentFailed':
        return <XCircle className={iconClass} />;
      case 'reviewRequest':
        return <Star className={iconClass} />;
      case 'orderCancelled':
        return <AlertCircle className={iconClass} />;
      case 'passwordReset':
        return <KeyRound className={iconClass} />;
      case 'verificationOtp':
        return <ShieldCheck className={iconClass} />;
      case 'welcome':
        return <Sparkles className={iconClass} />;
      case 'abandonedCart':
        return <ShoppingCart className={iconClass} />;
      case 'adminNewOrder':
        return <Bell className={iconClass} />;
      case 'adminLowStock':
        return <AlertTriangle className={iconClass} />;
      case 'adminContactMessage':
        return <MessageSquare className={iconClass} />;
      default:
        return <Mail className={iconClass} />;
    }
  };
  const mockVariables = getTemplateMockVariables(currentDef);
  const renderedSubject = compileTemplateText(currentTemplate.subject || currentDef.defaultSubject, mockVariables);
  const renderedHeading = compileTemplateText(currentTemplate.heading || currentDef.defaultHeading || '', mockVariables);
  const renderedGreeting = compileTemplateText(currentTemplate.greeting || currentDef.defaultGreeting || '', mockVariables);
  const renderedBody = compileTemplateText(currentTemplate.body || currentDef.defaultBody, mockVariables);
  const renderedButtonText = compileTemplateText(currentTemplate.buttonText || currentDef.defaultButtonText || '', mockVariables);
  const renderedButtonUrl = compileTemplateText(currentTemplate.buttonUrl || currentDef.defaultButtonUrl || '', mockVariables);
  const renderedFooterNote = compileTemplateText(currentTemplate.footerNote || currentDef.defaultFooterNote || '', mockVariables);
  const activeAccentColor = currentTemplate.accentColor || currentDef.defaultAccentColor || '#f15a24';

  const ACCENT_COLOR_PRESETS = [
    '#f15a24',
    '#059669',
    '#0f172a',
    '#2563eb',
    '#dc2626',
    '#7c3aed',
    '#d97706',
    '#0d9488',
  ];

  const getSubjectTags = (def: EmailTemplateDefinition) => {
    return def.variables || [];
  };

  const handleUpdateBranding = (updates: Partial<typeof DEFAULT_EMAIL_BRANDING>) => {
    if (!canEditMarketing) return;
    setLocalSettings((prev) => ({
      ...prev,
      emailBranding: {
        ...DEFAULT_EMAIL_BRANDING,
        ...(prev.emailBranding || {}),
        ...updates,
      },
    }));
  };

  const handleUpdateSocialLink = (network: keyof typeof DEFAULT_EMAIL_BRANDING.socialLinks, url: string) => {
    if (!canEditMarketing) return;
    setLocalSettings((prev) => ({
      ...prev,
      emailBranding: {
        ...DEFAULT_EMAIL_BRANDING,
        ...(prev.emailBranding || {}),
        socialLinks: {
          ...DEFAULT_EMAIL_BRANDING.socialLinks,
          ...(prev.emailBranding?.socialLinks || {}),
          [network]: url,
        },
      },
    }));
  };

  const handleSaveSettings = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (!canEditMarketing) return;
    setSaving(true);
    try {
      const isGmail = (localSettings.smtp?.host || '').toLowerCase().includes('gmail') ||
        (localSettings.smtp?.host || '').toLowerCase().includes('google');
      const cleanPass = isGmail
        ? (localSettings.smtp?.pass || '').replace(/\s+/g, '')
        : (localSettings.smtp?.pass || '').trim();

      // Endpoint safety check for SSRF protection
      const smsUrl = (localSettings.sms?.apiUrl || '').trim();
      if (smsUrl) {
        let parsedSmsUrl: URL | null = null;
        try {
          parsedSmsUrl = new URL(smsUrl);
        } catch {
          showToast('Invalid SMS Gateway Endpoint URL format. Must begin with https:// or http://', 'error');
          setSaving(false);
          return;
        }
        if (parsedSmsUrl.protocol !== 'https:' && parsedSmsUrl.protocol !== 'http:') {
          showToast('SMS Gateway Endpoint URL must use https:// or http:// protocol.', 'error');
          setSaving(false);
          return;
        }
        if (isPrivateOrLocalSmsUrl(smsUrl)) {
          showToast('SSRF Protection: Private / local / metadata IP addresses are strictly prohibited for Gateway Endpoint URL.', 'error');
          setSaving(false);
          return;
        }
      }

      if (localSettings.sms?.enabled) {
        if (!localSettings.sms.senderId || !localSettings.sms.senderId.trim()) {
          showToast('Sender ID is required before enabling Live SMS Dispatches.', 'warning');
        }
      }

      const selectedProvider = localSettings.smtp.provider || 'smtp';
      const brevoKey = (localSettings.smtp.brevoApiKey || (selectedProvider === 'brevo' || localSettings.smtp.apiKey?.startsWith('xkeysib-') ? localSettings.smtp.apiKey : '') || '').trim();
      const resendKey = (localSettings.smtp.resendApiKey || (selectedProvider === 'resend' || localSettings.smtp.apiKey?.startsWith('re_') ? localSettings.smtp.apiKey : '') || '').trim();
      let activeApiKey = '';
      if (selectedProvider === 'brevo') {
        activeApiKey = brevoKey;
      } else if (selectedProvider === 'resend') {
        activeApiKey = resendKey;
      }

      const curProviders = localSettings.smtp.enabledProviders || {
        smtp: selectedProvider === 'smtp' ? localSettings.smtp.enabled !== false : false,
        brevo: selectedProvider === 'brevo' ? localSettings.smtp.enabled !== false : false,
        resend: selectedProvider === 'resend' ? localSettings.smtp.enabled !== false : false,
      };
      const anyEmailActive = Object.values(curProviders).some(Boolean);

      const sanitized: MarketingSettings = {
        ...localSettings,
        smtp: {
          ...localSettings.smtp,
          provider: selectedProvider,
          enabledProviders: curProviders,
          enabled: anyEmailActive,
          apiKey: activeApiKey,
          brevoApiKey: brevoKey,
          resendApiKey: resendKey,
          pass: cleanPass,
          port: localSettings.smtp.port ? Number(localSettings.smtp.port) : ('' as any),
        },
        sms: {
          ...localSettings.sms,
          provider: localSettings.sms.provider || 'BulkSMSBD',
          apiUrl: (localSettings.sms.apiUrl || 'https://bulksmsbd.net/api/smsapi').trim(),
          senderId: (localSettings.sms.senderId || '').trim(),
          apiKey: (localSettings.sms.apiKey || '').trim(),
          apiSecret: (localSettings.sms.apiSecret || '').trim(),
          dailyLimit: localSettings.sms.dailyLimit !== undefined ? Math.max(0, Number(localSettings.sms.dailyLimit) || 0) : 500,
        },
        ...(clearSecrets.length > 0 ? { clearSecrets } : {}),
      };

      const validation = validateMarketingSettingsPayload(sanitized);
      if (!validation.valid) {
        showToast(validation.errors[0]?.message || 'Please fix the highlighted validation errors before saving.', 'error');
        setSaving(false);
        return;
      }

      const saved = await updateMarketingSettings(sanitized);
      if (saved) {
        setClearSecrets([]);
        setSavedBaseline(JSON.stringify(localSettings));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!canTestMarketing) return;
    if (!testEmailTo.includes('@')) {
      showToast('Please enter a valid recipient email address', 'warning');
      return;
    }
    setTestingEmail(true);
    setTestEmailResult(null);
    try {
      const isGmail = (localSettings.smtp?.host || '').toLowerCase().includes('gmail') ||
        (localSettings.smtp?.host || '').toLowerCase().includes('google');
      const cleanPass = isGmail
        ? (localSettings.smtp?.pass || '').replace(/\s+/g, '')
        : (localSettings.smtp?.pass || '').trim();

      const selectedProvider = localSettings.smtp.provider || 'smtp';
      const brevoKey = (localSettings.smtp.brevoApiKey || (selectedProvider === 'brevo' || localSettings.smtp.apiKey?.startsWith('xkeysib-') ? localSettings.smtp.apiKey : '') || '').trim();
      const resendKey = (localSettings.smtp.resendApiKey || (selectedProvider === 'resend' || localSettings.smtp.apiKey?.startsWith('re_') ? localSettings.smtp.apiKey : '') || '').trim();
      let activeApiKey = '';
      if (selectedProvider === 'brevo') {
        activeApiKey = brevoKey;
      } else if (selectedProvider === 'resend') {
        activeApiKey = resendKey;
      }

      const sanitizedSmtp = {
        ...localSettings.smtp,
        provider: selectedProvider,
        apiKey: activeApiKey,
        brevoApiKey: brevoKey,
        resendApiKey: resendKey,
        pass: cleanPass,
        port: localSettings.smtp.port ? Number(localSettings.smtp.port) : ('' as any),
      };

      const res = await testMarketingEmail(testEmailTo.trim(), sanitizedSmtp);
      setTestEmailResult({
        success: res.success,
        message: res.message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
    } catch (err: any) {
      setTestEmailResult({
        success: false,
        message: err?.message || 'Failed to send test email',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
    } finally {
      setTestingEmail(false);
    }
  };

  const handleTestSms = async () => {
    if (!canTestMarketing) return;
    const val = validateAndFormatBdPhone(testSmsPhone.trim());
    if (!val.isValid) {
      showToast(val.errorMessage || 'Please enter a valid Bangladeshi mobile number (017XXXXXXXX)', 'warning');
      return;
    }
    setTestingSms(true);
    setTestSmsResult(null);
    try {
      const res = await testMarketingSms(
        val.cleanDigits || testSmsPhone.trim(),
        testSmsMessage.trim() || 'UniqDrop: Verification test message. Your SMS Gateway is operational!',
        localSettings.sms
      );

      const resData = res.data || {};
      setTestSmsResult({
        success: res.success,
        message: res.message,
        status: resData.status,
        httpStatus: resData.httpStatus,
        recipient: resData.recipient || val.cleanDigits,
        operator: resData.operator || val.operator,
        provider: resData.provider || localSettings.sms.provider,
        providerResponse: resData.providerResponse,
        requestPreview: resData.requestPreview,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
    } catch (err: any) {
      setTestSmsResult({
        success: false,
        message: err?.message || 'Failed to dispatch test SMS',
        status: 'failed',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
      showToast(err?.message || 'Failed to dispatch test SMS', 'error');
    } finally {
      setTestingSms(false);
    }
  };

  const handleRefreshSmsLogs = async () => {
    setRefreshingSmsLogs(true);
    try {
      await fetchSmsLogs();
    } finally {
      setRefreshingSmsLogs(false);
    }
  };

  const handleResendSms = async (id: string) => {
    if (!canTestMarketing) return;
    setResendingSmsLogId(id);
    try {
      await resendSms(id);
    } catch (err: any) {
      showToast(err?.message || 'Error resending SMS', 'error');
    } finally {
      setResendingSmsLogId(null);
    }
  };

  const handleDeleteSmsLog = (id: string) => {
    if (!canDeleteMarketing) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete SMS Log',
      message: 'Are you sure you want to delete this SMS log entry? This action cannot be undone.',
      confirmText: 'Delete Log',
      onConfirm: async () => {
        setDeletingSmsLogId(id);
        try {
          await deleteSmsLog(id);
        } finally {
          setDeletingSmsLogId(null);
        }
      },
    });
  };

  const handleClearSmsLogs = () => {
    if (!canDeleteMarketing) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Clear All SMS Logs',
      message: 'Are you sure you want to clear all SMS delivery logs? This cannot be undone.',
      confirmText: 'Clear All Logs',
      onConfirm: async () => {
        await clearSmsLogs();
      },
    });
  };

  const insertVariableIntoSmsTemplate = (
    templateType: 'orderPlaced' | 'orderConfirmed' | 'orderShipped',
    token: string
  ) => {
    if (!canEditMarketing) return;
    const currentText =
      (templateType === 'orderPlaced'
        ? (localSettings.smsTemplates?.orderPlaced?.body ?? localSettings.smsTemplates?.orderConfirmation?.body)
        : templateType === 'orderConfirmed'
        ? localSettings.smsTemplates?.orderConfirmed?.body
        : localSettings.smsTemplates?.orderShipped?.body) || '';

    const textareaRef =
      templateType === 'orderPlaced'
        ? orderPlacedSmsTextareaRef
        : templateType === 'orderConfirmed'
        ? orderConfirmedSmsTextareaRef
        : orderShippedSmsTextareaRef;
    const el = textareaRef.current;
    let newText = currentText + token;

    if (el) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (typeof start === 'number' && typeof end === 'number') {
        newText = currentText.substring(0, start) + token + currentText.substring(end);
        setTimeout(() => {
          el.focus();
          el.setSelectionRange(start + token.length, start + token.length);
        }, 0);
      }
    }

    setLocalSettings((prev) => {
      const curTpl = prev.smsTemplates?.[templateType];
      const isEnabled = curTpl?.enabled !== false;
      const updatedTpl = { ...curTpl, body: newText, enabled: isEnabled };
      return {
        ...prev,
        smsTemplates: {
          ...prev.smsTemplates,
          [templateType]: updatedTpl,
          ...(templateType === 'orderPlaced' ? { orderConfirmation: updatedTpl } : {}),
        },
      };
    });
  };

  const handleToggleSmsTemplate = (templateType: 'orderPlaced' | 'orderConfirmed' | 'orderShipped') => {
    if (!canEditMarketing) return;
    setLocalSettings((prev) => {
      const currentConfig = prev.smsTemplates?.[templateType];
      const currentlyEnabled =
        currentConfig?.enabled !== false &&
        (currentConfig?.enabled !== undefined
          ? currentConfig.enabled
          : (templateType === 'orderPlaced' ? (prev.smsTemplates?.orderConfirmation?.enabled ?? true) : true));
      const nextEnabled = !currentlyEnabled;
      const currentBody =
        currentConfig?.body ||
        (templateType === 'orderPlaced'
          ? (prev.smsTemplates?.orderConfirmation?.body ||
              'UniqDrop: Order #{orderId} placed successfully! Total: Tk {totalAmount}. We are processing your order.')
          : templateType === 'orderConfirmed'
          ? 'UniqDrop: Order #{orderId} confirmed! Total: Tk {totalAmount}. We are preparing your parcel for dispatch.'
          : 'Dear {customerName}, your UniqDrop order #{orderId} has been dispatched via {courierName}. Tracking: {trackingCode}. COD: ৳{codAmount}.');
      const updatedTpl = {
        ...currentConfig,
        body: currentBody,
        enabled: nextEnabled,
      };

      return {
        ...prev,
        smsTemplates: {
          ...prev.smsTemplates,
          [templateType]: updatedTpl,
          ...(templateType === 'orderPlaced' ? { orderConfirmation: updatedTpl } : {}),
        },
      };
    });
  };

  const handleTestTelegram = async (eventType?: string) => {
    if (!canTestMarketing) return;
    if (eventType) {
      setTestingTelegramEvent(eventType);
    } else {
      setTestingTelegram(true);
    }
    try {
      await testMarketingTelegram(eventType, localSettings.telegram);
    } finally {
      setTestingTelegram(false);
      setTestingTelegramEvent(null);
    }
  };

  useEffect(() => {
    fetchEmailLogs();
    fetchSmsLogs();
  }, []);

  const handleRefreshLogs = async () => {
    setRefreshingLogs(true);
    try {
      await fetchEmailLogs();
    } finally {
      setRefreshingLogs(false);
    }
  };

  const handleResend = async (id: string) => {
    if (!canTestMarketing) return;
    setResendingLogId(id);
    try {
      await resendEmail(id);
    } finally {
      setResendingLogId(null);
    }
  };

  const handleDeleteSingleLog = (id: string) => {
    if (!canDeleteMarketing) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Email Log',
      message: 'Are you sure you want to delete this email log entry? This cannot be undone.',
      confirmText: 'Delete Log',
      onConfirm: async () => {
        setDeletingLogId(id);
        try {
          await deleteEmailLog(id);
        } finally {
          setDeletingLogId(null);
        }
      },
    });
  };

  const handleClearAllEmailLogs = () => {
    if (!canDeleteMarketing) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Clear All Email Logs',
      message: 'Are you sure you want to clear all email delivery logs? This cannot be undone.',
      confirmText: 'Clear All Logs',
      onConfirm: async () => {
        await clearEmailLogs();
      },
    });
  };

  const filteredEmailLogs = (emailLogs || []).filter((log) => {
    if (logsStatusFilter === 'sent' && log.status !== 'sent') return false;
    if (logsStatusFilter === 'failed' && log.status !== 'failed') return false;
    if (logsSearch.trim()) {
      const q = logsSearch.toLowerCase();
      const matchTo = (log.to || '').toLowerCase().includes(q);
      const matchSub = (log.subject || '').toLowerCase().includes(q);
      const matchTpl = (log.template || '').toLowerCase().includes(q);
      if (!matchTo && !matchSub && !matchTpl) return false;
    }
    return true;
  });

  const totalLogsPages = Math.max(1, Math.ceil(filteredEmailLogs.length / logsPerPage));
  const currentLogsPage = Math.min(logsPage, totalLogsPages);
  const paginatedLogs = filteredEmailLogs.slice(
    (currentLogsPage - 1) * logsPerPage,
    currentLogsPage * logsPerPage
  );

  const totalLogsCount = (emailLogs || []).length;
  const sentLogsCount = (emailLogs || []).filter((l) => l.status === 'sent').length;
  const failedLogsCount = (emailLogs || []).filter((l) => l.status === 'failed').length;
  const pendingLogsCount = (emailLogs || []).filter((l) => l.status === 'pending' || l.status === 'retrying').length;

  const filteredSmsLogs = (smsLogs || []).filter((log) => {
    if (smsLogsStatusFilter === 'sent' && log.status !== 'sent') return false;
    if (smsLogsStatusFilter === 'simulated' && log.status !== 'simulated') return false;
    if (smsLogsStatusFilter === 'failed' && log.status !== 'failed') return false;
    if (smsLogsSearch.trim()) {
      const q = smsLogsSearch.toLowerCase();
      const matchPhone = (log.phone || '').toLowerCase().includes(q);
      const matchOrder = (log.orderId || '').toLowerCase().includes(q);
      const matchMsg = (log.message || '').toLowerCase().includes(q);
      const matchProvider = (log.provider || '').toLowerCase().includes(q);
      if (!matchPhone && !matchOrder && !matchMsg && !matchProvider) return false;
    }
    return true;
  });

  const smsLogsPerPage = 10;
  const totalSmsLogsPages = Math.max(1, Math.ceil(filteredSmsLogs.length / smsLogsPerPage));
  const currentSmsLogsPage = Math.min(smsLogsPage, totalSmsLogsPages);
  const paginatedSmsLogs = filteredSmsLogs.slice(
    (currentSmsLogsPage - 1) * smsLogsPerPage,
    currentSmsLogsPage * smsLogsPerPage
  );

  const totalSmsLogsCount = (smsLogs || []).length;
  const sentSmsLogsCount = (smsLogs || []).filter((l) => l.status === 'sent').length;
  const simulatedSmsLogsCount = (smsLogs || []).filter((l) => l.status === 'simulated').length;
  const failedSmsLogsCount = (smsLogs || []).filter((l) => l.status === 'failed').length;

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <Bell className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div>
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug flex items-center gap-2 flex-wrap">
                <span>Marketing</span>
                {isDirty && canEditMarketing && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold tracking-normal">
                    Unsaved changes
                  </span>
                )}
              </h1>
            </div>
          </div>
        </div>

        {canEditMarketing && (
          <button
            type="button"
            onClick={() => handleSaveSettings()}
            disabled={saving}
            className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {isDirty && !saving && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden="true" />
            )}
            <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              )}
            </span>
            <span className="inline-flex items-center leading-none">{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        )}
      </div>

      {/* Navigation Sub-Tabs - Premium browser-like tabs with smooth center-outward animated line */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {[
            {
              id: 'email' as const,
              label: 'SMTP Server',
              icon: Mail,
              activeText: 'text-blue-700',
              activeIcon: 'text-blue-600',
              inactiveIcon: 'text-blue-500',
              barColor: 'bg-blue-600',
            },
            {
              id: 'email-templates' as const,
              label: 'Email Templates',
              icon: LayoutTemplate,
              activeText: 'text-purple-700',
              activeIcon: 'text-purple-600',
              inactiveIcon: 'text-purple-500',
              barColor: 'bg-purple-600',
            },
            {
              id: 'email-logs' as const,
              label: 'Email Logs',
              icon: History,
              activeText: 'text-indigo-700',
              activeIcon: 'text-indigo-600',
              inactiveIcon: 'text-indigo-500',
              barColor: 'bg-indigo-600',
              badge: failedLogsCount > 0 ? failedLogsCount : undefined,
            },
            {
              id: 'sms' as const,
              label: 'SMS Gateway',
              icon: Smartphone,
              activeText: 'text-emerald-700',
              activeIcon: 'text-emerald-600',
              inactiveIcon: 'text-emerald-500',
              barColor: 'bg-emerald-600',
            },
            {
              id: 'sms-logs' as const,
              label: 'SMS Logs',
              icon: History,
              activeText: 'text-teal-700',
              activeIcon: 'text-teal-600',
              inactiveIcon: 'text-teal-500',
              barColor: 'bg-teal-600',
              badge: failedSmsLogsCount > 0 ? failedSmsLogsCount : undefined,
            },
            {
              id: 'telegram' as const,
              label: 'Telegram Bot',
              icon: Send,
              activeText: 'text-sky-700',
              activeIcon: 'text-sky-600',
              inactiveIcon: 'text-sky-500',
              barColor: 'bg-sky-500',
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const IconComponent = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`relative flex items-center justify-center shrink-0 min-w-[100px] sm:min-w-[120px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive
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
                    className={`text-sm text-[14px] font-medium tracking-tight whitespace-nowrap ${isActive ? tab.activeText : 'text-slate-600'
                      }`}
                  >
                    {tab.label}
                  </span>
                  {tab.badge !== undefined && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                      {tab.badge}
                    </span>
                  )}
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

      {/* TAB 1: EMAIL (SMTP & API GATEWAY) */}
      {activeTab === 'email' && (
        <div className="space-y-6">
          {/* Unified Clean Card: Email Gateway & Integrated Diagnostics */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-none overflow-hidden">
            {/* Header: Title, Description & Active Toggle */}
            <div className="p-4 sm:p-6 pb-4 sm:pb-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
                    {currentSmtpProvider === 'brevo'
                      ? 'Brevo API Configuration'
                      : currentSmtpProvider === 'resend'
                        ? 'Resend API Configuration'
                        : 'SMTP Configuration'}
                  </h3>
                </div>
              </div>

              {/* Enable / Disable Toggle Switch */}
              <div className="flex items-center gap-2.5 self-start sm:self-auto bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-xl">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${isCurrentProviderActive
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isCurrentProviderActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                      }`}
                  />
                  {isCurrentProviderActive ? 'Active' : 'Disabled'}
                </span>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isCurrentProviderActive}
                  disabled={!canEditMarketing}
                  onClick={handleToggleCurrentSmtpProvider}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${isCurrentProviderActive ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${isCurrentProviderActive ? 'translate-x-4' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>
            </div>

            {/* Inactive notice banner when disabled */}
            {!isCurrentProviderActive && (
              <div className="mx-5 sm:mx-6 mt-5 flex items-center gap-2.5 p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-amber-800 text-xs font-medium">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {currentSmtpProvider === 'brevo'
                    ? 'Brevo API'
                    : currentSmtpProvider === 'resend'
                    ? 'Resend API'
                    : 'Direct SMTP'}{' '}
                  is currently <strong>disabled</strong>.{' '}
                  {Boolean(
                    localSettings.smtp.enabledProviders &&
                    Object.values(localSettings.smtp.enabledProviders).some(Boolean)
                  )
                    ? 'Another configured provider is currently active for dispatching emails.'
                    : 'Customer order receipts and system alerts will not be sent until enabled.'}
                </span>
              </div>
            )}

            {/* Delivery Protocol / Service Provider Selector */}
            <div className="px-5 sm:px-6 pt-5 pb-1">
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-2">
                Delivery Protocol & Service Provider
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'smtp',
                    title: 'Direct SMTP',
                    subtitle: 'Gmail, Outlook, Custom (Ports 587 / 465)',
                    badge: 'Standard',
                    badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
                  },
                  {
                    id: 'brevo',
                    title: 'Brevo API',
                    subtitle: 'HTTPS Port 443 (Recommended for Render)',
                    badge: '300 Free/Day',
                    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                  },
                  {
                    id: 'resend',
                    title: 'Resend API',
                    subtitle: 'HTTPS Port 443 (Modern REST API)',
                    badge: '3,000 Free/Mo',
                    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                  },
                ].map((item) => {
                  const isSelected = (localSettings.smtp.provider || 'smtp') === item.id;
                  const itemActive = Boolean(
                    localSettings.smtp.enabledProviders
                      ? localSettings.smtp.enabledProviders[item.id as 'smtp' | 'brevo' | 'resend']
                      : (localSettings.smtp.provider === item.id && localSettings.smtp.enabled !== false)
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setLocalSettings((prev) => {
                          const newProvider = item.id as 'smtp' | 'brevo' | 'resend';
                          let activeApiKey = '';
                          if (newProvider === 'brevo') {
                            activeApiKey = prev.smtp.brevoApiKey || (prev.smtp.apiKey?.startsWith('xkeysib-') ? prev.smtp.apiKey : '');
                          } else if (newProvider === 'resend') {
                            activeApiKey = prev.smtp.resendApiKey || (prev.smtp.apiKey?.startsWith('re_') ? prev.smtp.apiKey : '');
                          }
                          const curProviders = prev.smtp.enabledProviders || {
                            smtp: prev.smtp.provider === 'smtp' ? prev.smtp.enabled !== false : false,
                            brevo: prev.smtp.provider === 'brevo' ? prev.smtp.enabled !== false : false,
                            resend: prev.smtp.provider === 'resend' ? prev.smtp.enabled !== false : false,
                          };
                          const anyActive = Object.values(curProviders).some(Boolean);

                          return {
                            ...prev,
                            smtp: {
                              ...prev.smtp,
                              enabledProviders: curProviders,
                              provider: newProvider,
                              apiKey: activeApiKey,
                              enabled: anyActive,
                            },
                          };
                        })
                      }
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${isSelected
                        ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 text-xs">{item.title}</span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${itemActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                          >
                            <span className={`w-1 h-1 rounded-full ${itemActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                            {itemActive ? 'Active' : 'Off'}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${item.badgeColor}`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-snug">{item.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>


            {/* Desktop 2-Column Responsive Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 p-4 sm:p-6">
              {/* Left Column: Dynamic Credentials based on Provider */}
              {(localSettings.smtp.provider || 'smtp') === 'smtp' ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-0.5">
                    <span className="w-1.5 h-4 rounded-full bg-blue-600" />
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm tracking-tight">
                      SMTP Server Credentials
                    </h4>
                  </div>

                  <div className="space-y-4">
                    {/* SMTP Host */}
                    <div>
                      <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">SMTP Host</label>
                      <input
                        type="text"
                        disabled={!canEditMarketing}
                        value={localSettings.smtp.host || ''}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            smtp: { ...prev.smtp, host: e.target.value },
                          }))
                        }
                        placeholder="smtp.gmail.com or mail.yourdomain.com"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                      />
                    </div>

                    {/* SMTP Port & Encryption Protocol */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">SMTP Port</label>
                        <input
                          type="number"
                          min={1}
                          max={65535}
                          disabled={!canEditMarketing}
                          value={localSettings.smtp.port || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLocalSettings((prev) => ({
                              ...prev,
                              smtp: {
                                ...prev.smtp,
                                port: val === '' ? ('' as any) : parseInt(val, 10) || 0,
                              },
                            }));
                          }}
                          placeholder="587, 465, 2525"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Encryption</label>
                        <div className="relative">
                          <select
                            disabled={!canEditMarketing}
                            value={
                              localSettings.smtp.encryption ||
                              (localSettings.smtp.secure ? 'ssl' : localSettings.smtp.port === 465 ? 'ssl' : 'starttls')
                            }
                            onChange={(e) => {
                              const enc = e.target.value as 'none' | 'starttls' | 'ssl';
                              let newPort = localSettings.smtp.port;
                              if (enc === 'ssl' && (newPort === 587 || !newPort)) newPort = 465;
                              if (enc === 'starttls' && newPort === 465) newPort = 587;
                              setLocalSettings((prev) => ({
                                ...prev,
                                smtp: {
                                  ...prev.smtp,
                                  encryption: enc,
                                  port: newPort,
                                  secure: enc === 'ssl',
                                },
                              }));
                            }}
                            className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 pr-9 text-sm text-[14px] font-medium text-slate-800 focus:border-blue-500 focus:outline-none transition-colors shadow-none cursor-pointer appearance-none disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                          >
                            <option value="none">None</option>
                            <option value="starttls">TLS (Port 587 - Recommended)</option>
                            <option value="ssl">SSL (Port 465)</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* Username / Email */}
                    <div>
                      <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Username / Email</label>
                      <input
                        type="text"
                        disabled={!canEditMarketing}
                        value={localSettings.smtp.user || ''}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            smtp: { ...prev.smtp, user: e.target.value },
                          }))
                        }
                        placeholder="uniqdrop.shop@gmail.com"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                      />
                    </div>

                    {/* Password / App Pass with Eye Icon */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-sm text-[14px] font-semibold text-slate-700">Password / App Password</label>
                        {canEditMarketing && isMaskedSecret(localSettings.smtp.pass) && (
                          <button
                            type="button"
                            onClick={() => {
                              markSecretCleared('smtp.pass');
                              setLocalSettings((prev) => ({
                                ...prev,
                                smtp: { ...prev.smtp, pass: '' },
                              }));
                            }}
                            className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                          >
                            Clear saved password
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type={showSmtpPassword ? 'text' : 'password'}
                          disabled={!canEditMarketing}
                          value={localSettings.smtp.pass || ''}
                          onChange={(e) => {
                            unmarkSecretCleared('smtp.pass');
                            setLocalSettings((prev) => ({
                              ...prev,
                              smtp: { ...prev.smtp, pass: e.target.value },
                            }));
                          }}
                          placeholder="Enter 16-character Google App Password"
                          className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none font-mono disabled:bg-slate-50 disabled:text-slate-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSmtpPassword(!showSmtpPassword)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer rounded-lg"
                          title={showSmtpPassword ? 'Hide password' : 'Show password'}
                          tabIndex={-1}
                        >
                          {showSmtpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (localSettings.smtp.provider === 'brevo') ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-0.5">
                    <span className="w-1.5 h-4 rounded-full bg-emerald-600" />
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm tracking-tight">
                      Brevo API Configuration
                    </h4>
                  </div>

                  <div className="space-y-4">
                    {/* Brevo API Key */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <label className="block text-sm text-[14px] font-semibold text-slate-700">Brevo API Key</label>
                        <div className="flex items-center gap-3">
                          {canEditMarketing && isMaskedSecret(localSettings.smtp.brevoApiKey) && (
                            <button
                              type="button"
                              onClick={() => {
                                markSecretCleared('smtp.brevoApiKey');
                                if (localSettings.smtp.provider === 'brevo') markSecretCleared('smtp.apiKey');
                                setLocalSettings((prev) => ({
                                  ...prev,
                                  smtp: {
                                    ...prev.smtp,
                                    brevoApiKey: '',
                                    apiKey: prev.smtp.provider === 'brevo' ? '' : prev.smtp.apiKey,
                                  },
                                }));
                              }}
                              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                            >
                              Clear saved key
                            </button>
                          )}
                          <a
                            href="https://app.brevo.com/settings/keys/api"
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
                          >
                            Get Free Key at Brevo.com ↗
                          </a>
                        </div>
                      </div>
                      <div className="relative">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          disabled={!canEditMarketing}
                          value={localSettings.smtp.brevoApiKey || (localSettings.smtp.apiKey?.startsWith('xkeysib-') ? localSettings.smtp.apiKey : '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            unmarkSecretCleared('smtp.brevoApiKey');
                            unmarkSecretCleared('smtp.apiKey');
                            setLocalSettings((prev) => ({
                              ...prev,
                              smtp: {
                                ...prev.smtp,
                                brevoApiKey: val,
                                apiKey: prev.smtp.provider === 'brevo' ? val : prev.smtp.apiKey,
                              },
                            }));
                          }}
                          placeholder="xkeysib-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                          className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-xs font-mono font-medium text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey(!showApiKey)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer rounded-lg"
                          title={showApiKey ? 'Hide key' : 'Show key'}
                          tabIndex={-1}
                        >
                          {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      {/* Real-time validation warning if user pasted an SMTP Key instead of an API Key */}
                      {(localSettings.smtp.brevoApiKey || localSettings.smtp.apiKey)?.startsWith('xsmtpsib-') && (
                        <div className="mt-2.5 p-3 rounded-xl bg-amber-50/90 border border-amber-300 text-amber-900 text-xs flex items-start gap-2.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-bold text-amber-950">
                              এটি একটি SMTP Key (xsmtpsib-...), API Key নয়!
                            </p>
                            <p className="text-[12px] text-amber-800 leading-relaxed">
                              Brevo REST API ব্যবহারের জন্য <strong>xkeysib-</strong> দিয়ে শুরু হওয়া <strong>API Key</strong> কপি করতে হবে।
                            </p>
                            <p className="text-[12px] text-amber-800 leading-relaxed">
                              Brevo ড্যাশবোর্ডে গিয়ে <strong>"API Keys" ট্যাবে</strong> যান (SMTP ট্যাবে নয়) &rarr; <strong>"Generate a new API key"</strong> এ ক্লিক করুন &rarr; তারপর সেই কী-টি এখানে পেস্ট করুন।
                            </p>
                            <a
                              href="https://app.brevo.com/settings/keys/api"
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-blue-600 hover:text-blue-800 underline text-[12px] pt-0.5"
                            >
                              সরাসরি Brevo API Keys পেজে যান ↗
                            </a>
                          </div>
                        </div>
                      )}

                      {(localSettings.smtp.brevoApiKey || localSettings.smtp.apiKey)?.startsWith('xkeysib-') && (
                        <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="font-semibold text-[12px]">Valid Brevo REST API Key format (xkeysib-...)</span>
                        </div>
                      )}

                      {(localSettings.smtp.brevoApiKey || localSettings.smtp.apiKey)?.startsWith('****') && (
                        <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="font-semibold text-[12px]">Encrypted Brevo API Key saved ({localSettings.smtp.brevoApiKey || localSettings.smtp.apiKey})</span>
                        </div>
                      )}
                    </div>

                    {/* Setup Instruction Card */}
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-2 text-[12px] text-emerald-950">
                      <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Zero Firewall Blocks (Port 443 HTTPS)
                      </p>
                      <ol className="list-decimal list-inside space-y-1 text-emerald-800 leading-relaxed">
                        <li>Register a free account at <strong>brevo.com</strong> (no card needed).</li>
                        <li>In Brevo, go to <strong>Senders & IP</strong> &rarr; Add your email (<code className="bg-emerald-100/70 px-1 py-0.5 rounded text-emerald-900">uniqdrop.shop@gmail.com</code>).</li>
                        <li>Go to <strong>SMTP & API &rarr; API Keys</strong> &rarr; Click <strong>Generate API Key</strong>.</li>
                        <li>Paste your key above, click <strong>Save Changes</strong>, and test below!</li>
                      </ol>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-0.5">
                    <span className="w-1.5 h-4 rounded-full bg-indigo-600" />
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm tracking-tight">
                      Resend API Configuration
                    </h4>
                  </div>

                  <div className="space-y-4">
                    {/* Resend API Key */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <label className="block text-sm text-[14px] font-semibold text-slate-700">Resend API Key</label>
                        <div className="flex items-center gap-3">
                          {canEditMarketing && isMaskedSecret(localSettings.smtp.resendApiKey) && (
                            <button
                              type="button"
                              onClick={() => {
                                markSecretCleared('smtp.resendApiKey');
                                if (localSettings.smtp.provider === 'resend') markSecretCleared('smtp.apiKey');
                                setLocalSettings((prev) => ({
                                  ...prev,
                                  smtp: {
                                    ...prev.smtp,
                                    resendApiKey: '',
                                    apiKey: prev.smtp.provider === 'resend' ? '' : prev.smtp.apiKey,
                                  },
                                }));
                              }}
                              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                            >
                              Clear saved key
                            </button>
                          )}
                          <a
                            href="https://resend.com/api-keys"
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
                          >
                            Get Free Key at Resend.com ↗
                          </a>
                        </div>
                      </div>
                      <div className="relative">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          disabled={!canEditMarketing}
                          value={localSettings.smtp.resendApiKey || (localSettings.smtp.apiKey?.startsWith('re_') ? localSettings.smtp.apiKey : '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            unmarkSecretCleared('smtp.resendApiKey');
                            unmarkSecretCleared('smtp.apiKey');
                            setLocalSettings((prev) => ({
                              ...prev,
                              smtp: {
                                ...prev.smtp,
                                resendApiKey: val,
                                apiKey: prev.smtp.provider === 'resend' ? val : prev.smtp.apiKey,
                              },
                            }));
                          }}
                          placeholder="re_xxxxxxxxxxxxxxxxxxxxxxxx"
                          className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-xs font-mono font-medium text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey(!showApiKey)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer rounded-lg"
                          title={showApiKey ? 'Hide key' : 'Show key'}
                          tabIndex={-1}
                        >
                          {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Resend info card */}
                    <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 space-y-1.5 text-[12px] text-indigo-950">
                      <p className="font-extrabold text-indigo-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
                        HTTPS Port 443 REST API (3,000 Free/Month)
                      </p>
                      <p className="text-indigo-800 leading-relaxed font-medium">
                        Generate an API Key on Resend.com and paste it here. Transactional emails will be sent directly through Resend without encountering port restrictions.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Right Column: Sender Identity & Routing (Common across all protocols) */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-0.5">
                  <span className="w-1.5 h-4 rounded-full bg-slate-700" />
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm tracking-tight">
                    Sender Identity & Routing
                  </h4>
                </div>

                <div className="space-y-4">
                  {/* Sender Name */}
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Sender Name</label>
                    <input
                      type="text"
                      disabled={!canEditMarketing}
                      value={localSettings.smtp.fromName || ''}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          smtp: { ...prev.smtp, fromName: e.target.value },
                        }))
                      }
                      placeholder="UniqDrop"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  {/* From Email */}
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">From Email</label>
                    <input
                      type="email"
                      disabled={!canEditMarketing}
                      value={localSettings.smtp.fromEmail || ''}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          smtp: { ...prev.smtp, fromEmail: e.target.value },
                        }))
                      }
                      placeholder="uniqdrop.shop@gmail.com"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  {/* Reply-To Email */}
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Reply-To Email</label>
                    <input
                      type="email"
                      disabled={!canEditMarketing}
                      value={localSettings.smtp.replyTo || ''}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          smtp: { ...prev.smtp, replyTo: e.target.value },
                        }))
                      }
                      placeholder="uniqdrop.shop@gmail.com"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  {/* Admin Notification Email */}
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Admin Notification Email</label>
                    <input
                      type="email"
                      disabled={!canEditMarketing}
                      value={localSettings.smtp.adminEmail || ''}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          smtp: { ...prev.smtp, adminEmail: e.target.value },
                        }))
                      }
                      placeholder="uniqdrop.shop@gmail.com"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Integrated Diagnostics & Test Connection Section (Unified Bottom Surface) */}
            <div className="bg-slate-50/70 border-t border-slate-100 p-4 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-100/70 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-[16px] tracking-tight">
                    Test Server Connection
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Send a real diagnostic email to verify deliverability and connection settings.
                  </p>
                </div>
              </div>

              {/* Test Send Input & Button */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-0.5">
                <input
                  type="email"
                  placeholder="Enter email to receive test message..."
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                />
                <button
                  type="button"
                  onClick={handleTestEmail}
                  disabled={testingEmail || !(canCreateMarketing || canEditMarketing)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-all shadow-none shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {testingEmail ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending Test...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Test Email</span>
                    </>
                  )}
                </button>
              </div>

              {/* Clear Success / Error Feedback Message Card */}
              {testEmailResult && (
                <div
                  className={`flex items-start gap-3 p-3.5 rounded-xl border text-xs transition-all ${testEmailResult.success
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50/80 border-rose-200 text-rose-900'
                    }`}
                >
                  {testEmailResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">
                        {testEmailResult.success ? 'Gateway Delivery Successful' : 'Gateway Delivery Failed'}
                      </span>
                      {testEmailResult.timestamp && (
                        <span
                          className={`text-[11px] ${testEmailResult.success ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                        >
                          {testEmailResult.timestamp}
                        </span>
                      )}
                    </div>
                    <p className={`leading-relaxed ${testEmailResult.success ? 'text-emerald-800' : 'text-rose-800'}`}>
                      {testEmailResult.message}
                    </p>
                    {!testEmailResult.success && (
                      <div className="text-[11px] text-rose-700/90 pt-1 font-medium space-y-1">
                        {testEmailResult.message.toLowerCase().includes('timeout') || testEmailResult.message.toLowerCase().includes('network issue') || testEmailResult.message.toLowerCase().includes('render') ? (
                          <p>
                            💡 <strong>Render Free Hosting Notice:</strong> Render Free blocks outbound SMTP ports 25, 465, & 587. Your credentials are authenticated! To send emails for free on Render without port blocks, switch Delivery Protocol above to <strong>Brevo API</strong> (uses HTTPS Port 443 with 300 free emails/day).
                          </p>
                        ) : testEmailResult.message.toLowerCase().includes('535') ? (
                          <p>
                            💡 <strong>Gmail Auth Tip:</strong> Ensure 2-Step Verification is turned ON in Google Account security, and generate a 16-character App Password (not your normal Gmail password).
                          </p>
                        ) : (
                          <p>
                            💡 <strong>Tip:</strong> If using Direct SMTP on Render Free, switch Delivery Protocol above to Brevo API (HTTPS Port 443) or upgrade Render to Starter ($7/mo).
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTestEmailResult(null)}
                    className={`p-1 rounded-md cursor-pointer transition-colors ${testEmailResult.success
                      ? 'text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100/50'
                      : 'text-rose-600 hover:text-rose-800 hover:bg-rose-100/50'
                      }`}
                    title="Dismiss message"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EMAIL TEMPLATES & GLOBAL BRANDING */}
      {activeTab === 'email-templates' && (
        <div className="space-y-6">
          {/* Card 1: Store Identity & Email Branding */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-none overflow-hidden">
            {/* Header */}
            <div className="p-4 sm:p-6 pb-4 sm:pb-5 border-b border-slate-100 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
                    Email Branding & Layout
                  </h3>
                </div>
              </div>
            </div>

            {/* Desktop 2-Column Responsive Layout - Clean & Minimal */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 p-4 sm:p-6">
              {/* Left Column: Brand Appearance */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-0.5">
                  <span className="w-1.5 h-4 rounded-full bg-purple-600" />
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm tracking-tight">
                    Brand Appearance
                  </h4>
                </div>

                <div className="space-y-4">
                  {/* Brand Logo Upload Feature */}
                  <div>
                    <div className="flex items-center justify-between h-4 mb-1.5">
                      <label className="text-sm text-[14px] font-semibold text-slate-700 leading-none">Brand Logo</label>
                      {localSettings.emailBranding?.logoUrl && (
                        <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 leading-none">
                          Active
                        </span>
                      )}
                    </div>

                    {/* Hidden Native File Input */}
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={handleLogoFileUpload}
                      disabled={isUploadingLogo || !canEditMarketing}
                    />

                    {isUploadingLogo ? (
                      /* Active Uploading State - Locked Height h-[114px] */
                      <div className="h-[114px] max-h-[114px] w-full border border-blue-300 bg-blue-50/50 rounded-xl px-4 flex flex-col items-center justify-center text-center space-y-2.5 animate-in fade-in duration-200 overflow-hidden shrink-0">
                        <div className="flex items-center gap-2">
                          <div className="relative flex items-center justify-center shrink-0">
                            <div className="w-6 h-6 rounded-full border-2 border-blue-200 border-t-blue-600 animate-spin" />
                            <Upload className="w-3 h-3 text-blue-600 absolute animate-pulse" />
                          </div>
                          <p className="text-xs font-bold text-blue-700 tracking-tight">
                            Uploading Brand Logo...
                          </p>
                        </div>
                        {/* Clean Animated Loading Progress Bar */}
                        <div className="w-44 h-1.5 bg-blue-100 rounded-full overflow-hidden relative">
                          <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full w-3/4 animate-pulse" />
                        </div>
                      </div>
                    ) : localSettings.emailBranding?.logoUrl ? (
                      /* Logo Uploaded: Locked Height h-[114px] showing ONLY the logo with Change and Remove */
                      <div className="h-[114px] max-h-[114px] w-full px-5 py-3 bg-slate-50/90 border border-slate-200/90 rounded-xl flex items-center justify-between gap-4 overflow-hidden shrink-0">
                        {/* Prominent Logo (Only Logo, No Text/URLs, Constrained to never expand box) */}
                        <div className="flex-1 flex items-center justify-start h-full min-w-0">
                          <img
                            src={localSettings.emailBranding.logoUrl}
                            alt="Brand Logo"
                            className="max-h-14 max-w-[220px] w-auto object-contain"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        </div>

                        {/* Action Controls */}
                        {canEditMarketing && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => logoInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-xs font-medium text-slate-700 cursor-pointer transition-colors"
                              title="Change brand logo"
                            >
                              <Upload className="w-3.5 h-3.5 text-slate-600" />
                              <span>Change</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleRemoveLogo}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-100 transition-colors cursor-pointer"
                              title="Remove logo"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* No Logo: Upload Dropzone with Locked Height h-[114px] */
                      <div
                        onClick={() => canEditMarketing && logoInputRef.current?.click()}
                        className={`h-[114px] max-h-[114px] w-full group border border-dashed border-slate-300 bg-slate-50/70 rounded-xl px-4 flex flex-col items-center justify-center text-center transition-all overflow-hidden shrink-0 ${canEditMarketing ? 'hover:border-blue-500 hover:bg-blue-50/30 cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
                      >
                        <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 group-hover:border-blue-300 flex items-center justify-center text-slate-500 group-hover:text-blue-600 shadow-2xs transition-colors mb-2 shrink-0">
                          <Upload className="w-4 h-4" />
                        </div>
                        <p className="text-xs font-bold text-slate-700 group-hover:text-blue-700 transition-colors">
                          Click to Upload Brand Logo
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          PNG, JPG, WEBP, SVG • Transparent background recommended
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Brand Logo Image URL */}
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                      Brand Logo Image URL
                    </label>
                    <input
                      type="url"
                      value={localSettings.emailBranding?.logoUrl || ''}
                      onChange={(e) => handleUpdateBranding({ logoUrl: e.target.value })}
                      placeholder="https://yourstore.com/logo.png"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Support & Footer Details */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-0.5">
                  <span className="w-1.5 h-4 rounded-full bg-purple-600" />
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm tracking-tight">
                    Support & Footer Information
                  </h4>
                </div>

                <div className="space-y-4">
                  {/* Support Email & Support Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Support Email</label>
                      <input
                        type="email"
                        value={localSettings.emailBranding?.supportEmail || ''}
                        onChange={(e) => handleUpdateBranding({ supportEmail: e.target.value })}
                        placeholder="support@uniqdrop.shop"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Support Phone</label>
                      <input
                        type="text"
                        value={localSettings.emailBranding?.supportPhone || ''}
                        onChange={(e) => handleUpdateBranding({ supportPhone: e.target.value })}
                        placeholder="+8801914575749"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                      />
                    </div>
                  </div>

                  {/* Email Footer Tagline */}
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Email Footer Tagline</label>
                    <input
                      type="text"
                      value={localSettings.emailBranding?.footerText || ''}
                      onChange={(e) => handleUpdateBranding({ footerText: e.target.value })}
                      placeholder="Premium Dropped Products. Delivered Countrywide."
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                    />
                  </div>

                  {/* Physical Address / Registration */}
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Physical Address / Registration</label>
                    <input
                      type="text"
                      value={localSettings.emailBranding?.footerAddress || ''}
                      onChange={(e) => handleUpdateBranding({ footerAddress: e.target.value })}
                      placeholder="House 14, Road 5, Dhanmondi, Dhaka"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Social Media Links (Unified Bottom Surface - Clean, Minimal & No nested gray boxes) */}
            <div className="bg-slate-50/70 border-t border-slate-100 p-4 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-100/70 text-purple-600 flex items-center justify-center font-bold shrink-0">
                  <Share2 className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-slate-900 text-[16px] tracking-tight">
                  Social Media Links (Footer)
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Facebook</label>
                  <input
                    type="url"
                    value={localSettings.emailBranding?.socialLinks?.facebook || ''}
                    onChange={(e) => handleUpdateSocialLink('facebook', e.target.value)}
                    placeholder="facebook.com/..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none shadow-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Instagram</label>
                  <input
                    type="url"
                    value={localSettings.emailBranding?.socialLinks?.instagram || ''}
                    onChange={(e) => handleUpdateSocialLink('instagram', e.target.value)}
                    placeholder="instagram.com/..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none shadow-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">WhatsApp</label>
                  <input
                    type="url"
                    value={localSettings.emailBranding?.socialLinks?.whatsapp || ''}
                    onChange={(e) => handleUpdateSocialLink('whatsapp', e.target.value)}
                    placeholder="wa.me/..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none shadow-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">YouTube</label>
                  <input
                    type="url"
                    value={localSettings.emailBranding?.socialLinks?.youtube || ''}
                    onChange={(e) => handleUpdateSocialLink('youtube', e.target.value)}
                    placeholder="youtube.com/..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none shadow-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">TikTok</label>
                  <input
                    type="url"
                    value={localSettings.emailBranding?.socialLinks?.tiktok || ''}
                    onChange={(e) => handleUpdateSocialLink('tiktok', e.target.value)}
                    placeholder="tiktok.com/..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none shadow-none transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Email Templates Editor */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-6 shadow-none space-y-4 sm:space-y-5">
            {/* Header & Category Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                  <LayoutTemplate className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
                    Email Templates
                  </h3>
                </div>
              </div>

            </div>

            {/* Template Selector: Horizontal Swipe on Mobile, Exactly 3 Rows Grid on Desktop */}
            <div
              ref={templatePillsRef}
              onMouseDown={handlePillsMouseDown}
              onMouseMove={handlePillsMouseMove}
              onMouseUp={handlePillsMouseUpOrLeave}
              onMouseLeave={handlePillsMouseUpOrLeave}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth select-none cursor-grab active:cursor-grabbing touch-pan-x py-1 lg:grid lg:grid-cols-5 lg:gap-2.5 lg:overflow-visible lg:cursor-default lg:py-0"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {filteredTemplates.map((def) => {
                const isSelected = def.key === selectedTemplateKey;
                const tpl = localSettings.emailTemplates?.[def.key];
                const isEnabled = tpl?.enabled !== false;
                // Clean and concise label for 3-row desktop grid
                const buttonLabel =
                  def.key === 'welcome'
                    ? 'New Registration'
                    : def.key === 'abandonedCart'
                      ? 'Abandoned Cart'
                      : def.key === 'adminNewOrder'
                        ? 'New Order Alert'
                        : def.key === 'adminLowStock'
                          ? 'Low Stock Alert'
                          : def.key === 'adminContactMessage'
                            ? 'Contact Message'
                            : def.key === 'verificationOtp'
                              ? 'Verification OTP'
                              : def.key === 'paymentReceived'
                                ? 'Payment Confirmed'
                                : def.key === 'paymentFailed'
                                  ? 'Payment Failed'
                                  : def.key === 'orderShipped'
                                    ? 'Order Shipped'
                                    : def.key === 'orderDelivered'
                                      ? 'Order Delivered'
                                      : def.key === 'reviewRequest'
                                        ? 'Review Request'
                                        : def.name
                                          .replace(/\s*\((Customer|Admin)\)/i, '')
                                          .replace(/\s*Alert/i, '')
                                          .replace(/\s*Reminder/i, '')
                                          .trim();

                return (
                  <button
                    key={def.key}
                    type="button"
                    onClick={() => {
                      if (hasDraggedPillsRef.current) return;
                      setSelectedTemplateKey(def.key);
                    }}
                    title={def.name}
                    className={`group inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-[14px] transition-all duration-150 select-none shadow-none shrink-0 lg:shrink lg:w-full lg:px-3 lg:py-2.5 min-w-0 ${isSelected
                      ? 'bg-blue-600 border-blue-600 text-white font-semibold cursor-pointer'
                      : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50/80 font-medium cursor-pointer'
                      }`}
                  >
                    {/* Status Dot */}
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${isSelected
                        ? isEnabled
                          ? 'bg-emerald-300'
                          : 'bg-blue-300'
                        : isEnabled
                          ? 'bg-emerald-500'
                          : 'bg-slate-300'
                        }`}
                    />

                    {/* Suitable Icon */}
                    {renderTemplateIcon(def.key, isSelected)}

                    {/* Template Name (14px font size) */}
                    <span className="whitespace-nowrap truncate min-w-0 font-medium text-[14px]">
                      {buttonLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Template Workspace: 2-Column Side-by-Side Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT COLUMN: Template Configuration Editor Card */}
              <div className="lg:col-span-6 xl:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-6 shadow-sm space-y-5">
                {/* 1. Template Card Header */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: `${activeAccentColor}18`,
                        color: activeAccentColor,
                      }}
                    >
                      {renderTemplateIcon(currentDef.key, false)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 text-sm sm:text-base leading-snug truncate">
                        {currentDef.name}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 leading-tight">
                        {currentDef.category === 'admin' ? '(Admin)' : '(Customer)'}
                      </p>
                    </div>
                  </div>

                  {/* Active Toggle Switch */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[13px] font-semibold text-slate-700 select-none">
                      {currentTemplate.enabled !== false ? 'Active' : 'Disabled'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={currentTemplate.enabled !== false}
                      onClick={handleToggleTemplate}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${currentTemplate.enabled !== false ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      title="Toggle automated email dispatch for this template"
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${currentTemplate.enabled !== false ? 'translate-x-5' : 'translate-x-0'
                          }`}
                      />
                    </button>
                  </div>
                </div>

                {/* 2. Header & Accent Color Swatches + Hex Picker */}
                <div className="space-y-2">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                    Header &amp; Accent Color
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_COLOR_PRESETS.map((color) => {
                      const isSelected = activeAccentColor.toLowerCase() === color.toLowerCase();
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => handleUpdateTemplate({ accentColor: color })}
                          className={`w-7 h-7 rounded-lg cursor-pointer relative flex items-center justify-center transition-all ${isSelected
                            ? 'border-2 border-white ring-2 ring-slate-900 scale-105'
                            : 'border border-black/15 hover:scale-105 hover:border-black/30'
                            }`}
                          style={{ backgroundColor: color }}
                          title={color}
                        >
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-white stroke-[3] drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />
                          )}
                        </button>
                      );
                    })}

                    {/* Custom Color Swatch with native color picker & hex input */}
                    <div className="flex items-center gap-2 ml-1">
                      <div
                        className={`relative w-7 h-7 rounded-lg overflow-hidden cursor-pointer shrink-0 transition-all ${!ACCENT_COLOR_PRESETS.some((c) => c.toLowerCase() === activeAccentColor.toLowerCase())
                          ? 'border-2 border-white ring-2 ring-slate-900 shadow-sm scale-105'
                          : 'border border-slate-300 shadow-inner'
                          }`}
                        style={{ backgroundColor: activeAccentColor }}
                        title="Click to choose custom color"
                      >
                        <input
                          type="color"
                          value={activeAccentColor}
                          onChange={(e) => handleUpdateTemplate({ accentColor: e.target.value })}
                          className="absolute -top-2 -left-2 w-12 h-12 opacity-0 cursor-pointer"
                        />
                      </div>
                      <input
                        type="text"
                        value={currentTemplate.accentColor || currentDef.defaultAccentColor || '#f15a24'}
                        onChange={(e) => handleUpdateTemplate({ accentColor: e.target.value })}
                        placeholder="#f15a24"
                        maxLength={7}
                        className="w-24 bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-sm text-[14px] font-mono font-medium text-slate-800 focus:border-blue-500 focus:outline-none shadow-none uppercase"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Email Subject + Essential Tag Chips */}
                <div className="space-y-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                    Email Subject
                  </label>
                  <input
                    ref={subjectInputRef}
                    type="text"
                    value={currentTemplate.subject}
                    onChange={(e) => handleUpdateTemplate({ subject: e.target.value })}
                    placeholder="Order Received — #{order_number} | {site_name}"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                  />

                  {/* Core Important Subject Tags Only */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-slate-400 font-medium select-none">Insert tag:</span>
                    {getSubjectTags(currentDef).map((v) => {
                      const isCopied = copiedVarKey === v.key;
                      return (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => handleInsertTagToSubject(v.key)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-normal transition-all shadow-none border cursor-pointer ${isCopied
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 scale-95'
                            : 'bg-slate-50 hover:bg-blue-50 border-slate-200 hover:border-blue-200 text-slate-700 hover:text-blue-700'
                            }`}
                          title={`Insert ${v.key} (Sample: ${v.sample})`}
                        >
                          {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Plus className="w-3 h-3 text-slate-400" />}
                          <span>{v.key}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Card Heading / Title */}
                <div className="space-y-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                    Card Heading / Title
                  </label>
                  <input
                    type="text"
                    value={currentTemplate.heading || ''}
                    onChange={(e) => handleUpdateTemplate({ heading: e.target.value })}
                    placeholder={currentDef.defaultHeading || 'Thank you for your order!'}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                  />
                </div>

                {/* 5. Greeting */}
                <div className="space-y-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                    Greeting
                  </label>
                  <input
                    type="text"
                    value={currentTemplate.greeting || ''}
                    onChange={(e) => handleUpdateTemplate({ greeting: e.target.value })}
                    placeholder={currentDef.defaultGreeting || 'Hi {customer_name},'}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                  />
                </div>

                {/* 6. Message Body */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                      Message Body
                    </label>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {(currentTemplate.body || '').length} characters
                    </span>
                  </div>
                  <textarea
                    ref={bodyTextareaRef}
                    rows={4}
                    value={currentTemplate.body}
                    onChange={(e) => handleUpdateTemplate({ body: e.target.value })}
                    placeholder="Write your email message..."
                    className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none transition-colors shadow-none leading-relaxed resize-y"
                  />

                  {/* Body Variable Tag Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-slate-400 font-medium select-none">Insert tag:</span>
                    {currentDef.variables.map((v) => {
                      const isCopied = copiedVarKey === v.key;
                      return (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => handleInsertVariable(v.key)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-normal transition-all shadow-none border cursor-pointer ${isCopied
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 scale-95'
                            : 'bg-slate-50 hover:bg-blue-50 border-slate-200 hover:border-blue-200 text-slate-700 hover:text-blue-700'
                            }`}
                          title={`Insert ${v.key} (Sample: ${v.sample})`}
                        >
                          {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Plus className="w-3 h-3 text-slate-400" />}
                          <span>{v.key}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 7. Button Text & URL (2-Column Subgrid) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                      Button Text (Optional)
                    </label>
                    <input
                      type="text"
                      value={currentTemplate.buttonText || ''}
                      onChange={(e) => handleUpdateTemplate({ buttonText: e.target.value })}
                      placeholder={currentDef.defaultButtonText || 'Track Your Order'}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                      Button Link / URL
                    </label>
                    <input
                      ref={buttonUrlInputRef}
                      type="text"
                      value={currentTemplate.buttonUrl || ''}
                      onChange={(e) => handleUpdateTemplate({ buttonUrl: e.target.value })}
                      placeholder={currentDef.defaultButtonUrl || '{order_tracking_url}'}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-medium text-slate-800 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                    />

                    {/* URL Tags for Button Link */}
                    {currentDef.variables.some((v) => v.key.toLowerCase().includes('url') || v.key.toLowerCase().includes('link')) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] text-slate-400 font-medium select-none">Insert URL tag:</span>
                        {currentDef.variables
                          .filter((v) => v.key.toLowerCase().includes('url') || v.key.toLowerCase().includes('link'))
                          .map((v) => {
                            const isCopied = copiedVarKey === v.key;
                            return (
                              <button
                                key={v.key}
                                type="button"
                                onClick={() => handleInsertTagToButtonUrl(v.key)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-normal transition-all shadow-none border cursor-pointer ${isCopied
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700 scale-95'
                                  : 'bg-slate-50 hover:bg-blue-50 border-slate-200 hover:border-blue-200 text-slate-700 hover:text-blue-700'
                                  }`}
                                title={`Insert ${v.key} (Sample: ${v.sample})`}
                              >
                                {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Plus className="w-3 h-3 text-slate-400" />}
                                <span>{v.key}</span>
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </div>

                {/* 8. Footer Disclaimer / Support Note */}
                <div className="space-y-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                    Footer Disclaimer / Support Note
                  </label>
                  <input
                    type="text"
                    value={currentTemplate.footerNote || ''}
                    onChange={(e) => handleUpdateTemplate({ footerNote: e.target.value })}
                    placeholder={currentDef.defaultFooterNote || 'Need help? Contact our support team at support@uniqdrop.shop'}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                  />
                </div>

                {/* 9. Bottom Actions: Reset Default & Test Send */}
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {canEditMarketing ? (
                    <button
                      type="button"
                      onClick={handleResetTemplate}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors shadow-none cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default</span>
                    </button>
                  ) : <span />}

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <input
                      type="email"
                      value={templateTestRecipient}
                      onChange={(e) => setTemplateTestRecipient(e.target.value)}
                      placeholder={localSettings.smtp.adminEmail || localSettings.smtp.fromEmail || 'Enter test email...'}
                      className="flex-1 min-w-0 sm:flex-none sm:w-60 bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none shadow-none"
                    />
                    <button
                      type="button"
                      onClick={handleSendTestTemplate}
                      disabled={testingTemplateKey === currentDef.key || !(canCreateMarketing || canEditMarketing)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium shadow-none transition-colors whitespace-nowrap cursor-pointer shrink-0"
                    >
                      {testingTemplateKey === currentDef.key ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Send Test</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Live Interactive Preview Card */}
              <div className="lg:col-span-6 xl:col-span-6 bg-white rounded-2xl border border-slate-200/90 shadow-sm lg:sticky lg:top-4 overflow-hidden flex flex-col">
                {/* Preview Top Header & Subject Line with padding */}
                <div className="p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
                  {/* Preview Top Header: LIVE PREVIEW + Device Toggle */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        LIVE PREVIEW
                      </span>
                    </div>

                    {/* Device Switcher (Desktop / Mobile) */}
                    <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setPreviewDevice('desktop')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${previewDevice === 'desktop'
                          ? 'bg-white text-slate-900 font-semibold'
                          : 'text-slate-500 hover:text-slate-900'
                          }`}
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Desktop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewDevice('mobile')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${previewDevice === 'mobile'
                          ? 'bg-white text-slate-900 font-semibold'
                          : 'text-slate-500 hover:text-slate-900'
                          }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Mobile</span>
                      </button>
                    </div>
                  </div>

                  {/* Rendered Subject Preview Line */}
                  <div className="w-full bg-slate-100/90 border border-slate-200/80 px-3.5 py-2 rounded-xl text-xs text-slate-700 font-medium truncate flex items-center gap-2">
                    <span className="text-slate-400 font-medium shrink-0">Subject:</span>
                    <span className="font-semibold text-slate-900 truncate">
                      {renderedSubject || currentDef.defaultSubject}
                    </span>
                  </div>
                </div>

                {/* Email Mockup Container: Full width of Live Preview section box with top border */}
                <div
                  className={`w-full bg-white border-t border-slate-200/80 flex justify-center items-start overflow-y-auto max-h-[750px] ${
                    previewDevice === 'mobile' ? 'p-2 sm:p-3' : 'p-2 sm:p-5'
                  }`}
                >
                  <div
                    className={`w-full transition-all duration-300 bg-white rounded-2xl shadow-sm overflow-hidden flex flex-col ${previewDevice === 'mobile' ? 'max-w-[370px]' : 'max-w-[620px]'
                      }`}
                  >
                    {/* Colored Header Banner - Left Aligned with Subtle Adjusted Size (No outer border) */}
                    <div
                      className={`flex items-center justify-start transition-colors relative rounded-t-2xl ${
                        previewDevice === 'mobile' ? 'py-3 px-3.5' : 'py-3 sm:py-3.5 px-4 sm:px-5'
                      }`}
                      style={{ backgroundColor: activeAccentColor }}
                    >
                      {localSettings.emailBranding?.logoUrl ? (
                        <img
                          src={localSettings.emailBranding.logoUrl}
                          alt={localSettings.emailBranding?.storeName || 'UniqDrop'}
                          className="h-11 sm:h-12 max-h-14 max-w-[250px] w-auto object-contain"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <h3 className="text-xl sm:text-[22px] font-bold text-white tracking-tight">
                          {localSettings.emailBranding?.storeName || 'UniqDrop'}
                        </h3>
                      )}
                    </div>

                    {/* Body & Footer Wrapper (Border starts below the logo section) */}
                    <div className="border-x border-b border-slate-200/90 rounded-b-2xl overflow-hidden bg-white">
                    {/* Email Body Content */}
                    <div className={previewDevice === 'mobile' ? 'p-3.5 space-y-3' : 'p-3.5 sm:p-5 space-y-3.5'}>
                      {/* Card Heading */}
                      <h4 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                        {renderedHeading || currentDef.defaultHeading || 'Thank you for your order!'}
                      </h4>

                      {/* Greeting */}
                      <p className="text-sm font-semibold text-slate-800">
                        {renderedGreeting || currentDef.defaultGreeting || 'Hi Rafiqul Islam,'}
                      </p>

                      {/* Message Body */}
                      <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                        {renderedBody || currentDef.defaultBody}
                      </p>

                      {/* Dynamic Contextual Details Box: Powered by authentic UniqDrop project data */}

                      {/* 1. Order Placed, Order Confirmed & Admin New Order templates render Order Summary & Ordered Items Table */}
                      {['orderPlaced', 'orderConfirmation', 'adminNewOrder'].includes(currentDef.key) && (
                        <div className="space-y-3.5">
                          {/* Order Header Summary Box */}
                          <div
                            className={`bg-[#f8fafc] rounded-xl sm:rounded-2xl border border-slate-200/80 ${
                              previewDevice === 'mobile' ? 'p-3' : 'p-3 sm:p-4'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="min-w-0">
                                <span className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5 sm:mb-1 whitespace-nowrap">
                                  ORDER NUMBER
                                </span>
                                <span
                                  className={`font-bold tracking-tight block whitespace-nowrap ${
                                    previewDevice === 'mobile' ? 'text-[17px]' : 'text-[17px] sm:text-[21px]'
                                  }`}
                                  style={{ color: activeAccentColor }}
                                >
                                  UD-10842
                                </span>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5 sm:mb-1 whitespace-nowrap">
                                  TOTAL AMOUNT
                                </span>
                                <span
                                  className={`font-bold tracking-tight block whitespace-nowrap ${
                                    previewDevice === 'mobile' ? 'text-[17px]' : 'text-[17px] sm:text-[21px]'
                                  }`}
                                  style={{ color: activeAccentColor }}
                                >
                                  ৳1,650
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* UniqDrop Real Items Table */}
                          <div className="space-y-1">
                            {/* Table Header */}
                            <div
                              className={`bg-[#f8fafc] rounded-xl py-2 flex items-center justify-between text-xs font-bold text-slate-600 ${
                                previewDevice === 'mobile' ? 'px-2.5' : 'px-2.5 sm:px-3.5'
                              }`}
                            >
                              <span>Item</span>
                              <div
                                className={`flex items-center shrink-0 ${
                                  previewDevice === 'mobile' ? 'gap-3' : 'gap-3 sm:gap-10'
                                }`}
                              >
                                <span className="w-8 text-center">Qty</span>
                                <span className="w-14 text-right">Total</span>
                              </div>
                            </div>

                            {/* Item 1: 3D Crystal Night Light */}
                            <div className="flex items-start justify-between px-1.5 sm:px-2 py-2.5 border-b border-slate-100">
                              <div className="pr-2 min-w-0">
                                <p className="font-semibold text-slate-900 text-xs sm:text-[13px] leading-snug break-words">
                                  3D Crystal Night Light with Wooden Base
                                </p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Edition: Moon • Warm Glow LED</p>
                              </div>
                              <div
                                className={`flex items-center text-xs shrink-0 ${
                                  previewDevice === 'mobile' ? 'gap-3' : 'gap-3 sm:gap-10'
                                }`}
                              >
                                <span className="w-8 text-center text-slate-700 font-medium">1</span>
                                <span className="w-14 text-right font-semibold text-slate-900 whitespace-nowrap">৳1,350</span>
                              </div>
                            </div>

                            {/* Item 2: Mini Bag Sealer */}
                            <div className="flex items-start justify-between px-1.5 sm:px-2 py-2.5 border-b border-slate-100">
                              <div className="pr-2 min-w-0">
                                <p className="font-semibold text-slate-900 text-xs sm:text-[13px] leading-snug break-words">
                                  Cute Flower 2-in-1 Mini Bag Sealer &amp; Cutter
                                </p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Color: Rose Pink</p>
                              </div>
                              <div
                                className={`flex items-center text-xs shrink-0 ${
                                  previewDevice === 'mobile' ? 'gap-3' : 'gap-3 sm:gap-10'
                                }`}
                              >
                                <span className="w-8 text-center text-slate-700 font-medium">1</span>
                                <span className="w-14 text-right font-semibold text-slate-900 whitespace-nowrap">৳290</span>
                              </div>
                            </div>

                            {/* Pricing Breakdown */}
                            <div className="pt-2.5 pb-2 space-y-1.5 text-xs text-right pr-1.5 sm:pr-2">
                              <div className={`flex justify-end text-slate-500 ${previewDevice === 'mobile' ? 'gap-5' : 'gap-5 sm:gap-10'}`}>
                                <span>Subtotal:</span>
                                <span className="font-medium text-slate-800 whitespace-nowrap">৳1,640</span>
                              </div>
                              <div className={`flex justify-end text-slate-500 ${previewDevice === 'mobile' ? 'gap-5' : 'gap-5 sm:gap-10'}`}>
                                <span>Delivery Fee (Inside Dhaka):</span>
                                <span className="font-medium text-slate-800 whitespace-nowrap">৳60</span>
                              </div>
                              <div className={`flex justify-end text-emerald-600 ${previewDevice === 'mobile' ? 'gap-5' : 'gap-5 sm:gap-10'}`}>
                                <span>Special Discount:</span>
                                <span className="font-medium text-emerald-600 whitespace-nowrap">-৳50</span>
                              </div>
                            </div>

                            {/* Grand Total */}
                            <div
                              className="pt-3 border-t-2 flex items-center justify-between px-1.5 sm:px-2"
                              style={{ borderColor: activeAccentColor }}
                            >
                              <span className="font-bold text-slate-900 text-sm">Grand Total:</span>
                              <span
                                className="font-bold text-base sm:text-lg tracking-tight whitespace-nowrap"
                                style={{ color: activeAccentColor }}
                              >
                                ৳1,650
                              </span>
                            </div>
                          </div>

                          {/* Customer & Shipping Summary Box */}
                          <div
                            className={`bg-[#f8fafc] rounded-xl sm:rounded-2xl border border-slate-200/80 space-y-2 text-xs ${
                              previewDevice === 'mobile' ? 'p-3' : 'p-3 sm:p-4'
                            }`}
                          >
                            <div className="flex items-baseline gap-2">
                              <span className={`text-slate-500 font-medium shrink-0 ${previewDevice === 'mobile' ? 'w-20' : 'w-20 sm:w-24'}`}>Customer:</span>
                              <span className="font-semibold text-slate-900 min-w-0 break-words">Tanvir Hossain (01914-575749)</span>
                            </div>
                            <div className="flex items-baseline gap-2">
                              <span className={`text-slate-500 font-medium shrink-0 ${previewDevice === 'mobile' ? 'w-20' : 'w-20 sm:w-24'}`}>Shipping To:</span>
                              <span className="text-slate-700 min-w-0 break-words">Flat 4B, House 18, Road 11, Banani, Dhaka - 1213</span>
                            </div>
                            <div className="flex items-baseline gap-2">
                              <span className={`text-slate-500 font-medium shrink-0 ${previewDevice === 'mobile' ? 'w-20' : 'w-20 sm:w-24'}`}>Payment:</span>
                              <span className="font-semibold text-slate-900 min-w-0 break-words">Cash on Delivery (COD)</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 2. Verification OTP */}
                      {currentDef.key === 'verificationOtp' && (
                        <div
                          className={`bg-slate-50 rounded-xl border border-slate-200/80 text-center space-y-2 ${
                            previewDevice === 'mobile' ? 'p-3.5' : 'p-3.5 sm:p-4'
                          }`}
                        >
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Security Verification Code
                          </span>
                          <div
                            className="text-2xl font-bold tracking-widest py-2 px-4 rounded-xl inline-block bg-white border border-slate-200 shadow-sm"
                            style={{ color: activeAccentColor }}
                          >
                            639 104
                          </div>
                          <p className="text-[11px] text-slate-500">
                            This code is valid for 10 minutes. Never share this code with anyone.
                          </p>
                        </div>
                      )}

                      {/* 3. Contact Message Contextual Preview - Single Modern Unified Card (Zero Nested Boxes) */}
                      {currentDef.key === 'adminContactMessage' && (
                        <div className="rounded-2xl border border-slate-200/90 overflow-hidden bg-white shadow-2xs">
                          {/* Top: Sender Header */}
                          <div
                            className={`border-b border-slate-100 bg-white space-y-3 ${
                              previewDevice === 'mobile' ? 'p-3.5' : 'p-3.5 sm:p-4'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs"
                                  style={{
                                    backgroundColor: `${activeAccentColor}18`,
                                    color: activeAccentColor,
                                    border: `1px solid ${activeAccentColor}35`,
                                  }}
                                >
                                  {String(mockVariables['customerName'] || 'Rahim Ahmed').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <h5 className="font-bold text-slate-900 text-sm sm:text-base leading-snug truncate">
                                    {mockVariables['customerName'] || 'Rahim Ahmed'}
                                  </h5>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                                    <span className="font-semibold text-blue-600 break-all">
                                      {mockVariables['customerEmail'] || 'rahim.ahmed@gmail.com'}
                                    </span>
                                    {mockVariables['customerPhone'] && (
                                      <>
                                        <span className="text-slate-300">•</span>
                                        <span className="text-slate-600">{mockVariables['customerPhone']}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <span className="text-[10px] sm:text-[11px] text-slate-400 font-medium shrink-0 pt-0.5 text-right">
                                {mockVariables['time'] || 'Nov 17, 2026, 12:30 AM'}
                              </span>
                            </div>

                            {/* Subject Row */}
                            <div className="pt-2.5 border-t border-slate-100/90 flex flex-col sm:flex-row sm:items-center gap-1 text-xs">
                              <span className="font-semibold text-slate-500 shrink-0">Subject:</span>
                              <span className="font-semibold text-slate-900 truncate">
                                {mockVariables['subject'] || 'Product Availability & Bulk Discount Inquiry'}
                              </span>
                            </div>
                          </div>

                          {/* Bottom: Direct Message with Accent Left-Border (No Inner Box) */}
                          <div className={`bg-[#f8fafc] ${previewDevice === 'mobile' ? 'p-3.5' : 'p-3.5 sm:p-4'}`}>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                              Customer Message
                            </span>
                            <div
                              className="pl-3 border-l-2 py-0.5 text-slate-800 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line"
                              style={{ borderColor: activeAccentColor }}
                            >
                              {mockVariables['message'] ||
                                'Hello UniqDrop team, I would like to know if the 3D Crystal Night Light is available for bulk purchase (around 20 units) for an upcoming corporate event. Do you offer corporate pricing? Looking forward to your response.'}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* CTA Button */}
                      {renderedButtonText && (
                        <div className="text-center pt-2">
                          <span
                            title={renderedButtonUrl || undefined}
                            className="inline-block px-6 py-2.5 rounded-xl text-white font-bold text-xs shadow-sm cursor-default"
                            style={{ backgroundColor: activeAccentColor }}
                          >
                            {renderedButtonText}
                          </span>
                        </div>
                      )}

                      {/* Footer Disclaimer Note */}
                      {renderedFooterNote && (
                        <p className="text-[11px] text-slate-500 text-center italic pt-2 border-t border-dashed border-slate-200">
                          {renderedFooterNote}
                        </p>
                      )}
                    </div>

                    {/* Global Branding Email Footer (Render ONLY what the user has configured, no hardcoded dummy fallbacks) */}
                    {Boolean(
                      (localSettings.emailBranding?.footerText || '').trim() ||
                      (localSettings.emailBranding?.footerAddress || '').trim() ||
                      (localSettings.emailBranding?.supportEmail || '').trim() ||
                      (localSettings.emailBranding?.supportPhone || '').trim() ||
                      Object.values(localSettings.emailBranding?.socialLinks || {}).some((url) => Boolean(url && url.trim()))
                    ) && (
                        <div className={`bg-slate-50 border-t border-slate-100 text-center space-y-1.5 text-[10px] text-slate-500 ${previewDevice === 'mobile' ? 'p-3.5' : 'p-3.5 sm:p-4'}`}>
                          {/* Footer Tagline (Above Social Icons) */}
                          {Boolean((localSettings.emailBranding?.footerText || '').trim()) && (
                            <p className="font-bold text-slate-800 text-xs sm:text-[13px] pb-0.5">
                              {localSettings.emailBranding!.footerText!.trim()}
                            </p>
                          )}

                          {/* Active Social Media Badges / Icons */}
                          {Object.entries(localSettings.emailBranding?.socialLinks || {}).some(
                            ([_, url]) => Boolean(url && url.trim())
                          ) && (
                              <div className="flex flex-wrap items-center justify-center gap-2 pb-1.5">
                                {Object.entries(localSettings.emailBranding?.socialLinks || {}).map(
                                  ([net, url]) => {
                                    const safeHref = url && isValidHttpUrl(url) ? url.trim() : '';
                                    return safeHref ? (
                                      <a
                                        key={net}
                                        href={safeHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={net.charAt(0).toUpperCase() + net.slice(1)}
                                        className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:scale-105 transition-all p-1"
                                      >
                                        <img
                                          src={`/images/social/${net.toLowerCase()}.png`}
                                          alt={net}
                                          className="w-full h-full object-contain"
                                        />
                                      </a>
                                    ) : null;
                                  }
                                )}
                              </div>
                            )}

                          {/* Physical Address */}
                          {Boolean((localSettings.emailBranding?.footerAddress || '').trim()) && (
                            <p className="text-slate-400 text-[9px] leading-tight">
                              {localSettings.emailBranding!.footerAddress!.trim()}
                            </p>
                          )}

                          {/* Support Email & Phone */}
                          {Boolean(
                            (localSettings.emailBranding?.supportEmail || '').trim() ||
                            (localSettings.emailBranding?.supportPhone || '').trim()
                          ) && (
                              <p className="text-slate-400 text-[9px]">
                                {(localSettings.emailBranding?.supportEmail || '').trim() && (
                                  <span>Support: {localSettings.emailBranding!.supportEmail!.trim()}</span>
                                )}
                                {(localSettings.emailBranding?.supportPhone || '').trim() && (
                                  <span>
                                    {(localSettings.emailBranding?.supportEmail || '').trim() ? ' • ' : ''}
                                    {localSettings.emailBranding!.supportPhone!.trim()}
                                  </span>
                                )}
                              </p>
                            )}

                          {/* Store Name & Copyright */}
                          {Boolean((localSettings.emailBranding?.storeName || '').trim()) && (
                            <p className="text-slate-400 text-[9px]">
                              Copyright © {new Date().getFullYear()} {localSettings.emailBranding!.storeName!.trim()}. All rights reserved.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EMAIL LOGS (TASK 3) */}
      {activeTab === 'email-logs' && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                <History className="w-5 h-5 shrink-0" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
                  Email Delivery Logs & Audit Trail
                </h3>
                <p className="text-xs text-slate-500">
                  Real-time audit log and delivery history of all sent emails
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleRefreshLogs}
                disabled={refreshingLogs}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-50 shadow-none"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingLogs ? 'animate-spin text-blue-600' : ''}`} />
                <span>Refresh</span>
              </button>

              {canDeleteMarketing && totalLogsCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllEmailLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200/80 text-xs font-medium rounded-xl transition-colors cursor-pointer shadow-none"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Logs</span>
                </button>
              )}
            </div>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-slate-500 uppercase tracking-wider block">Total Dispatched</span>
              <span className="text-2xl font-bold text-slate-900 mt-1 block">{totalLogsCount}</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-emerald-600 uppercase tracking-wider block">Delivered (Sent)</span>
              <span className="text-2xl font-bold text-emerald-600 mt-1 block">{sentLogsCount}</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-rose-600 uppercase tracking-wider block">Failed Delivery</span>
              <span className="text-2xl font-bold text-rose-600 mt-1 block">{failedLogsCount}</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-amber-600 uppercase tracking-wider block">Pending / Retrying</span>
              <span className="text-2xl font-bold text-amber-600 mt-1 block">{pendingLogsCount}</span>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by recipient email, subject, or template..."
                value={logsSearch}
                onChange={(e) => {
                  setLogsSearch(e.target.value);
                  setLogsPage(1);
                }}
                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3.5 py-2 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
              />
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 self-start md:self-auto bg-slate-50/80 border border-slate-200/70 p-1 rounded-xl">
              {[
                { id: 'all' as const, label: 'All', count: totalLogsCount },
                { id: 'sent' as const, label: 'Sent', count: sentLogsCount },
                { id: 'failed' as const, label: 'Failed', count: failedLogsCount },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLogsStatusFilter(tab.id);
                    setLogsPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${logsStatusFilter === tab.id
                    ? 'bg-white text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                    }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] ${logsStatusFilter === tab.id
                      ? tab.id === 'failed' && tab.count > 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-100 text-slate-700'
                      : 'bg-slate-200/60 text-slate-600'
                      }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Table Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-none overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase text-[12px] tracking-wider">
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Recipient (To)</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Template</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Delivery & Error Details</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <Inbox className="w-8 h-8 text-slate-300 stroke-1" />
                          <p className="font-semibold text-slate-500">No email logs found</p>
                          <p className="text-[11px] text-slate-400">
                            {logsSearch.trim() || logsStatusFilter !== 'all'
                              ? 'Try adjusting your search query or status filter.'
                              : 'Transactional emails sent to customers or administrators will appear here.'}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedLogs.map((log) => {
                      const isFailed = log.status === 'failed';
                      const isSent = log.status === 'sent';
                      const isPending = log.status === 'pending' || log.status === 'retrying';

                      const dateFormatted = new Date(log.createdAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });

                      return (
                        <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                          {/* Date */}
                          <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 font-medium">
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{dateFormatted}</span>
                            </div>
                          </td>

                          {/* Recipient */}
                          <td className="py-3.5 px-4 font-bold text-slate-800 whitespace-nowrap">
                            <span className="font-mono text-[12px] text-slate-700">{log.to}</span>
                          </td>

                          {/* Subject */}
                          <td className="py-3.5 px-4 text-slate-700 font-semibold max-w-xs truncate" title={log.subject}>
                            {log.subject}
                          </td>

                          {/* Template */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              {log.template || 'Transactional'}
                            </span>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {isSent && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Sent</span>
                              </span>
                            )}
                            {isFailed && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                <span>Failed</span>
                              </span>
                            )}
                            {isPending && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
                                <Loader2 className="w-3 h-3 text-amber-600 animate-spin" />
                                <span>Retrying ({log.attempts || 1}/3)</span>
                              </span>
                            )}
                          </td>

                          {/* Error / Attempt Details */}
                          <td className="py-3.5 px-4 text-xs max-w-xs">
                            {isFailed ? (
                              <div className="space-y-0.5">
                                <p className="text-rose-700 font-medium truncate" title={log.error}>
                                  {log.error || 'SMTP delivery rejected'}
                                </p>
                                <span className="text-[10px] text-slate-400 block font-mono">
                                  {log.attempts || 3} of {log.maxAttempts || 3} attempts
                                </span>
                              </div>
                            ) : isSent ? (
                              <div className="text-slate-500 text-[11px]">
                                <span className="text-emerald-700 font-medium">Delivered successfully</span>
                                {log.attempts && log.attempts > 1 && (
                                  <span className="text-[10px] text-slate-400 block">
                                    on attempt {log.attempts}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-amber-700 text-[11px] font-medium">
                                Attempting auto-delivery...
                              </span>
                            )}
                          </td>

                          {/* Actions: Resend on Failed & Delete */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {isFailed && (canCreateMarketing || canEditMarketing) && (
                                <button
                                  type="button"
                                  onClick={() => handleResend(log.id)}
                                  disabled={resendingLogId === log.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                                  title="Retry sending this email immediately"
                                >
                                  {resendingLogId === log.id ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>Sending...</span>
                                    </>
                                  ) : (
                                    <>
                                      <RotateCw className="w-3.5 h-3.5" />
                                      <span>Resend</span>
                                    </>
                                  )}
                                </button>
                              )}

                              {canDeleteMarketing && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleLog(log.id)}
                                  disabled={deletingLogId === log.id}
                                  className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                  title="Delete this email log"
                                >
                                  {deletingLogId === log.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalLogsPages > 1 && (
              <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
                <div>
                  Showing{' '}
                  <span className="font-bold text-slate-900">
                    {(currentLogsPage - 1) * logsPerPage + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-bold text-slate-900">
                    {Math.min(currentLogsPage * logsPerPage, filteredEmailLogs.length)}
                  </span>{' '}
                  of{' '}
                  <span className="font-bold text-slate-900">
                    {filteredEmailLogs.length}
                  </span>{' '}
                  logs
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLogsPage((prev) => Math.max(prev - 1, 1))}
                    disabled={currentLogsPage === 1}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    title="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {Array.from({ length: totalLogsPages }, (_, idx) => idx + 1).map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => setLogsPage(pg)}
                      className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${currentLogsPage === pg
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                      {pg}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setLogsPage((prev) => Math.min(prev + 1, totalLogsPages))}
                    disabled={currentLogsPage === totalLogsPages}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    title="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BANGLADESHI SMS GATEWAY */}
      {activeTab === 'sms' && (() => {
        const smsStatus = (() => {
          const hasKey = Boolean(localSettings.sms?.apiKey && localSettings.sms.apiKey.trim().length > 0);
          const hasSender = Boolean(localSettings.sms?.senderId && localSettings.sms.senderId.trim().length > 0);
          const isConfigured = hasKey && hasSender;
          const isEnabled = Boolean(localSettings.sms?.enabled);

          if (!isConfigured) {
            return {
              status: 'not_configured' as const,
              label: 'Not Configured',
              sublabel: 'API Key or Sender ID missing',
              badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
              dotClass: 'bg-amber-500',
            };
          }
          if (!isEnabled) {
            return {
              status: 'dry_run' as const,
              label: 'Dry-Run (Simulation Active)',
              sublabel: 'Live calls disabled. Dispatches recorded as Simulated.',
              badgeClass: 'bg-sky-50 text-sky-700 border-sky-200/80',
              dotClass: 'bg-sky-500 animate-pulse',
            };
          }
          return {
            status: 'live' as const,
            label: 'Live Gateway Active',
            sublabel: 'Real SMS dispatches enabled',
            badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
            dotClass: 'bg-emerald-500',
          };
        })();

        const endpointSafety = (() => {
          const url = (localSettings.sms?.apiUrl || '').trim();
          if (!url) return { isSafe: false, isSsrfRisk: false, label: 'Endpoint URL required', className: 'text-slate-400' };
          let parsed: URL | null = null;
          try {
            parsed = new URL(url);
          } catch {
            return {
              isSafe: false,
              isSsrfRisk: false,
              label: 'Invalid URL format (must begin with https:// or http://)',
              className: 'text-rose-600 bg-rose-50 border-rose-200/80',
            };
          }
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            return {
              isSafe: false,
              isSsrfRisk: false,
              label: 'Invalid URL protocol (must begin with https:// or http://)',
              className: 'text-rose-600 bg-rose-50 border-rose-200/80',
            };
          }
          if (isPrivateOrLocalSmsUrl(url)) {
            return {
              isSafe: false,
              isSsrfRisk: true,
              label: 'SSRF Alert: Private / local / metadata IPs are blocked to protect your server.',
              className: 'text-rose-600 bg-rose-50 border-rose-200/80',
            };
          }
          if (parsed.protocol === 'https:') {
            return {
              isSafe: true,
              isSsrfRisk: false,
              label: 'Secure HTTPS Endpoint (Verified)',
              className: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
            };
          }
          return {
            isSafe: false,
            isSsrfRisk: false,
            label: 'Warning: Insecure HTTP endpoint. API credentials may be exposed in transit. Use HTTPS.',
            className: 'text-amber-700 bg-amber-50 border-amber-200/80',
          };
        })();

        const testPhoneValidation = validateAndFormatBdPhone(testSmsPhone);
        const testSmsLength = getSmsLengthInfo(testSmsMessage);
        const orderPlacedTplText =
          localSettings.smsTemplates?.orderPlaced?.body ||
          localSettings.smsTemplates?.orderConfirmation?.body ||
          'UniqDrop: Order #{orderId} placed successfully! Total: Tk {totalAmount}. We are processing your order.';
        const isOrderPlacedEnabled =
          localSettings.smsTemplates?.orderPlaced?.enabled !== false &&
          (localSettings.smsTemplates?.orderPlaced?.enabled !== undefined
            ? localSettings.smsTemplates.orderPlaced.enabled
            : (localSettings.smsTemplates?.orderConfirmation?.enabled ?? true));
        const orderPlacedTplLength = getSmsLengthInfo(orderPlacedTplText);

        const orderConfirmedTplText =
          localSettings.smsTemplates?.orderConfirmed?.body ||
          'UniqDrop: Order #{orderId} confirmed! Total: Tk {totalAmount}. We are preparing your parcel for dispatch.';
        const isOrderConfirmedEnabled =
          localSettings.smsTemplates?.orderConfirmed?.enabled !== false &&
          (localSettings.smsTemplates?.orderConfirmed?.enabled ?? true);
        const orderConfirmedTplLength = getSmsLengthInfo(orderConfirmedTplText);

        const orderShippedTplText =
          localSettings.smsTemplates?.orderShipped?.body ||
          'Dear {customerName}, your UniqDrop order #{orderId} has been dispatched via {courierName}. Tracking: {trackingCode}. COD: ৳{codAmount}.';
        const isOrderShippedEnabled =
          localSettings.smsTemplates?.orderShipped?.enabled !== false &&
          (localSettings.smsTemplates?.orderShipped?.enabled ?? true);
        const orderShippedTplLength = getSmsLengthInfo(orderShippedTplText);

        const handleProviderSelect = (providerKey: string) => {
          if (!canEditMarketing) return;
          const preset = SMS_PROVIDER_PRESETS[providerKey];
          setLocalSettings((prev) => {
            const nextSms = {
              ...prev.sms,
              provider: providerKey as any,
            };
            if (preset) {
              nextSms.apiUrl = preset.defaultEndpoint;
              nextSms.httpMethod = preset.httpMethod;
              nextSms.bodyType = preset.bodyType;
              nextSms.authType = preset.authType;
              nextSms.apiKeyParam = preset.apiKeyParam;
              nextSms.senderIdParam = preset.senderIdParam;
              nextSms.phoneParam = preset.phoneParam;
              nextSms.messageParam = preset.messageParam;
              nextSms.phoneFormat = preset.phoneFormat;
              nextSms.successCondition = { ...preset.successCondition };
            }
            return {
              ...prev,
              sms: nextSms,
            };
          });
        };

        return (
          <div className="space-y-6">
            {/* 1. Header Card with Live Status Badge & Quick Nav */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0 border border-emerald-100">
                  <Smartphone className="w-5 h-5 shrink-0" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base">SMS Gateway Integration</h3>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${smsStatus.badgeClass}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${smsStatus.dotClass}`} />
                      {smsStatus.label}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleTabChange('sms-logs')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-none"
                >
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  <span>View Delivery Logs</span>
                  {totalSmsLogsCount > 0 && (
                    <span className="ml-1 px-1.5 py-0.2 rounded-md bg-slate-200 text-slate-700 text-[10px] font-bold">
                      {totalSmsLogsCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* 2. Main Gateway Settings Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-6">
              {/* Master Live Dispatch Switch */}
              <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 rounded-xl border border-slate-200/80">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      localSettings.sms?.enabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span className="text-xs sm:text-sm font-bold text-slate-800">
                    Enable Real SMS Dispatches
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      localSettings.sms?.enabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {localSettings.sms?.enabled ? 'Active' : 'Disabled'}
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(localSettings.sms?.enabled)}
                  disabled={!canEditMarketing}
                  onClick={() => {
                    if (!canEditMarketing) return;
                    setLocalSettings((prev) => ({
                      ...prev,
                      sms: { ...prev.sms, enabled: !prev.sms?.enabled },
                    }));
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                    localSettings.sms?.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                      localSettings.sms?.enabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Grid 1: Provider, API Key, Sender ID */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                {/* SMS Provider */}
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">SMS Gateway Provider</label>
                  <select
                    disabled={!canEditMarketing}
                    value={localSettings.sms?.provider || 'BulkSMSBD'}
                    onChange={(e) => handleProviderSelect(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 focus:border-emerald-500 focus:outline-none transition-colors shadow-none cursor-pointer disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                  >
                    <option value="BulkSMSBD">BulkSMSBD (Recommended)</option>
                    <option value="Greenweb">Greenweb BD</option>
                    <option value="AlphaNet">Alpha Net SMS</option>
                    <option value="Onnorokom">Onnorokom SMS</option>
                    <option value="Custom">Custom REST / HTTP Gateway</option>
                  </select>
                </div>

                {/* API Key */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <label className="block text-sm text-[14px] font-semibold text-slate-700">API Key / Token</label>
                    {canEditMarketing && isMaskedSecret(localSettings.sms?.apiKey) && (
                      <button
                        type="button"
                        onClick={() => {
                          markSecretCleared('sms.apiKey');
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, apiKey: '' },
                          }));
                        }}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                      >
                        Clear saved key
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type={showSmsApiKey ? 'text' : 'password'}
                      disabled={!canEditMarketing}
                      name="uniqdrop_sms_api_key_field"
                      id="uniqdrop_sms_api_key_field"
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-form-type="other"
                      value={localSettings.sms?.apiKey || ''}
                      onChange={(e) => {
                        unmarkSecretCleared('sms.apiKey');
                        setLocalSettings((prev) => ({
                          ...prev,
                          sms: { ...prev.sms, apiKey: e.target.value },
                        }));
                      }}
                      placeholder={localSettings.sms?.apiKey ? 'Leave blank to preserve encrypted key' : 'Enter API Key'}
                      className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSmsApiKey(!showSmsApiKey)}
                      className="absolute right-3 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5"
                      title={showSmsApiKey ? 'Hide API key' : 'Show API key'}
                    >
                      {showSmsApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Sender ID */}
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Sender ID / Masking</label>
                  <input
                    type="text"
                    disabled={!canEditMarketing}
                    name="uniqdrop_sms_sender_id_field"
                    id="uniqdrop_sms_sender_id_field"
                    autoComplete="off"
                    value={localSettings.sms?.senderId || ''}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        sms: { ...prev.sms, senderId: e.target.value },
                      }))
                    }
                    placeholder="UniqDrop or 88096XXXXXXX"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>

              {/* Gateway Endpoint URL & Daily Dispatch Limit */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="md:col-span-2 space-y-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700">Gateway Endpoint URL</label>
                  <input
                    type="text"
                    disabled={!canEditMarketing}
                    name="uniqdrop_sms_api_url_field"
                    id="uniqdrop_sms_api_url_field"
                    autoComplete="off"
                    value={localSettings.sms?.apiUrl || ''}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        sms: { ...prev.sms, apiUrl: e.target.value },
                      }))
                    }
                    placeholder="https://bulksmsbd.net/api/smsapi"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-[13px] font-mono font-medium text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {(localSettings.sms?.apiUrl || '').trim() && !endpointSafety.isSafe && (
                    <div className={`p-2 rounded-xl border text-[11px] font-medium flex items-center gap-2 ${endpointSafety.className}`}>
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>{endpointSafety.label}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700">Daily Limit (0 = Unlimited)</label>
                  <input
                    type="number"
                    disabled={!canEditMarketing}
                    min={0}
                    max={50000}
                    value={localSettings.sms?.dailyLimit ?? 500}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setLocalSettings((prev) => ({
                        ...prev,
                        sms: { ...prev.sms, dailyLimit: isNaN(val) ? 0 : Math.max(0, val) },
                      }));
                    }}
                    placeholder="500"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none transition-colors shadow-none disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>

              {/* Custom REST / HTTP Gateway Advanced Configuration */}
              {localSettings.sms?.provider === 'Custom' && (
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs sm:text-sm">Custom HTTP / REST Gateway Mapping</h4>
                      <p className="text-[11px] text-slate-500">
                        Configure request protocol, authentication header, parameter mapping, and success detection rules.
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                      Advanced
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">HTTP Method</label>
                      <select
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.httpMethod || 'POST'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, httpMethod: e.target.value as 'GET' | 'POST' },
                          }))
                        }
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      >
                        <option value="POST">POST</option>
                        <option value="GET">GET</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Payload Format</label>
                      <select
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.bodyType || 'json'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, bodyType: e.target.value as 'form' | 'json' | 'url-params' },
                          }))
                        }
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      >
                        <option value="json">JSON Body</option>
                        <option value="form">Form URL-Encoded</option>
                        <option value="url-params">Query Parameters</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Authentication Type</label>
                      <select
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.authType || 'param'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, authType: e.target.value as 'param' | 'bearer' | 'basic' | 'header' },
                          }))
                        }
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      >
                        <option value="param">API Key Parameter</option>
                        <option value="bearer">Bearer Token Header</option>
                        <option value="header">Custom Header</option>
                        <option value="basic">HTTP Basic Auth</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Format</label>
                      <select
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.phoneFormat || '8801'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, phoneFormat: e.target.value as '8801' | '01' | '+8801' },
                          }))
                        }
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      >
                        <option value="8801">8801XXXXXXXXX</option>
                        <option value="01">01XXXXXXXXX</option>
                        <option value="+8801">+8801XXXXXXXXX</option>
                      </select>
                    </div>
                  </div>

                  {(localSettings.sms?.authType === 'header' || localSettings.sms?.authType === 'basic') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                      {localSettings.sms?.authType === 'header' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Auth Header Name</label>
                          <input
                            type="text"
                            disabled={!canEditMarketing}
                            value={localSettings.sms?.customHeaderName || ''}
                            onChange={(e) =>
                              setLocalSettings((prev) => ({
                                ...prev,
                                sms: { ...prev.sms, customHeaderName: e.target.value },
                              }))
                            }
                            placeholder="X-API-Key"
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                          />
                        </div>
                      )}
                      {localSettings.sms?.authType === 'basic' && (
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-xs font-semibold text-slate-700">API Secret / Password (Basic Auth)</label>
                            {canEditMarketing && isMaskedSecret(localSettings.sms?.apiSecret) && (
                              <button
                                type="button"
                                onClick={() => {
                                  markSecretCleared('sms.apiSecret');
                                  setLocalSettings((prev) => ({
                                    ...prev,
                                    sms: { ...prev.sms, apiSecret: '' },
                                  }));
                                }}
                                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                              >
                                Clear secret
                              </button>
                            )}
                          </div>
                          <input
                            type="password"
                            disabled={!canEditMarketing}
                            value={localSettings.sms?.apiSecret || ''}
                            onChange={(e) => {
                              unmarkSecretCleared('sms.apiSecret');
                              setLocalSettings((prev) => ({
                                ...prev,
                                sms: { ...prev.sms, apiSecret: e.target.value },
                              }));
                            }}
                            placeholder="Enter Basic Auth password / secret"
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">API Key Param</label>
                      <input
                        type="text"
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.apiKeyParam || 'api_key'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, apiKeyParam: e.target.value },
                          }))
                        }
                        placeholder="api_key"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Sender ID Param</label>
                      <input
                        type="text"
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.senderIdParam || 'senderid'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, senderIdParam: e.target.value },
                          }))
                        }
                        placeholder="senderid"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Param</label>
                      <input
                        type="text"
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.phoneParam || 'number'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, phoneParam: e.target.value },
                          }))
                        }
                        placeholder="number"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Message Param</label>
                      <input
                        type="text"
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.messageParam || 'message'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: { ...prev.sms, messageParam: e.target.value },
                          }))
                        }
                        placeholder="message"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Success Condition</label>
                      <select
                        disabled={!canEditMarketing}
                        value={localSettings.sms?.successCondition?.type || 'http_2xx'}
                        onChange={(e) =>
                          setLocalSettings((prev) => ({
                            ...prev,
                            sms: {
                              ...prev.sms,
                              successCondition: {
                                ...(prev.sms?.successCondition || {}),
                                type: e.target.value as 'http_2xx' | 'text_contains' | 'json_field',
                              },
                            },
                          }))
                        }
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                      >
                        <option value="http_2xx">HTTP 2xx Status</option>
                        <option value="text_contains">Response Text Contains</option>
                        <option value="json_field">JSON Field Matches</option>
                      </select>
                    </div>
                    {localSettings.sms?.successCondition?.type === 'json_field' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">JSON Field Name</label>
                        <input
                          type="text"
                          disabled={!canEditMarketing}
                          value={localSettings.sms?.successCondition?.jsonField || ''}
                          onChange={(e) =>
                            setLocalSettings((prev) => ({
                              ...prev,
                              sms: {
                                ...prev.sms,
                                successCondition: {
                                  ...(prev.sms?.successCondition || { type: 'json_field' }),
                                  jsonField: e.target.value,
                                },
                              },
                            }))
                          }
                          placeholder="response_code"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                        />
                      </div>
                    )}
                    {localSettings.sms?.successCondition?.type === 'text_contains' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Response Text</label>
                        <input
                          type="text"
                          disabled={!canEditMarketing}
                          value={localSettings.sms?.successCondition?.expectedText || ''}
                          onChange={(e) =>
                            setLocalSettings((prev) => ({
                              ...prev,
                              sms: {
                                ...prev.sms,
                                successCondition: {
                                  ...(prev.sms?.successCondition || { type: 'text_contains' }),
                                  expectedText: e.target.value,
                                },
                              },
                            }))
                          }
                          placeholder="Ok"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                        />
                      </div>
                    )}
                    {localSettings.sms?.successCondition?.type === 'json_field' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Expected JSON Value</label>
                        <input
                          type="text"
                          disabled={!canEditMarketing}
                          value={localSettings.sms?.successCondition?.expectedValue || ''}
                          onChange={(e) =>
                            setLocalSettings((prev) => ({
                              ...prev,
                              sms: {
                                ...prev.sms,
                                successCondition: {
                                  ...(prev.sms?.successCondition || { type: 'json_field' }),
                                  expectedValue: e.target.value,
                                },
                              },
                            }))
                          }
                          placeholder="202"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Test SMS Send Section */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <Send className="w-4 h-4 text-emerald-600" />
                <h4 className="font-bold text-slate-900 text-sm sm:text-base">Send Test SMS</h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* Phone Input with instant operator detection */}
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1">Recipient Mobile Number</label>
                  <input
                    type="tel"
                    name="uniqdrop_test_sms_phone_field"
                    id="uniqdrop_test_sms_phone_field"
                    autoComplete="off"
                    placeholder="017XXXXXXXX"
                    value={testSmsPhone}
                    onChange={(e) => setTestSmsPhone(e.target.value)}
                    className="w-full h-[42px] bg-white border border-slate-200 rounded-xl px-3.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none transition-colors shadow-none"
                  />
                  {testSmsPhone.trim() && (
                    <div className="mt-1.5 flex items-center gap-2">
                      {testPhoneValidation.isValid ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">
                          <Check className="w-3 h-3" />
                          {testPhoneValidation.operator} ({testPhoneValidation.formattedLocal})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200/60">
                          <AlertCircle className="w-3 h-3" />
                          Invalid BD mobile (013-019)
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Test Message */}
                <div className="md:col-span-2">
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <label className="block text-sm text-[14px] font-semibold text-slate-700">Test Message Content</label>
                    <span className="text-[11px] font-medium text-slate-500">
                      {testSmsLength.charCount} chars • {testSmsLength.parts} SMS ({testSmsLength.isUnicode ? 'Unicode' : 'GSM-7'})
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={testSmsMessage}
                      onChange={(e) => setTestSmsMessage(e.target.value)}
                      placeholder="UniqDrop verification test message."
                      className="flex-1 h-[42px] bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none transition-colors shadow-none"
                    />
                    <button
                      type="button"
                      onClick={handleTestSms}
                      disabled={testingSms || !testSmsPhone.trim() || !canTestMarketing}
                      className="h-[42px] px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-all shadow-none cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      {testingSms ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Dispatching...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>{localSettings.sms?.enabled ? 'Dispatch Live SMS' : 'Test Dry-Run'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Test Result Display Box */}
              {testSmsResult && (
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-2 mt-3 ${testSmsResult.success
                    ? testSmsResult.status === 'simulated'
                      ? 'bg-sky-50/80 border-sky-200 text-sky-900'
                      : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50/80 border-rose-200 text-rose-900'
                    }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${testSmsResult.status === 'sent'
                          ? 'bg-emerald-600 text-white'
                          : testSmsResult.status === 'simulated'
                            ? 'bg-sky-600 text-white'
                            : 'bg-rose-600 text-white'
                          }`}
                      >
                        {testSmsResult.status === 'sent'
                          ? 'Live SMS Sent'
                          : testSmsResult.status === 'simulated'
                            ? 'Dry-Run Simulated'
                            : 'Dispatch Failed'}
                      </span>
                      <span className="font-bold text-xs">{testSmsResult.message}</span>
                    </div>
                    <span className="text-[10px] opacity-75 font-mono">{testSmsResult.timestamp}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                    <div>
                      <span className="text-slate-500 block text-[10px]">Recipient</span>
                      <span className="font-mono font-bold text-slate-800">
                        {testSmsResult.recipient || testSmsPhone} ({testSmsResult.operator || 'BD'})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">HTTP Status</span>
                      <span className="font-mono font-bold text-slate-800">
                        {testSmsResult.httpStatus ? `${testSmsResult.httpStatus} OK` : '200 (Simulated)'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">Provider</span>
                      <span className="font-semibold text-slate-800">{testSmsResult.provider || 'BulkSMSBD'}</span>
                    </div>
                    <div className="flex items-end justify-end">
                      <button
                        type="button"
                        onClick={() => handleTabChange('sms-logs')}
                        className="text-emerald-700 hover:underline font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Inspect in Logs</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {testSmsResult.requestPreview && (
                    <div className="pt-2 border-t border-black/5">
                      <span className="text-[10px] font-bold uppercase tracking-wider block opacity-70 mb-1">
                        Dispatched Payload Preview (Secrets Masked)
                      </span>
                      <pre className="p-2 rounded-lg bg-black/5 font-mono text-[10px] overflow-x-auto whitespace-pre-wrap select-all">
                        {typeof testSmsResult.requestPreview === 'string'
                          ? testSmsResult.requestPreview
                          : JSON.stringify(testSmsResult.requestPreview, null, 2)}
                      </pre>
                    </div>
                  )}

                  {testSmsResult.providerResponse && (
                    <div className="pt-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider block opacity-70 mb-1">
                        Gateway Response
                      </span>
                      <pre className="p-2 rounded-lg bg-black/5 font-mono text-[10px] overflow-x-auto whitespace-pre-wrap select-all">
                        {typeof testSmsResult.providerResponse === 'string'
                          ? testSmsResult.providerResponse
                          : JSON.stringify(testSmsResult.providerResponse, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 4. SMS Notification Templates with Independent On/Off Toggles */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <LayoutTemplate className="w-4 h-4 text-emerald-600" />
                  <h4 className="font-bold text-slate-900 text-sm sm:text-base">SMS Notification Templates</h4>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Automated Event Triggers
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                {/* 1st Template: Order Placed */}
                <div
                  className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3.5 ${
                    isOrderPlacedEnabled
                      ? 'bg-slate-50/50 border-slate-200/90'
                      : 'bg-slate-50/25 border-slate-200/60 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                        <ShoppingBag className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 text-xs sm:text-sm block">
                          Order Placed
                        </span>
                      </div>
                    </div>

                    {/* On/Off Toggle */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${
                          isOrderPlacedEnabled
                            ? 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70'
                            : 'text-slate-500 bg-white border-slate-200'
                        }`}
                      >
                        {isOrderPlacedEnabled ? 'Active' : 'Disabled'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOrderPlacedEnabled}
                        disabled={!canEditMarketing}
                        onClick={() => handleToggleSmsTemplate('orderPlaced')}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                          isOrderPlacedEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        title={isOrderPlacedEnabled ? 'Click to disable Order Placed SMS' : 'Click to enable Order Placed SMS'}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            isOrderPlacedEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <textarea
                      ref={orderPlacedSmsTextareaRef}
                      rows={3}
                      value={orderPlacedTplText}
                      disabled={!isOrderPlacedEnabled || !canEditMarketing}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLocalSettings((prev) => {
                          const cur = prev.smsTemplates?.orderPlaced;
                          const isEnabled = cur?.enabled !== false;
                          const updated = { ...cur, body: val, enabled: isEnabled };
                          return {
                            ...prev,
                            smsTemplates: {
                              ...prev.smsTemplates,
                              orderPlaced: updated,
                              orderConfirmation: updated,
                            },
                          };
                        });
                      }}
                      className={`w-full rounded-xl p-3 text-sm text-[14px] font-mono leading-relaxed transition-all resize-y shadow-none focus:outline-none border ${
                        isOrderPlacedEnabled
                          ? 'bg-white border-slate-200 text-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20'
                          : 'bg-slate-100/60 border-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                      placeholder="Enter order placed SMS text..."
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                      <span>
                        {orderPlacedTplLength.charCount} chars • {orderPlacedTplLength.parts} SMS ({orderPlacedTplLength.isUnicode ? 'Unicode' : 'GSM-7'})
                      </span>
                      {!isOrderPlacedEnabled && (
                        <span className="text-amber-600 font-medium text-[10px]">
                          SMS trigger is turned off
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Variable Insert Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] font-medium text-slate-400 mr-0.5">Insert:</span>
                    {[
                      { token: '{orderId}' },
                      { token: '{customerName}' },
                      { token: '{totalAmount}' },
                      { token: '{storeName}' },
                    ].map((v) => (
                      <button
                        key={v.token}
                        type="button"
                        disabled={!isOrderPlacedEnabled || !canEditMarketing}
                        onClick={() => insertVariableIntoSmsTemplate('orderPlaced', v.token)}
                        className="px-2 py-0.5 bg-white hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 border border-slate-200 rounded-md text-[10px] font-medium text-slate-600 transition-colors cursor-pointer shadow-none disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        +{v.token}
                      </button>
                    ))}
                  </div>

                  {/* Live Render Preview */}
                  <div className="p-3 bg-white/90 rounded-xl border border-slate-200/80 text-[12px] space-y-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Customer SMS Preview
                    </span>
                    <p className="text-slate-800 font-medium leading-relaxed text-[12px]">
                      {orderPlacedTplText
                        .replace(/\{orderId\}/g, '1042')
                        .replace(/\{customerName\}/g, 'Rahim Ahmed')
                        .replace(/\{totalAmount\}/g, '1,450')
                        .replace(/\{storeName\}/g, 'UniqDrop')}
                    </p>
                  </div>
                </div>

                {/* 2nd Template: Order Confirmed */}
                <div
                  className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3.5 ${
                    isOrderConfirmedEnabled
                      ? 'bg-slate-50/50 border-slate-200/90'
                      : 'bg-slate-50/25 border-slate-200/60 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 text-xs sm:text-sm block">
                          Order Confirmed
                        </span>
                      </div>
                    </div>

                    {/* On/Off Toggle */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${
                          isOrderConfirmedEnabled
                            ? 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70'
                            : 'text-slate-500 bg-white border-slate-200'
                        }`}
                      >
                        {isOrderConfirmedEnabled ? 'Active' : 'Disabled'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOrderConfirmedEnabled}
                        disabled={!canEditMarketing}
                        onClick={() => handleToggleSmsTemplate('orderConfirmed')}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                          isOrderConfirmedEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        title={isOrderConfirmedEnabled ? 'Click to disable Order Confirmed SMS' : 'Click to enable Order Confirmed SMS'}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            isOrderConfirmedEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <textarea
                      ref={orderConfirmedSmsTextareaRef}
                      rows={3}
                      value={orderConfirmedTplText}
                      disabled={!isOrderConfirmedEnabled || !canEditMarketing}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLocalSettings((prev) => {
                          const cur = prev.smsTemplates?.orderConfirmed;
                          const isEnabled = cur?.enabled !== false;
                          const updated = { ...cur, body: val, enabled: isEnabled };
                          return {
                            ...prev,
                            smsTemplates: {
                              ...prev.smsTemplates,
                              orderConfirmed: updated,
                            },
                          };
                        });
                      }}
                      className={`w-full rounded-xl p-3 text-sm text-[14px] font-mono leading-relaxed transition-all resize-y shadow-none focus:outline-none border ${
                        isOrderConfirmedEnabled
                          ? 'bg-white border-slate-200 text-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20'
                          : 'bg-slate-100/60 border-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                      placeholder="Enter order confirmed SMS text..."
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                      <span>
                        {orderConfirmedTplLength.charCount} chars • {orderConfirmedTplLength.parts} SMS ({orderConfirmedTplLength.isUnicode ? 'Unicode' : 'GSM-7'})
                      </span>
                      {!isOrderConfirmedEnabled && (
                        <span className="text-amber-600 font-medium text-[10px]">
                          SMS trigger is turned off
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Variable Insert Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] font-medium text-slate-400 mr-0.5">Insert:</span>
                    {[
                      { token: '{orderId}' },
                      { token: '{customerName}' },
                      { token: '{totalAmount}' },
                      { token: '{storeName}' },
                    ].map((v) => (
                      <button
                        key={v.token}
                        type="button"
                        disabled={!isOrderConfirmedEnabled || !canEditMarketing}
                        onClick={() => insertVariableIntoSmsTemplate('orderConfirmed', v.token)}
                        className="px-2 py-0.5 bg-white hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 border border-slate-200 rounded-md text-[10px] font-medium text-slate-600 transition-colors cursor-pointer shadow-none disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        +{v.token}
                      </button>
                    ))}
                  </div>

                  {/* Live Render Preview */}
                  <div className="p-3 bg-white/90 rounded-xl border border-slate-200/80 text-[12px] space-y-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Customer SMS Preview
                    </span>
                    <p className="text-slate-800 font-medium leading-relaxed text-[12px]">
                      {orderConfirmedTplText
                        .replace(/\{orderId\}/g, '1042')
                        .replace(/\{customerName\}/g, 'Rahim Ahmed')
                        .replace(/\{totalAmount\}/g, '1,450')
                        .replace(/\{storeName\}/g, 'UniqDrop')}
                    </p>
                  </div>
                </div>

                {/* 3rd Template: Order Shipped */}
                <div
                  className={`md:col-span-2 p-4 sm:p-5 rounded-2xl border transition-all space-y-3.5 ${
                    isOrderShippedEnabled
                      ? 'bg-slate-50/50 border-slate-200/90'
                      : 'bg-slate-50/25 border-slate-200/60 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                        <Truck className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 text-xs sm:text-sm block">
                          Order Shipped (Courier Dispatched)
                        </span>
                      </div>
                    </div>

                    {/* On/Off Toggle */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${
                          isOrderShippedEnabled
                            ? 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70'
                            : 'text-slate-500 bg-white border-slate-200'
                        }`}
                      >
                        {isOrderShippedEnabled ? 'Active' : 'Disabled'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOrderShippedEnabled}
                        disabled={!canEditMarketing}
                        onClick={() => handleToggleSmsTemplate('orderShipped')}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                          isOrderShippedEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        title={isOrderShippedEnabled ? 'Click to disable Order Shipped SMS' : 'Click to enable Order Shipped SMS'}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            isOrderShippedEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <textarea
                      ref={orderShippedSmsTextareaRef}
                      rows={3}
                      value={orderShippedTplText}
                      disabled={!isOrderShippedEnabled || !canEditMarketing}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLocalSettings((prev) => {
                          const cur = prev.smsTemplates?.orderShipped;
                          const isEnabled = cur?.enabled !== false;
                          const updated = { ...cur, body: val, enabled: isEnabled };
                          return {
                            ...prev,
                            smsTemplates: {
                              ...prev.smsTemplates,
                              orderShipped: updated,
                            },
                          };
                        });
                      }}
                      className={`w-full rounded-xl p-3 text-sm text-[14px] font-mono leading-relaxed transition-all resize-y shadow-none focus:outline-none border ${
                        isOrderShippedEnabled
                          ? 'bg-white border-slate-200 text-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20'
                          : 'bg-slate-100/60 border-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                      placeholder="Enter order shipped SMS text..."
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                      <span>
                        {orderShippedTplLength.charCount} chars • {orderShippedTplLength.parts} SMS ({orderShippedTplLength.isUnicode ? 'Unicode' : 'GSM-7'})
                      </span>
                      {!isOrderShippedEnabled && (
                        <span className="text-amber-600 font-medium text-[10px]">
                          SMS trigger is turned off
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Variable Insert Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] font-medium text-slate-400 mr-0.5">Insert:</span>
                    {[
                      { token: '{orderId}' },
                      { token: '{customerName}' },
                      { token: '{courierName}' },
                      { token: '{trackingCode}' },
                      { token: '{codAmount}' },
                      { token: '{storeName}' },
                    ].map((v) => (
                      <button
                        key={v.token}
                        type="button"
                        disabled={!isOrderShippedEnabled || !canEditMarketing}
                        onClick={() => insertVariableIntoSmsTemplate('orderShipped', v.token)}
                        className="px-2 py-0.5 bg-white hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 border border-slate-200 rounded-md text-[10px] font-medium text-slate-600 transition-colors cursor-pointer shadow-none disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        +{v.token}
                      </button>
                    ))}
                  </div>

                  {/* Live Render Preview */}
                  <div className="p-3 bg-white/90 rounded-xl border border-slate-200/80 text-[12px] space-y-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Customer SMS Preview
                    </span>
                    <p className="text-slate-800 font-medium leading-relaxed text-[12px]">
                      {orderShippedTplText
                        .replace(/\{orderId\}/g, '1042')
                        .replace(/\{customerName\}/g, 'Rahim Ahmed')
                        .replace(/\{courierName\}/g, 'Steadfast')
                        .replace(/\{trackingCode\}/g, 'ST-892401')
                        .replace(/\{codAmount\}/g, '1,450')
                        .replace(/\{storeName\}/g, 'UniqDrop')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB: SMS LOGS & AUDIT TRAIL */}
      {activeTab === 'sms-logs' && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold shrink-0 border border-teal-100">
                <History className="w-5 h-5 shrink-0" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
                  SMS Delivery Logs & Audit Trail
                </h3>
                <p className="text-xs text-slate-500">
                  Real-time audit log of all live dispatches, dry-run simulations, and provider responses
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleRefreshSmsLogs}
                disabled={refreshingSmsLogs}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-50 shadow-none"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingSmsLogs ? 'animate-spin text-teal-600' : ''}`} />
                <span>Refresh</span>
              </button>

              {canDeleteMarketing && totalSmsLogsCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearSmsLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200/80 text-xs font-medium rounded-xl transition-colors cursor-pointer shadow-none"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Logs</span>
                </button>
              )}
            </div>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-slate-500 uppercase tracking-wider block">Total Dispatched</span>
              <span className="text-2xl font-bold text-slate-900 mt-1 block">{totalSmsLogsCount}</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-emerald-600 uppercase tracking-wider block">Live Sent</span>
              <span className="text-2xl font-bold text-emerald-600 mt-1 block">{sentSmsLogsCount}</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-sky-600 uppercase tracking-wider block">Dry-Run (Simulated)</span>
              <span className="text-2xl font-bold text-sky-600 mt-1 block">{simulatedSmsLogsCount}</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none">
              <span className="text-[12px] font-semibold text-rose-600 uppercase tracking-wider block">Failed Delivery</span>
              <span className="text-2xl font-bold text-rose-600 mt-1 block">{failedSmsLogsCount}</span>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-none flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by phone, order ID, or message text..."
                value={smsLogsSearch}
                onChange={(e) => {
                  setSmsLogsSearch(e.target.value);
                  setSmsLogsPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none transition-colors shadow-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 self-start md:self-auto">
              {[
                { id: 'all' as const, label: 'All', count: totalSmsLogsCount },
                { id: 'sent' as const, label: 'Sent', count: sentSmsLogsCount },
                { id: 'simulated' as const, label: 'Simulated', count: simulatedSmsLogsCount },
                { id: 'failed' as const, label: 'Failed', count: failedSmsLogsCount },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSmsLogsStatusFilter(tab.id);
                    setSmsLogsPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${smsLogsStatusFilter === tab.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                >
                  {tab.label}
                  <span className="ml-1.5 opacity-80">({tab.count})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Logs Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-none overflow-hidden">
            {paginatedSmsLogs.length === 0 ? (
              <div className="p-12 text-center">
                <Inbox className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <h4 className="font-bold text-slate-800 text-sm">No SMS Logs Found</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                  {smsLogsSearch || smsLogsStatusFilter !== 'all'
                    ? 'No log entries match your active filters. Try clearing your search.'
                    : 'Dispatched SMS notifications and dry-run tests will appear here in real-time.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] uppercase tracking-wider text-slate-500 font-semibold">
                    <tr>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Recipient</th>
                      <th className="px-4 py-3">Order / Template</th>
                      <th className="px-4 py-3">Message</th>
                      <th className="px-4 py-3">Provider</th>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedSmsLogs.map((log) => {
                      const isSent = log.status === 'sent';
                      const isSimulated = log.status === 'simulated';
                      const isFailed = log.status === 'failed';
                      const phoneVal = validateAndFormatBdPhone(log.phone);

                      return (
                        <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                          {/* Status */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${isSent
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                                : isSimulated
                                  ? 'bg-sky-50 text-sky-700 border-sky-200/80'
                                  : isFailed
                                    ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                                    : 'bg-amber-50 text-amber-700 border-amber-200/80'
                                }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${isSent
                                  ? 'bg-emerald-500'
                                  : isSimulated
                                    ? 'bg-sky-500'
                                    : isFailed
                                      ? 'bg-rose-500'
                                      : 'bg-amber-500 animate-pulse'
                                  }`}
                              />
                              {isSent ? 'Sent' : isSimulated ? 'Simulated' : isFailed ? 'Failed' : log.status}
                            </span>
                          </td>

                          {/* Recipient */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-800 text-xs">
                              {log.phone}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {phoneVal.operator || 'Bangladeshi Mobile'}
                            </div>
                          </td>

                          {/* Order / Template */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-semibold text-slate-800 block">
                              {log.orderId ? `#${log.orderId}` : 'Direct Dispatch'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {log.templateKey}
                            </span>
                          </td>

                          {/* Message snippet */}
                          <td className="px-4 py-3 max-w-xs">
                            <p
                              onClick={() => setSelectedSmsLogForView(log)}
                              className="text-slate-700 truncate font-medium hover:text-teal-700 cursor-pointer"
                              title={log.message}
                            >
                              {log.message}
                            </p>
                          </td>

                          {/* Provider */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-semibold text-slate-700">{log.provider || 'BulkSMSBD'}</span>
                            <span className="text-[10px] text-slate-400 block font-mono">
                              {log.httpStatus ? `HTTP ${log.httpStatus}` : 'Local Dry-Run'}
                            </span>
                          </td>

                          {/* Time */}
                          <td className="px-4 py-3 whitespace-nowrap text-slate-500 text-[12px] font-mono">
                            {new Date(log.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedSmsLogForView(log)}
                                className="p-1.5 text-slate-500 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors cursor-pointer"
                                title="View dispatch details & payload"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {(canCreateMarketing || canEditMarketing) && (
                                <button
                                  type="button"
                                  onClick={() => handleResendSms(log.id)}
                                  disabled={resendingSmsLogId === log.id}
                                  className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                  title="Resend SMS"
                                >
                                  {resendingSmsLogId === log.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                                  ) : (
                                    <RotateCw className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

                              {canDeleteMarketing && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSmsLog(log.id)}
                                  disabled={deletingSmsLogId === log.id}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                  title="Delete log entry"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {totalSmsLogsPages > 1 && (
              <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Showing {(currentSmsLogsPage - 1) * smsLogsPerPage + 1} to{' '}
                  {Math.min(currentSmsLogsPage * smsLogsPerPage, filteredSmsLogs.length)} of {filteredSmsLogs.length} logs
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSmsLogsPage((p) => Math.max(1, p - 1))}
                    disabled={currentSmsLogsPage === 1}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-semibold text-slate-700">
                    {currentSmsLogsPage} / {totalSmsLogsPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSmsLogsPage((p) => Math.min(totalSmsLogsPages, p + 1))}
                    disabled={currentSmsLogsPage === totalSmsLogsPages}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SMS Log Details Modal */}
      {selectedSmsLogForView && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-4 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-teal-600" />
                <h4 className="font-bold text-slate-900 text-sm sm:text-base">SMS Dispatch Audit Details</h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSmsLogForView(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-[10px] text-slate-400 font-semibold uppercase block">Delivery Status</span>
                <span
                  className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${selectedSmsLogForView.status === 'sent'
                    ? 'bg-emerald-100 text-emerald-800'
                    : selectedSmsLogForView.status === 'simulated'
                      ? 'bg-sky-100 text-sky-800'
                      : 'bg-rose-100 text-rose-800'
                    }`}
                >
                  {selectedSmsLogForView.status}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-[10px] text-slate-400 font-semibold uppercase block">Recipient Phone</span>
                <span className="font-mono font-bold text-slate-900 text-xs block mt-1">
                  {selectedSmsLogForView.phone}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-[10px] text-slate-400 font-semibold uppercase block">Order ID</span>
                <span className="font-bold text-slate-800 text-xs block mt-1">
                  {selectedSmsLogForView.orderId ? `#${selectedSmsLogForView.orderId}` : 'Direct Send'}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-[10px] text-slate-400 font-semibold uppercase block">Provider & HTTP</span>
                <span className="font-bold text-slate-800 text-xs block mt-1">
                  {selectedSmsLogForView.provider || 'BulkSMSBD'} (HTTP {selectedSmsLogForView.httpStatus || 200})
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Message Content</span>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-800 font-medium whitespace-pre-wrap">
                {selectedSmsLogForView.message}
              </div>
            </div>

            {selectedSmsLogForView.requestPreview && (
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Dispatched Request Preview (Secret Masked)
                </span>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl text-[10px] font-mono overflow-x-auto select-all">
                  {typeof selectedSmsLogForView.requestPreview === 'string'
                    ? selectedSmsLogForView.requestPreview
                    : JSON.stringify(selectedSmsLogForView.requestPreview, null, 2)}
                </pre>
              </div>
            )}

            {selectedSmsLogForView.providerResponse && (
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Raw Provider Response
                </span>
                <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl text-[10px] font-mono overflow-x-auto select-all">
                  {typeof selectedSmsLogForView.providerResponse === 'string'
                    ? selectedSmsLogForView.providerResponse
                    : JSON.stringify(selectedSmsLogForView.providerResponse, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <span className="text-[11px] text-slate-400 font-mono">
                {new Date(selectedSmsLogForView.createdAt).toLocaleString()} (Attempts: {selectedSmsLogForView.attempts || 1})
              </span>
              <div className="flex gap-2">
                {canTestMarketing && (
                  <button
                    type="button"
                    onClick={() => {
                      handleResendSms(selectedSmsLogForView.id);
                      setSelectedSmsLogForView(null);
                    }}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Resend SMS
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedSmsLogForView(null)}
                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TELEGRAM BOT ALERTS */}
      {activeTab === 'telegram' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center font-bold shrink-0">
                  <Send className="w-5 h-5 shrink-0" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">Telegram Admin Bot Alerts</h3>
                  <p className="text-xs text-slate-500">Instant push notifications to your private Telegram channel or admin group</p>
                </div>
              </div>

              {canTestMarketing && (
                <button
                  type="button"
                  onClick={() => handleTestTelegram()}
                  disabled={testingTelegram || !!testingTelegramEvent}
                  className="px-4 py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer self-start sm:self-auto disabled:opacity-60 shadow-none"
                >
                  {testingTelegram && !testingTelegramEvent ? 'Testing...' : 'Send Test Alert'}
                </button>
              )}
            </div>

            {/* Master Switch */}
            <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-2.5">
                <div className={`w-2 h-2 rounded-full ${localSettings.telegram.enabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <span className="text-xs font-bold text-slate-800">Telegram Notifications</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={localSettings.telegram.enabled}
                  disabled={!canEditMarketing}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      telegram: { ...prev.telegram, enabled: e.target.checked },
                    }))
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:shadow-xs after:transition-all peer-checked:bg-sky-600"></div>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700">Telegram Bot Token</label>
                  {canEditMarketing && isMaskedSecret(localSettings.telegram.botToken) && (
                    <button
                      type="button"
                      onClick={() => {
                        markSecretCleared('telegram.botToken');
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, botToken: '' },
                        }));
                      }}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                    >
                      Clear saved token
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showTelegramToken ? 'text' : 'password'}
                    value={localSettings.telegram.botToken || ''}
                    readOnly={!canEditMarketing}
                    onChange={(e) => {
                      unmarkSecretCleared('telegram.botToken');
                      setLocalSettings((prev) => ({
                        ...prev,
                        telegram: {
                          ...prev.telegram,
                          botToken: e.target.value,
                        },
                      }));
                    }}
                    placeholder="123456789:ABCdefGhIJKlmNoPQRstuvWXyz"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-xs font-mono font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTelegramToken(!showTelegramToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer rounded-lg"
                    title={showTelegramToken ? 'Hide token' : 'Show token'}
                    tabIndex={-1}
                  >
                    {showTelegramToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {localSettings.telegram.botToken?.startsWith('****') && (
                  <p className="text-[11px] text-emerald-700 font-medium mt-1">
                    Encrypted bot token saved ({localSettings.telegram.botToken})
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Chat ID or Group ID</label>
                <input
                  type="text"
                  value={localSettings.telegram.chatId}
                  readOnly={!canEditMarketing}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      telegram: {
                        ...prev.telegram,
                        chatId: e.target.value,
                      },
                    }))
                  }
                  placeholder="-1001234567890 or 987654321"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Topic ID (Optional)</label>
                <input
                  type="text"
                  value={localSettings.telegram.topicId || ''}
                  readOnly={!canEditMarketing}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      telegram: {
                        ...prev.telegram,
                        topicId: e.target.value,
                      },
                    }))
                  }
                  placeholder="Forum thread ID (e.g. 42)"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors shadow-none"
                />
              </div>
            </div>

            {/* Notification Event Triggers */}
            <div className="pt-2">
              <div className="mb-3">
                <span className="font-semibold text-slate-900 block text-xs sm:text-sm">Notification Event Triggers</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                {/* 1: Order */}
                <div className="flex items-center justify-between gap-2.5 p-3 bg-slate-50/70 hover:bg-slate-100/60 rounded-xl border border-slate-200/80 hover:border-slate-300/80 transition-colors">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={localSettings.telegram.notifyOnOrder}
                      disabled={!canEditMarketing}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, notifyOnOrder: e.target.checked },
                        }))
                      }
                      className="rounded text-sky-600 focus:ring-sky-500/20 w-4 h-4 cursor-pointer border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">New Order Placed</span>
                  </label>
                  {(canCreateMarketing || canEditMarketing) && (
                    <button
                      type="button"
                      onClick={() => handleTestTelegram('order')}
                      disabled={testingTelegram || !!testingTelegramEvent}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0 select-none"
                    >
                      {testingTelegramEvent === 'order' ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>

                {/* 2: Payment */}
                <div className="flex items-center justify-between gap-2.5 p-3 bg-slate-50/70 hover:bg-slate-100/60 rounded-xl border border-slate-200/80 hover:border-slate-300/80 transition-colors">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={localSettings.telegram.notifyOnPayment}
                      disabled={!canEditMarketing}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, notifyOnPayment: e.target.checked },
                        }))
                      }
                      className="rounded text-sky-600 focus:ring-sky-500/20 w-4 h-4 cursor-pointer border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">Payment Verified</span>
                  </label>
                  {(canCreateMarketing || canEditMarketing) && (
                    <button
                      type="button"
                      onClick={() => handleTestTelegram('payment')}
                      disabled={testingTelegram || !!testingTelegramEvent}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0 select-none"
                    >
                      {testingTelegramEvent === 'payment' ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>

                {/* 3: Low Stock */}
                <div className="flex items-center justify-between gap-2.5 p-3 bg-slate-50/70 hover:bg-slate-100/60 rounded-xl border border-slate-200/80 hover:border-slate-300/80 transition-colors">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={localSettings.telegram.notifyOnLowStock}
                      disabled={!canEditMarketing}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, notifyOnLowStock: e.target.checked },
                        }))
                      }
                      className="rounded text-sky-600 focus:ring-sky-500/20 w-4 h-4 cursor-pointer border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">Low Stock Alert</span>
                  </label>
                  {(canCreateMarketing || canEditMarketing) && (
                    <button
                      type="button"
                      onClick={() => handleTestTelegram('stock')}
                      disabled={testingTelegram || !!testingTelegramEvent}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0 select-none"
                    >
                      {testingTelegramEvent === 'stock' ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>

                {/* 4: Courier Issue */}
                <div className="flex items-center justify-between gap-2.5 p-3 bg-slate-50/70 hover:bg-slate-100/60 rounded-xl border border-slate-200/80 hover:border-slate-300/80 transition-colors">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={localSettings.telegram.notifyOnFailedCourier}
                      disabled={!canEditMarketing}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, notifyOnFailedCourier: e.target.checked },
                        }))
                      }
                      className="rounded text-sky-600 focus:ring-sky-500/20 w-4 h-4 cursor-pointer border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">Courier Return / Issue</span>
                  </label>
                  {(canCreateMarketing || canEditMarketing) && (
                    <button
                      type="button"
                      onClick={() => handleTestTelegram('courier')}
                      disabled={testingTelegram || !!testingTelegramEvent}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0 select-none"
                    >
                      {testingTelegramEvent === 'courier' ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>

                {/* 5: Fraud Radar */}
                <div className="flex items-center justify-between gap-2.5 p-3 bg-slate-50/70 hover:bg-slate-100/60 rounded-xl border border-slate-200/80 hover:border-slate-300/80 transition-colors">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={localSettings.telegram.notifyOnFraudRisk}
                      disabled={!canEditMarketing}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, notifyOnFraudRisk: e.target.checked },
                        }))
                      }
                      className="rounded text-sky-600 focus:ring-sky-500/20 w-4 h-4 cursor-pointer border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">Fraud Radar Alert</span>
                  </label>
                  {(canCreateMarketing || canEditMarketing) && (
                    <button
                      type="button"
                      onClick={() => handleTestTelegram('fraud')}
                      disabled={testingTelegram || !!testingTelegramEvent}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0 select-none"
                    >
                      {testingTelegramEvent === 'fraud' ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>

                {/* 6: New Customer Registration */}
                <div className="flex items-center justify-between gap-2.5 p-3 bg-slate-50/70 hover:bg-slate-100/60 rounded-xl border border-slate-200/80 hover:border-slate-300/80 transition-colors">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={localSettings.telegram.notifyOnCustomerRegistration ?? true}
                      disabled={!canEditMarketing}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, notifyOnCustomerRegistration: e.target.checked },
                        }))
                      }
                      className="rounded text-sky-600 focus:ring-sky-500/20 w-4 h-4 cursor-pointer border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">New Customer Registration</span>
                  </label>
                  {(canCreateMarketing || canEditMarketing) && (
                    <button
                      type="button"
                      onClick={() => handleTestTelegram('registration')}
                      disabled={testingTelegram || !!testingTelegramEvent}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0 select-none"
                    >
                      {testingTelegramEvent === 'registration' ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>

                {/* 7: New Customer Review */}
                <div className="flex items-center justify-between gap-2.5 p-3 bg-slate-50/70 hover:bg-slate-100/60 rounded-xl border border-slate-200/80 hover:border-slate-300/80 transition-colors">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={localSettings.telegram.notifyOnNewReview ?? true}
                      disabled={!canEditMarketing}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          telegram: { ...prev.telegram, notifyOnNewReview: e.target.checked },
                        }))
                      }
                      className="rounded text-sky-600 focus:ring-sky-500/20 w-4 h-4 cursor-pointer border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">New Customer Review</span>
                  </label>
                  {(canCreateMarketing || canEditMarketing) && (
                    <button
                      type="button"
                      onClick={() => handleTestTelegram('review')}
                      disabled={testingTelegram || !!testingTelegramEvent}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0 select-none"
                    >
                      {testingTelegramEvent === 'review' ? 'Testing...' : 'Test'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <AdminConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => !confirmLoading && setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={async () => {
          setConfirmLoading(true);
          try {
            await confirmDialog.onConfirm();
          } finally {
            setConfirmLoading(false);
            setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
          }
        }}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText || 'Confirm'}
        variant="danger"
        isLoading={confirmLoading}
      />
    </div>
  );
};
