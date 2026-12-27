import React, { useState, useEffect, useMemo } from 'react';
import { useShop } from '../../context/ShopContext';
import { CustomerReviewImage, Review, ReviewSettings } from '../../types';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { uploadImageToCdn } from '../../utils/imageUpload';
import {
  DEFAULT_REVIEW_SETTINGS,
  escapeReviewCsvCell,
  isSafeReviewImageUrl,
  sortCustomerReviewsByOrder,
  validateCustomerReviewImagePayload,
  validateProductReviewPayload,
  validateReviewReplyPayload,
  validateReviewSettingsPayload,
} from '../../utils/reviewValidation';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  Edit,
  Check,
  X,
  Upload,
  Eye,
  ArrowUpDown,
  MessageSquare,
  ShieldCheck,
  Star,
  CheckCircle2,
  Clock,
  XCircle,
  Search,
  Package,
  Download,
  Sliders,
  CornerDownRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Phone,
  Mail,
  Loader2,
  GripVertical,
} from 'lucide-react';

export interface ReviewImageManagerProps {
  initialSection?: 'product-reviews' | 'storefront-images';
  initialReviewId?: string | null;
  onClearInitialReviewId?: () => void;
}

const REVIEWS_PAGE_SIZE = 20;

export const ReviewImageManager: React.FC<ReviewImageManagerProps> = ({
  initialSection = 'product-reviews',
  initialReviewId,
  onClearInitialReviewId,
}) => {
  const {
    customerReviews,
    addCustomerReview,
    updateCustomerReview,
    reorderCustomerReviews,
    deleteCustomerReview,
    reviews,
    addReview,
    updateReview,
    updateReviewStatus,
    deleteReview,
    replyToReview,
    products,
    showToast,
    can,
  } = useShop();

  // Active Admin Sub-Tab: 'product-reviews' vs 'storefront-images' (controlled via Admin sidebar)
  const activeReviewSection = initialSection;

  // --- PRODUCT REVIEWS STATE ---
  const [reviewFilterStatus, setReviewFilterStatus] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All');
  const [reviewSearchQuery, setReviewSearchQuery] = useState('');
  const [selectedProductFilter, setSelectedProductFilter] = useState<string>('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [failedCardImages, setFailedCardImages] = useState<Record<string, boolean>>({});
  const [modalImageError, setModalImageError] = useState(false);

  // Auto-filter or jump to review once when navigated from notification, then clear initialReviewId
  useEffect(() => {
    if (!initialReviewId || !reviews || reviews.length === 0) return;
    const match = reviews.find(
      (r) => !r.isDeleted && (r.id === initialReviewId || r.id.toLowerCase() === initialReviewId.toLowerCase())
    );
    if (match) {
      setReviewFilterStatus('All');
      setSelectedProductFilter('All');
      setReviewSearchQuery(match.userName || '');
    }
    onClearInitialReviewId?.();
  }, [initialReviewId, reviews, onClearInitialReviewId]);

  // Product Review Modal (Add / Edit)
  const [isProductReviewModalOpen, setIsProductReviewModalOpen] = useState(false);
  const [editingProductReview, setEditingProductReview] = useState<Review | null>(null);
  const [prProductId, setPrProductId] = useState('');
  const [prUserName, setPrUserName] = useState('');
  const [prRating, setPrRating] = useState(5);
  const [prComment, setPrComment] = useState('');
  const [prVerified, setPrVerified] = useState(true);
  const [prStatus, setPrStatus] = useState<'Approved' | 'Pending' | 'Rejected'>('Approved');

  // Shop Reply Modal
  const [isReplyModalOpen, setIsReplyModalOpen] = useState(false);
  const [replyTargetReview, setReplyTargetReview] = useState<Review | null>(null);
  const [replyText, setReplyText] = useState('');

  // Moderation Settings
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [reviewSettings, setReviewSettings] = useState<ReviewSettings>(DEFAULT_REVIEW_SETTINGS);
  const [bannedWordsInput, setBannedWordsInput] = useState((DEFAULT_REVIEW_SETTINGS.bannedWords || []).join(', '));

  // --- STOREFRONT IMAGES STATE ---
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [editingImageReview, setEditingImageReview] = useState<CustomerReviewImage | null>(null);
  const [imgTitle, setImgTitle] = useState('');
  const [imgUrl, setImgUrl] = useState('');
  const [imgDisplayOrder, setImgDisplayOrder] = useState<string>('1');
  const [imgIsActive, setImgIsActive] = useState(true);
  const [draggedImageId, setDraggedImageId] = useState<string | null>(null);
  const [dragOverImageId, setDragOverImageId] = useState<string | null>(null);
  const [isReorderingImages, setIsReorderingImages] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('Preparing image...');
  const [uploadingFileMeta, setUploadingFileMeta] = useState<{ name: string; sizeLabel: string } | null>(null);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [isSavingProductReview, setIsSavingProductReview] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [togglingImageId, setTogglingImageId] = useState<string | null>(null);
  const [previewLightbox, setPreviewLightbox] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'product-review' | 'image-review';
    id: string;
    title: string;
    message: string;
  } | null>(null);
  const [isDeletingConfirm, setIsDeletingConfirm] = useState(false);

  const getBdTodayDate = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

  // Filtered Product Reviews
  const filteredProductReviews = useMemo(() => {
    return (reviews || []).filter((r) => {
      if (r.isDeleted) return false;
      if (reviewFilterStatus !== 'All' && r.status !== reviewFilterStatus) return false;
      if (selectedProductFilter !== 'All' && r.productId !== selectedProductFilter) return false;
      if (reviewSearchQuery.trim()) {
        const q = reviewSearchQuery.toLowerCase();
        const matchedProduct = products.find((p) => p.id === r.productId || p.slug === r.productId);
        const pName = matchedProduct ? matchedProduct.name.toLowerCase() : '';
        const uName = (r.userName || '').toLowerCase();
        const uPhone = (r.userPhone || '').toLowerCase();
        const comm = (r.comment || '').toLowerCase();
        return uName.includes(q) || comm.includes(q) || pName.includes(q) || uPhone.includes(q);
      }
      return true;
    });
  }, [reviews, reviewFilterStatus, selectedProductFilter, reviewSearchQuery, products]);

  useEffect(() => {
    setCurrentPage(1);
  }, [reviewFilterStatus, selectedProductFilter, reviewSearchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredProductReviews.length / REVIEWS_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProductReviews = useMemo(() => {
    const start = (safePage - 1) * REVIEWS_PAGE_SIZE;
    return filteredProductReviews.slice(start, start + REVIEWS_PAGE_SIZE);
  }, [filteredProductReviews, safePage]);

  const pendingCount = (reviews || []).filter((r) => !r.isDeleted && r.status === 'Pending').length;

  React.useEffect(() => {
    if (!can('reviews', 'view')) return;
    fetch(getApiUrl('/api/reviews/settings'), {
      headers: getAdminAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setReviewSettings(data);
          setBannedWordsInput((data.bannedWords || []).join(', '));
        }
      })
      .catch(() => {});
  }, [can]);

  const handleSaveReviewSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingSettings) return;
    if (!can('reviews', 'edit')) {
      showToast('You do not have permission to update review moderation rules.', 'error');
      return;
    }
    const banned = bannedWordsInput
      .split(',')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);
    const candidate = { ...reviewSettings, bannedWords: banned };
    const validation = validateReviewSettingsPayload(candidate, reviewSettings);
    if (!validation.valid || !validation.data) {
      showToast(validation.error || 'Invalid moderation settings.', 'error');
      return;
    }

    setIsSavingSettings(true);
    try {
      const res = await fetch(getApiUrl('/api/reviews/settings'), {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(validation.data),
      });
      if (res.ok) {
        setReviewSettings(validation.data);
        setBannedWordsInput((validation.data.bannedWords || []).join(', '));
        showToast('Review moderation settings saved!', 'success');
        setIsSettingsOpen(false);
      } else {
        const errBody = await res.json().catch(() => null);
        showToast(errBody?.error || 'Failed to save review settings', 'error');
      }
    } catch {
      showToast('Error saving review settings', 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleModerateStatus = async (id: string, status: 'Approved' | 'Pending' | 'Rejected') => {
    if (!can('reviews', 'edit') || updatingStatusId === id) return;
    setUpdatingStatusId(id);
    try {
      await updateReviewStatus(id, status);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const openReplyModal = (rev: Review) => {
    if (!can('reviews', 'edit')) return;
    setReplyTargetReview(rev);
    setReplyText(rev.shopReply || '');
    setIsReplyModalOpen(true);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTargetReview || isSendingReply) return;
    if (!can('reviews', 'edit')) {
      showToast('You do not have permission to reply to reviews.', 'error');
      return;
    }
    const validation = validateReviewReplyPayload({ reply: replyText });
    if (!validation.valid) {
      showToast(validation.error || 'Invalid reply text.', 'error');
      return;
    }
    setIsSendingReply(true);
    try {
      const ok = await replyToReview(replyTargetReview.id, validation.reply || '');
      if (ok) {
        setIsReplyModalOpen(false);
      }
    } finally {
      setIsSendingReply(false);
    }
  };

  const exportReviewsCsv = () => {
    if (!can('reviews', 'export')) {
      showToast('You do not have permission to export reviews.', 'error');
      return;
    }
    if (filteredProductReviews.length === 0) {
      showToast('No reviews to export.', 'info');
      return;
    }
    const headers = ['ID', 'Product ID', 'Customer Name', 'Rating', 'Comment', 'Verified', 'Status', 'Date', 'Shop Reply'];
    const rows = filteredProductReviews.map((r) => [
      escapeReviewCsvCell(r.id),
      escapeReviewCsvCell(r.productId),
      escapeReviewCsvCell(r.userName || ''),
      r.rating,
      escapeReviewCsvCell(r.comment || ''),
      r.verifiedPurchase ? 'Yes' : 'No',
      escapeReviewCsvCell(r.status),
      escapeReviewCsvCell(r.date),
      escapeReviewCsvCell(r.shopReply || ''),
    ]);
    const csvLines = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uniqdrop_reviews_${getBdTodayDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredProductReviews.length} review${filteredProductReviews.length === 1 ? '' : 's'} to CSV.`, 'success');
  };

  // --- PRODUCT REVIEWS HANDLERS ---
  const openAddProductReviewModal = () => {
    if (!can('reviews', 'create')) {
      showToast('You do not have permission to create reviews.', 'error');
      return;
    }
    setEditingProductReview(null);
    setPrProductId(products[0]?.id || '');
    setPrUserName('');
    setPrRating(5);
    setPrComment('');
    setPrVerified(true);
    setPrStatus('Approved');
    setIsProductReviewModalOpen(true);
  };

  const openEditProductReviewModal = (rev: Review) => {
    if (!can('reviews', 'edit')) {
      showToast('You do not have permission to edit reviews.', 'error');
      return;
    }
    setEditingProductReview(rev);
    setPrProductId(rev.productId || products[0]?.id || '');
    setPrUserName(rev.userName || '');
    setPrRating(rev.rating || 5);
    setPrComment(rev.comment || '');
    setPrVerified(rev.verifiedPurchase !== false);
    setPrStatus(rev.status || 'Approved');
    setIsProductReviewModalOpen(true);
  };

  const handleSaveProductReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProductReview) return;
    if (!can('reviews', editingProductReview ? 'edit' : 'create')) {
      showToast('You do not have permission to save this review.', 'error');
      return;
    }

    const payload: Partial<Review> = {
      productId: prProductId,
      userName: prUserName.trim(),
      rating: Number(prRating),
      comment: prComment.trim(),
      verifiedPurchase: prVerified,
      status: prStatus,
      date: editingProductReview?.date || getBdTodayDate(),
    };

    const validation = validateProductReviewPayload(payload, {
      mode: editingProductReview ? 'update' : 'create',
      isAdmin: true,
      existingReview: editingProductReview || undefined,
    });
    if (!validation.valid) {
      showToast(validation.error || 'Please check review fields.', 'warning');
      return;
    }

    setIsSavingProductReview(true);
    try {
      const ok = editingProductReview
        ? await updateReview(editingProductReview.id, payload)
        : Boolean(await addReview(payload, { asAdmin: true }));
      if (ok) {
        setIsProductReviewModalOpen(false);
      }
    } finally {
      setIsSavingProductReview(false);
    }
  };

  const handleDeleteProductReview = (id: string, name?: string) => {
    if (!can('reviews', 'delete')) return;
    setConfirmDelete({
      type: 'product-review',
      id,
      title: 'Delete Customer Review?',
      message: name
        ? `Are you sure you want to delete the review by "${name}"? This action cannot be undone.`
        : 'Are you sure you want to delete this customer review? This action cannot be undone.',
    });
  };

  // --- STOREFRONT IMAGES HANDLERS ---
  const activeImageReviews = useMemo(
    () => (customerReviews || []).filter((r) => r && !r.isDeleted),
    [customerReviews]
  );

  const sortedImageReviews = useMemo(
    () => sortCustomerReviewsByOrder(activeImageReviews),
    [activeImageReviews]
  );

  const openAddImageModal = () => {
    if (!can('reviews', 'create')) {
      showToast('You do not have permission to upload review images.', 'error');
      return;
    }
    setEditingImageReview(null);
    setImgTitle('');
    setImgUrl('');
    setModalImageError(false);
    setImgDisplayOrder(String(sortedImageReviews.length + 1));
    setImgIsActive(true);
    setIsImageModalOpen(true);
  };

  const openEditImageModal = (review: CustomerReviewImage) => {
    if (!can('reviews', 'edit')) {
      showToast('You do not have permission to edit review images.', 'error');
      return;
    }
    const visualPosition = sortedImageReviews.findIndex((r) => r.id === review.id) + 1;
    setEditingImageReview(review);
    setImgTitle(review.title || '');
    setImgUrl(review.image || '');
    setModalImageError(false);
    setImgDisplayOrder(String(Math.max(1, Number(review.displayOrder) || visualPosition || 1)));
    setImgIsActive(review.isActive !== false);
    setIsImageModalOpen(true);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please upload a valid image file (PNG, JPG, WebP)', 'error');
      e.target.value = '';
      return;
    }

    setUploading(true);
    setUploadProgress(5);
    setUploadStage('Preparing image...');
    setUploadingFileMeta({ name: file.name, sizeLabel: formatFileSize(file.size) });

    try {
      const url = await uploadImageToCdn(
        file,
        'uniqdrop_reviews',
        (pct, stage) => {
          setUploadProgress(pct);
          if (stage) setUploadStage(stage);
        },
        { strictCdn: true }
      );
      if (!url || !isSafeReviewImageUrl(url)) {
        throw new Error('CDN returned an invalid image URL.');
      }
      setUploadProgress(100);
      setUploadStage('Upload complete!');
      await new Promise((r) => setTimeout(r, 220));
      setImgUrl(url);
      setModalImageError(false);
      showToast('Review photo uploaded to CDN!', 'success');
    } catch (err: any) {
      console.error('Error uploading review image:', err);
      showToast(err?.message || 'Failed to upload image to Cloud CDN', 'error');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadingFileMeta(null);
      e.target.value = '';
    }
  };

  const handleSaveImageReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingImage || uploading) return;
    if (!can('reviews', editingImageReview ? 'edit' : 'create')) {
      showToast('You do not have permission to save review images.', 'error');
      return;
    }

    const parsedOrder = Number(imgDisplayOrder);
    if (!imgDisplayOrder.trim() || !Number.isFinite(parsedOrder) || parsedOrder < 1) {
      showToast('Please enter a valid display order number (1 or greater).', 'warning');
      return;
    }

    const payload: Partial<CustomerReviewImage> = {
      image: imgUrl.trim(),
      title: imgTitle.trim() || 'Customer Review',
      displayOrder: Math.max(1, Math.round(parsedOrder)),
      isActive: imgIsActive,
    };

    const validation = validateCustomerReviewImagePayload(payload, {
      mode: editingImageReview ? 'update' : 'create',
      existing: editingImageReview || undefined,
    });
    if (!validation.valid) {
      showToast(validation.error || 'Please provide a valid review image URL.', 'error');
      return;
    }

    setIsSavingImage(true);
    try {
      if (editingImageReview) {
        const ok = await updateCustomerReview(editingImageReview.id, payload);
        if (ok) {
          setFailedCardImages((prev) => {
            const next = { ...prev };
            delete next[editingImageReview.id];
            return next;
          });
          setIsImageModalOpen(false);
        }
      } else {
        const created = await addCustomerReview(payload);
        if (created) setIsImageModalOpen(false);
      }
    } finally {
      setIsSavingImage(false);
    }
  };

  const handleDeleteImageReview = (id: string) => {
    if (!can('reviews', 'delete')) return;
    setConfirmDelete({
      type: 'image-review',
      id,
      title: 'Delete Review Image?',
      message: 'Are you sure you want to remove this customer review screenshot from the homepage showcase?',
    });
  };

  const executeConfirmDelete = async () => {
    if (!confirmDelete || isDeletingConfirm) return;
    setIsDeletingConfirm(true);
    try {
      if (confirmDelete.type === 'product-review') {
        await deleteReview(confirmDelete.id);
      } else {
        await deleteCustomerReview(confirmDelete.id);
      }
      setConfirmDelete(null);
    } finally {
      setIsDeletingConfirm(false);
    }
  };

  const toggleImageActive = async (review: CustomerReviewImage) => {
    if (!can('reviews', 'edit') || togglingImageId || isReorderingImages) return;
    setTogglingImageId(review.id);
    try {
      await updateCustomerReview(review.id, { isActive: !(review.isActive !== false) });
    } finally {
      setTogglingImageId(null);
    }
  };

  const handleMoveImageReview = async (id: string, direction: 'prev' | 'next') => {
    if (!can('reviews', 'edit') || isReorderingImages) return;
    const fromIndex = sortedImageReviews.findIndex((r) => r.id === id);
    if (fromIndex === -1) return;
    const toIndex = direction === 'prev' ? fromIndex - 1 : fromIndex + 1;
    if (toIndex < 0 || toIndex >= sortedImageReviews.length) return;

    const reordered = [...sortedImageReviews];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    setIsReorderingImages(true);
    try {
      await reorderCustomerReviews(
        reordered.map((r, idx) => ({ id: r.id, displayOrder: idx + 1 }))
      );
    } finally {
      setIsReorderingImages(false);
    }
  };

  const handleImageDragStart = (e: React.DragEvent, id: string) => {
    if (!can('reviews', 'edit') || isReorderingImages) {
      e.preventDefault();
      return;
    }
    setDraggedImageId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleImageDragOver = (e: React.DragEvent, targetId: string) => {
    if (!can('reviews', 'edit') || isReorderingImages || !draggedImageId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (targetId !== draggedImageId && dragOverImageId !== targetId) {
      setDragOverImageId(targetId);
    }
  };

  const handleImageDragEnd = () => {
    setDraggedImageId(null);
    setDragOverImageId(null);
  };

  const handleImageDrop = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = draggedImageId || e.dataTransfer.getData('text/plain');
    setDraggedImageId(null);
    setDragOverImageId(null);
    if (!can('reviews', 'edit') || isReorderingImages || !sourceId || sourceId === targetId) {
      return;
    }

    const fromIndex = sortedImageReviews.findIndex((r) => r.id === sourceId);
    const toIndex = sortedImageReviews.findIndex((r) => r.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const reordered = [...sortedImageReviews];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    setIsReorderingImages(true);
    try {
      await reorderCustomerReviews(
        reordered.map((r, idx) => ({ id: r.id, displayOrder: idx + 1 }))
      );
    } finally {
      setIsReorderingImages(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className={`bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex justify-between gap-3 sm:gap-4 ${
        activeReviewSection === 'product-reviews'
          ? 'flex-col sm:flex-row sm:items-center'
          : 'flex-row items-center'
      }`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center font-bold shadow-none shrink-0 ${
            activeReviewSection === 'product-reviews'
              ? 'bg-amber-50 text-amber-500'
              : 'bg-blue-50 text-blue-600'
          }`}>
            {activeReviewSection === 'product-reviews' ? (
              <Star className="w-4.5 h-4.5 sm:w-5 sm:h-5 fill-amber-400" />
            ) : (
              <ImageIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            )}
          </div>
          <div className="min-w-0">
            {activeReviewSection === 'product-reviews' ? (
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                  Product Reviews
                </h1>
                {pendingCount > 0 && (
                  <span className="bg-amber-100 text-amber-800 text-xs font-semibold px-2.5 py-0.5 rounded-full animate-pulse flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {pendingCount} Pending Approval
                  </span>
                )}
              </div>
            ) : (
              <h1 className="text-sm sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight sm:leading-snug">
                <span className="block sm:inline">Homepage</span>{' '}
                <span className="block sm:inline">Reviews</span>
              </h1>
            )}
          </div>
        </div>

        {/* Action Button depending on active section */}
        {activeReviewSection === 'product-reviews' ? (
          <div className="flex items-center gap-2 w-full sm:w-auto self-start sm:self-auto flex-wrap">
            {can('reviews', 'export') && (
              <button
                type="button"
                onClick={exportReviewsCsv}
                className="inline-flex items-center justify-center gap-2 min-w-[110px] px-[15px] py-[9px] border border-slate-200 hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] text-slate-700 rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
                title="Export Reviews to CSV"
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span>Export CSV</span>
              </button>
            )}
            {can('reviews', 'edit') && (
              <button
                type="button"
                onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                className={`inline-flex items-center justify-center gap-2 min-w-[100px] px-[15px] py-[9px] rounded-xl font-semibold text-[13px] sm:text-sm transition-all border cursor-pointer whitespace-nowrap shrink-0 ${
                  isSettingsOpen
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                }`}
                title="Moderation Rules & Profanity Filter"
              >
                <Sliders className="w-4 h-4 text-slate-500" />
                <span>Rules</span>
              </button>
            )}
            {can('reviews', 'create') && (
              <button
                type="button"
                onClick={openAddProductReviewModal}
                className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
              >
                <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                  <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                </span>
                <span className="inline-flex items-center leading-none">Add Review</span>
              </button>
            )}
          </div>
        ) : (
          can('reviews', 'create') && (
            <button
              type="button"
              onClick={openAddImageModal}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Upload Review</span>
            </button>
          )
        )}
      </div>

      {/* SECTION 1: PRODUCT PAGE REVIEWS */}
      {activeReviewSection === 'product-reviews' && (
        <div className="space-y-4">
          {/* Moderation Settings Collapsible Card */}
          {isSettingsOpen && (
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-none space-y-4 animate-fade-in">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 text-base sm:text-lg text-[16px] sm:text-[18px] font-bold text-slate-900">
                  <Sliders className="w-4.5 h-4.5 text-blue-600" />
                  <span>Review Moderation & Profanity Rules</span>
                </div>
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>

              <form onSubmit={handleSaveReviewSettings} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2.5 p-3 sm:p-3.5 bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewSettings.autoApprove}
                      onChange={(e) => setReviewSettings({ ...reviewSettings, autoApprove: e.target.checked })}
                      className="rounded text-blue-600 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <span className="text-sm text-[14px] font-semibold text-slate-900 block">Auto-Approve Reviews</span>
                      <span className="text-xs text-[12px] text-slate-500 font-normal">Publish reviews immediately if clean</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 sm:p-3.5 bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewSettings.requireVerifiedPurchase}
                      onChange={(e) => setReviewSettings({ ...reviewSettings, requireVerifiedPurchase: e.target.checked })}
                      className="rounded text-blue-600 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <span className="text-sm text-[14px] font-semibold text-slate-900 block">Require Verified Purchase</span>
                      <span className="text-xs text-[12px] text-slate-500 font-normal">Only past buyers can submit reviews</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 sm:p-3.5 bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewSettings.profanityFilterEnabled}
                      onChange={(e) => setReviewSettings({ ...reviewSettings, profanityFilterEnabled: e.target.checked })}
                      className="rounded text-blue-600 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <span className="text-sm text-[14px] font-semibold text-slate-900 block">Profanity Filter</span>
                      <span className="text-xs text-[12px] text-slate-500 font-normal">Auto-reject flagged or abusive words</span>
                    </div>
                  </label>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                    Banned Words List (Comma separated)
                  </label>
                  <input
                    type="text"
                    value={bannedWordsInput}
                    onChange={(e) => setBannedWordsInput(e.target.value)}
                    placeholder="e.g. fake, scam, fraud, cheat, butpar, bastard"
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 disabled:opacity-60 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    {isSavingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSavingSettings ? 'Saving...' : 'Save Moderation Rules'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Filters & Search Bar */}
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-none flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={reviewSearchQuery}
                onChange={(e) => setReviewSearchQuery(e.target.value)}
                placeholder="Search reviews by customer name, product, or keyword..."
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-10 pr-4 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
            </div>

            {/* Status Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setReviewFilterStatus(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs text-[12px] font-semibold transition-all cursor-pointer shrink-0 ${
                    reviewFilterStatus === st
                      ? st === 'Pending'
                        ? 'bg-amber-500 text-white'
                        : st === 'Approved'
                        ? 'bg-emerald-600 text-white'
                        : st === 'Rejected'
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st === 'Pending' && pendingCount > 0 ? `${st} (${pendingCount})` : st}
                </button>
              ))}
            </div>

            {/* Product Selector Filter */}
            <div className="w-full md:w-60 relative">
              <select
                value={selectedProductFilter}
                onChange={(e) => setSelectedProductFilter(e.target.value)}
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 appearance-none focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer pr-10"
              >
                <option value="All">All Products</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name.length > 30 ? `${p.name.slice(0, 30)}...` : p.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Product Reviews List */}
          {filteredProductReviews.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h3 className="text-base sm:text-lg text-[16px] sm:text-[18px] font-bold text-slate-900">No Product Reviews Found</h3>
              <p className="text-xs sm:text-sm text-[12px] sm:text-[14px] text-slate-500 max-w-md mx-auto">
                {reviewFilterStatus !== 'All'
                  ? `No reviews with status "${reviewFilterStatus}".`
                  : 'Customer reviews submitted on product detail pages will appear here for approval.'}
              </p>
              {can('reviews', 'create') && (
                <button
                  type="button"
                  onClick={openAddProductReviewModal}
                  className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-[13px] sm:text-sm font-semibold rounded-xl transition-all cursor-pointer"
                >
                  Add Manual Review
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-none">
              <div className="divide-y divide-slate-100">
              {paginatedProductReviews.map((rev) => {
                const targetProduct = products.find(
                  (p) => p.id === rev.productId || p.slug === rev.productId
                );
                const safePhotos = Array.isArray(rev.photos)
                  ? rev.photos.filter((u) => isSafeReviewImageUrl(u))
                  : [];

                return (
                  <div
                    key={rev.id}
                    className={`p-3.5 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 sm:gap-4 transition-colors ${
                      rev.status === 'Pending' ? 'bg-amber-50/40' : 'hover:bg-slate-50/50'
                    }`}
                  >
                    {/* Review Content */}
                    <div className="space-y-2 flex-1">
                      {/* Product Header & Status Badge */}
                      <div className="flex flex-wrap items-center gap-2">
                        {targetProduct && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 rounded-lg text-xs font-semibold text-slate-800">
                            <Package className="w-3.5 h-3.5 text-blue-600" />
                            <span className="truncate max-w-xs">{targetProduct.name}</span>
                          </div>
                        )}

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs text-[12px] font-semibold ${
                            rev.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : rev.status === 'Pending'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-rose-100 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {rev.status === 'Approved' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                          {rev.status === 'Pending' && <Clock className="w-3 h-3 text-amber-600" />}
                          {rev.status === 'Rejected' && <XCircle className="w-3 h-3 text-rose-600" />}
                          <span>{rev.status}</span>
                        </span>

                        <span className="text-xs text-[12px] text-slate-400 font-medium">{rev.date}</span>
                      </div>

                      {/* Customer Name & Stars */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-[14px] font-bold text-slate-900">{rev.userName}</span>
                        {rev.verifiedPurchase && (
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-xs text-[11px] font-semibold rounded-md border border-emerald-200">
                            Verified Buyer
                          </span>
                        )}
                        <div className="flex items-center gap-0.5 text-amber-400 ml-1">
                          {[...Array(Math.min(5, Math.max(1, rev.rating || 5)))].map((_, i) => (
                            <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                          ))}
                        </div>
                        {rev.userPhone && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {rev.userPhone}
                          </span>
                        )}
                        {rev.userEmail && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                            <Mail className="w-3 h-3 text-slate-400" />
                            {rev.userEmail}
                          </span>
                        )}
                      </div>

                      {/* Comment */}
                      <p className="text-sm text-[14px] text-slate-800 leading-relaxed bg-slate-50/70 p-3 rounded-xl border border-slate-200/60 max-w-xl break-words">
                        "{rev.comment}"
                      </p>

                      {/* Customer Uploaded Photos */}
                      {safePhotos.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {safePhotos.map((photoUrl, pIdx) => (
                            <button
                              key={`${rev.id}-photo-${pIdx}`}
                              type="button"
                              onClick={() => setPreviewLightbox(photoUrl)}
                              className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 hover:border-blue-400 bg-white cursor-pointer transition-colors"
                              title="Inspect customer photo"
                            >
                              <img
                                src={photoUrl}
                                alt={`Review attachment ${pIdx + 1}`}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Official Store Reply */}
                      {rev.shopReply && (
                        <div className="bg-blue-50/70 border border-blue-200/70 rounded-xl p-3 text-xs sm:text-sm mt-2 flex items-start gap-2.5 max-w-xl break-words">
                          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <div className="flex items-center justify-between font-semibold text-xs text-[12px] text-blue-800 mb-0.5">
                              <span>Official Store Reply</span>
                              {rev.repliedAt && (
                                <span className="text-xs text-[11px] text-blue-500 font-normal">
                                  {new Date(rev.repliedAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-[14px] text-blue-950 font-medium">{rev.shopReply}</p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 self-end md:self-center shrink-0">
                      {can('reviews', 'edit') && rev.status !== 'Approved' && (
                        <button
                          type="button"
                          disabled={updatingStatusId === rev.id}
                          onClick={() => handleModerateStatus(rev.id, 'Approved')}
                          className="h-8 sm:h-9 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 active:scale-[0.98] text-white rounded-xl text-xs text-[12px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                          title="Approve Review"
                        >
                          {updatingStatusId === rev.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Approve</span>
                        </button>
                      )}

                      {can('reviews', 'edit') && rev.status !== 'Rejected' && (
                        <button
                          type="button"
                          disabled={updatingStatusId === rev.id}
                          onClick={() => handleModerateStatus(rev.id, 'Rejected')}
                          className="h-8 sm:h-9 px-3 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 active:scale-[0.98] border border-rose-200/60 text-rose-700 rounded-xl text-xs text-[12px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                          title="Reject Review"
                        >
                          {updatingStatusId === rev.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <X className="w-3.5 h-3.5" />
                          )}
                          <span>Reject</span>
                        </button>
                      )}

                      {can('reviews', 'edit') && (
                        <button
                          onClick={() => openReplyModal(rev)}
                          className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                            rev.shopReply
                              ? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                              : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100'
                          }`}
                          title={rev.shopReply ? 'Edit Shop Reply' : 'Add Official Shop Reply'}
                        >
                          <CornerDownRight className="w-4 h-4" />
                        </button>
                      )}

                      {can('reviews', 'edit') && (
                        <button
                          onClick={() => openEditProductReviewModal(rev)}
                          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer"
                          title="Edit Review"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}

                      {can('reviews', 'delete') && (
                        <button
                          onClick={() => handleDeleteProductReview(rev.id, rev.userName)}
                          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-slate-100 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                          title="Delete Review"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>

              {filteredProductReviews.length > REVIEWS_PAGE_SIZE && (
                <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="font-medium">
                    Showing {(safePage - 1) * REVIEWS_PAGE_SIZE + 1}–{Math.min(safePage * REVIEWS_PAGE_SIZE, filteredProductReviews.length)} of{' '}
                    {filteredProductReviews.length} reviews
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
          )}
        </div>
      )}

      {/* SECTION 2: STOREFRONT HOMEPAGE REVIEW IMAGES */}
      {activeReviewSection === 'storefront-images' && (
        <div className="space-y-4">
          {sortedImageReviews.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-12 text-center space-y-3 sm:space-y-4">
              <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
                <ImageIcon className="w-8 h-8" />
              </div>
              <h3 className="text-base sm:text-lg text-[16px] sm:text-[18px] font-bold text-slate-900">No Review Images Uploaded Yet</h3>
              <p className="text-xs sm:text-sm text-[12px] sm:text-[14px] text-slate-500 max-w-md mx-auto">
                Upload customer review screenshots to show in the homepage Real Customer Review showcase.
              </p>
              {can('reviews', 'create') && (
                <button
                  onClick={openAddImageModal}
                  className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-[13px] sm:text-sm rounded-xl transition-all cursor-pointer"
                >
                  Upload First Review Image
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {can('reviews', 'edit') && sortedImageReviews.length > 1 && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-600">
                  <div className="flex items-center gap-2 min-w-0">
                    <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="font-medium truncate">
                      Drag cards or use the left/right arrows to change homepage display order.
                    </span>
                  </div>
                  {isReorderingImages && (
                    <span className="inline-flex items-center gap-1.5 text-blue-600 font-semibold shrink-0">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving order...</span>
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-4">
                {sortedImageReviews.map((review, index) => (
                  <div
                    key={review.id}
                    draggable={can('reviews', 'edit') && !isReorderingImages && sortedImageReviews.length > 1}
                    onDragStart={(e) => handleImageDragStart(e, review.id)}
                    onDragOver={(e) => handleImageDragOver(e, review.id)}
                    onDragLeave={() => {
                      if (dragOverImageId === review.id) setDragOverImageId(null);
                    }}
                    onDragEnd={handleImageDragEnd}
                    onDrop={(e) => handleImageDrop(e, review.id)}
                    className={`bg-white rounded-2xl border transition-all duration-200 overflow-hidden shadow-none hover:shadow-md flex flex-col justify-between ${
                      can('reviews', 'edit') && !isReorderingImages && sortedImageReviews.length > 1
                        ? 'cursor-grab active:cursor-grabbing'
                        : ''
                    } ${
                      draggedImageId === review.id
                        ? 'opacity-45 border-dashed border-blue-500 scale-[0.98]'
                        : dragOverImageId === review.id
                          ? 'border-blue-500 ring-2 ring-blue-500/25'
                          : 'border-slate-200/80 hover:border-slate-300'
                    } ${review.isActive !== false ? '' : 'opacity-60'}`}
                  >
                    {/* Card Image */}
                    <div className="relative aspect-[4/5] bg-slate-100 rounded-t-2xl overflow-hidden group">
                      {!failedCardImages[review.id] && isSafeReviewImageUrl(review.image) ? (
                        <img
                          src={review.image}
                          alt={review.title || 'Customer Review'}
                          onError={() =>
                            setFailedCardImages((prev) => ({ ...prev, [review.id]: true }))
                          }
                          className="w-full h-full object-cover rounded-t-2xl group-hover:scale-105 transition-transform duration-300 pointer-events-none select-none"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400 p-4 text-center">
                          <ImageIcon className="w-8 h-8 text-slate-300" />
                          <span className="text-[11px] font-medium">Image unavailable</span>
                        </div>
                      )}

                      {/* Active Status Badge */}
                      <div className="absolute top-2.5 left-2.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs ${
                            review.isActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-700 text-slate-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              review.isActive ? 'bg-white' : 'bg-slate-400'
                            }`}
                          />
                          {review.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </div>

                      {/* Order Badge */}
                      <div className="absolute top-2.5 right-2.5 bg-black/65 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                        {can('reviews', 'edit') && sortedImageReviews.length > 1 ? (
                          <GripVertical className="w-3 h-3 opacity-85" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3" />
                        )}
                        <span>#{review.displayOrder || index + 1}</span>
                      </div>

                      {/* Zoom Overlay */}
                      <button
                        type="button"
                        onClick={() => setPreviewLightbox(review.image)}
                        className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1.5 text-white font-semibold text-xs transition-opacity cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Inspect Image</span>
                      </button>
                    </div>

                    {/* Card Footer Actions */}
                    <div className="p-3 sm:p-3.5 space-y-2.5 bg-slate-50/60 border-t border-slate-100 rounded-b-2xl">
                      <div className="truncate min-w-0">
                        <h4 className="text-sm text-[14px] font-bold text-slate-900 truncate">
                          {review.title || 'Customer Review'}
                        </h4>
                        <span className="text-xs text-[12px] text-slate-500 block">
                          Order: #{review.displayOrder || index + 1}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-200/70">
                        {can('reviews', 'edit') && sortedImageReviews.length > 1 ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={index === 0 || isReorderingImages}
                              onClick={() => handleMoveImageReview(review.id, 'prev')}
                              className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Move earlier"
                              aria-label="Move review card earlier"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={index === sortedImageReviews.length - 1 || isReorderingImages}
                              onClick={() => handleMoveImageReview(review.id, 'next')}
                              className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Move later"
                              aria-label="Move review card later"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div />
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          {can('reviews', 'edit') && (
                            <button
                              type="button"
                              disabled={togglingImageId === review.id || isReorderingImages}
                              onClick={() => toggleImageActive(review)}
                              className={`w-8 h-8 flex items-center justify-center rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                                review.isActive !== false
                                  ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                                  : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                              }`}
                              title={review.isActive !== false ? 'Disable review' : 'Enable review'}
                            >
                              {togglingImageId === review.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : review.isActive !== false ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <X className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}

                          {can('reviews', 'edit') && (
                            <button
                              type="button"
                              disabled={isReorderingImages}
                              onClick={() => openEditImageModal(review)}
                              className="w-8 h-8 flex items-center justify-center rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 disabled:opacity-60 transition-colors cursor-pointer"
                              title="Edit review image"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {can('reviews', 'delete') && (
                            <button
                              type="button"
                              disabled={isReorderingImages}
                              onClick={() => handleDeleteImageReview(review.id)}
                              className="w-8 h-8 flex items-center justify-center rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-60 transition-colors cursor-pointer"
                              title="Delete review image"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: ADD / EDIT PRODUCT REVIEW */}
      {isProductReviewModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsProductReviewModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-slate-200/80 space-y-4 max-h-[90vh] overflow-y-auto animate-modal-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <h3 className="text-base sm:text-lg text-[16px] sm:text-[18px] font-bold text-slate-900">
                  {editingProductReview ? 'Edit Product Review' : 'Add Product Review'}
                </h3>
              </div>
              <button
                onClick={() => setIsProductReviewModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProductReview} className="space-y-4">
              {/* Product Selector */}
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Target Product <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={prProductId}
                    onChange={(e) => setPrProductId(e.target.value)}
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 appearance-none focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer pr-10"
                    required
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Customer Name */}
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Customer Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={prUserName}
                  onChange={(e) => setPrUserName(e.target.value)}
                  placeholder="e.g. Tanvir Ahmed"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              {/* Star Rating & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Rating</label>
                  <div className="flex items-center gap-1.5 pt-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setPrRating(star)}
                        className="cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= prRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Review Status</label>
                  <div className="relative">
                    <select
                      value={prStatus}
                      onChange={(e) => setPrStatus(e.target.value as any)}
                      className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 appearance-none focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all cursor-pointer pr-10"
                    >
                      <option value="Approved">Approved (Live on Product Page)</option>
                      <option value="Pending">Pending (Hidden)</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Review Comment */}
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Review Comment <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={prComment}
                  onChange={(e) => setPrComment(e.target.value)}
                  placeholder="Write customer feedback comment..."
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all resize-y"
                />
              </div>

              {/* Verified Buyer Toggle */}
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="prVerified"
                  checked={prVerified}
                  onChange={(e) => setPrVerified(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
                <label htmlFor="prVerified" className="text-sm text-[14px] font-medium text-slate-700 cursor-pointer">
                  Mark as "Verified Buyer" badge
                </label>
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsProductReviewModalOpen(false)}
                  className="min-w-[100px] px-[15px] py-[9px] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProductReview}
                  className="min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 disabled:opacity-60 active:scale-[0.98] text-white rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  {isSavingProductReview && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingProductReview ? 'Save Changes' : 'Publish Review'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD / EDIT STOREFRONT REVIEW IMAGE */}
      {isImageModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !uploading && !isSavingImage) setIsImageModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-slate-200/80 space-y-4 max-h-[90vh] overflow-y-auto animate-modal-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <h3 className="text-base sm:text-lg text-[16px] sm:text-[18px] font-bold text-slate-900">
                  {editingImageReview ? 'Edit Review' : 'Upload Review'}
                </h3>
              </div>
              <button
                type="button"
                disabled={uploading || isSavingImage}
                onClick={() => setIsImageModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveImageReview} className="space-y-4">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Review Screenshot / Photo <span className="text-rose-500">*</span>
                </label>

                {imgUrl && !uploading ? (
                  <div className="relative aspect-[4/5] max-h-60 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 mb-2 flex items-center justify-center">
                    {!modalImageError && isSafeReviewImageUrl(imgUrl) ? (
                      <img
                        src={imgUrl}
                        alt="Preview"
                        onError={() => setModalImageError(true)}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400 p-4 text-center">
                        <ImageIcon className="w-7 h-7 text-slate-300" />
                        <span className="text-xs font-medium">Preview unavailable — check image URL</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setImgUrl('');
                        setModalImageError(false);
                      }}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-rose-600 text-white hover:bg-rose-500 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : uploading ? (
                  <div className="border border-blue-200/90 bg-gradient-to-b from-blue-50/70 to-slate-50/70 rounded-xl p-4 sm:p-5 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center shrink-0">
                          <Loader2 className="w-4.5 h-4.5 animate-spin" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-slate-900 truncate">
                            {uploadingFileMeta?.name || 'Uploading image...'}
                          </p>
                          <p className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                            <span>{uploadStage}</span>
                            {uploadingFileMeta?.sizeLabel && (
                              <>
                                <span>•</span>
                                <span>{uploadingFileMeta.sizeLabel}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-blue-600 tabular-nums shrink-0">
                        {uploadProgress}%
                      </span>
                    </div>

                    <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.max(6, uploadProgress)}%` }}
                        className="h-full bg-gradient-to-r from-blue-500 via-blue-600 to-indigo-600 rounded-full transition-all duration-200 ease-out"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-4 sm:p-6 text-center bg-slate-50 hover:bg-blue-50/40 transition-colors relative cursor-pointer">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileUpload}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <p className="text-sm text-[14px] font-semibold text-slate-700">
                        Click to Upload Review Screenshot
                      </p>
                      <p className="text-xs text-[12px] text-slate-400">Supports JPEG, PNG, WebP (Auto compressed)</p>
                    </div>
                  </div>
                )}

                <div className="mt-2">
                  <input
                    type="url"
                    value={imgUrl}
                    disabled={uploading}
                    onChange={(e) => {
                      setImgUrl(e.target.value);
                      setModalImageError(false);
                    }}
                    placeholder="Or enter direct image URL (https://...)"
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Title / Reference (Optional)
                </label>
                <input
                  type="text"
                  value={imgTitle}
                  onChange={(e) => setImgTitle(e.target.value)}
                  placeholder="e.g. Smartwatch Unboxing Review - Dhaka"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Display Order</label>
                  <input
                    type="number"
                    min="1"
                    max={Math.max(1, editingImageReview ? sortedImageReviews.length : sortedImageReviews.length + 1)}
                    step="1"
                    value={imgDisplayOrder}
                    onChange={(e) => setImgDisplayOrder(e.target.value)}
                    className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Position 1–{Math.max(1, editingImageReview ? sortedImageReviews.length : sortedImageReviews.length + 1)} (other cards shift automatically)
                  </p>
                </div>

                <div>
                  <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Status</label>
                  <button
                    type="button"
                    onClick={() => setImgIsActive(!imgIsActive)}
                    className={`w-full py-2.5 px-3 rounded-xl text-[13px] sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      imgIsActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {imgIsActive ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <X className="w-3.5 h-3.5" />}
                    <span>{imgIsActive ? 'Active (Visible)' : 'Disabled (Hidden)'}</span>
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={uploading || isSavingImage}
                  onClick={() => setIsImageModalOpen(false)}
                  className="min-w-[100px] px-[15px] py-[9px] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingImage || uploading}
                  className="min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 disabled:opacity-60 active:scale-[0.98] text-white rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  {isSavingImage && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingImageReview ? 'Save Changes' : 'Upload Review'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SHOP REPLY MODAL */}
      {isReplyModalOpen && replyTargetReview && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsReplyModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-in"
        >
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xl max-w-lg w-full p-4 sm:p-6 space-y-4 animate-modal-in">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base sm:text-lg text-[16px] sm:text-[18px] flex items-center gap-2">
                <CornerDownRight className="w-5 h-5 text-blue-600" />
                Reply to {replyTargetReview.userName}'s Review
              </h3>
              <button onClick={() => setIsReplyModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-semibold cursor-pointer">
                ✕
              </button>
            </div>

            <div className="bg-slate-50/80 p-3 sm:p-3.5 rounded-xl border border-slate-200/80 text-sm text-[14px]">
              <span className="font-semibold text-slate-600 block mb-1">Customer Review:</span>
              <p className="text-slate-800 italic font-medium">"{replyTargetReview.comment}"</p>
            </div>

            <form onSubmit={handleSendReply} className="space-y-3.5">
              <div>
                <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">
                  Official Store Reply <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="e.g. ধন্যবাদ ভাইয়া, আপনার ফিডব্যাক পেয়ে আমরা আনন্দিত! যেকোনো প্রয়োজনে আমাদের সাথে যোগাযোগ করুন।"
                  className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all resize-y"
                />
              </div>

              {/* Quick Template Chips */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  'ধন্যবাদ ভাইয়া, আপনার চমৎকার ফিডব্যাকের জন্য! ❤️',
                  'Thank you for your valuable feedback! We are thrilled you love it.',
                  'We apologize for any inconvenience. Please reach our hotline for instant support.',
                ].map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => setReplyText(tpl)}
                    className="text-xs text-[12px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-lg transition-colors text-left font-normal cursor-pointer"
                  >
                    + {tpl.slice(0, 35)}...
                  </button>
                ))}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSendingReply}
                  onClick={() => setIsReplyModalOpen(false)}
                  className="min-w-[100px] px-[15px] py-[9px] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingReply}
                  className="min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 disabled:opacity-60 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-150 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  {isSendingReply && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isSendingReply ? 'Publishing...' : 'Publish Reply'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LIGHTBOX PREVIEW */}
      {previewLightbox && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-in"
          onClick={() => setPreviewLightbox(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 p-2 rounded-2xl max-w-lg w-full relative shadow-2xl animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setPreviewLightbox(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center hover:bg-rose-500 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewLightbox}
              alt="Review Full Preview"
              className="w-full h-auto max-h-[80vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AdminConfirmDialog
        isOpen={Boolean(confirmDelete)}
        onClose={() => {
          if (!isDeletingConfirm) setConfirmDelete(null);
        }}
        onConfirm={executeConfirmDelete}
        title={confirmDelete?.title || 'Confirm Delete'}
        message={confirmDelete?.message || 'Are you sure you want to delete this item?'}
        confirmText="Delete"
        variant="danger"
        isLoading={isDeletingConfirm}
      />
    </div>
  );
};
