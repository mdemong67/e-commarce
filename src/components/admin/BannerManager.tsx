import React, { useState, useRef, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { Banner } from '../../types';
import { uploadImageToCdn } from '../../utils/imageUpload';
import {
  validateBannerUploadFile,
  validateBannerImageUrl,
  validateBannerLinkUrl,
  sanitizeBannerObjectPosition,
  DEFAULT_BANNER_OBJECT_POSITION,
} from '../../utils/bannerValidation';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  Edit,
  Check,
  X,
  Upload,
  Link as LinkIcon,
  Power,
  Ruler,
  Info,
  CheckCircle2,
  Copy,
  Layers,
  Sparkles,
  GripVertical,
  Smartphone,
  AlertCircle,
} from 'lucide-react';

export const BannerManager: React.FC = () => {
  const {
    banners,
    addBanner,
    updateBanner,
    reorderBanners,
    deleteBanner,
    categories,
    showToast,
    can,
  } = useShop();

  const canCreate = can('marketing', 'create');
  const canEdit = can('marketing', 'edit');
  const canDelete = can('marketing', 'delete');
  const isReadOnly = !canCreate && !canEdit && !canDelete;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAspectModalOpen, setIsAspectModalOpen] = useState(false);
  const [copiedSize, setCopiedSize] = useState(false);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [badge, setBadge] = useState('');
  const [image, setImage] = useState('');
  const [mobileImageUrl, setMobileImageUrl] = useState('');
  const [objectPosition, setObjectPosition] = useState(DEFAULT_BANNER_OBJECT_POSITION);
  const [buttonLink, setButtonLink] = useState('/shop');
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // File Upload & Preview Error state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [uploadMobileProgress, setUploadMobileProgress] = useState(0);
  const [previewError, setPreviewError] = useState(false);
  const [mobilePreviewError, setMobilePreviewError] = useState(false);

  // Image Drag Repositioning State
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const startDragYRef = useRef<number>(0);
  const startDragPosPctRef = useRef<number>(50);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uploadResetTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isMountedRef = useRef(true);

  // Banner Reorder Drag State
  const [draggedBannerId, setDraggedBannerId] = useState<string | null>(null);

  // Cleanup all window listeners & timers on unmount (BAN-12)
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      uploadResetTimersRef.current.forEach((t) => clearTimeout(t));
      uploadResetTimersRef.current = [];
    };
  }, []);

  // Stop any in-progress focal drag if modal closes
  useEffect(() => {
    if (!isModalOpen) {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      setIsDraggingImage(false);
    }
  }, [isModalOpen]);

  // Escape key handler for modals (BAN-15)
  useEffect(() => {
    if (!isModalOpen && !isAspectModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isModalOpen && !isSaving && !uploading && !uploadingMobile) {
        setIsModalOpen(false);
      } else if (isAspectModalOpen) {
        setIsAspectModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, isAspectModalOpen, isSaving, uploading, uploadingMobile]);

  const getVerticalPercent = (posStr: string): number => {
    if (!posStr) return 50;
    const match = posStr.match(/(\d+(?:\.\d+)?)%/);
    if (match) return Math.min(100, Math.max(0, parseFloat(match[1])));
    if (posStr.includes('top')) return 0;
    if (posStr.includes('bottom')) return 100;
    return 50;
  };

  const handlePreviewMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    dragCleanupRef.current?.();
    setIsDraggingImage(true);
    startDragYRef.current = e.clientY;
    startDragPosPctRef.current = getVerticalPercent(objectPosition);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const containerHeight = previewContainerRef.current?.clientHeight || 160;
      const deltaY = moveEvent.clientY - startDragYRef.current;
      // Moving mouse down shows more top -> lower percentage (0%)
      // Moving mouse up shows more bottom -> higher percentage (100%)
      const pctDelta = (deltaY / containerHeight) * 100;
      const newPct = Math.min(100, Math.max(0, Math.round(startDragPosPctRef.current - pctDelta)));
      setObjectPosition(`center ${newPct}%`);
    };

    const cleanup = () => {
      setIsDraggingImage(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', cleanup);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', cleanup);
  };

  const handlePreviewTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    dragCleanupRef.current?.();
    setIsDraggingImage(true);
    startDragYRef.current = e.touches[0].clientY;
    startDragPosPctRef.current = getVerticalPercent(objectPosition);

    const handleTouchMove = (moveEvent: TouchEvent) => {
      if (moveEvent.touches.length !== 1) return;
      const containerHeight = previewContainerRef.current?.clientHeight || 160;
      const deltaY = moveEvent.touches[0].clientY - startDragYRef.current;
      const pctDelta = (deltaY / containerHeight) * 100;
      const newPct = Math.min(100, Math.max(0, Math.round(startDragPosPctRef.current - pctDelta)));
      setObjectPosition(`center ${newPct}%`);
    };

    const cleanup = () => {
      setIsDraggingImage(false);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', cleanup);
      window.removeEventListener('touchcancel', cleanup);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', cleanup);
    window.addEventListener('touchcancel', cleanup);
  };

  const handleBannerDragStart = (e: React.DragEvent, id: string) => {
    if (!canEdit || isReordering) {
      e.preventDefault();
      return;
    }
    setDraggedBannerId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleBannerDragOver = (e: React.DragEvent) => {
    if (!canEdit || isReordering) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleBannerDragEnd = () => {
    setDraggedBannerId(null);
  };

  const handleBannerDrop = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!canEdit || isReordering || !draggedBannerId || draggedBannerId === targetId) {
      setDraggedBannerId(null);
      return;
    }

    const currentList = [...nonDeletedBanners].sort(
      (a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0)
    );
    const fromIndex = currentList.findIndex((b) => b.id === draggedBannerId);
    const toIndex = currentList.findIndex((b) => b.id === targetId);

    if (fromIndex === -1 || toIndex === -1) {
      setDraggedBannerId(null);
      return;
    }

    const reordered = [...currentList];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    setDraggedBannerId(null);
    setIsReordering(true);
    try {
      const items = reordered.map((b, i) => ({ id: b.id, displayOrder: i + 1 }));
      await reorderBanners(items);
    } finally {
      if (isMountedRef.current) setIsReordering(false);
    }
  };

  const nonDeletedBanners = banners
    .filter((b) => !b.isDeleted)
    .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
  const totalCount = nonDeletedBanners.length;
  const activeCount = nonDeletedBanners.filter((b) => b.isActive !== false).length;
  const inactiveCount = nonDeletedBanners.filter((b) => b.isActive === false).length;

  const filteredBanners = nonDeletedBanners.filter((b) => {
    if (statusFilter === 'active') return b.isActive !== false;
    if (statusFilter === 'inactive') return b.isActive === false;
    return true;
  });

  const handleCopyDimensions = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText('1920x650');
      if (!isMountedRef.current) return;
      setCopiedSize(true);
      showToast('Copied dimension (1920 × 650 px) to clipboard!', 'success');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setCopiedSize(false);
      }, 2500);
    } catch {
      showToast('Master dimension: 1920 × 650 px', 'info');
    }
  };

  const openAddModal = () => {
    if (!canCreate) {
      showToast('You do not have permission to create banners.', 'error');
      return;
    }
    const maxOrder = nonDeletedBanners.reduce((max, b) => Math.max(max, Number(b.displayOrder) || 0), 0);
    setEditingBanner(null);
    setTitle('');
    setBadge('');
    setImage('');
    setMobileImageUrl('');
    setPreviewError(false);
    setMobilePreviewError(false);
    setObjectPosition(DEFAULT_BANNER_OBJECT_POSITION);
    setButtonLink('/shop');
    setDisplayOrder(maxOrder + 1);
    setIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (banner: Banner) => {
    if (!canEdit) {
      showToast('You do not have permission to edit banners.', 'error');
      return;
    }
    setEditingBanner(banner);
    setTitle(banner.title || '');
    setBadge(banner.badge || '');
    setImage(banner.image || '');
    setMobileImageUrl(banner.mobileImageUrl || (banner as any).mobile_image_url || '');
    setPreviewError(false);
    setMobilePreviewError(false);
    setObjectPosition(
      sanitizeBannerObjectPosition(banner.objectPosition || banner.position, { allowLegacyHomeHero: true }) ||
      DEFAULT_BANNER_OBJECT_POSITION
    );
    setButtonLink(banner.buttonLink || 'none');
    setDisplayOrder(Number.isFinite(Number(banner.displayOrder)) ? Number(banner.displayOrder) : 1);
    setIsActive(banner.isActive !== false);
    setIsModalOpen(true);
  };

  const uploadBannerFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'desktop' | 'mobile'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if ((editingBanner && !canEdit) || (!editingBanner && !canCreate)) {
      showToast('You do not have permission to upload banner images.', 'error');
      return;
    }

    const fileCheck = validateBannerUploadFile(file);
    if (!fileCheck.valid) {
      showToast(fileCheck.error || 'Invalid banner image file.', 'error');
      return;
    }

    const setBusy = target === 'desktop' ? setUploading : setUploadingMobile;
    const setProg = target === 'desktop' ? setUploadProgress : setUploadMobileProgress;

    setBusy(true);
    setProg(10);

    try {
      const url = await uploadImageToCdn(
        file,
        'uniqdrop_banners',
        (percent) => {
          if (isMountedRef.current) setProg(percent);
        },
        { strictCdn: true }
      );
      if (!isMountedRef.current) return;
      if (!url || url.startsWith('data:')) {
        throw new Error('Cloud CDN did not return a hosted banner image URL.');
      }
      setProg(100);
      if (target === 'desktop') {
        setImage(url);
        setPreviewError(false);
        setObjectPosition(DEFAULT_BANNER_OBJECT_POSITION);
        showToast('Desktop banner image uploaded successfully!', 'success');
      } else {
        setMobileImageUrl(url);
        setMobilePreviewError(false);
        showToast('Mobile banner image uploaded successfully!', 'success');
      }
    } catch (err: any) {
      console.error(`Error uploading ${target} banner image:`, err);
      if (isMountedRef.current) {
        showToast(err?.message || `Failed to upload ${target} image`, 'error');
      }
    } finally {
      const timer = setTimeout(() => {
        if (isMountedRef.current) {
          setBusy(false);
          setProg(0);
        }
      }, 350);
      uploadResetTimersRef.current.push(timer);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || uploading || uploadingMobile) return;

    if (editingBanner ? !canEdit : !canCreate) {
      showToast('You do not have permission to save banner changes.', 'error');
      return;
    }

    const imgCheck = validateBannerImageUrl(image, { required: true, label: 'Desktop banner image URL' });
    if (!imgCheck.valid) {
      showToast(imgCheck.error || 'Please upload or enter a valid banner image URL.', 'error');
      return;
    }

    const mobileCheck = validateBannerImageUrl(mobileImageUrl, { required: false, label: 'Mobile banner image URL' });
    if (!mobileCheck.valid) {
      showToast(mobileCheck.error || 'Invalid mobile banner image URL.', 'error');
      return;
    }

    const linkCheck = validateBannerLinkUrl(buttonLink);
    if (!linkCheck.valid) {
      showToast(linkCheck.error || 'Invalid destination link.', 'error');
      return;
    }

    const cleanPos =
      sanitizeBannerObjectPosition(objectPosition, { allowLegacyHomeHero: true }) || DEFAULT_BANNER_OBJECT_POSITION;

    const payload: Partial<Banner> = {
      title: title.trim(),
      badge: badge.trim(),
      image: imgCheck.value,
      // Send explicit empty string when cleared so PUT clears mobile_image_url in DB (BAN-09)
      mobileImageUrl: mobileCheck.value,
      buttonText: 'Shop Now',
      buttonLink: linkCheck.value,
      displayOrder: Number.isFinite(Number(displayOrder)) ? Math.max(0, Math.floor(Number(displayOrder))) : 1,
      isActive,
      objectPosition: cleanPos,
      position: cleanPos,
    };

    setIsSaving(true);
    try {
      if (editingBanner) {
        const ok = await updateBanner(editingBanner.id, payload);
        if (ok) setIsModalOpen(false);
      } else {
        const created = await addBanner(payload);
        if (created) {
          setIsModalOpen(false);
          if (statusFilter === 'inactive') {
            setStatusFilter('active');
          }
        }
      }
    } catch (err) {
      console.error('Error saving banner:', err);
      showToast('Failed to save banner', 'error');
    } finally {
      if (isMountedRef.current) setIsSaving(false);
    }
  };

  const requestDelete = (id: string, name: string) => {
    if (!canDelete || deletingId) return;
    setDeleteTarget({ id, title: name || 'Untitled Banner' });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !canDelete || deletingId) return;
    setDeletingId(deleteTarget.id);
    try {
      await deleteBanner(deleteTarget.id);
      if (isMountedRef.current) setDeleteTarget(null);
    } finally {
      if (isMountedRef.current) setDeletingId(null);
    }
  };

  const handleToggleActive = async (banner: Banner) => {
    if (!canEdit || togglingId) return;
    setTogglingId(banner.id);
    const currentlyActive = banner.isActive !== false;
    const nextActive = !currentlyActive;
    try {
      await updateBanner(banner.id, { isActive: nextActive });
    } catch (err) {
      console.error('Error toggling banner status:', err);
      showToast('Failed to update banner status', 'error');
    } finally {
      if (isMountedRef.current) setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <ImageIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div>
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                <span className="block sm:inline">Banners &</span>{' '}
                <span className="block sm:inline">Sliders</span>
              </h1>
            </div>
          </div>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
          >
            <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
              <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
            </span>
            <span className="inline-flex items-center leading-none">Add New Banner</span>
          </button>
        )}
      </div>

      {isReadOnly && (
        <div className="bg-amber-50/80 border border-amber-200 text-amber-900 rounded-2xl px-4 py-3 text-xs font-medium flex items-center gap-2.5">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>You have view-only access to Banners &amp; Sliders. Ask an administrator for Marketing create, edit, or delete permissions to make changes.</span>
        </div>
      )}

      {/* 4 Minimal Stat & Quick-Action Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Box 1: Total Banners */}
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`p-3.5 sm:p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer ${statusFilter === 'all'
              ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
              : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
        >
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs text-slate-500 font-semibold block">Total Banners</span>
            <span className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-none mt-1 block">
              {totalCount}
            </span>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100/80 flex items-center justify-center font-bold text-sm shrink-0">
            <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
          </div>
        </button>

        {/* Box 2: Active Banners */}
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
          className={`p-3.5 sm:p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer ${statusFilter === 'active'
              ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20'
              : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] sm:text-xs text-slate-500 font-semibold block">Active</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <span className="text-xl sm:text-2xl font-bold text-emerald-700 tracking-tight leading-none mt-1 block">
              {activeCount}
            </span>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100/80 flex items-center justify-center font-bold text-sm shrink-0">
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
          </div>
        </button>

        {/* Box 3: Inactive Banners */}
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'inactive' ? 'all' : 'inactive')}
          className={`p-3.5 sm:p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer ${statusFilter === 'inactive'
              ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20'
              : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] sm:text-xs text-slate-500 font-semibold block">Inactive</span>
              {inactiveCount > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
            </div>
            <span className="text-xl sm:text-2xl font-bold text-amber-700 tracking-tight leading-none mt-1 block">
              {inactiveCount}
            </span>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100/80 flex items-center justify-center font-bold text-sm shrink-0">
            <Power className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />
          </div>
        </button>

        {/* Box 4: Aspect Ratio (Interactive Button) */}
        <button
          type="button"
          onClick={() => setIsAspectModalOpen(true)}
          className="p-3.5 sm:p-4 rounded-2xl border border-purple-200/80 bg-purple-50/30 hover:bg-purple-50/70 hover:border-purple-300 text-left flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer group"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-[11px] sm:text-xs text-purple-700 font-bold block">Aspect Ratio</span>
              <Info className="w-3 h-3 text-purple-500 group-hover:text-purple-700 transition-colors" />
            </div>
            <span className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight leading-none mt-1 block">
              Size Guide
            </span>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-100 text-purple-700 border border-purple-200 flex items-center justify-center font-bold text-sm shrink-0 group-hover:scale-105 transition-transform">
            <Ruler className="w-4 h-4 sm:w-5 sm:h-5 text-purple-700" />
          </div>
        </button>
      </div>

      {/* Banner Cards List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            Banner Management List ({filteredBanners.length})
          </h2>
          <span className="text-xs text-slate-400 font-normal">Sorted by Display Order</span>
        </div>

        {filteredBanners.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-3">
            <ImageIcon className="w-12 h-12 mx-auto text-slate-300" />
            <p className="text-sm font-semibold text-slate-600">
              {statusFilter === 'all'
                ? 'No banners created yet.'
                : statusFilter === 'active'
                  ? 'No active banners found.'
                  : 'No inactive banners found. All banners are currently live.'}
            </p>
            {statusFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="px-[15px] py-[9px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Show All Banners ({totalCount})
              </button>
            ) : canCreate ? (
              <button
                type="button"
                onClick={openAddModal}
                className="px-[15px] py-[9px] bg-blue-600 text-white font-semibold text-xs rounded-xl cursor-pointer"
              >
                Upload First Banner
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredBanners.map((banner, index) => (
              <div
                key={banner.id}
                draggable={canEdit && !isReordering}
                onDragStart={(e) => handleBannerDragStart(e, banner.id)}
                onDragOver={handleBannerDragOver}
                onDragEnd={handleBannerDragEnd}
                onDrop={(e) => handleBannerDrop(e, banner.id)}
                className={`bg-white rounded-2xl border overflow-hidden shadow-2xs flex flex-col justify-between transition-all duration-200 ${canEdit && !isReordering ? 'cursor-grab active:cursor-grabbing' : ''
                  } ${draggedBannerId === banner.id ? 'opacity-40 border-dashed border-blue-500 scale-[0.99]' : ''
                  } ${banner.isActive !== false
                    ? 'border-slate-200 hover:border-slate-300'
                    : 'border-amber-300/80 bg-amber-50/20'
                  }`}
              >
                {/* Fixed Ratio Banner Image Preview */}
                <div className="relative w-full h-44 sm:h-52 bg-slate-100 rounded-t-2xl overflow-hidden isolate">
                  <img
                    src={banner.image}
                    alt={banner.title || 'Banner'}
                    style={{
                      objectPosition:
                        sanitizeBannerObjectPosition(banner.objectPosition || banner.position, {
                          allowLegacyHomeHero: true,
                        }) || DEFAULT_BANNER_OBJECT_POSITION,
                    }}
                    className={`w-full h-full object-cover rounded-t-2xl transition-all duration-200 pointer-events-none select-none ${banner.isActive === false ? 'opacity-70 grayscale-[35%]' : ''
                      }`}
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span
                      title={canEdit ? 'Drag to reorder' : 'Slide order'}
                      className={`bg-slate-900/80 backdrop-blur-md text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full border border-white/20 flex items-center gap-1 ${canEdit ? 'cursor-grab' : ''
                        }`}
                    >
                      {canEdit && <GripVertical className="w-3 h-3 text-slate-300" />}
                      Order #{Number.isFinite(Number(banner.displayOrder)) ? banner.displayOrder : index + 1}
                    </span>
                    {banner.badge && (
                      <span className="bg-blue-600 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full">
                        {banner.badge}
                      </span>
                    )}
                    {(banner.mobileImageUrl || (banner as any).mobile_image_url) && (
                      <span
                        title="Custom mobile banner image enabled"
                        className="bg-emerald-600/90 backdrop-blur-md text-white text-[10px] font-bold px-2 py-1 rounded-full border border-white/20 flex items-center gap-1"
                      >
                        <Smartphone className="w-2.5 h-2.5" />
                        Mobile
                      </span>
                    )}
                  </div>

                  <div className="absolute top-3 right-3">
                    {canEdit ? (
                      <button
                        type="button"
                        disabled={togglingId === banner.id}
                        onClick={() => handleToggleActive(banner)}
                        title={
                          banner.isActive !== false
                            ? 'Click to deactivate (hide from store)'
                            : 'Click to activate (show on store)'
                        }
                        className={`text-[10px] font-bold px-3 py-1 rounded-full cursor-pointer transition-all flex items-center gap-1.5 ${banner.isActive !== false
                            ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                            : 'bg-amber-600 hover:bg-amber-700 text-white'
                          } ${togglingId === banner.id ? 'opacity-70 cursor-wait' : 'active:scale-95'}`}
                      >
                        {togglingId === banner.id ? (
                          <>
                            <span className="w-2.5 h-2.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                            <span>Saving...</span>
                          </>
                        ) : banner.isActive !== false ? (
                          '● Active'
                        ) : (
                          '○ Inactive'
                        )}
                      </button>
                    ) : (
                      <span
                        className={`text-[10px] font-bold px-3 py-1 rounded-full flex items-center gap-1.5 ${banner.isActive !== false
                            ? 'bg-emerald-500 text-white'
                            : 'bg-amber-600 text-white'
                          }`}
                      >
                        {banner.isActive !== false ? '● Active' : '○ Inactive'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Info & Details */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-extrabold text-sm text-slate-900 line-clamp-1">
                        {banner.title || 'Untitled Banner'}
                      </h3>
                      {banner.isActive === false ? (
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-md shrink-0">
                          Hidden from Store
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
                          Live on Store
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 truncate">
                      <LinkIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span>Link: {banner.buttonLink || 'none'}</span>
                    </p>
                  </div>

                  {/* Actions Bar */}
                  {(canEdit || canDelete) && (
                    <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(banner)}
                            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs rounded-xl flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            disabled={togglingId === banner.id}
                            onClick={() => handleToggleActive(banner)}
                            className={`px-3 py-1.5 font-semibold text-xs rounded-xl border flex items-center gap-1 transition-all cursor-pointer ${banner.isActive !== false
                                ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                              } ${togglingId === banner.id ? 'opacity-70 cursor-wait' : ''}`}
                          >
                            <Power className="w-3 h-3" />
                            {banner.isActive !== false ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === banner.id}
                            onClick={() => requestDelete(banner.id, banner.title)}
                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 font-semibold text-xs rounded-xl flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ASPECT RATIO & DEVICE SIZE GUIDE MODAL */}
      {isAspectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="aspect-ratio-guide-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAspectModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full p-4 sm:p-6 shadow-2xl shadow-slate-900/20 border border-slate-200/80 space-y-4 sm:space-y-5 my-auto animate-modal-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-700 border border-purple-100 flex items-center justify-center shrink-0 shadow-2xs">
                  <Ruler className="w-5 h-5 text-purple-600" />
                </div>
                <h3 id="aspect-ratio-guide-title" className="font-extrabold text-base sm:text-lg text-slate-900">
                  Banner Aspect Ratio
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAspectModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Master Recommended Dimension Box */}
            <div className="bg-gradient-to-br from-purple-500/10 via-blue-500/5 to-slate-50 rounded-2xl p-4 sm:p-5 border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                  Recommended Master Resolution
                </span>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                  1920 × 650 <span className="text-sm font-bold text-slate-500">pixels</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Aspect Ratio: <span className="font-bold text-purple-700">~2.95:1</span> (Approx 3:1 Ultra-wide Panoramic)
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopyDimensions}
                className="hidden sm:inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-purple-600 hover:bg-purple-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs transition-all cursor-pointer shrink-0"
              >
                {copiedSize ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-300" />
                    <span>Copied! (1920x650)</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-white" />
                    <span>Copy Dimensions</span>
                  </>
                )}
              </button>
            </div>

            {/* Visual Safe Zone Diagram */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">Visual Layout & "Safe Zone"</span>
                <span className="text-[11px] font-medium text-slate-500">Auto-Centered Cover</span>
              </div>

              <div className="relative w-full h-32 sm:h-36 rounded-xl bg-slate-900 border-2 border-slate-700 overflow-hidden flex items-center justify-center text-center p-2 select-none shadow-inner">
                {/* Bleed Left */}
                <div className="absolute left-0 top-0 bottom-0 w-[15%] bg-rose-500/15 border-r border-rose-500/30 flex items-center justify-center">
                  <span className="text-[9px] font-bold text-rose-300 -rotate-90 hidden sm:inline">Bleed Area</span>
                </div>

                {/* Center Safe Zone */}
                <div className="w-[70%] h-[80%] rounded-lg border-2 border-dashed border-emerald-400 bg-emerald-500/15 flex flex-col items-center justify-center p-2 text-white">
                  <span className="text-xs sm:text-sm font-extrabold text-emerald-300">
                    SAFE ZONE (1340 × 520 px)
                  </span>
                  <span className="text-[10px] text-slate-200 font-medium max-w-xs line-clamp-1">
                    সব মূল লেখা, লোগো, অফার ও প্রডাক্ট এই সেন্টারে রাখুন
                  </span>
                </div>

                {/* Bleed Right */}
                <div className="absolute right-0 top-0 bottom-0 w-[15%] bg-rose-500/15 border-l border-rose-500/30 flex items-center justify-center">
                  <span className="text-[9px] font-bold text-rose-300 rotate-90 hidden sm:inline">Bleed Area</span>
                </div>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                💡 <span className="font-bold text-slate-700">Safe Zone টিপ:</span> মোবাইলে ব্যানার দুই পাশ থেকে সামান্য ক্রপ হতে পারে। তাই জরুরি টেক্সট ও প্রডাক্ট সবসময় মাঝের ৭০% (Safe Zone)-এ রাখলে কোনো ডিভাইসেই লেখা কাটা পড়বে না।
              </p>
            </div>

            {/* Pro Design Tips */}
            <div className="bg-amber-50/70 border border-amber-200/90 rounded-xl p-3.5 text-xs text-amber-900 space-y-1.5">
              <span className="font-extrabold flex items-center gap-1.5 text-amber-800 text-xs">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                ডিজাইন টিপস (Best Practices):
              </span>
              <ul className="list-disc list-inside space-y-1 text-xs text-amber-900/90 pl-1">
                <li><span className="font-bold">ফরম্যাট:</span> WebP বা অপ্টিমাইজড JPG ব্যবহার করুন (ফাইল সাইজ ৫০০ KB এর নিচে রাখলে দ্রুত লোড হবে)।</li>
                <li><span className="font-bold">টেক্সট:</span> ব্যানারের ভেতরে অতিরিক্ত ছোট লেখা দেবেন না, মূল অফারটি বড় ও স্পষ্ট রাখুন।</li>
                <li><span className="font-bold">ক্যানভা/ফটশপ সাইজ:</span> ক্যানভাতে নতুন ডিজাইন নেওয়ার সময় <code className="bg-white/80 px-1 py-0.5 rounded font-mono font-bold text-amber-950 text-xs">1920 × 650 px</code> দিন।</li>
              </ul>
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAspectModalOpen(false)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Got It, Close Guide
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT BANNER MODAL (PREMIUM & MINIMAL) */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="banner-editor-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving && !uploading && !uploadingMobile) {
              setIsModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full border border-slate-200/80 shadow-2xl shadow-slate-900/20 overflow-hidden my-auto animate-modal-in flex flex-col max-h-[78vh] sm:max-h-[88vh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-100 bg-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100/80 text-blue-600 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-5 h-5 text-blue-600 stroke-[2.2]" />
                </div>
                <div>
                  <h3 id="banner-editor-modal-title" className="font-bold text-base sm:text-lg text-slate-900 leading-tight">
                    {editingBanner ? 'Edit Hero Banner' : 'Add New Banner'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Scrollable Area */}
            <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden bg-white">
              <div className="overflow-y-auto p-4 sm:p-6 space-y-3.5 sm:space-y-4 flex-1">
                {/* Banner Reference Title */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Banner Title <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Smart Watch Promo Banner"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all placeholder:text-slate-400"
                  />
                </div>

                {/* Badge Tag */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Badge Tag <span className="text-slate-400 font-normal">(Optional — Admin label only)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="e.g., Flash Sale, 35% OFF, Cash On Delivery"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all placeholder:text-slate-400"
                  />
                </div>

                {/* Banner Image Source */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">
                      Banner Image Source <span className="text-rose-500">*</span>
                    </label>
                  </div>

                  {/* Upload File Input with Animated Loading Bar */}
                  <label className={`border border-dashed rounded-2xl p-3.5 sm:p-4 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 group relative overflow-hidden ${uploading
                      ? 'border-emerald-400 bg-emerald-50/20'
                      : 'border-slate-200 hover:border-blue-500/70 bg-white hover:bg-blue-50/20'
                    }`}>
                    {uploading ? (
                      <div className="w-full py-1 space-y-2.5">
                        <div className="flex items-center justify-between text-xs px-1">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                            Uploading Image...
                          </span>
                          <span className="font-extrabold text-emerald-600 font-mono text-[11px]">
                            {uploadProgress}%
                          </span>
                        </div>
                        {/* Progress Bar Track */}
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden p-0.5 border border-slate-200/80">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 rounded-full transition-all duration-200 ease-out shadow-xs"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium block">
                          Please wait while the image is being processed...
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                          <Upload className="w-4 h-4 text-blue-600 stroke-[2.2]" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-700 block">
                            Click to Upload Image from Computer / Phone
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                            Recommended: 1920 × 650 px (WebP, JPG or PNG)
                          </span>
                        </div>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      disabled={uploading}
                      onChange={(e) => uploadBannerFile(e, 'desktop')}
                      className="hidden"
                    />
                  </label>

                  {/* Image URL text field */}
                  <div>
                    <span className="text-[11px] text-slate-400 font-medium block mb-1">
                      Or paste direct image URL:
                    </span>
                    <input
                      type="url"
                      placeholder="https://res.cloudinary.com/... or direct image URL"
                      value={image}
                      onChange={(e) => {
                        setImage(e.target.value);
                        setPreviewError(false);
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all placeholder:text-slate-400"
                    />
                  </div>

                  {/* Live Image Preview with Drag-to-Reposition */}
                  {image && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800">
                          <span>Banner Position</span>
                          <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                            {getVerticalPercent(objectPosition)}%
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                            <button
                              type="button"
                              onClick={() => setObjectPosition('center 0%')}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${getVerticalPercent(objectPosition) === 0
                                  ? 'bg-blue-600 text-white'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                }`}
                            >
                              Top
                            </button>
                            <button
                              type="button"
                              onClick={() => setObjectPosition('center 50%')}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${getVerticalPercent(objectPosition) === 50
                                  ? 'bg-blue-600 text-white'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                }`}
                            >
                              Center
                            </button>
                            <button
                              type="button"
                              onClick={() => setObjectPosition('center 100%')}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${getVerticalPercent(objectPosition) === 100
                                  ? 'bg-blue-600 text-white'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                }`}
                            >
                              Bottom
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setImage('');
                              setPreviewError(false);
                            }}
                            className="text-[11px] text-rose-500 hover:text-rose-600 font-semibold px-2 py-1 rounded-md hover:bg-rose-50 cursor-pointer transition-colors"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      {/* Drag Area */}
                      <div
                        ref={previewContainerRef}
                        onMouseDown={handlePreviewMouseDown}
                        onTouchStart={handlePreviewTouchStart}
                        className={`relative w-full h-36 sm:h-44 bg-slate-100 rounded-xl overflow-hidden border border-slate-200 select-none group isolate transition-all ${isDraggingImage ? 'cursor-grabbing ring-2 ring-blue-500' : 'cursor-grab hover:border-slate-300'
                          }`}
                        title="Click and drag up or down to reposition the banner"
                      >
                        {previewError ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-rose-600 bg-rose-50/70 p-4 text-center">
                            <AlertCircle className="w-6 h-6 text-rose-500" />
                            <span className="text-xs font-bold">Image failed to load</span>
                            <span className="text-[11px] text-rose-500">Please check the image URL or upload a valid image file.</span>
                          </div>
                        ) : (
                          <img
                            src={image}
                            alt="Preview"
                            style={{
                              objectPosition: objectPosition || 'center 50%',
                            }}
                            className="w-full h-full object-cover rounded-xl pointer-events-none select-none transition-none"
                            draggable={false}
                            onLoad={() => setPreviewError(false)}
                            onError={() => setPreviewError(true)}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Mobile Banner Image */}
                <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <Smartphone className="w-3.5 h-3.5 text-blue-600" />
                      <span>Mobile Banner Image</span>
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <span className="text-[10px] font-semibold text-slate-500">Recommended: 1080 × 600 px (16:9)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    খালি রাখলে মোবাইলেও উপরের ডেস্কটপ ব্যানার অটো-সেন্টার হয়ে দেখাবে। আলাদা মোবাইল ব্যানার দিলে মোবাইলে সাইড ক্রপ ছাড়াই দেখানো যাবে।
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <label
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all shrink-0 ${uploadingMobile
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-slate-700'
                        }`}
                    >
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>{uploadingMobile ? `Uploading ${uploadMobileProgress}%` : 'Upload Mobile Image'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        disabled={uploadingMobile}
                        onChange={(e) => uploadBannerFile(e, 'mobile')}
                        className="hidden"
                      />
                    </label>

                    <input
                      type="url"
                      placeholder="Optional mobile image URL (defaults to desktop image)"
                      value={mobileImageUrl}
                      onChange={(e) => {
                        setMobileImageUrl(e.target.value);
                        setMobilePreviewError(false);
                      }}
                      className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all placeholder:text-slate-400"
                    />
                  </div>

                  {mobileImageUrl && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600">Mobile Preview (16:9)</span>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileImageUrl('');
                            setMobilePreviewError(false);
                          }}
                          className="text-rose-500 hover:text-rose-600 font-semibold px-2 py-0.5 rounded-md hover:bg-rose-50 cursor-pointer"
                        >
                          Remove Mobile Image
                        </button>
                      </div>
                      <div className="w-full max-w-[260px] aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                        {mobilePreviewError ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-rose-600 bg-rose-50/70 p-2 text-center">
                            <AlertCircle className="w-4 h-4" />
                            <span className="text-[11px] font-bold">Mobile image failed to load</span>
                          </div>
                        ) : (
                          <img
                            src={mobileImageUrl}
                            alt="Mobile Banner Preview"
                            className="w-full h-full object-cover"
                            onLoad={() => setMobilePreviewError(false)}
                            onError={() => setMobilePreviewError(true)}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Target Click Destination */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Target Click Destination
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={
                        !buttonLink || buttonLink === 'none' || buttonLink === '#' || buttonLink === 'disabled'
                          ? 'none'
                          : buttonLink.startsWith('/shop?category=')
                            ? buttonLink
                            : buttonLink === '/shop?flashSale=true' ||
                              buttonLink === '/top-trending' ||
                              buttonLink === '/best-sellers' ||
                              buttonLink === '/shop'
                              ? buttonLink
                              : 'custom'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'none') {
                          setButtonLink('none');
                        } else if (val === 'custom') {
                          if (
                            buttonLink === 'none' ||
                            buttonLink === '/shop' ||
                            buttonLink === '/shop?flashSale=true' ||
                            buttonLink === '/top-trending' ||
                            buttonLink === '/best-sellers' ||
                            buttonLink.startsWith('/shop?category=')
                          ) {
                            setButtonLink('');
                          }
                        } else {
                          setButtonLink(val);
                        }
                      }}
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer"
                    >
                      <option value="none">🚫 None (Non-clickable Banner)</option>
                      <option value="/shop">🛒 All Products (Shop Page)</option>
                      <option value="/shop?flashSale=true">⚡ Flash Sale Page</option>
                      <option value="/top-trending">🔥 Top Trending Page</option>
                      <option value="/best-sellers">🏆 Best Sellers Page</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={`/shop?category=${cat.slug}`}>
                          📂 Category: {cat.name}
                        </option>
                      ))}
                      <option value="custom">🔗 Custom Link URL</option>
                    </select>

                    <input
                      type="text"
                      placeholder="URL (or 'none' for non-clickable)"
                      value={buttonLink}
                      onChange={(e) => setButtonLink(e.target.value)}
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all placeholder:text-slate-400"
                    />
                  </div>
                </div>

                {/* Display Order & Active Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Display Order
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={displayOrder}
                      onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 1)}
                      className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Active Status
                    </label>
                    <div className="flex items-center justify-between px-3.5 h-10 bg-white border border-slate-200 rounded-xl">
                      <span className="text-xs font-medium text-slate-700">
                        {isActive ? 'Active on Store' : 'Hidden from Store'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsActive(!isActive)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer shrink-0 ${isActive ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-slate-300'
                          }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${isActive ? 'translate-x-4.5' : 'translate-x-0.5'
                            }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form Buttons Footer */}
              <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 bg-white flex items-center justify-end gap-2.5 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSaving || uploading || uploadingMobile}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-xs transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{isSaving ? 'Saving...' : editingBanner ? 'Save Changes' : 'Publish Banner'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG (BAN-11) */}
      <AdminConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deletingId) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Hero Banner?"
        message={`Are you sure you want to permanently remove "${deleteTarget?.title || 'Untitled Banner'}" from your storefront slider?`}
        confirmText="Delete Banner"
        cancelText="Cancel"
        variant="danger"
        isLoading={Boolean(deletingId)}
      />
    </div>
  );
};
