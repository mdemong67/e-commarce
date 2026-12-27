import React from 'react';
import { ProductVariant } from '../../types';

interface ItemVariantMetaProps {
  selectedVariant?: ProductVariant;
  selectedSpec?: string;
  selectedVariation?: string;
  selectedColor?: string;
  selectedSize?: string;
  className?: string;
}

/**
 * Renders selected product Variant / Color / Size in the unified Cart Drawer format
 * across Cart Drawer, Cart Page, Checkout Order Summary, Order Success, Customer Orders, and Order Tracking.
 */
export const ItemVariantMeta: React.FC<ItemVariantMetaProps> = ({
  selectedVariant,
  selectedSpec,
  selectedVariation,
  selectedColor,
  selectedSize,
  className = '',
}) => {
  const variantLabel = selectedVariant?.name || selectedSpec || selectedVariation;
  if (!variantLabel && !selectedColor && !selectedSize) return null;

  return (
    <div
      className={`text-[13px] text-slate-500 font-medium flex flex-wrap gap-x-1.5 gap-y-0.5 ${className}`.trim()}
    >
      {variantLabel && (
        <span>
          Variant: <span className="font-medium text-blue-600">{variantLabel}</span>
        </span>
      )}
      {selectedColor && (
        <span>
          Color: <span className="font-medium text-blue-600">{selectedColor}</span>
        </span>
      )}
      {selectedSize && (
        <span>
          Size: <span className="font-medium text-blue-600">{selectedSize}</span>
        </span>
      )}
    </div>
  );
};
