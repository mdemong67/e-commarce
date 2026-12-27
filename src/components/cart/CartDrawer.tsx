import React from 'react';
import { useShop } from '../../context/ShopContext';
import { motion, AnimatePresence } from 'motion/react';
import { ItemVariantMeta } from '../common/ItemVariantMeta';
import { QuantityStepper } from '../common/QuantityStepper';
import {
  X,
  ShoppingCart,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

export const CartDrawer: React.FC = () => {
  const {
    isCartOpen,
    setIsCartOpen,
    cart,
    updateCartQuantity,
    removeFromCart,
    cartSubtotal,
    setActiveTab,
    openProductDetail,
  } = useShop();

  const handleProceedToCheckout = () => {
    setIsCartOpen(false);
    setActiveTab('checkout');
  };

  return (
    <AnimatePresence>
      {isCartOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Overlay Background */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={() => setIsCartOpen(false)}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs cursor-pointer"
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex">
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', ease: [0.16, 1, 0.3, 1], duration: 0.35 }}
              className="w-[75vw] max-w-[340px] sm:w-[420px] sm:max-w-md bg-white shadow-2xl flex flex-col"
            >
          {/* Header - Matches Bottom Slate-50 Theme */}
          <div className="p-3.5 sm:p-5 bg-slate-50 text-slate-900 flex items-center justify-between border-b border-slate-200 space-y-0 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white text-slate-800 border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
                <ShoppingCart className="w-4.5 h-4.5 text-slate-700" />
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-[16px] sm:text-[18px] text-slate-900 leading-tight truncate">Shopping Cart</h2>
                <p className="text-[11.5px] sm:text-xs text-slate-500 font-medium">
                  {cart.length} {cart.length === 1 ? 'item' : 'items'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsCartOpen(false)}
              aria-label="Close shopping cart"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer shrink-0 -mr-1.5 sm:-mr-2 active:scale-95"
            >
              <X className="w-4.5 h-4.5 sm:w-5 sm:h-5 stroke-[1.4]" />
              <span className="text-[14px] sm:text-[16px] font-semibold leading-none select-none">Close</span>
            </button>
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 divide-y divide-slate-100">
            {cart.length > 0 ? (
              cart.map((item, idx) => {
                const variantMatch = {
                  selectedVariantId: item.selectedVariant?.id,
                  selectedSpec: item.selectedSpec,
                  selectedColor: item.selectedColor,
                  selectedSize: item.selectedSize,
                };
                const unitPrice = item.selectedVariant?.price || item.product.salePrice;
                const lineTotal = unitPrice * item.quantity;

                return (
                <div key={idx} className="py-3.5 sm:py-4 first:pt-1 last:pb-1 flex items-start gap-3 min-w-0">
                  <img
                    src={item.selectedVariant?.image || (item.product?.images && item.product.images[0]) || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e'}
                    alt={item.product?.name || 'Product'}
                    onClick={() => {
                      setIsCartOpen(false);
                      openProductDetail(item.product);
                    }}
                    className="w-[64px] h-[64px] sm:w-[68px] sm:h-[68px] aspect-square object-cover rounded-xl border border-slate-100/90 shrink-0 mt-0.5 shadow-2xs cursor-pointer hover:opacity-90 transition-opacity"
                  />
                  <div className="flex-1 min-w-0">
                    {/* Top Row: Full Title + Delete Button */}
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        onClick={() => {
                          setIsCartOpen(false);
                          openProductDetail(item.product);
                        }}
                        className="font-medium text-slate-900 text-[15px] sm:text-[15.5px] leading-snug break-words flex-1 min-w-0 cursor-pointer hover:text-blue-600 transition-colors"
                      >
                        {item.product.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product.id, variantMatch)}
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50/70 rounded-lg transition-colors shrink-0 cursor-pointer -mt-0.5 active:scale-90"
                        title="Remove item"
                        aria-label={`Remove ${item.product.name} from cart`}
                      >
                        <X className="w-4 h-4 sm:w-4.5 sm:h-4.5 stroke-[1.8]" />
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

                    {/* Bottom Row: Quantity Stepper (Left) + Blue Price (Right) */}
                    <div className="flex items-center justify-between gap-2 mt-2.5 flex-wrap">
                      <QuantityStepper
                        quantity={item.quantity}
                        itemName={item.product.name}
                        onDecrease={() => updateCartQuantity(item.product.id, item.quantity - 1, variantMatch)}
                        onIncrease={() => updateCartQuantity(item.product.id, item.quantity + 1, variantMatch)}
                      />

                      <span className="font-bold text-blue-600 text-[15px] sm:text-base whitespace-nowrap text-right tabular-nums ml-auto">
                        ৳{lineTotal.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
                );
              })
            ) : (
              <div className="text-center py-12 space-y-3">
                <ShoppingCart className="w-12 h-12 text-slate-300 mx-auto" />
                <p className="text-base font-bold text-slate-800">Your cart is empty</p>
                <p className="text-sm text-slate-500">
                  Add trending products to your cart to start shopping!
                </p>
              </div>
            )}
          </div>

          {/* Cart Summary & Action Buttons */}
          {cart.length > 0 && (
            <div className="p-3.5 sm:p-5 bg-slate-50 border-t border-slate-200 space-y-3 shrink-0">
              {/* Subtotal */}
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[20px] font-bold text-slate-800">Subtotal:</span>
                <span className="text-2xl sm:text-[26px] font-bold text-blue-600">
                  ৳{cartSubtotal.toLocaleString()}
                </span>
              </div>

              {/* Action Buttons: View Cart (Top) & Checkout (Bottom) */}
              <div className="space-y-2.5 pt-1">
                <button
                  onClick={() => {
                    setIsCartOpen(false);
                    setActiveTab('cart');
                  }}
                  className="w-full bg-white hover:bg-slate-100 text-slate-800 font-semibold py-3 rounded-xl border border-slate-300 flex items-center justify-center gap-2 text-sm transition-all active:scale-95 cursor-pointer shadow-2xs"
                >
                  <ShoppingCart className="w-4 h-4 text-slate-600" />
                  <span>View Cart</span>
                </button>

                <button
                  onClick={handleProceedToCheckout}
                  className="relative w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3.5 rounded-xl shadow-md shadow-blue-600/25 flex items-center justify-center text-sm sm:text-base transition-all active:scale-95 cursor-pointer"
                >
                  <span>Checkout</span>
                  <ArrowRight className="w-4 h-4 absolute right-4 inset-y-0 my-auto" />
                </button>
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-slate-600 font-medium pt-0.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Cash on Delivery & bKash Supported
              </div>
            </div>
          )}
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
