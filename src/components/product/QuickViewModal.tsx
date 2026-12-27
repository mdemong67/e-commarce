import React, { useState } from 'react';
import { renderRichDescription } from '../../utils/productDescription';
import { useShop } from '../../context/ShopContext';
import { ProductVariant } from '../../types';
import { getColorStyle } from '../../utils/colorUtils';
import { getProductDiscountPercentage } from '../../utils/discount';
import { ProductVideoPlayer } from '../common/ProductVideoPlayer';
import { getVideoThumbnail } from '../../utils/videoUtils';
import {
  X,
  Star,
  Plus,
  Minus,
  ShoppingCart,
  Zap,
  Heart,
  Truck,
  ShieldCheck,
  Check,
  Share2,
  Video,
  Play,
  Layers,
  PackageCheck,
} from 'lucide-react';

export const QuickViewModal: React.FC = () => {
  const {
    quickViewProduct,
    setQuickViewProduct,
    products,
    addToCart,
    toggleWishlist,
    isInWishlist,
    setIsCartOpen,
    showToast,
    activeTab,
    setActiveTab,
    settings,
  } = useShop();

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [variantOverrideImage, setVariantOverrideImage] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedSpec, setSelectedSpec] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');

  const [showVideo, setShowVideo] = useState(false);

  const product = (quickViewProduct && Array.isArray(products) && products.find((p) => p && p.id === quickViewProduct.id)) || quickViewProduct;

  React.useEffect(() => {
    if (product) {
      setActiveImageIdx(0);
      setVariantOverrideImage(null);
      if (product.variants && Array.isArray(product.variants) && product.variants.length > 0) {
        setSelectedVariant(product.variants[0]);
        if (product.variants[0].color) setSelectedColor(product.variants[0].color);
        else if (product.colors && product.colors.length > 0) setSelectedColor(product.colors[0]);
        else setSelectedColor('');

        if (product.variants[0].size) setSelectedSize(product.variants[0].size);
        else if (product.sizes && product.sizes.length > 0) setSelectedSize(product.sizes[0]);
        else setSelectedSize('');
      } else {
        setSelectedVariant(null);
        if (product.colors && product.colors.length > 0) {
          setSelectedColor(product.colors[0]);
        } else {
          setSelectedColor('');
        }

        if (product.sizes && product.sizes.length > 0) {
          setSelectedSize(product.sizes[0]);
        } else {
          setSelectedSize('');
        }
      }
    }
  }, [product?.id]);

  const safeImages = React.useMemo(() => {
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

  if (!product) return null;

  const activeSalePrice = selectedVariant?.price || product.salePrice;
  const activeRegularPrice = selectedVariant?.regularPrice || product.regularPrice;
  const activeStock =
    selectedVariant?.stockQuantity !== undefined &&
      selectedVariant.stockQuantity !== null &&
      !isNaN(Number(selectedVariant.stockQuantity))
      ? Number(selectedVariant.stockQuantity)
      : product.stockQuantity;

  const isWishlisted = isInWishlist(product.id);
  const isOutOfStock = activeStock <= 0;

  const handleClose = () => {
    setQuickViewProduct(null);
    setActiveImageIdx(0);
    setVariantOverrideImage(null);
    setQuantity(1);
    setShowVideo(false);
  };

  const handleAddToCart = () => {
    addToCart(
      product,
      quantity,
      selectedVariant ? selectedVariant.name : selectedSpec,
      selectedColor || selectedVariant?.color,
      selectedSize || selectedVariant?.size,
      selectedVariant || undefined
    );
    handleClose();
    setIsCartOpen(true);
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
    handleClose();
    setActiveTab('checkout');
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      showToast('Product link copied to clipboard!', 'success');
    }
  };

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 animate-fade-in cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl border border-blue-200/80 max-w-4xl w-full max-h-[90vh] overflow-y-auto relative p-6 sm:p-8 cursor-default"
      >
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
          {/* Gallery Column */}
          <div className="space-y-4">
            <div className="aspect-square rounded-2xl overflow-hidden bg-slate-900 relative group">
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
                  className="w-full h-full object-cover"
                />
              )}

              {isOutOfStock ? (
                <span className="absolute top-3 right-3 bg-rose-50/95 text-rose-700 border border-rose-200/90 font-bold text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-xs backdrop-blur-xs pointer-events-none select-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
                  <span className="leading-none">Out of Stock</span>
                </span>
              ) : (
                getProductDiscountPercentage(product) > 0 && !showVideo && (
                  <span className="absolute top-3 left-3 bg-rose-600 text-white font-bold text-xs px-2.5 py-1 rounded-full shadow-md">
                    {getProductDiscountPercentage(product)}% OFF
                  </span>
                )
              )}
            </div>

            {/* Thumbnails + Video Toggle */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {safeImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setShowVideo(false);
                    setActiveImageIdx(idx);
                    setVariantOverrideImage(null);
                  }}
                  className={`w-16 h-16 rounded-xl overflow-hidden border transition-all shrink-0 cursor-pointer ${!showVideo && !variantOverrideImage && activeImageIdx === idx
                      ? 'border-blue-600'
                      : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                >
                  <img src={img} alt="Thumbnail" className="w-full h-full object-cover" />
                </button>
              ))}

              {product?.videoUrl && typeof product.videoUrl === 'string' && (
                <button
                  onClick={() => setShowVideo(true)}
                  className={`w-16 h-16 rounded-xl overflow-hidden border relative transition-all shrink-0 cursor-pointer group/vid ${showVideo
                      ? 'border-purple-600 scale-102'
                      : 'border-slate-200 opacity-75 hover:opacity-100 hover:border-purple-300'
                    }`}
                  title="Watch Product Video"
                >
                  <img
                    src={getVideoThumbnail(product.videoUrl, safeImages[0])}
                    alt="Video thumbnail"
                    className="w-full h-full object-cover group-hover/vid:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-slate-900/35 flex flex-col items-center justify-center gap-0.5">
                    <div className="w-5 h-5 rounded-full bg-purple-600/95 text-white flex items-center justify-center shadow-md group-hover/vid:scale-110 group-hover/vid:bg-purple-600 transition-all">
                      <Play className="w-2.5 h-2.5 fill-white ml-0.5" />
                    </div>
                    <span className="text-[9px] font-bold text-white uppercase tracking-wider drop-shadow-sm">
                      Video
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Details Column */}
          <div className="space-y-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 leading-snug">
                {product.name}
              </h2>

              <div className="flex items-center flex-wrap gap-2.5 sm:gap-3.5 mt-2 text-xs">
                <div className="flex items-center gap-1 text-amber-500 font-bold bg-amber-50 border border-amber-200/60 px-2 py-0.5 rounded-lg">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>{product.rating}</span>
                </div>
                <span className="text-slate-400 font-medium">({product.reviewCount} reviews)</span>

                {(selectedVariant?.sku || product?.sku) && (
                  <div className="flex items-center gap-2 pl-1">
                    <span className="text-slate-300 font-light select-none text-xs">|</span>
                    <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <span className="text-slate-400 font-semibold text-[11px] uppercase tracking-wider">SKU:</span>
                      <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 text-[11px] select-all">
                        {selectedVariant?.sku || product?.sku}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Price Box */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">
                  Price
                </p>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-extrabold text-blue-600">
                    ৳{activeSalePrice.toLocaleString()}
                  </span>
                  {activeRegularPrice > activeSalePrice && (
                    <span className="text-sm text-slate-400 line-through font-semibold">
                      ৳{activeRegularPrice.toLocaleString()}
                    </span>
                  )}
                </div>
              </div>

              <span
                className={`text-xs font-bold px-3 py-1 rounded-full ${activeStock > 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                  }`}
              >
                {activeStock > 0
                  ? `In Stock (${activeStock} left)`
                  : 'Out of Stock'}
              </span>
            </div>

            {/* Short Description (Only displayed if provided in admin and not empty) */}
            {product?.shortDescription && product.shortDescription.trim() ? (
              <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs sm:text-sm text-slate-700 leading-relaxed font-normal">
                {renderRichDescription(product.shortDescription.trim())}
              </div>
            ) : product.fullDescription ? (
              <div className="text-sm text-slate-600 leading-relaxed whitespace-pre-line line-clamp-3">
                {renderRichDescription(product.fullDescription)}
              </div>
            ) : null}

            {/* Product Variants Selector with Thumbnails */}
            {product.variants && product.variants.length > 0 && (
              <div className="space-y-2 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Variant:</span>
                    <span className="text-blue-600 font-bold ml-1 normal-case text-sm">
                      {selectedVariant?.name || product.variants[0]?.name}
                    </span>
                  </p>
                  {selectedVariant?.price && selectedVariant.price !== product.salePrice && (
                    <span className="text-xs font-bold text-blue-600 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded-md">
                      ৳{selectedVariant.price.toLocaleString()}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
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
                        title={v.name + (v.price && v.price !== product.salePrice ? ` (৳${v.price.toLocaleString()})` : '')}
                        aria-label={v.name}
                        className={`group/var relative rounded-xl p-1 transition-all cursor-pointer flex flex-col items-center justify-center border ${isSelected
                            ? 'border-blue-600 bg-blue-50/60 shadow-2xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                          }`}
                      >
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center relative">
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

                          {isSelected && (
                            <div className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                              <Check className="w-2 h-2 stroke-[3]" />
                            </div>
                          )}
                        </div>

                        {v.price && v.price !== product.salePrice && (
                          <span className={`text-[10px] font-bold mt-0.5 px-1 rounded ${isSelected ? 'text-blue-700' : 'text-slate-600'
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

            {/* Key Features */}
            {product.features && product.features.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Highlights:
                </p>
                <ul className="text-xs text-slate-600 space-y-1">
                  {product.features.slice(0, 3).map((feat, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Colors Selector */}
            {product.colors && product.colors.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Color
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {product.colors.map((color, idx) => {
                    const colorStyle = getColorStyle(color);
                    const isSelected = selectedColor === color;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${isSelected
                            ? 'bg-slate-900 text-white border-slate-900 shadow-2xs ring-2 ring-slate-900/15'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border shadow-2xs"
                          style={{
                            backgroundColor: colorStyle.circleBg,
                            borderColor: colorStyle.borderColor || 'rgba(0,0,0,0.15)',
                          }}
                        />
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sizes Selector */}
            {product.sizes && product.sizes.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Size: <span className="text-blue-600 font-extrabold">{selectedSize || product.sizes[0]}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {product.sizes.map((size, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${selectedSize === size
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs ring-2 ring-blue-600/15'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity Selector */}
            <div className="flex items-center gap-4 pt-1">
              <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Quantity:
              </p>
              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-l-xl transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-xs font-bold text-slate-900">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(activeStock || 99, q + 1))
                  }
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-r-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={activeStock <= 0}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-extrabold h-10 sm:h-11 px-2 sm:px-3 rounded-xl shadow-2xs flex items-center justify-center gap-1.5 text-xs sm:text-[13px] transition-all active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> ADD TO CART
              </button>

              <button
                type="button"
                onClick={handleBuyNow}
                disabled={activeStock <= 0}
                style={{ backgroundColor: activeStock <= 0 ? undefined : 'var(--brand-secondary, #0f172a)' }}
                className="flex-1 hover:opacity-90 disabled:bg-slate-300 text-white font-extrabold h-10 sm:h-11 px-2 sm:px-3 rounded-xl shadow-2xs flex items-center justify-center gap-1.5 text-xs sm:text-[13px] transition-all active:scale-95 cursor-pointer uppercase whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 fill-amber-400 shrink-0" /> BUY NOW
              </button>

              <button
                onClick={() => toggleWishlist(product.id)}
                className={`p-2.5 sm:p-3 rounded-xl border transition-colors shrink-0 ${isWishlisted
                    ? 'bg-rose-50 text-rose-600 border-rose-200'
                    : 'border-slate-200 text-slate-600 hover:text-rose-600 hover:bg-slate-50'
                  }`}
                title="Wishlist"
              >
                <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${isWishlisted ? 'fill-rose-600' : ''}`} />
              </button>

              <button
                onClick={handleShare}
                className="p-2.5 sm:p-3 rounded-xl border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-slate-50 transition-colors shrink-0"
                title="Share"
              >
                <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Delivery Info */}
            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Dhaka: ৳{settings?.shippingFeeInsideDhaka ?? 60} (24h) | Outside: ৳{settings?.shippingFeeOutsideDhaka ?? 120}</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Cash on Delivery Available</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
