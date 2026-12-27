-- Migration 036: Payment Integration Security, RLS, Integrity & Performance Hardening
-- Fixes: PAY-02 (RLS/grants on payment_transactions), PAY-03 (strip leaked clear* flags),
-- PAY-07 (orphan cleanup, FK, CHECK constraints, order status reconciliation),
-- PAY-15 (created_at DESC & gateway_reference indexes, payment_settings JSONB object check)

-- 1. Remove orphaned payment_transactions rows referencing non-existent orders
DELETE FROM public.payment_transactions pt
WHERE NOT EXISTS (
  SELECT 1 FROM public.orders o WHERE o.id = pt.order_id
);

-- 2. Reconcile drifted payment_transactions.status against public.orders.payment_status
UPDATE public.payment_transactions pt
SET
  status = CASE
    WHEN o.payment_status IN ('Pending', 'Paid', 'Failed', 'Refunded') THEN o.payment_status
    ELSE 'Pending'
  END,
  verified_by = CASE
    WHEN o.payment_status = 'Paid' AND (pt.verified_by IS NULL OR pt.verified_by = '') THEN 'System Reconciliation'
    ELSE pt.verified_by
  END,
  verified_at = CASE
    WHEN o.payment_status = 'Paid' AND pt.verified_at IS NULL THEN COALESCE(o.updated_at, now())
    ELSE pt.verified_at
  END
FROM public.orders o
WHERE o.id = pt.order_id
  AND COALESCE(pt.notes, '') <> 'Advance Delivery Fee'
  AND o.payment_status IN ('Pending', 'Paid', 'Failed', 'Refunded')
  AND pt.status IS DISTINCT FROM o.payment_status;

-- 3. Normalize invalid status / amount / refund_amount values before enforcing constraints
UPDATE public.payment_transactions
SET status = 'Pending'
WHERE status IS NULL OR status NOT IN ('Pending', 'Paid', 'Failed', 'Refunded');

UPDATE public.payment_transactions
SET amount = 0
WHERE amount IS NULL OR amount < 0;

UPDATE public.payment_transactions
SET refund_amount = LEAST(amount, GREATEST(0, refund_amount))
WHERE refund_amount IS NOT NULL AND (refund_amount < 0 OR refund_amount > amount);

-- 4. Add FK and CHECK constraints to public.payment_transactions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_transactions_order_id_fkey'
      AND conrelid = 'public.payment_transactions'::regclass
  ) THEN
    ALTER TABLE public.payment_transactions
      ADD CONSTRAINT payment_transactions_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_transactions_status_check'
      AND conrelid = 'public.payment_transactions'::regclass
  ) THEN
    ALTER TABLE public.payment_transactions
      ADD CONSTRAINT payment_transactions_status_check
      CHECK (status IN ('Pending', 'Paid', 'Failed', 'Refunded'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_transactions_amount_nonnegative'
      AND conrelid = 'public.payment_transactions'::regclass
  ) THEN
    ALTER TABLE public.payment_transactions
      ADD CONSTRAINT payment_transactions_amount_nonnegative
      CHECK (amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_transactions_refund_bounds'
      AND conrelid = 'public.payment_transactions'::regclass
  ) THEN
    ALTER TABLE public.payment_transactions
      ADD CONSTRAINT payment_transactions_refund_bounds
      CHECK (refund_amount IS NULL OR (refund_amount >= 0 AND refund_amount <= amount));
  END IF;
END $$;

-- 5. Add missing performance & replay-protection indexes on public.payment_transactions
CREATE INDEX IF NOT EXISTS idx_payment_transactions_created_at_desc
  ON public.payment_transactions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_gateway_reference
  ON public.payment_transactions (gateway_reference)
  WHERE gateway_reference IS NOT NULL AND gateway_reference <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_transactions_paid_gateway_ref_unique
  ON public.payment_transactions (gateway_reference)
  WHERE status = 'Paid' AND gateway_reference IS NOT NULL AND gateway_reference <> '';

-- 6. Revoke direct table privileges from PUBLIC/anon/authenticated and enforce strict per-command RLS
REVOKE ALL ON TABLE public.payment_transactions FROM PUBLIC;
REVOKE ALL ON TABLE public.payment_transactions FROM anon;
REVOKE ALL ON TABLE public.payment_transactions FROM authenticated;

ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Admin Manage Payment Transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff View Payments" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff Create Payments" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff Update Payments" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff Delete Payments" ON public.payment_transactions;

CREATE POLICY "Staff View Payments" ON public.payment_transactions
  FOR SELECT TO authenticated
  USING ((SELECT private.has_staff_permission('payments', 'view')));

CREATE POLICY "Staff Create Payments" ON public.payment_transactions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('payments', 'create')));

CREATE POLICY "Staff Update Payments" ON public.payment_transactions
  FOR UPDATE TO authenticated
  USING ((SELECT private.has_staff_permission('payments', 'edit')))
  WITH CHECK ((SELECT private.has_staff_permission('payments', 'edit')));

CREATE POLICY "Staff Delete Payments" ON public.payment_transactions
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('payments', 'delete')));

-- 7. Harden public.store_settings.payment_settings and strip any leaked clear* flags
UPDATE public.store_settings
SET payment_settings = '{}'::jsonb,
    updated_at = now()
WHERE payment_settings IS NULL
   OR jsonb_typeof(payment_settings) <> 'object';

UPDATE public.store_settings
SET payment_settings = jsonb_set(
      jsonb_set(
        jsonb_set(
          payment_settings,
          '{bkash}',
          COALESCE(payment_settings->'bkash', '{}'::jsonb) - 'clearAppSecret' - 'clearPassword',
          false
        ),
        '{nagad}',
        COALESCE(payment_settings->'nagad', '{}'::jsonb) - 'clearPrivateKey',
        false
      ),
      '{sslcommerz}',
      COALESCE(payment_settings->'sslcommerz', '{}'::jsonb) - 'clearStorePassword',
      false
    ),
    updated_at = now()
WHERE id = 1
  AND jsonb_typeof(payment_settings) = 'object';

ALTER TABLE public.store_settings
  ALTER COLUMN payment_settings SET DEFAULT '{}'::jsonb,
  ALTER COLUMN payment_settings SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_settings_payment_settings_is_object'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_payment_settings_is_object
      CHECK (jsonb_typeof(payment_settings) = 'object');
  END IF;
END $$;
