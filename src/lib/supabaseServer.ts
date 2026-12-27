import { createClient } from '@supabase/supabase-js';
import { Product, Category, Banner, Coupon, Order, Review, CustomerReviewImage, Customer, StoreSettings, ProductAttribute, ShippingZone, StockMovement, AbandonedCheckout, BlockedCustomer, PaymentSettings, CourierSettings, CourierConsignment, PaymentTransaction, AboutPageSettings, ContactMessage, Expense, SmsLogEntry, EmailLogEntry, GuardSettings, BlockedIp, BlockedDevice, BlockedPhone, FraudLog, DEFAULT_GUARD_SETTINGS, LiveChatSettings, DEFAULT_LIVE_CHAT_SETTINGS, WelcomePopupSettings, DEFAULT_WELCOME_POPUP_SETTINGS } from '../types';
import { DEFAULT_ABOUT_PAGE } from '../data/initialData';
import { normalizeAboutPage, pickStoredAboutPage } from '../utils/aboutPageValidation';
import { sanitizeLegalPoliciesForRead } from '../utils/legalPoliciesValidation';
import { compareExpensesByDateDesc } from '../utils/expenseValidation';
import {
  ABANDONED_MAX_STORED_RECORDS,
  compareAbandonedByDateDesc,
} from '../utils/abandonedCheckoutValidation';
import { compareCustomerReviewsByOrder } from '../utils/reviewValidation';

// Server-side Supabase client using server-only service role key (or fallback to anon key)
let supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
let supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = () => {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || supabaseUrl;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || supabaseKey;
  return Boolean(url && key);
};

export let supabaseServer = isSupabaseConfigured()
  ? createClient(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || supabaseUrl,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || supabaseKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  )
  : null;

export function getSupabaseServerClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || supabaseUrl;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || supabaseKey;
  if (!supabaseServer && url && key) {
    supabaseServer = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return supabaseServer;
}

export function updateSupabaseClient(url: string, key: string) {
  supabaseUrl = url;
  supabaseKey = key;
  process.env.SUPABASE_URL = url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = key;
  if (url && key) {
    supabaseServer = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
}

let cachedSupabaseHealth: {
  checkedAt: number;
  result: { configured: boolean; connected: boolean; latencyMs: number | null };
} | null = null;

export async function pingSupabaseHealth(forceRefresh = false): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs: number | null;
}> {
  if (!forceRefresh && cachedSupabaseHealth && Date.now() - cachedSupabaseHealth.checkedAt < 5000) {
    return cachedSupabaseHealth.result;
  }
  const configured = isSupabaseConfigured();
  const client = getSupabaseServerClient();
  if (!configured || !client) {
    const res = { configured: false, connected: false, latencyMs: null };
    cachedSupabaseHealth = { checkedAt: Date.now(), result: res };
    return res;
  }
  const start = Date.now();
  try {
    const { error } = await client.from('store_settings').select('id').limit(1);
    const latencyMs = Date.now() - start;
    const res = error
      ? { configured: true, connected: false, latencyMs }
      : { configured: true, connected: true, latencyMs };
    cachedSupabaseHealth = { checkedAt: Date.now(), result: res };
    return res;
  } catch {
    const res = { configured: true, connected: false, latencyMs: Date.now() - start };
    cachedSupabaseHealth = { checkedAt: Date.now(), result: res };
    return res;
  }
}

export const sortProductsDesc = (list: any[]): any[] => {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : (a?.display_order !== undefined && a?.display_order !== null ? Number(a.display_order) : Infinity);
    const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : (b?.display_order !== undefined && b?.display_order !== null ? Number(b.display_order) : Infinity);
    if (orderA !== orderB) return orderA - orderB;

    const timeA = a?.createdAt || a?.created_at ? new Date(a.createdAt || a.created_at).getTime() : 0;
    const timeB = b?.createdAt || b?.created_at ? new Date(b.createdAt || b.created_at).getTime() : 0;
    if (timeA !== timeB) return timeB - timeA;

    const getNum = (idStr: string) => {
      const match = (idStr || '').match(/\d+/);
      return match ? parseInt(match[0], 10) : 0;
    };
    const numA = getNum(a?.id || '');
    const numB = getNum(b?.id || '');
    if (numA !== numB) return numB - numA;

    return (b?.id || '').localeCompare(a?.id || '');
  });
};

export const sortCategoriesByOrder = <T extends { id: string; name?: string; displayOrder?: number | null; display_order?: number | null }>(
  cats: T[]
): T[] => {
  return [...cats].sort((a, b) => {
    const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : (a?.display_order !== undefined && a?.display_order !== null ? Number(a.display_order) : Infinity);
    const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : (b?.display_order !== undefined && b?.display_order !== null ? Number(b.display_order) : Infinity);
    if (orderA !== orderB) return orderA - orderB;
    return (a?.name || '').localeCompare(b?.name || '');
  });
};

export const normalizeCategoryDisplayOrders = <T extends { id: string; name?: string; displayOrder?: number | null; display_order?: number | null; isDeleted?: boolean }>(
  categories: T[]
): T[] => {
  if (!Array.isArray(categories) || categories.length === 0) return categories;
  const activeCategories = categories
    .filter((c) => c && !c.isDeleted)
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : (a?.display_order !== undefined && a?.display_order !== null ? Number(a.display_order) : Infinity);
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : (b?.display_order !== undefined && b?.display_order !== null ? Number(b.display_order) : Infinity);
      if (orderA !== orderB) return orderA - orderB;
      return (a?.name || '').localeCompare(b?.name || '');
    });

  const orderMap = new Map<string, number>();
  activeCategories.forEach((c, idx) => {
    orderMap.set(c.id, idx + 1);
  });

  const updatedList = categories.map((c) => {
    if (orderMap.has(c.id)) {
      const newOrder = orderMap.get(c.id)!;
      return {
        ...c,
        displayOrder: newOrder,
        ...(c.display_order !== undefined ? { display_order: newOrder } : {}),
      };
    }
    return c;
  });

  return sortCategoriesByOrder(updatedList);
};

export const reorderCategoryListByTargetOrder = <T extends { id: string; slug?: string; name?: string; displayOrder?: number | null; display_order?: number | null; isDeleted?: boolean }>(
  categories: T[],
  targetItemOrId: T | string,
  targetOrder: number
): T[] => {
  if (!Array.isArray(categories)) return [];

  const targetId = typeof targetItemOrId === 'string' ? targetItemOrId : targetItemOrId.id;
  let targetItem: T | undefined = typeof targetItemOrId === 'object' ? { ...targetItemOrId } : undefined;

  if (!targetItem) {
    const found = categories.find((c) => c.id === targetId || (targetId && (c as any).slug === targetId));
    if (found) {
      targetItem = { ...found };
    }
  }

  if (!targetItem) return categories;

  const otherActive = categories
    .filter((c) => c && !c.isDeleted && c.id !== targetItem!.id)
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : ((a as any)?.display_order !== undefined && (a as any)?.display_order !== null ? Number((a as any).display_order) : Infinity);
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : ((b as any)?.display_order !== undefined && (b as any)?.display_order !== null ? Number((b as any).display_order) : Infinity);
      if (orderA !== orderB) return orderA - orderB;
      return (a?.name || '').localeCompare(b?.name || '');
    });

  const targetPos = Math.max(1, Math.round(Number(targetOrder) || 1));
  const insertIndex = Math.min(Math.max(0, targetPos - 1), otherActive.length);

  otherActive.splice(insertIndex, 0, targetItem);

  const reorderedActive = otherActive.map((c, idx) => {
    const newOrd = idx + 1;
    return {
      ...c,
      displayOrder: newOrd,
      ...((c as any).display_order !== undefined ? { display_order: newOrd } : {}),
    };
  });

  const deletedCats = categories.filter((c) => c && c.isDeleted);
  return [...reorderedActive, ...deletedCats];
};

export const normalizeProductDisplayOrders = <T extends { id: string; displayOrder?: number | null; display_order?: number | null; isDeleted?: boolean; createdAt?: string; created_at?: string }>(
  products: T[]
): T[] => {
  if (!Array.isArray(products) || products.length === 0) return products;
  const activeProducts = products
    .filter((p) => p && !p.isDeleted)
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : (a?.display_order !== undefined && a?.display_order !== null ? Number(a.display_order) : Infinity);
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : (b?.display_order !== undefined && b?.display_order !== null ? Number(b.display_order) : Infinity);
      if (orderA !== orderB) return orderA - orderB;
      const dateStrA = a?.createdAt || a?.created_at;
      const timeA = dateStrA ? new Date(dateStrA).getTime() : 0;
      const dateStrB = b?.createdAt || b?.created_at;
      const timeB = dateStrB ? new Date(dateStrB).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return (b?.id || '').localeCompare(a?.id || '');
    });

  const orderMap = new Map<string, number>();
  activeProducts.forEach((p, idx) => {
    orderMap.set(p.id, idx + 1);
  });

  const updatedList = products.map((p) => {
    if (orderMap.has(p.id)) {
      const newOrder = orderMap.get(p.id)!;
      return {
        ...p,
        displayOrder: newOrder,
        ...(p.display_order !== undefined ? { display_order: newOrder } : {}),
      };
    }
    return p;
  });

  return sortProductsDesc(updatedList);
};

export const reorderProductListByTargetOrder = <T extends { id: string; displayOrder?: number | null; display_order?: number | null; isDeleted?: boolean; createdAt?: string; created_at?: string }>(
  products: T[],
  targetItemOrId: T | string,
  targetOrder: number
): T[] => {
  if (!Array.isArray(products)) return [];

  const targetId = typeof targetItemOrId === 'string' ? targetItemOrId : targetItemOrId.id;
  let targetItem: T | undefined = typeof targetItemOrId === 'object' ? { ...targetItemOrId } : undefined;

  const activeProducts = products
    .filter((p) => p && !p.isDeleted && p.id !== targetId)
    .map((p) => ({ ...p }))
    .sort((a, b) => {
      const orderA = a?.displayOrder !== undefined && a?.displayOrder !== null ? Number(a.displayOrder) : (a?.display_order !== undefined && a?.display_order !== null ? Number(a.display_order) : Infinity);
      const orderB = b?.displayOrder !== undefined && b?.displayOrder !== null ? Number(b.displayOrder) : (b?.display_order !== undefined && b?.display_order !== null ? Number(b.display_order) : Infinity);
      if (orderA !== orderB) return orderA - orderB;
      const dateStrA = a?.createdAt || a?.created_at;
      const timeA = dateStrA ? new Date(dateStrA).getTime() : 0;
      const dateStrB = b?.createdAt || b?.created_at;
      const timeB = dateStrB ? new Date(dateStrB).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return (b?.id || '').localeCompare(a?.id || '');
    });

  if (!targetItem) {
    const found = products.find((p) => p.id === targetId);
    if (found) {
      targetItem = { ...found };
    }
  }

  if (!targetItem) return products;

  const targetPos = Math.max(1, Math.round(Number(targetOrder) || 1));
  const insertIndex = Math.min(Math.max(0, targetPos - 1), activeProducts.length);

  activeProducts.splice(insertIndex, 0, targetItem);

  const orderMap = new Map<string, number>();
  activeProducts.forEach((p, idx) => {
    orderMap.set(p.id, idx + 1);
  });

  const fullList = products
    .filter((p) => p.id !== targetId)
    .map((p) => {
      if (orderMap.has(p.id)) {
        const newOrder = orderMap.get(p.id)!;
        return {
          ...p,
          displayOrder: newOrder,
          ...(p.display_order !== undefined ? { display_order: newOrder } : {}),
        };
      }
      return p;
    });

  const finalTargetOrder = orderMap.get(targetId) || insertIndex + 1;
  targetItem.displayOrder = finalTargetOrder;
  if ((targetItem as any).display_order !== undefined) {
    (targetItem as any).display_order = finalTargetOrder;
  }
  fullList.push(targetItem);

  return sortProductsDesc(fullList);
};

/**
 * Executes async query factories with a strict concurrency cap so we never burst
 * Supabase PostgREST's connection pool (prevents PGRST003 / 504 pool exhaustion).
 */
export async function runWithConcurrencyLimit<T>(
  tasks: Array<() => Promise<T>>,
  concurrency = 4
): Promise<T[]> {
  const limit = Math.max(1, Math.min(concurrency, tasks.length || 1));
  const results = new Array<T>(tasks.length);
  let nextIndex = 0;

  const worker = async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= tasks.length) break;
      results[idx] = await tasks[idx]();
    }
  };

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

function isPoolOrTimeoutError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST003' ||
    msg.includes('connection pool') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('504') ||
    msg.includes('fetch failed')
  );
}

/**
 * Fetches all rows from a Supabase table in 1,000-row pages so PostgREST's
 * default db-max-rows (1,000) never silently truncates orders, expenses, products, or reviews.
 */
