-- Migration 053: Orders Security, Schema Integrity, Trigger & Index Hardening (ORD-21)
-- Preserves all existing rows; hardens column nullability, JSONB type CHECKs, updated_at auto-trigger, and indexes.

-- 1. Backfill any defensive NULL defaults before enforcing NOT NULL
UPDATE public.orders
SET
  created_at = COALESCE(created_at, now()),
  updated_at = COALESCE(updated_at, created_at, now()),
  is_deleted = COALESCE(is_deleted, false),
  is_flagged_fraud = COALESCE(is_flagged_fraud, false),
  stock_restored = COALESCE(stock_restored, false),
  order_status = COALESCE(order_status, 'Pending'),
  payment_status = COALESCE(payment_status, 'Pending'),
  items = COALESCE(items, '[]'::jsonb),
  shipping_address = COALESCE(shipping_address, '{}'::jsonb),
  tracking_history = COALESCE(tracking_history, '[]'::jsonb)
WHERE
  created_at IS NULL
  OR updated_at IS NULL
  OR is_deleted IS NULL
  OR is_flagged_fraud IS NULL
  OR stock_restored IS NULL
  OR order_status IS NULL
  OR payment_status IS NULL
  OR items IS NULL
  OR shipping_address IS NULL
  OR tracking_history IS NULL;

-- 2. Enforce defaults and NOT NULL on critical lifecycle columns
ALTER TABLE public.orders
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET NOT NULL,
  ALTER COLUMN is_deleted SET DEFAULT false,
  ALTER COLUMN is_deleted SET NOT NULL,
  ALTER COLUMN is_flagged_fraud SET DEFAULT false,
  ALTER COLUMN is_flagged_fraud SET NOT NULL,
  ALTER COLUMN stock_restored SET DEFAULT false,
  ALTER COLUMN stock_restored SET NOT NULL,
  ALTER COLUMN order_status SET DEFAULT 'Pending',
  ALTER COLUMN order_status SET NOT NULL,
  ALTER COLUMN payment_status SET DEFAULT 'Pending',
  ALTER COLUMN payment_status SET NOT NULL,
  ALTER COLUMN items SET DEFAULT '[]'::jsonb,
  ALTER COLUMN items SET NOT NULL,
  ALTER COLUMN shipping_address SET DEFAULT '{}'::jsonb,
  ALTER COLUMN shipping_address SET NOT NULL,
  ALTER COLUMN tracking_history SET DEFAULT '[]'::jsonb,
  ALTER COLUMN tracking_history SET NOT NULL;

-- 3. Add strict JSONB type CHECK constraints (idempotent)
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_items_is_array;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_items_is_array CHECK (jsonb_typeof(items) = 'array');

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_shipping_address_is_object;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_shipping_address_is_object CHECK (jsonb_typeof(shipping_address) = 'object');

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_tracking_history_is_array;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_tracking_history_is_array CHECK (jsonb_typeof(tracking_history) = 'array');

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_courier_is_object;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_courier_is_object CHECK (courier IS NULL OR jsonb_typeof(courier) = 'object');

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_fraud_risk_is_object;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_fraud_risk_is_object CHECK (fraud_risk IS NULL OR jsonb_typeof(fraud_risk) = 'object');

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_advance_payment_is_object;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_advance_payment_is_object CHECK (advance_payment IS NULL OR jsonb_typeof(advance_payment) = 'object');

-- 4. Automatic updated_at trigger (SECURITY INVOKER, locked search_path)
CREATE OR REPLACE FUNCTION public.set_orders_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_set_updated_at ON public.orders;
CREATE TRIGGER trg_orders_set_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_orders_updated_at();

-- 5. Drop redundant leftmost-prefix index & add partial active orders index
DROP INDEX IF EXISTS public.idx_orders_customer_phone;

CREATE INDEX IF NOT EXISTS idx_orders_active_created_at
  ON public.orders (created_at DESC)
  WHERE (is_deleted IS NOT TRUE);

-- 6. Defensive privilege & RLS verification (ensure zero anon / TRUNCATE grants and FORCE RLS)
REVOKE ALL ON TABLE public.orders FROM anon;
REVOKE TRUNCATE ON TABLE public.orders FROM authenticated;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;
