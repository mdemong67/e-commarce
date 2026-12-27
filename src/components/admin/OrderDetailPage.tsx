import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Calendar,
  Printer,
  Tag,
  RefreshCw,
  Send,
  Phone,
  MessageCircle,
  Truck,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Plus,
  Edit3,
  UserX,
  ExternalLink,
  Copy,
  Check,
  X,
  ShieldAlert,
  ChevronDown,
} from 'lucide-react';
import { Order, OrderItem, OrderStatus, Product, ProductVariant, PaymentStatus } from '../../types';
import { useShop } from '../../context/ShopContext';
import { ShipOrderModal } from './ShipOrderModal';
import { CheckCourierRatioModal } from './CheckCourierRatioModal';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { printOrderInvoice, printOrderShippingLabel } from '../../utils/printInvoice';
import { getEffectivePaymentStatus, resolvePaymentStatusOnOrderStatusChange } from '../../utils/orderStatus';
import { getVerifiedAdvanceAmount, getNetDueOnDelivery } from '../../utils/advanceDeliveryValidation';
import {
  COURIER_PARTNERS,
  getCourierLogo,
  formatOrderWhatsAppPhone,
  formatOrderTelHref,
} from '../../utils/orderValidation';
import { CANONICAL_BD_DISTRICTS } from '../../utils/shippingZoneValidation';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { QuantityStepper } from '../common/QuantityStepper';
import { ItemVariantMeta } from '../common/ItemVariantMeta';

interface OrderDetailPageProps {
  order: Order;
  onBack: () => void;
  onOrderUpdated?: (updatedOrder: Order) => void;
}

const getExternalTrackingUrl = (courierName?: string, trackingCode?: string, consignmentId?: string) => {
  if (!trackingCode && !consignmentId) return null;
  const cName = (courierName || '').toLowerCase();
  const safeCode = encodeURIComponent(trackingCode || consignmentId || '');
  const safeCid = encodeURIComponent(consignmentId || trackingCode || '');
  if (cName.includes('steadfast')) {
    return `https://steadfast.com.bd/t/${safeCode}`;
  }
  if (cName.includes('pathao')) {
    return `https://merchant.pathao.com/tracking?consignment_id=${safeCid}`;
  }
  if (cName.includes('redx')) {
    return `https://redx.com.bd/track-order/?trackingId=${safeCode}`;
  }
  if (cName.includes('carrybee')) {
    return `https://carrybee.com/track/${safeCode}`;
  }
  return null;
};