async function fetchAllRowsPaginated(
  client: any,
  table: string,
  options?: {
    orderBy?: string;
    ascending?: boolean;
    nullsFirst?: boolean;
    neqDeleted?: boolean;
    maxRows?: number;
  }
): Promise<{ data: any[] | null; error: any }> {
  const pageSize = 1000;
  const maxRows = options?.maxRows ?? 50_000;
  const collected: any[] = [];
  let offset = 0;

  while (offset < maxRows) {
    let query = client.from(table).select('*');
    if (options?.neqDeleted) {
      query = query.neq('is_deleted', true);
    }
    if (options?.orderBy) {
      query = query.order(options.orderBy, {
        ascending: options.ascending ?? false,
        ...(options.nullsFirst !== undefined ? { nullsFirst: options.nullsFirst } : {}),
      });
    }
    query = query.range(offset, offset + pageSize - 1);

    const { data, error } = await query;
    if (error) {
      // Never return a silently truncated partial slice on mid-pagination error (ORD-11)
      return { data: null, error };
    }
    const batch = Array.isArray(data) ? data : [];
    collected.push(...batch);
    if (batch.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  return { data: collected, error: null };
}

/**
 * Lightweight 2-table loader for build-time sitemap generation (only products & categories,
 * never pulls all 31 tables or exhausts PostgREST connection pool during builds).
 */
export async function loadSitemapDataFromSupabase(): Promise<{
  products: Array<Pick<Product, 'id' | 'slug' | 'name' | 'isDeleted' | 'productStatus'>>;
  categories: Array<Pick<Category, 'id' | 'slug' | 'name' | 'subcategories' | 'isDeleted'>>;
} | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;

  try {
    const [prodRes, catRes] = await runWithConcurrencyLimit<any>(
      [
        async () =>
          client
            .from('products')
            .select('id, slug, name, is_deleted, product_status')
            .neq('is_deleted', true),
        async () =>
          client
            .from('categories')
            .select('id, slug, name, subcategories, is_deleted')
            .neq('is_deleted', true),
      ],
      2
    );

    if (prodRes?.error) {
      console.warn('Supabase sitemap products warning:', prodRes.error.message);
    }
    if (catRes?.error) {
      console.warn('Supabase sitemap categories warning:', catRes.error.message);
    }
    if (prodRes?.error && catRes?.error) return null;

    const products = Array.isArray(prodRes?.data)
      ? prodRes.data
        .filter((p: any) => p && !p.is_deleted && (p.product_status || 'active') === 'active')
        .map((p: any) => ({
          id: p.id,
          slug: p.slug || '',
          name: p.name || '',
          isDeleted: false,
          productStatus: p.product_status || 'active',
        }))
      : [];

    const categories = Array.isArray(catRes?.data)
      ? catRes.data
        .filter((c: any) => c && !c.is_deleted)
        .map((c: any) => ({
          id: c.id,
          slug: c.slug || '',
          name: c.name || '',
          subcategories: Array.isArray(c.subcategories) ? c.subcategories : [],
          isDeleted: false,
        }))
      : [];

    return { products, categories };
  } catch (err: any) {
    console.warn('Supabase sitemap loader error:', err?.message || err);
    return null;
  }
}

export interface CoreStorefrontSupabaseSnapshot {
  products: any[] | null;
  categories: any[] | null;
  banners: any[] | null;
  settings: any | null;
  shippingZones: any[] | null;
  customerReviews: any[] | null;
  welcomePopup: any;
}

export async function loadDataFromSupabase(
  existingDb?: any,
  options?: {
    onCoreLoaded?: (core: CoreStorefrontSupabaseSnapshot) => void;
  }
) {
  const client = getSupabaseServerClient();
  if (!client) return null;

  try {
    // Stage 1: Fetch core storefront tables first (max 4 concurrent queries) so storefront can serve
    // 100% real logo, banners, products, categories, reviews & settings within ~0.5-1.5s of wake-up
    const [
      { data: products, error: pErr },
      { data: categories, error: cErr },
      { data: banners, error: bErr },
      { data: settings, error: sErr },
      { data: shippingZonesData, error: szErr },
      { data: customerReviews, error: crErr },
      { data: welcomePopupData, error: wpErr },
    ] = await runWithConcurrencyLimit<any>(
      [
        async () => fetchAllRowsPaginated(client, 'products', { orderBy: 'display_order', ascending: true, nullsFirst: false }),
        async () => client.from('categories').select('*').order('display_order', { ascending: true }),
        async () => client.from('banners').select('*').neq('is_deleted', true).order('display_order', { ascending: true }),
        async () => client.from('store_settings').select('*').limit(1).maybeSingle(),
        async () => client.from('shipping_zones').select('*').order('display_order', { ascending: true }),
        async () => client.from('customer_reviews').select('*').order('display_order', { ascending: true }).order('created_at', { ascending: true }),
        async () => client.from('welcome_popups').select('*').limit(1).maybeSingle(),
      ],
      4
    );

    if (pErr) console.warn('Supabase fetch products warning:', pErr.message);
    if (cErr) console.warn('Supabase fetch categories warning:', cErr.message);

    // If PostgREST pool/connectivity is down on the core batch, abort early instead of firing 24 more doomed queries
    const coreErrors = [pErr, cErr, bErr, sErr].filter(Boolean);
    if (
      coreErrors.length >= 2 &&
      coreErrors.every((e) => isPoolOrTimeoutError(e))
    ) {
      const firstMsg = coreErrors[0]?.message || 'Supabase PostgREST pool timeout';
      console.warn(`⚠️ Aborting remaining Supabase sync queries due to pool/connectivity timeout: ${firstMsg}`);
      return {
        products: null,
        categories: null,
        banners: null,
        coupons: null,
        orders: null,
        reviews: null,
        customerReviews: null,
        customers: null,
        settings: null,
        _meta: {
          hadCoreErrors: true,
          firstError: firstMsg,
        },
      } as any;
    }

    const localCategoriesMap = new Map<string, any>(
      (existingDb?.categories || []).map((c: any) => [c.id, c])
    );
    const localProductsMap = new Map<string, any>(
      (existingDb?.products || []).map((p: any) => [p.id, p])
    );

    const mappedProductsRaw = !pErr && Array.isArray(products)
      ? products.map((p: any) => {
        const localP = localProductsMap.get(p.id);
        const resolvedVariants = Array.isArray(p.variants)
          ? p.variants
          : (Array.isArray(p.variations) ? p.variations : (Array.isArray(localP?.variants) ? localP.variants : []));
        const resolvedAttributes = Array.isArray(p.attributes)
          ? p.attributes
          : (Array.isArray(localP?.attributes) ? localP.attributes : []);
        const isFree = Boolean(
          (Array.isArray(p.tags) && p.tags.includes('free-delivery')) ||
          p.is_free_delivery ||
          p.isFreeDelivery
        );
        const resolvedTags = Array.isArray(p.tags) ? p.tags : (localP?.tags || []);
        const resolvedSeoKeywords = Array.isArray(p.seo_keywords)
          ? p.seo_keywords
          : (Array.isArray(p.seoKeywords) ? p.seoKeywords : (localP?.seoKeywords || []));

        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          category: p.category,
          subcategory: p.subcategory || localP?.subcategory || undefined,
          brand: p.brand || localP?.brand || undefined,
          sku: p.sku,
          regularPrice: Number(p.regular_price) || Number(p.regularPrice) || 0,
          salePrice: Number(p.sale_price) || Number(p.salePrice) || 0,
          costPrice:
            p.cost_price !== undefined && p.cost_price !== null && p.cost_price !== '' && Number.isFinite(Number(p.cost_price))
              ? Number(p.cost_price)
              : (localP?.costPrice !== undefined && localP?.costPrice !== null && Number.isFinite(Number(localP.costPrice))
                ? Number(localP.costPrice)
                : undefined),
          discountPercentage: p.discount_percentage !== undefined ? Number(p.discount_percentage) : (localP?.discountPercentage || 0),
          stockQuantity: p.stock_quantity !== undefined && p.stock_quantity !== null ? Number(p.stock_quantity) : (localP?.stockQuantity !== undefined ? Number(localP.stockQuantity) : 0),
          lowStockThreshold:
            p.low_stock_threshold !== undefined && p.low_stock_threshold !== null && Number.isFinite(Number(p.low_stock_threshold))
              ? Number(p.low_stock_threshold)
              : (localP?.lowStockThreshold !== undefined && localP?.lowStockThreshold !== null ? Number(localP.lowStockThreshold) : 5),
          rating: p.rating !== undefined ? Number(p.rating) : (localP?.rating || 5),
          reviewCount: p.review_count !== undefined && p.review_count !== null ? Number(p.review_count) : (p.reviewCount !== undefined && p.reviewCount !== null ? Number(p.reviewCount) : (localP?.reviewCount || 0)),
          images: Array.isArray(p.images) ? p.images : (localP?.images || []),
          videoUrl: p.video_url || p.videoUrl || localP?.videoUrl || undefined,
          shortDescription: p.short_description !== undefined ? p.short_description : (p.shortDescription || localP?.shortDescription || ''),
          fullDescription: p.full_description !== undefined ? p.full_description : (p.fullDescription || localP?.fullDescription || ''),
          features: Array.isArray(p.features) ? p.features : (localP?.features || []),
          specifications: p.specifications || localP?.specifications || {},
          variants: resolvedVariants,
          variations: resolvedVariants,
          attributes: resolvedAttributes,
          colors: Array.isArray(p.colors) ? p.colors : (localP?.colors || []),
          sizes: Array.isArray(p.sizes) ? p.sizes : (localP?.sizes || []),
          isNew: p.is_new !== undefined ? Boolean(p.is_new) : Boolean(localP?.isNew),
          isTrending: p.is_trending !== undefined ? Boolean(p.is_trending) : Boolean(localP?.isTrending),
          isBestSeller: p.is_best_seller !== undefined ? Boolean(p.is_best_seller) : Boolean(localP?.isBestSeller),
          isFeatured: p.is_featured !== undefined ? Boolean(p.is_featured) : Boolean(localP?.isFeatured),
          isFlashSale: p.is_flash_sale !== undefined ? Boolean(p.is_flash_sale) : Boolean(localP?.isFlashSale),
          isFreeDelivery: isFree,
          isFreeShipping: isFree,
          requireAdvanceDelivery: p.require_advance_delivery !== undefined ? Boolean(p.require_advance_delivery) : Boolean(localP?.requireAdvanceDelivery),
          advanceDeliveryAmount: p.advance_delivery_amount ? Number(p.advance_delivery_amount) : (localP?.advanceDeliveryAmount ? Number(localP.advanceDeliveryAmount) : 0),
          tags: resolvedTags,
          barcode: p.barcode || localP?.barcode || undefined,
          weightKg: p.weight_kg ? Number(p.weight_kg) : (localP?.weightKg ? Number(localP.weightKg) : 0),
          dimensions: p.dimensions || localP?.dimensions || { length: 0, width: 0, height: 0 },
          trackStock: p.track_stock !== undefined ? Boolean(p.track_stock) : (localP?.trackStock !== undefined ? Boolean(localP.trackStock) : true),
          allowBackorder: p.allow_backorder !== undefined ? Boolean(p.allow_backorder) : Boolean(localP?.allowBackorder),
          relatedProductIds: Array.isArray(p.related_product_ids) ? p.related_product_ids : (localP?.relatedProductIds || []),
          upsellProductIds: Array.isArray(p.upsell_product_ids) ? p.upsell_product_ids : (localP?.upsellProductIds || []),
          productStatus: p.product_status || localP?.productStatus || 'active',
          seoTitle: p.seo_title || localP?.seoTitle || undefined,
          seoDescription: p.seo_description || localP?.seoDescription || undefined,
          seoKeywords: resolvedSeoKeywords,
          displayOrder: (p.display_order !== undefined && p.display_order !== null)
            ? Number(p.display_order)
            : (p.displayOrder !== undefined && p.displayOrder !== null ? Number(p.displayOrder) : localP?.displayOrder),
          createdAt: p.created_at || localP?.createdAt || new Date().toISOString(),
          updatedAt: p.updated_at || p.created_at || localP?.updatedAt || new Date().toISOString(),
          isDeleted: Boolean(p.is_deleted),
        };
      })
      : null;

    const mappedProductsSorted = mappedProductsRaw ? sortProductsDesc(mappedProductsRaw) : null;

    const mappedCategories = !cErr && Array.isArray(categories)
      ? categories
        .filter((c: any) => !c.is_deleted)
        .map((c: any, index: number) => {
          const localCat = localCategoriesMap.get(c.id);
          const displayOrder =
            c.display_order !== undefined && c.display_order !== null
              ? Number(c.display_order)
              : (localCat?.displayOrder !== undefined && localCat?.displayOrder !== null
                ? Number(localCat.displayOrder)
                : index + 1);

          return {
            id: c.id,
            name: c.name || localCat?.name || 'Category',
            slug: c.slug || localCat?.slug || 'category',
            iconName: c.icon_name || c.iconName || localCat?.iconName || 'Layers',
            description: c.description ?? localCat?.description ?? '',
            image: c.image !== undefined && c.image !== null ? c.image : (localCat?.image ?? ''),
            itemCount: c.item_count ?? localCat?.itemCount ?? 0,
            subcategories: Array.isArray(c.subcategories)
              ? c.subcategories.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0).map((s: string) => s.trim())
              : (Array.isArray(localCat?.subcategories)
                ? localCat.subcategories.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0).map((s: string) => s.trim())
                : []),
            parentId: c.parent_id || localCat?.parentId || null,
            bannerUrl: c.banner_url || localCat?.bannerUrl || '',
            seoTitle: c.seo_title || localCat?.seoTitle || '',
            seoDescription: c.seo_description || localCat?.seoDescription || '',
            isFeatured: c.is_featured !== undefined && c.is_featured !== null ? Boolean(c.is_featured) : (localCat?.isFeatured !== undefined ? Boolean(localCat.isFeatured) : true),
            displayOrder,
            isDeleted: false,
          };
        })
        .sort((a: any, b: any) => {
          const ordA = a.displayOrder !== undefined && a.displayOrder !== null ? Number(a.displayOrder) : 0;
          const ordB = b.displayOrder !== undefined && b.displayOrder !== null ? Number(b.displayOrder) : 0;
          if (ordA !== ordB) return ordA - ordB;
          return (a.name || '').localeCompare(b.name || '');
        })
      : null;

    const mappedBanners = !bErr && Array.isArray(banners)
      ? banners
        .filter((b: any) => !b.is_deleted)
        .map((b: any) => {
          const resolvedPos =
            b.position && !String(b.position).startsWith('home_')
              ? String(b.position).trim()
              : ((b as any).object_position ? String((b as any).object_position).trim() : 'center 50%');
          const resolvedOrder = Number.isFinite(Number(b.display_order))
            ? Math.max(0, Math.floor(Number(b.display_order)))
            : 0;
          return {
            id: b.id,
            title: b.title || '',
            subtitle: b.subtitle || '',
            description: b.description || '',
            image: b.image || b.image_url || '',
            imageUrl: b.image_url || b.image || '',
            mobileImageUrl: b.mobile_image_url || undefined,
            badge: b.badge || undefined,
            linkUrl: b.link_url || b.button_link || b.buttonLink || 'none',
            buttonLink: b.button_link || b.buttonLink || b.link_url || 'none',
            buttonText: b.button_text || b.buttonText || 'Shop Now',
            position: resolvedPos,
            objectPosition: resolvedPos,
            isActive: b.is_active !== false,
            displayOrder: resolvedOrder,
            isDeleted: false,
          };
        })
        .sort((a: any, b: any) => a.displayOrder - b.displayOrder)
      : null;

    const mappedCustomerReviews = !crErr && Array.isArray(customerReviews)
      ? customerReviews
        .map((cr: any) => ({
          id: cr.id,
          image: cr.image || '',
          title: cr.title || '',
          displayOrder:
            cr.display_order !== undefined && cr.display_order !== null
              ? Number(cr.display_order)
              : 0,
          isActive: cr.is_active !== false,
          isDeleted: Boolean(cr.is_deleted),
          createdAt: cr.created_at || new Date().toISOString(),
        }))
        .sort(compareCustomerReviewsByOrder)
      : null;

    const mappedShippingZones = !szErr && Array.isArray(shippingZonesData)
      ? shippingZonesData.map((sz: any) => ({
        id: sz.id,
        name: sz.name,
        code: sz.code,
        rate: Number(sz.rate) || 0,
        freeShippingThreshold: Number(sz.free_shipping_threshold) || 0,
        estimatedDeliveryDays: sz.estimated_delivery_days || '1-3 Days',
        codAvailable: sz.cod_available !== false,
        extraKgRate: Number(sz.extra_kg_rate) || 0,
        districts: Array.isArray(sz.districts) ? sz.districts : [],
        isActive: sz.is_active !== false,
        displayOrder: Number(sz.display_order) || 0,
        createdAt: sz.created_at,
        updatedAt: sz.updated_at,
      }))
      : (existingDb?.shippingZones || null);

    const mappedWelcomePopup = (() => {
      const toggleWp = (settings?.feature_toggles as any)?.welcomePopup;
      const existWp = existingDb?.settings?.welcomePopup || (existingDb as any)?.welcomePopup;
      if (!wpErr && welcomePopupData) {
        const rawSettings = typeof welcomePopupData.settings === 'object' && welcomePopupData.settings !== null
          ? welcomePopupData.settings
          : {};
        return {
          ...DEFAULT_WELCOME_POPUP_SETTINGS,
          ...existWp,
          ...toggleWp,
          ...rawSettings,
          bannerLink: typeof rawSettings.bannerLink === 'string' ? rawSettings.bannerLink.trim() : (typeof toggleWp?.bannerLink === 'string' ? toggleWp.bannerLink.trim() : ''),
          id: welcomePopupData.id || 'default',
          isEnabled: welcomePopupData.is_enabled !== false,
          popupType: welcomePopupData.popup_type || rawSettings.popupType || 'offer_card',
          version: Number(welcomePopupData.version) || 1,
          updatedAt: welcomePopupData.updated_at || new Date().toISOString(),
        };
      }
      return {
        ...DEFAULT_WELCOME_POPUP_SETTINGS,
        ...existWp,
        ...toggleWp,
      };
    })();

    const mappedSettings = settings
      ? {
        storeName: settings.store_name,
        logoUrl: settings.logo_url || '',
        footerLogoUrl: settings.footer_logo_url || '',
        footerDescription: settings.footer_description || '',
        faviconUrl: settings.favicon_url || '',
        primaryColor: settings.primary_color || settings.appearance_settings?.colors?.primaryColor || '#0160fd',
        secondaryColor: settings.secondary_color || settings.appearance_settings?.colors?.secondaryColor || '#0f172a',
        accentColor: settings.accent_color || settings.appearance_settings?.colors?.accentColor || '#10b981',
        dangerColor: settings.appearance_settings?.colors?.dangerColor || (settings as any).danger_color || '#e11d48',
        topbarBgColor: settings.appearance_settings?.colors?.topbarBgColor || '#0052d4',
        topbarTextColor: settings.appearance_settings?.colors?.topbarTextColor || '#ffffff',
        headerBgColor: settings.appearance_settings?.colors?.headerBgColor || '#ffffff',
        headerTextColor: settings.appearance_settings?.colors?.headerTextColor || '#0f172a',
        footerBgColor: settings.appearance_settings?.colors?.footerBgColor || '#0b1120',
        footerTextColor: settings.appearance_settings?.colors?.footerTextColor || '#cbd5e1',
        pageBgColor: settings.appearance_settings?.colors?.pageBgColor || '#f8fafc',
        cardBgColor: settings.appearance_settings?.colors?.cardBgColor || '#ffffff',
        borderColor: settings.appearance_settings?.colors?.borderColor || '#e2e8f0',
        textColor: settings.appearance_settings?.colors?.textColor || '#0f172a',
        textMutedColor: settings.appearance_settings?.colors?.textMutedColor || '#64748b',
        email: settings.support_email || '',
        supportEmail: settings.support_email || '',
        phone: settings.support_phone || '',
        supportPhone: settings.support_phone || '',
        whatsapp: settings.whatsapp_number ?? '',
        address: settings.support_address || '',
        supportAddress: settings.support_address || '',
        shippingFeeInsideDhaka:
          settings.delivery_charge_inside_dhaka !== null && settings.delivery_charge_inside_dhaka !== undefined
            ? Number(settings.delivery_charge_inside_dhaka)
            : 60,
        deliveryChargeInsideDhaka:
          settings.delivery_charge_inside_dhaka !== null && settings.delivery_charge_inside_dhaka !== undefined
            ? Number(settings.delivery_charge_inside_dhaka)
            : 60,
        shippingFeeOutsideDhaka:
          settings.delivery_charge_outside_dhaka !== null && settings.delivery_charge_outside_dhaka !== undefined
            ? Number(settings.delivery_charge_outside_dhaka)
            : 120,
        deliveryChargeOutsideDhaka:
          settings.delivery_charge_outside_dhaka !== null && settings.delivery_charge_outside_dhaka !== undefined
            ? Number(settings.delivery_charge_outside_dhaka)
            : 120,
        minOrderAmount: Number(settings.min_order_amount) || 0,
        freeShippingThreshold:
          settings.free_shipping_threshold !== null && settings.free_shipping_threshold !== undefined
            ? Number(settings.free_shipping_threshold)
            : 2000,
        announcementText: settings.announcement_text || '',
        flashSaleStartTime:
          (settings.appearance_settings as any)?.flashSaleStartTime ||
          (settings as any).flash_sale_start_time ||
          '',
        flashSaleEndTime: settings.flash_sale_end_time || '',
        flashSaleActive: settings.flash_sale_active !== false,
        flashSaleAutoHideOnExpiry:
          typeof (settings.appearance_settings as any)?.flashSaleAutoHideOnExpiry === 'boolean'
            ? (settings.appearance_settings as any).flashSaleAutoHideOnExpiry
            : true,
        flashSaleBgGradient:
          settings.appearance_settings?.colors?.flashSaleBgGradient ||
          (settings as any).flash_sale_bg_gradient ||
          (settings as any).flashSaleBgGradient ||
          'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)',
        enableAdvanceDeliveryPayment: Boolean(settings.enable_advance_delivery_payment),
        enableAdvanceDeliveryGlobally: Boolean(settings.enable_advance_delivery_payment),
        advanceDeliveryAmount: Number(settings.advance_delivery_amount) || 0,
        advanceDeliveryInstruction: settings.advance_delivery_instruction || '',
        bkashNumber: settings.bkash_number || '',
        nagadNumber: settings.nagad_number || '',
        rocketNumber: settings.rocket_number || '',
        advancePaymentBkashNumber: settings.bkash_number || '',
        advancePaymentNagadNumber: settings.nagad_number || '',
        advancePaymentRocketNumber: settings.rocket_number || '',
        facebookUrl: settings.facebook_page_url || '',
        facebookPageUrl: settings.facebook_page_url || '',
        instagramUrl: settings.instagram_url || '',
        youtubeUrl: settings.youtube_url || '',
        tiktokUrl: settings.tiktok_url || '',
        tagline: settings.tagline || '',
        darkLogoUrl: settings.dark_logo_url || '',
        businessHours: settings.business_hours || '',
        currencySymbol: settings.currency_symbol || '৳',
        timeZone: settings.time_zone || 'Asia/Dhaka',
        defaultLanguage: settings.default_language || 'en',
        maintenanceMode: Boolean(settings.maintenance_mode),
        featureToggles: (() => {
          const rawFt = { ...(settings.feature_toggles || {}) };
          delete (rawFt as any).guardSettings;
          delete (rawFt as any).blockedIps;
          delete (rawFt as any).blockedDevices;
          delete (rawFt as any).blockedPhones;
          delete (rawFt as any).fraudLogs;
          delete (rawFt as any).welcomePopup;
          delete (rawFt as any).expenses;
          return rawFt;
        })(),
        checkoutSettings: settings.checkout_settings || {},
        appearanceSettings: {
          ...(settings.appearance_settings || {}),
          showTopBar: typeof settings.appearance_settings?.showTopBar === 'boolean'
            ? settings.appearance_settings.showTopBar
            : (typeof (settings as any).show_topbar === 'boolean' ? (settings as any).show_topbar : true),
          topbarMode: settings.appearance_settings?.topbarMode || (settings as any).topbar_mode || 'standard',
          showBreakingNotice: typeof settings.appearance_settings?.showBreakingNotice === 'boolean'
            ? settings.appearance_settings.showBreakingNotice
            : (settings.appearance_settings?.topbarMode === 'ticker'),
        },
        paymentMethodsLogos: settings.appearance_settings?.paymentMethodsLogos || undefined,
        showPaymentMethods: settings.appearance_settings?.showPaymentMethods ?? true,
        showTopBar: typeof settings.appearance_settings?.showTopBar === 'boolean'
          ? settings.appearance_settings.showTopBar
          : (typeof (settings as any).show_topbar === 'boolean' ? (settings as any).show_topbar : true),
        topbarMode: settings.appearance_settings?.topbarMode || (settings as any).topbar_mode || 'standard',
        showBreakingNotice: typeof settings.appearance_settings?.showBreakingNotice === 'boolean'
          ? settings.appearance_settings.showBreakingNotice
          : (settings.appearance_settings?.topbarMode === 'ticker'),
        breakingNoticeBadgeText: settings.appearance_settings?.breakingNoticeBadgeText || 'ব্রেকিং নিউজ',
        breakingNoticeBadgeGradient: settings.appearance_settings?.breakingNoticeBadgeGradient || 'linear-gradient(135deg, #ff2a6d 0%, #ff5e62 100%)',
        breakingNoticeIcon: settings.appearance_settings?.breakingNoticeIcon !== undefined ? settings.appearance_settings.breakingNoticeIcon : '📢',
        breakingNoticeText: settings.appearance_settings?.breakingNoticeText || '',
        breakingNoticeSpeed: settings.appearance_settings?.breakingNoticeSpeed || 'normal',
        breakingNoticePulseDot: settings.appearance_settings?.breakingNoticePulseDot ?? true,
        breakingNoticeLink: settings.appearance_settings?.breakingNoticeLink || '',
        breakingNoticeShowOnMobile: settings.appearance_settings?.breakingNoticeShowOnMobile ?? true,
        seoSettings: settings.seo_settings || {},
        legalPolicies: sanitizeLegalPoliciesForRead(settings.legal_policies),
        aboutPage: normalizeAboutPage(
          pickStoredAboutPage(settings) ||
          existingDb?.settings?.aboutPage ||
          DEFAULT_ABOUT_PAGE
        ),
        notificationSettings: settings.notification_settings || {},
        paymentSettings: settings.payment_settings || undefined,
        courierSettings: settings.courier_settings || undefined,
        trackingSettings: settings.tracking_settings || undefined,
        marketingSettings: settings.marketing_settings || undefined,
        autoOffers: Array.isArray(settings.auto_offers) ? settings.auto_offers : undefined,
        flashSales: Array.isArray(settings.flash_sales) ? settings.flash_sales : undefined,
        reviewSettings: settings.review_settings || undefined,
        liveChat:
          (settings.appearance_settings as any)?.liveChat !== undefined
            ? (settings.appearance_settings as any).liveChat
            : (settings.feature_toggles as any)?.liveChat !== undefined
              ? (settings.feature_toggles as any).liveChat
              : (settings as any).liveChat !== undefined
                ? (settings as any).liveChat
                : (existingDb?.settings?.liveChat) !== undefined
                  ? existingDb.settings.liveChat
                  : DEFAULT_LIVE_CHAT_SETTINGS,
        adminProfile: settings.admin_profile || (existingDb?.settings?.adminProfile) || undefined,
        adminPassword: settings.admin_password || (existingDb?.settings?.adminPassword) || undefined,
      }
      : null;

    // Immediately notify caller with Stage 1 core storefront data BEFORE Stage 2's 24 admin/operational tables run
    const hadStage1CoreErrors = Boolean(pErr || cErr || (sErr && sErr.code !== 'PGRST116'));
    if (
      options?.onCoreLoaded &&
      !hadStage1CoreErrors &&
      (mappedProductsSorted !== null || mappedCategories !== null || mappedSettings !== null)
    ) {
      try {
        options.onCoreLoaded({
          products: mappedProductsSorted,
          categories: mappedCategories,
          banners: mappedBanners,
          settings: mappedSettings,
          shippingZones: mappedShippingZones,
          customerReviews: mappedCustomerReviews,
          welcomePopup: mappedWelcomePopup,
        });
      } catch (cbErr) {
        console.warn('onCoreLoaded callback warning:', cbErr);
      }
    }

    // Stage 2: Fetch remaining operational/admin tables with bounded concurrency (4 at a time)
    const [
      { data: coupons, error: cpErr },
      { data: orders, error: oErr },
      { data: reviews, error: rErr },
      { data: customers, error: custErr },
      { data: staffMembers, error: staffErr },
      { data: activityLogs, error: actErr },
      { data: attributesData, error: attrErr },
      { data: stockMovementsData, error: smErr },
      { data: abandonedData, error: abErr },
      { data: blockedData, error: blkErr },
      { data: consignmentsData, error: conErr },
      { data: paymentTxData, error: txErr },
      { data: contactMessagesData, error: msgErr },
      { data: expensesData, error: expErr },
      { data: brandsData, error: brandsErr },
      { data: staffRolesData, error: rolesErr },
      { data: staffSessionsData, error: sessErr },
      { data: guardSettingsData, error: gsErr },
      { data: blockedIpsData, error: ipErr },
      { data: blockedDevicesData, error: devErr },
      { data: blockedPhonesData, error: phErr },
      { data: fraudLogsData, error: flErr },
      { data: smsLogsData, error: smsLogsErr },
      { data: emailLogsData, error: emailLogsErr },
    ] = await runWithConcurrencyLimit<any>(
      [
        async () => client.from('coupons').select('*').order('created_at', { ascending: true }),
        async () => fetchAllRowsPaginated(client, 'orders', { orderBy: 'created_at', ascending: false }),
        async () => fetchAllRowsPaginated(client, 'reviews', { orderBy: 'date', ascending: false }),
        async () => fetchAllRowsPaginated(client, 'customers', { orderBy: 'created_at', ascending: false, neqDeleted: true }),
        async () => client.from('staff_members').select('*'),
        async () => client.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(500),
        async () => client.from('product_attributes').select('*').order('display_order', { ascending: true }),
        async () => client.from('stock_movements').select('*').order('created_at', { ascending: false }).limit(500),
        async () => client.from('abandoned_checkouts').select('*').order('created_at', { ascending: false }).limit(1000),
        async () => client.from('blocked_customers').select('*').order('created_at', { ascending: false }),
        async () => client.from('courier_consignments').select('*').order('created_at', { ascending: false }).limit(300),
        async () => client.from('payment_transactions').select('*').order('created_at', { ascending: false }).limit(300),
        async () => client.from('contact_messages').select('*').neq('is_deleted', true).order('created_at', { ascending: false }).limit(1000),
        async () => fetchAllRowsPaginated(client, 'expenses', { orderBy: 'date', ascending: false }),
        async () => client.from('brands').select('*').order('name', { ascending: true }),
        async () => client.from('staff_roles').select('*').order('hierarchy_level', { ascending: false }),
        async () => client.from('staff_sessions').select('*').is('revoked_at', null).gt('expires_at', new Date().toISOString()),
        async () => client.from('guard_settings').select('*').limit(1).maybeSingle(),
        async () => client.from('blocked_ips').select('*').order('created_at', { ascending: false }),
        async () => client.from('blocked_devices').select('*').order('created_at', { ascending: false }),
        async () => client.from('blocked_phones').select('*').order('created_at', { ascending: false }),
        async () => client.from('fraud_logs').select('*').order('created_at', { ascending: false }).limit(500),
        async () => client.from('sms_logs').select('*').order('created_at', { ascending: false }).limit(300),
        async () => client.from('email_logs').select('*').order('created_at', { ascending: false }).limit(300),
      ],
      4
    );

    const hadCoreErrors = Boolean(pErr || cErr || oErr || (sErr && sErr.code !== 'PGRST116'));
    const firstCoreError = pErr?.message || cErr?.message || oErr?.message || sErr?.message || '';

    return {
      products: mappedProductsSorted,
      categories: mappedCategories,
      banners: mappedBanners,
      coupons: (() => {
        if (cpErr || !Array.isArray(coupons)) {
          return null;
        }

        return coupons.map((cp: any) => {
          const isFreeShipping =
            cp.discount_type === 'free_shipping' ||
            (Array.isArray(cp.applicable_category_ids) && cp.applicable_category_ids.includes('__free_shipping__'));

          const rawUsageLimit = cp.usage_limit ?? cp.max_usage ?? cp.maxUsage;
          const maxUsage =
            rawUsageLimit !== null && rawUsageLimit !== undefined && Number(rawUsageLimit) >= 1
              ? Math.floor(Number(rawUsageLimit))
              : null;

          const rawPerCustomer = cp.per_customer_limit;
          const perCustomerLimit =
            rawPerCustomer !== null && rawPerCustomer !== undefined && Number(rawPerCustomer) >= 1
              ? Math.floor(Number(rawPerCustomer))
              : null;

          const maxDiscount =
            !isFreeShipping && cp.discount_type === 'percentage' && cp.max_discount != null && Number(cp.max_discount) > 0
              ? Number(cp.max_discount)
              : null;

          return {
            id: cp.id,
            code: String(cp.code || '').trim().toUpperCase(),
            discountType: isFreeShipping ? 'free_shipping' : cp.discount_type,
            discountValue: isFreeShipping ? 0 : Number(cp.discount_value) || 0,
            minPurchase: Number(cp.min_purchase) || 0,
            maxDiscount,
            startDate: cp.start_date || undefined,
            expiryDate: cp.expiry_date,
            usageCount: Number(cp.used_count ?? cp.usage_count ?? cp.usedCount ?? 0) || 0,
            maxUsage,
            perCustomerLimit,
            firstOrderOnly: Boolean(cp.first_order_only),
            applicableCategoryIds: Array.isArray(cp.applicable_category_ids)
              ? cp.applicable_category_ids.filter((cid: string) => cid && cid !== '__free_shipping__')
              : [],
            applicableProductIds: Array.isArray(cp.applicable_product_ids) ? cp.applicable_product_ids : [],
            excludeSaleItems: Boolean(cp.exclude_sale_items),
            isActive: cp.is_active !== false,
            isDeleted: Boolean(cp.is_deleted === true),
            createdAt: cp.created_at || undefined,
            updatedAt: cp.updated_at || cp.created_at || undefined,
            deletedAt: cp.deleted_at || null,
          };
        });
      })(),
      orders: !oErr && Array.isArray(orders)
        ? orders.map((o: any) => mapSupabaseOrderRow(o))
        : null,
      reviews: !rErr && Array.isArray(reviews)
        ? reviews.map((r: any) => ({
          id: r.id,
          productId: r.product_id,
          userName: r.user_name,
          userPhone: r.user_phone || undefined,
          userEmail: r.user_email || undefined,
          rating: Number(r.rating),
          comment: r.comment,
          photos: Array.isArray(r.photos) ? r.photos : [],
          date: r.date,
          verifiedPurchase: Boolean(r.verified_purchase),
          userImage: r.user_image || undefined,
          shopReply: r.shop_reply || undefined,
          repliedAt: r.replied_at || undefined,
          status: r.status || 'Approved',
          isDeleted: Boolean(r.is_deleted),
        }))
        : null,
      customers: !custErr && Array.isArray(customers)
        ? customers.map((c: any) => ({
          id: c.id,
          name: c.name,
          email: c.email || '',
          phone: c.phone || '',
          status: c.status || 'Active',
          joinedDate: c.joined_date || new Date().toISOString().split('T')[0],
          totalOrders: c.total_orders || 0,
          totalSpent: Number(c.total_spent) || 0,
          addresses: Array.isArray(c.addresses) ? c.addresses : [],
          wishlist: Array.isArray(c.wishlist) ? c.wishlist : [],
          internalNotes: c.internal_notes || '',
          password: c.password_hash || undefined,
          resetPasswordToken: c.reset_password_token || undefined,
          resetPasswordExpires: c.reset_password_expires ? Number(c.reset_password_expires) : undefined,
          tokenVersion: Math.max(1, Number(c.token_version) || 1),
          isDeleted: Boolean(c.is_deleted),
          deletedAt: c.deleted_at || undefined,
          updatedAt: c.updated_at || c.created_at || undefined,
        }))
        : null,
      customerReviews: mappedCustomerReviews,
      settings: mappedSettings,
      staff:
        !staffErr && Array.isArray(staffMembers)
          ? staffMembers.map((s: any) => ({
            id: s.id,
            name: s.name,
            email: s.email,
            phone: s.phone || undefined,
            role: s.role,
            roleId: s.role_id || undefined,
            status: s.status || 'Active',
            permissions: s.permissions || {},
            customPermissions: s.custom_permissions || null,
            avatarUrl: s.avatar_url || s.avatarUrl || '',
            lastLogin: s.last_login || undefined,
            lastActive: s.last_active || s.last_login || undefined,
            tokenVersion: Number(s.token_version) || 1,
            mustChangePassword: Boolean(s.must_change_password),
            inviteStatus: s.invite_status || 'accepted',
            invitedAt: s.invited_at || undefined,
            invitedBy: s.invited_by || undefined,
            password: s.password_hash || undefined,
            createdAt: s.created_at || new Date().toISOString(),
            updatedAt: s.updated_at || undefined,
            isDeleted: Boolean(s.is_deleted),
          }))
          : (existingDb?.staff || null),
      roles:
        !rolesErr && Array.isArray(staffRolesData)
          ? staffRolesData.map((r: any) => ({
            id: r.id,
            name: r.name,
            slug: r.slug,
            description: r.description || '',
            color: r.color || 'neutral',
            hierarchyLevel: Number(r.hierarchy_level) || 10,
            isSystem: Boolean(r.is_system),
            isProtected: Boolean(r.is_protected),
            permissions: r.permissions || {},
            createdAt: r.created_at || undefined,
            updatedAt: r.updated_at || undefined,
          }))
          : (existingDb?.roles || null),
      staffSessions:
        !sessErr && Array.isArray(staffSessionsData)
          ? staffSessionsData.map((ss: any) => ({
            id: ss.id,
            staffId: ss.staff_id,
            tokenHash: ss.token_hash,
            tokenVersion: Number(ss.token_version) || 1,
            ipAddress: ss.ip_address || undefined,
            userAgent: ss.user_agent || undefined,
            createdAt: ss.created_at,
            lastActiveAt: ss.last_active_at || ss.created_at,
            expiresAt: ss.expires_at,
            revokedAt: ss.revoked_at || undefined,
            revokedReason: ss.revoked_reason || undefined,
          }))
          : (existingDb?.staffSessions || null),
      activityLogs:
        !actErr && Array.isArray(activityLogs)
          ? activityLogs.map((a: any) => ({
            id: a.id,
            staffId: a.staff_id || undefined,
            staffName: a.staff_name,
            role: a.role || undefined,
            action: a.action,
            actionType: a.action_type || undefined,
            module: a.module,
            targetType: a.target_type || undefined,
            targetId: a.target_id || undefined,
            details: a.details || undefined,
            ipAddress: a.ip_address || undefined,
            userAgent: a.user_agent || undefined,
            createdAt: a.created_at || new Date().toISOString(),
          }))
          : (existingDb?.activityLogs || null),
      attributes:
        !attrErr && Array.isArray(attributesData)
          ? attributesData.map((at: any) => ({
            id: at.id,
            name: at.name,
            slug: at.slug,
            type: at.type || 'button',
            values: Array.isArray(at.values) ? at.values : [],
            isActive: at.is_active !== false,
            displayOrder: Number(at.display_order) || 0,
            createdAt: at.created_at,
            updatedAt: at.updated_at,
          }))
          : (existingDb?.attributes || null),
      shippingZones: mappedShippingZones,
      stockMovements:
        !smErr && Array.isArray(stockMovementsData)
          ? stockMovementsData.map((sm: any) => ({
            id: sm.id,
            productId: sm.product_id,
            productName: sm.product_name,
            variantId: sm.variant_id || undefined,
            variantTitle: sm.variant_title || undefined,
            changeQty: Number(sm.change_qty) || 0,
            balanceQty: Number(sm.balance_qty) || 0,
            reason: sm.reason || 'manual_adjustment',
            note: sm.note || undefined,
            staffName: sm.staff_name || 'System',
            createdAt: sm.created_at || new Date().toISOString(),
          }))
          : (existingDb?.stockMovements || null),
      abandonedCheckouts:
        !abErr && Array.isArray(abandonedData)
          ? abandonedData
            .map((ab: any) => ({
              id: ab.id,
              customerName: ab.customer_name || '',
              customerPhone: ab.customer_phone,
              customerEmail: ab.customer_email || undefined,
              shippingAddress: ab.shipping_address || {},
              items: Array.isArray(ab.items) ? ab.items : [],
              subtotal: Number(ab.subtotal) || 0,
              discountAmount: Number(ab.discount_amount) || 0,
              totalAmount: Number(ab.total_amount) || 0,
              deliveryLocation: ab.delivery_location || 'Inside Dhaka',
              status: ab.status || 'Abandoned',
              notes: ab.notes || undefined,
              createdAt: ab.created_at || new Date().toISOString(),
              updatedAt: ab.updated_at || ab.created_at || new Date().toISOString(),
            }))
            .sort(compareAbandonedByDateDesc)
          : null,
      blockedCustomers:
        !blkErr && Array.isArray(blockedData)
          ? blockedData.map((bc: any) => ({
            id: bc.id,
            phone: bc.phone,
            name: bc.name || undefined,
            reason: bc.reason || 'Flagged by Admin',
            blockedBy: bc.blocked_by || 'Admin',
            createdAt: bc.created_at || new Date().toISOString(),
          }))
          : (existingDb?.blockedCustomers || []),
      courierConsignments:
        !conErr && Array.isArray(consignmentsData)
          ? consignmentsData.map((c: any) => ({
            id: c.id,
            orderId: c.order_id,
            courierName: c.courier_name,
            consignmentId: c.consignment_id || undefined,
            trackingCode: c.tracking_code || undefined,
            trackingUrl: c.tracking_url || undefined,
            codAmount: Number(c.cod_amount) || 0,
            deliveryCharge: Number(c.delivery_charge) || 0,
            courierStatus: c.courier_status || 'Created',
            settlementStatus: c.settlement_status || 'Unsettled',
            settledAt: c.settled_at || undefined,
            recipientName: c.recipient_name || '',
            recipientPhone: c.recipient_phone || '',
            recipientAddress: c.recipient_address || '',
            district: c.district || undefined,
            note: c.note || undefined,
            createdAt: c.created_at || new Date().toISOString(),
            updatedAt: c.updated_at || new Date().toISOString(),
          }))
          : (existingDb?.courierConsignments || []),
      paymentTransactions:
        !txErr && Array.isArray(paymentTxData)
          ? paymentTxData.map((tx: any) => ({
            id: tx.id,
            orderId: tx.order_id,
            customerName: tx.customer_name || '',
            customerPhone: tx.customer_phone || '',
            paymentMethod: tx.payment_method,
            amount: Number(tx.amount) || 0,
            trxId: tx.trx_id || undefined,
            senderNumber: tx.sender_number || undefined,
            status: tx.status || 'Pending',
            verifiedBy: tx.verified_by || undefined,
            verifiedAt: tx.verified_at || undefined,
            gatewayReference: tx.gateway_reference || undefined,
            refundAmount: Number(tx.refund_amount) || 0,
            refundReason: tx.refund_reason || undefined,
            refundedAt: tx.refunded_at || undefined,
            notes: tx.notes || undefined,
            createdAt: tx.created_at || new Date().toISOString(),
          }))
          : (existingDb?.paymentTransactions || []),
      contactMessages: (() => {
        if (!msgErr && Array.isArray(contactMessagesData)) {
          return contactMessagesData
            .filter((m: any) => m && !m.is_deleted)
            .map((m: any) => ({
              id: m.id,
              name: m.name,
              email: m.email,
              subject: m.subject || 'General Inquiry',
              message: m.message,
              status: m.status || 'unread',
              createdAt: m.created_at || new Date().toISOString(),
              updatedAt: m.updated_at || m.created_at || undefined,
              repliedAt: m.replied_at || undefined,
              adminNotes: m.admin_notes || undefined,
              isDeleted: Boolean(m.is_deleted),
            }));
        }
        return Array.isArray((existingDb as any)?.contactMessages)
          ? (existingDb as any).contactMessages.filter((m: any) => m && !m.isDeleted)
          : [];
      })(),
      expenses:
        !expErr && Array.isArray(expensesData)
          ? expensesData
            .filter((e: any) => e && e.id && !e.is_deleted)
            .map((e: any) => ({
              id: e.id,
              date: e.date ? String(e.date).split('T')[0] : new Date().toISOString().split('T')[0],
              category: e.category || 'Other',
              amount: Number(e.amount) || 0,
              note: e.note || undefined,
              paymentMethod: e.payment_method || 'Cash',
              recordedBy: e.recorded_by || 'Admin',
              receiptUrl: e.receipt_url || undefined,
              isDeleted: false,
              createdAt: e.created_at || new Date().toISOString(),
              updatedAt: e.updated_at || e.created_at || undefined,
            }))
            .sort(compareExpensesByDateDesc)
          : null,
      brands:
        !brandsErr && Array.isArray(brandsData)
          ? brandsData
            .filter((b: any) => !b.is_deleted)
            .map((b: any) => ({
              id: b.id,
              name: b.name,
              origin: b.origin || '',
              isOfficial: b.is_official !== false,
              logoUrl: b.logo_url || undefined,
              website: b.website || undefined,
              description: b.description || undefined,
            }))
          : (existingDb?.brands || null),
      guardSettings: (() => {
        const toggleGs = (settings?.feature_toggles as any)?.guardSettings || {};
        const existGs = existingDb?.guardSettings || (existingDb?.settings?.guardSettings) || {};
        if (guardSettingsData) {
          return {
            isEnabled: guardSettingsData.is_enabled !== false,
            ipBlockEnabled: guardSettingsData.ip_block_enabled !== false,
            autoBlockIpOnCancel: Boolean(guardSettingsData.auto_block_ip_on_cancel),
            phoneBlacklistEnabled: guardSettingsData.phone_blacklist_enabled !== false,
            fakeNumberDetectionEnabled: guardSettingsData.fake_number_detection_enabled !== false,
            deviceFingerprintBlockEnabled: guardSettingsData.device_fingerprint_block_enabled !== false,
            velocityLimitEnabled: guardSettingsData.velocity_limit_enabled !== false,
            velocityMaxOrders: Number(guardSettingsData.velocity_max_orders) || 3,
            velocityWindowMinutes: Number(guardSettingsData.velocity_window_minutes) || 15,
            duplicateOrderDetectionEnabled: guardSettingsData.duplicate_order_detection_enabled !== false,
            duplicateWindowHours: Number(guardSettingsData.duplicate_window_hours) || 24,
            customerHistoryCheckEnabled:
              guardSettingsData.customer_history_check_enabled !== undefined && guardSettingsData.customer_history_check_enabled !== null
                ? Boolean(guardSettingsData.customer_history_check_enabled)
                : toggleGs.customerHistoryCheckEnabled ?? existGs.customerHistoryCheckEnabled ?? true,
            customerHistoryThreshold:
              Number(guardSettingsData.customer_history_threshold) ||
              toggleGs.customerHistoryThreshold ||
              existGs.customerHistoryThreshold ||
              2,
            customerHistoryAction:
              guardSettingsData.customer_history_action ||
              toggleGs.customerHistoryAction ||
              existGs.customerHistoryAction ||
              'needs_review',
            codLimitForNewCustomersEnabled:
              guardSettingsData.cod_limit_for_new_customers_enabled !== undefined && guardSettingsData.cod_limit_for_new_customers_enabled !== null
                ? Boolean(guardSettingsData.cod_limit_for_new_customers_enabled)
                : toggleGs.codLimitForNewCustomersEnabled ?? existGs.codLimitForNewCustomersEnabled ?? true,
            maxCodAmountForNewCustomers:
              Number(guardSettingsData.max_cod_amount_for_new_customers) ||
              toggleGs.maxCodAmountForNewCustomers ||
              existGs.maxCodAmountForNewCustomers ||
              2000,
            codLimitAction:
              guardSettingsData.cod_limit_action ||
              toggleGs.codLimitAction ||
              existGs.codLimitAction ||
              'needs_review',
            telegramAlertsEnabled:
              guardSettingsData.telegram_alerts_enabled !== undefined && guardSettingsData.telegram_alerts_enabled !== null
                ? Boolean(guardSettingsData.telegram_alerts_enabled)
                : toggleGs.telegramAlertsEnabled ?? existGs.telegramAlertsEnabled ?? true,
            telegramBotToken:
              typeof guardSettingsData.telegram_bot_token === 'string'
                ? guardSettingsData.telegram_bot_token
                : '',
            telegramChatId:
              typeof guardSettingsData.telegram_chat_id === 'string'
                ? guardSettingsData.telegram_chat_id
                : '',
            updatedAt: guardSettingsData.updated_at || toggleGs.updatedAt || existGs.updatedAt,
          };
        }
        return {
          ...DEFAULT_GUARD_SETTINGS,
          ...existGs,
          ...toggleGs,
        };
      })(),
      blockedIps:
        !ipErr && Array.isArray(blockedIpsData)
          ? blockedIpsData.map((item: any) => ({
            id: item.id,
            ipAddress: item.ip_address,
            reason: item.reason || 'Flagged by Admin',
            createdAt: item.created_at || new Date().toISOString(),
            createdBy: item.created_by || 'Admin',
          }))
          : (Array.isArray(existingDb?.blockedIps) && existingDb.blockedIps.length > 0
            ? existingDb.blockedIps
            : (Array.isArray(existingDb?.settings?.blockedIps)
              ? existingDb.settings.blockedIps
              : (Array.isArray((settings?.feature_toggles as any)?.blockedIps) ? (settings?.feature_toggles as any).blockedIps : []))),
      blockedDevices:
        !devErr && Array.isArray(blockedDevicesData)
          ? blockedDevicesData.map((item: any) => ({
            id: item.id,
            fingerprintHash: item.fingerprint_hash,
            deviceInfo: item.device_info || '',
            reason: item.reason || 'Flagged by Admin',
            createdAt: item.created_at || new Date().toISOString(),
            createdBy: item.created_by || 'Admin',
          }))
          : (Array.isArray(existingDb?.blockedDevices) && existingDb.blockedDevices.length > 0
            ? existingDb.blockedDevices
            : (Array.isArray(existingDb?.settings?.blockedDevices)
              ? existingDb.settings.blockedDevices
              : (Array.isArray((settings?.feature_toggles as any)?.blockedDevices) ? (settings?.feature_toggles as any).blockedDevices : []))),
      blockedPhones: (() => {
        const list: any[] = [];
        if (!phErr && Array.isArray(blockedPhonesData)) {
          list.push(
            ...blockedPhonesData.map((item: any) => ({
              id: item.id,
              phone: item.phone,
              reason: item.reason || 'Flagged by Admin',
              createdAt: item.created_at || new Date().toISOString(),
              createdBy: item.created_by || 'Admin',
            }))
          );
        }
        if (!blkErr && Array.isArray(blockedData)) {
          list.push(
            ...blockedData.map((b: any) => ({
              id: b.id,
              phone: b.phone,
              reason: b.reason || 'Flagged by Admin',
              createdAt: b.created_at || new Date().toISOString(),
              createdBy: b.blocked_by || 'Admin',
            }))
          );
        }
        // Only fall back to local cache when BOTH Supabase blocklist queries failed (AUD-13)
        if (phErr && blkErr) {
          if (Array.isArray(existingDb?.blockedPhones)) {
            list.push(...existingDb.blockedPhones);
          }
          if (Array.isArray(existingDb?.settings?.blockedPhones)) {
            list.push(...existingDb.settings.blockedPhones);
          }
        }
        const seen = new Set<string>();
        return list.filter((p: any) => {
          const raw = (p?.phone || '').trim().replace(/\D/g, '');
          if (!raw || seen.has(raw)) return false;
          seen.add(raw);
          return true;
        });
      })(),
      fraudLogs:
        !flErr && Array.isArray(fraudLogsData)
          ? fraudLogsData.map((l: any) => ({
            id: l.id,
            createdAt: l.created_at || new Date().toISOString(),
            guardType: l.guard_type,
            action: l.action || 'blocked',
            maskedPhone: l.masked_phone || undefined,
            phoneHash: l.phone_hash || undefined,
            ipHash: l.ip_hash || undefined,
            deviceHash: l.device_hash || undefined,
            reason: l.reason,
            orderId: l.order_id || undefined,
            metadata: l.metadata || {},
          }))
          : (existingDb?.fraudLogs || []),
      welcomePopup: mappedWelcomePopup,
      smsLogs:
        !smsLogsErr && Array.isArray(smsLogsData)
          ? smsLogsData.map((row: any): SmsLogEntry => ({
            id: row.id,
            orderId: row.order_id || undefined,
            phone: row.phone,
            templateKey: row.template_key,
            message: row.message,
            status: row.status,
            provider: row.provider || undefined,
            providerResponse: row.provider_response || undefined,
            httpStatus: row.http_status || undefined,
            attempts: row.attempts ?? 1,
            maxAttempts: row.max_attempts ?? 3,
            error: row.error || undefined,
            createdAt: row.created_at,
            sentAt: row.sent_at || undefined,
            failedAt: row.failed_at || undefined,
            requestPreview: row.metadata?.requestPreview || undefined,
          }))
          : null,
      emailLogs:
        !emailLogsErr && Array.isArray(emailLogsData)
          ? emailLogsData.map((row: any): EmailLogEntry => ({
            id: row.id,
            to: row.recipient,
            subject: row.subject || '',
            template: row.template || 'Transactional',
            status: row.status,
            error: row.error || undefined,
            attempts: row.attempts ?? 1,
            maxAttempts: row.max_attempts ?? 3,
            replyTo: row.reply_to || undefined,
            createdAt: row.created_at,
            sentAt: row.sent_at || undefined,
            failedAt: row.failed_at || undefined,
          }))
          : null,
      _meta: {
        hadCoreErrors,
        firstError: firstCoreError,
      },
    };
  } catch (err) {
    console.error('❌ Error loading data from Supabase:', err);
    return null;
  }
}

