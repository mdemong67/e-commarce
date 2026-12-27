import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { Product } from '../../types';
import { Heart, ShoppingCart, Star, Zap, Truck } from 'lucide-react';
import { getProductDiscountPercentage } from '../../utils/discount';
import { getProductSlug } from '../../utils/slugify';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer';
import { evaluateFlashSaleLifecycle } from '../../utils/flashSaleValidation';
import {
  getDefaultProductVariant,
  getProductVariants,
  isProductOutOfStock,
} from '../../utils/productStock';

const FALLBACK_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1505740420928-5e560c06d30e';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
  borderless?: boolean;
  disableLift?: boolean;
  className?: string;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  compact = false,
  borderless = false,
  disableLift = false,
  className = '',
}) => {
  const {
    addToCart,
    toggleWishlist,
    isInWishlist,
    openProductDetail,
    setActiveTab,
    setIsCartOpen,
    reviews,
    settings,
  } = useShop();

  const currencySymbol = settings?.currencySymbol || '৳';
  const isWishlisted = isInWishlist(product.id);

  // Stock & variant availability (respecting trackStock and allowBackorder)
  const variants = useMemo(() => getProductVariants(product), [product]);
  const defaultVariant = useMemo(() => getDefaultProductVariant(product), [product]);
  const isOutOfStock = isProductOutOfStock(product);

  // Match displayed card price & discount with what 1-click Add to Cart adds
  const displaySalePrice =
    defaultVariant?.price !== undefined && Number(defaultVariant.price) > 0
      ? Number(defaultVariant.price)
      : Number(product?.salePrice) || 0;

  const displayRegularPrice =
    defaultVariant?.regularPrice !== undefined && Number(defaultVariant.regularPrice) > 0
      ? Number(defaultVariant.regularPrice)
      : Number(product?.regularPrice) || 0;

  const discountPercent = getProductDiscountPercentage({
    regularPrice: displayRegularPrice,
    salePrice: displaySalePrice,
    discountPercentage:
      variants.length > 0 && defaultVariant?.price
        ? undefined
        : product?.discountPercentage,
  });

  const isFreeDelivery =
    !product?.requireAdvanceDelivery &&
    Boolean(
      product?.isFreeDelivery ||
        product?.isFreeShipping ||
        (Array.isArray(product?.tags) &&
          product.tags.some((t) => {
            const tag = String(t).toLowerCase().trim();
            return (
              tag === 'free-delivery' ||
              tag === 'freedelivery' ||
              tag === 'free delivery'
            );
          }))
    );

  // Sync rating & review count with live approved reviews when present (matches ProductDetailPage)
  const productApprovedReviews = useMemo(() => {
    if (!product?.id || !Array.isArray(reviews)) return [];
    return reviews.filter(
      (r) => r && !r.isDeleted && r.productId === product.id && r.status === 'Approved'
    );
  }, [reviews, product?.id]);

  const displayReviewCount =
    productApprovedReviews.length > 0
      ? productApprovedReviews.length
      : Math.max(0, Number(product?.reviewCount) || 0);

  const rawRating =
    productApprovedReviews.length > 0
      ? productApprovedReviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) /
        productApprovedReviews.length
      : Number(product?.rating) > 0
        ? Number(product.rating)
        : 5;
  const displayRating = rawRating.toFixed(1);

  const productSlug = getProductSlug(product);
  const productUrl = `/product/${productSlug}`;

  const validImages = useMemo(() => {
    if (Array.isArray(product?.images)) {
      return product.images
        .map((img) => (typeof img === 'string' ? img.trim() : ''))
        .filter(Boolean);
    }
    if (typeof product?.images === 'string' && (product.images as string).trim()) {
      return [(product.images as string).trim()];
    }
    return [];
  }, [product?.images]);

  const primaryImage = validImages[0] || FALLBACK_PRODUCT_IMAGE;
  const secondaryImage =
    validImages.length > 1 && validImages[1] !== primaryImage ? validImages[1] : null;

  const [primaryImgFailed, setPrimaryImgFailed] = useState(false);
  const [secondaryImgFailed, setSecondaryImgFailed] = useState(false);
  const [isTouchActive, setIsTouchActive] = useState(false);
  const touchStartPos = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setPrimaryImgFailed(false);
    setSecondaryImgFailed(false);
  }, [primaryImage, secondaryImage]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      setIsTouchActive(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartPos.current && e.touches.length === 1) {
      const dx = Math.abs(e.touches[0].clientX - touchStartPos.current.x);
      const dy = Math.abs(e.touches[0].clientY - touchStartPos.current.y);
      if (dx > 8 || dy > 8) {
        setIsTouchActive(false);
      }
    }
  };

  const handleTouchEnd = () => {
    setIsTouchActive(false);
    touchStartPos.current = null;
  };

  const handleTouchCancel = () => {
    setIsTouchActive(false);
    touchStartPos.current = null;
  };

  const safeColors = Array.isArray(product?.colors) ? product.colors.filter(Boolean) : [];
  const safeSizes = Array.isArray(product?.sizes) ? product.sizes.filter(Boolean) : [];

  const addDefaultToCart = () => {
    addToCart(
      product,
      1,
      defaultVariant?.name,
      defaultVariant?.color || safeColors[0],
      defaultVariant?.size || safeSizes[0],
      defaultVariant
    );
  };

  const showSecondary = Boolean(secondaryImage && !secondaryImgFailed);

  return (
    <article
      className={`group/card ${
        compact ? 'rounded-xl p-2 sm:p-2.5' : 'rounded-2xl p-2.5 sm:p-3'
      } ${
        borderless
          ? 'border-0 border-transparent shadow-[0_2px_12px_rgba(0,0,0,0.06)]'
          : 'border border-blue-200/80 hover:border-blue-300'
      } ${
        !disableLift
          ? 'transition-all duration-300 ease-out hover:-translate-y-1 sm:hover:-translate-y-1.5 hover:shadow-[0_4px_14px_rgba(0,0,0,0.05)] transform-gpu [backface-visibility:hidden]'
          : 'transition-all duration-300 ease-out hover:shadow-[0_3px_10px_rgba(0,0,0,0.04)]'
      } flex flex-col justify-between cursor-pointer relative text-inherit w-full ${className}`.trim()}
      style={{ backgroundColor: borderless ? '#ffffff' : 'var(--brand-card-bg, #ffffff)' }}
    >
      {/* Stretched overlay link avoids nesting interactive buttons inside <a> */}
      <a
        href={productUrl}
        aria-label={product?.name || 'View product details'}
        onClick={(e) => {
          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
            e.preventDefault();
            openProductDetail(product);
          }
        }}
        className="absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
      />

      {/* Top Image Container (touch preview scoped strictly to image area) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        className={`relative aspect-square w-full ${
          compact ? 'rounded-lg mb-1 sm:mb-1.5' : 'rounded-lg sm:rounded-xl mb-1.5 sm:mb-2'
        } overflow-hidden bg-slate-50 flex items-center justify-center`}
      >
        <img
          src={
            primaryImgFailed
              ? FALLBACK_PRODUCT_IMAGE
              : getOptimizedImageUrl(primaryImage, compact ? 320 : 400)
          }
          alt={product?.name || 'Product'}
          width={compact ? 320 : 400}
          height={compact ? 320 : 400}
          loading="lazy"
          decoding="async"
          onError={() => setPrimaryImgFailed(true)}
          className={`w-full h-full object-cover transition-all duration-900 ease-[cubic-bezier(0.2,0.85,0.25,1)] group-hover/card:scale-108 ${
            isTouchActive ? 'scale-108' : ''
          } ${
            showSecondary
              ? isTouchActive
                ? 'opacity-0'
                : 'group-hover/card:opacity-0'
              : ''
          }`}
        />

        {showSecondary && secondaryImage && (
          <img
            src={getOptimizedImageUrl(secondaryImage, compact ? 320 : 400)}
            alt={`${product?.name || 'Product'} - alternate view`}
            width={compact ? 320 : 400}
            height={compact ? 320 : 400}
            loading="lazy"
            decoding="async"
            onError={() => setSecondaryImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-900 ease-[cubic-bezier(0.2,0.85,0.25,1)] pointer-events-none group-hover/card:scale-108 group-hover/card:opacity-100 ${
              isTouchActive ? 'opacity-100 scale-108' : 'opacity-0'
            }`}
          />
        )}

        {/* Top Left Badges: Out of Stock OR Discount + Flash */}
        {isOutOfStock ? (
          <div className="absolute top-2 left-2 z-10 pointer-events-none">
            <span
              className={`bg-rose-50/95 text-rose-700 border border-rose-200/90 font-bold ${
                compact ? 'text-[9.5px] px-2 py-0.5' : 'text-[10.5px] sm:text-xs px-2.5 py-1'
              } rounded-full flex items-center gap-1.5 shadow-2xs backdrop-blur-xs select-none`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
              <span className="leading-none">Out of Stock</span>
            </span>
          </div>
        ) : (
          <div className="absolute top-2 left-2 flex flex-col gap-1 items-start z-10 pointer-events-none">
            {discountPercent > 0 && (
              <span
                className={`bg-rose-600 text-white font-bold sm:font-semibold ${
                  compact ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] sm:text-xs px-2 py-0.5'
                } rounded-full uppercase tracking-wide`}
              >
                -{discountPercent}%
              </span>
            )}
            {product?.isFlashSale && evaluateFlashSaleLifecycle(settings).shouldDisplayOnStorefront && (
              <span
                className={`bg-amber-500 text-slate-950 font-bold sm:font-semibold ${
                  compact ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] sm:text-xs px-2 py-0.5'
                } rounded-full flex items-center gap-0.5 uppercase tracking-wide`}
              >
                <Zap className="w-2.5 h-2.5 fill-slate-950" /> Flash
              </span>
            )}
          </div>
        )}

        {/* Top Right: Wishlist Button (always accessible, even when Out of Stock) */}
        <button
          type="button"
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          className={`absolute top-2 right-2 z-20 p-1.5 rounded-full shadow-xs backdrop-blur-md transition-all cursor-pointer ${
            isWishlisted
              ? 'bg-rose-50 text-rose-600'
              : 'bg-white/90 text-slate-500 hover:text-rose-600 hover:bg-white'
          }`}
          title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
          aria-label={
            isWishlisted
              ? `Remove ${product?.name} from Wishlist`
              : `Add ${product?.name} to Wishlist`
          }
          aria-pressed={isWishlisted}
        >
          <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-600' : ''}`} />
        </button>
      </div>

      {/* Product Info */}
      <div className={`flex-1 flex flex-col justify-between ${compact ? 'space-y-1' : 'space-y-1.5'}`}>
        <div>
          <h3
            className={`font-semibold text-slate-900 ${
              compact
                ? 'text-[12.5px] sm:text-[13px] min-h-[32px] sm:min-h-[34px]'
                : 'text-[13.5px] sm:text-[14px] min-h-[36px] sm:min-h-[38px]'
            } leading-snug line-clamp-2 group-hover/card:text-blue-600 transition-colors mb-1`}
          >
            {product?.name}
          </h3>

          {/* Rating & Free Delivery */}
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              <div className="flex items-center text-amber-400">
                <Star
                  className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} fill-amber-400 text-amber-400`}
                />
              </div>
              <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold text-slate-700`}>
                {displayRating}
              </span>
              <span className={`${compact ? 'text-[11px]' : 'text-xs'} text-slate-500`}>
                ({displayReviewCount})
              </span>
            </div>

            {isFreeDelivery && (
              <span
                className={`inline-flex items-center gap-1 ${
                  compact ? 'text-[9.5px] px-1 py-0.5' : 'text-[10px] sm:text-[11px] px-1.5 py-0.5'
                } font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-md shrink-0`}
              >
                <Truck className={`${compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} text-emerald-600 shrink-0`} />
                Free Delivery
              </span>
            )}
          </div>

          {/* Pricing Row */}
          <div className={`flex items-baseline gap-1.5 ${compact ? 'mt-1 sm:mt-1.5' : 'mt-1.5 sm:mt-2'}`}>
            <span className={`${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'} font-bold text-blue-600`}>
              {currencySymbol}
              {displaySalePrice.toLocaleString()}
            </span>
            {displayRegularPrice > displaySalePrice && (
              <span
                className={`${
                  compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-[13px]'
                } text-slate-400 line-through font-normal`}
              >
                {currencySymbol}
                {displayRegularPrice.toLocaleString()}
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons: Quick Cart (White Icon Box) + Buy Now (Primary Button with Flash Icon) */}
        <div className={`relative z-20 ${compact ? 'pt-1 sm:pt-1.5' : 'pt-1.5 sm:pt-2'}`}>
          {isOutOfStock ? (
            <button
              type="button"
              disabled
              className={`w-full ${
                compact
                  ? 'h-[33px] sm:h-[35px] px-2 text-[12px] sm:text-[12.5px]'
                  : 'h-[36px] sm:h-[38px] px-3 text-[13px]'
              } rounded-[8px] sm:rounded-[10px] flex items-center justify-center text-center font-semibold leading-none tracking-[-0.01em] bg-slate-100 text-slate-400 cursor-not-allowed select-none`}
              title="Out of Stock"
              aria-label={`${product?.name || 'Product'} is out of stock`}
            >
              <span className="leading-none text-center">Out of Stock</span>
            </button>
          ) : (
            <div className={`flex items-center ${compact ? 'gap-1.5' : 'gap-1.5 sm:gap-2'}`}>
              <button
                type="button"
                onTouchStart={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  addDefaultToCart();
                }}
                className={`${
                  compact
                    ? 'h-[33px] sm:h-[35px] w-[40px] sm:w-[44px]'
                    : 'h-[36px] sm:h-[38px] w-[44px] sm:w-[48px]'
                } rounded-[8px] sm:rounded-[10px] bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 hover:border-slate-300 flex items-center justify-center shrink-0 transition-all duration-200 cursor-pointer active:scale-95 select-none`}
                title="Add to Cart"
                aria-label={`Add ${product?.name || 'Product'} to Cart`}
              >
                <ShoppingCart
                  strokeWidth={2}
                  className={`${
                    compact ? 'w-[15px] h-[15px]' : 'w-[16px] h-[16px] sm:w-[17px] sm:h-[17px]'
                  } stroke-[2] text-slate-800 shrink-0`}
                />
              </button>

              <button
                type="button"
                onTouchStart={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  addDefaultToCart();
                  setIsCartOpen(false);
                  setActiveTab('checkout');
                }}
                className={`flex-1 min-w-0 ${
                  compact
                    ? 'h-[33px] sm:h-[35px] px-2 text-[12px] sm:text-[12.5px] gap-1'
                    : 'h-[36px] sm:h-[38px] px-2.5 sm:px-3 text-[12.5px] sm:text-[13px] gap-1.5'
                } rounded-[8px] sm:rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center text-center font-semibold leading-none tracking-[-0.01em] transition-all duration-200 whitespace-nowrap select-none cursor-pointer active:scale-[0.985]`}
                title="Buy Now"
                aria-label={`Buy ${product?.name || 'Product'} Now`}
              >
                <Zap
                  className={`${
                    compact ? 'w-3 h-3 sm:w-3.5 sm:h-3.5' : 'w-3.5 h-3.5 sm:w-[15px] sm:h-[15px]'
                  } text-white fill-white shrink-0`}
                />
                <span className="leading-none text-center">Buy Now</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
