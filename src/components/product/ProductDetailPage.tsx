import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useShop, findProductFromUrl } from '../../context/ShopContext';
import { ProductVariant } from '../../types';
import { getColorStyle } from '../../utils/colorUtils';
import { getProductDiscountPercentage } from '../../utils/discount';
import { getProductSlug } from '../../utils/slugify';
import { isSafeReviewImageUrl } from '../../utils/reviewValidation';
import { getVisibleStorefrontCategories } from '../../utils/categoryValidation';
import { ProductCard } from './ProductCard';
import { ProductVideoPlayer } from '../common/ProductVideoPlayer';
import { getVideoThumbnail } from '../../utils/videoUtils';
import {
  Star,
  Plus,
  Minus,
  ShoppingCart,
  Heart,
  Truck,
  ShieldCheck,
  Check,
  Play,
  RotateCcw,
  Zap,
  ChevronRight,
  Send,
  Sparkles,
  PackageCheck,
  AlertCircle,
  Loader2,
  X,
  ChevronLeft,
  ChevronDown,
} from 'lucide-react';

import { renderRichDescription, getSpecList, stripHtmlToText } from '../../utils/productDescription';
import { computeRequiredAdvanceAmount } from '../../utils/advanceDeliveryValidation';
import { trackViewContent } from '../../utils/tracking';
export { renderRichDescription, getSpecList };

