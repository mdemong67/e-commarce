import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { Order, OrderStatus, OrderItem, PaymentStatus } from '../../types';
import { printBatchInvoices, printBatchShippingLabels } from '../../utils/printInvoice';
import { getApiUrl, getAdminAuthHeaders } from '../../utils/api';
import { getEffectivePaymentStatus, resolvePaymentStatusOnOrderStatusChange } from '../../utils/orderStatus';
import { getVerifiedAdvanceAmount, getNetDueOnDelivery } from '../../utils/advanceDeliveryValidation';
import {
  COURIER_PARTNERS,
  getCourierLogo,
  formatOrderWhatsAppPhone,
  sanitizeOrderCsvCell,
} from '../../utils/orderValidation';
import { CANONICAL_BD_DISTRICTS } from '../../utils/shippingZoneValidation';
import { ShipOrderModal } from './ShipOrderModal';
import { CheckCourierRatioModal } from './CheckCourierRatioModal';
import { CreateManualOrderModal } from './CreateManualOrderModal';
import { OrderDetailPage } from './OrderDetailPage';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  Search,
  Eye,
  Printer,
  Truck,
  Clock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Trash2,
  RefreshCw,
  Tag,
  Plus,
  Download,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  MessageCircle,
  UserX,
  Package,
  Copy,
  Check,
  X,
  ShoppingBag,
} from 'lucide-react';

const STATUS_OPTIONS: OrderStatus[] = [
  'Needs Review',
  'Pending',
  'Confirmed',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Returned',
];

const ORDERS_PER_PAGE = 25;

interface OrderManagerProps {
  initialStatus?: string;
  initialOrderId?: string;
  onClearInitialOrderId?: () => void;
}

