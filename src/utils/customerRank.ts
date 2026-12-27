export type CustomerRankTier = 'Bronze' | 'Silver' | 'Gold';

export interface CustomerRankInfo {
  tier: CustomerRankTier;
  name: string;
  minOrders: number;
  maxOrders?: number;
  description: string;
  badgeBg: string;
  border: string;
  color: string;
  iconBg: string;
  iconBorder: string;
  iconText: string;
}

/**
 * Returns customer rank tier and visual styling based on completed order count.
 * - 0 - 9 orders: Bronze
 * - 10 - 49 orders: Silver
 * - 50+ orders: Gold
 */
export const getCustomerRank = (orderCount: number): CustomerRankInfo => {
  const count = Math.max(0, Number(orderCount) || 0);

  if (count >= 50) {
    return {
      tier: 'Gold',
      name: 'Gold',
      minOrders: 50,
      description: '50+ Orders',
      badgeBg: 'bg-yellow-100 text-yellow-900 border-yellow-300 shadow-2xs',
      border: 'border-yellow-300/80',
      color: 'text-yellow-600',
      iconBg: 'bg-yellow-50',
      iconBorder: 'border-yellow-200/80',
      iconText: 'text-yellow-600',
    };
  }

  if (count >= 10) {
    return {
      tier: 'Silver',
      name: 'Silver',
      minOrders: 10,
      maxOrders: 49,
      description: '10–49 Orders',
      badgeBg: 'bg-slate-100 text-slate-800 border-slate-300 shadow-2xs',
      border: 'border-slate-200/80',
      color: 'text-slate-600',
      iconBg: 'bg-slate-50',
      iconBorder: 'border-slate-200/80',
      iconText: 'text-slate-600',
    };
  }

  return {
    tier: 'Bronze',
    name: 'Bronze',
    minOrders: 0,
    maxOrders: 9,
    description: '0–9 Orders',
    badgeBg: 'bg-amber-100 text-amber-900 border-amber-200/80 shadow-2xs',
    border: 'border-amber-200/80',
    color: 'text-amber-700',
    iconBg: 'bg-amber-50',
    iconBorder: 'border-amber-200/80',
    iconText: 'text-amber-700',
  };
};

