import React, { useState, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { Order } from '../../types';
import { ItemVariantMeta } from '../common/ItemVariantMeta';
import { printOrderInvoice } from '../../utils/printInvoice';
import { trackPurchase } from '../../utils/tracking';
import {
  CheckCircle2,
  Truck,
  Phone,
  MapPin,
  Compass,
  Download,
} from 'lucide-react';

interface OrderSuccessPageProps {
  orderId?: string;
}

export const OrderSuccessPage: React.FC<OrderSuccessPageProps> = ({ orderId }) => {
  const { orders, products, setActiveTab, trackOrderQuery, settings, user } = useShop();

  // Helper to extract stored order from sessionStorage / localStorage
  const getStoredOrder = (): Order | null => {
    try {
      const saved = localStorage.getItem('uniqdrop_last_placed_order');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id) return parsed;
      }
    } catch { }
    return null;
  };

  // Helper to get effective order ID (strictly scoped to current session/order)
  const getEffectiveOrderId = (): string => {
    const id = (orderId || '').trim();
    if (id && id !== 'UD-89231') return id;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const urlId = urlParams.get('id') || urlParams.get('orderId');
      if (urlId && urlId.trim() !== 'UD-89231') return urlId.trim();
    } catch { }
    try {
      const storedId = sessionStorage.getItem('uniqdrop_last_order_id') || localStorage.getItem('uniqdrop_last_order_id');
      if (storedId && storedId.trim() !== 'UD-89231') return storedId.trim();
    } catch { }
    const stored = getStoredOrder();
    if (stored?.id && stored.id !== 'UD-89231') return stored.id;
    return '';
  };

  const [order, setOrder] = useState<Order | null>(() => {
    const effectiveId = getEffectiveOrderId();
    const cleanId = effectiveId.replace(/^#/, '').toLowerCase();

    if (cleanId) {
      // 1. Check in orders state by exact matching ID
      const foundInState = orders.find((o) => (o.id || '').replace(/^#/, '').toLowerCase() === cleanId);
      if (foundInState) return foundInState;

      // 2. Check in localStorage if ID matches
      const stored = getStoredOrder();
      if (stored && (stored.id || '').replace(/^#/, '').toLowerCase() === cleanId) return stored;
    }

    const stored = getStoredOrder();
    if (stored) return stored;
    return null;
  });

  const [isLoadingOrder, setIsLoadingOrder] = useState<boolean>(() => {
    const effectiveId = getEffectiveOrderId();
    return Boolean(!order && effectiveId && effectiveId !== 'UD-89231');
  });

  useEffect(() => {
    const effectiveId = getEffectiveOrderId();
    const cleanId = effectiveId.replace(/^#/, '').toLowerCase();

    // Check in orders list
    const found = orders.find((o) => (o.id || '').replace(/^#/, '').toLowerCase() === cleanId);
    if (found) {
      setOrder(found);
      setIsLoadingOrder(false);
      try { localStorage.setItem('uniqdrop_last_placed_order', JSON.stringify(found)); } catch { }
      return;
    }

    // Try tracking query if ID is specific
    if (effectiveId && effectiveId !== 'UD-89231') {
      setIsLoadingOrder(true);
      trackOrderQuery(effectiveId)
        .then((res) => {
          if (res && res.length > 0) {
            setOrder(res[0]);
            try { localStorage.setItem('uniqdrop_last_placed_order', JSON.stringify(res[0])); } catch { }
          }
        })
        .finally(() => {
          setIsLoadingOrder(false);
        });
    } else {
      setIsLoadingOrder(false);
    }
  }, [orderId, orders]);

  // TRK-06: Fire deduplicated browser Purchase event for verified online gateway payments returning to /order-success
  useEffect(() => {
    if (!order || !order.id || order.id === 'UD-89231') return;
    const isDirectOnlineGateway =
      order.paymentMethod === 'SSLCommerz / Card' ||
      (order.paymentMethod === 'bKash' && settings?.paymentSettings?.bkash?.mode === 'api') ||
      (order.paymentMethod === 'Nagad' && settings?.paymentSettings?.nagad?.mode === 'api');
    if (!isDirectOnlineGateway || order.paymentStatus === 'Paid') {
      trackPurchase(order, products);
    }
  }, [order, products, settings?.paymentSettings]);

  // AUD-22: Never fabricate a fake placeholder order ("Ordered Product" / ৳1260) if no real order is found
  if (!order) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-10 text-center shadow-xs space-y-4">
          <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
            <Compass className="w-8 h-8 text-slate-500" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {isLoadingOrder ? 'Loading Your Order Confirmation...' : 'Order Details Not Found'}
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {isLoadingOrder
              ? 'Please wait a moment while we fetch your order summary.'
              : 'We could not find a recent order in this session. You can look up your order anytime using your Order ID or phone number.'}
          </p>
          {!isLoadingOrder && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('tracking')}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Track Your Order
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('shop')}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeOrder: Order = order;

  return (
    <div className="max-w-4xl mx-auto py-6 sm:py-10 px-3 sm:px-4 space-y-5 sm:space-y-8 print:p-0">
      {/* Top Hero Thank You Card (Matching Reference Image Style with Clean Animation & Action Buttons) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 py-6 px-4 sm:p-10 text-center shadow-xs space-y-4">
        <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-emerald-50 border-2 border-emerald-500/30 flex items-center justify-center mx-auto shadow-2xs">
          <CheckCircle2 className="w-11 h-11 sm:w-12 sm:h-12 text-emerald-500 animate-in zoom-in-75 duration-300" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Thank You For Your Order!
          </h1>
          <p className="text-sm sm:text-base text-slate-600 font-medium">
            Your Order ID is <span className="font-bold text-blue-600">{activeOrder.id}</span>.
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto pt-1 leading-relaxed">
            We have received your order. Our team will contact you shortly on{' '}
            <span className="font-bold text-slate-800">{activeOrder.customerPhone}</span> to confirm shipment.
          </p>
        </div>
        <div className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={() => {
              const cleanId = (activeOrder.id || '').trim().replace(/^#/, '');
              if (cleanId) {
                try { sessionStorage.setItem('uniqdrop_track_order_id', cleanId); } catch { }
                try {
                  const url = new URL(window.location.href);
                  url.pathname = '/tracking';
                  url.searchParams.set('id', cleanId);
                  window.history.pushState({}, '', url.toString());
                } catch { }
              }
              setActiveTab('tracking');
            }}
            style={{ backgroundColor: 'var(--brand-secondary, #0f172a)' }}
            className="hover:opacity-90 text-white font-semibold px-8 sm:px-10 min-w-[200px] sm:min-w-[220px] py-[11px] sm:py-[13px] rounded-xl text-xs sm:text-sm shadow-xs transition-all active:scale-98 cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Truck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Track Your Order</span>
          </button>
        </div>
      </div>

      {/* Separate Order Metadata Card (Order Date, Payment Method, Order Status) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 min-[360px]:p-4 sm:p-6 shadow-xs">
        <div className="flex items-start justify-between gap-2 sm:gap-6 w-full">
          {/* Column 1: Order Date */}
          <div className="space-y-1 text-left flex flex-col items-start min-w-0">
            <span className="text-[11px] sm:text-[12px] font-semibold text-slate-400 uppercase tracking-wider block whitespace-nowrap text-left">
              Order Date
            </span>
            <div className="font-semibold text-slate-900 text-xs sm:text-sm flex items-center pt-0.5 min-h-[28px]">
              <div className="min-w-0 leading-tight sm:leading-snug text-left">
                <span className="block sm:inline font-semibold text-[11px] sm:text-sm text-slate-900 whitespace-nowrap">
                  {new Date(activeOrder.createdAt).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
                <span className="block sm:inline sm:before:content-[',_'] text-[10px] sm:text-xs text-slate-500 font-normal sm:font-semibold sm:text-slate-900 whitespace-nowrap">
                  {new Date(activeOrder.createdAt).toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </span>
              </div>
            </div>
          </div>

          {/* Column 2: Payment Method */}
          <div className="space-y-1 text-left flex flex-col items-start min-w-0">
            <span className="text-[11px] sm:text-[12px] font-semibold text-slate-400 uppercase tracking-wider block whitespace-nowrap text-left">
              Payment Method
            </span>
            <div className="pt-0.5 flex justify-start w-full min-h-[28px] items-center">
              {(() => {
                const isCod =
                  !activeOrder.paymentMethod ||
                  activeOrder.paymentMethod.toLowerCase().includes('cash on delivery') ||
                  activeOrder.paymentMethod.toLowerCase() === 'cod';
                return (
                  <span
                    className={`inline-flex items-center gap-1 sm:gap-1.5 font-semibold text-[11px] sm:text-xs px-2 sm:px-3 py-0.5 sm:py-1 rounded-full border shadow-2xs whitespace-nowrap shrink-0 ${isCod
                      ? 'bg-amber-50 text-amber-800 border-amber-200/80'
                      : activeOrder.paymentStatus === 'Paid'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                        : 'bg-blue-50 text-blue-800 border-blue-200/80'
                      }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isCod ? 'bg-amber-500' : activeOrder.paymentStatus === 'Paid' ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                    <span className="whitespace-nowrap">{isCod ? 'Cash on Delivery' : `${activeOrder.paymentMethod}`}</span>
                  </span>
                );
              })()}
            </div>
          </div>

          {/* Column 3: Order Status (Shortened to "Status" on mobile) */}
          <div className="space-y-1 text-left flex flex-col items-start min-w-0 shrink-0">
            <span className="text-[11px] sm:text-[12px] font-semibold text-slate-400 uppercase tracking-wider block whitespace-nowrap text-left">
              <span className="sm:hidden">Status</span>
              <span className="hidden sm:inline">Order Status</span>
            </span>
            <div className="pt-0.5 flex justify-start w-full min-h-[28px] items-center">
              <span className="inline-flex items-center gap-1 sm:gap-1.5 font-semibold text-[11px] sm:text-xs px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse shrink-0" />
                <span className="whitespace-nowrap">{activeOrder.orderStatus}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Separate Order Summary Card (Items + Pricing Breakdown, directly below Order Metadata) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 min-[360px]:p-4 sm:p-6 shadow-xs space-y-4">
        <h3 className="text-base sm:text-lg font-bold text-slate-900 pb-3 border-b border-slate-100">
          Order Summary
        </h3>

        {/* Purchased Items List (no inner box so content has full card width) */}
        <div className="divide-y divide-slate-100 overflow-x-hidden">
          {activeOrder.items.map((item, idx) => (
            <div key={idx} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
                <img
                  src={item.image}
                  alt={item.productName}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-slate-200/70 bg-slate-50 shrink-0 shadow-2xs"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium text-slate-900 text-[13px] sm:text-[15px] leading-snug line-clamp-2 max-w-[85%] sm:max-w-[90%]">
                    {item.productName}
                  </p>
                  <ItemVariantMeta
                    selectedVariant={item.selectedVariant}
                    selectedVariation={item.selectedVariation}
                    selectedColor={item.selectedColor}
                    selectedSize={item.selectedSize}
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                    <span>Qty: <strong className="font-semibold text-slate-800">{item.quantity}</strong></span>
                    <span>•</span>
                    <span>Unit: <strong className="font-semibold text-slate-800">৳{item.price.toLocaleString()}</strong></span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="font-bold text-slate-900 text-sm sm:text-base block">
                  ৳{(item.price * item.quantity).toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-400 font-medium block">Total</span>
              </div>
            </div>
          ))}
        </div>

        {/* Pricing Summary */}
        <div className="space-y-2.5 text-[13px] sm:text-sm text-slate-600 w-full pt-3.5 border-t border-slate-100">
          <div className="flex justify-between items-center">
            <span className="font-medium text-slate-600">Subtotal</span>
            <span className="font-semibold text-slate-900">৳{activeOrder.subtotal.toLocaleString()}</span>
          </div>
          {activeOrder.discountAmount > 0 && (
            <div className="flex justify-between items-center text-emerald-600 font-semibold">
              <span>Discount</span>
              <span>-৳{activeOrder.discountAmount.toLocaleString()}</span>
            </div>
          )}
          <div className="flex justify-between items-center">
            <span className="font-medium text-slate-600">Delivery Fee</span>
            <span className="font-semibold text-slate-900">৳{activeOrder.deliveryFee}</span>
          </div>
          <div className="flex justify-between items-center text-sm sm:text-base font-bold text-slate-900 pt-3 border-t border-slate-200/80">
            <span>Total Amount</span>
            <span className="text-base sm:text-lg text-blue-600 font-bold">৳{activeOrder.totalAmount.toLocaleString()}</span>
          </div>

          {activeOrder.advancePayment && activeOrder.advancePayment.required && (() => {
            const isVerified = activeOrder.advancePayment.verified === true;
            const hasSubmittedProof = Boolean(activeOrder.advancePayment.trxId?.trim() || activeOrder.advancePayment.senderNumber?.trim());
            const netDue = isVerified
              ? Math.max(0, activeOrder.totalAmount - activeOrder.advancePayment.amount)
              : activeOrder.totalAmount;
            return (
              <div className="pt-2.5 border-t border-amber-200/80 space-y-1.5 bg-amber-50/70 p-3 sm:p-3.5 rounded-xl border border-amber-200 w-full">
                <div className="flex justify-between items-center text-amber-950 font-bold text-xs sm:text-sm">
                  <span>
                    {isVerified
                      ? `Advance Delivery Charge Verified (${activeOrder.advancePayment.method}):`
                      : hasSubmittedProof
                        ? `Advance Delivery Charge Submitted — Pending Verification (${activeOrder.advancePayment.method}):`
                        : `Advance Delivery Charge Required (${activeOrder.advancePayment.method}):`}
                  </span>
                  <span className="font-bold text-amber-800">
                    {isVerified ? `-৳${activeOrder.advancePayment.amount}` : `৳${activeOrder.advancePayment.amount}`}
                  </span>
                </div>
                {hasSubmittedProof && (
                  <div className="text-[11px] text-amber-900/80">
                    TrxID: <strong className="text-slate-900 uppercase font-bold">{activeOrder.advancePayment.trxId || 'N/A'}</strong> | Sender: <span className="font-semibold text-slate-800">{activeOrder.advancePayment.senderNumber || 'N/A'}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-xs sm:text-sm font-bold text-slate-900 pt-1.5 border-t border-amber-200">
                  <span>{isVerified ? 'Due on Delivery:' : 'Current Due (until advance verified):'}</span>
                  <span className="text-emerald-700 font-bold text-sm sm:text-base">৳{netDue.toLocaleString()}</span>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Customer Info & Delivery Address (Standalone Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Contact Info Card (1st Box) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 min-[360px]:p-4 sm:p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-800 border border-slate-200/80 flex items-center justify-center shrink-0 shadow-2xs">
              <Phone className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-900 text-sm leading-tight">Contact Information</h4>
          </div>

          <div className="space-y-2 text-xs sm:text-[13px]">
            <div>
              <span className="text-[12px] font-semibold text-slate-400 uppercase tracking-wider block">Name</span>
              <p className="font-semibold text-slate-900 text-[14px] leading-snug">{activeOrder.shippingAddress.fullName || 'Customer'}</p>
            </div>
            <div>
              <span className="text-[12px] font-semibold text-slate-400 uppercase tracking-wider block">Phone Number</span>
              <p className="font-semibold text-slate-900 text-[14px] leading-snug">{activeOrder.customerPhone}</p>
            </div>
            <div>
              <span className="text-[12px] font-semibold text-slate-400 uppercase tracking-wider block">Email Address</span>
              <p className="font-medium text-slate-700 text-[14px] leading-snug truncate">{activeOrder.customerEmail || 'No email provided'}</p>
            </div>
          </div>
        </div>

        {/* Shipping Address Card (2nd Box) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 min-[360px]:p-4 sm:p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-800 border border-slate-200/80 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-900 text-sm leading-tight">Shipping Address</h4>
          </div>

          <div className="space-y-2 text-xs sm:text-[13px]">
            <div>
              <span className="text-[12px] font-semibold text-slate-400 uppercase tracking-wider block">Full Address</span>
              <p className="text-slate-800 font-medium text-[14px] leading-relaxed">{activeOrder.shippingAddress.address}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {activeOrder.shippingAddress.thana && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-700">
                  Thana: <strong className="text-slate-900 ml-1 font-semibold">{activeOrder.shippingAddress.thana}</strong>
                </span>
              )}
              {activeOrder.shippingAddress.district && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-700">
                  City: <strong className="text-slate-900 ml-1 font-semibold">{activeOrder.shippingAddress.district}</strong>
                </span>
              )}
            </div>
            {activeOrder.deliveryLocation && (
              <div className="pt-0.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/90 text-xs font-medium text-slate-700">
                  <span className="text-slate-500 font-normal">Zone:</span>
                  <strong className="font-semibold text-slate-900">{activeOrder.deliveryLocation}</strong>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons Row: Continue Shopping & Download Invoice */}
      <div className="flex flex-row items-center justify-center gap-2 sm:gap-3 w-full pt-1 print:hidden">
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className="flex-1 sm:flex-initial bg-[#2563eb] hover:bg-blue-700 text-white font-semibold px-2.5 sm:px-7 py-[11px] sm:py-[13px] rounded-xl text-xs sm:text-sm shadow-xs transition-all active:scale-98 cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap"
        >
          <Compass className="w-4 h-4 shrink-0" />
          <span>Continue Shopping</span>
        </button>
        <button
          type="button"
          onClick={() => printOrderInvoice(activeOrder, settings)}
          style={{ backgroundColor: 'var(--brand-secondary, #0f172a)' }}
          className="flex-1 sm:flex-initial hover:opacity-90 text-white font-semibold px-2.5 sm:px-7 py-[11px] sm:py-[13px] rounded-xl text-xs sm:text-sm shadow-xs transition-all active:scale-98 cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap"
        >
          <Download className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Download Invoice</span>
        </button>
      </div>
    </div>
  );
};
