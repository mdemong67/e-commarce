-- Migration 041: Coupons Security, Integrity, Partial Unique Code & Atomic Redemption Hardening
-- Fixes:
--   CPN-01: Remove public/anon SELECT RLS policy and revoke excessive anon/authenticated/PUBLIC privileges
--           (including TRUNCATE) on public.coupons; enable FORCE ROW LEVEL SECURITY with strict staff RBAC policies.
--   CPN-02: Add atomic service_role-only RPCs (redeem_coupon_usage, adjust_coupon_usage) to eliminate
--           concurrency race conditions on used_count / usage_limit.
--   CPN-06: Replace full-table UNIQUE (code) with active-only case-insensitive partial unique index so
--           renaming or recreating a code previously held by a soft-deleted coupon never throws 23505.
--   CPN-14: Add updated_at and deleted_at columns, clean legacy '__free_shipping__' sentinel values,
--           add comprehensive CHECK integrity constraints, and drop duplicate index idx_coupons_code.

-- ============================================================================
-- 1. Add missing audit timestamp columns
-- ============================================================================
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- ============================================================================
-- 2. Normalize existing rows before adding CHECK constraints
-- ============================================================================
-- Convert any legacy sentinel free-shipping rows and strip '__free_shipping__' from applicable_category_ids
UPDATE public.coupons
SET
  discount_type = 'free_shipping',
  discount_value = 0,
  max_discount = NULL,
  applicable_category_ids = COALESCE(array_remove(applicable_category_ids, '__free_shipping__'), '{}'::text[])
WHERE discount_type = 'free_shipping'
   OR (applicable_category_ids IS NOT NULL AND '__free_shipping__' = ANY(applicable_category_ids));

-- Normalize codes (uppercase, trimmed, no whitespace)
UPDATE public.coupons
SET code = UPPER(regexp_replace(btrim(code), '\s+', '', 'g'))
WHERE code IS NOT NULL
  AND code <> UPPER(regexp_replace(btrim(code), '\s+', '', 'g'));

-- Normalize numeric and boolean fields
UPDATE public.coupons
SET
  min_purchase = GREATEST(0, COALESCE(min_purchase, 0)),
  used_count = GREATEST(0, COALESCE(used_count, 0)),
  usage_limit = CASE WHEN usage_limit IS NOT NULL AND usage_limit < 1 THEN NULL ELSE usage_limit END,
  per_customer_limit = CASE WHEN per_customer_limit IS NOT NULL AND per_customer_limit < 1 THEN NULL ELSE per_customer_limit END,
  max_discount = CASE
    WHEN discount_type <> 'percentage' OR max_discount IS NULL OR max_discount <= 0 THEN NULL
    ELSE max_discount
  END,
  discount_value = CASE
    WHEN discount_type = 'free_shipping' THEN 0
    WHEN discount_type = 'percentage' THEN LEAST(100, GREATEST(0.01, COALESCE(discount_value, 1)))
    ELSE GREATEST(0.01, COALESCE(discount_value, 1))
  END,
  applicable_category_ids = COALESCE(applicable_category_ids, '{}'::text[]),
  applicable_product_ids = COALESCE(applicable_product_ids, '{}'::text[]),
  is_deleted = COALESCE(is_deleted, FALSE),
  is_active = CASE WHEN COALESCE(is_deleted, FALSE) THEN FALSE ELSE COALESCE(is_active, TRUE) END,
  updated_at = COALESCE(updated_at, created_at, NOW()),
  deleted_at = CASE WHEN COALESCE(is_deleted, FALSE) THEN COALESCE(deleted_at, updated_at, NOW()) ELSE NULL END;

-- Ensure mutually exclusive product vs category targeting (prefer product targeting if both were ever set)
UPDATE public.coupons
SET applicable_category_ids = '{}'::text[]
WHERE COALESCE(array_length(applicable_product_ids, 1), 0) > 0
  AND COALESCE(array_length(applicable_category_ids, 1), 0) > 0;

-- Ensure expiry_date >= start_date
UPDATE public.coupons
SET start_date = expiry_date
WHERE start_date IS NOT NULL AND expiry_date < start_date;

-- ============================================================================
-- 3. Replace full-table UNIQUE(code) with active-only case-insensitive unique index & drop redundant index
-- ============================================================================
ALTER TABLE public.coupons DROP CONSTRAINT IF EXISTS coupons_code_key;
DROP INDEX IF EXISTS public.idx_coupons_code;

CREATE UNIQUE INDEX IF NOT EXISTS idx_coupons_active_code_unique
  ON public.coupons (UPPER(BTRIM(code)))
  WHERE is_deleted IS NOT TRUE;

