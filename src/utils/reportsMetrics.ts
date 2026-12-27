import type { Customer, Expense, Order, Product } from '../types';
import { getEffectivePaymentStatus } from './orderStatus';
import { isProductOutOfStock } from './productStock';
import {
  getEffectiveProductStock,
  isTimestampInRange,
  parseRecordTimestampMs,
  resolveDashboardDateRange,
  resolveItemUnitCost,
  roundMoney,
  type DashboardFilterInput,
  type ResolvedDateRange,
} from './dashboardMetrics';

export interface ReportsCapabilities {
  canViewFinancials: boolean;
  canViewOrders: boolean;
  canViewCustomers: boolean;
  canViewBuyers: boolean;
  canExportReports: boolean;
  canExportBuyers: boolean;
}

export interface ReportsBestSellerItem {
  id: string;
  name: string;
  sku: string;
  image: string;
  category: string;
  unitsSold: number;
  revenue: number | null;
  stock: number;
  trackStock: boolean;
  allowBackorder: boolean;
  isOutOfStock: boolean;
  lowStockThreshold: number;
}

export interface ReportsCatalogProductOption {
  id: string;
  name: string;
  sku: string;
  category: string;
  salePrice: number;
  image: string;
  stockQuantity: number;
  trackStock: boolean;
  allowBackorder: boolean;
  isOutOfStock: boolean;
  lowStockThreshold: number;
}

export interface ReportsSummaryData {
  range: ResolvedDateRange;
  capabilities: ReportsCapabilities;
  financials: {
    totalRevenue: number | null;
    grossSales: number | null;
    discountsGiven: number | null;
    productCost: number | null;
    estimatedGrossProfit: number | null;
    grossMarginRate: number | null;
    usedEstimatedCostFallback: boolean;
    totalPeriodExpenses: number | null;
    periodExpensesCount: number;
    netProfitAfterExpenses: number | null;
    netProfitMargin: number | null;
    pnlPercentages: {
      cogsPct: number;
      expensesPct: number;
      netPct: number;
      cogsBarWidth: number;
      expensesBarWidth: number;
      netBarWidth: number;
      isLoss: boolean;
    };
  };
  operations: {
    totalOrdersCount: number;
    activeOrdersCount: number;
    deliveredCount: number;
    returnedCount: number;
    cancelledCount: number;
    cancelledOrReturnedCount: number;
    deliverySuccessRate: number;
    cancellationRate: number;
    averageOrderValue: number | null;
    allTimeActiveOrdersCount: number;
  };
  customerAnalytics: {
    totalRegisteredCount: number;
    periodActiveOrdersCount: number;
    totalOrdersCountAllTime: number;
    repeatCustomersCount: number;
    uniquePurchasersCount: number;
    customerAov: number | null;
    repeatPurchaseRate: number;
  };
  topBestSellers: ReportsBestSellerItem[];
  catalogProducts: ReportsCatalogProductOption[];
}

export interface ProductBuyerRow {
  orderId: string;
  orderDate: string;
  customerName: string;
  customerPhone: string;
  district: string;
  fullAddress: string;
  quantity: number;
  variation?: string;
  unitPrice: number;
  totalItemPrice: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  isCancelledOrReturned: boolean;
}

export interface ProductBuyersResponseData {
  product: ReportsCatalogProductOption | null;
  scope: 'all' | 'dateRange';
  range: ResolvedDateRange;
  buyers: ProductBuyerRow[];
  totalOrderRows: number;
  totalUnits: number;
  totalRevenue: number | null;
  uniqueCustomersCount: number;
  cancelledOrReturnedRows: number;
}

export function normalizeCustomerIdentityKey(order: Order): string {
  const rawPhone = String(order.customerPhone || order.shippingAddress?.phone || '').trim();
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length >= 10) {
    return `phone:${digits.slice(-10)}`;
  }
  const email = String(order.customerEmail || '').trim().toLowerCase();
  if (email && email.includes('@')) {
    return `email:${email}`;
  }
  if (order.customerId) {
    return `id:${String(order.customerId).trim()}`;
  }
  const name = String(order.customerName || order.shippingAddress?.fullName || '').trim().toLowerCase();
  return name ? `name:${name}` : '';
}

function getLowStockThreshold(product: Product): number {
  return product.lowStockThreshold !== undefined &&
    product.lowStockThreshold !== null &&
    Number.isFinite(Number(product.lowStockThreshold))
    ? Number(product.lowStockThreshold)
    : 5;
}

