import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  FileText,
  Check,
  Loader2,
  ShieldCheck,
  Truck,
  RotateCcw,
  RefreshCw,
  Banknote,
  ExternalLink,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { buildDefaultPolicies } from '../../data/defaultPolicies';
import { getApiUrl } from '../../utils/api';
import {
  CanonicalLegalPolicies,
  CanonicalPolicyKey,
  POLICY_MAX_LENGTH,
  sanitizeLegalPoliciesForRead,
  validateLegalPolicies,
} from '../../utils/legalPoliciesValidation';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';

type PolicyKey = CanonicalPolicyKey;

interface PolicyTabConfig {
  key: PolicyKey;
  label: string;
  fullLabel: string;
  tabSlug: string;
  icon: React.ComponentType<{ className?: string }>;
  activeText: string;
  activeIcon: string;
  inactiveIcon: string;
  barColor: string;
}

const POLICY_TABS: PolicyTabConfig[] = [
  {
    key: 'replacementPolicy',
    label: 'Replacement Policy',
    fullLabel: 'Replacement Policy',
    tabSlug: 'replacement-policy',
    icon: RotateCcw,
    activeText: 'text-blue-700',
    activeIcon: 'text-blue-600',
    inactiveIcon: 'text-blue-500',
    barColor: 'bg-blue-600',
  },
  {
    key: 'shippingPolicy',
    label: 'Shipping & Delivery',
    fullLabel: 'Shipping & Delivery Policy',
    tabSlug: 'shipping-delivery',
    icon: Truck,
    activeText: 'text-emerald-700',
    activeIcon: 'text-emerald-600',
    inactiveIcon: 'text-emerald-500',
    barColor: 'bg-emerald-600',
  },
  {
    key: 'privacyPolicy',
    label: 'Privacy Policy',
    fullLabel: 'Privacy Policy',
    tabSlug: 'privacy-policy',
    icon: ShieldCheck,
    activeText: 'text-indigo-700',
    activeIcon: 'text-indigo-600',
    inactiveIcon: 'text-indigo-500',
    barColor: 'bg-indigo-600',
  },
  {
    key: 'termsAndConditions',
    label: 'Terms & Conditions',
    fullLabel: 'Terms & Conditions',
    tabSlug: 'terms-conditions',
    icon: FileText,
    activeText: 'text-slate-800',
    activeIcon: 'text-slate-700',
    inactiveIcon: 'text-slate-500',
    barColor: 'bg-slate-700',
  },
  {
    key: 'refundPolicy',
    label: 'Refund Policy',
    fullLabel: 'Refund Policy',
    tabSlug: 'refund-policy',
    icon: Banknote,
    activeText: 'text-amber-700',
    activeIcon: 'text-amber-600',
    inactiveIcon: 'text-amber-500',
    barColor: 'bg-amber-600',
  },
];

const POLICY_SLUG_MAP: Record<string, PolicyKey> = {
  'replacement-policy': 'replacementPolicy',
  'replacement': 'replacementPolicy',
  'return-refund': 'replacementPolicy',
  'return': 'replacementPolicy',
  'shipping-delivery': 'shippingPolicy',
  'shipping': 'shippingPolicy',
  'delivery': 'shippingPolicy',
  'privacy-policy': 'privacyPolicy',
  'privacy': 'privacyPolicy',
  'terms-conditions': 'termsAndConditions',
  'terms-and-conditions': 'termsAndConditions',
  'terms': 'termsAndConditions',
  'refund-policy': 'refundPolicy',
  'refund': 'refundPolicy',
};

const POLICY_KEY_TO_SLUG: Record<PolicyKey, string> = {
  replacementPolicy: 'replacement-policy',
  shippingPolicy: 'shipping-delivery',
  privacyPolicy: 'privacy-policy',
  termsAndConditions: 'terms-conditions',
  refundPolicy: 'refund-policy',
};

