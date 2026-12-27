import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { ActivityLogViewer } from './ActivityLogViewer';
import { AdminSetupGuide } from './AdminSetupGuide';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { isSuperAdminUser } from '../../utils/rbac';
import {
  History,
  Database,
  Server,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Cpu,
  BookOpen,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { getApiUrl } from '../../utils/api';

type SystemTab = 'activity' | 'backups' | 'health' | 'docs';

interface SystemManagerProps {
  initialTab?: SystemTab;
}

const SYSTEM_TAB_STORAGE_KEY = 'uniqdrop_system_active_tab';

function formatUptime(totalSeconds?: number): string {
  if (typeof totalSeconds !== 'number' || Number.isNaN(totalSeconds) || totalSeconds < 0) {
    return '—';
  }
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  return parts.join(' ');
}

export const SystemManager: React.FC<SystemManagerProps> = ({ initialTab }) => {
  const { showToast, can, adminUser, refreshData } = useShop();

  const [activeTab, setActiveTabState] = useState<SystemTab>(() => {
    if (initialTab === 'docs') return 'docs';
    try {
      const saved = sessionStorage.getItem(SYSTEM_TAB_STORAGE_KEY) as SystemTab | null;
      if (saved && ['activity', 'backups', 'health', 'docs'].includes(saved)) {
        return saved;
      }
    } catch { }
    return initialTab || 'activity';
  });

  const setActiveTab = (tab: SystemTab) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem(SYSTEM_TAB_STORAGE_KEY, tab);
    } catch { }
  };

  const prevInitialTabRef = React.useRef<SystemTab | undefined>(initialTab);
  useEffect(() => {
    if (initialTab && initialTab !== prevInitialTabRef.current) {
      prevInitialTabRef.current = initialTab;
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const [dbStatus, setDbStatus] = useState<any>(null);
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{ fileName: string; payload: any } | null>(null);

  const isHighPrivilegeAdmin = isSuperAdminUser(adminUser) || (adminUser?.hierarchyLevel ?? 0) >= 80;
  const canExportBackup = can('site_settings', 'export') && isHighPrivilegeAdmin;
  const canImportBackup = can('site_settings', 'edit') && isHighPrivilegeAdmin;

  const fetchSystemData = useCallback(async () => {
    setIsLoadingStatus(true);
    setStatusError(null);
    try {
      const [statusRes, diagRes] = await Promise.all([
        fetch(getApiUrl('/api/admin/db-status')),
        fetch(getApiUrl('/api/admin/system-diagnostics')),
      ]);

      if (statusRes.ok) {
        setDbStatus(await statusRes.json());
      } else {
        const err = await statusRes.json().catch(() => ({}));
        setStatusError(err.error || `Failed to load database status (${statusRes.status})`);
      }

      if (diagRes.ok) {
        setDiagnostics(await diagRes.json());
      } else if (statusRes.ok) {
        const err = await diagRes.json().catch(() => ({}));
        setStatusError(err.error || `Failed to load diagnostics (${diagRes.status})`);
      }
    } catch {
      setStatusError('Unable to reach server diagnostics endpoint. Check server connection.');
    } finally {
      setIsLoadingStatus(false);
    }
  }, []);

  // Lazy-fetch diagnostics & DB status only when Backups or System Health tab is active (SL-10)
  useEffect(() => {
    if (activeTab === 'backups' || activeTab === 'health') {
      fetchSystemData();
    }
  }, [activeTab, fetchSystemData]);

  const handleManualSyncSupabase = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch(getApiUrl('/api/admin/sync-supabase'), { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast('All store data successfully synced to Supabase PostgreSQL!', 'success');
        fetchSystemData();
      } else {
        showToast(data.message || data.error || 'Supabase sync failed. Check server logs.', 'error');
      }
    } catch {
      showToast('Error syncing with Supabase cloud.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearCache = async () => {
    setIsClearingCache(true);
    try {
      const res = await fetch(getApiUrl('/api/admin/clear-cache'), { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(data.message || 'Server cache flushed and re-synced from PostgreSQL!', 'success');
        await Promise.all([fetchSystemData(), refreshData().catch(() => { })]);
      } else {
        showToast(data.error || 'Failed to clear cache', 'error');
      }
    } catch {
      showToast('Error flushing server cache', 'error');
    } finally {
      setIsClearingCache(false);
    }
  };

  const handleExportDatabase = async () => {
    if (!canExportBackup) return;
    setIsExporting(true);
    try {
      const res = await fetch(getApiUrl('/api/admin/export-db'));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to export database backup.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `uniqdrop_db_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('Sanitized database backup exported securely!', 'success');
    } catch {
      showToast('Error exporting database backup.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      showToast('Database backup file exceeds 50MB limit.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      showToast('Failed to read the selected backup file from disk.', 'error');
    };
    reader.onload = (evt) => {
      try {
        const content = evt.target?.result as string;
        const parsed = JSON.parse(content);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.products)) {
          showToast('Invalid backup file: missing products catalog array.', 'error');
          return;
        }
        setPendingRestore({ fileName: file.name, payload: parsed });
      } catch (err: any) {
        showToast('Invalid JSON database backup file: ' + (err?.message || 'Parse error'), 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    const { payload } = pendingRestore;
    setPendingRestore(null);
    setIsImporting(true);
    try {
      const res = await fetch(getApiUrl('/api/admin/import-db'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(
          data.message || 'Database restored and cloud-synced successfully!',
          data.cloudSynced === false ? 'warning' : 'success'
        );
        await Promise.all([fetchSystemData(), refreshData().catch(() => { })]);
      } else {
        showToast(data.error || 'Failed to restore database.', 'error');
      }
    } catch {
      showToast('Server error restoring database backup.', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const isDbConnected = Boolean(dbStatus?.connected);
  const isSystemHealthy = Boolean(diagnostics && diagnostics.status === 'healthy' && !statusError);
  const isSystemDegraded = Boolean(diagnostics && diagnostics.status === 'degraded');

  return (
    <div className="space-y-6 w-full pb-8">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                System & Logs
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Audit logging, database snapshots, cloud synchronization, and server diagnostics
              </p>
            </div>
          </div>
        </div>

        {(activeTab === 'backups' || activeTab === 'health') && (
          <button
            type="button"
            disabled={isLoadingStatus}
            onClick={fetchSystemData}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-700 rounded-xl font-semibold text-xs transition-all cursor-pointer disabled:opacity-50 self-start sm:self-auto shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStatus ? 'animate-spin text-blue-600' : ''}`} />
            <span>Refresh Status</span>
          </button>
        )}
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="border-b border-slate-200">
        <div className="flex items-end bg-[#eef2f6] px-1.5 pt-1.5 pb-0 rounded-t-xl sm:rounded-t-2xl select-none gap-1 sm:gap-1.5 w-full overflow-x-auto no-scrollbar -mb-[1px]">
          {[
            {
              id: 'activity' as const,
              label: 'Activity Log',
              icon: History,
              activeText: 'text-blue-700',
              activeIcon: 'text-blue-600',
              inactiveIcon: 'text-blue-500',
              barColor: 'bg-blue-600',
            },
            {
              id: 'backups' as const,
              label: 'Backups & Database Sync',
              icon: Database,
              activeText: 'text-indigo-700',
              activeIcon: 'text-indigo-600',
              inactiveIcon: 'text-indigo-500',
              barColor: 'bg-indigo-600',
            },
            {
              id: 'health' as const,
              label: 'System Health & Cache',
              icon: Cpu,
              activeText: 'text-emerald-700',
              activeIcon: 'text-emerald-600',
              inactiveIcon: 'text-emerald-500',
              barColor: 'bg-emerald-600',
            },
            {
              id: 'docs' as const,
              label: 'Architecture Docs',
              icon: BookOpen,
              activeText: 'text-purple-700',
              activeIcon: 'text-purple-600',
              inactiveIcon: 'text-purple-500',
              barColor: 'bg-purple-600',
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const IconComponent = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-center shrink-0 min-w-[110px] sm:min-w-[130px] h-[40px] sm:h-[43px] pb-1.5 px-3 sm:px-4 rounded-t-lg sm:rounded-t-xl transition-colors duration-150 cursor-pointer select-none ${isActive
                  ? 'bg-white text-slate-900 z-10'
                  : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/40'
                  }`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <IconComponent
                    className={`w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0 ${isActive ? tab.activeIcon : tab.inactiveIcon}`}
                  />
                  <span
                    className={`text-[13px] font-medium tracking-tight whitespace-nowrap ${isActive ? tab.activeText : 'text-slate-600'}`}
                  >
                    {tab.label}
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

      {/* Diagnostic / Status Error Banner */}
      {statusError && (activeTab === 'backups' || activeTab === 'health') && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statusError}</span>
          </div>
          <button
            type="button"
            onClick={fetchSystemData}
            className="px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-100 font-semibold text-rose-700 cursor-pointer self-start sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}

      {/* Tab 1: Activity Logs */}
      {activeTab === 'activity' && <ActivityLogViewer />}

      {/* Tab 2: Backups & Database Sync */}
      {activeTab === 'backups' && (
        <div className="space-y-6 w-full">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-5 h-5 text-blue-600" />
              <span>Database Persistence & Cloud Synchronization</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              UniqDrop operates a dual-persistence architecture: Cloud PostgreSQL on Supabase as the primary database, paired with a local JSON failover cache on the server.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Active Mode</span>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${isLoadingStatus
                      ? 'bg-slate-400 animate-pulse'
                      : isDbConnected
                        ? 'bg-emerald-500'
                        : dbStatus?.supabaseStatus?.configured
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                  />
                  <span>
                    {isLoadingStatus
                      ? 'Checking database connection...'
                      : dbStatus?.mode || 'Unable to verify database mode'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span>
                    Target:{' '}
                    <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">
                      {dbStatus?.dbName || 'Unknown'}
                    </code>
                  </span>
                  {typeof dbStatus?.latencyMs === 'number' && (
                    <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                      Ping: {dbStatus.latencyMs}ms
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Cloud Sync</span>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSyncing || !can('site_settings', 'edit')}
                    onClick={handleManualSyncSupabase}
                    title={can('site_settings', 'edit') ? 'Sync full database to Supabase PostgreSQL' : 'Permission required: site_settings edit'}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Syncing to Supabase...' : 'Sync Full DB to Supabase'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-indigo-600" />
              <span>Offline Database Snapshots (Sanitized JSON Backup & Restore)</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Export a sanitized JSON snapshot of your store catalog, orders, customers, reviews, and settings. All passwords, session hashes, and third-party API secrets (Payment, Courier, SMTP, SMS, Telegram, Meta CAPI) are automatically stripped. Restricted to Super Admin and Admin roles.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {canExportBackup ? (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleExportDatabase}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-none whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExporting ? 'Exporting Backup...' : 'Export JSON Backup File'}</span>
                </button>
              ) : (
                <span className="text-xs text-slate-400 italic">
                  Database backup export requires Admin / Super Admin role with site_settings:export permission.
                </span>
              )}

              {canImportBackup && (
                <label className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm rounded-xl transition-all border border-slate-200 shadow-none cursor-pointer">
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>{isImporting ? 'Restoring Database...' : 'Import JSON Backup File'}</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileSelected}
                    disabled={isImporting}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: System Health & Cache */}
      {activeTab === 'health' && (
        <div className="space-y-6 w-full">
          {/* Quick Actions Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                <span>Server & Catalog Cache Maintenance</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Re-sync fresh cloud data from Supabase PostgreSQL, regenerate sitemap.xml on disk, and refresh admin state.
              </p>
            </div>

            <button
              type="button"
              disabled={isClearingCache || !can('site_settings', 'edit')}
              onClick={handleClearCache}
              title={can('site_settings', 'edit') ? 'Flush memory cache and re-sync catalog' : 'Permission required: site_settings edit'}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${isClearingCache ? 'animate-spin' : ''}`} />
              <span>{isClearingCache ? 'Clearing Cache...' : 'Flush Server Cache'}</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Server className="w-5 h-5 text-emerald-600" />
              <span>Node.js / Express App Health Status</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                <span className="text-[11px] text-slate-500 font-semibold uppercase">App Version</span>
                <div className="text-sm font-bold text-blue-600">
                  {diagnostics?.appVersion || '—'}
                </div>
                {diagnostics?.nodeVersion && (
                  <div className="text-[10px] text-slate-400 font-mono">Node {diagnostics.nodeVersion}</div>
                )}
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                <span className="text-[11px] text-slate-500 font-semibold uppercase">Application Status</span>
                {isLoadingStatus ? (
                  <div className="text-sm font-bold text-slate-500">Checking...</div>
                ) : isSystemHealthy ? (
                  <div className="text-sm font-bold text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Healthy / Online</span>
                  </div>
                ) : isSystemDegraded ? (
                  <div className="text-sm font-bold text-amber-600 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Degraded (DB Failover)</span>
                  </div>
                ) : (
                  <div className="text-sm font-bold text-rose-600 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Unreachable</span>
                  </div>
                )}
                {typeof diagnostics?.database?.latencyMs === 'number' && (
                  <div className="text-[10px] text-slate-400 font-mono">
                    DB Latency: {diagnostics.database.latencyMs}ms
                  </div>
                )}
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                <span className="text-[11px] text-slate-500 font-semibold uppercase">Server Uptime</span>
                <div className="text-sm font-bold text-slate-900">
                  {formatUptime(diagnostics?.uptimeSeconds)}
                </div>
                {diagnostics?.environment && (
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">{diagnostics.environment}</div>
                )}
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                <span className="text-[11px] text-slate-500 font-semibold uppercase">Memory Heap</span>
                <div className="text-sm font-bold text-slate-900">
                  {diagnostics?.memory ? `${diagnostics.memory.heapUsedMb} MB / ${diagnostics.memory.heapTotalMb} MB` : '—'}
                </div>
                {diagnostics?.memory?.rssMb !== undefined && (
                  <div className="text-[10px] text-slate-400 font-mono">RSS: {diagnostics.memory.rssMb} MB</div>
                )}
              </div>
            </div>

            <div className="pt-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Live Store Record Counts</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Active Products', value: dbStatus?.itemCounts?.products },
                  { label: 'Total Orders', value: dbStatus?.itemCounts?.orders },
                  { label: 'Customers', value: dbStatus?.itemCounts?.customers },
                  { label: 'Categories', value: dbStatus?.itemCounts?.categories },
                  { label: 'Brands', value: dbStatus?.itemCounts?.brands },
                  { label: 'Coupons', value: dbStatus?.itemCounts?.coupons },
                  { label: 'Staff Accounts', value: dbStatus?.itemCounts?.staff },
                  { label: 'Audit Logs', value: dbStatus?.itemCounts?.activityLogs },
                ].map((metric) => (
                  <div key={metric.label} className="p-2.5 sm:p-3 rounded-lg border border-slate-200 bg-white text-center">
                    <div className="text-xl font-bold text-slate-900">{metric.value ?? '—'}</div>
                    <div className="text-[11px] text-slate-500">{metric.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Architecture Docs */}
      {activeTab === 'docs' && (
        <AdminSetupGuide
          onExportBackup={handleExportDatabase}
          isExportingBackup={isExporting}
        />
      )}

      {/* Restore Database Confirmation Modal */}
      <AdminConfirmDialog
        isOpen={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        onConfirm={handleConfirmRestore}
        title="Restore Database Backup?"
        message={`Restoring "${pendingRestore?.fileName || ''}" will validate and merge-restore products, orders, categories, coupons, reviews, customers, and store settings into PostgreSQL (live credentials, staff accounts, sessions, and audit logs are preserved). If cloud sync fails, changes are automatically rolled back.`}
        confirmText="Restore & Sync Database"
        variant="danger"
      />
    </div>
  );
};
