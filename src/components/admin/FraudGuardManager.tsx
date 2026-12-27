import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import {
  ShieldAlert,
  ShieldCheck,
  Shield,
  Globe,
  Smartphone,
  Phone,
  Clock,
  Copy,
  Plus,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Loader2,
  ExternalLink,
  Info,
  History,
  Banknote,
  Send,
  Eye,
  EyeOff,
  Lock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  GuardSettings,
  BlockedIp,
  BlockedDevice,
  BlockedPhone,
  FraudLog,
  FraudGuardType,
  DEFAULT_GUARD_SETTINGS,
} from '../../types';
import { useShop } from '../../context/ShopContext';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { normalizeBdPhone, isValidIpAddress, isBlockablePublicIp } from '../../services/fraudGuardService';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';

type FraudGuardSubTab = 'modules' | 'blocklists' | 'logs';
type BlocklistCategory = 'ips' | 'phones' | 'devices';

interface FraudGuardManagerProps {
  isActive?: boolean;
}

const PAGE_SIZE = 15;

export const FraudGuardManager: React.FC<FraudGuardManagerProps> = ({ isActive = true }) => {
  const {
    guardSettings: contextGuardSettings,
    blockedIps: contextBlockedIps = [],
    blockedPhones: contextBlockedPhones = [],
    blockedDevices: contextBlockedDevices = [],
    fraudLogs: contextFraudLogs = [],
    updateGuardSettings,
    testFraudGuardTelegram,
    showToast,
    can,
  } = useShop();

  // Granular RBAC checks aligned with backend enforcement
  const canEditGuard = can('site_settings', 'edit');
  const canManageIpsAndDevices = can('site_settings', 'edit') || can('orders', 'edit');
  const canManagePhones = can('site_settings', 'edit') || can('orders', 'edit') || can('customers', 'edit');
  const canClearLogs = can('site_settings', 'delete') || can('site_settings', 'edit');

  // Local copy of guard settings initialized immediately from context or safe non-secret cache
  const [formData, setFormData] = useState<GuardSettings>(() => {
    if (contextGuardSettings) return contextGuardSettings;
    try {
      const cached = localStorage.getItem('uniqdrop_guard_settings');
      if (cached) {
        const { telegramBotToken: _ignoreToken, ...safeParsed } = JSON.parse(cached) || {};
        return { ...DEFAULT_GUARD_SETTINGS, ...safeParsed, telegramBotToken: '' };
      }
    } catch {}
    return DEFAULT_GUARD_SETTINGS;
  });
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(contextGuardSettings || DEFAULT_GUARD_SETTINGS));
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [showBotToken, setShowBotToken] = useState(false);
  const [serverBlockedAttemptsCount, setServerBlockedAttemptsCount] = useState<number | null>(null);
  const hasFetchedOnceRef = useRef(false);

  // Active view tabs with persistent storage
  const [activeTab, setActiveTab] = useState<FraudGuardSubTab>(() => {
    if (typeof window !== 'undefined') {
      try {
        const hash = window.location.hash.replace(/^#/, '');
        if (hash === 'blocklists' || hash === 'logs' || hash === 'modules') return hash as FraudGuardSubTab;
        const saved = sessionStorage.getItem('uniqdrop_guard_active_subtab');
        if (saved === 'blocklists' || saved === 'logs' || saved === 'modules') return saved as FraudGuardSubTab;
      } catch { }
    }
    return 'modules';
  });

  const [blocklistCategory, setBlocklistCategory] = useState<BlocklistCategory>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = sessionStorage.getItem('uniqdrop_guard_blocklist_cat');
        if (saved === 'ips' || saved === 'phones' || saved === 'devices') return saved as BlocklistCategory;
      } catch { }
    }
    return 'ips';
  });

  const handleSubTabChange = (tab: FraudGuardSubTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('uniqdrop_guard_active_subtab', tab);
        localStorage.removeItem('uniqdrop_guard_active_subtab');
      } catch { }
    }
  };

  const handleCategoryChange = (cat: BlocklistCategory) => {
    setBlocklistCategory(cat);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('uniqdrop_guard_blocklist_cat', cat);
        localStorage.removeItem('uniqdrop_guard_blocklist_cat');
      } catch { }
    }
  };

  // Live Blocklists and Logs loaded immediately from context / localStorage cache (Zero-delay load)
  const [blockedIps, setBlockedIps] = useState<BlockedIp[]>(() => {
    if (contextBlockedIps && contextBlockedIps.length > 0) return contextBlockedIps;
    try {
      const cached = localStorage.getItem('uniqdrop_blocked_ips');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [blockedPhones, setBlockedPhones] = useState<BlockedPhone[]>(() => {
    if (contextBlockedPhones && contextBlockedPhones.length > 0) return contextBlockedPhones;
    try {
      const cached = localStorage.getItem('uniqdrop_blocked_phones');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [blockedDevices, setBlockedDevices] = useState<BlockedDevice[]>(() => {
    if (contextBlockedDevices && contextBlockedDevices.length > 0) return contextBlockedDevices;
    try {
      const cached = localStorage.getItem('uniqdrop_blocked_devices');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [fraudLogs, setFraudLogs] = useState<FraudLog[]>(() => {
    if (contextFraudLogs && contextFraudLogs.length > 0) return contextFraudLogs;
    try {
      const cached = localStorage.getItem('uniqdrop_fraud_logs');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [loadingData, setLoadingData] = useState(false);

  // Search, Filter & Pagination states
  const [blocklistSearch, setBlocklistSearch] = useState('');
  const [blocklistPage, setBlocklistPage] = useState(1);
  const [logSearch, setLogSearch] = useState('');
  const [logTypeFilter, setLogTypeFilter] = useState<string>('all');
  const [logActionFilter, setLogActionFilter] = useState<string>('all');
  const [logsPage, setLogsPage] = useState(1);

  // Add Item Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalInputVal, setModalInputVal] = useState('');
  const [modalReasonVal, setModalReasonVal] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);

  // Confirm Dialog states (replaces native window.confirm)
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<{ category: BlocklistCategory; id: string; label: string } | null>(null);
  const [confirmClearLogsOpen, setConfirmClearLogsOpen] = useState(false);
  const [confirmActionLoading, setConfirmActionLoading] = useState(false);

  const canModifyCurrentBlocklist =
    blocklistCategory === 'phones' ? canManagePhones : canManageIpsAndDevices;

  // Track whether local formData has unsaved edits so background context sync never clobbers user changes
  const isDirtyRef = React.useRef(false);

  // Synchronize initial formData with context (strictly when not dirty, no impure setState inside updater)
  useEffect(() => {
    if (contextGuardSettings && !isDirtyRef.current) {
      const merged: GuardSettings = {
        ...DEFAULT_GUARD_SETTINGS,
        ...contextGuardSettings,
      };
      setFormData(merged);
      setSavedSnapshot(JSON.stringify(merged));
    }
  }, [contextGuardSettings]);

  useEffect(() => {
    if (Array.isArray(contextBlockedIps)) {
      setBlockedIps(contextBlockedIps);
    }
  }, [contextBlockedIps]);

  useEffect(() => {
    if (Array.isArray(contextBlockedPhones)) {
      setBlockedPhones(contextBlockedPhones);
    }
  }, [contextBlockedPhones]);

  useEffect(() => {
    if (Array.isArray(contextBlockedDevices)) {
      setBlockedDevices(contextBlockedDevices);
    }
  }, [contextBlockedDevices]);

  useEffect(() => {
    if (Array.isArray(contextFraudLogs)) {
      setFraudLogs(contextFraudLogs);
    }
  }, [contextFraudLogs]);

  // Reset pagination when search/filter/category changes
  useEffect(() => {
    setBlocklistPage(1);
  }, [blocklistCategory, blocklistSearch]);

  useEffect(() => {
    setLogsPage(1);
  }, [logSearch, logTypeFilter, logActionFilter]);

  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(formData) !== savedSnapshot;
  }, [formData, savedSnapshot]);

  useEffect(() => {
    isDirtyRef.current = hasUnsavedChanges;
    window.dispatchEvent(
      new CustomEvent('uniqdrop_settings_subtab_dirty', {
        detail: { tab: 'fraud-guard', dirty: hasUnsavedChanges && canEditGuard },
      })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('uniqdrop_settings_subtab_dirty', {
          detail: { tab: 'fraud-guard', dirty: false },
        })
      );
    };
  }, [hasUnsavedChanges, canEditGuard]);

  // Warn before unloading page if Fake Order Guard settings have unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges || !canEditGuard) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, canEditGuard]);

  // Fetch all guard data on demand (only when Fraud Guard tab is active or manually refreshed)
  const fetchGuardData = async (isManual = false) => {
    try {
      if (isManual) setLoadingData(true);
      const res = await fetch(getApiUrl('/api/guard/data'), {
        headers: getAdminAuthHeaders(),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          const mergedSettings: GuardSettings = {
            ...DEFAULT_GUARD_SETTINGS,
            ...data.settings,
            telegramBotToken: data.settings.telegramBotToken || '',
            telegramChatId: data.settings.telegramChatId || '',
          };
          setFormData(mergedSettings);
          setSavedSnapshot(JSON.stringify(mergedSettings));
          try {
            const { telegramBotToken: _omitSecret, ...safeCache } = mergedSettings;
            localStorage.setItem('uniqdrop_guard_settings', JSON.stringify(safeCache));
          } catch {}
        }
        if (typeof data.stats?.blockedAttemptsCount === 'number') {
          setServerBlockedAttemptsCount(data.stats.blockedAttemptsCount);
        }
        if (Array.isArray(data.blockedIps)) {
          setBlockedIps(data.blockedIps);
          try { localStorage.setItem('uniqdrop_blocked_ips', JSON.stringify(data.blockedIps)); } catch {}
        }
        if (Array.isArray(data.blockedPhones)) {
          setBlockedPhones(data.blockedPhones);
          try { localStorage.setItem('uniqdrop_blocked_phones', JSON.stringify(data.blockedPhones)); } catch {}
        }
        if (Array.isArray(data.blockedDevices)) {
          setBlockedDevices(data.blockedDevices);
          try { localStorage.setItem('uniqdrop_blocked_devices', JSON.stringify(data.blockedDevices)); } catch {}
        }
        if (Array.isArray(data.recentLogs)) {
          setFraudLogs(data.recentLogs);
          try { localStorage.setItem('uniqdrop_fraud_logs', JSON.stringify(data.recentLogs)); } catch {}
        }
      } else {
        const err = await res.json().catch(() => ({}));
        if (isManual) {
          showToast(err.error || 'Failed to refresh Fake Order Guard data', 'error');
        }
        console.error('Failed to load fraud guard data:', err);
      }
    } catch (err) {
      if (isManual) {
        showToast('Network error refreshing Fake Order Guard data', 'error');
      }
      console.error('Failed to load fraud guard data:', err);
    } finally {
      if (isManual) setLoadingData(false);
    }
  };

  useEffect(() => {
    if (isActive && !hasFetchedOnceRef.current) {
      hasFetchedOnceRef.current = true;
      fetchGuardData(false);
    }
  }, [isActive]);

  // Update setting fields in local form state (persisted when the unified Save Changes button is clicked)
  const handleToggle = (key: keyof GuardSettings) => {
    if (!canEditGuard) return;
    setFormData((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleNumberChange = (key: keyof GuardSettings, val: number) => {
    if (!canEditGuard) return;
    setFormData((prev) => ({ ...prev, [key]: val }));
  };

  const handleStringChange = (key: keyof GuardSettings, val: string) => {
    if (!canEditGuard) return;
    setFormData((prev) => ({ ...prev, [key]: val }));
  };

  const handleTestTelegramAlert = async () => {
    if (!canEditGuard) {
      showToast('You do not have permission to test Telegram alerts.', 'error');
      return;
    }
    setTestingTelegram(true);
    try {
      await testFraudGuardTelegram({
        botToken: formData.telegramBotToken,
        chatId: formData.telegramChatId,
      });
    } finally {
      setTestingTelegram(false);
    }
  };

  // Explicit Save Changes handler (triggered by SettingsManager unified top Save Guard button)
  const [savingSettings, setSavingSettings] = useState(false);
  const handleSaveGuardSettings = async () => {
    if (!canEditGuard) {
      showToast('Read-only access: you do not have permission to modify Fake Order Guard settings.', 'error');
      return;
    }
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      const ok = await updateGuardSettings(formData, false);
      if (ok) {
        isDirtyRef.current = false;
        setSavedSnapshot(JSON.stringify(formData));
        // Refresh masked token/metadata from server cleanly
        await fetchGuardData(false);
      }
    } catch {
      showToast('Error saving guard settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // Listen for global save changes button from SettingsManager header
  useEffect(() => {
    const handleGlobalSave = (e: Event) => {
      const customEvt = e as CustomEvent<{ onComplete?: () => void }>;
      handleSaveGuardSettings().finally(() => {
        if (customEvt.detail && typeof customEvt.detail.onComplete === 'function') {
          customEvt.detail.onComplete();
        }
      });
    };
    window.addEventListener('uniqdrop_save_guard_settings', handleGlobalSave);
    return () => {
      window.removeEventListener('uniqdrop_save_guard_settings', handleGlobalSave);
    };
  }, [formData, canEditGuard]);

  // Count active guards
  const activeGuardsCount = useMemo(() => {
    let count = 0;
    if (formData.ipBlockEnabled) count++;
    if (formData.phoneBlacklistEnabled) count++;
    if (formData.fakeNumberDetectionEnabled) count++;
    if (formData.deviceFingerprintBlockEnabled) count++;
    if (formData.velocityLimitEnabled) count++;
    if (formData.duplicateOrderDetectionEnabled) count++;
    if (formData.customerHistoryCheckEnabled) count++;
    if (formData.codLimitForNewCustomersEnabled) count++;
    if (formData.telegramAlertsEnabled) count++;
    return count;
  }, [formData]);

  // Blocked attempts stats (prefer authoritative total from server stats)
  const blockedAttemptsCount = useMemo(() => {
    if (serverBlockedAttemptsCount !== null) return serverBlockedAttemptsCount;
    return fraudLogs.filter((l) => l.action === 'blocked').length;
  }, [serverBlockedAttemptsCount, fraudLogs]);

  // Blocklist deletion (confirmed via AdminConfirmDialog)
  const executeDeleteEntry = async () => {
    if (!pendingDeleteEntry) return;
    const { category, id } = pendingDeleteEntry;
    const allowed = category === 'phones' ? canManagePhones : canManageIpsAndDevices;
    if (!allowed) {
      showToast('You do not have permission to modify this blocklist.', 'error');
      setPendingDeleteEntry(null);
      return;
    }

    setConfirmActionLoading(true);
    try {
      const endpoint =
        category === 'ips'
          ? `/api/guard/blocked-ips/${encodeURIComponent(id)}`
          : category === 'phones'
            ? `/api/guard/blocked-phones/${encodeURIComponent(id)}`
            : `/api/guard/blocked-devices/${encodeURIComponent(id)}`;

      const res = await fetch(getApiUrl(endpoint), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });

      if (res.ok) {
        if (category === 'ips') {
          setBlockedIps((prev) => {
            const next = prev.filter((i) => i.id !== id && i.ipAddress !== id);
            try { localStorage.setItem('uniqdrop_blocked_ips', JSON.stringify(next)); } catch {}
            return next;
          });
        }
        if (category === 'phones') {
          setBlockedPhones((prev) => {
            const next = prev.filter((p) => p.id !== id && p.phone !== id && normalizeBdPhone(p.phone) !== normalizeBdPhone(id));
            try { localStorage.setItem('uniqdrop_blocked_phones', JSON.stringify(next)); } catch {}
            return next;
          });
        }
        if (category === 'devices') {
          setBlockedDevices((prev) => {
            const next = prev.filter((d) => d.id !== id && d.fingerprintHash !== id);
            try { localStorage.setItem('uniqdrop_blocked_devices', JSON.stringify(next)); } catch {}
            return next;
          });
        }
        showToast('Blocklist entry removed successfully', 'success');
        setPendingDeleteEntry(null);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to remove entry', 'error');
      }
    } catch {
      showToast('Network error removing entry', 'error');
    } finally {
      setConfirmActionLoading(false);
    }
  };

  // Add Item to Blocklist
  const handleAddEntry = async (e?: React.FormEvent | React.SyntheticEvent) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();

    if (!canModifyCurrentBlocklist) {
      showToast('You do not have permission to add entries to this blocklist.', 'error');
      return;
    }

    const rawVal = modalInputVal.trim();
    if (!rawVal) {
      showToast('Please enter a valid value', 'error');
      return;
    }

    // Strict client-side validations matching backend rules
    if (blocklistCategory === 'phones') {
      const normalizedPhone = normalizeBdPhone(rawVal);
      if (!normalizedPhone || !/^01[3-9]\d{8}$/.test(normalizedPhone)) {
        showToast('Please enter a valid 11-digit Bangladeshi mobile number (013–019)', 'error');
        return;
      }
    } else if (blocklistCategory === 'ips') {
      const cleanIp = rawVal.replace(/^::ffff:/, '').trim();
      if (!isValidIpAddress(cleanIp)) {
        showToast('Please enter a valid IPv4 or IPv6 address (e.g. 103.114.162.25)', 'error');
        return;
      }
      if (!isBlockablePublicIp(cleanIp)) {
        showToast('Loopback or local IP addresses (e.g. 127.0.0.1, ::1) cannot be blocked', 'error');
        return;
      }
    } else if (blocklistCategory === 'devices') {
      if (rawVal.length < 8 || rawVal.length > 128 || !/^[A-Za-z0-9_.-]+$/.test(rawVal)) {
        showToast('Device fingerprint hash must be 8–128 alphanumeric characters', 'error');
        return;
      }
    }

    const cleanReason = modalReasonVal.trim().slice(0, 300) || 'Flagged by Admin';
    setModalSubmitting(true);
    try {
      let endpoint = '';
      let body: any = {};

      if (blocklistCategory === 'ips') {
        endpoint = '/api/guard/blocked-ips';
        body = { ipAddress: rawVal.replace(/^::ffff:/, '').trim(), reason: cleanReason };
      } else if (blocklistCategory === 'phones') {
        endpoint = '/api/guard/blocked-phones';
        body = { phone: normalizeBdPhone(rawVal), reason: cleanReason };
      } else {
        endpoint = '/api/guard/blocked-devices';
        body = { fingerprintHash: rawVal, reason: cleanReason };
      }

      const res = await fetch(getApiUrl(endpoint), {
        method: 'POST',
        headers: getAdminAuthHeaders({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const data = await res.json();
        if (blocklistCategory === 'ips' && data.entry) {
          setBlockedIps((prev) => {
            const next = [data.entry, ...prev.filter((i) => i.id !== data.entry.id && i.ipAddress !== data.entry.ipAddress)];
            try { localStorage.setItem('uniqdrop_blocked_ips', JSON.stringify(next)); } catch {}
            return next;
          });
        }
        if (blocklistCategory === 'phones' && data.entry) {
          setBlockedPhones((prev) => {
            const next = [data.entry, ...prev.filter((p) => p.id !== data.entry.id && p.phone !== data.entry.phone)];
            try { localStorage.setItem('uniqdrop_blocked_phones', JSON.stringify(next)); } catch {}
            return next;
          });
        }
        if (blocklistCategory === 'devices' && data.entry) {
          setBlockedDevices((prev) => {
            const next = [data.entry, ...prev.filter((d) => d.id !== data.entry.id && d.fingerprintHash !== data.entry.fingerprintHash)];
            try { localStorage.setItem('uniqdrop_blocked_devices', JSON.stringify(next)); } catch {}
            return next;
          });
        }

        showToast('Successfully added to blocklist', 'success');
        setIsAddModalOpen(false);
        setModalInputVal('');
        setModalReasonVal('');
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to add entry', 'error');
      }
    } catch {
      showToast('Network error adding entry', 'error');
    } finally {
      setModalSubmitting(false);
    }
  };

  // Clear All Logs (confirmed via AdminConfirmDialog)
  const executeClearLogs = async () => {
    if (!canClearLogs) {
      showToast('You do not have permission to clear Fraud Guard logs.', 'error');
      setConfirmClearLogsOpen(false);
      return;
    }

    setConfirmActionLoading(true);
    try {
      const res = await fetch(getApiUrl('/api/guard/logs'), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        setFraudLogs([]);
        setServerBlockedAttemptsCount(0);
        try { localStorage.setItem('uniqdrop_fraud_logs', JSON.stringify([])); } catch {}
        showToast('Fraud logs cleared successfully', 'success');
        setConfirmClearLogsOpen(false);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to clear logs', 'error');
      }
    } catch {
      showToast('Network error clearing logs', 'error');
    } finally {
      setConfirmActionLoading(false);
    }
  };

  // Filtered blocklist items
  const filteredIps = useMemo(() => {
    const q = blocklistSearch.toLowerCase().trim();
    if (!q) return blockedIps;
    return blockedIps.filter(
      (i) => ((i.ipAddress || '').toLowerCase().includes(q)) || ((i.reason || '').toLowerCase().includes(q))
    );
  }, [blockedIps, blocklistSearch]);

  const filteredPhones = useMemo(() => {
    const q = blocklistSearch.toLowerCase().trim();
    if (!q) return blockedPhones;
    return blockedPhones.filter(
      (p) => ((p.phone || '').toLowerCase().includes(q)) || ((p.reason || '').toLowerCase().includes(q))
    );
  }, [blockedPhones, blocklistSearch]);

  const filteredDevices = useMemo(() => {
    const q = blocklistSearch.toLowerCase().trim();
    if (!q) return blockedDevices;
    return blockedDevices.filter(
      (d) =>
        ((d.fingerprintHash || '').toLowerCase().includes(q)) ||
        ((d.reason || '').toLowerCase().includes(q)) ||
        ((d.deviceInfo || '').toLowerCase().includes(q))
    );
  }, [blockedDevices, blocklistSearch]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    let result = fraudLogs;
    if (logTypeFilter !== 'all') {
      result = result.filter((l) => l.guardType === logTypeFilter);
    }
    if (logActionFilter !== 'all') {
      result = result.filter((l) => l.action === logActionFilter);
    }
    if (logSearch.trim()) {
      const q = logSearch.toLowerCase().trim();
      result = result.filter(
        (l) =>
          ((l.reason || '').toLowerCase().includes(q)) ||
          ((l.maskedPhone || '').includes(q)) ||
          ((l.orderId || '').toLowerCase().includes(q))
      );
    }
    return result;
  }, [fraudLogs, logTypeFilter, logActionFilter, logSearch]);

  const getGuardTypeBadge = (type: FraudGuardType | string) => {
    switch (type) {
      case 'ip_block':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <Globe className="w-3 h-3" /> IP Block
          </span>
        );
      case 'phone_blacklist':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <Phone className="w-3 h-3" /> Phone Blacklist
          </span>
        );
      case 'fake_number':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <AlertTriangle className="w-3 h-3" /> Fake Number
          </span>
        );
      case 'device_block':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            <Smartphone className="w-3 h-3" /> Device Block
          </span>
        );
      case 'velocity_limit':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
            <Clock className="w-3 h-3" /> Velocity Limit
          </span>
        );
      case 'duplicate_order':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">
            <Copy className="w-3 h-3" /> Duplicate Order
          </span>
        );
      case 'customer_history':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <History className="w-3 h-3" /> Customer History
          </span>
        );
      case 'cod_limit_new_customer':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Banknote className="w-3 h-3" /> COD Limit
          </span>
        );
      case 'system_failsafe':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
            <Info className="w-3 h-3" /> Failsafe Review
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
            {type}
          </span>
        );
    }
  };

  // Paginated slices for Blocklists & Fraud Logs
  const activeBlocklistTotal =
    blocklistCategory === 'ips'
      ? filteredIps.length
      : blocklistCategory === 'phones'
        ? filteredPhones.length
        : filteredDevices.length;
  const blocklistTotalPages = Math.max(1, Math.ceil(activeBlocklistTotal / PAGE_SIZE));
  const safeBlocklistPage = Math.min(blocklistPage, blocklistTotalPages);
  const pagedIps = useMemo(() => filteredIps.slice((safeBlocklistPage - 1) * PAGE_SIZE, safeBlocklistPage * PAGE_SIZE), [filteredIps, safeBlocklistPage]);
  const pagedPhones = useMemo(() => filteredPhones.slice((safeBlocklistPage - 1) * PAGE_SIZE, safeBlocklistPage * PAGE_SIZE), [filteredPhones, safeBlocklistPage]);
  const pagedDevices = useMemo(() => filteredDevices.slice((safeBlocklistPage - 1) * PAGE_SIZE, safeBlocklistPage * PAGE_SIZE), [filteredDevices, safeBlocklistPage]);

  const logsTotalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safeLogsPage = Math.min(logsPage, logsTotalPages);
  const pagedLogs = useMemo(() => filteredLogs.slice((safeLogsPage - 1) * PAGE_SIZE, safeLogsPage * PAGE_SIZE), [filteredLogs, safeLogsPage]);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* READ-ONLY RBAC BANNER */}
      {!canEditGuard && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs sm:text-sm font-medium">
          <Lock className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Read-only access: You can inspect Fake Order Guard rules and audit logs, but modifying guard rules requires Site Settings edit permission.</span>
        </div>
      )}

      {/* MASTER ON/OFF STATUS CARD */}
      <div
        className={`p-4 sm:p-6 rounded-2xl border transition-all ${formData.isEnabled
          ? 'bg-gradient-to-r from-emerald-50/90 via-emerald-50/40 to-white border-emerald-200/90 shadow-xs'
          : 'bg-gradient-to-r from-slate-50 via-slate-50/50 to-white border-slate-200 text-slate-600'
          }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${formData.isEnabled
                ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
            >
              {formData.isEnabled ? (
                <ShieldCheck className="w-6 h-6 text-emerald-600" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">
                  Fake Order Guard
                </h3>
                {formData.isEnabled && (
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                )}
              </div>
              <p className="text-sm text-[14px] text-slate-500 mt-1">
                {formData.isEnabled
                  ? 'Real-time protection against fake and suspicious orders.'
                  : 'Protection is paused. Orders will bypass fraud filtering.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto flex-wrap">
            {hasUnsavedChanges && canEditGuard && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Unsaved changes
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchGuardData(true)}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-sm text-[14px] font-normal transition-all hover:border-slate-300 disabled:opacity-50 cursor-pointer active:scale-95 shrink-0"
              title="Refresh guard data and blocked attempts"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loadingData ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden sm:inline">{loadingData ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <span className="text-sm text-[14px] font-semibold text-slate-600 tracking-wide">
              {formData.isEnabled ? 'Guard Active' : 'Guard Off'}
            </span>
            <label className={`relative inline-flex items-center select-none ${canEditGuard ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
              <input
                type="checkbox"
                checked={formData.isEnabled}
                disabled={!canEditGuard}
                onChange={() => handleToggle('isEnabled')}
                className="sr-only peer"
              />
              <div className="w-14 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[4px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-emerald-600 shadow-inner"></div>
            </label>
          </div>
        </div>
      </div>

      {/* 3. 4 STAT CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Stat 1: Blocked IPs */}
        <div
          onClick={() => {
            handleSubTabChange('blocklists');
            handleCategoryChange('ips');
          }}
          className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
              <Globe className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">
                {blockedIps.length}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">Blocked IPs</div>
            </div>
          </div>
        </div>

        {/* Stat 2: Blocked Devices */}
        <div
          onClick={() => {
            handleSubTabChange('blocklists');
            handleCategoryChange('devices');
          }}
          className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
              <Smartphone className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">
                {blockedDevices.length}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">Blocked Devices</div>
            </div>
          </div>
        </div>

        {/* Stat 3: Blocked Phones */}
        <div
          onClick={() => {
            handleSubTabChange('blocklists');
            handleCategoryChange('phones');
          }}
          className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
              <Phone className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">
                {blockedPhones.length}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">Blocked Phones</div>
            </div>
          </div>
        </div>

        {/* Stat 4: Blocked Attempts */}
        <div
          onClick={() => handleSubTabChange('logs')}
          className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
              <ShieldAlert className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[23px] sm:text-2xl font-bold text-slate-900 leading-none">
                {blockedAttemptsCount}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-1 leading-tight">Blocked Attempts</div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. SUB-NAVIGATION TABS - Exact Marketing section button design */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {[
            {
              id: 'modules' as const,
              label: 'Guard Modules',
              icon: Shield,
              activeText: 'text-blue-700',
              activeIcon: 'text-blue-600',
              inactiveIcon: 'text-blue-500',
              barColor: 'bg-blue-600',
              badge: activeGuardsCount,
            },
            {
              id: 'blocklists' as const,
              label: 'Blocklists',
              icon: XCircle,
              activeText: 'text-rose-700',
              activeIcon: 'text-rose-600',
              inactiveIcon: 'text-rose-500',
              barColor: 'bg-rose-600',
              badge: blockedIps.length + blockedPhones.length + blockedDevices.length,
            },
            {
              id: 'logs' as const,
              label: 'Blocked Attempts Log',
              icon: Clock,
              activeText: 'text-amber-700',
              activeIcon: 'text-amber-600',
              inactiveIcon: 'text-amber-500',
              barColor: 'bg-amber-600',
              badge: blockedAttemptsCount > 0 ? blockedAttemptsCount : undefined,
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const IconComponent = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSubTabChange(tab.id)}
                className={`relative flex items-center justify-center shrink-0 min-w-[110px] sm:min-w-[130px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive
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
                    className={`text-sm text-[14px] font-normal tracking-tight whitespace-nowrap ${isActive ? tab.activeText : 'text-slate-600'
                      }`}
                  >
                    {tab.label}
                  </span>
                  {tab.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${isActive ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600'
                        }`}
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
                      className={`h-[3px] sm:h-[3.5px] w-[58%] sm:w-[64%] max-w-[82px] rounded-full ${tab.barColor}`}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. TAB 1: GUARD MODULES CONFIGURATION */}
      {activeTab === 'modules' && (
        <fieldset disabled={!canEditGuard} className="space-y-4 disabled:opacity-75 border-0 p-0 m-0 min-w-0">
          <div className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500 px-1">
            Guard Modules & Security Rules
          </div>

          {/* Module 1: IP Address Block */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">IP Address Block</h4>
                    <span className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded-full border border-emerald-200">
                      Recommended
                    </span>
                  </div>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    Blocks checkout requests immediately if the client IP appears in your blocked list.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.ipBlockEnabled}
                  onChange={() => handleToggle('ipBlockEnabled')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {/* Nested Option: Auto-block IP on order cancel */}
            <div className="mt-3 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 flex items-center justify-between gap-4">
              <div>
                <span className="text-sm text-[14px] font-medium text-slate-800 block">
                  Auto-block IP on order cancel
                </span>
                <span className="text-xs sm:text-sm text-slate-500 block mt-0.5">
                  Automatically adds customer IP address to blocklist when an admin cancels an order.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.autoBlockIpOnCancel}
                  onChange={() => handleToggle('autoBlockIpOnCancel')}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
          </div>

          {/* Module 2: Device Fingerprint Block */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs flex items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">Device Fingerprint Block</h4>
                <p className="text-sm text-[14px] text-slate-500 mt-1">
                  Blocks orders from specific browser/hardware fingerprints even if customer changes IP or uses VPN.
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={formData.deviceFingerprintBlockEnabled}
                onChange={() => handleToggle('deviceFingerprintBlockEnabled')}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>

          {/* Module 3: BD Phone Blacklist */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs flex items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">BD Phone Blacklist</h4>
                <p className="text-sm text-[14px] text-slate-500 mt-1">
                  Permanently blocks specific fraudulent Bangladeshi phone numbers regardless of number formatting variations.
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={formData.phoneBlacklistEnabled}
                onChange={() => handleToggle('phoneBlacklistEnabled')}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>

          {/* Module 4: Fake BD Number Detection */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">Fake BD Number Detection</h4>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    Rejects invalid prefixes (outside 013–019), non-11-digit lengths, and repeated dummy patterns (e.g. 01777777777).
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.fakeNumberDetectionEnabled}
                  onChange={() => handleToggle('fakeNumberDetectionEnabled')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {/* Badges Preview for Allowed vs Rejected */}
            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Rule Definition & Visual Validation
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {/* Allowed pills */}
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded-md border border-emerald-200/80">
                  ✓ 013x (Skitto)
                </span>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded-md border border-emerald-200/80">
                  ✓ 014x (Banglalink)
                </span>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded-md border border-emerald-200/80">
                  ✓ 015x (Teletalk)
                </span>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded-md border border-emerald-200/80">
                  ✓ 016x (Airtel)
                </span>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded-md border border-emerald-200/80">
                  ✓ 017x (GP)
                </span>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded-md border border-emerald-200/80">
                  ✓ 018x (Robi)
                </span>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded-md border border-emerald-200/80">
                  ✓ 019x (Banglalink)
                </span>

                {/* Rejected pills */}
                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 font-semibold rounded-md border border-rose-200/80">
                  ✕ 011x (Defunct)
                </span>
                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 font-semibold rounded-md border border-rose-200/80">
                  ✕ 012x (Unassigned)
                </span>
                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 font-semibold rounded-md border border-rose-200/80">
                  ✕ Foreign numbers
                </span>
                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 font-semibold rounded-md border border-rose-200/80">
                  ✕ Repeated digits (01777777777)
                </span>
              </div>
            </div>
          </div>

          {/* Module 5: Velocity Limit */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">Velocity Limit (Spam Throttling)</h4>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    Restricts order frequency per customer IP, device, or phone within a rolling time window.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.velocityLimitEnabled}
                  onChange={() => handleToggle('velocityLimitEnabled')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {formData.velocityLimitEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Max Orders Allowed
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={formData.velocityMaxOrders || 3}
                    onChange={(e) => handleNumberChange('velocityMaxOrders', parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    e.g. 3 orders before temporary throttle
                  </span>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Time Window (Minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={formData.velocityWindowMinutes || 15}
                    onChange={(e) => handleNumberChange('velocityWindowMinutes', parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Rolling minutes (e.g. 15 minutes)
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Module 6: Duplicate Order Detection */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                  <Copy className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">Duplicate Order Detection</h4>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    Prevents duplicate submissions for the same product using the same phone number within a set time.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.duplicateOrderDetectionEnabled}
                  onChange={() => handleToggle('duplicateOrderDetectionEnabled')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {formData.duplicateOrderDetectionEnabled && (
              <div className="pt-2 border-t border-slate-100 max-w-sm">
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Duplicate Window (Hours)
                </label>
                <input
                  type="number"
                  min="1"
                  max="168"
                  value={formData.duplicateWindowHours || 24}
                  onChange={(e) => handleNumberChange('duplicateWindowHours', parseInt(e.target.value, 10) || 1)}
                  className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Checks if same phone ordered the same product within this many hours
                </span>
              </div>
            )}
          </div>

          {/* Module 7: Customer History Check */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">Customer History Check</h4>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    Analyzes customer's past orders by phone number. If cancelled or returned orders exceed threshold, triggers review or advance payment.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.customerHistoryCheckEnabled}
                  onChange={() => handleToggle('customerHistoryCheckEnabled')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {formData.customerHistoryCheckEnabled && (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Past Cancelled / Returned Threshold
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={formData.customerHistoryThreshold || 2}
                    onChange={(e) => handleNumberChange('customerHistoryThreshold', parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Trigger rule when customer has this many past cancelled or returned orders (default: 2)
                  </span>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Action on Exceeded Threshold
                  </label>
                  <select
                    value={formData.customerHistoryAction || 'needs_review'}
                    onChange={(e) => handleStringChange('customerHistoryAction', e.target.value as any)}
                    className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 cursor-pointer"
                  >
                    <option value="needs_review">Needs Review (Hold order for admin verification)</option>
                    <option value="require_advance">Require Advance Payment (Flag for advance delivery charge)</option>
                    <option value="block">Block Order (Directly reject order submission)</option>
                  </select>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Flags the order in Admin Order Details to collect advance delivery fee before parcel dispatch.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Module 8: COD Limit for New Customers */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">COD Limit for New Customers</h4>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    A phone with no previous delivered order is considered a new customer. Caps maximum Cash on Delivery amount to prevent high-value fake orders. Returning customers are exempt.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.codLimitForNewCustomersEnabled}
                  onChange={() => handleToggle('codLimitForNewCustomersEnabled')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {formData.codLimitForNewCustomersEnabled && (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Max COD Amount (৳ BDT)
                  </label>
                  <input
                    type="number"
                    min="100"
                    step="100"
                    value={formData.maxCodAmountForNewCustomers || 2000}
                    onChange={(e) => handleNumberChange('maxCodAmountForNewCustomers', parseInt(e.target.value, 10) || 2000)}
                    className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Orders exceeding this COD value will trigger action (default: ৳2,000)
                  </span>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Action for New Customer Exceeding Limit
                  </label>
                  <select
                    value={formData.codLimitAction || 'needs_review'}
                    onChange={(e) => handleStringChange('codLimitAction', e.target.value as any)}
                    className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 cursor-pointer"
                  >
                    <option value="needs_review">Needs Review (Hold order for admin verification)</option>
                    <option value="require_advance">Require Advance Payment (Flag for advance delivery charge)</option>
                    <option value="block">Block Order (Directly reject order submission)</option>
                  </select>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Returning customers with at least 1 delivered order are automatically exempt
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Module 9: Telegram Fraud Alert & Real-time Notification */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">Real-time Telegram Alerts</h4>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    Dispatches instant rich notifications to your Telegram channel for any order marked "Needs Review" or flagged by fraud rules.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={formData.telegramAlertsEnabled}
                  onChange={() => handleToggle('telegramAlertsEnabled')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {formData.telegramAlertsEnabled && (
              <div className="pt-3 border-t border-slate-100 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Bot Token */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-sm text-[14px] font-medium text-slate-700">
                        Telegram Bot Token
                      </label>
                      {formData.hasTelegramBotToken && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Encrypted on server
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showBotToken ? 'text' : 'password'}
                        placeholder={formData.hasTelegramBotToken ? 'Token saved (enter new token to replace)' : 'e.g. 7123456789:AAH...'}
                        value={formData.telegramBotToken || ''}
                        onChange={(e) => setFormData((prev) => ({ ...prev, telegramBotToken: e.target.value }))}
                        onBlur={(e) => handleStringChange('telegramBotToken', e.target.value)}
                        className="w-full pl-3.5 pr-10 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowBotToken((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        title={showBotToken ? 'Hide Bot Token' : 'Reveal Bot Token'}
                      >
                        {showBotToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Encrypted with AES-256-GCM on the server; falls back to Marketing Bot Token if left blank
                    </span>
                  </div>

                  {/* Chat ID */}
                  <div>
                    <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                      Telegram Chat ID / Channel ID
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. -100123456789 or 987654321"
                      value={formData.telegramChatId || ''}
                      onChange={(e) => setFormData((prev) => ({ ...prev, telegramChatId: e.target.value }))}
                      onBlur={(e) => handleStringChange('telegramChatId', e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 font-mono"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Target chat or group receiving high-priority fraud notifications
                    </span>
                  </div>
                </div>

                {/* Send Test Alert Button */}
                <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                  <p className="text-[11px] text-slate-500">
                    Verify connectivity by sending a simulated "Needs Review" alert to Telegram now:
                  </p>
                  <button
                    type="button"
                    onClick={handleTestTelegramAlert}
                    disabled={testingTelegram || !canEditGuard}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-normal text-sm text-[14px] rounded-xl flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                  >
                    {testingTelegram ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending Test...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Test Alert</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </fieldset>
      )}

      {/* 6. TAB 2: BLOCKLISTS MANAGEMENT */}
      {activeTab === 'blocklists' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Sub-selector */}
            <div className="inline-flex p-1 bg-slate-100 rounded-xl text-[12px] font-bold overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => handleCategoryChange('ips')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer text-[12px] shrink-0 ${blocklistCategory === 'ips' ? 'bg-white text-slate-900' : 'text-slate-600'
                  }`}
              >
                Blocked IPs ({blockedIps.length})
              </button>
              <button
                type="button"
                onClick={() => handleCategoryChange('phones')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer text-[12px] shrink-0 ${blocklistCategory === 'phones' ? 'bg-white text-slate-900' : 'text-slate-600'
                  }`}
              >
                Blocked Phones ({blockedPhones.length})
              </button>
              <button
                type="button"
                onClick={() => handleCategoryChange('devices')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer text-[12px] shrink-0 ${blocklistCategory === 'devices' ? 'bg-white text-slate-900' : 'text-slate-600'
                  }`}
              >
                Blocked Devices ({blockedDevices.length})
              </button>
            </div>

            {/* Search & Add Button */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search blocklist..."
                  value={blocklistSearch}
                  onChange={(e) => setBlocklistSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
                />
              </div>

              {canModifyCurrentBlocklist && (
                <button
                  type="button"
                  onClick={() => {
                    setModalInputVal('');
                    setModalReasonVal('');
                    setIsAddModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-normal text-sm text-[14px] rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Add {blocklistCategory === 'ips' ? 'IP' : blocklistCategory === 'phones' ? 'Phone' : 'Device'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[830px] text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[12px]">
                    <th className="py-3.5 px-5 text-[12px] min-w-[190px] whitespace-nowrap">
                      {blocklistCategory === 'ips'
                        ? 'IP Address'
                        : blocklistCategory === 'phones'
                          ? 'Phone Number'
                          : 'Fingerprint Hash'}
                    </th>
                    <th className="py-3.5 px-5 text-[12px] min-w-[250px]">Reason / Notes</th>
                    <th className="py-3.5 px-5 text-[12px] min-w-[170px] whitespace-nowrap">Date Added</th>
                    <th className="py-3.5 px-5 text-[12px] min-w-[130px] whitespace-nowrap">Added By</th>
                    <th className="py-3.5 px-5 text-right text-[12px] min-w-[90px] whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700 text-[12px]">
                  {blocklistCategory === 'ips' &&
                    (pagedIps.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-[12px]">
                          No blocked IP addresses found.
                        </td>
                      </tr>
                    ) : (
                      pagedIps.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/50">
                          <td className="py-3.5 px-5 font-mono font-bold text-slate-900 text-[12px] whitespace-nowrap min-w-[190px]">
                            {item.ipAddress}
                          </td>
                          <td className="py-3.5 px-5 text-slate-600 text-[12px] min-w-[250px] leading-relaxed">{item.reason}</td>
                          <td className="py-3.5 px-5 text-slate-400 text-[12px] whitespace-nowrap min-w-[170px]">
                            {new Date(item.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-5 text-slate-500 text-[12px] whitespace-nowrap min-w-[130px]">{item.createdBy || 'Admin'}</td>
                          <td className="py-3.5 px-5 text-right text-[12px] whitespace-nowrap min-w-[90px]">
                            {canManageIpsAndDevices ? (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteEntry({ category: 'ips', id: item.id, label: item.ipAddress })}
                                className="text-rose-600 hover:text-rose-800 p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                                title="Unblock IP"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Read-only</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ))}

                  {blocklistCategory === 'phones' &&
                    (pagedPhones.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-[12px]">
                          No blocked phone numbers found.
                        </td>
                      </tr>
                    ) : (
                      pagedPhones.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/50">
                          <td className="py-3.5 px-5 font-mono font-bold text-slate-900 text-[12px] whitespace-nowrap min-w-[190px]">
                            {item.phone}
                          </td>
                          <td className="py-3.5 px-5 text-slate-600 text-[12px] min-w-[250px] leading-relaxed">{item.reason}</td>
                          <td className="py-3.5 px-5 text-slate-400 text-[12px] whitespace-nowrap min-w-[170px]">
                            {new Date(item.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-5 text-slate-500 text-[12px] whitespace-nowrap min-w-[130px]">{item.createdBy || 'Admin'}</td>
                          <td className="py-3.5 px-5 text-right text-[12px] whitespace-nowrap min-w-[90px]">
                            {canManagePhones ? (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteEntry({ category: 'phones', id: item.id, label: item.phone })}
                                className="text-rose-600 hover:text-rose-800 p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                                title="Unblock Phone"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Read-only</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ))}

                  {blocklistCategory === 'devices' &&
                    (pagedDevices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-[12px]">
                          No blocked device fingerprints found.
                        </td>
                      </tr>
                    ) : (
                      pagedDevices.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/50">
                          <td className="py-3.5 px-5 font-mono font-bold text-slate-900 truncate max-w-[200px] text-[12px] whitespace-nowrap min-w-[190px]" title={item.fingerprintHash}>
                            {item.fingerprintHash}
                          </td>
                          <td className="py-3.5 px-5 text-slate-600 text-[12px] min-w-[250px] leading-relaxed">{item.reason}</td>
                          <td className="py-3.5 px-5 text-slate-400 text-[12px] whitespace-nowrap min-w-[170px]">
                            {new Date(item.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-5 text-slate-500 text-[12px] whitespace-nowrap min-w-[130px]">{item.createdBy || 'Admin'}</td>
                          <td className="py-3.5 px-5 text-right text-[12px] whitespace-nowrap min-w-[90px]">
                            {canManageIpsAndDevices ? (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteEntry({ category: 'devices', id: item.id, label: item.fingerprintHash })}
                                className="text-rose-600 hover:text-rose-800 p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                                title="Unblock Device"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Read-only</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ))}
                </tbody>
              </table>
            </div>
            {blocklistTotalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
                <span>
                  Showing {(safeBlocklistPage - 1) * PAGE_SIZE + 1}–{Math.min(safeBlocklistPage * PAGE_SIZE, activeBlocklistTotal)} of {activeBlocklistTotal}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeBlocklistPage <= 1}
                    onClick={() => setBlocklistPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 font-semibold">
                    {safeBlocklistPage} / {blocklistTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeBlocklistPage >= blocklistTotalPages}
                    onClick={() => setBlocklistPage((p) => Math.min(blocklistTotalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. TAB 3: BLOCKED ATTEMPTS LOG */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter logs by reason, phone..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
                />
              </div>

              {/* Guard Type Filter */}
              <select
                value={logTypeFilter}
                onChange={(e) => setLogTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-sm text-[14px] rounded-xl border border-slate-200 bg-white text-slate-800 font-medium cursor-pointer"
              >
                <option value="all">All Guard Modules</option>
                <option value="ip_block">IP Block</option>
                <option value="phone_blacklist">Phone Blacklist</option>
                <option value="fake_number">Fake Number</option>
                <option value="device_block">Device Block</option>
                <option value="velocity_limit">Velocity Limit</option>
                <option value="duplicate_order">Duplicate Order</option>
                <option value="customer_history">Customer History</option>
                <option value="cod_limit_new_customer">COD Limit</option>
                <option value="system_failsafe">Failsafe Review</option>
              </select>

              {/* Action Filter */}
              <select
                value={logActionFilter}
                onChange={(e) => setLogActionFilter(e.target.value)}
                className="px-3 py-1.5 text-sm text-[14px] rounded-xl border border-slate-200 bg-white text-slate-800 font-medium cursor-pointer"
              >
                <option value="all">All Actions</option>
                <option value="blocked">Blocked</option>
                <option value="needs_review">Needs Review</option>
              </select>
            </div>

            {fraudLogs.length > 0 && canClearLogs && (
              <button
                type="button"
                onClick={() => setConfirmClearLogsOpen(true)}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/70 font-normal text-sm text-[14px] rounded-xl flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Logs</span>
              </button>
            )}
          </div>

          {/* Logs Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[830px] text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[12px]">
                    <th className="py-3.5 px-5 text-[12px] min-w-[170px] whitespace-nowrap">Time</th>
                    <th className="py-3.5 px-5 text-[12px] min-w-[160px] whitespace-nowrap">Guard Type</th>
                    <th className="py-3.5 px-5 text-[12px] min-w-[160px] whitespace-nowrap">Customer Phone</th>
                    <th className="py-3.5 px-5 text-[12px] min-w-[250px]">Reason / Details</th>
                    <th className="py-3.5 px-5 text-right text-[12px] min-w-[90px] whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700 text-[12px]">
                  {pagedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400 text-[12px]">
                        No blocked attempts recorded yet. Your checkout guard is operating normally.
                      </td>
                    </tr>
                  ) : (
                    pagedLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/50">
                        <td className="py-3.5 px-5 text-slate-400 text-[12px] whitespace-nowrap min-w-[170px]">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap text-[12px] min-w-[160px]">
                          {getGuardTypeBadge(log.guardType)}
                        </td>
                        <td className="py-3.5 px-5 font-mono font-bold text-slate-900 whitespace-nowrap text-[12px] min-w-[160px]">
                          {log.maskedPhone || 'N/A'}
                        </td>
                        <td className="py-3.5 px-5 text-slate-600 text-[12px] min-w-[250px] leading-relaxed">
                          <div>{log.reason}</div>
                          {log.orderId && (
                            <span className="text-[10px] text-slate-400 block mt-0.5 font-mono">
                              Order #{log.orderId}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap text-[12px] min-w-[90px]">
                          {log.action === 'blocked' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              Blocked
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              Needs Review
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {logsTotalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
                <span>
                  Showing {(safeLogsPage - 1) * PAGE_SIZE + 1}–{Math.min(safeLogsPage * PAGE_SIZE, filteredLogs.length)} of {filteredLogs.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeLogsPage <= 1}
                    onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 font-semibold">
                    {safeLogsPage} / {logsTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeLogsPage >= logsTotalPages}
                    onClick={() => setLogsPage((p) => Math.min(logsTotalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. MODAL: ADD ENTRY TO BLOCKLIST */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => !modalSubmitting && setIsAddModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">
                Add to Blocklist —{' '}
                {blocklistCategory === 'ips' ? 'IP Address' : blocklistCategory === 'phones' ? 'Phone Number' : 'Device Fingerprint'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                disabled={modalSubmitting}
                className="text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-40"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  {blocklistCategory === 'ips'
                    ? 'IP Address (IPv4 / IPv6)'
                    : blocklistCategory === 'phones'
                      ? 'Bangladeshi Mobile Number'
                      : 'Device Fingerprint Hash'}
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder={
                    blocklistCategory === 'ips'
                      ? 'e.g. 103.114.162.25'
                      : blocklistCategory === 'phones'
                        ? 'e.g. 01712345678 or +8801712345678'
                        : 'e.g. fp_3f8a92...'
                  }
                  value={modalInputVal}
                  onChange={(e) => setModalInputVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleAddEntry();
                    }
                  }}
                  className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono text-slate-800"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Reason / Flag Note
                </label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="e.g. Repeated bogus orders, fake address"
                  value={modalReasonVal}
                  onChange={(e) => setModalReasonVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleAddEntry();
                    }
                  }}
                  className="w-full px-3.5 py-2 text-sm text-[14px] font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={modalSubmitting}
                  className="px-4 py-2 text-sm text-[14px] font-normal text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAddEntry();
                  }}
                  disabled={modalSubmitting}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-normal text-sm text-[14px] rounded-xl cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {modalSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Add to Blocklist</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 9. CONFIRM DIALOGS (Replaces native window.confirm) */}
      <AdminConfirmDialog
        isOpen={Boolean(pendingDeleteEntry)}
        onClose={() => !confirmActionLoading && setPendingDeleteEntry(null)}
        onConfirm={executeDeleteEntry}
        title="Remove Blocklist Entry"
        message={`Are you sure you want to unblock "${pendingDeleteEntry?.label || ''}"? Future orders from this identifier will no longer be blocked by this rule.`}
        confirmText="Unblock"
        cancelText="Cancel"
        variant="danger"
        isLoading={confirmActionLoading}
      />

      <AdminConfirmDialog
        isOpen={confirmClearLogsOpen}
        onClose={() => !confirmActionLoading && setConfirmClearLogsOpen(false)}
        onConfirm={executeClearLogs}
        title="Clear All Fraud Guard Logs"
        message="Are you sure you want to permanently clear all Fake Order Guard audit logs? This action cannot be undone."
        confirmText="Clear All Logs"
        cancelText="Cancel"
        variant="danger"
        isLoading={confirmActionLoading}
      />
    </div>
  );
};
