-- Migration 044: Categories Security, Integrity, Constraints, Index & Orphan Repair Hardening
-- Fixes:
--   CAT-03: Revoke excessive table grants (including TRUNCATE and anon write privileges) on
--           public.categories; enable FORCE ROW LEVEL SECURITY; add comprehensive CHECK constraints,
--           case-insensitive active uniqueness indexes, and updated_at trigger.
--   CAT-05: Repair orphaned active product category ("Fashion Accessories") and resync active item_count.
--   Unused: Drop unused index public.idx_categories_parent_id and add active display_order partial index.

-- ============================================================================
-- 1. Drop unused index & add active ordering partial index
-- ============================================================================
DROP INDEX IF EXISTS public.idx_categories_parent_id;

CREATE INDEX IF NOT EXISTS idx_categories_active_display_order
  ON public.categories (display_order ASC, name ASC)
  WHERE is_deleted IS NOT TRUE;

-- ============================================================================
-- 2. Normalize existing rows & repair orphaned active product categories (CAT-05)
-- ============================================================================
UPDATE public.categories
SET
  name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(name), ''), 'Category')), 120),
  slug = LOWER(REGEXP_REPLACE(BTRIM(COALESCE(NULLIF(BTRIM(slug), ''), name)), '[^a-zA-Z0-9]+', '-', 'g')),
  description = LEFT(COALESCE(description, ''), 500),
  image = CASE
    WHEN image IS NULL OR BTRIM(image) = '' THEN ''
    WHEN BTRIM(image) ~* '^(data:|javascript:|vbscript:)' THEN ''
    ELSE LEFT(BTRIM(image), 2048)
  END,
  banner_url = CASE
    WHEN banner_url IS NULL OR BTRIM(banner_url) = '' THEN NULL
    WHEN BTRIM(banner_url) ~* '^(data:|javascript:|vbscript:)' THEN NULL
    ELSE LEFT(BTRIM(banner_url), 2048)
  END,
  icon_name = COALESCE(NULLIF(BTRIM(icon_name), ''), 'Layers'),
  item_count = GREATEST(0, COALESCE(item_count, 0)),
  display_order = LEAST(10000, GREATEST(1, COALESCE(display_order, 1))),
  is_featured = COALESCE(is_featured, TRUE),
  is_deleted = COALESCE(is_deleted, FALSE),
  subcategories = CASE
    WHEN subcategories IS NOT NULL AND jsonb_typeof(subcategories) = 'array' THEN subcategories
    ELSE '[]'::jsonb
  END,
  updated_at = NOW();

-- Register "Fashion Accessories" if active products still reference it without a matching category row
INSERT INTO public.categories (
  id, name, slug, icon_name, description, image, item_count, subcategories, is_featured, display_order, is_deleted
)
SELECT
  'cat-fashion-accessories',
  'Fashion Accessories',
  'fashion-accessories',
  'ShoppingBag',
  'Trendy watches, rings, bags, and everyday fashion essentials.',
  '',
  COALESCE((
    SELECT COUNT(*)::int
    FROM public.products p
    WHERE p.is_deleted IS NOT TRUE
      AND COALESCE(p.product_status, 'active') = 'active'
      AND LOWER(BTRIM(COALESCE(p.category, ''))) IN ('fashion accessories', 'fashion-accessories', 'cat-fashion-accessories')
  ), 0),
  '[]'::jsonb,
  TRUE,
  COALESCE((SELECT MAX(display_order) FROM public.categories WHERE is_deleted IS NOT TRUE), 0) + 1,
  FALSE
WHERE EXISTS (
  SELECT 1
  FROM public.products p
  WHERE p.is_deleted IS NOT TRUE
    AND LOWER(BTRIM(COALESCE(p.category, ''))) = 'fashion accessories'
)
AND NOT EXISTS (
  SELECT 1
  FROM public.categories c
  WHERE c.is_deleted IS NOT TRUE
    AND (LOWER(BTRIM(c.slug)) = 'fashion-accessories' OR LOWER(BTRIM(c.name)) = 'fashion accessories')
);

-- Recompute accurate item_count for all active categories from active non-deleted products
UPDATE public.categories c
SET
  item_count = COALESCE((
    SELECT COUNT(*)::int
    FROM public.products p
    WHERE p.is_deleted IS NOT TRUE
      AND COALESCE(p.product_status, 'active') = 'active'
      AND LOWER(BTRIM(COALESCE(p.category, ''))) IN (
        LOWER(BTRIM(c.id)),
        LOWER(BTRIM(c.name)),
        LOWER(BTRIM(c.slug))
      )
  ), 0),
  updated_at = NOW()
WHERE c.is_deleted IS NOT TRUE;

-- ============================================================================
-- 3. Add CHECK integrity constraints on public.categories (CAT-03)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_name_valid'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_name_valid
      CHECK (length(btrim(name)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_slug_format_valid'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_slug_format_valid
      CHECK (
        length(btrim(slug)) BETWEEN 1 AND 100
        AND slug ~ '^[a-z0-9][a-z0-9-]*$'
        AND slug NOT IN ('all', 'reorder', 'bulk-featured', 'new', 'create', 'edit', 'delete', 'admin')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_display_order_valid'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_display_order_valid
      CHECK (display_order IS NULL OR (display_order >= 0 AND display_order <= 10000));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_item_count_nonnegative'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_item_count_nonnegative
      CHECK (item_count IS NULL OR item_count >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_subcategories_is_array'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_subcategories_is_array
      CHECK (subcategories IS NULL OR jsonb_typeof(subcategories) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_description_length'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_description_length
      CHECK (description IS NULL OR length(description) <= 500);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_image_url_safe'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_image_url_safe
      CHECK (
        image IS NULL
        OR image = ''
        OR (
          length(image) <= 2048
          AND image !~* '^(data:|javascript:|vbscript:)'
          AND (image ~* '^https?://' OR (image LIKE '/%' AND image NOT LIKE '//%'))
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categories_banner_url_safe'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_banner_url_safe
      CHECK (
        banner_url IS NULL
        OR banner_url = ''
        OR (
          length(banner_url) <= 2048
          AND banner_url !~* '^(data:|javascript:|vbscript:)'
          AND (banner_url ~* '^https?://' OR (banner_url LIKE '/%' AND banner_url NOT LIKE '//%'))
        )
      );
  END IF;
END $$;

-- Case-insensitive uniqueness on active category slugs and names
CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_slug_lower_unique
  ON public.categories (LOWER(BTRIM(slug)))
  WHERE is_deleted IS NOT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name_lower_unique
  ON public.categories (LOWER(BTRIM(name)))
  WHERE is_deleted IS NOT TRUE;

-- ============================================================================
-- 4. Auto-update updated_at trigger (SECURITY INVOKER, pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_categories_updated_at()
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

DROP TRIGGER IF EXISTS trg_categories_set_updated_at ON public.categories;
CREATE TRIGGER trg_categories_set_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_categories_updated_at();

-- ============================================================================
-- 5. Harden privileges & FORCE ROW LEVEL SECURITY on public.categories (CAT-03)
-- ============================================================================
REVOKE ALL ON TABLE public.categories FROM PUBLIC;
REVOKE ALL ON TABLE public.categories FROM anon;
REVOKE ALL ON TABLE public.categories FROM authenticated;

GRANT SELECT ON TABLE public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.categories TO authenticated;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;
