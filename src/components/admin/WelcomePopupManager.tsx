import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Palette,
  Clock,
  Sliders,
  Image as ImageIcon,
  Upload,
  Link as LinkIcon,
  Plus,
  Trash2,
  Smartphone,
  Monitor,
  Eye,
  RotateCcw,
  Check,
  AlertCircle,
  Layout,
  Gift,
  Tag,
  ShoppingBag,
  Percent,
  Flame,
  Award,
  Zap,
  Lock,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import {
  WelcomePopupSettings,
  WelcomePopupType,
  WelcomePopupFrequency,
  WelcomePopupPages,
  WelcomePopupDevices,
  WelcomePopupAnimation,
  WelcomePopupRadius,
  WelcomePopupButton,
  WelcomePopupSize,
  WelcomePopupProductItem,
  DEFAULT_WELCOME_POPUP_SETTINGS,
} from '../../types';
import { WelcomePopup } from '../common/WelcomePopup';
import { uploadImageToCdn } from '../../utils/imageUpload';
import {
  validateAndNormalizeWelcomePopup,
  sanitizeWelcomePopupForDisplay,
} from '../../utils/welcomePopupValidation';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// Preset Accent Colors for rapid UniqDrop brand harmonization
const ACCENT_COLOR_PRESETS = [
  { name: 'UniqDrop Electric Blue', hex: '#0160FD' },
  { name: 'Emerald Green', hex: '#10b981' },
  { name: 'Royal Purple', hex: '#8b5cf6' },
  { name: 'Crimson Rose', hex: '#f43f5e' },
  { name: 'Amber Gold', hex: '#f59e0b' },
  { name: 'Cyan Tech', hex: '#06b6d4' },
];

const SECTION_TABS = [
  { id: 'content', label: 'Type & Text', icon: Layout },
  { id: 'products', label: 'Products Grid', icon: ShoppingBag },
  { id: 'design', label: 'Design & Style', icon: Palette },
  { id: 'rules', label: 'Timer & Rules', icon: Clock },
] as const;

