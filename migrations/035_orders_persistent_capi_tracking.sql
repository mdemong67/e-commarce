-- Migration 035: Persistent Meta CAPI Tracking Context & Cross-Instance Deduplication
-- Stores sanitized storefront attribution context (fbp, fbc, eventSourceUrl, clientIp, userAgent)
-- and atomic capi_dispatched_at timestamp on public.orders so CAPI Purchase attribution survives
-- server restarts and deduplicates cleanly across horizontal replicas.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tracking_meta JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS capi_dispatched_at TIMESTAMPTZ DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'orders_tracking_meta_is_object'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_tracking_meta_is_object
      CHECK (tracking_meta IS NULL OR jsonb_typeof(tracking_meta) = 'object');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_capi_pending
  ON public.orders (id)
  WHERE capi_dispatched_at IS NULL AND is_deleted = false;
