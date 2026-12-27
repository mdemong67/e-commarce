import React, { useMemo, useState } from 'react';
import { useShop, sortCategoriesByOrder } from '../../context/ShopContext';
import { Category } from '../../types';
import {
  Plus,
  Edit2,
  Check,
  Trash2,
  X,
  Search,
  Upload,
  Image as ImageIcon,
  Loader2,
  Tag,
  Camera,
  Layers,
  Folder,
  CornerDownRight,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react';
import { uploadImageToCdn } from '../../utils/imageUpload';
import { slugify } from '../../utils/slugify';
import {
  MAX_CATEGORY_DESCRIPTION_LENGTH,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_SUBCATEGORIES_PER_CATEGORY,
  MAX_SUBCATEGORY_NAME_LENGTH,
  validateCategoryPayload,
} from '../../utils/categoryValidation';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';

const MAX_CATEGORY_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB (matches server UPLOAD_FOLDER_RULES.uniqdrop_categories)

export const CategoryManager: React.FC = () => {
  const {
    categories,
    products,
    addCategory,
    updateCategory,
    deleteCategory,
    reorderCategories,
    bulkUpdateCategoryFeatured,
    showToast,
    can,
  } = useShop();

  const [search, setSearch] = useState('');
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadingCatId, setUploadingCatId] = useState<string | null>(null);
  const [togglingCatId, setTogglingCatId] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<{
    id: string;
    name: string;
    productCount: number;
  } | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');
  const [confirmDeleteSub, setConfirmDeleteSub] = useState<{
    parentId: string;
    parentName: string;
    subName: string;
  } | null>(null);
  const [isDeletingSub, setIsDeletingSub] = useState(false);
  const [isDeletingCat, setIsDeletingCat] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isBulkShowing, setIsBulkShowing] = useState(false);

  // Category vs Sub-category Mode
  const [categoryMode, setCategoryMode] = useState<'parent' | 'sub'>('parent');
  const [selectedParentId, setSelectedParentId] = useState<string>('');
  const [subCategoryName, setSubCategoryName] = useState<string>('');

  // Category Add / Edit Form State
  const [formData, setFormData] = useState<{
    name: string;
    slug: string;
    image: string;
    displayOrder: number;
    isFeatured: boolean;
    description: string;
  }>({
    name: '',
    slug: '',
    image: '',
    displayOrder: 1,
    isFeatured: true,
    description: '',
  });

  // Sub-category Tab Inline Edit / Reorder State
  const [editingSubcatIdx, setEditingSubcatIdx] = useState<number | null>(null);
  const [editingSubcatValue, setEditingSubcatValue] = useState('');
  const [isMutatingSub, setIsMutatingSub] = useState(false);

  const activeCategories = useMemo(
    () => sortCategoriesByOrder([...categories].filter((cat) => cat && !cat.isDeleted)),
    [categories]
  );

  // Live active product count per category (matches by id, name, or slug)
  const productCountByCategoryId = useMemo(() => {
    const activeProds = (products || []).filter((p) => p && !p.isDeleted);
    const map = new Map<string, number>();
    for (const cat of activeCategories) {
      const keys = new Set(
        [cat.id, cat.name, cat.slug].filter(Boolean).map((k) => String(k).trim().toLowerCase())
      );
      const count = activeProds.filter((p) =>
        keys.has(String(p.category || '').trim().toLowerCase())
      ).length;
      map.set(cat.id, count);
    }
    return map;
  }, [activeCategories, products]);

  // Filtered categories
  const filteredCategories = activeCategories.filter((cat) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      cat.name.toLowerCase().includes(q) ||
      cat.slug.toLowerCase().includes(q) ||
      (Array.isArray(cat.subcategories) &&
        cat.subcategories.some((sub) => typeof sub === 'string' && sub.toLowerCase().includes(q)))
    );
  });

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setCategoryMode('parent');
    setSelectedParentId(activeCategories[0]?.id || '');
    setSubCategoryName('');
    setEditingSubcatIdx(null);
    setEditingSubcatValue('');
    setFormData({
      name: '',
      slug: '',
      image: '',
      displayOrder: activeCategories.length + 1,
      isFeatured: true,
      description: '',
    });
    setIsCategoryModalOpen(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setEditingCategory(cat);
    setCategoryMode('parent');
    setSelectedParentId(cat.id);
    setSubCategoryName('');
    setEditingSubcatIdx(null);
    setEditingSubcatValue('');
    setFormData({
      name: cat.name,
      slug: cat.slug,
      image: cat.image || '',
      displayOrder: cat.displayOrder !== undefined && cat.displayOrder !== null ? Number(cat.displayOrder) : 1,
      isFeatured: cat.isFeatured ?? true,
      description: cat.description || '',
    });
    setIsCategoryModalOpen(true);
  };

  const validateImageFileBeforeUpload = (file: File): string | null => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      return 'Please upload a valid raster image file (PNG, JPG, WebP, or GIF; SVG is blocked for security).';
    }
    if (file.size > MAX_CATEGORY_IMAGE_BYTES) {
      return 'Thumbnail image must be 5MB or smaller.';
    }
    return null;
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileError = validateImageFileBeforeUpload(file);
    if (fileError) {
      showToast(fileError, 'error');
      e.target.value = '';
      return;
    }

    setIsUploadingImage(true);
    try {
      const url = await uploadImageToCdn(file, 'uniqdrop_categories', undefined, { strictCdn: true });
      if (!url || url.startsWith('data:')) {
        throw new Error('CDN upload unavailable. Please try again.');
      }
      setFormData((prev) => ({ ...prev, image: url }));
      showToast('Thumbnail uploaded successfully', 'success');
    } catch (err: any) {
      console.error('Error uploading image:', err);
      showToast(err?.message || 'Failed to upload image to CDN', 'error');
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleQuickRowThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>, cat: Category) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!can('categories', 'edit')) {
      showToast('You do not have permission to edit categories.', 'error');
      e.target.value = '';
      return;
    }

    const fileError = validateImageFileBeforeUpload(file);
    if (fileError) {
      showToast(fileError, 'error');
      e.target.value = '';
      return;
    }

    setUploadingCatId(cat.id);
    try {
      const url = await uploadImageToCdn(file, 'uniqdrop_categories', undefined, { strictCdn: true });
      if (!url || url.startsWith('data:')) {
        throw new Error('CDN upload unavailable. Please try again.');
      }
      const ok = await updateCategory(cat.id, { image: url }, { silentToast: true });
      if (ok) {
        showToast(`Thumbnail updated for "${cat.name}"!`, 'success');
      }
    } catch (err: any) {
      console.error('Failed to upload thumbnail:', err);
      showToast(err?.message || 'Failed to upload thumbnail to CDN', 'error');
    } finally {
      setUploadingCatId(null);
      e.target.value = '';
    }
  };

  const handleStartRenameSubcategory = (idx: number, currentName: string) => {
    setEditingSubcatIdx(idx);
    setEditingSubcatValue(currentName);
  };

  const handleCommitRenameSubcategory = async () => {
    if (editingSubcatIdx === null || isMutatingSub || !selectedParentId) return;
    if (!can('categories', 'edit')) {
      showToast('You do not have permission to edit sub-categories.', 'error');
      return;
    }
    const parent = activeCategories.find((c) => c.id === selectedParentId || c.slug === selectedParentId);
    if (!parent) {
      showToast('Parent category not found', 'error');
      return;
    }
    const existing = Array.isArray(parent.subcategories) ? [...parent.subcategories] : [];
    const oldName = existing[editingSubcatIdx];
    const clean = editingSubcatValue.replace(/\s+/g, ' ').trim();
    if (!clean) {
      showToast('Sub-category name cannot be empty', 'error');
      return;
    }
    if (clean.length > MAX_SUBCATEGORY_NAME_LENGTH) {
      showToast(`Sub-category name cannot exceed ${MAX_SUBCATEGORY_NAME_LENGTH} characters`, 'error');
      return;
    }
    if (existing.some((s, i) => i !== editingSubcatIdx && s.toLowerCase() === clean.toLowerCase())) {
      showToast(`Sub-category "${clean}" already exists under "${parent.name}"`, 'error');
      return;
    }
    if (oldName === clean) {
      setEditingSubcatIdx(null);
      setEditingSubcatValue('');
      return;
    }

    const updatedList = existing.map((s, i) => (i === editingSubcatIdx ? clean : s));
    setIsMutatingSub(true);
    try {
      const ok = await updateCategory(parent.id, { subcategories: updatedList }, { silentToast: true });
      if (ok) {
        showToast(`Sub-category renamed to "${clean}"!`, 'success');
        setEditingSubcatIdx(null);
        setEditingSubcatValue('');
      }
    } finally {
      setIsMutatingSub(false);
    }
  };

  const handleMoveSubcategory = async (idx: number, direction: 'up' | 'down') => {
    if (isMutatingSub || !selectedParentId) return;
    if (!can('categories', 'edit')) {
      showToast('You do not have permission to reorder sub-categories.', 'error');
      return;
    }
    const parent = activeCategories.find((c) => c.id === selectedParentId || c.slug === selectedParentId);
    if (!parent) return;
    const existing = Array.isArray(parent.subcategories) ? [...parent.subcategories] : [];
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= existing.length) return;

    const reordered = [...existing];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    setEditingSubcatIdx(null);
    setEditingSubcatValue('');
    setIsMutatingSub(true);
    try {
      const ok = await updateCategory(parent.id, { subcategories: reordered }, { silentToast: true });
      if (ok) {
        showToast('Sub-category order updated!', 'success');
      }
    } finally {
      setIsMutatingSub(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploadingImage) return;

    if (editingCategory && !can('categories', 'edit')) {
      showToast('You do not have permission to edit categories.', 'error');
      return;
    }
    if (!editingCategory && !can('categories', 'create')) {
      showToast('You do not have permission to create categories.', 'error');
      return;
    }

    // Always read live subcategories from context when editing so changes made in the Sub-category tab are never overwritten
    const liveEditingCat = editingCategory
      ? activeCategories.find((c) => c.id === editingCategory.id) || editingCategory
      : null;
    const preservedSubcategories =
      liveEditingCat && Array.isArray(liveEditingCat.subcategories) ? [...liveEditingCat.subcategories] : [];

    const rawOrder = formData.displayOrder as unknown;
    const hasNumericOrder =
      rawOrder !== '' && rawOrder !== undefined && rawOrder !== null && !isNaN(Number(rawOrder));
    const parsedOrder = hasNumericOrder
      ? Math.max(1, Math.round(Number(rawOrder)))
      : (editingCategory?.displayOrder || activeCategories.length + 1);

    const validation = validateCategoryPayload(
      {
        name: formData.name,
        slug: formData.slug,
        image: formData.image,
        displayOrder: parsedOrder,
        isFeatured: formData.isFeatured,
        description: formData.description,
        subcategories: preservedSubcategories,
      },
      {
        existingCategories: activeCategories,
        currentCategory: editingCategory || undefined,
        defaultDisplayOrder: activeCategories.length + 1,
      }
    );

    if (!validation.valid || !validation.data) {
      showToast(validation.error || 'Please check the category details.', 'error');
      return;
    }

    const payload: Partial<Category> = {
      name: validation.data.name,
      slug: validation.data.slug,
      image: validation.data.image,
      displayOrder: validation.data.displayOrder,
      isFeatured: validation.data.isFeatured,
      description: validation.data.description,
      subcategories: validation.data.subcategories,
    };

    setIsSaving(true);
    try {
      if (editingCategory) {
        const ok = await updateCategory(editingCategory.id, payload, { silentToast: true });
        if (ok) {
          showToast(`Category "${payload.name}" updated!`, 'success');
          setIsCategoryModalOpen(false);
        }
      } else {
        const created = await addCategory(payload, { silentToast: true });
        if (created) {
          showToast(`Category "${created.name}" created!`, 'success');
          setIsCategoryModalOpen(false);
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!can('categories', 'edit')) {
      showToast('You do not have permission to edit categories or add sub-categories.', 'error');
      return;
    }
    if (!selectedParentId) {
      showToast('Please select a parent category', 'error');
      return;
    }
    const parts = subCategoryName
      .split(',')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (parts.length === 0) {
      showToast('Sub-category name is required', 'error');
      return;
    }

    const parent = activeCategories.find((c) => c.id === selectedParentId || c.slug === selectedParentId);
    if (!parent) {
      showToast('Parent category not found', 'error');
      return;
    }

    const existing = Array.isArray(parent.subcategories) ? parent.subcategories : [];
    const nextList = [...existing];
    const addedNames: string[] = [];

    for (const cleanSub of parts) {
      if (cleanSub.length > MAX_SUBCATEGORY_NAME_LENGTH) {
        showToast(`Sub-category "${cleanSub.slice(0, 20)}..." cannot exceed ${MAX_SUBCATEGORY_NAME_LENGTH} characters`, 'error');
        return;
      }
      if (nextList.some((s) => s.toLowerCase() === cleanSub.toLowerCase())) {
        if (parts.length === 1) {
          showToast(`Sub-category "${cleanSub}" already exists under "${parent.name}"`, 'error');
          return;
        }
        continue;
      }
      if (nextList.length >= MAX_SUBCATEGORIES_PER_CATEGORY) {
        showToast(`Maximum ${MAX_SUBCATEGORIES_PER_CATEGORY} sub-categories allowed per category`, 'error');
        return;
      }
      nextList.push(cleanSub);
      addedNames.push(cleanSub);
    }

    if (addedNames.length === 0) {
      showToast(`All entered sub-categories already exist under "${parent.name}"`, 'error');
      return;
    }

    setIsSaving(true);
    try {
      const ok = await updateCategory(parent.id, { subcategories: nextList }, { silentToast: true });
      if (ok) {
        showToast(
          addedNames.length === 1
            ? `Sub-category "${addedNames[0]}" added to "${parent.name}"!`
            : `${addedNames.length} sub-categories added to "${parent.name}"!`,
          'success'
        );
        setSubCategoryName('');
        setIsCategoryModalOpen(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRequestDeleteSubcategory = (parentId: string, subName: string) => {
    if (!can('categories', 'edit')) {
      showToast('You do not have permission to edit categories.', 'error');
      return;
    }
    const parent = activeCategories.find((c) => c.id === parentId);
    if (!parent) return;
    setConfirmDeleteSub({ parentId: parent.id, parentName: parent.name, subName });
  };

  const handleConfirmDeleteSubcategory = async () => {
    if (!confirmDeleteSub || isDeletingSub) return;
    const parent = activeCategories.find((c) => c.id === confirmDeleteSub.parentId);
    if (!parent) {
      setConfirmDeleteSub(null);
      return;
    }
    setIsDeletingSub(true);
    try {
      const updatedSubcategories = (parent.subcategories || []).filter(
        (s) => s.toLowerCase() !== confirmDeleteSub.subName.toLowerCase()
      );
      const ok = await updateCategory(parent.id, { subcategories: updatedSubcategories }, { silentToast: true });
      if (ok) {
        showToast(`Removed "${confirmDeleteSub.subName}" from "${parent.name}"`, 'info');
        setConfirmDeleteSub(null);
      }
    } finally {
      setIsDeletingSub(false);
    }
  };

  const handleDeleteCategory = (cat: Category) => {
    const productCount = productCountByCategoryId.get(cat.id) ?? 0;
    const otherCat = activeCategories.find((c) => c.id !== cat.id);
    setReassignTargetId(otherCat?.id || '');
    setConfirmDeleteCat({ id: cat.id, name: cat.name, productCount });
  };

  const handleConfirmDeleteCategory = async () => {
    if (!confirmDeleteCat || isDeletingCat) return;
    if (confirmDeleteCat.productCount > 0 && !reassignTargetId) {
      showToast('Please select a target category to move existing products before deleting.', 'error');
      return;
    }
    setIsDeletingCat(true);
    try {
      const res = await deleteCategory(confirmDeleteCat.id, {
        silentToast: true,
        ...(confirmDeleteCat.productCount > 0 ? { reassignToCategoryId: reassignTargetId } : {}),
      });
      if (res.ok) {
        showToast(
          confirmDeleteCat.productCount > 0
            ? `Category "${confirmDeleteCat.name}" deleted & ${confirmDeleteCat.productCount} product(s) reassigned`
            : `Category "${confirmDeleteCat.name}" deleted`,
          'info'
        );
        setConfirmDeleteCat(null);
      } else if (res.code === 'CATEGORY_IN_USE' && typeof res.productCount === 'number') {
        const otherCat = activeCategories.find((c) => c.id !== confirmDeleteCat.id);
        setReassignTargetId((prev) => prev || otherCat?.id || '');
        setConfirmDeleteCat((prev) => (prev ? { ...prev, productCount: res.productCount! } : prev));
      }
    } finally {
      setIsDeletingCat(false);
    }
  };

  const handleToggleHomepage = async (cat: Category) => {
    if (!can('categories', 'edit') || togglingCatId) return;
    const nextFeatured = cat.isFeatured === false;
    setTogglingCatId(cat.id);
    try {
      const ok = await updateCategory(cat.id, { isFeatured: nextFeatured }, { silentToast: true });
      if (ok) {
        showToast(`"${cat.name}" is now ${nextFeatured ? 'shown across storefront' : 'hidden from storefront'}`, 'success');
      }
    } finally {
      setTogglingCatId(null);
    }
  };

  const hiddenCategories = activeCategories.filter((c) => c.isFeatured === false);
  const shownCategoriesCount = activeCategories.length - hiddenCategories.length;

  const handleShowAllOnHomepage = async () => {
    if (!can('categories', 'edit') || isBulkShowing || hiddenCategories.length === 0) return;
    setIsBulkShowing(true);
    try {
      const count = hiddenCategories.length;
      const ok = await bulkUpdateCategoryFeatured(
        true,
        hiddenCategories.map((c) => c.id)
      );
      if (ok) {
        showToast(`${count} category(ies) are now Shown across storefront!`, 'success');
      }
    } finally {
      setIsBulkShowing(false);
    }
  };

  const handleMoveCategory = async (index: number, direction: 'up' | 'down') => {
    if (!can('categories', 'edit') || isReordering) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= activeCategories.length) return;
    setIsReordering(true);
    try {
      const reordered = [...activeCategories];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIdx, 0, moved);
      const ok = await reorderCategories(reordered);
      if (ok) {
        showToast(`Moved "${moved.name}" ${direction}`, 'success');
      }
    } finally {
      setIsReordering(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Header Card */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-none space-y-3.5 sm:space-y-4">
        {/* Row 1: Title + Action Button on same row */}
        <div className="flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shadow-none shrink-0">
                <Layers className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
              </div>
              <div>
                <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                  Categories
                </h1>
              </div>
            </div>
          </div>

          {can('categories', 'create') && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Add Category</span>
            </button>
          )}
        </div>

        {/* Row 2: Search Bar + Homepage Visibility Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search category or sub-category..."
              className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-9 pr-8 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all shadow-none"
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

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-600">
              <Eye className="w-3.5 h-3.5 text-emerald-600" />
              Storefront: {shownCategoriesCount}/{activeCategories.length} Shown
            </span>
            {can('categories', 'edit') && hiddenCategories.length > 0 && (
              <button
                type="button"
                disabled={isBulkShowing}
                onClick={handleShowAllOnHomepage}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
              >
                {isBulkShowing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                <span>Show All</span>
              </button>
            )}
          </div>
        </div>

        {activeCategories.length > 0 && shownCategoriesCount === 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-amber-50 border border-amber-200/90 text-amber-900 rounded-xl px-3.5 py-2.5 text-xs">
            <p className="font-medium leading-relaxed">
              Every category below is currently set to <span className="font-bold">Hidden</span> across the storefront. Toggle any row or click <span className="font-bold">Show All</span> to make them visible again.
            </p>
            {can('categories', 'edit') && (
              <button
                type="button"
                disabled={isBulkShowing}
                onClick={handleShowAllOnHomepage}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium shrink-0 cursor-pointer"
              >
                {isBulkShowing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                <span>Show All on Storefront</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Categories & Sub-categories Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50/75 border-b border-slate-200 text-xs text-[12px] font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 sm:py-4 px-3.5 sm:px-5 w-24 text-center text-[11px] sm:text-[12px]">Thumbnail</th>
                <th className="py-3.5 sm:py-4 px-3.5 sm:px-5 min-w-[180px] sm:min-w-[200px] text-[11px] sm:text-[12px]">Category</th>
                <th className="py-3.5 sm:py-4 px-3.5 sm:px-5 min-w-[220px] sm:min-w-[260px] text-[11px] sm:text-[12px]">Sub-categories</th>
                <th className="py-3.5 sm:py-4 px-3.5 sm:px-5 text-center w-28 text-[11px] sm:text-[12px]">Visibility</th>
                <th className="py-3.5 sm:py-4 px-3.5 sm:px-5 text-right w-32 text-[11px] sm:text-[12px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filteredCategories.length > 0 ? (
                filteredCategories.map((cat, idx) => {
                  const hasImage = Boolean(cat.image && cat.image.trim() !== '');
                  const subcats = Array.isArray(cat.subcategories) ? cat.subcategories : [];

                  return (
                    <tr key={cat.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* 1. Thumbnail Column */}
                      <td className="py-3.5 sm:py-4 px-3.5 sm:px-5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center">
                          {hasImage ? (
                            <div className="relative w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200/90 overflow-hidden shrink-0 group/img flex items-center justify-center p-1">
                              <img
                                src={cat.image}
                                alt={cat.name}
                                className={`w-full h-full object-contain filter drop-shadow-xs transition-transform ${uploadingCatId === cat.id ? 'opacity-30 scale-95' : 'group-hover/img:scale-105'
                                  }`}
                              />
                              {uploadingCatId === cat.id ? (
                                <div className="absolute inset-0 bg-slate-900/60 rounded-2xl flex flex-col items-center justify-center">
                                  <Loader2 className="w-4 h-4 text-white animate-spin mb-0.5" />
                                  <span className="text-[8px] text-white font-bold">Saving</span>
                                </div>
                              ) : can('categories', 'edit') ? (
                                <label
                                  className="absolute inset-0 bg-slate-900/60 text-white rounded-2xl flex flex-col items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity cursor-pointer text-[9px] font-semibold"
                                  title="Click to change thumbnail"
                                >
                                  <Camera className="w-3.5 h-3.5 mb-0.5" />
                                  <span>Change</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={Boolean(uploadingCatId)}
                                    onChange={(e) => handleQuickRowThumbnailUpload(e, cat)}
                                  />
                                </label>
                              ) : null}
                            </div>
                          ) : (
                            <div className="relative w-12 h-12 rounded-2xl bg-slate-50 border border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 transition-colors flex items-center justify-center overflow-hidden shrink-0 group/img">
                              {uploadingCatId === cat.id ? (
                                <div className="absolute inset-0 bg-slate-900/60 rounded-2xl flex flex-col items-center justify-center">
                                  <Loader2 className="w-4 h-4 text-white animate-spin mb-0.5" />
                                  <span className="text-[8px] text-white font-bold">Saving</span>
                                </div>
                              ) : can('categories', 'edit') ? (
                                <label
                                  className="w-full h-full flex flex-col items-center justify-center cursor-pointer text-slate-400 group-hover/img:text-blue-600 transition-colors"
                                  title="Click to upload thumbnail"
                                >
                                  <Camera className="w-4 h-4 mb-0.5" />
                                  <span className="text-[9px] font-semibold leading-none">+ Add</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={Boolean(uploadingCatId)}
                                    onChange={(e) => handleQuickRowThumbnailUpload(e, cat)}
                                  />
                                </label>
                              ) : (
                                <ImageIcon className="w-4 h-4 text-slate-300" />
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 2. Category Column */}
                      <td className="py-3.5 sm:py-4 px-3.5 sm:px-5">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 text-xs sm:text-sm leading-snug">
                            {cat.name}
                          </p>
                          <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                            <p className="text-[11px] text-slate-400 font-medium">
                              /{cat.slug}
                            </p>
                            <span className="text-slate-300 text-[10px]">•</span>
                            <span className="text-[11px] font-medium text-slate-500">
                              {productCountByCategoryId.get(cat.id) ?? cat.itemCount ?? 0} products
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Sub-categories Column (Clean pill tags, without quick add or manage all) */}
                      <td className="py-3.5 sm:py-4 px-3.5 sm:px-5">
                        {subcats.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 max-w-lg">
                            {subcats.map((sub, sIdx) => (
                              <span
                                key={sIdx}
                                className="inline-flex items-center bg-slate-100/80 text-slate-700 border border-slate-200/80 rounded-lg px-2.5 py-1 text-[11px] sm:text-xs font-medium"
                              >
                                {sub}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] sm:text-xs text-slate-400 italic">
                            No sub-categories
                          </span>
                        )}
                      </td>

                      {/* Homepage Shown / Hidden Toggle */}
                      <td className="py-3.5 sm:py-4 px-3.5 sm:px-5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!can('categories', 'edit') || togglingCatId === cat.id}
                          onClick={() => handleToggleHomepage(cat)}
                          className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-xs font-medium transition-all ${can('categories', 'edit') ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
                            } ${cat.isFeatured !== false
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/90'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-500 border border-slate-200/80'
                            }`}
                          title={can('categories', 'edit') ? `Click to ${cat.isFeatured !== false ? 'hide from' : 'show across'} storefront` : 'View only'}
                        >
                          {togglingCatId === cat.id ? (
                            <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
                          ) : cat.isFeatured !== false ? (
                            <Eye className="w-3 h-3 shrink-0" />
                          ) : (
                            <EyeOff className="w-3 h-3 shrink-0" />
                          )}
                          <span>{cat.isFeatured !== false ? 'Shown' : 'Hidden'}</span>
                        </button>
                      </td>

                      {/* Actions Column */}
                      <td className="py-3.5 sm:py-4 px-3.5 sm:px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {can('categories', 'edit') && !search.trim() && (
                            <>
                              <button
                                type="button"
                                disabled={idx === 0 || isReordering}
                                onClick={() => handleMoveCategory(idx, 'up')}
                                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Move Up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === filteredCategories.length - 1 || isReordering}
                                onClick={() => handleMoveCategory(idx, 'down')}
                                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Move Down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {can('categories', 'edit') && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(cat)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                              title="Edit Category Details"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {can('categories', 'delete') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Category"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="text-center py-16 text-slate-400">
                    <p className="font-semibold text-xs sm:text-sm">
                      {search.trim()
                        ? `No categories found matching "${search}"`
                        : 'No categories yet. Click "Add Category" to create your first category.'}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CATEGORY ADD / EDIT MODAL */}
      {isCategoryModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCategoryModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full border border-slate-200/80 shadow-2xl shadow-slate-900/20 overflow-hidden my-auto animate-modal-in">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <Tag className="w-5 h-5 text-emerald-600 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-slate-900 leading-tight">
                    {editingCategory ? `Edit: ${editingCategory.name}` : 'Add Category'}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                    {categoryMode === 'parent'
                      ? 'Configure parent category & details'
                      : 'Add, rename, reorder & delete sub-categories'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Parent vs Sub-category Segmented Toggle (shown on BOTH Add Category and Edit Category) */}
              {can('categories', 'edit') && activeCategories.length > 0 && (
                <div className="bg-slate-100/90 p-1 rounded-2xl flex items-center gap-1 border border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryMode('parent');
                      setEditingSubcatIdx(null);
                      setEditingSubcatValue('');
                    }}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm transition-all cursor-pointer ${categoryMode === 'parent'
                      ? 'bg-white text-emerald-600 font-medium border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900 font-normal'
                      }`}
                  >
                    <Folder className="w-4 h-4" />
                    <span>Parent Category</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCategoryMode('sub');
                      if (editingCategory) {
                        setSelectedParentId(editingCategory.id);
                      } else if (!selectedParentId && activeCategories[0]?.id) {
                        setSelectedParentId(activeCategories[0].id);
                      }
                    }}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm transition-all cursor-pointer ${categoryMode === 'sub'
                      ? 'bg-white text-emerald-600 font-medium border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900 font-normal'
                      }`}
                  >
                    <CornerDownRight className="w-4 h-4" />
                    <span>Sub-category</span>
                    {editingCategory && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        {(activeCategories.find((c) => c.id === editingCategory.id)?.subcategories || []).length}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {/* MODE A: PARENT CATEGORY */}
              {categoryMode === 'parent' && (
                <form id="category-form" onSubmit={handleSaveCategory} className="space-y-4">
                  {/* Category Name */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Category Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={MAX_CATEGORY_NAME_LENGTH}
                      value={formData.name}
                      onChange={(e) => {
                        const newName = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          name: newName,
                          slug:
                            !prev.slug || prev.slug === slugify(prev.name)
                              ? slugify(newName)
                              : prev.slug,
                        }));
                      }}
                      placeholder="e.g. Smart Watches & Gadgets"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* URL Slug */}
                    <div>
                      <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                        URL Slug
                      </label>
                      <input
                        type="text"
                        value={formData.slug}
                        onChange={(e) => setFormData((prev) => ({ ...prev, slug: e.target.value }))}
                        placeholder="smart-watches"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>

                    {/* Display Order */}
                    <div>
                      <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                        Display Order
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={formData.displayOrder !== undefined && formData.displayOrder !== null ? formData.displayOrder : ''}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            displayOrder: e.target.value === '' ? ('' as any) : Math.max(1, parseInt(e.target.value, 10) || 1),
                          }))
                        }
                        placeholder="e.g. 1, 2, 3..."
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>
                  </div>

                  {/* Category Thumbnail (Minimal & Premium) */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Category Thumbnail
                    </label>
                    <div className="flex items-center gap-3 p-3 bg-slate-50/70 border border-slate-200/80 rounded-2xl">
                      <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center p-1 overflow-hidden shrink-0">
                        {formData.image ? (
                          <img src={formData.image} alt="Preview" className="w-full h-full object-contain" />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-300" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={formData.image}
                            onChange={(e) => setFormData((prev) => ({ ...prev, image: e.target.value }))}
                            placeholder="Image URL or upload..."
                            className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs"
                          />
                          <label
                            className={`px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 active:scale-[0.98] ${isUploadingImage ? 'opacity-60 pointer-events-none' : ''
                              }`}
                          >
                            {isUploadingImage ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">{isUploadingImage ? 'Uploading...' : 'Upload'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleImageUpload}
                              className="hidden"
                              disabled={isUploadingImage}
                            />
                          </label>
                        </div>
                        {formData.image && (
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, image: '' }))}
                            className="text-[11px] text-rose-500 hover:text-rose-600 font-medium cursor-pointer"
                          >
                            Remove image
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Category Description (Optional) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-slate-700">
                        Description <span className="text-slate-400 font-normal">(Optional)</span>
                      </label>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {formData.description.length}/{MAX_CATEGORY_DESCRIPTION_LENGTH}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={MAX_CATEGORY_DESCRIPTION_LENGTH}
                      value={formData.description}
                      onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                      placeholder="Short SEO-friendly summary of this category..."
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all resize-none"
                    />
                  </div>

                  {/* Storefront visibility toggle */}
                  <div className="flex items-start gap-2.5 pt-1">
                    <input
                      type="checkbox"
                      id="isFeaturedCat"
                      checked={formData.isFeatured}
                      onChange={(e) => setFormData((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                      className="w-4 h-4 mt-0.5 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer shrink-0"
                    />
                    <label htmlFor="isFeaturedCat" className="text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer select-none leading-snug">
                      Visible on Storefront
                      <span className="block text-[11px] font-normal text-slate-400 mt-0.5">
                        Shows this category across Navbar, Mobile Menu, Shop By Category &amp; Shop Filters
                      </span>
                    </label>
                  </div>
                </form>
              )}

              {/* MODE B: SUB-CATEGORY (Dedicated manager: Add, Rename/Update, Reorder, Delete) */}
              {categoryMode === 'sub' && (
                <form id="category-form" onSubmit={handleSaveSubcategory} className="space-y-4">
                  {/* Parent Category Selector */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Parent Category <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={selectedParentId}
                      onChange={(e) => {
                        setSelectedParentId(e.target.value);
                        setEditingSubcatIdx(null);
                        setEditingSubcatValue('');
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs transition-all cursor-pointer"
                    >
                      <option value="">— Select parent —</option>
                      {activeCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Add New Sub-category Name */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                      Add New Sub-category <span className="text-slate-400 font-normal">(comma-separated for multiple)</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={subCategoryName}
                      onChange={(e) => setSubCategoryName(e.target.value)}
                      placeholder="e.g. Wireless Earbuds, Smart Watch Straps"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs transition-all"
                    />
                  </div>

                  {/* Manage Existing Sub-categories under Selected Parent (Rename, Reorder, Delete) */}
                  {selectedParentId && (() => {
                    const selectedParent = activeCategories.find((c) => c.id === selectedParentId);
                    const subList = Array.isArray(selectedParent?.subcategories) ? selectedParent.subcategories : [];
                    return (
                      <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-2xl space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-600">
                            Existing Sub-categories in{' '}
                            <span className="text-slate-900 font-bold">
                              {selectedParent?.name}
                            </span>
                          </span>
                          <span className="text-slate-400 font-medium">
                            {subList.length}/{MAX_SUBCATEGORIES_PER_CATEGORY}
                          </span>
                        </div>
                        {subList.length > 0 ? (
                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                            {subList.map((sub, sIdx) => (
                              <div
                                key={`${sub}-${sIdx}`}
                                className="flex items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-xl px-3 py-2 text-xs shadow-2xs"
                              >
                                {editingSubcatIdx === sIdx ? (
                                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                    <input
                                      type="text"
                                      value={editingSubcatValue}
                                      maxLength={MAX_SUBCATEGORY_NAME_LENGTH}
                                      autoFocus
                                      disabled={isMutatingSub}
                                      onChange={(e) => setEditingSubcatValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleCommitRenameSubcategory();
                                        } else if (e.key === 'Escape') {
                                          e.preventDefault();
                                          setEditingSubcatIdx(null);
                                          setEditingSubcatValue('');
                                        }
                                      }}
                                      className="flex-1 min-w-0 bg-slate-50 border border-blue-400 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100"
                                    />
                                    <button
                                      type="button"
                                      disabled={isMutatingSub}
                                      onClick={handleCommitRenameSubcategory}
                                      className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 disabled:opacity-50 cursor-pointer shrink-0"
                                      title="Save updated name"
                                    >
                                      {isMutatingSub ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isMutatingSub}
                                      onClick={() => {
                                        setEditingSubcatIdx(null);
                                        setEditingSubcatValue('');
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer shrink-0"
                                      title="Cancel rename"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      <span className="text-[10px] font-semibold text-slate-400 w-5 shrink-0">
                                        #{sIdx + 1}
                                      </span>
                                      <span className="font-medium text-slate-800 truncate">{sub}</span>
                                    </div>
                                    {can('categories', 'edit') && (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          disabled={sIdx === 0 || isMutatingSub}
                                          onClick={() => handleMoveSubcategory(sIdx, 'up')}
                                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                          title="Move up"
                                        >
                                          <ArrowUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={sIdx === subList.length - 1 || isMutatingSub}
                                          onClick={() => handleMoveSubcategory(sIdx, 'down')}
                                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                          title="Move down"
                                        >
                                          <ArrowDown className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isMutatingSub}
                                          onClick={() => handleStartRenameSubcategory(sIdx, sub)}
                                          className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer transition-colors"
                                          title={`Rename "${sub}"`}
                                        >
                                          <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isMutatingSub}
                                          onClick={() => handleRequestDeleteSubcategory(selectedParentId, sub)}
                                          className="p-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                                          title={`Delete "${sub}"`}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">No sub-categories yet under this parent.</p>
                        )}
                      </div>
                    );
                  })()}
                </form>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 sm:gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 bg-white">
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl border border-slate-200 text-slate-600 font-medium text-xs sm:text-sm hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                form="category-form"
                disabled={isSaving || isUploadingImage}
                className="px-5 py-2 sm:px-6 sm:py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-medium text-xs sm:text-sm transition-all cursor-pointer"
              >
                {isSaving
                  ? 'Saving...'
                  : categoryMode === 'parent'
                    ? editingCategory
                      ? 'Update Category'
                      : 'Save Category'
                    : 'Add Sub-category'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Category Dialog: Simple Confirmation (0 products) OR Safe Reassignment Modal (>0 products) */}
      {confirmDeleteCat && confirmDeleteCat.productCount === 0 && (
        <AdminConfirmDialog
          isOpen={true}
          onClose={() => !isDeletingCat && setConfirmDeleteCat(null)}
          onConfirm={handleConfirmDeleteCategory}
          title="Delete Category?"
          message={`Are you sure you want to delete category "${confirmDeleteCat.name}"? This cannot be undone.`}
          confirmText="Delete Category"
          variant="danger"
          isLoading={isDeletingCat}
        />
      )}

      {confirmDeleteCat && confirmDeleteCat.productCount > 0 && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeletingCat) setConfirmDeleteCat(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden animate-modal-in">
            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-slate-900">
                    Reassign Products Before Deleting
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Category <span className="font-semibold text-slate-900">&ldquo;{confirmDeleteCat.name}&rdquo;</span> currently has{' '}
                    <span className="font-bold text-amber-700">{confirmDeleteCat.productCount} product(s)</span> assigned. To avoid orphaned products, choose another category to move them into before deleting.
                  </p>
                </div>
              </div>

              {activeCategories.filter((c) => c.id !== confirmDeleteCat.id).length > 0 ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Move {confirmDeleteCat.productCount} product(s) to:
                  </label>
                  <select
                    value={reassignTargetId}
                    onChange={(e) => setReassignTargetId(e.target.value)}
                    disabled={isDeletingCat}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  >
                    {activeCategories
                      .filter((c) => c.id !== confirmDeleteCat.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  Cannot delete the only remaining category while products are assigned to it. Create another category first.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-slate-50 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeletingCat}
                onClick={() => setConfirmDeleteCat(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-medium text-xs sm:text-sm hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  isDeletingCat ||
                  !reassignTargetId ||
                  activeCategories.filter((c) => c.id !== confirmDeleteCat.id).length === 0
                }
                onClick={handleConfirmDeleteCategory}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
              >
                {isDeletingCat ? 'Reassigning & Deleting...' : 'Move Products & Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Sub-category Removal Dialog */}
      <AdminConfirmDialog
        isOpen={Boolean(confirmDeleteSub)}
        onClose={() => !isDeletingSub && setConfirmDeleteSub(null)}
        onConfirm={handleConfirmDeleteSubcategory}
        title="Remove Sub-category?"
        message={`Remove sub-category "${confirmDeleteSub?.subName || ''}" from "${confirmDeleteSub?.parentName || ''}"?`}
        confirmText="Remove"
        variant="danger"
        isLoading={isDeletingSub}
      />
    </div>
  );
};
