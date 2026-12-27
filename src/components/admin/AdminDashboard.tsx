import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { getApiUrl } from '../../utils/api';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  DollarSign,
  ShoppingBag,
  Package,
  AlertTriangle,
  TrendingUp,
  ChevronRight,
  Calendar,
  Star,
  CheckCircle2,
  Clock,
  XCircle,
  Truck,
  RotateCcw,
  PieChart as PieChartIcon,
  Receipt,
  LayoutDashboard,
  Plus,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { ModernDateRangePicker } from './common/ModernDateRangePicker';
import type { DashboardDatePreset, DashboardSummaryData } from '../../utils/dashboardMetrics';

interface AdminDashboardProps {
  onNavigate?: (tab: string, subTab?: string) => void;
}

const GRANULARITY_LABELS: Record<DashboardSummaryData['trendGranularity'], string> = {
  hourly: '3-hour intraday intervals',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const {
    orders,
    products,
    reviews,
    expenses,
    updateOrderStatus,
    showToast,
    can,
  } = useShop();

  const [dateFilter, setDateFilter] = useState<DashboardDatePreset>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [isCustomDropdownOpen, setIsCustomDropdownOpen] = useState(false);
  const customDropdownRef = useRef<HTMLDivElement>(null);

  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [updatingOrderIds, setUpdatingOrderIds] = useState<Record<string, boolean>>({});

  const tzOffsetMinutes = useMemo(() => new Date().getTimezoneOffset(), []);

  // Compact reactive signature so background ShopContext refreshes also keep Dashboard fresh
  const contextVersionSignature = useMemo(() => {
    const orderStamp = orders.length > 0 ? `${orders.length}:${orders[0]?.updatedAt || orders[0]?.id || ''}` : '0';
    const prodStamp = products.length > 0 ? `${products.length}:${products[0]?.updatedAt || products[0]?.id || ''}` : '0';
    const expTotal = expenses.reduce((s, e) => s + (Number(e?.amount) || 0), 0);
    const expMaxUpdated = expenses.reduce((max, e) => {
      const t = e?.updatedAt || e?.createdAt || '';
      return t > max ? t : max;
    }, '');
    const expStamp = expenses.length > 0 ? `${expenses.length}:${expTotal}:${expMaxUpdated}` : '0';
    const revStamp = reviews.length > 0 ? `${reviews.length}:${reviews[0]?.id || ''}` : '0';
    return `${orderStamp}|${prodStamp}|${expStamp}|${revStamp}`;
  }, [orders, products, expenses, reviews]);

  const handleNavigate = (tab: string, subTab?: string) => {
    if (onNavigate) {
      onNavigate(tab, subTab);
      return;
    }
    try {
      const path = subTab ? `/uniqdrop-admin/${tab}/${subTab}` : `/uniqdrop-admin/${tab}`;
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } catch {
      // ignore navigation errors
    }
  };

  // Click outside to close custom date dropdown
  useEffect(() => {
    if (!isCustomDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (customDropdownRef.current && !customDropdownRef.current.contains(e.target as Node)) {
        setIsCustomDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCustomDropdownOpen]);

  const fetchSummary = useCallback(
    async (signal?: AbortSignal) => {
      const params = new URLSearchParams();
      params.set('preset', dateFilter);
      params.set('tzOffset', String(tzOffsetMinutes));
      if (dateFilter === 'custom') {
        if (customStartDate) params.set('start', customStartDate);
        if (customEndDate) params.set('end', customEndDate);
      }

      try {
        setSummaryError(null);
        const res = await fetch(getApiUrl(`/api/admin/dashboard/summary?${params.toString()}`), {
          signal,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody?.error || `Failed to load dashboard (${res.status})`);
        }
        const data = await res.json();
        if (data && data.success) {
          setSummary(data);
        } else {
          throw new Error(data?.error || 'Unexpected dashboard response');
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setSummaryError(err?.message || 'Unable to load dashboard analytics.');
      } finally {
        if (!signal?.aborted) {
          setIsLoadingSummary(false);
        }
      }
    },
    [dateFilter, customStartDate, customEndDate, tzOffsetMinutes]
  );

  // Fetch on filter change or when underlying store data refreshes
  useEffect(() => {
    const controller = new AbortController();
    fetchSummary(controller.signal);
    return () => controller.abort();
  }, [fetchSummary, contextVersionSignature]);

  const isInitialLoading = isLoadingSummary && summary === null;

  // Capabilities from server response, with client RBAC fallback while loading
  const capabilities = summary?.capabilities ?? {
    canViewFinancials: can('orders', 'view') || can('payments', 'view') || can('dashboard', 'export'),
    canViewOrders: can('orders', 'view'),
    canEditOrders: can('orders', 'edit'),
    canCreateExpenses: can('orders', 'create'),
    canViewExpenses: can('orders', 'view'),
    canCreateProducts: can('products', 'create'),
    canViewInventory: can('stock', 'view'),
    canViewReviews: can('reviews', 'view'),
  };

  const metrics = summary?.metrics;
  const todayAndPending = summary?.todayAndPending;
  const orderStatusBreakdown = summary?.orderStatusBreakdown;
  const salesTrendData = summary?.salesTrendData ?? [];
  const statusPieData = summary?.statusPieData ?? [];
  const topProductsData = summary?.topProductsData ?? [];
  const districtData = summary?.districtData ?? [];
  const lowStock = summary?.lowStock ?? { totalCount: 0, items: [] };
  const pendingReviews = summary?.pendingReviews ?? { totalCount: 0, items: [] };
  const recentOrders = summary?.recentOrders ?? [];

  const activeRangeLabel = summary?.range?.label || (dateFilter === 'all' ? 'All Time' : 'Last 30 Days');
  const isNonDefaultFilter = dateFilter !== '30d';

  const handleResetToDefaultRange = () => {
    setDateFilter('30d');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  const handleQuickStatusChange = async (orderId: string, newStatus: 'Confirmed' | 'Shipped') => {
    if (!capabilities.canEditOrders || updatingOrderIds[orderId]) return;
    setUpdatingOrderIds((prev) => ({ ...prev, [orderId]: true }));
    try {
      const ok = await updateOrderStatus(orderId, newStatus);
      if (ok) {
        showToast(`Order #${orderId} moved to ${newStatus}`, 'success');
        await fetchSummary();
      }
    } finally {
      setUpdatingOrderIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  const showWatchlistRow =
    capabilities.canViewInventory || capabilities.canCreateProducts || capabilities.canViewReviews;

  return (
    <div className="space-y-8 w-full">
      {/* Top Header & Period Selector */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50/70 text-blue-600 flex items-center justify-center border border-blue-100/80 shadow-xs shrink-0">
            <LayoutDashboard className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Dashboard
            </h1>
          </div>
        </div>

        {/* Top Right Actions & Calendar Filter */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 w-full md:w-auto shrink-0">
          {/* Calendar Filter Trigger */}
          <div className="relative shrink-0" ref={customDropdownRef}>
            <button
              type="button"
              onClick={() => setIsCustomDropdownOpen((prev) => !prev)}
              className={`h-10 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer border relative shrink-0 text-xs font-semibold ${
                isCustomDropdownOpen || isNonDefaultFilter
                  ? 'bg-blue-50 text-blue-600 border-blue-200 ring-2 ring-blue-500/20'
                  : 'bg-white text-slate-700 border-slate-200/80 hover:bg-slate-50 hover:text-slate-900'
              }`}
              title={`Date Filter: ${activeRangeLabel}`}
              aria-label="Select date range"
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline max-w-[160px] truncate">{activeRangeLabel}</span>
              {isNonDefaultFilter && (
                <span className="w-1.5 h-1.5 bg-blue-600 rounded-full shrink-0" />
              )}
            </button>

            <ModernDateRangePicker
              isOpen={isCustomDropdownOpen}
              startDate={customStartDate || summary?.range?.startDate}
              endDate={customEndDate || summary?.range?.endDate}
              isAllTime={dateFilter === 'all'}
              onClose={() => setIsCustomDropdownOpen(false)}
              onSelectAllTime={() => {
                setDateFilter('all');
                setCustomStartDate('');
                setCustomEndDate('');
              }}
              onResetToDefault={handleResetToDefaultRange}
              onApply={(start, end) => {
                setCustomStartDate(start);
                setCustomEndDate(end);
                setDateFilter('custom');
                setIsCustomDropdownOpen(false);
              }}
            />
          </div>

          {/* Add Expense Button (RBAC-gated: orders:create) */}
          {capabilities.canCreateExpenses && (
            <button
              type="button"
              onClick={() => handleNavigate('add-expense')}
              className="flex-1 md:flex-initial min-w-0 sm:min-w-[136px] h-10 sm:h-auto px-[15px] py-[9px] rounded-xl bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 border border-slate-200/90 font-semibold text-[13px] sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 shrink-0" />
              <span className="truncate">Add Expense</span>
            </button>
          )}

          {/* Add Product Button (RBAC-gated: products:create) */}
          {capabilities.canCreateProducts && (
            <button
              type="button"
              onClick={() => handleNavigate('add-product')}
              className="flex-1 md:flex-initial min-w-0 sm:min-w-[136px] h-10 sm:h-auto px-[15px] py-[9px] rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-[13px] sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer group whitespace-nowrap"
            >
              <span className="w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-colors shrink-0">
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="truncate">Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Recovery Banner */}
      {summaryError && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4.5 h-4.5 text-rose-600 shrink-0" />
            <span className="font-medium truncate">{summaryError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsLoadingSummary(true);
              fetchSummary();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold text-xs cursor-pointer shrink-0 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* 1. Stat Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {capabilities.canViewFinancials ? (
          <>
            {/* Total Revenue */}
            <div className="group bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-emerald-500 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Total Revenue
                </span>
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 group-hover:scale-105 transition-transform duration-200">
                  <DollarSign className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                {isInitialLoading ? (
                  <div className="h-8 w-28 bg-slate-200/80 rounded-lg animate-pulse my-0.5" />
                ) : (
                  <h2 className="text-2xl font-bold text-blue-600">
                    ৳{(metrics?.totalRevenue ?? 0).toLocaleString()}
                  </h2>
                )}
                {isInitialLoading ? (
                  <div className="h-4 w-20 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <span className="text-xs font-bold text-emerald-600 flex items-center shrink-0">
                    <TrendingUp className="w-3.5 h-3.5 mr-0.5" /> {metrics?.deliveredCount ?? 0} delivered
                  </span>
                )}
              </div>
              {isInitialLoading ? (
                <div className="h-3 w-40 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <p className="text-[11px] text-slate-400">
                  Active volume: ৳{(metrics?.grossOrderVolume ?? 0).toLocaleString()} (inc. courier)
                </p>
              )}
            </div>

            {/* Gross Profit & Operating Expenses */}
            <div className="group bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-blue-600 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-bold text-slate-500 uppercase tracking-wider"
                  title={
                    metrics?.usedEstimatedCostFallback
                      ? 'Some delivered items lack a saved cost price; 55% fallback estimate applied'
                      : 'Calculated using product cost prices'
                  }
                >
                  {metrics?.usedEstimatedCostFallback ? 'Est. Gross Profit' : 'Gross Profit'}
                </span>
                <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:scale-105 transition-transform duration-200">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                {isInitialLoading ? (
                  <div className="h-8 w-28 bg-slate-200/80 rounded-lg animate-pulse my-0.5" />
                ) : (
                  <h2
                    className={`text-2xl font-bold ${
                      (metrics?.estimatedGrossProfit ?? 0) < 0 ? 'text-rose-600' : 'text-blue-600'
                    }`}
                  >
                    {(metrics?.estimatedGrossProfit ?? 0) < 0
                      ? `-৳${Math.abs(metrics?.estimatedGrossProfit ?? 0).toLocaleString()}`
                      : `৳${(metrics?.estimatedGrossProfit ?? 0).toLocaleString()}`}
                  </h2>
                )}
                {isInitialLoading ? (
                  <div className="h-4 w-16 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <span
                    className={`text-xs font-bold shrink-0 ${
                      (metrics?.grossMarginPct ?? 0) < 0 ? 'text-rose-600' : 'text-blue-600'
                    }`}
                  >
                    {metrics?.usedEstimatedCostFallback ? '~' : ''}
                    {metrics?.grossMarginPct ?? 0}% margin
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                {isInitialLoading ? (
                  <div className="h-3 w-48 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <>
                    <span className="text-slate-400">
                      Expenses:{' '}
                      <strong className="text-rose-600 font-semibold">
                        ৳{(metrics?.totalOperatingExpenses ?? 0).toLocaleString()}
                      </strong>
                    </span>
                    {capabilities.canViewExpenses ? (
                      <button
                        type="button"
                        onClick={() => handleNavigate('expenses')}
                        className={`font-medium hover:underline cursor-pointer ${
                          (metrics?.netProfitAfterExpenses ?? 0) < 0 ? 'text-rose-600' : 'text-blue-600'
                        }`}
                      >
                        Net:{' '}
                        {(metrics?.netProfitAfterExpenses ?? 0) < 0
                          ? `-৳${Math.abs(metrics?.netProfitAfterExpenses ?? 0).toLocaleString()}`
                          : `৳${(metrics?.netProfitAfterExpenses ?? 0).toLocaleString()}`}
                      </button>
                    ) : (
                      <span
                        className={`font-medium ${
                          (metrics?.netProfitAfterExpenses ?? 0) < 0 ? 'text-rose-600' : 'text-blue-600'
                        }`}
                      >
                        Net:{' '}
                        {(metrics?.netProfitAfterExpenses ?? 0) < 0
                          ? `-৳${Math.abs(metrics?.netProfitAfterExpenses ?? 0).toLocaleString()}`
                          : `৳${(metrics?.netProfitAfterExpenses ?? 0).toLocaleString()}`}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Operational KPI Cards for Non-Financial Roles (e.g. Inventory Manager) */}
            <div className="group bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-emerald-500 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Delivered Orders
                </span>
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                {isInitialLoading ? (
                  <div className="h-8 w-16 bg-slate-200/80 rounded-lg animate-pulse my-0.5" />
                ) : (
                  <h2 className="text-2xl font-bold text-emerald-600">{metrics?.deliveredCount ?? 0}</h2>
                )}
                <span className="text-xs font-bold text-emerald-600">
                  {orderStatusBreakdown?.deliveredPct ?? 0}% of total
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Completed fulfillments in selected period</p>
            </div>

            <div className="group bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-blue-600 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Low Stock Alerts
                </span>
                <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                {isInitialLoading ? (
                  <div className="h-8 w-16 bg-slate-200/80 rounded-lg animate-pulse my-0.5" />
                ) : (
                  <h2 className="text-2xl font-bold text-slate-900">{lowStock.totalCount}</h2>
                )}
                {capabilities.canViewInventory && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('inventory')}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Open Stock →
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">Active tracked products at or below threshold</p>
            </div>
          </>
        )}

        {/* Orders in Period */}
        <div className="group bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-indigo-600 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Orders Placed
            </span>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-105 transition-transform duration-200">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            {isInitialLoading ? (
              <div className="h-8 w-16 bg-slate-200/80 rounded-lg animate-pulse my-0.5" />
            ) : (
              <h2 className="text-2xl font-bold text-slate-900">{metrics?.totalOrdersCount ?? 0}</h2>
            )}
            {isInitialLoading ? (
              <div className="h-4 w-18 bg-slate-200/80 rounded animate-pulse" />
            ) : (
              <span className="text-xs font-bold text-amber-600">
                {metrics?.pendingCount ?? 0} Pending
              </span>
            )}
          </div>
          {isInitialLoading ? (
            <div className="h-3 w-44 bg-slate-200/80 rounded animate-pulse" />
          ) : (
            <p className="text-[11px] text-slate-400">
              {metrics?.toShipTodayCount ?? 0} confirmed orders ready to ship
              {(metrics?.needsReviewCount ?? 0) > 0
                ? ` · ${metrics?.needsReviewCount} needs review`
                : ''}
            </p>
          )}
        </div>

        {/* Cancellation & Return Rate */}
        <div
          className={`group bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 ${
            (metrics?.cancellationRate ?? 0) > 15 ? 'border-l-rose-500' : 'border-l-amber-500'
          } shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Return / Cancel Rate
            </span>
            <div
              className={`p-2.5 rounded-xl ${
                (metrics?.cancellationRate ?? 0) > 15
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-amber-50 text-amber-600'
              } group-hover:scale-105 transition-transform duration-200`}
            >
              <RotateCcw className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            {isInitialLoading ? (
              <div className="h-8 w-16 bg-slate-200/80 rounded-lg animate-pulse my-0.5" />
            ) : (
              <h2 className="text-2xl font-bold text-slate-900">
                {(metrics?.cancellationRate ?? 0).toFixed(1)}%
              </h2>
            )}
            {isInitialLoading ? (
              <div className="h-4 w-16 bg-slate-200/80 rounded animate-pulse" />
            ) : (
              <span className="text-xs font-bold text-slate-500">
                {metrics?.cancelledOrReturnedCount ?? 0} orders
              </span>
            )}
          </div>
          {isInitialLoading ? (
            <div className="h-3 w-44 bg-slate-200/80 rounded animate-pulse" />
          ) : (
            <p className="text-[11px] text-slate-400">COD return prevention benchmark: &lt;12%</p>
          )}
        </div>
      </div>

      {/* Real-time Performance Overview Strip (Today's Orders, Today's Sales, Pending Orders, Avg Order Value) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div
          className={`grid grid-cols-2 ${capabilities.canViewFinancials ? 'lg:grid-cols-4' : 'lg:grid-cols-2'}`}
        >
          {/* 1. Today's Orders */}
          <div className="p-3.5 sm:p-5 lg:p-6 space-y-1 hover:bg-slate-50/50 transition-colors border-r border-b lg:border-b-0 border-slate-100">
            <span className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider block truncate">
              Today&apos;s Orders
            </span>
            {isInitialLoading ? (
              <div className="h-7 w-16 bg-slate-200/80 rounded animate-pulse my-0.5" />
            ) : (
              <h3 className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight">
                {todayAndPending?.todayOrdersCount ?? 0}
              </h3>
            )}
            {isInitialLoading ? (
              <div className="h-3.5 w-32 bg-slate-200/80 rounded animate-pulse" />
            ) : (
              <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight line-clamp-1 sm:line-clamp-none">
                {todayAndPending?.todayDelivered ?? 0} delivered · {todayAndPending?.todayPending ?? 0} pending
              </p>
            )}
          </div>

          {/* 2. Today's Sales (Financial Roles Only) */}
          {capabilities.canViewFinancials && (
            <div className="p-3.5 sm:p-5 lg:p-6 space-y-1 hover:bg-slate-50/50 transition-colors border-b lg:border-b-0 lg:border-r border-slate-100">
              <span className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider block truncate">
                Today&apos;s Sales
              </span>
              {isInitialLoading ? (
                <div className="h-7 w-24 bg-slate-200/80 rounded animate-pulse my-0.5" />
              ) : (
                <h3 className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight">
                  ৳{(todayAndPending?.todaySales ?? 0).toLocaleString()}
                </h3>
              )}
              {isInitialLoading ? (
                <div className="h-3.5 w-28 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight line-clamp-1 sm:line-clamp-none">
                  from {todayAndPending?.todayOrdersCount ?? 0} orders today
                </p>
              )}
            </div>
          )}

          {/* 3. Pending Orders (All-Time Active Pending) */}
          <div
            onClick={
              capabilities.canViewOrders ? () => handleNavigate('orders', 'Pending') : undefined
            }
            className={`p-3.5 sm:p-5 lg:p-6 space-y-1 transition-colors border-r border-slate-100 ${
              capabilities.canViewOrders ? 'hover:bg-slate-50/70 cursor-pointer group' : ''
            }`}
            title={capabilities.canViewOrders ? 'Click to view all pending orders' : undefined}
          >
            <span className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider block truncate group-hover:text-slate-600 transition-colors">
              Pending Orders
            </span>
            {isInitialLoading ? (
              <div className="h-7 w-16 bg-slate-200/80 rounded animate-pulse my-0.5" />
            ) : (
              <h3 className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight">
                {todayAndPending?.pendingOrdersCount ?? 0}
              </h3>
            )}
            {isInitialLoading ? (
              <div className="h-3.5 w-36 bg-slate-200/80 rounded animate-pulse" />
            ) : (
              <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight line-clamp-1 sm:line-clamp-none">
                {capabilities.canViewFinancials
                  ? `৳${(todayAndPending?.pendingAmount ?? 0).toLocaleString()} awaiting confirmation`
                  : 'awaiting confirmation'}
              </p>
            )}
          </div>

          {/* 4. Avg Order Value (Financial Roles Only) */}
          {capabilities.canViewFinancials && (
            <div className="p-3.5 sm:p-5 lg:p-6 space-y-1 hover:bg-slate-50/50 transition-colors">
              <span className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider block truncate">
                Avg Order Value
              </span>
              {isInitialLoading ? (
                <div className="h-7 w-20 bg-slate-200/80 rounded animate-pulse my-0.5" />
              ) : (
                <h3 className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight">
                  ৳{(todayAndPending?.avgOrderValue ?? 0).toLocaleString()}
                </h3>
              )}
              {isInitialLoading ? (
                <div className="h-3.5 w-28 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight line-clamp-1 sm:line-clamp-none">
                  active orders in {activeRangeLabel.toLowerCase()}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 1.5 Order Status Progress Breakdown */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieChartIcon className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-bold text-slate-900 tracking-tight">Order Status</h3>
          </div>
          {isInitialLoading ? (
            <div className="h-3.5 w-24 bg-slate-200/80 rounded animate-pulse" />
          ) : (
            <span className="text-xs text-slate-400 font-medium">
              {orderStatusBreakdown?.total ?? 0} orders in period
            </span>
          )}
        </div>

        {/* Multi-segment Colored Status Bar */}
        <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-100 shadow-inner">
          {isInitialLoading ? (
            <div className="w-full h-full bg-slate-200/80 animate-pulse rounded-full" />
          ) : (
            <>
              {(orderStatusBreakdown?.needsReviewCount ?? 0) > 0 && (
                <div
                  style={{ width: `${orderStatusBreakdown?.needsReviewWidth ?? 0}%` }}
                  className="bg-orange-500 h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                  title={`Needs Review: ${orderStatusBreakdown?.needsReviewCount} (${orderStatusBreakdown?.needsReviewPct}%)`}
                />
              )}
              {(orderStatusBreakdown?.pendingCount ?? 0) > 0 && (
                <div
                  style={{ width: `${orderStatusBreakdown?.pendingWidth ?? 0}%` }}
                  className="bg-amber-500 h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                  title={`Pending: ${orderStatusBreakdown?.pendingCount} (${orderStatusBreakdown?.pendingPct}%)`}
                />
              )}
              {(orderStatusBreakdown?.confirmedCount ?? 0) > 0 && (
                <div
                  style={{ width: `${orderStatusBreakdown?.confirmedWidth ?? 0}%` }}
                  className="bg-blue-600 h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                  title={`Confirmed: ${orderStatusBreakdown?.confirmedCount} (${orderStatusBreakdown?.confirmedPct}%)`}
                />
              )}
              {(orderStatusBreakdown?.shippedCount ?? 0) > 0 && (
                <div
                  style={{ width: `${orderStatusBreakdown?.shippedWidth ?? 0}%` }}
                  className="bg-purple-600 h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                  title={`Shipped: ${orderStatusBreakdown?.shippedCount} (${orderStatusBreakdown?.shippedPct}%)`}
                />
              )}
              {(orderStatusBreakdown?.deliveredCount ?? 0) > 0 && (
                <div
                  style={{ width: `${orderStatusBreakdown?.deliveredWidth ?? 0}%` }}
                  className="bg-emerald-600 h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                  title={`Delivered: ${orderStatusBreakdown?.deliveredCount} (${orderStatusBreakdown?.deliveredPct}%)`}
                />
              )}
              {(orderStatusBreakdown?.cancelledCount ?? 0) > 0 && (
                <div
                  style={{ width: `${orderStatusBreakdown?.cancelledWidth ?? 0}%` }}
                  className="bg-rose-500 h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                  title={`Cancelled: ${orderStatusBreakdown?.cancelledCount} (${orderStatusBreakdown?.cancelledPct}%)`}
                />
              )}
              {(orderStatusBreakdown?.returnedCount ?? 0) > 0 && (
                <div
                  style={{ width: `${orderStatusBreakdown?.returnedWidth ?? 0}%` }}
                  className="bg-amber-700 h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                  title={`Returned: ${orderStatusBreakdown?.returnedCount} (${orderStatusBreakdown?.returnedPct}%)`}
                />
              )}
            </>
          )}
        </div>

        {/* Status Cards Grid (Includes Needs Review & Returned when present) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 pt-1">
          {(orderStatusBreakdown?.needsReviewCount ?? 0) > 0 && (
            <div
              onClick={
                capabilities.canViewOrders
                  ? () => handleNavigate('orders', 'Needs Review')
                  : undefined
              }
              className={`bg-white rounded-xl border border-orange-200/90 p-3 sm:p-4 flex items-center gap-3.5 shadow-xs transition-all ${
                capabilities.canViewOrders
                  ? 'hover:border-orange-300 hover:shadow-sm cursor-pointer group'
                  : ''
              }`}
              title={capabilities.canViewOrders ? 'Filter Needs Review orders' : undefined}
            >
              <div className="w-10 h-10 rounded-full bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-orange-500 group-hover:scale-110 transition-transform" />
              </div>
              <div className="min-w-0">
                <div className="text-xl sm:text-2xl font-bold text-orange-600 tracking-tight leading-none mb-1">
                  {orderStatusBreakdown?.needsReviewCount ?? 0}
                </div>
                <div className="text-xs text-slate-500 font-medium truncate">
                  Review · {orderStatusBreakdown?.needsReviewPct ?? 0}%
                </div>
              </div>
            </div>
          )}

          {/* Pending */}
          <div
            onClick={
              capabilities.canViewOrders ? () => handleNavigate('orders', 'Pending') : undefined
            }
            className={`bg-white rounded-xl border border-slate-200/80 p-3 sm:p-4 flex items-center gap-3.5 shadow-xs transition-all ${
              capabilities.canViewOrders
                ? 'hover:border-slate-300 hover:shadow-sm cursor-pointer group'
                : ''
            }`}
            title={capabilities.canViewOrders ? 'Filter Pending orders' : undefined}
          >
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-amber-500 group-hover:scale-110 transition-transform" />
            </div>
            <div className="min-w-0">
              {isInitialLoading ? (
                <div className="h-6 w-10 bg-slate-200/80 rounded animate-pulse mb-1" />
              ) : (
                <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
                  {orderStatusBreakdown?.pendingCount ?? 0}
                </div>
              )}
              {isInitialLoading ? (
                <div className="h-3 w-16 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <div className="text-xs text-slate-500 font-medium truncate">
                  Pending · {orderStatusBreakdown?.pendingPct ?? 0}%
                </div>
              )}
            </div>
          </div>

          {/* Confirmed */}
          <div
            onClick={
              capabilities.canViewOrders ? () => handleNavigate('orders', 'Confirmed') : undefined
            }
            className={`bg-white rounded-xl border border-slate-200/80 p-3 sm:p-4 flex items-center gap-3.5 shadow-xs transition-all ${
              capabilities.canViewOrders
                ? 'hover:border-slate-300 hover:shadow-sm cursor-pointer group'
                : ''
            }`}
            title={capabilities.canViewOrders ? 'Filter Confirmed orders' : undefined}
          >
            <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-blue-600 group-hover:scale-110 transition-transform" />
            </div>
            <div className="min-w-0">
              {isInitialLoading ? (
                <div className="h-6 w-10 bg-slate-200/80 rounded animate-pulse mb-1" />
              ) : (
                <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
                  {orderStatusBreakdown?.confirmedCount ?? 0}
                </div>
              )}
              {isInitialLoading ? (
                <div className="h-3 w-16 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <div className="text-xs text-slate-500 font-medium truncate">
                  Confirmed · {orderStatusBreakdown?.confirmedPct ?? 0}%
                </div>
              )}
            </div>
          </div>

          {/* Shipped */}
          <div
            onClick={
              capabilities.canViewOrders ? () => handleNavigate('orders', 'Shipped') : undefined
            }
            className={`bg-white rounded-xl border border-slate-200/80 p-3 sm:p-4 flex items-center gap-3.5 shadow-xs transition-all ${
              capabilities.canViewOrders
                ? 'hover:border-slate-300 hover:shadow-sm cursor-pointer group'
                : ''
            }`}
            title={capabilities.canViewOrders ? 'Filter Shipped orders' : undefined}
          >
            <div className="w-10 h-10 rounded-full bg-purple-50 text-purple-500 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-purple-500 group-hover:scale-110 transition-transform" />
            </div>
            <div className="min-w-0">
              {isInitialLoading ? (
                <div className="h-6 w-10 bg-slate-200/80 rounded animate-pulse mb-1" />
              ) : (
                <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
                  {orderStatusBreakdown?.shippedCount ?? 0}
                </div>
              )}
              {isInitialLoading ? (
                <div className="h-3 w-16 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <div className="text-xs text-slate-500 font-medium truncate">
                  Shipped · {orderStatusBreakdown?.shippedPct ?? 0}%
                </div>
              )}
            </div>
          </div>

          {/* Delivered */}
          <div
            onClick={
              capabilities.canViewOrders ? () => handleNavigate('orders', 'Delivered') : undefined
            }
            className={`bg-white rounded-xl border border-slate-200/80 p-3 sm:p-4 flex items-center gap-3.5 shadow-xs transition-all ${
              capabilities.canViewOrders
                ? 'hover:border-slate-300 hover:shadow-sm cursor-pointer group'
                : ''
            }`}
            title={capabilities.canViewOrders ? 'Filter Delivered orders' : undefined}
          >
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 group-hover:scale-110 transition-transform" />
            </div>
            <div className="min-w-0">
              {isInitialLoading ? (
                <div className="h-6 w-10 bg-slate-200/80 rounded animate-pulse mb-1" />
              ) : (
                <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
                  {orderStatusBreakdown?.deliveredCount ?? 0}
                </div>
              )}
              {isInitialLoading ? (
                <div className="h-3 w-16 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <div className="text-xs text-slate-500 font-medium truncate">
                  Delivered · {orderStatusBreakdown?.deliveredPct ?? 0}%
                </div>
              )}
            </div>
          </div>

          {/* Cancelled */}
          <div
            onClick={
              capabilities.canViewOrders ? () => handleNavigate('orders', 'Cancelled') : undefined
            }
            className={`bg-white rounded-xl border border-slate-200/80 p-3 sm:p-4 flex items-center gap-3.5 shadow-xs transition-all ${
              capabilities.canViewOrders
                ? 'hover:border-slate-300 hover:shadow-sm cursor-pointer group'
                : ''
            }`}
            title={capabilities.canViewOrders ? 'Filter Cancelled orders' : undefined}
          >
            <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
              <XCircle className="w-5 h-5 text-rose-500 group-hover:scale-110 transition-transform" />
            </div>
            <div className="min-w-0">
              {isInitialLoading ? (
                <div className="h-6 w-10 bg-slate-200/80 rounded animate-pulse mb-1" />
              ) : (
                <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
                  {orderStatusBreakdown?.cancelledCount ?? 0}
                </div>
              )}
              {isInitialLoading ? (
                <div className="h-3 w-16 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <div className="text-xs text-slate-500 font-medium truncate">
                  Cancelled · {orderStatusBreakdown?.cancelledPct ?? 0}%
                </div>
              )}
            </div>
          </div>

          {/* Returned (shown when present so it is never conflated with Cancelled) */}
          {(orderStatusBreakdown?.returnedCount ?? 0) > 0 && (
            <div
              onClick={
                capabilities.canViewOrders ? () => handleNavigate('orders', 'Returned') : undefined
              }
              className={`bg-white rounded-xl border border-amber-200/80 p-3 sm:p-4 flex items-center gap-3.5 shadow-xs transition-all ${
                capabilities.canViewOrders
                  ? 'hover:border-amber-300 hover:shadow-sm cursor-pointer group'
                  : ''
              }`}
              title={capabilities.canViewOrders ? 'Filter Returned orders' : undefined}
            >
              <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5 text-amber-600 group-hover:scale-110 transition-transform" />
              </div>
              <div className="min-w-0">
                <div className="text-xl sm:text-2xl font-bold text-amber-700 tracking-tight leading-none mb-1">
                  {orderStatusBreakdown?.returnedCount ?? 0}
                </div>
                <div className="text-xs text-slate-500 font-medium truncate">
                  Returned · {orderStatusBreakdown?.returnedPct ?? 0}%
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Dynamic Sales & Orders Velocity Chart (Plots BOTH Revenue & Orders across selected range) */}
        <div className="lg:col-span-8 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {capabilities.canViewFinancials
                  ? 'Revenue & Order Volume Trend'
                  : 'Order Volume Trend'}
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                {GRANULARITY_LABELS[summary?.trendGranularity ?? 'daily']}{' '}
                {capabilities.canViewFinancials
                  ? 'delivered revenue (BDT) vs total orders placed'
                  : 'total orders placed'}{' '}
                · {activeRangeLabel}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
              {capabilities.canViewFinancials && (
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  Revenue (৳)
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400/70" />
                Orders
              </span>
            </div>
          </div>

          <div className="h-72 w-full pt-2">
            {isInitialLoading ? (
              <div className="h-full w-full rounded-xl bg-slate-50 border border-dashed border-slate-200 flex flex-col justify-end p-4 gap-2 animate-pulse">
                <div className="flex items-end gap-3 h-48 w-full justify-between">
                  <div className="w-10 bg-slate-200 rounded-t h-20" />
                  <div className="w-10 bg-slate-200 rounded-t h-36" />
                  <div className="w-10 bg-slate-200 rounded-t h-28" />
                  <div className="w-10 bg-slate-200 rounded-t h-44" />
                  <div className="w-10 bg-slate-200 rounded-t h-32" />
                  <div className="w-10 bg-slate-200 rounded-t h-40" />
                  <div className="w-10 bg-slate-200 rounded-t h-48" />
                </div>
                <div className="h-3 w-full bg-slate-200 rounded" />
              </div>
            ) : salesTrendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                No trend data available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={salesTrendData}
                  margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis
                    dataKey="day"
                    stroke="#94a3b8"
                    fontSize={11}
                    minTickGap={18}
                  />
                  {capabilities.canViewFinancials && (
                    <YAxis
                      yAxisId="revenue"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickFormatter={(v) => (v >= 1000 ? `৳${(v / 1000).toFixed(0)}k` : `৳${v}`)}
                    />
                  )}
                  <YAxis
                    yAxisId="orders"
                    orientation={capabilities.canViewFinancials ? 'right' : 'left'}
                    stroke="#94a3b8"
                    fontSize={11}
                    allowDecimals={false}
                  />
                  <Tooltip
                    formatter={(val: any, name: any) => [
                      name === 'revenue'
                        ? `৳${Number(val || 0).toLocaleString()}`
                        : `${Number(val || 0)} orders`,
                      name === 'revenue' ? 'Delivered Revenue' : 'Orders Placed',
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    yAxisId="orders"
                    dataKey="orders"
                    fill="#818cf8"
                    fillOpacity={0.35}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={24}
                  />
                  {capabilities.canViewFinancials && (
                    <Area
                      yAxisId="revenue"
                      type="monotone"
                      dataKey="revenue"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#colorRev)"
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Order Status Distribution Donut */}
        <div className="lg:col-span-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Order Status Breakdown</h3>
            <p className="text-xs text-slate-500 font-medium">
              Distribution across active order lifecycle
            </p>
          </div>

          <div className="h-56 w-full relative flex items-center justify-center">
            {isInitialLoading ? (
              <div className="w-32 h-32 rounded-full border-8 border-slate-200/80 border-t-blue-500/80 animate-pulse" />
            ) : statusPieData.length === 0 ? (
              <div className="text-center text-slate-400 text-xs">No orders in period</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusPieData}
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {statusPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${val} orders`, name]}
                    contentStyle={{
                      borderRadius: '12px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Complete Legend (No truncation!) */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            {isInitialLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-1.5 animate-pulse">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-200 shrink-0" />
                  <div className="h-3 w-14 bg-slate-200 rounded" />
                </div>
              ))
            ) : (
              statusPieData.map((item) => (
                <div key={item.name} className="flex items-center gap-1.5 text-[11px] min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-slate-600 truncate">{item.name}:</span>
                  <span className="font-bold text-slate-900 shrink-0">{item.value}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. Secondary Multi-Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Selling Products Bar */}
        <div className="lg:col-span-6 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Top Selling Products</h3>
              <p className="text-xs text-slate-500 font-medium">
                Active unit sales (excl. cancelled &amp; returned)
              </p>
            </div>
            <Package className="w-5 h-5 text-indigo-500" />
          </div>

          <div className="h-60 w-full pt-2">
            {isInitialLoading ? (
              <div className="h-full w-full rounded-xl bg-slate-50 border border-dashed border-slate-200 flex flex-col justify-center p-4 gap-3 animate-pulse">
                <div className="h-5 bg-slate-200 rounded w-3/4" />
                <div className="h-5 bg-slate-200 rounded w-1/2" />
                <div className="h-5 bg-slate-200 rounded w-2/3" />
                <div className="h-5 bg-slate-200 rounded w-5/6" />
              </div>
            ) : topProductsData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                No product sales recorded in selected range.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topProductsData}
                  layout="vertical"
                  margin={{ top: 0, right: 15, left: -10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#94a3b8"
                    fontSize={11}
                    width={108}
                  />
                  <Tooltip
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullName || payload?.[0]?.payload?.name || ''
                    }
                    formatter={(val: any, _name: any, item: any) => {
                      const rev = item?.payload?.revenue;
                      if (capabilities.canViewFinancials && typeof rev === 'number' && rev > 0) {
                        return [`${val} units (৳${rev.toLocaleString()})`, 'Units Sold'];
                      }
                      return [`${val} units`, 'Units Sold'];
                    }}
                    contentStyle={{
                      borderRadius: '12px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="quantity" fill="#6366f1" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* District Demand Ranking Bar */}
        <div className="lg:col-span-6 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Sales by District / Zone</h3>
              <p className="text-xs text-slate-500 font-medium">
                Active order destination concentration across Bangladesh
              </p>
            </div>
            <Truck className="w-5 h-5 text-emerald-500" />
          </div>

          <div className="h-60 w-full pt-2">
            {isInitialLoading ? (
              <div className="h-full w-full rounded-xl bg-slate-50 border border-dashed border-slate-200 flex items-end justify-between p-4 gap-3 animate-pulse">
                <div className="w-8 bg-slate-200 rounded-t h-28" />
                <div className="w-8 bg-slate-200 rounded-t h-40" />
                <div className="w-8 bg-slate-200 rounded-t h-20" />
                <div className="w-8 bg-slate-200 rounded-t h-32" />
                <div className="w-8 bg-slate-200 rounded-t h-44" />
              </div>
            ) : districtData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                No orders recorded for district mapping.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={districtData}
                  margin={{ top: 10, right: 10, left: -15, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="district" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    formatter={(val) => [`${val} orders`, 'Active Orders']}
                    contentStyle={{
                      borderRadius: '12px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="orders" fill="#10b981" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* 4. Operational Lists (RBAC-scoped Low Stock Watchlist & Pending Reviews) */}
      {showWatchlistRow && (
        <div
          className={`grid grid-cols-1 ${
            (capabilities.canViewInventory || capabilities.canCreateProducts) &&
            capabilities.canViewReviews
              ? 'md:grid-cols-2'
              : ''
          } gap-6`}
        >
          {/* Low Stock Alert List */}
          {(capabilities.canViewInventory || capabilities.canCreateProducts) && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
                  <span>
                    Low Stock Watchlist ({isInitialLoading ? '…' : lowStock.totalCount})
                  </span>
                </h3>
                {capabilities.canViewInventory && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('inventory')}
                    className="text-xs sm:text-[13px] font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Inventory</span>
                    <span>→</span>
                  </button>
                )}
              </div>

              {isInitialLoading ? (
                <div className="space-y-2 animate-pulse">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-between"
                    >
                      <div className="space-y-1.5 w-2/3">
                        <div className="h-3.5 bg-slate-200 rounded w-3/4" />
                        <div className="h-2.5 bg-slate-200 rounded w-1/3" />
                      </div>
                      <div className="h-5 w-16 bg-slate-200 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : lowStock.items.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs sm:text-sm font-medium">
                  All inventory levels healthy!
                </div>
              ) : (
                <div className="space-y-2">
                  {lowStock.items.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-xl border border-rose-100 bg-rose-50/40 flex items-center justify-between text-xs sm:text-sm"
                    >
                      <div className="truncate pr-2">
                        <span className="font-semibold text-slate-900 block truncate">
                          {p.name}
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium">
                          SKU: {p.sku || 'N/A'}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] shrink-0 ${
                          p.isOutOfStock || p.stockQuantity <= 0
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {p.isOutOfStock || p.stockQuantity <= 0
                          ? 'Out of Stock'
                          : `${p.stockQuantity} Left`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Pending Reviews Moderation */}
          {capabilities.canViewReviews && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-500 shrink-0" />
                  <span>
                    Pending Reviews ({isInitialLoading ? '…' : pendingReviews.totalCount})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => handleNavigate('reviews')}
                  className="text-xs sm:text-[13px] font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Moderate</span>
                  <span>→</span>
                </button>
              </div>

              {isInitialLoading ? (
                <div className="space-y-2 animate-pulse">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-slate-100 bg-slate-50 space-y-2"
                    >
                      <div className="flex justify-between">
                        <div className="h-3.5 bg-slate-200 rounded w-1/3" />
                        <div className="h-3.5 bg-slate-200 rounded w-12" />
                      </div>
                      <div className="h-3 bg-slate-200 rounded w-5/6" />
                    </div>
                  ))}
                </div>
              ) : pendingReviews.items.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs sm:text-sm font-medium">
                  No reviews waiting for moderation.
                </div>
              ) : (
                <div className="space-y-2">
                  {pendingReviews.items.map((r) => (
                    <div
                      key={r.id}
                      className="p-2.5 rounded-xl border border-slate-100 bg-slate-50 text-xs sm:text-sm space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{r.userName}</span>
                        <span className="text-amber-500 font-bold">★ {r.rating}/5</span>
                      </div>
                      <p className="text-xs text-slate-600 font-medium line-clamp-1 italic">
                        &ldquo;{r.comment}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. Operational Quick Lists: Recent Orders (RBAC-gated: orders:view) */}
      {capabilities.canViewOrders && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-blue-600 shrink-0" />
              <h3 className="text-base font-bold text-slate-900 tracking-tight">Recent Orders</h3>
            </div>
            <button
              type="button"
              onClick={() => handleNavigate('orders')}
              className="text-xs sm:text-[13px] font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>View All Orders</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-100 rounded-2xl">
            <table className="w-full text-left text-[12px] min-w-[680px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[12px]">
                <tr>
                  <th className="py-3 px-3.5 sm:px-4">Order</th>
                  <th className="py-3 px-3.5 sm:px-4">Date</th>
                  <th className="py-3 px-3.5 sm:px-4">Customer</th>
                  <th className="py-3 px-3.5 sm:px-4">Total</th>
                  <th className="py-3 px-3.5 sm:px-4">Payment</th>
                  <th className="py-3 px-3.5 sm:px-4">Status</th>
                  {capabilities.canEditOrders && (
                    <th className="py-3 px-3.5 sm:px-4 text-right">Quick Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700 text-[12px]">
                {isInitialLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={`skel-row-${i}`} className="animate-pulse">
                      <td className="py-3.5 px-3.5 sm:px-4">
                        <div className="h-4 w-16 bg-slate-200/80 rounded" />
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4">
                        <div className="h-4 w-20 bg-slate-200/80 rounded" />
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4">
                        <div className="h-4 w-28 bg-slate-200/80 rounded mb-1" />
                        <div className="h-3 w-20 bg-slate-200/60 rounded" />
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4">
                        <div className="h-4 w-14 bg-slate-200/80 rounded" />
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4">
                        <div className="h-5 w-16 bg-slate-200/80 rounded-lg" />
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4">
                        <div className="h-5 w-16 bg-slate-200/80 rounded-full" />
                      </td>
                      {capabilities.canEditOrders && (
                        <td className="py-3.5 px-3.5 sm:px-4 text-right">
                          <div className="h-6 w-16 bg-slate-200/80 rounded-lg ml-auto" />
                        </td>
                      )}
                    </tr>
                  ))
                ) : recentOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={capabilities.canEditOrders ? 7 : 6}
                      className="py-8 text-center text-slate-400 font-medium"
                    >
                      No orders recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentOrders.map((order) => {
                    const isUpdating = Boolean(updatingOrderIds[order.id]);
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-3.5 sm:px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleNavigate('orders', order.id)}
                            className="font-bold text-blue-600 hover:text-blue-700 hover:underline text-[14px] cursor-pointer"
                            title={`Inspect Order #${order.id}`}
                          >
                            #{order.id}
                          </button>
                        </td>
                        <td className="py-3.5 px-3.5 sm:px-4 text-[12px] text-slate-600 font-medium whitespace-nowrap">
                          {order.createdAt
                            ? new Date(order.createdAt).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—'}
                        </td>
                        <td className="py-3.5 px-3.5 sm:px-4 text-[12px]">
                          <div className="font-semibold text-slate-900 text-[14px] leading-tight">
                            {order.customerName}
                          </div>
                          <div className="text-[12px] text-slate-500 font-medium leading-tight mt-0.5">
                            {order.customerPhone}
                          </div>
                        </td>
                        <td className="py-3.5 px-3.5 sm:px-4 font-bold text-blue-600 text-[13px] whitespace-nowrap">
                          ৳{order.totalAmount.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-3.5 sm:px-4 text-[12px]">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-[12px] font-semibold text-slate-700 whitespace-nowrap">
                            {order.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3.5 px-3.5 sm:px-4 text-[12px]">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-bold whitespace-nowrap ${
                              order.orderStatus === 'Delivered'
                                ? 'bg-emerald-50 text-emerald-700'
                                : order.orderStatus === 'Cancelled' ||
                                    order.orderStatus === 'Returned'
                                  ? 'bg-rose-50 text-rose-700'
                                  : order.orderStatus === 'Needs Review'
                                    ? 'bg-orange-50 text-orange-700'
                                    : order.orderStatus === 'Pending'
                                      ? 'bg-amber-50 text-amber-700'
                                      : order.orderStatus === 'Shipped' ||
                                          order.orderStatus === 'Out for Delivery'
                                        ? 'bg-purple-50 text-purple-700'
                                        : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {order.orderStatus}
                          </span>
                        </td>
                        {capabilities.canEditOrders && (
                          <td className="py-3.5 px-3.5 sm:px-4 text-right text-[12px]">
                            {order.orderStatus === 'Pending' ? (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleQuickStatusChange(order.id, 'Confirmed')}
                                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer active:scale-95"
                              >
                                {isUpdating ? 'Updating…' : 'Confirm'}
                              </button>
                            ) : order.orderStatus === 'Confirmed' ? (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleQuickStatusChange(order.id, 'Shipped')}
                                className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer active:scale-95"
                              >
                                {isUpdating ? 'Updating…' : 'Ship'}
                              </button>
                            ) : (
                              <span className="text-[12px] text-slate-400 inline-block pr-3">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
