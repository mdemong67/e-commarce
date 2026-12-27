-- Migration 045: Product Catalog (Products, Brands, Attributes) Security, Integrity & Index Hardening
-- Fixes:
--   CATLG-04: Restrict Public Read Products RLS to active non-deleted products and revoke anon SELECT on cost_price.
--   CATLG-06: Revoke excessive grants (including TRUNCATE and anon writes) on public.brands and public.product_attributes;
--             enable FORCE ROW LEVEL SECURITY; add comprehensive CHECK constraints, case-insensitive unique indexes,
--             and updated_at triggers across products, brands, and product_attributes.
--   Unused:   Drop duplicate indexes idx_products_sku, idx_products_slug, and idx_attributes_slug.

-- ============================================================================
-- 1. Drop redundant duplicate indexes & add active catalog partial index
-- ============================================================================
DROP INDEX IF EXISTS public.idx_products_sku;
DROP INDEX IF EXISTS public.idx_products_slug;
DROP INDEX IF EXISTS public.idx_attributes_slug;

CREATE INDEX IF NOT EXISTS idx_products_active_status_order
  ON public.products (display_order ASC, created_at DESC)
  WHERE is_deleted IS NOT TRUE AND COALESCE(product_status, 'active') = 'active';

-- ============================================================================
-- 2. Normalize existing rows cleanly before adding CHECK constraints
-- ============================================================================
UPDATE public.products
SET
  name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(name), ''), 'Product')), 200),
  regular_price = GREATEST(0, COALESCE(regular_price, 0)),
  sale_price = GREATEST(0, COALESCE(sale_price, 0)),
  cost_price = CASE WHEN cost_price IS NULL THEN NULL ELSE GREATEST(0, cost_price) END,
  discount_percentage = LEAST(100, GREATEST(0, COALESCE(discount_percentage, 0))),
  product_status = CASE
    WHEN LOWER(BTRIM(COALESCE(product_status, 'active'))) IN ('active', 'draft', 'archived')
      THEN LOWER(BTRIM(COALESCE(product_status, 'active')))
    ELSE 'active'
  END,
  is_deleted = COALESCE(is_deleted, FALSE),
  updated_at = NOW();

UPDATE public.brands
SET
  name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(name), ''), 'Brand')), 100),
  origin = LEFT(BTRIM(COALESCE(origin, 'Bangladesh')), 80),
  logo_url = CASE
    WHEN logo_url IS NULL OR BTRIM(logo_url) = '' THEN NULL
    WHEN BTRIM(logo_url) ~* '^(data:|javascript:|vbscript:)' THEN NULL
    ELSE LEFT(BTRIM(logo_url), 2048)
  END,
  website = CASE
    WHEN website IS NULL OR BTRIM(website) = '' THEN NULL
    WHEN BTRIM(website) !~* '^https?://' THEN NULL
    ELSE LEFT(BTRIM(website), 2048)
  END,
  description = CASE
    WHEN description IS NULL OR BTRIM(description) = '' THEN NULL
    ELSE LEFT(BTRIM(description), 500)
  END,
  is_official = COALESCE(is_official, TRUE),
  is_deleted = COALESCE(is_deleted, FALSE),
  updated_at = NOW();

UPDATE public.product_attributes
SET
  name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(name), ''), 'Attribute')), 100),
  slug = LOWER(REGEXP_REPLACE(BTRIM(COALESCE(NULLIF(BTRIM(slug), ''), name)), '[^a-zA-Z0-9]+', '-', 'g')),
  type = CASE
    WHEN LOWER(BTRIM(COALESCE(type, 'button'))) IN ('button', 'color', 'select', 'radio')
      THEN LOWER(BTRIM(COALESCE(type, 'button')))
    ELSE 'button'
  END,
  values = CASE
    WHEN values IS NOT NULL AND jsonb_typeof(values) = 'array' THEN values
    ELSE '[]'::jsonb
  END,
  is_active = COALESCE(is_active, TRUE),
  display_order = LEAST(10000, GREATEST(0, COALESCE(display_order, 0))),
  updated_at = NOW();

