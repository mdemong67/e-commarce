import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { ItemVariantMeta } from '../common/ItemVariantMeta';
import { QuantityStepper } from '../common/QuantityStepper';
import {
  X,
  ArrowRight,
  ShoppingBag,
  Truck,
  Tag,
  Check,
} from 'lucide-react';

export const CartPage: React.FC = () => {
  const {
    cart,
    cartSubtotal,
    cartTotal,
    deliveryFee,
    isCartFreeDelivery,
    deliveryLocation,
    setDeliveryLocation,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    discountAmount,
    updateCartQuantity,
    removeFromCart,
    openProductDetail,
    setActiveTab,
    getShippingZoneForDistrict,
    settings,
    showToast,
  } = useShop();

  const insideZoneRate =
    getShippingZoneForDistrict('Dhaka', 'Inside Dhaka')?.rate ??
    settings?.shippingFeeInsideDhaka ??
    80;
  const outsideZoneRate =
    getShippingZoneForDistrict(undefined, 'Outside Dhaka')?.rate ??
    settings?.shippingFeeOutsideDhaka ??
    120;

  const hasAdvanceRequiredItem = cart.some(
    (item) =>
      item?.product?.requireAdvanceDelivery ||
      settings?.enableAdvanceDeliveryGlobally ||
      settings?.paymentSettings?.cod?.requireAdvanceFee
  );

  const [couponInput, setCouponInput] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = couponInput.trim();
    if (!cleanCode) return;

    setIsApplyingCoupon(true);
    setCouponError(null);

    try {
      const res = await applyCouponCode(cleanCode);
      if (res.success) {
        setCouponInput('');
      } else {
        setCouponError(res.message || 'Invalid or expired coupon code');
      }
    } catch {
      setCouponError('Failed to apply coupon. Please try again.');
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  // Dynamic SEO meta
  useEffect(() => {
    const store = settings?.storeName || 'UniqDrop';
    document.title = `Shopping Cart (${cart.length}) - ${store} Bangladesh`;

    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute(
        'content',
        `Review items in your shopping cart at ${store} Bangladesh.`
      );
    }

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) {
      canonicalEl.setAttribute('href', 'https://uniqdrop.shop/cart');
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [cart.length, settings?.storeName]);

  return (
    <div className="min-h-screen bg-slate-50/70 py-6 sm:py-8">
      <div className="max-w-[1320px] mx-auto px-3 sm:px-4">
        {/* Breadcrumb Navigation - Minimal & Premium */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px] mb-5 sm:mb-6 font-medium text-slate-500">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="hover:text-slate-900 transition-colors cursor-pointer"
          >
            Home
          </button>
          <span className="text-slate-300 select-none">/</span>
          <span className="font-semibold text-slate-900">
            Cart
          </span>
        </nav>

        {/* Empty Cart State */}
        {cart.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center my-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl mx-auto flex items-center justify-center mb-4">
              <ShoppingBag className="w-8 h-8 stroke-[1.5]" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">
              Your cart is empty
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mb-6">
              Looks like you haven't added any products to your cart yet.
            </p>
            <button
              onClick={() => setActiveTab('shop')}
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl shadow-md shadow-blue-600/20 text-xs sm:text-sm transition-all active:scale-95 cursor-pointer"
            >
              <span>Continue Shopping</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* Cart Items & Summary Grid (60/40 split on desktop) */
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,60fr)_minmax(0,40fr)] gap-5 lg:gap-6 items-start">
            {/* Left: Cart Items Table */}
            <div className="bg-white rounded-2xl border border-blue-200/80 shadow-xs overflow-hidden">
              {/* Desktop Table Header */}
              <div className="hidden sm:grid grid-cols-12 gap-4 px-5 sm:px-6 py-3.5 bg-slate-50 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <div className="col-span-5">Product</div>
                <div className="col-span-2 text-center">Price</div>
                <div className="col-span-3 text-center">Quantity</div>
                <div className="col-span-2 text-right">Total</div>
              </div>

              {/* Items List */}
              <div className="divide-y divide-slate-100">
                {cart.map((item, idx) => {
                  const variantMatch = {
                    selectedVariantId: item.selectedVariant?.id,
                    selectedSpec: item.selectedSpec,
                    selectedColor: item.selectedColor,
                    selectedSize: item.selectedSize,
                  };
                  const unitPrice = item.selectedVariant?.price || item.product.salePrice;
                  const lineTotal = unitPrice * item.quantity;
                  const itemImage =
                    item.selectedVariant?.image ||
                    item.product.images?.[0] ||
                    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e';

                  return (
                    <div
                      key={`${item.product.id}-${idx}`}
                      className="p-4 sm:p-5 transition-colors hover:bg-slate-50/40"
                    >
                      <div className="sm:grid sm:grid-cols-12 sm:gap-4 sm:items-center">
                        {/* Product Info (Col 1-5) */}
                        <div className="sm:col-span-5 flex gap-3.5 items-start">
                          <div
                            onClick={() => openProductDetail(item.product)}
                            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 cursor-pointer group"
                          >
                            <img
                              src={itemImage}
                              alt={item.product.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            {/* Top Title Row: Product Name + Mobile Delete Button */}
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                onClick={() => openProductDetail(item.product)}
                                className="text-[14px] font-semibold text-slate-900 hover:text-blue-600 transition-colors leading-snug cursor-pointer line-clamp-2 flex-1"
                              >
                                {item.product.name}
                              </h3>
                              <button
                                type="button"
                                onClick={() => removeFromCart(item.product.id, variantMatch)}
                                className="sm:hidden p-1 text-slate-400 hover:text-rose-600 transition-colors shrink-0 cursor-pointer -mr-1 -mt-0.5 active:scale-90"
                                title="Remove item"
                                aria-label="Remove item"
                              >
                                <X className="w-4 h-4 stroke-[1.8]" />
                              </button>
                            </div>

                            {/* Variant / Option Details */}
                            <ItemVariantMeta
                              selectedVariant={item.selectedVariant}
                              selectedSpec={item.selectedSpec}
                              selectedColor={item.selectedColor}
                              selectedSize={item.selectedSize}
                              className="mt-1"
                            />

                            {/* Mobile Layout: Stepper on Left, Amount on Right */}
                            <div className="sm:hidden flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
                              <QuantityStepper
                                size="md"
                                quantity={item.quantity}
                                itemName={item.product.name}
                                onDecrease={() => updateCartQuantity(item.product.id, item.quantity - 1, variantMatch)}
                                onIncrease={() => updateCartQuantity(item.product.id, item.quantity + 1, variantMatch)}
                              />

                              <span className="font-bold text-blue-600 text-[14px] tabular-nums">
                                ৳{lineTotal.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Desktop: Unit Price */}
                        <div className="hidden sm:block sm:col-span-2 text-center text-[14px] font-bold text-blue-600 tabular-nums">
                          ৳{unitPrice.toLocaleString()}
                        </div>

                        {/* Desktop: Quantity Stepper */}
                        <div className="hidden sm:flex sm:col-span-3 justify-center">
                          <QuantityStepper
                            size="md"
                            quantity={item.quantity}
                            itemName={item.product.name}
                            onDecrease={() => updateCartQuantity(item.product.id, item.quantity - 1, variantMatch)}
                            onIncrease={() => updateCartQuantity(item.product.id, item.quantity + 1, variantMatch)}
                          />
                        </div>

                        {/* Desktop: Line Total & Delete Button */}
                        <div className="hidden sm:flex sm:col-span-2 items-center justify-end gap-2.5">
                          <span className="text-[14px] font-bold text-blue-600 tabular-nums">
                            ৳{lineTotal.toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.product.id, variantMatch)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50/70 rounded-lg transition-colors shrink-0 cursor-pointer active:scale-90"
                            title="Remove item"
                            aria-label="Remove item"
                          >
                            <X className="w-4 h-4 stroke-[1.8]" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Order Summary (40% on desktop) */}
            <div>
              <div className="bg-white rounded-2xl border border-blue-200/80 p-4 sm:p-6 space-y-3.5 shadow-xs sticky top-24">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 pb-3 border-b border-slate-100">
                  Order Summary
                </h2>

                {/* Delivery Zone - Minimal Compact Buttons */}
                <div className="space-y-1.5">
                  <div className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-blue-600" />
                    <span>Delivery Zone</span>
                  </div>

                  <div className="relative grid grid-cols-2 gap-1.5 bg-slate-100/90 p-1 rounded-xl select-none">
                    <button
                      type="button"
                      onClick={() => setDeliveryLocation('Inside Dhaka')}
                      className={`relative h-9 px-2 rounded-lg text-xs sm:text-sm whitespace-nowrap transition-colors duration-200 z-10 cursor-pointer flex items-center justify-center ${
                        deliveryLocation === 'Inside Dhaka'
                          ? 'text-white'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {deliveryLocation === 'Inside Dhaka' && (
                        <motion.div
                          layoutId="cartDeliveryZonePill"
                          className="absolute inset-0 bg-blue-600 rounded-lg shadow-xs pointer-events-none"
                          transition={{
                            type: 'spring',
                            stiffness: 450,
                            damping: 35,
                          }}
                        />
                      )}
                      <motion.span
                        className="relative z-10 flex items-center justify-center gap-1 sm:gap-1.5 font-semibold text-center"
                        animate={{
                          scale: deliveryLocation === 'Inside Dhaka' ? 1.02 : 0.98,
                        }}
                        transition={{
                          type: 'spring',
                          stiffness: 450,
                          damping: 35,
                        }}
                      >
                        <span>Inside Dhaka</span>
                        <span
                          className={`text-[11px] sm:text-xs transition-colors duration-200 ${
                            deliveryLocation === 'Inside Dhaka'
                              ? 'text-blue-100 font-medium'
                              : 'text-slate-500 font-normal'
                          }`}
                        >
                          (৳{insideZoneRate})
                        </span>
                      </motion.span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryLocation('Outside Dhaka')}
                      className={`relative h-9 px-2 rounded-lg text-xs sm:text-sm whitespace-nowrap transition-colors duration-200 z-10 cursor-pointer flex items-center justify-center ${
                        deliveryLocation === 'Outside Dhaka'
                          ? 'text-white'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {deliveryLocation === 'Outside Dhaka' && (
                        <motion.div
                          layoutId="cartDeliveryZonePill"
                          className="absolute inset-0 bg-blue-600 rounded-lg shadow-xs pointer-events-none"
                          transition={{
                            type: 'spring',
                            stiffness: 450,
                            damping: 35,
                          }}
                        />
                      )}
                      <motion.span
                        className="relative z-10 flex items-center justify-center gap-1 sm:gap-1.5 font-semibold text-center"
                        animate={{
                          scale: deliveryLocation === 'Outside Dhaka' ? 1.02 : 0.98,
                        }}
                        transition={{
                          type: 'spring',
                          stiffness: 450,
                          damping: 35,
                        }}
                      >
                        <span>Outside Dhaka</span>
                        <span
                          className={`text-[11px] sm:text-xs transition-colors duration-200 ${
                            deliveryLocation === 'Outside Dhaka'
                              ? 'text-blue-100 font-medium'
                              : 'text-slate-500 font-normal'
                          }`}
                        >
                          (৳{outsideZoneRate})
                        </span>
                      </motion.span>
                    </button>
                  </div>
                </div>

                {/* Coupon Code Section - Minimal */}
                <div className="py-3.5 border-t border-b border-slate-100 space-y-1.5">
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200/80 px-2.5 py-1.5 rounded-xl text-sm">
                      <div className="flex items-center gap-1.5 text-emerald-800 font-semibold min-w-0">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          "{appliedCoupon.code}" (
                          {appliedCoupon.discountType === 'free_shipping'
                            ? 'Free Delivery'
                            : `-৳${discountAmount}`}
                          )
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={removeCoupon}
                        className="text-xs text-rose-600 hover:underline font-semibold shrink-0 ml-2 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleApplyCoupon} className="space-y-1">
                      <div className="flex gap-1.5">
                        <div className="relative flex-1 min-w-0">
                          <input
                            type="text"
                            value={couponInput}
                            onChange={(e) => {
                              setCouponInput(e.target.value);
                              if (couponError) setCouponError(null);
                            }}
                            placeholder="Coupon code"
                            className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-2.5 text-sm font-bold text-slate-900 uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                          />
                          <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                        <button
                          type="submit"
                          disabled={isApplyingCoupon || !couponInput.trim()}
                          style={{ backgroundColor: 'var(--brand-secondary, #0f172a)' }}
                          className="hover:opacity-90 disabled:bg-slate-300 text-white font-semibold text-sm px-4 py-2.5 rounded-xl transition-all cursor-pointer shrink-0 shadow-xs"
                        >
                          {isApplyingCoupon ? '...' : 'Apply'}
                        </button>
                      </div>
                      {couponError && (
                        <p className="text-xs text-rose-600 font-semibold">{couponError}</p>
                      )}
                    </form>
                  )}
                </div>

                {/* Price Breakdown */}
                <div className="space-y-2.5 text-sm text-slate-600">
                  <div className="flex justify-between font-medium">
                    <span>Subtotal</span>
                    <span className="font-medium text-slate-900">৳{cartSubtotal.toLocaleString()}</span>
                  </div>

                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600 font-semibold">
                      <span>Coupon Discount</span>
                      <span>-৳{discountAmount.toLocaleString()}</span>
                    </div>
                  )}

                  {appliedCoupon && appliedCoupon.discountType === 'free_shipping' && (
                    <div className="flex justify-between text-emerald-600 font-semibold">
                      <span>Coupon Applied ({appliedCoupon.code})</span>
                      <span>Free Delivery</span>
                    </div>
                  )}

                  <div className="flex justify-between items-center font-medium">
                    <span className="flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-emerald-600" />
                      <span>Delivery Charge ({deliveryLocation})</span>
                    </span>
                    {deliveryFee === 0 || isCartFreeDelivery || (appliedCoupon && appliedCoupon.discountType === 'free_shipping') ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full text-xs">
                        <span className="line-through text-slate-400 font-normal text-[11px]">
                          ৳{deliveryLocation === 'Inside Dhaka' ? insideZoneRate : outsideZoneRate}
                        </span>
                        <span>Free Delivery</span>
                      </span>
                    ) : (
                      <span className="font-medium text-slate-900">৳{deliveryFee}</span>
                    )}
                  </div>

                  {/* Total Amount */}
                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-200">
                    <span className="text-base sm:text-lg font-bold text-slate-900">Total</span>
                    <span className="text-xl sm:text-2xl font-bold text-blue-600">
                      ৳{cartTotal.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Proceed to Checkout CTA */}
                <button
                  type="button"
                  onClick={() => setActiveTab('checkout')}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3.5 rounded-xl shadow-md shadow-blue-600/25 flex items-center justify-center gap-2 text-[15px] sm:text-base tracking-normal transition-all active:scale-95 cursor-pointer mt-1"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
