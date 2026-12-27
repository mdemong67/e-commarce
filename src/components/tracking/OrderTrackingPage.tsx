import React, { useState } from 'react';
import { useShop } from '../../context/ShopContext';
import { Order, OrderStatus } from '../../types';
import { getEffectivePaymentStatus } from '../../utils/orderStatus';
import { getApiUrl } from '../../utils/api';
import { ItemVariantMeta } from '../common/ItemVariantMeta';
import {
  Search,
  Truck,
  CheckCircle2,
  PackageCheck,
  PackageSearch,
  MapPin,
  Calendar,
  AlertCircle,
  Phone,
  CreditCard,
  Loader2,
} from 'lucide-react';

const ORDER_STEPS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Shipped',
  'Delivered',
];

export const OrderTrackingPage: React.FC = () => {
  const { trackOrderQuery, showToast, orders, settings } = useShop();
  const [queryInput, setQueryInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [trackedOrders, setTrackedOrders] = useState<Order[] | null>(null);
  const [paymentBanner, setPaymentBanner] = useState<'failed' | 'cancelled' | null>(null);
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);
  const [retryPhoneByOrder, setRetryPhoneByOrder] = useState<Record<string, string>>({});

  // Auto-search if an order ID is provided via URL params or session storage
  React.useEffect(() => {
    let orderIdParam = '';
    try {
      const params = new URLSearchParams(window.location.search);
      const paymentParam = (params.get('payment') || '').trim().toLowerCase();
      if (paymentParam === 'failed' || paymentParam === 'cancelled') {
        setPaymentBanner(paymentParam);
      }
      orderIdParam =
        params.get('id') ||
        params.get('orderId') ||
        params.get('order') ||
        params.get('query') ||
        sessionStorage.getItem('uniqdrop_track_order_id') ||
        '';
    } catch { }

    if (orderIdParam && orderIdParam.trim()) {
      const cleanId = orderIdParam.trim().replace(/^#/, '');
      setQueryInput(cleanId);
      try {
        sessionStorage.removeItem('uniqdrop_track_order_id');
      } catch { }

      setLoading(true);
      trackOrderQuery(cleanId)
        .then((results) => {
          setTrackedOrders(results);
          if (results.length === 0) {
            showToast('No matching order found', 'error');
          }
        })
        .catch(() => {
          showToast('Error searching order tracking', 'error');
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryInput.trim()) {
      showToast('Please enter an Order ID or Phone Number', 'warning');
      return;
    }

    try {
      setLoading(true);
      const results = await trackOrderQuery(queryInput);
      setTrackedOrders(results);
      if (results.length === 0) {
        showToast('No matching order found', 'error');
      }
    } catch {
      showToast('Error searching order tracking', 'error');
    } finally {
      setLoading(false);
    }
  };

  const getStepStatusIndex = (currentStatus: OrderStatus) => {
    if (currentStatus === 'Cancelled' || currentStatus === 'Returned') return -1;
    if (currentStatus === 'Delivered') return 3;
    if (currentStatus === 'Shipped' || currentStatus === 'Out for Delivery') return 2;
    if (currentStatus === 'Confirmed') return 1;
    return 0; // 'Pending'
  };

  const getRetryGatewayEndpoint = (order: Order): string | null => {
    if (order.paymentStatus === 'Paid' || order.orderStatus === 'Cancelled' || order.orderStatus === 'Returned') {
      return null;
    }
    const ps = settings?.paymentSettings;
    if (order.paymentMethod === 'SSLCommerz / Card' && ps?.sslcommerz?.enabled) {
      return '/api/payments/sslcommerz/initiate';
    }
    if (order.paymentMethod === 'bKash' && ps?.bkash?.enabled && ps?.bkash?.mode === 'api') {
      return '/api/payments/bkash/initiate';
    }
    if (order.paymentMethod === 'Nagad' && ps?.nagad?.enabled && ps?.nagad?.mode === 'api') {
      return '/api/payments/nagad/initiate';
    }
    return null;
  };

  const handleRetryOnlinePayment = async (order: Order) => {
    const endpoint = getRetryGatewayEndpoint(order);
    if (!endpoint) return;

    let storedToken = '';
    try {
      storedToken = sessionStorage.getItem(`uniqdrop_order_pay_token_${order.id}`) || '';
    } catch { }

    const enteredPhone = (retryPhoneByOrder[order.id] || '').trim();
    if (!storedToken && enteredPhone.replace(/\D/g, '').length < 11) {
      showToast('Please enter the 11-digit phone number used on this order to verify and retry payment.', 'warning');
      return;
    }

    setRetryingOrderId(order.id);
    try {
      const res = await fetch(getApiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          ...(storedToken ? { paymentToken: storedToken } : {}),
          ...(enteredPhone ? { customerPhone: enteredPhone } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.gatewayUrl) {
        window.location.href = data.gatewayUrl;
        return;
      }
      showToast(data?.error || 'Unable to restart payment session. Please verify your phone number and try again.', 'error');
    } catch {
      showToast('Network error connecting to payment gateway. Please try again.', 'error');
    } finally {
      setRetryingOrderId(null);
    }
  };

  return (
    <div className="max-w-3xl lg:max-w-4xl mx-auto py-8 sm:py-16 lg:py-20 px-3 sm:px-6 space-y-6 sm:space-y-9">
      {paymentBanner && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 text-xs sm:text-sm font-medium ${paymentBanner === 'cancelled'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
        >
          <AlertCircle
            className={`w-5 h-5 shrink-0 mt-0.5 ${paymentBanner === 'cancelled' ? 'text-amber-600' : 'text-rose-600'
              }`}
          />
          <div>
            <p className="font-bold">
              {paymentBanner === 'cancelled'
                ? 'Online Payment Cancelled'
                : 'Online Payment Failed or Unverified'}
            </p>
            <p className="mt-0.5 opacity-90">
              {paymentBanner === 'cancelled'
                ? 'Your payment was cancelled before completion. Your order is saved — you can retry payment below.'
                : 'We could not confirm your online payment. Your order is saved with Pending/Failed payment status — you can retry payment below or contact support.'}
            </p>
          </div>
        </div>
      )}
      {/* Top Banner Card (White Theme, Minimal & Premium) */}
      <div className="bg-white rounded-2xl sm:rounded-3xl px-4 py-8 min-[360px]:px-5 min-[360px]:py-9 sm:px-12 sm:py-16 md:py-20 text-center space-y-4 sm:space-y-5 relative overflow-hidden border border-blue-200 shadow-[0_0_25px_rgba(37,99,235,0.08)]">
        {/* Subtle Ambient Decorative Glows */}
        <div className="absolute -top-20 -right-20 w-56 h-56 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-56 h-56 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="w-14 h-14 bg-blue-50 border border-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto relative z-10">
          <Truck className="w-7 h-7 text-blue-600" />
        </div>
        <div className="space-y-1.5 relative z-10">
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 tracking-tight">Track Your Order</h1>
          <p className="text-slate-500 text-sm sm:text-base max-w-md mx-auto leading-relaxed">
            Enter your Order ID or Phone Number to view your live order status and delivery updates.
          </p>
        </div>

        {/* Search Bar Form */}
        <form onSubmit={handleSearch} className="max-w-lg mx-auto pt-2 flex gap-2 sm:gap-2.5 relative z-10">
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Order ID or Phone Number"
              className="w-full bg-slate-50/70 hover:bg-slate-50 focus:bg-white text-slate-900 text-sm sm:text-base pl-10 sm:pl-11 pr-3.5 sm:pr-4 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl border border-slate-200 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all placeholder:text-slate-400"
            />
            <PackageSearch className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-400 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold px-4 sm:px-8 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl text-sm sm:text-base shrink-0 transition-all active:scale-98 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {loading ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <span>Track Order</span>
            )}
          </button>
        </form>
      </div>

      {/* Results Section */}
      {trackedOrders !== null && (
        <div className="space-y-6 sm:space-y-8">
          {trackedOrders.length > 0 ? (
            trackedOrders.map((rawOrder) => {
              const liveOrder = orders.find((o) => (o.id || '').toLowerCase() === (rawOrder.id || '').toLowerCase()) || rawOrder;
              const order = liveOrder;
              const currentStepIdx = getStepStatusIndex(order.orderStatus);
              const paymentStatus = getEffectivePaymentStatus(order);

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl sm:rounded-3xl border border-blue-200 shadow-[0_0_25px_rgba(37,99,235,0.08)] p-3.5 min-[360px]:p-4 sm:p-9 md:p-10 space-y-4 sm:space-y-6"
                >
                  {/* Order Header Summary */}
                  <div className="pb-3.5 sm:pb-4 border-b border-slate-100">
                    {/* Mobile View: Evenly spaced 3-column row with left-aligned labels & values */}
                    <div className="sm:hidden space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-left shrink-0">
                          <span className="text-[11px] leading-4 text-slate-400 font-bold uppercase tracking-wider block whitespace-nowrap">
                            Order ID
                          </span>
                          <div className="h-6 mt-1 flex items-center justify-start">
                            <p className="font-extrabold text-blue-600 text-[13px] min-[360px]:text-[14px] leading-none whitespace-nowrap">
                              {order.id}
                            </p>
                          </div>
                        </div>

                        <div className="min-w-0 text-left">
                          <span className="text-[11px] leading-4 text-slate-400 font-bold uppercase tracking-wider block whitespace-nowrap">
                            Customer
                          </span>
                          <div className="h-6 mt-1 flex items-center justify-start">
                            <p
                              className="font-bold text-slate-900 text-[13px] min-[360px]:text-[14px] leading-none truncate max-w-full"
                              title={order.customerName}
                            >
                              {order.customerName}
                            </p>
                          </div>
                        </div>

                        <div className="text-left shrink-0">
                          <span className="text-[11px] leading-4 text-slate-400 font-bold uppercase tracking-wider block whitespace-nowrap">
                            Payment Status
                          </span>
                          <div className="h-6 mt-1 flex items-center justify-start">
                            <span
                              className={`inline-flex items-center font-bold text-[11px] min-[360px]:text-xs px-2.5 py-0.5 rounded-full leading-tight whitespace-nowrap ${paymentStatus === 'Paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : paymentStatus === 'Failed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                            >
                              {paymentStatus}
                            </span>
                          </div>
                        </div>
                      </div>

                      {order.advancePayment && order.advancePayment.required && (
                        <p className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 leading-snug text-left">
                          {order.advancePayment.verified === true
                            ? `✓ Adv Verified: ৳${order.advancePayment.amount} | Due: ৳${Math.max(0, order.totalAmount - order.advancePayment.amount)}`
                            : `⏳ Adv Pending: ৳${order.advancePayment.amount} | Due: ৳${order.totalAmount}`}
                        </p>
                      )}
                    </div>

                    {/* Desktop View: Order ID (14px), Customer, Phone, Total Amount, Payment Status */}
                    <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
                      <div>
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">
                          Order ID
                        </span>
                        <p className="font-extrabold text-blue-600 text-[14px]">{order.id}</p>
                      </div>

                      <div>
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">
                          Customer
                        </span>
                        <p className="font-bold text-slate-900 text-sm">{order.customerName}</p>
                      </div>

                      <div>
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">
                          Phone
                        </span>
                        <p className="font-bold text-slate-900 text-sm">{order.customerPhone}</p>
                      </div>

                      <div>
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">
                          Total Amount
                        </span>
                        <p className="font-extrabold text-blue-600 text-base">
                          ৳{order.totalAmount.toLocaleString()}
                        </p>
                        {order.advancePayment && order.advancePayment.required && (
                          <p className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 mt-0.5 whitespace-nowrap">
                            {order.advancePayment.verified === true
                              ? `✓ Adv Verified: ৳${order.advancePayment.amount} | Due: ৳${Math.max(0, order.totalAmount - order.advancePayment.amount)}`
                              : `⏳ Adv Pending: ৳${order.advancePayment.amount} | Due: ৳${order.totalAmount}`}
                          </p>
                        )}
                      </div>

                      <div>
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">
                          Payment Status
                        </span>
                        <span
                          className={`inline-block font-bold text-xs px-3 py-1 rounded-full mt-0.5 ${paymentStatus === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : paymentStatus === 'Failed'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                        >
                          {paymentStatus}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Cancelled / Returned Alert if applicable */}
                  {order.orderStatus === 'Cancelled' && (
                    <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-900 text-xs font-semibold">
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                      This order has been cancelled. Please contact customer support if you have questions.
                    </div>
                  )}
                  {order.orderStatus === 'Returned' && (
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-amber-900 text-xs font-semibold">
                      <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                      This order has been marked as returned. Please contact customer support for refund or re-delivery assistance.
                    </div>
                  )}

                  {/* Retry Online Payment CTA for unpaid Direct Gateway Orders (PAY-09) */}
                  {getRetryGatewayEndpoint(order) && (() => {
                    let hasSavedToken = false;
                    try {
                      hasSavedToken = Boolean(sessionStorage.getItem(`uniqdrop_order_pay_token_${order.id}`));
                    } catch { }
                    const isRetrying = retryingOrderId === order.id;
                    return (
                      <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 text-xs sm:text-sm text-blue-950">
                          <CreditCard className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-bold">Complete Your {order.paymentMethod} Payment</p>
                            <p className="text-xs text-blue-800 mt-0.5">
                              Amount due: <strong>৳{Number(order.totalAmount || 0).toLocaleString()}</strong>.
                              {!hasSavedToken && ' Confirm your order phone number to securely resume checkout.'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                          {!hasSavedToken && (
                            <input
                              type="tel"
                              placeholder="Order Phone (01XXXXXXXXX)"
                              value={retryPhoneByOrder[order.id] || ''}
                              onChange={(e) =>
                                setRetryPhoneByOrder((prev) => ({ ...prev, [order.id]: e.target.value }))
                              }
                              className="h-10 px-3 bg-white border border-blue-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                            />
                          )}
                          <button
                            type="button"
                            disabled={isRetrying}
                            onClick={() => handleRetryOnlinePayment(order)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 h-10 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl font-semibold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap"
                          >
                            {isRetrying ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Connecting...</span>
                              </>
                            ) : (
                              <span>Retry Payment</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Status Timeline Stepper */}
                  {order.orderStatus !== 'Cancelled' && order.orderStatus !== 'Returned' && (
                    <div className="pt-0 pb-1 sm:pt-1 sm:pb-2">
                      <p className="text-[14px] font-bold text-slate-400 uppercase tracking-wider mb-4 sm:mb-5">
                        Shipment Progress Timeline
                      </p>

                      <div className="relative w-full py-2">
                        {/* 4 Steps Row (Evenly distributed from left edge to right edge) with Flow Line */}
                        <div className="flex items-start justify-between relative w-full">
                          {/* Connecting Flow Line behind circles (centered exactly through node 1 to node 4) */}
                          <div className="absolute top-4 sm:top-5 left-4 sm:left-5 right-4 sm:right-5 h-1 sm:h-1.5 bg-slate-200 -translate-y-1/2 z-0 rounded-full overflow-hidden pointer-events-none">
                            <div
                              className="h-full bg-blue-600 transition-all duration-700 ease-out rounded-full"
                              style={{
                                width:
                                  currentStepIdx <= 0
                                    ? '0%'
                                    : `${Math.min(100, (currentStepIdx / (ORDER_STEPS.length - 1)) * 100)}%`,
                              }}
                            />
                          </div>

                          {ORDER_STEPS.map((step, idx) => {
                            const isCompleted = idx <= currentStepIdx;
                            const isCurrent = idx === currentStepIdx;

                            return (
                              <div
                                key={step}
                                className="flex flex-col items-center gap-1.5 sm:gap-2 relative z-10"
                              >
                                <div
                                  className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm transition-all duration-300 shrink-0 ${isCompleted
                                      ? 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-xs'
                                      : 'bg-white text-slate-400 border-2 border-slate-200'
                                    }`}
                                >
                                  {isCompleted ? (
                                    <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                  ) : (
                                    idx + 1
                                  )}
                                </div>

                                <span
                                  className={`text-xs sm:text-sm text-center leading-tight transition-colors ${isCurrent
                                      ? 'text-blue-600 font-extrabold'
                                      : isCompleted
                                        ? 'text-slate-900 font-bold'
                                        : 'text-slate-400 font-medium'
                                    }`}
                                >
                                  {step}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Delivery Location & Items */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
                    {/* Destination */}
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center text-blue-600 shrink-0 mt-0.5">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5 flex-1 min-w-0">
                        <p className="font-bold text-slate-900 text-[14px] leading-tight">Destination</p>
                        <p className="text-[14px] text-slate-600 leading-snug mt-1 break-words">
                          {order.shippingAddress.address}
                        </p>
                        <p className="text-[14px] text-slate-500 font-medium">
                          {order.shippingAddress.thana}, {order.shippingAddress.district}
                        </p>
                      </div>
                    </div>

                    {/* Items */}
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center text-blue-600 shrink-0 mt-0.5">
                        <PackageCheck className="w-4 h-4" />
                      </div>
                      <div className="space-y-1 flex-1 min-w-0">
                        <p className="font-bold text-slate-900 text-[14px] leading-tight">
                          Items ({order.items.length})
                        </p>
                        <ul className="list-disc list-inside space-y-1.5 mt-1">
                          {order.items.map((item, i) => (
                            <li key={i} className="text-[14px] text-slate-600 leading-snug">
                              <span className="text-slate-700 font-medium">{item.productName}</span> (x{item.quantity})
                              <ItemVariantMeta
                                selectedVariant={item.selectedVariant}
                                selectedVariation={item.selectedVariation}
                                selectedColor={item.selectedColor}
                                selectedSize={item.selectedSize}
                                className="mt-0.5 pl-4"
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="bg-white rounded-3xl border border-blue-200 shadow-[0_0_25px_rgba(37,99,235,0.08)] p-12 text-center space-y-3">
              <PackageSearch className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="font-extrabold text-slate-900 text-base">No Order Found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                We couldn't find any orders matching "{queryInput}". Please double check your Order ID or phone number.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
