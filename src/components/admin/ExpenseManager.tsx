import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { Expense } from '../../types';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  COMMON_EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  EXPENSE_MIN_AMOUNT,
  EXPENSE_MAX_AMOUNT,
  EXPENSE_MAX_CATEGORY_LENGTH,
  EXPENSE_MAX_NOTE_LENGTH,
  validateExpenseAmount,
  normalizeExpenseDate,
  sanitizeExpenseCsvCell,
  compareExpensesByDateDesc,
} from '../../utils/expenseValidation';
import {
  Receipt,
  Plus,
  Search,
  Calendar,
  TrendingDown,
  Trash2,
  Edit2,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  PieChart,
} from 'lucide-react';

const EXPENSES_PAGE_SIZE = 25;

const getLocalDateStr = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getCurrentMonthStr = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const formatExpenseDisplayDate = (rawDate?: string): string => {
  if (!rawDate) return '—';
  const normalized = normalizeExpenseDate(rawDate);
  if (!normalized) return rawDate;
  const [y, m, d] = normalized.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return normalized;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

interface ExpenseManagerProps {
  initialOpenAdd?: boolean;
  onCloseAddRoute?: () => void;
}

export const ExpenseManager: React.FC<ExpenseManagerProps> = ({
  initialOpenAdd = false,
  onCloseAddRoute,
}) => {
  const { expenses, addExpense, updateExpense, deleteExpense, showToast, can } = useShop();

  // RBAC permissions (EXP-05)
  const canCreate = can('orders', 'create');
  const canEdit = can('orders', 'edit');
  const canDelete = can('orders', 'delete');
  const canExport = can('orders', 'export');
  const showActionsColumn = canEdit || canDelete;

  // Current Month State (Format: YYYY-MM, or '' for All Months)
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthStr());
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(initialOpenAdd && canCreate);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form Fields
  const [formDate, setFormDate] = useState<string>(() => getLocalDateStr());
  const [formCategory, setFormCategory] = useState<string>('');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formNote, setFormNote] = useState<string>('');
  const [formPaymentMethod, setFormPaymentMethod] = useState<string>('Cash');

  // Delete Confirmation Modal
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Refs for full-button native date/month picker trigger
  const monthInputRef = useRef<HTMLInputElement | null>(null);
  const formDateInputRef = useRef<HTMLInputElement | null>(null);

  const openNativePicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
        return;
      }
    } catch {
      // Fallback for browsers where showPicker throws or is unsupported
    }
    input.focus();
    input.click();
  };

  const closeModal = useCallback(() => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setEditingExpense(null);
    onCloseAddRoute?.();
  }, [isSubmitting, onCloseAddRoute]);

  // Open modal for Create
  const handleOpenAddModal = useCallback(() => {
    if (!canCreate) {
      showToast('You do not have permission to add expenses.', 'error');
      return;
    }
    setEditingExpense(null);
    setFormDate(getLocalDateStr());
    setFormCategory('');
    setFormAmount('');
    setFormNote('');
    setFormPaymentMethod('Cash');
    setIsModalOpen(true);
  }, [canCreate, showToast]);

  // Sync route-driven initialOpenAdd prop (EXP-13)
  useEffect(() => {
    if (initialOpenAdd && canCreate) {
      handleOpenAddModal();
    } else if (initialOpenAdd && !canCreate) {
      onCloseAddRoute?.();
    }
  }, [initialOpenAdd, canCreate, handleOpenAddModal, onCloseAddRoute]);

  // Escape key closes Add/Edit modal safely (EXP-16)
  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, isSubmitting, closeModal]);

  // Reset pagination whenever filters/sorting change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedMonth, categoryFilter, searchQuery, sortOrder]);

  // Format month name e.g. "December 2026"
  const formattedMonthLabel = useMemo(() => {
    if (!selectedMonth) return 'All Months';
    const [y, m] = selectedMonth.split('-');
    const date = new Date(Number(y), Number(m) - 1, 1);
    if (Number.isNaN(date.getTime())) return 'All Months';
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [selectedMonth]);

  // Handle Prev / Next Month (recovers cleanly from "All Months" mode - EXP-12)
  const handlePrevMonth = () => {
    const base = selectedMonth || getCurrentMonthStr();
    const [y, m] = base.split('-').map(Number);
    const date = new Date(y, m - 2, 1);
    const nextY = date.getFullYear();
    const nextM = String(date.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${nextY}-${nextM}`);
  };

  const handleNextMonth = () => {
    const base = selectedMonth || getCurrentMonthStr();
    const [y, m] = base.split('-').map(Number);
    const date = new Date(y, m, 1);
    const nextY = date.getFullYear();
    const nextM = String(date.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${nextY}-${nextM}`);
  };

  // Active (non-deleted) expenses
  const activeExpenses = useMemo(() => {
    return (expenses || []).filter((exp) => exp && !exp.isDeleted);
  }, [expenses]);

  // Dynamic category options (includes custom categories recorded by admins)
  const availableCategories = useMemo(() => {
    const seen = new Set<string>(COMMON_EXPENSE_CATEGORIES.map((c) => c.toLowerCase()));
    const list = [...COMMON_EXPENSE_CATEGORIES];
    for (const exp of activeExpenses) {
      const cat = (exp.category || '').trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        list.push(cat);
      }
    }
    return list;
  }, [activeExpenses]);

  // Filtered expenses for the selected month
  const monthExpenses = useMemo(() => {
    if (!selectedMonth) return activeExpenses;
    return activeExpenses.filter((exp) => exp.date && exp.date.startsWith(selectedMonth));
  }, [activeExpenses, selectedMonth]);

  // Statistics for the selected month
  const totalMonthExpense = useMemo(() => {
    const total = monthExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    return Math.round(total * 100) / 100;
  }, [monthExpenses]);

  // Case-insensitive category aggregation (EXP-12)
  const categoryStats = useMemo(() => {
    const map = new Map<string, { label: string; total: number }>();
    for (const e of monthExpenses) {
      const rawCat = (e.category || 'Other').trim() || 'Other';
      const key = rawCat.toLowerCase();
      const existing = map.get(key);
      const nextTotal = Math.round(((existing?.total || 0) + (Number(e.amount) || 0)) * 100) / 100;
      map.set(key, {
        label: existing?.label || rawCat,
        total: nextTotal,
      });
    }
    const sorted = Array.from(map.values()).sort((a, b) => b.total - a.total);
    return {
      topCategory: sorted[0] ? sorted[0].label : 'None',
      topCategoryAmount: sorted[0] ? sorted[0].total : 0,
    };
  }, [monthExpenses]);

  // Apply filters (search, category, deterministic sort)
  const filteredExpenses = useMemo(() => {
    let result = [...monthExpenses];

    if (categoryFilter !== 'All') {
      const target = categoryFilter.toLowerCase();
      result = result.filter((e) => (e.category || '').trim().toLowerCase() === target);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (e) =>
          (e.category || '').toLowerCase().includes(q) ||
          (e.note || '').toLowerCase().includes(q) ||
          (e.paymentMethod || '').toLowerCase().includes(q) ||
          (e.recordedBy || '').toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => {
      if (sortOrder === 'newest') {
        return compareExpensesByDateDesc(a, b);
      }
      if (sortOrder === 'oldest') {
        return compareExpensesByDateDesc(b, a);
      }
      if (sortOrder === 'highest') {
        const diff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
        return diff !== 0 ? diff : compareExpensesByDateDesc(a, b);
      }
      if (sortOrder === 'lowest') {
        const diff = (Number(a.amount) || 0) - (Number(b.amount) || 0);
        return diff !== 0 ? diff : compareExpensesByDateDesc(a, b);
      }
      return 0;
    });

    return result;
  }, [monthExpenses, categoryFilter, searchQuery, sortOrder]);

  // Pagination calculations (EXP-15)
  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / EXPENSES_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedExpenses = useMemo(() => {
    const start = (safePage - 1) * EXPENSES_PAGE_SIZE;
    return filteredExpenses.slice(start, start + EXPENSES_PAGE_SIZE);
  }, [filteredExpenses, safePage]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  // Open modal for Edit
  const handleOpenEditModal = (exp: Expense) => {
    if (!canEdit) {
      showToast('You do not have permission to edit expenses.', 'error');
      return;
    }
    setEditingExpense(exp);
    setFormDate(normalizeExpenseDate(exp.date) || getLocalDateStr());
    setFormCategory(exp.category || '');
    setFormAmount(exp.amount !== undefined && exp.amount !== null ? String(exp.amount) : '');
    setFormNote(exp.note || '');
    setFormPaymentMethod(exp.paymentMethod || 'Cash');
    setIsModalOpen(true);
  };

  // Save Expense Handler
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingExpense && !canEdit) {
      showToast('You do not have permission to edit expenses.', 'error');
      return;
    }
    if (!editingExpense && !canCreate) {
      showToast('You do not have permission to add expenses.', 'error');
      return;
    }

    const amountCheck = validateExpenseAmount(formAmount);
    if (!amountCheck.valid || amountCheck.amount === undefined) {
      showToast(amountCheck.error || 'Please enter a valid expense amount greater than 0', 'error');
      return;
    }

    const cleanCategory = formCategory.trim();
    if (!cleanCategory) {
      showToast('Please specify an expense category', 'error');
      return;
    }
    if (cleanCategory.length > EXPENSE_MAX_CATEGORY_LENGTH) {
      showToast(`Expense category must be ${EXPENSE_MAX_CATEGORY_LENGTH} characters or fewer`, 'error');
      return;
    }

    const normalizedDate = normalizeExpenseDate(formDate);
    if (!normalizedDate) {
      showToast('Please select a valid date (YYYY-MM-DD)', 'error');
      return;
    }

    const cleanNote = formNote.trim();
    if (cleanNote.length > EXPENSE_MAX_NOTE_LENGTH) {
      showToast(`Expense note must be ${EXPENSE_MAX_NOTE_LENGTH} characters or fewer`, 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingExpense) {
        // Send explicit empty string when clearing an existing note so JSON.stringify preserves the key (EXP-09)
        const success = await updateExpense(editingExpense.id, {
          date: normalizedDate,
          category: cleanCategory,
          amount: amountCheck.amount,
          note: cleanNote,
          paymentMethod: formPaymentMethod,
        });
        if (success) {
          setIsModalOpen(false);
          setEditingExpense(null);
          onCloseAddRoute?.();
        }
      } else {
        const created = await addExpense({
          date: normalizedDate,
          category: cleanCategory,
          amount: amountCheck.amount,
          note: cleanNote || undefined,
          paymentMethod: formPaymentMethod,
        });
        if (created) {
          setIsModalOpen(false);
          onCloseAddRoute?.();
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Handler
  const handleConfirmDelete = async () => {
    if (!deletingExpense || isDeleting || !canDelete) return;
    setIsDeleting(true);
    try {
      const ok = await deleteExpense(deletingExpense.id);
      if (ok) {
        setDeletingExpense(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  // Export to CSV with CWE-1236 Formula Injection protection & RBAC guard (EXP-05, EXP-06)
  const handleExportCSV = () => {
    if (!canExport) {
      showToast('You do not have permission to export expenses.', 'error');
      return;
    }
    if (filteredExpenses.length === 0) {
      showToast('No expense data to export', 'warning');
      return;
    }
    const headers = ['Date', 'Category', 'Amount (BDT)', 'Payment Method', 'Note', 'Recorded By'];
    const rows = filteredExpenses.map((exp) => [
      sanitizeExpenseCsvCell(exp.date || ''),
      sanitizeExpenseCsvCell(exp.category || ''),
      sanitizeExpenseCsvCell(Number(exp.amount) || 0),
      sanitizeExpenseCsvCell(exp.paymentMethod || 'Cash'),
      sanitizeExpenseCsvCell(exp.note || ''),
      sanitizeExpenseCsvCell(exp.recordedBy || 'Admin'),
    ]);

    const csvContent = [
      headers.map((h) => sanitizeExpenseCsvCell(h)).join(','),
      ...rows.map((r) => r.join(',')),
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', blobUrl);
    link.setAttribute('download', `Expenses_${selectedMonth || 'all'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
    showToast('Expense report exported successfully', 'success');
  };

  // Helper for category badge styling
  const getCategoryBadgeClass = (cat: string) => {
    const c = cat.toLowerCase();
    if (c.includes('fb') || c.includes('market') || c.includes('ad')) {
      return 'bg-blue-50 text-blue-700 border-blue-200';
    }
    if (c.includes('salary') || c.includes('staff')) {
      return 'bg-purple-50 text-purple-700 border-purple-200';
    }
    if (c.includes('courier') || c.includes('delivery')) {
      return 'bg-amber-50 text-amber-700 border-amber-200';
    }
    if (c.includes('pack')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (c.includes('rent')) {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    if (c.includes('util') || c.includes('electric') || c.includes('bill')) {
      return 'bg-orange-50 text-orange-700 border-orange-200';
    }
    if (c.includes('soft') || c.includes('tool') || c.includes('sub')) {
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    }
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  // Include existing custom payment method in select options if an expense uses one outside defaults
  const paymentMethodOptions = useMemo(() => {
    if (
      formPaymentMethod &&
      !EXPENSE_PAYMENT_METHODS.some((pm) => pm.toLowerCase() === formPaymentMethod.toLowerCase())
    ) {
      return [...EXPENSE_PAYMENT_METHODS, formPaymentMethod];
    }
    return [...EXPENSE_PAYMENT_METHODS];
  }, [formPaymentMethod]);

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-2xs border border-blue-100 shrink-0">
            <Receipt className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <span className="font-bold">Expense Tracking</span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
          {/* Month Navigator */}
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              title="Previous Month"
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              onClick={() => openNativePicker(monthInputRef.current)}
              className="relative flex items-center px-2 sm:px-2.5 py-1 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <span className="text-xs sm:text-sm font-semibold text-slate-800 flex items-center gap-1.5 select-none pointer-events-none whitespace-nowrap">
                <span>{formattedMonthLabel}</span>
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </span>
              <input
                ref={monthInputRef}
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                onClick={(e) => {
                  e.stopPropagation();
                  openNativePicker(e.currentTarget);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 appearance-none [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
                aria-label="Select month"
              />
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              title="Next Month"
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* All Months / This Month Quick Toggle */}
          <button
            type="button"
            onClick={() => setSelectedMonth((prev) => (prev ? '' : getCurrentMonthStr()))}
            className={`px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              !selectedMonth
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200 hover:border-slate-300'
            }`}
          >
            {selectedMonth ? 'All Months' : 'This Month'}
          </button>

          {/* Add Expense Button (RBAC-gated: orders:create) */}
          {canCreate && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Add Expense</span>
            </button>
          )}
        </div>
      </div>

      {/* Overview Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Expenses for Selected Period */}
        <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-medium text-slate-500">
              Total Expenses for {formattedMonthLabel}
            </span>
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <TrendingDown className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl sm:text-4xl font-bold text-red-600">
              ৳ {totalMonthExpense.toLocaleString()}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Calculated across {monthExpenses.length} expense record{monthExpenses.length === 1 ? '' : 's'}{' '}
              {selectedMonth ? 'this month' : 'overall'}
            </p>
          </div>
        </div>

        {/* Top Expense Category Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-medium text-slate-500">Top Expense Category</span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <PieChart className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold text-slate-800 truncate">
              {categoryStats.topCategory}
            </div>
            <div className="text-sm font-bold text-slate-600 mt-0.5">
              ৳ {categoryStats.topCategoryAmount.toLocaleString()}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {totalMonthExpense > 0
                ? `${Math.round((categoryStats.topCategoryAmount / totalMonthExpense) * 100)}% of ${selectedMonth ? 'monthly' : 'overall'} total`
                : 'No expenses'}
            </p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px] md:max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search note, category, payment method..."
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

        {/* Category, Sort & Export */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Category Dropdown */}
          <div className="relative shrink-0">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3.5 pr-8 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
            >
              <option value="All">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Sort Dropdown */}
          <div className="relative shrink-0">
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest' | 'highest' | 'lowest')}
              aria-label="Sort expenses"
              className="appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3.5 pr-8 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest">Highest Amount</option>
              <option value="lowest">Lowest Amount</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Export Button (RBAC-gated: orders:export) */}
          {canExport && (
            <button
              type="button"
              onClick={handleExportCSV}
              title="Export CSV"
              className="inline-flex items-center justify-center gap-1.5 min-w-[90px] sm:min-w-[110px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl transition-all cursor-pointer active:scale-[0.98]"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Expenses Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[12px] font-bold text-slate-600 uppercase tracking-wider">
                <th className="py-3.5 px-4 sm:px-6">Date</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Amount</th>
                <th className="py-3.5 px-4">Note</th>
                {showActionsColumn && <th className="py-3.5 px-4 sm:px-6 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {paginatedExpenses.length === 0 ? (
                <tr>
                  <td colSpan={showActionsColumn ? 5 : 4} className="py-16 text-center text-slate-400">
                    <div className="max-w-xs mx-auto flex flex-col items-center">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                        <Receipt className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-medium text-slate-600">
                        {searchQuery.trim() || categoryFilter !== 'All'
                          ? 'No matching expenses found for your filters.'
                          : selectedMonth
                            ? 'No expenses recorded for this month.'
                            : 'No expenses recorded yet.'}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Keep track of overhead, marketing ads, courier charges, and other business costs.
                      </p>
                      {canCreate && !searchQuery.trim() && categoryFilter === 'All' && (
                        <button
                          type="button"
                          onClick={handleOpenAddModal}
                          className="mt-4 inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer"
                        >
                          + Add First Expense
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/60 transition-colors">
                    {/* Date */}
                    <td className="py-3.5 px-4 sm:px-6 whitespace-nowrap">
                      <div className="font-medium text-slate-800">
                        {formatExpenseDisplayDate(exp.date)}
                      </div>
                      {exp.paymentMethod && (
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          via {exp.paymentMethod}
                        </span>
                      )}
                    </td>

                    {/* Category */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getCategoryBadgeClass(
                          exp.category || 'Other'
                        )}`}
                      >
                        {exp.category}
                      </span>
                    </td>

                    {/* Amount */}
                    <td className="py-3.5 px-4 whitespace-nowrap font-bold text-slate-900">
                      ৳ {(Number(exp.amount) || 0).toLocaleString()}
                    </td>

                    {/* Note */}
                    <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                      {exp.note ? (
                        <span title={exp.note}>{exp.note}</span>
                      ) : (
                        <span className="text-slate-300 italic">—</span>
                      )}
                    </td>

                    {/* Actions (RBAC-gated) */}
                    {showActionsColumn && (
                      <td className="py-3.5 px-4 sm:px-6 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(exp)}
                              title="Edit Expense"
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeletingExpense(exp)}
                              title="Delete Expense"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {filteredExpenses.length > EXPENSES_PAGE_SIZE && (
          <div className="px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-600">
            <span>
              Showing{' '}
              <strong className="font-semibold text-slate-800">
                {(safePage - 1) * EXPENSES_PAGE_SIZE + 1}
              </strong>
              –
              <strong className="font-semibold text-slate-800">
                {Math.min(safePage * EXPENSES_PAGE_SIZE, filteredExpenses.length)}
              </strong>{' '}
              of <strong className="font-semibold text-slate-800">{filteredExpenses.length}</strong>{' '}
              records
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

      {/* Add / Edit Expense Modal */}
      {isModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) closeModal();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl shadow-2xl shadow-slate-900/20 border border-slate-200/80 w-full max-w-md overflow-hidden animate-modal-in">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 pb-3 flex items-center justify-between border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                {editingExpense ? 'Edit Expense' : 'Add Expense'}
              </h2>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={closeModal}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveExpense} className="p-4 sm:p-5 space-y-4">
              {/* Date */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Date
                </label>
                <input
                  ref={formDateInputRef}
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  onClick={(e) => openNativePicker(e.currentTarget)}
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Category
                </label>
                <input
                  type="text"
                  list="expense-category-suggestions"
                  required
                  maxLength={EXPENSE_MAX_CATEGORY_LENGTH}
                  placeholder="e.g. FB Marketing, Salary, Courier"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
                <datalist id="expense-category-suggestions">
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              {/* Amount */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Amount (৳)
                </label>
                <input
                  type="number"
                  min={EXPENSE_MIN_AMOUNT}
                  max={EXPENSE_MAX_AMOUNT}
                  step="0.01"
                  required
                  placeholder="e.g. 1500"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Payment Method
                </label>
                <div className="relative">
                  <select
                    value={formPaymentMethod}
                    onChange={(e) => setFormPaymentMethod(e.target.value)}
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 appearance-none focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer pr-10"
                  >
                    {paymentMethodOptions.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Note (Optional) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">
                    Note (Optional)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {formNote.length}/{EXPENSE_MAX_NOTE_LENGTH}
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={EXPENSE_MAX_NOTE_LENGTH}
                  placeholder="Enter details, voucher number, or purpose..."
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all resize-none"
                />
              </div>

              {/* Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={closeModal}
                  className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : editingExpense
                      ? 'Update Expense'
                      : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shared Delete Confirmation Dialog (EXP-16) */}
      <AdminConfirmDialog
        isOpen={Boolean(deletingExpense)}
        onClose={() => {
          if (!isDeleting) setDeletingExpense(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Expense Record?"
        message={
          deletingExpense
            ? `Permanently remove "${deletingExpense.category}" (৳${(Number(deletingExpense.amount) || 0).toLocaleString()}) from your accounting ledger? This cannot be undone.`
            : 'This will permanently remove the expense record from your accounting ledger.'
        }
        confirmText={isDeleting ? 'Deleting...' : 'Delete'}
        cancelText="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
