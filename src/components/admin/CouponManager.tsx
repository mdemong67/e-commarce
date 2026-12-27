import React, { useState, useEffect, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { Coupon } from '../../types';
import {
  Tag,
  Plus,
  Trash2,
  Edit2,
  Copy,
  Download,
  Search,
  Check,
  Clock,
  ShoppingBag,
  TrendingUp,
  X,
  Truck,
  ChevronDown,
} from 'lucide-react';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  getDhakaDateString,
  parseCouponBoundaryDate,
  validateCouponInput,
} from '../../utils/couponValidation';

export const CouponManager: React.FC = () => {
  const {
    coupons,
    products,
    categories,
    addCoupon,
    updateCoupon,
    deleteCoupon,
    showToast,
    can,
  } = useShop();

  const getDefaultStartDate = () => getDhakaDateString(0);
  const getDefaultExpiryDate = () => getDhakaDateString(30);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'scheduled' | 'inactive'>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteCoupon, setConfirmDeleteCoupon] = useState<Coupon | null>(null);
  const [isDeletingCoupon, setIsDeletingCoupon] = useState(false);
  const [togglingCouponId, setTogglingCouponId] = useState<string | null>(null);

  // Coupon form state
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed' | 'free_shipping'>('percentage');
  const [discountValue, setDiscountValue] = useState<number | ''>(10);
  const [minPurchase, setMinPurchase] = useState<number | ''>(500);
  const [maxDiscount, setMaxDiscount] = useState<number | ''>(500);
  const [startDate, setStartDate] = useState<string>(getDefaultStartDate());
  const [expiryDate, setExpiryDate] = useState<string>(getDefaultExpiryDate());
  const [maxUsage, setMaxUsage] = useState<number | ''>(1000);
  const [perCustomerLimit, setPerCustomerLimit] = useState<number | ''>(1);
  const [firstOrderOnly, setFirstOrderOnly] = useState<boolean>(false);
  const [excludeSaleItems, setExcludeSaleItems] = useState<boolean>(false);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [applyToScope, setApplyToScope] = useState<'all' | 'specific_products' | 'specific_categories'>('all');
  const [productSearch, setProductSearch] = useState('');
  const [isProductSearchFocused, setIsProductSearchFocused] = useState(false);
  const productSearchRef = useRef<HTMLDivElement>(null);
  const [isActive, setIsActive] = useState<boolean>(true);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (productSearchRef.current && !productSearchRef.current.contains(e.target as Node)) {
        setIsProductSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isFormOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFormOpen]);

  const openCreateModal = () => {
    setEditingCouponId(null);
    setCode('');
    setDiscountType('percentage');
    setDiscountValue(10);
    setMinPurchase(500);
    setMaxDiscount(500);
    setStartDate(getDefaultStartDate());
    setExpiryDate(getDefaultExpiryDate());
    setMaxUsage(1000);
    setPerCustomerLimit(1);
    setFirstOrderOnly(false);
    setExcludeSaleItems(false);
    setSelectedCategoryIds([]);
    setSelectedProductIds([]);
    setApplyToScope('all');
    setProductSearch('');
    setIsProductSearchFocused(false);
    setIsActive(true);
    setIsSubmitting(false);
    setIsFormOpen(true);
  };

  const openEditModal = (coupon: Coupon) => {
    setEditingCouponId(coupon.id);
    setCode(coupon.code);
    setDiscountType(coupon.discountType || 'percentage');
    setDiscountValue(coupon.discountType === 'free_shipping' ? 0 : (coupon.discountValue ?? 0));
    setMinPurchase(coupon.minPurchase ?? 0);
    setMaxDiscount(coupon.maxDiscount != null && coupon.maxDiscount > 0 ? coupon.maxDiscount : '');
    setStartDate(coupon.startDate || getDefaultStartDate());
    setExpiryDate(coupon.expiryDate || getDefaultExpiryDate());
    setMaxUsage(coupon.maxUsage != null && coupon.maxUsage >= 1 ? coupon.maxUsage : '');
    setPerCustomerLimit(coupon.perCustomerLimit != null && coupon.perCustomerLimit >= 1 ? coupon.perCustomerLimit : '');
    setFirstOrderOnly(Boolean(coupon.firstOrderOnly));
    setExcludeSaleItems(Boolean(coupon.excludeSaleItems));
    const cleanCategories = Array.isArray(coupon.applicableCategoryIds)
      ? coupon.applicableCategoryIds.filter((cid) => cid && cid !== '__free_shipping__')
      : [];
    const hasSpecificCategories = cleanCategories.length > 0;
    setSelectedCategoryIds(hasSpecificCategories ? [...cleanCategories] : []);
    const hasSpecificProducts = Array.isArray(coupon.applicableProductIds) && coupon.applicableProductIds.length > 0;
    setSelectedProductIds(hasSpecificProducts ? [...coupon.applicableProductIds!] : []);
    setApplyToScope(
      hasSpecificProducts ? 'specific_products' : hasSpecificCategories ? 'specific_categories' : 'all'
    );
    setProductSearch('');
    setIsProductSearchFocused(false);
    setIsActive(coupon.isActive !== false);
    setIsSubmitting(false);
    setIsFormOpen(true);
  };

  const handleSubmitCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (applyToScope === 'specific_products' && selectedProductIds.length === 0) {
      showToast('Please select at least one product for this specific product coupon', 'error');
      return;
    }

    if (applyToScope === 'specific_categories' && selectedCategoryIds.length === 0) {
      showToast('Please select at least one category for this category coupon', 'error');
      return;
    }

    const rawPayload: Partial<Coupon> = {
      code: code.trim().toUpperCase(),
      discountType,
      discountValue: discountType === 'free_shipping' ? 0 : Number(discountValue),
      minPurchase: minPurchase === '' ? 0 : Number(minPurchase),
      maxDiscount:
        discountType === 'percentage' && maxDiscount !== '' && Number(maxDiscount) > 0
          ? Number(maxDiscount)
          : null,
      startDate,
      expiryDate,
      maxUsage: maxUsage === '' ? null : Number(maxUsage),
      perCustomerLimit: perCustomerLimit === '' ? null : Number(perCustomerLimit),
      firstOrderOnly,
      excludeSaleItems,
      applicableCategoryIds: applyToScope === 'specific_categories' ? selectedCategoryIds : [],
      applicableProductIds: applyToScope === 'specific_products' ? selectedProductIds : [],
      isActive,
      isDeleted: false,
    };

    const validation = validateCouponInput(rawPayload, { isUpdate: Boolean(editingCouponId) });
    if (!validation.valid || !validation.sanitized) {
      showToast(validation.error || 'Please check coupon fields and try again.', 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      if (editingCouponId) {
        const ok = await updateCoupon(editingCouponId, validation.sanitized);
        if (ok) setIsFormOpen(false);
      } else {
        const created = await addCoupon(validation.sanitized);
        if (created) setIsFormOpen(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyCode = async (text: string) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
      setCopiedCode(text);
      setTimeout(() => setCopiedCode(null), 2000);
      showToast(`Copied ${text} to clipboard!`, 'info');
    } catch {
      showToast('Unable to copy automatically. Please copy the code manually.', 'error');
    }
  };

  const handleToggleActive = async (coupon: Coupon) => {
    if (!can('coupons', 'edit') || togglingCouponId) return;
    setTogglingCouponId(coupon.id);
    try {
      await updateCoupon(coupon.id, { isActive: !coupon.isActive });
    } finally {
      setTogglingCouponId(null);
    }
  };

  const handleDeleteCoupon = (coupon: Coupon) => {
    setConfirmDeleteCoupon(coupon);
  };

  const handleConfirmDeleteCoupon = async () => {
    if (!confirmDeleteCoupon || isDeletingCoupon) return;
    setIsDeletingCoupon(true);
    try {
      const ok = await deleteCoupon(confirmDeleteCoupon.id);
      if (ok) {
        setConfirmDeleteCoupon(null);
      }
    } finally {
      setIsDeletingCoupon(false);
    }
  };

  const exportCouponsCsv = () => {
    const sanitizeCell = (val: unknown) => {
      const cleaned = String(val ?? '').replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
      const safe = /^[\s]*[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = [
      'Code',
      'Type',
      'Value',
      'Min Spend',
      'Max Discount',
      'Usage Count',
      'Max Usage',
      'Per-Customer Limit',
      'Discount Given',
      'Revenue Generated',
      'Status',
      'Start Date',
      'Expiry Date',
    ];
    const rows = coupons.filter((c) => !c.isDeleted).map((c) => [
      sanitizeCell(c.code),
      sanitizeCell(c.discountType),
      c.discountValue,
      c.minPurchase || 0,
      sanitizeCell(c.maxDiscount || 'None'),
      c.usageCount || 0,
      sanitizeCell(c.maxUsage || 'Unlimited'),
      sanitizeCell(c.perCustomerLimit || 'Unlimited'),
      c.discountGiven || 0,
      c.revenueGenerated || 0,
      sanitizeCell(c.isActive ? 'Active' : 'Paused'),
      sanitizeCell(c.startDate || 'N/A'),
      sanitizeCell(c.expiryDate || 'N/A'),
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uniqdrop_coupons_${getDhakaDateString(0)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filtered coupons (only active/non-deleted coupons are shown in admin panel)
  const now = new Date();
  const nonDeletedCoupons = coupons.filter((c) => !c.isDeleted);
  const checkCouponExpired = (c: Coupon) => Boolean(c.expiryDate && parseCouponBoundaryDate(c.expiryDate, true) < now);
  const checkCouponScheduled = (c: Coupon) => Boolean(c.startDate && parseCouponBoundaryDate(c.startDate, false) > now);
  const checkCouponExhausted = (c: Coupon) =>
    Boolean(c.maxUsage != null && c.maxUsage > 0 && (c.usageCount || 0) >= c.maxUsage);
  const isCouponLiveActive = (c: Coupon) =>
    c.isActive && !checkCouponExpired(c) && !checkCouponScheduled(c) && !checkCouponExhausted(c);

  const filteredCoupons = nonDeletedCoupons
    .filter((c) => {
      const matchesSearch = c.code.toLowerCase().includes(searchQuery.toLowerCase());
      const isExpired = checkCouponExpired(c);
      const isScheduled = checkCouponScheduled(c);
      const isExhausted = checkCouponExhausted(c);

      if (statusFilter === 'active') return matchesSearch && isCouponLiveActive(c);
      if (statusFilter === 'scheduled') return matchesSearch && c.isActive && !isExpired && isScheduled;
      if (statusFilter === 'inactive') return matchesSearch && (!c.isActive || isExpired || isExhausted);
      return matchesSearch;
    })
    .sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tA - tB; // Ascending: newly created coupons are always at the LAST position!
    });

  // Analytics KPIs
  const totalUsages = nonDeletedCoupons.reduce((sum, c) => sum + (c.usageCount || 0), 0);
  const totalRevenueFromCoupons = nonDeletedCoupons.reduce((sum, c) => sum + (c.revenueGenerated || 0), 0);
  const activeCouponsCount = nonDeletedCoupons.filter(isCouponLiveActive).length;
  const expiredOrInactiveCount = nonDeletedCoupons.filter(
    (c) => !c.isActive || checkCouponExpired(c) || checkCouponExhausted(c)
  ).length;

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shadow-2xs">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Coupons
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {can('coupons', 'export') && (
            <button
              type="button"
              onClick={exportCouponsCsv}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Export Coupons to CSV"
            >
              <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                <Download className="w-3.5 h-3.5 text-slate-600" />
              </span>
              <span className="inline-flex items-center leading-none">Export CSV</span>
            </button>
          )}
          {can('coupons', 'create') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Create Coupon</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-slate-900">{activeCouponsCount}</div>
            <div className="text-xs text-slate-500 font-medium">Active Coupons</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-slate-900">{totalUsages}</div>
            <div className="text-xs text-slate-500 font-medium">Times Redeemed</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-slate-900">৳{totalRevenueFromCoupons.toLocaleString()}</div>
            <div className="text-xs text-slate-500 font-medium">Revenue via Coupons</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-slate-900">{expiredOrInactiveCount}</div>
            <div className="text-xs text-slate-500 font-medium">Expired / Paused</div>
          </div>
        </div>
      </div>

      {/* Coupons Section */}
      <div className="space-y-4">
        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search coupon code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl font-medium text-slate-900 focus:outline-hidden focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto text-xs flex-wrap">
            <span className="text-slate-500 text-xs sm:text-sm font-semibold">Filter:</span>
            {(['all', 'active', 'scheduled', 'inactive'] as const).map((filter) => {
              const label =
                filter === 'all'
                  ? 'All'
                  : filter === 'active'
                    ? 'Active'
                    : filter === 'scheduled'
                      ? 'Scheduled'
                      : 'Expired / Paused';

              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setStatusFilter(filter)}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${statusFilter === filter
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Coupon Cards Grid */}
        {filteredCoupons.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-12 text-center text-slate-500">
            <Tag className="w-10 h-10 mx-auto text-slate-300 mb-3" />
            <h4 className="font-bold text-slate-800 text-sm sm:text-base">No coupons found</h4>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">Create a promotional code to delight your customers.</p>
            {can('coupons', 'create') && (
              <button
                onClick={openCreateModal}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl text-xs font-semibold transition-all duration-200 cursor-pointer"
              >
                Create First Coupon
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCoupons.map((coupon) => {
              const isExpired = checkCouponExpired(coupon);
              const isScheduled = checkCouponScheduled(coupon);
              const isExhausted = checkCouponExhausted(coupon);
              const categoryCount = Array.isArray(coupon.applicableCategoryIds)
                ? coupon.applicableCategoryIds.filter((cid) => cid && cid !== '__free_shipping__').length
                : 0;

              return (
                <div
                  key={coupon.id}
                  className={`bg-white rounded-2xl border p-4 sm:p-5 transition-all shadow-xs flex flex-col justify-between ${coupon.isActive && !isExpired && !isExhausted
                      ? 'border-slate-200/90 hover:border-blue-300'
                      : 'border-slate-200/50 opacity-75 bg-slate-50/50'
                    }`}
                >
                  <div>
                    {/* Top Row: Code + Status Badge */}
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm sm:text-base tracking-wider text-slate-900 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
                          {coupon.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(coupon.code)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 transition-colors cursor-pointer"
                          title="Copy Code"
                          aria-label={`Copy coupon code ${coupon.code}`}
                        >
                          {copiedCode === coupon.code ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <span
                        className={`text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 rounded-full ${!coupon.isActive
                            ? 'bg-slate-200 text-slate-600'
                            : isExpired
                              ? 'bg-rose-100 text-rose-700'
                              : isScheduled
                                ? 'bg-blue-100 text-blue-700'
                                : isExhausted
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-emerald-100 text-emerald-700'
                          }`}
                      >
                        {!coupon.isActive
                          ? 'Paused'
                          : isExpired
                            ? 'Expired'
                            : isScheduled
                              ? 'Scheduled'
                              : isExhausted
                                ? 'Exhausted'
                                : 'Active'}
                      </span>
                    </div>

                    {/* Discount Details */}
                    <div className="text-sm sm:text-base font-bold text-blue-600 mb-1 flex items-center gap-1.5">
                      <Tag className="w-4 h-4 shrink-0" />
                      {coupon.discountType === 'percentage'
                        ? `${coupon.discountValue}% Discount`
                        : coupon.discountType === 'free_shipping'
                          ? 'Free Shipping Delivery'
                          : `৳${coupon.discountValue} Flat Discount`}
                      {coupon.maxDiscount && coupon.discountType === 'percentage' && (
                        <span className="text-xs font-normal text-slate-500">
                          (Up to ৳{coupon.maxDiscount})
                        </span>
                      )}
                    </div>

                    {/* Rule Badges */}
                    <div className="flex flex-wrap gap-1.5 text-[10px] sm:text-[11px] font-semibold text-slate-600 mt-2">
                      {coupon.applicableProductIds && coupon.applicableProductIds.length > 0 ? (
                        <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-md flex items-center gap-1 font-bold">
                          <ShoppingBag className="w-2.5 h-2.5" />
                          {coupon.applicableProductIds.length === 1
                            ? `1 Specific Product`
                            : `${coupon.applicableProductIds.length} Specific Products`}
                        </span>
                      ) : categoryCount > 0 ? (
                        <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md flex items-center gap-1 font-bold">
                          <Tag className="w-2.5 h-2.5" />
                          {categoryCount === 1
                            ? `1 Specific Category`
                            : `${categoryCount} Specific Categories`}
                        </span>
                      ) : (
                        <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                          All Products
                        </span>
                      )}
                      {coupon.minPurchase ? (
                        <span className="bg-slate-100 px-2 py-0.5 rounded-md">
                          Min: ৳{coupon.minPurchase.toLocaleString()}
                        </span>
                      ) : null}
                      {coupon.firstOrderOnly && (
                        <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md">
                          First Order Only
                        </span>
                      )}
                      {coupon.perCustomerLimit != null && coupon.perCustomerLimit > 0 && (
                        <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                          Max {coupon.perCustomerLimit}/customer
                        </span>
                      )}
                      {coupon.excludeSaleItems && (
                        <span className="bg-amber-50 text-amber-700 px-2 py-0.5 rounded-md">
                          Excl. Sale Items
                        </span>
                      )}
                      {coupon.expiryDate && (
                        <span className="bg-slate-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" /> Exp: {coupon.expiryDate}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom Row: Stats & Action Buttons */}
                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div className="text-slate-500">
                      <span className="font-bold text-slate-800 text-xs sm:text-sm">{coupon.usageCount || 0}</span>
                      <span className="text-[11px] sm:text-xs text-slate-500">/{coupon.maxUsage || '∞'} uses</span>
                      {coupon.revenueGenerated ? (
                        <span
                          className="ml-2 font-bold text-emerald-600 text-xs sm:text-sm"
                          title={coupon.discountGiven ? `Total discount given: ৳${coupon.discountGiven.toLocaleString()}` : undefined}
                        >
                          (৳{coupon.revenueGenerated.toLocaleString()})
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {can('coupons', 'edit') && (
                        <>
                          <button
                            type="button"
                            disabled={togglingCouponId === coupon.id}
                            onClick={() => handleToggleActive(coupon)}
                            className={`px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${coupon.isActive
                                ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              }`}
                          >
                            {togglingCouponId === coupon.id ? '...' : coupon.isActive ? 'Pause' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(coupon)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Edit Coupon"
                            aria-label={`Edit coupon ${coupon.code}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {can('coupons', 'delete') && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(coupon)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Delete Coupon"
                          aria-label={`Delete coupon ${coupon.code}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE / EDIT COUPON MODAL */}
      {isFormOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFormOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 backdrop-blur-xs overflow-hidden animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full border border-slate-200/80 shadow-2xl shadow-slate-900/20 overflow-hidden my-auto animate-modal-in flex flex-col max-h-[80vh] sm:max-h-[85vh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-100 bg-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <Tag className="w-5 h-5 text-blue-600 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-slate-900 leading-tight">
                    {editingCouponId ? 'Edit Promo Coupon' : 'Create New Coupon'}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                    Configure discount rules, spend limits & restrictions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label="Close coupon modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmitCoupon} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-4 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain">
                {/* Row 1: Code & Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Coupon Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="e.g. UNIQ20"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Discount Type
                    </label>
                    <select
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value as any)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer"
                    >
                      <option value="percentage">Percentage Discount (%)</option>
                      <option value="fixed">Fixed Amount (৳)</option>
                      <option value="free_shipping">Free Shipping Delivery</option>
                    </select>
                  </div>
                </div>

                {/* Row 2: Discount Value & Max Discount Cap (if applicable) */}
                {discountType !== 'free_shipping' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                        {discountType === 'percentage' ? 'Discount Percentage (%)' : 'Discount Amount (৳)'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        required
                        min="0.01"
                        max={discountType === 'percentage' ? 100 : undefined}
                        step="any"
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value === '' ? '' : parseFloat(e.target.value))}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>

                    {discountType === 'percentage' && (
                      <div>
                        <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                          Max Discount Cap (৳)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="No limit"
                          value={maxDiscount}
                          onChange={(e) => setMaxDiscount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-xl flex items-center gap-2.5 text-blue-700 text-xs sm:text-sm font-medium">
                    <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>This coupon provides 100% Free Shipping Delivery on orders. No manual discount amount is deducted.</span>
                  </div>
                )}

                {/* Row 3: Minimum Order Spend, Total Usage Limit & Per-Customer Limit */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Minimum Spend (৳)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={minPurchase}
                      onChange={(e) => setMinPurchase(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Total Usage Limit
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Unlimited"
                      value={maxUsage}
                      onChange={(e) => setMaxUsage(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Per-Customer Limit
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Unlimited"
                      value={perCustomerLimit}
                      onChange={(e) => setPerCustomerLimit(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>
                </div>

                {/* Row 4: Dates */}
                <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2 sm:gap-3.5 w-full min-w-0">
                  <div className="min-w-0 w-full">
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5 truncate">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full min-w-0 max-w-full bg-white border border-slate-200 rounded-lg sm:rounded-xl px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all box-border"
                      style={{ minWidth: 0, maxWidth: '100%', width: '100%' }}
                    />
                  </div>

                  <div className="min-w-0 w-full">
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5 truncate">
                      Expiry Date
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full min-w-0 max-w-full bg-white border border-slate-200 rounded-lg sm:rounded-xl px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all box-border"
                      style={{ minWidth: 0, maxWidth: '100%', width: '100%' }}
                    />
                  </div>
                </div>

                {/* Applies to Dropdown */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Applies to
                    </label>
                    <div className="relative">
                      <select
                        value={applyToScope}
                        onChange={(e) => {
                          const val = e.target.value as 'all' | 'specific_products' | 'specific_categories';
                          setApplyToScope(val);
                          if (val === 'all') {
                            setSelectedProductIds([]);
                            setSelectedCategoryIds([]);
                            setProductSearch('');
                            setIsProductSearchFocused(false);
                          } else if (val === 'specific_categories') {
                            setSelectedProductIds([]);
                            setProductSearch('');
                            setIsProductSearchFocused(false);
                          } else if (val === 'specific_products') {
                            setSelectedCategoryIds([]);
                          }
                        }}
                        className="w-full appearance-none bg-slate-50/70 sm:bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer pr-10"
                      >
                        <option value="all">All products</option>
                        <option value="specific_products">Specific products</option>
                        <option value="specific_categories">Specific categories</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Specific Categories Selector */}
                  {applyToScope === 'specific_categories' && (
                    <div className="space-y-3 p-3.5 sm:p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                          Select Categories <span className="text-rose-500">*</span>
                        </label>
                        <span className="text-[11px] font-medium text-slate-500">
                          {selectedCategoryIds.length} selected
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto custom-scrollbar p-1">
                        {(categories || []).map((cat) => {
                          const isSelected = selectedCategoryIds.includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setSelectedCategoryIds((prev) =>
                                  isSelected ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                                );
                              }}
                              className={`p-2.5 rounded-xl text-left border text-xs font-normal transition-all cursor-pointer flex items-center justify-between gap-2 ${isSelected
                                  ? 'bg-blue-50 border-blue-500 text-blue-900 font-semibold'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                }`}
                            >
                              <span className="truncate">{cat.name}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Specific Products Selector (visible only when 'specific_products' is chosen) */}
                  {applyToScope === 'specific_products' && (
                    <div className="space-y-3 p-3.5 sm:p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                      {/* Search Bar with auto-dropdown */}
                      <div className="relative" ref={productSearchRef}>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                            Search & Add Products <span className="text-rose-500">*</span>
                          </label>
                          {isProductSearchFocused && (
                            <button
                              type="button"
                              onClick={() => setIsProductSearchFocused(false)}
                              className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                            >
                              Close list
                            </button>
                          )}
                        </div>

                        <div className="relative">
                          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Type to search products..."
                            value={productSearch}
                            onFocus={() => setIsProductSearchFocused(true)}
                            onClick={() => setIsProductSearchFocused(true)}
                            onChange={(e) => {
                              setProductSearch(e.target.value);
                              setIsProductSearchFocused(true);
                            }}
                            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                          />
                          {productSearch && (
                            <button
                              type="button"
                              onClick={() => setProductSearch('')}
                              aria-label="Clear product search"
                              className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Search Dropdown / Picker */}
                        {isProductSearchFocused && (
                          <div className="mt-2 bg-white border border-blue-200 rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100 animate-in fade-in duration-150">
                            {products
                              .filter(
                                (p) =>
                                  !p.isDeleted &&
                                  (!productSearch || p.name.toLowerCase().includes(productSearch.toLowerCase())) &&
                                  !selectedProductIds.includes(p.id)
                              )
                              .slice(0, 30)
                              .map((p) => {
                                const img = Array.isArray(p.images) && p.images[0] ? p.images[0] : '';
                                return (
                                  <div
                                    key={p.id}
                                    onClick={() => {
                                      setSelectedProductIds((prev) => [...prev, p.id]);
                                      setProductSearch('');
                                      setIsProductSearchFocused(false);
                                    }}
                                    className="flex items-center gap-2.5 p-2.5 hover:bg-blue-50/70 cursor-pointer transition-colors group"
                                  >
                                    {img ? (
                                      <img src={img} alt="" className="w-8 h-8 rounded-md object-cover border border-slate-200 shrink-0" />
                                    ) : (
                                      <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center text-slate-400 text-[10px] shrink-0 font-bold">
                                        UD
                                      </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <div className="text-xs font-bold text-slate-900 group-hover:text-blue-600 truncate">
                                        {p.name}
                                      </div>
                                      <div className="text-[11px] font-medium text-slate-500">
                                        ৳{(p.salePrice || p.regularPrice || 0).toLocaleString()}
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-md shrink-0 border border-blue-100 group-hover:bg-blue-600 group-hover:text-white transition-all">
                                      + Add
                                    </span>
                                  </div>
                                );
                              })}
                            {products.filter(
                              (p) =>
                                !p.isDeleted &&
                                (!productSearch || p.name.toLowerCase().includes(productSearch.toLowerCase())) &&
                                !selectedProductIds.includes(p.id)
                            ).length === 0 && (
                                <div className="p-3 text-center text-xs text-slate-400 font-medium">
                                  {productSearch ? 'No matching products found.' : 'All available products have been selected.'}
                                </div>
                              )}
                          </div>
                        )}
                      </div>

                      {/* ONLY Selected Products Displayed Here */}
                      {selectedProductIds.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between text-xs sm:text-sm text-slate-700 font-semibold px-0.5">
                            <span>Selected Products ({selectedProductIds.length})</span>
                            <button
                              type="button"
                              onClick={() => setSelectedProductIds([])}
                              className="text-[11px] text-rose-600 hover:text-rose-700 hover:underline font-semibold cursor-pointer"
                            >
                              Remove all
                            </button>
                          </div>

                          <div className="space-y-1 max-h-48 overflow-y-auto pr-1 border border-slate-200/80 rounded-xl bg-white p-2 divide-y divide-slate-100">
                            {selectedProductIds.map((pid) => {
                              const p = products.find((prod) => prod.id === pid);
                              if (!p) return null;
                              const img = Array.isArray(p.images) && p.images[0] ? p.images[0] : '';
                              return (
                                <div
                                  key={pid}
                                  className="flex items-center gap-2.5 py-1.5 px-2 hover:bg-slate-50 rounded-lg transition-colors group first:pt-1"
                                >
                                  {img ? (
                                    <img src={img} alt="" className="w-8 h-8 rounded-md object-cover border border-slate-200 shrink-0" />
                                  ) : (
                                    <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center text-slate-400 text-[10px] shrink-0 font-bold">
                                      UD
                                    </div>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-bold text-slate-900 truncate">{p.name}</div>
                                    <div className="text-[11px] font-medium text-slate-500">
                                      ৳{(p.salePrice || p.regularPrice || 0).toLocaleString()}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedProductIds((prev) => prev.filter((id) => id !== pid))}
                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer transition-colors shrink-0"
                                    title="Remove product"
                                    aria-label={`Remove ${p.name}`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Advanced Targeting Constraints */}
                <div className="p-4 bg-slate-50/70 rounded-2xl border border-slate-200/70 space-y-3">
                  <span className="font-semibold text-slate-800 block text-xs sm:text-sm tracking-wide">
                    Usage Restrictions & Targeting
                  </span>

                  <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 select-none">
                    <input
                      type="checkbox"
                      checked={firstOrderOnly}
                      onChange={(e) => setFirstOrderOnly(e.target.checked)}
                      className="rounded text-blue-600 w-4 h-4 border-slate-300 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>First-time order customers only</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 select-none">
                    <input
                      type="checkbox"
                      checked={excludeSaleItems}
                      onChange={(e) => setExcludeSaleItems(e.target.checked)}
                      className="rounded text-blue-600 w-4 h-4 border-slate-300 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Exclude items that are already on sale or discounted</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 select-none">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded text-blue-600 w-4 h-4 border-slate-300 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Enable coupon immediately upon saving</span>
                  </label>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-3 px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold text-xs sm:text-sm rounded-xl transition-all cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all cursor-pointer flex items-center gap-2"
                >
                  {isSubmitting && (
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                  )}
                  <span>{isSubmitting ? 'Saving...' : editingCouponId ? 'Save Changes' : 'Create Coupon'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AdminConfirmDialog
        isOpen={Boolean(confirmDeleteCoupon)}
        onClose={() => !isDeletingCoupon && setConfirmDeleteCoupon(null)}
        onConfirm={handleConfirmDeleteCoupon}
        title="Delete Coupon?"
        message={`Are you sure you want to delete coupon "${confirmDeleteCoupon?.code || ''}"? It will be deactivated and archived.`}
        confirmText="Delete Coupon"
        variant="danger"
        isLoading={isDeletingCoupon}
      />
    </div>
  );
};
