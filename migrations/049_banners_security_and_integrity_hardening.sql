-- Migration 049: Banners Security, RLS, Privileges, Constraints & Index Hardening
-- Fixes:
--   BAN-03: Revoke excessive table privileges (including TRUNCATE, TRIGGER, REFERENCES and anon writes)
--           on public.banners; enable FORCE ROW LEVEL SECURITY; add NOT NULL & CHECK integrity constraints.
--   BAN-17: Add updated_at column + trigger and partial composite index for active banner ordering.

-- ============================================================================
-- 1. Add updated_at column on public.banners
-- ============================================================================
ALTER TABLE public.banners
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ============================================================================
-- 2. Normalize existing rows before applying NOT NULL & CHECK constraints
-- ============================================================================
UPDATE public.banners
SET
  title = LEFT(BTRIM(COALESCE(title, '')), 160),
  subtitle = LEFT(BTRIM(COALESCE(subtitle, '')), 200),
  description = LEFT(BTRIM(COALESCE(description, '')), 500),
  badge = CASE
    WHEN badge IS NULL OR BTRIM(badge) = '' THEN NULL
    ELSE LEFT(BTRIM(badge), 60)
  END,
  button_text = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(button_text), ''), 'Shop Now')), 60),
  image_url = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(image_url), ''), NULLIF(BTRIM(image), ''), '')), 2048),
  image = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(image), ''), NULLIF(BTRIM(image_url), ''), '')), 2048),
  mobile_image_url = CASE
    WHEN mobile_image_url IS NULL OR BTRIM(mobile_image_url) = '' THEN NULL
    WHEN mobile_image_url ~* '^\s*(data|javascript|vbscript|file):' OR BTRIM(mobile_image_url) LIKE '//%' THEN NULL
    ELSE LEFT(BTRIM(mobile_image_url), 2048)
  END,
  link_url = CASE
    WHEN link_url IS NULL OR BTRIM(link_url) = '' THEN 'none'
    WHEN link_url ~* '^\s*(javascript|data|vbscript|file):' OR BTRIM(link_url) LIKE '//%' THEN 'none'
    ELSE LEFT(BTRIM(link_url), 1024)
  END,
  position = CASE
    WHEN position IS NULL OR BTRIM(position) = '' OR BTRIM(position) = 'home_hero' THEN 'center 50%'
    WHEN BTRIM(position) ~* '^(left|center|right|[0-9]{1,3}%)\s+(top|center|bottom|[0-9]{1,3}%)$' THEN LEFT(BTRIM(position), 64)
    ELSE 'center 50%'
  END,
  is_active = COALESCE(is_active, TRUE),
  is_deleted = COALESCE(is_deleted, FALSE),
  display_order = GREATEST(0, COALESCE(display_order, 0)),
  created_at = COALESCE(created_at, NOW()),
  updated_at = COALESCE(updated_at, created_at, NOW());

ALTER TABLE public.banners
  ALTER COLUMN title SET DEFAULT '',
  ALTER COLUMN title SET NOT NULL,
  ALTER COLUMN position SET DEFAULT 'center 50%',
  ALTER COLUMN position SET NOT NULL,
  ALTER COLUMN is_active SET DEFAULT TRUE,
  ALTER COLUMN is_active SET NOT NULL,
  ALTER COLUMN is_deleted SET DEFAULT FALSE,
  ALTER COLUMN is_deleted SET NOT NULL,
  ALTER COLUMN display_order SET DEFAULT 0,
  ALTER COLUMN display_order SET NOT NULL,
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET DEFAULT NOW(),
  ALTER COLUMN updated_at SET NOT NULL;

-- ============================================================================
-- 3. Add CHECK integrity constraints on public.banners
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_id_valid' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_id_valid CHECK (length(btrim(id)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_title_length' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_title_length CHECK (length(title) <= 160);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_badge_length' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_badge_length CHECK (badge IS NULL OR length(badge) <= 60);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_image_url_safe' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_image_url_safe CHECK (
      length(btrim(image_url)) BETWEEN 1 AND 2048
      AND image_url !~* '^\s*(data|javascript|vbscript|file):'
      AND image_url !~* '^\s*//'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_mobile_image_url_safe' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_mobile_image_url_safe CHECK (
      mobile_image_url IS NULL
      OR (
        length(btrim(mobile_image_url)) BETWEEN 1 AND 2048
        AND mobile_image_url !~* '^\s*(data|javascript|vbscript|file):'
        AND mobile_image_url !~* '^\s*//'
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_link_url_safe' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_link_url_safe CHECK (
      link_url IS NULL
      OR (
        length(btrim(link_url)) <= 1024
        AND link_url !~* '^\s*(javascript|data|vbscript|file):'
        AND link_url !~* '^\s*//'
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_position_valid' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_position_valid CHECK (
      position ~* '^((left|center|right|[0-9]{1,3}%)\s+(top|center|bottom|[0-9]{1,3}%)|home_hero)$'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_display_order_non_negative' AND conrelid = 'public.banners'::regclass) THEN
    ALTER TABLE public.banners ADD CONSTRAINT banners_display_order_non_negative CHECK (display_order >= 0);
  END IF;
END $$;

-- ============================================================================
-- 4. Add updated_at trigger on public.banners
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_banners_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_banners_updated_at ON public.banners;
CREATE TRIGGER trg_banners_updated_at
  BEFORE UPDATE ON public.banners
  FOR EACH ROW
  EXECUTE FUNCTION public.set_banners_updated_at();

-- ============================================================================
-- 5. Least-Privilege Grants & FORCE ROW LEVEL SECURITY on public.banners
-- ============================================================================
REVOKE ALL ON TABLE public.banners FROM PUBLIC;
REVOKE ALL ON TABLE public.banners FROM anon;
REVOKE ALL ON TABLE public.banners FROM authenticated;

GRANT SELECT ON TABLE public.banners TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.banners TO authenticated;

ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Read Banners" ON public.banners;
CREATE POLICY "Public Read Banners"
  ON public.banners
  FOR SELECT
  TO anon, authenticated
  USING (
    (is_active = TRUE AND is_deleted IS NOT TRUE)
    OR (SELECT private.has_staff_permission('marketing'::text, 'view'::text))
  );

DROP POLICY IF EXISTS "Admin Insert Banners" ON public.banners;
CREATE POLICY "Admin Insert Banners"
  ON public.banners
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('marketing'::text, 'create'::text)));

DROP POLICY IF EXISTS "Admin Update Banners" ON public.banners;
CREATE POLICY "Admin Update Banners"
  ON public.banners
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_staff_permission('marketing'::text, 'edit'::text)))
  WITH CHECK ((SELECT private.has_staff_permission('marketing'::text, 'edit'::text)));

DROP POLICY IF EXISTS "Admin Delete Banners" ON public.banners;
CREATE POLICY "Admin Delete Banners"
  ON public.banners
  FOR DELETE
  TO authenticated
  USING ((SELECT private.has_staff_permission('marketing'::text, 'delete'::text)));

-- ============================================================================
-- 6. Partial Composite Index for Storefront/Admin Ordering
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_banners_active_order
  ON public.banners (display_order ASC, id ASC)
  WHERE is_deleted IS NOT TRUE;
