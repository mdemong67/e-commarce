-- Migration 026: Store Settings Integrity Constraints (BI-13)
-- Enforces singleton row (id = 1) and non-empty store_name on public.store_settings.

UPDATE public.store_settings
SET store_name = 'UniqDrop'
WHERE store_name IS NULL OR btrim(store_name) = '';

ALTER TABLE public.store_settings
  ALTER COLUMN store_name SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_settings_singleton'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_singleton CHECK (id = 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_settings_store_name_nonempty'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_store_name_nonempty CHECK (length(btrim(store_name)) > 0);
  END IF;
END $$;
