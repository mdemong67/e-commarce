-- Migration 033: Staff & Roles Strict RLS, Least-Privilege Grants & Index Hardening (SR-01, SR-04, SR-09)
--
-- 1. Revoke all direct table privileges from PUBLIC, anon, and authenticated on
--    public.staff_members, public.staff_roles, and public.staff_sessions.
--    Frontend never queries these tables directly via PostgREST; all reads/writes
--    are performed server-side via Express using service_role.
--    This eliminates PostgREST password_hash/token_hash exposure and role_id RLS escalation.
-- 2. Enable + FORCE Row Level Security with strict SELECT-only initPlan policies
--    (zero permissive write policies, zero advisor lints).
-- 3. Drop legacy case-sensitive UNIQUE(email) constraint (staff_members_email_key)
--    so soft-deleted staff emails can be cleanly re-invited while enforcing
--    case-insensitive uniqueness on active rows via idx_staff_members_active_email_unique.
-- 4. Drop redundant/duplicate indexes flagged by Postgres linter and normalize
--    historical soft-deleted staff status.

REVOKE ALL ON TABLE public.staff_members FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.staff_roles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.staff_sessions FROM PUBLIC, anon, authenticated;

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_members FORCE ROW LEVEL SECURITY;

ALTER TABLE public.staff_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_roles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.staff_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_sessions FORCE ROW LEVEL SECURITY;

-- Replace drifted FOR ALL / write policies on staff_members
DROP POLICY IF EXISTS "Admin Manage Staff Members" ON public.staff_members;
DROP POLICY IF EXISTS "Staff View Staff" ON public.staff_members;
DROP POLICY IF EXISTS "Staff Create Staff" ON public.staff_members;
DROP POLICY IF EXISTS "Staff Update Staff" ON public.staff_members;
DROP POLICY IF EXISTS "Staff Delete Staff" ON public.staff_members;

CREATE POLICY "Staff View Staff" ON public.staff_members
  FOR SELECT TO authenticated
  USING ((SELECT private.has_staff_permission('staff_roles'::text, 'view'::text)));

-- Replace write policies on staff_roles
DROP POLICY IF EXISTS "Staff View Roles" ON public.staff_roles;
DROP POLICY IF EXISTS "Staff Create Roles" ON public.staff_roles;
DROP POLICY IF EXISTS "Staff Update Roles" ON public.staff_roles;
DROP POLICY IF EXISTS "Staff Delete Roles" ON public.staff_roles;

CREATE POLICY "Staff View Roles" ON public.staff_roles
  FOR SELECT TO authenticated
  USING ((SELECT private.has_staff_permission('staff_roles'::text, 'view'::text)));

-- Replace write policies on staff_sessions
DROP POLICY IF EXISTS "Staff Manage Sessions" ON public.staff_sessions;
DROP POLICY IF EXISTS "Staff View Sessions" ON public.staff_sessions;
DROP POLICY IF EXISTS "Staff Update Sessions" ON public.staff_sessions;
DROP POLICY IF EXISTS "Staff Delete Sessions" ON public.staff_sessions;

CREATE POLICY "Staff View Sessions" ON public.staff_sessions
  FOR SELECT TO authenticated
  USING ((SELECT private.has_staff_permission('staff_roles'::text, 'view'::text)));

-- Drop legacy global UNIQUE(email) constraint & redundant indexes
ALTER TABLE public.staff_members
  DROP CONSTRAINT IF EXISTS staff_members_email_key;

DROP INDEX IF EXISTS public.idx_staff_email;
DROP INDEX IF EXISTS public.idx_staff_members_email_lower;
DROP INDEX IF EXISTS public.idx_staff_role;
DROP INDEX IF EXISTS public.idx_staff_roles_slug;

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_members_active_email_unique
  ON public.staff_members (lower(email))
  WHERE is_deleted IS NOT TRUE;

-- Normalize legacy soft-deleted staff rows to Inactive
UPDATE public.staff_members
SET status = 'Inactive'
WHERE is_deleted = true
  AND status IS DISTINCT FROM 'Inactive';

-- Prune stale expired/revoked staff sessions older than 30 days
DELETE FROM public.staff_sessions
WHERE (revoked_at IS NOT NULL AND revoked_at < now() - interval '30 days')
   OR (expires_at < now() - interval '30 days');
