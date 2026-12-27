import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { Product, StockMovement } from '../../types';
import { AdminDataTable, Column } from './common/AdminDataTable';
import { AdminModal } from './common/AdminModal';
import { AdminBadge, BadgeVariant } from './common/AdminBadge';
import { AdminStatCard } from './common/AdminStatCard';
import {
  Boxes,
  ArrowUpDown,
  History,
  AlertTriangle,
  XCircle,
  Plus,
  Minus,
  Filter,
  Loader2,
  RefreshCw,
  Package,
} from 'lucide-react';
import { getApiUrl } from '../../utils/api';
import { getProductVariants, hasVariantLevelStock, isProductOutOfStock } from '../../utils/productStock';

const LEDGER_PAGE_SIZE = 200;
const MAX_SINGLE_DELTA = 100000;
const MAX_NOTE_LENGTH = 500;

const REASON_META: Record<string, { label: string; variant: BadgeVariant }> = {
  restock: { label: 'Stock In (Restock)', variant: 'success' },
  manual_adjustment: { label: 'Manual Adjustment', variant: 'info' },
  order_placed: { label: 'Order Deduction', variant: 'warning' },
  order_cancelled: { label: 'Order Restored', variant: 'success' },
  damaged: { label: 'Damaged / Expired', variant: 'danger' },
  return: { label: 'Customer Return', variant: 'purple' },
};

