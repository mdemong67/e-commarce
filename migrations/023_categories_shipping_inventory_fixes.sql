-- Migration 023: Categories, Shipping Zones, and Stock & Inventory Audit Fixes
-- 1. Register any existing orphaned active product categories (such as "Fashion Accessories") in public.categories
INSERT INTO public.categories (id, name, slug, icon_name, description, image, item_count, subcategories, is_featured, display_order, is_deleted)
SELECT
  'cat-fashion-accessories',
  'Fashion Accessories',
  'fashion-accessories',
  'ShoppingBag',
  'Trendy watches, rings, bags, and everyday fashion essentials.',
  '',
  COALESCE((SELECT COUNT(*)::int FROM public.products WHERE is_deleted IS NOT TRUE AND LOWER(TRIM(category)) = 'fashion accessories'), 0),
  '[]'::jsonb,
  true,
  COALESCE((SELECT MAX(display_order) FROM public.categories WHERE is_deleted IS NOT TRUE), 0) + 1,
  false
WHERE NOT EXISTS (
  SELECT 1
  FROM public.categories
  WHERE LOWER(TRIM(slug)) = 'fashion-accessories'
     OR LOWER(TRIM(name)) = 'fashion accessories'
);

-- 2. Align Inside Dhaka district list so exact matching covers "Dhaka" from Checkout BD_DISTRICTS
UPDATE public.shipping_zones
SET districts = '["Dhaka", "Dhaka City"]'::jsonb,
    updated_at = NOW()
WHERE id = 'zone-inside-dhaka'
  AND NOT (districts @> '["Dhaka"]'::jsonb);

-- 3. Ensure stock_movements queries by product_id / created_at stay fast
CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created
  ON public.stock_movements (product_id, created_at DESC);