export const OrderManager: React.FC<OrderManagerProps> = ({
  initialStatus,
  initialOrderId,
  onClearInitialOrderId,
}) => {
  const {
    orders,
    courierConsignments,
    settings,
    blockedCustomers,
    updateOrder,
    updateOrderStatus,
    deleteOrder,
    bulkDeleteOrders,
    blockCustomerPhone,
    unblockCustomerPhone,
    bulkSendToCourier,
    refreshData,
    showToast,
    can,
  } = useShop();

  const canEditOrders = can('orders', 'edit');
  const canDeleteOrders = can('orders', 'delete');
  const canExportOrders = can('orders', 'export');
  const canCreateOrders = can('orders', 'create');
  const canEditPayments = can('payments', 'edit');
  const canBookCourier = can('courier', 'create');
  const canShipOrder = can('courier', 'create') || can('orders', 'edit');
  const canEditCustomers = can('customers', 'edit');

  // Navigation Tabs: 'orders' | 'fraud'
  const [activeTab, setActiveTab] = useState<'orders' | 'fraud'>('orders');

  // Search & Filters State
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>(initialStatus || 'All');
  const [statusOverrides, setStatusOverrides] = useState<Record<string, OrderStatus>>({});
  const [paymentStatusOverrides, setPaymentStatusOverrides] = useState<Record<string, PaymentStatus>>({});
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (initialStatus) {
      setFilterStatus(initialStatus);
    }
  }, [initialStatus]);

  const [filterDateRange, setFilterDateRange] = useState<string>('All');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [filterDistrict, setFilterDistrict] = useState<string>('All');

  // Selection & Bulk State
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);
  const [isBlockingPhone, setIsBlockingPhone] = useState(false);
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

  // Reset pagination & stale hidden selections whenever filters change (ORD-22)
  useEffect(() => {
    setCurrentPage(1);
    setSelectedOrderIds([]);
  }, [search, filterStatus, filterDateRange, customStartDate, customEndDate, filterDistrict, activeTab]);

  // Track the ID that was already loaded on initial mount / navigation
  const initializedOrderRef = useRef<string | null>(null);

  // Sync initialOrderId or direct URL on mount (with AbortController & explicit admin auth headers) (ORD-28)
  useEffect(() => {
    let targetId: string | undefined = undefined;
    if (initialOrderId) {
      targetId = initialOrderId;
    } else {
      const path = window.location.pathname.toLowerCase();
      if (path.startsWith('/uniqdrop-admin/orders/')) {
        const urlId = decodeURIComponent(path.split('/uniqdrop-admin/orders/')[1] || '').replace(/\/+$/, '');
        if (urlId && !['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'].includes(urlId)) {
          targetId = urlId;
        }
      }
    }

    if (!targetId) return;
    if (initializedOrderRef.current === targetId.toLowerCase() && selectedOrder !== null) return;

    if (orders && orders.length > 0) {
      const cleanTarget = targetId.trim().replace(/^#/, '').toLowerCase();
      const found = orders.find(
        (o) => o.id.trim().replace(/^#/, '').toLowerCase() === cleanTarget
      );
      if (found) {
        initializedOrderRef.current = targetId.toLowerCase();
        setSelectedOrder(found);
        return;
      }
    }

    const cleanId = targetId.trim().replace(/^#/, '');
    if (!cleanId) return;
    const controller = new AbortController();
    fetch(getApiUrl(`/api/orders/${encodeURIComponent(cleanId)}`), {
      headers: getAdminAuthHeaders(),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((orderData) => {
        if (orderData && orderData.id) {
          initializedOrderRef.current = targetId!.toLowerCase();
          setSelectedOrder(orderData);
        }
      })
      .catch(() => { });
    return () => controller.abort();
  }, [initialOrderId, orders, selectedOrder]);

  // Reset selectedOrder if initialOrderId is cleared and current route is the orders list
  useEffect(() => {
    if (initialOrderId === undefined && selectedOrder !== null) {
      const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      if (path === '/uniqdrop-admin/orders' || path === '/uniqdrop-admin') {
        initializedOrderRef.current = null;
        setSelectedOrder(null);
      }
    }
  }, [initialOrderId, selectedOrder]);

  // Synchronize document.title when returning to orders list
  useEffect(() => {
    if (!selectedOrder) {
      const store = settings?.storeName || 'UniqDrop';
      document.title = `Orders — ${store}`;
    }
  }, [selectedOrder, settings?.storeName]);

  // Keep the CURRENT selectedOrder synchronized with latest updates in orders
  useEffect(() => {
    if (!selectedOrder) return;
    const latest = (orders || []).find((o) => o.id.toLowerCase() === selectedOrder.id.toLowerCase());
    if (
      latest &&
      (latest !== selectedOrder ||
        latest.orderStatus !== selectedOrder.orderStatus ||
        latest.paymentStatus !== selectedOrder.paymentStatus ||
        latest.subtotal !== selectedOrder.subtotal ||
        latest.totalAmount !== selectedOrder.totalAmount)
    ) {
      setSelectedOrder(latest);
    }
  }, [orders, selectedOrder?.id]);

  // Handle browser back / forward buttons (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.toLowerCase();
      if (path.startsWith('/uniqdrop-admin/orders/')) {
        const id = decodeURIComponent(path.split('/uniqdrop-admin/orders/')[1] || '').replace(/\/+$/, '').replace(/^#/, '');
        if (id && !['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'].includes(id)) {
          const found = (orders || []).find((o) => (o.id || '').replace(/^#/, '').toLowerCase() === id.toLowerCase());
          if (found) {
            initializedOrderRef.current = found.id.toLowerCase();
            setSelectedOrder(found);
            return;
          }
        }
      }
      if (path === '/uniqdrop-admin/orders' || path === '/uniqdrop-admin/orders/') {
        initializedOrderRef.current = null;
        setSelectedOrder(null);
        onClearInitialOrderId?.();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [orders, onClearInitialOrderId]);

  // Map consignments by orderId for quick lookup
  const consignmentMap = useMemo(() => {
    const map = new Map<string, any>();
    (courierConsignments || []).forEach((c) => {
      if (c.orderId) {
        map.set(c.orderId, c);
      }
    });
    return map;
  }, [courierConsignments]);

  // Modals
  const [isShipModalOpen, setIsShipModalOpen] = useState(false);
  const [shipTargetOrder, setShipTargetOrder] = useState<Order | null>(null);
  const [isCourierRatioModalOpen, setIsCourierRatioModalOpen] = useState(false);
  const [courierRatioTargetPhone, setCourierRatioTargetPhone] = useState('');

  const handleOpenShipModal = (order: Order) => {
    if (!canShipOrder) {
      showToast('You do not have permission to assign or book couriers.', 'error');
      return;
    }
    setShipTargetOrder(order);
    setIsShipModalOpen(true);
  };

  const [isManualOrderModalOpen, setIsManualOrderModalOpen] = useState(false);

  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [blockTargetPhone, setBlockTargetPhone] = useState('');
  const [blockTargetName, setBlockTargetName] = useState('');
  const [blockReason, setBlockReason] = useState('Repeated fake order or fraudulent TrxID');

  // Escape key support for Blacklist modal
  useEffect(() => {
    if (!isBlockModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBlockingPhone) setIsBlockModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBlockModalOpen, isBlockingPhone]);

  // Manual Order Form State
  const [manualForm, setManualForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    address: '',
    district: 'Dhaka',
    thana: '',
    deliveryLocation: 'Inside Dhaka' as 'Inside Dhaka' | 'Outside Dhaka',
    deliveryFee: Number(settings?.shippingFeeInsideDhaka ?? 60),
    discountAmount: 0,
    paymentMethod: 'Cash on Delivery' as any,
    paymentStatus: 'Pending' as any,
    orderStatus: 'Confirmed' as OrderStatus,
    advanceAmount: 0,
    advanceMethod: 'bKash',
    advanceSenderNumber: '',
    advanceTrxId: '',
    courierName: 'Steadfast',
    internalNotes: '',
    items: [] as OrderItem[],
  });

  // Calculate Fraud & Risk Flags per Phone
  const phoneRiskMap = useMemo(() => {
    const map = new Map<string, { isBlocked: boolean; blockReason?: string; recentCount: number; returnCount: number; deliveredCount: number; totalSpent: number }>();
    const blockedSet = new Map<string, string>();
    (blockedCustomers || []).forEach((b) => {
      blockedSet.set(b.phone.replace(/\D/g, ''), b.reason);
    });

    const now = Date.now();
    (orders || []).forEach((o) => {
      if (o.isDeleted || !o.customerPhone) return;
      const clean = o.customerPhone.replace(/\D/g, '');
      const existing = map.get(clean) || {
        isBlocked: blockedSet.has(clean),
        blockReason: blockedSet.get(clean),
        recentCount: 0,
        returnCount: 0,
        deliveredCount: 0,
        totalSpent: 0,
      };

      const ageMs = now - new Date(o.createdAt || 0).getTime();
      if (ageMs < 48 * 60 * 60 * 1000) {
        existing.recentCount += 1;
      }
      if (o.orderStatus === 'Returned' || o.orderStatus === 'Cancelled') {
        existing.returnCount += 1;
      } else if (o.orderStatus === 'Delivered') {
        existing.deliveredCount += 1;
        existing.totalSpent += (o.totalAmount || 0);
      }
      map.set(clean, existing);
    });

    // Also inject any blocked phones without orders
    blockedSet.forEach((reason, phone) => {
      if (!map.has(phone)) {
        map.set(phone, {
          isBlocked: true,
          blockReason: reason,
          recentCount: 0,
          returnCount: 0,
          deliveredCount: 0,
          totalSpent: 0,
        });
      }
    });

    return map;
  }, [orders, blockedCustomers]);

  // Filter Orders
  const filteredOrders = useMemo(() => {
    return (orders || [])
      .filter((o) => o && !o.isDeleted)
      .filter((o) => {
        const q = search.trim().toLowerCase();
        if (q) {
          const idMatch = (o.id || '').toLowerCase().includes(q);
          const nameMatch = (o.customerName || '').toLowerCase().includes(q);
          const phoneMatch = (o.customerPhone || '').includes(q);
          const emailMatch = (o.customerEmail || o.shippingAddress?.email || '').toLowerCase().includes(q);
          const trkMatch = (o.courier?.trackingCode || '').toLowerCase().includes(q);
          const itemMatch = (o.items || []).some((it) => (it.productName || '').toLowerCase().includes(q));
          if (!idMatch && !nameMatch && !phoneMatch && !emailMatch && !trkMatch && !itemMatch) {
            return false;
          }
        }

        // Status Filter
        const effectiveStatus =
          statusOverrides[o.id] ||
          (o.id ? statusOverrides[o.id.toLowerCase()] : undefined) ||
          o.orderStatus;
        if (filterStatus !== 'All') {
          if (filterStatus === 'Cancelled') {
            if (effectiveStatus !== 'Cancelled' && effectiveStatus !== 'Returned') {
              return false;
            }
          } else if (filterStatus === 'Shipped') {
            if (effectiveStatus !== 'Shipped' && effectiveStatus !== 'Out for Delivery') {
              return false;
            }
          } else if (effectiveStatus !== filterStatus) {
            return false;
          }
        }

        // District Filter
        if (filterDistrict !== 'All' && o.shippingAddress?.district !== filterDistrict) {
          return false;
        }

        // Date Range Filter (local-timezone consistent custom start/end) (ORD-22)
        if (filterDateRange !== 'All') {
          const orderDate = new Date(o.createdAt || 0);
          const now = new Date();
          const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

          if (filterDateRange === 'Today') {
            if (orderDate.getTime() < todayStart) return false;
          } else if (filterDateRange === 'Yesterday') {
            const yestStart = todayStart - 86400000;
            if (orderDate.getTime() < yestStart || orderDate.getTime() >= todayStart) return false;
          } else if (filterDateRange === '7days') {
            const sevenDaysAgo = todayStart - 6 * 86400000;
            if (orderDate.getTime() < sevenDaysAgo) return false;
          } else if (filterDateRange === 'thisMonth') {
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
            if (orderDate.getTime() < monthStart) return false;
          } else if (filterDateRange === 'custom') {
            if (customStartDate && orderDate.getTime() < new Date(`${customStartDate}T00:00:00`).getTime()) return false;
            if (customEndDate && orderDate.getTime() > new Date(`${customEndDate}T23:59:59.999`).getTime()) return false;
          }
        }

        return true;
      })
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }, [
    orders,
    search,
    filterStatus,
    statusOverrides,
    filterDateRange,
    customStartDate,
    customEndDate,
    filterDistrict,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safeCurrentPage - 1) * ORDERS_PER_PAGE;
    return filteredOrders.slice(start, start + ORDERS_PER_PAGE);
  }, [filteredOrders, safeCurrentPage]);

  // Stat Counters (Fixed syntax error ORD-05 & removed unused abandoned/highRisk ORD-U05)
  const stats = useMemo(() => {
    const list = (orders || []).filter((o) => !o.isDeleted);
    const getStatus = (o: Order) =>
      statusOverrides[o.id] ||
      (o.id ? statusOverrides[o.id.toLowerCase()] : undefined) ||
      o.orderStatus;
    const needsReview = list.filter((o) => getStatus(o) === 'Needs Review').length;
    const pending = list.filter((o) => getStatus(o) === 'Pending').length;
    const confirmed = list.filter((o) => getStatus(o) === 'Confirmed').length;
    const shipped = list.filter((o) => getStatus(o) === 'Shipped' || getStatus(o) === 'Out for Delivery').length;
    const delivered = list.filter((o) => getStatus(o) === 'Delivered').length;
    const cancelled = list.filter((o) => getStatus(o) === 'Cancelled' || getStatus(o) === 'Returned').length;

    return {
      total: list.length,
      needsReview,
      pending,
      confirmed,
      shipped,
      delivered,
      cancelled,
    };
  }, [orders, statusOverrides]);

  // Refresh Orders Handler
  const handleRefreshOrders = async () => {
    if (isRefreshing) return;
    try {
      setIsRefreshing(true);
      await fetch(getApiUrl('/api/admin/sync'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      }).catch(() => { });
      await refreshData();
      showToast('Orders and sync updated successfully!', 'success');
    } catch {
      showToast('Failed to refresh orders.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Status Change Handler (RBAC guarded + consistent case keys & rollback)
  const handleStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    if (!canEditOrders) {
      showToast('You do not have permission to update order status.', 'error');
      return false;
    }
    const targetOrder = orders.find((o) => o.id === orderId || o.id.toLowerCase() === orderId.toLowerCase());
    const currentStatus =
      statusOverrides[orderId] ||
      (orderId ? statusOverrides[orderId.toLowerCase()] : undefined) ||
      targetOrder?.orderStatus;
    const currentPaymentStatus =
      paymentStatusOverrides[orderId] ||
      (orderId ? paymentStatusOverrides[orderId.toLowerCase()] : undefined) ||
      targetOrder?.paymentStatus;
    const nextPaymentStatus = resolvePaymentStatusOnOrderStatusChange({
      paymentMethod: targetOrder?.paymentMethod,
      currentPaymentStatus,
      previousOrderStatus: currentStatus,
      nextOrderStatus: newStatus,
    });

    setStatusOverrides((prev) => ({
      ...prev,
      [orderId]: newStatus,
      [orderId.toLowerCase()]: newStatus,
    }));
    setPaymentStatusOverrides((prev) => ({
      ...prev,
      [orderId]: nextPaymentStatus,
      [orderId.toLowerCase()]: nextPaymentStatus,
    }));
    const prevSelected = selectedOrder;
    if (selectedOrder && (selectedOrder.id === orderId || selectedOrder.id.toLowerCase() === orderId.toLowerCase())) {
      setSelectedOrder((prev) =>
        prev ? { ...prev, orderStatus: newStatus, paymentStatus: nextPaymentStatus } : null
      );
    }

    const success = await updateOrderStatus(orderId, newStatus);
    if (success) {
      showToast(`Order #${orderId} marked as ${newStatus}`, 'success');
      return true;
    } else {
      setStatusOverrides((prev) => {
        const copy = { ...prev };
        delete copy[orderId];
        delete copy[orderId.toLowerCase()];
        return copy;
      });
      setPaymentStatusOverrides((prev) => {
        const copy = { ...prev };
        delete copy[orderId];
        delete copy[orderId.toLowerCase()];
        return copy;
      });
      if (prevSelected && (prevSelected.id === orderId || prevSelected.id.toLowerCase() === orderId.toLowerCase())) {
        setSelectedOrder(prevSelected);
      }
      return false;
    }
  };

  // Quick Payment Status Toggle (RBAC guarded: payments:edit) (ORD-13)
  const handleQuickPaymentToggle = async (order: Order) => {
    if (!canEditPayments) {
      showToast('You do not have permission to update payment status.', 'error');
      return;
    }
    const currentStatus =
      statusOverrides[order.id] ||
      (order.id ? statusOverrides[order.id.toLowerCase()] : undefined) ||
      order.orderStatus;
    const currentPaymentStatus =
      paymentStatusOverrides[order.id] ||
      (order.id ? paymentStatusOverrides[order.id.toLowerCase()] : undefined) ||
      order.paymentStatus;

    const currentEffective = getEffectivePaymentStatus({
      ...order,
      orderStatus: currentStatus,
      paymentStatus: currentPaymentStatus,
    });
    const nextStatus: PaymentStatus = currentEffective === 'Paid' ? 'Pending' : 'Paid';

    setPaymentStatusOverrides((prev) => ({
      ...prev,
      [order.id]: nextStatus,
      [order.id.toLowerCase()]: nextStatus,
    }));
    const prevSelected = selectedOrder;
    if (
      selectedOrder &&
      (selectedOrder.id === order.id ||
        selectedOrder.id.toLowerCase() === order.id.toLowerCase())
    ) {
      setSelectedOrder((prev) => (prev ? { ...prev, paymentStatus: nextStatus } : null));
    }

    const success = await updateOrder(
      order.id,
      { paymentStatus: nextStatus },
      `Payment status marked as ${nextStatus} from orders list`,
      true
    );

    if (success) {
      showToast(`Order #${order.id} payment marked as ${nextStatus}`, 'success');
    } else {
      setPaymentStatusOverrides((prev) => {
        const copy = { ...prev };
        delete copy[order.id];
        delete copy[order.id.toLowerCase()];
        return copy;
      });
      if (prevSelected && prevSelected.id.toLowerCase() === order.id.toLowerCase()) {
        setSelectedOrder(prevSelected);
      }
      showToast(`Failed to update payment status for Order #${order.id}`, 'error');
    }
  };

  // Delete Order Handler (uses AdminConfirmDialog + RBAC) (ORD-13, ORD-22)
  const handleDeleteOrder = (orderId: string) => {
    if (!canDeleteOrders) {
      showToast('You do not have permission to delete orders.', 'error');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: `Delete Order #${orderId}`,
      message: `Are you sure you want to delete Order #${orderId}? Active order quantities will be restored to inventory.`,
      confirmText: 'Delete Order',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        const success = await deleteOrder(orderId);
        if (success && selectedOrder?.id === orderId) {
          setSelectedOrder(null);
        }
      },
    });
  };

  // Bulk Selection Handlers
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedOrderIds(filteredOrders.map((o) => o.id));
    } else {
      setSelectedOrderIds([]);
    }
  };

  const handleToggleSelectOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkStatusChange = (status: OrderStatus) => {
    if (selectedOrderIds.length === 0 || isBulkUpdating) return;
    if (!canEditOrders) {
      showToast('You do not have permission to update order status.', 'error');
      return;
    }
    const idsToUpdate = [...selectedOrderIds];
    setConfirmDialog({
      isOpen: true,
      title: `Update ${idsToUpdate.length} Orders`,
      message: `Change status to "${status}" for all ${idsToUpdate.length} selected order${idsToUpdate.length === 1 ? '' : 's'}?`,
      confirmText: `Mark as ${status}`,
      variant: status === 'Cancelled' || status === 'Returned' ? 'warning' : 'primary',
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        setIsBulkUpdating(true);
        let succeeded = 0;
        let failed = 0;
        try {
          for (const id of idsToUpdate) {
            const ok = await updateOrderStatus(id, status);
            if (ok) {
              succeeded += 1;
              setStatusOverrides((prev) => ({ ...prev, [id]: status, [id.toLowerCase()]: status }));
            } else {
              failed += 1;
            }
          }
          if (failed === 0) {
            showToast(`Updated ${succeeded} order${succeeded === 1 ? '' : 's'} to ${status}`, 'success');
            setSelectedOrderIds([]);
          } else if (succeeded > 0) {
            showToast(`Updated ${succeeded} orders; ${failed} failed.`, 'warning');
          } else {
            showToast(`Failed to update selected orders to ${status}.`, 'error');
          }
        } finally {
          setIsBulkUpdating(false);
        }
      },
    });
  };

  const handleBulkCourierAssign = (courierName: string) => {
    if (selectedOrderIds.length === 0) return;
    if (!canBookCourier) {
      showToast('You do not have permission to dispatch orders to courier.', 'error');
      return;
    }
    const idsToDispatch = [...selectedOrderIds];
    setConfirmDialog({
      isOpen: true,
      title: `Dispatch via ${courierName}`,
      message: `Book & dispatch ${idsToDispatch.length} selected order${idsToDispatch.length === 1 ? '' : 's'} live via ${courierName}?`,
      confirmText: `Dispatch via ${courierName}`,
      variant: 'primary',
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        const res = await bulkSendToCourier(idsToDispatch, courierName);
        if (res.success) {
          setSelectedOrderIds([]);
        }
      },
    });
  };

  const handleBulkPrintInvoices = () => {
    const targets = orders.filter((o) => selectedOrderIds.includes(o.id));
    if (targets.length === 0) return;
    printBatchInvoices(targets, settings);
  };

  const handleBulkPrintLabels = () => {
    // Enrich with in-memory consignmentMap so printLabel.ts never relies on localStorage (ORD-04)
    const targets = orders
      .filter((o) => selectedOrderIds.includes(o.id))
      .map((o) => {
        const cons = consignmentMap.get(o.id);
        if (!cons) return o;
        return {
          ...o,
          courier: {
            ...o.courier,
            courierName: o.courier?.courierName || cons.courierName,
            trackingCode: o.courier?.trackingCode || cons.trackingCode,
            consignmentId: o.courier?.consignmentId || cons.consignmentId,
            courierStatus: o.courier?.courierStatus || cons.courierStatus,
          },
        };
      });
    if (targets.length === 0) return;
    printBatchShippingLabels(targets, settings);
  };

  const handleBulkDelete = () => {
    if (selectedOrderIds.length === 0 || isBulkDeleting) return;
    if (!canDeleteOrders) {
      showToast('You do not have permission to delete orders.', 'error');
      return;
    }
    const idsToDelete = [...selectedOrderIds];
    const count = idsToDelete.length;
    setConfirmDialog({
      isOpen: true,
      title: `Delete ${count} Selected Order${count > 1 ? 's' : ''}`,
      message: `Are you sure you want to delete ${count} selected order${count > 1 ? 's' : ''}? Active order quantities will be restored to inventory.`,
      confirmText: `Delete ${count} Order${count > 1 ? 's' : ''}`,
      variant: 'danger',
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        setIsBulkDeleting(true);
        try {
          const ok = await bulkDeleteOrders(idsToDelete);
          if (ok) {
            setSelectedOrderIds([]);
            if (selectedOrder && idsToDelete.includes(selectedOrder.id)) {
              setSelectedOrder(null);
            }
            showToast(`Successfully deleted ${count} order${count > 1 ? 's' : ''}`, 'success');
          }
        } finally {
          setIsBulkDeleting(false);
        }
      },
    });
  };

  // Hardened CSV Export: CWE-1236 formula neutralization, RFC-4180 quoting, ISO date, Blob download (ORD-14)
  const handleExportCSV = (ordersToExport: Order[]) => {
    if (!canExportOrders) {
      showToast('You do not have permission to export orders.', 'error');
      return;
    }
    if (ordersToExport.length === 0) {
      showToast('No orders to export', 'info');
      return;
    }

    const headers = [
      'Order ID',
      'Date (ISO)',
      'Customer Name',
      'Phone',
      'Email',
      'Address',
      'Thana',
      'District',
      'Delivery Zone',
      'Items Summary',
      'Total Qty',
      'Subtotal',
      'Delivery Fee',
      'Discount',
      'Total Amount',
      'Advance Paid',
      'Net COD Due',
      'Payment Method',
      'Payment Status',
      'Order Status',
      'Courier',
      'Tracking Code',
      'Customer Note',
    ];

    const rows = ordersToExport.map((o) => {
      const totalQty = (o.items || []).reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
      const itemsSummary = (o.items || [])
        .map((it) => `${it.productName} (x${it.quantity})${it.selectedVariant?.name ? ` [${it.selectedVariant.name}]` : ''}`)
        .join('; ');
      const advAmount = getVerifiedAdvanceAmount(o);
      const netDue = getNetDueOnDelivery(o);
      const effectiveOrderStatus =
        statusOverrides[o.id] ||
        (o.id ? statusOverrides[o.id.toLowerCase()] : undefined) ||
        o.orderStatus;
      const effectivePayStatus = getEffectivePaymentStatus({
        ...o,
        orderStatus: effectiveOrderStatus,
        paymentStatus:
          paymentStatusOverrides[o.id] ||
          (o.id ? paymentStatusOverrides[o.id.toLowerCase()] : undefined) ||
          o.paymentStatus,
      });
      const cons = consignmentMap.get(o.id);
      const createdDate = o.createdAt ? new Date(o.createdAt) : null;
      const isoDate = createdDate && !Number.isNaN(createdDate.getTime()) ? createdDate.toISOString() : '';

      return [
        sanitizeOrderCsvCell(o.id),
        sanitizeOrderCsvCell(isoDate),
        sanitizeOrderCsvCell(o.customerName || ''),
        sanitizeOrderCsvCell(o.customerPhone || ''),
        sanitizeOrderCsvCell(o.customerEmail || o.shippingAddress?.email || ''),
        sanitizeOrderCsvCell(o.shippingAddress?.address || ''),
        sanitizeOrderCsvCell(o.shippingAddress?.thana || ''),
        sanitizeOrderCsvCell(o.shippingAddress?.district || ''),
        sanitizeOrderCsvCell(o.deliveryLocation || ''),
        sanitizeOrderCsvCell(itemsSummary),
        totalQty,
        Number(o.subtotal) || 0,
        Number(o.deliveryFee) || 0,
        Number(o.discountAmount) || 0,
        Number(o.totalAmount) || 0,
        advAmount,
        netDue,
        sanitizeOrderCsvCell(o.paymentMethod || ''),
        sanitizeOrderCsvCell(effectivePayStatus),
        sanitizeOrderCsvCell(effectiveOrderStatus || ''),
        sanitizeOrderCsvCell(o.courier?.courierName || cons?.courierName || ''),
        sanitizeOrderCsvCell(o.courier?.trackingCode || cons?.trackingCode || ''),
        sanitizeOrderCsvCell(o.customerNotes || ''),
      ].join(',');
    });

    const csvText = '\uFEFF' + [headers.map(sanitizeOrderCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `UniqDrop_Orders_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${ordersToExport.length} orders to CSV`, 'success');
  };

  // Open Order Detail as a dedicated page
  const handleOpenOrderDetail = (order: Order) => {
    initializedOrderRef.current = order.id.toLowerCase();
    setSelectedOrder(order);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    try {
      const url = new URL(window.location.href);
      url.pathname = `/uniqdrop-admin/orders/${encodeURIComponent(order.id)}`;
      url.searchParams.delete('template');
      url.searchParams.delete('policy');
      url.searchParams.delete('section');
      url.searchParams.delete('subtab');
      url.searchParams.delete('tab');
      window.history.pushState({ adminTab: 'orders', orderId: order.id }, '', url.toString());
    } catch { }
  };

  // Manual Order Creation Handler (uses store settings fees) (ORD-20)
  const handleOpenManualOrderModal = (prefill?: Partial<typeof manualForm>) => {
    if (!canCreateOrders) {
      showToast('You do not have permission to create manual orders.', 'error');
      return;
    }
    const insideFee = Number(settings?.shippingFeeInsideDhaka ?? 60);
    const outsideFee = Number(settings?.shippingFeeOutsideDhaka ?? 120);
    setManualForm({
      customerName: prefill?.customerName || '',
      customerPhone: prefill?.customerPhone || '',
      customerEmail: prefill?.customerEmail || '',
      address: prefill?.address || '',
      district: prefill?.district || 'Dhaka',
      thana: prefill?.thana || '',
      deliveryLocation: prefill?.deliveryLocation || 'Inside Dhaka',
      deliveryFee: prefill?.deliveryLocation === 'Outside Dhaka' ? outsideFee : insideFee,
      discountAmount: prefill?.discountAmount || 0,
      paymentMethod: prefill?.paymentMethod || 'Cash on Delivery',
      paymentStatus: prefill?.paymentStatus || 'Pending',
      orderStatus: prefill?.orderStatus || 'Confirmed',
      advanceAmount: prefill?.advanceAmount || 0,
      advanceMethod: 'bKash',
      advanceSenderNumber: '',
      advanceTrxId: '',
      courierName: settings?.courierSettings?.defaultCourier || 'Steadfast',
      internalNotes: prefill?.internalNotes || 'Manual order created from admin panel',
      items: prefill?.items || [],
    });
    setIsManualOrderModalOpen(true);
  };

  // Blacklist Phone Submission (RBAC + double-submit guarded)
  const handleBlockPhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditCustomers) {
      showToast('You do not have permission to blacklist phone numbers.', 'error');
      return;
    }
    if (isBlockingPhone) return;
    const clean = blockTargetPhone.trim().replace(/\D/g, '');
    if (clean.length !== 11) {
      showToast('11-digit mobile number required', 'error');
      return;
    }
    setIsBlockingPhone(true);
    try {
      const success = await blockCustomerPhone(clean, blockReason, blockTargetName);
      if (success) {
        setIsBlockModalOpen(false);
        setBlockTargetPhone('');
        setBlockTargetName('');
      }
    } finally {
      setIsBlockingPhone(false);
    }
  };