-- ============================================================================
-- 4. Add CHECK integrity constraints
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_code_format_check'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_code_format_check
      CHECK (
        length(btrim(code)) BETWEEN 2 AND 64
        AND code = UPPER(btrim(code))
        AND code !~ '\s'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_discount_value_valid'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_discount_value_valid
      CHECK (
        (discount_type = 'free_shipping' AND discount_value = 0)
        OR (discount_type = 'percentage' AND discount_value > 0 AND discount_value <= 100)
        OR (discount_type = 'fixed' AND discount_value > 0)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_min_purchase_nonnegative'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_min_purchase_nonnegative
      CHECK (min_purchase IS NULL OR min_purchase >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_max_discount_valid'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_max_discount_valid
      CHECK (max_discount IS NULL OR (discount_type = 'percentage' AND max_discount > 0));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_usage_limit_positive'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_usage_limit_positive
      CHECK (usage_limit IS NULL OR usage_limit >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_used_count_nonnegative'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_used_count_nonnegative
      CHECK (used_count IS NULL OR used_count >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_per_customer_limit_positive'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_per_customer_limit_positive
      CHECK (per_customer_limit IS NULL OR per_customer_limit >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_date_range_valid'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_date_range_valid
      CHECK (start_date IS NULL OR expiry_date >= start_date);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_no_free_shipping_sentinel'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_no_free_shipping_sentinel
      CHECK (
        applicable_category_ids IS NULL
        OR NOT ('__free_shipping__' = ANY(applicable_category_ids))
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_scope_mutually_exclusive'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_scope_mutually_exclusive
      CHECK (
        COALESCE(array_length(applicable_product_ids, 1), 0) = 0
        OR COALESCE(array_length(applicable_category_ids, 1), 0) = 0
      );
  END IF;
END $$;

-- ============================================================================
-- 5. Harden privileges & RLS on public.coupons (no public/anon exposure)
-- ============================================================================
REVOKE ALL ON TABLE public.coupons FROM PUBLIC;
REVOKE ALL ON TABLE public.coupons FROM anon;
REVOKE ALL ON TABLE public.coupons FROM authenticated;

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Read Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Anon Read Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Authenticated Read Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Read Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Insert Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Update Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Delete Coupons" ON public.coupons;

CREATE POLICY "Admin Read Coupons"
  ON public.coupons
  FOR SELECT
  TO authenticated
  USING ((select private.has_staff_permission('coupons', 'view')));

CREATE POLICY "Admin Insert Coupons"
  ON public.coupons
  FOR INSERT
  TO authenticated
  WITH CHECK ((select private.has_staff_permission('coupons', 'create')));

CREATE POLICY "Admin Update Coupons"
  ON public.coupons
  FOR UPDATE
  TO authenticated
  USING ((select private.has_staff_permission('coupons', 'edit')))
  WITH CHECK ((select private.has_staff_permission('coupons', 'edit')));

CREATE POLICY "Admin Delete Coupons"
  ON public.coupons
  FOR DELETE
  TO authenticated
  USING ((select private.has_staff_permission('coupons', 'delete')));

-- ============================================================================
-- 6. Atomic coupon redemption & usage adjustment RPCs (service_role only)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.redeem_coupon_usage(p_coupon_id TEXT)
RETURNS TABLE(redeemed BOOLEAN, new_used_count INTEGER, max_usage INTEGER)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_used INTEGER;
  v_limit INTEGER;
BEGIN
  UPDATE public.coupons
  SET
    used_count = COALESCE(used_count, 0) + 1,
    updated_at = NOW()
  WHERE id = p_coupon_id
    AND is_active = TRUE
    AND is_deleted IS NOT TRUE
    AND (usage_limit IS NULL OR COALESCE(used_count, 0) < usage_limit)
  RETURNING public.coupons.used_count, public.coupons.usage_limit
  INTO v_used, v_limit;

  IF FOUND THEN
    RETURN QUERY SELECT TRUE, v_used, v_limit;
  ELSE
    SELECT COALESCE(c.used_count, 0), c.usage_limit
    INTO v_used, v_limit
    FROM public.coupons c
    WHERE c.id = p_coupon_id;

    RETURN QUERY SELECT FALSE, COALESCE(v_used, 0), v_limit;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.adjust_coupon_usage(p_coupon_id TEXT, p_delta INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_used INTEGER;
BEGIN
  UPDATE public.coupons
  SET
    used_count = GREATEST(0, COALESCE(used_count, 0) + COALESCE(p_delta, 0)),
    updated_at = NOW()
  WHERE id = p_coupon_id
  RETURNING public.coupons.used_count
  INTO v_used;

  RETURN COALESCE(v_used, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_coupon_usage(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_coupon_usage(TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.adjust_coupon_usage(TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_coupon_usage(TEXT, INTEGER) TO service_role;
