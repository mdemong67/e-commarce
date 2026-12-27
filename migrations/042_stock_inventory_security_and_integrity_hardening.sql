-- Migration 042: Stock & Inventory Security, Immutability, Constraints & Atomic Adjustment Hardening
-- Fixes:
--   INV-01: Make public.stock_movements immutable via PostgREST (revoke INSERT/UPDATE/DELETE/TRUNCATE from
--           PUBLIC, anon, authenticated; enable FORCE ROW LEVEL SECURITY; replace FOR ALL policy with
--           strict SELECT-only RBAC policy). Also revoke excessive grants (including TRUNCATE) on public.products.
--   INV-02/INV-04/INV-05: Add atomic service_role-only RPC (adjust_product_stock_atomic) with FOR UPDATE
--           row locking, variant-stock tracking validation, clamped actualDelta calculation, and single-transaction
--           product + stock_movements persistence.
--   INV-07: Add persistent stock_restored column on public.orders so order stock restoration idempotency
--           survives server restarts and ledger window rollovers.
--   INV-10: Add CHECK integrity constraints on public.products and public.stock_movements.
--   INV-16: Drop redundant left-prefix duplicate index public.idx_stock_movements_prod.

-- ============================================================================
-- 1. Add persistent stock_restored column on public.orders (INV-07)
-- ============================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS stock_restored BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.orders o
SET stock_restored = TRUE
WHERE o.stock_restored IS NOT TRUE
  AND (
    o.order_status IN ('Cancelled', 'Returned')
    OR o.is_deleted IS TRUE
  )
  AND EXISTS (
    SELECT 1
    FROM public.stock_movements sm
    WHERE sm.reason = 'order_cancelled'
      AND sm.note IS NOT NULL
      AND UPPER(sm.note) LIKE '%ORDER ' || UPPER(TRIM(o.id)) || ' %'
  );

-- ============================================================================
-- 2. Drop redundant duplicate index on public.stock_movements (INV-16)
--    (Covered by idx_stock_movements_product_created on (product_id, created_at DESC))
-- ============================================================================
DROP INDEX IF EXISTS public.idx_stock_movements_prod;

-- ============================================================================
-- 3. Defensive normalization & CHECK constraints on products and stock_movements (INV-10)
-- ============================================================================
UPDATE public.products
SET
  stock_quantity = GREATEST(0, COALESCE(stock_quantity, 0)),
  low_stock_threshold = GREATEST(0, COALESCE(low_stock_threshold, 5))
WHERE stock_quantity < 0 OR low_stock_threshold < 0;

UPDATE public.stock_movements
SET
  balance_qty = GREATEST(0, COALESCE(balance_qty, 0)),
  reason = CASE
    WHEN reason IN ('manual_adjustment', 'order_placed', 'order_cancelled', 'restock', 'damaged', 'return')
      THEN reason
    ELSE 'manual_adjustment'
  END,
  note = CASE
    WHEN note IS NOT NULL AND length(note) > 500 THEN left(note, 500)
    ELSE note
  END
