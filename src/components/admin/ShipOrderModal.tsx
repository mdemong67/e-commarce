import React, { useState, useEffect } from 'react';
import { X, Truck, Loader2, Check, PackageCheck, AlertCircle, MapPin, CheckCircle2 } from 'lucide-react';
import { Order, OrderCourierInfo } from '../../types';
import { useShop } from '../../context/ShopContext';
import { getNetDueOnDelivery } from '../../utils/advanceDeliveryValidation';

interface ShipOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onSuccess?: (updatedOrder?: Order, consignment?: any) => void;
}

interface CourierProvider {
  id: string;
  name: string;
  logo: string;
}

const COURIER_PROVIDERS: CourierProvider[] = [
  {
    id: 'Steadfast',
    name: 'Steadfast',
    logo: '/images/couriers/steadfast-icon.svg',
  },
  {
    id: 'Pathao',
    name: 'Pathao',
    logo: '/images/couriers/pathao-icon.svg',
  },
  {
    id: 'CarryBee',
    name: 'CarryBee',
    logo: '/images/couriers/carrybee.png',
  },
  {
    id: 'RedX',
    name: 'RedX',
    logo: '/images/couriers/redx.svg',
  },
];

export const ShipOrderModal: React.FC<ShipOrderModalProps> = ({
  isOpen,
  onClose,
  order,
  onSuccess,
}) => {
  const { sendToCourier, updateOrder, showToast, settings, can } = useShop();
  const canCreateBooking = can('courier', 'create');
  const canAssignCourier = can('orders', 'edit');
  const hasActiveConsignment = Boolean(
    order?.courier?.consignmentId &&
      order.courier.courierStatus !== 'Cancelled' &&
      order.courier.courierStatus !== 'Returned'
  );

  const [selectedCourier, setSelectedCourier] = useState<string>('Steadfast');
  const [codAmount, setCodAmount] = useState<string>('0');
  const [weightKg, setWeightKg] = useState<string>('0');
  const [deliveryNote, setDeliveryNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isAssigning, setIsAssigning] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initialize form ONLY when modal opens or switches to a different order (prevents background poll reset mid-typing) (ORD-24)
  useEffect(() => {
    if (isOpen && order) {
      setErrorMessage(null);
      const defaultCourier =
        order.courier?.courierName ||
        settings?.courierSettings?.defaultCourier ||
        'Steadfast';
      setSelectedCourier(defaultCourier);

      const calculatedCod = getNetDueOnDelivery(order);
      setCodAmount(calculatedCod.toFixed(2));
      setWeightKg('0.5');
      setDeliveryNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, order?.id]);

  // Escape key closes modal only when idle
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting && !isAssigning) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, isAssigning, onClose]);

  if (!isOpen || !order) return null;

  const activeProvider =
    COURIER_PROVIDERS.find((c) => c.id === selectedCourier) || COURIER_PROVIDERS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !canCreateBooking || hasActiveConsignment) return;

    const parsedCod = Number(codAmount);
    const parsedWeight = Number(weightKg);
    if (!Number.isFinite(parsedCod) || parsedCod < 0) {
      setErrorMessage('Please enter a valid non-negative COD amount.');
      return;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight < 0) {
      setErrorMessage('Please enter a valid non-negative item weight.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await sendToCourier(
        order.id,
        selectedCourier,
        parsedWeight,
        deliveryNote.trim(),
        parsedCod
      );

      if (res && res.success) {
        if (onSuccess) onSuccess(res.order, res.consignment);
        onClose();
      } else {
        setErrorMessage(
          res?.message || 'Failed to book parcel with the courier service. Please verify your credentials.'
        );
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'An unexpected error occurred while booking parcel.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignOnly = async () => {
    if (!order || !canAssignCourier) return;
    const parsedCod = Number(codAmount);
    if (!Number.isFinite(parsedCod) || parsedCod < 0) {
      setErrorMessage('Please enter a valid non-negative COD amount.');
      return;
    }
    setIsAssigning(true);
    setErrorMessage(null);
    try {
      const updatedCourier: OrderCourierInfo = {
        ...(order.courier || {}),
        courierName: selectedCourier,
        assignedAt: new Date().toISOString(),
        codAmountToCollect: parsedCod,
        deliveryNote: deliveryNote.trim() || undefined,
        courierStatus: order.courier?.courierStatus || 'Assigned',
      };

      const success = await updateOrder(
        order.id,
        {
          courier: updatedCourier,
        },
        `Assigned courier: ${selectedCourier}`
      );

      if (success) {
        showToast(`Courier ${selectedCourier} assigned to Order #${order.id}!`, 'success');
        if (onSuccess) {
          onSuccess({ ...order, courier: updatedCourier });
        }
        onClose();
      } else {
        setErrorMessage('Failed to assign courier. Please try again.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to assign courier.');
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/40 backdrop-blur-xs animate-backdrop-in"
      onClick={() => {
        if (!isSubmitting && !isAssigning) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl shadow-slate-900/20 border border-slate-200/90 w-full max-w-[540px] overflow-hidden flex flex-col max-h-[92vh] animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Title and Close Button */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-100 bg-white shrink-0">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100/90 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[17px] font-bold text-slate-900 leading-tight">Ship via Courier</h3>
              <span className="block mt-0.5 text-xs font-semibold text-blue-600">
                #{order.id}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting || isAssigning}
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-3.5 sm:p-6 space-y-3.5 sm:space-y-5 overflow-y-auto custom-scrollbar">
          {hasActiveConsignment && (
              <div className="flex items-start gap-2.5 p-3 sm:p-3.5 bg-amber-50 border border-amber-200/80 rounded-xl text-xs sm:text-[13px] text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  This order already has an active consignment ({order.courier.courierName || 'Courier'} •{' '}
                  {order.courier.consignmentId}). Cancelling or returning it first is required before re-booking.
                </span>
              </div>
            )}
          {errorMessage && (
            <div className="flex items-start gap-2.5 p-3 sm:p-3.5 bg-rose-50 border border-rose-200/80 rounded-xl text-xs sm:text-[13px] text-rose-700">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 1. Courier Provider Selector (All 4 Couriers) */}
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-2 sm:mb-2.5">
              Select Courier Provider
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
              {COURIER_PROVIDERS.map((courier) => {
                const isSelected = selectedCourier === courier.id;
                return (
                  <button
                    key={courier.id}
                    type="button"
                    onClick={() => setSelectedCourier(courier.id)}
                    className={`relative p-3 sm:p-3.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 sm:gap-2 group ${isSelected
                      ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20 text-blue-900 font-semibold'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-700 font-normal'
                      }`}
                  >
                    {isSelected && (
                      <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-2xs">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    )}
                    <div className="w-8.5 h-8.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center p-1 group-hover:scale-105 transition-transform overflow-hidden">
                      <img
                        src={courier.logo}
                        alt={courier.name}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                    <span className="text-[13px] tracking-tight">{courier.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Premium Delivery Details Card */}
          <div className="bg-gradient-to-b from-slate-50/90 to-slate-50/50 rounded-2xl p-3 sm:p-4 border border-slate-200/80 shadow-2xs space-y-2.5 sm:space-y-3">
            {/* Delivery Card Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-md bg-blue-100/80 text-blue-700 flex items-center justify-center">
                  <MapPin className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Delivery Details
                </span>
              </div>
              <span className="text-[11px] font-bold text-blue-600 bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 rounded-md">
                {order.deliveryLocation || 'Standard Delivery'}
              </span>
            </div>

            {/* Recipient & Address Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 pt-0.5">
              {/* Recipient Card */}
              <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/70 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Recipient
                </span>
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-slate-900 text-sm leading-snug truncate">
                    {order.customerName}
                  </p>
                  <p className="text-xs sm:text-[12.5px] font-medium text-slate-600 leading-snug">
                    {order.customerPhone}
                  </p>
                </div>
              </div>

              {/* Destination Address Card */}
              <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/70 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Destination Address
                </span>
                <p
                  className="text-xs sm:text-[13px] text-slate-800 font-medium leading-relaxed line-clamp-2"
                  title={`${order.shippingAddress?.address || ''}${order.shippingAddress?.district ? `, ${order.shippingAddress.district}` : ''}`}
                >
                  {order.shippingAddress?.address || 'No address provided'}
                  {order.shippingAddress?.district ? `, ${order.shippingAddress.district}` : ''}
                </p>
              </div>
            </div>
          </div>

          {/* 3. COD Amount & Item Weight */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
            <div>
              <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                COD Amount (৳)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">৳</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={codAmount}
                  onChange={(e) => setCodAmount(e.target.value)}
                  placeholder="0.00"
                  required
                  className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>
              {order.paymentStatus === 'Paid' && (
                <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">
                  ✓ Order is already fully paid
                </span>
              )}
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                Item Weight (KG)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="0"
                required
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
          </div>

          {/* 4. Delivery Note */}
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
              Delivery Note (Optional)
            </label>
            <input
              type="text"
              value={deliveryNote}
              onChange={(e) => setDeliveryNote(e.target.value)}
              placeholder="e.g. Call before delivery / Handle with care"
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>

          {/* Footer Actions: Assign Courier vs Live Book Parcel */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-1.5 sm:pt-2">
            <button
              type="button"
              onClick={handleAssignOnly}
              disabled={isSubmitting || isAssigning || !canAssignCourier}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-[15px] py-[9px] rounded-xl font-semibold text-[13px] sm:text-sm border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-700 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              title={`Assign ${activeProvider.name} to this order without live booking`}
            >
              {isAssigning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                  <span>Assigning...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-slate-600" />
                  <span>Assign Courier</span>
                </>
              )}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isAssigning || !canCreateBooking || hasActiveConsignment}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-[15px] py-[9px] rounded-xl font-semibold text-[13px] sm:text-sm text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              title={
                hasActiveConsignment
                  ? 'Order already has an active consignment'
                  : !canCreateBooking
                  ? 'Requires courier:create permission'
                  : `Book parcel live with ${activeProvider.name} API`
              }
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Dispatching...</span>
                </>
              ) : (
                <>
                  <PackageCheck className="w-4 h-4" />
                  <span>Ship via {activeProvider.name}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