if (selectedOrder) {
  return (
    <OrderDetailPage
      key={selectedOrder.id}
      order={selectedOrder}
      onBack={() => {
        initializedOrderRef.current = null;
        setSelectedOrder(null);
        onClearInitialOrderId?.();
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        try {
          const url = new URL(window.location.href);
          url.pathname = '/uniqdrop-admin/orders';
          url.searchParams.delete('template');
          url.searchParams.delete('policy');
          url.searchParams.delete('section');
          url.searchParams.delete('subtab');
          url.searchParams.delete('tab');
          window.history.pushState({ adminTab: 'orders' }, '', url.toString());
        } catch { }
      }}
      onOrderUpdated={(updated) => {
        setSelectedOrder(updated);
        setStatusOverrides((prev) => ({
          ...prev,
          [updated.id]: updated.orderStatus,
          [updated.id.toLowerCase()]: updated.orderStatus,
        }));
        if (updated.paymentStatus) {
          setPaymentStatusOverrides((prev) => ({
            ...prev,
            [updated.id]: updated.paymentStatus,
            [updated.id.toLowerCase()]: updated.paymentStatus,
          }));
        }
      }}
    />
  );
}

return (
  <div className="space-y-6 w-full">
    {/* Top Banner & Header */}
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center font-bold shadow-2xs shrink-0">
            <ShoppingBag className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Order Management
            </h1>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 sm:gap-2.5 self-start md:self-auto w-full md:w-auto">
        <button
          type="button"
          onClick={() => setActiveTab((prev) => (prev === 'fraud' ? 'orders' : 'fraud'))}
          className={`w-full sm:w-auto px-3 sm:px-[15px] py-[9px] border rounded-xl font-semibold text-[13px] sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${activeTab === 'fraud'
              ? 'bg-rose-600 text-white border-rose-600'
              : 'border-slate-200/90 hover:bg-slate-50 text-slate-700'
            }`}
          title="Toggle Fraud Radar & Blacklist"
        >
          <ShieldAlert className={`w-4 h-4 shrink-0 ${activeTab === 'fraud' ? 'text-white' : 'text-rose-600'}`} />
          <span className="truncate">{activeTab === 'fraud' ? 'Back to Orders' : 'Fraud & Blacklist'}</span>
        </button>

        <button
          type="button"
          onClick={handleRefreshOrders}
          disabled={isRefreshing}
          className="w-full sm:w-auto sm:min-w-[90px] px-3 sm:px-[15px] py-[9px] border border-slate-200/90 hover:bg-slate-50 active:scale-[0.98] text-slate-700 rounded-xl font-semibold text-[13px] sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap min-w-0"
          title="Refresh orders and database sync"
        >
          <RefreshCw className={`w-4 h-4 text-blue-600 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="truncate">{isRefreshing ? 'Syncing...' : 'Sync'}</span>
        </button>

        {can('orders', 'export') && (
          <button
            type="button"
            onClick={() => handleExportCSV(filteredOrders)}
            className={`w-full sm:w-auto sm:min-w-[110px] px-3 sm:px-[15px] py-[9px] border border-slate-200/90 hover:bg-slate-50 active:scale-[0.98] text-slate-700 rounded-xl font-semibold text-[13px] sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${!can('orders', 'create') ? 'col-span-2 sm:col-span-1' : ''
              }`}
            title="Export filtered orders to CSV"
          >
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="truncate">Export CSV</span>
          </button>
        )}

        {can('orders', 'create') && (
          <button
            type="button"
            onClick={() => handleOpenManualOrderModal()}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 sm:min-w-[136px] px-3 sm:px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap min-w-0 ${!can('orders', 'export') ? 'col-span-2 sm:col-span-1' : ''
              }`}
          >
            <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-colors shrink-0">
              <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
            </span>
            <span className="inline-flex items-center leading-none">
              Create Order
            </span>
          </button>
        )}
      </div>
    </div>

    {/* Top Stat Overview Cards (Matching Reference Horizontal Design) */}
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 sm:gap-3.5">
      {/* 1. All Orders */}
      <div
        onClick={() => { setActiveTab('orders'); setFilterStatus('All'); }}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 sm:gap-3.5 shadow-xs hover:border-slate-300 hover:shadow-sm group ${activeTab === 'orders' && filterStatus === 'All'
            ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20'
            : 'bg-white border-slate-200/80 hover:bg-slate-50'
          }`}
        title="Filter All orders"
      >
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <ShoppingBag className="w-5 h-5 text-slate-700" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
            {stats.total}
          </div>
          <div className="text-xs sm:text-[13px] text-slate-500 font-medium truncate">
            All Orders
          </div>
        </div>
      </div>

      {/* 2. Needs Review */}
      <div
        onClick={() => { setActiveTab('orders'); setFilterStatus('Needs Review'); }}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 sm:gap-3.5 shadow-xs hover:border-slate-300 hover:shadow-sm group ${activeTab === 'orders' && filterStatus === 'Needs Review'
            ? 'bg-amber-50/70 border-amber-500 ring-1 ring-amber-500/20'
            : stats.needsReview > 0
              ? 'bg-amber-50/40 border-amber-300/80 hover:bg-amber-50'
              : 'bg-white border-slate-200/80 hover:bg-slate-50'
          }`}
        title="Filter Orders flagged for manual review"
      >
        <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${stats.needsReview > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'
          }`}>
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className={`text-xl sm:text-2xl font-bold tracking-tight leading-none mb-1 ${stats.needsReview > 0 ? 'text-amber-600' : 'text-blue-600'
            }`}>
            {stats.needsReview}
          </div>
          <div className="text-xs sm:text-[13px] text-slate-500 font-medium truncate">
            Needs Review
          </div>
        </div>
      </div>

      {/* 3. Pending */}
      <div
        onClick={() => { setActiveTab('orders'); setFilterStatus('Pending'); }}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 sm:gap-3.5 shadow-xs hover:border-slate-300 hover:shadow-sm group ${activeTab === 'orders' && filterStatus === 'Pending'
            ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20'
            : 'bg-white border-slate-200/80 hover:bg-slate-50'
          }`}
        title="Filter Pending orders"
      >
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <Clock className="w-5 h-5 text-amber-500" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
            {stats.pending}
          </div>
          <div className="text-xs sm:text-[13px] text-slate-500 font-medium truncate">
            Pending
          </div>
        </div>
      </div>

      {/* 3. Confirmed */}
      <div
        onClick={() => { setActiveTab('orders'); setFilterStatus('Confirmed'); }}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 sm:gap-3.5 shadow-xs hover:border-slate-300 hover:shadow-sm group ${activeTab === 'orders' && filterStatus === 'Confirmed'
            ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20'
            : 'bg-white border-slate-200/80 hover:bg-slate-50'
          }`}
        title="Filter Confirmed orders"
      >
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <CheckCircle2 className="w-5 h-5 text-blue-600" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
            {stats.confirmed}
          </div>
          <div className="text-xs sm:text-[13px] text-slate-500 font-medium truncate">
            Confirmed
          </div>
        </div>
      </div>

      {/* 4. In Transit */}
      <div
        onClick={() => { setActiveTab('orders'); setFilterStatus('Shipped'); }}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 sm:gap-3.5 shadow-xs hover:border-slate-300 hover:shadow-sm group ${activeTab === 'orders' && filterStatus === 'Shipped'
            ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20'
            : 'bg-white border-slate-200/80 hover:bg-slate-50'
          }`}
        title="Filter In Transit / Shipped orders"
      >
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <Truck className="w-5 h-5 text-purple-600" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
            {stats.shipped}
          </div>
          <div className="text-xs sm:text-[13px] text-slate-500 font-medium truncate">
            In Transit
          </div>
        </div>
      </div>

      {/* 5. Delivered */}
      <div
        onClick={() => { setActiveTab('orders'); setFilterStatus('Delivered'); }}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 sm:gap-3.5 shadow-xs hover:border-slate-300 hover:shadow-sm group ${activeTab === 'orders' && filterStatus === 'Delivered'
            ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20'
            : 'bg-white border-slate-200/80 hover:bg-slate-50'
          }`}
        title="Filter Delivered orders"
      >
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <Check className="w-5 h-5 text-emerald-600 stroke-[2.5]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
            {stats.delivered}
          </div>
          <div className="text-xs sm:text-[13px] text-slate-500 font-medium truncate">
            Delivered
          </div>
        </div>
      </div>

      {/* 6. Cancelled/Ret */}
      <div
        onClick={() => { setActiveTab('orders'); setFilterStatus('Cancelled'); }}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 sm:gap-3.5 shadow-xs hover:border-slate-300 hover:shadow-sm group ${activeTab === 'orders' && filterStatus === 'Cancelled'
            ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20'
            : 'bg-white border-slate-200/80 hover:bg-slate-50'
          }`}
        title="Filter Cancelled / Returned orders"
      >
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <XCircle className="w-5 h-5 text-rose-500" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl sm:text-2xl font-bold text-blue-600 tracking-tight leading-none mb-1">
            {stats.cancelled}
          </div>
          <div className="text-xs sm:text-[13px] text-slate-500 font-medium truncate">
            Cancelled/Ret
          </div>
        </div>
      </div>
    </div>

    {/* TAB 1: ALL ORDERS */}
    {activeTab === 'orders' && (
      <div className="space-y-4">
        {/* Filter Bar */}
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3">
            {/* Search Bar */}
            <div className="relative flex-1 min-w-0">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, order no, or CN ID..."
                className="w-full h-[38px] bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-9 pr-3.5 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Action Filters Group */}
            <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
              {/* Status Filter */}
              <div className="relative min-w-0 sm:w-auto">
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="w-full sm:w-auto h-[38px] appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3 pr-7 sm:pr-8 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all truncate"
                >
                  <option value="All">All Statuses</option>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Date Filter */}
              <div className="relative min-w-0 sm:w-auto">
                <select
                  value={filterDateRange}
                  onChange={(e) => setFilterDateRange(e.target.value)}
                  className="w-full sm:w-auto h-[38px] appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3 pr-7 sm:pr-8 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all truncate"
                >
                  <option value="All">All Time</option>
                  <option value="Today">Today</option>
                  <option value="Yesterday">Yesterday</option>
                  <option value="7days">Last 7 Days</option>
                  <option value="thisMonth">This Month</option>
                  <option value="custom">Custom Date</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* District Filter */}
              <div className="relative min-w-0 sm:w-auto">
                <select
                  value={filterDistrict}
                  onChange={(e) => setFilterDistrict(e.target.value)}
                  className="w-full sm:w-auto h-[38px] appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3 pr-7 sm:pr-8 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all truncate"
                >
                  <option value="All">All Districts</option>
                  {CANONICAL_BD_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Delivery Risk Check Button */}
              <button
                type="button"
                onClick={() => {
                  setCourierRatioTargetPhone('');
                  setIsCourierRatioModalOpen(true);
                }}
                className="group w-full sm:w-auto h-[38px] inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-[15px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 hover:text-emerald-900 border border-emerald-200 hover:border-emerald-300 rounded-xl text-[11.5px] sm:text-sm font-semibold transition-all cursor-pointer sm:shrink-0 active:scale-[0.98] whitespace-nowrap min-w-0"
                title="Delivery Risk Check"
              >
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 transition-transform duration-150 group-hover:scale-110 shrink-0" />
                <span className="truncate">Delivery Risk Check</span>
              </button>
            </div>
          </div>

          {/* Custom Date Range Picker */}
          {filterDateRange === 'custom' && (
            <div className="flex items-center gap-3 pt-2 border-t border-slate-100 text-xs">
              <span className="font-bold text-slate-500">From:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
              <span className="font-bold text-slate-500">To:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
            </div>
          )}
        </div>

        {/* Bulk Action Bar (Visible when orders selected) */}
        {selectedOrderIds.length > 0 && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-blue-900 px-2.5 py-1 bg-white rounded-lg border border-blue-200">
                {selectedOrderIds.length} orders selected
              </span>
              <button
                onClick={() => setSelectedOrderIds([])}
                className="text-blue-700 hover:text-blue-900 font-semibold underline cursor-pointer"
              >
                Deselect all
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Bulk Status Dropdown (RBAC guarded: orders:edit) */}
              {canEditOrders && (
                <select
                  disabled={isBulkUpdating}
                  onChange={(e) => {
                    if (e.target.value) {
                      handleBulkStatusChange(e.target.value as OrderStatus);
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-bold text-blue-900 cursor-pointer disabled:opacity-50"
                >
                  <option value="" disabled>{isBulkUpdating ? 'Updating...' : 'Change Status...'}</option>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>Mark as {st}</option>
                  ))}
                </select>
              )}

              {/* Bulk Live Courier Dispatch Dropdown (RBAC gated: courier:create) */}
              {canBookCourier && (
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleBulkCourierAssign(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-bold text-blue-900 cursor-pointer"
                >
                  <option value="" disabled>Bulk Ship via Courier...</option>
                  {COURIER_PARTNERS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={handleBulkPrintInvoices}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-blue-600" />
                <span>Print Invoices</span>
              </button>

              <button
                type="button"
                onClick={handleBulkPrintLabels}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5 text-blue-600" />
                <span>Print Labels</span>
              </button>

              {canExportOrders && (
                <button
                  type="button"
                  onClick={() => {
                    const targets = orders.filter((o) => selectedOrderIds.includes(o.id));
                    handleExportCSV(targets);
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                  <span>Export Selected</span>
                </button>
              )}

              {canDeleteOrders && (
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  disabled={isBulkDeleting}
                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-xl border border-rose-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="Delete Selected Orders"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>{isBulkDeleting ? 'Deleting...' : 'Delete Selected'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Orders Table Container */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
            <table className="w-full min-w-[1180px] text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase z-10 shadow-2xs text-[12px] tracking-wider">
                <tr>
                  <th className="py-3 px-3.5 sm:px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        filteredOrders.length > 0 &&
                        filteredOrders.every((o) => selectedOrderIds.includes(o.id))
                      }
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">Order ID</th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">Date</th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">Customer Info</th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">Items</th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">Amount</th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">PAYMENT</th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">Order Status</th>
                  <th className="py-3 px-3.5 sm:px-4 whitespace-nowrap">Courier</th>
                  <th className="py-3 px-3.5 sm:px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 px-4 text-center text-slate-400">
                      <div className="max-w-xs mx-auto space-y-2">
                        <Package className="w-10 h-10 mx-auto text-slate-300" />
                        <p className="font-bold text-slate-700 text-sm">No orders found</p>
                        <p className="text-xs text-slate-400">Try adjusting your filters or search keywords.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order) => {
                    const cleanPhone = (order.customerPhone || '').replace(/\D/g, '');
                    const waPhone = formatOrderWhatsAppPhone(order.customerPhone);
                    const risk = phoneRiskMap.get(cleanPhone);
                    const isSelected = selectedOrderIds.includes(order.id);
                    const consignment = consignmentMap.get(order.id);
                    const resolvedCourierName =
                      order.courier?.courierName ||
                      (order as any).courierName ||
                      consignment?.courierName;
                    const rawCourierId =
                      order.courier?.consignmentId ||
                      consignment?.consignmentId ||
                      order.courier?.trackingCode ||
                      consignment?.trackingCode;
                    const autoCourierId = rawCourierId || null;

                    return (
                      <tr
                        key={order.id}
                        className={`hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-blue-50/40' : ''
                          }`}
                      >
                        <td className="py-3.5 px-3.5 sm:px-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectOrder(order.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>

                        {/* Order ID */}
                        <td className="py-3.5 px-3.5 sm:px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenOrderDetail(order)}
                            className="font-semibold text-blue-600 hover:text-blue-800 text-sm block text-left cursor-pointer transition-colors"
                            title="View Order Details"
                          >
                            {order.id}
                          </button>
                        </td>

                        {/* Date */}
                        <td className="py-3.5 px-3.5 sm:px-4 whitespace-nowrap">
                          <div className="text-[14px] font-semibold text-slate-800">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </div>
                          <div className="text-[12px] text-slate-400 mt-0.5">
                            {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </td>

                        {/* Customer Info & Fraud Badges */}
                        <td className="py-3.5 px-3.5 sm:px-4 max-w-[220px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-900 text-[14px]">{order.customerName}</span>
                            {risk?.isBlocked && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300 px-1 rounded uppercase">
                                🚨 Blocked
                              </span>
                            )}
                            {risk && risk.returnCount >= 2 && !risk.isBlocked && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold bg-orange-100 text-orange-900 border border-orange-300 px-1 rounded">
                                ⚠️ High Returns
                              </span>
                            )}
                            {risk && risk.deliveredCount >= 5 && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300 px-1 rounded">
                                🌟 VIP
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-[12px] text-slate-600 mt-1">
                            <span>{order.customerPhone}</span>
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`Hello ${order.customerName || 'Customer'}, regarding your UniqDrop Order ${order.id}`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-600 hover:text-emerald-700 p-0.5 inline-flex items-center"
                                title="Chat on WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setCourierRatioTargetPhone(cleanPhone);
                                setIsCourierRatioModalOpen(true);
                              }}
                              className="text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 p-1 rounded-md inline-flex items-center cursor-pointer transition-colors"
                              title="Delivery Risk Check"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Customer Past History Count (Fake Order Guard) */}
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {risk && risk.returnCount > 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200/90" title={`${risk.returnCount} past cancelled/returned orders`}>
                                ⚠️ {risk.returnCount} Past Return{risk.returnCount > 1 ? 's' : ''}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">
                                0 Past Returns
                              </span>
                            )}
                            {risk && risk.deliveredCount > 0 ? (
                              <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200/90 px-1.5 py-0.5 rounded">
                                ✓ {risk.deliveredCount} Delivered
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-500 font-medium bg-slate-100 px-1.5 py-0.5 rounded">
                                New Customer
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Items Preview */}
                        <td className="py-3.5 px-3.5 sm:px-4">
                          <div className="flex items-center gap-1.5 flex-wrap max-w-[200px]">
                            {(order.items || []).slice(0, 3).map((it, idx) => (
                              <div key={idx} className="relative group" title={`${it.productName} (x${it.quantity})`}>
                                {it.image ? (
                                  <img
                                    src={it.image}
                                    alt=""
                                    className="w-8 h-8 rounded-lg object-cover border border-slate-200 bg-white"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-[10px]">
                                    📦
                                  </div>
                                )}
                                <span className="absolute -top-1 -right-1 bg-slate-900 text-white text-[9px] font-extrabold px-1 rounded-full">
                                  {it.quantity}
                                </span>
                              </div>
                            ))}
                            {(order.items || []).length > 3 && (
                              <span className="text-[10px] font-bold text-slate-400">
                                +{(order.items.length - 3)} more
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-3.5 sm:px-4 whitespace-nowrap">
                          <span className="font-bold text-blue-600 text-sm">
                            ৳{order.totalAmount.toLocaleString()}
                          </span>
                        </td>

                        {/* COD & Payment Method */}
                        <td className="py-3.5 px-3.5 sm:px-4 whitespace-nowrap">
                          {(() => {
                            const currentStatus =
                              statusOverrides[order.id] ||
                              (order.id ? statusOverrides[order.id.toLowerCase()] : undefined) ||
                              order.orderStatus;
                            const currentPaymentStatus =
                              paymentStatusOverrides[order.id] ||
                              (order.id ? paymentStatusOverrides[order.id.toLowerCase()] : undefined) ||
                              order.paymentStatus;
                            const effectiveStatus = getEffectivePaymentStatus({
                              ...order,
                              orderStatus: currentStatus,
                              paymentStatus: currentPaymentStatus,
                            });
                            const rawMethod = order.paymentMethod || 'COD';
                            const displayMethod =
                              rawMethod.toLowerCase() === 'cash on delivery' || rawMethod.toLowerCase() === 'cod'
                                ? 'COD'
                                : rawMethod;
                            return (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[12px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                    {displayMethod}
                                  </span>
                                  {canEditPayments ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleQuickPaymentToggle(order);
                                      }}
                                      title={`Click to mark as ${effectiveStatus === 'Paid' ? 'Pending' : 'Paid'}`}
                                      className={`text-[11px] font-semibold px-1.5 py-0.5 rounded cursor-pointer transition-all hover:opacity-85 ${effectiveStatus === 'Paid'
                                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                          : effectiveStatus === 'Failed'
                                            ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                                            : effectiveStatus === 'Refunded'
                                              ? 'bg-purple-100 text-purple-800 hover:bg-purple-200'
                                              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                        }`}
                                    >
                                      {effectiveStatus}
                                    </button>
                                  ) : (
                                    <span
                                      className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${effectiveStatus === 'Paid'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : effectiveStatus === 'Failed'
                                            ? 'bg-rose-100 text-rose-800'
                                            : effectiveStatus === 'Refunded'
                                              ? 'bg-purple-100 text-purple-800'
                                              : 'bg-amber-100 text-amber-800'
                                        }`}
                                    >
                                      {effectiveStatus}
                                    </span>
                                  )}
                                </div>
                                {order.advancePayment?.required && (
                                  <div
                                    className={`text-[11px] font-bold mt-1 flex items-center gap-1 ${order.advancePayment.verified === true
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                      }`}
                                  >
                                    <span>
                                      {order.advancePayment.verified === true
                                        ? `✓ Adv ৳${order.advancePayment.amount} Verified`
                                        : `⏳ Adv ৳${order.advancePayment.amount} Pending`}
                                    </span>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </td>

                        {/* Order Status Select & Quick 1-Click Actions (RBAC guarded) */}
                        <td className="py-3.5 px-3.5 sm:px-4 whitespace-nowrap">
                          {(() => {
                            const currentStatus =
                              statusOverrides[order.id] ||
                              (order.id ? statusOverrides[order.id.toLowerCase()] : undefined) ||
                              order.orderStatus;
                            return (
                              <div className="space-y-1">
                                <select
                                  value={currentStatus}
                                  disabled={!canEditOrders}
                                  onChange={(e) => handleStatusChange(order.id, e.target.value as OrderStatus)}
                                  className={`text-xs font-bold rounded-lg px-2.5 py-1 border focus:outline-none transition-colors ${canEditOrders ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'} ${currentStatus === 'Needs Review'
                                      ? 'bg-amber-100 text-amber-900 border-amber-300 ring-1 ring-amber-400/30'
                                      : currentStatus === 'Delivered'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : currentStatus === 'Shipped' || currentStatus === 'Out for Delivery'
                                          ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                                          : currentStatus === 'Confirmed'
                                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                                            : currentStatus === 'Cancelled' || currentStatus === 'Returned'
                                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                                              : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                >
                                  {STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>

                                {/* Quick 1-Click Approve/Cancel for Needs Review orders */}
                                {currentStatus === 'Needs Review' && canEditOrders && (
                                  <div className="flex items-center gap-1.5 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleStatusChange(order.id, 'Confirmed');
                                      }}
                                      className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold rounded-md flex items-center gap-1 active:scale-95 cursor-pointer transition-all"
                                      title="1-Click Approve Order"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Approve</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleStatusChange(order.id, 'Cancelled');
                                      }}
                                      className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold rounded-md flex items-center gap-1 active:scale-95 cursor-pointer transition-all"
                                      title="1-Click Cancel Order"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Cancel</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* Courier */}
                        <td className="py-3.5 px-3.5 sm:px-4 whitespace-nowrap">
                          {resolvedCourierName ? (
                            <div className="flex flex-col gap-0.5">
                              <div className="inline-flex items-center gap-1.5 font-bold text-xs text-slate-800">
                                {getCourierLogo(resolvedCourierName) ? (
                                  <img
                                    src={getCourierLogo(resolvedCourierName)!}
                                    alt={resolvedCourierName}
                                    className="w-4 h-4 object-contain shrink-0"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                )}
                                <span>{resolvedCourierName}</span>
                              </div>
                              {autoCourierId ? (
                                <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                                  <span>{autoCourierId}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard
                                        .writeText(autoCourierId)
                                        .then(() => showToast('Courier ID Copied!', 'success'))
                                        .catch(() => showToast('Could not copy to clipboard', 'error'));
                                    }}
                                    className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer transition-colors"
                                    title="Copy Courier ID"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[10px] text-amber-600 font-medium">Pending Booking</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Unassigned</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-3.5 sm:px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenOrderDetail(order)}
                              className="group px-3 py-1.5 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white font-semibold text-xs rounded-xl border border-blue-200/80 hover:border-blue-600 active:scale-95 flex items-center gap-1.5 cursor-pointer transition-all"
                              title="View & Edit Details"
                            >
                              <Eye className="w-3.5 h-3.5 text-blue-600 group-hover:text-white transition-colors duration-150 group-hover:scale-105" />
                              <span>View</span>
                            </button>
                            {canShipOrder && (
                              <button
                                type="button"
                                onClick={() => handleOpenShipModal(order)}
                                className="group px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold text-xs rounded-xl active:scale-95 flex items-center gap-1.5 cursor-pointer transition-all border border-indigo-600"
                                title="Ship via Courier"
                              >
                                <Truck className="w-3.5 h-3.5 text-indigo-100 transition-transform duration-150 group-hover:scale-110" />
                                <span>Ship</span>
                              </button>
                            )}
                            {canDeleteOrders && (
                              <button
                                type="button"
                                onClick={() => handleDeleteOrder(order.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer border border-transparent hover:border-rose-200 active:scale-95"
                                title="Delete Order"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer (ORD-22) */}
          {filteredOrders.length > ORDERS_PER_PAGE && (
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Showing{' '}
                <strong className="text-slate-900">
                  {(safeCurrentPage - 1) * ORDERS_PER_PAGE + 1}–
                  {Math.min(safeCurrentPage * ORDERS_PER_PAGE, filteredOrders.length)}
                </strong>{' '}
                of <strong className="text-slate-900">{filteredOrders.length}</strong> orders
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-2.5 py-1 font-bold text-slate-800">
                  Page {safeCurrentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    )}

    {/* TAB 2: FRAUD RADAR & BLACKLIST */}
    {activeTab === 'fraud' && (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" /> Customer Blacklist & Fraud Protection
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Prevent fake orders by blacklisting abusive phone numbers. Orders placed with these numbers are highlighted instantly.
            </p>
          </div>

          {canEditCustomers && (
            <button
              type="button"
              onClick={() => {
                setBlockTargetPhone('');
                setBlockTargetName('');
                setBlockReason('Fraudulent / rejected parcel history');
                setIsBlockModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer shrink-0"
            >
              <UserX className="w-4 h-4" />
              <span>Blacklist Phone Number</span>
            </button>
          )}
        </div>

        {/* Blacklisted Numbers Table */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
              Blacklisted Phone Numbers ({(blockedCustomers || []).length})
            </h4>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[12px] tracking-wider">
                <tr>
                  <th className="py-3 px-3.5 sm:px-4">Phone Number</th>
                  <th className="py-3 px-3.5 sm:px-4">Customer Name</th>
                  <th className="py-3 px-3.5 sm:px-4">Blacklist Reason</th>
                  <th className="py-3 px-3.5 sm:px-4">Blocked Date</th>
                  <th className="py-3 px-3.5 sm:px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {(blockedCustomers || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 px-4 text-center text-slate-400">
                      No phone numbers currently blacklisted.
                    </td>
                  </tr>
                ) : (
                  blockedCustomers.map((bc) => (
                    <tr key={bc.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-3.5 sm:px-4 font-bold text-rose-600 text-xs">
                        {bc.phone}
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4 font-bold text-slate-900">
                        {bc.name || 'Unknown'}
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4 text-slate-600">
                        {bc.reason}
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4 text-slate-400">
                        {new Date(bc.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-3.5 sm:px-4 text-right">
                        {canEditCustomers && (
                          <button
                            type="button"
                            onClick={() => unblockCustomerPhone(bc.phone)}
                            className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
                          >
                            Unblock
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )}

    {/* MODAL: CREATE MANUAL ORDER (FACEBOOK, WHATSAPP, PHONE) */}
    <CreateManualOrderModal
      isOpen={isManualOrderModalOpen}
      onClose={() => setIsManualOrderModalOpen(false)}
      initialData={manualForm}
      onOrderCreated={(createdOrder) => {
        handleOpenOrderDetail(createdOrder);
      }}
      onOpenCheckRatio={(phone) => {
        setCourierRatioTargetPhone(phone);
        setIsCourierRatioModalOpen(true);
      }}
    />

    {/* MODAL: BLACKLIST PHONE NUMBER */}
    {isBlockModalOpen && (
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !isBlockingPhone) setIsBlockModalOpen(false);
        }}
        className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-backdrop-in"
      >
        <div className="bg-white rounded-2xl p-4 sm:p-6 max-w-md w-full space-y-4 border border-slate-200/80 shadow-2xl shadow-slate-900/20 animate-modal-in">
          <h4 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <UserX className="w-4 h-4 text-rose-600" /> Blacklist Phone Number
          </h4>
          <p className="text-xs text-slate-500">
            Future orders from this phone number will be flagged with a high-priority fraud alert.
          </p>

          <form onSubmit={handleBlockPhoneSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Phone Number (11 digits):</label>
              <input
                type="text"
                required
                value={blockTargetPhone}
                onChange={(e) => setBlockTargetPhone(e.target.value)}
                placeholder="017xxxxxxxx"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
            </div>

            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Customer Name (optional):</label>
              <input
                type="text"
                value={blockTargetName}
                onChange={(e) => setBlockTargetName(e.target.value)}
                placeholder="e.g. Fake Order Customer"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl px-3.5 py-2 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
            </div>

            <div>
              <label className="block text-sm text-[14px] font-medium text-slate-700 mb-1.5">Reason for Blacklisting:</label>
              <textarea
                required
                rows={2}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Refused delivery twice, fake TrxID..."
                className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl p-3 text-sm text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all resize-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isBlockingPhone}
                onClick={() => setIsBlockModalOpen(false)}
                className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBlockingPhone}
                className="inline-flex items-center justify-center min-w-[136px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {isBlockingPhone ? 'Blacklisting...' : 'Confirm Blacklist'}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

    {/* SHIP VIA COURIER MODAL */}
    <ShipOrderModal
      isOpen={isShipModalOpen}
      onClose={() => {
        setIsShipModalOpen(false);
        setShipTargetOrder(null);
      }}
      order={shipTargetOrder}
      onSuccess={() => {
        refreshData();
      }}
    />

    {/* CHECK COURIER RATIO MODAL */}
    <CheckCourierRatioModal
      isOpen={isCourierRatioModalOpen}
      onClose={() => {
        setIsCourierRatioModalOpen(false);
        setCourierRatioTargetPhone('');
      }}
      initialPhone={courierRatioTargetPhone}
    />

    {/* CONFIRMATION DIALOG (replaces native window.confirm) (ORD-22) */}
    <AdminConfirmDialog
      isOpen={confirmDialog.isOpen}
      onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      onConfirm={confirmDialog.onConfirm}
      title={confirmDialog.title}
      message={confirmDialog.message}
      confirmText={confirmDialog.confirmText}
      variant={confirmDialog.variant}
      isLoading={isBulkDeleting || isBulkUpdating}
    />
  </div>
);
};
