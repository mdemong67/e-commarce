import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ActivityLog } from '../../types';
import { AdminDataTable, Column } from './common/AdminDataTable';
import { AdminBadge } from './common/AdminBadge';
import { AdminModal } from './common/AdminModal';
import { RBAC_MODULES } from '../../utils/rbac';
import { RefreshCw, Clock, ChevronDown } from 'lucide-react';
import { getApiUrl } from '../../utils/api';
import { useShop } from '../../context/ShopContext';

export const ActivityLogViewer: React.FC = () => {
  const { showToast, can } = useShop();
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState('All');
  const [actionFilter, setActionFilter] = useState('All');
  const [inspectLog, setInspectLog] = useState<ActivityLog | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const fetchLogs = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(getApiUrl('/api/admin/audit-logs'), { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data) ? data : []);
      } else {
        const errData = await res.json().catch(() => ({}));
        setError(errData.error || 'Failed to load audit logs.');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setError('Unable to reach server. Please check your connection.');
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (moduleFilter !== 'All') params.set('module', moduleFilter);
      if (actionFilter !== 'All') params.set('actionType', actionFilter);
      const queryStr = params.toString();
      const exportUrl = getApiUrl(`/api/admin/audit-logs/export${queryStr ? `?${queryStr}` : ''}`);
      const res = await fetch(exportUrl);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Export permission denied.', 'error');
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `uniqdrop_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Audit logs exported to CSV.', 'success');
    } catch {
      showToast('Failed to export audit logs.', 'error');
    }
  };

  useEffect(() => {
    fetchLogs();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchLogs]);

  const availableModules = useMemo(() => {
    const baseModules = RBAC_MODULES.map((m) => m.label);
    const loggedModules = logs
      .map((l) => (l.module || '').trim())
      .filter((m) => Boolean(m));
    return Array.from(new Set([...baseModules, ...loggedModules]));
  }, [logs]);

  const availableActionTypes = useMemo(() => {
    const known: Array<{ value: string; label: string }> = [
      { value: 'login', label: 'Login' },
      { value: 'logout', label: 'Logout' },
      { value: 'login_failed', label: 'Failed Login' },
      { value: 'login_blocked', label: 'Blocked Login' },
      { value: 'access_denied', label: 'Blocked 403' },
      { value: 'staff_create', label: 'Staff Created' },
      { value: 'staff_delete', label: 'Staff Deleted' },
      { value: 'role_change', label: 'Role Change' },
      { value: 'permission_change', label: 'Permission Change' },
      { value: 'force_logout', label: 'Force Logout' },
      { value: 'password_reset', label: 'Password Reset' },
      { value: 'password_change', label: 'Password Change' },
      { value: 'settings_update', label: 'Settings Update' },
      { value: 'db_export', label: 'DB Export' },
      { value: 'db_import', label: 'DB Restore' },
      { value: 'supabase_sync', label: 'Cloud Sync' },
      { value: 'cache_clear', label: 'Cache Flush' },
      { value: 'order_create', label: 'Order Created' },
      { value: 'order_update', label: 'Order Update' },
      { value: 'order_status_update', label: 'Order Status' },
      { value: 'order_delete', label: 'Order Deleted' },
      { value: 'product_update', label: 'Product Update' },
    ];
    const seen = new Set(known.map((k) => k.value));
    const extras: Array<{ value: string; label: string }> = [];
    for (const l of logs) {
      const val = (l.actionType || '').trim().toLowerCase();
      if (val && !seen.has(val)) {
        seen.add(val);
        extras.push({
          value: val,
          label: val.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        });
      }
    }
    return [...known, ...extras];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (moduleFilter !== 'All' && (log.module || '').toLowerCase() !== moduleFilter.toLowerCase()) {
        return false;
      }
      if (actionFilter !== 'All' && (log.actionType || '').toLowerCase() !== actionFilter.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [logs, moduleFilter, actionFilter]);

  const columns: Column<ActivityLog>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[170px]',
      render: (log) => (
        <div className="flex items-center gap-1.5 text-slate-600 font-medium text-[11px] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>{new Date(log.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })}</span>
        </div>
      ),
    },
    {
      key: 'staffName',
      header: 'Actor',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[150px]',
      render: (log) => {
        const displayName = log.staffName || 'System';
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <div className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0">
              {displayName.slice(0, 2).toUpperCase()}
            </div>
            <div className="whitespace-nowrap">
              <span className="font-bold text-slate-900 whitespace-nowrap">{displayName}</span>
              {log.role && <span className="text-[10px] text-slate-400 block whitespace-nowrap">{log.role}</span>}
            </div>
          </div>
        );
      },
    },
    {
      key: 'module',
      header: 'Module',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[130px]',
      render: (log) => (
        <AdminBadge variant="info" className="whitespace-nowrap">
          {log.module || 'General'}
        </AdminBadge>
      ),
    },
    {
      key: 'action',
      header: 'Action Performed',
      sortable: true,
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 min-w-[240px]',
      render: (log) => {
        const isDanger =
          log.actionType?.includes('delete') ||
          log.actionType === 'access_denied' ||
          log.actionType === 'login_failed' ||
          log.actionType === 'login_blocked' ||
          log.actionType === 'login_rate_limited';
        const isWarn =
          log.actionType === 'force_logout' ||
          log.actionType === 'password_reset' ||
          log.actionType === 'role_change' ||
          log.actionType === 'permission_change' ||
          log.actionType === 'status_change' ||
          log.actionType === 'db_import';

        return (
          <div className="space-y-0.5 max-w-md">
            <div className="flex items-center gap-1.5 flex-wrap">
              {log.actionType && (
                <AdminBadge variant={isDanger ? 'danger' : isWarn ? 'warning' : 'neutral'} size="sm" className="whitespace-nowrap">
                  {log.actionType.replace(/_/g, ' ')}
                </AdminBadge>
              )}
              <span className="font-semibold text-slate-900 whitespace-nowrap">{log.action}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectLog(log);
                }}
                className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline font-medium cursor-pointer shrink-0"
              >
                Inspect
              </button>
            </div>
            {log.details && Object.keys(log.details).length > 0 && (
              <p className="text-[11px] text-slate-500 truncate cursor-pointer font-mono" onClick={() => setInspectLog(log)}>
                {typeof log.details === 'object' ? JSON.stringify(log.details) : String(log.details)}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'ipAddress',
      header: 'IP / Origin',
      className: 'px-4 sm:px-5 py-3 sm:py-3.5 whitespace-nowrap min-w-[120px]',
      render: (log) => (
        <span className="text-[11px] text-slate-500 bg-slate-50 px-2.5 py-0.5 rounded border border-slate-200 font-mono font-medium whitespace-nowrap">
          {log.ipAddress || 'Internal'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 w-full">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
            Activity Logs
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 leading-tight">
            <span className="sm:hidden">Real-time system audit logs.</span>
            <span className="hidden sm:inline">
              Real-time immutable audit trail of all staff and system administrative actions.
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={fetchLogs}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors shadow-none cursor-pointer shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          <span className="sm:hidden">Refresh</span>
          <span className="hidden sm:inline">Refresh Logs</span>
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-rose-700">
          <span className="font-semibold">{error}</span>
          <button
            type="button"
            onClick={fetchLogs}
            className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-100 font-semibold text-rose-700 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <AdminDataTable<ActivityLog>
        columns={columns}
        data={filteredLogs}
        keyExtractor={(l) => l.id}
        searchPlaceholder="Search logs by staff name, role, action, or details..."
        searchableFields={['staffName', 'role', 'action', 'module', 'actionType', 'details', 'ipAddress']}
        isLoading={isLoading}
        emptyMessage="No activity logs match the selected filters."
        canExport={can('staff_roles', 'export') || can('site_settings', 'export')}
        onExportCsv={handleExportCsv}
        tableClassName="min-w-[850px]"
        filters={
          <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
            <div className="relative shrink-0">
              <select
                aria-label="Filter by module"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="h-10 appearance-none bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-3 pr-7 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-500/10 cursor-pointer transition-all shadow-none shrink-0"
              >
                <option value="All">All Modules ({logs.length})</option>
                {availableModules.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative shrink-0">
              <select
                aria-label="Filter by action type"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-10 appearance-none bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-3 pr-7 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-500/10 cursor-pointer transition-all shadow-none shrink-0"
              >
                <option value="All">All Events</option>
                {availableActionTypes.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        }
      />

      {/* Inspect Log Modal */}
      {inspectLog && (
        <AdminModal
          isOpen={Boolean(inspectLog)}
          onClose={() => setInspectLog(null)}
          title="Activity Audit Record"
          subtitle={`Log ID: ${inspectLog.id}`}
          maxWidth="lg"
          footer={
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectLog(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Timestamp</span>
                <p className="font-bold text-slate-800 mt-0.5">
                  {new Date(inspectLog.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })} (BDT)
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Actor</span>
                <p className="font-bold text-slate-800 mt-0.5">
                  {inspectLog.staffName || 'System'} {inspectLog.role ? `(${inspectLog.role})` : ''}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Module / Event</span>
                <p className="font-bold text-blue-600 mt-0.5">
                  {inspectLog.module || 'General'}
                  {inspectLog.actionType ? ` • ${inspectLog.actionType}` : ''}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Origin IP</span>
                <p className="font-mono text-slate-700 mt-0.5">{inspectLog.ipAddress || 'Internal'}</p>
              </div>
              {inspectLog.targetId && (
                <div className="col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Target</span>
                  <p className="font-mono text-slate-700 mt-0.5">
                    {inspectLog.targetType ? `${inspectLog.targetType}: ` : ''}
                    {inspectLog.targetId}
                  </p>
                </div>
              )}
              {inspectLog.userAgent && (
                <div className="col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400">User Agent</span>
                  <p className="font-mono text-[11px] text-slate-600 mt-0.5 break-all">
                    {inspectLog.userAgent}
                  </p>
                </div>
              )}
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Action Description
              </span>
              <div className="p-3 bg-white border border-slate-200 rounded-xl font-bold text-slate-900">
                {inspectLog.action}
              </div>
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Event Payload & Parameters
              </span>
              <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto max-h-60 leading-relaxed">
                {inspectLog.details && Object.keys(inspectLog.details).length > 0
                  ? typeof inspectLog.details === 'object'
                    ? JSON.stringify(inspectLog.details, null, 2)
                    : inspectLog.details
                  : 'No extra payload recorded.'}
              </pre>
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  );
};
