-- Migration 039: Legal Policies Schema Hardening & About Page Deduplication
-- 1. Enforces NOT NULL + JSONB object CHECK constraint on public.store_settings.legal_policies
-- 2. Cleans orphaned legacy keys (aboutUs, faqs, returnRefundPolicy, aboutPage) from legal_policies
-- 3. Removes redundant aboutPage mirror from appearance_settings (about_page column is canonical since 038)

-- Normalize NULL or non-object values before adding NOT NULL & CHECK constraint
UPDATE public.store_settings
SET legal_policies = '{}'::jsonb,
    updated_at = now()
WHERE legal_policies IS NULL
   OR jsonb_typeof(legal_policies) <> 'object';

-- Clean singleton row (id = 1): keep strictly the 5 canonical legal policy keys
-- and strip duplicate aboutPage mirror from appearance_settings
UPDATE public.store_settings
SET
  legal_policies = jsonb_strip_nulls(
    jsonb_build_object(
      'replacementPolicy', COALESCE(
        NULLIF(btrim(legal_policies->>'replacementPolicy'), ''),
        NULLIF(btrim(legal_policies->>'returnRefundPolicy'), '')
      ),
      'shippingPolicy', NULLIF(btrim(legal_policies->>'shippingPolicy'), ''),
      'privacyPolicy', NULLIF(btrim(legal_policies->>'privacyPolicy'), ''),
      'termsAndConditions', NULLIF(btrim(legal_policies->>'termsAndConditions'), ''),
      'refundPolicy', NULLIF(btrim(legal_policies->>'refundPolicy'), '')
    )
  ),
  appearance_settings = CASE
    WHEN jsonb_typeof(appearance_settings) = 'object' THEN appearance_settings - 'aboutPage'
    ELSE COALESCE(appearance_settings, '{}'::jsonb)
  END,
  updated_at = now()
WHERE id = 1;

-- Enforce NOT NULL + JSONB object CHECK constraint (matches about_page / payment_settings / courier_settings)
ALTER TABLE public.store_settings
  ALTER COLUMN legal_policies SET DEFAULT '{}'::jsonb,
  ALTER COLUMN legal_policies SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_settings_legal_policies_is_object'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_legal_policies_is_object
      CHECK (jsonb_typeof(legal_policies) = 'object');
  END IF;
END $$;
