-- Migration 040: Marketing Security, Dedicated Email Logs & SMS Logs Hardening
-- Fixes:
--   MKT-03: Revoke direct anon/authenticated/PUBLIC privileges (including TRUNCATE) on public.sms_logs,
--           enable FORCE ROW LEVEL SECURITY, and replace broad FOR ALL policy with action-specific RBAC policies.
--   MKT-18: Add dedicated public.email_logs table (without storing raw sensitive HTML) and clean redundant
--           embedded emailLogs/smsLogs/legacy whatsapp keys out of public.store_settings.marketing_settings.
--   MKT-19: Add CHECK integrity constraints on public.sms_logs, public.email_logs, and
--           public.store_settings.marketing_settings.
--   MKT-26: Add composite index on public.sms_logs (status, created_at DESC) for fast daily limit and filtered queries.

-- ============================================================================
-- 1. Harden public.sms_logs privileges, RLS, and constraints
-- ============================================================================
UPDATE public.sms_logs
SET status = 'failed'
WHERE status IS NULL OR status NOT IN ('pending', 'retrying', 'sent', 'failed', 'simulated');

UPDATE public.sms_logs
SET attempts = 0
WHERE attempts IS NOT NULL AND attempts < 0;

UPDATE public.sms_logs
SET max_attempts = 3
WHERE max_attempts IS NOT NULL AND max_attempts < 1;

UPDATE public.sms_logs
SET phone = 'unknown'
WHERE phone IS NULL OR length(btrim(phone)) = 0;

UPDATE public.sms_logs
SET template_key = 'direct'
WHERE template_key IS NULL OR length(btrim(template_key)) = 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sms_logs_status_check'
      AND conrelid = 'public.sms_logs'::regclass
  ) THEN
    ALTER TABLE public.sms_logs
      ADD CONSTRAINT sms_logs_status_check
      CHECK (status IN ('pending', 'retrying', 'sent', 'failed', 'simulated'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sms_logs_attempts_nonnegative'
      AND conrelid = 'public.sms_logs'::regclass
  ) THEN
    ALTER TABLE public.sms_logs
      ADD CONSTRAINT sms_logs_attempts_nonnegative
      CHECK (attempts IS NULL OR attempts >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sms_logs_max_attempts_positive'
      AND conrelid = 'public.sms_logs'::regclass
  ) THEN
    ALTER TABLE public.sms_logs
      ADD CONSTRAINT sms_logs_max_attempts_positive
      CHECK (max_attempts IS NULL OR max_attempts >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sms_logs_phone_nonempty'
      AND conrelid = 'public.sms_logs'::regclass
  ) THEN
    ALTER TABLE public.sms_logs
      ADD CONSTRAINT sms_logs_phone_nonempty
      CHECK (length(btrim(phone)) > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sms_logs_template_key_nonempty'
      AND conrelid = 'public.sms_logs'::regclass
  ) THEN
    ALTER TABLE public.sms_logs
      ADD CONSTRAINT sms_logs_template_key_nonempty
      CHECK (length(btrim(template_key)) > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sms_logs_status_created_at
  ON public.sms_logs (status, created_at DESC);

REVOKE ALL ON TABLE public.sms_logs FROM PUBLIC;
REVOKE ALL ON TABLE public.sms_logs FROM anon;
REVOKE ALL ON TABLE public.sms_logs FROM authenticated;

ALTER TABLE public.sms_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin Full Access SMS Logs" ON public.sms_logs;
DROP POLICY IF EXISTS "Admin Read SMS Logs" ON public.sms_logs;
DROP POLICY IF EXISTS "Admin Insert SMS Logs" ON public.sms_logs;
DROP POLICY IF EXISTS "Admin Update SMS Logs" ON public.sms_logs;
DROP POLICY IF EXISTS "Admin Delete SMS Logs" ON public.sms_logs;

CREATE POLICY "Admin Read SMS Logs"
  ON public.sms_logs
  FOR SELECT
  TO authenticated
  USING ((select private.has_staff_permission('marketing', 'view')));

CREATE POLICY "Admin Insert SMS Logs"
  ON public.sms_logs
  FOR INSERT
  TO authenticated
  WITH CHECK ((select private.has_staff_permission('marketing', 'create')));

CREATE POLICY "Admin Update SMS Logs"
  ON public.sms_logs
  FOR UPDATE
  TO authenticated
  USING ((select private.has_staff_permission('marketing', 'edit')))
  WITH CHECK ((select private.has_staff_permission('marketing', 'edit')));

CREATE POLICY "Admin Delete SMS Logs"
  ON public.sms_logs
  FOR DELETE
  TO authenticated
  USING ((select private.has_staff_permission('marketing', 'delete')));

-- ============================================================================
-- 2. Create dedicated public.email_logs table (no raw sensitive HTML stored)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.email_logs (
  id TEXT PRIMARY KEY,
  recipient TEXT NOT NULL CHECK (length(btrim(recipient)) > 0),
  subject TEXT NOT NULL DEFAULT '',
  template TEXT NOT NULL DEFAULT 'Transactional',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'retrying', 'sent', 'failed')),
  error TEXT,
  attempts INT NOT NULL DEFAULT 1 CHECK (attempts >= 0),
  max_attempts INT NOT NULL DEFAULT 3 CHECK (max_attempts >= 1),
  reply_to TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_email_logs_created_at
  ON public.email_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_logs_status_created_at
  ON public.email_logs (status, created_at DESC);

REVOKE ALL ON TABLE public.email_logs FROM PUBLIC;
REVOKE ALL ON TABLE public.email_logs FROM anon;
REVOKE ALL ON TABLE public.email_logs FROM authenticated;

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin Read Email Logs" ON public.email_logs;
DROP POLICY IF EXISTS "Admin Insert Email Logs" ON public.email_logs;
DROP POLICY IF EXISTS "Admin Update Email Logs" ON public.email_logs;
DROP POLICY IF EXISTS "Admin Delete Email Logs" ON public.email_logs;

CREATE POLICY "Admin Read Email Logs"
  ON public.email_logs
  FOR SELECT
  TO authenticated
  USING ((select private.has_staff_permission('marketing', 'view')));

CREATE POLICY "Admin Insert Email Logs"
  ON public.email_logs
  FOR INSERT
  TO authenticated
  WITH CHECK ((select private.has_staff_permission('marketing', 'create')));

CREATE POLICY "Admin Update Email Logs"
  ON public.email_logs
  FOR UPDATE
  TO authenticated
  USING ((select private.has_staff_permission('marketing', 'edit')))
  WITH CHECK ((select private.has_staff_permission('marketing', 'edit')));

CREATE POLICY "Admin Delete Email Logs"
  ON public.email_logs
  FOR DELETE
  TO authenticated
  USING ((select private.has_staff_permission('marketing', 'delete')));

-- ============================================================================
-- 3. Harden public.store_settings.marketing_settings JSONB
-- ============================================================================
UPDATE public.store_settings
SET marketing_settings = COALESCE(
  CASE WHEN jsonb_typeof(marketing_settings) = 'object' THEN marketing_settings ELSE '{}'::jsonb END,
  '{}'::jsonb
) - 'emailLogs' - 'smsLogs' - 'whatsapp'
WHERE id = 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_settings_marketing_settings_is_object'
      AND conrelid = 'public.store_settings'::regclass
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_marketing_settings_is_object
      CHECK (marketing_settings IS NULL OR jsonb_typeof(marketing_settings) = 'object');
  END IF;
END $$;
