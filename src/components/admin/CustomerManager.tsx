import React, { useState, useMemo, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { Customer, Order, Review } from '../../types';
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  Search,
  Filter,
  Eye,
  EyeOff,
  Edit3,
  Trash2,
  Key,
  ShieldAlert,
  ShieldCheck,
  Phone,
  Mail,
  DollarSign,
  X,
  Check,
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Star,
  CheckCircle,
  XCircle,
  Crown,
  Award,
  Shield,
  RefreshCw,
} from 'lucide-react';
import { getCustomerRank } from '../../utils/customerRank';
import {
  getCustomerOrders as matchCustomerOrders,
  getCustomerTotalSpent,
  getCustomerValidOrderCount,
} from '../../utils/customerStats';
import { buildSafeMailtoHref } from '../../utils/contactMessageValidation';
import {
  CUSTOMER_NAME_MAX_LEN,
  CUSTOMER_EMAIL_MAX_LEN,
  CUSTOMER_PHONE_MAX_LEN,
  CUSTOMER_PASSWORD_MIN_LEN,
  CUSTOMER_PASSWORD_MAX_LEN,
  CUSTOMER_INTERNAL_NOTES_MAX_LEN,
  isValidCustomerEmail,
  isValidBdCustomerPhone,
  normalizeBdCustomerPhone,
  generateSecureTemporaryPassword,
} from '../../utils/customerValidation';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';

const CUSTOMERS_PAGE_SIZE = 20;

