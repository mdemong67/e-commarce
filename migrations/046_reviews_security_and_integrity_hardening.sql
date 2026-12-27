-- Migration 046: Reviews & Customer Reviews Security, RLS, Privileges & Integrity Hardening
-- Fixes:
--   REV-01:
--     - Revoke excessive grants (including TRUNCATE and anon writes) on public.reviews and public.customer_reviews.
--     - Revoke anon SELECT on PII columns (user_phone, user_email) of public.reviews via column-level GRANT SELECT.
--     - Drop vulnerable "Allow all on customer_reviews" (allowed any authenticated user to DELETE rows) and
--       "Public Submit Review" (allowed anon direct INSERT with status='Approved', verified_purchase=true, fake shop_reply).
--     - Replace with strict per-command RBAC RLS policies and enable FORCE ROW LEVEL SECURITY on both tables.
--     - Add CHECK integrity constraints, composite partial indexes, and updated_at triggers.

-- ============================================================================
-- 1. Ensure updated_at column exists on public.reviews
-- ============================================================================
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT now();

-- ============================================================================
-- 2. Normalize existing rows cleanly before adding CHECK constraints
-- ============================================================================
UPDATE public.reviews
SET
  product_id = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(product_id), ''), 'unknown')), 120),
  user_name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(user_name), ''), 'Customer')), 100),
  rating = LEAST(5, GREATEST(1, COALESCE(rating, 5))),
  comment = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(comment), ''), 'Review')), 2000),
  status = CASE
    WHEN status IN ('Approved', 'Pending', 'Rejected') THEN status
    ELSE 'Pending'
  END,
  shop_reply = CASE
    WHEN shop_reply IS NULL OR BTRIM(shop_reply) = '' THEN NULL
    ELSE LEFT(BTRIM(shop_reply), 2000)
  END,
  is_deleted = COALESCE(is_deleted, FALSE),
  updated_at = COALESCE(updated_at, created_at, NOW());

UPDATE public.customer_reviews
SET
  image = LEFT(BTRIM(image), 2048),
  title = LEFT(BTRIM(COALESCE(title, '')), 160),
  display_order = LEAST(10000, GREATEST(0, COALESCE(display_order, 1))),
  is_active = COALESCE(is_active, TRUE),
  is_deleted = COALESCE(is_deleted, FALSE),
  updated_at = COALESCE(updated_at, created_at, NOW());

