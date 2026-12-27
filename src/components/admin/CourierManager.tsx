import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Truck,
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
  MapPin,
  Lock,
  Trash2,
  Link2,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { CourierSettings } from '../../types';
import { API_BASE_URL, getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import {
  COURIER_DEFAULT_URLS,
  validateEffectiveCourierSettings,
} from '../../utils/courierValidation';

export type CourierKey = 'Steadfast' | 'Pathao' | 'CarryBee' | 'RedX';

export interface CourierManagerProps {
  initialCourier?: CourierKey;
  onSelectCourier?: (courier: CourierKey) => void;
}

interface CourierConfigMeta {
  id: CourierKey;
  name: string;
  fullName: string;
  logo: string;
  portalUrl: string;
  portalLabel: string;
  accentColor: {
    text: string;
    barColor: string;
  };
}

const COURIER_CONFIGS: Record<CourierKey, CourierConfigMeta> = {
  Steadfast: {
    id: 'Steadfast',
    name: 'Steadfast',
    fullName: 'Steadfast Courier',
    logo: '/images/couriers/steadfast-icon.svg',
    portalUrl: 'https://portal.steadfast.com.bd',
    portalLabel: 'Steadfast Merchant Portal',
    accentColor: {
      text: 'text-emerald-700',
      barColor: 'bg-emerald-600',
    },
  },
  Pathao: {
    id: 'Pathao',
    name: 'Pathao',
    fullName: 'Pathao Courier',
    logo: '/images/couriers/pathao-icon.svg',
    portalUrl: 'https://merchant.pathao.com',
    portalLabel: 'Pathao Merchant Portal',
    accentColor: {
      text: 'text-rose-700',
      barColor: 'bg-rose-600',
    },
  },
  CarryBee: {
    id: 'CarryBee',
    name: 'CarryBee',
    fullName: 'CarryBee Courier',
    logo: '/images/couriers/carrybee-logo.png?v=20261104',
    portalUrl: 'https://merchant.carrybee.com',
    portalLabel: 'CarryBee Merchant Portal',
    accentColor: {
      text: 'text-amber-700',
      barColor: 'bg-amber-500',
    },
  },
  RedX: {
    id: 'RedX',
    name: 'RedX',
    fullName: 'RedX Delivery',
    logo: '/images/couriers/redx.svg',
    portalUrl: 'https://redx.com.bd',
    portalLabel: 'RedX Merchant Portal',
    accentColor: {
      text: 'text-rose-700',
      barColor: 'bg-rose-600',
    },
  },
};

const COURIER_KEYS: CourierKey[] = ['Steadfast', 'Pathao', 'CarryBee', 'RedX'];

export const CourierManager: React.FC<CourierManagerProps> = ({
  initialCourier = 'Steadfast',
  onSelectCourier,
}) => {
  const {
    settings,
    updateCourierSettings,
    testCourierConnection,
    showToast,
    can,
  } = useShop();

  const canViewCourier = can('courier', 'view');
  const canEditCourier = can('courier', 'edit');

  const [selectedCourier, setSelectedCourier] = useState<CourierKey>(initialCourier);
  const [isSaving, setIsSaving] = useState(false);
  const [testingCourier, setTestingCourier] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { success: boolean; message: string }>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const isDirtyRef = useRef<boolean>(false);
  const [isDirty, setIsDirty] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const [clearFlags, setClearFlags] = useState<{
    clearWebhookSecret?: boolean;
    steadfast: { clearApiKey?: boolean; clearSecretKey?: boolean };
    pathao: { clearClientId?: boolean; clearClientSecret?: boolean; clearPassword?: boolean };
    carrybee: { clearClientId?: boolean; clearClientSecret?: boolean; clearClientContext?: boolean };
    redx: { clearApiToken?: boolean };
  }>({
    clearWebhookSecret: false,
    steadfast: {},
    pathao: {},
    carrybee: {},
    redx: {},
  });

  // Sync state if initialCourier prop changes
  useEffect(() => {
    if (initialCourier && initialCourier !== selectedCourier) {
      setSelectedCourier(initialCourier);
    }
  }, [initialCourier]);

  // Normalize URL on mount/update if on bare /uniqdrop-admin/courier
  useEffect(() => {
    try {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      if (pathname === '/uniqdrop-admin/courier') {
        const slug = selectedCourier.toLowerCase();
        const targetPath = `/uniqdrop-admin/courier/${slug}`;
        window.history.replaceState({ adminTab: `courier-${slug}` }, '', targetPath);
      }
    } catch { }
  }, [selectedCourier]);

  // Form state for courier settings
  const [formData, setFormDataState] = useState<CourierSettings>(() => {
    const current = settings?.courierSettings;
    return {
      defaultCourier: current?.defaultCourier || 'Steadfast',
      webhookSecret: current?.webhookSecret || '',
      pickupAddress: {
        senderName: current?.pickupAddress?.senderName || 'UniqDrop Logistics',
        senderPhone: current?.pickupAddress?.senderPhone || settings?.phone || '01914575749',
        pickupAddress: current?.pickupAddress?.pickupAddress || settings?.address || 'Kazi Office, 27 Road, Tongi West, Gazipur',
        pickupCity: current?.pickupAddress?.pickupCity || 'Gazipur',
      },
      steadfast: {
        enabled: current?.steadfast?.enabled !== undefined ? Boolean(current.steadfast.enabled) : false,
        apiKey: current?.steadfast?.apiKey || '',
        secretKey: current?.steadfast?.secretKey || '',
        baseUrl: current?.steadfast?.baseUrl || 'https://portal.packzy.com/api/v1',
        isSandbox: current?.steadfast?.isSandbox ?? false,
      },
      pathao: {
        enabled: current?.pathao?.enabled !== undefined ? Boolean(current.pathao.enabled) : false,
        apiKey: current?.pathao?.apiKey || current?.pathao?.clientId || '',
        clientId: current?.pathao?.clientId || current?.pathao?.apiKey || '',
        apiSecret: current?.pathao?.apiSecret || current?.pathao?.clientSecret || '',
        clientSecret: current?.pathao?.clientSecret || current?.pathao?.apiSecret || '',
        username: current?.pathao?.username || '',
        password: current?.pathao?.password || '',
        storeId: current?.pathao?.storeId || '',
        baseUrl: current?.pathao?.baseUrl || '',
        isSandbox: current?.pathao?.isSandbox ?? false,
      },
      carrybee: {
        enabled: current?.carrybee?.enabled !== undefined ? Boolean(current.carrybee.enabled) : false,
        clientId: current?.carrybee?.clientId || '',
        clientSecret: current?.carrybee?.clientSecret || '',
        clientContext: current?.carrybee?.clientContext || '',
        storeId: current?.carrybee?.storeId || '',
        baseUrl: current?.carrybee?.baseUrl || '',
        isSandbox: current?.carrybee?.isSandbox ?? false,
      },
      redx: {
        enabled: current?.redx?.enabled !== undefined ? Boolean(current.redx.enabled) : false,
        apiToken: current?.redx?.apiToken || '',
        pickupStoreId: current?.redx?.pickupStoreId || '',
        baseUrl: current?.redx?.baseUrl || '',
        isSandbox: current?.redx?.isSandbox ?? false,
      },
    };
  });

  // Sync state if settings update from server (never overwrite unsaved local edits: COU-16)
  useEffect(() => {
    if (!settings?.courierSettings || isDirtyRef.current) return;
    const current = settings.courierSettings;
    setFormDataState((prev) => ({
      defaultCourier: current.defaultCourier || prev.defaultCourier || 'Steadfast',
      webhookSecret: current.webhookSecret ?? prev.webhookSecret ?? '',
      pickupAddress: {
        senderName: current.pickupAddress?.senderName ?? prev.pickupAddress.senderName,
        senderPhone: current.pickupAddress?.senderPhone ?? prev.pickupAddress.senderPhone,
        pickupAddress: current.pickupAddress?.pickupAddress ?? prev.pickupAddress.pickupAddress,
        pickupCity: current.pickupAddress?.pickupCity ?? prev.pickupAddress.pickupCity,
      },
      steadfast: {
        enabled: current.steadfast?.enabled !== undefined ? Boolean(current.steadfast.enabled) : prev.steadfast.enabled,
        apiKey: current.steadfast?.apiKey ?? prev.steadfast.apiKey,
        secretKey: current.steadfast?.secretKey ?? prev.steadfast.secretKey,
        baseUrl: current.steadfast?.baseUrl ?? prev.steadfast?.baseUrl ?? 'https://portal.packzy.com/api/v1',
        isSandbox: current.steadfast?.isSandbox ?? prev.steadfast.isSandbox,
      },
      pathao: {
        enabled: current.pathao?.enabled !== undefined ? Boolean(current.pathao.enabled) : prev.pathao.enabled,
        apiKey: current.pathao?.apiKey ?? current.pathao?.clientId ?? prev.pathao.apiKey,
        clientId: current.pathao?.clientId ?? current.pathao?.apiKey ?? prev.pathao.clientId,
        apiSecret: current.pathao?.apiSecret ?? current.pathao?.clientSecret ?? prev.pathao.apiSecret,
        clientSecret: current.pathao?.clientSecret ?? current.pathao?.apiSecret ?? prev.pathao.clientSecret,
        username: current.pathao?.username ?? prev.pathao.username,
        password: current.pathao?.password ?? prev.pathao.password,
        storeId: current.pathao?.storeId ?? prev.pathao.storeId,
        baseUrl: current.pathao?.baseUrl ?? prev.pathao?.baseUrl ?? '',
        isSandbox: current.pathao?.isSandbox ?? prev.pathao.isSandbox,
      },
      carrybee: {
        enabled: current.carrybee?.enabled !== undefined ? Boolean(current.carrybee.enabled) : prev.carrybee.enabled,
        clientId: current.carrybee?.clientId ?? prev.carrybee?.clientId ?? '',
        clientSecret: current.carrybee?.clientSecret ?? prev.carrybee?.clientSecret ?? '',
        clientContext: current.carrybee?.clientContext ?? prev.carrybee?.clientContext ?? '',
        storeId: current.carrybee?.storeId ?? prev.carrybee?.storeId ?? '',
        baseUrl: current.carrybee?.baseUrl ?? prev.carrybee?.baseUrl ?? '',
        isSandbox: current.carrybee?.isSandbox ?? prev.carrybee?.isSandbox ?? false,
      },
      redx: {
        enabled: current.redx?.enabled !== undefined ? Boolean(current.redx.enabled) : prev.redx.enabled,
        apiToken: current.redx?.apiToken ?? prev.redx?.apiToken ?? '',
        pickupStoreId: current.redx?.pickupStoreId ?? prev.redx?.pickupStoreId ?? '',
        baseUrl: current.redx?.baseUrl ?? prev.redx?.baseUrl ?? '',
        isSandbox: current.redx?.isSandbox ?? prev.redx?.isSandbox ?? false,
      },
    }));
  }, [settings?.courierSettings]);

  // Fetch authoritative masked courier settings on mount
  useEffect(() => {
    if (!canViewCourier) return;
    let isCancelled = false;

    const loadCourierSettings = async () => {
      try {
        const res = await fetch(getApiUrl('/api/courier-settings'), {
          headers: getAdminAuthHeaders(),
        });
        if (!res.ok) return;
        const data = await res.json();
        const remote = data?.courierSettings || (data?.steadfast ? data : null);
        if (!remote || isCancelled || isDirtyRef.current) return;

        setFormDataState((prev) => ({
          defaultCourier: remote.defaultCourier || prev.defaultCourier || 'Steadfast',
          webhookSecret: remote.webhookSecret ?? '',
          pickupAddress: {
            senderName: remote.pickupAddress?.senderName ?? prev.pickupAddress.senderName,
            senderPhone: remote.pickupAddress?.senderPhone ?? prev.pickupAddress.senderPhone,
            pickupAddress: remote.pickupAddress?.pickupAddress ?? prev.pickupAddress.pickupAddress,
            pickupCity: remote.pickupAddress?.pickupCity ?? prev.pickupAddress.pickupCity,
          },
          steadfast: {
            enabled: remote.steadfast?.enabled !== undefined ? Boolean(remote.steadfast.enabled) : prev.steadfast.enabled,
            apiKey: remote.steadfast?.apiKey ?? '',
            secretKey: remote.steadfast?.secretKey ?? '',
            baseUrl: remote.steadfast?.baseUrl || prev.steadfast.baseUrl || 'https://portal.packzy.com/api/v1',
            isSandbox: remote.steadfast?.isSandbox ?? prev.steadfast.isSandbox,
          },
          pathao: {
            enabled: remote.pathao?.enabled !== undefined ? Boolean(remote.pathao.enabled) : prev.pathao.enabled,
            apiKey: remote.pathao?.apiKey || remote.pathao?.clientId || '',
            clientId: remote.pathao?.clientId || remote.pathao?.apiKey || '',
            apiSecret: remote.pathao?.apiSecret || remote.pathao?.clientSecret || '',
            clientSecret: remote.pathao?.clientSecret || remote.pathao?.apiSecret || '',
            username: remote.pathao?.username ?? prev.pathao.username,
            password: remote.pathao?.password ?? '',
            storeId: remote.pathao?.storeId ?? prev.pathao.storeId,
            baseUrl: remote.pathao?.baseUrl ?? prev.pathao.baseUrl ?? '',
            isSandbox: remote.pathao?.isSandbox ?? prev.pathao.isSandbox,
          },
          carrybee: {
            enabled: remote.carrybee?.enabled !== undefined ? Boolean(remote.carrybee.enabled) : prev.carrybee.enabled,
            clientId: remote.carrybee?.clientId ?? '',
            clientSecret: remote.carrybee?.clientSecret ?? '',
            clientContext: remote.carrybee?.clientContext ?? '',
            storeId: remote.carrybee?.storeId ?? prev.carrybee.storeId ?? '',
            baseUrl: remote.carrybee?.baseUrl ?? prev.carrybee.baseUrl ?? '',
            isSandbox: remote.carrybee?.isSandbox ?? prev.carrybee.isSandbox ?? false,
          },
          redx: {
            enabled: remote.redx?.enabled !== undefined ? Boolean(remote.redx.enabled) : prev.redx.enabled,
            apiToken: remote.redx?.apiToken ?? '',
            pickupStoreId: remote.redx?.pickupStoreId ?? prev.redx.pickupStoreId ?? '',
            baseUrl: remote.redx?.baseUrl ?? prev.redx.baseUrl ?? '',
            isSandbox: remote.redx?.isSandbox ?? prev.redx.isSandbox ?? false,
          },
        }));
      } catch {
        // Fallback to context settings silently
      }
    };

    loadCourierSettings();
    return () => {
      isCancelled = true;
    };
  }, [canViewCourier]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const setFormData: typeof setFormDataState = (updater) => {
    isDirtyRef.current = true;
    setIsDirty(true);
    setFormDataState(updater);
  };
  const updateFormData = setFormData;

  const isMaskedSecret = (val?: string) => typeof val === 'string' && val.startsWith('****');

  const getAbsoluteWebhookUrl = (providerSlug: string): string => {
    const path = `/api/couriers/webhook/${providerSlug}`;
    if (API_BASE_URL) return getApiUrl(path);
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://uniqdrop.shop';
    return `${origin}${path}`;
  };

  const toggleSecret = (key: string) => setShowSecrets((prev) => ({ ...prev, [key]: !prev[key] }));

  const copyToClipboard = async (text: string, keyName: string) => {
    if (!text || text.startsWith('****')) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(keyName);
      showToast('Copied to clipboard', 'info');
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('Failed to copy to clipboard', 'error');
    }
  };

  const handleSelectTab = (courier: CourierKey) => {
    setSelectedCourier(courier);
    onSelectCourier?.(courier);
    if (typeof window !== 'undefined') {
      try {
        const slug = courier.toLowerCase();
        const targetPath = `/uniqdrop-admin/courier/${slug}`;
        if (window.location.pathname.toLowerCase() !== targetPath.toLowerCase()) {
          window.history.pushState(
            { adminTab: `courier-${slug}` },
            '',
            targetPath
          );
        }
      } catch { }
    }
  };

  const handleSaveSettings = async () => {
    if (!canEditCourier) {
      showToast('You do not have permission to edit courier settings.', 'error');
      return;
    }

    const validation = validateEffectiveCourierSettings(formData, {
      hasSteadfastApiKey: Boolean(formData.steadfast.apiKey?.trim()) && !clearFlags.steadfast.clearApiKey,
      hasSteadfastSecretKey: Boolean(formData.steadfast.secretKey?.trim()) && !clearFlags.steadfast.clearSecretKey,
      hasPathaoClientId: Boolean((formData.pathao.clientId || formData.pathao.apiKey)?.trim()) && !clearFlags.pathao.clearClientId,
      hasPathaoClientSecret: Boolean((formData.pathao.clientSecret || formData.pathao.apiSecret)?.trim()) && !clearFlags.pathao.clearClientSecret,
      hasPathaoPassword: Boolean(formData.pathao.password?.trim()) && !clearFlags.pathao.clearPassword,
      hasCarryBeeClientId: Boolean(formData.carrybee.clientId?.trim()) && !clearFlags.carrybee.clearClientId,
      hasCarryBeeClientSecret: Boolean(formData.carrybee.clientSecret?.trim()) && !clearFlags.carrybee.clearClientSecret,
      hasCarryBeeClientContext: Boolean(formData.carrybee.clientContext?.trim()) && !clearFlags.carrybee.clearClientContext,
      hasRedxApiToken: Boolean(formData.redx.apiToken?.trim()) && !clearFlags.redx.clearApiToken,
    });

    if (!validation.valid) {
      showToast(validation.errors[0]?.message || 'Please fix the validation errors before saving.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload: any = {
        ...formData,
        clearWebhookSecret: Boolean(clearFlags.clearWebhookSecret),
        steadfast: {
          ...formData.steadfast,
          baseUrl: (formData.steadfast.baseUrl || '').trim() || COURIER_DEFAULT_URLS.steadfast.production,
          ...clearFlags.steadfast,
        },
        pathao: { ...formData.pathao, ...clearFlags.pathao },
        carrybee: { ...formData.carrybee, ...clearFlags.carrybee },
        redx: { ...formData.redx, ...clearFlags.redx },
      };
      const saved = await updateCourierSettings(payload);
      if (saved) {
        isDirtyRef.current = false;
        setIsDirty(false);
        setClearFlags({ clearWebhookSecret: false, steadfast: {}, pathao: {}, carrybee: {}, redx: {} });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestCourier = async (courier: CourierKey) => {
    if (!canEditCourier) {
      showToast('You do not have permission to test courier connections.', 'error');
      return;
    }
    setTestingCourier(courier);
    try {
      let credentials: any = {};
      if (courier === 'Steadfast') credentials = { ...formData.steadfast, ...clearFlags.steadfast };
      if (courier === 'Pathao') credentials = { ...formData.pathao, ...clearFlags.pathao };
      if (courier === 'CarryBee') credentials = { ...formData.carrybee, ...clearFlags.carrybee };
      if (courier === 'RedX') credentials = { ...formData.redx, ...clearFlags.redx };

      const res = await testCourierConnection(courier, credentials);
      setTestResults((prev) => ({
        ...prev,
        [courier]: {
          success: res.success,
          message: res.message,
        },
      }));
    } finally {
      setTestingCourier(null);
    }
  };

  const activeConfig = COURIER_CONFIGS[selectedCourier];

  // Helper to check if a courier is enabled
  const isCourierEnabled = (c: CourierKey): boolean => {
    if (c === 'Steadfast') return Boolean(formData.steadfast.enabled);
    if (c === 'Pathao') return Boolean(formData.pathao.enabled);
    if (c === 'CarryBee') return Boolean(formData.carrybee.enabled);
    if (c === 'RedX') return Boolean(formData.redx.enabled);
    return false;
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <Truck className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div>
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug flex items-center gap-2 flex-wrap">
                <span>
                  <span className="block sm:inline">Courier</span>{' '}
                  <span className="block sm:inline">Integration</span>
                </span>
                {(isDirty ||
                  Boolean(
                    clearFlags.clearWebhookSecret ||
                    Object.values(clearFlags.steadfast).some(Boolean) ||
                    Object.values(clearFlags.pathao).some(Boolean) ||
                    Object.values(clearFlags.carrybee).some(Boolean) ||
                    Object.values(clearFlags.redx).some(Boolean)
                  )) &&
                  canEditCourier && (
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
          disabled={isSaving || !canEditCourier}
          className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {(isDirty ||
            Boolean(
              clearFlags.clearWebhookSecret ||
              Object.values(clearFlags.steadfast).some(Boolean) ||
              Object.values(clearFlags.pathao).some(Boolean) ||
              Object.values(clearFlags.carrybee).some(Boolean) ||
              Object.values(clearFlags.redx).some(Boolean)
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

      {!canEditCourier && (
        <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200/80 rounded-2xl text-xs sm:text-sm text-amber-800">
          <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Read-only view: Your role has permission to view courier configuration, but <strong className="font-semibold">courier:edit</strong> access is required to modify credentials or test live connections.
          </span>
        </div>
      )}

      {/* Navigation Sub-Tabs - Exact same style as Marketing section */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {COURIER_KEYS.map((ck) => {
            const cfg = COURIER_CONFIGS[ck];
            const isActive = selectedCourier === ck;
            const isEnabled = isCourierEnabled(ck);

            return (
              <button
                key={ck}
                type="button"
                onClick={() => handleSelectTab(ck)}
                className={`relative flex items-center justify-center shrink-0 min-w-[100px] sm:min-w-[125px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive
                  ? 'bg-white text-slate-900 z-10'
                  : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/40'
                  }`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0 flex items-center justify-center">
                    <img src={cfg.logo} alt={cfg.name} className="w-full h-full object-contain" />
                  </div>
                  <span
                    className={`text-sm text-[14px] font-medium tracking-tight whitespace-nowrap ${isActive ? cfg.accentColor.text : 'text-slate-600'
                      }`}
                  >
                    {cfg.name}
                  </span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isEnabled ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-slate-300'
                      }`}
                    title={isEnabled ? 'Active' : 'Disabled'}
                  />
                </div>

                {/* Smooth horizontal line animation - absolutely positioned at bottom so text NEVER shifts */}
                {isActive && (
                  <div className="absolute bottom-1 left-0 right-0 flex justify-center pointer-events-none">
                    <motion.span
                      key={`accent-line-${ck}`}
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      transition={{
                        duration: 0.35,
                        ease: [0.19, 1, 0.22, 1],
                      }}
                      style={{ originX: 0.5 }}
                      className={`h-[3px] sm:h-[3.5px] w-[58%] sm:w-[64%] max-w-[82px] rounded-full ${cfg.accentColor.barColor}`}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Integration Setting Cards (Full Width) */}
      <div className="space-y-6 w-full">
        {/* Courier Status & Activation Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
                <img
                  src={activeConfig.logo}
                  alt={activeConfig.fullName}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  {selectedCourier} Integration
                </h3>
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${isCourierEnabled(selectedCourier)
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500'
                    }`}
                >
                  {isCourierEnabled(selectedCourier) ? 'Active' : 'Disabled'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-auto flex-wrap">
              <label className={`relative inline-flex items-center ${canEditCourier ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                <input
                  type="checkbox"
                  name="courier-enabled-toggle"
                  disabled={!canEditCourier}
                  checked={isCourierEnabled(selectedCourier)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormData((prev) => {
                      if (selectedCourier === 'Steadfast') {
                        return { ...prev, steadfast: { ...prev.steadfast, enabled: checked } };
                      }
                      if (selectedCourier === 'Pathao') {
                        return { ...prev, pathao: { ...prev.pathao, enabled: checked } };
                      }
                      if (selectedCourier === 'CarryBee') {
                        return { ...prev, carrybee: { ...prev.carrybee, enabled: checked } };
                      }
                      if (selectedCourier === 'RedX') {
                        return { ...prev, redx: { ...prev.redx, enabled: checked } };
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
        </div>

        {/* API Credentials Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shadow-2xs">
                <Key className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                API Credentials
              </h4>
            </div>

            {/* Sandbox Toggle (Only for couriers with official sandbox environments: COU-08) */}
            {selectedCourier !== 'Steadfast' && (
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-700">Test Sandbox</span>
                <label className={`relative inline-flex items-center ${canEditCourier ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                  <input
                    type="checkbox"
                    name="courier-sandbox-toggle"
                    disabled={!canEditCourier}
                    checked={
                      selectedCourier === 'Pathao'
                        ? Boolean(formData.pathao.isSandbox)
                        : selectedCourier === 'CarryBee'
                          ? Boolean(formData.carrybee.isSandbox)
                          : Boolean(formData.redx.isSandbox)
                    }
                    onChange={(e) => {
                      const checked = e.target.checked;
                      updateFormData((prev) => {
                        if (selectedCourier === 'Pathao') {
                          return { ...prev, pathao: { ...prev.pathao, isSandbox: checked } };
                        }
                        if (selectedCourier === 'CarryBee') {
                          return { ...prev, carrybee: { ...prev.carrybee, isSandbox: checked } };
                        }
                        if (selectedCourier === 'RedX') {
                          return { ...prev, redx: { ...prev.redx, isSandbox: checked } };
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

          {/* Courier Specific Input Fields */}
          <div className="space-y-4">
            {/* STEADFAST INPUTS */}
            {selectedCourier === 'Steadfast' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">API Key</label>
                      <div className="flex items-center gap-2">
                        {formData.steadfast.apiKey && !isMaskedSecret(formData.steadfast.apiKey) && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(formData.steadfast.apiKey, 'st_api')}
                            className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer font-medium"
                          >
                            {copiedKey === 'st_api' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedKey === 'st_api' ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                        {canEditCourier && formData.steadfast.apiKey && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                steadfast: { ...prev.steadfast, apiKey: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                steadfast: { ...prev.steadfast, clearApiKey: true },
                              }));
                            }}
                            className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                            title="Clear saved API key"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Clear</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      name="courier-steadfast-api-key"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.steadfast.apiKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          steadfast: { ...prev.steadfast, apiKey: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          steadfast: { ...prev.steadfast, clearApiKey: false },
                        }));
                      }}
                      placeholder="Paste Steadfast API Key"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">Secret Key</label>
                      <div className="flex items-center gap-2">
                        {canEditCourier && formData.steadfast.secretKey && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                steadfast: { ...prev.steadfast, secretKey: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                steadfast: { ...prev.steadfast, clearSecretKey: true },
                              }));
                            }}
                            className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                            title="Clear saved Secret key"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Clear</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleSecret('steadfast_secret')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['steadfast_secret'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['steadfast_secret'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['steadfast_secret'] ? 'text' : 'password'}
                      name="courier-steadfast-secret-key"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.steadfast.secretKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          steadfast: { ...prev.steadfast, secretKey: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          steadfast: { ...prev.steadfast, clearSecretKey: false },
                        }));
                      }}
                      placeholder="••••••••••••"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">
                    Base URL <span className="text-xs font-normal text-slate-400">Advanced</span>
                  </label>
                  <input
                    type="text"
                    name="courier-steadfast-base-url"
                    disabled={!canEditCourier}
                    autoComplete="off"
                    data-form-type="other"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={formData.steadfast.baseUrl ?? ''}
                    onChange={(e) =>
                      updateFormData((prev) => ({
                        ...prev,
                        steadfast: { ...prev.steadfast, baseUrl: e.target.value },
                      }))
                    }
                    placeholder="https://portal.packzy.com/api/v1"
                    className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </>
            )}

            {/* PATHAO INPUTS */}
            {selectedCourier === 'Pathao' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">Client ID</label>
                      <div className="flex items-center gap-2">
                        {formData.pathao.clientId && !isMaskedSecret(formData.pathao.clientId) && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(formData.pathao.clientId || '', 'pt_client')}
                            className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer font-medium"
                          >
                            {copiedKey === 'pt_client' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedKey === 'pt_client' ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                        {canEditCourier && formData.pathao.clientId && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                pathao: { ...prev.pathao, clientId: '', apiKey: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                pathao: { ...prev.pathao, clearClientId: true },
                              }));
                            }}
                            className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Clear</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      name="courier-pathao-client-id"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.pathao.clientId || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, clientId: val, apiKey: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, clearClientId: false },
                        }));
                      }}
                      placeholder="Pathao Client ID"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">Client Secret</label>
                      <div className="flex items-center gap-2">
                        {canEditCourier && (formData.pathao.clientSecret || formData.pathao.apiSecret) && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                pathao: { ...prev.pathao, clientSecret: '', apiSecret: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                pathao: { ...prev.pathao, clearClientSecret: true },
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
                          onClick={() => toggleSecret('pathao_secret')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['pathao_secret'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['pathao_secret'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['pathao_secret'] ? 'text' : 'password'}
                      name="courier-pathao-client-secret"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.pathao.clientSecret || formData.pathao.apiSecret || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, clientSecret: val, apiSecret: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, clearClientSecret: false },
                        }));
                      }}
                      placeholder="••••••••••••"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">API Username</label>
                    <input
                      type="text"
                      name="courier-pathao-username"
                      disabled={!canEditCourier}
                      autoComplete="off"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.pathao.username || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, username: e.target.value },
                        }))
                      }
                      placeholder="merchant@example.com"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">API Password</label>
                      <div className="flex items-center gap-2">
                        {canEditCourier && formData.pathao.password && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                pathao: { ...prev.pathao, password: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                pathao: { ...prev.pathao, clearPassword: true },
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
                          onClick={() => toggleSecret('pathao_pass')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['pathao_pass'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['pathao_pass'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['pathao_pass'] ? 'text' : 'password'}
                      name="courier-pathao-password"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.pathao.password || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, password: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, clearPassword: false },
                        }));
                      }}
                      placeholder="••••••••••••"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Store ID</label>
                    <input
                      type="text"
                      name="courier-pathao-store-id"
                      disabled={!canEditCourier}
                      autoComplete="off"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.pathao.storeId || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          pathao: { ...prev.pathao, storeId: e.target.value },
                        }))
                      }
                      placeholder="e.g. 12345"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              </>
            )}

            {/* CARRYBEE INPUTS */}
            {selectedCourier === 'CarryBee' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">Client ID</label>
                      {canEditCourier && formData.carrybee.clientId && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              carrybee: { ...prev.carrybee, clientId: '' },
                            }));
                            setClearFlags((prev) => ({
                              ...prev,
                              carrybee: { ...prev.carrybee, clearClientId: true },
                            }));
                          }}
                          className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      name="courier-carrybee-client-id"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.carrybee.clientId || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          carrybee: { ...prev.carrybee, clientId: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          carrybee: { ...prev.carrybee, clearClientId: false },
                        }));
                      }}
                      placeholder="CarryBee Client ID"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Pickup Store ID</label>
                    <input
                      type="text"
                      name="courier-carrybee-store-id"
                      disabled={!canEditCourier}
                      autoComplete="off"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.carrybee.storeId || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          carrybee: { ...prev.carrybee, storeId: e.target.value },
                        }))
                      }
                      placeholder="CarryBee Store ID"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">Client Secret</label>
                      <div className="flex items-center gap-2">
                        {canEditCourier && formData.carrybee.clientSecret && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                carrybee: { ...prev.carrybee, clientSecret: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                carrybee: { ...prev.carrybee, clearClientSecret: true },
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
                          onClick={() => toggleSecret('carrybee_secret')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['carrybee_secret'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['carrybee_secret'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['carrybee_secret'] ? 'text' : 'password'}
                      name="courier-carrybee-client-secret"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.carrybee.clientSecret || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          carrybee: { ...prev.carrybee, clientSecret: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          carrybee: { ...prev.carrybee, clearClientSecret: false },
                        }));
                      }}
                      placeholder="••••••••••••"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">Client Context</label>
                      <div className="flex items-center gap-2">
                        {canEditCourier && formData.carrybee.clientContext && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                carrybee: { ...prev.carrybee, clientContext: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                carrybee: { ...prev.carrybee, clearClientContext: true },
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
                          onClick={() => toggleSecret('carrybee_context')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['carrybee_context'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['carrybee_context'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['carrybee_context'] ? 'text' : 'password'}
                      name="courier-carrybee-client-context"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.carrybee.clientContext || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          carrybee: { ...prev.carrybee, clientContext: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          carrybee: { ...prev.carrybee, clearClientContext: false },
                        }));
                      }}
                      placeholder="Context string from CarryBee developer portal"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              </>
            )}

            {/* REDX INPUTS */}
            {selectedCourier === 'RedX' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">API Access Token</label>
                      <div className="flex items-center gap-2">
                        {formData.redx.apiToken && !isMaskedSecret(formData.redx.apiToken) && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(formData.redx.apiToken, 'redx_token')}
                            className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer font-medium"
                          >
                            {copiedKey === 'redx_token' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedKey === 'redx_token' ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                        {canEditCourier && formData.redx.apiToken && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                redx: { ...prev.redx, apiToken: '' },
                              }));
                              setClearFlags((prev) => ({
                                ...prev,
                                redx: { ...prev.redx, clearApiToken: true },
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
                          onClick={() => toggleSecret('redx_secret')}
                          className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                        >
                          {showSecrets['redx_secret'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showSecrets['redx_secret'] ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                    </div>
                    <input
                      type={showSecrets['redx_secret'] ? 'text' : 'password'}
                      name="courier-redx-api-token"
                      disabled={!canEditCourier}
                      autoComplete="new-password"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.redx.apiToken}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          redx: { ...prev.redx, apiToken: val },
                        }));
                        setClearFlags((prev) => ({
                          ...prev,
                          redx: { ...prev.redx, clearApiToken: false },
                        }));
                      }}
                      placeholder="Paste RedX Bearer Token"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Pickup Store ID (Optional)</label>
                    <input
                      type="text"
                      name="courier-redx-pickup-store-id"
                      disabled={!canEditCourier}
                      autoComplete="off"
                      data-form-type="other"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={formData.redx.pickupStoreId || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          redx: { ...prev.redx, pickupStoreId: e.target.value },
                        }))
                      }
                      placeholder="RedX Pickup Store ID"
                      className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Test Connection Button & Result */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleTestCourier(selectedCourier)}
                disabled={testingCourier === selectedCourier || !canEditCourier}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {testingCourier === selectedCourier ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5" />
                )}
                <span>Test Connection</span>
              </button>

              <a
                href={activeConfig.portalUrl}
                target="_blank"
                rel="noreferrer"
                className="text-slate-500 hover:text-slate-800 flex items-center gap-1 text-xs sm:text-sm font-semibold"
              >
                <span>{activeConfig.portalLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {testResults[selectedCourier] && (
              <div
                className={`p-2.5 px-3 rounded-xl text-xs flex items-center gap-2 ${testResults[selectedCourier].success
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
              >
                {testResults[selectedCourier].success ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                )}
                <span className="font-medium">{testResults[selectedCourier].message}</span>
              </div>
            )}
          </div>

          {/* Webhook Callback Setup for Steadfast & Pathao */}
          {(selectedCourier === 'Steadfast' || selectedCourier === 'Pathao') && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
                  <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{selectedCourier} Webhook Callback URL</span>
                </div>
                <span className="text-[11px] text-slate-500">
                  Send <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-700">X-Webhook-Secret</code> or{' '}
                  <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-700">Authorization: Bearer</code>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={getAbsoluteWebhookUrl(selectedCourier.toLowerCase())}
                  className="flex-1 h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-700 select-all outline-hidden"
                />
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard(
                      getAbsoluteWebhookUrl(selectedCourier.toLowerCase()),
                      `webhook_${selectedCourier}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  {copiedKey === `webhook_${selectedCourier}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === `webhook_${selectedCourier}` ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-slate-700">
                    Dedicated Webhook Secret <span className="text-[11px] font-normal text-slate-400">(Encrypted, optional override)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {canEditCourier && (
                      <button
                        type="button"
                        onClick={() => {
                          const bytes = new Uint8Array(24);
                          window.crypto.getRandomValues(bytes);
                          const generated = 'ud_wh_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
                          setFormData((prev) => ({ ...prev, webhookSecret: generated }));
                          setClearFlags((prev) => ({ ...prev, clearWebhookSecret: false }));
                          setShowSecrets((prev) => ({ ...prev, webhook_secret: true }));
                        }}
                        className="text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                      >
                        Generate Secret
                      </button>
                    )}
                    {formData.webhookSecret && !isMaskedSecret(formData.webhookSecret) && (
                      <button
                        type="button"
                        onClick={() => copyToClipboard(formData.webhookSecret || '', 'webhook_secret_copy')}
                        className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer font-medium"
                      >
                        {copiedKey === 'webhook_secret_copy' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === 'webhook_secret_copy' ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                    {canEditCourier && formData.webhookSecret && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, webhookSecret: '' }));
                          setClearFlags((prev) => ({ ...prev, clearWebhookSecret: true }));
                        }}
                        className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSecret('webhook_secret')}
                      className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1 text-xs font-medium"
                    >
                      {showSecrets['webhook_secret'] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showSecrets['webhook_secret'] ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </div>
                <input
                  type={showSecrets['webhook_secret'] ? 'text' : 'password'}
                  name="courier-webhook-secret"
                  disabled={!canEditCourier}
                  autoComplete="new-password"
                  data-form-type="other"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={formData.webhookSecret || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData((prev) => ({ ...prev, webhookSecret: val }));
                    setClearFlags((prev) => ({ ...prev, clearWebhookSecret: false }));
                  }}
                  placeholder="Click Generate Secret or paste custom webhook token"
                  className="w-full h-9 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 placeholder-slate-400 text-xs font-mono transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Warehouse, Default Courier & Pickup Address Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 shadow-2xs">
                <MapPin className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                Warehouse &amp; Default Courier
              </h4>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">Default Courier:</label>
              <select
                name="courier-default-provider"
                disabled={!canEditCourier}
                value={formData.defaultCourier || 'Steadfast'}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    defaultCourier: e.target.value as CourierKey,
                  }))
                }
                className="h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-500 outline-hidden disabled:bg-slate-50 disabled:text-slate-500"
              >
                {COURIER_KEYS.map((ck) => (
                  <option key={ck} value={ck}>
                    {ck}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Sender / Store Name</label>
              <input
                type="text"
                name="courier-pickup-sender-name"
                disabled={!canEditCourier}
                autoComplete="off"
                data-form-type="other"
                data-lpignore="true"
                data-1p-ignore="true"
                value={formData.pickupAddress.senderName}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    pickupAddress: { ...prev.pickupAddress, senderName: e.target.value },
                  }))
                }
                placeholder="UniqDrop Logistics"
                className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Sender Phone Number</label>
              <input
                type="text"
                name="courier-pickup-sender-phone"
                disabled={!canEditCourier}
                autoComplete="off"
                data-form-type="other"
                data-lpignore="true"
                data-1p-ignore="true"
                value={formData.pickupAddress.senderPhone}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    pickupAddress: { ...prev.pickupAddress, senderPhone: e.target.value },
                  }))
                }
                placeholder="01914575749"
                className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Pickup Street Address</label>
              <input
                type="text"
                name="courier-pickup-street"
                disabled={!canEditCourier}
                autoComplete="off"
                data-form-type="other"
                data-lpignore="true"
                data-1p-ignore="true"
                value={formData.pickupAddress.pickupAddress}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    pickupAddress: { ...prev.pickupAddress, pickupAddress: e.target.value },
                  }))
                }
                placeholder="Kazi Office, 27 Road, Tongi West"
                className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Pickup City / District</label>
              <input
                type="text"
                name="courier-pickup-city"
                disabled={!canEditCourier}
                autoComplete="off"
                data-form-type="other"
                data-lpignore="true"
                data-1p-ignore="true"
                value={formData.pickupAddress.pickupCity}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    pickupAddress: { ...prev.pickupAddress, pickupCity: e.target.value },
                  }))
                }
                placeholder="Gazipur"
                className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 outline-hidden text-slate-800 text-sm text-[14px] font-medium transition-all disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
