-- Migration 043: Shipping Zones Security, Integrity, Constraints, Index & Coverage Hardening
-- Fixes:
--   SHP-02: Revoke excessive table grants (including TRUNCATE and anon write privileges) on
--           public.shipping_zones; enable FORCE ROW LEVEL SECURITY; add comprehensive CHECK constraints.
--   SHP-04: Clean legacy ghost district "Dhaka City" from zone-inside-dhaka and ensure Gazipur &
--           Narayanganj are covered by active zone-outside-dhaka when zone-dhaka-suburbs is inactive.
--   SHP-14: Drop redundant duplicate index public.idx_shipping_zones_code (covered by shipping_zones_code_key).

-- ============================================================================
-- 1. Drop redundant duplicate index (SHP-14)
-- ============================================================================
DROP INDEX IF EXISTS public.idx_shipping_zones_code;

-- ============================================================================
-- 2. Normalize existing rows & fix live district coverage gaps (SHP-04)
-- ============================================================================
-- Normalize code format (lowercase, trimmed, underscores only) and numeric/array defaults
UPDATE public.shipping_zones
SET
  name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(name), ''), 'Shipping Zone')), 120),
  code = LOWER(REGEXP_REPLACE(BTRIM(COALESCE(NULLIF(BTRIM(code), ''), name)), '[^a-zA-Z0-9_]+', '_', 'g')),
  rate = GREATEST(0, COALESCE(rate, 0)),
  free_shipping_threshold = GREATEST(0, COALESCE(free_shipping_threshold, 0)),
  extra_kg_rate = GREATEST(0, COALESCE(extra_kg_rate, 0)),
  estimated_delivery_days = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(estimated_delivery_days), ''), '1-3 Days')), 60),
  cod_available = COALESCE(cod_available, TRUE),
  is_active = COALESCE(is_active, TRUE),
  display_order = GREATEST(0, COALESCE(display_order, 0)),
  districts = CASE
    WHEN districts IS NOT NULL AND jsonb_typeof(districts) = 'array' THEN districts
    ELSE '[]'::jsonb
  END,
  updated_at = NOW();

-- Remove non-canonical ghost item "Dhaka City" from zone-inside-dhaka (keep canonical "Dhaka")
UPDATE public.shipping_zones
SET
  districts = '["Dhaka"]'::jsonb,
  updated_at = NOW()
WHERE id = 'zone-inside-dhaka'
  AND districts @> '["Dhaka City"]'::jsonb;

-- Ensure Gazipur and Narayanganj are covered in zone-outside-dhaka whenever zone-dhaka-suburbs is disabled
UPDATE public.shipping_zones z_out
SET
  districts = (
    SELECT jsonb_agg(elem ORDER BY elem)
    FROM (
      SELECT DISTINCT TRIM(val) AS elem
      FROM (
        SELECT jsonb_array_elements_text(COALESCE(z_out.districts, '[]'::jsonb)) AS val
        UNION ALL
        SELECT 'Gazipur'
        UNION ALL
        SELECT 'Narayanganj'
      ) combined
      WHERE TRIM(val) <> ''
    ) dedup
  ),
  updated_at = NOW()
WHERE z_out.id = 'zone-outside-dhaka'
  AND NOT EXISTS (
    SELECT 1
    FROM public.shipping_zones z_sub
    WHERE z_sub.id = 'zone-dhaka-suburbs'
      AND z_sub.is_active IS TRUE
  )
  AND (
    NOT (COALESCE(z_out.districts, '[]'::jsonb) @> '["Gazipur"]'::jsonb)
    OR NOT (COALESCE(z_out.districts, '[]'::jsonb) @> '["Narayanganj"]'::jsonb)
  );

-- ============================================================================
-- 3. Add CHECK integrity constraints on public.shipping_zones (SHP-02)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_name_valid'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_name_valid
      CHECK (length(btrim(name)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_code_format_valid'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_code_format_valid
      CHECK (
        length(btrim(code)) BETWEEN 1 AND 64
        AND code ~ '^[a-z0-9][a-z0-9_-]*$'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_rate_nonnegative'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_rate_nonnegative
      CHECK (rate >= 0 AND rate <= 1000000);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_free_threshold_nonnegative'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_free_threshold_nonnegative
      CHECK (free_shipping_threshold IS NULL OR (free_shipping_threshold >= 0 AND free_shipping_threshold <= 10000000));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_extra_kg_nonnegative'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_extra_kg_nonnegative
      CHECK (extra_kg_rate IS NULL OR (extra_kg_rate >= 0 AND extra_kg_rate <= 100000));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_display_order_nonnegative'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_display_order_nonnegative
      CHECK (display_order IS NULL OR (display_order >= 0 AND display_order <= 10000));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_districts_is_array'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_districts_is_array
      CHECK (districts IS NULL OR jsonb_typeof(districts) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shipping_zones_estimated_days_length'
      AND conrelid = 'public.shipping_zones'::regclass
  ) THEN
    ALTER TABLE public.shipping_zones
      ADD CONSTRAINT shipping_zones_estimated_days_length
      CHECK (estimated_delivery_days IS NULL OR length(btrim(estimated_delivery_days)) <= 60);
  END IF;
END $$;

-- Ensure case-insensitive uniqueness on code as well
CREATE UNIQUE INDEX IF NOT EXISTS idx_shipping_zones_code_lower_unique
  ON public.shipping_zones (LOWER(BTRIM(code)));

-- ============================================================================
-- 4. Harden privileges & FORCE ROW LEVEL SECURITY on public.shipping_zones (SHP-02)
-- ============================================================================
REVOKE ALL ON TABLE public.shipping_zones FROM PUBLIC;
REVOKE ALL ON TABLE public.shipping_zones FROM anon;
REVOKE ALL ON TABLE public.shipping_zones FROM authenticated;

GRANT SELECT ON TABLE public.shipping_zones TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.shipping_zones TO authenticated;

ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones FORCE ROW LEVEL SECURITY;