export async function saveDbToSupabase(db: {
  products: Product[];
  categories: Category[];
  banners: Banner[];
  coupons: Coupon[];
  orders: Order[];
  reviews: Review[];
  customerReviews?: CustomerReviewImage[];
  customers: Customer[];
  settings: StoreSettings;
}): Promise<{ success: boolean; errors: string[] }> {
  const client = getSupabaseServerClient();
  if (!client) return { success: false, errors: ['Supabase client not initialized. Credentials missing.'] };

  const errors: string[] = [];

  try {
    // 1. Save Categories
    if (db.categories?.length) {
      const payloadWithOrder = db.categories.map((c, index) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        parent_id: c.parentId || null,
        banner_url: c.bannerUrl || null,
        seo_title: c.seoTitle || null,
        seo_description: c.seoDescription || null,
        icon_name: c.iconName || (c as any).icon_name || 'Layers',
        description: c.description || '',
        image: c.image || '',
        item_count: c.itemCount || 0,
        subcategories: c.subcategories || [],
        is_featured: c.isFeatured !== false,
        display_order: c.displayOrder !== undefined && c.displayOrder !== null ? Number(c.displayOrder) : index + 1,
        is_deleted: Boolean(c.isDeleted),
        updated_at: new Date().toISOString(),
      }));
      let { error } = await client.from('categories').upsert(payloadWithOrder, { onConflict: 'id' });
      if (error && error.message && (error.message.toLowerCase().includes('display_order') || error.message.toLowerCase().includes('icon_name'))) {
        const fallbackPayload = db.categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description || '',
          image: c.image || '',
          item_count: c.itemCount || 0,
          subcategories: c.subcategories || [],
          is_featured: c.isFeatured !== false,
          is_deleted: Boolean(c.isDeleted),
        }));
        const fallbackRes = await client.from('categories').upsert(fallbackPayload, { onConflict: 'id' });
        error = fallbackRes.error;
      }
      if (error) {
        console.error('Error upserting categories:', error.message);
        errors.push(`Categories table error: ${error.message}`);
      }
    }

    // 2. Save Products
    if (db.products?.length) {
      const payload = db.products.map((p) => {
        const safeVariants = Array.isArray(p.variants)
          ? p.variants
          : (Array.isArray(p.variations) ? p.variations : []);
        const safeTags = Array.isArray(p.tags) ? [...p.tags] : [];
        if ((p.isFreeDelivery || p.isFreeShipping) && !safeTags.includes('free-delivery')) {
          safeTags.push('free-delivery');
        } else if (!p.isFreeDelivery && !p.isFreeShipping && safeTags.includes('free-delivery')) {
          const idx = safeTags.indexOf('free-delivery');
          if (idx !== -1) safeTags.splice(idx, 1);
        }

        return {
          id: p.id,
          name: p.name || 'Product',
          slug: p.slug || (p.name || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
          category: p.category || 'General',
          subcategory: p.subcategory || null,
          brand: p.brand || null,
          sku: p.sku || `SKU-${p.id || Date.now()}`,
          regular_price: Number(p.regularPrice) || Number(p.salePrice) || 0,
          sale_price: Number(p.salePrice) || Number(p.regularPrice) || 0,
          cost_price: p.costPrice ? Number(p.costPrice) : null,
          discount_percentage: p.discountPercentage || 0,
          stock_quantity: p.stockQuantity !== undefined ? Number(p.stockQuantity) : 10,
          low_stock_threshold: p.lowStockThreshold || 5,
          rating: p.rating !== undefined && p.rating !== null ? Number(p.rating) : 5,
          review_count: p.reviewCount || 0,
          images: Array.isArray(p.images) ? p.images : [],
          video_url: p.videoUrl || null,
          short_description: p.shortDescription || '',
          full_description: p.fullDescription || '',
          features: Array.isArray(p.features) ? p.features : [],
          specifications: p.specifications || {},
          variations: safeVariants,
          variants: safeVariants,
          attributes: Array.isArray(p.attributes) ? p.attributes : [],
          colors: Array.isArray(p.colors) ? p.colors : [],
          sizes: Array.isArray(p.sizes) ? p.sizes : [],
          is_new: Boolean(p.isNew),
          is_trending: Boolean(p.isTrending),
          is_best_seller: Boolean(p.isBestSeller),
          is_featured: Boolean(p.isFeatured),
          is_flash_sale: Boolean(p.isFlashSale),
          require_advance_delivery: Boolean(p.requireAdvanceDelivery),
          advance_delivery_amount: p.advanceDeliveryAmount ? Number(p.advanceDeliveryAmount) : 0,
          tags: safeTags,
          barcode: p.barcode || null,
          weight_kg: p.weightKg ? Number(p.weightKg) : 0,
          dimensions: p.dimensions || { length: 0, width: 0, height: 0 },
          track_stock: p.trackStock !== undefined ? Boolean(p.trackStock) : true,
          allow_backorder: Boolean(p.allowBackorder),
          related_product_ids: Array.isArray(p.relatedProductIds) ? p.relatedProductIds : [],
          upsell_product_ids: Array.isArray(p.upsellProductIds) ? p.upsellProductIds : [],
          product_status: p.productStatus || 'active',
          seo_title: p.seoTitle || null,
          seo_description: p.seoDescription || null,
          seo_keywords: Array.isArray(p.seoKeywords) ? p.seoKeywords : [],
          display_order: p.displayOrder !== undefined && p.displayOrder !== null ? Number(p.displayOrder) : null,
          updated_at: p.updatedAt || new Date().toISOString(),
          is_deleted: Boolean(p.isDeleted),
        };
      });
      const { error } = await client.from('products').upsert(payload);
      if (error) {
        console.error('Error upserting products:', error.message);
        errors.push(`Products table error: ${error.message}`);
      }
    }

    // 3. Save Banners (including soft-deleted records so deletions propagate to cloud)
    if (db.banners?.length) {
      const payload = db.banners.map((b) => ({
        id: b.id,
        title: typeof b.title === 'string' ? b.title.trim() : '',
        subtitle: b.subtitle || '',
        description: b.description || '',
        image_url: b.image || (b as any).imageUrl || (b as any).image_url || '',
        image: b.image || (b as any).imageUrl || '',
        mobile_image_url:
          typeof (b as any).mobileImageUrl === 'string' && (b as any).mobileImageUrl.trim()
            ? (b as any).mobileImageUrl.trim()
            : null,
        badge:
          typeof (b as any).badge === 'string' && (b as any).badge.trim()
            ? (b as any).badge.trim()
            : null,
        link_url: b.buttonLink || (b as any).linkUrl || 'none',
        button_text: b.buttonText || 'Shop Now',
        position: (b as any).objectPosition || (b as any).position || 'center 50%',
        is_active: Boolean(b.isActive !== false),
        display_order: Number.isFinite(Number(b.displayOrder)) ? Math.max(0, Math.floor(Number(b.displayOrder))) : 0,
        is_deleted: Boolean(b.isDeleted === true),
      }));
      const { error } = await client.from('banners').upsert(payload);
      if (error) {
        console.error('Error upserting banners:', error.message);
        errors.push(`Banners table error: ${error.message}`);
      }
    }

    // 4. Save Coupons
    if (db.coupons?.length) {
      for (const cp of db.coupons) {
        try {
          const ok = await saveCouponToSupabase(cp);
          if (!ok) {
            errors.push(`Coupon '${cp.code}' could not be saved to Supabase`);
          }
        } catch (e: any) {
          console.error(`Error saving coupon '${cp.code}' to Supabase:`, e.message);
          errors.push(`Coupon '${cp.code}' error: ${e.message}`);
        }
      }
    }

    // 5. Save Orders (chunked upsert preserving all 34 columns incl. updated_at, customer_notes & stock_restored) (ORD-11)
    if (db.orders?.length) {
      const payload = db.orders.map((o) => buildSupabaseOrderRow(o));
      const CHUNK_SIZE = 200;
      for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
        const chunk = payload.slice(i, i + CHUNK_SIZE);
        const { error } = await client.from('orders').upsert(chunk);
        if (error) {
          console.error('Error upserting orders chunk:', error.message);
          errors.push(`Orders table error: ${error.message}`);
          break;
        }
      }
    }

    // 6. Save Reviews
    if (db.reviews?.length) {
      const payload = db.reviews.map((r) => ({
        id: r.id,
        product_id: r.productId,
        user_name: r.userName,
        user_phone: r.userPhone || null,
        user_email: r.userEmail || null,
        rating: r.rating,
        comment: r.comment,
        photos: Array.isArray(r.photos) ? r.photos : [],
        date: r.date,
        verified_purchase: Boolean(r.verifiedPurchase),
        user_image: r.userImage || null,
        shop_reply: r.shopReply || null,
        replied_at: r.repliedAt || null,
        status: r.status || 'Approved',
        is_deleted: Boolean(r.isDeleted),
        updated_at: new Date().toISOString(),
      }));
      const { error } = await client.from('reviews').upsert(payload);
      if (error) {
        console.error('Error upserting reviews:', error.message);
        errors.push(`Reviews table error: ${error.message}`);
      }
    }

    // 7. Save Customers
    if (db.customers?.length) {
      const payload = db.customers.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email ? c.email.trim().toLowerCase() : null,
        phone: c.phone || null,
        status: c.status || 'Active',
        joined_date: c.joinedDate || new Date().toISOString().split('T')[0],
        total_orders: c.totalOrders || 0,
        total_spent: c.totalSpent || 0,
        addresses: c.addresses || [],
        wishlist: Array.isArray(c.wishlist) ? c.wishlist : [],
        internal_notes: c.internalNotes || '',
        password_hash: (c as any).password || (c as any).password_hash || null,
        reset_password_token: c.resetPasswordToken || null,
        reset_password_expires: c.resetPasswordExpires || null,
        token_version: Math.max(1, Number(c.tokenVersion) || 1),
        is_deleted: Boolean(c.isDeleted),
        deleted_at: (c as any).deletedAt || null,
        updated_at: c.updatedAt || new Date().toISOString(),
      }));
      const { error } = await client.from('customers').upsert(payload);
      if (error) {
        console.error('Error upserting customers:', error.message);
        errors.push(`Customers table error: ${error.message}`);
      }
    }

    // 8. Save Customer Reviews (Images)
    if (db.customerReviews?.length) {
      const payload = db.customerReviews.map((cr) => ({
        id: cr.id,
        image: cr.image || '',
        title: (cr as any).title || (cr as any).customerName || '',
        display_order: Number(cr.displayOrder) || 0,
        is_active: Boolean(cr.isActive !== false),
        is_deleted: Boolean(cr.isDeleted),
      }));
      const { error } = await client.from('customer_reviews').upsert(payload);
      if (error) {
        console.error('Error upserting customer_reviews:', error.message);
        errors.push(`Customer Reviews table error: ${error.message}`);
      }
    }

    // 9. Save Settings
    if (db.settings) {
      const s = db.settings as any;
      const resolvedAboutPage = normalizeAboutPage(
        pickStoredAboutPage(db.settings) || DEFAULT_ABOUT_PAGE
      );
      const payload = {
        id: 1,
        store_name: db.settings.storeName || s.storeName || 'UniqDrop',
        logo_url: db.settings.logoUrl || s.logoUrl || '',
        favicon_url: s.faviconUrl || '',
        primary_color: db.settings.primaryColor || s.primaryColor || '#2563eb',
        secondary_color: (db.settings as any).secondaryColor || s.secondaryColor || '#0f172a',
        accent_color: db.settings.accentColor || s.accentColor || '#10b981',
        support_email: (db.settings.email !== undefined ? db.settings.email : s.supportEmail) ?? '',
        support_phone: (db.settings.phone !== undefined ? db.settings.phone : s.supportPhone) ?? '',
        whatsapp_number: (db.settings.whatsapp !== undefined ? db.settings.whatsapp : s.whatsappNumber) ?? '',
        support_address: (db.settings.address !== undefined ? db.settings.address : s.supportAddress) ?? '',
        delivery_charge_inside_dhaka: db.settings.shippingFeeInsideDhaka ?? s.deliveryChargeInsideDhaka ?? 60,
        delivery_charge_outside_dhaka: db.settings.shippingFeeOutsideDhaka ?? s.deliveryChargeOutsideDhaka ?? 120,
        min_order_amount: s.minOrderAmount ?? 0,
        free_shipping_threshold: db.settings.freeShippingThreshold ?? 3000,
        announcement_text: db.settings.announcementText || s.announcement_text || '',
        footer_logo_url: s.footerLogoUrl || null,
        footer_description: s.footerDescription || null,
        tagline: db.settings.tagline || s.tagline || null,
        flash_sale_active: Boolean(db.settings.flashSaleActive !== false),
        flash_sale_end_time: db.settings.flashSaleEndTime || '',
        enable_advance_delivery_payment: Boolean(s.enableAdvanceDeliveryPayment || db.settings.enableAdvanceDeliveryGlobally),
        advance_delivery_amount: db.settings.advanceDeliveryAmount || s.advance_delivery_amount || 0,
        advance_delivery_instruction: db.settings.advanceDeliveryInstruction || '',
        bkash_number: db.settings.advancePaymentBkashNumber || s.bkashNumber || '',
        nagad_number: db.settings.advancePaymentNagadNumber || s.nagadNumber || '',
        rocket_number: db.settings.advancePaymentRocketNumber || s.rocketNumber || '',
        facebook_page_url: db.settings.facebookUrl || s.facebookPageUrl || '',
        instagram_url: db.settings.instagramUrl || '',
        youtube_url: db.settings.youtubeUrl || '',
        tiktok_url: db.settings.tiktokUrl || '',
        appearance_settings: (() => {
          const { aboutPage: _stripAbout, ...restAppearance } = (db.settings.appearanceSettings || s.appearanceSettings || {}) as any;
          return {
            ...restAppearance,
            liveChat: db.settings.liveChat || DEFAULT_LIVE_CHAT_SETTINGS,
            paymentMethodsLogos: db.settings.paymentMethodsLogos || (s.appearanceSettings as any)?.paymentMethodsLogos || [],
            showPaymentMethods: db.settings.showPaymentMethods ?? true,
            flashSaleStartTime:
              db.settings.flashSaleStartTime !== undefined
                ? db.settings.flashSaleStartTime
                : (db.settings.appearanceSettings as any)?.flashSaleStartTime || '',
            flashSaleAutoHideOnExpiry:
              typeof db.settings.flashSaleAutoHideOnExpiry === 'boolean'
                ? db.settings.flashSaleAutoHideOnExpiry
                : (db.settings.appearanceSettings as any)?.flashSaleAutoHideOnExpiry ?? true,
            colors: {
              ...((db.settings.appearanceSettings as any)?.colors || {}),
              primaryColor: db.settings.primaryColor || s.primaryColor || '#0160FD',
              secondaryColor: (db.settings as any).secondaryColor || '#0f172a',
              accentColor: db.settings.accentColor || s.accentColor || '#10b981',
              dangerColor: db.settings.dangerColor || s.dangerColor || '#e11d48',
              topbarBgColor: db.settings.topbarBgColor || '#0052d4',
              topbarTextColor: db.settings.topbarTextColor || '#ffffff',
              headerBgColor: db.settings.headerBgColor || '#ffffff',
              headerTextColor: db.settings.headerTextColor || '#0f172a',
              footerBgColor: db.settings.footerBgColor || '#0b1120',
              footerTextColor: db.settings.footerTextColor || '#cbd5e1',
              pageBgColor: db.settings.pageBgColor || '#f8fafc',
              cardBgColor: db.settings.cardBgColor || '#ffffff',
              borderColor: db.settings.borderColor || '#e2e8f0',
              textColor: db.settings.textColor || '#0f172a',
              textMutedColor: db.settings.textMutedColor || '#64748b',
              flashSaleBgGradient: db.settings.flashSaleBgGradient || (s as any).flashSaleBgGradient || 'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)',
            },
          };
        })(),
        legal_policies: sanitizeLegalPoliciesForRead(db.settings.legalPolicies || s.legal_policies),
        feature_toggles: (() => {
          const cleanFt: any = {
            ...(db.settings.featureToggles || s.feature_toggles || {}),
            liveChat: db.settings.liveChat || DEFAULT_LIVE_CHAT_SETTINGS,
          };
          delete cleanFt.guardSettings;
          delete cleanFt.blockedIps;
          delete cleanFt.blockedDevices;
          delete cleanFt.blockedPhones;
          delete cleanFt.fraudLogs;
          delete cleanFt.welcomePopup;
          return cleanFt;
        })(),
        dark_logo_url: s.darkLogoUrl || null,
        business_hours: s.businessHours || null,
        currency_symbol: s.currencySymbol || '৳',
        time_zone: s.timeZone || 'Asia/Dhaka',
        default_language: s.defaultLanguage || 'en',
        maintenance_mode: Boolean(s.maintenanceMode),
        ...(s.checkoutSettings ? { checkout_settings: s.checkoutSettings } : {}),
        ...(s.seoSettings ? { seo_settings: s.seoSettings } : {}),
        ...(s.notificationSettings ? { notification_settings: s.notificationSettings } : {}),
        ...(s.paymentSettings ? { payment_settings: s.paymentSettings } : {}),
        ...(s.courierSettings ? { courier_settings: s.courierSettings } : {}),
        ...(s.trackingSettings ? { tracking_settings: s.trackingSettings } : {}),
        ...(s.marketingSettings ? { marketing_settings: stripEmbeddedLogsFromMarketingSettings(s.marketingSettings) } : {}),
        ...(Array.isArray(s.autoOffers) ? { auto_offers: s.autoOffers } : {}),
        ...(Array.isArray(s.flashSales) ? { flash_sales: s.flashSales } : {}),
        ...(s.reviewSettings ? { review_settings: s.reviewSettings } : {}),
        admin_profile: db.settings.adminProfile || s.adminProfile || null,
        admin_password: db.settings.adminPassword || s.adminPassword || null,
      };
      let { error } = await client.from('store_settings').upsert({
        ...payload,
        about_page: resolvedAboutPage,
      });
      if (error && error.message && error.message.includes('about_page')) {
        const retryRes = await client.from('store_settings').upsert(payload);
        error = retryRes.error;
      }
      if (error) {
        console.error('Error upserting store_settings:', error.message);
        errors.push(`Store Settings table error: ${error.message}`);
      }
    }

    // 9.5 Save Staff Roles
    if ((db as any).roles?.length) {
      const rolesPayload = ((db as any).roles as any[]).map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description || '',
        color: r.color || 'neutral',
        hierarchy_level: Number(r.hierarchyLevel) || 10,
        is_system: Boolean(r.isSystem),
        is_protected: Boolean(r.isProtected),
        permissions: r.permissions || {},
        updated_at: new Date().toISOString(),
      }));
      const { error: rolesSyncErr } = await client.from('staff_roles').upsert(rolesPayload);
      if (rolesSyncErr) {
        console.warn('Note: staff_roles table save:', rolesSyncErr.message);
        errors.push(`Staff roles table error: ${rolesSyncErr.message}`);
      }
    }

    // 10. Save Staff Members
    if ((db as any).staff?.length) {
      const staffList: any[] = (db as any).staff;
      const staffPayload = staffList.map((s) => ({
        id: s.id,
        name: s.name,
        email: s.email,
        phone: s.phone || null,
        role: s.role || 'Order Handler',
        role_id: s.roleId || null,
        status: s.status || 'Active',
        permissions: s.permissions || {},
        custom_permissions: s.customPermissions || null,
        avatar_url: s.avatarUrl || s.avatar_url || null,
        last_login: s.lastLogin || null,
        last_active: s.lastActive || s.lastLogin || null,
        token_version: Number(s.tokenVersion) || 1,
        must_change_password: Boolean(s.mustChangePassword),
        invite_status: s.inviteStatus || 'accepted',
        invited_at: s.invitedAt || null,
        invited_by: s.invitedBy || null,
        password_hash: s.password || null,
        is_deleted: Boolean(s.isDeleted),
        created_at: s.createdAt || new Date().toISOString(),
      }));
      const { error: staffErr } = await client.from('staff_members').upsert(staffPayload);
      if (staffErr) {
        console.warn('Note: staff_members table save:', staffErr.message);
        errors.push(`Staff members table error: ${staffErr.message}`);
      }
    }

    // 11. Save Contact Messages (dedicated public.contact_messages table is authoritative; never mirror into store_settings.feature_toggles)
    if ((db as any).contactMessages?.length) {
      const msgList: any[] = (db as any).contactMessages;
      const msgPayload = msgList.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        subject: m.subject || 'General Inquiry',
        message: m.message,
        status: m.status || 'unread',
        created_at: m.createdAt || new Date().toISOString(),
        updated_at: m.updatedAt || m.createdAt || new Date().toISOString(),
        replied_at: m.repliedAt || null,
        admin_notes: m.adminNotes || null,
        is_deleted: Boolean(m.isDeleted),
      }));
      try {
        const { error: msgErr } = await client.from('contact_messages').upsert(msgPayload, { onConflict: 'id' });
        if (msgErr) {
          console.warn('Note: contact_messages table save:', msgErr.message);
          errors.push(`Contact messages table error: ${msgErr.message}`);
        }
      } catch (e: any) {
        errors.push(`Contact messages error: ${e?.message || 'sync failed'}`);
      }
    }

    // 12. Save Brands
    if (Array.isArray((db as any).brands) && (db as any).brands.length > 0) {
      const brandPayload = (db as any).brands.map((b: any) => ({
        id: b.id,
        name: b.name,
        origin: b.origin || '',
        is_official: b.isOfficial !== false,
        logo_url: b.logoUrl || null,
        website: b.website || null,
        description: b.description || null,
        is_deleted: Boolean(b.isDeleted),
        updated_at: new Date().toISOString(),
      }));
      const { error: brandsSyncErr } = await client.from('brands').upsert(brandPayload);
      if (brandsSyncErr) {
        console.warn('Note: brands table save:', brandsSyncErr.message);
        errors.push(`Brands table error: ${brandsSyncErr.message}`);
      }
    }

    // 13. Save Product Attributes
    if (Array.isArray((db as any).attributes) && (db as any).attributes.length > 0) {
      const attrPayload = (db as any).attributes.map((a: any, idx: number) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        type: a.type || 'button',
        values: Array.isArray(a.values) ? a.values : [],
        is_active: a.isActive !== false,
        display_order: a.displayOrder ?? idx + 1,
        updated_at: new Date().toISOString(),
      }));
      const { error: attrSyncErr } = await client.from('product_attributes').upsert(attrPayload, { onConflict: 'id' });
      if (attrSyncErr) {
        console.warn('Note: product_attributes table save:', attrSyncErr.message);
        errors.push(`Product attributes table error: ${attrSyncErr.message}`);
      }
    }

    // 14. Save Shipping Zones
    if (Array.isArray((db as any).shippingZones) && (db as any).shippingZones.length > 0) {
      const zonePayload = (db as any).shippingZones.map((z: any, idx: number) => ({
        id: z.id,
        name: z.name,
        code: z.code || String(z.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        rate: Number(z.rate) || 0,
        free_shipping_threshold: Number(z.freeShippingThreshold) || 0,
        estimated_delivery_days: z.estimatedDeliveryDays || '1-3 Days',
        cod_available: z.codAvailable !== false,
        extra_kg_rate: Number(z.extraKgRate) || 0,
        districts: Array.isArray(z.districts) ? z.districts : [],
        is_active: z.isActive !== false,
        display_order: z.displayOrder ?? idx + 1,
        updated_at: new Date().toISOString(),
      }));
      const { error: zonesSyncErr } = await client.from('shipping_zones').upsert(zonePayload, { onConflict: 'id' });
      if (zonesSyncErr) {
        console.warn('Note: shipping_zones table save:', zonesSyncErr.message);
        errors.push(`Shipping zones table error: ${zonesSyncErr.message}`);
      }
    }

    // 15. Save Stock Movements (recent 500)
    if (Array.isArray((db as any).stockMovements) && (db as any).stockMovements.length > 0) {
      const allowedReasons = new Set(['manual_adjustment', 'order_placed', 'order_cancelled', 'restock', 'damaged', 'return']);
      const movementPayload = (db as any).stockMovements
        .slice(0, 500)
        .filter((m: any) => m && m.id && Math.trunc(Number(m.changeQty) || 0) !== 0)
        .map((m: any) => ({
          id: m.id,
          product_id: m.productId,
          product_name: m.productName,
          variant_id: m.variantId || null,
          variant_title: m.variantTitle || null,
          change_qty: Math.trunc(Number(m.changeQty) || 0),
          balance_qty: Math.max(0, Math.trunc(Number(m.balanceQty) || 0)),
          reason: allowedReasons.has(String(m.reason || '')) ? m.reason : 'manual_adjustment',
          note: m.note ? String(m.note).trim().slice(0, 500) : null,
          staff_name: String(m.staffName || 'System').trim().slice(0, 120),
          created_at: m.createdAt || new Date().toISOString(),
        }));
      if (movementPayload.length > 0) {
        const { error: smSyncErr } = await client
          .from('stock_movements')
          .upsert(movementPayload, { onConflict: 'id', ignoreDuplicates: true });
        if (smSyncErr) {
          console.warn('Note: stock_movements table save:', smSyncErr.message);
          errors.push(`Stock movements table error: ${smSyncErr.message}`);
        }
      }
    }

    // 16. Save Courier Consignments (recent 300)
    if (Array.isArray((db as any).courierConsignments) && (db as any).courierConsignments.length > 0) {
      const consignmentPayload = ((db as any).courierConsignments as CourierConsignment[]).slice(0, 300).map((c) => ({
        id: c.id,
        order_id: c.orderId,
        courier_name: c.courierName,
        consignment_id: c.consignmentId || null,
        tracking_code: c.trackingCode || null,
        tracking_url: c.trackingUrl || null,
        cod_amount: c.codAmount || 0,
        delivery_charge: c.deliveryCharge || 0,
        courier_status: c.courierStatus || 'Created',
        settlement_status: c.settlementStatus || 'Unsettled',
        settled_at: c.settledAt || null,
        recipient_name: c.recipientName || '',
        recipient_phone: c.recipientPhone || '',
        recipient_address: c.recipientAddress || '',
        district: c.district || null,
        note: c.note || null,
        created_at: c.createdAt || new Date().toISOString(),
        updated_at: c.updatedAt || new Date().toISOString(),
      }));
      const { error: conSyncErr } = await client
        .from('courier_consignments')
        .upsert(consignmentPayload, { onConflict: 'id' });
      if (conSyncErr) {
        console.warn('Note: courier_consignments table save:', conSyncErr.message);
        errors.push(`Courier consignments table error: ${conSyncErr.message}`);
      }
    }

    // 17. Save Payment Transactions (recent 300)
    if (Array.isArray((db as any).paymentTransactions) && (db as any).paymentTransactions.length > 0) {
      const txPayload = ((db as any).paymentTransactions as PaymentTransaction[]).slice(0, 300).map((tx) => ({
        id: tx.id,
        order_id: tx.orderId,
        customer_name: tx.customerName || '',
        customer_phone: tx.customerPhone || '',
        payment_method: tx.paymentMethod || 'COD',
        amount: Number(tx.amount) || 0,
        trx_id: tx.trxId || null,
        sender_number: tx.senderNumber || null,
        status: tx.status || 'Pending',
        verified_by: tx.verifiedBy || null,
        verified_at: tx.verifiedAt || null,
        gateway_reference: tx.gatewayReference || null,
        refund_amount: tx.refundAmount !== undefined ? Number(tx.refundAmount) : null,
        refund_reason: tx.refundReason || null,
        refunded_at: tx.refundedAt || null,
        notes: tx.notes || null,
        created_at: tx.createdAt || new Date().toISOString(),
      }));
      const { error: txSyncErr } = await client
        .from('payment_transactions')
        .upsert(txPayload, { onConflict: 'id' });
      if (txSyncErr) {
        console.warn('Note: payment_transactions table save:', txSyncErr.message);
        errors.push(`Payment transactions table error: ${txSyncErr.message}`);
      }
    }

    // 18. Save Expenses
    if (Array.isArray((db as any).expenses) && (db as any).expenses.length > 0) {
      for (const exp of (db as any).expenses as Expense[]) {
        if (!exp || !exp.id || exp.isDeleted) continue;
        const ok = await saveExpenseToSupabase(exp);
        if (!ok) {
          errors.push(`Expense '${exp.id}' could not be saved to Supabase`);
        }
      }
    }

    // 19. Save Abandoned Checkouts (recent 1000 matching load cap)
    if (Array.isArray((db as any).abandonedCheckouts) && (db as any).abandonedCheckouts.length > 0) {
      const abPayload = ((db as any).abandonedCheckouts as AbandonedCheckout[])
        .slice(0, ABANDONED_MAX_STORED_RECORDS)
        .map((ac) => ({
        id: ac.id,
        customer_name: ac.customerName || '',
        customer_phone: ac.customerPhone,
        customer_email: ac.customerEmail || null,
        shipping_address: ac.shippingAddress || {},
        items: Array.isArray(ac.items) ? ac.items : [],
        subtotal: Number(ac.subtotal) || 0,
        discount_amount: Number(ac.discountAmount) || 0,
        total_amount: Number(ac.totalAmount) || 0,
        delivery_location: ac.deliveryLocation || 'Inside Dhaka',
        status: ac.status || 'Abandoned',
        notes: ac.notes || null,
        created_at: ac.createdAt || new Date().toISOString(),
        updated_at: ac.updatedAt || new Date().toISOString(),
      }));
      const { error: abSyncErr } = await client.from('abandoned_checkouts').upsert(abPayload, { onConflict: 'id' });
      if (abSyncErr) {
        console.warn('Note: abandoned_checkouts table save:', abSyncErr.message);
        errors.push(`Abandoned checkouts table error: ${abSyncErr.message}`);
      }
    }

    // 20. Save Blocked Customers
    if (Array.isArray((db as any).blockedCustomers) && (db as any).blockedCustomers.length > 0) {
      const blkPayload = ((db as any).blockedCustomers as BlockedCustomer[]).map((bc) => ({
        id: bc.id,
        phone: bc.phone,
        name: bc.name || null,
        reason: bc.reason || 'Flagged by Admin',
        blocked_by: bc.blockedBy || 'Admin',
        created_at: bc.createdAt || new Date().toISOString(),
      }));
      const { error: blkSyncErr } = await client.from('blocked_customers').upsert(blkPayload, { onConflict: 'id' });
      if (blkSyncErr) {
        console.warn('Note: blocked_customers table save:', blkSyncErr.message);
        errors.push(`Blocked customers table error: ${blkSyncErr.message}`);
      }
    }

    // 21. Save Welcome Popup Settings
    if ((db as any).welcomePopup) {
      const wpOk = await saveWelcomePopupToSupabase((db as any).welcomePopup);
      if (!wpOk) {
        errors.push('Welcome popup settings could not be saved to Supabase');
      }
    }

    // 22. Save Fake Order Guard Settings & Blocklists
    if ((db as any).guardSettings) {
      const gsOk = await saveGuardSettingsToSupabase((db as any).guardSettings);
      if (!gsOk) {
        errors.push('Fake Order Guard settings could not be saved to Supabase');
      }
    }
    if (Array.isArray((db as any).blockedIps) && (db as any).blockedIps.length > 0) {
      for (const item of (db as any).blockedIps as BlockedIp[]) {
        if (item?.id) await saveBlockedIpToSupabase(item).catch(() => false);
      }
    }
    if (Array.isArray((db as any).blockedDevices) && (db as any).blockedDevices.length > 0) {
      for (const item of (db as any).blockedDevices as BlockedDevice[]) {
        if (item?.id) await saveBlockedDeviceToSupabase(item).catch(() => false);
      }
    }
    if (Array.isArray((db as any).blockedPhones) && (db as any).blockedPhones.length > 0) {
      for (const item of (db as any).blockedPhones as BlockedPhone[]) {
        if (item?.id) await saveBlockedPhoneToSupabase(item).catch(() => false);
      }
    }
    if (Array.isArray((db as any).fraudLogs) && (db as any).fraudLogs.length > 0) {
      const flPayload = ((db as any).fraudLogs as any[]).slice(0, 200).map((fl) => ({
        id: fl.id,
        created_at: fl.createdAt || new Date().toISOString(),
        guard_type: fl.guardType || 'system_failsafe',
        action: fl.action === 'needs_review' ? 'needs_review' : 'blocked',
        masked_phone: fl.maskedPhone || null,
        phone_hash: fl.phoneHash || null,
        ip_hash: fl.ipHash || null,
        device_hash: fl.deviceHash || null,
        reason: fl.reason || 'Fraud Guard Triggered',
        order_id: fl.orderId || null,
        metadata: fl.metadata && typeof fl.metadata === 'object' ? fl.metadata : {},
      }));
      const { error: flSyncErr } = await client
        .from('fraud_logs')
        .upsert(flPayload, { onConflict: 'id', ignoreDuplicates: true });
      if (flSyncErr) {
        console.warn('Note: fraud_logs table save:', flSyncErr.message);
        errors.push(`Fraud logs table error: ${flSyncErr.message}`);
      }
    }

    // 23. Save Recent Activity Logs (recent 500 — aligned with load limit, SL-15)
    if (Array.isArray((db as any).activityLogs) && (db as any).activityLogs.length > 0) {
      const actPayload = ((db as any).activityLogs as any[]).slice(0, 500).map((entry) => ({
        id: entry.id,
        staff_id: entry.staffId || null,
        staff_name: entry.staffName || 'System',
        role: entry.role || null,
        action: entry.action || 'Action performed',
        action_type: entry.actionType || null,
        module: entry.module || 'General',
        target_type: entry.targetType || null,
        target_id: entry.targetId || null,
        details: entry.details && typeof entry.details === 'object' ? entry.details : (entry.details ? { message: String(entry.details) } : {}),
        ip_address: entry.ipAddress || null,
        user_agent: entry.userAgent || null,
        created_at: entry.createdAt || new Date().toISOString(),
      }));
      const { error: actSyncErr } = await client
        .from('activity_logs')
        .upsert(actPayload, { onConflict: 'id', ignoreDuplicates: true });
      if (actSyncErr) {
        console.warn('Note: activity_logs table save:', actSyncErr.message);
        errors.push(`Activity logs table error: ${actSyncErr.message}`);
      }
    }

    return { success: errors.length === 0, errors };
  } catch (err: any) {
    console.error('❌ Exception saving to Supabase:', err);
    return { success: false, errors: [err.message || 'Unknown Supabase exception'] };
  }
}

