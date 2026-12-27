-- Migration 030: Advance Delivery Fee Hardening (ADV-03, ADV-05, ADV-14)
-- 1. Reconcile drifted store_settings.advance_delivery_amount with payment_settings.cod.advanceFeeAmount
-- 2. Add range CHECK constraint on store_settings.advance_delivery_amount (0..50000)
-- 3. Add dedicated advance_payment JSONB column on public.orders + backfill from shipping_address
-- 4. Add partial expression index on active orders advance TrxID for fast duplicate checks

-- 1. Reconcile drifted advance_delivery_amount when it is 0/NULL while cod.advanceFeeAmount > 0
UPDATE public.store_settings
SET advance_delivery_amount = LEAST(
      50000,
      GREATEST(0, COALESCE(NULLIF(payment_settings->'cod'->>'advanceFeeAmount', '')::numeric, 120))
    ),
    updated_at = now()
WHERE id = 1
  AND (advance_delivery_amount IS NULL OR advance_delivery_amount <= 0)
  AND COALESCE(NULLIF(payment_settings->'cod'->>'advanceFeeAmount', '')::numeric, 0) > 0;

-- 2. Enforce safe numeric bounds on advance_delivery_amount
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'store_settings_advance_delivery_amount_range'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_advance_delivery_amount_range
      CHECK (
        advance_delivery_amount IS NULL
        OR (advance_delivery_amount >= 0 AND advance_delivery_amount <= 50000)
      );
  END IF;
END $$;

-- 3. Add dedicated advance_payment JSONB column to public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS advance_payment jsonb DEFAULT NULL;

-- Backfill existing orders that stored advancePayment inside shipping_address JSONB
UPDATE public.orders
SET advance_payment = shipping_address->'advancePayment'
WHERE advance_payment IS NULL
  AND shipping_address IS NOT NULL
  AND shipping_address ? 'advancePayment'
  AND jsonb_typeof(shipping_address->'advancePayment') = 'object';

-- 4. Partial expression index for fast duplicate TrxID detection on active orders
CREATE INDEX IF NOT EXISTS idx_orders_advance_payment_trxid
  ON public.orders ((upper(advance_payment->>'trxId')))
  WHERE advance_payment IS NOT NULL
    AND (advance_payment->>'trxId') IS NOT NULL
    AND (advance_payment->>'trxId') <> ''
    AND COALESCE(is_deleted, false) = false;
