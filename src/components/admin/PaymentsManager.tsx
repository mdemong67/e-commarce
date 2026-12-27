import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import {
  CreditCard,
  Eye,
  EyeOff,
  Copy,
  Check,
  Zap,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Key,
  HandCoins,
  Lock,
  Trash2,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { PaymentSettings } from '../../types';
import { API_BASE_URL, getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import {
  validateEffectivePaymentSettings,
  MAX_GATEWAY_SURCHARGE_PERCENT,
  MAX_COD_LIMIT,
} from '../../utils/paymentValidation';
import { MAX_ADVANCE_DELIVERY_AMOUNT } from '../../utils/advanceDeliveryValidation';

export type PaymentKey = 'cod' | 'bkash' | 'nagad' | 'rocket' | 'sslcommerz';

export interface PaymentsManagerProps {
  initialPayment?: PaymentKey;
  onSelectPayment?: (payment: PaymentKey) => void;
}

interface PaymentConfigMeta {
  id: PaymentKey;
  name: string;
  badgeText: string;
  badgeStyle: string;
  activeText: string;
  barColor: string;
  portalUrl?: string;
  portalLabel?: string;
}

const PAYMENT_CONFIGS: Record<PaymentKey, PaymentConfigMeta> = {
  cod: {
    id: 'cod',
    name: 'Cash on Delivery',
    badgeText: 'COD',
    badgeStyle: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    activeText: 'text-emerald-700',
    barColor: 'bg-emerald-600',
  },
  bkash: {
    id: 'bkash',
    name: 'bKash',
    badgeText: 'bK',
    badgeStyle: 'bg-pink-50 text-pink-600 border-pink-100',
    activeText: 'text-pink-700',
    barColor: 'bg-pink-600',
    portalUrl: 'https://developer.bka.sh',
    portalLabel: 'bKash Developer Portal',
  },
  nagad: {
    id: 'nagad',
    name: 'Nagad',
    badgeText: 'NG',
    badgeStyle: 'bg-orange-50 text-orange-600 border-orange-100',
    activeText: 'text-orange-700',
    barColor: 'bg-orange-600',
    portalUrl: 'https://merchant.mynagad.com',
    portalLabel: 'Nagad Merchant Portal',
  },
  rocket: {
    id: 'rocket',
    name: 'Rocket',
    badgeText: 'RK',
    badgeStyle: 'bg-purple-50 text-purple-600 border-purple-100',
    activeText: 'text-purple-700',
    barColor: 'bg-purple-600',
  },
  sslcommerz: {
    id: 'sslcommerz',
    name: 'SSLCommerz',
    badgeText: 'SSL',
    badgeStyle: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    activeText: 'text-indigo-700',
    barColor: 'bg-indigo-600',
    portalUrl: 'https://merchant.sslcommerz.com',
    portalLabel: 'SSLCommerz Merchant Panel',
  },
};

const PAYMENT_KEYS: PaymentKey[] = ['cod', 'bkash', 'nagad', 'rocket', 'sslcommerz'];

function getAbsoluteCallbackUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE_URL) return `${API_BASE_URL}${cleanPath}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${cleanPath}`;
  }
  return `https://uniqdrop.shop${cleanPath}`;
}