export async function deleteFromSupabase(
  table: string,
  id: string,
  options?: { stockRestored?: boolean }
): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client) return false;
  try {
    const now = new Date().toISOString();
    let updatePayload: Record<string, any> = { is_deleted: true, updated_at: now };
    if (table === 'customers') {
      updatePayload = { is_deleted: true, deleted_at: now };
    } else if (table === 'orders') {
      updatePayload = {
        is_deleted: true,
        updated_at: now,
        ...(options?.stockRestored !== undefined ? { stock_restored: Boolean(options.stockRestored) } : {}),
      };
    }

    let { error } = await client.from(table).update(updatePayload).eq('id', id);

    // Fallback if updated_at or stock_restored column is not present in the table's schema
    if (error && error.message && (error.message.includes('updated_at') || error.message.includes('stock_restored'))) {
      const fallback = await client.from(table).update({ is_deleted: true }).eq('id', id);
      error = fallback.error;
    }

    if (error) {
      console.warn(`Supabase soft-delete warning on table '${table}' for ID '${id}':`, error.message);
      return false;
    }
    console.log(`🛡️ Preserved record '${id}' in Supabase table '${table}' with is_deleted = true (Admin soft-deletion)`);
    return true;
  } catch (err: any) {
    console.error(`Exception soft-deleting record '${id}' from Supabase table '${table}':`, err.message);
    return false;
  }
}

export async function deleteBatchFromSupabase(
  table: string,
  ids: string[],
  options?: { stockRestored?: boolean }
): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !Array.isArray(ids) || ids.length === 0) return false;
  try {
    const now = new Date().toISOString();
    let updatePayload: Record<string, any> = { is_deleted: true, updated_at: now };
    if (table === 'customers') {
      updatePayload = { is_deleted: true, deleted_at: now };
    } else if (table === 'orders') {
      updatePayload = {
        is_deleted: true,
        updated_at: now,
        ...(options?.stockRestored !== undefined ? { stock_restored: Boolean(options.stockRestored) } : {}),
      };
    }

    let { error } = await client.from(table).update(updatePayload).in('id', ids);

    // Fallback if updated_at or stock_restored column is not present in the table's schema
    if (error && error.message && (error.message.includes('updated_at') || error.message.includes('stock_restored'))) {
      const fallback = await client.from(table).update({ is_deleted: true }).in('id', ids);
      error = fallback.error;
    }

    if (error) {
      console.warn(`Supabase soft-delete warning on table '${table}' for ${ids.length} IDs:`, error.message);
      return false;
    }
    console.log(`🛡️ Bulk soft-deleted ${ids.length} records in Supabase table '${table}'`);
    return true;
  } catch (err: any) {
    console.error(`Exception bulk soft-deleting from Supabase table '${table}':`, err?.message || err);
    return false;
  }
}

export async function deleteCouponFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const cleanId = String(id).trim();
    if (!cleanId) return false;
    const now = new Date().toISOString();

    const { data, error } = await client
      .from('coupons')
      .update({
        is_deleted: true,
        is_active: false,
        deleted_at: now,
        updated_at: now,
      })
      .eq('id', cleanId)
      .select('id');

    if (error) {
      console.warn(`Supabase soft-delete coupon error for '${cleanId}':`, error.message);
      return false;
    }
    if (!Array.isArray(data) || data.length === 0) {
      console.warn(`Supabase soft-delete coupon matched 0 rows for ID '${cleanId}'`);
      return false;
    }
    console.log(`🛡️ Preserved coupon '${cleanId}' in Supabase table 'coupons' with is_deleted = true`);
    return true;
  } catch (err: any) {
    console.error(`Exception soft-deleting coupon '${id}' from Supabase:`, err?.message || err);
    return false;
  }
}

export async function batchUpdateProductDisplayOrdersInSupabase(
  orderedList: Array<{ id: string; displayOrder?: number | null }>
): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !Array.isArray(orderedList) || orderedList.length === 0) return false;
  try {
    const updatePromises = orderedList
      .filter((item) => item && item.id)
      .map((item, idx) => {
        const orderVal =
          item.displayOrder !== undefined && item.displayOrder !== null
            ? Number(item.displayOrder)
            : idx;
        return client
          .from('products')
          .update({
            display_order: orderVal,
          })
          .eq('id', item.id);
      });

    const results = await Promise.all(updatePromises);
    const errors = results.filter((r) => r.error);
    if (errors.length > 0) {
      console.warn(`⚠️ Supabase batch display_order update had ${errors.length} errors:`, errors.map((r) => r.error?.message));
      return false;
    }
    return true;
  } catch (err: any) {
    console.error('❌ Exception in batchUpdateProductDisplayOrdersInSupabase:', err);
    return false;
  }
}

export async function batchUpdateCategoryDisplayOrdersInSupabase(
  orderedList: Array<{ id: string; displayOrder?: number | null }>
): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !Array.isArray(orderedList) || orderedList.length === 0) return false;
  try {
    const updatePromises = orderedList
      .filter((item) => item && item.id)
      .map((item, idx) => {
        const orderVal =
          item.displayOrder !== undefined && item.displayOrder !== null
            ? Number(item.displayOrder)
            : idx + 1;
        return client
          .from('categories')
          .update({
            display_order: orderVal,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id);
      });

    const results = await Promise.all(updatePromises);
    const errors = results.filter((r) => r.error);
    if (errors.length > 0) {
      console.warn(`⚠️ Supabase batch category display_order update had ${errors.length} errors:`, errors.map((r) => r.error?.message));
      return false;
    }
    return true;
  } catch (err: any) {
    console.error('❌ Exception in batchUpdateCategoryDisplayOrdersInSupabase:', err);
    return false;
  }
}

