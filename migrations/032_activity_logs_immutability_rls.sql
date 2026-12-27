-- Migration 032: Activity Logs Immutability & Strict RLS Hardening (SL-04)
-- 1. Revoke all direct table privileges from PUBLIC, anon, authenticated on public.activity_logs
--    so PostgREST clients cannot forge INSERTs, UPDATEs, DELETEs, or TRUNCATE audit history.
-- 2. Enable + FORCE Row Level Security.
-- 3. Replace overly broad FOR ALL policy (which allowed dashboard:view INSERTs) with a single
--    strict SELECT-only RBAC policy using the initPlan (SELECT private.has_staff_permission(...)) pattern.
--    All audit writes are exclusively performed server-side via Express using service_role.

REVOKE ALL ON TABLE public.activity_logs FROM PUBLIC, anon, authenticated;

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin Manage Activity Logs" ON public.activity_logs;
DROP POLICY IF EXISTS "Admin select activity_logs" ON public.activity_logs;

CREATE POLICY "Admin select activity_logs" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (
    (SELECT private.has_staff_permission('staff_roles'::text, 'view'::text))
    OR (SELECT private.has_staff_permission('site_settings'::text, 'view'::text))
  );