export const OrderDetailPage: React.FC<OrderDetailPageProps> = ({
  order: initialOrder,
  onBack,
  onOrderUpdated,
}) => {
  const {
    orders,
    products,
    settings,
    shippingZones,
    blockedCustomers,
    courierConsignments,
    paymentTransactions,
    verifyPayment,
    updateOrder,
    updateOrderStatus,
    cancelOrderWithReason,
    returnOrderWithReason,
    resendOrderNotification,
    syncCourierStatus,
    settleCourierCod,
    can,
    blockCustomerComprehensive,
    unblockCustomerComprehensive,
    blockedIps,
    blockedPhones,
    blockedDevices,
    refreshData,
    showToast,
  } = useShop();

  const canEditOrders = can('orders', 'edit');
  const canEditPayments = can('payments', 'edit');
  const canEditCourier = can('orders', 'edit');
  const canShipOrder = can('courier', 'create') || can('orders', 'edit');
  const canBlockCustomer = can('site_settings', 'edit') || can('orders', 'edit') || can('customers', 'edit');

  // Guard against stale in-flight background GET requests clobbering user actions
  const lastLocalStatusUpdateRef = React.useRef<number>(0);

  // Keep live local order reference synchronized with ShopContext
  const currentOrder: Order = useMemo(() => {
    const idToMatch = (initialOrder?.id || '').toLowerCase();
    const live = (orders || []).find((o) => (o.id || '').toLowerCase() === idToMatch);
    return live || initialOrder;
  }, [orders, initialOrder]);

  const [order, setOrder] = useState<Order>(currentOrder);

  useEffect(() => {
    // If switching to a different order, always update immediately!
    if (order.id.toLowerCase() !== currentOrder.id.toLowerCase()) {
      setOrder(currentOrder);
      return;
    }
    // If on the same order and a local user update happened in the last 60 seconds, do NOT let a stale background poll overwrite it!
    if (Date.now() - lastLocalStatusUpdateRef.current < 60000) {
      return;
    }
    setOrder(currentOrder);
  }, [currentOrder, order.id]);

  // Always scroll to top immediately when viewing an order details page
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [order?.id]);

  // Set dynamic document.title for the specific order
  useEffect(() => {
    const store = settings?.storeName || 'UniqDrop';
    if (order?.id) {
      const cleanId = order.id.startsWith('#') ? order.id : `#${order.id}`;
      document.title = `Order ${cleanId} — ${store}`;
    }
  }, [order?.id, settings?.storeName]);

  // Consignment lookup
  const consignment = useMemo(() => {
    return (courierConsignments || []).find((c) => c.orderId === order.id);
  }, [courierConsignments, order.id]);

  // Payment Transaction lookup
  const matchingPaymentTx = useMemo(() => {
    return (paymentTransactions || []).find((t) => t.orderId === order.id);
  }, [paymentTransactions, order.id]);

  // Customer risk / fraud calculation
  const phoneDigits = useMemo(() => {
    return (order.customerPhone || '').replace(/\D/g, '');
  }, [order.customerPhone]);

  const customerHistory = useMemo(() => {
    if (!phoneDigits) return { deliveredCount: 0, returnCount: 0, total: 0, isBlocked: false, isPhoneBlocked: false, isIpBlocked: false, isDeviceBlocked: false };
    const matches = (orders || []).filter((o) => {
      const p = (o.customerPhone || '').replace(/\D/g, '');
      return p === phoneDigits && o.id !== order.id;
    });

    const delivered = matches.filter((o) => o.orderStatus === 'Delivered').length;
    const returned = matches.filter((o) => o.orderStatus === 'Returned' || o.orderStatus === 'Cancelled').length;
    const isPhoneBlocked = (blockedCustomers || []).some((b) => (b.phone || '').replace(/\D/g, '') === phoneDigits) ||
      (blockedPhones || []).some((b) => (b.phone || '').replace(/\D/g, '') === phoneDigits);
    const isIpBlocked = Boolean(order.ipAddress && (blockedIps || []).some((i) => i.ipAddress === order.ipAddress?.trim()));
    const isDeviceBlocked = Boolean(order.deviceFingerprint && (blockedDevices || []).some((d) => d.fingerprintHash === order.deviceFingerprint?.trim()));
    const isBlocked = isPhoneBlocked || isIpBlocked || isDeviceBlocked;

    return {
      deliveredCount: delivered,
      returnCount: returned,
      total: matches.length,
      isBlocked,
      isPhoneBlocked,
      isIpBlocked,
      isDeviceBlocked,
    };
  }, [orders, phoneDigits, order.id, order.ipAddress, order.deviceFingerprint, blockedCustomers, blockedPhones, blockedIps, blockedDevices]);

  // Modals state
  const [isShipModalOpen, setIsShipModalOpen] = useState(false);
  const [isCourierRatioModalOpen, setIsCourierRatioModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);

  // Inline forms
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressForm, setAddressForm] = useState({
    fullName: order.customerName || '',
    phone: order.customerPhone || '',
    address: order.shippingAddress?.address || '',
    district: order.shippingAddress?.district || 'Dhaka',
    thana: order.shippingAddress?.thana || '',
    deliveryLocation: order.deliveryLocation || 'Inside Dhaka',
  });

  const [isEditingCourier, setIsEditingCourier] = useState(false);
  const [courierForm, setCourierForm] = useState({
    courierName: order.courier?.courierName || consignment?.courierName || 'Steadfast',
    trackingCode: order.courier?.trackingCode || consignment?.trackingCode || '',
    consignmentId: order.courier?.consignmentId || consignment?.consignmentId || '',
    courierStatus: order.courier?.courierStatus || consignment?.courierStatus || 'In Transit',
  });

  const [cancelReason, setCancelReason] = useState('Customer changed mind');
  const [customCancelReason, setCustomCancelReason] = useState('');
  const [restoreStockOnCancel, setRestoreStockOnCancel] = useState(true);
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [returnReason, setReturnReason] = useState('Customer rejected package at doorstep');
  const [customReturnReason, setCustomReturnReason] = useState('');
  const [restoreStockOnReturn, setRestoreStockOnReturn] = useState(true);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    variant: 'danger' | 'warning' | 'primary';
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    variant: 'danger',
    onConfirm: () => {},
  });
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isCancelModalOpen && !isSubmittingCancel) setIsCancelModalOpen(false);
      else if (isReturnModalOpen && !isSubmittingReturn) setIsReturnModalOpen(false);
      else if (isAddItemModalOpen) setIsAddItemModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCancelModalOpen, isSubmittingCancel, isReturnModalOpen, isSubmittingReturn, isAddItemModalOpen]);

  const [newStaffNote, setNewStaffNote] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isSyncingCourier, setIsSyncingCourier] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [isUpdatingAdvanceVerify, setIsUpdatingAdvanceVerify] = useState(false);
  const [isSettlingCod, setIsSettlingCod] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // Add Item Modal state
  const [itemSearchTerm, setItemSearchTerm] = useState('');
  const [selectedProductToAdd, setSelectedProductToAdd] = useState<Product | null>(null);
  const [selectedVariantToAdd, setSelectedVariantToAdd] = useState<ProductVariant | undefined>(undefined);
  const [addItemQty, setAddItemQty] = useState(1);

  // Delivery Fee Dropdown state
  const [isDeliveryDropdownOpen, setIsDeliveryDropdownOpen] = useState(false);
  const deliveryDropdownRef = useRef<HTMLDivElement>(null);

  // Close delivery dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (deliveryDropdownRef.current && !deliveryDropdownRef.current.contains(e.target as Node)) {
        setIsDeliveryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Dynamically calculate accurate subtotal and total from order.items
  const calculatedSubtotal = useMemo(() => {
    return (order.items || []).reduce(
      (sum: number, it: OrderItem) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
      0
    );
  }, [order.items]);

  const calculatedTotal = useMemo(() => {
    const fee = Number(order.deliveryFee) || 0;
    const discount = Number(order.discountAmount) || 0;
    return Math.max(0, calculatedSubtotal + fee - discount);
  }, [calculatedSubtotal, order.deliveryFee, order.discountAmount]);

  // Dynamic delivery fee options synced with store shipping zones & settings
  const deliveryFeeOptions = useMemo(() => {
    const activeZones = (shippingZones || [])
      .filter((z) => z && z.isActive !== false)
      .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

    const zoneOptions =
      activeZones.length > 0
        ? activeZones.map((z) => {
            const rate = Number(z.rate) || 0;
            return {
              label: `${z.name} (৳${rate})`,
              shortLabel: z.name,
              fee: rate,
              isZone: true,
            };
          })
        : [
            {
              label: `Inside Dhaka (৳${settings?.shippingFeeInsideDhaka ?? 80})`,
              shortLabel: 'Inside Dhaka',
              fee: Number(settings?.shippingFeeInsideDhaka ?? 80),
              isZone: true,
            },
            {
              label: `Outside Dhaka (৳${settings?.shippingFeeOutsideDhaka ?? 120})`,
              shortLabel: 'Outside Dhaka',
              fee: Number(settings?.shippingFeeOutsideDhaka ?? 120),
              isZone: true,
            },
          ];

    return [
      ...zoneOptions,
      { label: 'Free Delivery (৳0)', shortLabel: 'Free', fee: 0, isZone: false },
    ];
  }, [shippingZones, settings?.shippingFeeInsideDhaka, settings?.shippingFeeOutsideDhaka]);

  // Delivery fee label calculation
  const currentDeliveryFee = Number(order.deliveryFee) || 0;
  const orderLocationLower = (order.deliveryLocation || '').trim().toLowerCase();
  const matchedDeliveryOption =
    deliveryFeeOptions.find(
      (opt) =>
        opt.fee === currentDeliveryFee &&
        orderLocationLower &&
        opt.shortLabel.toLowerCase() === orderLocationLower
    ) ||
    deliveryFeeOptions.find((opt) => opt.fee === currentDeliveryFee);
  const currentDeliveryLabel = matchedDeliveryOption
    ? `${matchedDeliveryOption.shortLabel}: ৳${matchedDeliveryOption.fee}`
    : `Custom: ৳${currentDeliveryFee}`;

  // Effective payment status
  const effectivePaymentStatus: PaymentStatus = useMemo(() => {
    return getEffectivePaymentStatus(order);
  }, [order.paymentStatus, order.paymentMethod, order.orderStatus]);

  // Payment method formatted display
  const paymentMethodDisplay = useMemo(() => {
    if (!order.paymentMethod) return 'Cash on Delivery';
    const m = order.paymentMethod.trim();
    if (m.toLowerCase() === 'cod') return 'Cash on Delivery';
    return m;
  }, [order.paymentMethod]);

  // Copy order ID helper (safe clipboard + cleaned timeout) (ORD-28)
  const handleCopyId = () => {
    navigator.clipboard
      .writeText(order.id)
      .then(() => {
        setCopiedId(true);
        showToast(`Order #${order.id} copied to clipboard!`, 'success');
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedId(false), 2000);
      })
      .catch(() => showToast('Could not copy Order ID', 'error'));
  };

  // Status progression action (single atomic PUT /orders/:id/status, RBAC guarded) (ORD-13, ORD-23)
  const handleAdvanceStatus = async (targetStatus: OrderStatus) => {
    if (!canEditOrders) {
      showToast('You do not have permission to update order status.', 'error');
      return;
    }
    if (!order || order.orderStatus === targetStatus) return;
    const prevOrder = order;
    const oldStatus = order.orderStatus;
    const oldPaymentStatus = order.paymentStatus || 'Pending';

    const newPaymentStatus = resolvePaymentStatusOnOrderStatusChange({
      paymentMethod: order.paymentMethod,
      currentPaymentStatus: oldPaymentStatus,
      previousOrderStatus: oldStatus,
      nextOrderStatus: targetStatus,
    });

    const updated: Order = {
      ...order,
      orderStatus: targetStatus,
      paymentStatus: newPaymentStatus,
    };

    lastLocalStatusUpdateRef.current = Date.now();
    setOrder(updated);
    onOrderUpdated?.(updated);

    const success = await updateOrderStatus(order.id, targetStatus);
    if (!success) {
      setOrder(prevOrder);
      onOrderUpdated?.(prevOrder);
    } else {
      showToast(`Order #${order.id} marked as ${targetStatus}`, 'success');
    }
  };

  // Save Address updates (RBAC guarded + server-confirmed rollback) (ORD-13, ORD-23)
  const handleSaveAddress = async () => {
    if (!canEditOrders) {
      showToast('You do not have permission to edit shipping details.', 'error');
      return;
    }
    if (!addressForm.fullName.trim() || !addressForm.phone.trim() || !addressForm.address.trim()) {
      showToast('Please fill in recipient name, phone, and street address', 'warning');
      return;
    }

    const prevOrder = order;
    lastLocalStatusUpdateRef.current = Date.now();

    const newCustomerName = addressForm.fullName.trim();
    const newCustomerPhone = addressForm.phone.trim();
    const newDeliveryLocation = addressForm.deliveryLocation as 'Inside Dhaka' | 'Outside Dhaka';

    const updatedFields: Partial<Order> = {
      customerName: newCustomerName,
      customerPhone: newCustomerPhone,
      deliveryLocation: newDeliveryLocation,
      shippingAddress: {
        ...order.shippingAddress,
        fullName: newCustomerName,
        phone: newCustomerPhone,
        address: addressForm.address.trim(),
        district: addressForm.district,
        thana: addressForm.thana.trim(),
      },
    };

    const updated = { ...order, ...updatedFields } as Order;
    setOrder(updated);
    setIsEditingAddress(false);
    onOrderUpdated?.(updated);

    const success = await updateOrder(order.id, updatedFields, 'Customer delivery address updated', true);
    if (success) {
      showToast('Customer & shipping details saved successfully', 'success');
    } else {
      setOrder(prevOrder);
      onOrderUpdated?.(prevOrder);
      showToast('Failed to save customer & shipping details on server', 'error');
    }
  };

  // Save Courier updates (RBAC guarded + rollback on failure) (ORD-13, ORD-23)
  const handleSaveCourier = async () => {
    if (!canEditCourier) {
      showToast('You do not have permission to update courier information.', 'error');
      return;
    }
    const prevOrder = order;
    const updatedCourier = {
      courierName: courierForm.courierName,
      trackingCode: courierForm.trackingCode.trim(),
      consignmentId: courierForm.consignmentId.trim(),
      courierStatus: courierForm.courierStatus || order.courier?.courierStatus || 'In Transit',
      assignedAt: order.courier?.assignedAt || new Date().toISOString(),
    };
    lastLocalStatusUpdateRef.current = Date.now();
    const updated = { ...order, courier: updatedCourier };
    setOrder(updated);
    setIsEditingCourier(false);
    onOrderUpdated?.(updated);

    const success = await updateOrder(
      order.id,
      { courier: updatedCourier },
      `Courier updated: ${courierForm.courierName} (Status: ${updatedCourier.courierStatus})`,
      true
    );
    if (success) {
      showToast('Courier information updated', 'success');
    } else {
      setOrder(prevOrder);
      onOrderUpdated?.(prevOrder);
      showToast('Failed to save courier info on server', 'error');
    }
  };

  // Live Courier Status Sync
  const handleSyncCourier = async () => {
    const targetConsignmentId = order.courier?.consignmentId || consignment?.consignmentId || order.courier?.trackingCode;
    if (!targetConsignmentId) {
      showToast('No consignment or tracking code found to sync', 'warning');
      return;
    }

    setIsSyncingCourier(true);
    try {
      const res = await syncCourierStatus(targetConsignmentId);
      if (res && res.success) {
        await refreshData();
      }
    } catch {
      showToast('Courier sync request failed. Please check API keys.', 'error');
    } finally {
      setIsSyncingCourier(false);
    }
  };

  const handleSettleCod = async () => {
    if (!consignment) return;
    setIsSettlingCod(true);
    try {
      const ok = await settleCourierCod(consignment.id);
      if (ok) {
        await refreshData();
      }
    } finally {
      setIsSettlingCod(false);
    }
  };

  // Update Item Quantity (RBAC guarded + server-confirmed rollback) (ORD-13, ORD-23)
  const handleUpdateItemQty = async (index: number, newQty: number) => {
    if (!canEditOrders) {
      showToast('You do not have permission to edit order items.', 'error');
      return;
    }
    if (newQty <= 0) {
      handleRemoveItem(index);
      return;
    }
    const prevOrder = order;
    const newItems = [...order.items];
    newItems[index] = { ...newItems[index], quantity: newQty };
    const newSubtotal = newItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
    const newTotal = Math.max(0, newSubtotal + order.deliveryFee - (order.discountAmount || 0));

    lastLocalStatusUpdateRef.current = Date.now();
    const updated = { ...order, items: newItems, subtotal: newSubtotal, totalAmount: newTotal };
    setOrder(updated);
    onOrderUpdated?.(updated);

    try {
      const success = await updateOrder(
        order.id,
        {
          items: newItems,
          subtotal: newSubtotal,
          totalAmount: newTotal,
        },
        `Quantity changed for "${newItems[index].productName}" to ${newQty}`,
        true
      );
      if (success) {
        showToast(`Quantity updated to ${newQty}`, 'success');
      } else {
        setOrder(prevOrder);
        onOrderUpdated?.(prevOrder);
        showToast('Failed to update quantity on server', 'error');
      }
    } catch {
      setOrder(prevOrder);
      onOrderUpdated?.(prevOrder);
      showToast('Failed to update quantity on server', 'error');
    }
  };

  // Remove Item (RBAC guarded + server-confirmed rollback) (ORD-13, ORD-23)
  const handleRemoveItem = async (index: number) => {
    if (!canEditOrders) {
      showToast('You do not have permission to remove order items.', 'error');
      return;
    }
    if (order.items.length <= 1) {
      showToast('Cannot remove the only item. You can cancel the order instead.', 'warning');
      return;
    }
    const prevOrder = order;
    const removedName = order.items[index]?.productName;
    const newItems = order.items.filter((_: OrderItem, idx: number) => idx !== index);
    const newSubtotal = newItems.reduce((sum: number, it: OrderItem) => sum + it.price * it.quantity, 0);
    const newTotal = Math.max(0, newSubtotal + order.deliveryFee - (order.discountAmount || 0));

    lastLocalStatusUpdateRef.current = Date.now();
    const updated = { ...order, items: newItems, subtotal: newSubtotal, totalAmount: newTotal };
    setOrder(updated);
    onOrderUpdated?.(updated);

    try {
      const success = await updateOrder(
        order.id,
        {
          items: newItems,
          subtotal: newSubtotal,
          totalAmount: newTotal,
        },
        `Removed "${removedName}" from order`,
        true
      );
      if (success) {
        showToast(`Removed "${removedName}"`, 'success');
      } else {
        setOrder(prevOrder);
        onOrderUpdated?.(prevOrder);
        showToast('Failed to remove item on server', 'error');
      }
    } catch {
      setOrder(prevOrder);
      onOrderUpdated?.(prevOrder);
      showToast('Failed to remove item on server', 'error');
    }
  };

  // Add Item to Order (RBAC guarded + server-confirmed rollback) (ORD-13, ORD-23)
  const handleAddItemToOrder = async () => {
    if (!canEditOrders) {
      showToast('You do not have permission to add order items.', 'error');
      return;
    }
    if (!selectedProductToAdd) return;
    const prevOrder = order;
    const price = selectedVariantToAdd?.price || selectedProductToAdd.salePrice || selectedProductToAdd.regularPrice;
    const newItem: OrderItem = {
      productId: selectedProductToAdd.id,
      productName: selectedProductToAdd.name,
      image: selectedVariantToAdd?.image || selectedProductToAdd.images?.[0] || '',
      price: price,
      quantity: Math.max(1, addItemQty),
      selectedVariant: selectedVariantToAdd,
      selectedVariation: selectedVariantToAdd?.name,
      selectedColor: selectedVariantToAdd?.color,
      selectedSize: selectedVariantToAdd?.size,
    };

    const newItems = [...order.items, newItem];
    const newSubtotal = newItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
    const newTotal = Math.max(0, newSubtotal + order.deliveryFee - (order.discountAmount || 0));

    const productName = selectedProductToAdd.name;
    setIsAddItemModalOpen(false);
    setTimeout(() => {
      setSelectedProductToAdd(null);
      setSelectedVariantToAdd(undefined);
      setAddItemQty(1);
      setItemSearchTerm('');
    }, 150);

    const updated = { ...order, items: newItems, subtotal: newSubtotal, totalAmount: newTotal };
    setOrder(updated);
    onOrderUpdated?.(updated);
    lastLocalStatusUpdateRef.current = Date.now();

    try {
      const success = await updateOrder(
        order.id,
        {
          items: newItems,
          subtotal: newSubtotal,
          totalAmount: newTotal,
        },
        `Added "${productName}" to order`,
        true
      );

      if (success) {
        showToast(`Added "${productName}" to order`, 'success');
      } else {
        setOrder(prevOrder);
        onOrderUpdated?.(prevOrder);
        showToast('Failed to save added item on server', 'error');
      }
    } catch (e) {
      console.error('Error adding item to order:', e);
      setOrder(prevOrder);
      onOrderUpdated?.(prevOrder);
      showToast('Failed to save added item on server', 'error');
    }
  };

  // Change Delivery Charge (RBAC guarded + server-confirmed rollback) (ORD-13, ORD-23)
  const handleChangeDeliveryFee = async (fee: number, zoneName?: string) => {
    if (!canEditOrders) {
      showToast('You do not have permission to edit delivery charges.', 'error');
      return;
    }
    if (!Number.isFinite(fee) || fee < 0) {
      showToast('Please enter a valid non-negative delivery fee.', 'error');
      return;
    }
    const prevOrder = order;
    const newTotal = Math.max(0, calculatedSubtotal + fee - (order.discountAmount || 0));
    lastLocalStatusUpdateRef.current = Date.now();
    const mappedLocation: Order['deliveryLocation'] | undefined = zoneName
      ? zoneName.toLowerCase().includes('inside')
        ? 'Inside Dhaka'
        : zoneName.toLowerCase().includes('outside')
        ? 'Outside Dhaka'
        : (zoneName as Order['deliveryLocation'])
      : undefined;
    const resolvedLocation: Order['deliveryLocation'] = mappedLocation || order.deliveryLocation;
    const updated: Order = {
      ...order,
      deliveryFee: fee,
      deliveryLocation: resolvedLocation,
      subtotal: calculatedSubtotal,
      totalAmount: newTotal,
    };
    setOrder(updated);
    onOrderUpdated?.(updated);

    try {
      const success = await updateOrder(
        order.id,
        {
          deliveryFee: fee,
          ...(mappedLocation ? { deliveryLocation: mappedLocation } : {}),
          totalAmount: newTotal,
          subtotal: calculatedSubtotal,
        },
        zoneName
          ? `Delivery zone set to ${zoneName} (৳${fee})`
          : `Delivery charge set to ৳${fee}`,
        true
      );
      if (success) {
        showToast(`Delivery fee updated to ৳${fee}`, 'success');
      } else {
        setOrder(prevOrder);
        onOrderUpdated?.(prevOrder);
        showToast('Failed to save delivery fee on server', 'error');
      }
    } catch {
      setOrder(prevOrder);
      onOrderUpdated?.(prevOrder);
      showToast('Failed to save delivery fee on server', 'error');
    }
  };

  // Update Payment Status (RBAC guarded: payments:edit) (ORD-13)
  const handleUpdatePaymentStatus = async (status: PaymentStatus) => {
    if (!canEditPayments) {
      showToast('You do not have permission to update payment status.', 'error');
      return;
    }
    if (!order) return;
    const oldStatus = order.paymentStatus || 'Pending';
    if (order.paymentStatus === status && effectivePaymentStatus === status) return;
    const updated: Order = { ...order, paymentStatus: status };
    lastLocalStatusUpdateRef.current = Date.now();
    setOrder(updated);
    onOrderUpdated?.(updated);

    const success = await updateOrder(
      order.id,
      { paymentStatus: status },
      `Payment status marked as ${status}`,
      true
    );
    if (success) {
      showToast(`Payment marked as ${status}`, 'success');
    } else {
      const reverted: Order = { ...order, paymentStatus: oldStatus };
      setOrder(reverted);
      onOrderUpdated?.(reverted);
      showToast('Failed to update payment status', 'error');
    }
  };

  const handleTogglePaymentStatus = (status: 'Paid' | 'Pending') => handleUpdatePaymentStatus(status);

  // Add Internal Staff Note (RBAC guarded + server-confirmed rollback)
  const handleAddStaffNote = async () => {
    if (!canEditOrders) {
      showToast('You do not have permission to add internal notes.', 'error');
      return;
    }
    if (!newStaffNote.trim()) return;
    const prevOrder = order;
    const noteText = newStaffNote.trim();
    setIsSavingNote(true);
    const existing = (order.internalNotes || '').trim();
    const timestamp = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const updatedNotes = existing
      ? `${existing}\n[${timestamp}]: ${noteText}`
      : `[${timestamp}]: ${noteText}`;

    lastLocalStatusUpdateRef.current = Date.now();
    const updated = { ...order, internalNotes: updatedNotes };
    setOrder(updated);
    setNewStaffNote('');
    onOrderUpdated?.(updated);

    try {
      const success = await updateOrder(
        order.id,
        { internalNotes: updatedNotes },
        `Internal staff note logged`,
        true
      );
      if (success) {
        showToast('Internal note saved', 'success');
      } else {
        setOrder(prevOrder);
        setNewStaffNote(noteText);
        onOrderUpdated?.(prevOrder);
        showToast('Failed to save note on server', 'error');
      }
    } catch {
      setOrder(prevOrder);
      setNewStaffNote(noteText);
      onOrderUpdated?.(prevOrder);
      showToast('Failed to save note on server', 'error');
    }
    setIsSavingNote(false);
  };

  // Confirm Cancellation (RBAC + double-click + rollback + proper paymentStatus) (ORD-13, ORD-23)
  const handleConfirmCancel = async () => {
    if (!canEditOrders || !order || isSubmittingCancel) return;
    const prevOrder = order;
    const finalReason = cancelReason === 'Other' ? customCancelReason.trim() || 'Other' : cancelReason;
    const nextPayStatus = resolvePaymentStatusOnOrderStatusChange({
      paymentMethod: order.paymentMethod,
      currentPaymentStatus: order.paymentStatus,
      previousOrderStatus: order.orderStatus,
      nextOrderStatus: 'Cancelled',
    });
    const updated = {
      ...order,
      orderStatus: 'Cancelled' as OrderStatus,
      paymentStatus: nextPayStatus,
      cancelReason: finalReason,
    };
    setIsSubmittingCancel(true);
    lastLocalStatusUpdateRef.current = Date.now();
    setOrder(updated);
    onOrderUpdated?.(updated);

    try {
      const success = await cancelOrderWithReason(order.id, finalReason, restoreStockOnCancel);
      if (success) {
        setIsCancelModalOpen(false);
      } else {
        setOrder(prevOrder);
        onOrderUpdated?.(prevOrder);
      }
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  // Confirm Return (RBAC + double-click + rollback + proper paymentStatus) (ORD-13, ORD-23)
  const handleConfirmReturn = async () => {
    if (!canEditOrders || !order || isSubmittingReturn) return;
    const prevOrder = order;
    const finalReason = returnReason === 'Other' ? customReturnReason.trim() || 'Other' : returnReason;
    const nextPayStatus = resolvePaymentStatusOnOrderStatusChange({
      paymentMethod: order.paymentMethod,
      currentPaymentStatus: order.paymentStatus,
      previousOrderStatus: order.orderStatus,
      nextOrderStatus: 'Returned',
    });
    const updated = {
      ...order,
      orderStatus: 'Returned' as OrderStatus,
      paymentStatus: nextPayStatus,
      returnReason: finalReason,
    };
    setIsSubmittingReturn(true);
    lastLocalStatusUpdateRef.current = Date.now();
    setOrder(updated);
    onOrderUpdated?.(updated);

    try {
      const success = await returnOrderWithReason(order.id, finalReason, restoreStockOnReturn);
      if (success) {
        setIsReturnModalOpen(false);
      } else {
        setOrder(prevOrder);
        onOrderUpdated?.(prevOrder);
      }
    } finally {
      setIsSubmittingReturn(false);
    }
  };

  // Filter products for Add Item modal
  const searchableProducts = useMemo(() => {
    const q = itemSearchTerm.trim().toLowerCase();
    const activeProds = (products || []).filter((p) => !p.isDeleted);
    if (!q) return activeProds.slice(0, 10);
    return activeProds.filter((p) => p.name.toLowerCase().includes(q) || (p.sku && p.sku.toLowerCase().includes(q))).slice(0, 12);
  }, [products, itemSearchTerm]);

  // Status Badge styling helper
  const getStatusBadgeStyle = (status: OrderStatus) => {
    switch (status) {
      case 'Needs Review':
        return 'bg-amber-100 text-amber-900 border-amber-300 ring-1 ring-amber-400/30';
      case 'Delivered':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
      case 'Shipped':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200/80';
      case 'Confirmed':
        return 'bg-blue-50 text-blue-700 border-blue-200/80';
      case 'Pending':
        return 'bg-amber-50 text-amber-700 border-amber-200/80';
      case 'Cancelled':
        return 'bg-rose-50 text-rose-700 border-rose-200/80';
      case 'Returned':
        return 'bg-orange-50 text-orange-700 border-orange-200/80';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getStatusDotColor = (status: OrderStatus) => {
    switch (status) {
      case 'Needs Review':
        return 'bg-amber-500';
      case 'Delivered':
        return 'bg-emerald-500';
      case 'Shipped':
        return 'bg-indigo-500';
      case 'Confirmed':
        return 'bg-blue-500';
      case 'Pending':
        return 'bg-amber-500';
      case 'Cancelled':
        return 'bg-rose-500';
      case 'Returned':
        return 'bg-orange-500';
      default:
        return 'bg-slate-400';
    }
  };

  const courierName = order.courier?.courierName || consignment?.courierName;
  const trackingCode = order.courier?.trackingCode || consignment?.trackingCode;
  const consignmentId = order.courier?.consignmentId || consignment?.consignmentId;
  const courierStatus = order.courier?.courierStatus || consignment?.courierStatus;
  const externalTrackingUrl = getExternalTrackingUrl(courierName, trackingCode, consignmentId);

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-200 ease-out w-full max-w-[1580px] mx-auto pb-12">
      {/* 1. TOP BREADCRUMB & PAGE HEADER */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200/60"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Orders</span>
          </button>

          <div className="flex items-center gap-2 text-[14px] text-slate-400">
            <span className="hover:text-slate-600 cursor-pointer" onClick={onBack}>Orders</span>
            <span>/</span>
            <span className="font-bold text-blue-600">#{order.id}</span>
          </div>
        </div>

        {/* Main Title & Action Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight flex items-center gap-2">
                <span>Order #{order.id}</span>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                  title="Copy Order ID"
                >
                  {copiedId ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </h1>

              {/* Status Badge */}
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${getStatusBadgeStyle(order.orderStatus)}`}>
                <span className={`w-2 h-2 rounded-full ${getStatusDotColor(order.orderStatus)} animate-pulse`} />
                <span>{order.orderStatus}</span>
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Placed on {new Date(order.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} at {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-600">
                Payment: <strong className="font-semibold text-slate-800">{paymentMethodDisplay}</strong>
              </span>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 flex-wrap w-full sm:w-auto">
            {/* Courier Booking & Thermal Label Row (always side by side on mobile) */}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5 w-full sm:w-auto">
              {/* Courier Booking Button (RBAC guarded) */}
              {canShipOrder && (
                <button
                  type="button"
                  onClick={() => setIsShipModalOpen(true)}
                  className="group inline-flex items-center justify-center gap-1.5 sm:gap-2 px-[15px] py-[9px] bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold text-[13px] sm:text-sm rounded-xl active:scale-[0.98] transition-all cursor-pointer border border-indigo-600 whitespace-nowrap"
                  title="Book parcel with courier partner"
                >
                  <Truck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-100 stroke-[2] transition-transform duration-150 group-hover:scale-105 shrink-0" />
                  <span>Courier Booking</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const effectiveOrder: Order = {
                    ...order,
                    courier: {
                      ...order.courier,
                      courierName: courierName || order.courier?.courierName || 'Steadfast',
                      trackingCode: trackingCode || order.courier?.trackingCode,
                      consignmentId: consignmentId || order.courier?.consignmentId,
                      courierStatus: courierStatus || order.courier?.courierStatus,
                    },
                  };
                  printOrderShippingLabel(effectiveOrder, settings);
                }}
                className="group inline-flex items-center justify-center gap-1.5 sm:gap-2 px-[15px] py-[9px] bg-white hover:bg-slate-50/90 text-slate-700 hover:text-slate-900 font-semibold text-[13px] sm:text-sm rounded-xl border border-slate-200/90 hover:border-slate-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                title="Print Thermal Shipping Label"
              >
                <Tag className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 group-hover:text-slate-700 transition-colors shrink-0" />
                <span>Thermal Label</span>
              </button>
            </div>

            {/* Print Invoice & Resend Alert */}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => printOrderInvoice(order, settings)}
                className="group inline-flex items-center justify-center gap-1.5 sm:gap-2 px-[15px] py-[9px] bg-white hover:bg-slate-50/90 text-slate-700 hover:text-slate-900 font-semibold text-[13px] sm:text-sm rounded-xl border border-slate-200/90 hover:border-slate-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                title="Print Full A4 Customer Invoice"
              >
                <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 group-hover:text-slate-700 transition-colors shrink-0" />
                <span>Print Invoice</span>
              </button>

              {canEditOrders && (
                <button
                  type="button"
                  onClick={() => resendOrderNotification(order.id, 'email')}
                  className="group inline-flex items-center justify-center gap-1.5 sm:gap-2 px-[15px] py-[9px] bg-white hover:bg-slate-50/90 text-slate-700 hover:text-slate-900 font-semibold text-[13px] sm:text-sm rounded-xl border border-slate-200/90 hover:border-slate-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                  title="Resend email/SMS confirmation to customer"
                >
                  <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 group-hover:text-slate-700 transition-colors shrink-0" />
                  <span>Resend Alert</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* NEEDS REVIEW ALERT & 1-CLICK ACTION BANNER */}
      {order.orderStatus === 'Needs Review' && (
        <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-amber-900">
                  Order Flagged for Manual Review
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900">
                  Needs Review
                </span>
              </div>
              <p className="text-xs text-amber-800/90 mt-1 leading-relaxed">
                {order.fraudRisk?.flags?.join(' • ') || 'This order was flagged by Fake Order Guard. Please review customer details before approving.'}
              </p>
            </div>
          </div>

          {canEditOrders && (
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleAdvanceStatus('Confirmed')}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve Order</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(true)}
                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel Order</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. MAIN 2-COLUMN ASYMMETRIC GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT / CENTER COLUMN: ITEMS, FINANCIALS, STAFF NOTES (col-span-2) */}
        <div className="lg:col-span-2 space-y-6">
          {/* ORDER ITEMS CARD (Clean, Minimal, Reference-Aligned Design) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
            {/* Top Bar: Title with Item Count in parentheses and Add Item Button */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Order Items ({order.items.length})
              </h2>

              {canEditOrders && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProductToAdd(null);
                    setSelectedVariantToAdd(undefined);
                    setAddItemQty(1);
                    setItemSearchTerm('');
                    setIsAddItemModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Item</span>
                </button>
              )}
            </div>

            {/* Table Header Row */}
            <div className="grid grid-cols-12 gap-3 sm:gap-4 pb-2.5 pt-2 text-[12px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
              <div className="col-span-5 sm:col-span-5">PRODUCT</div>
              <div className="col-span-3 sm:col-span-3 text-center">QTY</div>
              <div className="col-span-2 sm:col-span-2 text-right">UNIT PRICE</div>
              <div className="col-span-2 sm:col-span-2 text-right">TOTAL</div>
            </div>

            {/* Items List */}
            <div className="divide-y divide-slate-100">
              {order.items.map((item: OrderItem, idx: number) => {
                const unitPriceFormatted = Math.round(item.price).toLocaleString();
                const totalFormatted = Math.round(item.price * item.quantity).toLocaleString();

                return (
                  <div
                    key={item.productId ? `${item.productId}-${idx}` : idx}
                    className="grid grid-cols-12 gap-3 sm:gap-4 items-center py-3.5 transition-colors group min-h-[56px]"
                  >
                    {/* PRODUCT COLUMN (col-span-5) */}
                    <div className="col-span-5 flex items-center gap-2.5 sm:gap-3 min-w-0 pr-1">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.productName}
                          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-contain border border-slate-200/70 bg-white p-1 shrink-0 shadow-2xs"
                        />
                      ) : (
                        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 font-bold shrink-0 border border-slate-200/60 text-xs">
                          📦
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p
                          className="font-medium text-slate-900 text-xs sm:text-sm line-clamp-2 leading-snug break-words"
                          title={item.productName}
                        >
                          {item.productName}
                        </p>

                        {/* Variant / Color / Size Details (matching Storefront style) */}
                        <ItemVariantMeta
                          selectedVariant={item.selectedVariant}
                          selectedVariation={item.selectedVariation}
                          selectedColor={item.selectedColor}
                          selectedSize={item.selectedSize}
                        />
                      </div>
                    </div>

                    {/* QTY COLUMN (RBAC guarded + AdminConfirmDialog) */}
                    <div className="col-span-3 flex items-center justify-center">
                      {canEditOrders ? (
                        <QuantityStepper
                          size="sm"
                          quantity={item.quantity}
                          itemName={item.productName}
                          onDecrease={() => {
                            if (item.quantity > 1) {
                              handleUpdateItemQty(idx, item.quantity - 1);
                            } else {
                              setConfirmDialog({
                                isOpen: true,
                                title: 'Remove Order Item',
                                message: `Remove "${item.productName}" from Order #${order.id}?`,
                                confirmText: 'Remove Item',
                                variant: 'danger',
                                onConfirm: () => {
                                  setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
                                  handleRemoveItem(idx);
                                },
                              });
                            }
                          }}
                          onIncrease={() => handleUpdateItemQty(idx, item.quantity + 1)}
                        />
                      ) : (
                        <span className="text-xs sm:text-sm font-bold text-slate-800">{item.quantity}</span>
                      )}
                    </div>

                    {/* UNIT PRICE COLUMN (col-span-2) */}
                    <div className="col-span-2 text-right">
                      <span className="text-xs sm:text-sm font-medium text-slate-500">
                        ৳{unitPriceFormatted}
                      </span>
                    </div>

                    {/* TOTAL COLUMN (col-span-2) - CLEAN, NO EDIT/DELETE ICONS */}
                    <div className="col-span-2 text-right">
                      <span className="font-bold text-slate-900 text-xs sm:text-sm">
                        ৳{totalFormatted}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ADVANCE PAYMENT NOTIFICATION CARD (If customer made advance delivery charge) */}
          {order.advancePayment && order.advancePayment.required && (() => {
            const isAdvanceVerified = order.advancePayment.verified === true;
            const verifiedAdvAmt = getVerifiedAdvanceAmount(order);
            const netDueAmt = getNetDueOnDelivery(order, calculatedTotal);
            const handleToggleAdvanceVerify = async (nextVerified: boolean) => {
              setIsUpdatingAdvanceVerify(true);
              try {
                const res = await fetch(getApiUrl(`/api/orders/${encodeURIComponent(order.id)}/verify-advance`), {
                  method: 'POST',
                  headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
                  body: JSON.stringify({ verified: nextVerified }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  showToast(data.error || 'Failed to update advance verification status.', 'error');
                  return;
                }
                // Immediately update local order state so 60s sync guard never freezes UI (ORD-18)
                if (data?.order) {
                  lastLocalStatusUpdateRef.current = Date.now();
                  setOrder(data.order);
                  onOrderUpdated?.(data.order);
                }
                showToast(
                  nextVerified
                    ? `Advance ৳${order.advancePayment?.amount} verified! Remaining COD due: ৳${Number(data.netDueOnDelivery ?? 0).toLocaleString()}`
                    : 'Advance payment verification revoked.',
                  'success'
                );
                await refreshData();
              } catch {
                showToast('Network error while updating advance verification.', 'error');
              } finally {
                setIsUpdatingAdvanceVerify(false);
              }
            };

            return (
              <div
                className={`p-4 sm:p-6 border-2 rounded-2xl shadow-2xs space-y-3 ${
                  isAdvanceVerified
                    ? 'bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-teal-500/10 border-emerald-400/80'
                    : 'bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-orange-500/10 border-amber-400/80'
                }`}
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-lg">{isAdvanceVerified ? '✅' : '⏳'}</span>
                    <h3 className={`font-extrabold text-sm ${isAdvanceVerified ? 'text-emerald-950' : 'text-amber-950'}`}>
                      {isAdvanceVerified
                        ? `Advance Delivery Charge Verified: ৳${verifiedAdvAmt.toLocaleString()}`
                        : `Advance Delivery Charge Claimed: ৳${Number(order.advancePayment.amount || 0).toLocaleString()}`}
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${
                        isAdvanceVerified
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {isAdvanceVerified ? 'Verified' : 'Pending Verification'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 text-white font-extrabold text-[11px] rounded-full uppercase tracking-wider ${
                        isAdvanceVerified ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                    >
                      {order.advancePayment.method}
                    </span>
                    {can('payments', 'edit') && (
                      <button
                        type="button"
                        disabled={isUpdatingAdvanceVerify}
                        onClick={() => handleToggleAdvanceVerify(!isAdvanceVerified)}
                        className={`px-3 py-1 rounded-lg font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50 ${
                          isAdvanceVerified
                            ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {isUpdatingAdvanceVerify
                          ? 'Saving...'
                          : isAdvanceVerified
                            ? 'Revoke'
                            : 'Verify Advance'}
                      </button>
                    )}
                  </div>
                </div>

                {!isAdvanceVerified && (
                  <p className="text-xs font-medium text-amber-900 bg-amber-100/70 border border-amber-200 rounded-xl px-3 py-2">
                    Verify the TrxID in your wallet before dispatching. Unverified advance claims are NOT deducted from Courier COD or invoices.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                    <span className="text-[10px] text-slate-500 font-bold block">Sender Phone Number:</span>
                    <span className="text-xs font-extrabold text-slate-900">{order.advancePayment.senderNumber || 'N/A'}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200/80 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-500 font-bold block">Transaction ID (TrxID):</span>
                      <span className="text-xs font-extrabold text-blue-700 uppercase">{order.advancePayment.trxId || 'N/A'}</span>
                    </div>
                    {order.advancePayment.trxId && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard
                            .writeText(order.advancePayment?.trxId || '')
                            .then(() => showToast('TrxID Copied!', 'success'))
                            .catch(() => showToast('Could not copy TrxID', 'error'));
                        }}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[10px] rounded-lg cursor-pointer transition-colors"
                      >
                        Copy
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className={`flex items-center justify-between text-xs font-bold pt-2 border-t ${
                    isAdvanceVerified ? 'text-emerald-900 border-emerald-200/60' : 'text-amber-900 border-amber-200/60'
                  }`}
                >
                  <span>Due Payable on Delivery (Courier COD Amount):</span>
                  <span className="text-base font-extrabold text-slate-900">
                    ৳{netDueAmt.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* PAYMENT DETAILS (Financial Breakdown & Delivery Controls) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Payment Details
              </h2>

              {/* Payment Status Pill with toggle */}
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full font-bold text-xs border ${
                  effectivePaymentStatus === 'Paid'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : effectivePaymentStatus === 'Failed'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : effectivePaymentStatus === 'Refunded'
                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  Payment: {effectivePaymentStatus}
                </span>

                {canEditPayments && (
                  <button
                    type="button"
                    onClick={() => handleTogglePaymentStatus(effectivePaymentStatus === 'Paid' ? 'Pending' : 'Paid')}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                  >
                    Mark as {effectivePaymentStatus === 'Paid' ? 'Pending' : 'Paid'}
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-3 text-xs sm:text-sm">
              {/* Row 1: Subtotal */}
              <div className="flex justify-between items-center text-slate-600">
                <span className="font-medium">Subtotal:</span>
                <span className="font-bold text-slate-900">৳{calculatedSubtotal.toLocaleString()}</span>
              </div>

              {/* Delivery Charge & Discount Applied together */}
              <div className="space-y-2.5">
                {/* Row 2: Delivery Charge with modern dropdown selector */}
                <div className="flex items-center justify-between gap-2">
                  <div className="relative inline-flex items-center gap-2" ref={deliveryDropdownRef}>
                    <span className="font-medium text-slate-600 text-xs sm:text-sm whitespace-nowrap">
                      Delivery Charge:
                    </span>

                    {/* Dropdown Trigger Pill (RBAC guarded) */}
                    <div className="relative">
                      <button
                        type="button"
                        disabled={!canEditOrders}
                        onClick={() => canEditOrders && setIsDeliveryDropdownOpen((prev) => !prev)}
                        className={`h-[28px] sm:h-[30px] px-2.5 sm:px-3 bg-blue-50/50 border rounded-full inline-flex items-center justify-center gap-1.5 transition-all duration-200 group ${canEditOrders ? 'hover:bg-blue-50/80 active:scale-[0.98] cursor-pointer' : 'opacity-75 cursor-not-allowed'} ${
                          isDeliveryDropdownOpen
                            ? 'border-blue-400 ring-2 ring-blue-500/15 bg-blue-50/80'
                            : 'border-blue-200/60'
                        }`}
                        aria-expanded={isDeliveryDropdownOpen}
                        aria-label={`Select Delivery Charge. Current: ${currentDeliveryLabel}`}
                      >
                        <span className="text-[12px] sm:text-[12.5px] font-medium text-slate-800 tracking-tight leading-normal py-0.5 whitespace-nowrap">
                          {currentDeliveryLabel}
                        </span>

                        <ChevronDown
                          className={`w-3.5 h-3.5 text-blue-500 stroke-[2.2] transition-transform duration-200 shrink-0 ${
                            isDeliveryDropdownOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {/* Floating Dropdown Menu */}
                      {isDeliveryDropdownOpen && (
                        <div className="absolute top-full left-0 mt-1.5 min-w-[200px] sm:min-w-[220px] bg-white rounded-2xl shadow-xl shadow-slate-300/50 border border-slate-200/90 p-1.5 z-50 animate-dropdown-in">
                          <div className="space-y-1">
                            {deliveryFeeOptions.map((opt) => {
                              const isSelected = matchedDeliveryOption
                                ? opt.shortLabel === matchedDeliveryOption.shortLabel && opt.fee === matchedDeliveryOption.fee
                                : currentDeliveryFee === opt.fee;
                              return (
                                <button
                                  key={`${opt.shortLabel}-${opt.fee}`}
                                  type="button"
                                  onClick={() => {
                                    handleChangeDeliveryFee(opt.fee, opt.isZone ? opt.shortLabel : undefined);
                                    setIsDeliveryDropdownOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-blue-50/90 text-blue-700 font-semibold'
                                      : 'hover:bg-slate-50 text-slate-800 font-normal'
                                  }`}
                                >
                                  <span className="text-[12.5px] sm:text-xs">{opt.label}</span>
                                  <div className="flex items-center gap-1.5">
                                    <span className={`text-[12px] ${isSelected ? 'text-blue-700 font-bold' : 'text-slate-500 font-semibold'}`}>
                                      ৳{opt.fee}
                                    </span>
                                    {isSelected && (
                                      <Check className="w-3.5 h-3.5 text-blue-600 stroke-[2.5] shrink-0" />
                                    )}
                                  </div>
                                </button>
                              );
                            })}

                            <div className="pt-1 mt-1 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => {
                                  const val = prompt('Enter custom delivery fee (৳):', String(currentDeliveryFee));
                                  const parsed = val !== null && val.trim() !== '' ? Number(val.trim()) : NaN;
                                  if (Number.isFinite(parsed) && parsed >= 0) {
                                    handleChangeDeliveryFee(Math.round(parsed * 100) / 100);
                                  } else if (val !== null) {
                                    showToast('Please enter a valid non-negative number.', 'error');
                                  }
                                  setIsDeliveryDropdownOpen(false);
                                }}
                                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-slate-50 text-slate-600 text-xs font-normal cursor-pointer transition-colors"
                              >
                                <span>Custom Amount...</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <span className="font-bold text-slate-900 text-xs sm:text-sm shrink-0">
                    ৳{currentDeliveryFee.toLocaleString()}
                  </span>
                </div>

                {/* Row 3: Discount Applied (if any) */}
                {Number(order.discountAmount) > 0 && (
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-emerald-600">Discount Applied:</span>
                      {order.couponCode && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 rounded border border-emerald-200 uppercase tracking-wide">
                          {order.couponCode}
                        </span>
                      )}
                    </div>
                    <span className="font-bold text-emerald-600">-৳{Number(order.discountAmount).toLocaleString()}</span>
                  </div>
                )}
              </div>

              {/* Row 4: Total Amount */}
              <div className="border-t border-slate-100 pt-3 flex justify-between items-center">
                <span className="text-base sm:text-lg font-bold text-slate-900">Total Amount:</span>
                <span className="text-lg sm:text-xl font-bold text-blue-600">
                  ৳{calculatedTotal.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* CUSTOMER & SHIPPING INFO CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Customer & Shipping
              </h2>

              {canEditOrders && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isEditingAddress) {
                      setAddressForm({
                        fullName: order.customerName || order.shippingAddress?.fullName || '',
                        phone: order.customerPhone || order.shippingAddress?.phone || '',
                        address: order.shippingAddress?.address || '',
                        district: order.shippingAddress?.district || 'Dhaka',
                        thana: order.shippingAddress?.thana || '',
                        deliveryLocation: order.deliveryLocation || 'Inside Dhaka',
                      });
                    }
                    setIsEditingAddress(!isEditingAddress);
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditingAddress ? 'Cancel' : 'Edit'}</span>
                </button>
              )}
            </div>

            <div className="border-t border-slate-100 pt-3.5">
              {!isEditingAddress ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Recipient Details */}
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                        Recipient
                      </span>
                      <p className="text-sm font-semibold text-slate-900">
                        {order.customerName}
                      </p>

                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        <span className="font-bold text-blue-700 text-sm">
                          {order.customerPhone}
                        </span>
                        {formatOrderWhatsAppPhone(order.customerPhone) && (
                          <a
                            href={`https://wa.me/${formatOrderWhatsAppPhone(order.customerPhone)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-medium text-xs border border-emerald-200/60 transition-colors"
                            title="Open WhatsApp chat"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        {formatOrderTelHref(order.customerPhone) && (
                          <a
                            href={formatOrderTelHref(order.customerPhone)!}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-colors"
                            title="Direct Call"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>
                        )}
                      </div>

                      <p className="text-slate-500 text-[14px] pt-0.5">
                        {order.customerEmail || order.shippingAddress?.email || 'No email provided'}
                      </p>
                    </div>

                    {/* Delivery Address Details */}
                    <div className="space-y-1.5 md:border-l md:border-slate-100 md:pl-6">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                        Delivery Address
                      </span>
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                          {order.shippingAddress?.address || 'No street address provided'}
                        </p>
                        {(order.shippingAddress?.thana || order.shippingAddress?.district) && (
                          <p className="text-sm font-semibold text-slate-900">
                            {[order.shippingAddress?.thana, order.shippingAddress?.district].filter(Boolean).join(', ')}
                          </p>
                        )}
                      </div>
                      <div className="pt-1">
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-white text-slate-700 font-semibold text-xs border border-slate-200 shadow-2xs">
                          Zone: {order.deliveryLocation}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
              /* Inline Address Edit Form */
              <div className="space-y-3.5 pt-1 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1.5">Customer Name</label>
                    <input
                      type="text"
                      value={addressForm.fullName}
                      onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                      placeholder="e.g. Tanvir Ahmed"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1.5">Phone Number</label>
                    <input
                      type="text"
                      value={addressForm.phone}
                      onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                      placeholder="01XXXXXXXXX"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1.5">Delivery Address</label>
                  <input
                    type="text"
                    value={addressForm.address}
                    onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })}
                    placeholder="House, Road, Area..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1.5">District</label>
                    <div className="relative">
                      <select
                        value={addressForm.district}
                        onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer font-medium pr-10"
                      >
                        {CANONICAL_BD_DISTRICTS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1.5">Thana / Upazila</label>
                    <input
                      type="text"
                      value={addressForm.thana}
                      onChange={(e) => setAddressForm({ ...addressForm, thana: e.target.value })}
                      placeholder="e.g. Dhanmondi"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1.5">Delivery Zone</label>
                  <div className="relative">
                    <select
                      value={addressForm.deliveryLocation}
                      onChange={(e) => setAddressForm({ ...addressForm, deliveryLocation: e.target.value as any })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer font-medium pr-10"
                    >
                      <option value="Inside Dhaka">Inside Dhaka</option>
                      <option value="Outside Dhaka">Outside Dhaka</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsEditingAddress(false)}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAddress}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Save Address
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>

          {/* 3. INTERNAL ORDER NOTE CARD (Dedicated Card Below Customer & Shipping) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Internal Order Note
              </h2>
            </div>

            {/* Note Display Box */}
            {order.internalNotes ? (
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-800 whitespace-pre-line leading-relaxed max-h-40 overflow-y-auto select-text">
                {order.internalNotes}
              </div>
            ) : (
              <div className="p-3 bg-slate-50/60 border border-dashed border-slate-200 rounded-xl text-xs text-slate-400 italic">
                No internal notes added yet.
              </div>
            )}

            {/* Minimal Note Input & Add Button (RBAC guarded) */}
            {canEditOrders && (
              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="text"
                  value={newStaffNote}
                  onChange={(e) => setNewStaffNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && newStaffNote.trim()) {
                      e.preventDefault();
                      handleAddStaffNote();
                    }
                  }}
                  placeholder="Type a private internal note..."
                  className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
                <button
                  type="button"
                  onClick={handleAddStaffNote}
                  disabled={!newStaffNote.trim() || isSavingNote}
                  className="h-10 px-4 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-xl text-xs sm:text-sm disabled:opacity-50 transition-all cursor-pointer shrink-0"
                >
                  {isSavingNote ? 'Saving...' : 'Add Note'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDEBAR COLUMN: WORKFLOW ACTIONS, CUSTOMER, COURIER (col-span-1) */}
        <div className="space-y-6">
          {/* 1. ORDER LIFECYCLE & STATUS ACTIONS CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
            <h2 className="text-[16px] font-bold text-slate-900">
              Order Status
            </h2>

            {/* Quick Status Workflow Step */}
            <div className="space-y-3.5">
              {/* Order Status Select (includes Needs Review & RBAC guarded) (ORD-13, ORD-23) */}
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                  Order Status
                </label>
                <div className="relative">
                  <select
                    value={order.orderStatus}
                    disabled={!canEditOrders}
                    onChange={(e) => handleAdvanceStatus(e.target.value as OrderStatus)}
                    className={`w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all font-medium pr-10 ${canEditOrders ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'}`}
                  >
                    <option value="Needs Review">Needs Review</option>
                    <option value="Pending">Pending</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Shipped">Shipped</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Cancelled">Cancelled</option>
                    <option value="Returned">Returned</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Payment Status Dropdown (RBAC guarded: payments:edit) (ORD-13) */}
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                  Payment Status
                </label>
                <div className="relative">
                  <select
                    value={effectivePaymentStatus}
                    disabled={!canEditPayments}
                    onChange={(e) => handleUpdatePaymentStatus(e.target.value as any)}
                    className={`w-full ${
 effectivePaymentStatus === 'Paid'
 ? 'bg-emerald-50/70 border-emerald-300/80 text-emerald-800 focus:ring-emerald-200'
 : effectivePaymentStatus === 'Failed'
 ? 'bg-rose-50/70 border-rose-300/80 text-rose-800 focus:ring-rose-200'
 : effectivePaymentStatus === 'Refunded'
 ? 'bg-purple-50/70 border-purple-300/80 text-purple-800 focus:ring-purple-200'
 : 'bg-[#FEFCE8] border-amber-300/80 text-amber-800 focus:ring-amber-200'
 } border rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-medium appearance-none focus:outline-none focus:ring-2 transition-all pr-10 ${canEditPayments ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'}`}
                  >
                    <option value="Pending" className="bg-white text-slate-900 font-normal">Pending</option>
                    <option value="Paid" className="bg-white text-slate-900 font-normal">Paid</option>
                    <option value="Failed" className="bg-white text-slate-900 font-normal">Failed</option>
                    <option value="Refunded" className="bg-white text-slate-900 font-normal">Refunded</option>
                  </select>
                  <ChevronDown
                    className={`w-4 h-4 ${
                      effectivePaymentStatus === 'Paid'
                        ? 'text-emerald-700'
                        : effectivePaymentStatus === 'Failed'
                        ? 'text-rose-700'
                        : effectivePaymentStatus === 'Refunded'
                        ? 'text-purple-700'
                        : 'text-amber-700'
                    } absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none`}
                  />
                </div>
                {matchingPaymentTx &&
                  matchingPaymentTx.status !== 'Paid' &&
                  matchingPaymentTx.status !== 'Refunded' &&
                  (matchingPaymentTx.trxId || matchingPaymentTx.paymentMethod !== 'COD') &&
                  can('payments', 'edit') && (
                    <div className="mt-2 p-2.5 bg-blue-50/70 border border-blue-200/80 rounded-xl flex items-center justify-between gap-2 flex-wrap text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-blue-950 block">
                          {matchingPaymentTx.paymentMethod} • ৳{Number(matchingPaymentTx.amount || 0).toLocaleString()}
                        </span>
                        {matchingPaymentTx.trxId && (
                          <span className="text-[11px] font-mono text-blue-700">TrxID: {matchingPaymentTx.trxId}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isVerifyingPayment}
                        onClick={async () => {
                          setIsVerifyingPayment(true);
                          try {
                            const ok = await verifyPayment(matchingPaymentTx.id);
                            if (ok) {
                              // Clear 60s lock so refreshed server payment state displays immediately (ORD-18)
                              lastLocalStatusUpdateRef.current = 0;
                              await refreshData();
                            }
                          } finally {
                            setIsVerifyingPayment(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
                      >
                        {isVerifyingPayment ? 'Verifying...' : 'Verify TrxID'}
                      </button>
                    </div>
                  )}
              </div>
            </div>

            {/* Cancel & Return Action buttons (RBAC guarded) */}
            {canEditOrders && (
              <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                {order.orderStatus !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => setIsCancelModalOpen(true)}
                    className="flex-1 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer text-center"
                  >
                    Cancel Order
                  </button>
                )}

                {order.orderStatus !== 'Returned' && (
                  <button
                    type="button"
                    onClick={() => setIsReturnModalOpen(true)}
                    className="flex-1 py-2 bg-orange-50 hover:bg-orange-100 text-orange-800 font-semibold text-xs rounded-xl transition-colors cursor-pointer text-center"
                  >
                    Record Return
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 2. COURIER LOGISTICS & REAL-TIME TRACKING CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-slate-900">
                Courier & Tracking
              </h2>

              <div className="flex items-center gap-3">
                {(trackingCode || consignmentId) && can('courier', 'edit') && (
                  <button
                    type="button"
                    onClick={handleSyncCourier}
                    disabled={isSyncingCourier}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCourier ? 'animate-spin' : ''}`} />
                    <span>{isSyncingCourier ? 'Syncing...' : 'Sync Status'}</span>
                  </button>
                )}
                {canEditCourier && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isEditingCourier) {
                        // Re-sync courierForm from latest order/consignment so stale values never overwrite (ORD-23)
                        setCourierForm({
                          courierName: order.courier?.courierName || consignment?.courierName || 'Steadfast',
                          trackingCode: order.courier?.trackingCode || consignment?.trackingCode || '',
                          consignmentId: order.courier?.consignmentId || consignment?.consignmentId || '',
                          courierStatus: order.courier?.courierStatus || consignment?.courierStatus || 'In Transit',
                        });
                      }
                      setIsEditingCourier(!isEditingCourier);
                    }}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isEditingCourier ? 'Cancel' : 'Edit'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3.5">
              {!isEditingCourier ? (
                <div className="space-y-3.5">
                  {/* Courier Partner */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                      Courier Partner
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {getCourierLogo(courierName) ? (
                          <div className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200/80 p-1 flex items-center justify-center shrink-0">
                            <img
                              src={getCourierLogo(courierName)!}
                              alt=""
                              className="w-full h-full object-contain"
                            />
                          </div>
                        ) : (
                          <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 p-1 flex items-center justify-center text-blue-600 shrink-0">
                            <Truck className="w-4 h-4" />
                          </div>
                        )}
                        <span className="font-bold text-slate-900 text-sm sm:text-base">
                          {courierName || 'Not Assigned'}
                        </span>
                      </div>
                      {courierStatus && (
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          courierStatus === 'Delivered'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : courierStatus === 'Returned'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : courierStatus === 'Cancelled'
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}>
                          {courierStatus}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Tracking Code */}
                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                      Tracking Code
                    </span>
                    {trackingCode ? (
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-blue-700 text-sm sm:text-base tracking-wide">
                            {trackingCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard
                                .writeText(trackingCode)
                                .then(() => showToast(`Tracking code ${trackingCode} copied!`, 'success'))
                                .catch(() => showToast('Could not copy tracking code', 'error'));
                            }}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors cursor-pointer"
                            title="Copy Tracking Code"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {externalTrackingUrl && (
                          <a
                            href={externalTrackingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium text-xs border border-blue-200/60 transition-colors"
                            title="Open live tracking page"
                          >
                            <span>Live Track</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ) : (
                      <p className="text-slate-400 text-xs italic">No tracking code yet</p>
                    )}
                  </div>

                  {/* Consignment ID */}
                  {consignmentId && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                        Consignment ID
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-800 text-xs sm:text-sm">
                          {consignmentId}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(consignmentId);
                            showToast(`Consignment ID ${consignmentId} copied!`, 'success');
                          }}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors cursor-pointer"
                          title="Copy Consignment ID"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* COD Settlement Status & Action */}
                  {consignment && Number(consignment.codAmount || 0) > 0 && (
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                          COD Settlement (৳{Number(consignment.codAmount).toLocaleString()})
                        </span>
                        <span
                          className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            consignment.settlementStatus === 'Settled'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {consignment.settlementStatus === 'Settled' ? 'Settled with Courier' : 'Unsettled COD'}
                        </span>
                      </div>
                      {consignment.settlementStatus !== 'Settled' &&
                        consignment.courierStatus === 'Delivered' &&
                        Number(consignment.codAmount || 0) > 0 &&
                        can('courier', 'edit') && (
                        <button
                          type="button"
                          onClick={handleSettleCod}
                          disabled={isSettlingCod}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isSettlingCod ? 'Settling...' : 'Mark Settled'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Dispatch Button if not yet sent */}
                  {!trackingCode && !consignmentId && canShipOrder && (
                    <div className="pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setIsShipModalOpen(true)}
                        className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-medium text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] border border-indigo-600"
                      >
                        <Truck className="w-4 h-4 text-indigo-100 stroke-[2]" />
                        <span>Book Parcel with Courier</span>
                      </button>
                    </div>
                  )}
                </div>
            ) : (
              /* Inline Courier Edit Form */
              <div className="space-y-3.5 pt-1 text-xs">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Courier Partner</label>
                  <div className="relative">
                    <select
                      value={courierForm.courierName}
                      onChange={(e) => setCourierForm({ ...courierForm, courierName: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer font-medium pr-10"
                    >
                      {COURIER_PARTNERS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Tracking Code</label>
                  <input
                    type="text"
                    value={courierForm.trackingCode}
                    onChange={(e) => setCourierForm({ ...courierForm, trackingCode: e.target.value })}
                    placeholder="e.g. ST-892182"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Consignment ID</label>
                  <input
                    type="text"
                    value={courierForm.consignmentId}
                    onChange={(e) => setCourierForm({ ...courierForm, consignmentId: e.target.value })}
                    placeholder="e.g. CID-9923"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Courier Delivery Status</label>
                  <div className="relative">
                    <select
                      value={courierForm.courierStatus}
                      onChange={(e) => setCourierForm({ ...courierForm, courierStatus: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer font-medium pr-10"
                    >
                      <option value="In Transit">In Transit</option>
                      <option value="Delivered">Delivered</option>
                      <option value="Returned">Returned</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsEditingCourier(false)}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCourier}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Save Courier
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>

          {/* 3. CUSTOMER HISTORY RADAR CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-slate-900">
                Customer History Radar
              </h2>

              {customerHistory.isBlocked ? (
                <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 rounded-full font-bold text-xs border border-rose-200">
                  🚨 Blacklisted
                </span>
              ) : customerHistory.returnCount >= 2 ? (
                <span className="px-2.5 py-0.5 bg-amber-100 text-amber-900 rounded-full font-bold text-xs border border-amber-200">
                  ⚠️ High Risk
                </span>
              ) : (
                <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold text-xs border border-emerald-200">
                  ✅ Good Record
                </span>
              )}
            </div>

            <div className="border-t border-slate-100 pt-3.5 space-y-3.5">
              {/* Stat grid: Delivered vs Cancel/Return */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/60">
                  <span className="text-[12px] font-semibold text-emerald-700 uppercase tracking-wider block">
                    Delivered
                  </span>
                  <span className="text-xl font-bold text-emerald-800 mt-0.5 block">
                    {customerHistory.deliveredCount}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/60">
                  <span className="text-[12px] font-semibold text-rose-700 uppercase tracking-wider block">
                    Cancel / Return
                  </span>
                  <span className="text-xl font-bold text-rose-800 mt-0.5 block">
                    {customerHistory.returnCount}
                  </span>
                </div>
              </div>

              {/* Total Orders & Check Ratio Action */}
              <div className="flex items-center justify-between text-xs pt-0.5">
                <span className="text-slate-600 font-medium">
                  Total Prior Orders:{' '}
                  <strong className="font-bold text-slate-900">{customerHistory.total}</strong>
                </span>

                <button
                  type="button"
                  onClick={() => setIsCourierRatioModalOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                >
                  <span>Check Ratio</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>

              {/* Fraud Guard Identifiers: IP & Device Fingerprint */}
              <div className="pt-2.5 pb-1 border-t border-slate-100 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">IP Address:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">
                      {order.ipAddress || 'Not recorded'}
                    </span>
                    {customerHistory.isIpBlocked && (
                      <span className="px-1.5 py-0.2 bg-rose-100 text-rose-700 text-[9px] font-bold rounded">
                        Blocked
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Device Fingerprint:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[10px] truncate max-w-[110px]" title={order.deviceFingerprint}>
                      {order.deviceFingerprint ? `${order.deviceFingerprint.slice(0, 12)}...` : 'Not recorded'}
                    </span>
                    {customerHistory.isDeviceBlocked && (
                      <span className="px-1.5 py-0.2 bg-rose-100 text-rose-700 text-[9px] font-bold rounded">
                        Blocked
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* One-Click Block / Unblock Customer (RBAC guarded + AdminConfirmDialog) (ORD-13, ORD-23) */}
              {canBlockCustomer && (
                <div className="pt-2 border-t border-slate-100">
                  {!customerHistory.isBlocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDialog({
                          isOpen: true,
                          title: 'Block Customer Completely',
                          message: `Block Phone (${order.customerPhone}), IP (${order.ipAddress || 'N/A'}), and Device (${order.deviceFingerprint ? `${order.deviceFingerprint.slice(0, 14)}...` : 'N/A'}) across Fraud Guard blocklists?`,
                          confirmText: 'Block Customer',
                          variant: 'danger',
                          onConfirm: async () => {
                            setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
                            await blockCustomerComprehensive({
                              phone: order.customerPhone,
                              ipAddress: order.ipAddress,
                              deviceFingerprint: order.deviceFingerprint,
                              reason: `Flagged from order #${order.id}`,
                              orderId: order.id,
                            });
                          },
                        });
                      }}
                      className="w-full py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs rounded-xl border border-rose-200/70 transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Block Customer (IP + Phone + Device)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDialog({
                          isOpen: true,
                          title: 'Unblock Customer',
                          message: `Unblock ${order.customerPhone} across phone, IP, and device blocklists?`,
                          confirmText: 'Unblock Customer',
                          variant: 'primary',
                          onConfirm: async () => {
                            setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
                            await unblockCustomerComprehensive({
                              phone: order.customerPhone,
                              ipAddress: order.ipAddress,
                              deviceFingerprint: order.deviceFingerprint,
                            });
                          },
                        });
                      }}
                      className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs rounded-xl border border-emerald-200/70 transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Unblock Customer (All Identifiers)</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. MODALS FOR WORKFLOW INTEGRATION */}

      {/* MODAL: SHIP VIA COURIER */}
      <ShipOrderModal
        isOpen={isShipModalOpen}
        onClose={() => setIsShipModalOpen(false)}
        order={order}
        onSuccess={(updatedOrder, newConsignment) => {
          lastLocalStatusUpdateRef.current = Date.now();
          const merged: Order = updatedOrder ? { ...updatedOrder } : {
            ...order,
            orderStatus: 'Shipped',
            courier: newConsignment
              ? {
                  courierName: newConsignment.courierName,
                  consignmentId: newConsignment.consignmentId,
                  trackingCode: newConsignment.trackingCode,
                  courierStatus: newConsignment.courierStatus || 'In Transit',
                }
              : order.courier,
          };
          setOrder(merged);
          setCourierForm({
            courierName: merged.courier?.courierName || newConsignment?.courierName || 'Steadfast',
            trackingCode: merged.courier?.trackingCode || newConsignment?.trackingCode || '',
            consignmentId: merged.courier?.consignmentId || newConsignment?.consignmentId || '',
            courierStatus: merged.courier?.courierStatus || newConsignment?.courierStatus || 'In Transit',
          });
          onOrderUpdated?.(merged);
          refreshData();
        }}
      />

      {/* MODAL: CHECK COURIER FRAUD / DELIVERY RATIO */}
      <CheckCourierRatioModal
        isOpen={isCourierRatioModalOpen}
        onClose={() => setIsCourierRatioModalOpen(false)}
        initialPhone={order.customerPhone}
        initialCustomerName={order.customerName}
      />

      {/* MODAL: ADD PRODUCT TO EXISTING ORDER */}
      {isAddItemModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsAddItemModalOpen(false);
              setSelectedProductToAdd(null);
              setSelectedVariantToAdd(undefined);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-slate-100 space-y-4 overflow-hidden">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-sm">Add Product to Order #{order.id}</h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddItemModalOpen(false);
                  setSelectedProductToAdd(null);
                  setSelectedVariantToAdd(undefined);
                }}
                className="text-slate-400 hover:text-slate-700 font-semibold text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">Search Products</label>
                <input
                  type="text"
                  value={itemSearchTerm}
                  onChange={(e) => setItemSearchTerm(e.target.value)}
                  placeholder="Type product name or SKU..."
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
              </div>

              <div className="max-h-48 overflow-y-auto space-y-1.5 border border-slate-100 rounded-xl p-2 bg-slate-50/50">
                {searchableProducts.map((p) => {
                  const isSelected = selectedProductToAdd?.id === p.id;
                  const price = p.salePrice || p.regularPrice;
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setSelectedProductToAdd(p);
                        setSelectedVariantToAdd(p.variants?.[0]);
                      }}
                      className={`p-2 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer border ${
                        isSelected ? 'bg-blue-50/80 border-blue-200 text-blue-900' : 'bg-white hover:bg-slate-50 border-slate-100 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.images?.[0] ? (
                          <img src={p.images[0]} alt="" className="w-9 h-9 rounded-lg object-cover bg-white border border-slate-200" />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-xs">📦</div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-xs truncate">{p.name}</p>
                          <span className="text-[10px] text-slate-400">৳{price.toLocaleString()}</span>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                    </div>
                  );
                })}
              </div>

              {selectedProductToAdd && (
                <div className="p-3 bg-blue-50/40 rounded-xl border border-blue-100 space-y-2.5">
                  {selectedProductToAdd.variants && selectedProductToAdd.variants.length > 0 && (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1.5">Select Variant</label>
                      <div className="relative">
                        <select
                          value={selectedVariantToAdd?.id || ''}
                          onChange={(e) => {
                            const v = selectedProductToAdd.variants?.find((va) => va.id === e.target.value);
                            setSelectedVariantToAdd(v);
                          }}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer font-medium pr-10"
                        >
                          {selectedProductToAdd.variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name} {v.color ? `(${v.color})` : ''} {v.size ? `(${v.size})` : ''} - ৳{(v.price || selectedProductToAdd.salePrice || selectedProductToAdd.regularPrice).toLocaleString()}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Quantity to Add:</span>
                    <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setAddItemQty(Math.max(1, addItemQty - 1))}
                        className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-semibold text-xs"
                      >
                        -
                      </button>
                      <span className="px-3 py-1 font-bold text-xs text-slate-900">{addItemQty}</span>
                      <button
                        type="button"
                        onClick={() => setAddItemQty(addItemQty + 1)}
                        className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-semibold text-xs"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsAddItemModalOpen(false);
                  setSelectedProductToAdd(null);
                }}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddItemToOrder}
                disabled={!selectedProductToAdd}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs disabled:opacity-50 transition-colors cursor-pointer"
              >
                Add to Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CANCEL ORDER */}
      {isCancelModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingCancel) setIsCancelModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Cancel Order #{order.id}</h3>
                <p className="text-xs text-slate-500">Please record reason for cancellation.</p>
              </div>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">Reason for Cancellation</label>
                <div className="relative">
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer font-medium pr-10"
                  >
                    <option value="Customer changed mind">Customer changed mind</option>
                    <option value="Customer unreachable via phone">Customer unreachable via phone</option>
                    <option value="Fake or duplicate order">Fake or duplicate order</option>
                    <option value="Item out of stock">Item out of stock</option>
                    <option value="Delivery area unserviceable">Delivery area unserviceable</option>
                    <option value="Other">Other (Type Custom Reason)</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {cancelReason === 'Other' && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1.5">Specify Reason</label>
                  <input
                    type="text"
                    value={customCancelReason}
                    onChange={(e) => setCustomCancelReason(e.target.value)}
                    placeholder="Enter reason..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={restoreStockOnCancel}
                  onChange={(e) => setRestoreStockOnCancel(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-700">
                  Restore product stock quantities to inventory
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isSubmittingCancel}
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={isSubmittingCancel}
                onClick={handleConfirmCancel}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmittingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD RETURN */}
      {isReturnModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingReturn) setIsReturnModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-orange-50 text-orange-600">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Record Return for Order #{order.id}</h3>
                <p className="text-xs text-slate-500">Record parcel return by courier partner.</p>
              </div>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">Return Reason</label>
                <div className="relative">
                  <select
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer font-medium pr-10"
                  >
                    <option value="Customer rejected package at doorstep">Customer rejected package at doorstep</option>
                    <option value="Customer phone switched off / unreachable">Customer phone switched off / unreachable</option>
                    <option value="Customer was out of station / unavailable">Customer was out of station / unavailable</option>
                    <option value="Wrong delivery address provided">Wrong delivery address provided</option>
                    <option value="Courier delayed or returned to hub">Courier delayed or returned to hub</option>
                    <option value="Other">Other (Custom Reason)</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {returnReason === 'Other' && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1.5">Specify Reason</label>
                  <input
                    type="text"
                    value={customReturnReason}
                    onChange={(e) => setCustomReturnReason(e.target.value)}
                    placeholder="Enter return reason..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={restoreStockOnReturn}
                  onChange={(e) => setRestoreStockOnReturn(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-700">
                  Restore product stock quantities to inventory
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isSubmittingReturn}
                onClick={() => setIsReturnModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingReturn}
                onClick={handleConfirmReturn}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmittingReturn ? 'Recording...' : 'Confirm Return'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG (replaces native window.confirm) (ORD-23) */}
      <AdminConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        variant={confirmDialog.variant}
      />
    </div>
  );
};