WHERE balance_qty < 0
   OR reason NOT IN ('manual_adjustment', 'order_placed', 'order_cancelled', 'restock', 'damaged', 'return')
   OR (note IS NOT NULL AND length(note) > 500);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_stock_quantity_nonnegative'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_stock_quantity_nonnegative
      CHECK (stock_quantity IS NULL OR stock_quantity >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_low_stock_threshold_nonnegative'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_low_stock_threshold_nonnegative
      CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stock_movements_change_qty_nonzero'
      AND conrelid = 'public.stock_movements'::regclass
  ) THEN
    ALTER TABLE public.stock_movements
      ADD CONSTRAINT stock_movements_change_qty_nonzero
      CHECK (change_qty <> 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stock_movements_balance_qty_nonnegative'
      AND conrelid = 'public.stock_movements'::regclass
  ) THEN
    ALTER TABLE public.stock_movements
      ADD CONSTRAINT stock_movements_balance_qty_nonnegative
      CHECK (balance_qty >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stock_movements_reason_valid'
      AND conrelid = 'public.stock_movements'::regclass
  ) THEN
    ALTER TABLE public.stock_movements
      ADD CONSTRAINT stock_movements_reason_valid
      CHECK (reason IN ('manual_adjustment', 'order_placed', 'order_cancelled', 'restock', 'damaged', 'return'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stock_movements_note_length_check'
      AND conrelid = 'public.stock_movements'::regclass
  ) THEN
    ALTER TABLE public.stock_movements
      ADD CONSTRAINT stock_movements_note_length_check
      CHECK (note IS NULL OR length(note) <= 500);
  END IF;
END $$;

-- ============================================================================
-- 4. Harden privileges & RLS on public.stock_movements (Audit Ledger Immutability — INV-01)
-- ============================================================================
REVOKE ALL ON TABLE public.stock_movements FROM PUBLIC;
REVOKE ALL ON TABLE public.stock_movements FROM anon;
REVOKE ALL ON TABLE public.stock_movements FROM authenticated;

GRANT SELECT ON TABLE public.stock_movements TO authenticated;

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin Manage Stock Movements" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff View Stock" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff Create Stock" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff Update Stock" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff Delete Stock" ON public.stock_movements;
DROP POLICY IF EXISTS "Admin select stock_movements" ON public.stock_movements;

CREATE POLICY "Admin select stock_movements"
  ON public.stock_movements
  FOR SELECT
  TO authenticated
  USING ((SELECT private.has_staff_permission('stock'::text, 'view'::text)));

-- ============================================================================
-- 5. Harden privileges & FORCE RLS on public.products (INV-01)
-- ============================================================================
REVOKE ALL ON TABLE public.products FROM PUBLIC;
REVOKE ALL ON TABLE public.products FROM anon;
REVOKE ALL ON TABLE public.products FROM authenticated;

GRANT SELECT ON TABLE public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.products TO authenticated;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;

-- ============================================================================
-- 6. Atomic service_role-only RPC for stock adjustments + ledger write (INV-02, INV-04, INV-05)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.adjust_product_stock_atomic(
  p_product_id TEXT,
  p_delta INTEGER,
  p_variant_id TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT 'manual_adjustment',
  p_note TEXT DEFAULT NULL,
  p_staff_name TEXT DEFAULT 'Admin',
  p_movement_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_prod RECORD;
  v_now TIMESTAMPTZ := NOW();
  v_reason TEXT := COALESCE(NULLIF(BTRIM(p_reason), ''), 'manual_adjustment');
  v_note TEXT := NULLIF(LEFT(BTRIM(COALESCE(p_note, '')), 500), '');
  v_staff TEXT := COALESCE(NULLIF(LEFT(BTRIM(COALESCE(p_staff_name, '')), 120), ''), 'Admin');
  v_mov_id TEXT := COALESCE(NULLIF(BTRIM(p_movement_id), ''), 'sm-' || (EXTRACT(EPOCH FROM v_now) * 1000)::BIGINT::TEXT || '-' || substr(md5(random()::text), 1, 6));
  v_variants JSONB;
  v_has_variant_stock BOOLEAN := FALSE;
  v_variant_found BOOLEAN := FALSE;
  v_variant_title TEXT := NULL;
  v_variant_id_out TEXT := NULL;
  v_new_variants JSONB := '[]'::jsonb;
  v_elem JSONB;
  v_cur_qty INTEGER;
  v_next_qty INTEGER;
  v_actual_delta INTEGER := 0;
  v_new_total INTEGER := 0;
  v_new_variant_stock INTEGER := NULL;
  v_idx INTEGER;
BEGIN
  IF p_delta IS NULL OR p_delta = 0 THEN
    RETURN jsonb_build_object('success', FALSE, 'code', 'INVALID_DELTA', 'error', 'changeQty must be a non-zero integer.');
  END IF;

  IF v_reason NOT IN ('manual_adjustment', 'order_placed', 'order_cancelled', 'restock', 'damaged', 'return') THEN
    RETURN jsonb_build_object('success', FALSE, 'code', 'INVALID_REASON', 'error', 'Invalid stock adjustment reason.');
  END IF;

  -- Lock the product row to prevent concurrent lost updates
  SELECT id, name, stock_quantity, variants, is_deleted
  INTO v_prod
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND OR COALESCE(v_prod.is_deleted, FALSE) THEN
    RETURN jsonb_build_object('success', FALSE, 'code', 'PRODUCT_NOT_FOUND', 'error', 'Product not found or deleted.');
  END IF;

  v_variants := CASE
    WHEN v_prod.variants IS NOT NULL AND jsonb_typeof(v_prod.variants) = 'array' THEN v_prod.variants
    ELSE '[]'::jsonb
  END;

  SELECT COALESCE(bool_or(
    (elem ? 'stockQuantity')
    AND elem->>'stockQuantity' IS NOT NULL
    AND BTRIM(elem->>'stockQuantity') ~ '^-?[0-9]+(\.[0-9]+)?$'
  ), FALSE)
  INTO v_has_variant_stock
  FROM jsonb_array_elements(v_variants) AS elem;

  IF v_has_variant_stock AND (p_variant_id IS NULL OR BTRIM(p_variant_id) = '') THEN
    RETURN jsonb_build_object('success', FALSE, 'code', 'VARIANT_REQUIRED', 'error', 'Please select a specific variant to adjust variant stock accurately.');
  END IF;

  IF NOT v_has_variant_stock AND p_variant_id IS NOT NULL AND BTRIM(p_variant_id) <> '' THEN
    RETURN jsonb_build_object('success', FALSE, 'code', 'VARIANT_STOCK_NOT_TRACKED', 'error', 'This product tracks stock at the base product level, not per variant.');
  END IF;

  IF v_has_variant_stock THEN
    FOR v_idx IN 0 .. jsonb_array_length(v_variants) - 1 LOOP
      v_elem := v_variants -> v_idx;
      IF NOT v_variant_found
         AND LOWER(COALESCE(v_elem->>'id', '')) = LOWER(BTRIM(p_variant_id)) THEN
        v_variant_found := TRUE;
        v_variant_id_out := v_elem->>'id';
        v_variant_title := COALESCE(NULLIF(v_elem->>'name', ''), v_elem->>'title', v_elem->>'id');
        v_cur_qty := CASE
          WHEN (v_elem ? 'stockQuantity') AND BTRIM(COALESCE(v_elem->>'stockQuantity', '')) ~ '^-?[0-9]+(\.[0-9]+)?$'
            THEN GREATEST(0, FLOOR((v_elem->>'stockQuantity')::numeric)::INTEGER)
          ELSE 0
        END;
        v_next_qty := GREATEST(0, v_cur_qty + p_delta);
        v_actual_delta := v_next_qty - v_cur_qty;
        v_new_variant_stock := v_next_qty;
        v_elem := jsonb_set(v_elem, '{stockQuantity}', to_jsonb(v_next_qty), TRUE);
      END IF;

      v_new_variants := v_new_variants || jsonb_build_array(v_elem);
      v_new_total := v_new_total + CASE
        WHEN (v_elem ? 'stockQuantity') AND BTRIM(COALESCE(v_elem->>'stockQuantity', '')) ~ '^-?[0-9]+(\.[0-9]+)?$'
          THEN GREATEST(0, FLOOR((v_elem->>'stockQuantity')::numeric)::INTEGER)
        ELSE 0
      END;
    END LOOP;

    IF NOT v_variant_found THEN
      RETURN jsonb_build_object('success', FALSE, 'code', 'VARIANT_NOT_FOUND', 'error', 'Selected variant not found on this product.');
    END IF;

    IF v_actual_delta = 0 THEN
      RETURN jsonb_build_object('success', FALSE, 'code', 'NO_EFFECTIVE_CHANGE', 'error', 'Stock is already at 0; no effective change was applied.');
    END IF;

    UPDATE public.products
    SET
      stock_quantity = v_new_total,
      variants = v_new_variants,
      variations = v_new_variants,
      updated_at = v_now
    WHERE id = v_prod.id;
  ELSE
    v_cur_qty := GREATEST(0, COALESCE(v_prod.stock_quantity, 0));
    v_next_qty := GREATEST(0, v_cur_qty + p_delta);
    v_actual_delta := v_next_qty - v_cur_qty;
    v_new_total := v_next_qty;
    v_new_variants := v_variants;

    IF v_actual_delta = 0 THEN
      RETURN jsonb_build_object('success', FALSE, 'code', 'NO_EFFECTIVE_CHANGE', 'error', 'Stock is already at 0; no effective change was applied.');
    END IF;

    UPDATE public.products
    SET
      stock_quantity = v_new_total,
      updated_at = v_now
    WHERE id = v_prod.id;
  END IF;

  INSERT INTO public.stock_movements (
    id,
    product_id,
    product_name,
    variant_id,
    variant_title,
    change_qty,
    balance_qty,
    reason,
    note,
    staff_name,
    created_at
  ) VALUES (
    v_mov_id,
    v_prod.id,
    v_prod.name,
    v_variant_id_out,
    v_variant_title,
    v_actual_delta,
    v_new_total,
    v_reason,
    v_note,
    v_staff,
    v_now
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'productId', v_prod.id,
    'actualDelta', v_actual_delta,
    'newTotalStock', v_new_total,
    'newVariantStock', v_new_variant_stock,
    'variantId', v_variant_id_out,
    'variantTitle', v_variant_title,
    'variants', v_new_variants,
    'updatedAt', v_now,
    'movement', jsonb_build_object(
      'id', v_mov_id,
      'productId', v_prod.id,
      'productName', v_prod.name,
      'variantId', v_variant_id_out,
      'variantTitle', v_variant_title,
      'changeQty', v_actual_delta,
      'balanceQty', v_new_total,
      'reason', v_reason,
      'note', v_note,
      'staffName', v_staff,
      'createdAt', v_now
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_product_stock_atomic(TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_product_stock_atomic(TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