export async function saveProductToSupabaseDetailed(
  p: Product,
  options?: { mode?: 'insert' | 'upsert' }
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !p) return { ok: false, error: 'Database client unavailable' };
  try {
    const safeName = (p.name || 'New Product').trim();
    const safeId = p.id || `prod-${Date.now()}`;
    const safeSlug = p.slug || safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || safeId;
    const safeSku = p.sku || `SKU-${Date.now()}`;
    const safeRegularPrice = Number(p.regularPrice) || Number(p.salePrice) || 0;
    const safeSalePrice = Number(p.salePrice) || safeRegularPrice;
    const safeDesc = p.fullDescription || p.shortDescription || safeName || 'Product details';

    const safeVariants = Array.isArray(p.variants)
      ? p.variants
      : (Array.isArray(p.variations) ? p.variations : []);

    const safeTags = Array.isArray(p.tags) ? [...p.tags] : [];
    if ((p.isFreeDelivery || p.isFreeShipping) && !safeTags.includes('free-delivery')) {
      safeTags.push('free-delivery');
    } else if (!p.isFreeDelivery && !p.isFreeShipping && safeTags.includes('free-delivery')) {
      const idx = safeTags.indexOf('free-delivery');
      if (idx !== -1) safeTags.splice(idx, 1);
    }

    const payload: any = {
      id: safeId,
      name: safeName,
      slug: safeSlug,
      category: p.category || 'Smart Gadgets',
      subcategory: p.subcategory || null,
      brand: p.brand || null,
      sku: safeSku,
      regular_price: safeRegularPrice,
      sale_price: safeSalePrice,
      cost_price: p.costPrice !== undefined && p.costPrice !== null ? Number(p.costPrice) : null,
      discount_percentage: p.discountPercentage || 0,
      stock_quantity: p.stockQuantity !== undefined ? Math.max(0, Number(p.stockQuantity)) : 10,
      low_stock_threshold: p.lowStockThreshold !== undefined ? Math.max(0, Number(p.lowStockThreshold)) : 5,
      rating: p.rating || 5,
      review_count: p.reviewCount || 0,
      images: Array.isArray(p.images) ? p.images : [],
      video_url: p.videoUrl || null,
      short_description: p.shortDescription || '',
      full_description: safeDesc,
      features: Array.isArray(p.features) ? p.features : [],
      specifications: p.specifications || {},
      variations: safeVariants,
      colors: Array.isArray(p.colors) ? p.colors : [],
      sizes: Array.isArray(p.sizes) ? p.sizes : [],
      is_new: Boolean(p.isNew),
      is_trending: Boolean(p.isTrending),
      is_best_seller: Boolean(p.isBestSeller),
      is_featured: Boolean(p.isFeatured),
      is_flash_sale: Boolean(p.isFlashSale),
      require_advance_delivery: Boolean(p.requireAdvanceDelivery),
      advance_delivery_amount: p.advanceDeliveryAmount ? Number(p.advanceDeliveryAmount) : 0,
      tags: safeTags,
      barcode: p.barcode || null,
      weight_kg: p.weightKg ? Number(p.weightKg) : 0,
      dimensions: p.dimensions || { length: 0, width: 0, height: 0 },
      track_stock: p.trackStock !== undefined ? Boolean(p.trackStock) : true,
      allow_backorder: Boolean(p.allowBackorder),
      variants: safeVariants,
      attributes: Array.isArray(p.attributes) ? p.attributes : [],
      related_product_ids: Array.isArray(p.relatedProductIds) ? p.relatedProductIds : [],
      upsell_product_ids: Array.isArray(p.upsellProductIds) ? p.upsellProductIds : [],
      product_status: p.productStatus || 'active',
      seo_title: p.seoTitle || null,
      seo_description: p.seoDescription || null,
      seo_keywords: Array.isArray(p.seoKeywords) ? p.seoKeywords : [],
      display_order: (p.displayOrder !== undefined && p.displayOrder !== null)
        ? Number(p.displayOrder)
        : ((p as any).display_order !== undefined && (p as any).display_order !== null
          ? Number((p as any).display_order)
          : 0),
      updated_at: p.updatedAt || new Date().toISOString(),
      is_deleted: Boolean(p.isDeleted),
    };

    const query =
      options?.mode === 'insert'
        ? client.from('products').insert(payload)
        : client.from('products').upsert(payload, { onConflict: 'id' });

    const { error } = await query;
    if (error) {
      const msg = String(error.message || '');
      const isUniqueViolation =
        error.code === '23505' ||
        msg.toLowerCase().includes('duplicate key') ||
        msg.toLowerCase().includes('unique constraint');
      if (isUniqueViolation) {
        console.warn(`⚠️ Supabase product unique constraint conflict for '${safeId}':`, msg);
        return {
          ok: false,
          conflict: true,
          error: 'A product with this slug, SKU, or ID already exists.',
        };
      }
      console.error(`❌ Supabase immediate save failed for product '${p.id}':`, msg);
      return { ok: false, error: msg || 'Failed to save product to database.' };
    }
    return { ok: true };
  } catch (err: any) {
    console.error(`❌ Exception saving product '${p.id}' to Supabase:`, err);
    return { ok: false, error: err?.message || 'Unexpected error saving product.' };
  }
}

export async function saveProductToSupabase(p: Product): Promise<boolean> {
  const res = await saveProductToSupabaseDetailed(p, { mode: 'upsert' });
  return res.ok;
}

export async function bulkUpdateCategoryFeaturedInSupabase(
  categoryIds: string[],
  isFeatured: boolean
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !Array.isArray(categoryIds) || categoryIds.length === 0) {
    return { ok: false, error: 'Database client or category IDs unavailable' };
  }
  try {
    const { error } = await client
      .from('categories')
      .update({
        is_featured: Boolean(isFeatured),
        updated_at: new Date().toISOString(),
      })
      .in('id', categoryIds);
    if (error) {
      console.error('❌ Supabase bulk category visibility update error:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('❌ Exception in bulkUpdateCategoryFeaturedInSupabase:', err);
    return { ok: false, error: err?.message || 'Unexpected database error' };
  }
}

export async function deleteCategoryFromSupabase(
  categoryId: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !categoryId) return { ok: false, error: 'Database client or category ID unavailable' };
  try {
    const { error } = await client.from('categories').delete().eq('id', categoryId);
    if (error) {
      console.error(`❌ Supabase category delete error (${categoryId}):`, error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error(`❌ Exception deleting category (${categoryId}):`, err);
    return { ok: false, error: err?.message || 'Unexpected database error' };
  }
}

export async function saveCategoryToSupabaseDetailed(
  c: Category,
  options?: { mode?: 'insert' | 'upsert' }
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !c) return { ok: false, error: 'Database client unavailable' };
  try {
    const cleanSubcategories = Array.isArray(c.subcategories)
      ? c.subcategories.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
      : [];

    const payload = {
      id: c.id,
      name: c.name,
      slug: c.slug,
      parent_id: c.parentId || null,
      banner_url: c.bannerUrl || null,
      seo_title: c.seoTitle || null,
      seo_description: c.seoDescription || null,
      icon_name: c.iconName || 'Layers',
      description: c.description || '',
      image: c.image || '',
      item_count: Math.max(0, Number(c.itemCount) || 0),
      subcategories: cleanSubcategories,
      is_featured: c.isFeatured !== false,
      display_order: c.displayOrder !== undefined && c.displayOrder !== null ? Math.max(1, Math.round(Number(c.displayOrder))) : 1,
      is_deleted: Boolean(c.isDeleted),
      updated_at: new Date().toISOString(),
    };

    const query =
      options?.mode === 'insert'
        ? client.from('categories').insert(payload)
        : client.from('categories').upsert(payload, { onConflict: 'id' });

    const { error } = await query;
    if (error) {
      const msg = String(error.message || '');
      const isUniqueViolation =
        error.code === '23505' ||
        msg.toLowerCase().includes('duplicate key') ||
        msg.toLowerCase().includes('unique constraint');
      if (isUniqueViolation) {
        console.warn(`⚠️ Supabase category unique constraint conflict for "${c.name}" (/${c.slug}):`, msg);
        return {
          ok: false,
          conflict: true,
          error: 'A category with this name, slug, or ID already exists.',
        };
      }
      console.error(`❌ Supabase category save error (${c.id}):`, msg);
      return { ok: false, error: msg || 'Failed to save category to database.' };
    }
    return { ok: true };
  } catch (err: any) {
    console.error(`❌ Exception saving category to Supabase:`, err);
    return { ok: false, error: err?.message || 'Unexpected error saving category.' };
  }
}

export async function saveCategoryToSupabase(c: Category): Promise<boolean> {
  const res = await saveCategoryToSupabaseDetailed(c, { mode: 'upsert' });
  return res.ok;
}

export async function saveCustomerReviewToSupabaseDetailed(
  cr: CustomerReviewImage,
  options?: { mode?: 'insert' | 'upsert' }
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !cr) return { ok: false, error: 'Database client unavailable' };
  const mode = options?.mode || 'upsert';
  try {
    const payload = {
      id: cr.id,
      image: cr.image || '',
      title: (cr as any).title || (cr as any).customerName || '',
      display_order: Number(cr.displayOrder) || 1,
      is_active: cr.isActive !== false,
      is_deleted: Boolean(cr.isDeleted),
      updated_at: new Date().toISOString(),
    };
    let { error } =
      mode === 'insert'
        ? await client.from('customer_reviews').insert(payload)
        : await client.from('customer_reviews').upsert(payload);
    if (error && error.message && error.message.toLowerCase().includes('updated_at')) {
      const { updated_at: _omit, ...corePayload } = payload;
      const fallbackRes =
        mode === 'insert'
          ? await client.from('customer_reviews').insert(corePayload)
          : await client.from('customer_reviews').upsert(corePayload);
      error = fallbackRes.error;
    }
    if (error) {
      const isConflict = error.code === '23505';
      console.error('❌ Supabase save customer review error:', error.message);
      return { ok: false, conflict: isConflict, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('❌ Exception saving customer review to Supabase:', err);
    return { ok: false, error: err?.message || 'Database error saving customer review image.' };
  }
}

export async function saveCustomerReviewToSupabase(cr: CustomerReviewImage): Promise<boolean> {
  const res = await saveCustomerReviewToSupabaseDetailed(cr, { mode: 'upsert' });
  return res.ok;
}

export async function batchUpdateCustomerReviewDisplayOrdersInSupabaseDetailed(
  orderedList: Array<{ id: string; displayOrder: number }>
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client) return { ok: false, error: 'Database client unavailable' };
  const validItems = Array.isArray(orderedList)
    ? orderedList.filter((item) => item && typeof item.id === 'string' && item.id.trim() !== '')
    : [];
  if (validItems.length === 0) return { ok: true };

  try {
    const nowIso = new Date().toISOString();
    const results = await runWithConcurrencyLimit(
      validItems.map((item, idx) => async () => {
        const order = Math.max(1, Math.round(Number(item.displayOrder) || idx + 1));
        let { error } = await client
          .from('customer_reviews')
          .update({ display_order: order, updated_at: nowIso })
          .eq('id', item.id);
        if (error && error.message && error.message.toLowerCase().includes('updated_at')) {
          const fallback = await client
            .from('customer_reviews')
            .update({ display_order: order })
            .eq('id', item.id);
          error = fallback.error;
        }
        return { id: item.id, error };
      }),
      4
    );

    const failed = results.find((r) => r.error);
    if (failed?.error) {
      console.warn(`⚠️ Supabase batch customer review display_order update error on '${failed.id}':`, failed.error.message);
      return { ok: false, error: failed.error.message || 'Failed to update customer review order.' };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('❌ Exception in batchUpdateCustomerReviewDisplayOrdersInSupabaseDetailed:', err);
    return { ok: false, error: err?.message || 'Unexpected error updating customer review order.' };
  }
}

export async function saveAttributeToSupabaseDetailed(
  a: ProductAttribute,
  options?: { mode?: 'insert' | 'upsert' }
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !a) return { ok: false, error: 'Database client unavailable' };
  try {
    const payload = {
      id: a.id,
      name: a.name,
      slug: a.slug,
      type: a.type || 'button',
      values: Array.isArray(a.values) ? a.values : [],
      is_active: a.isActive !== false,
      display_order: a.displayOrder || 0,
      updated_at: new Date().toISOString(),
    };
    const query =
      options?.mode === 'insert'
        ? client.from('product_attributes').insert(payload)
        : client.from('product_attributes').upsert(payload, { onConflict: 'id' });
    const { error } = await query;
    if (error) {
      const msg = String(error.message || '');
      const isUniqueViolation =
        error.code === '23505' ||
        msg.toLowerCase().includes('duplicate key') ||
        msg.toLowerCase().includes('unique constraint');
      if (isUniqueViolation) {
        return { ok: false, conflict: true, error: 'An attribute with this name or slug already exists.' };
      }
      console.error('❌ Supabase save attribute error:', msg);
      return { ok: false, error: msg || 'Failed to save attribute to database.' };
    }
    return { ok: true };
  } catch (e: any) {
    console.error('❌ Exception saving attribute to Supabase:', e);
    return { ok: false, error: e?.message || 'Unexpected error saving attribute.' };
  }
}

export async function saveAttributeToSupabase(a: ProductAttribute): Promise<boolean> {
  const res = await saveAttributeToSupabaseDetailed(a, { mode: 'upsert' });
  return res.ok;
}

export async function deleteAttributeFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const { error } = await client.from('product_attributes').delete().eq('id', id);
    if (error) {
      console.error('❌ Supabase delete attribute error:', error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error('❌ Exception deleting attribute from Supabase:', e);
    return false;
  }
}

export interface ShippingZoneSaveResult {
  ok: boolean;
  code?: string;
  message?: string;
}

export async function saveShippingZoneToSupabaseDetailed(
  z: ShippingZone,
  options?: { mode?: 'create' | 'update' | 'upsert' }
): Promise<ShippingZoneSaveResult> {
  const client = getSupabaseServerClient();
  if (!client || !z) {
    return { ok: false, message: 'Supabase client or shipping zone payload unavailable.' };
  }
  const mode = options?.mode || 'upsert';
  try {
    const now = new Date().toISOString();
    const basePayload = {
      name: String(z.name || '').trim().slice(0, 120),
      code: String(z.code || '').trim().toLowerCase().slice(0, 64),
      rate: Math.max(0, Number(z.rate) || 0),
      free_shipping_threshold: Math.max(0, Number(z.freeShippingThreshold) || 0),
      estimated_delivery_days: String(z.estimatedDeliveryDays || '1-3 Days').trim().slice(0, 60) || '1-3 Days',
      cod_available: z.codAvailable !== false,
      extra_kg_rate: Math.max(0, Number(z.extraKgRate) || 0),
      districts: Array.isArray(z.districts) ? z.districts : [],
      is_active: z.isActive !== false,
      display_order: Math.max(0, Math.round(Number(z.displayOrder) || 0)),
      updated_at: now,
    };

    let error: any = null;
    if (mode === 'create') {
      const res = await client.from('shipping_zones').insert({
        id: z.id,
        ...basePayload,
        created_at: z.createdAt || now,
      });
      error = res.error;
    } else if (mode === 'update') {
      const res = await client.from('shipping_zones').update(basePayload).eq('id', z.id);
      error = res.error;
    } else {
      const res = await client
        .from('shipping_zones')
        .upsert({ id: z.id, ...basePayload }, { onConflict: 'id' });
      error = res.error;
    }

    if (error) {
      const errCode = String(error.code || '');
      const errMsg = String(error.message || 'Database error');
      console.error('❌ Supabase save shipping zone error:', errCode, errMsg);
      if (errCode === '23505' || errMsg.toLowerCase().includes('duplicate key')) {
        return {
          ok: false,
          code: 'DUPLICATE_CODE',
          message: `A shipping zone with code "${basePayload.code}" already exists.`,
        };
      }
      if (errCode === '23514' || errMsg.toLowerCase().includes('check constraint')) {
        return {
          ok: false,
          code: 'CONSTRAINT_VIOLATION',
          message: `Shipping zone failed database validation: ${errMsg}`,
        };
      }
      return { ok: false, code: errCode || 'DB_ERROR', message: errMsg };
    }
    return { ok: true };
  } catch (e: any) {
    console.error('❌ Exception saving shipping zone to Supabase:', e);
    return { ok: false, code: 'EXCEPTION', message: e?.message || 'Exception saving shipping zone.' };
  }
}

export async function saveShippingZoneToSupabase(z: ShippingZone): Promise<boolean> {
  const res = await saveShippingZoneToSupabaseDetailed(z, { mode: 'upsert' });
  return res.ok;
}

export async function syncDeliveryChargeSettingInSupabase(patch: {
  shippingFeeInsideDhaka?: number;
  shippingFeeOutsideDhaka?: number;
}): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client) return false;
  const updatePayload: Record<string, any> = { updated_at: new Date().toISOString() };
  if (patch.shippingFeeInsideDhaka !== undefined && Number.isFinite(patch.shippingFeeInsideDhaka)) {
    updatePayload.delivery_charge_inside_dhaka = Math.max(0, patch.shippingFeeInsideDhaka);
  }
  if (patch.shippingFeeOutsideDhaka !== undefined && Number.isFinite(patch.shippingFeeOutsideDhaka)) {
    updatePayload.delivery_charge_outside_dhaka = Math.max(0, patch.shippingFeeOutsideDhaka);
  }
  if (Object.keys(updatePayload).length <= 1) return true;
  try {
    const { error } = await client.from('store_settings').update(updatePayload).eq('id', 1);
    if (error) {
      console.warn('Supabase syncDeliveryChargeSetting warning:', error.message);
      return false;
    }
    return true;
  } catch (e: any) {
    console.warn('Exception syncing delivery charge to store_settings:', e?.message || e);
    return false;
  }
}

export async function deleteShippingZoneFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const { error } = await client.from('shipping_zones').delete().eq('id', id);
    if (error) {
      console.error('❌ Supabase delete shipping zone error:', error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error('❌ Exception deleting shipping zone from Supabase:', e);
    return false;
  }
}

export async function saveStockMovementToSupabase(m: StockMovement): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !m) return false;
  try {
    const allowedReasons = new Set(['manual_adjustment', 'order_placed', 'order_cancelled', 'restock', 'damaged', 'return']);
    const safeReason = allowedReasons.has(String(m.reason || '')) ? m.reason : 'manual_adjustment';
    const safeChangeQty = Math.trunc(Number(m.changeQty) || 0);
    if (safeChangeQty === 0) return false;
    const safeBalanceQty = Math.max(0, Math.trunc(Number(m.balanceQty) || 0));
    const safeNote = m.note ? String(m.note).trim().slice(0, 500) : null;
    const payload = {
      id: m.id,
      product_id: m.productId,
      product_name: m.productName,
      variant_id: m.variantId || null,
      variant_title: m.variantTitle || null,
      change_qty: safeChangeQty,
      balance_qty: safeBalanceQty,
      reason: safeReason,
      note: safeNote,
      staff_name: (m.staffName || 'System').trim().slice(0, 120),
      created_at: m.createdAt || new Date().toISOString(),
    };
    const { error } = await client.from('stock_movements').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.error('❌ Supabase save stock movement error:', error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error('❌ Exception saving stock movement to Supabase:', e);
    return false;
  }
}

export interface AtomicStockAdjustmentResult {
  rpcUnavailable?: boolean;
  success: boolean;
  code?: string;
  error?: string;
  productId?: string;
  actualDelta?: number;
  newTotalStock?: number;
  newVariantStock?: number | null;
  variantId?: string | null;
  variantTitle?: string | null;
  variants?: any[];
  updatedAt?: string;
  movement?: StockMovement;
}

export async function adjustProductStockAtomicInSupabase(params: {
  productId: string;
  delta: number;
  variantId?: string | null;
  reason: string;
  note?: string | null;
  staffName: string;
  movementId?: string;
}): Promise<AtomicStockAdjustmentResult> {
  const client = getSupabaseServerClient();
  if (!client) {
    return { rpcUnavailable: true, success: false, error: 'Supabase client unavailable' };
  }
  try {
    const { data, error } = await client.rpc('adjust_product_stock_atomic', {
      p_product_id: params.productId,
      p_delta: Math.trunc(params.delta),
      p_variant_id: params.variantId || null,
      p_reason: params.reason || 'manual_adjustment',
      p_note: params.note || null,
      p_staff_name: params.staffName || 'Admin',
      p_movement_id: params.movementId || null,
    });
    if (error) {
      const msg = String(error.message || '');
      if (msg.includes('adjust_product_stock_atomic') && (msg.includes('does not exist') || msg.includes('Could not find'))) {
        return { rpcUnavailable: true, success: false, error: msg };
      }
      console.error('❌ Supabase adjust_product_stock_atomic error:', msg);
      return { success: false, code: 'DB_ERROR', error: msg };
    }
    if (!data || typeof data !== 'object') {
      return { success: false, code: 'EMPTY_RPC_RESPONSE', error: 'Unexpected empty response from database.' };
    }
    const result = data as any;
    if (!result.success) {
      return {
        success: false,
        code: result.code || 'ADJUST_FAILED',
        error: result.error || 'Failed to adjust stock in database.',
      };
    }
    const mov = result.movement
      ? {
        id: result.movement.id,
        productId: result.movement.productId,
        productName: result.movement.productName,
        variantId: result.movement.variantId || undefined,
        variantTitle: result.movement.variantTitle || undefined,
        changeQty: Number(result.movement.changeQty) || 0,
        balanceQty: Number(result.movement.balanceQty) || 0,
        reason: result.movement.reason || 'manual_adjustment',
        note: result.movement.note || undefined,
        staffName: result.movement.staffName || 'Admin',
        createdAt: result.movement.createdAt || new Date().toISOString(),
      }
      : undefined;
    return {
      success: true,
      productId: result.productId,
      actualDelta: Number(result.actualDelta) || 0,
      newTotalStock: Number(result.newTotalStock) || 0,
      newVariantStock:
        result.newVariantStock !== undefined && result.newVariantStock !== null
          ? Number(result.newVariantStock)
          : null,
      variantId: result.variantId || null,
      variantTitle: result.variantTitle || null,
      variants: Array.isArray(result.variants) ? result.variants : undefined,
      updatedAt: result.updatedAt || new Date().toISOString(),
      movement: mov,
    };
  } catch (e: any) {
    console.error('❌ Exception in adjustProductStockAtomicInSupabase:', e);
    return { success: false, code: 'EXCEPTION', error: e?.message || 'Database exception' };
  }
}

export async function fetchStockLedgerFromSupabase(options: {
  productId?: string;
  reason?: string;
  limit: number;
  offset: number;
}): Promise<{ movements: StockMovement[]; total: number } | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    let query = client
      .from('stock_movements')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (options.productId) {
      query = query.eq('product_id', options.productId);
    }
    if (options.reason) {
      query = query.eq('reason', options.reason);
    }
    query = query.range(options.offset, options.offset + options.limit - 1);

    const { data, count, error } = await query;
    if (error || !Array.isArray(data)) {
      if (error) console.warn('Supabase fetchStockLedger warning:', error.message);
      return null;
    }

    const movements: StockMovement[] = data.map((sm: any) => ({
      id: sm.id,
      productId: sm.product_id,
      productName: sm.product_name,
      variantId: sm.variant_id || undefined,
      variantTitle: sm.variant_title || undefined,
      changeQty: Number(sm.change_qty) || 0,
      balanceQty: Number(sm.balance_qty) || 0,
      reason: sm.reason || 'manual_adjustment',
      note: sm.note || undefined,
      staffName: sm.staff_name || 'System',
      createdAt: sm.created_at || new Date().toISOString(),
    }));

    return {
      movements,
      total: typeof count === 'number' ? count : movements.length,
    };
  } catch (e: any) {
    console.warn('Exception fetching stock ledger from Supabase:', e?.message || e);
    return null;
  }
}

function nonEmptyObjectOrNull(val: unknown): Record<string, any> | null {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
  return Object.keys(val as Record<string, any>).length > 0 ? (val as Record<string, any>) : null;
}

/**
 * Canonical Supabase `public.orders` row -> domain `Order` mapper (all 34 columns preserved) (ORD-10, ORD-11).
 */
export function mapSupabaseOrderRow(o: any): Order {
  const rawAddr = o.shipping_address && typeof o.shipping_address === 'object' ? o.shipping_address : {};
  const { advancePayment: legacyAddrAdvance, ...cleanShippingAddress } = rawAddr as any;
  const courierObj = nonEmptyObjectOrNull(o.courier);
  const fraudRiskObj = nonEmptyObjectOrNull(o.fraud_risk);

  return {
    id: o.id,
    customerId: o.customer_id || undefined,
    createdAt: o.created_at,
    updatedAt: o.updated_at || o.created_at || new Date().toISOString(),
    customerName: o.customer_name,
    customerEmail: o.customer_email || '',
    customerPhone: o.customer_phone,
    shippingAddress: cleanShippingAddress,
    deliveryLocation: o.delivery_location,
    deliveryFee: Number(o.delivery_fee) || 0,
    items: Array.isArray(o.items) ? o.items : [],
    subtotal: Number(o.subtotal) || 0,
    discountAmount: Number(o.discount_amount) || 0,
    couponCode: o.coupon_code || o.couponCode || undefined,
    totalAmount: Number(o.total_amount) || 0,
    paymentMethod: o.payment_method,
    paymentStatus: o.payment_status,
    orderStatus: o.order_status,
    trackingHistory: Array.isArray(o.tracking_history) ? o.tracking_history : [],
    customerNotes:
      o.customer_notes && !String(o.customer_notes).startsWith('[ADVANCE PAYMENT]')
        ? o.customer_notes
        : rawAddr?.orderNotes && !String(rawAddr.orderNotes).startsWith('[ADVANCE PAYMENT]')
        ? rawAddr.orderNotes
        : undefined,
    internalNotes: o.internal_notes || undefined,
    advancePayment: o.advance_payment || legacyAddrAdvance || undefined,
    courier: (courierObj as Order['courier']) || undefined,
    cancelReason: o.cancel_reason || undefined,
    returnReason: o.return_reason || undefined,
    refundReason: o.refund_reason || undefined,
    ipAddress: o.ip_address || undefined,
    deviceFingerprint: o.device_fingerprint || undefined,
    trackingMeta: o.tracking_meta || undefined,
    capiDispatchedAt: o.capi_dispatched_at || undefined,
    isFlaggedFraud: Boolean(o.is_flagged_fraud),
    fraudRisk: (fraudRiskObj as Order['fraudRisk']) || undefined,
    stockRestored: Boolean(o.stock_restored),
    isDeleted: Boolean(o.is_deleted),
  };
}

