import { Order, PaymentStatus } from '../types';

export interface OrderPaymentInfo {
  paymentMethod?: string;
  paymentStatus?: string;
  orderStatus?: string;
}

/**
 * Resolves the effective payment status for an order based on explicit payment records
 * and courier/delivery lifecycle rules.
 *
 * Rules:
 * 1. If paymentStatus is explicitly recorded as 'Paid', 'Refunded', or 'Failed', always honor it!
 * 2. For Cash on Delivery (COD):
 *    - If orderStatus is 'Delivered', it is 'Paid' (collected by courier).
 *    - If orderStatus is 'Cancelled' or 'Returned', it is 'Failed'.
 *    - Otherwise it is 'Pending'.
 * 3. For non-COD orders:
 *    - Defaults to order.paymentStatus || 'Pending'.
 */
export const isCodPaymentMethod = (paymentMethod?: string): boolean => {
  const method = (paymentMethod || '').trim().toLowerCase();
  return !method || method.includes('cash') || method === 'cod';
};

/**
 * Resolves the updated paymentStatus when an order's orderStatus transitions.
 * Ensures COD (and cancelled/returned) orders automatically reset 'Failed' -> 'Pending'
 * when moved back to active statuses (Pending, Confirmed, Processing, Shipped, etc.).
 */
export const resolvePaymentStatusOnOrderStatusChange = (params: {
  paymentMethod?: string;
  currentPaymentStatus?: string;
  previousOrderStatus?: string;
  nextOrderStatus: string;
}): PaymentStatus => {
  const { paymentMethod, currentPaymentStatus, previousOrderStatus, nextOrderStatus } = params;
  const current = ((currentPaymentStatus as PaymentStatus) || 'Pending');
  const isCod = isCodPaymentMethod(paymentMethod);
  const nextLower = (nextOrderStatus || '').trim().toLowerCase();
  const prevLower = (previousOrderStatus || '').trim().toLowerCase();
  const curPayLower = (currentPaymentStatus || '').trim().toLowerCase();

  if (nextLower === 'delivered') {
    if (isCod || !curPayLower || curPayLower === 'pending' || curPayLower === 'failed') {
      return 'Paid';
    }
    return current;
  }

  if (nextLower === 'cancelled' || nextLower === 'returned') {
    if (curPayLower === 'paid') return 'Refunded';
    if (isCod || !curPayLower || curPayLower === 'failed') return 'Failed';
    return current;
  }

  // Active progression status (Pending, Needs Review, Confirmed, Processing, Shipped, Out for Delivery)
  if (isCod) {
    if (
      !curPayLower ||
      curPayLower === 'failed' ||
      curPayLower === 'refunded' ||
      (prevLower === 'delivered' && curPayLower === 'paid')
    ) {
      return 'Pending';
    }
  } else if (
    curPayLower === 'failed' &&
    (prevLower === 'cancelled' || prevLower === 'returned')
  ) {
    return 'Pending';
  }

  return current;
};

export const getEffectivePaymentStatus = (
  order?: OrderPaymentInfo | Order | null
): PaymentStatus => {
  if (!order) return 'Pending';

  const rawPaymentStatus = (order.paymentStatus || '').trim().toLowerCase();

  // 1. Explicitly marked as Paid or Refunded or Failed -> ALWAYS honor it!
  if (rawPaymentStatus === 'paid') return 'Paid';
  if (rawPaymentStatus === 'refunded') return 'Refunded';
  if (rawPaymentStatus === 'failed') return 'Failed';

  const method = (order.paymentMethod || '').trim().toLowerCase();
  const isCod = !method || method.includes('cash') || method === 'cod';

  if (isCod) {
    const rawOrderStatus = (order.orderStatus || '').trim().toLowerCase();
    if (rawOrderStatus === 'delivered') {
      return 'Paid';
    }
    if (rawOrderStatus === 'cancelled' || rawOrderStatus === 'returned') {
      return 'Failed';
    }
    return 'Pending';
  }

  return (order.paymentStatus as PaymentStatus) || 'Pending';
};
