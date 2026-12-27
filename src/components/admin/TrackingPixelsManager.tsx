import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Target,
  Activity,
  Globe,
  Database,
  Code,
  Send,
  Copy,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Share2,
  Radio,
  BarChart3,
  Video,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { TrackingSettings } from '../../types';
import { API_BASE_URL, getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { isSuperAdminUser, getRoleHierarchyLevel } from '../../utils/rbac';
import {
  MAX_CUSTOM_SCRIPT_LENGTH,
  validateClientTrackingSettings,
  validateMetaCapiFields,
} from '../../utils/trackingValidation';

type TrackingTab = 'meta' | 'google' | 'tiktok';

interface TrackingPixelsManagerProps {
  initialTab?: string;
}

const TRACKING_TAB_TO_SLUG: Record<TrackingTab, string> = {
  meta: 'facebook',
  google: 'google',
  tiktok: 'tiktok',
};

const SLUG_TO_TRACKING_TAB: Record<string, TrackingTab> = {
  meta: 'meta',
  'meta-suite': 'meta',
  'meta-pixel': 'meta',
  facebook: 'meta',
  pixel: 'meta',
  google: 'google',
  'google-analytics': 'google',
  ga4: 'google',
  gtm: 'google',
  analytics: 'google',
  'tag-manager': 'google',
  tiktok: 'tiktok',
  'tiktok-pixel': 'tiktok',
};

export const TrackingPixelsManager: React.FC<TrackingPixelsManagerProps> = ({ initialTab }) => {
  const {
    trackingSettings,
    updateTrackingSettings,
    testTrackingEvent,
    showToast,
    can,
    adminUser,
  } = useShop();

  const canViewTracking = can('marketing', 'view');
  const canEditTracking = can('marketing', 'edit');
  const fallbackCanEditCustomScripts = Boolean(
    adminUser &&
      (isSuperAdminUser(adminUser) ||
        (getRoleHierarchyLevel(adminUser.role) >= 80 && can('site_settings', 'edit')))
  );
  const [serverCanEditCustomScripts, setServerCanEditCustomScripts] = useState<boolean | null>(null);
  const canEditCustomScripts =
    serverCanEditCustomScripts !== null ? serverCanEditCustomScripts : fallbackCanEditCustomScripts;

  const getTrackingTabFromLocation = (): TrackingTab | null => {
    if (typeof window === 'undefined') return null;
    try {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      const match = pathname.match(/\/uniqdrop-admin\/(?:tracking|pixels|tracking-pixels)\/([^/?#]+)/i);
      if (match && match[1]) {
        const slug = match[1].toLowerCase();
        if (SLUG_TO_TRACKING_TAB[slug]) {
          return SLUG_TO_TRACKING_TAB[slug];
        }
      }

      // Query parameter fallback (?tab=... or ?section=...)
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = (urlParams.get('tab') || urlParams.get('subtab') || urlParams.get('section')) as string | null;
      if (tabParam && SLUG_TO_TRACKING_TAB[tabParam.toLowerCase()]) {
        return SLUG_TO_TRACKING_TAB[tabParam.toLowerCase()];
      }

      // Session storage fallback for page reload
      const sessionTab = sessionStorage.getItem('uniqdrop_tracking_active_tab') as string | null;
      if (sessionTab && SLUG_TO_TRACKING_TAB[sessionTab.toLowerCase()]) {
        return SLUG_TO_TRACKING_TAB[sessionTab.toLowerCase()];
      }
    } catch {}
    return null;
  };

  // TRK-16: Prioritize current URL location over potentially stale initialTab prop from AdminLayout
  const [activeTab, setActiveTab] = useState<TrackingTab>(() => {
    const fromUrl = getTrackingTabFromLocation();
    if (fromUrl) return fromUrl;
    if (initialTab && SLUG_TO_TRACKING_TAB[initialTab.toLowerCase()]) {
      return SLUG_TO_TRACKING_TAB[initialTab.toLowerCase()];
    }
    return 'meta';
  });

  const handleTabChange = (tabId: TrackingTab) => {
    setActiveTab(tabId);
    if (typeof window !== 'undefined') {
      try {
        const slug = TRACKING_TAB_TO_SLUG[tabId] || 'facebook';
        const targetPath = `/uniqdrop-admin/tracking/${slug}`;
        sessionStorage.setItem('uniqdrop_tracking_active_tab', slug);

        const url = new URL(window.location.href);
        url.pathname = targetPath;
        url.searchParams.delete('tab');
        url.searchParams.delete('subtab');
        url.searchParams.delete('section');
        url.searchParams.delete('template');
        url.searchParams.delete('policy');

        if (window.location.pathname.toLowerCase() !== targetPath.toLowerCase() || url.search !== window.location.search) {
          window.history.pushState(
            { adminTab: 'tracking', trackingTab: tabId },
            '',
            url.toString()
          );
        }
      } catch {}
    }
  };

  // Sync tab on browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const tabFromUrl = getTrackingTabFromLocation();
      if (tabFromUrl) {
        setActiveTab(tabFromUrl);
      } else {
        setActiveTab('meta');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Normalize URL on mount: /uniqdrop-admin/tracking -> /uniqdrop-admin/tracking/facebook
  useEffect(() => {
    try {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      const url = new URL(window.location.href);
      let changed = false;

      // Clean template and policy params if present
      if (url.searchParams.has('template')) {
        url.searchParams.delete('template');
        changed = true;
      }
      if (url.searchParams.has('policy')) {
        url.searchParams.delete('policy');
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

      if (
        pathname === '/uniqdrop-admin/tracking' ||
        pathname === '/uniqdrop-admin/pixels' ||
        pathname === '/uniqdrop-admin/tracking-pixels'
      ) {
        const targetSlug = TRACKING_TAB_TO_SLUG[activeTab] || 'facebook';
        url.pathname = `/uniqdrop-admin/tracking/${targetSlug}`;
        changed = true;
      }

      if (changed) {
        window.history.replaceState({ adminTab: 'tracking', trackingTab: activeTab }, '', url.toString());
      }
    } catch {}
  }, [activeTab]);

  // Reset to default 'meta' (facebook) when user clicks Tracking from sidebar
  useEffect(() => {
    const handleReset = () => {
      setActiveTab('meta');
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem('uniqdrop_tracking_active_tab');
          const targetSlug = TRACKING_TAB_TO_SLUG['meta'] || 'facebook';
          const url = new URL(window.location.href);
          url.pathname = `/uniqdrop-admin/tracking/${targetSlug}`;
          url.searchParams.delete('tab');
          url.searchParams.delete('subtab');
          url.searchParams.delete('section');
          url.searchParams.delete('template');
          url.searchParams.delete('policy');
          window.history.replaceState({ adminTab: 'tracking', trackingTab: 'meta' }, '', url.toString());
        } catch {}
      }
    };

    window.addEventListener('tracking-subtab-reset', handleReset);
    return () => {
      window.removeEventListener('tracking-subtab-reset', handleReset);
    };
  }, []);

  const [localSettings, setLocalSettings] = useState<TrackingSettings>({
    metaPixel: {
      enabled: false,
      pixelId: '',
      testEventCode: '',
    },
    metaCapi: {
      enabled: false,
      pixelId: '',
      accessToken: '',
      testEventCode: '',
    },
    tiktokPixel: {
      enabled: false,
      pixelId: '',
    },
    googleAnalytics: {
      enabled: false,
      measurementId: '',
    },
    googleTagManager: {
      enabled: false,
      containerId: '',
    },
    customScripts: {
      headerScript: '',
      footerScript: '',
    },
  });

  const [saving, setSaving] = useState(false);
  const [testingCapi, setTestingCapi] = useState(false);
  const [copiedFeed, setCopiedFeed] = useState<string | null>(null);
  const [showCapiToken, setShowCapiToken] = useState(false);
  // TRK-10: Keep saved masked token separate from the editable input value so typing a new token never collides with "****"
  const [savedCapiTokenMask, setSavedCapiTokenMask] = useState<string>('');
  const [clearCapiToken, setClearCapiToken] = useState(false);
  // TRK-09: Track dirty state so 60s background polling in ShopContext never wipes unsaved admin edits
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);

  const markDirty = () => {
    isDirtyRef.current = true;
    setIsDirty(true);
  };

  const updateLocal = (updater: (prev: TrackingSettings) => TrackingSettings) => {
    markDirty();
    setLocalSettings(updater);
  };

  const hydrateFromServerTracking = (src: TrackingSettings & { canEditCustomScripts?: boolean }) => {
    const tokenMask = (src.metaCapi?.accessToken || '').trim();
    if (typeof src.canEditCustomScripts === 'boolean') {
      setServerCanEditCustomScripts(src.canEditCustomScripts);
    }
    setSavedCapiTokenMask(tokenMask);
    setClearCapiToken(false);
    isDirtyRef.current = false;
    setIsDirty(false);
    setLocalSettings({
      metaPixel: {
        enabled: src.metaPixel?.enabled ?? false,
        pixelId: src.metaPixel?.pixelId || '',
        testEventCode: src.metaPixel?.testEventCode || '',
      },
      metaCapi: {
        enabled: src.metaCapi?.enabled ?? false,
        pixelId: src.metaCapi?.pixelId || '',
        accessToken: '', // Keep input blank until admin explicitly types a replacement token (TRK-10)
        testEventCode: src.metaCapi?.testEventCode || '',
      },
      tiktokPixel: {
        enabled: src.tiktokPixel?.enabled ?? false,
        pixelId: src.tiktokPixel?.pixelId || '',
      },
      googleAnalytics: {
        enabled: src.googleAnalytics?.enabled ?? false,
        measurementId: src.googleAnalytics?.measurementId || '',
      },
      googleTagManager: {
        enabled: src.googleTagManager?.enabled ?? false,
        containerId: src.googleTagManager?.containerId || '',
      },
      customScripts: {
        headerScript: src.customScripts?.headerScript || '',
        footerScript: src.customScripts?.footerScript || '',
      },
    });
  };

  // Sync state from server/context only when admin has no unsaved edits (TRK-09)
  useEffect(() => {
    if (trackingSettings && !isDirtyRef.current) {
      hydrateFromServerTracking(trackingSettings);
    }
  }, [trackingSettings]);

  // Fetch authoritative masked tracking settings on mount so token mask & customScripts permission status are accurate
  useEffect(() => {
    if (!canViewTracking) return;
    let active = true;
    fetch(getApiUrl('/api/tracking-settings'), {
      headers: getAdminAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data === 'object' && data.metaPixel) {
          if (!isDirtyRef.current) {
            hydrateFromServerTracking(data as TrackingSettings & { canEditCustomScripts?: boolean });
          } else if (typeof (data as any).canEditCustomScripts === 'boolean') {
            setServerCanEditCustomScripts((data as any).canEditCustomScripts);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canViewTracking]);

  const validateLocalSettings = (): string | null =>
    validateClientTrackingSettings(localSettings, {
      hasSavedCapiToken: Boolean(savedCapiTokenMask),
      clearCapiToken,
    });

  const buildPayload = (): Partial<TrackingSettings> & { metaCapi: any } => {
    const payload: Partial<TrackingSettings> & { metaCapi: any } = {
      metaPixel: localSettings.metaPixel,
      metaCapi: {
        ...localSettings.metaCapi,
        ...(clearCapiToken ? { clearAccessToken: true } : {}),
      },
      tiktokPixel: localSettings.tiktokPixel,
      googleAnalytics: localSettings.googleAnalytics,
      googleTagManager: localSettings.googleTagManager,
    };
    // TRK-01: Only include customScripts when actor has authorization to edit them
    if (canEditCustomScripts) {
      payload.customScripts = localSettings.customScripts;
    }
    return payload;
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canEditTracking) {
      showToast('You do not have permission to edit tracking settings.', 'error');
      return;
    }
    const validationError = validateLocalSettings();
    if (validationError) {
      showToast(validationError, 'error');
      return;
    }
    setSaving(true);
    try {
      const ok = await updateTrackingSettings(buildPayload());
      if (ok) {
        isDirtyRef.current = false;
        setIsDirty(false);
        setClearCapiToken(false);
        // Re-fetch authoritative masked state so savedCapiTokenMask updates cleanly
        fetch(getApiUrl('/api/tracking-settings'), { headers: getAdminAuthHeaders() })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && typeof data === 'object' && data.metaPixel) {
              hydrateFromServerTracking(data as TrackingSettings & { canEditCustomScripts?: boolean });
            }
          })
          .catch(() => {});
      }
    } finally {
      setSaving(false);
    }
  };

  // TRK-13: Validate & send ONLY Meta CAPI + fallback Meta Pixel ID (never blocked by GA4/GTM/TikTok fields)
  const handleFireTestEvent = async () => {
    if (!canEditTracking) {
      showToast('You do not have permission to dispatch CAPI test events.', 'error');
      return;
    }
    const capiCheck = validateMetaCapiFields({
      enabled: Boolean(localSettings.metaCapi.enabled),
      pixelId: localSettings.metaCapi.pixelId,
      fallbackMetaPixelId: localSettings.metaPixel.pixelId,
      accessToken: localSettings.metaCapi.accessToken,
      testEventCode: localSettings.metaCapi.testEventCode,
      hasExistingSavedToken: Boolean(savedCapiTokenMask),
      clearAccessToken: clearCapiToken,
    });
    if (!capiCheck.valid) {
      showToast(capiCheck.error || 'Invalid Meta CAPI configuration.', 'error');
      return;
    }
    setTestingCapi(true);
    try {
      await testTrackingEvent(
        'PageView',
        {
          source: 'Admin Diagnostics',
          timestamp: new Date().toISOString(),
        },
        {
          metaPixel: {
            enabled: localSettings.metaPixel.enabled,
            pixelId: localSettings.metaPixel.pixelId,
          },
          metaCapi: {
            ...localSettings.metaCapi,
            ...(clearCapiToken ? { clearAccessToken: true } : {}),
          } as any,
        }
      );
    } finally {
      setTestingCapi(false);
    }
  };

  // TRK-18: Support split-origin API_BASE_URL deployments & handle clipboard errors gracefully
  const feedOriginUrl =
    API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'https://uniqdrop.shop');
  const xmlFeedUrl = `${feedOriginUrl}/feed/facebook-catalog.xml`;
  const csvFeedUrl = `${feedOriginUrl}/feed/facebook-catalog.csv`;

  const copyToClipboard = async (text: string, label: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopiedFeed(label);
      setTimeout(() => setCopiedFeed(null), 2000);
      showToast(`Copied ${label} to clipboard!`, 'info');
    } catch {
      showToast(`Could not copy ${label} automatically. Please select and copy manually.`, 'error');
    }
  };

  const metaActive = localSettings.metaPixel.enabled || localSettings.metaCapi.enabled;
  const googleActive = localSettings.googleAnalytics.enabled || localSettings.googleTagManager.enabled;
  const tiktokActive = Boolean(localSettings.tiktokPixel?.enabled);

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <Target className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div>
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug flex items-center gap-2 flex-wrap">
                <span>
                  <span className="block sm:inline">Tracking &</span>{' '}
                  <span className="block sm:inline">Pixels</span>
                </span>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold">
                    Unsaved changes
                  </span>
                )}
              </h1>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleSave()}
          disabled={saving || !canEditTracking}
          className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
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
      </div>

      {!canEditTracking && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-xs sm:text-sm font-medium">
          View-only access: you need <span className="font-semibold">Marketing: Edit</span> permission to modify tracking pixels or send CAPI test events.
        </div>
      )}

      {/* Navigation Sub-Tabs - Exact same style as Marketing section */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {[
            {
              id: 'meta' as const,
              label: 'Facebook (Pixel & CAPI)',
              icon: Globe,
              activeText: 'text-blue-700',
              activeIcon: 'text-blue-600',
              inactiveIcon: 'text-blue-500',
              barColor: 'bg-blue-600',
              badge: metaActive ? 'Active' : undefined,
              badgeColor: 'bg-emerald-500',
            },
            {
              id: 'google' as const,
              label: 'Google (GA4 & GTM)',
              icon: Activity,
              activeText: 'text-amber-700',
              activeIcon: 'text-amber-600',
              inactiveIcon: 'text-amber-500',
              barColor: 'bg-amber-600',
              badge: googleActive ? 'Active' : undefined,
              badgeColor: 'bg-emerald-500',
            },
            {
              id: 'tiktok' as const,
              label: 'TikTok (Pixel)',
              icon: Video,
              activeText: 'text-rose-600',
              activeIcon: 'text-rose-500',
              inactiveIcon: 'text-slate-500',
              barColor: 'bg-rose-500',
              badge: tiktokActive ? 'Active' : undefined,
              badgeColor: 'bg-emerald-500',
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const IconComponent = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`relative flex items-center justify-center shrink-0 min-w-[130px] sm:min-w-[160px] h-[40px] sm:h-[43px] pb-1.5 px-3.5 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${
                  isActive
                    ? 'bg-white text-slate-900 z-10'
                    : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/40'
                }`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <IconComponent
                    className={`w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0 ${
                      isActive ? tab.activeIcon : tab.inactiveIcon
                    }`}
                  />
                  <span
                    className={`text-sm text-[14px] font-medium tracking-tight whitespace-nowrap ${
                      isActive ? tab.activeText : 'text-slate-600'
                    }`}
                  >
                    {tab.label}
                  </span>
                  {tab.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold text-white leading-none ${tab.badgeColor}`}
                    >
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
                      className={`h-[3px] sm:h-[3.5px] w-[58%] sm:w-[64%] max-w-[86px] rounded-full ${tab.barColor}`}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: META SUITE (PIXEL & CONVERSIONS API) */}
      {activeTab === 'meta' && (
        <div className="space-y-6">
          {/* Overview & Quick Diagnostics Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">Facebook (Pixel & CAPI) Overview</h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                      metaActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        metaActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    {metaActive ? 'Tracking Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Dual browser Pixel & server Conversions API (CAPI)</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFireTestEvent}
              disabled={testingCapi || !canEditTracking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed self-start sm:self-auto"
            >
              {testingCapi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{testingCapi ? 'Sending Event...' : 'Send Test Event'}</span>
            </button>
          </div>

          {/* Meta Pixel & Meta CAPI Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Meta Pixel (Browser) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Target className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">Meta Pixel</h4>
                    <p className="text-xs text-slate-500">Browser-side client events</p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditTracking}
                    checked={localSettings.metaPixel.enabled}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        metaPixel: { ...prev.metaPixel, enabled: e.target.checked },
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Meta Pixel ID</label>
                  <input
                    type="text"
                    name="uniqdrop_meta_pixel_id"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    readOnly={!canEditTracking}
                    placeholder="e.g. 123456789012345"
                    value={localSettings.metaPixel.pixelId}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        metaPixel: { ...prev.metaPixel, pixelId: e.target.value.trim() },
                      }))
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-colors shadow-none"
                  />
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs text-slate-600">
                  Verify browser pixel events using the <span className="font-semibold text-slate-800">Meta Pixel Helper</span> Chrome extension or Meta Events Manager &rarr; Test Events. Server-side CAPI test codes are configured in the CAPI card.
                </div>

                {/* Streamlined Events Pill Strip */}
                <div className="pt-2">
                  <span className="text-xs font-semibold text-slate-500 block mb-1.5">Tracked Events</span>
                  <div className="flex flex-wrap gap-1.5">
                    {['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Purchase'].map((evt) => (
                      <span
                        key={evt}
                        className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium text-[11px]"
                      >
                        {evt}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Meta Conversions API (CAPI) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">Conversions API (CAPI)</h4>
                    <p className="text-xs text-slate-500">Server-side deduplicated events</p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditTracking}
                    checked={localSettings.metaCapi.enabled}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        metaCapi: { ...prev.metaCapi, enabled: e.target.checked },
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Dataset / Pixel ID</label>
                  <input
                    type="text"
                    name="uniqdrop_meta_capi_dataset_id"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    readOnly={!canEditTracking}
                    placeholder="Leave blank to use Meta Pixel ID"
                    value={localSettings.metaCapi.pixelId}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        metaCapi: { ...prev.metaCapi, pixelId: e.target.value.trim() },
                      }))
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-colors shadow-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <label className="block text-sm text-[14px] font-semibold text-slate-700">System User Access Token</label>
                      {savedCapiTokenMask && !clearCapiToken && !localSettings.metaCapi.accessToken && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold font-mono">
                          Saved ({savedCapiTokenMask})
                        </span>
                      )}
                      {clearCapiToken && (
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-semibold">
                          Will clear on save
                        </span>
                      )}
                    </div>
                    {canEditTracking && (localSettings.metaCapi.accessToken || savedCapiTokenMask) && !clearCapiToken && (
                      <button
                        type="button"
                        onClick={() => {
                          setClearCapiToken(true);
                          updateLocal((prev) => ({
                            ...prev,
                            metaCapi: { ...prev.metaCapi, accessToken: '' },
                          }));
                        }}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer shrink-0"
                      >
                        Clear Token
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showCapiToken ? 'text' : 'password'}
                      name="uniqdrop_meta_capi_system_token"
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-form-type="other"
                      readOnly={!canEditTracking}
                      placeholder={
                        clearCapiToken
                          ? 'Token marked for removal — paste new EAAB... token or Save Changes'
                          : savedCapiTokenMask
                            ? `Saved (${savedCapiTokenMask}) — paste new EAAB... token to replace`
                            : 'EAAB...'
                      }
                      value={localSettings.metaCapi.accessToken || ''}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        if (val) setClearCapiToken(false);
                        updateLocal((prev) => ({
                          ...prev,
                          metaCapi: { ...prev.metaCapi, accessToken: val },
                        }));
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-colors shadow-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCapiToken(!showCapiToken)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showCapiToken ? 'Hide Token' : 'Show Token'}
                    >
                      {showCapiToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">CAPI Test Event Code (Optional)</label>
                  <input
                    type="text"
                    name="uniqdrop_meta_capi_test_code"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    readOnly={!canEditTracking}
                    placeholder="Leave blank in production (e.g. TEST12345)"
                    value={localSettings.metaCapi.testEventCode || ''}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        metaCapi: { ...prev.metaCapi, testEventCode: e.target.value.trim().toUpperCase() },
                      }))
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium uppercase text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-colors shadow-none"
                  />
                  {localSettings.metaCapi.enabled && Boolean((localSettings.metaCapi.testEventCode || '').trim()) && (
                    <div className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-semibold">Test Mode Active:</strong> Live Purchase CAPI events are currently routed to Meta Test Events and excluded from live Ads Manager attribution. Clear this code after testing.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Meta Commerce Catalog Product Feeds */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">Meta Product Catalog Feeds</h3>
                <p className="text-xs text-slate-500">Live feeds for Facebook Commerce Manager & Instagram Shop</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* XML RSS Feed */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 text-xs sm:text-sm">XML RSS Catalog Feed</span>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-md">Live RSS 2.0</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={xmlFeedUrl}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-700 shadow-none select-all"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(xmlFeedUrl, 'XML Feed URL')}
                    className="p-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors shrink-0 cursor-pointer"
                    title="Copy XML URL"
                  >
                    {copiedFeed === 'XML Feed URL' ? (
                      <Check className="w-4 h-4 text-emerald-200 stroke-[2.5]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href={xmlFeedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl transition-colors shrink-0"
                    title="Open XML Feed"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {/* CSV Feed */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 text-xs sm:text-sm">CSV Product Catalog Feed</span>
                  <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-md">RFC-4180 CSV</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={csvFeedUrl}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-700 shadow-none select-all"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(csvFeedUrl, 'CSV Feed URL')}
                    className="p-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors shrink-0 cursor-pointer"
                    title="Copy CSV URL"
                  >
                    {copiedFeed === 'CSV Feed URL' ? (
                      <Check className="w-4 h-4 text-emerald-200 stroke-[2.5]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href={csvFeedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl transition-colors shrink-0"
                    title="Open CSV Feed"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: GOOGLE ANALYTICS & TAG MANAGER */}
      {activeTab === 'google' && (
        <div className="space-y-6">
          {/* Overview Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">Google (GA4 & GTM) Overview</h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                      googleActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        googleActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    {googleActive ? 'Google Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">GA4 measurement, GTM containers, and custom tracking code</p>
              </div>
            </div>
          </div>

          {/* GA4 & GTM Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Google Analytics 4 (GA4) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">Google Analytics 4 (GA4)</h4>
                    <p className="text-xs text-slate-500">Storefront sessions & e-commerce metrics</p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditTracking}
                    checked={localSettings.googleAnalytics.enabled}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        googleAnalytics: { ...prev.googleAnalytics, enabled: e.target.checked },
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Measurement ID</label>
                  <input
                    type="text"
                    name="uniqdrop_ga4_measurement_id"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    readOnly={!canEditTracking}
                    placeholder="e.g. G-ABC123XYZ"
                    value={localSettings.googleAnalytics.measurementId}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        googleAnalytics: { ...prev.googleAnalytics, measurementId: e.target.value.trim().toUpperCase() },
                      }))
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium uppercase text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/10 transition-colors shadow-none"
                  />
                </div>
              </div>
            </div>

            {/* Google Tag Manager (GTM) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">Google Tag Manager (GTM)</h4>
                    <p className="text-xs text-slate-500">Universal tag container management</p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditTracking}
                    checked={localSettings.googleTagManager.enabled}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        googleTagManager: { ...prev.googleTagManager, enabled: e.target.checked },
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">Container ID</label>
                  <input
                    type="text"
                    name="uniqdrop_gtm_container_id"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    readOnly={!canEditTracking}
                    placeholder="e.g. GTM-XXXXXXX"
                    value={localSettings.googleTagManager.containerId}
                    onChange={(e) =>
                      updateLocal((prev) => ({
                        ...prev,
                        googleTagManager: { ...prev.googleTagManager, containerId: e.target.value.trim().toUpperCase() },
                      }))
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium uppercase text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/10 transition-colors shadow-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Custom Head & Footer Tracking Scripts */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                  <Code className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">Custom Head & Footer Tracking Scripts</h3>
                  <p className="text-xs text-slate-500">Inject additional snippets on storefront pages (Microsoft Clarity, Pinterest, Hotjar, Domain Verification)</p>
                </div>
              </div>
              {!canEditCustomScripts && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold self-start sm:self-auto shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  Admin / Super Admin Only
                </span>
              )}
            </div>

            {!canEditCustomScripts && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  For storefront security, editing raw <span className="font-semibold">Custom Head & Footer Scripts</span> requires <span className="font-semibold">Super Admin</span> or <span className="font-semibold">Admin (Site Settings: Edit)</span> authorization. You can still configure GA4, GTM, Meta, and TikTok IDs above.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700">
                    Header Script <span className="font-mono text-[11px] text-slate-400">(&lt;head&gt;...&lt;/head&gt;)</span>
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {(localSettings.customScripts.headerScript || '').length.toLocaleString()} / {MAX_CUSTOM_SCRIPT_LENGTH.toLocaleString()}
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={MAX_CUSTOM_SCRIPT_LENGTH}
                  readOnly={!canEditTracking || !canEditCustomScripts}
                  value={localSettings.customScripts.headerScript}
                  onChange={(e) =>
                    updateLocal((prev) => ({
                      ...prev,
                      customScripts: { ...prev.customScripts, headerScript: e.target.value },
                    }))
                  }
                  placeholder="<!-- Paste custom header tracking scripts or verification meta tags here -->"
                  className={`w-full border border-slate-200 rounded-xl p-3 text-sm text-[14px] font-medium font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/10 transition-colors shadow-none ${
                    !canEditTracking || !canEditCustomScripts ? 'bg-slate-50 text-slate-500 cursor-not-allowed' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm text-[14px] font-semibold text-slate-700">
                    Footer Script <span className="font-mono text-[11px] text-slate-400">(&lt;body&gt;...&lt;/body&gt;)</span>
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {(localSettings.customScripts.footerScript || '').length.toLocaleString()} / {MAX_CUSTOM_SCRIPT_LENGTH.toLocaleString()}
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={MAX_CUSTOM_SCRIPT_LENGTH}
                  readOnly={!canEditTracking || !canEditCustomScripts}
                  value={localSettings.customScripts.footerScript}
                  onChange={(e) =>
                    updateLocal((prev) => ({
                      ...prev,
                      customScripts: { ...prev.customScripts, footerScript: e.target.value },
                    }))
                  }
                  placeholder="<!-- Paste custom footer tracking scripts or live chat badges here -->"
                  className={`w-full border border-slate-200 rounded-xl p-3 text-sm text-[14px] font-medium font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/10 transition-colors shadow-none ${
                    !canEditTracking || !canEditCustomScripts ? 'bg-slate-50 text-slate-500 cursor-not-allowed' : 'bg-white'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: TIKTOK PIXEL */}
      {activeTab === 'tiktok' && (
        <div className="space-y-6">
          {/* Overview Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shrink-0">
                <Video className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">TikTok (Pixel) Overview</h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                      tiktokActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        tiktokActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    {tiktokActive ? 'Tracking Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Client-side web events & TikTok Ads Manager conversion tracking</p>
              </div>
            </div>
          </div>

          {/* TikTok Pixel Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-none space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <Video className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-slate-900">TikTok Pixel</h4>
                  <p className="text-xs text-slate-500">Official TikTok Events SDK (events.js)</p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEditTracking}
                  checked={localSettings.tiktokPixel?.enabled ?? false}
                  onChange={(e) =>
                    updateLocal((prev) => ({
                      ...prev,
                      tiktokPixel: {
                        pixelId: prev.tiktokPixel?.pixelId || '',
                        enabled: e.target.checked,
                      },
                    }))
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-500"></div>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-sm text-[14px] font-semibold text-slate-700 mb-1.5">TikTok Pixel ID</label>
                <input
                  type="text"
                  name="uniqdrop_tiktok_pixel_id"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  readOnly={!canEditTracking}
                  placeholder="e.g. C123456789012345"
                  value={localSettings.tiktokPixel?.pixelId || ''}
                  onChange={(e) =>
                    updateLocal((prev) => ({
                      ...prev,
                      tiktokPixel: {
                        enabled: prev.tiktokPixel?.enabled ?? false,
                        pixelId: e.target.value.trim(),
                      },
                    }))
                  }
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/10 transition-colors shadow-none"
                />
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs text-slate-600">
                Verify browser events with the <span className="font-semibold text-slate-800">TikTok Pixel Helper</span> Chrome extension or TikTok Events Manager QR test flow.
              </div>
            </div>

            {/* Tracked Events Badge Strip */}
            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-slate-500 block mb-1">Tracked Storefront Events</span>
                <div className="flex flex-wrap gap-1.5">
                  {['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'CompletePayment', 'PlaceAnOrder'].map(
                    (evt) => (
                      <span
                        key={evt}
                        className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium text-[11px]"
                      >
                        {evt}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
