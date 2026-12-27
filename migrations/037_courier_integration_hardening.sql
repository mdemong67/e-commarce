-- Migration 037: Courier Integration Security, RLS, Integrity & Performance Hardening
-- Fixes: COU-04 (RLS/grants on courier_consignments), COU-10 (drifted status/settlement reconciliation),
-- COU-15 (CHECK constraints, consignment_id & created_at DESC indexes, courier_settings JSONB object check)

-- 1. Remove orphaned courier_consignments rows referencing non-existent orders
DELETE FROM public.courier_consignments c
WHERE NOT EXISTS (
  SELECT 1 FROM public.orders o WHERE o.id = c.order_id
);

-- 2. Reconcile drifted courier_consignments against delivered orders & ensure non-delivered cannot be Settled
UPDATE public.courier_consignments c
SET
  courier_status = 'Delivered',
  updated_at = now()
FROM public.orders o
WHERE o.id = c.order_id
  AND o.order_status = 'Delivered'
  AND c.settlement_status = 'Settled'
  AND c.courier_status <> 'Delivered';

UPDATE public.orders o
SET
  courier = jsonb_build_object(
    'courierName', c.courier_name,
    'consignmentId', COALESCE(c.consignment_id, ''),
    'trackingCode', COALESCE(c.tracking_code, ''),
    'courierStatus', c.courier_status,
    'assignedAt', COALESCE(c.created_at, o.created_at),
    'deliveryFeeCharged', COALESCE(c.delivery_charge, 0),
    'codAmountToCollect', COALESCE(c.cod_amount, 0)
  ),
  updated_at = now()
FROM public.courier_consignments c
WHERE c.order_id = o.id
  AND (o.courier IS NULL OR o.courier = '{}'::jsonb OR COALESCE(o.courier->>'courierName', '') = '');

UPDATE public.courier_consignments
SET
  settlement_status = 'Unsettled',
  settled_at = NULL,
  updated_at = now()
WHERE settlement_status = 'Settled'
  AND courier_status <> 'Delivered';

-- 3. Normalize invalid status / amount values before enforcing CHECK constraints
UPDATE public.courier_consignments
SET courier_status = 'In Transit'
WHERE courier_status IS NULL
   OR courier_status NOT IN ('Created', 'In Transit', 'Delivered', 'Cancelled', 'Returned');

UPDATE public.courier_consignments
SET settlement_status = 'Unsettled', settled_at = NULL
WHERE settlement_status IS NULL
   OR settlement_status NOT IN ('Unsettled', 'Settled');

UPDATE public.courier_consignments
SET cod_amount = 0
WHERE cod_amount IS NULL OR cod_amount < 0;

UPDATE public.courier_consignments
SET delivery_charge = 0
WHERE delivery_charge IS NULL OR delivery_charge < 0;

-- 4. Add CHECK constraints to public.courier_consignments
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'courier_consignments_cod_amount_nonnegative'
      AND conrelid = 'public.courier_consignments'::regclass
  ) THEN
    ALTER TABLE public.courier_consignments
      ADD CONSTRAINT courier_consignments_cod_amount_nonnegative
      CHECK (cod_amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'courier_consignments_delivery_charge_nonnegative'
      AND conrelid = 'public.courier_consignments'::regclass
  ) THEN
    ALTER TABLE public.courier_consignments
      ADD CONSTRAINT courier_consignments_delivery_charge_nonnegative
      CHECK (delivery_charge >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'courier_consignments_status_check'
      AND conrelid = 'public.courier_consignments'::regclass
  ) THEN
    ALTER TABLE public.courier_consignments
      ADD CONSTRAINT courier_consignments_status_check
      CHECK (courier_status IN ('Created', 'In Transit', 'Delivered', 'Cancelled', 'Returned'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'courier_consignments_settlement_status_check'
      AND conrelid = 'public.courier_consignments'::regclass
  ) THEN
    ALTER TABLE public.courier_consignments
      ADD CONSTRAINT courier_consignments_settlement_status_check
      CHECK (settlement_status IN ('Unsettled', 'Settled'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'courier_consignments_settled_requires_delivered'
      AND conrelid = 'public.courier_consignments'::regclass
  ) THEN
    ALTER TABLE public.courier_consignments
      ADD CONSTRAINT courier_consignments_settled_requires_delivered
      CHECK (settlement_status <> 'Settled' OR courier_status = 'Delivered');
  END IF;
END $$;

-- 5. Add missing performance & webhook lookup indexes on public.courier_consignments
CREATE INDEX IF NOT EXISTS idx_courier_consignments_consignment_id
  ON public.courier_consignments (consignment_id)
  WHERE consignment_id IS NOT NULL AND consignment_id <> '';

CREATE INDEX IF NOT EXISTS idx_courier_consignments_created_at_desc
  ON public.courier_consignments (created_at DESC);

-- 6. Revoke direct table privileges from PUBLIC/anon/authenticated and enforce strict per-command RLS
REVOKE ALL ON TABLE public.courier_consignments FROM PUBLIC;
REVOKE ALL ON TABLE public.courier_consignments FROM anon;
REVOKE ALL ON TABLE public.courier_consignments FROM authenticated;

ALTER TABLE public.courier_consignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courier_consignments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to courier_consignments" ON public.courier_consignments;
DROP POLICY IF EXISTS "Admin Manage Courier Consignments" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff View Courier" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff Create Courier" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff Update Courier" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff Delete Courier" ON public.courier_consignments;

CREATE POLICY "Staff View Courier" ON public.courier_consignments
  FOR SELECT TO authenticated
  USING ((SELECT private.has_staff_permission('courier', 'view')));

CREATE POLICY "Staff Create Courier" ON public.courier_consignments
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('courier', 'create')));

CREATE POLICY "Staff Update Courier" ON public.courier_consignments
  FOR UPDATE TO authenticated
  USING ((SELECT private.has_staff_permission('courier', 'edit')))
  WITH CHECK ((SELECT private.has_staff_permission('courier', 'edit')));

CREATE POLICY "Staff Delete Courier" ON public.courier_consignments
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('courier', 'delete')));

-- 7. Harden public.store_settings.courier_settings and strip any leaked clear* flags
UPDATE public.store_settings
SET courier_settings = '{}'::jsonb,
    updated_at = now()
WHERE courier_settings IS NULL
   OR jsonb_typeof(courier_settings) <> 'object';

UPDATE public.store_settings
SET courier_settings = jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set(
            courier_settings - 'clearWebhookSecret',
            '{steadfast}',
            COALESCE(courier_settings->'steadfast', '{}'::jsonb) - 'clearApiKey' - 'clearSecretKey',
            false
          ),
          '{pathao}',
          COALESCE(courier_settings->'pathao', '{}'::jsonb) - 'clearClientId' - 'clearClientSecret' - 'clearPassword',
          false
        ),
        '{carrybee}',
        COALESCE(courier_settings->'carrybee', '{}'::jsonb) - 'clearClientId' - 'clearClientSecret' - 'clearClientContext',
        false
      ),
      '{redx}',
      COALESCE(courier_settings->'redx', '{}'::jsonb) - 'clearApiToken',
      false
    ),
    updated_at = now()
WHERE id = 1
  AND jsonb_typeof(courier_settings) = 'object';

ALTER TABLE public.store_settings
  ALTER COLUMN courier_settings SET DEFAULT '{}'::jsonb,
  ALTER COLUMN courier_settings SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_settings_courier_settings_is_object'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_courier_settings_is_object
      CHECK (jsonb_typeof(courier_settings) = 'object');
  END IF;
END $$;