export const WelcomePopupManager: React.FC = () => {
  const {
    welcomePopup: contextPopup,
    updateWelcomePopup,
    resetWelcomePopupVersion,
    products,
    showToast,
    can,
  } = useShop();

  const canEdit = can('site_settings', 'edit');
  const isDirtyRef = useRef(false);

  // Local state initialized with context or fallback to defaults
  const [formData, setFormData] = useState<WelcomePopupSettings>(() => {
    return contextPopup ? sanitizeWelcomePopupForDisplay(contextPopup) : DEFAULT_WELCOME_POPUP_SETTINGS;
  });
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(contextPopup ? sanitizeWelcomePopupForDisplay(contextPopup) : DEFAULT_WELCOME_POPUP_SETTINGS)
  );

  // Preview controls
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [activeTabSection, setActiveTabSection] = useState<'content' | 'products' | 'design' | 'rules'>('content');

  // Product picker modal state for selecting store products into Offer Card grid
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [targetItemIndex, setTargetItemIndex] = useState<number | null>(null);
  const [productSearch, setProductSearch] = useState('');

  // Uploading & version reset confirm dialog states
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingItemIndex, setUploadingItemIndex] = useState<number | null>(null);
  const [resettingVersion, setResettingVersion] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Real-time validation map
  const validation = useMemo(() => validateAndNormalizeWelcomePopup(formData), [formData]);
  const errorByField = useMemo(() => {
    const map: Record<string, string> = {};
    for (const err of validation.errors) {
      if (!map[err.field]) map[err.field] = err.message;
    }
    return map;
  }, [validation.errors]);

  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(formData) !== savedSnapshot;
  }, [formData, savedSnapshot]);

  // Sync dirty status with SettingsManager top Save button & warn before page unload
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('uniqdrop_settings_subtab_dirty', {
        detail: { tab: 'welcome-popup', dirty: hasUnsavedChanges && canEdit },
      })
    );
    if (!hasUnsavedChanges || !canEdit) {
      return () => {
        window.dispatchEvent(
          new CustomEvent('uniqdrop_settings_subtab_dirty', {
            detail: { tab: 'welcome-popup', dirty: false },
          })
        );
      };
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.dispatchEvent(
        new CustomEvent('uniqdrop_settings_subtab_dirty', {
          detail: { tab: 'welcome-popup', dirty: false },
        })
      );
    };
  }, [hasUnsavedChanges, canEdit]);

  // Close product picker on Escape key
  useEffect(() => {
    if (!isProductPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProductPickerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isProductPickerOpen]);

  // Synchronize when settings change from outside only if user hasn't made local edits
  useEffect(() => {
    if (contextPopup && !isDirtyRef.current) {
      const normalized = sanitizeWelcomePopupForDisplay(contextPopup);
      setFormData(normalized);
      setSavedSnapshot(JSON.stringify(normalized));
    }
  }, [contextPopup]);

  // Unified Save Architecture: Listen to global save event from SettingsManager header
  useEffect(() => {
    const handleGlobalSave = async (e: Event) => {
      const customEvent = e as CustomEvent<{ onComplete?: () => void }>;
      try {
        if (!canEdit) {
          showToast('Read-only access: you do not have permission to edit Welcome Popup settings.', 'error');
          return;
        }
        if (uploadingBanner || uploadingItemIndex !== null) {
          showToast('Please wait for the image upload to finish before saving.', 'warning');
          return;
        }
        const check = validateAndNormalizeWelcomePopup(formData);
        if (!check.valid) {
          showToast(check.errors[0]?.message || 'Please fix the highlighted Welcome Popup validation errors.', 'error');
          return;
        }
        const success = await updateWelcomePopup(check.sanitized, true);
        if (success) {
          isDirtyRef.current = false;
          setFormData(check.sanitized);
          setSavedSnapshot(JSON.stringify(check.sanitized));
          showToast('Welcome Popup settings saved live successfully!', 'success');
        }
      } catch (err) {
        console.error('Error during global save of Welcome Popup:', err);
        showToast('Failed to save Welcome Popup settings', 'error');
      } finally {
        if (typeof customEvent.detail?.onComplete === 'function') {
          customEvent.detail.onComplete();
        }
      }
    };

    window.addEventListener('uniqdrop_save_welcome_popup', handleGlobalSave);

    return () => {
      window.removeEventListener('uniqdrop_save_welcome_popup', handleGlobalSave);
    };
  }, [formData, canEdit, uploadingBanner, uploadingItemIndex, updateWelcomePopup, showToast]);

  // Helper to mutate formData (guarded by RBAC)
  const updateField = <K extends keyof WelcomePopupSettings>(key: K, value: WelcomePopupSettings[K]) => {
    if (!canEdit) return;
    isDirtyRef.current = true;
    setFormData((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const updateStyling = <K extends keyof WelcomePopupSettings['styling']>(
    key: K,
    value: WelcomePopupSettings['styling'][K]
  ) => {
    if (!canEdit) return;
    isDirtyRef.current = true;
    setFormData((prev) => ({
      ...prev,
      styling: {
        ...prev.styling,
        [key]: value,
      },
    }));
  };

  const updateTimer = <K extends keyof WelcomePopupSettings['timer']>(
    key: K,
    value: WelcomePopupSettings['timer'][K]
  ) => {
    if (!canEdit) return;
    isDirtyRef.current = true;
    setFormData((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        [key]: value,
      },
    }));
  };

  const updateRules = <K extends keyof WelcomePopupSettings['rules']>(
    key: K,
    value: WelcomePopupSettings['rules'][K]
  ) => {
    if (!canEdit) return;
    isDirtyRef.current = true;
    setFormData((prev) => ({
      ...prev,
      rules: {
        ...prev.rules,
        [key]: value,
      },
    }));
  };

  // Upload validated image directly to Cloudinary CDN (no raw Base64 fallback into DB/localStorage)
  const uploadImageFile = async (file: File): Promise<string | null> => {
    if (!canEdit) {
      showToast('You do not have permission to upload images.', 'error');
      return null;
    }
    if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
      showToast('Invalid image format. Only JPEG, PNG, WebP, or GIF images are allowed (SVG is blocked).', 'error');
      return null;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('Image exceeds the 5 MB maximum upload limit. Please compress and try again.', 'error');
      return null;
    }
    try {
      const url = await uploadImageToCdn(file, 'uniqdrop/welcome-popups');
      if (!url) {
        showToast('Image upload failed. Please try again.', 'error');
        return null;
      }
      return url;
    } catch (err: any) {
      showToast(err?.message || 'Image upload failed. Please check your connection and try again.', 'error');
      return null;
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const url = await uploadImageFile(file);
      if (url) {
        updateField('bannerImage', url);
        showToast('Banner image uploaded successfully!', 'success');
      }
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleGridItemUpload = async (index: number, file: File) => {
    setUploadingItemIndex(index);
    try {
      const url = await uploadImageFile(file);
      if (url) {
        const updatedGrid = [...(formData.productGrid || [])];
        if (updatedGrid[index]) {
          updatedGrid[index] = { ...updatedGrid[index], image: url };
          updateField('productGrid', updatedGrid);
          showToast(`Product image ${index + 1} updated!`, 'success');
        }
      }
    } finally {
      setUploadingItemIndex(null);
    }
  };

  const handleSelectProductForGrid = (product: any) => {
    if (targetItemIndex === null) return;
    const updatedGrid = [...(formData.productGrid || [])];
    const img = (product.images && product.images[0]) || '';
    const itemLink = `/product/${product.slug || product.id}`;

    if (updatedGrid[targetItemIndex]) {
      updatedGrid[targetItemIndex] = {
        ...updatedGrid[targetItemIndex],
        image: img,
        title: product.name,
        link: itemLink,
        badge: product.discountPercentage ? `${product.discountPercentage}% OFF` : undefined,
      };
    } else {
      updatedGrid.push({
        id: `grid-${Date.now()}`,
        image: img,
        title: product.name,
        link: itemLink,
      });
    }

    updateField('productGrid', updatedGrid);
    setIsProductPickerOpen(false);
    setTargetItemIndex(null);
    showToast(`Added "${product.name}" to showcase grid`, 'success');
  };

  const handleAddGridItem = () => {
    if (!canEdit) return;
    if ((formData.productGrid || []).length >= 6) {
      showToast('Maximum 6 products allowed in showcase grid', 'info');
      return;
    }
    const newItem: WelcomePopupProductItem = {
      id: `item-${Date.now()}`,
      image: '',
      title: '',
      link: '/shop',
    };
    updateField('productGrid', [...(formData.productGrid || []), newItem]);
  };

  const handleRemoveGridItem = (index: number) => {
    if (!canEdit) return;
    const updated = (formData.productGrid || []).filter((_, i) => i !== index);
    updateField('productGrid', updated);
  };

  const executeResetVersion = async () => {
    if (!canEdit || resettingVersion) return;
    setResettingVersion(true);
    try {
      const ok = await resetWelcomePopupVersion();
      if (ok) {
        // Bump local formData.version cleanly without discarding any unsaved local edits
        setFormData((prev) => ({
          ...prev,
          version: (Number(prev.version) || 1) + 1,
        }));
        setConfirmResetOpen(false);
      }
    } finally {
      setResettingVersion(false);
    }
  };

  const filteredStoreProducts = (products || []).filter((p) =>
    !p.isDeleted && (p.name || '').toLowerCase().includes(productSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* READ-ONLY RBAC BANNER */}
      {!canEdit && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs sm:text-sm font-medium">
          <Lock className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Read-only access: You can preview Welcome Popup settings, but modifying them requires Site Settings edit permission.</span>
        </div>
      )}

      {/* Master Enable/Disable Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center font-bold shrink-0 transition-colors ${formData.isEnabled
              ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
              : 'bg-slate-100 text-slate-400 border border-slate-200'
              }`}
          >
            <Gift className="w-5 h-5" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm sm:text-[18px] font-bold text-slate-900 leading-tight">
              <span className="block sm:inline">Welcome Popup</span>{' '}
              <span className="block sm:inline">Status</span>
            </h2>
            {hasUnsavedChanges && canEdit && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Unsaved changes
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span
            className={`text-xs sm:text-[14px] font-semibold tracking-wide transition-colors ${formData.isEnabled ? 'text-emerald-600' : 'text-slate-400'
              }`}
          >
            {formData.isEnabled ? 'Active' : 'Disabled'}
          </span>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => updateField('isEnabled', !formData.isEnabled)}
            className={`relative inline-flex h-6.5 w-12 sm:h-7 sm:w-13 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
              } ${formData.isEnabled ? 'bg-blue-600' : 'bg-slate-300'}`}
            aria-label="Toggle Welcome Popup"
          >
            <span
              className={`pointer-events-none inline-block h-5.5 w-5.5 sm:h-6 sm:w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${formData.isEnabled ? 'translate-x-5.5 sm:translate-x-6' : 'translate-x-0'
                }`}
            />
          </button>
        </div>
      </div>

      {/* Main Grid: Configuration Controls & Live Interactive Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Configuration Controls */}
        <div className="lg:col-span-7 xl:col-span-6 space-y-6">
          {/* Sub-Navigation Tabs */}
          <div className="relative flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80 overflow-x-auto no-scrollbar select-none">
            {SECTION_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTabSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTabSection(tab.id)}
                  className={`relative flex-1 min-w-max shrink-0 whitespace-nowrap py-2 px-3 sm:px-3.5 text-[13px] font-medium rounded-lg transition-colors duration-200 z-10 cursor-pointer flex items-center justify-center gap-1.5 text-center ${isActive
                    ? 'text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="welcomePopupSectionTabPill"
                      className="absolute inset-0 bg-white rounded-lg shadow-2xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">{tab.label}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: POPUP TYPE & TEXT */}
          {activeTabSection === 'content' && (
            <fieldset disabled={!canEdit} className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-6 disabled:opacity-75 m-0 min-w-0">
              {/* Popup Type Selector */}
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-2">
                  Select Popup Format
                </label>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                  {[
                    {
                      id: 'offer_card',
                      name: 'Offer Card',
                      icon: Gift,
                    },
                    {
                      id: 'banner_image',
                      name: 'Banner Image',
                      icon: ImageIcon,
                    },
                    {
                      id: 'custom',
                      name: 'Custom Layout',
                      icon: Sliders,
                    },
                  ].map((t) => {
                    const isSelected = (formData.popupType === 'notice_image' ? 'banner_image' : formData.popupType) === t.id;
                    const Icon = t.icon;
                    return (
                      <div
                        key={t.id}
                        onClick={() => updateField('popupType', t.id as WelcomePopupType)}
                        className={`p-2 sm:p-2.5 sm:px-3 sm:py-2.5 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-2.5 relative select-none ${isSelected
                          ? 'border-blue-600 bg-blue-50/70 text-blue-900 shadow-2xs font-semibold ring-1 ring-blue-500/20'
                          : 'border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50/60 text-slate-700 font-medium shadow-2xs'
                          }`}
                      >
                        <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2.5 min-w-0 w-full justify-center sm:justify-start">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${isSelected ? 'bg-blue-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-600'
                              }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className={`text-[11px] sm:text-[13px] font-semibold leading-tight text-center sm:text-left ${isSelected ? 'text-blue-950 font-bold' : 'text-slate-800'}`}>
                            {t.name}
                          </span>
                        </div>
                        {isSelected && (
                          <div className="absolute top-1.5 right-1.5 sm:static w-3.5 h-3.5 sm:w-auto sm:h-auto rounded-full sm:rounded-none bg-blue-600 sm:bg-transparent text-white sm:text-blue-600 flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 sm:w-4 sm:h-4 stroke-[3] sm:stroke-[2.5]" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Banner Display Mode Selector (When Banner Image is chosen) */}
              {formData.popupType === 'banner_image' && (
                <div className="pt-2 border-t border-slate-100">
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-2">
                    Display Mode
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => updateField('bannerMode', 'full')}
                      className={`px-3 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-2 select-none ${(formData.bannerMode || 'full') === 'full'
                        ? 'border-blue-600 bg-blue-50/70 text-blue-900 font-medium'
                        : 'border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 font-normal'
                        }`}
                    >
                      <ImageIcon className={`w-4 h-4 ${(formData.bannerMode || 'full') === 'full' ? 'text-blue-600' : 'text-slate-400'}`} />
                      <span className="text-xs sm:text-[13px]">Full Banner Only</span>
                      {(formData.bannerMode || 'full') === 'full' && (
                        <Check className="w-3.5 h-3.5 text-blue-600 stroke-[2.5]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => updateField('bannerMode', 'with_content')}
                      className={`px-3 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-2 select-none ${formData.bannerMode === 'with_content'
                        ? 'border-blue-600 bg-blue-50/70 text-blue-900 font-medium'
                        : 'border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 font-normal'
                        }`}
                    >
                      <Layout className={`w-4 h-4 ${formData.bannerMode === 'with_content' ? 'text-blue-600' : 'text-slate-400'}`} />
                      <span className="text-xs sm:text-[13px]">Banner with Content</span>
                      {formData.bannerMode === 'with_content' && (
                        <Check className="w-3.5 h-3.5 text-blue-600 stroke-[2.5]" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Banner Upload & Redirect Link (for Banner Image & Custom) */}
              {(formData.popupType === 'banner_image' ||
                formData.popupType === 'custom') && (
                  <div className="pt-3 border-t border-slate-100 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm text-[14px] font-bold text-slate-900 leading-tight">
                          {formData.popupType === 'banner_image' && (formData.bannerMode || 'full') === 'full'
                            ? 'Full Flyer Banner Media & Link'
                            : 'Header Banner Media'}
                        </h4>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {/* Preview Thumbnail */}
                      <div className="w-32 h-24 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                        {formData.bannerImage ? (
                          <img
                            src={formData.bannerImage}
                            alt="Banner Preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-slate-300" />
                        )}
                      </div>

                      <div className="flex-1 w-full space-y-2">
                        <div className="flex items-center gap-2">
                          <label className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-semibold cursor-pointer transition-colors">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingBanner ? 'Uploading...' : 'Upload Image'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              onChange={handleBannerUpload}
                              disabled={uploadingBanner || !canEdit}
                              className="hidden"
                            />
                          </label>

                          {formData.bannerImage && (
                            <button
                              type="button"
                              onClick={() => updateField('bannerImage', '')}
                              className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl text-xs transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          value={formData.bannerImage || ''}
                          onChange={(e) => updateField('bannerImage', e.target.value)}
                          placeholder="Or enter direct https:// image URL..."
                          className={`w-full text-sm text-[14px] font-medium px-3.5 py-2 rounded-xl border focus:outline-none focus:ring-2 text-slate-800 ${errorByField['bannerImage'] ? 'border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:ring-blue-500/20'
                            }`}
                        />
                        {errorByField['bannerImage'] && (
                          <p className="text-xs text-rose-600 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errorByField['bannerImage']}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Banner Redirect Link */}
                    <div>
                      <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                        Banner Click Redirect Link
                      </label>
                      <div className="relative">
                        <LinkIcon className="absolute left-3 top-3 w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={formData.bannerLink || ''}
                          onChange={(e) => updateField('bannerLink', e.target.value)}
                          placeholder="e.g. /shop, /product/item-slug, or https://..."
                          className={`w-full text-sm text-[14px] font-medium pl-8 pr-3 py-2.5 rounded-xl border focus:outline-none focus:ring-2 text-slate-800 ${errorByField['bannerLink'] ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                            }`}
                        />
                      </div>
                      {errorByField['bannerLink'] && (
                        <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{errorByField['bannerLink']}</span>
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          Object Fit
                        </label>
                        <select
                          value={formData.bannerFit || 'cover'}
                          onChange={(e) => updateField('bannerFit', e.target.value as any)}
                          className="w-full text-sm text-[14px] font-medium px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800"
                        >
                          <option value="cover">Cover (Fill & Crop)</option>
                          <option value="contain">Contain (Fit entirely)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          Image Alt Text
                        </label>
                        <input
                          type="text"
                          value={formData.bannerAlt || ''}
                          onChange={(e) => updateField('bannerAlt', e.target.value)}
                          placeholder="e.g. Special Offer Banner"
                          className="w-full text-sm text-[14px] font-medium px-3 py-2 rounded-lg border border-slate-200 text-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                )}

              {/* "Don't show again" Text Layer (Full Flyer Banner mode only) */}
              {formData.popupType === 'banner_image' && (formData.bannerMode || 'full') === 'full' && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm text-[14px] font-bold text-slate-900 leading-tight">
                        Don't show again Text
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('showDontShowAgain', formData.showDontShowAgain === false ? true : false)
                      }
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${formData.showDontShowAgain !== false ? 'bg-blue-600' : 'bg-slate-200'
                        }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${formData.showDontShowAgain !== false ? 'translate-x-6' : 'translate-x-1'
                          }`}
                      />
                    </button>
                  </div>

                  {formData.showDontShowAgain !== false && (
                    <div className="pt-2 space-y-3">
                      <div>
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          Link Text
                        </label>
                        <input
                          type="text"
                          value={formData.dontShowAgainText || ''}
                          onChange={(e) => updateField('dontShowAgainText', e.target.value)}
                          placeholder="e.g. Don't show again"
                          className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          Re-show in new tab after (Hours)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={720}
                            value={formData.dontShowAgainHours ?? 1}
                            onChange={(e) =>
                              updateField('dontShowAgainHours', Math.max(1, parseInt(e.target.value, 10) || 1))
                            }
                            className="w-28 text-sm text-[14px] font-medium px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
                          />
                          <span className="text-xs text-slate-500 font-medium">hours (Default: 1h)</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Icon Selector (for Offer Card & Custom) */}
              {(formData.popupType === 'offer_card' || formData.popupType === 'custom') && (
                <div className="pt-2 border-t border-slate-100">
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Header Icon
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'gift', label: 'Gift', icon: Gift },
                      { id: 'flame', label: 'Flame', icon: Flame },
                      { id: 'bag', label: 'Shopping', icon: ShoppingBag },
                      { id: 'percent', label: 'Discount', icon: Percent },
                      { id: 'tag', label: 'Tag', icon: Tag },
                      { id: 'award', label: 'Award', icon: Award },
                      { id: 'zap', label: 'Flash', icon: Zap },
                    ].map((ic) => {
                      const Icon = ic.icon;
                      const isSel = (formData.icon || 'gift') === ic.id;
                      return (
                        <button
                          key={ic.id}
                          type="button"
                          onClick={() => updateField('icon', ic.id)}
                          className={`px-3 py-1.5 rounded-lg border text-[13px] flex items-center gap-1.5 transition-all cursor-pointer ${isSel
                            ? 'border-blue-600 bg-blue-50 text-blue-700 font-medium'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 font-normal'
                            }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{ic.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Text Fields: Supports Bengali & English Typography */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div>
                  <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">
                    Text & Messaging
                  </h4>
                </div>

                {/* Info Alert when Full Banner Mode is Active */}
                {formData.popupType === 'banner_image' && (formData.bannerMode || 'full') === 'full' ? (
                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 text-blue-900">
                    <div className="flex items-start gap-2.5">
                      <ImageIcon className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-[14px] text-blue-950">
                          Full Banner Flyer Mode Active
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Top Text / Badge / Highlight Fields */}
                    {formData.popupType === 'offer_card' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Badge Text */}
                        <div>
                          <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                            Badge Text
                          </label>
                          <input
                            type="text"
                            value={formData.badge || ''}
                            onChange={(e) => updateField('badge', e.target.value)}
                            placeholder="e.g. ✨ কম্বো অফার or SPECIAL DEAL"
                            className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                          />
                        </div>

                        {/* Highlight Pill Text */}
                        <div>
                          <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                            Highlight Text
                          </label>
                          <input
                            type="text"
                            value={formData.highlightText || ''}
                            onChange={(e) => updateField('highlightText', e.target.value)}
                            placeholder="e.g. ৳500 Discount or ৳৫০০ ছাড়"
                            className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                          />
                        </div>
                      </div>
                    )}

                    {formData.popupType === 'custom' && (
                      <div>
                        {/* Highlight Pill Text */}
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          Highlight Text
                        </label>
                        <input
                          type="text"
                          value={formData.highlightText || ''}
                          onChange={(e) => updateField('highlightText', e.target.value)}
                          placeholder="e.g. ৳500 Discount or ৳৫০০ ছাড়"
                          className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                        />
                      </div>
                    )}

                    {formData.popupType === 'banner_image' && (
                      /* For Banner with Content: Single input field above main headline for normal top text */
                      <div>
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          Top Text
                        </label>
                        <input
                          type="text"
                          value={formData.badge || ''}
                          onChange={(e) => updateField('badge', e.target.value)}
                          placeholder="e.g. Exclusive Offer or স্পেশাল অফার"
                          className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                        />
                      </div>
                    )}

                    {/* Main Headline */}
                    <div>
                      <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                        Main Headline <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.headline || ''}
                        onChange={(e) => updateField('headline', e.target.value)}
                        placeholder="e.g. নিজের কম্বো বানান or Build Your Own Combo"
                        className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                      />
                    </div>

                    {/* Subtext / Description */}
                    <div>
                      <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                        {formData.popupType === 'offer_card' ? 'Subtext / Condition' : 'Description'}
                      </label>
                      <textarea
                        rows={2}
                        value={formData.subtext || ''}
                        onChange={(e) => updateField('subtext', e.target.value)}
                        placeholder={
                          formData.popupType === 'offer_card'
                            ? 'e.g. Choose any 5 products together or যেকোনো ৫টি পণ্য একসাথে নিলেই'
                            : 'e.g. অফার বা ক্যাম্পেইন সম্পর্কে বিবরণ লিখুন...'
                        }
                        className="w-full text-sm text-[14px] font-medium px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 leading-relaxed text-slate-800"
                      />
                    </div>

                    {/* CTA Settings */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                      <div>
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          Primary CTA Button Text
                        </label>
                        <input
                          type="text"
                          value={formData.ctaText || ''}
                          onChange={(e) => updateField('ctaText', e.target.value)}
                          placeholder="e.g. পণ্য বেছে নিন or Shop Now"
                          className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                          CTA Link / Destination
                        </label>
                        <div className="relative">
                          <LinkIcon className="absolute left-3 top-3 w-3.5 h-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={formData.ctaLink || ''}
                            onChange={(e) => updateField('ctaLink', e.target.value)}
                            placeholder="e.g. /shop or /product/slug"
                            className={`w-full text-sm text-[14px] font-medium pl-8 pr-3 py-2.5 rounded-xl border focus:outline-none focus:ring-2 text-slate-800 ${errorByField['ctaLink'] ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                              }`}
                          />
                        </div>
                        {errorByField['ctaLink'] && (
                          <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errorByField['ctaLink']}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* "Don't show again" Feature / Option under Button */}
                    <div className="pt-3 border-t border-slate-100">
                      <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h5 className="text-sm text-[14px] font-bold text-slate-900 leading-tight">
                              Don't show again
                            </h5>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateField(
                                'showDontShowAgain',
                                formData.showDontShowAgain === false ? true : false
                              )
                            }
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${formData.showDontShowAgain !== false ? 'bg-blue-600' : 'bg-slate-200'
                              }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${formData.showDontShowAgain !== false ? 'translate-x-6' : 'translate-x-1'
                                }`}
                            />
                          </button>
                        </div>

                        {formData.showDontShowAgain !== false && (
                          <div className="pt-2 border-t border-slate-200/60 space-y-3">
                            <div>
                              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                                Link Text
                              </label>
                              <input
                                type="text"
                                value={formData.dontShowAgainText || ''}
                                onChange={(e) => updateField('dontShowAgainText', e.target.value)}
                                placeholder="e.g. আর দেখাবেন না or Don't show again"
                                className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                              />
                            </div>

                            <div>
                              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                                Re-show in new tab after (Hours)
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  max={720}
                                  value={formData.dontShowAgainHours ?? 1}
                                  onChange={(e) =>
                                    updateField('dontShowAgainHours', Math.max(1, parseInt(e.target.value, 10) || 1))
                                  }
                                  className="w-28 text-sm text-[14px] font-medium px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
                                />
                                <span className="text-xs text-slate-500 font-medium">hours (Default: 1h)</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </fieldset>
          )}

          {/* TAB 2: PRODUCT SHOWCASE GRID */}
          {activeTabSection === 'products' && (
            <fieldset disabled={!canEdit} className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-5 disabled:opacity-75 m-0 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">
                    Product Showcase Grid (Up to 6 Items)
                  </h3>
                  <p className="text-sm text-[14px] text-slate-500 mt-1">
                    Feature accessories, bestsellers, or combo eligible items.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddGridItem}
                  disabled={(formData.productGrid || []).length >= 6}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 text-sm text-[14px] font-normal transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Item ({(formData.productGrid || []).length}/6)</span>
                </button>
              </div>

              {/* Grid Items List */}
              <div className="space-y-3">
                {(formData.productGrid || []).map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 flex flex-col sm:flex-row items-center gap-3"
                  >
                    {/* Item Image */}
                    <div className="relative w-16 h-16 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.title || `Item ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                          <ImageIcon className="w-6 h-6" />
                        </div>
                      )}
                    </div>

                    {/* Item Fields */}
                    <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <input
                          type="text"
                          value={item.title || ''}
                          onChange={(e) => {
                            isDirtyRef.current = true;
                            const grid = [...formData.productGrid];
                            grid[idx] = { ...grid[idx], title: e.target.value };
                            updateField('productGrid', grid);
                          }}
                          placeholder="Product Name / Title"
                          className="w-full text-sm text-[14px] font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800"
                        />
                      </div>

                      <div>
                        <input
                          type="text"
                          value={item.link || ''}
                          onChange={(e) => {
                            isDirtyRef.current = true;
                            const grid = [...formData.productGrid];
                            grid[idx] = { ...grid[idx], link: e.target.value };
                            updateField('productGrid', grid);
                          }}
                          placeholder="Destination Link (/shop or /product/...)"
                          className="w-full text-sm text-[14px] font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800"
                        />
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                      {/* Pick from store inventory */}
                      <button
                        type="button"
                        onClick={() => {
                          setTargetItemIndex(idx);
                          setIsProductPickerOpen(true);
                        }}
                        title="Pick from store products"
                        className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        Pick
                      </button>

                      {/* Direct upload */}
                      <label className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-600 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleGridItemUpload(idx, f);
                            e.target.value = '';
                          }}
                          disabled={uploadingItemIndex === idx || !canEdit}
                          className="hidden"
                        />
                      </label>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => handleRemoveGridItem(idx)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {(formData.productGrid || []).length === 0 && (
                  <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl">
                    <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-600">No products in grid yet</p>
                    <button
                      type="button"
                      onClick={handleAddGridItem}
                      className="mt-2 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      + Add First Product
                    </button>
                  </div>
                )}
              </div>
            </fieldset>
          )}

          {/* TAB 3: DESIGN & STYLING */}
          {activeTabSection === 'design' && (
            <fieldset disabled={!canEdit} className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-6 disabled:opacity-75 m-0 min-w-0">
              {/* Accent Color Picker */}
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Accent Color
                </label>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  {ACCENT_COLOR_PRESETS.map((p) => {
                    const isSelected = formData.styling?.accentColor?.toLowerCase() === p.hex.toLowerCase();
                    return (
                      <button
                        key={p.hex}
                        type="button"
                        onClick={() => updateStyling('accentColor', p.hex)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm text-[14px] transition-all cursor-pointer ${isSelected
                          ? 'border-slate-800 bg-slate-900 text-white font-medium'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-normal'
                          }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                          style={{ backgroundColor: p.hex }}
                        />
                        <span>{p.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 max-w-xs">
                  <input
                    type="color"
                    value={formData.styling?.accentColor || '#0160FD'}
                    onChange={(e) => updateStyling('accentColor', e.target.value)}
                    className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={formData.styling?.accentColor || '#0160FD'}
                    onChange={(e) => updateStyling('accentColor', e.target.value)}
                    placeholder="#0160FD"
                    className={`flex-1 text-sm text-[14px] font-medium px-3 py-1.5 rounded-lg border font-mono text-slate-800 ${errorByField['styling.accentColor'] ? 'border-rose-400' : 'border-slate-200'
                      }`}
                  />
                </div>
                {errorByField['styling.accentColor'] && (
                  <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorByField['styling.accentColor']}</span>
                  </p>
                )}
              </div>

              {/* Button Style & Corner Radius */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Button Style
                  </label>
                  <select
                    value={formData.styling?.buttonStyle || 'solid'}
                    onChange={(e) => updateStyling('buttonStyle', e.target.value as WelcomePopupButton)}
                    className="w-full text-sm text-[14px] font-medium px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800"
                  >
                    <option value="solid">Solid Accent Color</option>
                    <option value="gradient">UniqDrop Gradient</option>
                    <option value="outline">Clean Outline</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Corner Radius
                  </label>
                  <select
                    value={formData.styling?.borderRadius || '2xl'}
                    onChange={(e) => updateStyling('borderRadius', e.target.value as WelcomePopupRadius)}
                    className="w-full text-sm text-[14px] font-medium px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800"
                  >
                    <option value="none">Square (None)</option>
                    <option value="sm">Subtle (sm - 4px)</option>
                    <option value="md">Rounded (md - 8px)</option>
                    <option value="lg">Smooth (lg - 12px)</option>
                    <option value="xl">Modern (xl - 16px)</option>
                    <option value="2xl">UniqDrop Standard (2xl - 20px)</option>
                    <option value="3xl">Extra Rounded (3xl - 24px)</option>
                    <option value="full">Curved Card (32px)</option>
                  </select>
                </div>
              </div>

              {/* Overlay Opacity & Animation Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-sm text-[14px] font-medium text-slate-700">
                      Backdrop Dimming
                    </label>
                    <span className="text-sm text-[14px] font-medium text-slate-500">
                      {formData.styling?.overlayOpacity ?? 50}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={5}
                    value={formData.styling?.overlayOpacity ?? 50}
                    onChange={(e) => updateStyling('overlayOpacity', parseInt(e.target.value, 10))}
                    className="w-full accent-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Entry Animation
                  </label>
                  <select
                    value={formData.styling?.animationType || 'scale-up'}
                    onChange={(e) => updateStyling('animationType', e.target.value as WelcomePopupAnimation)}
                    className="w-full text-sm text-[14px] font-medium px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800"
                  >
                    <option value="scale-up">Smooth Scale Up (Default)</option>
                    <option value="slide-up">Slide Up</option>
                    <option value="fade">Gentle Fade In</option>
                    <option value="bounce">Bouncy Pop</option>
                  </select>
                </div>
              </div>

              {/* Modal Size */}
              <div className="pt-3 border-t border-slate-100">
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Modal Size Width
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'sm', label: 'Compact (sm)' },
                    { id: 'md', label: 'Standard (md)' },
                    { id: 'lg', label: 'Spacious (lg)' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateStyling('size', s.id as WelcomePopupSize)}
                      className={`py-2 px-3 text-sm text-[14px] rounded-xl border transition-all cursor-pointer ${(formData.styling?.size || 'md') === s.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 font-medium'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 font-normal'
                        }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </fieldset>
          )}

          {/* TAB 4: TIMER & DISPLAY RULES */}
          {activeTabSection === 'rules' && (
            <fieldset disabled={!canEdit} className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-6 disabled:opacity-75 m-0 min-w-0">
              {/* Timing Controls */}
              <div>
                <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight mb-3">
                  Timer & Progress Bar
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Duration Seconds */}
                  <div>
                    <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1">
                      Auto-Close Duration: <span className="font-bold text-blue-600">{formData.timer?.durationSeconds ?? 8}s</span>
                    </label>
                    <input
                      type="range"
                      min={3}
                      max={30}
                      step={1}
                      value={formData.timer?.durationSeconds ?? 8}
                      onChange={(e) => updateTimer('durationSeconds', parseInt(e.target.value, 10))}
                      className="w-full accent-blue-600"
                    />
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Progress bar fills over this time then auto-closes.
                    </p>
                  </div>

                  {/* Delay Seconds */}
                  <div>
                    <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1">
                      Opening Delay: <span className="font-bold text-blue-600">{formData.timer?.delaySeconds ?? 1.5}s</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={0.5}
                      value={formData.timer?.delaySeconds ?? 1.5}
                      onChange={(e) => updateTimer('delaySeconds', parseFloat(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Wait this long after page loads before popping up.
                    </p>
                  </div>
                </div>

                {/* Show/Hide Progress Bar */}
                <div className="flex items-center justify-between mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                  <div>
                    <p className="text-sm text-[14px] font-bold text-slate-900">Show Bottom Progress Bar</p>
                    <p className="text-[11px] text-slate-500">
                      Visual countdown indicator showing remaining time until auto-close.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateTimer('showProgressBar', !(formData.timer?.showProgressBar !== false))}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${formData.timer?.showProgressBar !== false ? 'bg-blue-600' : 'bg-slate-300'
                      }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${formData.timer?.showProgressBar !== false ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>
              </div>

              {/* Frequency Rules */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight mb-2.5">
                  Display Frequency
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    { id: 'first_visit_only', title: 'First Visit Only', desc: 'Shows once per visitor across devices' },
                    { id: 'once_per_session', title: 'Once Per Session', desc: 'Shows once until browser tab is closed' },
                    { id: 'every_hours', title: 'Every X Hours', desc: 'Repeats periodically after set hours' },
                    { id: 'every_load', title: 'Every Page Load', desc: 'Shows every time eligible page loads' },
                  ].map((f) => {
                    const isSel = (formData.rules?.frequency || 'first_visit_only') === f.id;
                    return (
                      <div
                        key={f.id}
                        onClick={() => updateRules('frequency', f.id as WelcomePopupFrequency)}
                        className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${isSel
                          ? 'border-blue-600 bg-blue-50/50'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                      >
                        <p className="text-sm text-[14px] font-bold text-slate-900">{f.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{f.desc}</p>
                      </div>
                    );
                  })}
                </div>

                {formData.rules?.frequency === 'every_hours' && (
                  <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-3">
                    <label className="text-sm text-[14px] font-medium text-slate-700 shrink-0">
                      Hours between popups:
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={168}
                      value={formData.rules?.hoursInterval ?? 24}
                      onChange={(e) => updateRules('hoursInterval', parseInt(e.target.value, 10) || 24)}
                      className="w-24 text-sm text-[14px] font-medium px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                    />
                    <span className="text-sm text-[14px] text-slate-500">hours</span>
                  </div>
                )}
              </div>

              {/* Target Pages & Devices */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Target Pages
                  </label>
                  <select
                    value={formData.rules?.targetPages || 'home_only'}
                    onChange={(e) => updateRules('targetPages', e.target.value as WelcomePopupPages)}
                    className="w-full text-sm text-[14px] font-medium px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800"
                  >
                    <option value="home_only">Homepage Only (Recommended)</option>
                    <option value="all_pages">All Storefront Pages</option>
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1">
                    * Strictly never displayed on Checkout, Cart, or Admin routes.
                  </p>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Target Devices
                  </label>
                  <select
                    value={formData.rules?.targetDevices || 'all'}
                    onChange={(e) => updateRules('targetDevices', e.target.value as WelcomePopupDevices)}
                    className="w-full text-sm text-[14px] font-medium px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800"
                  >
                    <option value="all">All Devices (Mobile + Desktop)</option>
                    <option value="mobile_only">Mobile Visitors Only</option>
                    <option value="desktop_only">Desktop Visitors Only</option>
                  </select>
                </div>
              </div>

              {/* Scheduled Start & End Dates */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-lg text-[18px] font-bold text-slate-900 leading-tight mb-2">
                  Optional Campaign Schedule
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                      Start Date & Time (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.rules?.startDate || ''}
                      onChange={(e) => updateRules('startDate', e.target.value || null)}
                      className="w-full text-sm text-[14px] font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                      End Date & Time (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.rules?.endDate || ''}
                      onChange={(e) => updateRules('endDate', e.target.value || null)}
                      className={`w-full text-sm text-[14px] font-medium px-2.5 py-1.5 rounded-lg border bg-white text-slate-800 ${errorByField['rules.endDate'] ? 'border-rose-400' : 'border-slate-200'
                        }`}
                    />
                    {errorByField['rules.endDate'] && (
                      <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errorByField['rules.endDate']}</span>
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Schedule times are evaluated in Bangladesh Standard Time (Asia/Dhaka, UTC+6).
                </p>
              </div>

              {/* "Show Again to Everyone" Version Reset Button */}
              <div className="pt-4 border-t border-slate-100 p-4 bg-slate-50/80 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h5 className="text-sm text-[14px] font-bold text-slate-900">
                      Show Again to Everyone
                    </h5>
                    <span className="text-[10px] font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                      v{formData.version || 1}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bumps version number so visitors who already dismissed or saw the popup will see it again.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  disabled={resettingVersion || !canEdit}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-blue-500 hover:text-blue-600 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${resettingVersion ? 'animate-spin' : ''}`} />
                  <span>{resettingVersion ? 'Resetting...' : 'Reset Seen State'}</span>
                </button>
              </div>
            </fieldset>
          )}
        </div>

        {/* Right Column: Live Interactive Preview (Desktop + Mobile) */}
        <div className="lg:col-span-5 xl:col-span-6 sticky top-24 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
            {/* Preview Toolbar */}
            <div className="p-4 pb-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Live Interactive Preview
                </h3>
              </div>

              <div className="relative flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg select-none">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`relative p-1.5 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors z-10 ${previewDevice === 'desktop'
                    ? 'text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                    }`}
                  title="Desktop Modal Preview"
                >
                  {previewDevice === 'desktop' && (
                    <motion.div
                      layoutId="welcomePreviewDevicePill"
                      className="absolute inset-0 bg-white rounded-md shadow-2xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <span className="relative z-10 flex items-center">
                    <Monitor className="w-3.5 h-3.5" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`relative p-1.5 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors z-10 ${previewDevice === 'mobile'
                    ? 'text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                    }`}
                  title="Mobile Viewport Preview"
                >
                  {previewDevice === 'mobile' && (
                    <motion.div
                      layoutId="welcomePreviewDevicePill"
                      className="absolute inset-0 bg-white rounded-md shadow-2xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <span className="relative z-10 flex items-center">
                    <Smartphone className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            </div>

            {/* Live Template Status Indicator */}
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between text-xs">
              <span className="text-slate-600 flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Fixed Live Preview
              </span>
              <span className="text-[11px] font-bold text-blue-700 capitalize bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 rounded-full">
                {formData.popupType?.replace('_', ' ') || 'Offer Card'}
              </span>
            </div>

            {/* Simulated Viewport Stage: Corner radius 0, full width with main box */}
            <div className="relative w-full rounded-none bg-slate-100 flex items-center justify-center min-h-[520px] p-4 sm:p-6 select-none shadow-none">
              <div
                className={`w-full flex items-center justify-center ${previewDevice === 'mobile'
                  ? 'max-w-[340px]'
                  : 'w-full'
                  }`}
              >
                {/* Embedded Live WelcomePopup in Preview Mode */}
                <WelcomePopup
                  previewSettings={formData}
                  isPreview={true}
                  previewDevice={previewDevice}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Product Selection Modal Dialog */}
      {isProductPickerOpen && (
        <div
          className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setIsProductPickerOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Select Product from Inventory
                </h4>
                <p className="text-xs text-slate-500">
                  Choose a product to populate item #{targetItemIndex !== null ? targetItemIndex + 1 : ''} in the showcase grid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsProductPickerOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <AlertCircle className="w-5 h-5 hidden" />
                <span className="text-sm font-semibold">✕</span>
              </button>
            </div>

            <div className="p-3 border-b border-slate-100">
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search products by title..."
                className="w-full text-sm text-[14px] font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
              />
            </div>

            <div className="overflow-y-auto p-3 space-y-2 flex-1">
              {filteredStoreProducts.slice(0, 30).map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => handleSelectProductForGrid(prod)}
                  className="p-2.5 rounded-xl border border-slate-100 hover:border-blue-400 hover:bg-blue-50/40 transition-all flex items-center gap-3 cursor-pointer"
                >
                  <img
                    src={(prod.images && prod.images[0]) || ''}
                    alt={prod.name}
                    className="w-11 h-11 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{prod.name}</p>
                    <p className="text-[11px] text-slate-500">
                      ৳{prod.salePrice || prod.regularPrice || 0} • {prod.category || 'General'}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-blue-600 shrink-0">Select</span>
                </div>
              ))}

              {filteredStoreProducts.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-400">
                  No matching products found.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Version Reset Confirmation Dialog */}
      <AdminConfirmDialog
        isOpen={confirmResetOpen}
        onClose={() => !resettingVersion && setConfirmResetOpen(false)}
        onConfirm={executeResetVersion}
        title="Show Welcome Popup Again to Everyone?"
        message={`This will bump the popup version from v${formData.version || 1} to v${(formData.version || 1) + 1}. All visitors who previously dismissed or viewed the popup will see it again on their next eligible visit.`}
        confirmText="Reset Seen State"
        cancelText="Cancel"
        variant="warning"
        isLoading={resettingVersion}
      />
    </div>
  );
};
