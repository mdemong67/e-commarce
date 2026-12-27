import { Product, Category } from '../types';

/**
 * Converts a string into a clean, URL-safe slug.
 */
export function slugify(text: string): string {
  if (!text) return '';
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[\s\W_]+/g, '-') // Replace spaces and non-word characters with a single dash
    .replace(/^-+|-+$/g, '');  // Trim leading and trailing dashes
}

/**
 * Returns the canonical SEO slug for a product.
 * Uses product.slug if present, otherwise slugifies product.name, fallback to product.id.
 */
export function getProductSlug(product: Product | null | undefined): string {
  if (!product) return '';
  if (product.slug && typeof product.slug === 'string' && product.slug.trim()) {
    const s = slugify(product.slug);
    if (s) return s;
  }
  if (product.name && typeof product.name === 'string' && product.name.trim()) {
    const s = slugify(product.name);
    if (s) return s;
  }
  return product.id ? String(product.id) : '';
}

/**
 * Returns the canonical SEO slug for a category.
 */
export function getCategorySlug(categoryOrName: Category | string | null | undefined, categoriesList?: Category[]): string {
  if (!categoryOrName) return 'all';
  if (typeof categoryOrName === 'string') {
    const clean = categoryOrName.trim();
    if (clean.toLowerCase() === 'all') return 'all';
    if (categoriesList && Array.isArray(categoriesList)) {
      const found = categoriesList.find(
        (c) =>
          (c.slug && c.slug.toLowerCase().trim() === clean.toLowerCase()) ||
          (c.name && c.name.toLowerCase().trim() === clean.toLowerCase()) ||
          (c.id && c.id.toLowerCase().trim() === clean.toLowerCase())
      );
      if (found) {
        const bySlug = found.slug ? slugify(found.slug) : '';
        if (bySlug) return bySlug;
        const byName = found.name ? slugify(found.name) : '';
        if (byName) return byName;
        if (found.id) return String(found.id);
      }
    }
    return slugify(clean) || clean;
  }
  if (categoryOrName.slug && categoryOrName.slug.trim()) {
    const s = slugify(categoryOrName.slug);
    if (s) return s;
  }
  if (categoryOrName.name && categoryOrName.name.trim()) {
    const s = slugify(categoryOrName.name);
    if (s) return s;
  }
  return categoryOrName.id ? (slugify(String(categoryOrName.id)) || String(categoryOrName.id)) : 'all';
}
