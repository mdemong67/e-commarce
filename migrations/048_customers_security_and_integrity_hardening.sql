-- Migration 048: Customers & Blocked Customers Security, RLS, Privileges, Token Version & Integrity Hardening
-- Fixes:
--   CUST-01: Revoke excessive table privileges (including TRUNCATE & anon/authenticated access to password_hash /
--            reset_password_token / internal_notes) on public.customers & public.blocked_customers;
--            enable FORCE ROW LEVEL SECURITY on both tables.
--   CUST-02: Drop vulnerable "Customer Self Update" (allowed self-unban & column/ownership tampering),
--            "Customer Self Register", and "Admin full access blocked_customers" (FOR ALL with customers:view USING),
--            replacing them with strict per-command staff RBAC policies.
--   CUST-06: Add token_version column on public.customers so password resets revoke existing customer tokens.
--   CUST-11: Add CHECK integrity constraints, NOT NULL defaults, updated_at trigger, and drop duplicate/unused indexes.

-- ============================================================================
-- 1. Add updated_at and token_version columns on public.customers
-- ============================================================================
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;

-- ============================================================================
-- 2. Normalize existing rows cleanly before applying NOT NULL & CHECK constraints
-- ============================================================================
UPDATE public.customers
SET
  name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(name), ''), 'Customer')), 120),
  email = CASE
    WHEN email IS NULL OR BTRIM(email) = '' THEN NULL
    ELSE LOWER(LEFT(BTRIM(email), 160))
  END,
  phone = CASE
    WHEN phone IS NULL OR BTRIM(phone) = '' THEN NULL
    ELSE LEFT(BTRIM(phone), 24)
  END,
  status = CASE
    WHEN status IN ('Active', 'Suspended', 'Blocked') THEN status
    ELSE 'Active'
  END,
  total_orders = GREATEST(0, COALESCE(total_orders, 0)),
  total_spent = GREATEST(0, COALESCE(total_spent, 0)),
  internal_notes = LEFT(COALESCE(internal_notes, ''), 4000),
  is_deleted = COALESCE(is_deleted, FALSE),
  created_at = COALESCE(created_at, NOW()),
  updated_at = COALESCE(updated_at, created_at, NOW()),
  token_version = GREATEST(1, COALESCE(token_version, 1));

ALTER TABLE public.customers
  ALTER COLUMN status SET DEFAULT 'Active',
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN total_orders SET DEFAULT 0,
  ALTER COLUMN total_orders SET NOT NULL,
  ALTER COLUMN total_spent SET DEFAULT 0,
  ALTER COLUMN total_spent SET NOT NULL,
  ALTER COLUMN is_deleted SET DEFAULT FALSE,
  ALTER COLUMN is_deleted SET NOT NULL,
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET DEFAULT NOW(),
  ALTER COLUMN updated_at SET NOT NULL,
  ALTER COLUMN token_version SET DEFAULT 1,
  ALTER COLUMN token_version SET NOT NULL;

UPDATE public.blocked_customers
SET
  phone = LEFT(BTRIM(phone), 20),
  reason = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(reason), ''), 'Blocked by Admin')), 500),
  blocked_by = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(blocked_by), ''), 'Admin')), 120),
  created_at = COALESCE(created_at, NOW());

ALTER TABLE public.blocked_customers
  ALTER COLUMN blocked_by SET DEFAULT 'Admin',
  ALTER COLUMN blocked_by SET NOT NULL,
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN created_at SET NOT NULL;