const escapeCsvCell = (value: unknown): string => {
  let str = (value === undefined || value === null ? '' : String(value)).replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

const triggerCsvDownload = (fileName: string, headers: string[], rows: unknown[][]) => {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName.endsWith('.csv') ? fileName : `${fileName}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

interface StockSummaryResponse {
  committedByProduct: Record<string, number>;
  committedByVariant: Record<string, number>;
  pendingOrdersCount: number;
  confirmedOrdersCount: number;
}

type EnrichedStockMovement = StockMovement & {
  reasonLabel: string;
};

export const InventoryManager: React.FC = () => {
  const { products, orders, adjustProductStock, showToast, can } = useShop();
  const [activeTab, setActiveTab] = useState<'overview' | 'ledger'>('overview');

  // Committed (in Pending/Confirmed orders) summary fetched from PII-free stock endpoint
  const [stockSummary, setStockSummary] = useState<StockSummaryResponse | null>(null);

  // Ledger state with server-side pagination & error handling
  const [ledger, setLedger] = useState<StockMovement[]>([]);
  const [ledgerTotal, setLedgerTotal] = useState<number>(0);
  const [ledgerHasMore, setLedgerHasMore] = useState<boolean>(false);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [loadingMoreLedger, setLoadingMoreLedger] = useState(false);
  const [ledgerError, setLedgerError] = useState('');
  const [ledgerReasonFilter, setLedgerReasonFilter] = useState<string>('all');

  // Track broken product images so we fall back cleanly to <Package /> icon
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Adjustment Modal State
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [adjustMode, setAdjustMode] = useState<'relative' | 'exact'>('relative');
  const [exactQtyInput, setExactQtyInput] = useState<string>('0');
  const [changeQtyInput, setChangeQtyInput] = useState<string>('1');
  const [isAddition, setIsAddition] = useState<boolean>(true);
  const [reason, setReason] = useState<StockMovement['reason']>('restock');
  const [note, setNote] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  // Quick Filter State
  const [filterStockStatus, setFilterStockStatus] = useState<'all' | 'low' | 'out' | 'in'>('all');

  const canAdjustStock = can('stock', 'edit') || can('stock', 'create');

  const fetchStockSummary = useCallback(async () => {
    try {
      const res = await fetch(getApiUrl('/api/admin/stock-summary'));
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') {
          setStockSummary({
            committedByProduct: data.committedByProduct || {},
            committedByVariant: data.committedByVariant || {},
            pendingOrdersCount: Number(data.pendingOrdersCount) || 0,
            confirmedOrdersCount: Number(data.confirmedOrdersCount) || 0,
          });
        }
      }
    } catch {
      // Fallback to client orders if available
    }
  }, []);

  useEffect(() => {
    fetchStockSummary();
  }, [fetchStockSummary, orders?.length]);

  // Committed quantities in active Pending/Confirmed orders (already deducted from stockQuantity on order creation)
  const committedStockMap = useMemo(() => {
    const map = new Map<string, number>();
    if (stockSummary) {
      for (const [pid, qty] of Object.entries(stockSummary.committedByProduct)) {
        map.set(pid, Number(qty) || 0);
      }
      for (const [vKey, qty] of Object.entries(stockSummary.committedByVariant)) {
        map.set(vKey, Number(qty) || 0);
      }
      return map;
    }

    const activeOrders = (orders || []).filter(
      (o) => !o.isDeleted && ['Pending', 'Confirmed'].includes(o.orderStatus)
    );
    activeOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        const prodId = item.productId;
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        map.set(prodId, (map.get(prodId) || 0) + qty);

        if (item.selectedVariant?.id) {
          const varKey = `${prodId}_${item.selectedVariant.id}`;
          map.set(varKey, (map.get(varKey) || 0) + qty);
        }
      });
    });

    return map;
  }, [stockSummary, orders]);

  const fetchLedger = useCallback(
    async (options?: { append?: boolean; offset?: number; reasonFilter?: string }) => {
      const append = Boolean(options?.append);
      const offset = options?.offset ?? 0;
      const reasonFilter = options?.reasonFilter ?? ledgerReasonFilter;

      try {
        if (append) {
          setLoadingMoreLedger(true);
        } else {
          setLoadingLedger(true);
        }
        setLedgerError('');

        const params = new URLSearchParams({
          limit: String(LEDGER_PAGE_SIZE),
          offset: String(offset),
          paginated: 'true',
        });
        if (reasonFilter && reasonFilter !== 'all') {
          params.set('reason', reasonFilter);
        }

        const res = await fetch(getApiUrl(`/api/admin/stock-ledger?${params.toString()}`));
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const msg = errData?.error || errData?.message || `Failed to load stock ledger (HTTP ${res.status}).`;
          setLedgerError(msg);
          if (showToast) showToast(msg, 'error');
          return;
        }

        const data = await res.json();
        const incoming: StockMovement[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.movements)
            ? data.movements
            : [];
        const totalCount = Array.isArray(data)
          ? Number(res.headers.get('X-Total-Count')) || incoming.length
          : Number(data?.total) || incoming.length;
        const hasMore = Array.isArray(data)
          ? offset + incoming.length < totalCount
          : Boolean(data?.hasMore);

        setLedger((prev) => {
          if (!append) return incoming;
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...incoming.filter((m) => !seen.has(m.id))];
        });
        setLedgerTotal(totalCount);
        setLedgerHasMore(hasMore);
      } catch (e: any) {
        console.error('Fetch ledger error:', e);
        const msg = e?.message || 'Network error while loading stock ledger.';
        setLedgerError(msg);
        if (showToast) showToast(msg, 'error');
      } finally {
        setLoadingLedger(false);
        setLoadingMoreLedger(false);
      }
    },
    [ledgerReasonFilter, showToast]
  );

  // Fetch Ledger when switching to ledger tab or changing reason filter
  useEffect(() => {
    if (activeTab === 'ledger') {
      fetchLedger({ append: false, offset: 0, reasonFilter: ledgerReasonFilter });
    }
  }, [activeTab, ledgerReasonFilter, fetchLedger]);

  const selectedProductVariants = useMemo(
    () => getProductVariants(selectedProduct),
    [selectedProduct]
  );

  const selectedProductUsesVariantStocks = useMemo(
    () => hasVariantLevelStock(selectedProductVariants),
    [selectedProductVariants]
  );

  const selectedVariant = useMemo(() => {
    if (!selectedProductUsesVariantStocks || !selectedVariantId) return null;
    return selectedProductVariants.find((v) => v.id === selectedVariantId) || null;
  }, [selectedProductUsesVariantStocks, selectedProductVariants, selectedVariantId]);

  const currentBaselineStock = useMemo(() => {
    if (selectedVariant) {
      return Math.max(0, Number(selectedVariant.stockQuantity) || 0);
    }
    return Math.max(0, Number(selectedProduct?.stockQuantity) || 0);
  }, [selectedProduct, selectedVariant]);

  const parsedChangeQty = useMemo(() => {
    if (changeQtyInput.trim() === '') return 0;
    const n = Number.parseInt(changeQtyInput, 10);
    return Number.isFinite(n) && n > 0 ? Math.min(MAX_SINGLE_DELTA, n) : 0;
  }, [changeQtyInput]);

  const parsedExactQty = useMemo(() => {
    if (exactQtyInput.trim() === '') return null;
    const n = Number.parseInt(exactQtyInput, 10);
    return Number.isFinite(n) && n >= 0 ? Math.min(MAX_SINGLE_DELTA * 10, n) : null;
  }, [exactQtyInput]);

  const requestedDelta = useMemo(() => {
    if (adjustMode === 'exact') {
      if (parsedExactQty === null) return 0;
      return parsedExactQty - currentBaselineStock;
    }
    if (parsedChangeQty <= 0) return 0;
    return isAddition ? parsedChangeQty : -parsedChangeQty;
  }, [adjustMode, parsedExactQty, currentBaselineStock, isAddition, parsedChangeQty]);

  const resultingStock = useMemo(() => {
    return Math.max(0, currentBaselineStock + requestedDelta);
  }, [currentBaselineStock, requestedDelta]);

  const effectiveDelta = useMemo(() => {
    return resultingStock - currentBaselineStock;
  }, [resultingStock, currentBaselineStock]);

  const resultingProductTotalStock = useMemo(() => {
    if (!selectedProduct) return 0;
    const currentProdTotal = Math.max(0, Number(selectedProduct.stockQuantity) || 0);
    if (selectedVariant) {
      return Math.max(0, currentProdTotal + effectiveDelta);
    }
    return resultingStock;
  }, [selectedProduct, selectedVariant, effectiveDelta, resultingStock]);

  const handleOpenAdjustModal = (product: Product) => {
    const variants = getProductVariants(product);
    const usesVariantStocks = hasVariantLevelStock(variants);
    const resolvedVarId = usesVariantStocks && variants.length > 0 ? variants[0].id : '';

    setSelectedProduct(product);
    setSelectedVariantId(resolvedVarId);
    setAdjustMode('relative');
    setIsAddition(true);
    setChangeQtyInput('1');

    const initialStock = resolvedVarId && variants.length > 0
      ? Math.max(0, Number(variants.find((v) => v.id === resolvedVarId)?.stockQuantity) || 0)
      : Math.max(0, Number(product.stockQuantity) || 0);
    setExactQtyInput(String(initialStock));

    setReason('restock');
    setNote('');
    setAdjustError('');
    setAdjustModalOpen(true);
  };

  const handleVariantSelectChange = (newVarId: string) => {
    setSelectedVariantId(newVarId);
    setAdjustError('');
    if (!selectedProduct) return;
    const stock = newVarId && Array.isArray(selectedProduct.variants)
      ? Math.max(0, Number(selectedProduct.variants.find((v) => v.id === newVarId)?.stockQuantity) || 0)
      : Math.max(0, Number(selectedProduct.stockQuantity) || 0);
    setExactQtyInput(String(stock));
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || adjusting) return;

    if (adjustMode === 'exact' && parsedExactQty === null) {
      setAdjustError('Please enter a valid non-negative target stock quantity.');
      return;
    }
    if (adjustMode === 'relative' && parsedChangeQty <= 0) {
      setAdjustError('Please enter a quantity greater than 0.');
      return;
    }

    if (effectiveDelta === 0) {
      setAdjustError(
        currentBaselineStock === 0 && requestedDelta < 0
          ? 'Stock is already at 0 and cannot be reduced further.'
          : 'No effective change in stock quantity was made.'
      );
      return;
    }

    if (Math.abs(effectiveDelta) > MAX_SINGLE_DELTA) {
      setAdjustError(`Single adjustment cannot exceed ±${MAX_SINGLE_DELTA.toLocaleString()} units.`);
      return;
    }

    if (selectedProductUsesVariantStocks && !selectedVariantId) {
      setAdjustError('Please select a specific variant to adjust variant stock.');
      return;
    }

    const prodId = selectedProduct.id;
    const prodName = selectedProduct.name;
    const varId = selectedProductUsesVariantStocks ? selectedVariantId || undefined : undefined;
    const adjustReason = reason;
    const adjustNote = note.trim() ? note.trim().slice(0, MAX_NOTE_LENGTH) : undefined;
    const targetLabel = selectedVariant ? `${prodName} (${selectedVariant.name})` : prodName;

    setAdjusting(true);
    setAdjustError('');
    try {
      const res = await adjustProductStock(
        prodId,
        effectiveDelta,
        varId,
        adjustReason,
        adjustNote
      );
      if (res && res.success) {
        if (res.movement) {
          setLedger((prev) => [res.movement!, ...prev.filter((m) => m.id !== res.movement!.id)]);
          setLedgerTotal((prev) => prev + 1);
        } else if (activeTab === 'ledger') {
          fetchLedger({ append: false, offset: 0 }).catch(() => { });
        }

        const appliedDelta = res.actualDelta ?? res.movement?.changeQty ?? effectiveDelta;
        const appliedTargetStock =
          res.newVariantStock !== undefined && res.newVariantStock !== null
            ? res.newVariantStock
            : res.product?.stockQuantity ?? resultingStock;

        if (showToast) {
          showToast(
            `Stock for ${targetLabel} updated to ${appliedTargetStock} (${appliedDelta > 0 ? '+' : ''}${appliedDelta})`,
            'success'
          );
        }
        setAdjustModalOpen(false);
      } else {
        const msg = res?.error || 'Failed to adjust stock. Please check permissions or try again.';
        setAdjustError(msg);
        if (showToast) showToast(msg, 'error');
      }
    } catch (err: any) {
      console.error('Failed to adjust stock:', err);
      const msg = err?.message || 'Error adjusting stock on server';
      setAdjustError(msg);
      if (showToast) showToast(msg, 'error');
    } finally {
      setAdjusting(false);
    }
  };

  // Stock KPI Metrics (respecting trackStock & allowBackorder & variant-level stocks)
  const totalStockCount = useMemo(() => {
    return (products || [])
      .filter((p) => !p.isDeleted)
      .reduce((acc, p) => acc + Math.max(0, Number(p.stockQuantity) || 0), 0);
  }, [products]);

  const lowStockCount = useMemo(() => {
    return (products || []).filter((p) => {
      if (p.isDeleted || p.trackStock === false || p.allowBackorder) return false;
      if (isProductOutOfStock(p)) return false;
      const qty = Math.max(0, Number(p.stockQuantity) || 0);
      return qty > 0 && qty <= (p.lowStockThreshold || 5);
    }).length;
  }, [products]);

  const outOfStockCount = useMemo(() => {
    return (products || []).filter((p) => !p.isDeleted && isProductOutOfStock(p)).length;
  }, [products]);

  // Filter products for overview table
  const filteredProducts = useMemo(() => {
    let list = (products || []).filter((p) => !p.isDeleted);
    if (filterStockStatus === 'low') {
      list = list.filter(
        (p) =>
          p.trackStock !== false &&
          !p.allowBackorder &&
          !isProductOutOfStock(p) &&
          Number(p.stockQuantity) > 0 &&
          Number(p.stockQuantity) <= (p.lowStockThreshold || 5)
      );
    } else if (filterStockStatus === 'out') {
      list = list.filter((p) => isProductOutOfStock(p));
    } else if (filterStockStatus === 'in') {
      list = list.filter(
        (p) =>
          p.trackStock === false ||
          Boolean(p.allowBackorder) ||
          (!isProductOutOfStock(p) && Number(p.stockQuantity) > (p.lowStockThreshold || 5))
      );
    }
    return list;
  }, [products, filterStockStatus]);

  // Enrich ledger entries with human-readable reasonLabel so table search matches labels like "Order Deduction"
  const enrichedLedger = useMemo<EnrichedStockMovement[]>(() => {
    return ledger.map((m) => ({
      ...m,
      reasonLabel: REASON_META[m.reason]?.label || m.reason,
    }));
  }, [ledger]);

  const handleExportOverviewCsv = useCallback(() => {
    if (!can('stock', 'export')) return;
    const headers = [
      'Product ID',
      'Product Name',
      'SKU',
      'Category',
      'Track Stock',
      'Allow Backorder',
      'Available Stock',
      'In Pending/Confirmed Orders',
      'Physical On-Hand',
      'Low Stock Threshold',
      'Status',
      'Variants Stock',
    ];
    const rows = filteredProducts.map((p) => {
      const qty = Math.max(0, Number(p.stockQuantity) || 0);
      const committed = committedStockMap.get(p.id) || 0;
      const onHand = qty + committed;
      const low = p.lowStockThreshold || 5;
      const untracked = p.trackStock === false;
      const out = isProductOutOfStock(p);
      const status = untracked
        ? 'Untracked'
        : out
          ? 'Out of Stock'
          : !p.allowBackorder && qty <= low
            ? 'Low Stock'
            : 'In Stock';
      const variants = getProductVariants(p);
      const variantSummary = hasVariantLevelStock(variants)
        ? variants.map((v) => `${v.name}: ${Math.max(0, Number(v.stockQuantity) || 0)}`).join(' | ')
        : '';

      return [
        p.id,
        p.name,
        p.sku || 'N/A',
        p.category || '',
        untracked ? 'No' : 'Yes',
        p.allowBackorder ? 'Yes' : 'No',
        qty,
        committed,
        onHand,
        low,
        status,
        variantSummary,
      ];
    });
    triggerCsvDownload('uniqdrop-inventory-overview.csv', headers, rows);
  }, [can, filteredProducts, committedStockMap]);

  const handleExportLedgerCsv = useCallback(() => {
    if (!can('stock', 'export')) return;
    const headers = [
      'Movement ID',
      'Date & Time (Asia/Dhaka)',
      'Product ID',
      'Product Name',
      'Variant',
      'Reason',
      'Quantity Change',
      'New Total Balance',
      'Actor / Staff',
      'Note',
    ];
    const rows = enrichedLedger.map((m) => [
      m.id,
      new Date(m.createdAt).toLocaleString('en-US', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      m.productId,
      m.productName,
      m.variantTitle || '',
      m.reasonLabel,
      m.changeQty > 0 ? `+${m.changeQty}` : String(m.changeQty),
      m.balanceQty,
      m.staffName || 'System',
      m.note || '',
    ]);
    triggerCsvDownload('uniqdrop-stock-ledger.csv', headers, rows);
  }, [can, enrichedLedger]);

  const overviewColumns: Column<Product>[] = [
    {
      key: 'name',
      header: 'Product & SKU',
      sortable: true,
      className: 'min-w-[240px]',
      render: (p) => {
        const imgUrl = p.images?.[0];
        const showFallback = !imgUrl || brokenImages[p.id];
        return (
          <div className="flex items-center gap-3">
            {showFallback ? (
              <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                <Package className="w-5 h-5" />
              </div>
            ) : (
              <img
                src={imgUrl}
                alt={p.name}
                onError={() => setBrokenImages((prev) => ({ ...prev, [p.id]: true }))}
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            )}
            <div>
              <div className="font-semibold text-slate-900 text-sm line-clamp-1">{p.name}</div>
              <div className="text-xs text-slate-500 mt-0.5">SKU: {p.sku || 'N/A'}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'category',
      header: 'Category',
      sortable: true,
      className: 'min-w-[130px] whitespace-nowrap',
      render: (p) => <span className="text-sm font-semibold text-slate-700">{p.category}</span>,
    },
    {
      key: 'stockQuantity',
      header: 'Stock Status',
      sortable: true,
      className: 'min-w-[220px] whitespace-nowrap',
      render: (p) => {
        const available = Math.max(0, Number(p.stockQuantity) || 0);
        const low = p.lowStockThreshold || 5;
        const committed = committedStockMap.get(p.id) || 0;
        const onHand = available + committed;
        const untracked = p.trackStock === false;
        const outOfStock = isProductOutOfStock(p);

        const variants = getProductVariants(p);
        const usesVariantStocks = hasVariantLevelStock(variants);
        const outVariantCount = usesVariantStocks
          ? variants.filter((v) => (Number(v.stockQuantity) || 0) <= 0).length
          : 0;
        const lowVariantCount = usesVariantStocks
          ? variants.filter((v) => {
            const vQty = Number(v.stockQuantity) || 0;
            return vQty > 0 && vQty <= low;
          }).length
          : 0;

        let badgeVariant: BadgeVariant = 'success';
        let label = `${available} In Stock`;

        if (untracked) {
          badgeVariant = 'neutral';
          label = `Untracked (${available})`;
        } else if (outOfStock) {
          badgeVariant = 'danger';
          label = 'Out of Stock';
        } else if (!p.allowBackorder && available <= low) {
          badgeVariant = 'warning';
          label = `Low Stock (${available} left)`;
        }

        return (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <AdminBadge variant={badgeVariant} dot>
                {label}
              </AdminBadge>
              {p.allowBackorder && !untracked && (
                <AdminBadge variant="info" size="sm">
                  Backorder
                </AdminBadge>
              )}
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-2">
              <span>
                In Orders: <b className="text-amber-600">{committed}</b>
              </span>
              <span>•</span>
              <span>
                On Hand: <b className="text-slate-700">{onHand}</b>
              </span>
            </div>
            {usesVariantStocks && (
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <span className="font-medium text-purple-600">{variants.length} variants</span>
                {!untracked && !p.allowBackorder && (outVariantCount > 0 || lowVariantCount > 0) && (
                  <span className="text-rose-600 font-semibold">
                    (
                    {[
                      outVariantCount > 0 ? `${outVariantCount} out` : '',
                      lowVariantCount > 0 ? `${lowVariantCount} low` : '',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    )
                  </span>
                )}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Quick Adjust',
      className: 'min-w-[140px] whitespace-nowrap',
      render: (p) =>
        canAdjustStock ? (
          <button
            type="button"
            onClick={() => handleOpenAdjustModal(p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 border border-slate-200 hover:border-purple-200 active:scale-[0.98] transition-all cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            Adjust Stock
          </button>
        ) : (
          <span className="text-xs text-slate-400">View Only</span>
        ),
    },
  ];

  const ledgerColumns: Column<EnrichedStockMovement>[] = [
    {
      key: 'createdAt',
      header: 'Date & Time',
      sortable: true,
      className: 'min-w-[140px] whitespace-nowrap',
      render: (m) => (
        <div className="text-xs font-medium text-slate-600">
          {new Date(m.createdAt).toLocaleString('en-US', {
            timeZone: 'Asia/Dhaka',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </div>
      ),
    },
    {
      key: 'productName',
      header: 'Product / Item',
      sortable: true,
      className: 'min-w-[220px]',
      render: (m) => (
        <div>
          <div className="font-semibold text-slate-900 text-xs line-clamp-1">{m.productName}</div>
          {m.variantTitle && (
            <div className="text-[11px] text-purple-600 font-medium">Variant: {m.variantTitle}</div>
          )}
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      className: 'min-w-[170px] whitespace-nowrap',
      render: (m) => {
        const r = REASON_META[m.reason] || { label: m.reason, variant: 'neutral' as BadgeVariant };
        return <AdminBadge variant={r.variant}>{r.label}</AdminBadge>;
      },
    },
    {
      key: 'changeQty',
      header: 'Quantity Change',
      sortable: true,
      className: 'min-w-[130px] whitespace-nowrap',
      render: (m) => {
        const isPos = m.changeQty > 0;
        return (
          <span className={`text-xs font-bold ${isPos ? 'text-emerald-600' : 'text-rose-600'}`}>
            {isPos ? `+${m.changeQty}` : m.changeQty}
          </span>
        );
      },
    },
    {
      key: 'balanceQty',
      header: 'New Total Balance',
      sortable: true,
      className: 'min-w-[130px] whitespace-nowrap',
      render: (m) => <span className="text-xs font-bold text-slate-800">{m.balanceQty} units</span>,
    },
    {
      key: 'staffName',
      header: 'Actor / Staff',
      className: 'min-w-[120px] whitespace-nowrap',
      render: (m) => (
        <span className="text-xs text-slate-600 font-medium">{m.staffName || 'System'}</span>
      ),
    },
    {
      key: 'note',
      header: 'Note',
      className: 'min-w-[160px]',
      render: (m) => (
        <span className="text-xs text-slate-500 line-clamp-2">{m.note || '—'}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-2xs">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Stock & Inventory
              </h1>
            </div>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${activeTab === 'overview'
              ? 'bg-white text-purple-700 border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Stock Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${activeTab === 'ledger'
              ? 'bg-white text-purple-700 border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Movement Ledger
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <AdminStatCard
          title="Total Available Units"
          value={totalStockCount}
          icon={Boxes}
          color="blue"
        />
        <AdminStatCard
          title="Low Stock Alert"
          value={lowStockCount}
          icon={AlertTriangle}
          color="amber"
        />
        <AdminStatCard
          title="Out of Stock Items"
          value={outOfStockCount}
          icon={XCircle}
          color="rose"
        />
      </div>

      {/* Tab: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <AdminDataTable
            data={filteredProducts}
            columns={overviewColumns}
            keyExtractor={(p) => p.id}
            searchPlaceholder="Search product by title, SKU, brand, or category..."
            searchableFields={['name', 'sku', 'category', 'brand']}
            exportFileName="uniqdrop-inventory-overview"
            onExportCsv={handleExportOverviewCsv}
            canExport={can('stock', 'export')}
            tableClassName="min-w-[820px]"
            selectable={false}
            filters={
              <>
                <span className="font-semibold text-slate-500 mr-0.5 flex items-center gap-1 text-xs sm:text-sm shrink-0">
                  <Filter className="w-3.5 h-3.5 text-slate-400" /> Filter Stock:
                </span>
                <button
                  type="button"
                  onClick={() => setFilterStockStatus('all')}
                  className={`px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 shrink-0 ${filterStockStatus === 'all'
                    ? 'bg-blue-600 text-white font-semibold border border-blue-600'
                    : 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  All Items
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStockStatus('low')}
                  className={`px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 shrink-0 ${filterStockStatus === 'low'
                    ? 'bg-blue-600 text-white font-semibold border border-blue-600'
                    : 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  Low Stock ({lowStockCount})
                </button>

                {/* Break row specifically on mobile (< lg) so Row 2 contains Out of Stock, Well Stocked and Export */}
                <div className="w-full h-0 basis-full lg:hidden" />

                <button
                  type="button"
                  onClick={() => setFilterStockStatus('out')}
                  className={`px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 shrink-0 ${filterStockStatus === 'out'
                    ? 'bg-blue-600 text-white font-semibold border border-blue-600'
                    : 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  Out of Stock ({outOfStockCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStockStatus('in')}
                  className={`px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 shrink-0 ${filterStockStatus === 'in'
                    ? 'bg-blue-600 text-white font-semibold border border-blue-600'
                    : 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  Well Stocked
                </button>
              </>
            }
          />
        </div>
      )}

      {/* Tab: Movement Ledger */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 leading-snug">
                <History className="w-4 h-4 text-purple-600 shrink-0" />
                <span>
                  <span className="block sm:inline">Audit Trail &</span>{' '}
                  <span className="block sm:inline">Stock History</span>
                </span>
              </h3>
              {ledgerTotal > 0 && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Loaded {ledger.length} of {ledgerTotal} total movement records
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <select
                value={ledgerReasonFilter}
                onChange={(e) => setLedgerReasonFilter(e.target.value)}
                aria-label="Filter ledger by reason"
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
              >
                <option value="all">All Reasons</option>
                <option value="restock">Stock In (Restock)</option>
                <option value="manual_adjustment">Manual Adjustment</option>
                <option value="order_placed">Order Deduction</option>
                <option value="order_cancelled">Order Restored</option>
                <option value="damaged">Damaged / Expired</option>
                <option value="return">Customer Return</option>
              </select>
              <button
                type="button"
                onClick={() => fetchLedger({ append: false, offset: 0 })}
                disabled={loadingLedger}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingLedger ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {ledgerError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-700 font-medium">
              <span>{ledgerError}</span>
              <button
                type="button"
                onClick={() => fetchLedger({ append: false, offset: 0 })}
                className="px-3 py-1 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold text-xs cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <AdminDataTable
            data={enrichedLedger}
            columns={ledgerColumns}
            keyExtractor={(m) => m.id}
            searchPlaceholder="Search events by product, variant, actor, reason, or note..."
            searchableFields={['productName', 'variantTitle', 'staffName', 'reason', 'reasonLabel', 'note']}
            exportFileName="uniqdrop-stock-ledger"
            onExportCsv={handleExportLedgerCsv}
            canExport={can('stock', 'export')}
            isLoading={loadingLedger}
            emptyMessage={ledgerError ? 'Unable to load stock movements.' : 'No stock movements recorded yet.'}
            tableClassName="min-w-[920px]"
            selectable={false}
          />

          {ledgerHasMore && !loadingLedger && (
            <div className="flex justify-center">
              <button
                type="button"
                disabled={loadingMoreLedger}
                onClick={() => fetchLedger({ append: true, offset: ledger.length })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs transition-all cursor-pointer disabled:opacity-60"
              >
                {loadingMoreLedger && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  Load Older Movements ({ledgerTotal - ledger.length} remaining)
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manual Stock Adjustment Modal */}
      <AdminModal
        isOpen={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        title={`Adjust Stock: ${selectedProduct?.name || ''}`}
        maxWidth="lg"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-5">
          {adjustError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold">
              {adjustError}
            </div>
          )}

          {/* Current Stock Banner */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-purple-50/70 border border-purple-200/80 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-sm text-purple-700 font-semibold">
                {selectedVariant ? `Available Stock (${selectedVariant.name})` : 'Current Available Stock'}
              </div>
              <div className="text-2xl font-bold text-purple-950 mt-0.5">
                {currentBaselineStock} <span className="text-sm font-semibold">units</span>
              </div>
            </div>
            <div className="text-right text-xs text-slate-600 space-y-0.5">
              <div>
                In Orders:{' '}
                <b className="text-amber-600">
                  {committedStockMap.get(
                    selectedVariant ? `${selectedProduct?.id}_${selectedVariant.id}` : selectedProduct?.id || ''
                  ) || 0}
                </b>
              </div>
              <div>
                Low threshold: <b>{selectedProduct?.lowStockThreshold || 5}</b>
              </div>
              {selectedVariant && (
                <div className="text-[11px] text-slate-500">
                  Total product stock: <b>{selectedProduct?.stockQuantity || 0}</b>
                </div>
              )}
            </div>
          </div>

          {/* Variant selection ONLY when product tracks variant-level stock */}
          {selectedProductUsesVariantStocks && selectedProductVariants.length > 0 && (
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                Select Variant to Adjust *
              </label>
              <select
                value={selectedVariantId}
                onChange={(e) => handleVariantSelectChange(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs transition-all cursor-pointer"
              >
                {selectedProductVariants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (Available: {Math.max(0, Number(v.stockQuantity) || 0)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {!selectedProductUsesVariantStocks && selectedProductVariants.length > 0 && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              This product shares base-level inventory across all {selectedProductVariants.length} variants. Adjustments apply to the product total.
            </div>
          )}

          {/* Adjustment Mode Selection */}
          <div>
            <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">Adjustment Method</label>
            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAdjustMode('relative');
                  setAdjustError('');
                }}
                className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${adjustMode === 'relative'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                ± Add / Reduce Units
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdjustMode('exact');
                  setExactQtyInput(String(currentBaselineStock));
                  setAdjustError('');
                }}
                className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${adjustMode === 'exact'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Set New Total Quantity
              </button>
            </div>
          </div>

          {/* Relative Mode: Direction + Quantity */}
          {adjustMode === 'relative' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">Direction</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddition(true);
                      setAdjustError('');
                      if (reason === 'damaged') setReason('restock');
                    }}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs sm:text-sm font-medium cursor-pointer transition-all active:scale-[0.98] ${isAddition
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600'
                      : 'border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                  >
                    <Plus className="w-4 h-4 text-emerald-600" />
                    Add Stock (+ Restock)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddition(false);
                      setAdjustError('');
                      if (reason === 'restock') setReason('manual_adjustment');
                    }}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs sm:text-sm font-medium cursor-pointer transition-all active:scale-[0.98] ${!isAddition
                      ? 'border-rose-600 bg-rose-50 text-rose-800 ring-1 ring-rose-600'
                      : 'border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                  >
                    <Minus className="w-4 h-4 text-rose-600" />
                    Reduce Stock (- Loss / Damage)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Number of Units to {isAddition ? 'ADD (+)' : 'REDUCE (-)'} *
                </label>
                <input
                  type="number"
                  min={1}
                  max={MAX_SINGLE_DELTA}
                  step={1}
                  required
                  value={changeQtyInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^\d+$/.test(val)) {
                      setChangeQtyInput(val);
                      setAdjustError('');
                    }
                  }}
                  placeholder="e.g. 10"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs transition-all"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                New Target Stock Quantity (Set exactly to) *
              </label>
              <input
                type="number"
                min={0}
                max={MAX_SINGLE_DELTA * 10}
                step={1}
                required
                value={exactQtyInput}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '' || /^\d+$/.test(val)) {
                    setExactQtyInput(val);
                    setAdjustError('');
                  }
                }}
                placeholder="e.g. 50"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs transition-all"
              />
              <span className="text-[11px] sm:text-xs text-slate-500 mt-1 block">
                Enter your physical available count directly. The system will compute the exact adjustment delta.
              </span>
            </div>
          )}

          {/* Real-time Visual Before / After Preview Card */}
          <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm flex-wrap">
                <span className="text-slate-500 font-medium">
                  Current: <b className="text-slate-800 font-bold">{currentBaselineStock}</b>
                </span>
                <span className="text-slate-400">→</span>
                <span
                  className={`font-semibold px-1.5 py-0.5 rounded text-[11px] sm:text-xs ${effectiveDelta > 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : effectiveDelta < 0
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-200 text-slate-700'
                    }`}
                >
                  {effectiveDelta > 0 ? `+${effectiveDelta}` : effectiveDelta} units
                </span>
                <span className="text-slate-400">→</span>
                <span className="text-slate-500 font-medium">New Result:</span>
              </div>
              <div className="text-base font-bold text-blue-700 shrink-0">
                {resultingStock} <span className="text-xs font-semibold text-slate-500">units</span>
              </div>
            </div>
            {selectedVariant && (
              <div className="text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-200/70 pt-1.5">
                <span>Updated total product stock across all variants:</span>
                <b className="text-slate-700">{resultingProductTotalStock} units</b>
              </div>
            )}
            {requestedDelta < 0 && effectiveDelta !== requestedDelta && (
              <div className="text-[11px] text-amber-700 font-medium">
                {effectiveDelta === 0
                  ? 'Stock is already at 0 — cannot reduce below 0.'
                  : `Reduction clamped at 0 (effective change: ${effectiveDelta} units).`}
              </div>
            )}
          </div>

          {/* Reason & Internal Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">Reason Code *</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as StockMovement['reason'])}
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs transition-all cursor-pointer"
              >
                <option value="restock">Restock / New Shipment</option>
                <option value="manual_adjustment">Inventory Audit Correction</option>
                <option value="damaged">Damaged / Expired</option>
                <option value="return">Customer Return Restock</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs sm:text-sm font-semibold text-slate-700">Internal Note</label>
                <span className="text-[11px] text-slate-400">
                  {note.length}/{MAX_NOTE_LENGTH}
                </span>
              </div>
              <input
                type="text"
                maxLength={MAX_NOTE_LENGTH}
                placeholder="e.g. Shipment invoice #4928"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 shadow-xs transition-all"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAdjustModalOpen(false)}
              className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={adjusting || effectiveDelta === 0}
              className={`px-5 py-2.5 rounded-xl text-white font-semibold text-sm transition-all flex items-center gap-2 ${effectiveDelta === 0 || adjusting
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 active:scale-[0.98] cursor-pointer'
                }`}
            >
              {adjusting && <Loader2 className="w-4 h-4 animate-spin" />}
              Apply Adjustment ({resultingStock} Units)
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
