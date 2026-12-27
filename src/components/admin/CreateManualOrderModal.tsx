import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  Check,
  CreditCard,
  ChevronDown,
  ShieldCheck,
  Loader2,
  Truck,
} from 'lucide-react';
import { Product, ProductVariant, Order, OrderItem, OrderStatus } from '../../types';
import { useShop } from '../../context/ShopContext';
import {
  COURIER_PARTNERS,
  resolveDivisionForDistrict,
} from '../../utils/orderValidation';
import { CANONICAL_BD_DISTRICTS } from '../../utils/shippingZoneValidation';

export interface ManualOrderFormData {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  address: string;
  district: string;
  thana: string;
  deliveryLocation: 'Inside Dhaka' | 'Outside Dhaka';
  deliveryFee: number;
  discountAmount: number;
  paymentMethod: 'Cash on Delivery' | 'bKash' | 'Nagad' | 'Rocket' | 'Bank Transfer';
  paymentStatus: 'Pending' | 'Paid';
  orderStatus: OrderStatus;
  advanceAmount: number;
  advanceMethod: string;
  advanceSenderNumber: string;
  advanceTrxId: string;
  courierName: string;
  internalNotes: string;
  items: OrderItem[];
}

interface CreateManualOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated?: (order: Order) => void;
  onOpenCheckRatio?: (phone: string, name?: string) => void;
  initialData?: Partial<ManualOrderFormData>;
}