const getPolicyTabFromLocation = (): PolicyKey | null => {
  if (typeof window === 'undefined') return null;
  try {
    const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');

    // Match /uniqdrop-admin/(content/pages|content/policies|pages|policies)/<slug>
    const match = pathname.match(
      /\/uniqdrop-admin\/(?:content\/pages|content\/policies|pages|policies)\/([^/?#]+)/i
    );
    if (match && match[1]) {
      const slug = match[1].toLowerCase();
      if (POLICY_SLUG_MAP[slug]) {
        return POLICY_SLUG_MAP[slug];
      }
    }

    // Direct /uniqdrop-admin/content/<slug> (except banners, about-us, pages)
    const directMatch = pathname.match(/\/uniqdrop-admin\/content\/([^/?#]+)/i);
    if (directMatch && directMatch[1]) {
      const slug = directMatch[1].toLowerCase();
      if (
        slug !== 'pages' &&
        slug !== 'banners' &&
        slug !== 'about-us' &&
        slug !== 'about' &&
        POLICY_SLUG_MAP[slug]
      ) {
        return POLICY_SLUG_MAP[slug];
      }
    }

    // Query parameter fallback (?tab=... or ?policy=...)
    const urlParams = new URLSearchParams(window.location.search);
    const tabParam = (urlParams.get('tab') || urlParams.get('policy')) as string | null;
    if (tabParam && POLICY_SLUG_MAP[tabParam.toLowerCase()]) {
      return POLICY_SLUG_MAP[tabParam.toLowerCase()];
    }

    // SessionStorage fallback
    const sessionTab = sessionStorage.getItem('uniqdrop_content_active_tab') as string | null;
    if (sessionTab && POLICY_SLUG_MAP[sessionTab.toLowerCase()]) {
      return POLICY_SLUG_MAP[sessionTab.toLowerCase()];
    }
  } catch { }
  return null;
};

interface ContentManagerProps {
  initialTab?: string;
}

export const ContentManager: React.FC<ContentManagerProps> = ({ initialTab }) => {
  const { settings, updateLegalPolicies, showToast, can } = useShop();
  const canEdit = can('marketing', 'edit');

  const [selectedPolicy, setSelectedPolicy] = useState<PolicyKey>(() => {
    const fromUrl = getPolicyTabFromLocation();
    if (fromUrl) return fromUrl;
    if (initialTab && POLICY_SLUG_MAP[initialTab.toLowerCase()]) {
      return POLICY_SLUG_MAP[initialTab.toLowerCase()];
    }
    return 'replacementPolicy';
  });

  const handleSelectPolicy = (policyKey: PolicyKey) => {
    setSelectedPolicy(policyKey);
    if (typeof window !== 'undefined') {
      try {
        const slug = POLICY_KEY_TO_SLUG[policyKey] || 'replacement-policy';
        const targetPath = `/uniqdrop-admin/content/pages/${slug}`;
        sessionStorage.setItem('uniqdrop_content_active_tab', slug);

        const url = new URL(window.location.href);
        url.pathname = targetPath;
        url.searchParams.delete('tab');
        url.searchParams.delete('policy');
        url.searchParams.delete('subtab');
        url.searchParams.delete('section');
        url.searchParams.delete('template');

        if (window.location.pathname.toLowerCase() !== targetPath.toLowerCase() || url.search !== window.location.search) {
          window.history.pushState(
            { adminTab: 'content', policyTab: policyKey },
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
      const tabFromUrl = getPolicyTabFromLocation();
      if (tabFromUrl) {
        setSelectedPolicy(tabFromUrl);
      } else {
        setSelectedPolicy('replacementPolicy');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Only sync from initialTab when URL itself does not already specify a policy tab
  useEffect(() => {
    const fromUrl = getPolicyTabFromLocation();
    if (fromUrl) return;
    if (initialTab && POLICY_SLUG_MAP[initialTab.toLowerCase()]) {
      setSelectedPolicy(POLICY_SLUG_MAP[initialTab.toLowerCase()]);
    }
  }, [initialTab]);

  // Normalize URL on mount if on bare /uniqdrop-admin/content/pages or /uniqdrop-admin/content -> /uniqdrop-admin/content/pages/replacement-policy
  useEffect(() => {
    try {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      const url = new URL(window.location.href);
      let changed = false;

      if (url.searchParams.has('template')) {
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

      if (
        pathname === '/uniqdrop-admin/content/pages' ||
        pathname === '/uniqdrop-admin/content' ||
        pathname === '/uniqdrop-admin/pages'
      ) {
        const targetSlug = POLICY_KEY_TO_SLUG[selectedPolicy] || 'replacement-policy';
        url.pathname = `/uniqdrop-admin/content/pages/${targetSlug}`;
        changed = true;
      }

      if (changed) {
        window.history.replaceState({ adminTab: 'content', policyTab: selectedPolicy }, '', url.toString());
      }
    } catch { }
  }, []);

  // Reset to default 'replacementPolicy' when user exits and re-enters Pages & Policies section
  useEffect(() => {
    const handleReset = () => {
      setSelectedPolicy('replacementPolicy');
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem('uniqdrop_content_active_tab');
          const url = new URL(window.location.href);
          url.pathname = '/uniqdrop-admin/content/pages/replacement-policy';
          url.searchParams.delete('tab');
          url.searchParams.delete('policy');
          url.searchParams.delete('subtab');
          url.searchParams.delete('section');
          url.searchParams.delete('template');
          window.history.replaceState({ adminTab: 'content', policyTab: 'replacementPolicy' }, '', url.toString());
        } catch { }
      }
    };

    window.addEventListener('content-subtab-reset', handleReset);
    return () => {
      window.removeEventListener('content-subtab-reset', handleReset);
    };
  }, []);

  // Policy Form State
  const initialPolicies = useMemo<CanonicalLegalPolicies>(
    () => sanitizeLegalPoliciesForRead(settings.legalPolicies),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [policies, setPolicies] = useState<CanonicalLegalPolicies>(initialPolicies);
  const [baseline, setBaseline] = useState<string>(() => JSON.stringify(initialPolicies));
  const [isSaving, setIsSaving] = useState(false);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);

  // Once the admin edits text, background hydration must never overwrite their changes.
  const userEditedRef = useRef(false);
  const hasHydratedPoliciesRef = useRef(false);

  const hydrate = useCallback((raw: unknown) => {
    if (userEditedRef.current) return;
    const normalized = sanitizeLegalPoliciesForRead(raw);
    setPolicies(normalized);
    setBaseline(JSON.stringify(normalized));
  }, []);

  // Fetch latest policies directly from backend API on mount (strict no-store)
  useEffect(() => {
    let isMounted = true;
    fetch(getApiUrl('/api/settings/policies'), { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data && typeof data === 'object' && Object.keys(data).length > 0) {
          hasHydratedPoliciesRef.current = true;
          hydrate(data);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [hydrate]);

  useEffect(() => {
    if (settings.legalPolicies && !hasHydratedPoliciesRef.current) {
      hasHydratedPoliciesRef.current = true;
      hydrate(settings.legalPolicies);
    }
  }, [settings.legalPolicies, hydrate]);

  const isDirty = useMemo(() => JSON.stringify(policies) !== baseline, [policies, baseline]);

  // Warn before leaving with unsaved policy edits
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const handleSavePolicies = async () => {
    if (!canEdit || isSaving) return;

    const validation = validateLegalPolicies(policies, settings.legalPolicies, { requireAll: true });
    if (!validation.valid) {
      const firstErr = validation.errors[0];
      if (firstErr?.field && firstErr.field in POLICY_KEY_TO_SLUG) {
        handleSelectPolicy(firstErr.field as PolicyKey);
      }
      showToast(firstErr?.message || 'Please complete all policy pages before saving.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const ok = await updateLegalPolicies(validation.sanitized);
      if (ok) {
        setPolicies(validation.sanitized);
        setBaseline(JSON.stringify(validation.sanitized));
        userEditedRef.current = false;
      }
    } finally {
      setIsSaving(false);
    }
  };

  const currentTabConfig = POLICY_TABS.find((p) => p.key === selectedPolicy) || POLICY_TABS[0];
  const livePolicyUrl = `/${POLICY_KEY_TO_SLUG[selectedPolicy]}`;
  const currentCharCount = policies[selectedPolicy]?.length || 0;

  return (
    <div className="space-y-6 w-full">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <FileText className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug flex items-center gap-2 flex-wrap">
                <span>
                  <span className="block sm:inline">Pages &</span>{' '}
                  <span className="block sm:inline">Policies</span>
                </span>
                {isDirty && canEdit && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold tracking-normal">
                    Unsaved changes
                  </span>
                )}
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={livePolicyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-[9px] rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            View Page
          </a>
          {canEdit && (
            <button
              type="button"
              onClick={handleSavePolicies}
              disabled={isSaving}
              className="relative inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isDirty && !isSaving && (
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
          )}
        </div>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-800 font-medium">
          You have view-only access to Pages &amp; Policies. Ask an administrator for Marketing edit permission to make changes.
        </div>
      )}

      {/* Navigation Sub-Tabs - Styled exactly like About Us Page tabs */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {POLICY_TABS.map((tab) => {
            const isActive = selectedPolicy === tab.key;
            const IconComponent = tab.icon;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectPolicy(tab.key)}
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
                </div>

                {/* Animated active bar */}
                {isActive && (
                  <div className="absolute bottom-1 left-0 right-0 flex justify-center pointer-events-none">
                    <motion.span
                      key={`accent-line-${tab.key}`}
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

      {/* Full Width Policy Content Editor Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-7 shadow-xs space-y-4 w-full">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h4 className="text-sm sm:text-base font-bold text-slate-900">
            {currentTabConfig.fullLabel}
          </h4>

          {canEdit && (
            <button
              type="button"
              onClick={() => setConfirmRestoreOpen(true)}
              className="text-xs font-semibold text-slate-500 hover:text-blue-600 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Restore Default</span>
            </button>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="block text-sm text-[14px] font-semibold text-slate-700">
              Page Text &amp; Terms
            </label>
            <span className={`text-xs font-medium ${currentCharCount > POLICY_MAX_LENGTH ? 'text-rose-600' : 'text-slate-400'}`}>
              {currentCharCount.toLocaleString()} / {POLICY_MAX_LENGTH.toLocaleString()} chars
            </span>
          </div>
          <textarea
            rows={20}
            readOnly={!canEdit}
            maxLength={POLICY_MAX_LENGTH}
            value={policies[selectedPolicy]}
            onChange={(e) => {
              if (!canEdit) return;
              userEditedRef.current = true;
              const val = e.target.value;
              setPolicies((prev) => ({ ...prev, [selectedPolicy]: val }));
            }}
            className={`w-full border border-slate-200 rounded-2xl p-4 text-sm text-[14px] font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-500 transition-all resize-y ${
              canEdit ? 'bg-white text-slate-800' : 'bg-slate-50 text-slate-500 cursor-not-allowed'
            }`}
            placeholder="Enter policy content..."
          />
        </div>
      </div>

      {/* Restore Default Confirmation Dialog */}
      <AdminConfirmDialog
        isOpen={confirmRestoreOpen}
        onClose={() => setConfirmRestoreOpen(false)}
        onConfirm={() => {
          const defaults = buildDefaultPolicies(settings);
          userEditedRef.current = true;
          setPolicies((prev) => ({
            ...prev,
            [selectedPolicy]: defaults[selectedPolicy],
          }));
          setConfirmRestoreOpen(false);
          showToast(`Restored default ${currentTabConfig.fullLabel} — click Save Changes to publish.`, 'info');
        }}
        title="Restore Default Policy?"
        message={`Reset "${currentTabConfig.fullLabel}" to recommended Bangladeshi e-commerce default content? Unsaved changes in this tab will be replaced.`}
        confirmText="Restore Default"
        variant="warning"
      />
    </div>
  );
};