-- ============================================================================
-- 3. Add CHECK integrity constraints across products, brands, product_attributes
-- ============================================================================
DO $$
BEGIN
  -- products
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_name_valid' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_name_valid CHECK (length(btrim(name)) BETWEEN 1 AND 200);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_regular_price_nonnegative' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_regular_price_nonnegative CHECK (regular_price >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_sale_price_nonnegative' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_sale_price_nonnegative CHECK (sale_price >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_cost_price_nonnegative' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_cost_price_nonnegative CHECK (cost_price IS NULL OR cost_price >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_discount_percentage_valid' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_discount_percentage_valid CHECK (discount_percentage IS NULL OR (discount_percentage >= 0 AND discount_percentage <= 100));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_status_valid' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_status_valid CHECK (product_status IS NULL OR product_status IN ('active', 'draft', 'archived'));
  END IF;

  -- brands
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'brands_name_valid' AND conrelid = 'public.brands'::regclass) THEN
    ALTER TABLE public.brands ADD CONSTRAINT brands_name_valid CHECK (length(btrim(name)) BETWEEN 1 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'brands_logo_url_safe' AND conrelid = 'public.brands'::regclass) THEN
    ALTER TABLE public.brands ADD CONSTRAINT brands_logo_url_safe CHECK (
      logo_url IS NULL OR logo_url = '' OR (
        length(logo_url) <= 2048
        AND logo_url !~* '^(data:|javascript:|vbscript:)'
        AND (logo_url ~* '^https?://' OR (logo_url LIKE '/%' AND logo_url NOT LIKE '//%'))
      )
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'brands_website_url_safe' AND conrelid = 'public.brands'::regclass) THEN
    ALTER TABLE public.brands ADD CONSTRAINT brands_website_url_safe CHECK (
      website IS NULL OR website = '' OR (length(website) <= 2048 AND website ~* '^https?://')
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'brands_description_length' AND conrelid = 'public.brands'::regclass) THEN
    ALTER TABLE public.brands ADD CONSTRAINT brands_description_length CHECK (description IS NULL OR length(description) <= 500);
  END IF;

  -- product_attributes
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attributes_name_valid' AND conrelid = 'public.product_attributes'::regclass) THEN
    ALTER TABLE public.product_attributes ADD CONSTRAINT product_attributes_name_valid CHECK (length(btrim(name)) BETWEEN 1 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attributes_slug_valid' AND conrelid = 'public.product_attributes'::regclass) THEN
    ALTER TABLE public.product_attributes ADD CONSTRAINT product_attributes_slug_valid CHECK (length(btrim(slug)) BETWEEN 1 AND 80 AND slug ~ '^[a-z0-9][a-z0-9-]*$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attributes_type_valid' AND conrelid = 'public.product_attributes'::regclass) THEN
    ALTER TABLE public.product_attributes ADD CONSTRAINT product_attributes_type_valid CHECK (type IN ('button', 'color', 'select', 'radio'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attributes_values_is_array' AND conrelid = 'public.product_attributes'::regclass) THEN
    ALTER TABLE public.product_attributes ADD CONSTRAINT product_attributes_values_is_array CHECK (values IS NULL OR jsonb_typeof(values) = 'array');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attributes_display_order_valid' AND conrelid = 'public.product_attributes'::regclass) THEN
    ALTER TABLE public.product_attributes ADD CONSTRAINT product_attributes_display_order_valid CHECK (display_order IS NULL OR (display_order >= 0 AND display_order <= 10000));
  END IF;
END $$;

-- Case-insensitive unique indexes for brands and product_attributes
CREATE UNIQUE INDEX IF NOT EXISTS idx_brands_name_lower_unique
  ON public.brands (LOWER(BTRIM(name)))
  WHERE is_deleted IS NOT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_attributes_slug_lower_unique
  ON public.product_attributes (LOWER(BTRIM(slug)));

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_attributes_name_lower_unique
  ON public.product_attributes (LOWER(BTRIM(name)));

-- ============================================================================
-- 4. Auto-update updated_at triggers (SECURITY INVOKER, pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_catalog_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_set_updated_at ON public.products;
CREATE TRIGGER trg_products_set_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_catalog_updated_at();

DROP TRIGGER IF EXISTS trg_brands_set_updated_at ON public.brands;
CREATE TRIGGER trg_brands_set_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW
  EXECUTE FUNCTION public.set_catalog_updated_at();

DROP TRIGGER IF EXISTS trg_product_attributes_set_updated_at ON public.product_attributes;
CREATE TRIGGER trg_product_attributes_set_updated_at
  BEFORE UPDATE ON public.product_attributes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_catalog_updated_at();

-- ============================================================================
-- 5. Harden RLS & Table/Column Privileges (CATLG-04, CATLG-06)
-- ============================================================================
-- 5a. public.products: hide draft/archived from public RLS & revoke anon SELECT on cost_price
DROP POLICY IF EXISTS "Public Read Products" ON public.products;
CREATE POLICY "Public Read Products"
  ON public.products
  FOR SELECT
  TO public
  USING (
    (is_deleted IS NOT TRUE AND COALESCE(product_status, 'active') = 'active')
    OR (SELECT private.has_staff_permission('products'::text, 'view'::text))
  );

REVOKE ALL ON TABLE public.products FROM PUBLIC;
REVOKE ALL ON TABLE public.products FROM anon;
GRANT SELECT (
  id, name, slug, category, subcategory, brand, sku, regular_price, sale_price,
  discount_percentage, stock_quantity, low_stock_threshold, rating, review_count,
  images, video_url, short_description, full_description, features, specifications,
  variations, colors, sizes, is_new, is_trending, is_best_seller, is_featured,
  is_flash_sale, require_advance_delivery, advance_delivery_amount, tags,
  seo_title, seo_description, created_at, updated_at, is_deleted, display_order,
  barcode, weight_kg, dimensions, track_stock, allow_backorder, variants,
  attributes, related_product_ids, upsell_product_ids, product_status, seo_keywords
) ON TABLE public.products TO anon;

-- 5b. public.brands: revoke excessive grants & FORCE RLS
REVOKE ALL ON TABLE public.brands FROM PUBLIC;
REVOKE ALL ON TABLE public.brands FROM anon;
REVOKE ALL ON TABLE public.brands FROM authenticated;

GRANT SELECT ON TABLE public.brands TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.brands TO authenticated;

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands FORCE ROW LEVEL SECURITY;

-- 5c. public.product_attributes: revoke excessive grants & FORCE RLS
REVOKE ALL ON TABLE public.product_attributes FROM PUBLIC;
REVOKE ALL ON TABLE public.product_attributes FROM anon;
REVOKE ALL ON TABLE public.product_attributes FROM authenticated;

GRANT SELECT ON TABLE public.product_attributes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.product_attributes TO authenticated;

ALTER TABLE public.product_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_attributes FORCE ROW LEVEL SECURITY;