export const CustomerManager: React.FC = () => {
  const {
    customers,
    orders,
    reviews = [],
    products = [],
    addCustomer,
    updateCustomer,
    deleteCustomer,
    toggleCustomerStatus,
    resetCustomerPassword,
    updateReviewStatus,
    deleteReview,
    showToast,
    can,
  } = useShop();

  const canCreateCustomer = can('customers', 'create');
  const canEditCustomer = can('customers', 'edit');
  const canDeleteCustomer = can('customers', 'delete');

  const [confirmDeleteReview, setConfirmDeleteReview] = useState<Review | null>(null);
  const [isDeletingReview, setIsDeletingReview] = useState(false);
  const [updatingReviewId, setUpdatingReviewId] = useState<string | null>(null);

  // Search, Filter & Pagination state for Customers
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Suspended' | 'Blocked'>('All');
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state (store ID so view/edit/reset always reflect live state without stale snapshots)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [resetPassModalOpen, setResetPassModalOpen] = useState(false);
  const [deleteConfirmCustomer, setDeleteConfirmCustomer] = useState<Customer | null>(null);

  // Separate draft for View modal Admin Notes tab (prevents optimistic mutation on failed save)
  const [notesDraft, setNotesDraft] = useState('');

  // Form states for Add / Edit / Reset
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    status: 'Active' as 'Active' | 'Suspended' | 'Blocked',
    password: '',
    division: 'Dhaka',
    district: 'Dhaka',
    thana: '',
    address: '',
    internalNotes: '',
  });

  const [newPassword, setNewPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [activeViewTab, setActiveViewTab] = useState<'overview' | 'orders' | 'reviews' | 'notes'>('overview');
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isDeletingCustomer, setIsDeletingCustomer] = useState(false);
  const [togglingCustomerId, setTogglingCustomerId] = useState<string | null>(null);

  const activeCustomers = useMemo(
    () => (customers || []).filter((c) => c && !c.isDeleted),
    [customers]
  );

  const selectedCustomer = useMemo(
    () => (selectedCustomerId ? activeCustomers.find((c) => c.id === selectedCustomerId) || null : null),
    [activeCustomers, selectedCustomerId]
  );

  // Memoized per-customer order & spend metrics (avoids O(Customers * Orders) recalculation on every render)
  const customerMetricsMap = useMemo(() => {
    const map = new Map<
      string,
      { orders: Order[]; totalOrdersCount: number; validOrdersCount: number; totalSpent: number }
    >();
    for (const cust of activeCustomers) {
      const custOrders = matchCustomerOrders(cust, orders);
      map.set(cust.id, {
        orders: custOrders,
        totalOrdersCount: custOrders.length,
        validOrdersCount: getCustomerValidOrderCount(custOrders),
        totalSpent: getCustomerTotalSpent(custOrders),
      });
    }
    return map;
  }, [activeCustomers, orders]);

  // Close active modals on Escape key (when confirm dialogs are not open)
  useEffect(() => {
    const hasModal = viewModalOpen || editModalOpen || addModalOpen || resetPassModalOpen;
    if (!hasModal || deleteConfirmCustomer || confirmDeleteReview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewModalOpen(false);
        setEditModalOpen(false);
        setAddModalOpen(false);
        setResetPassModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewModalOpen, editModalOpen, addModalOpen, resetPassModalOpen, deleteConfirmCustomer, confirmDeleteReview]);

  // Null-safe filtered customer list
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return activeCustomers.filter((c) => {
      const matchesSearch =
        !q ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.id || '').toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'All' ? true : (c.status || 'Active') === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [activeCustomers, searchQuery, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / CUSTOMERS_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedCustomers = useMemo(() => {
    const start = (safePage - 1) * CUSTOMERS_PAGE_SIZE;
    return filteredCustomers.slice(start, start + CUSTOMERS_PAGE_SIZE);
  }, [filteredCustomers, safePage]);

  // Top summary stats aligned with registered customer table metrics (CUST-12)
  const totalCount = activeCustomers.length;
  const activeCount = useMemo(
    () => activeCustomers.filter((c) => (c.status || 'Active') === 'Active').length,
    [activeCustomers]
  );
  const suspendedCount = useMemo(
    () => activeCustomers.filter((c) => c.status === 'Suspended').length,
    [activeCustomers]
  );
  const blockedCount = useMemo(
    () => activeCustomers.filter((c) => c.status === 'Blocked').length,
    [activeCustomers]
  );

  // Deduplicated valid spend across all orders linked to registered customers
  const totalRevenueFromCustomers = useMemo(() => {
    const countedOrderIds = new Set<string>();
    let sum = 0;
    customerMetricsMap.forEach((m) => {
      for (const ord of m.orders) {
        if (!ord || ord.isDeleted || countedOrderIds.has(ord.id)) continue;
        if (ord.orderStatus === 'Cancelled' || ord.orderStatus === 'Returned') continue;
        countedOrderIds.add(ord.id);
        sum += Number(ord.totalAmount) || 0;
      }
    });
    return sum;
  }, [customerMetricsMap]);

  const getCustomerReviews = (cust: Customer | null) => {
    if (!cust) return [];
    const custEmail = (cust.email || '').trim().toLowerCase();
    const custPhone = (cust.phone || '').replace(/\D/g, '');
    const custName = (cust.name || '').trim().toLowerCase();
    return reviews.filter((r) => {
      if (!r || r.isDeleted) return false;
      const rEmail = (r.userEmail || '').trim().toLowerCase();
      const rPhone = (r.userPhone || '').replace(/\D/g, '');
      if (custEmail && rEmail && rEmail === custEmail) return true;
      if (custPhone.length >= 10 && rPhone.length >= 10 && rPhone.slice(-10) === custPhone.slice(-10)) {
        return true;
      }
      if (!rEmail && rPhone.length < 10) {
        return Boolean(custName && r.userName && r.userName.trim().toLowerCase() === custName);
      }
      return false;
    });
  };

  const handleOpenView = (cust: Customer) => {
    setSelectedCustomerId(cust.id);
    setNotesDraft(cust.internalNotes || '');
    setActiveViewTab('overview');
    setViewModalOpen(true);
  };

  const handleOpenEdit = (cust: Customer) => {
    if (!canEditCustomer) return;
    setSelectedCustomerId(cust.id);
    const primaryAddr = cust.addresses && cust.addresses[0] ? cust.addresses[0] : null;
    setFormData({
      name: cust.name || '',
      email: cust.email || '',
      phone: cust.phone || '',
      status: cust.status || 'Active',
      password: '',
      division: primaryAddr?.division || cust.division || 'Dhaka',
      district: primaryAddr?.district || cust.district || 'Dhaka',
      thana: primaryAddr?.thana || cust.thana || '',
      address: primaryAddr?.address || cust.address || '',
      internalNotes: cust.internalNotes || '',
    });
    setEditModalOpen(true);
  };

  const normalizePhoneForWa = (raw: string) => {
    const digits = (raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('880')) return digits;
    if (digits.startsWith('0')) return `88${digits}`;
    return `880${digits}`;
  };

  // Submit Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditCustomer || !selectedCustomer || isSubmittingForm) return;

    const cleanName = formData.name.trim();
    const cleanEmail = formData.email.trim().toLowerCase();
    const cleanPhoneRaw = formData.phone.trim();
    const cleanPhone = cleanPhoneRaw ? normalizeBdCustomerPhone(cleanPhoneRaw) : '';

    if (!cleanName) {
      showToast('Customer name is required', 'error');
      return;
    }
    if (!cleanEmail && !cleanPhone) {
      showToast('At least an email address or phone number is required', 'error');
      return;
    }
    if (cleanEmail && !isValidCustomerEmail(cleanEmail)) {
      showToast('Please enter a valid email address', 'error');
      return;
    }
    if (cleanPhoneRaw && !isValidBdCustomerPhone(cleanPhoneRaw)) {
      showToast('Please enter a valid 11-digit Bangladeshi phone number (01XXXXXXXXX)', 'error');
      return;
    }

    const primaryAddress = {
      fullName: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      division: formData.division,
      district: formData.district.trim() || 'Dhaka',
      thana: formData.thana.trim(),
      address: formData.address.trim(),
    };

    const existingExtraAddresses = Array.isArray(selectedCustomer.addresses)
      ? selectedCustomer.addresses.slice(1).filter((a) => a && a.address && a.address.trim())
      : [];
    const updatedAddresses = primaryAddress.address
      ? [primaryAddress, ...existingExtraAddresses]
      : existingExtraAddresses;

    setIsSubmittingForm(true);
    try {
      const ok = await updateCustomer(selectedCustomer.id, {
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        status: formData.status,
        addresses: updatedAddresses,
        internalNotes: formData.internalNotes.slice(0, CUSTOMER_INTERNAL_NOTES_MAX_LEN),
      });

      if (ok) {
        setEditModalOpen(false);
      }
    } finally {
      setIsSubmittingForm(false);
    }
  };

  // Submit Add New Customer (no hardcoded default password)
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateCustomer || isSubmittingForm) return;

    const cleanName = formData.name.trim();
    const cleanEmail = formData.email.trim().toLowerCase();
    const cleanPhoneRaw = formData.phone.trim();
    const cleanPhone = cleanPhoneRaw ? normalizeBdCustomerPhone(cleanPhoneRaw) : '';

    if (!cleanName) {
      showToast('Customer name is required', 'error');
      return;
    }
    if (!cleanEmail && !cleanPhone) {
      showToast('At least an email address or phone number is required', 'error');
      return;
    }
    if (cleanEmail && !isValidCustomerEmail(cleanEmail)) {
      showToast('Please enter a valid email address', 'error');
      return;
    }
    if (cleanPhoneRaw && !isValidBdCustomerPhone(cleanPhoneRaw)) {
      showToast('Please enter a valid 11-digit Bangladeshi phone number (01XXXXXXXXX)', 'error');
      return;
    }
    if (!formData.password || formData.password.length < CUSTOMER_PASSWORD_MIN_LEN) {
      showToast(`Initial password must be at least ${CUSTOMER_PASSWORD_MIN_LEN} characters long`, 'error');
      return;
    }
    if (formData.password.length > CUSTOMER_PASSWORD_MAX_LEN) {
      showToast(`Initial password must be at most ${CUSTOMER_PASSWORD_MAX_LEN} characters long`, 'error');
      return;
    }

    setIsSubmittingForm(true);
    try {
      const created = await addCustomer({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        status: formData.status,
        password: formData.password,
      });

      if (created) {
        setAddModalOpen(false);
        setShowAddPassword(false);
        setFormData({
          name: '',
          email: '',
          phone: '',
          status: 'Active',
          password: '',
          division: 'Dhaka',
          district: 'Dhaka',
          thana: '',
          address: '',
          internalNotes: '',
        });
      }
    } finally {
      setIsSubmittingForm(false);
    }
  };

  // Submit Reset Password
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditCustomer || !selectedCustomer || !newPassword || isSubmittingForm) return;
    if (newPassword.length < CUSTOMER_PASSWORD_MIN_LEN) {
      showToast(`New password must be at least ${CUSTOMER_PASSWORD_MIN_LEN} characters long`, 'error');
      return;
    }
    if (newPassword.length > CUSTOMER_PASSWORD_MAX_LEN) {
      showToast(`New password must be at most ${CUSTOMER_PASSWORD_MAX_LEN} characters long`, 'error');
      return;
    }
    setIsSubmittingForm(true);
    try {
      const ok = await resetCustomerPassword(selectedCustomer.id, newPassword);
      if (ok) {
        setResetPassModalOpen(false);
        setNewPassword('');
        setShowResetPassword(false);
      }
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const getCustomerMetrics = (cust: Customer) =>
    customerMetricsMap.get(cust.id) || {
      orders: [],
      totalOrdersCount: 0,
      validOrdersCount: 0,
      totalSpent: 0,
    };

  return (
    <div className="space-y-6 w-full">
      {/* 1. Page Title & Action Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold shadow-2xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Customers
              </h1>
            </div>
          </div>
        </div>

        {canCreateCustomer && (
          <button
            type="button"
            onClick={() => {
              setFormData({
                name: '',
                email: '',
                phone: '',
                status: 'Active',
                password: '',
                division: 'Dhaka',
                district: 'Dhaka',
                thana: '',
                address: '',
                internalNotes: '',
              });
              setShowAddPassword(false);
              setAddModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap self-start sm:self-auto shrink-0"
          >
            <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
              <UserPlus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
            </span>
            <span className="inline-flex items-center leading-none">Create Customer</span>
          </button>
        )}
      </div>

      {/* 2. Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Customers */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Accounts
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-bold text-slate-900">{totalCount}</h3>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium">Registered store customers</p>
        </div>

        {/* Active Accounts */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Active Accounts
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-bold text-emerald-600">{activeCount}</h3>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium">Full ordering &amp; login access</p>
        </div>

        {/* Suspended / Blocked */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Restricted / Blocked
            </span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <UserX className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-2xl sm:text-3xl font-bold text-rose-600">{blockedCount + suspendedCount}</h3>
            <span className="text-xs font-semibold text-slate-400">
              ({suspendedCount} Suspended, {blockedCount} Blocked)
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium">Login &amp; checkout blocked</p>
        </div>

        {/* Total Customer Spending */}
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Customer Spending
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-bold text-slate-900">
            ৳{totalRevenueFromCustomers.toLocaleString()}
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium">Valid orders value across registered accounts</p>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px] sm:max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, phone or ID..."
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

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <Filter className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0 hidden sm:block" />
          {(['All', 'Active', 'Suspended', 'Blocked'] as const).map((st) => (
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
              {st === 'All' ? 'All Customers' : st}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Customers Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 pl-6 whitespace-nowrap">Customer</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Contact Info</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Rank</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Account Status</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Orders &amp; Spent</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Joined Date</th>
                <th className="py-3.5 px-4 text-right pr-6 whitespace-nowrap">Admin Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400 text-xs sm:text-sm font-medium">
                    No customer accounts match your search query.
                  </td>
                </tr>
              ) : (
                paginatedCustomers.map((cust) => {
                  const metrics = getCustomerMetrics(cust);
                  const rank = getCustomerRank(metrics.validOrdersCount);
                  const RankIcon = rank.tier === 'Gold' ? Crown : rank.tier === 'Silver' ? Award : Shield;
                  const safeEmailHref = buildSafeMailtoHref(cust.email);
                  const waDigits = normalizePhoneForWa(cust.phone);
                  const custStatus = cust.status || 'Active';

                  return (
                    <tr key={cust.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Customer Name & Avatar */}
                      <td className="py-3.5 px-4 pl-6 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white font-bold flex items-center justify-center text-sm shrink-0">
                            {(cust.name || 'C').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-sm">{cust.name || 'Customer'}</p>
                            <span className="text-[10px] sm:text-xs text-slate-400 font-medium">
                              ID: {cust.id}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Contact Info */}
                      <td className="py-3.5 px-4 space-y-1 whitespace-nowrap text-xs">
                        <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {safeEmailHref ? (
                            <a
                              href={safeEmailHref}
                              className="hover:text-blue-600 hover:underline"
                            >
                              {cust.email}
                            </a>
                          ) : (
                            <span className="text-slate-400">{cust.email || 'N/A'}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {cust.phone && waDigits ? (
                            <a
                              href={`https://wa.me/${waDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-emerald-600 hover:underline"
                            >
                              {cust.phone}
                            </a>
                          ) : (
                            <span className="text-slate-400">N/A</span>
                          )}
                        </div>
                      </td>

                      {/* Customer Rank */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center gap-1.5 border ${rank.badgeBg}`}
                        >
                          <RankIcon className="w-3.5 h-3.5" />
                          <span>{rank.name}</span>
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center gap-1 ${
                              custStatus === 'Active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : custStatus === 'Suspended'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {custStatus === 'Active' && <Check className="w-3 h-3" />}
                            {custStatus === 'Suspended' && <AlertTriangle className="w-3 h-3" />}
                            {custStatus === 'Blocked' && <ShieldAlert className="w-3 h-3" />}
                            {custStatus}
                          </span>
                        </div>
                      </td>

                      {/* Orders & Spent */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-bold text-slate-900 text-sm">৳{metrics.totalSpent.toLocaleString()}</p>
                        <span className="text-[10px] sm:text-xs font-medium text-slate-500 block">
                          {metrics.totalOrdersCount} Order{metrics.totalOrdersCount !== 1 ? 's' : ''} Placed
                        </span>
                      </td>

                      {/* Joined Date */}
                      <td className="py-3.5 px-4 text-slate-500 text-xs font-medium whitespace-nowrap">
                        {cust.joinedDate || 'N/A'}
                      </td>

                      {/* Actions (RBAC Gated) */}
                      <td className="py-3.5 px-4 pr-6 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* View */}
                          <button
                            type="button"
                            onClick={() => handleOpenView(cust)}
                            title="View Details & Order History"
                            aria-label="View Details"
                            className="p-2 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Edit */}
                          {canEditCustomer && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(cust)}
                              title="Edit Customer Details"
                              aria-label="Edit Customer"
                              className="p-2 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}

                          {/* Reset Password */}
                          {canEditCustomer && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCustomerId(cust.id);
                                setNewPassword('');
                                setShowResetPassword(false);
                                setResetPassModalOpen(true);
                              }}
                              title="Reset Customer Password"
                              aria-label="Reset Password"
                              className="p-2 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors cursor-pointer"
                            >
                              <Key className="w-4 h-4" />
                            </button>
                          )}

                          {/* Quick Status Toggle */}
                          {canEditCustomer && (
                            <button
                              type="button"
                              disabled={togglingCustomerId === cust.id}
                              onClick={async () => {
                                if (togglingCustomerId === cust.id) return;
                                const nextStatus =
                                  custStatus === 'Active'
                                    ? 'Suspended'
                                    : custStatus === 'Suspended'
                                    ? 'Blocked'
                                    : 'Active';
                                setTogglingCustomerId(cust.id);
                                try {
                                  await toggleCustomerStatus(cust.id, nextStatus);
                                } finally {
                                  setTogglingCustomerId(null);
                                }
                              }}
                              title={`Toggle Status (Current: ${custStatus})`}
                              aria-label="Toggle Status"
                              className="p-2 text-slate-600 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <ShieldCheck className="w-4 h-4" />
                            </button>
                          )}

                          {/* Delete */}
                          {canDeleteCustomer && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmCustomer(cust)}
                              title="Delete Customer Account"
                              aria-label="Delete Customer"
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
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

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="text-slate-500 font-medium">
              Showing {(safePage - 1) * CUSTOMERS_PAGE_SIZE + 1}–
              {Math.min(safePage * CUSTOMERS_PAGE_SIZE, filteredCustomers.length)} of {filteredCustomers.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2 text-slate-600 font-semibold">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================= MODAL 1: VIEW DETAILS & ORDER HISTORY ================= */}
      {viewModalOpen && selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-view-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-backdrop-in"
        >
          <div className="rounded-2xl max-w-2xl w-full shadow-2xl shadow-slate-900/20 overflow-hidden my-auto space-y-0 animate-modal-in">
            {/* Modal Header */}
            <div className="p-4 sm:p-6 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-blue-600 font-bold text-base sm:text-lg flex items-center justify-center shrink-0">
                  {(selectedCustomer.name || 'C').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 id="customer-view-modal-title" className="text-base sm:text-lg font-bold truncate">
                    {selectedCustomer.name || 'Customer'}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-400 truncate font-medium">
                    {selectedCustomer.email || selectedCustomer.phone || 'No contact info'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewModalOpen(false)}
                aria-label="Close view"
                className="p-2 text-slate-400 hover:text-white rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Sub-Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-4 sm:px-6 gap-4 sm:gap-6 text-xs sm:text-sm font-semibold overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveViewTab('overview')}
                className={`py-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeViewTab === 'overview'
                    ? 'border-blue-600 text-blue-600 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Profile &amp; Address
              </button>
              <button
                type="button"
                onClick={() => setActiveViewTab('orders')}
                className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeViewTab === 'orders'
                    ? 'border-blue-600 text-blue-600 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Order History ({getCustomerMetrics(selectedCustomer).totalOrdersCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveViewTab('reviews')}
                className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeViewTab === 'reviews'
                    ? 'border-blue-600 text-blue-600 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Product Reviews ({getCustomerReviews(selectedCustomer).length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotesDraft(selectedCustomer.internalNotes || '');
                  setActiveViewTab('notes');
                }}
                className={`py-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeViewTab === 'notes'
                    ? 'border-blue-600 text-blue-600 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Admin Notes
              </button>
            </div>

            {/* Modal Content */}
            <div className="bg-white p-4 sm:p-6 space-y-4 sm:space-y-6 max-h-[60vh] overflow-y-auto">
              {activeViewTab === 'overview' && (() => {
                const metrics = getCustomerMetrics(selectedCustomer);
                const rank = getCustomerRank(metrics.validOrdersCount);
                const RankIcon = rank.tier === 'Gold' ? Crown : rank.tier === 'Silver' ? Award : Shield;
                return (
                <div className="space-y-4 sm:space-y-6">
                  {/* Account Summary Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                      <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                        Account ID
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1 truncate">
                        {selectedCustomer.id}
                      </p>
                    </div>
                    <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                      <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                        Total Spent
                      </span>
                      <p className="text-sm sm:text-base font-bold text-blue-600 mt-1 truncate">
                        ৳{metrics.totalSpent.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                      <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                        Total Orders
                      </span>
                      <p className="text-sm sm:text-base font-bold text-slate-900 mt-1">
                        {metrics.totalOrdersCount}
                      </p>
                    </div>
                    <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                      <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                        Customer Rank
                      </span>
                      <div className="mt-1">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1 border ${rank.badgeBg}`}>
                          <RankIcon className="w-3 h-3" />
                          <span>{rank.name}</span>
                        </span>
                      </div>
                    </div>
                    <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                      <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                        Account Status
                      </span>
                      <p
                        className={`text-xs sm:text-sm font-bold mt-1 ${
                          (selectedCustomer.status || 'Active') === 'Active'
                            ? 'text-emerald-600'
                            : selectedCustomer.status === 'Suspended'
                            ? 'text-amber-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {selectedCustomer.status || 'Active'}
                      </p>
                    </div>
                    <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-100">
                      <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                        Joined Date
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1">
                        {selectedCustomer.joinedDate || 'N/A'}
                      </p>
                    </div>
                  </div>

                  {/* Saved Address */}
                  {(() => {
                    const validSavedAddresses = Array.isArray(selectedCustomer.addresses)
                      ? selectedCustomer.addresses.filter((a) => a && a.address && a.address.trim())
                      : [];
                    const currentSavedAddr =
                      validSavedAddresses[0] ||
                      (selectedCustomer.address && selectedCustomer.address.trim()
                        ? {
                            fullName: selectedCustomer.name,
                            phone: selectedCustomer.phone,
                            email: selectedCustomer.email,
                            address: selectedCustomer.address.trim(),
                            thana: selectedCustomer.thana || '',
                            district: selectedCustomer.district || '',
                            division: selectedCustomer.division || '',
                          }
                        : null);

                    return (
                      <div className="space-y-3">
                        <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">
                          Saved Shipping Address
                        </h4>
                        {!currentSavedAddr ? (
                          <p className="text-xs text-slate-400 italic font-medium">No address saved yet.</p>
                        ) : (
                          <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200 text-xs space-y-1">
                            <p className="font-bold text-slate-900 text-sm">
                              {currentSavedAddr.fullName || selectedCustomer.name}
                            </p>
                            <p className="text-slate-600 font-medium">
                              {[currentSavedAddr.phone || selectedCustomer.phone, currentSavedAddr.email || selectedCustomer.email]
                                .filter(Boolean)
                                .join(' | ')}
                            </p>
                            <p className="text-slate-700 font-normal">
                              {[currentSavedAddr.address, currentSavedAddr.thana, currentSavedAddr.district, currentSavedAddr.division]
                                .filter(Boolean)
                                .join(', ')}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
                );
              })()}

              {activeViewTab === 'orders' && (() => {
                const metrics = getCustomerMetrics(selectedCustomer);
                return (
                <div className="space-y-3">
                  {metrics.orders.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs sm:text-sm font-medium">
                      No orders placed by this customer yet.
                    </div>
                  ) : (
                    <>
                    <div className="flex items-center justify-between bg-blue-50/60 border border-blue-100 rounded-xl px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-slate-600">
                        Total Orders: <strong className="text-slate-900">{metrics.totalOrdersCount}</strong>
                      </span>
                      <span className="font-semibold text-slate-600">
                        Total Spent: <strong className="text-blue-600 text-sm">৳{metrics.totalSpent.toLocaleString()}</strong>
                      </span>
                    </div>
                    {metrics.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-blue-600">{ord.id}</span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              ord.orderStatus === 'Delivered'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ord.orderStatus === 'Cancelled' || ord.orderStatus === 'Returned'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {ord.orderStatus}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="font-medium">
                            {ord.createdAt && !Number.isNaN(Date.parse(ord.createdAt))
                              ? new Date(ord.createdAt).toLocaleDateString()
                              : '—'}
                          </span>
                          <span className="font-bold text-slate-900 text-sm">
                            ৳{(Number(ord.totalAmount) || 0).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-medium">
                          {(() => {
                            const isCod =
                              !ord.paymentMethod ||
                              ord.paymentMethod.toLowerCase().includes('cash on delivery') ||
                              ord.paymentMethod.toLowerCase() === 'cod';
                            const payInfo = isCod ? ord.paymentMethod : `${ord.paymentMethod} (${ord.paymentStatus})`;
                            return `${(ord.items || []).length} Item(s) | Payment: ${payInfo}`;
                          })()}
                        </p>
                      </div>
                    ))}
                    </>
                  )}
                </div>
                );
              })()}

              {activeViewTab === 'reviews' && (
                <div className="space-y-3">
                  {getCustomerReviews(selectedCustomer).length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs sm:text-sm font-medium">
                      No product reviews submitted by this customer yet.
                    </div>
                  ) : (
                    getCustomerReviews(selectedCustomer).map((rev) => {
                      const prod = products.find((p) => p.id === rev.productId);
                      return (
                        <div
                          key={rev.id}
                          className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">
                                Product: {prod ? prod.name : rev.productId}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  rev.status === 'Approved'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : rev.status === 'Rejected'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {rev.status}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 font-medium">{rev.date}</span>
                          </div>

                          <div className="flex items-center text-amber-400 gap-0.5">
                            {[...Array(Math.min(5, Math.max(1, rev.rating)))].map((_, i) => (
                              <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                            ))}
                          </div>

                          <p className="text-slate-700 font-normal leading-relaxed">{rev.comment}</p>

                          {/* Quick Admin Control */}
                          {(can('reviews', 'edit') || can('reviews', 'delete')) && (
                            <div className="flex items-center gap-2 pt-2 border-t border-slate-200/60">
                              {can('reviews', 'edit') && rev.status !== 'Approved' && (
                                <button
                                  type="button"
                                  disabled={updatingReviewId === rev.id}
                                  onClick={async () => {
                                    if (!can('reviews', 'edit') || updatingReviewId === rev.id) return;
                                    setUpdatingReviewId(rev.id);
                                    try {
                                      await updateReviewStatus(rev.id, 'Approved');
                                    } finally {
                                      setUpdatingReviewId(null);
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-emerald-600 text-white text-[10px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <CheckCircle className="w-3 h-3" /> Approve
                                </button>
                              )}
                              {can('reviews', 'edit') && rev.status !== 'Rejected' && (
                                <button
                                  type="button"
                                  disabled={updatingReviewId === rev.id}
                                  onClick={async () => {
                                    if (!can('reviews', 'edit') || updatingReviewId === rev.id) return;
                                    setUpdatingReviewId(rev.id);
                                    try {
                                      await updateReviewStatus(rev.id, 'Rejected');
                                    } finally {
                                      setUpdatingReviewId(null);
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-amber-500 text-white text-[10px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <XCircle className="w-3 h-3" /> Reject
                                </button>
                              )}
                              {can('reviews', 'delete') && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReview(rev)}
                                  className="px-2.5 py-1 bg-rose-100 text-rose-700 hover:bg-rose-200 text-[10px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" /> Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {activeViewTab === 'notes' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-sm font-medium text-slate-700">Internal Admin Notes</label>
                    {canEditCustomer && (
                      <span className="text-[11px] text-slate-400 font-medium">
                        {notesDraft.length}/{CUSTOMER_INTERNAL_NOTES_MAX_LEN}
                      </span>
                    )}
                  </div>
                  {canEditCustomer ? (
                    <>
                      <textarea
                        rows={4}
                        maxLength={CUSTOMER_INTERNAL_NOTES_MAX_LEN}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder="Enter private notes about this customer (e.g. VIP client, preferred payment method, special instructions)..."
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                      />
                      <button
                        type="button"
                        disabled={isSavingNotes}
                        onClick={async () => {
                          if (isSavingNotes || !canEditCustomer) return;
                          setIsSavingNotes(true);
                          try {
                            const cleanNotes = notesDraft.trim().slice(0, CUSTOMER_INTERNAL_NOTES_MAX_LEN);
                            const ok = await updateCustomer(selectedCustomer.id, {
                              internalNotes: cleanNotes,
                            });
                            if (ok) {
                              setNotesDraft(cleanNotes);
                            }
                          } finally {
                            setIsSavingNotes(false);
                          }
                        }}
                        className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[13px] sm:text-sm rounded-xl transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isSavingNotes ? 'Saving...' : 'Save Notes'}
                      </button>
                    </>
                  ) : (
                    <div className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-sm text-slate-600 whitespace-pre-wrap">
                      {selectedCustomer.internalNotes || 'No internal admin notes recorded.'}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setViewModalOpen(false)}
                className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-900 font-semibold text-[13px] sm:text-sm rounded-xl transition-colors cursor-pointer"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: EDIT CUSTOMER ================= */}
      {canEditCustomer && editModalOpen && selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-edit-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl max-w-md sm:max-w-lg w-full border border-slate-200/80 shadow-2xl shadow-slate-900/20 overflow-hidden my-auto p-4 sm:p-6 space-y-4 animate-modal-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 sm:pb-3.5">
              <h3 id="customer-edit-modal-title" className="text-base sm:text-lg font-bold text-slate-900">
                Edit Customer Information
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                aria-label="Close edit modal"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  maxLength={CUSTOMER_NAME_MAX_LEN}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Address</label>
                  <input
                    type="email"
                    maxLength={CUSTOMER_EMAIL_MAX_LEN}
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="email@example.com"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Phone Number</label>
                  <input
                    type="text"
                    maxLength={CUSTOMER_PHONE_MAX_LEN}
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="017xxxxxxxx"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Account Status</label>
                <div className="relative">
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        status: e.target.value as 'Active' | 'Suspended' | 'Blocked',
                      })
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 appearance-none focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all cursor-pointer pr-10"
                  >
                    <option value="Active">Active (Full Access)</option>
                    <option value="Suspended">Suspended (Temporary Freeze)</option>
                    <option value="Blocked">Blocked (Permanent Ban)</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">City / District</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={formData.district}
                    onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                    placeholder="e.g. Dhaka"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Thana / Upazila</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={formData.thana}
                    onChange={(e) => setFormData({ ...formData, thana: e.target.value })}
                    placeholder="e.g. Uttara"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Address Details</label>
                <input
                  type="text"
                  maxLength={300}
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="House/Road/Area address"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 sm:pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingForm}
                  className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] rounded-xl transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingForm ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: ADD NEW CUSTOMER ================= */}
      {canCreateCustomer && addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-add-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl max-w-md sm:max-w-lg w-full border border-slate-200/80 shadow-2xl shadow-slate-900/20 overflow-hidden my-auto p-4 sm:p-6 space-y-4 animate-modal-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 sm:pb-3.5">
              <h3 id="customer-add-modal-title" className="text-base sm:text-lg font-bold text-slate-900">
                Add New Customer Account
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close add modal"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  maxLength={CUSTOMER_NAME_MAX_LEN}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Customer Name"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Address</label>
                  <input
                    type="email"
                    maxLength={CUSTOMER_EMAIL_MAX_LEN}
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="email@example.com"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Phone Number</label>
                  <input
                    type="text"
                    maxLength={CUSTOMER_PHONE_MAX_LEN}
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="017xxxxxxxx"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">Initial Password *</label>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({ ...prev, password: generateSecureTemporaryPassword(12) }));
                      setShowAddPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Strong Password</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showAddPassword ? 'text' : 'password'}
                    required
                    minLength={CUSTOMER_PASSWORD_MIN_LEN}
                    maxLength={CUSTOMER_PASSWORD_MAX_LEN}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Min 8 characters"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddPassword((s) => !s)}
                    aria-label={showAddPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showAddPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 sm:pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingForm}
                  className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] rounded-xl transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingForm ? 'Creating...' : 'Create Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 4: RESET PASSWORD ================= */}
      {canEditCustomer && resetPassModalOpen && selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-reset-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setResetPassModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200/80 shadow-2xl shadow-slate-900/20 p-4 sm:p-6 space-y-4 animate-modal-in my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-amber-600" />
                <h3 id="customer-reset-modal-title" className="font-bold text-slate-900 text-base">
                  Reset Password
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResetPassModalOpen(false)}
                aria-label="Close reset password modal"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Set a new password for <span className="font-semibold text-slate-900">{selectedCustomer.name}</span>{' '}
              ({selectedCustomer.email || selectedCustomer.phone}). Existing login sessions will be revoked immediately.
            </p>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">New Password *</label>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPassword(generateSecureTemporaryPassword(12));
                      setShowResetPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:text-amber-700 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={CUSTOMER_PASSWORD_MIN_LEN}
                    maxLength={CUSTOMER_PASSWORD_MAX_LEN}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password (min 8 chars)"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2 sm:py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-amber-500/10 focus:border-amber-600 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((s) => !s)}
                    aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 sm:pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetPassModalOpen(false)}
                  className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingForm}
                  className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 active:scale-[0.98] rounded-xl transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingForm ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= CONFIRM DELETE CUSTOMER DIALOG ================= */}
      {canDeleteCustomer && (
        <AdminConfirmDialog
          isOpen={Boolean(deleteConfirmCustomer)}
          onClose={() => {
            if (!isDeletingCustomer) setDeleteConfirmCustomer(null);
          }}
          onConfirm={async () => {
            if (!deleteConfirmCustomer || isDeletingCustomer || !canDeleteCustomer) return;
            setIsDeletingCustomer(true);
            try {
              const ok = await deleteCustomer(deleteConfirmCustomer.id);
              if (ok) {
                if (selectedCustomerId === deleteConfirmCustomer.id) {
                  setViewModalOpen(false);
                  setEditModalOpen(false);
                  setResetPassModalOpen(false);
                  setSelectedCustomerId(null);
                }
                setDeleteConfirmCustomer(null);
              }
            } finally {
              setIsDeletingCustomer(false);
            }
          }}
          title="Delete Customer Account?"
          message={
            deleteConfirmCustomer
              ? `Are you sure you want to permanently remove "${deleteConfirmCustomer.name || deleteConfirmCustomer.id}"? This action cannot be undone.`
              : ''
          }
          confirmText={isDeletingCustomer ? 'Deleting...' : 'Yes, Delete'}
          variant="danger"
          isLoading={isDeletingCustomer}
        />
      )}

      <AdminConfirmDialog
        isOpen={Boolean(confirmDeleteReview)}
        onClose={() => {
          if (!isDeletingReview) setConfirmDeleteReview(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteReview || isDeletingReview || !can('reviews', 'delete')) return;
          setIsDeletingReview(true);
          try {
            const ok = await deleteReview(confirmDeleteReview.id);
            if (ok) setConfirmDeleteReview(null);
          } finally {
            setIsDeletingReview(false);
          }
        }}
        title="Delete Customer Review?"
        message={
          confirmDeleteReview
            ? `Are you sure you want to delete this review by "${confirmDeleteReview.userName}"? This action cannot be undone.`
            : ''
        }
        confirmText={isDeletingReview ? 'Deleting...' : 'Delete Review'}
        variant="danger"
        isLoading={isDeletingReview}
      />
    </div>
  );
};