-- ============================================================================
-- 3. Add CHECK integrity constraints on public.reviews & public.customer_reviews
-- ============================================================================
DO $$
BEGIN
  -- public.reviews
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_product_id_valid' AND conrelid = 'public.reviews'::regclass) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_product_id_valid CHECK (length(btrim(product_id)) BETWEEN 1 AND 120);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_user_name_valid' AND conrelid = 'public.reviews'::regclass) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_user_name_valid CHECK (length(btrim(user_name)) BETWEEN 1 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_rating_range' AND conrelid = 'public.reviews'::regclass) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_rating_range CHECK (rating >= 1 AND rating <= 5);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_comment_valid' AND conrelid = 'public.reviews'::regclass) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_comment_valid CHECK (length(btrim(comment)) BETWEEN 1 AND 2000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_status_valid' AND conrelid = 'public.reviews'::regclass) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_status_valid CHECK (status IN ('Approved', 'Pending', 'Rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_shop_reply_length' AND conrelid = 'public.reviews'::regclass) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_shop_reply_length CHECK (shop_reply IS NULL OR length(shop_reply) <= 2000);
  END IF;

  -- public.customer_reviews
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_reviews_image_url_safe' AND conrelid = 'public.customer_reviews'::regclass) THEN
    ALTER TABLE public.customer_reviews ADD CONSTRAINT customer_reviews_image_url_safe CHECK (
      length(btrim(image)) BETWEEN 1 AND 2048
      AND image !~* '^(data:|javascript:|vbscript:|file:|blob:)'
      AND (image ~* '^https?://' OR (image LIKE '/%' AND image NOT LIKE '//%'))
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_reviews_title_length' AND conrelid = 'public.customer_reviews'::regclass) THEN
    ALTER TABLE public.customer_reviews ADD CONSTRAINT customer_reviews_title_length CHECK (title IS NULL OR length(title) <= 160);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_reviews_display_order_valid' AND conrelid = 'public.customer_reviews'::regclass) THEN
    ALTER TABLE public.customer_reviews ADD CONSTRAINT customer_reviews_display_order_valid CHECK (display_order IS NULL OR (display_order >= 0 AND display_order <= 10000));
  END IF;
END $$;

-- ============================================================================
-- 4. Add composite partial indexes for fast storefront & admin queries
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_reviews_product_approved
  ON public.reviews (product_id, created_at DESC)
  WHERE is_deleted IS NOT TRUE AND status = 'Approved';

CREATE INDEX IF NOT EXISTS idx_reviews_status_created
  ON public.reviews (status, created_at DESC)
  WHERE is_deleted IS NOT TRUE;

CREATE INDEX IF NOT EXISTS idx_customer_reviews_active_order
  ON public.customer_reviews (display_order ASC, created_at ASC)
  WHERE is_deleted IS NOT TRUE AND is_active IS NOT FALSE;

-- ============================================================================
-- 5. Auto-update updated_at triggers (SECURITY INVOKER, pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_reviews_updated_at()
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

DROP TRIGGER IF EXISTS trg_reviews_set_updated_at ON public.reviews;
CREATE TRIGGER trg_reviews_set_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.set_reviews_updated_at();

DROP TRIGGER IF EXISTS trg_customer_reviews_set_updated_at ON public.customer_reviews;
CREATE TRIGGER trg_customer_reviews_set_updated_at
  BEFORE UPDATE ON public.customer_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.set_reviews_updated_at();

-- ============================================================================
-- 6. Harden Privileges & RLS Policies (REV-01)
-- ============================================================================

-- 6a. public.reviews: revoke TRUNCATE & anon writes; restrict anon SELECT to non-PII columns
REVOKE ALL ON TABLE public.reviews FROM PUBLIC;
REVOKE ALL ON TABLE public.reviews FROM anon;
REVOKE ALL ON TABLE public.reviews FROM authenticated;

GRANT SELECT (
  id, product_id, user_name, rating, comment, date, verified_purchase,
  user_image, status, created_at, updated_at, is_deleted, photos, shop_reply, replied_at
) ON TABLE public.reviews TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reviews TO authenticated;

DROP POLICY IF EXISTS "Public Read Approved Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Public Submit Review" ON public.reviews;
DROP POLICY IF EXISTS "Admin Create Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Admin Moderate Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Admin Delete Reviews" ON public.reviews;

CREATE POLICY "Public Read Approved Reviews"
  ON public.reviews
  FOR SELECT
  TO anon, authenticated
  USING (
    (status = 'Approved'::text AND is_deleted IS NOT TRUE)
    OR (SELECT private.has_staff_permission('reviews'::text, 'view'::text))
  );

CREATE POLICY "Admin Create Reviews"
  ON public.reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_staff_permission('reviews'::text, 'create'::text))
  );

CREATE POLICY "Admin Moderate Reviews"
  ON public.reviews
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('reviews'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('reviews'::text, 'edit'::text))
  );

CREATE POLICY "Admin Delete Reviews"
  ON public.reviews
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('reviews'::text, 'delete'::text))
  );

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews FORCE ROW LEVEL SECURITY;

-- 6b. public.customer_reviews: revoke TRUNCATE & anon writes; replace broken FOR ALL policy with per-command RBAC
REVOKE ALL ON TABLE public.customer_reviews FROM PUBLIC;
REVOKE ALL ON TABLE public.customer_reviews FROM anon;
REVOKE ALL ON TABLE public.customer_reviews FROM authenticated;

GRANT SELECT ON TABLE public.customer_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.customer_reviews TO authenticated;

DROP POLICY IF EXISTS "Allow all on customer_reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Allow public select on customer_reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Public Read Active Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Insert Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Update Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Delete Customer Reviews" ON public.customer_reviews;

CREATE POLICY "Public Read Active Customer Reviews"
  ON public.customer_reviews
  FOR SELECT
  TO anon, authenticated
  USING (
    (is_deleted IS NOT TRUE AND is_active IS NOT FALSE)
    OR (SELECT private.has_staff_permission('reviews'::text, 'view'::text))
  );

CREATE POLICY "Admin Insert Customer Reviews"
  ON public.customer_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_staff_permission('reviews'::text, 'create'::text))
  );

CREATE POLICY "Admin Update Customer Reviews"
  ON public.customer_reviews
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('reviews'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('reviews'::text, 'edit'::text))
  );

CREATE POLICY "Admin Delete Customer Reviews"
  ON public.customer_reviews
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('reviews'::text, 'delete'::text))
  );

ALTER TABLE public.customer_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_reviews FORCE ROW LEVEL SECURITY;