function toCatalogProductOption(product: Product): ReportsCatalogProductOption {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku || '',
    category: product.category || '',
    salePrice: roundMoney(Number(product.salePrice) || 0),
    image: Array.isArray(product.images) && product.images[0] ? String(product.images[0]) : '',
    stockQuantity: getEffectiveProductStock(product),
    trackStock: product.trackStock !== false,
    allowBackorder: Boolean(product.allowBackorder),
    isOutOfStock: isProductOutOfStock(product),
    lowStockThreshold: getLowStockThreshold(product),
  };
}

export function computeReportsSummary(params: {
  orders: Order[];
  products: Product[];
  customers: Customer[];
  expenses: Expense[];
  filter: DashboardFilterInput;
  capabilities: ReportsCapabilities;
}): ReportsSummaryData {
  const { orders, products, customers, expenses, filter, capabilities } = params;
  const nowDate = filter.now instanceof Date ? filter.now : new Date();
  const range = resolveDashboardDateRange({ ...filter, now: nowDate });
  const tz = range.tzOffsetMinutes;

  const activeCatalogProducts = (products || []).filter((p) => p && !p.isDeleted);
  const productById = new Map<string, Product>();
  const productByNameLower = new Map<string, Product>();
  for (const p of activeCatalogProducts) {
    if (p.id) productById.set(p.id, p);
    if (p.name) productByNameLower.set(p.name.trim().toLowerCase(), p);
  }

  const allActiveOrders = (orders || []).filter((o) => o && !o.isDeleted);
  const allValidNonCancelledOrders = allActiveOrders.filter(
    (o) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned'
  );

  const filteredOrders = allActiveOrders.filter((o) =>
    isTimestampInRange(parseRecordTimestampMs(o.createdAt, tz), range)
  );

  const deliveredOrders: Order[] = [];
  const returnedOrders: Order[] = [];
  const cancelledOrders: Order[] = [];
  const validSalesOrders: Order[] = [];

  for (const o of filteredOrders) {
    if (o.orderStatus === 'Delivered') {
      deliveredOrders.push(o);
      validSalesOrders.push(o);
    } else if (o.orderStatus === 'Returned') {
      returnedOrders.push(o);
    } else if (o.orderStatus === 'Cancelled') {
      cancelledOrders.push(o);
    } else {
      validSalesOrders.push(o);
    }
  }

  const totalOrdersCount = filteredOrders.length;
  const activeOrdersCount = validSalesOrders.length;
  const cancelledOrReturnedCount = returnedOrders.length + cancelledOrders.length;

  // Delivery Success Rate: 0% when no orders exist (never falsely 100% on empty periods)
  const completedOrFailed = deliveredOrders.length + cancelledOrReturnedCount;
  const deliverySuccessRate =
    completedOrFailed > 0
      ? Math.round((deliveredOrders.length / completedOrFailed) * 100)
      : totalOrdersCount > 0
        ? Math.round((deliveredOrders.length / totalOrdersCount) * 100)
        : 0;

  const cancellationRate =
    totalOrdersCount > 0
      ? Number(((cancelledOrReturnedCount / totalOrdersCount) * 100).toFixed(1))
      : 0;

  // Period Expenses (using exact same resolved date range & timezone as Orders!)
  const periodExpenses = (expenses || []).filter(
    (e) => e && !e.isDeleted && isTimestampInRange(parseRecordTimestampMs(e.date, tz), range)
  );

  // Financials (computed server-side; omitted if role lacks financial view permission)
  let totalRevenue: number | null = null;
  let grossSales: number | null = null;
  let discountsGiven: number | null = null;
  let productCost: number | null = null;
  let estimatedGrossProfit: number | null = null;
  let grossMarginRate: number | null = null;
  let usedEstimatedCostFallback = false;
  let totalPeriodExpenses: number | null = null;
  let netProfitAfterExpenses: number | null = null;
  let netProfitMargin: number | null = null;
  let averageOrderValue: number | null = null;

  let pnlPercentages = {
    cogsPct: 0,
    expensesPct: 0,
    netPct: 0,
    cogsBarWidth: 0,
    expensesBarWidth: 0,
    netBarWidth: 0,
    isLoss: false,
  };

  if (capabilities.canViewFinancials) {
    const rev = roundMoney(
      deliveredOrders.reduce(
        (sum, o) => sum + Math.max(0, (Number(o.totalAmount) || 0) - (Number(o.deliveryFee) || 0)),
        0
      )
    );
    const gross = roundMoney(
      validSalesOrders.reduce((sum, o) => sum + Math.max(0, Number(o.totalAmount) || 0), 0)
    );
    const discounts = roundMoney(
      validSalesOrders.reduce((sum, o) => sum + Math.max(0, Number(o.discountAmount) || 0), 0)
    );

    let cogs = 0;
    for (const o of deliveredOrders) {
      if (Array.isArray(o.items)) {
        for (const item of o.items) {
          const { unitCost, isEstimated } = resolveItemUnitCost(item, productById);
          if (isEstimated) usedEstimatedCostFallback = true;
          cogs += unitCost * Math.max(0, Number(item?.quantity) || 1);
        }
      }
    }
    cogs = roundMoney(cogs);

    const opExp = roundMoney(
      periodExpenses.reduce((sum, e) => sum + Math.max(0, Number(e.amount) || 0), 0)
    );

    // Unclamped Gross Profit so Gross Profit - Operating Expenses === Net Profit ALWAYS!
    const grossProfit = roundMoney(rev - cogs);
    const netProfit = roundMoney(grossProfit - opExp);

    totalRevenue = rev;
    grossSales = gross;
    discountsGiven = discounts;
    productCost = cogs;
    estimatedGrossProfit = grossProfit;
    grossMarginRate = rev > 0 ? Math.round((grossProfit / rev) * 100) : 0;
    totalPeriodExpenses = opExp;
    netProfitAfterExpenses = netProfit;
    netProfitMargin = rev > 0 ? Math.round((netProfit / rev) * 100) : 0;
    averageOrderValue = validSalesOrders.length > 0 ? Math.round(gross / validSalesOrders.length) : 0;

    // P&L percentages + overflow-safe normalized bar widths (never > 100% total)
    const isLoss = netProfit < 0;
    if (rev <= 0) {
      const totalOutflow = cogs + opExp;
      pnlPercentages = {
        cogsPct: totalOutflow > 0 ? Number(((cogs / totalOutflow) * 100).toFixed(1)) : 0,
        expensesPct: totalOutflow > 0 ? Number(((opExp / totalOutflow) * 100).toFixed(1)) : 0,
        netPct: 0,
        cogsBarWidth: totalOutflow > 0 ? (cogs / totalOutflow) * 100 : 0,
        expensesBarWidth: totalOutflow > 0 ? (opExp / totalOutflow) * 100 : 0,
        netBarWidth: 0,
        isLoss,
      };
    } else {
      const rawCogsPct = (cogs / rev) * 100;
      const rawExpPct = (opExp / rev) * 100;
      const rawNetPct = (netProfit / rev) * 100;

      const totalBarBase = Math.max(100, rawCogsPct + rawExpPct + Math.max(0, rawNetPct));
      pnlPercentages = {
        cogsPct: Number(rawCogsPct.toFixed(1)),
        expensesPct: Number(rawExpPct.toFixed(1)),
        netPct: Number(rawNetPct.toFixed(1)),
        cogsBarWidth: (Math.max(0, rawCogsPct) / totalBarBase) * 100,
        expensesBarWidth: (Math.max(0, rawExpPct) / totalBarBase) * 100,
        netBarWidth: (Math.max(0, rawNetPct) / totalBarBase) * 100,
        isLoss,
      };
    }
  }

  // Customer Analytics (Excludes Cancelled & Returned orders! Normalized customer identity dedup!)
  const totalRegisteredCount = (customers || []).filter((c) => c && !c.isDeleted).length;
  const customerOrderCounts = new Map<string, number>();
  let totalValidGrossAllTime = 0;

  for (const o of allValidNonCancelledOrders) {
    totalValidGrossAllTime += Math.max(0, Number(o.totalAmount) || 0);
    const key = normalizeCustomerIdentityKey(o);
    if (key) {
      customerOrderCounts.set(key, (customerOrderCounts.get(key) || 0) + 1);
    }
  }

  const uniquePurchasersCount = customerOrderCounts.size;
  let repeatCustomersCount = 0;
  for (const cnt of customerOrderCounts.values()) {
    if (cnt >= 2) repeatCustomersCount += 1;
  }

  const repeatDivisor = uniquePurchasersCount > 0 ? uniquePurchasersCount : 0;
  const repeatPurchaseRate =
    repeatDivisor > 0 ? Number(((repeatCustomersCount / repeatDivisor) * 100).toFixed(1)) : 0;

  const customerAov = capabilities.canViewFinancials
    ? allValidNonCancelledOrders.length > 0
      ? Math.round(totalValidGrossAllTime / allValidNonCancelledOrders.length)
      : 0
    : null;

  // Top 10 Best Sellers (EXCLUDES Cancelled & Returned orders, NO 0-sale padding!)
  const salesMap = new Map<
    string,
    {
      id: string;
      name: string;
      sku: string;
      image: string;
      category: string;
      unitsSold: number;
      revenue: number;
      stock: number;
      trackStock: boolean;
      allowBackorder: boolean;
      isOutOfStock: boolean;
      lowStockThreshold: number;
    }
  >();

  for (const o of validSalesOrders) {
    if (!Array.isArray(o.items)) continue;
    for (const item of o.items) {
      const prod =
        (item.productId ? productById.get(item.productId) : undefined) ||
        (item.productName ? productByNameLower.get(String(item.productName).trim().toLowerCase()) : undefined);
      const id = prod?.id || String(item.productId || item.productName || 'unknown');
      const existing = salesMap.get(id) || {
        id,
        name: prod?.name || String(item.productName || 'Product').trim() || 'Product',
        sku: prod?.sku || '',
        image: (Array.isArray(prod?.images) && prod.images[0]) || item.image || '',
        category: prod?.category || '',
        unitsSold: 0,
        revenue: 0,
        stock: prod ? getEffectiveProductStock(prod) : 0,
        trackStock: prod ? prod.trackStock !== false : true,
        allowBackorder: prod ? Boolean(prod.allowBackorder) : false,
        isOutOfStock: prod ? isProductOutOfStock(prod) : false,
        lowStockThreshold: prod ? getLowStockThreshold(prod) : 5,
      };
      const qty = Math.max(0, Number(item.quantity) || 1);
      existing.unitsSold += qty;
      existing.revenue = roundMoney(existing.revenue + Math.max(0, Number(item.price) || 0) * qty);
      if (!existing.image && item.image) existing.image = String(item.image);
      salesMap.set(id, existing);
    }
  }

  const topBestSellers: ReportsBestSellerItem[] = Array.from(salesMap.values())
    .filter((item) => item.unitsSold > 0)
    .sort((a, b) => (b.unitsSold !== a.unitsSold ? b.unitsSold - a.unitsSold : b.revenue - a.revenue))
    .slice(0, 10)
    .map((item) => ({
      ...item,
      revenue: capabilities.canViewFinancials ? item.revenue : null,
    }));

  // Active non-deleted catalog options for Product Buyer Insights selector
  const catalogProducts = activeCatalogProducts
    .filter((p) => (p.productStatus || 'active') === 'active')
    .map(toCatalogProductOption);

  return {
    range,
    capabilities,
    financials: {
      totalRevenue,
      grossSales,
      discountsGiven,
      productCost,
      estimatedGrossProfit,
      grossMarginRate,
      usedEstimatedCostFallback,
      totalPeriodExpenses,
      periodExpensesCount: capabilities.canViewFinancials ? periodExpenses.length : 0,
      netProfitAfterExpenses,
      netProfitMargin,
      pnlPercentages,
    },
    operations: {
      totalOrdersCount,
      activeOrdersCount,
      deliveredCount: deliveredOrders.length,
      returnedCount: returnedOrders.length,
      cancelledCount: cancelledOrders.length,
      cancelledOrReturnedCount,
      deliverySuccessRate,
      cancellationRate,
      averageOrderValue,
      allTimeActiveOrdersCount: allActiveOrders.length,
    },
    customerAnalytics: {
      totalRegisteredCount,
      periodActiveOrdersCount: activeOrdersCount,
      totalOrdersCountAllTime: allValidNonCancelledOrders.length,
      repeatCustomersCount,
      uniquePurchasersCount,
      customerAov,
      repeatPurchaseRate,
    },
    topBestSellers,
    catalogProducts,
  };
}

