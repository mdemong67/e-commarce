-- Migration 020: Customer Account & Admin Customer Manager Audit Fixes
-- Adds internal_notes and deleted_at columns to customers, replaces rigid UNIQUE(email)
-- with a partial case-insensitive unique index on active non-empty emails, and adds lookup indexes.

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS internal_notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

ALTER TABLE public.customers
  ALTER COLUMN email DROP NOT NULL;

ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_email_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_active_email_unique
  ON public.customers (lower(email))
  WHERE COALESCE(is_deleted, false) = false AND email IS NOT NULL AND btrim(email) <> '';

CREATE INDEX IF NOT EXISTS idx_customers_phone_active
  ON public.customers (phone)
  WHERE COALESCE(is_deleted, false) = false AND phone IS NOT NULL AND btrim(phone) <> '';

CREATE INDEX IF NOT EXISTS idx_orders_customer_id
  ON public.orders (customer_id)
  WHERE COALESCE(is_deleted, false) = false;
