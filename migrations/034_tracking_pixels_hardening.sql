-- Migration 034: Tracking & Pixels Schema Hardening (TRK-19)
-- 1. Ensure public.store_settings.tracking_settings is NOT NULL and defaults to '{}'::jsonb
-- 2. Enforce JSONB object type CHECK constraint on tracking_settings
-- 3. Remove duplicate singleton CHECK constraint (single_row) when store_settings_singleton exists

UPDATE public.store_settings
SET tracking_settings = '{}'::jsonb,
    updated_at = now()
WHERE tracking_settings IS NULL
   OR jsonb_typeof(tracking_settings) <> 'object';

ALTER TABLE public.store_settings
  ALTER COLUMN tracking_settings SET DEFAULT '{}'::jsonb,
  ALTER COLUMN tracking_settings SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'store_settings_tracking_settings_is_object'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_tracking_settings_is_object
      CHECK (jsonb_typeof(tracking_settings) = 'object');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'single_row'
      AND conrelid = 'public.store_settings'::regclass
  ) AND EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'store_settings_singleton'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      DROP CONSTRAINT single_row;
  END IF;
END $$;
