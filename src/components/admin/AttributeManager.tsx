import React, { useState, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { ProductAttribute, AttributeValue } from '../../types';
import { AdminDataTable, Column } from './common/AdminDataTable';
import { AdminModal } from './common/AdminModal';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { AdminBadge } from './common/AdminBadge';
import {
  SlidersHorizontal,
  Plus,
  Edit2,
  Trash2,
  Palette,
  Tag,
  X,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { slugify } from '../../utils/slugify';
import { validateAttributePayload } from '../../utils/catalogValidation';

export const AttributeManager: React.FC = () => {
  const { showToast, can } = useShop();

  // Synchronously initialize from localStorage cache for instant display
  const [attributes, setAttributes] = useState<ProductAttribute[]>(() => {
    try {
      const stored = localStorage.getItem('uniqdrop_admin_attributes');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAttr, setEditingAttr] = useState<ProductAttribute | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [isSlugLocked, setIsSlugLocked] = useState(false);
  const [type, setType] = useState<'button' | 'color' | 'select' | 'radio'>('button');
  const [values, setValues] = useState<AttributeValue[]>([]);
  const [isActive, setIsActive] = useState(true);

  // New value input
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState('#000000');

  useEffect(() => {
    fetchAttributes(true);
  }, []);

  const fetchAttributes = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch(getApiUrl('/api/admin/attributes'), {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setAttributes(data);
          try {
            localStorage.setItem('uniqdrop_admin_attributes', JSON.stringify(data));
          } catch { }
        }
      }
    } catch (e) {
      console.error('Failed to fetch attributes:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (attr?: ProductAttribute) => {
    setError('');
    setNewLabel('');
    setNewColor('#000000');
    if (attr) {
      setEditingAttr(attr);
      setName(attr.name);
      setSlug(attr.slug);
      setIsSlugLocked(true);
      setType(attr.type);
      setValues(Array.isArray(attr.values) ? attr.values : []);
      setIsActive(attr.isActive !== false);
    } else {
      setEditingAttr(null);
      setName('');
      setSlug('');
      setIsSlugLocked(false);
      setType('button');
      setValues([]);
      setIsActive(true);
    }
    setModalOpen(true);
  };

  const handleAddValue = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const cleanVal = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || trimmed.toLowerCase();
    const isDuplicate = values.some(
      (v) => v.label.trim().toLowerCase() === trimmed.toLowerCase() || v.value.toLowerCase() === cleanVal
    );
    if (isDuplicate) {
      showToast(`"${trimmed}" is already added to this attribute`, 'warning');
      return;
    }
    const newVal: AttributeValue = {
      id: `val-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      label: trimmed,
      value: cleanVal,
      colorCode: type === 'color' ? newColor : undefined,
    };
    setValues([...values, newVal]);
    setNewLabel('');
  };

  const handleRemoveValue = (id: string) => {
    setValues(values.filter((v) => v.id !== id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (editingAttr && !can('products', 'edit')) {
      setError('You do not have permission to edit attributes.');
      return;
    }
    if (!editingAttr && !can('products', 'create')) {
      setError('You do not have permission to create attributes.');
      return;
    }

    const validation = validateAttributePayload(
      {
        name,
        slug: slug.trim() || slugify(name),
        type,
        values,
        isActive,
      },
      {
        existingAttributes: attributes,
        currentAttribute: editingAttr || undefined,
      }
    );
    if (!validation.valid || !validation.data) {
      setError(validation.error || 'Please check the attribute fields.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const payload = validation.data;

      const url = editingAttr
        ? getApiUrl(`/api/admin/attributes/${encodeURIComponent(editingAttr.id)}`)
        : getApiUrl('/api/admin/attributes');
      const method = editingAttr ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = data.error || 'Failed to save attribute to database';
        setError(errMsg);
        showToast(errMsg, 'error');
        return;
      }

      const serverAttr: ProductAttribute = data;
      const nextAttributes = editingAttr
        ? attributes.map((a) => (a.id === editingAttr.id || a.id === serverAttr.id ? serverAttr : a))
        : [...attributes.filter((a) => a.id !== serverAttr.id), serverAttr];

      setAttributes(nextAttributes);
      try {
        localStorage.setItem('uniqdrop_admin_attributes', JSON.stringify(nextAttributes));
      } catch { }

      setModalOpen(false);
      showToast(
        editingAttr
          ? `Attribute "${serverAttr.name}" updated successfully!`
          : `Attribute "${serverAttr.name}" created successfully!`,
        'success'
      );
    } catch (err: any) {
      const errMsg = err?.message || 'Network error saving attribute';
      setError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteId || isDeleting) return;
    if (!can('products', 'delete')) {
      showToast('You do not have permission to delete attributes.', 'error');
      setConfirmDeleteId(null);
      return;
    }
    const targetId = confirmDeleteId;
    setIsDeleting(true);

    try {
      const res = await fetch(getApiUrl(`/api/admin/attributes/${encodeURIComponent(targetId)}`), {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to delete attribute from database', 'error');
        return;
      }
      const nextAttributes = attributes.filter((a) => a.id !== targetId);
      setAttributes(nextAttributes);
      try {
        localStorage.setItem('uniqdrop_admin_attributes', JSON.stringify(nextAttributes));
      } catch { }
      setConfirmDeleteId(null);
      showToast('Attribute deleted successfully', 'success');
    } catch (e) {
      console.error('Delete attribute error:', e);
      showToast('Network error while deleting attribute', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: Column<ProductAttribute>[] = [
    {
      key: 'name',
      header: 'Attribute Name',
      sortable: true,
      render: (a) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-200/60 font-bold">
            {a.type === 'color' ? <Palette className="w-4 h-4" /> : <Tag className="w-4 h-4" />}
          </div>
          <div>
            <div className="font-bold text-slate-900 text-sm text-[14px]">{a.name}</div>
            <div className="text-xs text-[12px] text-slate-500 font-medium">slug: {a.slug}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Display Type',
      sortable: true,
      render: (a) => {
        const typeVariants: Record<string, 'purple' | 'info' | 'neutral' | 'success'> = {
          color: 'purple',
          button: 'info',
          select: 'neutral',
          radio: 'success',
        };
        return (
          <AdminBadge variant={typeVariants[a.type] || 'neutral'}>
            {a.type.toUpperCase()}
          </AdminBadge>
        );
      },
    },
    {
      key: 'values',
      header: 'Attribute Values / Options',
      render: (a) => (
        <div className="flex flex-wrap items-center gap-1.5 max-w-md">
          {a.values && a.values.length > 0 ? (
            a.values.map((v) => (
              <span
                key={v.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-[12px] font-semibold bg-slate-100 text-slate-800 border border-slate-200"
              >
                {v.colorCode && (
                  <span
                    className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                    style={{ backgroundColor: v.colorCode }}
                  />
                )}
                {v.label}
              </span>
            ))
          ) : (
            <span className="text-xs text-[12px] text-slate-400 italic">No values configured</span>
          )}
        </div>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      sortable: true,
      render: (a) => (
        <AdminBadge variant={a.isActive ? 'success' : 'neutral'} dot>
          {a.isActive ? 'Active' : 'Disabled'}
        </AdminBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (a) => (
        <div className="flex items-center justify-end gap-1.5">
          {can('products', 'edit') && (
            <button
              onClick={() => handleOpenModal(a)}
              className="p-1.5 rounded-lg text-slate-600 hover:text-purple-600 hover:bg-purple-50 transition-colors cursor-pointer"
              title="Edit Attribute"
            >
              <Edit2 className="w-4 h-4" />
            </button>
          )}
          {can('products', 'delete') && (
            <button
              onClick={() => setConfirmDeleteId(a.id)}
              className="p-1.5 rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              title="Delete Attribute"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <SlidersHorizontal className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                Product Attributes
              </h1>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => fetchAttributes(false)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            title="Refresh from Database"
          >
            <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 text-purple-600 ${loading ? 'animate-spin text-purple-600' : ''}`} />
            </span>
            <span className="inline-flex items-center leading-none">Refresh</span>
          </button>

          {can('products', 'create') && (
            <button
              type="button"
              onClick={() => handleOpenModal()}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Add Attribute</span>
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      <AdminDataTable
        data={attributes}
        columns={columns}
        keyExtractor={(a) => a.id}
        isLoading={loading && attributes.length === 0}
        headerRowClassName="text-xs text-[12px]"
        searchPlaceholder="Search attributes by name or slug..."
        exportFileName="uniqdrop-product-attributes"
        canExport={can('products', 'export')}
      />

      {/* Add / Edit Modal */}
      <AdminModal
        isOpen={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingAttr ? `Edit Attribute: ${editingAttr.name}` : 'Create New Product Attribute'}
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5 sm:space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Attribute Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Color, Size, Storage"
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!editingAttr && !isSlugLocked) {
                    setSlug(slugify(val));
                  }
                }}
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-600 focus:ring-4 focus:ring-purple-500/10 transition-all"
              />
            </div>
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Slug Code</label>
              <input
                type="text"
                placeholder="e.g. color, size"
                value={slug}
                onChange={(e) => {
                  const clean = e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9-\s]/g, '')
                    .replace(/\s+/g, '-')
                    .replace(/-{2,}/g, '-');
                  setSlug(clean);
                  setIsSlugLocked(Boolean(clean.trim()));
                }}
                onBlur={() => {
                  if (slug.trim()) setSlug(slugify(slug));
                }}
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-600 focus:ring-4 focus:ring-purple-500/10 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Display UI Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'button', label: 'Button Chips', desc: 'Selectable boxes' },
                { id: 'color', label: 'Color Swatch', desc: 'Hex color dots' },
                { id: 'select', label: 'Dropdown', desc: 'Standard select' },
                { id: 'radio', label: 'Radio Pills', desc: 'Radio buttons' },
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setType(t.id as any)}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${type === t.id
                      ? 'border-purple-600 bg-purple-50/70 text-purple-900 ring-1 ring-purple-600'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                >
                  <div className="font-medium text-xs sm:text-sm text-[13px] sm:text-[14px]">{t.label}</div>
                  <div className="text-xs text-[12px] text-slate-500 mt-0.5">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Value Options List & Adder */}
          <div className="bg-slate-50/80 p-3 sm:p-3.5 rounded-xl border border-slate-200 space-y-2.5 overflow-hidden">
            <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Attribute Values</label>
            <div className="flex flex-wrap gap-2 min-h-8 items-center">
              {values.map((v) => (
                <span
                  key={v.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-[12px] font-semibold bg-white text-slate-800 border border-slate-200"
                >
                  {v.colorCode && (
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: v.colorCode }}
                    />
                  )}
                  {v.label}
                  <button
                    type="button"
                    onClick={() => handleRemoveValue(v.id)}
                    className="text-slate-400 hover:text-rose-600 ml-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
              {values.length === 0 && (
                <p className="text-xs text-[12px] text-slate-400 italic">No values added yet. Add below.</p>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2 border-t border-slate-200/80">
              {type === 'color' && (
                <div className="flex items-center gap-1.5 shrink-0 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                  <input
                    type="color"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    className="w-5 h-5 rounded cursor-pointer border-0 p-0"
                  />
                  <span className="text-xs text-[12px] font-semibold text-slate-600">{newColor}</span>
                </div>
              )}
              <div className="flex items-center gap-2 flex-1 min-w-0 w-full sm:w-auto">
                <input
                  type="text"
                  placeholder={type === 'color' ? 'Color name (e.g. Midnight Blue)' : 'Value label (e.g. XL, 128GB)'}
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddValue();
                    }
                  }}
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-slate-300 bg-white text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-600 focus:ring-4 focus:ring-purple-500/10 transition-all"
                />
                <button
                  type="button"
                  onClick={handleAddValue}
                  className="px-3.5 sm:px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-[0.98] text-white font-semibold text-xs text-[12px] transition-all cursor-pointer shrink-0 whitespace-nowrap"
                >
                  + Add Value
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="attr-active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
            />
            <label htmlFor="attr-active" className="text-sm text-[14px] font-medium text-slate-700 cursor-pointer">
              Active and visible across storefront filters & variant selector
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={saving}
              onClick={() => setModalOpen(false)}
              className="min-w-[100px] px-[15px] py-[9px] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-w-[136px] px-[15px] py-[9px] rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-[0.98] text-white font-semibold text-[13px] sm:text-sm transition-all duration-150 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingAttr ? 'Save Changes' : 'Create Attribute'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Delete Confirmation Dialog */}
      <AdminConfirmDialog
        isOpen={Boolean(confirmDeleteId)}
        onClose={() => !isDeleting && setConfirmDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Attribute?"
        message="Are you sure you want to delete this attribute? Products already using these options will retain their existing variant definitions."
        confirmText="Delete Attribute"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
