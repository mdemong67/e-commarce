-- Migration 051: Expenses Module Security, Integrity, Trigger, Index & Dual-Storage Cleanup
-- Fixes:
--   EXP-01 / EXP-02: Remove legacy duplicate `expenses` array from public.store_settings.feature_toggles
--                    so public.expenses is the sole authoritative source of truth.
--   EXP-14: Enforce NOT NULL defaults on public.expenses (is_deleted, payment_method, recorded_by, created_at, updated_at),
--           add length/range/URL CHECK constraints, add SECURITY INVOKER updated_at trigger,
--           and add active partial index (date DESC, created_at DESC WHERE is_deleted IS NOT TRUE).

-- ============================================================================
-- 1. Normalize existing public.expenses rows before NOT NULL & CHECK constraints
-- ============================================================================
UPDATE public.expenses
SET
  category = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(category), ''), 'Other')), 120),
  amount = LEAST(9999999999.99, GREATEST(0.01, COALESCE(amount, 0.01))),
  payment_method = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(payment_method), ''), 'Cash')), 60),
  recorded_by = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(recorded_by), ''), 'Admin')), 120),
  note = CASE
    WHEN note IS NULL OR BTRIM(note) = '' THEN NULL
    ELSE LEFT(BTRIM(note), 1000)
  END,
  receipt_url = CASE
    WHEN receipt_url IS NULL OR BTRIM(receipt_url) = '' THEN NULL
    WHEN BTRIM(receipt_url) ~* '^https?://' AND BTRIM(receipt_url) !~* '\.svg(\?.*)?$' THEN LEFT(BTRIM(receipt_url), 1000)
    ELSE NULL
  END,
  is_deleted = COALESCE(is_deleted, FALSE),
  created_at = COALESCE(created_at, NOW()),
  updated_at = COALESCE(updated_at, created_at, NOW());

ALTER TABLE public.expenses
  ALTER COLUMN payment_method SET DEFAULT 'Cash',
  ALTER COLUMN payment_method SET NOT NULL,
  ALTER COLUMN recorded_by SET DEFAULT 'Admin',
  ALTER COLUMN recorded_by SET NOT NULL,
  ALTER COLUMN is_deleted SET DEFAULT FALSE,
  ALTER COLUMN is_deleted SET NOT NULL,
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET DEFAULT NOW(),
  ALTER COLUMN updated_at SET NOT NULL;

-- ============================================================================
-- 2. Add integrity CHECK constraints on public.expenses
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenses_amount_upper_bound' AND conrelid = 'public.expenses'::regclass) THEN
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_amount_upper_bound CHECK (amount > 0 AND amount <= 9999999999.99);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenses_payment_method_valid' AND conrelid = 'public.expenses'::regclass) THEN
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_payment_method_valid CHECK (length(btrim(payment_method)) BETWEEN 1 AND 60);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenses_recorded_by_valid' AND conrelid = 'public.expenses'::regclass) THEN
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_recorded_by_valid CHECK (length(btrim(recorded_by)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenses_note_length_valid' AND conrelid = 'public.expenses'::regclass) THEN
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_note_length_valid CHECK (note IS NULL OR length(note) <= 1000);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenses_receipt_url_safe' AND conrelid = 'public.expenses'::regclass) THEN
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_receipt_url_safe CHECK (
      receipt_url IS NULL
      OR (
        length(receipt_url) <= 1000
        AND receipt_url ~* '^https?://'
        AND receipt_url !~* '\.svg(\?.*)?$'
      )
    );
  END IF;
END $$;

-- ============================================================================
-- 3. Auto-update updated_at trigger on public.expenses (SECURITY INVOKER, pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_expenses_updated_at()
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

DROP TRIGGER IF EXISTS trg_expenses_set_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_set_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_expenses_updated_at();

-- ============================================================================
-- 4. Optimize active expense query index & drop unused redundant index
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_expenses_active_date_created
  ON public.expenses (date DESC, created_at DESC)
  WHERE is_deleted IS NOT TRUE;

DROP INDEX IF EXISTS public.idx_expenses_created_at;

-- ============================================================================
-- 5. Remove legacy duplicate expenses blob from store_settings.feature_toggles
-- ============================================================================
UPDATE public.store_settings
SET feature_toggles = feature_toggles - 'expenses'
WHERE feature_toggles IS NOT NULL AND feature_toggles ? 'expenses';
