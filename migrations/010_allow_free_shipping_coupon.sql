-- ==========================================================
-- Migration 010: Update coupons table to allow 'free_shipping' discount_type
-- ==========================================================

-- 1. Drop the old check constraint that only allowed ('percentage', 'fixed')
ALTER TABLE public.coupons DROP CONSTRAINT IF EXISTS coupons_discount_type_check;

-- 2. Add the updated check constraint including 'free_shipping'
ALTER TABLE public.coupons ADD CONSTRAINT coupons_discount_type_check
  CHECK (discount_type IN ('percentage', 'fixed', 'free_shipping'));

-- 3. Update any existing coupons that were saved as 'fixed' for free shipping
UPDATE public.coupons
SET discount_type = 'free_shipping'
WHERE applicable_category_ids @> ARRAY['__free_shipping__']::text[]
   OR (discount_type = 'fixed' AND discount_value = 0 AND code = 'FREE10');
