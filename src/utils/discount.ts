/**
 * Calculates the exact discount percentage given a regular price and a sale price.
 * Formula: Math.round(((regularPrice - salePrice) / regularPrice) * 100)
 */
export const calculateDiscountPercentage = (regularPrice: number, salePrice: number): number => {
  const reg = Number(regularPrice) || 0;
  const sale = Number(salePrice) || 0;
  if (!reg || !sale || reg <= sale) return 0;
  return Math.round(((reg - sale) / reg) * 100);
};

export const getProductDiscountPercentage = (product?: {
  regularPrice?: number;
  salePrice?: number;
  discountPercentage?: number;
} | null): number => {
  if (!product) return 0;
  const reg = Number(product.regularPrice) || 0;
  const sale = Number(product.salePrice) || 0;
  if (reg > sale && reg > 0) {
    return calculateDiscountPercentage(reg, sale);
  }
  return Number(product.discountPercentage) || 0;
};
