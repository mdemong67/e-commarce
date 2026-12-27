-- Migration 031: Flash Sale Campaign Hardening (FLS-05, FLS-12)
-- 1. Remove corrupted test campaign record ("sDgfvaewrgerag") from store_settings.flash_sales
-- 2. Enforce valid ISO-8601 format CHECK constraint on store_settings.flash_sale_end_time

-- 1. Remove garbage test entry from flash_sales array while keeping valid campaigns intact
UPDATE public.store_settings
SET flash_sales = COALESCE(
      (
        SELECT jsonb_agg(elem)
        FROM jsonb_array_elements(COALESCE(flash_sales, '[]'::jsonb)) AS elem
        WHERE COALESCE(elem->>'title', '') <> 'sDgfvaewrgerag'
          AND COALESCE(elem->>'id', '') <> 'flash-1793294228563'
      ),
      '[]'::jsonb
    ),
    updated_at = now()
WHERE id = 1
  AND flash_sales IS NOT NULL
  AND jsonb_typeof(flash_sales) = 'array';

-- 2. Enforce ISO-8601 format on flash_sale_end_time when non-empty
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'store_settings_flash_sale_end_time_iso'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_flash_sale_end_time_iso
      CHECK (
        flash_sale_end_time IS NULL
        OR flash_sale_end_time = ''
        OR flash_sale_end_time ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$'
      );
  END IF;
END $$;
