-- Migration 047: Contact Messages (Inbox) Security, RLS, Privileges & Integrity Hardening
-- Fixes:
--   INB-01: Revoke excessive table privileges (including TRUNCATE and anon ALL) on public.contact_messages;
--           enable FORCE ROW LEVEL SECURITY.
--   INB-02: Drop vulnerable FOR ALL policy "Admin Manage Contact Messages" (allowed customers:view staff
--           to DELETE rows via PostgREST) and replace with strict per-command RBAC RLS policies.
--   INB-04: Remove duplicated legacy contactMessages array from public.store_settings.feature_toggles.
--   INB-08: Add CHECK constraints, NOT NULL defaults, updated_at column/trigger, and partial indexes.

-- ============================================================================
-- 1. Ensure updated_at column exists on public.contact_messages
-- ============================================================================
ALTER TABLE public.contact_messages
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ============================================================================
-- 2. Normalize existing rows cleanly before applying NOT NULL & CHECK constraints
-- ============================================================================
UPDATE public.contact_messages
SET
  name = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(name), ''), 'Customer')), 120),
  email = LOWER(LEFT(BTRIM(COALESCE(NULLIF(BTRIM(email), ''), 'unknown@example.com')), 160)),
  subject = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(subject), ''), 'General Inquiry')), 200),
  message = LEFT(BTRIM(COALESCE(NULLIF(BTRIM(message), ''), '(empty)')), 3000),
  status = CASE
    WHEN status IN ('unread', 'read', 'replied') THEN status
    ELSE 'unread'
  END,
  admin_notes = CASE
    WHEN admin_notes IS NULL OR BTRIM(admin_notes) = '' THEN NULL
    ELSE LEFT(BTRIM(admin_notes), 2000)
  END,
  created_at = COALESCE(created_at, NOW()),
  is_deleted = COALESCE(is_deleted, FALSE),
  updated_at = COALESCE(updated_at, created_at, NOW());

ALTER TABLE public.contact_messages
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN is_deleted SET DEFAULT FALSE,
  ALTER COLUMN is_deleted SET NOT NULL;

-- ============================================================================
-- 3. Add CHECK integrity constraints on public.contact_messages
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_id_valid' AND conrelid = 'public.contact_messages'::regclass) THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_id_valid CHECK (length(btrim(id)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_name_valid' AND conrelid = 'public.contact_messages'::regclass) THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_name_valid CHECK (length(btrim(name)) BETWEEN 1 AND 120);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_email_valid' AND conrelid = 'public.contact_messages'::regclass) THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_email_valid CHECK (
      length(btrim(email)) BETWEEN 3 AND 160
      AND email ~* '^[^\s@<>()\[\]\\,;:"?&#/]+@[^\s@<>()\[\]\\,;:"?&#/]+\.[^\s@<>()\[\]\\,;:"?&#/]{2,}$'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_subject_valid' AND conrelid = 'public.contact_messages'::regclass) THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_subject_valid CHECK (length(btrim(subject)) BETWEEN 1 AND 200);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_message_valid' AND conrelid = 'public.contact_messages'::regclass) THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_message_valid CHECK (length(btrim(message)) BETWEEN 1 AND 3000);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_status_valid' AND conrelid = 'public.contact_messages'::regclass) THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_status_valid CHECK (status IN ('unread', 'read', 'replied'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_admin_notes_length' AND conrelid = 'public.contact_messages'::regclass) THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_admin_notes_length CHECK (admin_notes IS NULL OR length(admin_notes) <= 2000);
  END IF;
END $$;

-- ============================================================================
-- 4. Optimize indexes (drop unused status index; add active partial index)
-- ============================================================================
DROP INDEX IF EXISTS public.idx_contact_messages_status;

CREATE INDEX IF NOT EXISTS idx_contact_messages_active_created_at
  ON public.contact_messages (created_at DESC)
  WHERE is_deleted IS NOT TRUE;

-- ============================================================================
-- 5. Auto-update updated_at trigger (SECURITY INVOKER, pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_contact_messages_updated_at()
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

DROP TRIGGER IF EXISTS trg_contact_messages_set_updated_at ON public.contact_messages;
CREATE TRIGGER trg_contact_messages_set_updated_at
  BEFORE UPDATE ON public.contact_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_contact_messages_updated_at();

-- ============================================================================
-- 6. Harden Privileges & Per-Command RBAC RLS Policies (INB-01 & INB-02)
-- ============================================================================
REVOKE ALL ON TABLE public.contact_messages FROM PUBLIC;
REVOKE ALL ON TABLE public.contact_messages FROM anon;
REVOKE ALL ON TABLE public.contact_messages FROM authenticated;

-- Storefront inserts go exclusively through Express POST /api/contact (service_role).
-- Authenticated staff via PostgREST only receive SELECT/UPDATE/DELETE (never TRUNCATE/INSERT/TRIGGER).
GRANT SELECT, UPDATE, DELETE ON TABLE public.contact_messages TO authenticated;

DROP POLICY IF EXISTS "Public Can Insert Contact Messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Admin Manage Contact Messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Staff View Contact Messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Staff Update Contact Messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Staff Delete Contact Messages" ON public.contact_messages;

CREATE POLICY "Staff View Contact Messages"
  ON public.contact_messages
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'view'::text))
  );

CREATE POLICY "Staff Update Contact Messages"
  ON public.contact_messages
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  )
  WITH CHECK (
    (SELECT private.has_staff_permission('customers'::text, 'edit'::text))
  );

CREATE POLICY "Staff Delete Contact Messages"
  ON public.contact_messages
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_staff_permission('customers'::text, 'delete'::text))
  );

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages FORCE ROW LEVEL SECURITY;

-- ============================================================================
-- 7. Remove legacy duplicated contactMessages blob from store_settings.feature_toggles (INB-04)
-- ============================================================================
UPDATE public.store_settings
SET feature_toggles = feature_toggles - 'contactMessages'
WHERE feature_toggles IS NOT NULL
  AND feature_toggles ? 'contactMessages';
