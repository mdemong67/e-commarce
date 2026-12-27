import { Product, ProductVariant } from '../types';

/**
 * Returns non-null variants configured on a product.
 */
export const getProductVariants = (product?: Product | null): ProductVariant[] => {
  return Array.isArray(product?.variants) ? product.variants.filter(Boolean) : [];
};

/**
 * Returns true if at least one variant defines its own numeric stockQuantity.
 */
export const hasVariantLevelStock = (variants: ProductVariant[]): boolean => {
  return (
    variants.length > 0 &&
    variants.some(
      (v) =>
        v.stockQuantity !== undefined &&
        v.stockQuantity !== null &&
        !isNaN(Number(v.stockQuantity))
    )
  );
};

/**
 * Resolves the default variant for card display and 1-click cart/buy actions:
 * picks the first available variant when stock tracking is active, falling back to the first variant.
 */
export const getDefaultProductVariant = (product?: Product | null): ProductVariant | undefined => {
  const variants = getProductVariants(product);
  if (variants.length === 0) return undefined;

  const trackStock = product?.trackStock !== false;
  const allowBackorder = Boolean(product?.allowBackorder);

  const isVariantInStock = (v: ProductVariant) => {
    if (!trackStock || allowBackorder) return true;
    if (
      v.stockQuantity !== undefined &&
      v.stockQuantity !== null &&
      !isNaN(Number(v.stockQuantity))
    ) {
      return Number(v.stockQuantity) > 0;
    }
    return (Number(product?.stockQuantity) || 0) > 0;
  };

  return variants.find(isVariantInStock) || variants[0];
};

/**
 * Determines whether a product is completely out of stock, respecting trackStock, allowBackorder, and variant stocks.
 */
export const isProductOutOfStock = (product?: Product | null): boolean => {
  if (!product) return true;
  const trackStock = product.trackStock !== false;
  const allowBackorder = Boolean(product.allowBackorder);
  if (!trackStock || allowBackorder) return false;

  const variants = getProductVariants(product);
  if (hasVariantLevelStock(variants)) {
    return variants.every((v) => (Number(v.stockQuantity) || 0) <= 0);
  }
  return (Number(product.stockQuantity) || 0) <= 0;
};