export const ProductDetailPage: React.FC = () => {
  const {
    selectedProduct,
    quickViewProduct,
    setSelectedProduct,
    setQuickViewProduct,
    products,
    categories,
    addToCart,
    toggleWishlist,
    isInWishlist,
    setIsCartOpen,
    setActiveTab,
    setFilterState,
    showToast,
    settings,
    user,
    reviews,
    addReview,
    navigateToCategory,
    loading,
  } = useShop();

  const product = useMemo(() => {
    if (typeof window !== 'undefined' && Array.isArray(products) && products.length > 0) {
      const fromUrl = findProductFromUrl(window.location.pathname, window.location.search, products);
      if (fromUrl) return fromUrl;
    }
    const targetId = selectedProduct?.id || quickViewProduct?.id;
    const targetSlug = selectedProduct?.slug || quickViewProduct?.slug;
    if ((targetId || targetSlug) && Array.isArray(products)) {
      const liveProduct = products.find(
        (p) => p && ((targetId && p.id === targetId) || (targetSlug && p.slug === targetSlug))
      );
      if (liveProduct) return liveProduct;
    }
    return selectedProduct || quickViewProduct || (Array.isArray(products) && products.length > 0 ? (products.find((p) => !p.isDeleted && (p.productStatus || 'active') === 'active') || products[0]) : null);
  }, [selectedProduct, quickViewProduct, products]);

  const visibleCategories = useMemo(
    () => getVisibleStorefrontCategories(categories),
    [categories]
  );

  const visibleProductCategory = useMemo(() => {
    const rawCat = String(product?.category || '').trim();
    if (!rawCat) return null;
    if (!Array.isArray(categories) || categories.length === 0) return rawCat;
    const rawLower = rawCat.toLowerCase();
    const matchedVisible = visibleCategories.find(
      (c) =>
        (c.name && c.name.toLowerCase().trim() === rawLower) ||
        (c.slug && c.slug.toLowerCase().trim() === rawLower) ||
        (c.id && c.id.toLowerCase().trim() === rawLower)
    );
    return matchedVisible ? matchedVisible.name : null;
  }, [product?.category, categories, visibleCategories]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [variantOverrideImage, setVariantOverrideImage] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedSpec, setSelectedSpec] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [isColorDropdownOpen, setIsColorDropdownOpen] = useState(false);
  const colorDropdownRef = useRef<HTMLDivElement>(null);
  const [showVideo, setShowVideo] = useState(false);
  const [activeTabSection, setActiveTabSection] = useState<'description' | 'reviews'>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      const params = new URLSearchParams(window.location.search);
      if (hash === '#reviews' || params.get('tab') === 'reviews') {
        return 'reviews';
      }
    }
    return 'description';
  });
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [lightboxImageIdx, setLightboxImageIdx] = useState(0);

  const safeImages = useMemo(() => {
    const list: string[] = [];
    if (product) {
      if (Array.isArray(product.images) && product.images.length > 0) {
        list.push(...product.images.filter(Boolean));
      } else if (typeof product.images === 'string' && (product.images as string).trim()) {
        list.push((product.images as string).trim());
      }
    }
    return list.length > 0 ? list : ['https://images.unsplash.com/photo-1505740420928-5e560c06d30e'];
  }, [product?.images]);

  const displayImages = useMemo(() => {
    if (variantOverrideImage && !safeImages.includes(variantOverrideImage)) {
      return [variantOverrideImage, ...safeImages];
    }
    return safeImages;
  }, [variantOverrideImage, safeImages]);

  const openLightbox = (index?: number) => {
    if (index !== undefined) {
      setLightboxImageIdx(index);
    } else {
      const activeImg = variantOverrideImage || safeImages[activeImageIdx] || safeImages[0];
      const foundIdx = displayImages.indexOf(activeImg);
      setLightboxImageIdx(foundIdx >= 0 ? foundIdx : 0);
    }
    setIsLightboxOpen(true);
  };

  useEffect(() => {
    if (!isLightboxOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
      } else if (e.key === 'ArrowLeft') {
        setLightboxImageIdx((prev) => (prev > 0 ? prev - 1 : displayImages.length - 1));
      } else if (e.key === 'ArrowRight') {
        setLightboxImageIdx((prev) => (prev < displayImages.length - 1 ? prev + 1 : 0));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLightboxOpen, displayImages.length]);

  const safeColors = useMemo(() => {
    if (!product) return [];
    if (Array.isArray(product.colors)) return product.colors.filter(Boolean);
    if (typeof product.colors === 'string' && product.colors) {
      try {
        const parsed = JSON.parse(product.colors);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      } catch {
        return [product.colors];
      }
    }
    return [];
  }, [product?.colors]);

  // Close color dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (colorDropdownRef.current && !colorDropdownRef.current.contains(e.target as Node)) {
        setIsColorDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const activeColorStyle = useMemo(() => {
    const activeColor = selectedColor || safeColors[0] || 'white';
    return getColorStyle(activeColor);
  }, [selectedColor, safeColors]);

  const safeSizes = useMemo(() => {
    if (!product) return [];
    if (Array.isArray(product.sizes)) return product.sizes.filter(Boolean);
    if (typeof product.sizes === 'string' && product.sizes) {
      try {
        const parsed = JSON.parse(product.sizes);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      } catch {
        return [product.sizes];
      }
    }
    return [];
  }, [product?.sizes]);

  const safeFeatures = useMemo(() => {
    if (!product) return [];
    if (Array.isArray(product.features)) return product.features.filter(Boolean);
    if (typeof product.features === 'string' && product.features) {
      try {
        const parsed = JSON.parse(product.features);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      } catch {
        return [product.features];
      }
    }
    return [];
  }, [product?.features]);

  const salePrice = Number(product?.salePrice) || 0;
  const regularPrice = Number(product?.regularPrice) || salePrice;
  const stockQuantity = Number(product?.stockQuantity) || 0;

  // Filter approved product reviews from context
  const productReviews = useMemo(() => {
    if (!product) return [];
    return (Array.isArray(reviews) ? reviews : []).filter((r) => r && r.productId === product.id && r.status === 'Approved');
  }, [product?.id, reviews]);

  const rating = useMemo(() => {
    if (productReviews.length > 0) {
      const sum = productReviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
      return (sum / productReviews.length).toFixed(1);
    }
    return product?.rating ? Number(product.rating).toFixed(1) : '5.0';
  }, [productReviews, product?.rating]);

  const reviewCount = useMemo(() => {
    if (productReviews.length > 0) return productReviews.length;
    return Number(product?.reviewCount) || 0;
  }, [productReviews, product?.reviewCount]);

  // Review form states
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewName, setReviewName] = useState('');
  const [reviewPhone, setReviewPhone] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useEffect(() => {
    if (user) {
      if (!reviewName && user.name) setReviewName(user.name);
      if (!reviewPhone && user.phone) setReviewPhone(user.phone);
    }
  }, [user?.id, user?.name, user?.phone]);

  // Auto-switch to reviews tab and scroll to review section if accessed with #reviews or ?tab=reviews
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const handleHashOrTab = () => {
        const hash = window.location.hash;
        const params = new URLSearchParams(window.location.search);
        if (hash === '#reviews' || params.get('tab') === 'reviews') {
          setActiveTabSection('reviews');
          setTimeout(() => {
            const el = document.getElementById('reviews-section');
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }, 150);
        }
      };
      handleHashOrTab();
      window.addEventListener('hashchange', handleHashOrTab);
      return () => window.removeEventListener('hashchange', handleHashOrTab);
    }
  }, [product?.id]);

  // Dynamic Product SEO Head Metadata & Google Product JSON-LD Rich Snippet
  useEffect(() => {
    if (!product) return;

    const store = settings?.storeName || 'UniqDrop';
    const canonicalSlug = getProductSlug(product);
    const productUrl = `https://uniqdrop.shop/product/${canonicalSlug}`;

    // 1. Dynamic Document Title
    const titleText = product.seoTitle || `${product.name} | Buy Online at ${store} Bangladesh`;
    document.title = titleText;

    // 2. Meta Description
    const cleanShortDesc = stripHtmlToText(product.shortDescription || '');
    const metaDescription =
      product.seoDescription ||
      cleanShortDesc ||
      `Buy ${product.name} at best price in Bangladesh from ${store}. Fast delivery & cash on delivery available.`;
    let metaDescEl = document.querySelector('meta[name="description"]');
    if (metaDescEl) {
      metaDescEl.setAttribute('content', metaDescription);
    }

    // 3. SEO Keywords & OpenGraph / Twitter Cards
    const combinedKeywords = Array.from(
      new Set(
        [
          ...(Array.isArray(product.seoKeywords) ? product.seoKeywords : []),
          ...(Array.isArray(product.tags) ? product.tags : []),
        ]
          .map((k) => String(k || '').trim())
          .filter(Boolean)
      )
    );
    const keywordsText = combinedKeywords.join(', ');
    let keywordsEl = document.querySelector('meta[name="keywords"]');
    if (keywordsText) {
      if (!keywordsEl) {
        keywordsEl = document.createElement('meta');
        keywordsEl.setAttribute('name', 'keywords');
        document.head.appendChild(keywordsEl);
      }
      keywordsEl.setAttribute('content', keywordsText);
    } else if (keywordsEl) {
      keywordsEl.removeAttribute('content');
    }

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', titleText);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', metaDescription);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', productUrl);

    if (safeImages.length > 0) {
      const ogImage = document.querySelector('meta[property="og:image"]');
      if (ogImage) ogImage.setAttribute('content', safeImages[0]);
    }

    // 4. Schema.org Product Structured Data (JSON-LD)
    const schemaData = {
      '@context': 'https://schema.org/',
      '@type': 'Product',
      'name': product.name || 'Product',
      'image': safeImages,
      'description': metaDescription,
      'sku': product.sku || product.id,
      'keywords': keywordsText || undefined,
      'brand': {
        '@type': 'Brand',
        'name': product.brand || store,
      },
      'offers': {
        '@type': 'Offer',
        'url': productUrl,
        'priceCurrency': 'BDT',
        'price': salePrice,
        'priceValidUntil': '2027-12-31',
        'itemCondition': 'https://schema.org/NewCondition',
        'availability': stockQuantity > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        'seller': {
          '@type': 'Organization',
          'name': store,
        },
      },
    };

    let scriptEl = document.getElementById('product-jsonld-schema') as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = 'product-jsonld-schema';
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(schemaData);

    return () => {
      // Clean up product schema when leaving product page
      const existingScript = document.getElementById('product-jsonld-schema');
      if (existingScript) {
        existingScript.remove();
      }
    };
  }, [product, settings?.storeName, safeImages, salePrice, stockQuantity]);

  const specOptions = React.useMemo(() => {
    if (!product) return [];
    if (product.variations && Array.isArray(product.variations) && product.variations.length > 0) {
      return product.variations.flatMap((v) => (v && Array.isArray(v.options) ? v.options : []));
    }
    let specs = product.specifications;
    if (typeof specs === 'string') {
      try {
        specs = JSON.parse(specs);
      } catch {
        specs = [];
      }
    }
    if (Array.isArray(specs)) {
      const isStringArray = specs.every((s) => typeof s === 'string');
      if (isStringArray) return specs as unknown as string[];
    }
    return [];
  }, [product]);

  const lastViewedProductIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (product?.id && lastViewedProductIdRef.current !== product.id) {
      lastViewedProductIdRef.current = product.id;
      trackViewContent(product);
      window.scrollTo({ top: 0, behavior: 'instant' });
      setActiveImageIdx(0);
      setVariantOverrideImage(null);
      setQuantity(1);
      setShowVideo(false);

      if (product.variants && Array.isArray(product.variants) && product.variants.length > 0) {
        setSelectedVariant(product.variants[0]);
        if (product.variants[0].color) setSelectedColor(product.variants[0].color);
        else if (safeColors.length > 0) setSelectedColor(safeColors[0]);
        else setSelectedColor('');

        if (product.variants[0].size) setSelectedSize(product.variants[0].size);
        else if (safeSizes.length > 0) setSelectedSize(safeSizes[0]);
        else setSelectedSize('');
      } else {
        setSelectedVariant(null);
        if (safeColors.length > 0) setSelectedColor(safeColors[0]);
        else setSelectedColor('');
        if (safeSizes.length > 0) setSelectedSize(safeSizes[0]);
        else setSelectedSize('');
      }

      if (specOptions.length > 0) {
        setSelectedSpec(specOptions[0]);
      } else {
        setSelectedSpec('');
      }
    }
  }, [product?.id, safeColors, safeSizes, specOptions]);

  // Keep active variant state in sync with real-time product updates (e.g. stock, price changes)
  useEffect(() => {
    if (selectedVariant && product?.variants && Array.isArray(product.variants)) {
      const freshVariant = product.variants.find((v) => v && v.id === selectedVariant.id);
      if (freshVariant && freshVariant !== selectedVariant) {
        setSelectedVariant(freshVariant);
      }
    }
  }, [product?.variants, selectedVariant]);

  // Related products (active catalog only, prioritizing same category first)
  const relatedProducts = useMemo(() => {
    if (!Array.isArray(products) || !product) return [];
    const activeOthers = products.filter(
      (p) =>
        p &&
        !p.isDeleted &&
        (!p.productStatus || p.productStatus === 'active') &&
        p.id !== product.id
    );
    const sameCategory = activeOthers.filter(
      (p) => (p.category || '').toLowerCase().trim() === (product.category || '').toLowerCase().trim()
    );
    const fallbackBestSellers = activeOthers.filter(
      (p) => (p.category || '').toLowerCase().trim() !== (product.category || '').toLowerCase().trim() && p.isBestSeller
    );
    const fallbackOthers = activeOthers.filter(
      (p) => (p.category || '').toLowerCase().trim() !== (product.category || '').toLowerCase().trim() && !p.isBestSeller
    );
    return [...sameCategory, ...fallbackBestSellers, ...fallbackOthers].slice(0, 5);
  }, [products, product]);

  if (!product) {
    if (loading) {
      return (
        <div className="max-w-[1320px] mx-auto py-24 px-3 sm:px-4 flex flex-col items-center justify-center space-y-4">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 text-sm font-medium animate-pulse">Loading product details...</p>
        </div>
      );
    }
    return (
      <div className="max-w-[1320px] mx-auto py-16 px-3 sm:px-4 text-center space-y-4">
        <h2 className="text-2xl font-bold text-slate-800">Product Not Available</h2>
        <p className="text-sm text-slate-500 max-w-md mx-auto">This product may have been removed or is no longer listed in our catalog.</p>
        <button
          onClick={() => navigateToCategory('All')}
          className="px-6 py-3 bg-blue-600 text-white font-bold text-xs rounded-xl hover:bg-blue-700 cursor-pointer"
        >
          Browse Shop Catalog
        </button>
      </div>
    );
  }

  const activeSalePrice = selectedVariant?.price || salePrice;
  const activeRegularPrice = selectedVariant?.regularPrice || regularPrice;
  const activeStock =
    selectedVariant?.stockQuantity !== undefined &&
      selectedVariant.stockQuantity !== null &&
      !isNaN(Number(selectedVariant.stockQuantity))
      ? Number(selectedVariant.stockQuantity)
      : stockQuantity;

  const isWishlisted = isInWishlist(product.id);
  const isOutOfStock = activeStock <= 0;

  const handleAddToCart = () => {
    addToCart(
      product,
      quantity,
      selectedVariant ? selectedVariant.name : selectedSpec,
      selectedColor || selectedVariant?.color,
      selectedSize || selectedVariant?.size,
      selectedVariant || undefined
    );
  };

  const handleBuyNow = () => {
    addToCart(
      product,
      quantity,
      selectedVariant ? selectedVariant.name : selectedSpec,
      selectedColor || selectedVariant?.color,
      selectedSize || selectedVariant?.size,
      selectedVariant || undefined
    );
    setIsCartOpen(false);
    setActiveTab('checkout');
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch { }
  };

  const handleWhatsAppOrder = () => {
    const cleanPhone = settings.whatsapp
      ? settings.whatsapp.replace(/[^0-9]/g, '')
      : settings.phone
        ? settings.phone.replace(/[^0-9]/g, '')
        : '+8801730655679';
    const variantDetails = [
      selectedVariant ? `Variant: ${selectedVariant.name}` : '',
      selectedColor ? `Color: ${selectedColor}` : '',
      selectedSize ? `Size: ${selectedSize}` : '',
      selectedSpec ? `Option: ${selectedSpec}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const activeOrderPrice = selectedVariant?.price || product.salePrice;
    const text = encodeURIComponent(
      `Hello ${settings?.storeName || 'UniqDrop'}! I want to order this product:\n\n*${product.name}*\nPrice: ৳${activeOrderPrice.toLocaleString()}\nQuantity: ${quantity}\n${variantDetails ? `Variants: ${variantDetails}\n` : ''}Link: ${window.location.href}`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank');
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingReview) return;
    if (!reviewName.trim() || !reviewComment.trim()) {
      showToast('Please fill out your name and review comment', 'warning');
      return;
    }
    setIsSubmittingReview(true);
    try {
      const created = await addReview(
        {
          productId: product.id,
          userName: reviewName.trim(),
          userPhone: reviewPhone.trim() || undefined,
          rating: reviewRating,
          comment: reviewComment.trim(),
        },
        { silentToast: true }
      );
      if (!created) return;

      setReviewName(user?.name || '');
      setReviewPhone(user?.phone || '');
      setReviewComment('');
      setReviewRating(5);

      if (created.status === 'Approved') {
        showToast('ধন্যবাদ! আপনার রিভিউটি সফলভাবে প্রকাশিত হয়েছে।', 'success');
      } else if (created.status === 'Rejected') {
        showToast('দুঃখিত, আপনার রিভিউটি আমাদের মডারেশন নীতিমালা অনুযায়ী প্রকাশিত হয়নি।', 'warning');
      } else {
        showToast('ধন্যবাদ! আপনার রিভিউটি জমা হয়েছে এবং অ্যাডমিন অনুমোদনের পর প্রদর্শিত হবে।', 'success');
      }
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen py-4 sm:py-8">
      <div className="max-w-[1320px] mx-auto px-3 sm:px-4 space-y-5 sm:space-y-6">
        {/* 1. Breadcrumb Bar & Back Link */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 sm:p-3.5 rounded-xl border border-blue-200">
          <div className="flex items-center gap-2 text-[14px] font-medium text-slate-500 overflow-x-auto py-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="hover:text-blue-600 transition-colors shrink-0 cursor-pointer"
            >
              Home
            </button>
            {visibleProductCategory && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <button
                  type="button"
                  onClick={() => navigateToCategory(visibleProductCategory)}
                  className="hover:text-blue-600 transition-colors shrink-0 cursor-pointer"
                >
                  {visibleProductCategory}
                </button>
              </>
            )}
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="font-semibold text-slate-900 truncate max-w-[180px] sm:max-w-xs" aria-current="page">
              {product.name}
            </span>
          </div>
        </div>

        {/* 2. Main Product Showcase Grid */}
        <div className="bg-white rounded-2xl border border-blue-200/80 shadow-xs p-4 sm:p-6 lg:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Gallery & Video (5 Cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div
              onClick={() => {
                if (!showVideo) {
                  openLightbox();
                }
              }}
              className={`aspect-square rounded-2xl overflow-hidden bg-slate-50 border border-slate-200/90 relative group shadow-xs ${!showVideo ? 'cursor-zoom-in' : ''
                }`}
            >
              {showVideo && product?.videoUrl && typeof product.videoUrl === 'string' ? (
                <ProductVideoPlayer
                  url={product.videoUrl}
                  title={product.name || 'Product Video'}
                  autoPlay={true}
                  className="w-full h-full"
                />
              ) : (
                <img
                  src={variantOverrideImage || safeImages[activeImageIdx] || safeImages[0]}
                  alt={product?.name || 'Product'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              )}

              {/* Badges Overlays (Hidden if Stock Out) */}
              {!showVideo && !isOutOfStock && (
                <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start z-10 pointer-events-none">
                  {getProductDiscountPercentage(product) > 0 && (
                    <span className="bg-rose-600 text-white font-bold text-xs px-3 py-1 rounded-full uppercase tracking-wider shadow-md">
                      -{getProductDiscountPercentage(product)}% OFF
                    </span>
                  )}
                  {product?.isFlashSale && (
                    <span className="bg-amber-500 text-slate-950 font-bold text-xs px-3 py-1 rounded-full flex items-center gap-1 uppercase tracking-wider shadow-md">
                      <Zap className="w-3.5 h-3.5 fill-slate-950" /> Flash Sale
                    </span>
                  )}
                </div>
              )}

              {/* Top Right: Stock Out Badge OR Floating Wishlist Action */}
              <div className="absolute top-3 right-3 flex flex-col gap-2 z-10">
                {isOutOfStock ? (
                  <span className="bg-rose-50/95 text-rose-700 border border-rose-200/90 font-bold text-xs sm:text-[13px] px-3.5 py-1.5 rounded-full flex items-center gap-2 shadow-xs backdrop-blur-xs pointer-events-none select-none">
                    <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                    <span className="leading-none">Out of Stock</span>
                  </span>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleWishlist(product.id);
                    }}
                    className={`p-2.5 rounded-full shadow-md transition-all active:scale-95 cursor-pointer ${isWishlisted
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-white/90 text-slate-500 hover:text-rose-600'
                      }`}
                    title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
                  >
                    <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-600' : ''}`} />
                  </button>
                )}
              </div>
            </div>

            {/* Image Thumbnail Selectors */}
            <div className="flex items-center gap-2 overflow-x-auto p-1 scrollbar-none sm:grid sm:grid-cols-6 sm:gap-2.5 sm:overflow-visible sm:w-full">
              {safeImages.map((img, idx) => {
                const isSelected = !showVideo && !variantOverrideImage && activeImageIdx === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveImageIdx(idx);
                      setVariantOverrideImage(null);
                      setShowVideo(false);
                    }}
                    className={`w-[calc((100%-32px)/5)] aspect-square shrink-0 sm:w-full sm:aspect-square rounded-xl overflow-hidden border transition-all cursor-pointer ${isSelected
                        ? 'border-blue-600 ring-2 ring-blue-600/25 shadow-xs'
                        : 'border-slate-200/90 opacity-75 hover:opacity-100 hover:border-slate-300'
                      }`}
                    aria-label={`View product image ${idx + 1}`}
                  >
                    <img
                      src={img}
                      alt={`Product thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover transition-transform duration-200 hover:scale-105"
                      loading="lazy"
                    />
                  </button>
                );
              })}
            </div>

            {/* Video Trigger (Placed on the next row when video exists) */}
            {product?.videoUrl && (
              <div className="pt-1 flex items-center">
                <button
                  type="button"
                  onClick={() => setShowVideo(true)}
                  className={`w-full sm:w-auto inline-flex items-center gap-3 p-1.5 pr-4 rounded-2xl border transition-all cursor-pointer group/vid shadow-2xs ${showVideo
                      ? 'bg-purple-50/90 border-purple-600 ring-2 ring-purple-600/25 shadow-xs'
                      : 'bg-white border-slate-200/90 hover:border-purple-300 hover:bg-purple-50/40 text-slate-800'
                    }`}
                  title="Watch Product Video"
                >
                  <div className="relative w-13 h-13 sm:w-15 sm:h-15 rounded-xl overflow-hidden shrink-0 border border-purple-200 bg-slate-900 shadow-2xs">
                    <img
                      src={getVideoThumbnail(product.videoUrl, safeImages[0])}
                      alt="Product video thumbnail"
                      className="w-full h-full object-cover group-hover/vid:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-slate-950/35 flex flex-col items-center justify-center gap-0.5">
                      <div className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-md group-hover/vid:scale-110 group-hover/vid:bg-purple-600 transition-all">
                        <Play className="w-2.5 h-2.5 fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col text-left">
                    <span className="text-xs sm:text-[13px] font-bold text-slate-900 flex items-center gap-1.5">
                      <span>Product Video</span>
                      {showVideo ? (
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-100 border border-purple-200/90 px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                          Playing
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full">
                          Demo
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5">
                      Click to watch video presentation
                    </span>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Details & Ordering Controls (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              {/* Product Brand Badge (Only displayed if brand is provided in admin) */}
              {product?.brand && product.brand.trim() && (
                <div className="mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                    <span className="text-slate-400 font-semibold text-[11px] uppercase tracking-wider">Brand:</span>
                    <span className="font-bold text-blue-600 bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 rounded-lg">
                      {product.brand.trim()}
                    </span>
                  </span>
                </div>
              )}

              <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold text-slate-900 leading-snug tracking-tight">
                {product?.name || 'Product'}
              </h1>

              {/* Rating, Reviews & Product SKU */}
              <div className="flex items-center flex-wrap gap-2.5 sm:gap-3.5 mt-3">
                <div className="flex items-center gap-1 bg-amber-50 border border-amber-200/60 px-2.5 py-1 rounded-lg shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-bold text-xs text-amber-900">{rating}</span>
                </div>
                <span className="text-xs text-slate-500 font-medium shrink-0">
                  ({reviewCount} customer ratings)
                </span>

                {/* Product SKU positioned cleanly to the right of rating */}
                {(selectedVariant?.sku || product?.sku) && (
                  <div className="flex items-center gap-2 pl-1 sm:pl-2">
                    <span className="text-slate-300 font-light select-none text-xs">|</span>
                    <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <span className="text-slate-400 font-semibold text-[11px] uppercase tracking-wider">SKU:</span>
                      <span className="text-slate-400 font-semibold text-[11px] select-all">
                        {selectedVariant?.sku || product?.sku}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Price Box */}
            <div className="bg-slate-50 p-4 sm:p-4.5 rounded-2xl border border-slate-200/80 space-y-2">
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-bold text-blue-600 tracking-tight">
                  ৳{activeSalePrice.toLocaleString()}
                </span>
                {activeRegularPrice > activeSalePrice && (
                  <span className="text-lg text-slate-400 line-through font-medium">
                    ৳{activeRegularPrice.toLocaleString()}
                  </span>
                )}
                {activeRegularPrice > activeSalePrice && (
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-md">
                    You Save ৳{(activeRegularPrice - activeSalePrice).toLocaleString()}
                  </span>
                )}
              </div>

              {/* Stock status indicator */}
              <div className="flex items-center gap-2 pt-1 text-xs">
                {activeStock > 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    <Check className="w-3.5 h-3.5" /> In Stock ({activeStock} items available)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-bold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
                    Out of Stock
                  </span>
                )}
              </div>
            </div>

            {/* Short Description (Only displayed if provided in admin and not empty) */}
            {product?.shortDescription && product.shortDescription.trim() && (
              <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 text-xs sm:text-sm text-slate-700 leading-relaxed font-normal">
                {renderRichDescription(product.shortDescription.trim())}
              </div>
            )}

            {/* Advance Delivery Charge Requirement Notice Box */}
            {(() => {
              const pdpAdvance = computeRequiredAdvanceAmount({
                items: product ? [product] : [],
                settings,
                deliveryFee: Number(settings?.shippingFeeOutsideDhaka) || 120,
                paymentMethod: 'Cash on Delivery',
                totalAmount: Number(salePrice) || 0,
              });
              if (!pdpAdvance.required) return null;
              return (
                <div className="p-3 sm:p-4 bg-amber-50/90 rounded-xl sm:rounded-2xl border border-amber-300 text-amber-950 flex items-start gap-3 sm:gap-3.5">
                  <AlertCircle className="w-5 h-5 sm:w-6 sm:h-6 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 sm:space-y-1.5">
                    <p className="text-xs sm:text-[15px] lg:text-base font-bold text-slate-900 leading-snug">
                      Advance Delivery Charge Required for COD (অগ্রিম চার্জ ৳{pdpAdvance.amount})
                    </p>
                    <p className="text-[12px] sm:text-sm text-amber-900 leading-relaxed font-medium">
                      {settings?.advanceDeliveryInstruction ||
                        'অর্ডার কনফার্ম করার জন্য বিকাশ/নগদে ডেলিভারি চার্জ অগ্রিম পরিশোধ করা বাধ্যতামূলক।'}
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Product Variants Selector with Thumbnails */}
            {product?.variants && product.variants.length > 0 && (
              <div className="space-y-2.5 p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200/90">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span>Variant:</span>
                    <span className="text-blue-600 font-bold ml-1 normal-case text-sm">
                      {selectedVariant?.name || product.variants[0]?.name}
                    </span>
                  </label>
                  {selectedVariant?.price && selectedVariant.price !== salePrice && (
                    <span className="text-xs font-bold text-blue-600 bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 rounded-md">
                      ৳{selectedVariant.price.toLocaleString()}
                    </span>
                  )}
                </div>

                {/* Compact Image Icon Swatches */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-1">
                  {product.variants.map((v, idx) => {
                    const isSelected = (selectedVariant?.id === v.id) || (!selectedVariant && idx === 0);
                    return (
                      <button
                        key={v.id || idx}
                        type="button"
                        onClick={() => {
                          setSelectedVariant(v);
                          if (v.image) {
                            setVariantOverrideImage(v.image);
                            setShowVideo(false);
                          }
                          if (v.color) setSelectedColor(v.color);
                          if (v.size) setSelectedSize(v.size);
                        }}
                        title={v.name + (v.price && v.price !== salePrice ? ` (৳${v.price.toLocaleString()})` : '')}
                        aria-label={v.name}
                        className={`group/var relative rounded-xl p-1 transition-all cursor-pointer flex flex-col items-center justify-center border ${isSelected
                          ? 'border-blue-600 bg-blue-50/60 shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                          }`}
                      >
                        {/* Variant Image Thumbnail */}
                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center relative">
                          {v.image ? (
                            <img
                              src={v.image}
                              alt={v.name}
                              className="w-full h-full object-cover group-hover/var:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 bg-slate-100 font-bold text-xs">
                              <PackageCheck className="w-4 h-4 text-slate-400 mb-0.5" />
                              <span className="text-[10px]">#{idx + 1}</span>
                            </div>
                          )}

                          {/* Selected Indicator Checkmark */}
                          {isSelected && (
                            <div className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </div>
                          )}
                        </div>

                        {/* If custom variant price exists, show subtle mini price pill under thumbnail */}
                        {v.price && v.price !== salePrice && (
                          <span className={`text-[10px] font-bold mt-1 px-1 rounded ${isSelected ? 'text-blue-700' : 'text-slate-600'
                            }`}>
                            ৳{v.price.toLocaleString()}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Minimal & Modern Color Selector (Reference Image Style) */}
            {safeColors.length > 0 && (
              <div className="relative inline-flex items-center gap-2.5 sm:gap-3 py-1" ref={colorDropdownRef}>
                <span className="text-[14px] font-bold text-slate-800 uppercase tracking-wider select-text">
                  Color
                </span>

                {/* Dropdown Trigger Pill */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsColorDropdownOpen((prev) => !prev)}
                    className={`h-[35px] sm:h-[37px] px-3 sm:px-3.5 bg-blue-50/50 hover:bg-blue-50/80 active:scale-[0.98] border rounded-full inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all duration-200 cursor-pointer group ${isColorDropdownOpen
                        ? 'border-blue-400 ring-2 ring-blue-500/15 bg-blue-50/80'
                        : 'border-blue-200/60'
                      }`}
                    aria-expanded={isColorDropdownOpen}
                    aria-label={`Select Color. Current: ${selectedColor || safeColors[0]}`}
                  >
                    {/* Circle Swatch */}
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: activeColorStyle.circleBg,
                      }}
                    />

                    {/* Color Name (Middle Alignment without text clipping) */}
                    <span className="text-[14px] font-semibold text-slate-800 tracking-tight leading-normal py-0.5 select-text">
                      {selectedColor || safeColors[0]}
                    </span>

                    {/* Blue Chevron Down */}
                    {safeColors.length > 1 && (
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-blue-500 stroke-[2.2] transition-transform duration-200 shrink-0 ${isColorDropdownOpen ? 'rotate-180' : ''
                          }`}
                      />
                    )}
                  </button>

                  {/* Floating Luxury Color Dropdown Menu */}
                  {safeColors.length > 1 && isColorDropdownOpen && (
                    <div className="absolute top-full left-0 mt-2 min-w-[210px] sm:min-w-[230px] max-h-[290px] overflow-y-auto bg-white rounded-2xl shadow-xl shadow-slate-300/50 border border-slate-200/90 p-1.5 z-50 animate-dropdown-in">
                      <div className="space-y-1">
                        {safeColors.map((color, idx) => {
                          const colorStyle = getColorStyle(color);
                          const isSelected = (selectedColor === color) || (!selectedColor && idx === 0);
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setSelectedColor(color);
                                setIsColorDropdownOpen(false);
                                // If a variant matches this color, auto-select it and its image
                                if (product.variants && Array.isArray(product.variants)) {
                                  const matchingVariant = product.variants.find(
                                    (v) => v && v.color && v.color.toLowerCase().trim() === color.toLowerCase().trim()
                                  );
                                  if (matchingVariant) {
                                    setSelectedVariant(matchingVariant);
                                    if (matchingVariant.image) {
                                      setVariantOverrideImage(matchingVariant.image);
                                      setShowVideo(false);
                                    }
                                  }
                                }
                              }}
                              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${isSelected
                                  ? 'bg-blue-50/90 text-blue-700 font-semibold'
                                  : 'hover:bg-slate-50 text-slate-800 font-medium'
                                }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="w-4 h-4 rounded-full shrink-0 shadow-2xs"
                                  style={{
                                    backgroundColor: colorStyle.circleBg,
                                  }}
                                />
                                <span className="text-[14px] truncate leading-normal py-0.5 select-text">
                                  {color}
                                </span>
                              </div>
                              {isSelected && (
                                <Check className="w-4 h-4 text-blue-600 stroke-[2.5] shrink-0 ml-2" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Sizes Selector */}
            {safeSizes.length > 0 && (
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Size: <span className="text-blue-600 font-extrabold">{selectedSize || safeSizes[0]}</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {safeSizes.map((size, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer border ${selectedSize === size
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs ring-2 ring-blue-600/15'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity Controller & Primary Action Buttons */}
            <div className="space-y-3.5 pt-1">
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Quantity
                </span>
                <div className="flex items-center border border-slate-300 rounded-xl bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-3 text-sm font-bold text-slate-900 min-w-[28px] text-center select-none">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(activeStock || 99, q + 1))
                    }
                    className="p-2 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Action Buttons Grid (Same row on mobile & desktop) */}
              <div className="grid grid-cols-2 gap-2 sm:gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={activeStock <= 0}
                  className={`h-11 sm:h-12 px-2 sm:px-5 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-tight sm:tracking-wide flex items-center justify-center gap-1.5 sm:gap-2.5 transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap ${activeStock <= 0
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20'
                    }`}
                >
                  <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>ADD TO CART</span>
                </button>

                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={activeStock <= 0}
                  style={{ backgroundColor: activeStock <= 0 ? undefined : 'var(--brand-secondary, #0f172a)' }}
                  className={`h-11 sm:h-12 px-2 sm:px-5 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-tight sm:tracking-wide flex items-center justify-center gap-1.5 sm:gap-2.5 transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap ${activeStock <= 0
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'hover:opacity-90 text-white'
                    }`}
                >
                  <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 fill-amber-400 shrink-0" />
                  <span>BUY NOW</span>
                </button>
              </div>

              {/* WhatsApp Quick Order Button */}
              <button
                onClick={handleWhatsAppOrder}
                className="w-full h-11 sm:h-12 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 sm:gap-2.5 transition-all shadow-md shadow-emerald-600/20 active:scale-95 cursor-pointer"
              >
                <svg className="w-5 h-5 sm:w-5.5 sm:h-5.5 text-white shrink-0" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M16.004 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.258.59 4.462 1.71 6.4L3.2 28.8l6.58-1.724a12.74 12.74 0 0 0 6.224 1.624h.006c7.058 0 12.8-5.742 12.8-12.8 0-3.42-1.332-6.634-3.75-9.052A12.716 12.716 0 0 0 16.004 3.2Zm0 23.338h-.004a10.6 10.6 0 0 1-5.406-1.48l-.388-.23-3.904 1.024 1.042-3.806-.252-.402a10.576 10.576 0 0 1-1.624-5.644c0-5.862 4.77-10.632 10.636-10.632 2.84 0 5.51 1.106 7.516 3.114a10.562 10.562 0 0 1 3.112 7.522c0 5.864-4.77 10.634-10.632 10.634Zm5.832-7.962c-.32-.16-1.892-.934-2.186-1.04-.292-.108-.506-.16-.72.16-.212.32-.824 1.04-1.01 1.254-.186.214-.374.24-.694.08-.32-.16-1.35-.498-2.572-1.586-.952-.85-1.594-1.898-1.78-2.218-.186-.32-.02-.494.14-.652.144-.144.32-.374.48-.56.16-.186.212-.32.32-.534.106-.214.054-.4-.026-.56-.08-.16-.72-1.734-.986-2.374-.26-.624-.524-.54-.72-.55l-.614-.01c-.214 0-.56.08-.854.4-.294.32-1.12 1.094-1.12 2.668 0 1.574 1.146 3.094 1.306 3.308.16.214 2.256 3.444 5.464 4.828.764.33 1.36.526 1.824.674.766.244 1.464.21 2.016.128.616-.092 1.892-.774 2.16-1.522.266-.746.266-1.386.186-1.52-.08-.134-.294-.214-.614-.374Z"
                  />
                </svg>
                <span>Order directly via WhatsApp</span>
              </button>
            </div>

            {/* Service & Guarantee Badges */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-4 border-t border-slate-200">
              <div className="flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left justify-center sm:justify-start gap-1.5 sm:gap-2.5 text-slate-800 bg-slate-50 hover:bg-slate-100/80 p-2 sm:p-3 rounded-xl border border-slate-100 transition-colors">
                <Truck className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold text-[11px] sm:text-sm leading-tight text-slate-800">
                    <span className="sm:hidden">Fast Delivery</span>
                    <span className="hidden sm:inline">Fast Home Delivery</span>
                  </p>
                  <p className="hidden sm:block text-xs text-slate-500 mt-0.5">All across Bangladesh</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left justify-center sm:justify-start gap-1.5 sm:gap-2.5 text-slate-800 bg-slate-50 hover:bg-slate-100/80 p-2 sm:p-3 rounded-xl border border-slate-100 transition-colors">
                <ShieldCheck className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold text-[11px] sm:text-sm leading-tight text-slate-800">100% Authentic</p>
                  <p className="hidden sm:block text-xs text-slate-500 mt-0.5">Cash on delivery available</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left justify-center sm:justify-start gap-1.5 sm:gap-2.5 text-slate-800 bg-slate-50 hover:bg-slate-100/80 p-2 sm:p-3 rounded-xl border border-slate-100 transition-colors">
                <RotateCcw className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-purple-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold text-[11px] sm:text-sm leading-tight text-slate-800">7 Days Warranty</p>
                  <p className="hidden sm:block text-xs text-slate-500 mt-0.5">Easy replacement guarantee</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Product Tabs Section (Description & Reviews) */}
        <div id="reviews-section" className="bg-white rounded-2xl border border-blue-200/80 shadow-xs overflow-hidden">
          {/* Tab Buttons - Modern Rounded Pills (Standard Size) */}
          <div className="border-b border-slate-200/80 bg-slate-50/50 px-4 sm:px-6 py-3.5 sm:py-4 flex items-center gap-3 sm:gap-3.5">
            <button
              type="button"
              onClick={() => setActiveTabSection('description')}
              className={`h-10.5 sm:h-11.5 px-7 sm:px-9 rounded-full font-bold text-[13px] sm:text-sm tracking-wide transition-all cursor-pointer flex items-center justify-center ${activeTabSection === 'description'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200/80'
                }`}
            >
              Description
            </button>
            <button
              type="button"
              onClick={() => setActiveTabSection('reviews')}
              className={`h-10.5 sm:h-11.5 px-7 sm:px-9 rounded-full font-bold text-[13px] sm:text-sm tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2 ${activeTabSection === 'reviews'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200/80'
                }`}
            >
              <span>Reviews</span>
              {productReviews.length > 0 && (
                <span
                  className={`text-[11px] sm:text-xs px-2 py-0.5 rounded-full font-bold ${activeTabSection === 'reviews'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200 text-slate-600'
                    }`}
                >
                  {productReviews.length}
                </span>
              )}
            </button>
          </div>

          {/* Tab Content */}
          <div className="p-4 sm:p-6">
            {activeTabSection === 'description' && (
              <div className="space-y-4 text-sm text-slate-600 leading-relaxed font-normal">
                <div className="text-base font-normal text-slate-600 leading-relaxed">
                  {renderRichDescription(product?.fullDescription || product?.name || '')}
                </div>

                {safeFeatures.length > 0 && (
                  <div className="pt-4 space-y-2.5">
                    <h4 className="font-bold text-base text-slate-900">Key Features:</h4>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-base text-slate-700">
                      {safeFeatures.map((feat, idx) => (
                        <li
                          key={idx}
                          className="flex items-center gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-100 text-base"
                        >
                          <Sparkles className="w-5 h-5 text-blue-600 shrink-0" />
                          <span className="text-base text-slate-700 leading-snug">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {activeTabSection === 'reviews' && (
              <div className="space-y-8">
                {/* Write a Review Form */}
                <div className="bg-slate-50 p-4 sm:p-5 rounded-xl border border-blue-200/80 space-y-3.5 max-w-xl">
                  <h4 className="font-extrabold text-sm text-slate-900">Write a Customer Review</h4>
                  <form onSubmit={handleAddReview} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Your Rating</label>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            type="button"
                            key={star}
                            onClick={() => setReviewRating(star)}
                            className="p-1 cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 ${star <= reviewRating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300'
                                }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Your Name</label>
                        <input
                          type="text"
                          required
                          value={reviewName}
                          onChange={(e) => setReviewName(e.target.value)}
                          placeholder="e.g. Tanvir Hossain"
                          className="w-full bg-white border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-600/30 text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Phone Number <span className="text-slate-400 font-normal">(Optional)</span>
                        </label>
                        <input
                          type="tel"
                          value={reviewPhone}
                          onChange={(e) => setReviewPhone(e.target.value)}
                          placeholder="Order phone for Verified badge"
                          className="w-full bg-white border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-600/30 text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Your Experience / Comment</label>
                      <textarea
                        rows={3}
                        required
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share your thoughts about this product..."
                        className="w-full bg-white border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-600/30 text-slate-900"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmittingReview}
                      className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold rounded-lg inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                    >
                      {isSubmittingReview ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{isSubmittingReview ? 'Submitting...' : 'Submit Review'}</span>
                    </button>
                  </form>
                </div>

                {/* Reviews List */}
                <div className="space-y-4">
                  <h4 className="font-extrabold text-sm text-slate-900">
                    Customer Feedback & Ratings ({productReviews.length})
                  </h4>
                  <div className="space-y-3">
                    {productReviews.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">No reviews yet for this product. Be the first to write a review!</p>
                    ) : (
                      productReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-slate-900">{rev.userName}</span>
                              {rev.verifiedPurchase && (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
                                  Verified Buyer
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400">{rev.date}</span>
                          </div>
                          <div className="flex items-center text-amber-400 gap-0.5">
                            {[...Array(Math.min(5, Math.max(1, rev.rating)))].map((_, i) => (
                              <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                            ))}
                          </div>
                          <p className="text-slate-700 font-medium">{rev.comment}</p>
                          {Array.isArray(rev.photos) && rev.photos.filter((u) => isSafeReviewImageUrl(u)).length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {rev.photos
                                .filter((u) => isSafeReviewImageUrl(u))
                                .map((photoUrl, pIdx) => (
                                  <img
                                    key={pIdx}
                                    src={photoUrl}
                                    alt="Customer review photo"
                                    className="w-16 h-16 object-cover rounded-lg border border-slate-200 bg-white"
                                    loading="lazy"
                                  />
                                ))}
                            </div>
                          )}
                          {rev.shopReply && (
                            <div className="mt-2 bg-blue-50/80 border border-blue-200/70 rounded-lg p-2.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-800">
                                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                                  Official Store Reply
                                </span>
                                {rev.repliedAt && (
                                  <span className="text-[10px] text-blue-500">
                                    {new Date(rev.repliedAt).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-700 font-medium leading-relaxed">{rev.shopReply}</p>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 4. Related Products Section */}
        {relatedProducts.length > 0 && (
          <div className="space-y-4 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold tracking-wider uppercase text-blue-600">
                  You Might Also Like
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Related Products</h2>
              </div>
              <button
                onClick={() => {
                  if (visibleProductCategory) {
                    navigateToCategory(visibleProductCategory);
                  } else {
                    navigateToCategory('All');
                  }
                }}
                className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                View Catalog <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-3.5">
              {relatedProducts.map((p, index) => (
                <div key={p.id} className={index === 4 ? 'hidden lg:flex' : 'flex'}>
                  <ProductCard product={p} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. Fullscreen Image Lightbox Modal */}
      {isLightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 select-none animate-in fade-in duration-200"
          onClick={() => setIsLightboxOpen(false)}
        >
          {/* Top Bar Header */}
          <div
            className="flex items-center justify-between gap-4 text-white z-20 pb-2 border-b border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0 flex-1">
              <h3 className="text-sm sm:text-base font-bold text-white truncate max-w-xs sm:max-w-md md:max-w-xl">
                {product.name}
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                Image {lightboxImageIdx + 1} of {displayImages.length}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                className="p-2 sm:p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all active:scale-95 cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Image with Previous/Next Controls */}
          <div
            className="flex-1 flex items-center justify-center relative my-auto p-2 sm:p-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {displayImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxImageIdx((prev) => (prev > 0 ? prev - 1 : displayImages.length - 1));
                }}
                className="absolute left-2 sm:left-6 z-20 p-3 sm:p-4 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition-all active:scale-95 cursor-pointer backdrop-blur-xs shadow-xl"
                title="Previous Image (Left Arrow)"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div className="max-h-[72vh] sm:max-h-[78vh] flex items-center justify-center">
              <img
                src={displayImages[lightboxImageIdx] || displayImages[0]}
                alt={product.name || 'Full image view'}
                className="max-h-[72vh] sm:max-h-[78vh] max-w-full w-auto object-contain rounded-xl shadow-2xl transition-transform duration-300"
              />
            </div>

            {displayImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxImageIdx((prev) => (prev < displayImages.length - 1 ? prev + 1 : 0));
                }}
                className="absolute right-2 sm:right-6 z-20 p-3 sm:p-4 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition-all active:scale-95 cursor-pointer backdrop-blur-xs shadow-xl"
                title="Next Image (Right Arrow)"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Bottom Thumbnails Navigation */}
          {displayImages.length > 1 && (
            <div
              className="flex items-center justify-center gap-2 overflow-x-auto py-2 px-4 z-20 scrollbar-none"
              onClick={(e) => e.stopPropagation()}
            >
              {displayImages.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxImageIdx(idx)}
                  className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${lightboxImageIdx === idx
                    ? 'border-blue-500 scale-105 shadow-md ring-2 ring-blue-500/40 opacity-100'
                    : 'border-white/20 opacity-50 hover:opacity-100 hover:border-white/60'
                    }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
