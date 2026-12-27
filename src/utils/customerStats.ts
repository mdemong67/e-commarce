import { Order } from '../types';

export interface CustomerOrderMatcher {
  id?: string;
  email?: string;
  phone?: string;
  addresses?: Array<{ phone?: string }>;
}

/**
 * Matches all non-deleted orders belonging to a customer account by customer ID,
 * normalized email, primary phone, or any saved shipping address phone (last 10 digits).
 */
export function getCustomerOrders(
  customer: CustomerOrderMatcher | null | undefined,
  orders: Order[] | null | undefined
): Order[] {
  if (!customer || !Array.isArray(orders)) return [];

  const custEmail = (customer.email || '').trim().toLowerCase();
  const phoneDigitsSet = new Set<string>();

  const primaryPhone = (customer.phone || '').replace(/\D/g, '');
  if (primaryPhone.length >= 10) {
    phoneDigitsSet.add(primaryPhone.slice(-10));
  }

  if (Array.isArray(customer.addresses)) {
    customer.addresses.forEach((addr) => {
      const addrPhone = (addr?.phone || '').replace(/\D/g, '');
      if (addrPhone.length >= 10) {
        phoneDigitsSet.add(addrPhone.slice(-10));
      }
    });
  }

  return orders.filter((o) => {
    if (!o || o.isDeleted) return false;
    if (o.customerId && customer.id && o.customerId === customer.id) return true;
    if (custEmail.length > 0 && o.customerEmail && o.customerEmail.trim().toLowerCase() === custEmail) {
      return true;
    }
    const orderPhone = (o.customerPhone || o.shippingAddress?.phone || '').replace(/\D/g, '');
    if (orderPhone.length >= 10 && phoneDigitsSet.has(orderPhone.slice(-10))) {
      return true;
    }
    return false;
  });
}

/**
 * Counts valid (non-cancelled, non-returned, non-deleted) orders for customer rank calculation.
 */
export function getCustomerValidOrderCount(customerOrders: Order[] | null | undefined): number {
  if (!Array.isArray(customerOrders)) return 0;
  return customerOrders.filter(
    (o) => o && !o.isDeleted && o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned'
  ).length;
}

/**
 * Computes total spent amount matching the storefront customer account formula:
 * sums `totalAmount` across matched orders excluding Cancelled and Returned.
 */
export function getCustomerTotalSpent(customerOrders: Order[] | null | undefined): number {
  if (!Array.isArray(customerOrders)) return 0;
  return customerOrders
    .filter((o) => o && !o.isDeleted && o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
}
