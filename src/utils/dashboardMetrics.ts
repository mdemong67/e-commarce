import type { Expense, Order, Product, Review } from '../types';
import { getProductVariants, hasVariantLevelStock, isProductOutOfStock } from './productStock';

export type DashboardDatePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'all'
  | 'custom';

export interface DashboardFilterInput {
  preset?: DashboardDatePreset;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  /** Browser Date.prototype.getTimezoneOffset() in minutes (e.g. -360 for Asia/Dhaka UTC+6) */
  tzOffsetMinutes?: number;
  now?: Date;
}

export interface ResolvedDateRange {
  preset: DashboardDatePreset;
  startDate: string; // YYYY-MM-DD or '' for unbounded
  endDate: string;   // YYYY-MM-DD or '' for unbounded
  startMs: number | null;
  endMs: number | null;
  tzOffsetMinutes: number;
  label: string;
}

export interface DashboardCapabilities {
  canViewFinancials: boolean;
  canViewOrders: boolean;
  canEditOrders: boolean;
  canCreateExpenses: boolean;
  canViewExpenses: boolean;
  canCreateProducts: boolean;
  canViewInventory: boolean;
  canViewReviews: boolean;
}

export interface DashboardTrendPoint {
  key: string;
  day: string;
  revenue: number;
  orders: number;
  deliveredOrders: number;
}

export interface DashboardStatusSlice {
  name: string;
  value: number;
  color: string;
}

export interface DashboardTopProduct {
  productId: string;
  name: string;
  fullName: string;
  quantity: number;
  revenue: number;
}

export interface DashboardDistrictPoint {
  district: string;
  orders: number;
}

export interface DashboardLowStockItem {
  id: string;
  name: string;
  sku: string;
  stockQuantity: number;
  lowStockThreshold: number;
  isOutOfStock: boolean;
}

export interface DashboardPendingReviewItem {
  id: string;
  productId: string;
  userName: string;
  rating: number;
  comment: string;
  date: string;
}

export interface DashboardRecentOrderItem {
  id: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
}

export interface DashboardSummaryData {
  range: ResolvedDateRange;
  capabilities: DashboardCapabilities;
  metrics: {
    totalOrdersCount: number;
    totalRevenue: number | null;
    grossOrderVolume: number | null;
    deliveredCount: number;
    pendingCount: number;
    needsReviewCount: number;
    toShipTodayCount: number;
    cancelledCount: number;
    returnedCount: number;
    cancelledOrReturnedCount: number;
    cancellationRate: number;
    estimatedGrossProfit: number | null;
    grossMarginPct: number | null;
    usedEstimatedCostFallback: boolean;
    totalOperatingExpenses: number | null;
    netProfitAfterExpenses: number | null;
  };
  todayAndPending: {
    todayOrdersCount: number;
    todayDelivered: number;
    todayPending: number;
    todaySales: number | null;
    pendingOrdersCount: number;
    pendingAmount: number | null;
    avgOrderValue: number | null;
  };
  orderStatusBreakdown: {
    total: number;
    needsReviewCount: number;
    needsReviewPct: number;
    needsReviewWidth: number;
    pendingCount: number;
    pendingPct: number;
    pendingWidth: number;
    confirmedCount: number;
    confirmedPct: number;
    confirmedWidth: number;
    shippedCount: number;
    shippedPct: number;
    shippedWidth: number;
    deliveredCount: number;
    deliveredPct: number;
    deliveredWidth: number;
    cancelledCount: number;
    cancelledPct: number;
    cancelledWidth: number;
    returnedCount: number;
    returnedPct: number;
    returnedWidth: number;
    otherCount: number;
    otherPct: number;
    otherWidth: number;
  };
  trendGranularity: 'hourly' | 'daily' | 'weekly' | 'monthly';
  salesTrendData: DashboardTrendPoint[];
  statusPieData: DashboardStatusSlice[];
  topProductsData: DashboardTopProduct[];
  districtData: DashboardDistrictPoint[];
  lowStock: {
    totalCount: number;
    items: DashboardLowStockItem[];
  };
  pendingReviews: {
    totalCount: number;
    items: DashboardPendingReviewItem[];
  };
  recentOrders: DashboardRecentOrderItem[];
}

export const DASHBOARD_STATUS_COLORS: Record<string, string> = {
  'Needs Review': '#f97316',
  Pending: '#f59e0b',
  Confirmed: '#2563eb',
  Processing: '#0ea5e9',
  Shipped: '#8b5cf6',
  'Out for Delivery': '#7c3aed',
  Delivered: '#10b981',
  Cancelled: '#ef4444',
  Returned: '#d97706',
};