function mergeHydratedPaymentSettings(prev: PaymentSettings, incoming?: Partial<PaymentSettings>): PaymentSettings {
  if (!incoming) return prev;
  const inCod: any = incoming.cod || {};
  const inBk: any = incoming.bkash || {};
  const inNg: any = incoming.nagad || {};
  const inRk: any = incoming.rocket || {};
  const inSsl: any = incoming.sslcommerz || {};
  return {
    cod: {
      enabled: inCod.enabled !== undefined ? Boolean(inCod.enabled) : prev.cod.enabled,
      allowedZones: Array.isArray(inCod.allowedZones) ? inCod.allowedZones : prev.cod.allowedZones,
      minOrderAmount: inCod.minOrderAmount !== undefined ? Number(inCod.minOrderAmount) : prev.cod.minOrderAmount,
      maxOrderAmount: inCod.maxOrderAmount !== undefined ? Number(inCod.maxOrderAmount) : prev.cod.maxOrderAmount,
      requireAdvanceFee: inCod.requireAdvanceFee !== undefined ? Boolean(inCod.requireAdvanceFee) : prev.cod.requireAdvanceFee,
      advanceFeeAmount: inCod.advanceFeeAmount !== undefined ? Number(inCod.advanceFeeAmount) : prev.cod.advanceFeeAmount,
    },
    bkash: {
      enabled: inBk.enabled !== undefined ? Boolean(inBk.enabled) : prev.bkash.enabled,
      mode: inBk.mode === 'api' ? 'api' : inBk.mode === 'manual' ? 'manual' : prev.bkash.mode,
      merchantNumber: inBk.merchantNumber !== undefined ? String(inBk.merchantNumber) : prev.bkash.merchantNumber,
      accountType: inBk.accountType === 'merchant' || inBk.accountType === 'agent' || inBk.accountType === 'personal' ? inBk.accountType : prev.bkash.accountType,
      instruction: inBk.instruction !== undefined ? String(inBk.instruction) : prev.bkash.instruction,
      appKey: inBk.appKey !== undefined ? String(inBk.appKey) : prev.bkash.appKey,
      appSecret: inBk.appSecret !== undefined ? String(inBk.appSecret) : prev.bkash.appSecret,
      username: inBk.username !== undefined ? String(inBk.username) : prev.bkash.username,
      password: inBk.password !== undefined ? String(inBk.password) : prev.bkash.password,
      isSandbox: inBk.isSandbox !== undefined ? Boolean(inBk.isSandbox) : prev.bkash.isSandbox,
      extraFeePercent: inBk.extraFeePercent !== undefined ? Number(inBk.extraFeePercent) : prev.bkash.extraFeePercent,
    },
    nagad: {
      enabled: inNg.enabled !== undefined ? Boolean(inNg.enabled) : prev.nagad.enabled,
      mode: inNg.mode === 'api' ? 'api' : inNg.mode === 'manual' ? 'manual' : prev.nagad.mode,
      merchantNumber: inNg.merchantNumber !== undefined ? String(inNg.merchantNumber) : prev.nagad.merchantNumber,
      accountType: inNg.accountType === 'merchant' || inNg.accountType === 'personal' ? inNg.accountType : prev.nagad.accountType,
      instruction: inNg.instruction !== undefined ? String(inNg.instruction) : prev.nagad.instruction,
      merchantId: inNg.merchantId !== undefined ? String(inNg.merchantId) : prev.nagad.merchantId,
      publicKey: inNg.publicKey !== undefined ? String(inNg.publicKey) : prev.nagad.publicKey,
      privateKey: inNg.privateKey !== undefined ? String(inNg.privateKey) : prev.nagad.privateKey,
      isSandbox: inNg.isSandbox !== undefined ? Boolean(inNg.isSandbox) : prev.nagad.isSandbox,
      extraFeePercent: inNg.extraFeePercent !== undefined ? Number(inNg.extraFeePercent) : prev.nagad.extraFeePercent,
    },
    rocket: {
      enabled: inRk.enabled !== undefined ? Boolean(inRk.enabled) : prev.rocket.enabled,
      merchantNumber: inRk.merchantNumber !== undefined ? String(inRk.merchantNumber) : prev.rocket.merchantNumber,
      instruction: inRk.instruction !== undefined ? String(inRk.instruction) : prev.rocket.instruction,
      extraFeePercent: inRk.extraFeePercent !== undefined ? Number(inRk.extraFeePercent) : prev.rocket.extraFeePercent,
    },
    sslcommerz: {
      enabled: inSsl.enabled !== undefined ? Boolean(inSsl.enabled) : prev.sslcommerz.enabled,
      storeId: inSsl.storeId !== undefined ? String(inSsl.storeId) : prev.sslcommerz.storeId,
      storePassword: inSsl.storePassword !== undefined ? String(inSsl.storePassword) : prev.sslcommerz.storePassword,
      isSandbox: inSsl.isSandbox !== undefined ? Boolean(inSsl.isSandbox) : prev.sslcommerz.isSandbox,
      ipnUrl: inSsl.ipnUrl !== undefined ? String(inSsl.ipnUrl) : prev.sslcommerz.ipnUrl,
      extraFeePercent: inSsl.extraFeePercent !== undefined ? Number(inSsl.extraFeePercent) : prev.sslcommerz.extraFeePercent,
    },
  };
}

