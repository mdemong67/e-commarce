import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useShop } from '../../context/ShopContext';
import { Product } from '../../types';
import { getProductDiscountPercentage } from '../../utils/discount';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { getProductSlug, slugify } from '../../utils/slugify';
import { ProductFormPage } from './ProductFormPage';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  ExternalLink,
  X,
  Zap,
  Flame,
  Award,
  Package,
  Loader2,
  Copy,
  RefreshCw,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';

interface ProductManagerProps {
  onNavigateToAdd?: () => void;
}

const PAGE_SIZE = 20;

const escapeCsvCell = (value: unknown): string => {
  const cleaned = String(value ?? '').replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const safe = /^[\s]*[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const ProductManager: React.FC<ProductManagerProps> = ({ onNavigateToAdd }) => {
  const { products, updateProduct, deleteProduct, bulkDeleteProducts, categories, refreshData, showToast, can } = useShop();

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState<'All' | 'active' | 'draft' | 'archived'>('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [togglingBadgeKey, setTogglingBadgeKey] = useState<string | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<Product | null>(null);
  const [isDeletingSingle, setIsDeletingSingle] = useState(false);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  // Add/Edit state (delegates to ProductFormPage)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const productsRef = useRef(products);
  productsRef.current = products;

  const editingProductRef = useRef(editingProduct);
  editingProductRef.current = editingProduct;

  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;

  const canRef = useRef(can);
  canRef.current = can;

  const handleOpenAdd = (updateHistory: boolean | React.MouseEvent = true) => {
    if (!canRef.current('products', 'create')) {
      showToast('You do not have permission to create products.', 'error');
      return;
    }
    const shouldUpdateHistory = typeof updateHistory === 'boolean' ? updateHistory : true;
    setEditingProduct(null);
    setModalOpen(true);
    if (shouldUpdateHistory) {
      try {
        window.history.pushState({ modal: 'create' }, '', '/uniqdrop-admin/products/create');
      } catch {}
    }
  };

  const handleOpenEdit = (p: Product, updateHistory = true) => {
    if (!canRef.current('products', 'edit')) {
      showToast('You do not have permission to edit products.', 'error');
      return;
    }
    const currentProds = productsRef.current || products;
    const freshProd = currentProds.find((prod) => prod.id === p.id) || p;
    setEditingProduct(freshProd);
    setModalOpen(true);
    if (updateHistory) {
      try {
        window.history.pushState({ modal: 'edit', id: freshProd.id }, '', `/uniqdrop-admin/products/edit/${freshProd.id}`);
      } catch {}
    }
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditingProduct(null);
    try {
      const p = window.location.pathname.toLowerCase();
      if (p.includes('/products/create') || p.includes('/products/edit/')) {
        window.history.pushState({}, '', '/uniqdrop-admin/products');
      }
    } catch {}
  };

  const handleSyncDatabase = async () => {
    try {
      setIsSyncing(true);
      if (can('site_settings', 'edit')) {
        const res = await fetch(getApiUrl('/api/admin/sync'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error || `Database sync failed (HTTP ${res.status})`);
        }
        await refreshData();
        showToast('Database synced successfully! Products updated.', 'success');
      } else {
        await refreshData();
        showToast('Product list refreshed from server.', 'success');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to sync database', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDuplicateProduct = async (productId: string) => {
    if (!can('products', 'create')) {
      showToast('You do not have permission to duplicate products.', 'error');
      return;
    }
    try {
      setDuplicatingId(productId);
      const res = await fetch(getApiUrl(`/api/products/${encodeURIComponent(productId)}/duplicate`), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to duplicate product');
      }
      await refreshData();
      showToast('Product duplicated successfully as draft!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast(e.message || 'Error duplicating product', 'error');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleRequestDelete = (product: Product) => {
    if (!can('products', 'delete')) {
      showToast('You do not have permission to delete products.', 'error');
      return;
    }
    setConfirmDeleteProduct(product);
  };

  const handleConfirmSingleDelete = async () => {
    if (!confirmDeleteProduct || isDeletingSingle) return;
    if (!can('products', 'delete')) {
      setConfirmDeleteProduct(null);
      return;
    }
    setIsDeletingSingle(true);
    try {
      const ok = await deleteProduct(confirmDeleteProduct.id);
      if (ok) {
        setSelectedProductIds((prev) => prev.filter((pId) => pId !== confirmDeleteProduct.id));
        setConfirmDeleteProduct(null);
      }
    } finally {
      setIsDeletingSingle(false);
    }
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedProductIds(filtered.map((p) => p.id));
    } else {
      setSelectedProductIds([]);
    }
  };

  const handleSelectProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedProductIds.length === 0 || isBulkDeleting) return;
    if (!can('products', 'delete')) {
      setConfirmBulkDeleteOpen(false);
      return;
    }

    const idsToDelete = [...selectedProductIds];
    setIsBulkDeleting(true);
    try {
      const ok = await bulkDeleteProducts(idsToDelete);
      if (ok) {
        setSelectedProductIds([]);
        setConfirmBulkDeleteOpen(false);
      }
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const toggleBadge = async (p: Product, field: 'isFlashSale' | 'isTrending' | 'isBestSeller') => {
    if (!can('products', 'edit')) return;
    const key = `${p.id}:${field}`;
    if (togglingBadgeKey === key) return;
    setTogglingBadgeKey(key);

    const nextVal = !p[field];
    const updates: Partial<Product> = { [field]: nextVal };
    try {
      const success = await updateProduct(p.id, updates);
      if (success) {
        showToast(`Updated badge for ${p.name.slice(0, 20)}`, 'info');
      }
    } finally {
      setTogglingBadgeKey(null);
    }
  };

  const handleStatusChange = async (p: Product, newStatus: 'active' | 'draft' | 'archived') => {
    if (!can('products', 'edit') || updatingStatusId === p.id) return;
    setUpdatingStatusId(p.id);
    try {
      const success = await updateProduct(p.id, { productStatus: newStatus });
      if (success) {
        const statusLabel = newStatus === 'active' ? 'Active' : newStatus === 'draft' ? 'Draft' : 'Archived';
        showToast(`Status updated to ${statusLabel} for ${p.name.slice(0, 20)}`, 'success');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to update status', 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Synchronize modal state with URL paths (/uniqdrop-admin/products/create, /uniqdrop-admin/products/edit/:id)
  const handleUrlRoute = useCallback(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      if (path.includes('/products/create') || path.includes('/products/new')) {
        if (!canRef.current('products', 'create')) {
          setModalOpen(false);
          setEditingProduct(null);
          try {
            window.history.replaceState({}, '', '/uniqdrop-admin/products');
          } catch {}
          return;
        }
        if (!modalOpenRef.current || editingProductRef.current) {
          handleOpenAdd(false);
        }
      } else if (path.includes('/products/edit/')) {
        if (!canRef.current('products', 'edit')) {
          setModalOpen(false);
          setEditingProduct(null);
          try {
            window.history.replaceState({}, '', '/uniqdrop-admin/products');
          } catch {}
          return;
        }
        const parts = path.split('/products/edit/');
        const editId = parts[1]?.replace(/\/+$/, '');
        if (editId) {
          const prod = (productsRef.current || []).find((p) => p.id.toLowerCase() === editId);
          if (prod && (!modalOpenRef.current || editingProductRef.current?.id !== prod.id)) {
            handleOpenEdit(prod, false);
          }
        }
      } else if (!path.includes('/create') && !path.includes('/edit/')) {
        setModalOpen(false);
        setEditingProduct(null);
      }
    } catch {}
  }, []);

  useEffect(() => {
    handleUrlRoute();
    window.addEventListener('popstate', handleUrlRoute);
    return () => window.removeEventListener('popstate', handleUrlRoute);
  }, [handleUrlRoute]);

  // If products were still loading when user landed on an edit URL, sync once products arrive
  useEffect(() => {
    const path = window.location.pathname.toLowerCase();
    if (path.includes('/products/edit/') && !editingProductRef.current && products.length > 0) {
      handleUrlRoute();
    }
  }, [products, handleUrlRoute]);

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.name === selectedCat),
    [categories, selectedCat]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const targetNameLower = selectedCat.trim().toLowerCase();
    const targetSlugLower = selectedCategoryObj?.slug
      ? selectedCategoryObj.slug.trim().toLowerCase()
      : slugify(selectedCat);

    return products
      .filter((p) => !p.isDeleted)
      .filter((p) => {
        const matchesSearch =
          !q ||
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.sku || '').toLowerCase().includes(q) ||
          String(p.brand || '').toLowerCase().includes(q);

        const prodCatLower = String(p.category || '').trim().toLowerCase();
        const prodCatSlug = slugify(prodCatLower);
        const matchesCat =
          selectedCat === 'All' ||
          prodCatLower === targetNameLower ||
          (targetSlugLower !== '' && (prodCatLower === targetSlugLower || prodCatSlug === targetSlugLower));

        const pStatus = p.productStatus || 'active';
        const matchesStatus = selectedStatus === 'All' || pStatus === selectedStatus;
        return matchesSearch && matchesCat && matchesStatus;
      });
  }, [products, search, selectedCat, selectedCategoryObj, selectedStatus]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCat, selectedStatus]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const handleExportCsv = () => {
    if (!can('products', 'export')) {
      showToast('You do not have permission to export products.', 'error');
      return;
    }
    if (filtered.length === 0) {
      showToast('No products to export.', 'info');
      return;
    }
    const headers = [
      'ID',
      'Name',
      'SKU',
      'Category',
      'Brand',
      'Regular Price',
      'Sale Price',
      'Stock',
      'Status',
      'Display Order',
    ];
    const rows = filtered.map((p) =>
      [
        escapeCsvCell(p.id),
        escapeCsvCell(p.name),
        escapeCsvCell(p.sku),
        escapeCsvCell(p.category),
        escapeCsvCell(p.brand || ''),
        escapeCsvCell(p.regularPrice),
        escapeCsvCell(p.salePrice),
        escapeCsvCell(p.stockQuantity),
        escapeCsvCell(p.productStatus || 'active'),
        escapeCsvCell(p.displayOrder ?? 0),
      ].join(',')
    );
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uniqdrop-products-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} product${filtered.length === 1 ? '' : 's'} to CSV.`, 'success');
  };

  if (modalOpen || editingProduct) {
    return (
      <ProductFormPage
        key={editingProduct?.id || 'new-product'}
        initialProduct={editingProduct}
        onBack={handleCloseModal}
        onSuccess={() => {
          handleCloseModal();
          refreshData();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <Package className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                All Products
              </h1>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 self-start sm:self-auto shrink-0">
          {can('products', 'export') && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-2 px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Export filtered products to CSV"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span className="inline-flex items-center leading-none">Export CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSyncDatabase}
            disabled={isSyncing}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            title="Database থেকে লেটেস্ট প্রোডাক্ট রিয়েল-টাইম সিঙ্ক করুন"
          >
            <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
            </span>
            <span className="inline-flex items-center leading-none">{isSyncing ? 'Syncing...' : 'Sync DB'}</span>
          </button>

          {can('products', 'create') && (
            <button
              type="button"
              onClick={() => {
                if (onNavigateToAdd) {
                  onNavigateToAdd();
                } else {
                  handleOpenAdd();
                }
              }}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        {/* Row 1 on mobile: Search Box */}
        <div className="relative w-full sm:max-w-sm sm:flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name or SKU..."
            className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-9 pr-8 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Row 2 on mobile: Dropdown Buttons */}
        <div className="flex items-center gap-2 sm:gap-2.5 text-xs w-full sm:w-auto">
          {/* Category Dropdown */}
          <div className="relative flex-1 sm:flex-initial min-w-[130px]">
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="w-full appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3 sm:pl-3.5 pr-7 sm:pr-8 py-2 sm:py-2.5 text-xs sm:text-[13px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all truncate"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Status Dropdown */}
          <div className="relative flex-1 sm:flex-initial min-w-[120px]">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as any)}
              className="w-full appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3 sm:pl-3.5 pr-7 sm:pr-8 py-2 sm:py-2.5 text-xs sm:text-[13px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all truncate"
            >
              <option value="All">All Status</option>
              <option value="active">🟢 Active</option>
              <option value="draft">🟡 Draft</option>
              <option value="archived">⚪ Archived</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedProductIds.length > 0 && (
        <div className="bg-blue-50 border border-blue-200/80 rounded-xl p-3 px-3.5 sm:px-4 flex items-center justify-between gap-3 shadow-none">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-semibold text-blue-900">
              {selectedProductIds.length} {selectedProductIds.length === 1 ? 'product' : 'products'} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedProductIds([])}
              className="text-[11px] sm:text-xs font-medium text-blue-700 hover:text-blue-900 underline cursor-pointer"
            >
              Deselect All
            </button>
          </div>
          {can('products', 'delete') && (
            <button
              type="button"
              onClick={() => setConfirmBulkDeleteOpen(true)}
              disabled={isBulkDeleting}
              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium rounded-xl border border-rose-200 shadow-none flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs sm:text-[13px]"
              title="Delete Selected Products"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>{isBulkDeleting ? 'Deleting...' : 'Delete Selected'}</span>
            </button>
          )}
        </div>
      )}

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-none">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs min-w-[950px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase whitespace-nowrap">
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 w-10 text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedProductIds.length === filtered.length}
                    onChange={handleSelectAll}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    aria-label="Select all products"
                  />
                </th>
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">Category</th>
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">Price (৳)</th>
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">Stock</th>
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">Badges & Toggles</th>
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="py-3.5 sm:py-4 px-3 sm:px-4 text-right text-[11px] sm:text-[12px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
              {paginatedProducts.map((product) => {
                const isSelected = selectedProductIds.includes(product.id);
                const thumbUrl = Array.isArray(product.images) ? product.images[0] : '';
                const showImage = Boolean(thumbUrl) && !imageErrors[product.id];
                return (
                  <tr
                    key={product.id}
                    className={`hover:bg-slate-50/80 transition-colors whitespace-nowrap ${
                      isSelected ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <td className="py-3 sm:py-4 px-3 sm:px-4 w-10">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleSelectProduct(product.id)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        aria-label={`Select product ${product.name}`}
                      />
                    </td>
                    <td className="py-3 sm:py-4 px-3 sm:px-4">
                    <div className="flex items-center gap-3">
                      {showImage ? (
                        <img
                          src={thumbUrl}
                          alt={product.name}
                          loading="lazy"
                          onError={() =>
                            setImageErrors((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className="w-10 h-10 rounded-lg object-cover border border-slate-100 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-400 shrink-0">
                          <Package className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p
                          className="text-xs sm:text-sm font-semibold text-slate-900 max-w-[280px] sm:max-w-xs truncate block"
                          title={product.name}
                        >
                          {product.name}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-[11px] text-slate-400 font-medium truncate" title={product.sku}>
                            {product.sku || '—'}
                          </p>
                          <span
                            className="text-[9px] sm:text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200/70 px-1 py-0.2 rounded"
                            title={`Display Order: ${product.displayOrder ?? 0}`}
                          >
                            #{product.displayOrder ?? 0}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 sm:py-4 px-3 sm:px-4 text-xs sm:text-sm font-medium text-slate-600 whitespace-nowrap">{product.category}</td>

                  <td className="py-3 sm:py-4 px-3 sm:px-4 whitespace-nowrap">
                    <div className="font-bold text-slate-900 text-xs sm:text-sm">৳{product.salePrice.toLocaleString()}</div>
                    {product.regularPrice > product.salePrice && (
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className="text-[10px] sm:text-[11px] text-slate-400 line-through font-medium">
                          ৳{product.regularPrice.toLocaleString()}
                        </span>
                        <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 border border-rose-200/60 px-1 py-0.2 rounded">
                          -{getProductDiscountPercentage(product)}%
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="py-3 sm:py-4 px-3 sm:px-4 whitespace-nowrap">
                    <span
                      className={`font-semibold px-2 py-0.5 rounded text-[10px] sm:text-[11px] inline-block ${
                        product.stockQuantity <= product.lowStockThreshold
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {product.stockQuantity} units
                    </span>
                  </td>

                  <td className="py-3 sm:py-4 px-3 sm:px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={!can('products', 'edit') || togglingBadgeKey === `${product.id}:isFlashSale`}
                        onClick={() => toggleBadge(product, 'isFlashSale')}
                        className={`p-1.5 rounded-lg border text-[10px] sm:text-[11px] font-medium flex items-center gap-0.5 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                          product.isFlashSale
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-50 text-slate-400 border-slate-200'
                        }`}
                        title="Toggle Flash Sale"
                      >
                        <Zap className="w-3 h-3 fill-current" /> Flash
                      </button>

                      <button
                        type="button"
                        disabled={!can('products', 'edit') || togglingBadgeKey === `${product.id}:isTrending`}
                        onClick={() => toggleBadge(product, 'isTrending')}
                        className={`p-1.5 rounded-lg border text-[10px] sm:text-[11px] font-medium flex items-center gap-0.5 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                          product.isTrending
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-slate-50 text-slate-400 border-slate-200'
                        }`}
                        title="Toggle Trending"
                      >
                        <Flame className="w-3 h-3 fill-current" /> Trend
                      </button>

                      <button
                        type="button"
                        disabled={!can('products', 'edit') || togglingBadgeKey === `${product.id}:isBestSeller`}
                        onClick={() => toggleBadge(product, 'isBestSeller')}
                        className={`p-1.5 rounded-lg border text-[10px] sm:text-[11px] font-medium flex items-center gap-0.5 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                          product.isBestSeller
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-400 border-slate-200'
                        }`}
                        title="Toggle Best Seller"
                      >
                        <Award className="w-3 h-3" /> Best
                      </button>
                    </div>
                  </td>

                  <td className="py-3 sm:py-4 px-3 sm:px-4 whitespace-nowrap">
                    <div className="relative inline-flex items-center">
                      <select
                        value={product.productStatus || 'active'}
                        disabled={!can('products', 'edit') || updatingStatusId === product.id}
                        onChange={(e) => handleStatusChange(product, e.target.value as 'active' | 'draft' | 'archived')}
                        className={`text-[11px] sm:text-xs font-semibold pl-5 pr-5 py-1 rounded-full border cursor-pointer focus:outline-none transition-all appearance-none disabled:opacity-60 disabled:cursor-wait ${
                          (product.productStatus || 'active') === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:border-emerald-300'
                            : (product.productStatus || 'active') === 'draft'
                            ? 'bg-amber-50 text-amber-700 border-amber-200 hover:border-amber-300'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                        title="Change Product Status"
                      >
                        <option value="active">Active</option>
                        <option value="draft">Draft</option>
                        <option value="archived">Archived</option>
                      </select>
                      {updatingStatusId === product.id ? (
                        <Loader2 className="w-2.5 h-2.5 absolute left-1.5 animate-spin text-slate-500 pointer-events-none" />
                      ) : (
                        <span
                          className={`absolute left-2 w-1.5 h-1.5 rounded-full pointer-events-none ${
                            (product.productStatus || 'active') === 'active'
                              ? 'bg-emerald-500'
                              : (product.productStatus || 'active') === 'draft'
                              ? 'bg-amber-500'
                              : 'bg-slate-400'
                          }`}
                        />
                      )}
                      <ChevronDown className="w-2.5 h-2.5 absolute right-1.5 pointer-events-none opacity-50" />
                    </div>
                  </td>

                  <td className="py-3 sm:py-4 px-3 sm:px-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1 shrink-0">
                      {/* View on Site (ওয়েবসাইটে দেখুন) */}
                      <a
                        href={`/product/${getProductSlug(product)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-blue-600 hover:bg-blue-100/80 bg-blue-50/80 rounded-lg cursor-pointer transition-colors inline-flex items-center justify-center border border-blue-100/80"
                        title="View on site (ওয়েবসাইটে দেখুন)"
                        aria-label={`View ${product.name} on site`}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>

                      {can('products', 'create') && (
                        <button
                          type="button"
                          onClick={() => handleDuplicateProduct(product.id)}
                          disabled={duplicatingId === product.id}
                          className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg cursor-pointer transition-colors"
                          title="Duplicate Product (কপি করুন)"
                        >
                          {duplicatingId === product.id ? (
                            <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      {can('products', 'edit') && (
                        <button
                          onClick={() => handleOpenEdit(product)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {can('products', 'delete') && (
                        <button
                          type="button"
                          onClick={() => handleRequestDelete(product)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 sm:py-14 px-4 text-center text-slate-500">
                  <Package className="w-10 h-10 mx-auto text-slate-300 mb-3" />
                  <p className="font-semibold text-slate-800 text-xs sm:text-sm">No products found</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {search || selectedCat !== 'All' || selectedStatus !== 'All'
                      ? 'Try adjusting your search query or filters'
                      : 'Get started by adding your first product.'}
                  </p>
                </td>
              </tr>
            )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {filtered.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-medium">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length} products
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="px-2.5 py-1 font-semibold text-slate-700">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Single Delete Confirmation */}
      <AdminConfirmDialog
        isOpen={Boolean(confirmDeleteProduct)}
        onClose={() => {
          if (!isDeletingSingle) setConfirmDeleteProduct(null);
        }}
        onConfirm={handleConfirmSingleDelete}
        title="Delete Product"
        message={
          confirmDeleteProduct
            ? `Are you sure you want to delete "${confirmDeleteProduct.name}"? This product will be removed from the storefront and catalog.`
            : ''
        }
        confirmText={isDeletingSingle ? 'Deleting...' : 'Delete Product'}
        variant="danger"
        isLoading={isDeletingSingle}
      />

      {/* Bulk Delete Confirmation */}
      <AdminConfirmDialog
        isOpen={confirmBulkDeleteOpen}
        onClose={() => {
          if (!isBulkDeleting) setConfirmBulkDeleteOpen(false);
        }}
        onConfirm={handleConfirmBulkDelete}
        title="Delete Selected Products"
        message={`Are you sure you want to delete ${selectedProductIds.length} selected product${
          selectedProductIds.length > 1 ? 's' : ''
        }? They will be removed from the storefront and catalog.`}
        confirmText={isBulkDeleting ? 'Deleting...' : `Delete ${selectedProductIds.length} Products`}
        variant="danger"
        isLoading={isBulkDeleting}
      />
    </div>
  );
};