export function computeProductBuyers(params: {
  orders: Order[];
  products: Product[];
  productId: string;
  scope: 'all' | 'dateRange';
  filter: DashboardFilterInput;
  search?: string;
  canViewFinancials: boolean;
}): ProductBuyersResponseData {
  const { orders, products, productId, scope, filter, search, canViewFinancials } = params;
  const nowDate = filter.now instanceof Date ? filter.now : new Date();
  const range = resolveDashboardDateRange({ ...filter, now: nowDate });
  const tz = range.tzOffsetMinutes;
  const cleanProductId = String(productId || '').trim();

  const activeProducts = (products || []).filter((p) => p && !p.isDeleted);
  const selectedProduct = activeProducts.find(
    (p) =>
      p.id === cleanProductId ||
      (p.slug && p.slug === cleanProductId) ||
      p.name.trim().toLowerCase() === cleanProductId.toLowerCase()
  );

  if (!cleanProductId) {
    return {
      product: null,
      scope,
      range,
      buyers: [],
      totalOrderRows: 0,
      totalUnits: 0,
      totalRevenue: canViewFinancials ? 0 : null,
      uniqueCustomersCount: 0,
      cancelledOrReturnedRows: 0,
    };
  }

  const allActiveOrders = (orders || []).filter((o) => o && !o.isDeleted);
  const sourceOrders =
    scope === 'dateRange'
      ? allActiveOrders.filter((o) =>
          isTimestampInRange(parseRecordTimestampMs(o.createdAt, tz), range)
        )
      : allActiveOrders;

  const buyers: ProductBuyerRow[] = [];
  let totalUnits = 0;
  let totalRevenue = 0;
  let cancelledOrReturnedRows = 0;
  const uniqueActiveCustomerKeys = new Set<string>();

  for (const o of sourceOrders) {
    if (!Array.isArray(o.items)) continue;
    const isCancelledOrReturned = o.orderStatus === 'Cancelled' || o.orderStatus === 'Returned';
    for (const item of o.items) {
      const matchesProduct =
        item.productId === cleanProductId ||
        (selectedProduct &&
          (item.productId === selectedProduct.id ||
            String(item.productName || '').trim().toLowerCase() ===
              selectedProduct.name.trim().toLowerCase()));

      if (!matchesProduct) continue;

      const qty = Math.max(0, Number(item.quantity) || 1);
      const unitPrice = roundMoney(Number(item.price) || Number(selectedProduct?.salePrice) || 0);
      const itemTotal = roundMoney(unitPrice * qty);

      if (isCancelledOrReturned) {
        cancelledOrReturnedRows += 1;
      } else {
        totalUnits += qty;
        totalRevenue = roundMoney(totalRevenue + itemTotal);
        const custKey = normalizeCustomerIdentityKey(o);
        if (custKey) uniqueActiveCustomerKeys.add(custKey);
      }

      const rawPhone = String(o.customerPhone || o.shippingAddress?.phone || '').trim();
      const variation =
        item.selectedVariation ||
        [item.selectedColor, item.selectedSize].filter(Boolean).join(', ') ||
        undefined;

      buyers.push({
        orderId: o.id,
        orderDate: o.createdAt,
        customerName: o.customerName || o.shippingAddress?.fullName || 'Customer',
        customerPhone: rawPhone || 'N/A',
        district: o.shippingAddress?.district || o.deliveryLocation || 'Dhaka',
        fullAddress: o.shippingAddress?.address || 'N/A',
        quantity: qty,
        variation,
        unitPrice,
        totalItemPrice: itemTotal,
        orderStatus: o.orderStatus || 'Pending',
        paymentStatus: getEffectivePaymentStatus(o),
        paymentMethod: o.paymentMethod || 'Cash on Delivery',
        isCancelledOrReturned,
      });
    }
  }

  buyers.sort((a, b) => (Date.parse(b.orderDate || '') || 0) - (Date.parse(a.orderDate || '') || 0));

  const q = String(search || '').trim().toLowerCase();
  const filteredBuyers = q
    ? buyers.filter(
        (b) =>
          b.customerName.toLowerCase().includes(q) ||
          b.customerPhone.toLowerCase().includes(q) ||
          b.orderId.toLowerCase().includes(q) ||
          b.district.toLowerCase().includes(q) ||
          b.fullAddress.toLowerCase().includes(q)
      )
    : buyers;

  return {
    product: selectedProduct ? toCatalogProductOption(selectedProduct) : null,
    scope,
    range,
    buyers: filteredBuyers,
    totalOrderRows: filteredBuyers.length,
    totalUnits,
    totalRevenue: canViewFinancials ? totalRevenue : null,
    uniqueCustomersCount: uniqueActiveCustomerKeys.size,
    cancelledOrReturnedRows,
  };
}