function buildSupabaseOrderRow(o: Order): Record<string, any> {
  const rawAddr = o.shippingAddress && typeof o.shippingAddress === 'object' ? o.shippingAddress : ({} as any);
  const { advancePayment: _stripAdv, ...cleanAddr } = rawAddr as any;
  return {
    id: o.id,
    customer_id: o.customerId || null,
    created_at: o.createdAt || new Date().toISOString(),
    updated_at: o.updatedAt || new Date().toISOString(),
    customer_name: o.customerName,
    customer_email: o.customerEmail || '',
    customer_phone: o.customerPhone,
    shipping_address: {
      ...cleanAddr,
      ...(o.customerNotes || cleanAddr?.orderNotes ? { orderNotes: o.customerNotes || cleanAddr.orderNotes } : {}),
    },
    delivery_location: o.deliveryLocation,
    delivery_fee: Number(o.deliveryFee) || 0,
    items: Array.isArray(o.items) ? o.items : [],
    subtotal: Number(o.subtotal) || 0,
    discount_amount: Number(o.discountAmount) || 0,
    coupon_code: o.couponCode || null,
    total_amount: Number(o.totalAmount) || 0,
    payment_method: o.paymentMethod,
    payment_status: o.paymentStatus,
    order_status: o.orderStatus,
    tracking_history: Array.isArray(o.trackingHistory) ? o.trackingHistory : [],
    customer_notes: o.customerNotes || null,
    internal_notes: o.internalNotes || null,
    courier: nonEmptyObjectOrNull(o.courier),
    cancel_reason: o.cancelReason || null,
    return_reason: o.returnReason || null,
    refund_reason: o.refundReason || null,
    ip_address: o.ipAddress || null,
    device_fingerprint: o.deviceFingerprint || null,
    is_flagged_fraud: Boolean(o.isFlaggedFraud),
    fraud_risk: nonEmptyObjectOrNull(o.fraudRisk),
    advance_payment: o.advancePayment || null,
    tracking_meta: o.trackingMeta || null,
    capi_dispatched_at: o.capiDispatchedAt || null,
    stock_restored: Boolean((o as any).stockRestored),
    is_deleted: Boolean(o.isDeleted),
  };
}

export async function saveOrderToSupabase(o: Order): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !o) return false;
  try {
    const fullPayload = buildSupabaseOrderRow(o);
    let { error } = await client.from('orders').upsert(fullPayload);
    if (
      error &&
      error.message &&
      (error.message.includes('advance_payment') ||
        error.message.includes('tracking_meta') ||
        error.message.includes('capi_dispatched_at') ||
        error.message.includes('stock_restored') ||
        error.message.includes('customer_notes'))
    ) {
      const {
        advance_payment: _ap,
        tracking_meta: _tm,
        capi_dispatched_at: _cd,
        stock_restored: _sr,
        customer_notes: _cn,
        ...basePayload
      } = fullPayload;
      const retry = await client.from('orders').upsert(basePayload);
      error = retry.error;
    }
    if (error) {
      console.error(`❌ Supabase order save error:`, error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.error(`❌ Exception saving order to Supabase:`, err);
    return false;
  }
}

/**
 * Atomic cross-instance Compare-And-Swap (CAS) claim on public.orders.capi_dispatched_at.
 * Guarantees at-most-once Meta CAPI Purchase dispatch even when gateway success & IPN callbacks
 * arrive concurrently across multiple server replicas.
 */
export async function claimOrderCapiDispatchInSupabase(
  orderId: string,
  claimedAtIso: string
): Promise<'claimed' | 'already_dispatched' | 'unavailable'> {
  const client = getSupabaseServerClient();
  if (!client || !orderId) return 'unavailable';
  try {
    const { data, error } = await client
      .from('orders')
      .update({ capi_dispatched_at: claimedAtIso })
      .eq('id', orderId)
      .is('capi_dispatched_at', null)
      .select('id');
    if (error) {
      return 'unavailable';
    }
    if (Array.isArray(data) && data.length > 0) {
      return 'claimed';
    }
    return 'already_dispatched';
  } catch {
    return 'unavailable';
  }
}

export async function releaseOrderCapiDispatchClaimInSupabase(orderId: string): Promise<void> {
  const client = getSupabaseServerClient();
  if (!client || !orderId) return;
  try {
    await client.from('orders').update({ capi_dispatched_at: null }).eq('id', orderId);
  } catch {
    // non-fatal
  }
}

export async function saveOrderTrackingMetaInSupabase(
  orderId: string,
  trackingMeta: Record<string, any> | null,
  capiDispatchedAt?: string | null
): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !orderId) return false;
  try {
    const patch: Record<string, any> = { tracking_meta: trackingMeta };
    if (capiDispatchedAt !== undefined) {
      patch.capi_dispatched_at = capiDispatchedAt;
    }
    const { error } = await client.from('orders').update(patch).eq('id', orderId);
    return !error;
  } catch {
    return false;
  }
}

export async function saveAbandonedCheckoutToSupabase(ac: AbandonedCheckout): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !ac) return false;
  try {
    const payload = {
      id: ac.id,
      customer_name: ac.customerName || null,
      customer_phone: ac.customerPhone,
      customer_email: ac.customerEmail || null,
      shipping_address: ac.shippingAddress || {},
      items: ac.items || [],
      subtotal: Number(ac.subtotal) || 0,
      discount_amount: Number(ac.discountAmount) || 0,
      total_amount: Number(ac.totalAmount) || 0,
      delivery_location: ac.deliveryLocation || 'Inside Dhaka',
      status: ac.status || 'Abandoned',
      notes: ac.notes || null,
      created_at: ac.createdAt || new Date().toISOString(),
      updated_at: ac.updatedAt || new Date().toISOString(),
    };
    const { error } = await client.from('abandoned_checkouts').upsert(payload);
    if (error) {
      console.warn('Supabase save abandoned checkout error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving abandoned checkout to Supabase:', err);
    return false;
  }
}

export async function deleteAbandonedCheckoutFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const { error } = await client.from('abandoned_checkouts').delete().eq('id', id);
    if (error) {
      console.warn('Supabase delete abandoned checkout error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception deleting abandoned checkout from Supabase:', err);
    return false;
  }
}

export async function saveBlockedCustomerToSupabase(bc: BlockedCustomer): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !bc) return false;
  try {
    const payload = {
      id: bc.id,
      phone: bc.phone,
      name: bc.name || null,
      reason: bc.reason,
      blocked_by: bc.blockedBy || 'Admin',
      created_at: bc.createdAt || new Date().toISOString(),
    };
    const { error } = await client.from('blocked_customers').upsert(payload, { onConflict: 'phone' });
    if (error) {
      console.warn('Supabase save blocked customer error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving blocked customer to Supabase:', err);
    return false;
  }
}

export async function deleteBlockedCustomerFromSupabase(idOrPhone: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !idOrPhone) return false;
  try {
    const cleanRaw = String(idOrPhone).trim();
    const digits = cleanRaw.replace(/\D/g, '');
    const normBd =
      digits.length === 13 && digits.startsWith('8801')
        ? digits.slice(2)
        : digits.length === 14 && digits.startsWith('88001')
          ? digits.slice(3)
          : digits.length === 10 && digits.startsWith('1')
            ? `0${digits}`
            : digits;

    const phoneCandidates = Array.from(new Set([cleanRaw, digits, normBd].filter((v) => v && v.length >= 10)));

    const { error: idErr } = await client.from('blocked_customers').delete().eq('id', cleanRaw);
    if (idErr) {
      console.warn('Supabase delete blocked customer by id error:', idErr.message);
      return false;
    }

    if (phoneCandidates.length > 0) {
      const { error: phoneErr } = await client.from('blocked_customers').delete().in('phone', phoneCandidates);
      if (phoneErr) {
        console.warn('Supabase delete blocked customer by phone error:', phoneErr.message);
        return false;
      }
    }
    return true;
  } catch (err) {
    console.warn('Exception deleting blocked customer from Supabase:', err);
    return false;
  }
}

// --- Fake Order Guard Supabase Helpers ---

export async function saveGuardSettingsToSupabase(gs: GuardSettings): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !gs) return false;
  try {
    const payload: any = {
      id: 'default',
      is_enabled: gs.isEnabled !== false,
      ip_block_enabled: gs.ipBlockEnabled !== false,
      auto_block_ip_on_cancel: Boolean(gs.autoBlockIpOnCancel),
      phone_blacklist_enabled: gs.phoneBlacklistEnabled !== false,
      fake_number_detection_enabled: gs.fakeNumberDetectionEnabled !== false,
      device_fingerprint_block_enabled: gs.deviceFingerprintBlockEnabled !== false,
      velocity_limit_enabled: gs.velocityLimitEnabled !== false,
      velocity_max_orders: Number(gs.velocityMaxOrders) || 3,
      velocity_window_minutes: Number(gs.velocityWindowMinutes) || 15,
      duplicate_order_detection_enabled: gs.duplicateOrderDetectionEnabled !== false,
      duplicate_window_hours: Number(gs.duplicateWindowHours) || 24,
      customer_history_check_enabled: gs.customerHistoryCheckEnabled !== false,
      customer_history_threshold: Number(gs.customerHistoryThreshold) || 2,
      customer_history_action: gs.customerHistoryAction || 'needs_review',
      cod_limit_for_new_customers_enabled: gs.codLimitForNewCustomersEnabled !== false,
      max_cod_amount_for_new_customers: Number(gs.maxCodAmountForNewCustomers) || 2000,
      cod_limit_action: gs.codLimitAction || 'needs_review',
      telegram_alerts_enabled: gs.telegramAlertsEnabled !== false,
      telegram_bot_token: gs.telegramBotToken || '',
      telegram_chat_id: gs.telegramChatId || '',
      updated_at: new Date().toISOString(),
    };

    // Upsert directly to dedicated guard_settings table (authoritative source of truth)
    const { error: upsertErr } = await client.from('guard_settings').upsert(payload, { onConflict: 'id' });
    if (upsertErr) {
      console.error('❌ [saveGuardSettingsToSupabase] Supabase upsert failed:', upsertErr.message);
      return false;
    }

    return true;
  } catch (err) {
    console.error('❌ Exception saving guard settings to Supabase:', err);
    return false;
  }
}

export async function saveLiveChatSettingsToSupabase(chat: LiveChatSettings): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !chat) return false;
  try {
    const { data: curr, error: readErr } = await client
      .from('store_settings')
      .select('feature_toggles, appearance_settings')
      .eq('id', 1)
      .single();
    if (readErr || !curr) {
      console.warn('Failed to load store_settings row 1 before updating liveChat:', readErr?.message || 'missing row');
      return false;
    }
    const toggles: any = { ...(curr.feature_toggles || {}) };
    delete toggles.guardSettings;
    delete toggles.blockedIps;
    delete toggles.blockedDevices;
    delete toggles.blockedPhones;
    delete toggles.fraudLogs;
    delete toggles.welcomePopup;
    const appearance: any = { ...(curr.appearance_settings || {}) };
    toggles.liveChat = chat;
    appearance.liveChat = chat;
    const { data: updatedRows, error } = await client
      .from('store_settings')
      .update({
        feature_toggles: toggles,
        appearance_settings: appearance,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)
      .select('id');
    if (error || !updatedRows || updatedRows.length === 0) {
      console.warn('Failed to update liveChat in store_settings:', error?.message || '0 rows updated');
      return false;
    }
    return true;
  } catch (e) {
    console.warn('Failed to save liveChat to Supabase:', e);
    return false;
  }
}

export async function saveWelcomePopupToSupabase(wp: WelcomePopupSettings): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !wp) return false;
  try {
    const payload: any = {
      id: wp.id || 'default',
      is_enabled: wp.isEnabled !== false,
      popup_type: wp.popupType || 'offer_card',
      version: Number(wp.version) || 1,
      settings: {
        icon: wp.icon || 'gift',
        badge: wp.badge || '',
        headline: wp.headline || '',
        highlightText: wp.highlightText || '',
        subtext: wp.subtext || '',
        footerNote: wp.footerNote || '',
        ctaText: wp.ctaText || 'পণ্য বেছে নিন',
        ctaLink: wp.ctaLink || '/shop',
        ctaSubtext: wp.ctaSubtext || '',
        secondaryCtaText: wp.secondaryCtaText || '',
        secondaryCtaLink: wp.secondaryCtaLink || '',
        bannerImage: wp.bannerImage || '',
        bannerAlt: wp.bannerAlt || 'Special Offer',
        bannerFit: wp.bannerFit || 'cover',
        bannerLink: typeof wp.bannerLink === 'string' ? wp.bannerLink.trim() : '',
        bannerMode: wp.bannerMode || 'full',
        showDontShowAgain: wp.showDontShowAgain !== false,
        dontShowAgainText: wp.dontShowAgainText || "Don't show again",
        dontShowAgainBgColor: wp.dontShowAgainBgColor || '#f97316',
        dontShowAgainHours: Math.max(1, Math.min(720, Math.floor(Number(wp.dontShowAgainHours) || 1))),
        productGrid: Array.isArray(wp.productGrid) ? wp.productGrid : [],
        styling: wp.styling || DEFAULT_WELCOME_POPUP_SETTINGS.styling,
        timer: wp.timer || DEFAULT_WELCOME_POPUP_SETTINGS.timer,
        rules: wp.rules || DEFAULT_WELCOME_POPUP_SETTINGS.rules,
      },
      updated_at: new Date().toISOString(),
    };

    // Upsert directly to authoritative public.welcome_popups table
    const { error: upsertErr } = await client.from('welcome_popups').upsert(payload, { onConflict: 'id' });
    if (upsertErr) {
      console.error('❌ [saveWelcomePopupToSupabase] Supabase upsert failed:', upsertErr.message);
      return false;
    }

    return true;
  } catch (err) {
    console.error('❌ Exception saving welcome popup to Supabase:', err);
    return false;
  }
}

