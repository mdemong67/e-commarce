-- Migration 052: Abandoned Checkouts Security, Least-Privilege Grants, Strict RLS, Integrity & Trigger Hardening
-- Fixes:
--   ABN-02: Revoke dangerous TRUNCATE/anon/PUBLIC grants on public.abandoned_checkouts,
--           enable FORCE ROW LEVEL SECURITY, drop direct anon INSERT bypass ("Public insert abandoned_checkouts"),
--           replace overly broad FOR ALL policy (which allowed read-only orders:view staff to DELETE) with strict
--           per-command staff RBAC policies (orders:view/create/edit/delete), add NOT NULL & CHECK integrity constraints,
--           and add SECURITY INVOKER updated_at trigger.

-- ============================================================================
-- 1. Normalize existing rows cleanly before applying NOT NULL & CHECK constraints
-- ============================================================================
UPDATE public.abandoned_checkouts
SET
  customer_name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(customer_name), ''), 'Guest Shopper')), 120),
  customer_phone = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(customer_phone), ''), '01000000000')), 30),
  customer_email = CASE
    WHEN customer_email IS NULL OR BTRIM(customer_email) = '' THEN NULL
    ELSE LEFT(LOWER(BTRIM(customer_email)), 200)
  END,
  shipping_address = CASE
    WHEN shipping_address IS NULL OR jsonb_typeof(shipping_address) <> 'object' THEN '{}'::jsonb
    ELSE shipping_address
  END,
  items = CASE
    WHEN items IS NULL OR jsonb_typeof(items) <> 'array' THEN '[]'::jsonb
    ELSE items
  END,
  subtotal = LEAST(9999999999.99, GREATEST(0, COALESCE(subtotal, 0))),
  discount_amount = LEAST(9999999999.99, GREATEST(0, COALESCE(discount_amount, 0))),
  total_amount = LEAST(9999999999.99, GREATEST(0, COALESCE(total_amount, 0))),
  delivery_location = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(delivery_location), ''), 'Inside Dhaka')), 80),
  status = CASE
    WHEN status IN ('Abandoned', 'Contacted', 'Converted', 'Dismissed') THEN status
    ELSE 'Abandoned'
  END,
  notes = CASE
    WHEN notes IS NULL OR BTRIM(notes) = '' THEN NULL
    ELSE LEFT(BTRIM(notes), 1000)
  END,
  created_at = COALESCE(created_at, NOW()),
  updated_at = COALESCE(updated_at, created_at, NOW());

ALTER TABLE public.abandoned_checkouts
  ALTER COLUMN customer_name SET DEFAULT 'Guest Shopper',
  ALTER COLUMN customer_name SET NOT NULL,
  ALTER COLUMN shipping_address SET DEFAULT '{}'::jsonb,
  ALTER COLUMN shipping_address SET NOT NULL,
  ALTER COLUMN items SET DEFAULT '[]'::jsonb,
  ALTER COLUMN items SET NOT NULL,
  ALTER COLUMN subtotal SET DEFAULT 0,
  ALTER COLUMN subtotal SET NOT NULL,
  ALTER COLUMN discount_amount SET DEFAULT 0,
  ALTER COLUMN discount_amount SET NOT NULL,
  ALTER COLUMN total_amount SET DEFAULT 0,
  ALTER COLUMN total_amount SET NOT NULL,
  ALTER COLUMN delivery_location SET DEFAULT 'Inside Dhaka',
  ALTER COLUMN delivery_location SET NOT NULL,
  ALTER COLUMN status SET DEFAULT 'Abandoned',
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET DEFAULT NOW(),
  ALTER COLUMN updated_at SET NOT NULL;

-- ============================================================================
-- 2. Add CHECK integrity constraints on public.abandoned_checkouts
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'abandoned_status_valid' AND conrelid = 'public.abandoned_checkouts'::regclass) THEN
    ALTER TABLE public.abandoned_checkouts ADD CONSTRAINT abandoned_status_valid CHECK (
      status IN ('Abandoned', 'Contacted', 'Converted', 'Dismissed')
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'abandoned_phone_valid' AND conrelid = 'public.abandoned_checkouts'::regclass) THEN
    ALTER TABLE public.abandoned_checkouts ADD CONSTRAINT abandoned_phone_valid CHECK (
      length(btrim(customer_phone)) BETWEEN 10 AND 30
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'abandoned_amounts_non_negative' AND conrelid = 'public.abandoned_checkouts'::regclass) THEN
    ALTER TABLE public.abandoned_checkouts ADD CONSTRAINT abandoned_amounts_non_negative CHECK (
      subtotal >= 0 AND discount_amount >= 0 AND total_amount >= 0
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'abandoned_jsonb_types_valid' AND conrelid = 'public.abandoned_checkouts'::regclass) THEN
    ALTER TABLE public.abandoned_checkouts ADD CONSTRAINT abandoned_jsonb_types_valid CHECK (
      jsonb_typeof(shipping_address) = 'object' AND jsonb_typeof(items) = 'array'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'abandoned_notes_length_valid' AND conrelid = 'public.abandoned_checkouts'::regclass) THEN
    ALTER TABLE public.abandoned_checkouts ADD CONSTRAINT abandoned_notes_length_valid CHECK (
      notes IS NULL OR length(notes) <= 1000
    );
  END IF;
END $$;

-- ============================================================================
-- 3. Auto-update updated_at trigger (SECURITY INVOKER, pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_abandoned_checkouts_updated_at()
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

DROP TRIGGER IF EXISTS trg_abandoned_checkouts_set_updated_at ON public.abandoned_checkouts;
CREATE TRIGGER trg_abandoned_checkouts_set_updated_at
  BEFORE UPDATE ON public.abandoned_checkouts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_abandoned_checkouts_updated_at();

-- ============================================================================
-- 4. Least-Privilege Table Grants & Strict Per-Command RLS (ABN-02)
-- ============================================================================
REVOKE ALL ON TABLE public.abandoned_checkouts FROM PUBLIC;
REVOKE ALL ON TABLE public.abandoned_checkouts FROM anon;
REVOKE ALL ON TABLE public.abandoned_checkouts FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.abandoned_checkouts TO authenticated;

ALTER TABLE public.abandoned_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.abandoned_checkouts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public insert abandoned_checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Admin full access abandoned_checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Admin Manage Abandoned Checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Staff View Abandoned Checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Staff Create Abandoned Checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Staff Update Abandoned Checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Staff Delete Abandoned Checkouts" ON public.abandoned_checkouts;

CREATE POLICY "Staff View Abandoned Checkouts"
  ON public.abandoned_checkouts
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'view'::text))
  );

CREATE POLICY "Staff Create Abandoned Checkouts"
  ON public.abandoned_checkouts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_staff_permission('orders'::text, 'create'::text))
  );

CREATE POLICY "Staff Update Abandoned Checkouts"
  ON public.abandoned_checkouts
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('orders'::text, 'edit'::text))
  );

CREATE POLICY "Staff Delete Abandoned Checkouts"
  ON public.abandoned_checkouts
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('orders'::text, 'delete'::text))
  );