const DEFAULT_TZ_OFFSET_MINUTES = -360; // Asia/Dhaka (UTC+6)
const DAY_MS = 86_400_000;
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function roundMoney(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function normalizeTzOffset(tzOffsetMinutes?: number): number {
  if (typeof tzOffsetMinutes !== 'number' || !Number.isFinite(tzOffsetMinutes)) {
    return DEFAULT_TZ_OFFSET_MINUTES;
  }
  const rounded = Math.round(tzOffsetMinutes);
  if (rounded < -840 || rounded > 840) return DEFAULT_TZ_OFFSET_MINUTES;
  return rounded;
}

function getLocalParts(ms: number, tzOffsetMinutes: number): {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
  hour: number;  // 0-23
} {
  // Shifting UTC epoch by -tzOffsetMinutes maps local wall-clock time onto UTC getters
  const shifted = new Date(ms - tzOffsetMinutes * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
  };
}

export function formatYMD(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseYMD(raw?: string | null): { year: number; month: number; day: number } | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function localDayStartMs(year: number, month: number, day: number, tzOffsetMinutes: number): number {
  return Date.UTC(year, month - 1, day, 0, 0, 0, 0) + tzOffsetMinutes * 60_000;
}

function localDayEndMs(year: number, month: number, day: number, tzOffsetMinutes: number): number {
  return Date.UTC(year, month - 1, day, 23, 59, 59, 999) + tzOffsetMinutes * 60_000;
}

function addCalendarDays(
  parts: { year: number; month: number; day: number },
  deltaDays: number
): { year: number; month: number; day: number } {
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

export function formatShortHumanDate(ymd: string): string {
  const p = parseYMD(ymd);
  if (!p) return ymd;
  return `${p.day} ${MONTH_SHORT[p.month - 1]} ${p.year}`;
}

export function resolveDashboardDateRange(input: DashboardFilterInput = {}): ResolvedDateRange {
  const tzOffsetMinutes = normalizeTzOffset(input.tzOffsetMinutes);
  const nowMs = (input.now instanceof Date ? input.now : new Date()).getTime();
  const today = getLocalParts(nowMs, tzOffsetMinutes);
  const todayYmd = formatYMD(today.year, today.month, today.day);

  const validPresets: readonly DashboardDatePreset[] = [
    'today',
    'yesterday',
    '7d',
    '30d',
    'this_month',
    'last_month',
    'this_year',
    'all',
    'custom',
  ];
  const preset: DashboardDatePreset = validPresets.includes(input.preset as DashboardDatePreset)
    ? (input.preset as DashboardDatePreset)
    : '30d';

  switch (preset) {
    case 'today':
      return {
        preset,
        startDate: todayYmd,
        endDate: todayYmd,
        startMs: localDayStartMs(today.year, today.month, today.day, tzOffsetMinutes),
        endMs: localDayEndMs(today.year, today.month, today.day, tzOffsetMinutes),
        tzOffsetMinutes,
        label: 'Today',
      };
    case 'yesterday': {
      const y = addCalendarDays(today, -1);
      const yYmd = formatYMD(y.year, y.month, y.day);
      return {
        preset,
        startDate: yYmd,
        endDate: yYmd,
        startMs: localDayStartMs(y.year, y.month, y.day, tzOffsetMinutes),
        endMs: localDayEndMs(y.year, y.month, y.day, tzOffsetMinutes),
        tzOffsetMinutes,
        label: 'Yesterday',
      };
    }
    case '7d': {
      const s = addCalendarDays(today, -6);
      return {
        preset,
        startDate: formatYMD(s.year, s.month, s.day),
        endDate: todayYmd,
        startMs: localDayStartMs(s.year, s.month, s.day, tzOffsetMinutes),
        endMs: localDayEndMs(today.year, today.month, today.day, tzOffsetMinutes),
        tzOffsetMinutes,
        label: 'Last 7 Days',
      };
    }
    case '30d': {
      const s = addCalendarDays(today, -29);
      return {
        preset,
        startDate: formatYMD(s.year, s.month, s.day),
        endDate: todayYmd,
        startMs: localDayStartMs(s.year, s.month, s.day, tzOffsetMinutes),
        endMs: localDayEndMs(today.year, today.month, today.day, tzOffsetMinutes),
        tzOffsetMinutes,
        label: 'Last 30 Days',
      };
    }
    case 'this_month': {
      const s = { year: today.year, month: today.month, day: 1 };
      return {
        preset,
        startDate: formatYMD(s.year, s.month, s.day),
        endDate: todayYmd,
        startMs: localDayStartMs(s.year, s.month, s.day, tzOffsetMinutes),
        endMs: localDayEndMs(today.year, today.month, today.day, tzOffsetMinutes),
        tzOffsetMinutes,
        label: 'This Month',
      };
    }
    case 'last_month': {
      const firstOfThisMonth = new Date(Date.UTC(today.year, today.month - 1, 1));
      const lastDayPrev = new Date(firstOfThisMonth.getTime() - DAY_MS);
      const s = {
        year: lastDayPrev.getUTCFullYear(),
        month: lastDayPrev.getUTCMonth() + 1,
        day: 1,
      };
      const e = {
        year: lastDayPrev.getUTCFullYear(),
        month: lastDayPrev.getUTCMonth() + 1,
        day: lastDayPrev.getUTCDate(),
      };
      return {
        preset,
        startDate: formatYMD(s.year, s.month, s.day),
        endDate: formatYMD(e.year, e.month, e.day),
        startMs: localDayStartMs(s.year, s.month, s.day, tzOffsetMinutes),
        endMs: localDayEndMs(e.year, e.month, e.day, tzOffsetMinutes),
        tzOffsetMinutes,
        label: 'Last Month',
      };
    }
    case 'this_year': {
      const s = { year: today.year, month: 1, day: 1 };
      return {
        preset,
        startDate: formatYMD(s.year, s.month, s.day),
        endDate: todayYmd,
        startMs: localDayStartMs(s.year, s.month, s.day, tzOffsetMinutes),
        endMs: localDayEndMs(today.year, today.month, today.day, tzOffsetMinutes),
        tzOffsetMinutes,
        label: 'This Year',
      };
    }
    case 'all':
      return {
        preset,
        startDate: '',
        endDate: '',
        startMs: null,
        endMs: null,
        tzOffsetMinutes,
        label: 'All Time',
      };
    case 'custom': {
      let sParts = parseYMD(input.startDate);
      let eParts = parseYMD(input.endDate);
      let sYmd = sParts ? formatYMD(sParts.year, sParts.month, sParts.day) : '';
      let eYmd = eParts ? formatYMD(eParts.year, eParts.month, eParts.day) : '';

      if (sParts && eParts && sYmd > eYmd) {
        const tmpParts = sParts;
        sParts = eParts;
        eParts = tmpParts;
        const tmpYmd = sYmd;
        sYmd = eYmd;
        eYmd = tmpYmd;
      }

      const startMs = sParts ? localDayStartMs(sParts.year, sParts.month, sParts.day, tzOffsetMinutes) : null;
      const endMs = eParts ? localDayEndMs(eParts.year, eParts.month, eParts.day, tzOffsetMinutes) : null;

      let label = 'All Time';
      if (sYmd && eYmd) {
        label = sYmd === eYmd ? formatShortHumanDate(sYmd) : `${formatShortHumanDate(sYmd)} – ${formatShortHumanDate(eYmd)}`;
      } else if (sYmd) {
        label = `From ${formatShortHumanDate(sYmd)}`;
      } else if (eYmd) {
        label = `Up to ${formatShortHumanDate(eYmd)}`;
      }

      return {
        preset,
        startDate: sYmd,
        endDate: eYmd,
        startMs,
        endMs,
        tzOffsetMinutes,
        label,
      };
    }
  }
}

export function parseRecordTimestampMs(raw: string | undefined | null, tzOffsetMinutes: number): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const ymd = parseYMD(trimmed);
  if (ymd) {
    // Date-only values (e.g. expenses.date 'YYYY-MM-DD') are anchored at local noon so they unambiguously sit inside that local day
    return Date.UTC(ymd.year, ymd.month - 1, ymd.day, 12, 0, 0, 0) + tzOffsetMinutes * 60_000;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isTimestampInRange(ms: number | null, range: ResolvedDateRange): boolean {
  if (ms === null) return false;
  if (range.startMs !== null && ms < range.startMs) return false;
  if (range.endMs !== null && ms > range.endMs) return false;
  return true;
}

export function getEffectiveProductStock(product: Product): number {
  const variants = getProductVariants(product);
  if (hasVariantLevelStock(variants)) {
    return variants.reduce((sum, v) => sum + Math.max(0, Number(v.stockQuantity) || 0), 0);
  }
  return Math.max(0, Number(product.stockQuantity) || 0);
}

export function resolveItemUnitCost(
  item: any,
  productById: Map<string, Product>
): { unitCost: number; isEstimated: boolean } {
  const prod = item?.productId ? productById.get(item.productId) : undefined;
  if (prod) {
    const variants = getProductVariants(prod);
    if (variants.length > 0) {
      const matchedVariant = variants.find((v) => {
        if (item.variantId && v.id === item.variantId) return true;
        if (item.sku && v.sku && v.sku === item.sku) return true;
        if (item.variantName && (v.name === item.variantName || v.title === item.variantName)) return true;
        if (
          item.selectedColor &&
          item.selectedSize &&
          v.color === item.selectedColor &&
          v.size === item.selectedSize
        ) {
          return true;
        }
        return false;
      });
      if (
        matchedVariant &&
        matchedVariant.costPrice !== undefined &&
        matchedVariant.costPrice !== null &&
        Number.isFinite(Number(matchedVariant.costPrice)) &&
        Number(matchedVariant.costPrice) >= 0
      ) {
        return { unitCost: Number(matchedVariant.costPrice), isEstimated: false };
      }
    }

    if (
      prod.costPrice !== undefined &&
      prod.costPrice !== null &&
      Number.isFinite(Number(prod.costPrice)) &&
      Number(prod.costPrice) >= 0
    ) {
      return { unitCost: Number(prod.costPrice), isEstimated: false };
    }
  }

  return {
    unitCost: Math.max(0, Number(item?.price) || 0) * 0.55,
    isEstimated: true,
  };
}

function buildDynamicSalesTrend(
  filteredOrders: Order[],
  range: ResolvedDateRange,
  nowMs: number
): { granularity: 'hourly' | 'daily' | 'weekly' | 'monthly'; points: DashboardTrendPoint[] } {
  const tz = range.tzOffsetMinutes;
  const today = getLocalParts(nowMs, tz);

  let effectiveStartMs = range.startMs;
  let effectiveEndMs = range.endMs;

  if (effectiveStartMs === null || effectiveEndMs === null) {
    let minOrderMs = Infinity;
    let maxOrderMs = -Infinity;
    for (const o of filteredOrders) {
      const ts = parseRecordTimestampMs(o.createdAt, tz);
      if (ts !== null) {
        if (ts < minOrderMs) minOrderMs = ts;
        if (ts > maxOrderMs) maxOrderMs = ts;
      }
    }
    if (effectiveEndMs === null) {
      const endRef = Number.isFinite(maxOrderMs) ? getLocalParts(Math.max(maxOrderMs, nowMs), tz) : today;
      effectiveEndMs = localDayEndMs(endRef.year, endRef.month, endRef.day, tz);
    }
    if (effectiveStartMs === null) {
      if (Number.isFinite(minOrderMs)) {
        const startRef = getLocalParts(minOrderMs, tz);
        effectiveStartMs = localDayStartMs(startRef.year, startRef.month, startRef.day, tz);
      } else {
        const s = addCalendarDays(today, -29);
        effectiveStartMs = localDayStartMs(s.year, s.month, s.day, tz);
      }
    }
  }

  if (effectiveStartMs > effectiveEndMs) {
    const tmp = effectiveStartMs;
    effectiveStartMs = effectiveEndMs;
    effectiveEndMs = tmp;
  }

  const spanDays = Math.max(1, Math.round((effectiveEndMs - effectiveStartMs) / DAY_MS));

  // 1. Single-day range -> 8 x 3-hour intraday buckets
  if (spanDays === 1) {
    const bucketMap = new Map<number, DashboardTrendPoint>();
    for (let h = 0; h < 24; h += 3) {
      const label = `${String(h).padStart(2, '0')}:00`;
      bucketMap.set(h, { key: `h-${h}`, day: label, revenue: 0, orders: 0, deliveredOrders: 0 });
    }
    for (const o of filteredOrders) {
      const ts = parseRecordTimestampMs(o.createdAt, tz);
      if (ts === null) continue;
      const parts = getLocalParts(ts, tz);
      const slot = Math.floor(parts.hour / 3) * 3;
      const bucket = bucketMap.get(slot);
      if (bucket) {
        bucket.orders += 1;
        if (o.orderStatus === 'Delivered') {
          bucket.deliveredOrders += 1;
          bucket.revenue = roundMoney(
            bucket.revenue + Math.max(0, (Number(o.totalAmount) || 0) - (Number(o.deliveryFee) || 0))
          );
        }
      }
    }
    return { granularity: 'hourly', points: Array.from(bucketMap.values()) };
  }

  // 2. 2 to 45 days -> daily buckets keyed by YYYY-MM-DD (collision-free)
  if (spanDays <= 45) {
    const startParts = getLocalParts(effectiveStartMs, tz);
    const endParts = getLocalParts(effectiveEndMs, tz);
    const endYmd = formatYMD(endParts.year, endParts.month, endParts.day);
    const bucketMap = new Map<string, DashboardTrendPoint>();

    let cursor = { year: startParts.year, month: startParts.month, day: startParts.day };
    for (let guard = 0; guard < 60; guard++) {
      const key = formatYMD(cursor.year, cursor.month, cursor.day);
      const label = `${MONTH_SHORT[cursor.month - 1]} ${cursor.day}`;
      bucketMap.set(key, { key, day: label, revenue: 0, orders: 0, deliveredOrders: 0 });
      if (key >= endYmd) break;
      cursor = addCalendarDays(cursor, 1);
    }

    for (const o of filteredOrders) {
      const ts = parseRecordTimestampMs(o.createdAt, tz);
      if (ts === null) continue;
      const p = getLocalParts(ts, tz);
      const key = formatYMD(p.year, p.month, p.day);
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.orders += 1;
        if (o.orderStatus === 'Delivered') {
          bucket.deliveredOrders += 1;
          bucket.revenue = roundMoney(
            bucket.revenue + Math.max(0, (Number(o.totalAmount) || 0) - (Number(o.deliveryFee) || 0))
          );
        }
      }
    }
    return { granularity: 'daily', points: Array.from(bucketMap.values()) };
  }

  // 3. 46 to 180 days -> weekly buckets
  if (spanDays <= 180) {
    const startParts = getLocalParts(effectiveStartMs, tz);
    const endParts = getLocalParts(effectiveEndMs, tz);
    const endYmd = formatYMD(endParts.year, endParts.month, endParts.day);
    const weekStarts: Array<{ ymd: string; ms: number; label: string }> = [];

    let cursor = { year: startParts.year, month: startParts.month, day: startParts.day };
    for (let guard = 0; guard < 35; guard++) {
      const ymd = formatYMD(cursor.year, cursor.month, cursor.day);
      weekStarts.push({
        ymd,
        ms: localDayStartMs(cursor.year, cursor.month, cursor.day, tz),
        label: `${MONTH_SHORT[cursor.month - 1]} ${cursor.day}`,
      });
      if (ymd >= endYmd) break;
      cursor = addCalendarDays(cursor, 7);
      if (formatYMD(cursor.year, cursor.month, cursor.day) > endYmd) break;
    }

    const points: DashboardTrendPoint[] = weekStarts.map((w) => ({
      key: w.ymd,
      day: w.label,
      revenue: 0,
      orders: 0,
      deliveredOrders: 0,
    }));

    for (const o of filteredOrders) {
      const ts = parseRecordTimestampMs(o.createdAt, tz);
      if (ts === null) continue;
      let idx = 0;
      for (let i = weekStarts.length - 1; i >= 0; i--) {
        if (ts >= weekStarts[i].ms) {
          idx = i;
          break;
        }
      }
      const bucket = points[idx];
      if (bucket) {
        bucket.orders += 1;
        if (o.orderStatus === 'Delivered') {
          bucket.deliveredOrders += 1;
          bucket.revenue = roundMoney(
            bucket.revenue + Math.max(0, (Number(o.totalAmount) || 0) - (Number(o.deliveryFee) || 0))
          );
        }
      }
    }
    return { granularity: 'weekly', points };
  }

  // 4. > 180 days -> monthly buckets (YYYY-MM)
  const startParts = getLocalParts(effectiveStartMs, tz);
  const endParts = getLocalParts(effectiveEndMs, tz);
  const bucketMap = new Map<string, DashboardTrendPoint>();

  let y = startParts.year;
  let m = startParts.month;
  for (let guard = 0; guard < 120; guard++) {
    const key = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    const label = `${MONTH_SHORT[m - 1]} ${String(y).slice(-2)}`;
    bucketMap.set(key, { key, day: label, revenue: 0, orders: 0, deliveredOrders: 0 });
    if (y > endParts.year || (y === endParts.year && m >= endParts.month)) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  for (const o of filteredOrders) {
    const ts = parseRecordTimestampMs(o.createdAt, tz);
    if (ts === null) continue;
    const p = getLocalParts(ts, tz);
    const key = `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}`;
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.orders += 1;
      if (o.orderStatus === 'Delivered') {
        bucket.deliveredOrders += 1;
        bucket.revenue = roundMoney(
          bucket.revenue + Math.max(0, (Number(o.totalAmount) || 0) - (Number(o.deliveryFee) || 0))
        );
      }
    }
  }

  return { granularity: 'monthly', points: Array.from(bucketMap.values()) };
}

export function computeDashboardSummary(params: {
  orders: Order[];
  products: Product[];
  expenses: Expense[];
  reviews: Review[];
  filter: DashboardFilterInput;
  capabilities: DashboardCapabilities;
}): DashboardSummaryData {
  const { orders, products, expenses, reviews, filter, capabilities } = params;
  const nowDate = filter.now instanceof Date ? filter.now : new Date();
  const range = resolveDashboardDateRange({ ...filter, now: nowDate });
  const tz = range.tzOffsetMinutes;

  const activeOrders = (orders || []).filter((o) => o && !o.isDeleted);
  const filteredOrders = activeOrders.filter((o) =>
    isTimestampInRange(parseRecordTimestampMs(o.createdAt, tz), range)
  );

  // Build O(1) product lookup map
  const productById = new Map<string, Product>();
  for (const p of products || []) {
    if (p && p.id) productById.set(p.id, p);
  }

  // Categorize filtered orders accurately (never dropping any status)
  const delivered: Order[] = [];
  const pending: Order[] = [];
  const needsReview: Order[] = [];
  const confirmed: Order[] = [];
  const shipped: Order[] = [];
  const cancelled: Order[] = [];
  const returned: Order[] = [];
  const otherOrders: Order[] = [];
  const validSalesOrders: Order[] = [];

  for (const o of filteredOrders) {
    const st = o.orderStatus;
    if (st === 'Delivered') {
      delivered.push(o);
      validSalesOrders.push(o);
    } else if (st === 'Pending') {
      pending.push(o);
      validSalesOrders.push(o);
    } else if (st === 'Needs Review') {
      needsReview.push(o);
      validSalesOrders.push(o);
    } else if (st === 'Confirmed' || st === 'Processing') {
      confirmed.push(o);
      validSalesOrders.push(o);
    } else if (st === 'Shipped' || st === 'Out for Delivery') {
      shipped.push(o);
      validSalesOrders.push(o);
    } else if (st === 'Cancelled') {
      cancelled.push(o);
    } else if (st === 'Returned') {
      returned.push(o);
    } else {
      otherOrders.push(o);
      validSalesOrders.push(o);
    }
  }

  const totalOrdersCount = filteredOrders.length;
  const cancelledOrReturnedCount = cancelled.length + returned.length;
  const cancellationRate =
    totalOrdersCount > 0 ? Number(((cancelledOrReturnedCount / totalOrdersCount) * 100).toFixed(1)) : 0;

  // Financial calculations (computed server-side, omitted if role lacks financial permission)
  let totalRevenue: number | null = null;
  let grossOrderVolume: number | null = null;
  let estimatedGrossProfit: number | null = null;
  let grossMarginPct: number | null = null;
  let totalOperatingExpenses: number | null = null;
  let netProfitAfterExpenses: number | null = null;
  let usedEstimatedCostFallback = false;

  if (capabilities.canViewFinancials) {
    const rev = roundMoney(
      delivered.reduce(
        (sum, o) => sum + Math.max(0, (Number(o.totalAmount) || 0) - (Number(o.deliveryFee) || 0)),
        0
      )
    );
    const grossVol = roundMoney(
      validSalesOrders.reduce((sum, o) => sum + Math.max(0, Number(o.totalAmount) || 0), 0)
    );

    let productCost = 0;
    for (const o of delivered) {
      if (Array.isArray(o.items)) {
        for (const item of o.items) {
          const { unitCost, isEstimated } = resolveItemUnitCost(item, productById);
          if (isEstimated) usedEstimatedCostFallback = true;
          productCost += unitCost * Math.max(0, Number(item?.quantity) || 1);
        }
      }
    }
    productCost = roundMoney(productCost);

    const activeExpensesInRange = (expenses || []).filter(
      (e) => e && !e.isDeleted && isTimestampInRange(parseRecordTimestampMs(e.date, tz), range)
    );
    const opExp = roundMoney(
      activeExpensesInRange.reduce((sum, e) => sum + Math.max(0, Number(e.amount) || 0), 0)
    );

    const grossProfit = roundMoney(rev - productCost);
    const netProfit = roundMoney(grossProfit - opExp);

    totalRevenue = rev;
    grossOrderVolume = grossVol;
    estimatedGrossProfit = grossProfit;
    grossMarginPct = rev > 0 ? Math.round((grossProfit / rev) * 100) : 0;
    totalOperatingExpenses = opExp;
    netProfitAfterExpenses = netProfit;
  }

  // Today's & All-Time Pending Real-time Key Metrics
  const todayRange = resolveDashboardDateRange({ preset: 'today', tzOffsetMinutes: tz, now: nowDate });
  const todayOrders = activeOrders.filter((o) =>
    isTimestampInRange(parseRecordTimestampMs(o.createdAt, tz), todayRange)
  );
  const todayOrdersCount = todayOrders.length;
  const todayDelivered = todayOrders.filter((o) => o.orderStatus === 'Delivered').length;
  const todayPending = todayOrders.filter((o) => o.orderStatus === 'Pending').length;
  const todaySales = capabilities.canViewFinancials
    ? roundMoney(
        todayOrders
          .filter((o) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned')
          .reduce((sum, o) => sum + Math.max(0, Number(o.totalAmount) || 0), 0)
      )
    : null;

  const allPendingOrders = activeOrders.filter((o) => o.orderStatus === 'Pending');
  const pendingOrdersCount = allPendingOrders.length;
  const pendingAmount = capabilities.canViewFinancials
    ? roundMoney(allPendingOrders.reduce((sum, o) => sum + Math.max(0, Number(o.totalAmount) || 0), 0))
    : null;

  const avgOrderValue = capabilities.canViewFinancials
    ? validSalesOrders.length > 0
      ? Math.round(
          validSalesOrders.reduce((sum, o) => sum + Math.max(0, Number(o.totalAmount) || 0), 0) /
            validSalesOrders.length
        )
      : 0
    : null;

  // Order Status Breakdown
  const denom = totalOrdersCount > 0 ? totalOrdersCount : 1;
  const pct = (count: number) => (totalOrdersCount > 0 ? Math.round((count / denom) * 100) : 0);
  const width = (count: number) => (totalOrdersCount > 0 ? (count / denom) * 100 : 0);

  const orderStatusBreakdown = {
    total: totalOrdersCount,
    needsReviewCount: needsReview.length,
    needsReviewPct: pct(needsReview.length),
    needsReviewWidth: width(needsReview.length),
    pendingCount: pending.length,
    pendingPct: pct(pending.length),
    pendingWidth: width(pending.length),
    confirmedCount: confirmed.length,
    confirmedPct: pct(confirmed.length),
    confirmedWidth: width(confirmed.length),
    shippedCount: shipped.length,
    shippedPct: pct(shipped.length),
    shippedWidth: width(shipped.length),
    deliveredCount: delivered.length,
    deliveredPct: pct(delivered.length),
    deliveredWidth: width(delivered.length),
    cancelledCount: cancelled.length,
    cancelledPct: pct(cancelled.length),
    cancelledWidth: width(cancelled.length),
    returnedCount: returned.length,
    returnedPct: pct(returned.length),
    returnedWidth: width(returned.length),
    otherCount: otherOrders.length,
    otherPct: pct(otherOrders.length),
    otherWidth: width(otherOrders.length),
  };

  // Dynamic Sales & Order Volume Trend
  const rawTrend = buildDynamicSalesTrend(filteredOrders, range, nowDate.getTime());
  const salesTrendData: DashboardTrendPoint[] = rawTrend.points.map((pt) => ({
    ...pt,
    revenue: capabilities.canViewFinancials ? pt.revenue : 0,
  }));

  // Status Pie Data (all statuses in period, sorted descending)
  const statusCounts: Record<string, number> = {};
  for (const o of filteredOrders) {
    const statusKey = o.orderStatus || 'Pending';
    statusCounts[statusKey] = (statusCounts[statusKey] || 0) + 1;
  }
  const statusPieData: DashboardStatusSlice[] = Object.entries(statusCounts)
    .map(([name, value]) => ({
      name,
      value,
      color: DASHBOARD_STATUS_COLORS[name] || '#94a3b8',
    }))
    .sort((a, b) => b.value - a.value);

  // Top Selling Products (EXCLUDING Cancelled & Returned!)
  const productSalesMap = new Map<string, DashboardTopProduct>();
  for (const o of validSalesOrders) {
    if (!Array.isArray(o.items)) continue;
    for (const item of o.items) {
      const key = item.productId || item.productName || 'Unknown';
      const fullName = String(item.productName || 'Product').trim() || 'Product';
      const existing = productSalesMap.get(key) || {
        productId: String(item.productId || ''),
        name: fullName.length > 22 ? `${fullName.slice(0, 20)}…` : fullName,
        fullName,
        quantity: 0,
        revenue: 0,
      };
      const qty = Math.max(0, Number(item.quantity) || 1);
      existing.quantity += qty;
      if (capabilities.canViewFinancials) {
        existing.revenue = roundMoney(existing.revenue + Math.max(0, Number(item.price) || 0) * qty);
      }
      productSalesMap.set(key, existing);
    }
  }
  const topProductsData = Array.from(productSalesMap.values())
    .sort((a, b) => (b.quantity !== a.quantity ? b.quantity - a.quantity : b.revenue - a.revenue))
    .slice(0, 5);

  // Sales by District (EXCLUDING Cancelled & Returned!)
  const distMap = new Map<string, number>();
  for (const o of validSalesOrders) {
    const dist =
      (o.shippingAddress?.district || '').trim() ||
      (o.deliveryLocation === 'Inside Dhaka' ? 'Dhaka' : 'Outside Dhaka');
    distMap.set(dist, (distMap.get(dist) || 0) + 1);
  }
  const districtData: DashboardDistrictPoint[] = Array.from(distMap.entries())
    .map(([district, count]) => ({ district, orders: count }))
    .sort((a, b) => b.orders - a.orders)
    .slice(0, 6);

  // Low Stock Watchlist (RBAC-scoped; matches AdminLayout & InventoryManager stock rules)
  let lowStock = { totalCount: 0, items: [] as DashboardLowStockItem[] };
  if (capabilities.canViewInventory || capabilities.canCreateProducts) {
    const allLowStock = (products || [])
      .filter((p) => {
        if (!p || p.isDeleted) return false;
        if ((p.productStatus || 'active') !== 'active') return false;
        if (p.trackStock === false || p.allowBackorder) return false;
        const threshold =
          p.lowStockThreshold !== undefined &&
          p.lowStockThreshold !== null &&
          Number.isFinite(Number(p.lowStockThreshold))
            ? Number(p.lowStockThreshold)
            : 5;
        const effectiveStock = getEffectiveProductStock(p);
        return isProductOutOfStock(p) || effectiveStock <= threshold;
      })
      .map((p) => {
        const threshold =
          p.lowStockThreshold !== undefined &&
          p.lowStockThreshold !== null &&
          Number.isFinite(Number(p.lowStockThreshold))
            ? Number(p.lowStockThreshold)
            : 5;
        const effectiveStock = getEffectiveProductStock(p);
        return {
          id: p.id,
          name: p.name,
          sku: p.sku || 'N/A',
          stockQuantity: effectiveStock,
          lowStockThreshold: threshold,
          isOutOfStock: isProductOutOfStock(p),
        };
      })
      .sort((a, b) => a.stockQuantity - b.stockQuantity);

    lowStock = {
      totalCount: allLowStock.length,
      items: allLowStock.slice(0, 5),
    };
  }

  // Pending Reviews Watchlist (RBAC-scoped)
  let pendingReviews = { totalCount: 0, items: [] as DashboardPendingReviewItem[] };
  if (capabilities.canViewReviews) {
    const allPending = (reviews || [])
      .filter((r) => r && !r.isDeleted && r.status === 'Pending')
      .sort((a, b) => (Date.parse(b.date || '') || 0) - (Date.parse(a.date || '') || 0));

    pendingReviews = {
      totalCount: allPending.length,
      items: allPending.slice(0, 4).map((r) => ({
        id: r.id,
        productId: r.productId,
        userName: r.userName || 'Customer',
        rating: Number(r.rating) || 0,
        comment: r.comment || '',
        date: r.date || '',
      })),
    };
  }

  // Recent Orders (ONLY if role can view orders — never expose customer PII otherwise!)
  const recentOrders: DashboardRecentOrderItem[] = capabilities.canViewOrders
    ? [...activeOrders]
        .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))
        .slice(0, 10)
        .map((o) => ({
          id: o.id,
          createdAt: o.createdAt,
          customerName: o.customerName || o.shippingAddress?.fullName || 'Customer',
          customerPhone: o.customerPhone || o.shippingAddress?.phone || '',
          totalAmount: roundMoney(Number(o.totalAmount) || 0),
          paymentMethod: o.paymentMethod || 'Cash on Delivery',
          paymentStatus: o.paymentStatus || 'Pending',
          orderStatus: o.orderStatus || 'Pending',
        }))
    : [];

  return {
    range,
    capabilities,
    metrics: {
      totalOrdersCount,
      totalRevenue,
      grossOrderVolume,
      deliveredCount: delivered.length,
      pendingCount: pending.length,
      needsReviewCount: needsReview.length,
      toShipTodayCount: confirmed.length,
      cancelledCount: cancelled.length,
      returnedCount: returned.length,
      cancelledOrReturnedCount,
      cancellationRate,
      estimatedGrossProfit,
      grossMarginPct,
      usedEstimatedCostFallback,
      totalOperatingExpenses,
      netProfitAfterExpenses,
    },
    todayAndPending: {
      todayOrdersCount,
      todayDelivered,
      todayPending,
      todaySales,
      pendingOrdersCount,
      pendingAmount,
      avgOrderValue,
    },
    orderStatusBreakdown,
    trendGranularity: rawTrend.granularity,
    salesTrendData,
    statusPieData,
    topProductsData,
    districtData,
    lowStock,
    pendingReviews,
    recentOrders,
  };
}
