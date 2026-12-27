import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Download,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Package,
  Users,
  CheckCircle2,
  ChevronDown,
  X,
  CalendarRange,
  Search,
  Copy,
  Check,
  RotateCcw,
  Trophy,
  FileSpreadsheet,
  User,
  ShoppingCart,
  RotateCw,
  Percent,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { getApiUrl } from '../../utils/api';
import { ModernDateRangePicker } from './common/ModernDateRangePicker';
import type { DashboardDatePreset } from '../../utils/dashboardMetrics';
import type {
  ProductBuyersResponseData,
  ReportsCatalogProductOption,
  ReportsSummaryData,
} from '../../utils/reportsMetrics';

interface ReportsManagerProps {
  onNavigate?: (tab: string, subTab?: string) => void;
}

const PRESET_BUTTONS: ReadonlyArray<{ id: DashboardDatePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'all', label: 'All Time' },
];

const formatStockLabel = (item: {
  stock: number;
  trackStock: boolean;
  allowBackorder: boolean;
  isOutOfStock: boolean;
  lowStockThreshold: number;
}) => {
  if (!item.trackStock) {
    return {
      text: 'Unlimited',
      className: 'bg-slate-50 text-slate-600 border-slate-200',
    };
  }
  if (item.allowBackorder && item.stock <= 0) {
    return {
      text: 'Backorder',
      className: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }
  if (item.isOutOfStock || item.stock <= 0) {
    return {
      text: 'Out of Stock',
      className: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (item.stock <= item.lowStockThreshold) {
    return {
      text: `${item.stock} left`,
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    text: `${item.stock} left`,
    className: 'bg-slate-50 text-slate-700 border-slate-200',
  };
};

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Confirmed':
    case 'Processing':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Shipped':
    case 'Out for Delivery':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Needs Review':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'Returned':
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Pending':
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
};

const getPaymentStatusBadge = (paymentStatus: string) => {
  switch (paymentStatus) {
    case 'Paid':
      return 'bg-emerald-100 text-emerald-800';
    case 'Failed':
      return 'bg-rose-100 text-rose-800';
    case 'Refunded':
      return 'bg-slate-100 text-slate-700';
    case 'Partially Paid':
      return 'bg-blue-100 text-blue-800';
    default:
      return 'bg-amber-100 text-amber-800';
  }
};

export const ReportsManager: React.FC<ReportsManagerProps> = ({ onNavigate }) => {
  const { orders, products, customers, expenses, showToast, can } = useShop();

  const [dateRange, setDateRange] = useState<DashboardDatePreset>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [isCustomDropdownOpen, setIsCustomDropdownOpen] = useState(false);
  const customDropdownRef = useRef<HTMLDivElement>(null);

  // Server-authoritative summary state
  const [summary, setSummary] = useState<ReportsSummaryData | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // Product Buyers State
  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    try {
      return localStorage.getItem('uniqdrop_selected_product_report') || '';
    } catch {
      return '';
    }
  });
  const [productCustomerSearch, setProductCustomerSearch] = useState<string>('');
  const [productCustomerTimeframe, setProductCustomerTimeframe] = useState<'all' | 'dateRange'>('all');
  const [buyersData, setBuyersData] = useState<ProductBuyersResponseData | null>(null);
  const [isLoadingBuyers, setIsLoadingBuyers] = useState<boolean>(false);
  const [buyersError, setBuyersError] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<string | null>(null);

  // Clipboard state with cleanup timer ref
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const tzOffsetMinutes = useMemo(() => new Date().getTimezoneOffset(), []);

  // Compact reactive signature to refresh report when ShopContext syncs new data
  const contextVersionSignature = useMemo(() => {
    const oSig = orders.length > 0 ? `${orders.length}:${orders[0]?.updatedAt || orders[0]?.id || ''}` : '0';
    const pSig = products.length > 0 ? `${products.length}:${products[0]?.updatedAt || products[0]?.id || ''}` : '0';
    const cSig = customers.length > 0 ? `${customers.length}:${customers[0]?.id || ''}` : '0';
    const eSig = expenses.length > 0 ? `${expenses.length}:${expenses[0]?.id || ''}` : '0';
    return `${oSig}|${pSig}|${cSig}|${eSig}`;
  }, [orders, products, customers, expenses]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyPhone = async (phone: string) => {
    if (!phone || phone === 'N/A') return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(phone);
      } else {
        const ta = document.createElement('textarea');
        ta.value = phone;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('Clipboard copy unsupported');
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      setCopiedPhone(phone);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPhone(null);
        copyTimerRef.current = null;
      }, 2000);
      showToast('Phone number copied to clipboard!', 'success');
    } catch {
      showToast('Could not copy phone number', 'error');
    }
  };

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

  const buildFilterQueryParams = useCallback(() => {
    const params = new URLSearchParams();
    params.set('preset', dateRange);
    params.set('tzOffset', String(tzOffsetMinutes));
    if (dateRange === 'custom') {
      if (customStartDate) params.set('start', customStartDate);
      if (customEndDate) params.set('end', customEndDate);
    }
    return params;
  }, [dateRange, customStartDate, customEndDate, tzOffsetMinutes]);

  const fetchSummary = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setSummaryError(null);
        const params = buildFilterQueryParams();
        const res = await fetch(getApiUrl(`/api/admin/reports/summary?${params.toString()}`), {
          signal,
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `Failed to load analytics (${res.status})`);
        }
        const data = await res.json();
        if (data && data.success) {
          setSummary(data);
        } else {
          throw new Error(data?.error || 'Unexpected analytics response');
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setSummaryError(err?.message || 'Unable to load analytics report.');
      } finally {
        if (!signal?.aborted) {
          setIsLoadingSummary(false);
        }
      }
    },
    [buildFilterQueryParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchSummary(controller.signal);
    return () => controller.abort();
  }, [fetchSummary, contextVersionSignature]);

  const capabilities = summary?.capabilities ?? {
    canViewFinancials: can('orders', 'view') || can('payments', 'view') || can('dashboard', 'export'),
    canViewOrders: can('orders', 'view'),
    canViewCustomers: can('customers', 'view') || can('orders', 'view'),
    canViewBuyers: can('orders', 'view') || can('customers', 'view'),
    canExportReports: can('dashboard', 'export'),
    canExportBuyers:
      can('dashboard', 'export') &&
      (can('orders', 'view') || can('customers', 'view')) &&
      (can('orders', 'export') || can('customers', 'export')),
  };

  const catalogProducts = summary?.catalogProducts ?? [];
  const topBestSellers = summary?.topBestSellers ?? [];

  // Auto-select valid product & auto-recover if saved localStorage ID was deleted
  useEffect(() => {
    if (!summary) return;
    const isValidSelection =
      Boolean(selectedProductId) &&
      (catalogProducts.some((p) => p.id === selectedProductId) ||
        topBestSellers.some((p) => p.id === selectedProductId));

    if (!isValidSelection) {
      const nextId = topBestSellers[0]?.id || catalogProducts[0]?.id || '';
      if (nextId !== selectedProductId) {
        setSelectedProductId(nextId);
      }
    }
  }, [summary, catalogProducts, topBestSellers, selectedProductId]);

  useEffect(() => {
    try {
      if (selectedProductId) {
        localStorage.setItem('uniqdrop_selected_product_report', selectedProductId);
      } else {
        localStorage.removeItem('uniqdrop_selected_product_report');
      }
    } catch {
      // ignore storage errors
    }
  }, [selectedProductId]);

  // Fetch product buyers from server-authoritative PII-protected API
  const fetchProductBuyers = useCallback(
    async (signal?: AbortSignal) => {
      if (!capabilities.canViewBuyers || !selectedProductId) {
        setBuyersData(null);
        setIsLoadingBuyers(false);
        return;
      }
      setIsLoadingBuyers(true);
      setBuyersError(null);
      try {
        const params = buildFilterQueryParams();
        params.set('productId', selectedProductId);
        params.set('scope', productCustomerTimeframe);
        const res = await fetch(
          getApiUrl(`/api/admin/reports/product-buyers?${params.toString()}`),
          { signal }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `Failed to load buyer insights (${res.status})`);
        }
        const data = await res.json();
        if (data && data.success) {
          setBuyersData(data);
        } else {
          throw new Error(data?.error || 'Unexpected buyer insights response');
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setBuyersError(err?.message || 'Unable to load product buyers.');
      } finally {
        if (!signal?.aborted) {
          setIsLoadingBuyers(false);
        }
      }
    },
    [capabilities.canViewBuyers, selectedProductId, productCustomerTimeframe, buildFilterQueryParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchProductBuyers(controller.signal);
    return () => controller.abort();
  }, [fetchProductBuyers, contextVersionSignature]);

  // Client-side instant search filter over server-fetched buyer list
  const filteredProductBuyers = useMemo(() => {
    const list = buyersData?.buyers ?? [];
    const q = productCustomerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (b) =>
        b.customerName.toLowerCase().includes(q) ||
        b.customerPhone.toLowerCase().includes(q) ||
        b.orderId.toLowerCase().includes(q) ||
        b.district.toLowerCase().includes(q) ||
        b.fullAddress.toLowerCase().includes(q)
    );
  }, [buyersData?.buyers, productCustomerSearch]);

  // Hardened Server-Side CSV Export via Blob download (RBAC + CWE-1236 neutralized + Audit Logged + UTF-8 BOM)
  const triggerServerCsvExport = async (
    type: 'executive' | 'top-products' | 'product-buyers',
    fallbackFilename: string
  ) => {
    if (exportingType) return;
    setExportingType(type);
    try {
      const params = buildFilterQueryParams();
      params.set('type', type);
      if (type === 'product-buyers') {
        params.set('productId', selectedProductId);
        params.set('scope', productCustomerTimeframe);
        if (productCustomerSearch.trim()) {
          params.set('search', productCustomerSearch.trim());
        }
      }

      const res = await fetch(getApiUrl(`/api/admin/reports/export?${params.toString()}`));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || `Export failed (${res.status})`);
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const filenameMatch = /filename="?([^"]+)"?/i.exec(disposition);
      const filename = filenameMatch?.[1] || fallbackFilename;

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      showToast(`Downloaded ${filename} successfully!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to export CSV report.', 'error');
    } finally {
      setExportingType(null);
    }
  };

  const isInitialLoading = isLoadingSummary && summary === null;
  const financials = summary?.financials;
  const operations = summary?.operations;
  const customerAnalytics = summary?.customerAnalytics;
  const pnl = financials?.pnlPercentages;
  const timeframeLabel = summary?.range?.label || 'Last 30 Days';
  const topSellerUnits = topBestSellers[0]?.unitsSold || 1;

  const selectedProduct: ReportsCatalogProductOption | null = useMemo(() => {
    if (buyersData?.product) return buyersData.product;
    return catalogProducts.find((p) => p.id === selectedProductId) || null;
  }, [buyersData?.product, catalogProducts, selectedProductId]);

  const handleResetToDefault = () => {
    setDateRange('30d');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-2xs shrink-0">
            <BarChart3 className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Reports &amp; Analytics
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto w-full md:w-auto">
          {/* Date Range Selector */}
          <div className="relative flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs font-semibold gap-1 w-full sm:w-auto select-none">
            {PRESET_BUTTONS.map((item) => {
              const isActive = dateRange === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDateRange(item.id);
                    setIsCustomDropdownOpen(false);
                  }}
                  className={`relative px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors duration-200 cursor-pointer whitespace-nowrap text-xs sm:text-[13px] font-semibold ${
                    isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="reportsDateRangePill"
                      className="absolute inset-0 bg-blue-600 rounded-lg shadow-xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}

            {/* Custom Date Range Popover Button */}
            <div className="relative" ref={customDropdownRef}>
              <button
                type="button"
                onClick={() => setIsCustomDropdownOpen((prev) => !prev)}
                className={`relative px-2.5 sm:px-3 py-1.5 rounded-lg font-semibold text-xs sm:text-[13px] transition-colors duration-200 cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  dateRange === 'custom'
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Select custom date range"
              >
                {dateRange === 'custom' && (
                  <motion.div
                    layoutId="reportsDateRangePill"
                    className="absolute inset-0 bg-blue-600 rounded-lg shadow-xs pointer-events-none"
                    transition={{
                      type: 'spring',
                      stiffness: 450,
                      damping: 35,
                    }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>{dateRange === 'custom' ? timeframeLabel : 'Custom Date'}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform duration-200 ${
                      isCustomDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              <ModernDateRangePicker
                isOpen={isCustomDropdownOpen}
                startDate={customStartDate || summary?.range?.startDate}
                endDate={customEndDate || summary?.range?.endDate}
                isAllTime={dateRange === 'all'}
                onClose={() => setIsCustomDropdownOpen(false)}
                onSelectAllTime={() => {
                  setDateRange('all');
                  setCustomStartDate('');
                  setCustomEndDate('');
                }}
                onResetToDefault={handleResetToDefault}
                onApply={(start, end) => {
                  setCustomStartDate(start);
                  setCustomEndDate(end);
                  setDateRange('custom');
                  setIsCustomDropdownOpen(false);
                }}
              />
            </div>
          </div>

          {/* Top Executive Report Export (RBAC-gated: dashboard:export) */}
          {capabilities.canExportReports && (
            <button
              type="button"
              disabled={exportingType !== null || isInitialLoading}
              onClick={() => triggerServerCsvExport('executive', 'uniqdrop_executive_report.csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
              title="Export full Executive Financial & Operational Report CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingType === 'executive' ? 'Exporting…' : 'Export Report CSV'}</span>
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

      {/* KPI Overview Cards */}
      <div className="space-y-4">
        {/* Row 1: Financial Performance (Financial Roles Only) */}
        {capabilities.canViewFinancials && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* 1. Total Revenue */}
            <div className="group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-emerald-500 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Delivered Revenue
                </span>
                <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-50 text-emerald-600 group-hover:scale-105 transition-transform duration-200">
                  <DollarSign className="w-5 h-5" />
                </div>
              </div>
              <div>
                {isInitialLoading ? (
                  <div className="h-8 w-28 bg-slate-200/80 rounded-lg animate-pulse" />
                ) : (
                  <h2 className="text-2xl font-extrabold text-blue-600 tracking-tight">
                    ৳{(financials?.totalRevenue ?? 0).toLocaleString()}
                  </h2>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
                {isInitialLoading ? (
                  <div className="h-4 w-36 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                      <TrendingUp className="w-3 h-3" /> {operations?.deliveredCount ?? 0} delivered
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Active Vol: ৳{(financials?.grossSales ?? 0).toLocaleString()}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* 2. Gross Profit */}
            <div className="group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-blue-600 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-bold text-slate-500 uppercase tracking-wider"
                  title={
                    financials?.usedEstimatedCostFallback
                      ? 'Some delivered items lack a saved cost price; 55% fallback estimate applied'
                      : 'Calculated using exact product cost prices'
                  }
                >
                  {financials?.usedEstimatedCostFallback ? 'Est. Gross Profit' : 'Gross Profit'}
                </span>
                <div className="p-2 sm:p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:scale-105 transition-transform duration-200">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
              <div>
                {isInitialLoading ? (
                  <div className="h-8 w-28 bg-slate-200/80 rounded-lg animate-pulse" />
                ) : (
                  <h2
                    className={`text-2xl font-extrabold tracking-tight ${
                      (financials?.estimatedGrossProfit ?? 0) < 0 ? 'text-rose-600' : 'text-blue-600'
                    }`}
                  >
                    {(financials?.estimatedGrossProfit ?? 0) < 0
                      ? `-৳${Math.abs(financials?.estimatedGrossProfit ?? 0).toLocaleString()}`
                      : `৳${(financials?.estimatedGrossProfit ?? 0).toLocaleString()}`}
                  </h2>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
                {isInitialLoading ? (
                  <div className="h-4 w-36 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[11px]">
                      <TrendingUp className="w-3 h-3" />{' '}
                      {financials?.usedEstimatedCostFallback ? '~' : ''}
                      {financials?.grossMarginRate ?? 0}% margin
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      COGS: ৳{(financials?.productCost ?? 0).toLocaleString()}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* 3. Operating Expenses */}
            <div className="group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-rose-500 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Expenses
                </span>
                <div className="p-2 sm:p-2.5 rounded-xl bg-rose-50 text-rose-600 group-hover:scale-105 transition-transform duration-200">
                  <RotateCcw className="w-5 h-5" />
                </div>
              </div>
              <div>
                {isInitialLoading ? (
                  <div className="h-8 w-24 bg-slate-200/80 rounded-lg animate-pulse" />
                ) : (
                  <h2 className="text-2xl font-extrabold text-rose-600 tracking-tight">
                    ৳{(financials?.totalPeriodExpenses ?? 0).toLocaleString()}
                  </h2>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
                {isInitialLoading ? (
                  <div className="h-4 w-36 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[11px]">
                      {financials?.periodExpensesCount ?? 0} records
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Delivered: ৳{(financials?.totalRevenue ?? 0).toLocaleString()}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* 4. Net Profit */}
            <div className="group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-indigo-600 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {(financials?.netProfitAfterExpenses ?? 0) < 0 ? 'Net Loss' : 'Net Profit'}
                </span>
                <div className="p-2 sm:p-2.5 rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-105 transition-transform duration-200">
                  {(financials?.netProfitAfterExpenses ?? 0) < 0 ? (
                    <TrendingDown className="w-5 h-5 text-rose-600" />
                  ) : (
                    <TrendingUp className="w-5 h-5" />
                  )}
                </div>
              </div>
              <div>
                {isInitialLoading ? (
                  <div className="h-8 w-28 bg-slate-200/80 rounded-lg animate-pulse" />
                ) : (
                  <h2
                    className={`text-2xl font-extrabold tracking-tight ${
                      (financials?.netProfitAfterExpenses ?? 0) < 0
                        ? 'text-rose-600'
                        : 'text-blue-600'
                    }`}
                  >
                    {(financials?.netProfitAfterExpenses ?? 0) < 0
                      ? `-৳${Math.abs(financials?.netProfitAfterExpenses ?? 0).toLocaleString()}`
                      : `৳${(financials?.netProfitAfterExpenses ?? 0).toLocaleString()}`}
                  </h2>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
                {isInitialLoading ? (
                  <div className="h-4 w-36 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                        (financials?.netProfitAfterExpenses ?? 0) < 0
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      <TrendingUp className="w-3 h-3" /> {financials?.netProfitMargin ?? 0}% margin
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      After COGS &amp; expenses
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Row 2: Operational Quality & Conversion */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            capabilities.canViewFinancials ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } gap-3 sm:gap-4`}
        >
          {/* 5. Total Orders Placed */}
          <div className="group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-blue-500 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Orders Placed
              </span>
              <div className="p-2 sm:p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:scale-105 transition-transform duration-200">
                <Package className="w-5 h-5" />
              </div>
            </div>
            <div>
              {isInitialLoading ? (
                <div className="h-8 w-16 bg-slate-200/80 rounded-lg animate-pulse" />
              ) : (
                <h2 className="text-2xl font-extrabold text-blue-600 tracking-tight">
                  {operations?.totalOrdersCount ?? 0}
                </h2>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
              {isInitialLoading ? (
                <div className="h-4 w-32 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[11px]">
                    {operations?.activeOrdersCount ?? 0} active
                  </span>
                  {capabilities.canViewFinancials && (
                    <span className="text-[11px] text-slate-500 font-medium">
                      ৳{(financials?.grossSales ?? 0).toLocaleString()} gross
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* 6. Average Order Value (Financial Roles Only) */}
          {capabilities.canViewFinancials && (
            <div className="group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-teal-500 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Avg Order Value
                </span>
                <div className="p-2 sm:p-2.5 rounded-xl bg-teal-50 text-teal-600 group-hover:scale-105 transition-transform duration-200">
                  <DollarSign className="w-5 h-5" />
                </div>
              </div>
              <div>
                {isInitialLoading ? (
                  <div className="h-8 w-24 bg-slate-200/80 rounded-lg animate-pulse" />
                ) : (
                  <h2 className="text-2xl font-extrabold text-blue-600 tracking-tight">
                    ৳{(operations?.averageOrderValue ?? 0).toLocaleString()}
                  </h2>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
                {isInitialLoading ? (
                  <div className="h-4 w-36 bg-slate-200/80 rounded animate-pulse" />
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 font-bold text-[11px]">
                      Delivered: {operations?.deliveredCount ?? 0}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      ৳{(financials?.discountsGiven ?? 0).toLocaleString()} discounts
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 7. Delivery Rate */}
          <div className="group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 border-l-purple-500 shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Delivery Rate
              </span>
              <div className="p-2 sm:p-2.5 rounded-xl bg-purple-50 text-purple-600 group-hover:scale-105 transition-transform duration-200">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <div>
              {isInitialLoading ? (
                <div className="h-8 w-16 bg-slate-200/80 rounded-lg animate-pulse" />
              ) : (
                <h2 className="text-2xl font-extrabold text-purple-600 tracking-tight">
                  {operations?.deliverySuccessRate ?? 0}%
                </h2>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
              {isInitialLoading ? (
                <div className="h-4 w-36 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 font-bold text-[11px]">
                    <CheckCircle2 className="w-3 h-3" /> {operations?.deliveredCount ?? 0} delivered
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    {operations?.returnedCount ?? 0} ret · {operations?.cancelledCount ?? 0} cxl
                  </span>
                </>
              )}
            </div>
          </div>

          {/* 8. Return / Cancel Rate */}
          <div
            className={`group bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 border-l-2 ${
              (operations?.cancellationRate ?? 0) > 15 ? 'border-l-rose-500' : 'border-l-amber-500'
            } shadow-2xs hover:shadow-md hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-default space-y-2 sm:space-y-2.5`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Return / Cancel Rate
              </span>
              <div
                className={`p-2 sm:p-2.5 rounded-xl ${
                  (operations?.cancellationRate ?? 0) > 15
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-amber-50 text-amber-600'
                } group-hover:scale-105 transition-transform duration-200`}
              >
                <RotateCcw className="w-5 h-5" />
              </div>
            </div>
            <div>
              {isInitialLoading ? (
                <div className="h-8 w-16 bg-slate-200/80 rounded-lg animate-pulse" />
              ) : (
                <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  {(operations?.cancellationRate ?? 0).toFixed(1)}%
                </h2>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
              {isInitialLoading ? (
                <div className="h-4 w-36 bg-slate-200/80 rounded animate-pulse" />
              ) : (
                <>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                      (operations?.cancellationRate ?? 0) > 15
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3" /> {operations?.cancelledOrReturnedCount ?? 0} orders
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    COD benchmark: &lt;12%
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Section: Profit & Loss Summary + Customer Analytics */}
      <div
        className={`grid grid-cols-1 ${
          capabilities.canViewFinancials ? 'lg:grid-cols-2' : ''
        } gap-4 sm:gap-5`}
      >
        {/* Card 1: Profit & Loss Summary (Financial Roles Only) */}
        {capabilities.canViewFinancials && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-2xs cursor-default space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-blue-600 tracking-tight">
                  Profit &amp; Loss Summary
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200/60">
                {timeframeLabel} · delivered
              </span>
            </div>

            <p className="text-xs text-slate-500 font-medium">
              Where every ৳100 of delivered revenue goes
            </p>

            {/* Distinct-Color Overflow-Safe Progress Breakdown Bar */}
            <div className="space-y-2">
              <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-100">
                {isInitialLoading ? (
                  <div className="w-full h-full bg-slate-200/80 animate-pulse" />
                ) : (
                  <>
                    {(pnl?.cogsBarWidth ?? 0) > 0 && (
                      <div
                        className="bg-amber-500 h-full transition-all duration-500"
                        style={{ width: `${pnl?.cogsBarWidth ?? 0}%` }}
                        title={`COGS: ${(pnl?.cogsPct ?? 0).toFixed(1)}%`}
                      />
                    )}
                    {(pnl?.expensesBarWidth ?? 0) > 0 && (
                      <div
                        className="bg-rose-500 h-full transition-all duration-500"
                        style={{ width: `${pnl?.expensesBarWidth ?? 0}%` }}
                        title={`Expenses: ${(pnl?.expensesPct ?? 0).toFixed(1)}%`}
                      />
                    )}
                    {(pnl?.netBarWidth ?? 0) > 0 && (
                      <div
                        className="bg-emerald-500 h-full transition-all duration-500"
                        style={{ width: `${pnl?.netBarWidth ?? 0}%` }}
                        title={`Net Profit: ${(pnl?.netPct ?? 0).toFixed(1)}%`}
                      />
                    )}
                  </>
                )}
              </div>

              {/* Distinct-Color Legend */}
              <div className="flex items-center gap-4 text-xs font-semibold text-slate-600 flex-wrap">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                  <span>COGS {(pnl?.cogsPct ?? 0).toFixed(1)}%</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                  <span>Expenses {(pnl?.expensesPct ?? 0).toFixed(1)}%</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-xs inline-block ${
                      pnl?.isLoss ? 'bg-rose-700' : 'bg-emerald-500'
                    }`}
                  />
                  <span>
                    {pnl?.isLoss ? 'Net Loss' : 'Net'} {(pnl?.netPct ?? 0).toFixed(1)}%
                  </span>
                </span>
              </div>
            </div>

            {/* Breakdown Ledger Rows */}
            <div className="space-y-2 pt-1">
              <div className="bg-slate-50/70 hover:bg-slate-50 p-3 sm:p-3.5 rounded-xl flex items-center justify-between border border-slate-100/90 transition-colors">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-700">
                    Delivered Revenue (Net)
                  </span>
                </div>
                <span className="text-sm sm:text-base font-bold text-blue-600">
                  ৳{(financials?.totalRevenue ?? 0).toLocaleString()}
                </span>
              </div>

              <div className="bg-slate-50/70 hover:bg-slate-50 p-3 sm:p-3.5 rounded-xl flex items-center justify-between border border-slate-100/90 transition-colors">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-700">
                    Product Costs (COGS)
                  </span>
                </div>
                <span className="text-sm sm:text-base font-bold text-slate-700">
                  -৳{(financials?.productCost ?? 0).toLocaleString()}
                </span>
              </div>

              <div className="bg-slate-50/70 hover:bg-slate-50 p-3 sm:p-3.5 rounded-xl flex items-center justify-between border border-slate-100/90 transition-colors">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-700">
                    Business Expenses
                  </span>
                </div>
                <span className="text-sm sm:text-base font-bold text-rose-600">
                  -৳{(financials?.totalPeriodExpenses ?? 0).toLocaleString()}
                </span>
              </div>

              {/* Net Profit / Net Loss Banner */}
              <div
                className={`${
                  (financials?.netProfitAfterExpenses ?? 0) < 0 ? 'bg-rose-600' : 'bg-blue-600'
                } text-white rounded-xl p-3.5 sm:p-4 flex items-center justify-between shadow-xs`}
              >
                <div className="flex items-center gap-2.5 font-bold text-sm sm:text-base text-white">
                  {(financials?.netProfitAfterExpenses ?? 0) < 0 ? (
                    <TrendingDown className="w-4 h-4 text-white shrink-0" />
                  ) : (
                    <Trophy className="w-4 h-4 text-white shrink-0" />
                  )}
                  <span>
                    {(financials?.netProfitAfterExpenses ?? 0) < 0 ? 'Net Loss' : 'Net Profit'}
                  </span>
                </div>
                <span className="text-base sm:text-lg font-bold text-white tracking-tight">
                  {(financials?.netProfitAfterExpenses ?? 0) < 0
                    ? `-৳${Math.abs(financials?.netProfitAfterExpenses ?? 0).toLocaleString()}`
                    : `৳${(financials?.netProfitAfterExpenses ?? 0).toLocaleString()}`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Card 2: Customer Analytics (Explicitly labeled All-Time Valid Orders) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-2xs cursor-default space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-blue-600 tracking-tight">
                  Customer Analytics
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200/60">
                All-time · {customerAnalytics?.totalRegisteredCount ?? 0} registered
              </span>
            </div>

            <div className="divide-y divide-slate-100 pt-1">
              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <User className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-600">
                    Total Registered Customers
                  </span>
                </div>
                <span className="text-sm sm:text-base font-bold text-blue-600">
                  {isInitialLoading ? '…' : (customerAnalytics?.totalRegisteredCount ?? 0)}
                </span>
              </div>

              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <ShoppingCart className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-600">
                    Total Valid Orders (All-time)
                  </span>
                </div>
                <span className="text-sm sm:text-base font-bold text-blue-600">
                  {isInitialLoading ? '…' : (customerAnalytics?.totalOrdersCountAllTime ?? 0)}
                </span>
              </div>

              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <RotateCw className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-600">
                    Repeat Customers (2+ Valid Orders)
                  </span>
                </div>
                <span className="text-sm sm:text-base font-bold text-blue-600">
                  {isInitialLoading ? '…' : (customerAnalytics?.repeatCustomersCount ?? 0)}
                </span>
              </div>

              {capabilities.canViewFinancials && (
                <div className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <Percent className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold text-slate-600">
                      Average Order Value (All-time)
                    </span>
                  </div>
                  <span className="text-sm sm:text-base font-bold text-blue-600">
                    {isInitialLoading
                      ? '…'
                      : `৳${(customerAnalytics?.customerAov ?? 0).toLocaleString()}`}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600">
                Repeat Purchase Rate ({customerAnalytics?.uniquePurchasersCount ?? 0} unique buyers)
              </span>
              <span className="text-blue-600 font-bold">
                {customerAnalytics?.repeatPurchaseRate ?? 0}%
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-blue-600 h-2.5 rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, Math.max(0, customerAnalytics?.repeatPurchaseRate ?? 0))}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 1: TOP 10 BEST SELLERS */}
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-blue-600" />
              <div>
                <h3 className="text-base sm:text-lg font-bold text-blue-600 tracking-tight">
                  Top 10 Best Sellers
                </h3>
                <p className="text-[11px] text-slate-400 font-medium">
                  Active unit sales in {timeframeLabel} (excl. cancelled &amp; returned)
                </p>
              </div>
            </div>

            {capabilities.canExportReports && topBestSellers.length > 0 && (
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={() =>
                  triggerServerCsvExport('top-products', 'uniqdrop_top_best_sellers.csv')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-blue-600 disabled:opacity-60 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 transition-colors cursor-pointer"
                title="Export Top 10 Best Sellers CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{exportingType === 'top-products' ? 'Exporting…' : 'Export CSV'}</span>
              </button>
            )}
          </div>

          {isInitialLoading ? (
            <div className="space-y-2 animate-pulse">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between px-4"
                >
                  <div className="flex items-center gap-3 w-1/2">
                    <div className="w-7 h-7 rounded-full bg-slate-200" />
                    <div className="w-9 h-9 rounded-xl bg-slate-200" />
                    <div className="h-4 bg-slate-200 rounded w-1/2" />
                  </div>
                  <div className="h-4 bg-slate-200 rounded w-1/4" />
                </div>
              ))}
            </div>
          ) : topBestSellers.length === 0 ? (
            <div className="py-14 text-center bg-slate-50 rounded-xl border border-slate-200/60 p-6 space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-700">No Active Sales Recorded</p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                No active (non-cancelled) product sales were recorded during {timeframeLabel}. Try
                selecting another date timeframe above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50/90 text-[12px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                  <tr>
                    <th className="py-3 px-4 text-center w-16 text-[12px] whitespace-nowrap">RANK</th>
                    <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">PRODUCT NAME</th>
                    <th className="py-3 px-5 text-left w-32 text-[12px] whitespace-nowrap">QTY</th>
                    {capabilities.canViewFinancials && (
                      <th className="py-3 px-5 text-left w-44 text-[12px] whitespace-nowrap">
                        REVENUE GENERATED
                      </th>
                    )}
                    <th className="py-3 px-6 text-left w-52 sm:w-56 text-[12px] whitespace-nowrap">
                      SHARE OF TOP SELLER
                    </th>
                    <th className="py-3 px-5 text-left w-36 text-[12px] whitespace-nowrap">STOCK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {topBestSellers.map((p, idx) => {
                    const isSelected = selectedProductId === p.id;
                    const sharePct = Math.min(
                      100,
                      Math.max(0, Math.round((p.unitsSold / topSellerUnits) * 100))
                    );
                    const stockBadge = formatStockLabel(p);

                    return (
                      <tr
                        key={p.id}
                        onClick={
                          capabilities.canViewBuyers
                            ? () => {
                                setSelectedProductId(p.id);
                                setProductCustomerSearch('');
                                document
                                  .getElementById('product-customers-section')
                                  ?.scrollIntoView({ behavior: 'smooth' });
                              }
                            : undefined
                        }
                        className={`transition-colors ${
                          capabilities.canViewBuyers ? 'cursor-pointer' : ''
                        } ${
                          isSelected && capabilities.canViewBuyers
                            ? 'bg-blue-50/60 font-semibold'
                            : 'hover:bg-slate-50/70'
                        }`}
                        title={
                          capabilities.canViewBuyers
                            ? 'Click to view buyers in Product Buyer Insights below'
                            : undefined
                        }
                      >
                        <td className="py-3.5 px-4 text-center">
                          {idx === 0 ? (
                            <span className="w-7 h-7 rounded-full bg-amber-500 text-white font-bold text-xs flex items-center justify-center mx-auto shadow-2xs">
                              1
                            </span>
                          ) : idx === 1 ? (
                            <span className="w-7 h-7 rounded-full bg-slate-400 text-white font-bold text-xs flex items-center justify-center mx-auto shadow-2xs">
                              2
                            </span>
                          ) : idx === 2 ? (
                            <span className="w-7 h-7 rounded-full bg-[#8c6d58] text-white font-bold text-xs flex items-center justify-center mx-auto shadow-2xs">
                              3
                            </span>
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center mx-auto">
                              {idx + 1}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            {p.image ? (
                              <img
                                src={p.image}
                                alt={p.name}
                                loading="lazy"
                                decoding="async"
                                className="w-10 h-10 rounded-xl object-cover border border-slate-200/80 shrink-0 bg-white shadow-2xs"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl border border-slate-200/80 bg-slate-50 text-slate-400 flex items-center justify-center shrink-0">
                                <Package className="w-4.5 h-4.5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <span
                                className="font-bold text-sm text-blue-600 hover:underline block truncate max-w-sm sm:max-w-md"
                                title={p.name}
                              >
                                {p.name}
                              </span>
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                                {p.category && <span>{p.category}</span>}
                                {p.sku && (
                                  <span>
                                    {p.category ? '• ' : ''}SKU: {p.sku}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-5 text-left whitespace-nowrap">
                          <span className="font-bold text-slate-900 text-[14px]">
                            {p.unitsSold}
                          </span>
                        </td>

                        {capabilities.canViewFinancials && (
                          <td className="py-3.5 px-5 text-left whitespace-nowrap">
                            <span className="font-bold text-blue-600 text-[14px]">
                              ৳{(p.revenue ?? 0).toLocaleString()}
                            </span>
                          </td>
                        )}

                        <td className="py-3.5 px-6 text-left whitespace-nowrap">
                          <div className="w-40 sm:w-48 space-y-1">
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="font-bold text-slate-700">{sharePct}%</span>
                              <span className="text-slate-400 font-medium">of #1</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                className="bg-blue-600 h-1.5 rounded-full"
                                style={{ width: `${sharePct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-5 text-left whitespace-nowrap">
                          <span
                            className={`inline-block font-semibold px-3 py-1 rounded-full text-xs whitespace-nowrap border ${stockBadge.className}`}
                          >
                            {stockBadge.text}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* SECTION 2: PRODUCT BUYER INSIGHTS (PII-protected: requires orders:view or customers:view) */}
        {capabilities.canViewBuyers && (
          <div
            id="product-customers-section"
            className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-2xs space-y-5"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-600" />
                <h3 className="text-base sm:text-lg font-bold text-blue-600 tracking-tight">
                  Product Buyer Insights
                </h3>
              </div>

              {capabilities.canExportBuyers &&
                selectedProductId &&
                filteredProductBuyers.length > 0 && (
                  <button
                    type="button"
                    disabled={exportingType !== null}
                    onClick={() =>
                      triggerServerCsvExport('product-buyers', 'uniqdrop_product_buyers.csv')
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-blue-600 disabled:opacity-60 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 transition-colors cursor-pointer"
                    title="Export Buyers CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {exportingType === 'product-buyers' ? 'Exporting…' : 'Export Buyers CSV'}
                    </span>
                  </button>
                )}
            </div>

            {/* Product Selector Dropdown & Filter Scope */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200/70">
              <div className="flex-1 max-w-xl">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                  Select Catalog Product to Inspect
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    setSelectedProductId(e.target.value);
                    setProductCustomerSearch('');
                  }}
                  className="w-full bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-500 cursor-pointer"
                >
                  <option value="">
                    -- Choose a Product ({catalogProducts.length}) --
                  </option>
                  {catalogProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.sku ? `[${p.sku}]` : ''} - ৳{p.salePrice.toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>

              <div className="shrink-0 self-start lg:self-end w-full sm:w-auto">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                  Order Scope Filter
                </span>
                <div className="grid grid-cols-2 sm:inline-flex rounded-xl bg-slate-200/80 p-1 text-xs font-bold shadow-2xs w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setProductCustomerTimeframe('all')}
                    className={`px-2 sm:px-3 py-1.5 rounded-lg transition-all cursor-pointer text-xs text-center truncate ${
                      productCustomerTimeframe === 'all'
                        ? 'bg-white text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Time ({operations?.allTimeActiveOrdersCount ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductCustomerTimeframe('dateRange')}
                    className={`px-2 sm:px-3 py-1.5 rounded-lg transition-all cursor-pointer text-xs text-center truncate ${
                      productCustomerTimeframe === 'dateRange'
                        ? 'bg-white text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Selected Period ({timeframeLabel})
                  </button>
                </div>
              </div>
            </div>

            {buyersError && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-center justify-between gap-2 text-xs text-rose-800">
                <span className="font-medium">{buyersError}</span>
                <button
                  type="button"
                  onClick={() => fetchProductBuyers()}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Selected Product Ribbon & Buyers Table */}
            {selectedProduct ? (
              <div className="space-y-4">
                <div className="bg-gradient-to-r from-blue-50/70 via-indigo-50/30 to-slate-50 rounded-2xl border border-blue-100/90 p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {selectedProduct.image ? (
                      <img
                        src={selectedProduct.image}
                        alt={selectedProduct.name}
                        className="w-14 h-14 rounded-2xl object-cover border border-slate-200/80 bg-white shrink-0 shadow-2xs"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl border border-slate-200/80 bg-white text-slate-400 flex items-center justify-center shrink-0">
                        <Package className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {selectedProduct.category && (
                          <span className="text-[11px] font-semibold uppercase px-1.5 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200">
                            {selectedProduct.category}
                          </span>
                        )}
                        {selectedProduct.sku && (
                          <span className="text-[11px] text-slate-500 bg-white px-1.5 py-0.5 rounded-md border border-slate-200">
                            SKU: {selectedProduct.sku}
                          </span>
                        )}
                      </div>
                      <h4
                        className="text-sm sm:text-base font-bold text-slate-900 truncate max-w-md sm:max-w-xl mt-1"
                        title={selectedProduct.name}
                      >
                        {selectedProduct.name}
                      </h4>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        Price:{' '}
                        <span className="text-blue-600 font-bold">
                          ৳{selectedProduct.salePrice.toLocaleString()}
                        </span>{' '}
                        · Stock:{' '}
                        <span
                          className={
                            selectedProduct.isOutOfStock ||
                            selectedProduct.stockQuantity <= selectedProduct.lowStockThreshold
                              ? 'text-rose-600 font-bold'
                              : 'text-slate-700'
                          }
                        >
                          {!selectedProduct.trackStock
                            ? 'Unlimited'
                            : `${selectedProduct.stockQuantity} in stock`}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div
                    className={`grid ${
                      capabilities.canViewFinancials ? 'grid-cols-3' : 'grid-cols-2'
                    } gap-1.5 sm:gap-3 w-full md:w-auto shrink-0`}
                  >
                    <div className="bg-white px-2 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-slate-200/80 text-center shadow-2xs min-w-0">
                      <span className="text-[11px] sm:text-xs font-semibold text-slate-500 block truncate">
                        Unique Buyers
                      </span>
                      <span className="text-sm sm:text-base font-bold text-slate-900 block mt-0.5 truncate">
                        {isLoadingBuyers ? '…' : (buyersData?.uniqueCustomersCount ?? 0)}
                      </span>
                    </div>
                    <div className="bg-white px-2 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-slate-200/80 text-center shadow-2xs min-w-0">
                      <span className="text-[11px] sm:text-xs font-semibold text-slate-500 block truncate">
                        Active Units
                      </span>
                      <span className="text-sm sm:text-base font-bold text-blue-600 block mt-0.5 truncate">
                        {isLoadingBuyers ? '…' : `${buyersData?.totalUnits ?? 0} pcs`}
                      </span>
                    </div>
                    {capabilities.canViewFinancials && (
                      <div className="bg-white px-2 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-slate-200/80 text-center shadow-2xs min-w-0">
                        <span className="text-[11px] sm:text-xs font-semibold text-slate-500 block truncate">
                          Active Revenue
                        </span>
                        <span className="text-sm sm:text-base font-bold text-emerald-600 block mt-0.5 truncate">
                          {isLoadingBuyers
                            ? '…'
                            : `৳${(buyersData?.totalRevenue ?? 0).toLocaleString()}`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Buyer Search Bar & Counter */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={productCustomerSearch}
                      onChange={(e) => setProductCustomerSearch(e.target.value)}
                      placeholder="Search by customer, phone, order ID, or district..."
                      className="w-full bg-slate-50 border border-slate-200/90 rounded-xl pl-9 pr-8 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/20 focus:border-blue-500 transition-all"
                    />
                    {productCustomerSearch && (
                      <button
                        type="button"
                        onClick={() => setProductCustomerSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label="Clear buyer search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <span>
                      Showing {filteredProductBuyers.length} buyer order
                      {filteredProductBuyers.length === 1 ? '' : 's'}
                    </span>
                    {(buyersData?.cancelledOrReturnedRows ?? 0) > 0 && (
                      <span className="text-[11px] text-slate-400 font-medium">
                        ({buyersData?.cancelledOrReturnedRows} cancelled/returned excl. from totals)
                      </span>
                    )}
                  </div>
                </div>

                {/* Full-Width Buyers Table */}
                {isLoadingBuyers ? (
                  <div className="space-y-2 animate-pulse">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="h-12 bg-slate-50 rounded-xl border border-slate-100" />
                    ))}
                  </div>
                ) : filteredProductBuyers.length === 0 ? (
                  <div className="py-12 text-center bg-slate-50 rounded-xl border border-slate-200/60 p-6 space-y-2">
                    <Users className="w-7 h-7 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">No buyer orders found</p>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                      {productCustomerSearch.trim()
                        ? 'No buyers matched your search query. Try clearing the search filter.'
                        : productCustomerTimeframe === 'dateRange'
                          ? 'No customers purchased this product in this period. Switch to "All Time" to see historical buyers.'
                          : 'No orders recorded for this product yet.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200/80 max-h-[500px] overflow-y-auto">
                    <table className="w-full text-left text-xs text-slate-700">
                      <thead className="bg-slate-50/90 text-[12px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 border-b border-slate-200/80 z-10">
                        <tr>
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">CUSTOMER</th>
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">PHONE NUMBER</th>
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">LOCATION</th>
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">ORDER ID &amp; DATE</th>
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">COLOR / VAR</th>
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">QTY</th>
                          {capabilities.canViewFinancials && (
                            <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">
                              ITEM TOTAL
                            </th>
                          )}
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">PAYMENT</th>
                          <th className="py-3 px-4 text-left text-[12px] whitespace-nowrap">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredProductBuyers.map((b, idx) => {
                          const sanitizedTel = b.customerPhone.replace(/[^\d+]/g, '');
                          const hasValidPhone = b.customerPhone !== 'N/A' && sanitizedTel.length >= 6;

                          return (
                            <tr
                              key={`${b.orderId}-${idx}`}
                              className={`hover:bg-slate-50/70 transition-colors ${
                                b.isCancelledOrReturned ? 'opacity-70' : ''
                              }`}
                            >
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center shrink-0">
                                    {(b.customerName.charAt(0) || 'C').toUpperCase()}
                                  </div>
                                  <span
                                    className="font-bold text-slate-900 text-xs truncate max-w-[140px]"
                                    title={b.customerName}
                                  >
                                    {b.customerName}
                                  </span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-1.5 text-xs">
                                  {hasValidPhone ? (
                                    <a
                                      href={`tel:${sanitizedTel}`}
                                      className="text-slate-800 hover:text-blue-600 font-bold transition-colors text-xs"
                                    >
                                      {b.customerPhone}
                                    </a>
                                  ) : (
                                    <span className="text-slate-400 font-medium">N/A</span>
                                  )}
                                  {hasValidPhone && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyPhone(b.customerPhone)}
                                      className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors cursor-pointer"
                                      title="Copy phone"
                                    >
                                      {copiedPhone === b.customerPhone ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className="font-bold text-slate-800 block text-xs">
                                  {b.district}
                                </span>
                                <span
                                  className="text-[11px] text-slate-400 truncate max-w-[180px] block"
                                  title={b.fullAddress}
                                >
                                  {b.fullAddress}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {capabilities.canViewOrders ? (
                                  <button
                                    type="button"
                                    onClick={() => handleNavigate('orders', b.orderId)}
                                    className="font-bold text-blue-600 hover:text-blue-700 hover:underline block text-xs cursor-pointer"
                                    title={`Inspect Order #${b.orderId}`}
                                  >
                                    #{b.orderId}
                                  </button>
                                ) : (
                                  <span className="font-bold text-slate-900 block text-xs">
                                    #{b.orderId}
                                  </span>
                                )}
                                <span className="text-[11px] text-slate-400 block">
                                  {b.orderDate
                                    ? new Date(b.orderDate).toLocaleDateString('en-GB', {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                      })
                                    : '—'}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 text-left whitespace-nowrap">
                                <span className="text-xs text-slate-600 font-medium">
                                  {b.variation || 'Standard'}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 text-left whitespace-nowrap">
                                <span className="font-bold text-blue-600 text-xs">
                                  {b.quantity} pc{b.quantity > 1 ? 's' : ''}
                                </span>
                              </td>

                              {capabilities.canViewFinancials && (
                                <td className="py-3.5 px-4 text-left whitespace-nowrap">
                                  <span className="font-bold text-slate-900 text-xs block">
                                    ৳{b.totalItemPrice.toLocaleString()}
                                  </span>
                                  {b.quantity > 1 && (
                                    <span className="text-[11px] text-slate-400 block font-normal">
                                      ৳{b.unitPrice.toLocaleString()}/pc
                                    </span>
                                  )}
                                </td>
                              )}

                              <td className="py-3.5 px-4 text-left whitespace-nowrap">
                                <span className="text-xs font-medium text-slate-700 block">
                                  {b.paymentMethod}
                                </span>
                                <span
                                  className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full mt-0.5 ${getPaymentStatusBadge(
                                    b.paymentStatus
                                  )}`}
                                >
                                  {b.paymentStatus}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 text-left whitespace-nowrap">
                                <span
                                  className={`inline-block text-xs font-semibold px-3 py-1 rounded-full border whitespace-nowrap ${getStatusBadge(
                                    b.orderStatus
                                  )}`}
                                >
                                  {b.orderStatus}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-14 text-center bg-slate-50 rounded-xl border border-slate-200/60 p-6 space-y-2">
                <Package className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No Product Selected</p>
                <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                  Select a product from the dropdown above or click any row in the Top 10 Best
                  Sellers table.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