export async function uploadWelcomePopupImageToSupabase(
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<string | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    const cleanFileName = `welcome-${Date.now()}-${fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const { error: uploadError } = await client.storage
      .from('welcome-popups')
      .upload(cleanFileName, fileBuffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) {
      console.warn('Supabase storage upload error:', uploadError.message);
      return null;
    }

    const { data } = client.storage.from('welcome-popups').getPublicUrl(cleanFileName);
    return data?.publicUrl || null;
  } catch (err) {
    console.error('Upload to Supabase Storage failed:', err);
    return null;
  }
}

export async function saveBlockedIpToSupabase(item: BlockedIp): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !item) return false;
  try {
    const { error } = await client.from('blocked_ips').upsert({
      id: item.id,
      ip_address: item.ipAddress,
      reason: item.reason || 'Flagged by Admin',
      created_at: item.createdAt || new Date().toISOString(),
      created_by: item.createdBy || 'Admin',
    }, { onConflict: 'ip_address' });
    if (error) {
      console.error('❌ [saveBlockedIpToSupabase] Error:', error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.error('❌ [saveBlockedIpToSupabase] Exception:', err?.message || err);
    return false;
  }
}

export async function deleteBlockedIpFromSupabase(idOrIp: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !idOrIp) return false;
  try {
    const [resById, resByIp] = await Promise.all([
      client.from('blocked_ips').delete().eq('id', idOrIp),
      client.from('blocked_ips').delete().eq('ip_address', idOrIp),
    ]);
    if (resById.error || resByIp.error) {
      console.error('❌ [deleteBlockedIpFromSupabase] Error:', resById.error?.message || resByIp.error?.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.error('❌ [deleteBlockedIpFromSupabase] Exception:', err?.message || err);
    return false;
  }
}

export async function saveBlockedDeviceToSupabase(item: BlockedDevice): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !item) return false;
  try {
    const { error } = await client.from('blocked_devices').upsert({
      id: item.id,
      fingerprint_hash: item.fingerprintHash,
      device_info: item.deviceInfo || '',
      reason: item.reason || 'Flagged by Admin',
      created_at: item.createdAt || new Date().toISOString(),
      created_by: item.createdBy || 'Admin',
    }, { onConflict: 'fingerprint_hash' });
    if (error) {
      console.error('❌ [saveBlockedDeviceToSupabase] Error:', error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.error('❌ [saveBlockedDeviceToSupabase] Exception:', err?.message || err);
    return false;
  }
}

export async function deleteBlockedDeviceFromSupabase(idOrHash: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !idOrHash) return false;
  try {
    const [resById, resByHash] = await Promise.all([
      client.from('blocked_devices').delete().eq('id', idOrHash),
      client.from('blocked_devices').delete().eq('fingerprint_hash', idOrHash),
    ]);
    if (resById.error || resByHash.error) {
      console.error('❌ [deleteBlockedDeviceFromSupabase] Error:', resById.error?.message || resByHash.error?.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.error('❌ [deleteBlockedDeviceFromSupabase] Exception:', err?.message || err);
    return false;
  }
}

export async function saveBlockedPhoneToSupabase(item: BlockedPhone): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !item) return false;
  try {
    const [legacyOk, phoneRes] = await Promise.all([
      saveBlockedCustomerToSupabase({
        id: item.id,
        phone: item.phone,
        reason: item.reason || 'Flagged by Admin',
        blockedBy: item.createdBy || 'Admin',
        createdAt: item.createdAt || new Date().toISOString(),
      }),
      client.from('blocked_phones').upsert({
        id: item.id,
        phone: item.phone,
        reason: item.reason || 'Flagged by Admin',
        created_at: item.createdAt || new Date().toISOString(),
        created_by: item.createdBy || 'Admin',
      }, { onConflict: 'phone' }),
    ]);
    if (phoneRes.error) {
      console.error('❌ [saveBlockedPhoneToSupabase] Error:', phoneRes.error.message);
      return false;
    }
    return legacyOk && !phoneRes.error;
  } catch (err: any) {
    console.error('❌ [saveBlockedPhoneToSupabase] Exception:', err?.message || err);
    return false;
  }
}

export async function deleteBlockedPhoneFromSupabase(idOrPhone: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !idOrPhone) return false;
  try {
    const [, resById, resByPhone] = await Promise.all([
      deleteBlockedCustomerFromSupabase(idOrPhone),
      client.from('blocked_phones').delete().eq('id', idOrPhone),
      client.from('blocked_phones').delete().eq('phone', idOrPhone),
    ]);
    if (resById.error || resByPhone.error) {
      console.error('❌ [deleteBlockedPhoneFromSupabase] Error:', resById.error?.message || resByPhone.error?.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.error('❌ [deleteBlockedPhoneFromSupabase] Exception:', err?.message || err);
    return false;
  }
}

export async function saveFraudLogToSupabase(log: FraudLog): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !log) return false;
  try {
    const { error } = await client.from('fraud_logs').insert({
      id: log.id,
      created_at: log.createdAt || new Date().toISOString(),
      guard_type: log.guardType,
      action: log.action || 'blocked',
      masked_phone: log.maskedPhone || null,
      phone_hash: log.phoneHash || null,
      ip_hash: log.ipHash || null,
      device_hash: log.deviceHash || null,
      reason: log.reason,
      order_id: log.orderId || null,
      metadata: log.metadata || {},
    });
    if (error) {
      console.warn('⚠️ [saveFraudLogToSupabase] Supabase insert warning:', error.message);
    }
    return !error;
  } catch (err: any) {
    console.warn('⚠️ [saveFraudLogToSupabase] Supabase insert error:', err?.message || err);
    return false;
  }
}

export async function clearFraudLogsFromSupabase(): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client) return false;
  try {
    const { error } = await client.from('fraud_logs').delete().neq('id', 'placeholder');
    return !error;
  } catch {
    return false;
  }
}

export async function saveCustomerToSupabase(c: Customer): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !c) return false;
  try {
    const payload = {
      id: c.id,
      name: c.name || 'Customer',
      email: c.email ? c.email.trim().toLowerCase() : null,
      phone: c.phone || null,
      status: c.status || 'Active',
      joined_date: c.joinedDate || new Date().toISOString().split('T')[0],
      total_orders: c.totalOrders || 0,
      total_spent: c.totalSpent || 0,
      addresses: Array.isArray(c.addresses) ? c.addresses : [],
      wishlist: Array.isArray(c.wishlist) ? c.wishlist : [],
      internal_notes: c.internalNotes || '',
      password_hash: (c as any).password || (c as any).password_hash || null,
      reset_password_token: c.resetPasswordToken || null,
      reset_password_expires: c.resetPasswordExpires || null,
      token_version: Math.max(1, Number(c.tokenVersion) || 1),
      is_deleted: Boolean(c.isDeleted),
      deleted_at: (c as any).deletedAt || null,
      updated_at: c.updatedAt || new Date().toISOString(),
    };
    const { error } = await client.from('customers').upsert(payload);
    if (error) {
      console.error(`❌ Supabase customer save error:`, error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.error(`❌ Exception saving customer to Supabase:`, err);
    return false;
  }
}

export async function saveCourierConsignmentToSupabase(c: CourierConsignment): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !c) return false;
  try {
    const payload = {
      id: c.id,
      order_id: c.orderId,
      courier_name: c.courierName,
      consignment_id: c.consignmentId || null,
      tracking_code: c.trackingCode || null,
      tracking_url: c.trackingUrl || null,
      cod_amount: c.codAmount || 0,
      delivery_charge: c.deliveryCharge || 0,
      courier_status: c.courierStatus || 'Created',
      settlement_status: c.settlementStatus || 'Unsettled',
      settled_at: c.settledAt || null,
      recipient_name: c.recipientName || '',
      recipient_phone: c.recipientPhone || '',
      recipient_address: c.recipientAddress || '',
      district: c.district || null,
      note: c.note || null,
      created_at: c.createdAt || new Date().toISOString(),
      updated_at: c.updatedAt || new Date().toISOString(),
    };
    const { error } = await client.from('courier_consignments').upsert(payload);
    if (error) {
      console.warn('Supabase save courier consignment error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving courier consignment to Supabase:', err);
    return false;
  }
}

export async function savePaymentTransactionToSupabase(tx: PaymentTransaction): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !tx) return false;
  try {
    const payload = {
      id: tx.id,
      order_id: tx.orderId,
      customer_name: tx.customerName || null,
      customer_phone: tx.customerPhone || null,
      payment_method: tx.paymentMethod,
      amount: tx.amount || 0,
      trx_id: tx.trxId || null,
      sender_number: tx.senderNumber || null,
      status: tx.status || 'Pending',
      verified_by: tx.verifiedBy || null,
      verified_at: tx.verifiedAt || null,
      gateway_reference: tx.gatewayReference || null,
      refund_amount: tx.refundAmount || 0,
      refund_reason: tx.refundReason || null,
      refunded_at: tx.refundedAt || null,
      notes: tx.notes || null,
      created_at: tx.createdAt || new Date().toISOString(),
    };
    const { error } = await client.from('payment_transactions').upsert(payload);
    if (error) {
      console.warn('Supabase save payment transaction error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving payment transaction to Supabase:', err);
    return false;
  }
}

const BRAND_IDENTITY_ONLY_KEYS = new Set([
  'storeName',
  'tagline',
  'footerDescription',
  'logoUrl',
  'footerLogoUrl',
  'faviconUrl',
  'showPaymentMethods',
  'phone',
  'supportPhone',
  'whatsapp',
  'email',
  'supportEmail',
  'address',
  'supportAddress',
]);

const THEME_COLOR_DB_KEYS = new Set([
  'primaryColor',
  'secondaryColor',
  'accentColor',
  'dangerColor',
  'topbarBgColor',
  'topbarTextColor',
  'headerBgColor',
  'headerTextColor',
  'footerBgColor',
  'footerTextColor',
  'pageBgColor',
  'cardBgColor',
  'borderColor',
  'textColor',
  'textMutedColor',
]);

const TOPBAR_APPEARANCE_DB_KEYS = new Set([
  'showTopBar',
  'topbarMode',
  'showBreakingNotice',
  'breakingNoticeBadgeText',
  'breakingNoticeBadgeGradient',
  'breakingNoticeIcon',
  'breakingNoticeText',
  'breakingNoticeSpeed',
  'breakingNoticePulseDot',
  'breakingNoticeLink',
  'breakingNoticeShowOnMobile',
]);

const SOCIAL_DB_KEYS = new Set([
  'facebookUrl',
  'facebookPageUrl',
  'instagramUrl',
  'youtubeUrl',
  'tiktokUrl',
]);

const ADVANCE_DELIVERY_DB_KEYS = new Set([
  'enableAdvanceDeliveryGlobally',
  'enableAdvanceDeliveryPayment',
  'advanceDeliveryAmount',
  'advanceDeliveryInstruction',
  'advancePaymentBkashNumber',
  'advancePaymentNagadNumber',
  'advancePaymentRocketNumber',
  'bkashNumber',
  'nagadNumber',
  'rocketNumber',
  'paymentSettings',
]);

const FLASH_SALE_DB_KEYS = new Set([
  'flashSaleActive',
  'flashSaleStartTime',
  'flashSaleEndTime',
  'flashSaleAutoHideOnExpiry',
  'flashSaleBgGradient',
  'flashSales',
]);

const GENERAL_STORE_DB_KEYS = new Set([
  'shippingFeeInsideDhaka',
  'deliveryChargeInsideDhaka',
  'shippingFeeOutsideDhaka',
  'deliveryChargeOutsideDhaka',
  'minOrderAmount',
  'freeShippingThreshold',
  'darkLogoUrl',
  'businessHours',
  'currencySymbol',
  'timeZone',
  'defaultLanguage',
  'maintenanceMode',
  'checkoutSettings',
  'seoSettings',
  'notificationSettings',
  'reviewSettings',
  'paymentMethodsLogos',
  'appearanceSettings',
  'featureToggles',
  'adminProfile',
  'adminPassword',
]);

const BRAND_OR_THEME_ONLY_KEYS = new Set([
  ...BRAND_IDENTITY_ONLY_KEYS,
  ...THEME_COLOR_DB_KEYS,
  'announcementText',
  ...TOPBAR_APPEARANCE_DB_KEYS,
  ...SOCIAL_DB_KEYS,
  ...ADVANCE_DELIVERY_DB_KEYS,
  ...FLASH_SALE_DB_KEYS,
  ...GENERAL_STORE_DB_KEYS,
  'liveChat',
  'trackingSettings',
  'courierSettings',
  'aboutPage',
  'legalPolicies',
  'autoOffers',
  'marketingSettings',
]);

export async function loadAboutPageFromSupabase(): Promise<AboutPageSettings | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('store_settings')
      .select('about_page, appearance_settings, legal_policies')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) return null;
    const picked = pickStoredAboutPage(data);
    return picked ? normalizeAboutPage(picked) : null;
  } catch (err) {
    console.warn('Exception loading about_page from Supabase:', err);
    return null;
  }
}

export async function saveStoreSettingsToSupabase(
  settings: StoreSettings,
  changedKeys?: string[]
): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !settings) return false;
  try {
    // Always use targeted column-level UPDATE whenever changedKeys are provided (AUD-04).
    // Never fall back to a 54-column full-row upsert that could overwrite live settings.
    if (Array.isArray(changedKeys) && changedKeys.length > 0) {
      const partialPayload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (changedKeys.includes('storeName')) partialPayload.store_name = settings.storeName;
      if (changedKeys.includes('tagline')) partialPayload.tagline = settings.tagline || null;
      if (changedKeys.includes('footerDescription')) partialPayload.footer_description = settings.footerDescription || null;
      if (changedKeys.includes('logoUrl')) partialPayload.logo_url = settings.logoUrl || null;
      if (changedKeys.includes('footerLogoUrl')) partialPayload.footer_logo_url = settings.footerLogoUrl || null;
      if (changedKeys.includes('faviconUrl')) partialPayload.favicon_url = settings.faviconUrl || null;
      if (changedKeys.includes('darkLogoUrl')) partialPayload.dark_logo_url = settings.darkLogoUrl || null;
      if (changedKeys.includes('phone') || changedKeys.includes('supportPhone')) {
        partialPayload.support_phone = (settings.phone !== undefined ? settings.phone : settings.supportPhone) || null;
      }
      if (changedKeys.includes('whatsapp')) partialPayload.whatsapp_number = settings.whatsapp || null;
      if (changedKeys.includes('email') || changedKeys.includes('supportEmail')) {
        partialPayload.support_email = (settings.email !== undefined ? settings.email : settings.supportEmail) || null;
      }
      if (changedKeys.includes('address') || changedKeys.includes('supportAddress')) {
        partialPayload.support_address = (settings.address !== undefined ? settings.address : settings.supportAddress) || null;
      }
      if (changedKeys.includes('shippingFeeInsideDhaka') || changedKeys.includes('deliveryChargeInsideDhaka')) {
        const feeIn = settings.shippingFeeInsideDhaka !== undefined ? settings.shippingFeeInsideDhaka : (settings as any).deliveryChargeInsideDhaka;
        if (Number.isFinite(Number(feeIn))) partialPayload.delivery_charge_inside_dhaka = Number(feeIn);
      }
      if (changedKeys.includes('shippingFeeOutsideDhaka') || changedKeys.includes('deliveryChargeOutsideDhaka')) {
        const feeOut = settings.shippingFeeOutsideDhaka !== undefined ? settings.shippingFeeOutsideDhaka : (settings as any).deliveryChargeOutsideDhaka;
        if (Number.isFinite(Number(feeOut))) partialPayload.delivery_charge_outside_dhaka = Number(feeOut);
      }
      if (changedKeys.includes('minOrderAmount')) {
        if (Number.isFinite(Number((settings as any).minOrderAmount))) {
          partialPayload.min_order_amount = Math.max(0, Number((settings as any).minOrderAmount));
        }
      }
      if (changedKeys.includes('freeShippingThreshold')) {
        if (Number.isFinite(Number(settings.freeShippingThreshold))) {
          partialPayload.free_shipping_threshold = Math.max(0, Number(settings.freeShippingThreshold));
        }
      }
      if (changedKeys.includes('businessHours')) partialPayload.business_hours = settings.businessHours || null;
      if (changedKeys.includes('currencySymbol')) partialPayload.currency_symbol = settings.currencySymbol || '৳';
      if (changedKeys.includes('timeZone')) partialPayload.time_zone = settings.timeZone || 'Asia/Dhaka';
      if (changedKeys.includes('defaultLanguage')) partialPayload.default_language = settings.defaultLanguage || 'en';
      if (changedKeys.includes('maintenanceMode')) partialPayload.maintenance_mode = Boolean(settings.maintenanceMode);
      if (changedKeys.includes('checkoutSettings')) partialPayload.checkout_settings = settings.checkoutSettings || {};
      if (changedKeys.includes('seoSettings')) partialPayload.seo_settings = settings.seoSettings || {};
      if (changedKeys.includes('notificationSettings')) partialPayload.notification_settings = settings.notificationSettings || {};
      if (changedKeys.includes('reviewSettings')) partialPayload.review_settings = settings.reviewSettings || {};
      if (changedKeys.includes('adminProfile') && settings.adminProfile) partialPayload.admin_profile = settings.adminProfile;
      if (changedKeys.includes('adminPassword') && settings.adminPassword) partialPayload.admin_password = settings.adminPassword;
      if (changedKeys.includes('primaryColor')) partialPayload.primary_color = settings.primaryColor || '#0160fd';
      if (changedKeys.includes('secondaryColor')) partialPayload.secondary_color = settings.secondaryColor || '#0f172a';
      if (changedKeys.includes('accentColor')) partialPayload.accent_color = settings.accentColor || '#10b981';
      if (changedKeys.includes('announcementText')) partialPayload.announcement_text = settings.announcementText ?? '';
      if (changedKeys.includes('facebookUrl') || changedKeys.includes('facebookPageUrl')) {
        partialPayload.facebook_page_url = (settings.facebookUrl !== undefined ? settings.facebookUrl : (settings as any).facebookPageUrl) || null;
      }
      if (changedKeys.includes('instagramUrl')) partialPayload.instagram_url = settings.instagramUrl || null;
      if (changedKeys.includes('youtubeUrl')) partialPayload.youtube_url = settings.youtubeUrl || null;
      if (changedKeys.includes('tiktokUrl')) partialPayload.tiktok_url = settings.tiktokUrl || null;
      if (
        changedKeys.includes('enableAdvanceDeliveryGlobally') ||
        changedKeys.includes('enableAdvanceDeliveryPayment')
      ) {
        partialPayload.enable_advance_delivery_payment = Boolean(settings.enableAdvanceDeliveryGlobally);
      }
      if (changedKeys.includes('advanceDeliveryAmount')) {
        partialPayload.advance_delivery_amount = Math.max(0, Math.round(Number(settings.advanceDeliveryAmount) || 0));
      }
      if (changedKeys.includes('advanceDeliveryInstruction')) {
        partialPayload.advance_delivery_instruction = settings.advanceDeliveryInstruction || null;
      }
      if (changedKeys.includes('advancePaymentBkashNumber') || changedKeys.includes('bkashNumber')) {
        partialPayload.bkash_number = settings.advancePaymentBkashNumber || null;
      }
      if (changedKeys.includes('advancePaymentNagadNumber') || changedKeys.includes('nagadNumber')) {
        partialPayload.nagad_number = settings.advancePaymentNagadNumber || null;
      }
      if (changedKeys.includes('advancePaymentRocketNumber') || changedKeys.includes('rocketNumber')) {
        partialPayload.rocket_number = settings.advancePaymentRocketNumber || null;
      }
      if (changedKeys.includes('paymentSettings') && settings.paymentSettings) {
        partialPayload.payment_settings = settings.paymentSettings;
      }
      if (changedKeys.includes('flashSaleActive')) {
        partialPayload.flash_sale_active = settings.flashSaleActive !== false;
      }
      if (changedKeys.includes('flashSaleEndTime')) {
        partialPayload.flash_sale_end_time = settings.flashSaleEndTime || null;
      }
      if (changedKeys.includes('flashSales')) {
        partialPayload.flash_sales = Array.isArray(settings.flashSales) ? settings.flashSales : [];
      }
      if (changedKeys.includes('trackingSettings')) {
        partialPayload.tracking_settings = settings.trackingSettings || {};
      }
      if (changedKeys.includes('courierSettings') && settings.courierSettings) {
        partialPayload.courier_settings = settings.courierSettings;
      }
      if (changedKeys.includes('aboutPage')) {
        const pickedAbout = pickStoredAboutPage(settings);
        if (pickedAbout) {
          partialPayload.about_page = normalizeAboutPage(pickedAbout);
        }
      }
      if (changedKeys.includes('legalPolicies')) {
        partialPayload.legal_policies = sanitizeLegalPoliciesForRead(settings.legalPolicies);
      }
      if (changedKeys.includes('autoOffers')) {
        partialPayload.auto_offers = Array.isArray(settings.autoOffers) ? settings.autoOffers : [];
      }
      if (changedKeys.includes('marketingSettings')) {
        partialPayload.marketing_settings = stripEmbeddedLogsFromMarketingSettings(settings.marketingSettings);
      }

      const hasThemeColorChanges = changedKeys.some((k) => THEME_COLOR_DB_KEYS.has(k));
      const hasTopbarAppearanceChanges = changedKeys.some((k) => TOPBAR_APPEARANCE_DB_KEYS.has(k));
      const hasFlashGradientChange = changedKeys.includes('flashSaleBgGradient');
      const hasFlashMetaChange =
        changedKeys.includes('flashSaleStartTime') || changedKeys.includes('flashSaleAutoHideOnExpiry');
      const hasLiveChatChange = changedKeys.includes('liveChat');
      const hasAppearanceChange =
        changedKeys.includes('showPaymentMethods') ||
        changedKeys.includes('paymentMethodsLogos') ||
        changedKeys.includes('appearanceSettings') ||
        hasThemeColorChanges ||
        hasTopbarAppearanceChanges ||
        hasFlashGradientChange ||
        hasFlashMetaChange ||
        hasLiveChatChange;
      const hasFeatureTogglesChange = changedKeys.includes('featureToggles') || hasLiveChatChange;

      if (hasAppearanceChange || hasFeatureTogglesChange) {
        const { data: currRow, error: currErr } = await client
          .from('store_settings')
          .select('appearance_settings, feature_toggles')
          .eq('id', 1)
          .maybeSingle();
        if (currErr || !currRow) {
          console.warn('Supabase read before partial store_settings JSONB merge failed:', currErr?.message || 'Row id=1 not found');
          return false;
        }

        if (hasAppearanceChange) {
          const currAppearance = (currRow.appearance_settings && typeof currRow.appearance_settings === 'object')
            ? currRow.appearance_settings
            : {};
          const incomingAppearance = changedKeys.includes('appearanceSettings') && settings.appearanceSettings && typeof settings.appearanceSettings === 'object'
            ? (() => {
                const { aboutPage: _stripAbout, ...rest } = settings.appearanceSettings as any;
                return rest;
              })()
            : {};
          const nextAppearance: Record<string, any> = { ...currAppearance, ...incomingAppearance };
          if (changedKeys.includes('showPaymentMethods')) {
            nextAppearance.showPaymentMethods = settings.showPaymentMethods ?? true;
          }
          if (changedKeys.includes('paymentMethodsLogos')) {
            nextAppearance.paymentMethodsLogos = Array.isArray(settings.paymentMethodsLogos)
              ? settings.paymentMethodsLogos
              : [];
          }
          if (hasFlashMetaChange) {
            if (changedKeys.includes('flashSaleStartTime')) {
              nextAppearance.flashSaleStartTime = settings.flashSaleStartTime || '';
            }
            if (changedKeys.includes('flashSaleAutoHideOnExpiry')) {
              nextAppearance.flashSaleAutoHideOnExpiry = settings.flashSaleAutoHideOnExpiry !== false;
            }
          }
          if (hasThemeColorChanges || hasFlashGradientChange) {
            const nextColors: Record<string, any> = {
              ...(currAppearance.colors || {}),
              ...(incomingAppearance.colors || {}),
            };
            for (const key of changedKeys) {
              if (THEME_COLOR_DB_KEYS.has(key)) {
                nextColors[key] = (settings as any)[key];
              }
            }
            if (hasFlashGradientChange) {
              nextColors.flashSaleBgGradient =
                (settings as any).flashSaleBgGradient ||
                'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)';
            }
            nextAppearance.colors = nextColors;
          }
          if (hasTopbarAppearanceChanges) {
            for (const key of changedKeys) {
              if (TOPBAR_APPEARANCE_DB_KEYS.has(key)) {
                nextAppearance[key] = (settings as any)[key];
              }
            }
          }
          if (hasLiveChatChange && settings.liveChat) {
            nextAppearance.liveChat = settings.liveChat;
          }
          partialPayload.appearance_settings = nextAppearance;
        }

        if (hasFeatureTogglesChange) {
          const currToggles = (currRow.feature_toggles && typeof currRow.feature_toggles === 'object')
            ? currRow.feature_toggles
            : {};
          const nextToggles: Record<string, any> = {
            ...currToggles,
            ...(changedKeys.includes('featureToggles') && settings.featureToggles && typeof settings.featureToggles === 'object'
              ? settings.featureToggles
              : {}),
            ...(hasLiveChatChange && settings.liveChat ? { liveChat: settings.liveChat } : {}),
          };
          delete nextToggles.guardSettings;
          delete nextToggles.blockedIps;
          delete nextToggles.blockedDevices;
          delete nextToggles.blockedPhones;
          delete nextToggles.fraudLogs;
          delete nextToggles.welcomePopup;
          delete nextToggles.contactMessages;
          delete nextToggles.expenses;
          partialPayload.feature_toggles = nextToggles;
        }
      }

      if (Object.keys(partialPayload).length <= 1) {
        // No recognized database columns in changedKeys; avoid pointless write
        return true;
      }

      const { data: updatedRow, error: partialErr } = await client
        .from('store_settings')
        .update(partialPayload)
        .eq('id', 1)
        .select('id')
        .maybeSingle();
      if (partialErr) {
        console.warn('Supabase partial store_settings update error:', partialErr.message);
        return false;
      }
      if (!updatedRow) {
        console.warn('Supabase partial store_settings update matched 0 rows for id=1');
        return false;
      }
      return true;
    }

    // Full-row sync path (only when called explicitly without changedKeys)
    // Preserve existing feature_toggles, about_page, and admin_password so stale snapshots cannot erase live values.
    let existingToggles: any = {};
    let existingAboutPage: any = null;
    let existingAdminPassword: string | null = null;
    try {
      const { data: curr } = await client
        .from('store_settings')
        .select('feature_toggles, about_page, admin_password')
        .eq('id', 1)
        .maybeSingle();
      existingToggles = curr?.feature_toggles || {};
      existingAboutPage = curr?.about_page || null;
      existingAdminPassword = curr?.admin_password ?? null;
    } catch { }

    const featureTogglesPayload: any = {
      ...existingToggles,
      ...(settings.featureToggles || {}),
      liveChat:
        settings.liveChat !== undefined
          ? settings.liveChat
          : (settings.appearanceSettings as any)?.liveChat !== undefined
            ? (settings.appearanceSettings as any)?.liveChat
            : (settings.featureToggles as any)?.liveChat !== undefined
              ? (settings.featureToggles as any)?.liveChat
              : existingToggles.liveChat !== undefined
                ? existingToggles.liveChat
                : DEFAULT_LIVE_CHAT_SETTINGS,
    };
    delete featureTogglesPayload.guardSettings;
    delete featureTogglesPayload.blockedIps;
    delete featureTogglesPayload.blockedDevices;
    delete featureTogglesPayload.blockedPhones;
    delete featureTogglesPayload.fraudLogs;
    delete featureTogglesPayload.welcomePopup;
    delete featureTogglesPayload.contactMessages;
    delete featureTogglesPayload.expenses;

    const resolvedLiveChat =
      settings.liveChat !== undefined
        ? settings.liveChat
        : (settings.appearanceSettings as any)?.liveChat !== undefined
          ? (settings.appearanceSettings as any)?.liveChat
          : (settings.featureToggles as any)?.liveChat !== undefined
            ? (settings.featureToggles as any)?.liveChat
            : existingToggles.liveChat !== undefined
              ? existingToggles.liveChat
              : DEFAULT_LIVE_CHAT_SETTINGS;

    const pickedAboutForFull = pickStoredAboutPage(settings);
    const resolvedAboutPage = pickedAboutForFull
      ? normalizeAboutPage(pickedAboutForFull)
      : existingAboutPage
        ? normalizeAboutPage(existingAboutPage)
        : normalizeAboutPage(DEFAULT_ABOUT_PAGE);

    const payload = {
      id: 1,
      store_name: settings.storeName,
      logo_url: settings.logoUrl || null,
      footer_logo_url: settings.footerLogoUrl || null,
      footer_description: settings.footerDescription || null,
      favicon_url: settings.faviconUrl || null,
      primary_color: settings.primaryColor || '#0160FD',
      secondary_color: (settings as any).secondaryColor || '#0f172a',
      accent_color: settings.accentColor || '#10b981',
      support_email: (settings.email !== undefined ? settings.email : settings.supportEmail) || null,
      support_phone: (settings.phone !== undefined ? settings.phone : settings.supportPhone) || null,
      whatsapp_number: settings.whatsapp || null,
      support_address: (settings.address !== undefined ? settings.address : settings.supportAddress) || null,
      delivery_charge_inside_dhaka: settings.shippingFeeInsideDhaka,
      delivery_charge_outside_dhaka: settings.shippingFeeOutsideDhaka,
      free_shipping_threshold: settings.freeShippingThreshold,
      announcement_text: settings.announcementText || null,
      flash_sale_active: settings.flashSaleActive !== false,
      flash_sale_end_time: settings.flashSaleEndTime || null,
      enable_advance_delivery_payment: Boolean(settings.enableAdvanceDeliveryGlobally),
      advance_delivery_amount: settings.advanceDeliveryAmount || 0,
      advance_delivery_instruction: settings.advanceDeliveryInstruction || null,
      bkash_number: settings.advancePaymentBkashNumber || null,
      nagad_number: settings.advancePaymentNagadNumber || null,
      rocket_number: settings.advancePaymentRocketNumber || null,
      facebook_page_url: settings.facebookUrl || null,
      instagram_url: settings.instagramUrl || null,
      youtube_url: settings.youtubeUrl || null,
      tiktok_url: settings.tiktokUrl || null,
      tagline: settings.tagline || null,
      dark_logo_url: settings.darkLogoUrl || null,
      business_hours: settings.businessHours || null,
      currency_symbol: settings.currencySymbol || '৳',
      time_zone: settings.timeZone || 'Asia/Dhaka',
      default_language: settings.defaultLanguage || 'en',
      maintenance_mode: Boolean(settings.maintenanceMode),
      feature_toggles: featureTogglesPayload,
      checkout_settings: settings.checkoutSettings || {},
      appearance_settings: (() => {
        const { aboutPage: _stripAbout, ...restAppearance } = (settings.appearanceSettings || {}) as any;
        return {
          ...restAppearance,
          liveChat: resolvedLiveChat,
          colors: {
            primaryColor: settings.primaryColor || '#0160FD',
            secondaryColor: settings.secondaryColor || '#0f172a',
            accentColor: settings.accentColor || '#10b981',
            dangerColor: settings.dangerColor || '#e11d48',
            topbarBgColor: settings.topbarBgColor || '#0052d4',
            topbarTextColor: settings.topbarTextColor || '#ffffff',
            headerBgColor: settings.headerBgColor || '#ffffff',
            headerTextColor: settings.headerTextColor || '#0f172a',
            footerBgColor: settings.footerBgColor || '#0b1120',
            footerTextColor: settings.footerTextColor || '#cbd5e1',
            pageBgColor: settings.pageBgColor || '#f8fafc',
            cardBgColor: settings.cardBgColor || '#ffffff',
            borderColor: settings.borderColor || '#e2e8f0',
            textColor: settings.textColor || '#0f172a',
            textMutedColor: settings.textMutedColor || '#64748b',
            flashSaleBgGradient: (settings as any).flashSaleBgGradient || 'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)',
          },
          paymentMethodsLogos: settings.paymentMethodsLogos || (settings.appearanceSettings as any)?.paymentMethodsLogos || [],
          showPaymentMethods: settings.showPaymentMethods ?? true,
          showTopBar: typeof settings.showTopBar === 'boolean'
            ? settings.showTopBar
            : (typeof (settings.appearanceSettings as any)?.showTopBar === 'boolean' ? (settings.appearanceSettings as any).showTopBar : true),
          topbarMode: settings.topbarMode || (settings.appearanceSettings as any)?.topbarMode || 'standard',
          showBreakingNotice: typeof settings.showBreakingNotice === 'boolean'
            ? settings.showBreakingNotice
            : (typeof (settings.appearanceSettings as any)?.showBreakingNotice === 'boolean' ? (settings.appearanceSettings as any).showBreakingNotice : false),
          breakingNoticeBadgeText: settings.breakingNoticeBadgeText !== undefined ? settings.breakingNoticeBadgeText : ((settings.appearanceSettings as any)?.breakingNoticeBadgeText ?? 'ব্রেকিং নিউজ'),
          breakingNoticeBadgeGradient: settings.breakingNoticeBadgeGradient !== undefined ? settings.breakingNoticeBadgeGradient : ((settings.appearanceSettings as any)?.breakingNoticeBadgeGradient ?? 'linear-gradient(135deg, #ff2a6d 0%, #ff5e62 100%)'),
          breakingNoticeIcon: settings.breakingNoticeIcon !== undefined ? settings.breakingNoticeIcon : ((settings.appearanceSettings as any)?.breakingNoticeIcon ?? '📢'),
          breakingNoticeText: settings.breakingNoticeText !== undefined ? settings.breakingNoticeText : ((settings.appearanceSettings as any)?.breakingNoticeText ?? ''),
          breakingNoticeSpeed: settings.breakingNoticeSpeed || (settings.appearanceSettings as any)?.breakingNoticeSpeed || 'normal',
          breakingNoticePulseDot: typeof settings.breakingNoticePulseDot === 'boolean'
            ? settings.breakingNoticePulseDot
            : (typeof (settings.appearanceSettings as any)?.breakingNoticePulseDot === 'boolean' ? (settings.appearanceSettings as any).breakingNoticePulseDot : true),
          breakingNoticeLink: settings.breakingNoticeLink !== undefined ? settings.breakingNoticeLink : ((settings.appearanceSettings as any)?.breakingNoticeLink ?? ''),
          breakingNoticeShowOnMobile: typeof settings.breakingNoticeShowOnMobile === 'boolean'
            ? settings.breakingNoticeShowOnMobile
            : (typeof (settings.appearanceSettings as any)?.breakingNoticeShowOnMobile === 'boolean' ? (settings.appearanceSettings as any).breakingNoticeShowOnMobile : true),
          flashSaleStartTime:
            settings.flashSaleStartTime !== undefined
              ? settings.flashSaleStartTime
              : ((settings.appearanceSettings as any)?.flashSaleStartTime || ''),
          flashSaleAutoHideOnExpiry:
            typeof settings.flashSaleAutoHideOnExpiry === 'boolean'
              ? settings.flashSaleAutoHideOnExpiry
              : (typeof (settings.appearanceSettings as any)?.flashSaleAutoHideOnExpiry === 'boolean'
                ? (settings.appearanceSettings as any).flashSaleAutoHideOnExpiry
                : true),
        };
      })(),
      seo_settings: settings.seoSettings || {},
      legal_policies: sanitizeLegalPoliciesForRead(settings.legalPolicies),
      notification_settings: settings.notificationSettings || {},
      payment_settings: settings.paymentSettings || {},
      courier_settings: settings.courierSettings || {},
      tracking_settings: settings.trackingSettings || {},
      marketing_settings: stripEmbeddedLogsFromMarketingSettings(settings.marketingSettings),
      auto_offers: settings.autoOffers || [],
      flash_sales: settings.flashSales || [],
      review_settings: settings.reviewSettings || {},
      admin_profile: settings.adminProfile || null,
      admin_password: settings.adminPassword || existingAdminPassword || null,
      updated_at: new Date().toISOString(),
    };
    let { error } = await client.from('store_settings').upsert({
      ...payload,
      about_page: resolvedAboutPage,
    });
    if (error && error.message && error.message.includes('about_page')) {
      const retryResult = await client.from('store_settings').upsert(payload);
      error = retryResult.error;
    }
    if (error) {
      console.warn('Supabase save store settings error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving store settings to Supabase:', err);
    return false;
  }
}

export interface CouponSaveResult {
  ok: boolean;
  code?: string;
  message?: string;
}

export async function saveCouponToSupabaseDetailed(
  cp: Coupon,
  options?: { mode?: 'create' | 'update' | 'upsert' }
): Promise<CouponSaveResult> {
  const client = getSupabaseServerClient();
  if (!client || !cp || !cp.code) {
    return { ok: false, message: 'Supabase client or coupon payload unavailable.' };
  }
  try {
    const cleanCode = cp.code.toUpperCase().trim();
    const isFreeShipping = cp.discountType === 'free_shipping';
    const now = new Date().toISOString();

    const cleanCategoryIds = Array.isArray(cp.applicableCategoryIds)
      ? cp.applicableCategoryIds.filter((cid) => typeof cid === 'string' && cid.trim() && cid !== '__free_shipping__')
      : [];
    const cleanProductIds = Array.isArray(cp.applicableProductIds)
      ? cp.applicableProductIds.filter((pid) => typeof pid === 'string' && pid.trim())
      : [];

    const baseFields: Record<string, any> = {
      code: cleanCode,
      discount_type: cp.discountType || 'percentage',
      discount_value: isFreeShipping ? 0 : (Number(cp.discountValue) || 0),
      min_purchase: Math.max(0, Number(cp.minPurchase) || 0),
      max_discount:
        cp.discountType === 'percentage' && cp.maxDiscount != null && Number(cp.maxDiscount) > 0
          ? Number(cp.maxDiscount)
          : null,
      start_date: cp.startDate || null,
      expiry_date: cp.expiryDate,
      usage_limit:
        cp.maxUsage != null && Number(cp.maxUsage) >= 1
          ? Math.floor(Number(cp.maxUsage))
          : null,
      per_customer_limit:
        cp.perCustomerLimit != null && Number(cp.perCustomerLimit) >= 1
          ? Math.floor(Number(cp.perCustomerLimit))
          : null,
      first_order_only: Boolean(cp.firstOrderOnly),
      applicable_category_ids: cleanProductIds.length > 0 ? [] : cleanCategoryIds,
      applicable_product_ids: cleanProductIds,
      exclude_sale_items: Boolean(cp.excludeSaleItems),
      is_active: cp.isDeleted ? false : Boolean(cp.isActive !== false),
      is_deleted: Boolean(cp.isDeleted === true),
      updated_at: cp.updatedAt || now,
      deleted_at: cp.isDeleted ? (cp.deletedAt || now) : null,
    };

    const mode = options?.mode || 'upsert';
    let error: any = null;

    if (mode === 'update' && cp.id) {
      // Omit used_count on admin settings updates so concurrent atomic redemptions are never overwritten
      const res = await client
        .from('coupons')
        .update(baseFields)
        .eq('id', cp.id)
        .select('id');
      error = res.error;
      if (!error && (!Array.isArray(res.data) || res.data.length === 0)) {
        return { ok: false, code: 'NOT_FOUND', message: `Coupon '${cp.id}' not found in cloud database.` };
      }
    } else if (mode === 'create') {
      const insertPayload = {
        id: cp.id || `coup-${Date.now()}`,
        ...baseFields,
        used_count: Math.max(0, Number(cp.usageCount) || 0),
        created_at: cp.createdAt || now,
      };
      const res = await client.from('coupons').insert(insertPayload);
      error = res.error;
    } else {
      const upsertPayload = {
        id: cp.id || `coup-${Date.now()}`,
        ...baseFields,
        used_count: Math.max(0, Number(cp.usageCount) || 0),
      };
      const res = await client.from('coupons').upsert(upsertPayload, { onConflict: 'id' });
      error = res.error;
    }

    if (error) {
      console.warn('Supabase save coupon error:', error.code, error.message);
      return { ok: false, code: error.code, message: error.message };
    }

    console.log(`✅ Coupon '${cleanCode}' saved to Supabase successfully.`);
    return { ok: true };
  } catch (err: any) {
    console.warn('Exception saving coupon to Supabase:', err);
    return { ok: false, message: err?.message || 'Exception saving coupon' };
  }
}

export async function saveCouponToSupabase(cp: Coupon): Promise<boolean> {
  const res = await saveCouponToSupabaseDetailed(cp, { mode: 'upsert' });
  return res.ok;
}

export async function redeemCouponUsageInSupabase(couponId: string): Promise<{
  ok: boolean;
  redeemed: boolean;
  newUsedCount?: number;
  maxUsage?: number | null;
  error?: string;
}> {
  const client = getSupabaseServerClient();
  if (!client || !couponId) {
    return { ok: false, redeemed: false, error: 'Supabase unavailable' };
  }
  try {
    const { data, error } = await client.rpc('redeem_coupon_usage', { p_coupon_id: couponId });
    if (error) {
      console.warn(`Supabase atomic coupon redemption error for '${couponId}':`, error.message);
      return { ok: false, redeemed: false, error: error.message };
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return { ok: false, redeemed: false, error: 'Empty RPC response' };
    }
    return {
      ok: true,
      redeemed: Boolean(row.redeemed),
      newUsedCount: Number(row.new_used_count) || 0,
      maxUsage: row.max_usage != null ? Number(row.max_usage) : null,
    };
  } catch (err: any) {
    console.warn(`Exception in atomic coupon redemption for '${couponId}':`, err?.message || err);
    return { ok: false, redeemed: false, error: err?.message || 'RPC exception' };
  }
}

export async function adjustCouponUsageInSupabase(couponId: string, delta: number): Promise<{
  ok: boolean;
  newUsedCount?: number;
  error?: string;
}> {
  const client = getSupabaseServerClient();
  if (!client || !couponId || !Number.isInteger(delta) || delta === 0) {
    return { ok: false, error: 'Invalid parameters or Supabase unavailable' };
  }
  try {
    const { data, error } = await client.rpc('adjust_coupon_usage', {
      p_coupon_id: couponId,
      p_delta: delta,
    });
    if (error) {
      console.warn(`Supabase atomic coupon usage adjustment error for '${couponId}':`, error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true, newUsedCount: Number(data) || 0 };
  } catch (err: any) {
    console.warn(`Exception in atomic coupon usage adjustment for '${couponId}':`, err?.message || err);
    return { ok: false, error: err?.message || 'RPC exception' };
  }
}

export async function saveBannerToSupabaseDetailed(
  b: Banner,
  options?: { mode?: 'insert' | 'upsert' }
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !b || !b.id) {
    return { ok: false, error: 'Database client unavailable' };
  }
  const mode = options?.mode || 'upsert';
  try {
    const resolvedPos =
      (b as any).objectPosition ||
      (b.position && !String(b.position).startsWith('home_') ? b.position : 'center 50%');
    const resolvedOrder = Number.isFinite(Number(b.displayOrder))
      ? Math.max(0, Math.floor(Number(b.displayOrder)))
      : 0;
    const payload: Record<string, any> = {
      id: b.id,
      title: typeof b.title === 'string' ? b.title.trim() : '',
      subtitle: typeof (b as any).subtitle === 'string' ? (b as any).subtitle.trim() : '',
      description: typeof b.description === 'string' ? b.description.trim() : '',
      image_url: b.image || (b as any).imageUrl || (b as any).image_url || '',
      image: b.image || (b as any).imageUrl || '',
      mobile_image_url:
        typeof (b as any).mobileImageUrl === 'string' && (b as any).mobileImageUrl.trim()
          ? (b as any).mobileImageUrl.trim()
          : null,
      badge:
        typeof (b as any).badge === 'string' && (b as any).badge.trim()
          ? (b as any).badge.trim()
          : null,
      link_url: b.buttonLink || (b as any).linkUrl || 'none',
      button_text: b.buttonText || 'Shop Now',
      position: resolvedPos,
      is_active: Boolean(b.isActive !== false),
      display_order: resolvedOrder,
      is_deleted: Boolean(b.isDeleted === true),
      updated_at: new Date().toISOString(),
    };

    let { error } =
      mode === 'insert'
        ? await client.from('banners').insert(payload)
        : await client.from('banners').upsert(payload, { onConflict: 'id' });

    if (error && error.message && error.message.toLowerCase().includes('updated_at')) {
      const { updated_at: _omit, ...corePayload } = payload;
      const fallbackRes =
        mode === 'insert'
          ? await client.from('banners').insert(corePayload)
          : await client.from('banners').upsert(corePayload, { onConflict: 'id' });
      error = fallbackRes.error;
    }

    if (error) {
      console.warn(`Supabase save banner error for '${b.id}':`, error.message);
      return {
        ok: false,
        conflict: error.code === '23505',
        error: error.message || 'Failed to save banner',
      };
    }
    console.log(`✅ Banner '${b.id}' (is_active: ${payload.is_active}) saved to Supabase successfully.`);
    return { ok: true };
  } catch (err: any) {
    console.warn(`Exception saving banner '${b?.id}' to Supabase:`, err);
    return { ok: false, error: err?.message || 'Unexpected error saving banner' };
  }
}

export async function saveBannerToSupabase(b: Banner): Promise<boolean> {
  const res = await saveBannerToSupabaseDetailed(b, { mode: 'upsert' });
  return res.ok;
}

export async function reorderBannersInSupabaseDetailed(
  items: Array<{ id: string; displayOrder: number }>
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client) return { ok: false, error: 'Database client unavailable' };
  if (!Array.isArray(items) || items.length === 0) return { ok: true };
  try {
    const nowIso = new Date().toISOString();
    const results = await Promise.all(
      items.map(async (item) => {
        const order = Math.max(0, Math.floor(Number(item.displayOrder) || 0));
        let { error } = await client
          .from('banners')
          .update({ display_order: order, updated_at: nowIso })
          .eq('id', item.id)
          .neq('is_deleted', true);
        if (error && error.message && error.message.toLowerCase().includes('updated_at')) {
          const fallback = await client
            .from('banners')
            .update({ display_order: order })
            .eq('id', item.id)
            .neq('is_deleted', true);
          error = fallback.error;
        }
        return { id: item.id, error };
      })
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      console.warn(`Supabase reorder banners error on '${failed.id}':`, failed.error.message);
      return { ok: false, error: failed.error.message || 'Failed to reorder banners' };
    }
    return { ok: true };
  } catch (err: any) {
    console.warn('Exception reordering banners in Supabase:', err);
    return { ok: false, error: err?.message || 'Unexpected error reordering banners' };
  }
}

export async function deleteBannerFromSupabaseDetailed(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !id) return { ok: false, error: 'Database client unavailable' };
  try {
    const nowIso = new Date().toISOString();
    let { error } = await client
      .from('banners')
      .update({ is_deleted: true, is_active: false, updated_at: nowIso })
      .eq('id', id);
    if (error && error.message && error.message.toLowerCase().includes('updated_at')) {
      const fallback = await client
        .from('banners')
        .update({ is_deleted: true, is_active: false })
        .eq('id', id);
      error = fallback.error;
    }
    if (error) {
      console.warn(`Supabase soft delete banner error for '${id}':`, error.message);
      return { ok: false, error: error.message || 'Failed to delete banner' };
    }
    console.log(`🗑️ Banner '${id}' marked as deleted in Supabase.`);
    return { ok: true };
  } catch (err: any) {
    console.warn(`Exception soft deleting banner '${id}' in Supabase:`, err);
    return { ok: false, error: err?.message || 'Unexpected error deleting banner' };
  }
}

export async function deleteBannerFromSupabase(id: string): Promise<boolean> {
  const res = await deleteBannerFromSupabaseDetailed(id);
  return res.ok;
}

export async function saveReviewToSupabaseDetailed(
  r: Review,
  options?: { mode?: 'insert' | 'upsert' }
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !r) return { ok: false, error: 'Database client unavailable' };
  const mode = options?.mode || 'upsert';
  try {
    const payload = {
      id: r.id,
      product_id: r.productId,
      user_name: r.userName,
      user_phone: r.userPhone || null,
      user_email: r.userEmail || null,
      rating: r.rating,
      comment: r.comment,
      photos: Array.isArray(r.photos) ? r.photos : [],
      date: r.date,
      verified_purchase: Boolean(r.verifiedPurchase),
      user_image: r.userImage || null,
      shop_reply: r.shopReply || null,
      replied_at: r.repliedAt || null,
      status: r.status || 'Pending',
      is_deleted: Boolean(r.isDeleted),
      updated_at: new Date().toISOString(),
    };
    let { error } =
      mode === 'insert'
        ? await client.from('reviews').insert(payload)
        : await client.from('reviews').upsert(payload);
    if (error && error.message && error.message.toLowerCase().includes('updated_at')) {
      const { updated_at: _omit, ...corePayload } = payload;
      const fallbackRes =
        mode === 'insert'
          ? await client.from('reviews').insert(corePayload)
          : await client.from('reviews').upsert(corePayload);
      error = fallbackRes.error;
    }
    if (error) {
      const isConflict = error.code === '23505';
      console.warn('Supabase save review error:', error.message);
      return { ok: false, conflict: isConflict, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.warn('Exception saving review to Supabase:', err);
    return { ok: false, error: err?.message || 'Database error saving review.' };
  }
}

export async function saveReviewToSupabase(r: Review): Promise<boolean> {
  const res = await saveReviewToSupabaseDetailed(r, { mode: 'upsert' });
  return res.ok;
}

export async function saveReviewSettingsToSupabase(
  reviewSettings: Record<string, any>
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client) return { ok: false, error: 'Database client unavailable' };
  try {
    const { error } = await client
      .from('store_settings')
      .update({
        review_settings: reviewSettings || {},
        updated_at: new Date().toISOString(),
      })
      .eq('id', 'main');
    if (error) {
      console.error('❌ Supabase targeted review_settings update error:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('❌ Exception updating review_settings in Supabase:', err);
    return { ok: false, error: err?.message || 'Database error updating review settings.' };
  }
}

export async function saveAdminProfileToSupabase(profile: any): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !profile) return false;
  try {
    const { error } = await client
      .from('store_settings')
      .update({
        admin_profile: profile,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    if (error) {
      console.warn('Supabase save admin profile error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving admin profile to Supabase:', err);
    return false;
  }
}

export async function saveAdminPasswordToSupabase(password: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !password) return false;
  try {
    const { error } = await client
      .from('store_settings')
      .update({
        admin_password: password,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    if (error) {
      console.warn('Supabase save admin password error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving admin password to Supabase:', err);
    return false;
  }
}

export async function saveStaffMemberToSupabase(s: any): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !s) return false;
  try {
    const payload = {
      id: s.id,
      name: s.name,
      email: s.email,
      phone: s.phone || null,
      role: s.role || 'Order Handler',
      role_id: s.roleId || null,
      status: s.status || 'Active',
      permissions: s.permissions || {},
      custom_permissions: s.customPermissions || null,
      avatar_url: s.avatarUrl || null,
      last_login: s.lastLogin || null,
      last_active: s.lastActive || s.lastLogin || null,
      token_version: Number(s.tokenVersion) || 1,
      must_change_password: Boolean(s.mustChangePassword),
      invite_status: s.inviteStatus || 'accepted',
      invited_at: s.invitedAt || null,
      invited_by: s.invitedBy || null,
      password_hash: s.password || null,
      is_deleted: Boolean(s.isDeleted),
      created_at: s.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const { error } = await client.from('staff_members').upsert(payload);
    if (error) {
      console.warn('Supabase save staff member error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving staff member to Supabase:', err);
    return false;
  }
}

export async function saveRoleToSupabase(r: any): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !r) return false;
  try {
    const payload = {
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description || '',
      color: r.color || 'neutral',
      hierarchy_level: Number(r.hierarchyLevel) || 10,
      is_system: Boolean(r.isSystem),
      is_protected: Boolean(r.isProtected),
      permissions: r.permissions || {},
      created_at: r.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const { error } = await client.from('staff_roles').upsert(payload);
    if (error) {
      console.warn('Supabase save role error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving role to Supabase:', err);
    return false;
  }
}

export async function deleteRoleFromSupabase(roleId: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !roleId) return false;
  try {
    const { error } = await client.from('staff_roles').delete().eq('id', roleId);
    if (error) {
      console.warn('Supabase delete role error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception deleting role from Supabase:', err);
    return false;
  }
}

export async function fetchAuditLogsFromSupabase(limit = 500): Promise<any[] | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;
  const safeLimit = Math.min(2000, Math.max(1, Math.floor(Number(limit) || 500)));
  try {
    const { data, error } = await client
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(safeLimit);
    if (error || !Array.isArray(data)) {
      if (error) console.warn('Supabase fetch activity_logs error:', error.message);
      return null;
    }
    return data.map((a: any) => ({
      id: a.id,
      staffId: a.staff_id || undefined,
      staffName: a.staff_name,
      role: a.role || undefined,
      action: a.action,
      actionType: a.action_type || undefined,
      module: a.module,
      targetType: a.target_type || undefined,
      targetId: a.target_id || undefined,
      details: a.details || undefined,
      ipAddress: a.ip_address || undefined,
      userAgent: a.user_agent || undefined,
      createdAt: a.created_at || new Date().toISOString(),
    }));
  } catch (err) {
    console.warn('Exception fetching activity_logs from Supabase:', err);
    return null;
  }
}

export async function saveActivityLogToSupabase(entry: any): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !entry) return false;
  try {
    const payload = {
      id: entry.id,
      staff_id: entry.staffId || null,
      staff_name: entry.staffName || 'System',
      role: entry.role || null,
      action: entry.action || 'Action performed',
      action_type: entry.actionType || null,
      module: entry.module || 'General',
      target_type: entry.targetType || null,
      target_id: entry.targetId || null,
      details: entry.details && typeof entry.details === 'object' ? entry.details : (entry.details ? { message: String(entry.details) } : {}),
      ip_address: entry.ipAddress || null,
      user_agent: entry.userAgent || null,
      created_at: entry.createdAt || new Date().toISOString(),
    };
    const { error } = await client.from('activity_logs').upsert(payload);
    if (error) {
      console.warn('Supabase save activity log error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving activity log to Supabase:', err);
    return false;
  }
}

export async function saveStaffSessionToSupabase(sess: any): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !sess) return false;
  try {
    const payload = {
      id: sess.id,
      staff_id: sess.staffId,
      token_hash: sess.tokenHash,
      token_version: Number(sess.tokenVersion) || 1,
      ip_address: sess.ipAddress || null,
      user_agent: sess.userAgent || null,
      created_at: sess.createdAt || new Date().toISOString(),
      last_active_at: sess.lastActiveAt || new Date().toISOString(),
      expires_at: sess.expiresAt,
      revoked_at: sess.revokedAt || null,
      revoked_reason: sess.revokedReason || null,
    };
    const { error } = await client.from('staff_sessions').upsert(payload);
    if (error) {
      console.warn('Supabase save staff session error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving staff session to Supabase:', err);
    return false;
  }
}

export async function revokeStaffSessionsInSupabase(
  staffId: string,
  reason: string,
  excludeSessionId?: string
): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !staffId) return false;
  try {
    let query = client
      .from('staff_sessions')
      .update({ revoked_at: new Date().toISOString(), revoked_reason: reason })
      .eq('staff_id', staffId)
      .is('revoked_at', null);
    if (excludeSessionId) {
      query = query.neq('id', excludeSessionId);
    }
    const { error } = await query;
    if (error) {
      console.warn('Supabase revoke staff sessions error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception revoking staff sessions in Supabase:', err);
    return false;
  }
}

export async function pruneExpiredStaffSessionsInSupabase(olderThanDays = 30): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client) return false;
  try {
    const cutoffIso = new Date(Date.now() - Math.max(1, olderThanDays) * 24 * 60 * 60 * 1000).toISOString();
    const { error: expErr } = await client.from('staff_sessions').delete().lt('expires_at', cutoffIso);
    const { error: revErr } = await client.from('staff_sessions').delete().not('revoked_at', 'is', null).lt('revoked_at', cutoffIso);
    if (expErr || revErr) {
      console.warn('Supabase prune staff sessions warning:', expErr?.message || revErr?.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception pruning staff sessions in Supabase:', err);
    return false;
  }
}

export async function touchStaffLastActiveInSupabase(staffId: string, timestamp: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !staffId || staffId === 'owner') return false;
  try {
    await client.from('staff_members').update({ last_active: timestamp }).eq('id', staffId);
    return true;
  } catch {
    return false;
  }
}

export async function saveContactMessageToSupabase(m: ContactMessage): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !m) return false;
  try {
    const payload = {
      id: m.id,
      name: m.name,
      email: m.email,
      subject: m.subject || 'General Inquiry',
      message: m.message,
      status: m.status || 'unread',
      created_at: m.createdAt || new Date().toISOString(),
      updated_at: m.updatedAt || new Date().toISOString(),
      replied_at: m.repliedAt || null,
      admin_notes: m.adminNotes || null,
      is_deleted: Boolean(m.isDeleted),
    };

    const { error: upsertErr } = await client.from('contact_messages').upsert(payload, { onConflict: 'id' });
    if (upsertErr) {
      console.warn('Supabase contact_messages upsert error:', upsertErr.message);
      return false;
    }

    return true;
  } catch (err) {
    console.warn('Exception saving contact message to Supabase:', err);
    return false;
  }
}

export async function deleteContactMessageFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client) return false;
  try {
    const { error: tableErr } = await client
      .from('contact_messages')
      .update({ is_deleted: true, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (tableErr) {
      console.warn('Supabase soft-delete contact message error:', tableErr.message);
      return false;
    }

    return true;
  } catch (err) {
    console.warn('Exception soft-deleting contact message from Supabase:', err);
    return false;
  }
}

export async function saveExpenseToSupabase(exp: Expense): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !exp) return false;
  try {
    // Dedicated public.expenses table is the sole authoritative persistence store (EXP-01 / EXP-02)
    const payload = {
      id: exp.id,
      date: exp.date || new Date(Date.now() + 6 * 3600000).toISOString().split('T')[0],
      category: exp.category || 'Other',
      amount: Number(exp.amount) || 0,
      note: exp.note || null,
      payment_method: exp.paymentMethod || 'Cash',
      recorded_by: exp.recordedBy || 'Admin',
      receipt_url: exp.receiptUrl || null,
      is_deleted: Boolean(exp.isDeleted),
      created_at: exp.createdAt || new Date().toISOString(),
      updated_at: exp.updatedAt || new Date().toISOString(),
    };
    const { error: tableErr } = await client.from('expenses').upsert(payload, { onConflict: 'id' });
    if (tableErr) {
      console.warn('Supabase expenses table upsert error:', tableErr.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving expense to Supabase:', err);
    return false;
  }
}

export async function deleteExpenseFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const { error: delErr } = await client.from('expenses').delete().eq('id', id);
    if (delErr) {
      console.warn('Supabase delete expense row error:', delErr.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception deleting expense from Supabase:', err);
    return false;
  }
}

function stripEmbeddedLogsFromMarketingSettings(raw: any): Record<string, any> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const {
    emailLogs: _dropEmailLogs,
    smsLogs: _dropSmsLogs,
    whatsapp: _dropLegacyWhatsapp,
    ...clean
  } = raw;
  return clean;
}

export async function saveSmsLogToSupabase(log: SmsLogEntry): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !log || !log.id) return false;
  try {
    const payload = {
      id: log.id,
      order_id: log.orderId || null,
      phone: log.phone,
      template_key: log.templateKey,
      message: log.message,
      status: log.status,
      provider: log.provider || null,
      provider_response: log.providerResponse ? log.providerResponse.slice(0, 5000) : null,
      http_status: log.httpStatus || null,
      attempts: log.attempts ?? 1,
      max_attempts: log.maxAttempts ?? 3,
      error: log.error || null,
      created_at: log.createdAt || new Date().toISOString(),
      sent_at: log.sentAt || null,
      failed_at: log.failedAt || null,
      metadata: log.requestPreview ? { requestPreview: log.requestPreview } : {},
    };
    const { error } = await client.from('sms_logs').upsert(payload);
    if (error) {
      console.warn('Supabase save SMS log error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving SMS log to Supabase:', err);
    return false;
  }
}

export async function loadSmsLogsFromSupabase(limit = 300): Promise<SmsLogEntry[]> {
  const client = getSupabaseServerClient();
  if (!client) return [];
  try {
    const safeLimit = Math.min(Math.max(1, limit), 1000);
    const { data, error } = await client
      .from('sms_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (!error && Array.isArray(data)) {
      return data.map((row: any) => ({
        id: row.id,
        orderId: row.order_id || undefined,
        phone: row.phone,
        templateKey: row.template_key,
        message: row.message,
        status: row.status,
        provider: row.provider || undefined,
        providerResponse: row.provider_response || undefined,
        httpStatus: row.http_status || undefined,
        attempts: row.attempts ?? 1,
        maxAttempts: row.max_attempts ?? 3,
        error: row.error || undefined,
        createdAt: row.created_at,
        sentAt: row.sent_at || undefined,
        failedAt: row.failed_at || undefined,
        requestPreview: row.metadata?.requestPreview || undefined,
      }));
    }
  } catch (err) {
    console.warn('Exception loading SMS logs from Supabase:', err);
  }
  return [];
}

export async function countSentSmsSinceInSupabase(sinceIso: string): Promise<number | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    const { count, error } = await client
      .from('sms_logs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')
      .gte('created_at', sinceIso);
    if (error) return null;
    return typeof count === 'number' ? count : 0;
  } catch {
    return null;
  }
}

export async function deleteSmsLogFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const { error } = await client.from('sms_logs').delete().eq('id', id);
    if (error) {
      console.warn('Supabase delete SMS log error:', error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function clearSmsLogsFromSupabase(): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client) return false;
  try {
    const { error } = await client.from('sms_logs').delete().neq('id', '');
    if (error) {
      console.warn('Supabase clear SMS logs error:', error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function saveEmailLogToSupabase(log: EmailLogEntry): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !log || !log.id) return false;
  try {
    // Never persist raw HTML (which could contain OTPs or password reset links) to the database
    const payload = {
      id: log.id,
      recipient: log.to,
      subject: (log.subject || '').slice(0, 500),
      template: (log.template || 'Transactional').slice(0, 120),
      status: log.status,
      error: log.error ? String(log.error).slice(0, 2000) : null,
      attempts: log.attempts ?? 1,
      max_attempts: log.maxAttempts ?? 3,
      reply_to: log.replyTo || null,
      created_at: log.createdAt || new Date().toISOString(),
      sent_at: log.sentAt || null,
      failed_at: log.failedAt || null,
      metadata: {},
    };
    const { error } = await client.from('email_logs').upsert(payload);
    if (error) {
      console.warn('Supabase save email log error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving email log to Supabase:', err);
    return false;
  }
}

export async function loadEmailLogsFromSupabase(limit = 300): Promise<EmailLogEntry[]> {
  const client = getSupabaseServerClient();
  if (!client) return [];
  try {
    const safeLimit = Math.min(Math.max(1, limit), 1000);
    const { data, error } = await client
      .from('email_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(safeLimit);
    if (!error && Array.isArray(data)) {
      return data.map((row: any) => ({
        id: row.id,
        to: row.recipient,
        subject: row.subject || '',
        template: row.template || 'Transactional',
        status: row.status,
        error: row.error || undefined,
        attempts: row.attempts ?? 1,
        maxAttempts: row.max_attempts ?? 3,
        replyTo: row.reply_to || undefined,
        createdAt: row.created_at,
        sentAt: row.sent_at || undefined,
        failedAt: row.failed_at || undefined,
      }));
    }
  } catch (err) {
    console.warn('Exception loading email logs from Supabase:', err);
  }
  return [];
}

export async function deleteEmailLogFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const { error } = await client.from('email_logs').delete().eq('id', id);
    if (error) {
      console.warn('Supabase delete email log error:', error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function clearEmailLogsFromSupabase(): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client) return false;
  try {
    const { error } = await client.from('email_logs').delete().neq('id', '');
    if (error) {
      console.warn('Supabase clear email logs error:', error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function saveBrandToSupabaseDetailed(
  brand: {
    id: string;
    name: string;
    origin?: string;
    isOfficial?: boolean;
    logoUrl?: string;
    website?: string;
    description?: string;
  },
  options?: { mode?: 'insert' | 'upsert' }
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  const client = getSupabaseServerClient();
  if (!client || !brand) return { ok: false, error: 'Database client unavailable' };
  try {
    const payload = {
      id: brand.id,
      name: brand.name,
      origin: brand.origin || '',
      is_official: brand.isOfficial !== false,
      logo_url: brand.logoUrl || null,
      website: brand.website || null,
      description: brand.description || null,
      is_deleted: false,
      updated_at: new Date().toISOString(),
    };
    const query =
      options?.mode === 'insert'
        ? client.from('brands').insert(payload)
        : client.from('brands').upsert(payload, { onConflict: 'id' });
    const { error } = await query;
    if (error) {
      const msg = String(error.message || '');
      const isUniqueViolation =
        error.code === '23505' ||
        msg.toLowerCase().includes('duplicate key') ||
        msg.toLowerCase().includes('unique constraint');
      if (isUniqueViolation) {
        return { ok: false, conflict: true, error: 'A brand with this name or ID already exists.' };
      }
      console.error('❌ Supabase save brand error:', msg);
      return { ok: false, error: msg || 'Failed to save brand to database.' };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('❌ Exception saving brand to Supabase:', err);
    return { ok: false, error: err?.message || 'Unexpected error saving brand.' };
  }
}

export async function saveBrandToSupabase(brand: {
  id: string;
  name: string;
  origin?: string;
  isOfficial?: boolean;
  logoUrl?: string;
  website?: string;
  description?: string;
}): Promise<boolean> {
  const res = await saveBrandToSupabaseDetailed(brand, { mode: 'upsert' });
  return res.ok;
}

export async function deleteBrandFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseServerClient();
  if (!client || !id) return false;
  try {
    const { error } = await client.from('brands').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}