-- ============================================================================
-- 3. Add CHECK integrity constraints on public.customers & public.blocked_customers
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_id_valid' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_id_valid CHECK (length(btrim(id)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_name_valid' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_name_valid CHECK (length(btrim(name)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_email_valid' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_email_valid CHECK (
      email IS NULL
      OR btrim(email) = ''
      OR (
        length(btrim(email)) BETWEEN 3 AND 160
        AND email ~* '^[^\s@<>()\[\]\\,;:"?&#/]+@[^\s@<>()\[\]\\,;:"?&#/]+\.[^\s@<>()\[\]\\,;:"?&#/]{2,}$'
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_phone_valid' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_phone_valid CHECK (
      phone IS NULL OR btrim(phone) = '' OR length(btrim(phone)) <= 24
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_status_valid' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_status_valid CHECK (status IN ('Active', 'Suspended', 'Blocked'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_total_orders_non_negative' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_total_orders_non_negative CHECK (total_orders >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_total_spent_non_negative' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_total_spent_non_negative CHECK (total_spent >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_internal_notes_length' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_internal_notes_length CHECK (internal_notes IS NULL OR length(internal_notes) <= 4000);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_token_version_positive' AND conrelid = 'public.customers'::regclass) THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_token_version_positive CHECK (token_version >= 1);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blocked_customers_id_valid' AND conrelid = 'public.blocked_customers'::regclass) THEN
    ALTER TABLE public.blocked_customers ADD CONSTRAINT blocked_customers_id_valid CHECK (length(btrim(id)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blocked_customers_phone_valid' AND conrelid = 'public.blocked_customers'::regclass) THEN
    ALTER TABLE public.blocked_customers ADD CONSTRAINT blocked_customers_phone_valid CHECK (length(btrim(phone)) BETWEEN 10 AND 20);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blocked_customers_reason_valid' AND conrelid = 'public.blocked_customers'::regclass) THEN
    ALTER TABLE public.blocked_customers ADD CONSTRAINT blocked_customers_reason_valid CHECK (length(btrim(reason)) BETWEEN 1 AND 500);
  END IF;
END $$;

-- ============================================================================
-- 4. Optimize indexes (drop duplicate idx_blocked_phone & unused idx_customers_phone_active)
-- ============================================================================
DROP INDEX IF EXISTS public.idx_blocked_phone;
DROP INDEX IF EXISTS public.idx_customers_phone_active;

CREATE INDEX IF NOT EXISTS idx_customers_active_created_at
  ON public.customers (created_at DESC)
  WHERE is_deleted IS NOT TRUE;

-- ============================================================================
-- 5. Auto-update updated_at trigger on public.customers (SECURITY INVOKER, pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_customers_updated_at()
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

DROP TRIGGER IF EXISTS trg_customers_set_updated_at ON public.customers;
CREATE TRIGGER trg_customers_set_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_customers_updated_at();

-- ============================================================================
-- 6. Harden Table Privileges & Strict Per-Command RBAC RLS Policies (CUST-01 & CUST-02)
-- All customer & admin reads/writes run via Express service_role; direct client PostgREST access is revoked.
-- ============================================================================
REVOKE ALL ON TABLE public.customers FROM PUBLIC;
REVOKE ALL ON TABLE public.customers FROM anon;
REVOKE ALL ON TABLE public.customers FROM authenticated;

REVOKE ALL ON TABLE public.blocked_customers FROM PUBLIC;
REVOKE ALL ON TABLE public.blocked_customers FROM anon;
REVOKE ALL ON TABLE public.blocked_customers FROM authenticated;

DROP POLICY IF EXISTS "Customer Self Read" ON public.customers;
DROP POLICY IF EXISTS "Customer Self Register" ON public.customers;
DROP POLICY IF EXISTS "Customer Self Update" ON public.customers;
DROP POLICY IF EXISTS "Admin Delete Customers" ON public.customers;
DROP POLICY IF EXISTS "Staff View Customers" ON public.customers;
DROP POLICY IF EXISTS "Staff Create Customers" ON public.customers;
DROP POLICY IF EXISTS "Staff Update Customers" ON public.customers;
DROP POLICY IF EXISTS "Staff Delete Customers" ON public.customers;

CREATE POLICY "Staff View Customers"
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'view'::text))
  );

CREATE POLICY "Staff Create Customers"
  ON public.customers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_staff_permission('customers'::text, 'create'::text))
  );

CREATE POLICY "Staff Update Customers"
  ON public.customers
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  );

CREATE POLICY "Staff Delete Customers"
  ON public.customers
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'delete'::text))
  );

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin full access blocked_customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Staff View Blocked Customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Staff Create Blocked Customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Staff Update Blocked Customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Staff Delete Blocked Customers" ON public.blocked_customers;

CREATE POLICY "Staff View Blocked Customers"
  ON public.blocked_customers
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'view'::text))
  );

CREATE POLICY "Staff Create Blocked Customers"
  ON public.blocked_customers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('customers'::text, 'create'::text))
  );

CREATE POLICY "Staff Update Blocked Customers"
  ON public.blocked_customers
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  );

CREATE POLICY "Staff Delete Blocked Customers"
  ON public.blocked_customers
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
    OR (SELECT private.has_staff_permission('customers'::text, 'delete'::text))
  );

ALTER TABLE public.blocked_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_customers FORCE ROW LEVEL SECURITY;
