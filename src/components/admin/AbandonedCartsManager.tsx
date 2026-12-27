import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { AbandonedCheckout, Order } from '../../types';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  formatAbandonedWhatsAppPhone,
  formatAbandonedTelHref,
  compareAbandonedByDateDesc,
} from '../../utils/abandonedCheckoutValidation';
import {
  ShoppingCart,
  Search,
  Clock,
  CheckCircle2,
  Phone,
  MessageCircle,
  ArrowRight,
  Trash2,
  Copy,
  Check,
  TrendingUp,
  DollarSign,
  X,
  RefreshCw,
  ChevronDown,
  Mail,
} from 'lucide-react';

const ABANDONED_PAGE_SIZE = 25;

export const AbandonedCartsManager: React.FC = () => {
  const {
    abandonedCheckouts,
    updateAbandonedCheckout,
    deleteAbandonedCheckout,
    sendAbandonedRecoveryEmail,
    saveManualOrder,
    settings,
    shippingZones,
    showToast,
    can,
  } = useShop();

  // RBAC UI guards (ABN-06)
  const canCreateOrder = can('orders', 'create');
  const canEditLead = can('orders', 'edit');
  const canDeleteLead = can('orders', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Abandoned' | 'Contacted' | 'Converted' | 'Dismissed'>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'highest'>('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Conversion & Delete Modal States
  const [convertingCheckout, setConvertingCheckout] = useState<AbandonedCheckout | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [deletingCheckout, setDeletingCheckout] = useState<AbandonedCheckout | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

  // Cleanup copy indicator timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Reset pagination whenever filters/search/sort change
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchQuery, sortBy]);

  // Escape key closes Convert modal safely when not converting (ABN-16)
  useEffect(() => {
    if (!convertingCheckout) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isConverting) {
        setConvertingCheckout(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [convertingCheckout, isConverting]);

  // Quick stats calculation
  const stats = useMemo(() => {
    const list = abandonedCheckouts || [];
    const total = list.length;
    const abandoned = list.filter((ab) => ab.status === 'Abandoned' || !ab.status);
    const contacted = list.filter((ab) => ab.status === 'Contacted');
    const converted = list.filter((ab) => ab.status === 'Converted');
    const dismissed = list.filter((ab) => ab.status === 'Dismissed');

    const potentialRevenue = [...abandoned, ...contacted].reduce(
      (sum, ab) => sum + (Number(ab.totalAmount) || 0),
      0
    );
    const convertedRevenue = converted.reduce(
      (sum, ab) => sum + (Number(ab.totalAmount) || 0),
      0
    );
    const recoveryRate = total > 0 ? Math.round((converted.length / total) * 100) : 0;

    return {
      total,
      abandonedCount: abandoned.length,
      contactedCount: contacted.length,
      convertedCount: converted.length,
      dismissedCount: dismissed.length,
      potentialRevenue,
      convertedRevenue,
      recoveryRate,
    };
  }, [abandonedCheckouts]);

  // Filtered & sorted list (null-safe & includes email/address search - ABN-12)
  const filteredList = useMemo(() => {
    let list = [...(abandonedCheckouts || [])];

    if (statusFilter !== 'All') {
      list = list.filter((ab) => (ab.status || 'Abandoned') === statusFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((ab) => {
        const name = (ab.customerName || '').toLowerCase();
        const phone = (ab.customerPhone || '').toLowerCase();
        const email = (ab.customerEmail || ab.shippingAddress?.email || '').toLowerCase();
        const addr = [
          ab.shippingAddress?.address,
          ab.shippingAddress?.thana,
          ab.shippingAddress?.district,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        const items = (ab.items || []).map((it) => (it?.productName || '').toLowerCase()).join(' ');
        const id = (ab.id || '').toLowerCase();
        return (
          name.includes(q) ||
          phone.includes(q) ||
          email.includes(q) ||
          addr.includes(q) ||
          items.includes(q) ||
          id.includes(q)
        );
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'newest') {
        return compareAbandonedByDateDesc(a, b);
      }
      if (sortBy === 'oldest') {
        return compareAbandonedByDateDesc(b, a);
      }
      if (sortBy === 'highest') {
        const diff = (Number(b.totalAmount) || 0) - (Number(a.totalAmount) || 0);
        return diff !== 0 ? diff : compareAbandonedByDateDesc(a, b);
      }
      return 0;
    });

    return list;
  }, [abandonedCheckouts, statusFilter, searchQuery, sortBy]);

  // Pagination (ABN-12)
  const totalPages = Math.max(1, Math.ceil(filteredList.length / ABANDONED_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * ABANDONED_PAGE_SIZE;
    return filteredList.slice(start, start + ABANDONED_PAGE_SIZE);
  }, [filteredList, safePage]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const handleCopyPhone = async (phone: string, id: string) => {
    if (!phone) return;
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
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedId(id);
      showToast('Phone number copied to clipboard', 'info');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast('Could not copy phone number automatically', 'warning');
    }
  };

  const handleStatusChange = async (id: string, newStatus: 'Abandoned' | 'Contacted' | 'Converted' | 'Dismissed') => {
    if (!canEditLead) {
      showToast('You do not have permission to update lead status.', 'error');
      return;
    }
    await updateAbandonedCheckout(id, newStatus);
  };

  const resolveDeliveryFee = (ab: AbandonedCheckout): number => {
    const subtotal = Number(ab.subtotal) || 0;
    const discount = Number(ab.discountAmount) || 0;
    const total = Number(ab.totalAmount) || 0;
    const netSubtotal = Math.max(0, subtotal - discount);

    if (subtotal > 0 && total >= netSubtotal) {
      return Math.round((total - netSubtotal) * 100) / 100;
    }

    const locLower = (ab.deliveryLocation || '').trim().toLowerCase();
    const matchedZone = (shippingZones || []).find(
      (z) => z.name && z.name.trim().toLowerCase() === locLower
    );
    if (matchedZone && typeof matchedZone.rate === 'number') {
      return matchedZone.rate;
    }

    if (locLower.includes('outside')) {
      return settings?.shippingFeeOutsideDhaka ?? 120;
    }
    return settings?.shippingFeeInsideDhaka ?? 80;
  };

  const handleConfirmConvert = async () => {
    if (!convertingCheckout || convertingCheckout.status === 'Converted' || isConverting || !canCreateOrder) return;
    if (!Array.isArray(convertingCheckout.items) || convertingCheckout.items.length === 0) {
      showToast('Cannot convert an abandoned lead with no cart items.', 'error');
      return;
    }
    setIsConverting(true);
    try {
      const ab = convertingCheckout;
      const computedDeliveryFee = resolveDeliveryFee(ab);
      const orderPayload: Partial<Order> = {
        customerName: ab.customerName || 'Customer',
        customerPhone: ab.customerPhone,
        customerEmail: ab.customerEmail || ab.shippingAddress?.email || '',
        shippingAddress: {
          fullName: ab.customerName || 'Customer',
          phone: ab.customerPhone,
          email: ab.customerEmail || ab.shippingAddress?.email || '',
          division: ab.shippingAddress?.division || 'Dhaka',
          district: ab.shippingAddress?.district || 'Dhaka',
          thana: ab.shippingAddress?.thana || '',
          address: ab.shippingAddress?.address || 'Standard Address',
        },
        deliveryLocation: ab.deliveryLocation || 'Inside Dhaka',
        deliveryFee: computedDeliveryFee,
        subtotal: ab.subtotal || ab.totalAmount,
        discountAmount: ab.discountAmount || 0,
        totalAmount: ab.totalAmount,
        items: ab.items,
        orderStatus: 'Confirmed',
        paymentMethod: 'Cash on Delivery',
        paymentStatus: 'Pending',
        internalNotes: `Converted from Abandoned Checkout #${ab.id}`,
      };

      // POST /api/orders automatically marks matching pending abandoned checkouts as Converted on the server
      // and saveManualOrder triggers refreshData() + toast (prevents duplicate API write & triple toast - ABN-09)
      const created = await saveManualOrder(orderPayload);
      if (created) {
        setConvertingCheckout(null);
      }
    } catch {
      showToast('Failed to convert abandoned cart to order', 'error');
    } finally {
      setIsConverting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCheckout || isDeleting || !canDeleteLead) return;
    setIsDeleting(true);
    try {
      const ok = await deleteAbandonedCheckout(deletingCheckout.id);
      if (ok) {
        setDeletingCheckout(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSendRecoveryEmail = async (ab: AbandonedCheckout) => {
    if (!canEditLead) {
      showToast('You do not have permission to send recovery emails.', 'error');
      return;
    }
    const email = (ab.customerEmail || ab.shippingAddress?.email || '').trim();
    if (!email) {
      showToast('Customer email address is not available for this lead', 'error');
      return;
    }
    setSendingEmailId(ab.id);
    try {
      await sendAbandonedRecoveryEmail(ab.id);
    } finally {
      setSendingEmailId(null);
    }
  };

  const formatRelativeTime = (dateStr?: string) => {
    const ts = Date.parse(dateStr || '');
    if (!Number.isFinite(ts)) return 'Recently';
    const diff = Math.max(0, Date.now() - ts);
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);

    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days === 1) return 'Yesterday';
    return `${days}d ago`;
  };

  const formatRecordedDateTime = (dateStr?: string) => {
    const ts = Date.parse(dateStr || '');
    if (!Number.isFinite(ts)) return '—';
    return new Date(ts).toLocaleString(undefined, {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  };

  const storeBrandName = (settings?.storeName || '').trim() || 'UniqDrop';

  return (
    <div className="space-y-6 w-full animate-in fade-in duration-150">
      {/* 1. Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 shadow-2xs border border-amber-100">
            <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight">
              Abandoned Carts
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 sm:px-3.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap">
            Total Leads: {stats.total}
          </span>
        </div>
      </div>

      {/* 2. Stat Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Unrecovered Leads */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Unrecovered Leads</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-amber-600">
            {stats.abandonedCount + stats.contactedCount}
          </p>
          <span className="text-[11px] sm:text-xs text-slate-400 font-medium block">
            {stats.abandonedCount} New, {stats.contactedCount} In Contact
          </span>
        </div>

        {/* Potential Revenue */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Potential Revenue</span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-blue-600">
            ৳{stats.potentialRevenue.toLocaleString()}
          </p>
          <span className="text-[11px] sm:text-xs text-slate-400 font-medium block">
            From active abandoned carts
          </span>
        </div>

        {/* Successfully Converted */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Recovered Orders</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-emerald-600">
            {stats.convertedCount}
          </p>
          <span className="text-[11px] sm:text-xs text-slate-400 font-medium block">
            ৳{stats.convertedRevenue.toLocaleString()} recovered sales
          </span>
        </div>

        {/* Recovery Rate */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Recovery Rate</span>
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-purple-600">
            {stats.recoveryRate}%
          </p>
          <span className="text-[11px] sm:text-xs text-slate-400 font-medium block">
            Checkout conversion efficiency
          </span>
        </div>
      </div>

      {/* 3. Filters & Search Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px] md:max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, phone, email, address, item..."
            className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-9 pr-8 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          {(['All', 'Abandoned', 'Contacted', 'Converted', 'Dismissed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 ${
                statusFilter === st
                  ? 'bg-blue-600 text-white font-semibold border border-blue-600'
                  : 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {st}
              {st === 'All' && ` (${stats.total})`}
              {st === 'Abandoned' && ` (${stats.abandonedCount})`}
              {st === 'Contacted' && ` (${stats.contactedCount})`}
              {st === 'Converted' && ` (${stats.convertedCount})`}
              {st === 'Dismissed' && ` (${stats.dismissedCount})`}
            </button>
          ))}
        </div>

        {/* Sort Dropdown */}
        <div className="relative shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'highest')}
            aria-label="Sort abandoned carts"
            className="appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3.5 pr-8 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
          >
            <option value="newest">Newest Recorded</option>
            <option value="oldest">Oldest First</option>
            <option value="highest">Highest Amount</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* 4. Table of Abandoned Leads */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[1240px]">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[12px]">
              <tr>
                <th className="py-3.5 px-4 sm:px-5 whitespace-nowrap min-w-[180px]">Customer Info</th>
                <th className="py-3.5 px-4 sm:px-5 whitespace-nowrap min-w-[200px]">Address</th>
                <th className="py-3.5 px-4 sm:px-5 whitespace-nowrap min-w-[140px]">Time Recorded</th>
                <th className="py-3.5 px-4 sm:px-5 whitespace-nowrap min-w-[220px]">Cart Items</th>
                <th className="py-3.5 px-4 sm:px-5 whitespace-nowrap min-w-[120px]">Total Amount</th>
                <th className="py-3.5 px-4 sm:px-5 whitespace-nowrap min-w-[145px]">Recovery Status</th>
                <th className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap min-w-[290px]">Quick Recovery Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
              {paginatedList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400">
                    <div className="w-12 h-12 rounded-full bg-slate-50 text-slate-300 flex items-center justify-center mx-auto mb-2">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <p className="font-bold text-slate-700 text-sm">No abandoned checkouts found</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {searchQuery || statusFilter !== 'All'
                        ? 'Try adjusting your search terms or filters.'
                        : 'Abandoned checkouts will automatically appear here when shoppers start checkout without completing.'}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedList.map((ab) => {
                  const waPhone = formatAbandonedWhatsAppPhone(ab.customerPhone);
                  const telHref = formatAbandonedTelHref(ab.customerPhone);
                  const targetEmail = (ab.customerEmail || ab.shippingAddress?.email || '').trim();
                  const safeItems = Array.isArray(ab.items) ? ab.items : [];
                  const itemsText = safeItems.map((it) => `${it?.productName || 'Product'} (x${it?.quantity || 1})`).join(', ');
                  const waText = encodeURIComponent(
                    `Hello ${ab.customerName || 'Customer'}! We noticed you started an order on ${storeBrandName} for ${itemsText || 'your selected items'} (Total: ৳${(Number(ab.totalAmount) || 0).toLocaleString()}). Would you like us to confirm this delivery for you?`
                  );
                  const statusClass =
                    ab.status === 'Converted'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : ab.status === 'Contacted'
                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                        : ab.status === 'Dismissed'
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200';
                  const hasItems = safeItems.length > 0;

                  return (
                    <tr key={ab.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Customer Info */}
                      <td className="py-4 px-4 sm:px-5 align-top whitespace-nowrap">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-slate-900 text-sm">
                            {ab.customerName || 'Incomplete Lead'}
                          </p>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs sm:text-sm text-blue-600 font-bold">
                              {ab.customerPhone}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyPhone(ab.customerPhone, ab.id)}
                              className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                              title="Copy Phone Number"
                            >
                              {copiedId === ab.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                          {targetEmail && (
                            <p className="text-[11px] text-slate-400 truncate max-w-[200px]" title={targetEmail}>
                              {targetEmail}
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Address */}
                      <td className="py-4 px-4 sm:px-5 align-top max-w-[250px]">
                        {ab.shippingAddress?.address || ab.shippingAddress?.district || ab.shippingAddress?.thana ? (
                          <div className="space-y-0.5 text-[14px]">
                            <p className="text-slate-800 font-medium leading-snug break-words">
                              {ab.shippingAddress.address || ab.shippingAddress.district || '—'}
                            </p>
                            {ab.shippingAddress.address && (ab.shippingAddress.thana || ab.shippingAddress.district) && (
                              <p className="text-[14px] text-slate-400">
                                {[ab.shippingAddress.thana, ab.shippingAddress.district].filter(Boolean).join(', ')}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[14px]">—</span>
                        )}
                      </td>

                      {/* Time */}
                      <td className="py-4 px-4 sm:px-5 align-top whitespace-nowrap">
                        <span className="font-semibold text-slate-800 text-xs sm:text-sm block">
                          {formatRelativeTime(ab.createdAt)}
                        </span>
                        <span className="text-[10px] text-slate-400 font-normal">
                          {formatRecordedDateTime(ab.createdAt)}
                        </span>
                      </td>

                      {/* Cart Items */}
                      <td className="py-4 px-4 sm:px-5 align-top max-w-[280px]">
                        <div className="space-y-1">
                          {safeItems.length === 0 ? (
                            <span className="text-slate-400 italic text-[14px]">No items</span>
                          ) : (
                            safeItems.map((it, idx) => (
                              <div key={idx} className="flex items-center justify-between gap-3 text-[14px]">
                                <span className="truncate text-slate-800 font-medium">
                                  • {it?.productName || 'Product'}
                                </span>
                                <span className="text-slate-400 font-bold shrink-0">
                                  x{it?.quantity || 1}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </td>

                      {/* Total Amount */}
                      <td className="py-4 px-4 sm:px-5 align-top whitespace-nowrap">
                        <span className="font-bold text-blue-600 text-sm block">
                          ৳{(Number(ab.totalAmount) || 0).toLocaleString()}
                        </span>
                        {ab.discountAmount ? (
                          <span className="text-[10px] text-emerald-600 block">
                            Saved ৳{Number(ab.discountAmount).toLocaleString()}
                          </span>
                        ) : null}
                      </td>

                      {/* Status Dropdown (RBAC-gated: orders:edit) */}
                      <td className="py-4 px-4 sm:px-5 align-top whitespace-nowrap">
                        {canEditLead ? (
                          <select
                            value={ab.status || 'Abandoned'}
                            onChange={(e) => handleStatusChange(ab.id, e.target.value as 'Abandoned' | 'Contacted' | 'Converted' | 'Dismissed')}
                            aria-label={`Status for lead ${ab.id}`}
                            className={`text-xs font-bold rounded-xl px-2.5 py-1.5 border cursor-pointer transition-colors ${statusClass}`}
                          >
                            <option value="Abandoned">Abandoned</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Converted">Converted</option>
                            <option value="Dismissed">Dismissed</option>
                          </select>
                        ) : (
                          <span className={`inline-flex items-center text-xs font-bold rounded-xl px-2.5 py-1.5 border ${statusClass}`}>
                            {ab.status || 'Abandoned'}
                          </span>
                        )}
                      </td>

                      {/* Recovery Actions */}
                      <td className="py-4 px-4 sm:px-5 align-top text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {/* WhatsApp Recovery Button (sanitized phone) */}
                          {waPhone && (
                            <a
                              href={`https://wa.me/${waPhone}?text=${waText}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
                              title="Chat on WhatsApp to recover order"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          )}

                          {/* Recovery Email Button (RBAC-gated: orders:edit) */}
                          {canEditLead && targetEmail && targetEmail.includes('@') && ab.status !== 'Converted' && (
                            <button
                              type="button"
                              onClick={() => handleSendRecoveryEmail(ab)}
                              disabled={sendingEmailId === ab.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-violet-50 hover:bg-violet-100 text-violet-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
                              title={`Send Abandoned Cart recovery email to ${targetEmail}`}
                            >
                              {sendingEmailId === ab.id ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Mail className="w-3.5 h-3.5" />
                              )}
                              <span>Email</span>
                            </button>
                          )}

                          {/* Direct Phone Call Button (sanitized tel: URI) */}
                          {telHref && (
                            <a
                              href={telHref}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                              title="Call Customer"
                            >
                              <Phone className="w-3.5 h-3.5 text-blue-600" />
                              <span>Call</span>
                            </a>
                          )}

                          {/* 1-Click Convert to Order (RBAC-gated: orders:create) */}
                          {canCreateOrder && (
                            <button
                              type="button"
                              onClick={() => setConvertingCheckout(ab)}
                              disabled={ab.status === 'Converted' || !hasItems}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-xl text-xs transition-colors ${
                                ab.status === 'Converted' || !hasItems
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer'
                              }`}
                              title={
                                ab.status === 'Converted'
                                  ? 'Already converted to an order'
                                  : !hasItems
                                    ? 'Cannot convert a lead with no cart items'
                                    : 'Convert into Confirmed Order'
                              }
                            >
                              {ab.status === 'Converted' ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Converted</span>
                                </>
                              ) : (
                                <>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                  <span>Convert</span>
                                </>
                              )}
                            </button>
                          )}

                          {/* Delete Lead (RBAC-gated: orders:delete) */}
                          {canDeleteLead && (
                            <button
                              type="button"
                              onClick={() => setDeletingCheckout(ab)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Lead"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer (ABN-12) */}
        {filteredList.length > ABANDONED_PAGE_SIZE && (
          <div className="px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-600">
            <span>
              Showing{' '}
              <strong className="font-semibold text-slate-800">
                {(safePage - 1) * ABANDONED_PAGE_SIZE + 1}
              </strong>
              –
              <strong className="font-semibold text-slate-800">
                {Math.min(safePage * ABANDONED_PAGE_SIZE, filteredList.length)}
              </strong>{' '}
              of <strong className="font-semibold text-slate-800">{filteredList.length}</strong> leads
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                Prev
              </button>
              <span className="px-2 text-xs font-semibold text-slate-700">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. Convert to Order Modal */}
      {convertingCheckout && canCreateOrder && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isConverting) {
              setConvertingCheckout(null);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-slate-200/80 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base sm:text-lg">Convert to Confirmed Order</h3>
                  <p className="text-xs text-slate-400">Lead ID #{convertingCheckout.id}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isConverting}
                onClick={() => setConvertingCheckout(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200/80">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Customer Name:</span>
                <span className="font-bold text-slate-900">{convertingCheckout.customerName || 'Incomplete Lead'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Phone Number:</span>
                <span className="font-bold text-blue-600">{convertingCheckout.customerPhone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Shipping Address:</span>
                <span className="font-bold text-slate-900 text-right max-w-[240px] truncate">
                  {convertingCheckout.shippingAddress?.address || 'Standard Address'}, {convertingCheckout.shippingAddress?.district || 'Dhaka'}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="text-slate-500 font-medium">Total Amount:</span>
                <span className="font-bold text-blue-600 text-sm sm:text-base">
                  ৳{(Number(convertingCheckout.totalAmount) || 0).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs sm:text-sm font-bold text-slate-700 block">Items in this cart:</span>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {(convertingCheckout.items || []).map((it, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200 text-xs sm:text-sm">
                    <span className="font-medium text-slate-800 truncate">{it?.productName || 'Product'}</span>
                    <span className="font-bold text-slate-600 shrink-0">
                      x{it?.quantity || 1} (৳{((Number(it?.price) || 0) * (Number(it?.quantity) || 1)).toLocaleString()})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConvertingCheckout(null)}
                className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                disabled={isConverting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmConvert}
                disabled={isConverting}
                className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {isConverting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    <span>Creating Order...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    <span>Confirm &amp; Create Order</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Shared Delete Lead Confirmation Dialog (ABN-16) */}
      <AdminConfirmDialog
        isOpen={Boolean(deletingCheckout) && canDeleteLead}
        onClose={() => {
          if (!isDeleting) setDeletingCheckout(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Abandoned Lead?"
        message={
          deletingCheckout
            ? `Permanently remove abandoned lead #${deletingCheckout.id} for ${deletingCheckout.customerName || deletingCheckout.customerPhone} (৳${(Number(deletingCheckout.totalAmount) || 0).toLocaleString()})?`
            : 'This will permanently remove the abandoned checkout lead.'
        }
        confirmText={isDeleting ? 'Deleting...' : 'Delete Lead'}
        cancelText="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
