-- Migration 050: Dashboard Orders & Expenses Security, RLS, Privileges & Integrity Hardening
-- Fixes:
--   DASH-01: Remove unauthenticated anon/public direct INSERT on public.orders ("Public Create Orders")
--            and revoke all anon privileges on public.orders & public.expenses; enable FORCE ROW LEVEL SECURITY.
--            All storefront checkout orders are created server-side via Express (/api/orders -> service_role).
--   DASH-03: Replace overly broad "Admin Manage Expenses" (FOR ALL with orders:view USING that allowed
--            read-only staff to DELETE expenses) with strict per-command staff RBAC policies.
--   DASH-11: Add CHECK integrity constraints on public.orders & public.expenses.

-- ============================================================================
-- 1. Normalize existing rows cleanly before adding CHECK constraints
-- ============================================================================
UPDATE public.orders
SET
  subtotal = GREATEST(0, COALESCE(subtotal, 0)),
  delivery_fee = GREATEST(0, COALESCE(delivery_fee, 0)),
  discount_amount = GREATEST(0, COALESCE(discount_amount, 0)),
  total_amount = GREATEST(0, COALESCE(total_amount, 0)),
  order_status = CASE
    WHEN order_status IN (
      'Needs Review', 'Pending', 'Confirmed', 'Processing',
      'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned'
    ) THEN order_status
    ELSE 'Pending'
  END,
  payment_status = CASE
    WHEN payment_status IN ('Pending', 'Paid', 'Failed', 'Refunded', 'Partially Paid') THEN payment_status
    ELSE 'Pending'
  END,
  is_deleted = COALESCE(is_deleted, FALSE),
  created_at = COALESCE(created_at, NOW()),
  updated_at = COALESCE(updated_at, created_at, NOW());

UPDATE public.expenses
SET
  category = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(category), ''), 'General')), 120),
  amount = GREATEST(0.01, COALESCE(amount, 0.01)),
  is_deleted = COALESCE(is_deleted, FALSE),
  created_at = COALESCE(created_at, NOW()),
  updated_at = COALESCE(updated_at, created_at, NOW());

-- ============================================================================
-- 2. Add CHECK integrity constraints on public.orders & public.expenses
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_subtotal_non_negative' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_subtotal_non_negative CHECK (subtotal >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_delivery_fee_non_negative' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_delivery_fee_non_negative CHECK (delivery_fee >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_discount_amount_non_negative' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_discount_amount_non_negative CHECK (discount_amount IS NULL OR discount_amount >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_total_amount_non_negative' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_total_amount_non_negative CHECK (total_amount >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_status_valid' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_status_valid CHECK (
      order_status IS NULL
      OR order_status IN (
        'Needs Review', 'Pending', 'Confirmed', 'Processing',
        'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned'
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_status_valid' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_payment_status_valid CHECK (
      payment_status IS NULL
      OR payment_status IN ('Pending', 'Paid', 'Failed', 'Refunded', 'Partially Paid')
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenses_amount_positive' AND conrelid = 'public.expenses'::regclass) THEN
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_amount_positive CHECK (amount > 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenses_category_valid' AND conrelid = 'public.expenses'::regclass) THEN
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_category_valid CHECK (length(btrim(category)) BETWEEN 1 AND 120);
  END IF;
END $$;

-- ============================================================================
-- 3. Harden Table Privileges & Strict Per-Command RLS on public.orders (DASH-01)
-- ============================================================================
REVOKE ALL ON TABLE public.orders FROM PUBLIC;
REVOKE ALL ON TABLE public.orders FROM anon;
REVOKE ALL ON TABLE public.orders FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.orders TO authenticated;

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Create Orders" ON public.orders;
DROP POLICY IF EXISTS "Admin Create Orders" ON public.orders;
CREATE POLICY "Admin Create Orders"
  ON public.orders
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_staff_permission('orders'::text, 'create'::text))
  );

DROP POLICY IF EXISTS "Customer Read Own Orders" ON public.orders;
CREATE POLICY "Customer Read Own Orders"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    (
      ((SELECT auth.jwt()) ->> 'email') IS NOT NULL
      AND LOWER(customer_email) = LOWER((SELECT auth.jwt()) ->> 'email')
      AND is_deleted IS NOT TRUE
    )
    OR (SELECT private.has_staff_permission('orders'::text, 'view'::text))
  );

DROP POLICY IF EXISTS "Admin Update Orders" ON public.orders;
CREATE POLICY "Admin Update Orders"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  );

DROP POLICY IF EXISTS "Admin Delete Orders" ON public.orders;
CREATE POLICY "Admin Delete Orders"
  ON public.orders
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'delete'::text))
  );

-- ============================================================================
-- 4. Harden Table Privileges & Strict Per-Command RLS on public.expenses (DASH-03)
-- ============================================================================
REVOKE ALL ON TABLE public.expenses FROM PUBLIC;
REVOKE ALL ON TABLE public.expenses FROM anon;
REVOKE ALL ON TABLE public.expenses FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.expenses TO authenticated;

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin Manage Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff View Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff Create Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff Update Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff Delete Expenses" ON public.expenses;

CREATE POLICY "Staff View Expenses"
  ON public.expenses
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'view'::text))
  );

CREATE POLICY "Staff Create Expenses"
  ON public.expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_staff_permission('orders'::text, 'create'::text))
  );

CREATE POLICY "Staff Update Expenses"
  ON public.expenses
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  );

CREATE POLICY "Staff Delete Expenses"
  ON public.expenses
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'delete'::text))
  );