export const PaymentsManager: React.FC<PaymentsManagerProps> = ({
  initialPayment = 'cod',
  onSelectPayment,
}) => {
  const {
    settings,
    shippingZones,
    updatePaymentSettings,
    testPaymentGateway,
    showToast,
    can,
  } = useShop();

  const canViewPayment = can('payments', 'view');
  const canEditPayment = can('payments', 'edit');

  const [selectedPayment, setSelectedPayment] = useState<PaymentKey>(initialPayment);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [testingGateway, setTestingGateway] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { success: boolean; message: string }>>({});
  const [copiedIpn, setCopiedIpn] = useState(false);
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const isDirtyRef = useRef(false);
  const [isDirty, setIsDirty] = useState(false);
  const [clearFlags, setClearFlags] = useState<{
    bkash: { clearAppSecret?: boolean; clearPassword?: boolean };
    nagad: { clearPrivateKey?: boolean };
    sslcommerz: { clearStorePassword?: boolean };
  }>({
    bkash: {},
    nagad: {},
    sslcommerz: {},
  });

  // Sync state if initialPayment prop changes
  useEffect(() => {
    if (initialPayment && initialPayment !== selectedPayment) {
      setSelectedPayment(initialPayment);
    }
  }, [initialPayment]);

  // Normalize URL on mount/update if on bare /uniqdrop-admin/payments
  useEffect(() => {
    try {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      if (pathname === '/uniqdrop-admin/payments' || pathname === '/uniqdrop-admin/payment') {
        const targetPath = `/uniqdrop-admin/payments/${selectedPayment}`;
        window.history.replaceState({ adminTab: `payment-${selectedPayment}` }, '', targetPath);
      }
    } catch {}
  }, [selectedPayment]);

  // Form state for payment settings
  const [formData, setFormData] = useState<PaymentSettings>(() => {
    const current = settings?.paymentSettings;
    return {
      cod: {
        enabled: current?.cod?.enabled ?? true,
        allowedZones: current?.cod?.allowedZones && current.cod.allowedZones.length > 0
          ? current.cod.allowedZones
          : ['Inside Dhaka', 'Outside Dhaka', 'Dhaka Suburbs'],
        minOrderAmount: current?.cod?.minOrderAmount ?? 0,
        maxOrderAmount: current?.cod?.maxOrderAmount ?? 25000,
        requireAdvanceFee: current?.cod?.requireAdvanceFee ?? settings?.enableAdvanceDeliveryGlobally ?? false,
        advanceFeeAmount: current?.cod?.advanceFeeAmount ?? settings?.advanceDeliveryAmount ?? 120,
      },
      bkash: {
        enabled: current?.bkash?.enabled ?? true,
        mode: current?.bkash?.mode ?? 'manual',
        merchantNumber: current?.bkash?.merchantNumber ?? settings?.advancePaymentBkashNumber ?? '',
        accountType: current?.bkash?.accountType ?? 'personal',
        instruction:
          current?.bkash?.instruction ||
          'বিকাশ অ্যাপ অথবা *247# ডায়াল করে Send Money করুন। রেফারেন্সে আপনার ফোন নম্বর লিখুন এবং TrxID নিচে প্রদান করুন।',
        appKey: current?.bkash?.appKey || '',
        appSecret: current?.bkash?.appSecret || '',
        username: current?.bkash?.username || '',
        password: current?.bkash?.password || '',
        isSandbox: current?.bkash?.isSandbox ?? true,
        extraFeePercent: current?.bkash?.extraFeePercent ?? 0,
      },
      nagad: {
        enabled: current?.nagad?.enabled ?? true,
        mode: current?.nagad?.mode ?? 'manual',
        merchantNumber: current?.nagad?.merchantNumber ?? settings?.advancePaymentNagadNumber ?? '',
        accountType: current?.nagad?.accountType === 'merchant' ? 'merchant' : 'personal',
        instruction: current?.nagad?.instruction || 'নগদ অ্যাপ অথবা *167# ডায়াল করে Send Money করুন। TrxID ও প্রেরকের নম্বর দিন।',
        merchantId: current?.nagad?.merchantId || '',
        publicKey: current?.nagad?.publicKey || '',
        privateKey: current?.nagad?.privateKey || '',
        isSandbox: current?.nagad?.isSandbox ?? true,
        extraFeePercent: current?.nagad?.extraFeePercent ?? 0,
      },
      rocket: {
        enabled: current?.rocket?.enabled ?? false,
        merchantNumber: current?.rocket?.merchantNumber ?? settings?.advancePaymentRocketNumber ?? '',
        instruction: current?.rocket?.instruction || 'রকেট অ্যাপ বা *322# ডায়াল করে Send Money করুন।',
        extraFeePercent: current?.rocket?.extraFeePercent ?? 0,
      },
      sslcommerz: {
        enabled: current?.sslcommerz?.enabled ?? false,
        storeId: current?.sslcommerz?.storeId || '',
        storePassword: current?.sslcommerz?.storePassword || '',
        isSandbox: current?.sslcommerz?.isSandbox ?? true,
        ipnUrl: current?.sslcommerz?.ipnUrl || getAbsoluteCallbackUrl('/api/payments/sslcommerz/ipn'),
        extraFeePercent: current?.sslcommerz?.extraFeePercent ?? 0,
      },
    };
  });

  const updateFormData = (updater: (prev: PaymentSettings) => PaymentSettings) => {
    isDirtyRef.current = true;
    setIsDirty(true);
    setFormData(updater);
  };

  useEffect(() => {
    const current = settings?.paymentSettings;
    if (!current || isDirtyRef.current) return;
    setFormData((prev) => mergeHydratedPaymentSettings(prev, current));
  }, [settings?.paymentSettings]);

  // Fetch authoritative masked payment settings on mount
  useEffect(() => {
    if (!canViewPayment) return;
    let isCancelled = false;

    const loadPaymentSettings = async () => {
      try {
        const res = await fetch(getApiUrl('/api/payment-settings'), {
          headers: getAdminAuthHeaders(),
        });
        if (!res.ok) {
          if (!isCancelled) {
            setLoadError('Could not load latest masked payment credentials from server. Showing cached configuration.');
          }
          return;
        }
        const remote = await res.json();
        if (!remote || !remote.cod || isCancelled) return;
        setLoadError(null);
        if (!isDirtyRef.current) {
          setFormData((prev) => mergeHydratedPaymentSettings(prev, remote));
        }
      } catch {
        if (!isCancelled) {
          setLoadError('Network error while loading latest payment credentials. Showing cached configuration.');
        }
      }
    };

    loadPaymentSettings();
    return () => {
      isCancelled = true;
    };
  }, [canViewPayment]);

  const toggleSecret = (key: string) => setShowSecrets((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleSelectTab = (payment: PaymentKey) => {
    setSelectedPayment(payment);
    onSelectPayment?.(payment);
    if (typeof window !== 'undefined') {
      try {
        const targetPath = `/uniqdrop-admin/payments/${payment}`;
        if (window.location.pathname.toLowerCase() !== targetPath.toLowerCase()) {
          window.history.pushState(
            { adminTab: `payment-${payment}` },
            '',
            targetPath
          );
        }
      } catch {}
    }
  };

  const handleSaveSettings = async () => {
    if (!canEditPayment) {
      showToast('You do not have permission to edit payment settings.', 'error');
      return;
    }

    const validation = validateEffectivePaymentSettings(formData);
    if (!validation.valid) {
      showToast(validation.errors[0]?.message || 'Please fix invalid payment settings.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload: any = {
        cod: { ...formData.cod },
        bkash: {
          ...formData.bkash,
          ...(clearFlags.bkash.clearAppSecret ? { clearAppSecret: true } : {}),
          ...(clearFlags.bkash.clearPassword ? { clearPassword: true } : {}),
        },
        nagad: {
          ...formData.nagad,
          ...(clearFlags.nagad.clearPrivateKey ? { clearPrivateKey: true } : {}),
        },
        rocket: { ...formData.rocket },
        sslcommerz: {
          ...formData.sslcommerz,
          ...(clearFlags.sslcommerz.clearStorePassword ? { clearStorePassword: true } : {}),
        },
      };
      const saved = await updatePaymentSettings(payload);
      if (saved) {
        isDirtyRef.current = false;
        setIsDirty(false);
        setClearFlags({ bkash: {}, nagad: {}, sslcommerz: {} });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestGateway = async (gateway: PaymentKey) => {
    if (!canEditPayment) {
      showToast('You do not have permission to test payment gateways.', 'error');
      return;
    }
    setTestingGateway(gateway);
    try {
      let payload: any = undefined;
      if (gateway === 'sslcommerz') payload = formData.sslcommerz;
      if (gateway === 'bkash') payload = formData.bkash;
      if (gateway === 'nagad') payload = formData.nagad;
      if (gateway === 'rocket') payload = formData.rocket;
      if (gateway === 'cod') payload = formData.cod;

      const res = await testPaymentGateway(gateway, payload);
      setTestResults((prev) => ({ ...prev, [gateway]: res }));
    } finally {
      setTestingGateway(null);
    }
  };

  const bkashCallbackUrl = getAbsoluteCallbackUrl('/api/payments/bkash/callback');
  const nagadCallbackUrl = getAbsoluteCallbackUrl('/api/payments/nagad/callback');
  const sslIpnUrl = formData.sslcommerz.ipnUrl || getAbsoluteCallbackUrl('/api/payments/sslcommerz/ipn');

  const copyIpnUrl = () => {
    navigator.clipboard.writeText(sslIpnUrl);
    setCopiedIpn(true);
    showToast('SSLCommerz IPN webhook URL copied to clipboard', 'info');
    setTimeout(() => setCopiedIpn(false), 2000);
  };

  const availableZones = useMemo(() => {
    const activeNames = Array.isArray(shippingZones)
      ? shippingZones
          .filter((z) => z && z.isActive !== false && String(z.name || '').trim())
          .map((z) => String(z.name).trim())
      : [];
    const selectedNames = Array.isArray(formData.cod.allowedZones)
      ? formData.cod.allowedZones.map((z) => String(z || '').trim()).filter(Boolean)
      : [];
    const merged = Array.from(new Set([...activeNames, ...selectedNames]));
    return merged.length > 0 ? merged : ['Inside Dhaka', 'Outside Dhaka', 'Dhaka Suburbs'];
  }, [shippingZones, formData.cod.allowedZones]);
  const activeConfig = PAYMENT_CONFIGS[selectedPayment];

  const isPaymentEnabled = (p: PaymentKey): boolean => {
    if (p === 'cod') return Boolean(formData.cod.enabled);
    if (p === 'bkash') return Boolean(formData.bkash.enabled);
    if (p === 'nagad') return Boolean(formData.nagad.enabled);
    if (p === 'rocket') return Boolean(formData.rocket.enabled);
    if (p === 'sslcommerz') return Boolean(formData.sslcommerz.enabled);
    return false;
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <CreditCard className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div>
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug flex items-center gap-2 flex-wrap">
                <span>
                  <span className="block sm:inline">Payment</span>{' '}
                  <span className="block sm:inline">Integration</span>
                </span>
                {(isDirty ||
                  Boolean(
                    clearFlags.bkash.clearAppSecret ||
                    clearFlags.bkash.clearPassword ||
                    clearFlags.nagad.clearPrivateKey ||
                    clearFlags.sslcommerz.clearStorePassword
                  )) &&
                  canEditPayment && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold tracking-normal">
                      Unsaved changes
                    </span>
                  )}
              </h1>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveSettings}
          disabled={isSaving || !canEditPayment}
          className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {(isDirty ||
            Boolean(
              clearFlags.bkash.clearAppSecret ||
              clearFlags.bkash.clearPassword ||
              clearFlags.nagad.clearPrivateKey ||
              clearFlags.sslcommerz.clearStorePassword
            )) &&
            !isSaving && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden="true" />
            )}
          <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
            )}
          </span>
          <span className="inline-flex items-center leading-none">{isSaving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </div>

      {!canEditPayment && (
        <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200/80 rounded-2xl text-xs sm:text-sm text-amber-800">
          <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Read-only view: Your role has permission to inspect payment settings, but <strong className="font-semibold">payments:edit</strong> access is required to save credentials or test gateways.
          </span>
        </div>
      )}

      {loadError && (
        <div className="flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200/80 rounded-2xl text-xs sm:text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Navigation Sub-Tabs - Exact same style as Marketing section */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {PAYMENT_KEYS.map((pk) => {
            const cfg = PAYMENT_CONFIGS[pk];
            const isActive = selectedPayment === pk;
            const isEnabled = isPaymentEnabled(pk);

            return (
              <button
                key={pk}
                type="button"
                onClick={() => handleSelectTab(pk)}
                className={`relative flex items-center justify-center shrink-0 min-w-[100px] sm:min-w-[125px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${
                  isActive
                    ? 'bg-white text-slate-900 z-10'
                    : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/40'
                }`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className={`w-4.5 h-4.5 rounded-md flex items-center justify-center text-[9px] font-bold border shrink-0 ${cfg.badgeStyle}`}>
                    {pk === 'cod' ? <HandCoins className="w-3 h-3 text-emerald-600" /> : cfg.badgeText}
                  </div>
                  <span
                    className={`text-sm text-[14px] font-medium tracking-tight whitespace-nowrap ${
                      isActive ? cfg.activeText : 'text-slate-600'
                    }`}
                  >
                    {cfg.name}
                  </span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isEnabled ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-slate-300'
                    }`}
                    title={isEnabled ? 'Active' : 'Disabled'}
                  />
                </div>

                {/* Smooth horizontal line animation - absolutely positioned at bottom so text NEVER shifts */}
                {isActive && (
                  <div className="absolute bottom-1 left-0 right-0 flex justify-center pointer-events-none">
                    <motion.span
                      key={`accent-line-${pk}`}
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      transition={{
                        duration: 0.35,
                        ease: [0.19, 1, 0.22, 1],
                      }}
                      style={{ originX: 0.5 }}
                      className={`h-[3px] sm:h-[3.5px] w-[58%] sm:w-[64%] max-w-[82px] rounded-full ${cfg.barColor}`}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Payment Setting Cards (Full Width) */}
      <div className="space-y-6 w-full">
        {/* Payment Status & Activation Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold border shadow-2xs ${activeConfig.badgeStyle}`}>
                {selectedPayment === 'cod' ? (
                  <HandCoins className="w-5 h-5 text-emerald-600" />
                ) : (
                  activeConfig.badgeText
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  {activeConfig.name} Integration
                </h3>
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    isPaymentEnabled(selectedPayment)
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isPaymentEnabled(selectedPayment) ? 'Active' : 'Disabled'}
                </span>
              </div>
            </div>

            <label className={`relative inline-flex items-center ${canEditPayment ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
              <input
                type="checkbox"
                name="payment-enabled-toggle"
                disabled={!canEditPayment}
                checked={isPaymentEnabled(selectedPayment)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  updateFormData((prev) => {
                    if (selectedPayment === 'cod') {
                      return { ...prev, cod: { ...prev.cod, enabled: checked } };
                    }
                    if (selectedPayment === 'bkash') {
                      return { ...prev, bkash: { ...prev.bkash, enabled: checked } };
                    }
                    if (selectedPayment === 'nagad') {
                      return { ...prev, nagad: { ...prev.nagad, enabled: checked } };
                    }
                    if (selectedPayment === 'rocket') {
                      return { ...prev, rocket: { ...prev.rocket, enabled: checked } };
                    }
                    if (selectedPayment === 'sslcommerz') {
                      return { ...prev, sslcommerz: { ...prev.sslcommerz, enabled: checked } };
                    }
                    return prev;
                  });
                }}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
            </label>
          </div>
        </div>

        {/* Main Configuration & Credentials Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shadow-2xs">
                <Key className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                Configuration & Credentials
              </h4>
            </div>

          {/* Sandbox Toggle for API gateways */}
          {(selectedPayment === 'bkash' || selectedPayment === 'nagad' || selectedPayment === 'sslcommerz') && (
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-slate-700">Sandbox / Test Mode</span>
              <label className={`relative inline-flex items-center ${canEditPayment ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                <input
                  type="checkbox"
                  name="payment-sandbox-toggle"
                  disabled={!canEditPayment}
                  checked={
                    selectedPayment === 'bkash'
                      ? Boolean(formData.bkash.isSandbox)
                      : selectedPayment === 'nagad'
                      ? Boolean(formData.nagad.isSandbox)
                      : Boolean(formData.sslcommerz.isSandbox)
                  }
                  onChange={(e) => {
                    const checked = e.target.checked;
                    updateFormData((prev) => {
                      if (selectedPayment === 'bkash') {
                        return { ...prev, bkash: { ...prev.bkash, isSandbox: checked } };
                      }
                      if (selectedPayment === 'nagad') {
                        return { ...prev, nagad: { ...prev.nagad, isSandbox: checked } };
                      }
                      if (selectedPayment === 'sslcommerz') {
                        return { ...prev, sslcommerz: { ...prev.sslcommerz, isSandbox: checked } };
                      }
                      return prev;
                    });
                  }}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-amber-500"></div>
              </label>
            </div>
          )}
        </div>

        {/* 1. CASH ON DELIVERY (COD) FIELDS */}
        {selectedPayment === 'cod' && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-2">Allowed Delivery Zones</label>
              <div className="flex flex-wrap gap-2.5">
                {availableZones.map((zone) => {
                  const isChecked = formData.cod.allowedZones.includes(zone);
                  return (
                    <button
                      key={zone}
                      type="button"
                      disabled={!canEditPayment}
                      onClick={() => {
                        const next = isChecked
                          ? formData.cod.allowedZones.filter((z) => z !== zone)
                          : [...formData.cod.allowedZones, zone];
                        updateFormData((prev) => ({ ...prev, cod: { ...prev.cod, allowedZones: next } }));
                      }}
                      className={`px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-medium transition-all flex items-center gap-1.5 ${
                        canEditPayment ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                      } ${
                        isChecked
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <Check className={`w-3.5 h-3.5 ${isChecked ? 'text-emerald-600' : 'text-slate-300'}`} />
                      <span>{zone}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Minimum Order Amount (BDT)</label>
                <input
                  type="number"
                  min={0}
                  max={MAX_COD_LIMIT}
                  name="payment-cod-min-amount"
                  disabled={!canEditPayment}
                  value={formData.cod.minOrderAmount}
                  onChange={(e) =>
                    updateFormData((prev) => ({
                      ...prev,
                      cod: { ...prev.cod, minOrderAmount: Math.max(0, Number(e.target.value) || 0) },
                    }))
                  }
                  className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                  placeholder="0"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Maximum COD Limit (BDT, 0 = Unlimited)</label>
                <input
                  type="number"
                  min={0}
                  max={MAX_COD_LIMIT}
                  name="payment-cod-max-amount"
                  disabled={!canEditPayment}
                  value={formData.cod.maxOrderAmount}
                  onChange={(e) =>
                    updateFormData((prev) => ({
                      ...prev,
                      cod: { ...prev.cod, maxOrderAmount: Math.max(0, Number(e.target.value) || 0) },
                    }))
                  }
                  className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                  placeholder="25000"
                />
              </div>
            </div>

            {/* Advance Delivery Charge Requirement */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="font-bold text-xs sm:text-sm text-slate-800">Require Advance Delivery Charge for COD</h5>
                <label className={`relative inline-flex items-center ${canEditPayment ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                  <input
                    type="checkbox"
                    name="payment-cod-require-advance"
                    disabled={!canEditPayment}
                    checked={formData.cod.requireAdvanceFee}
                    onChange={(e) =>
                      updateFormData((prev) => ({
                        ...prev,
                        cod: { ...prev.cod, requireAdvanceFee: e.target.checked },
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {formData.cod.requireAdvanceFee && (
                <div className="pt-2 border-t border-slate-200/60 flex items-center gap-3">
                  <label className="text-xs sm:text-sm font-semibold text-slate-700 shrink-0">Advance Amount (৳):</label>
                  <input
                    type="number"
                    min={1}
                    max={MAX_ADVANCE_DELIVERY_AMOUNT}
                    name="payment-cod-advance-amount"
                    disabled={!canEditPayment}
                    value={formData.cod.advanceFeeAmount}
                    onChange={(e) =>
                      updateFormData((prev) => ({
                        ...prev,
                        cod: { ...prev.cod, advanceFeeAmount: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="w-32 h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium disabled:bg-slate-50 disabled:text-slate-500"
                    placeholder="120"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. BKASH FIELDS */}
        {selectedPayment === 'bkash' && (
          <div className="space-y-4">
            {/* Mode Switcher */}
            <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl w-fit max-w-full overflow-x-auto">
              <button
                type="button"
                disabled={!canEditPayment}
                onClick={() => updateFormData((prev) => ({ ...prev, bkash: { ...prev.bkash, mode: 'manual' } }))}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                  canEditPayment ? 'cursor-pointer' : ''
                } ${
                  formData.bkash.mode === 'manual'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Personal / Agent (Send Money)
              </button>
              <button
                type="button"
                disabled={!canEditPayment}
                onClick={() => updateFormData((prev) => ({ ...prev, bkash: { ...prev.bkash, mode: 'api' } }))}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                  canEditPayment ? 'cursor-pointer' : ''
                } ${
                  formData.bkash.mode === 'api'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Official Merchant PGW (Checkout API)
              </button>
            </div>

            {formData.bkash.mode === 'manual' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">bKash Wallet Number</label>
                    <input
                      type="text"
                      name="payment-bkash-merchant-number"
                      disabled={!canEditPayment}
                      autoComplete="off"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.bkash.merchantNumber}
                      onChange={(e) =>
                        updateFormData((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, merchantNumber: e.target.value },
                        }))
                      }
                      placeholder="01914575749"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Account Type</label>
                    <select
                      name="payment-bkash-account-type"
                      disabled={!canEditPayment}
                      value={formData.bkash.accountType}
                      onChange={(e) =>
                        updateFormData((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, accountType: e.target.value as any },
                        }))
                      }
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden font-medium text-slate-800 text-sm text-[14px] transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      <option value="personal">Personal Account</option>
                      <option value="merchant">Merchant Account</option>
                      <option value="agent">Agent Account</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Customer Payment Instructions</label>
                  <textarea
                    rows={2}
                    name="payment-bkash-instruction"
                    disabled={!canEditPayment}
                    value={formData.bkash.instruction}
                    onChange={(e) =>
                      updateFormData((prev) => ({
                        ...prev,
                        bkash: { ...prev.bkash, instruction: e.target.value },
                      }))
                    }
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    placeholder="Instructions displayed on checkout page"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">App Key</label>
                    <input
                      type="text"
                      name="payment-bkash-app-key"
                      disabled={!canEditPayment}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.bkash.appKey}
                      onChange={(e) =>
                        updateFormData((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, appKey: e.target.value },
                        }))
                      }
                      placeholder="bKash PGW App Key"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">App Secret</label>
                      <div className="flex items-center gap-2">
                        {canEditPayment && formData.bkash.appSecret && (
                          <button
                            type="button"
                            onClick={() => {
                              updateFormData((prev) => ({
                                ...prev,
                                bkash: { ...prev.bkash, appSecret: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                bkash: { ...prev.bkash, clearAppSecret: true },
                              }));
                            }}
                            className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Clear</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleSecret('bkash_secret')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['bkash_secret'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['bkash_secret'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['bkash_secret'] ? 'text' : 'password'}
                      name="payment-bkash-app-secret"
                      disabled={!canEditPayment}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.bkash.appSecret}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateFormData((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, appSecret: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, clearAppSecret: false },
                        }));
                      }}
                      placeholder="••••••••••••"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">API Username</label>
                    <input
                      type="text"
                      name="payment-bkash-api-username"
                      disabled={!canEditPayment}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.bkash.username}
                      onChange={(e) =>
                        updateFormData((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, username: e.target.value },
                        }))
                      }
                      placeholder="bKash API Username"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">API Password</label>
                      <div className="flex items-center gap-2">
                        {canEditPayment && formData.bkash.password && (
                          <button
                            type="button"
                            onClick={() => {
                              updateFormData((prev) => ({
                                ...prev,
                                bkash: { ...prev.bkash, password: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                bkash: { ...prev.bkash, clearPassword: true },
                              }));
                            }}
                            className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Clear</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleSecret('bkash_pass')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['bkash_pass'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['bkash_pass'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['bkash_pass'] ? 'text' : 'password'}
                      name="payment-bkash-api-password"
                      disabled={!canEditPayment}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.bkash.password}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateFormData((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, password: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          bkash: { ...prev.bkash, clearPassword: false },
                        }));
                      }}
                      placeholder="••••••••••••"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">bKash Callback URL</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(bkashCallbackUrl);
                        showToast('bKash callback URL copied to clipboard', 'info');
                      }}
                      className="text-xs font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 break-all select-all font-mono">
                    {bkashCallbackUrl}
                  </p>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Extra Gateway Surcharge (%)</label>
              <input
                type="number"
                min={0}
                max={MAX_GATEWAY_SURCHARGE_PERCENT}
                name="payment-bkash-extra-fee"
                disabled={!canEditPayment}
                step="0.1"
                value={formData.bkash.extraFeePercent}
                onChange={(e) =>
                  updateFormData((prev) => ({
                    ...prev,
                    bkash: { ...prev.bkash, extraFeePercent: Math.max(0, Math.min(MAX_GATEWAY_SURCHARGE_PERCENT, Number(e.target.value) || 0)) },
                  }))
                }
                placeholder="0"
                className="w-36 h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>
        )}

        {/* 3. NAGAD FIELDS */}
        {selectedPayment === 'nagad' && (
          <div className="space-y-4">
            {/* Mode Switcher */}
            <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl w-fit max-w-full overflow-x-auto">
              <button
                type="button"
                disabled={!canEditPayment}
                onClick={() => updateFormData((prev) => ({ ...prev, nagad: { ...prev.nagad, mode: 'manual' } }))}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                  canEditPayment ? 'cursor-pointer' : ''
                } ${
                  formData.nagad.mode === 'manual'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Personal Send Money (Manual TrxID)
              </button>
              <button
                type="button"
                disabled={!canEditPayment}
                onClick={() => updateFormData((prev) => ({ ...prev, nagad: { ...prev.nagad, mode: 'api' } }))}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                  canEditPayment ? 'cursor-pointer' : ''
                } ${
                  formData.nagad.mode === 'api'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Direct API (Merchant PGW)
              </button>
            </div>

            {formData.nagad.mode === 'manual' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Nagad Wallet Number</label>
                    <input
                      type="text"
                      name="payment-nagad-merchant-number"
                      disabled={!canEditPayment}
                      autoComplete="off"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.nagad.merchantNumber}
                      onChange={(e) =>
                        updateFormData((prev) => ({
                          ...prev,
                          nagad: { ...prev.nagad, merchantNumber: e.target.value },
                        }))
                      }
                      placeholder="01914575749"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Account Type</label>
                    <select
                      name="payment-nagad-account-type"
                      disabled={!canEditPayment}
                      value={formData.nagad.accountType}
                      onChange={(e) =>
                        updateFormData((prev) => ({
                          ...prev,
                          nagad: { ...prev.nagad, accountType: e.target.value as any },
                        }))
                      }
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden font-medium text-slate-800 text-sm text-[14px] transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      <option value="personal">Personal Account</option>
                      <option value="merchant">Merchant Account</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Customer Payment Instructions</label>
                  <textarea
                    rows={2}
                    name="payment-nagad-instruction"
                    disabled={!canEditPayment}
                    value={formData.nagad.instruction}
                    onChange={(e) =>
                      updateFormData((prev) => ({
                        ...prev,
                        nagad: { ...prev.nagad, instruction: e.target.value },
                      }))
                    }
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    placeholder="Instructions displayed on checkout page"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Merchant ID</label>
                  <input
                    type="text"
                    name="payment-nagad-merchant-id"
                    disabled={!canEditPayment}
                    autoComplete="new-password"
                    data-form-type="other"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={formData.nagad.merchantId}
                    onChange={(e) =>
                      updateFormData((prev) => ({
                        ...prev,
                        nagad: { ...prev.nagad, merchantId: e.target.value },
                      }))
                    }
                    placeholder="Nagad Merchant ID"
                    className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">PG Public Key</label>
                  <textarea
                    rows={2}
                    name="payment-nagad-public-key"
                    disabled={!canEditPayment}
                    autoComplete="off"
                    value={formData.nagad.publicKey}
                    onChange={(e) =>
                      updateFormData((prev) => ({
                        ...prev,
                        nagad: { ...prev.nagad, publicKey: e.target.value },
                      }))
                    }
                    placeholder="MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA..."
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm text-[14px] font-semibold text-slate-700">Merchant Private Key</label>
                    <div className="flex items-center gap-2">
                      {canEditPayment && formData.nagad.privateKey && (
                        <button
                          type="button"
                          onClick={() => {
                            updateFormData((prev) => ({
                              ...prev,
                              nagad: { ...prev.nagad, privateKey: '' },
                            }));
                            setClearFlags((prev) => ({
                              ...prev,
                              nagad: { ...prev.nagad, clearPrivateKey: true },
                            }));
                          }}
                          className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleSecret('nagad_private')}
                        className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                      >
                        {showSecrets['nagad_private'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showSecrets['nagad_private'] ? 'Hide' : 'Show'}</span>
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    name="payment-nagad-private-key"
                    disabled={!canEditPayment}
                    autoComplete="new-password"
                    data-form-type="other"
                    value={formData.nagad.privateKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateFormData((prev) => ({
                        ...prev,
                        nagad: { ...prev.nagad, privateKey: val },
                      }));
                      setClearFlags((prev) => ({
                        ...prev,
                        nagad: { ...prev.nagad, clearPrivateKey: false },
                      }));
                    }}
                    placeholder="MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQ..."
                    style={{ WebkitTextSecurity: showSecrets['nagad_private'] ? 'none' : 'disc' } as React.CSSProperties}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all font-mono disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">Nagad Callback URL</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(nagadCallbackUrl);
                        showToast('Nagad callback URL copied to clipboard', 'info');
                      }}
                      className="text-xs font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 break-all select-all font-mono">
                    {nagadCallbackUrl}
                  </p>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Extra Gateway Surcharge (%)</label>
              <input
                type="number"
                min={0}
                max={MAX_GATEWAY_SURCHARGE_PERCENT}
                name="payment-nagad-extra-fee"
                disabled={!canEditPayment}
                step="0.1"
                value={formData.nagad.extraFeePercent}
                onChange={(e) =>
                  updateFormData((prev) => ({
                    ...prev,
                    nagad: { ...prev.nagad, extraFeePercent: Math.max(0, Math.min(MAX_GATEWAY_SURCHARGE_PERCENT, Number(e.target.value) || 0)) },
                  }))
                }
                placeholder="0"
                className="w-36 h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>
        )}

        {/* 4. ROCKET FIELDS */}
        {selectedPayment === 'rocket' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Rocket Wallet Number</label>
                <input
                  type="text"
                  name="payment-rocket-merchant-number"
                  disabled={!canEditPayment}
                  autoComplete="off"
                  data-form-type="other"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={formData.rocket.merchantNumber}
                  onChange={(e) =>
                    updateFormData((prev) => ({
                      ...prev,
                      rocket: { ...prev.rocket, merchantNumber: e.target.value },
                    }))
                  }
                  placeholder="017XXXXXXXX"
                  className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Extra Gateway Surcharge (%)</label>
                <input
                  type="number"
                  min={0}
                  max={MAX_GATEWAY_SURCHARGE_PERCENT}
                  name="payment-rocket-extra-fee"
                  disabled={!canEditPayment}
                  step="0.1"
                  value={formData.rocket.extraFeePercent}
                  onChange={(e) =>
                    updateFormData((prev) => ({
                      ...prev,
                      rocket: { ...prev.rocket, extraFeePercent: Math.max(0, Math.min(MAX_GATEWAY_SURCHARGE_PERCENT, Number(e.target.value) || 0)) },
                    }))
                  }
                  placeholder="0"
                  className="w-36 h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Customer Payment Instructions</label>
              <textarea
                rows={2}
                name="payment-rocket-instruction"
                disabled={!canEditPayment}
                value={formData.rocket.instruction}
                onChange={(e) =>
                  updateFormData((prev) => ({
                    ...prev,
                    rocket: { ...prev.rocket, instruction: e.target.value },
                  }))
                }
                className="w-full p-3 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                placeholder="Instructions displayed on checkout page"
              />
            </div>
          </div>
        )}

        {/* 5. SSLCOMMERZ FIELDS */}
        {selectedPayment === 'sslcommerz' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Store ID</label>
                <input
                  type="text"
                  name="payment-sslcommerz-store-id"
                  disabled={!canEditPayment}
                  autoComplete="new-password"
                  data-form-type="other"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={formData.sslcommerz.storeId}
                  onChange={(e) =>
                    updateFormData((prev) => ({
                      ...prev,
                      sslcommerz: { ...prev.sslcommerz, storeId: e.target.value },
                    }))
                  }
                  placeholder="e.g. uniqdrop_live"
                  className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700">Store Password</label>
                  <div className="flex items-center gap-2">
                    {canEditPayment && formData.sslcommerz.storePassword && (
                      <button
                        type="button"
                        onClick={() => {
                          updateFormData((prev) => ({
                            ...prev,
                            sslcommerz: { ...prev.sslcommerz, storePassword: '' },
                          }));
                          setClearFlags((prev) => ({
                            ...prev,
                            sslcommerz: { ...prev.sslcommerz, clearStorePassword: true },
                          }));
                        }}
                        className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSecret('ssl_pass')}
                      className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                    >
                      {showSecrets['ssl_pass'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showSecrets['ssl_pass'] ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </div>
                <input
                  type={showSecrets['ssl_pass'] ? 'text' : 'password'}
                  name="payment-sslcommerz-store-password"
                  disabled={!canEditPayment}
                  autoComplete="new-password"
                  data-form-type="other"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={formData.sslcommerz.storePassword}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateFormData((prev) => ({
                      ...prev,
                      sslcommerz: { ...prev.sslcommerz, storePassword: val },
                    }));
                    setClearFlags((prev) => ({
                      ...prev,
                      sslcommerz: { ...prev.sslcommerz, clearStorePassword: false },
                    }));
                  }}
                  placeholder="••••••••••••"
                  className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
            </div>

            {/* IPN URL Card */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[14px] font-semibold text-slate-700">IPN Webhook URL</span>
                <button
                  type="button"
                  onClick={copyIpnUrl}
                  className="text-xs sm:text-sm font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                >
                  {copiedIpn ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedIpn ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 break-all select-all font-mono">
                {sslIpnUrl}
              </p>
            </div>

            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Extra Gateway Surcharge (%)</label>
              <input
                type="number"
                min={0}
                max={MAX_GATEWAY_SURCHARGE_PERCENT}
                name="payment-sslcommerz-extra-fee"
                disabled={!canEditPayment}
                step="0.1"
                value={formData.sslcommerz.extraFeePercent}
                onChange={(e) =>
                  updateFormData((prev) => ({
                    ...prev,
                    sslcommerz: { ...prev.sslcommerz, extraFeePercent: Math.max(0, Math.min(MAX_GATEWAY_SURCHARGE_PERCENT, Number(e.target.value) || 0)) },
                  }))
                }
                placeholder="0"
                className="w-36 h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>
        )}

        {/* Action Row: Test Connection & Portal Link */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleTestGateway(selectedPayment)}
              disabled={testingGateway === selectedPayment || !canEditPayment}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {testingGateway === selectedPayment ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5" />
              )}
              <span>Test Connection</span>
            </button>

            {activeConfig.portalUrl && (
              <a
                href={activeConfig.portalUrl}
                target="_blank"
                rel="noreferrer"
                className="text-slate-500 hover:text-slate-800 flex items-center gap-1 text-xs sm:text-sm font-semibold"
              >
                <span>{activeConfig.portalLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {testResults[selectedPayment] && (
            <div
              className={`p-2.5 px-3 rounded-xl text-xs flex items-center gap-2 ${
                testResults[selectedPayment].success
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {testResults[selectedPayment].success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              )}
              <span className="font-medium">{testResults[selectedPayment].message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  </div>
);
};