export const CreateManualOrderModal: React.FC<CreateManualOrderModalProps> = ({
  isOpen,
  onClose,
  onOrderCreated,
  onOpenCheckRatio,
  initialData,
}) => {
  const { products, settings, saveManualOrder, showToast, can } = useShop();
  const canCreateOrders = can('orders', 'create');
  const canEditPayments = can('payments', 'edit');
  const insideFee = Number(settings?.shippingFeeInsideDhaka ?? 60);
  const outsideFee = Number(settings?.shippingFeeOutsideDhaka ?? 120);

  const [formData, setFormData] = useState<ManualOrderFormData>({
    customerName: initialData?.customerName || '',
    customerPhone: initialData?.customerPhone || '',
    customerEmail: initialData?.customerEmail || '',
    address: initialData?.address || '',
    district: initialData?.district || 'Dhaka',
    thana: initialData?.thana || '',
    deliveryLocation: initialData?.deliveryLocation || 'Inside Dhaka',
    deliveryFee: initialData?.deliveryFee ?? (initialData?.deliveryLocation === 'Outside Dhaka' ? outsideFee : insideFee),
    discountAmount: initialData?.discountAmount || 0,
    paymentMethod: initialData?.paymentMethod || 'Cash on Delivery',
    paymentStatus: initialData?.paymentStatus || 'Pending',
    orderStatus: initialData?.orderStatus || 'Confirmed',
    advanceAmount: initialData?.advanceAmount || 0,
    advanceMethod: initialData?.advanceMethod || 'bKash',
    advanceSenderNumber: initialData?.advanceSenderNumber || '',
    advanceTrxId: initialData?.advanceTrxId || '',
    courierName: initialData?.courierName || settings?.courierSettings?.defaultCourier || 'Steadfast',
    internalNotes: initialData?.internalNotes || 'Manual order created from admin panel',
    items: initialData?.items || [],
  });

  const [itemSearchTerm, setItemSearchTerm] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAdvanceSection, setShowAdvanceSection] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Sync initialData when modal opens
  useEffect(() => {
    if (isOpen) {
      setFormData({
        customerName: initialData?.customerName || '',
        customerPhone: initialData?.customerPhone || '',
        customerEmail: initialData?.customerEmail || '',
        address: initialData?.address || '',
        district: initialData?.district || 'Dhaka',
        thana: initialData?.thana || '',
        deliveryLocation: initialData?.deliveryLocation || 'Inside Dhaka',
        deliveryFee: initialData?.deliveryFee ?? (initialData?.deliveryLocation === 'Outside Dhaka' ? outsideFee : insideFee),
        discountAmount: initialData?.discountAmount || 0,
        paymentMethod: initialData?.paymentMethod || 'Cash on Delivery',
        paymentStatus: initialData?.paymentStatus || 'Pending',
        orderStatus: initialData?.orderStatus || 'Confirmed',
        advanceAmount: initialData?.advanceAmount || 0,
        advanceMethod: initialData?.advanceMethod || 'bKash',
        advanceSenderNumber: initialData?.advanceSenderNumber || '',
        advanceTrxId: initialData?.advanceTrxId || '',
        courierName: initialData?.courierName || settings?.courierSettings?.defaultCourier || 'Steadfast',
        internalNotes: initialData?.internalNotes || 'Manual order created from admin panel',
        items: initialData?.items || [],
      });
      setShowAdvanceSection((initialData?.advanceAmount || 0) > 0);
      setItemSearchTerm('');
    }
  }, [isOpen, initialData, insideFee, outsideFee, settings?.courierSettings?.defaultCourier]);

  // Escape key closes modal only when not submitting
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter products for search
  const filteredProducts = useMemo(() => {
    if (!itemSearchTerm.trim()) return [];
    const term = itemSearchTerm.toLowerCase();
    return (products || [])
      .filter(
        (p) =>
          !p.isDeleted &&
          (p.name?.toLowerCase().includes(term) || (p.sku && p.sku.toLowerCase().includes(term)))
      )
      .slice(0, 8);
  }, [products, itemSearchTerm]);

  // Handle District Change & Sync Delivery Location / Fee from store settings (ORD-20)
  const handleDistrictChange = (dist: string) => {
    const isInside = dist.toLowerCase() === 'dhaka';
    setFormData((prev) => ({
      ...prev,
      district: dist,
      deliveryLocation: isInside ? 'Inside Dhaka' : 'Outside Dhaka',
      deliveryFee: isInside ? insideFee : outsideFee,
    }));
  };

  // Add Item to Order (merges duplicate product+variant quantities) (ORD-20)
  const handleAddItem = (prod: Product, variant?: ProductVariant) => {
    const price = variant?.price || prod.salePrice || prod.regularPrice || 0;
    setFormData((prev) => {
      const existingIdx = prev.items.findIndex(
        (it) =>
          it.productId === prod.id &&
          (it.selectedVariant?.id || it.selectedVariation || '') === (variant?.id || variant?.name || '')
      );
      if (existingIdx >= 0) {
        const nextItems = [...prev.items];
        nextItems[existingIdx] = {
          ...nextItems[existingIdx],
          quantity: nextItems[existingIdx].quantity + 1,
        };
        return { ...prev, items: nextItems };
      }
      const newItem: OrderItem = {
        productId: prod.id,
        productName: prod.name,
        image: variant?.image || prod.images?.[0] || '',
        price: price,
        quantity: 1,
        selectedVariant: variant,
        selectedVariation: variant?.name,
        selectedColor: variant?.color,
        selectedSize: variant?.size,
      };
      return {
        ...prev,
        items: [...prev.items, newItem],
      };
    });
    setItemSearchTerm('');
    setSearchFocused(false);
  };

  // Change Item Quantity
  const handleChangeItemQty = (index: number, qty: number) => {
    if (qty <= 0) {
      handleRemoveItem(index);
      return;
    }
    setFormData((prev) => {
      const items = [...prev.items];
      items[index] = { ...items[index], quantity: qty };
      return { ...prev, items };
    });
  };

  // Remove Item
  const handleRemoveItem = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  };

  // Calculations
  const subtotal = useMemo(() => {
    return formData.items.reduce((sum, it) => sum + (it.price * it.quantity), 0);
  }, [formData.items]);

  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal + formData.deliveryFee - formData.discountAmount);
  }, [subtotal, formData.deliveryFee, formData.discountAmount]);

  const netCodToCollect = useMemo(() => {
    if (formData.paymentStatus === 'Paid') return 0;
    const cappedAdvance = Math.min(totalAmount, Math.max(0, formData.advanceAmount || 0));
    return Math.max(0, totalAmount - cappedAdvance);
  }, [totalAmount, formData.advanceAmount, formData.paymentStatus]);

  // Submit Order (RBAC + amount validation + accurate BD division mapping) (ORD-13, ORD-20)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateOrders) {
      showToast('You do not have permission to create manual orders.', 'error');
      return;
    }

    const phone = formData.customerPhone.trim().replace(/\D/g, '');
    if (phone.length !== 11 || !/^01[3-9]\d{8}$/.test(phone)) {
      showToast('Valid 11-digit Bangladeshi mobile number required (01XXXXXXXXX)', 'error');
      return;
    }

    if (!formData.customerName.trim() || !formData.address.trim()) {
      showToast('Customer name and delivery address are required', 'error');
      return;
    }

    if (formData.items.length === 0) {
      showToast('Please add at least one product to the order', 'error');
      return;
    }

    if (formData.advanceAmount > totalAmount) {
      showToast('Advance payment cannot exceed total order amount', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const advancePayment =
        formData.advanceAmount > 0
          ? {
              required: true,
              amount: Math.min(totalAmount, formData.advanceAmount),
              method: formData.advanceMethod,
              senderNumber: formData.advanceSenderNumber.trim(),
              trxId: formData.advanceTrxId.trim(),
              verified: canEditPayments,
            }
          : undefined;

      const newOrderData: Partial<Order> = {
        customerName: formData.customerName.trim(),
        customerPhone: phone,
        customerEmail: formData.customerEmail.trim(),
        shippingAddress: {
          fullName: formData.customerName.trim(),
          phone: phone,
          email: formData.customerEmail.trim(),
          address: formData.address.trim(),
          district: formData.district,
          thana: formData.thana.trim(),
          division: resolveDivisionForDistrict(formData.district),
        },
        deliveryLocation: formData.deliveryLocation,
        deliveryFee: formData.deliveryFee,
        items: formData.items,
        subtotal,
        discountAmount: formData.discountAmount,
        totalAmount,
        paymentMethod: formData.paymentMethod,
        paymentStatus: formData.paymentStatus,
        orderStatus: formData.orderStatus,
        internalNotes: formData.internalNotes.trim(),
        advancePayment,
        courier: {
          courierName: formData.courierName,
        },
      };

      const created = await saveManualOrder(newOrderData);
      if (created) {
        onClose();
        if (onOrderCreated) {
          onOrderCreated(created);
        }
      }
    } catch (err: any) {
      console.error('Failed to create manual order:', err);
      showToast(err.message || 'Failed to create manual order', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !canCreateOrders) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-backdrop-in"
    >
      <div className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[80vh] sm:max-h-[90vh] flex flex-col border border-slate-200/80 shadow-2xl shadow-slate-900/20 overflow-hidden my-auto animate-modal-in">
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:pt-6 sm:pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 border border-blue-100/70 flex items-center justify-center text-blue-600 shrink-0 shadow-xs">
              <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="text-lg text-[18px] font-bold text-slate-900 leading-tight">
                Create Manual Order
              </h3>
              <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5">
                Add customer details and create an order
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* MODAL BODY (SCROLLABLE) */}
        <form onSubmit={handleSubmit} id="manual-order-form" className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-5 space-y-3 sm:space-y-4">
          
          {/* STEP 1: CUSTOMER DETAILS */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-3.5 sm:p-5 space-y-3 sm:space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h4 className="text-base text-[16px] font-bold text-slate-900">
                  Customer Details
                </h4>
              </div>

              {/* Quick Check Ratio Trigger if phone has digits */}
              {onOpenCheckRatio && formData.customerPhone.replace(/\D/g, '').length >= 10 && (
                <button
                  type="button"
                  onClick={() => onOpenCheckRatio(formData.customerPhone, formData.customerName)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/60 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                  title="Check Customer Delivery Ratio"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>Check Ratio</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Customer Name */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  Customer Name <span className="text-blue-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.customerName}
                  onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                  placeholder="e.g. Tanvir Ahmed"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
              </div>

              {/* Mobile Phone */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  Mobile Phone <span className="text-blue-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={formData.customerPhone}
                    onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                    placeholder="01XXXXXXXXX"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                  />
                  {onOpenCheckRatio && formData.customerPhone.replace(/\D/g, '').length === 11 && (
                    <button
                      type="button"
                      onClick={() => onOpenCheckRatio(formData.customerPhone, formData.customerName)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-emerald-600 hover:text-emerald-800 p-1 rounded-md hover:bg-emerald-50 transition-colors"
                      title="Delivery Risk Check"
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Delivery Address */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  Delivery Address <span className="text-blue-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="House, Road, Area..."
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
              </div>

              {/* District */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  District <span className="text-blue-600">*</span>
                </label>
                <div className="relative">
                  <select
                    value={formData.district}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] font-medium text-slate-800 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer pr-10"
                  >
                    {CANONICAL_BD_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* STEP 2: SELECT PRODUCTS */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-3.5 sm:p-5 space-y-3 sm:space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h4 className="text-base text-[16px] font-bold text-slate-900">
                  Select Products
                </h4>
              </div>
              {formData.items.length > 0 && (
                <span className="text-xs font-semibold text-blue-700 bg-blue-100/70 px-2.5 py-0.5 rounded-full border border-blue-200/60">
                  {formData.items.length} {formData.items.length === 1 ? 'item' : 'items'} selected
                </span>
              )}
            </div>

            {/* Product Search Input */}
            <div className="relative" ref={searchContainerRef}>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={itemSearchTerm}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setItemSearchTerm(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search products..."
                  className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
              </div>

              {/* Product Search Results Dropdown */}
              {searchFocused && itemSearchTerm.trim() && (
                <div className="absolute top-full left-0 right-0 mt-1.5 max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white shadow-xl z-20">
                  {filteredProducts.length > 0 ? (
                    filteredProducts.map((prod) => (
                      <div
                        key={prod.id}
                        className="p-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {prod.images?.[0] ? (
                            <img
                              src={prod.images[0]}
                              alt=""
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                              <ShoppingCart className="w-4 h-4" />
                            </div>
                          )}
                          <div className="truncate">
                            <p className="font-semibold text-slate-900 text-sm truncate">
                              {prod.name}
                            </p>
                            <p className="text-xs text-blue-600 font-bold">
                              ৳{prod.salePrice || prod.regularPrice || 0}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {Array.isArray(prod.variants) && prod.variants.length > 0 ? (
                            <div className="flex items-center gap-1 flex-wrap justify-end">
                              {prod.variants.map((v) => (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() => handleAddItem(prod, v)}
                                  className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/60 text-xs font-medium rounded-lg transition-colors cursor-pointer"
                                >
                                  + {v.name}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddItem(prod)}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-[13px] font-medium rounded-lg transition-colors cursor-pointer"
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-4 text-center text-sm text-slate-400">
                      No matching products found for "{itemSearchTerm}"
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Selected Items List */}
            {formData.items.length > 0 && (
              <div className="border border-slate-200/90 rounded-xl divide-y divide-slate-100 bg-white overflow-hidden shadow-xs">
                {formData.items.map((it, idx) => (
                  <div key={idx} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {it.image ? (
                        <img
                          src={it.image}
                          alt=""
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                          <ShoppingCart className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 text-sm truncate">
                          {it.productName}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          {it.selectedVariant?.name && (
                            <span className="text-[11px] font-semibold bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-100">
                              {it.selectedVariant.name}
                            </span>
                          )}
                          <span className="text-xs sm:text-[13px] text-slate-500 font-medium">৳{it.price} each</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {/* Quantity Controls */}
                      <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50/80 overflow-hidden shadow-2xs">
                        <button
                          type="button"
                          onClick={() => handleChangeItemQty(idx, it.quantity - 1)}
                          className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-200/70 font-semibold transition-colors cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold text-slate-800">
                          {it.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleChangeItemQty(idx, it.quantity + 1)}
                          className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-200/70 font-semibold transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Line Item Total */}
                      <span className="font-bold text-slate-900 text-sm w-16 text-right">
                        ৳{it.price * it.quantity}
                      </span>

                      {/* Delete Item */}
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Remove product"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* STEP 3: PAYMENT METHOD & DELIVERY */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-3.5 sm:p-5 space-y-3 sm:space-y-3.5">
            <div className="flex items-center gap-2.5">
              <h4 className="text-base text-[16px] font-bold text-slate-900">
                Payment Method
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Payment Method Selector */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  Payment Method
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-600 pointer-events-none">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <select
                    value={formData.paymentMethod}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value as any })}
                    className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-sm text-[14px] font-medium text-slate-800 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer"
                  >
                    <option value="Cash on Delivery">Cash on Delivery</option>
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Rocket">Rocket</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Courier Partner Selector */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  Courier Partner
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">
                    <Truck className="w-4 h-4" />
                  </div>
                  <select
                    value={formData.courierName}
                    onChange={(e) => setFormData({ ...formData, courierName: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-sm text-[14px] font-medium text-slate-800 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer"
                  >
                    {COURIER_PARTNERS.map((c) => (
                      <option key={c} value={c}>
                        {c} Courier
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Delivery Charge */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  Delivery Charge (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.deliveryFee}
                  onChange={(e) => setFormData({ ...formData, deliveryFee: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
              </div>

              {/* Discount Amount */}
              <div>
                <label className="text-sm text-[14px] font-medium text-slate-700 block mb-1.5">
                  Discount Amount (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.discountAmount}
                  onChange={(e) => setFormData({ ...formData, discountAmount: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[14px] text-emerald-600 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
              </div>
            </div>

            {/* Advance Delivery Payment Toggle */}
            <div className="pt-2 border-t border-slate-200/80">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm text-[14px] font-medium text-slate-700 flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAdvanceSection}
                    onChange={(e) => {
                      setShowAdvanceSection(e.target.checked);
                      if (!e.target.checked) {
                        setFormData((prev) => ({
                          ...prev,
                          advanceAmount: 0,
                          advanceTrxId: '',
                          advanceSenderNumber: '',
                        }));
                      }
                    }}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>Advance Payment Collected? (Optional)</span>
                </label>
              </div>

              {showAdvanceSection && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-amber-50/60 border border-amber-200/70 rounded-xl">
                  <div>
                    <label className="text-xs sm:text-[13px] font-medium text-amber-900 block mb-1">
                      Advance Amount (৳)
                    </label>
                    <input
                      type="number"
                      placeholder="e.g. 120"
                      value={formData.advanceAmount || ''}
                      onChange={(e) => setFormData({ ...formData, advanceAmount: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-sm font-semibold text-amber-900"
                    />
                  </div>

                  <div>
                    <label className="text-xs sm:text-[13px] font-medium text-amber-900 block mb-1">
                      Method
                    </label>
                    <select
                      value={formData.advanceMethod}
                      onChange={(e) => setFormData({ ...formData, advanceMethod: e.target.value })}
                      className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-sm font-medium text-amber-900"
                    >
                      <option value="bKash">bKash</option>
                      <option value="Nagad">Nagad</option>
                      <option value="Rocket">Rocket</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs sm:text-[13px] font-medium text-amber-900 block mb-1">
                      TrxID / Ref
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. BKT982189"
                      value={formData.advanceTrxId}
                      onChange={(e) => setFormData({ ...formData, advanceTrxId: e.target.value })}
                      className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-sm font-medium uppercase text-amber-900"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ORDER TOTAL / COD TO COLLECT BLOCK */}
          <div className="bg-blue-50/50 border border-blue-100 rounded-2xl p-4 sm:p-5 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-700 tracking-wider uppercase">
              COD TO COLLECT
            </span>
            <span className="text-xl sm:text-2xl font-bold text-blue-600">
              ৳{netCodToCollect.toLocaleString()}
            </span>
          </div>
        </form>

        {/* MODAL FOOTER */}
        <div className="flex items-center justify-end gap-2.5 sm:gap-3 px-4 py-3 sm:px-6 sm:py-4 border-t border-slate-100 bg-white">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            form="manual-order-form"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                <span>Creating Order...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[2.8] mr-1.5" />
                <span>Create Order</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

