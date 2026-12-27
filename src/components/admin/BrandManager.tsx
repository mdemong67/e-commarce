import React, { useState, useMemo, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import {
  Award,
  Plus,
  Search,
  Package,
  Sparkles,
  X,
  Shield,
  Trash2,
  RefreshCw,
  Edit2,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { AdminBadge } from './common/AdminBadge';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { BrandItem } from '../../types';
import { isSafeExternalHttpUrl, validateBrandPayload } from '../../utils/catalogValidation';

interface ComputedBrandItem extends BrandItem {
  productCount: number;
  totalStock: number;
  isRegistered: boolean;
}

export const BrandManager: React.FC = () => {
  const { products, refreshData, showToast, can } = useShop();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<BrandItem | null>(null);
  const [confirmDeleteBrand, setConfirmDeleteBrand] = useState<BrandItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [logoErrors, setLogoErrors] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [formName, setFormName] = useState('');
  const [formOrigin, setFormOrigin] = useState('');
  const [formLogo, setFormLogo] = useState('');
  const [formWebsite, setFormWebsite] = useState('');
  const [formDesc, setFormDesc] = useState('');

  // Registered brands state with localStorage cache
  const [customBrands, setCustomBrands] = useState<BrandItem[]>(() => {
    try {
      const stored = localStorage.getItem('uniqdrop_admin_brands');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Fetch registered brands directly from Backend Database API
  const fetchBrands = async () => {
    try {
      setLoading(true);
      const res = await fetch(getApiUrl('/api/admin/brands'), {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setCustomBrands(data);
          try {
            localStorage.setItem('uniqdrop_admin_brands', JSON.stringify(data));
          } catch {}
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to load brands from database', 'error');
      }
    } catch (err) {
      console.warn('Could not sync brands from server, using local cache:', err);
      showToast('Network error while loading brands', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, []);

  // Calculate brand stats from real products (excluding unbranded products)
  const brandsList = useMemo<ComputedBrandItem[]>(() => {
    const brandCounts = new Map<string, { displayName: string; count: number; stock: number }>();
    (products || []).forEach((p) => {
      if (p.isDeleted) return;
      const cleanBrand = (p.brand || '').trim();
      if (!cleanBrand) return;
      const key = cleanBrand.toLowerCase();
      const existing = brandCounts.get(key);
      if (existing) {
        existing.count += 1;
        existing.stock += Number(p.stockQuantity) || 0;
      } else {
        brandCounts.set(key, {
          displayName: cleanBrand,
          count: 1,
          stock: Number(p.stockQuantity) || 0,
        });
      }
    });

    const map = new Map<string, ComputedBrandItem>();
    (customBrands || []).forEach((cb) => {
      const key = cb.name.trim().toLowerCase();
      const stats = brandCounts.get(key);
      map.set(key, {
        ...cb,
        productCount: stats?.count || 0,
        totalStock: stats?.stock || 0,
        isRegistered: true,
      });
    });

    brandCounts.forEach((stats, key) => {
      if (!map.has(key)) {
        map.set(key, {
          id: `unreg-${key.replace(/\s+/g, '-')}`,
          name: stats.displayName,
          origin: 'Global',
          isOfficial: false,
          productCount: stats.count,
          totalStock: stats.stock,
          isRegistered: false,
        });
      }
    });

    return Array.from(map.values());
  }, [products, customBrands]);

  const filteredBrands = useMemo(() => {
    if (!search.trim()) return brandsList;
    const q = search.trim().toLowerCase();
    return brandsList.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.origin && b.origin.toLowerCase().includes(q))
    );
  }, [brandsList, search]);

  const totalBrandedProducts = useMemo(() => {
    return (products || []).filter((p) => !p.isDeleted && Boolean((p.brand || '').trim())).length;
  }, [products]);

  const openAddModal = (prefillName = '') => {
    setEditingBrand(null);
    setFormName(prefillName);
    setFormOrigin('');
    setFormLogo('');
    setFormWebsite('');
    setFormDesc('');
    setModalOpen(true);
  };

  const openEditModal = (brand: BrandItem) => {
    setEditingBrand(brand);
    setFormName(brand.name || '');
    setFormOrigin(brand.origin || '');
    setFormLogo(brand.logoUrl || '');
    setFormWebsite(brand.website || '');
    setFormDesc(brand.description || '');
    setModalOpen(true);
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (editingBrand && !can('products', 'edit')) {
      showToast('You do not have permission to edit brands.', 'error');
      return;
    }
    if (!editingBrand && !can('products', 'create')) {
      showToast('You do not have permission to create brands.', 'error');
      return;
    }

    const validation = validateBrandPayload(
      {
        name: formName,
        origin: formOrigin,
        logoUrl: formLogo,
        website: formWebsite,
        description: formDesc,
        isOfficial: editingBrand ? editingBrand.isOfficial !== false : true,
      },
      {
        existingBrands: customBrands,
        currentBrand: editingBrand || undefined,
      }
    );
    if (!validation.valid || !validation.data) {
      showToast(validation.error || 'Please check the brand details.', 'error');
      return;
    }

    setSubmitting(true);
    const payload = validation.data;

    try {
      const endpoint = editingBrand
        ? getApiUrl(`/api/admin/brands/${encodeURIComponent(editingBrand.id)}`)
        : getApiUrl('/api/admin/brands');
      const res = await fetch(endpoint, {
        method: editingBrand ? 'PUT' : 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Failed to save brand to database', 'error');
        return;
      }

      const savedBrand: BrandItem = data.brand;
      const updated = editingBrand
        ? customBrands.map((b) => (b.id === savedBrand.id ? savedBrand : b))
        : [savedBrand, ...customBrands.filter((b) => b.id !== savedBrand.id)];
      setCustomBrands(updated);
      try {
        localStorage.setItem('uniqdrop_admin_brands', JSON.stringify(updated));
      } catch {}

      if (Number(data.renamedProductsCount || 0) > 0) {
        await refreshData();
      }

      showToast(
        editingBrand
          ? `Brand "${savedBrand.name}" updated successfully!`
          : `Brand "${savedBrand.name}" saved to database successfully!`,
        'success'
      );
      setEditingBrand(null);
      setFormName('');
      setFormOrigin('');
      setFormLogo('');
      setFormWebsite('');
      setFormDesc('');
      setModalOpen(false);
    } catch {
      showToast('Network error while saving brand to database', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteBrand = async () => {
    if (!confirmDeleteBrand || isDeleting) return;
    if (!can('products', 'delete')) {
      showToast('You do not have permission to delete brands.', 'error');
      setConfirmDeleteBrand(null);
      return;
    }
    const { id: brandId, name: brandName } = confirmDeleteBrand;
    setIsDeleting(true);

    try {
      const res = await fetch(getApiUrl(`/api/admin/brands/${encodeURIComponent(brandId)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const updated = customBrands.filter((b) => b.id !== brandId);
        setCustomBrands(updated);
        try {
          localStorage.setItem('uniqdrop_admin_brands', JSON.stringify(updated));
        } catch {}
        setConfirmDeleteBrand(null);
        showToast(`Brand "${brandName}" deleted successfully`, 'success');
      } else {
        showToast(data.error || 'Failed to delete brand from database', 'error');
      }
    } catch {
      showToast('Network error while deleting brand from database', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const getBrandInitial = (name: string) => {
    return (name || 'B').charAt(0).toUpperCase();
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <Award className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                Brands
              </h1>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={fetchBrands}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            title="Refresh from Database"
          >
            <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            </span>
            <span className="inline-flex items-center leading-none">Refresh</span>
          </button>

          {can('products', 'create') && (
            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Add New Brand</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[12px] font-medium text-slate-500 uppercase tracking-wider block">
              Total Brands
            </span>
            <span className="text-xl sm:text-2xl font-bold text-slate-900">
              {brandsList.length}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[12px] font-medium text-slate-500 uppercase tracking-wider block">
              Branded Products
            </span>
            <span className="text-xl sm:text-2xl font-bold text-slate-900">
              {totalBrandedProducts}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[12px] font-medium text-slate-500 uppercase tracking-wider block">
              Database Sync
            </span>
            <span className="text-xl font-semibold text-slate-900">
              {loading ? 'Syncing...' : 'Active & Saved'}
            </span>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-xs flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search brands by name or origin..."
          className="w-full text-sm text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none font-medium"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Brands Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {filteredBrands.map((brand) => (
          <div
            key={brand.id}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between space-y-3.5 group"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                {brand.logoUrl && !logoErrors[brand.id] ? (
                  <img
                    src={brand.logoUrl}
                    alt={brand.name}
                    onError={() => setLogoErrors((prev) => ({ ...prev, [brand.id]: true }))}
                    className="w-11 h-11 rounded-xl object-contain p-1 border border-slate-100 bg-slate-50 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-amber-500 to-indigo-600 text-white font-bold text-base flex items-center justify-center shadow-xs shrink-0">
                    {getBrandInitial(brand.name)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-sm text-[14px] text-slate-900 truncate">
                      {brand.name}
                    </h3>
                    {brand.isOfficial && (
                      <span title="Verified Official Brand"><Shield className="w-3.5 h-3.5 text-blue-500 shrink-0" /></span>
                    )}
                    {brand.website && isSafeExternalHttpUrl(brand.website) && (
                      <a
                        href={brand.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-blue-600 shrink-0"
                        title={brand.website}
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <span className="text-xs text-[12px] text-slate-500 font-medium block truncate">
                    Origin: {brand.origin || 'International'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <AdminBadge variant={brand.productCount > 0 ? 'success' : 'neutral'} size="sm">
                  {brand.productCount > 0 ? 'Active' : 'Unused'}
                </AdminBadge>
                {brand.isRegistered ? (
                  <>
                    {can('products', 'edit') && (
                      <button
                        type="button"
                        onClick={() => openEditModal(brand)}
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 p-1 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-all cursor-pointer"
                        title="Edit Brand"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {can('products', 'delete') && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBrand(brand)}
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-all cursor-pointer"
                        title="Delete Brand"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                ) : (
                  can('products', 'create') && (
                    <button
                      type="button"
                      onClick={() => openAddModal(brand.name)}
                      className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 p-1 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-all cursor-pointer"
                      title="Register Brand in Directory"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <div>
                <span className="text-xs text-[12px] text-slate-500 block font-medium">Products</span>
                <span className="font-semibold text-xs sm:text-sm text-[13px] sm:text-[14px] text-slate-800">
                  {brand.productCount} Items
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs text-[12px] text-slate-500 block font-medium">Stock Total</span>
                <span className="font-semibold text-xs sm:text-sm text-[13px] sm:text-[14px] text-slate-800">
                  {brand.totalStock} Units
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredBrands.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-slate-400 text-sm text-[14px] font-medium">
          {search ? `No brands found matching "${search}".` : 'No brands registered yet.'}
        </div>
      )}

      {/* Add / Edit Brand Modal */}
      {modalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl max-w-[440px] w-full shadow-2xl shadow-slate-900/20 border border-slate-200/80 overflow-hidden animate-modal-in">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Award className="w-4.5 h-4.5 stroke-[2.2]" />
                </div>
                <h3 className="font-bold text-slate-900 text-base sm:text-lg text-[16px] sm:text-[18px] tracking-tight">
                  {editingBrand ? `Edit Brand: ${editingBrand.name}` : 'Add New Brand'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setModalOpen(false)}
                className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBrand} className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Brand Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Sony, Anker, Baseus"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Country / Origin
                </label>
                <input
                  type="text"
                  value={formOrigin}
                  onChange={(e) => setFormOrigin(e.target.value)}
                  placeholder="e.g. Bangladesh, Japan, USA"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Logo Image URL
                </label>
                <input
                  type="url"
                  value={formLogo}
                  onChange={(e) => setFormLogo(e.target.value)}
                  placeholder="https://example.com/logo.png"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Website / Official Link
                </label>
                <input
                  type="url"
                  value={formWebsite}
                  onChange={(e) => setFormWebsite(e.target.value)}
                  placeholder="https://brand.com"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Brief note about this brand..."
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                  className="min-w-[100px] px-[15px] py-[9px] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingBrand ? 'Update Brand' : 'Save Brand'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AdminConfirmDialog
        isOpen={Boolean(confirmDeleteBrand)}
        onClose={() => !isDeleting && setConfirmDeleteBrand(null)}
        onConfirm={handleConfirmDeleteBrand}
        title="Delete Brand?"
        message={`Are you sure you want to delete "${confirmDeleteBrand?.name || ''}" from the brand directory? Existing products using this brand will keep their brand text.`}
        confirmText="Delete Brand"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
