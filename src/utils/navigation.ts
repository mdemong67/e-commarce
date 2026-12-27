import { Product } from '../types';

export const INTERNAL_PAGE_TABS = new Set([
  'about',
  'contact',
  'tracking',
  'cart',
  'checkout',
  'account',
  'replacement-policy',
  'shipping-delivery',
  'privacy-policy',
  'terms-conditions',
  'refund-policy',
]);

export interface StorefrontNavigationHandlers {
  products: Product[];
  findProductFromUrl: (pathname: string, search: string, productsList: Product[]) => Product | null;
  openProductDetail: (product: Product) => void;
  navigateToCategory: (categorySlug: string, subcategory?: string) => void;
  navigateToCollection: (
    collection:
      | 'top-trending'
      | 'best-sellers'
      | 'budget-deals'
      | 'flash-deals'
      | 'trending'
      | 'bestsellers'
      | 'flash-sale'
  ) => void;
  setActiveTab: (tab: any) => void;
}

/**
 * Navigates to an internal SPA route or external URL from banners and ticker notices.
 */
export function navigateStorefrontRoute(
  rawLink: string,
  handlers: StorefrontNavigationHandlers
): void {
  const link = (rawLink || '').trim();
  if (!link || link === 'none' || link === '#' || link === 'disabled') return;

  if (link.startsWith('http://') || link.startsWith('https://')) {
    window.open(link, '_blank', 'noopener,noreferrer');
    return;
  }

  try {
    const parsed = new URL(link, window.location.origin);
    const pathnameLower = parsed.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    const params = parsed.searchParams;

    if (
      params.get('flashSale') === 'true' ||
      pathnameLower === '/flash-sale' ||
      pathnameLower === '/budget-deals'
    ) {
      handlers.navigateToCollection('flash-sale');
      return;
    }

    if (params.get('trending') === 'true' || pathnameLower === '/top-trending') {
      handlers.navigateToCollection('top-trending');
      return;
    }

    if (params.get('bestSeller') === 'true' || pathnameLower === '/best-sellers') {
      handlers.navigateToCollection('best-sellers');
      return;
    }

    if (
      pathnameLower.includes('/product/') ||
      pathnameLower.includes('/p/') ||
      params.get('product') ||
      params.get('id')
    ) {
      const matchedProduct = handlers.findProductFromUrl(
        parsed.pathname,
        parsed.search,
        handlers.products
      );
      if (matchedProduct) {
        handlers.openProductDetail(matchedProduct);
        return;
      }
    }

    if (pathnameLower.startsWith('/product-category/')) {
      const parts =
        parsed.pathname.split('/product-category/')[1]?.split('/').filter(Boolean) || [];
      handlers.navigateToCategory(parts[0] || 'All', parts[1]);
      return;
    }

    const categoryParam = params.get('category');
    if (categoryParam) {
      handlers.navigateToCategory(categoryParam, params.get('sub') || undefined);
      return;
    }

    const cleanTab = pathnameLower.replace(/^\//, '');
    if (pathnameLower === '/') {
      handlers.setActiveTab('home');
      return;
    }
    if (INTERNAL_PAGE_TABS.has(cleanTab)) {
      handlers.setActiveTab(cleanTab);
      return;
    }
  } catch {
    // Fallback to general catalog
  }

  handlers.navigateToCategory('All');
}
