-- ============================================================================
-- Migration 024: Staff & Roles Security Hardening, Granular RLS & Schema Integrity
-- ============================================================================

-- 1. Fix staff_members email uniqueness so soft-deleted staff emails can be re-invited
ALTER TABLE public.staff_members
  DROP CONSTRAINT IF EXISTS staff_members_email_key;

DROP INDEX IF EXISTS public.idx_staff_email;
DROP INDEX IF EXISTS public.idx_staff_members_email_lower;

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_members_active_email_unique
  ON public.staff_members (lower(email))
  WHERE is_deleted IS NOT TRUE;

-- Remove redundant non-unique slug index on staff_roles (staff_roles_slug_key already covers slug)
DROP INDEX IF EXISTS public.idx_staff_roles_slug;

-- Add helpful index for activity_logs action_type filtering
CREATE INDEX IF NOT EXISTS idx_activity_logs_action_type
  ON public.activity_logs (action_type)
  WHERE action_type IS NOT NULL;

-- 2. Fix private.has_staff_permission so role permissions take precedence over stale staff.permissions snapshot when custom_permissions is NULL
CREATE OR REPLACE FUNCTION private.has_staff_permission(p_module text, p_action text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_jwt jsonb;
  v_uid uuid;
  v_email text;
  v_role text;
  v_is_protected boolean;
  v_staff_perms jsonb;
  v_custom_perms jsonb;
  v_role_perms jsonb;
  v_allowed boolean;
BEGIN
  v_jwt := auth.jwt();
  IF v_jwt IS NULL THEN
    RETURN false;
  END IF;

  IF (v_jwt ->> 'role') = 'service_role' THEN
    RETURN true;
  END IF;

  IF (v_jwt -> 'app_metadata' ->> 'role') IN ('admin', 'super_admin') THEN
    RETURN true;
  END IF;

  v_uid := auth.uid();
  v_email := lower(COALESCE(v_jwt ->> 'email', ''));
  IF v_uid IS NULL AND v_email = '' THEN
    RETURN false;
  END IF;

  SELECT
    s.role,
    COALESCE(r.is_protected, false),
    s.permissions,
    s.custom_permissions,
    r.permissions
  INTO
    v_role,
    v_is_protected,
    v_staff_perms,
    v_custom_perms,
    v_role_perms
  FROM public.staff_members s
  LEFT JOIN public.staff_roles r ON (
    (s.role_id IS NOT NULL AND s.role_id = r.id)
    OR (s.role_id IS NULL AND lower(s.role) = lower(r.name))
  )
  WHERE s.is_deleted IS NOT TRUE
    AND s.status = 'Active'
    AND (
      (v_uid IS NOT NULL AND s.auth_user_id = v_uid)
      OR (v_email <> '' AND lower(s.email) = v_email)
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_is_protected OR lower(COALESCE(v_role, '')) IN ('super admin', 'owner', 'super_admin') THEN
    RETURN true;
  END IF;

  IF v_custom_perms IS NOT NULL AND v_custom_perms <> '{}'::jsonb THEN
    v_allowed := COALESCE((v_custom_perms -> p_module ->> p_action)::boolean, false);
  ELSIF v_role_perms IS NOT NULL AND v_role_perms <> '{}'::jsonb THEN
    v_allowed := COALESCE((v_role_perms -> p_module ->> p_action)::boolean, false);
  ELSIF v_staff_perms IS NOT NULL AND v_staff_perms <> '{}'::jsonb THEN
    v_allowed := COALESCE((v_staff_perms -> p_module ->> p_action)::boolean, false);
  ELSE
    v_allowed := false;
  END IF;

  RETURN COALESCE(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION private.has_staff_permission(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_staff_permission(text, text) TO authenticated, service_role;

-- 3. Harden table-level privileges (least privilege: no anon access, no TRUNCATE, immutable activity_logs)
REVOKE ALL ON public.staff_members FROM anon;
REVOKE ALL ON public.staff_roles FROM anon;
REVOKE ALL ON public.staff_sessions FROM anon;
REVOKE ALL ON public.activity_logs FROM anon;
REVOKE ALL ON public.store_settings FROM anon;

REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.staff_members FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.staff_roles FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.staff_sessions FROM authenticated;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.activity_logs FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_roles TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.staff_sessions TO authenticated;
GRANT SELECT, INSERT ON public.activity_logs TO authenticated;

-- 4. Fix drifted FOR ALL RLS policy on public.staff_members -> granular action-specific policies
DROP POLICY IF EXISTS "Admin Manage Staff Members" ON public.staff_members;
DROP POLICY IF EXISTS "Staff View Staff" ON public.staff_members;
DROP POLICY IF EXISTS "Staff Create Staff" ON public.staff_members;
DROP POLICY IF EXISTS "Staff Update Staff" ON public.staff_members;
DROP POLICY IF EXISTS "Staff Delete Staff" ON public.staff_members;

CREATE POLICY "Staff View Staff" ON public.staff_members
  FOR SELECT TO authenticated
  USING (
    (select private.has_staff_permission('staff_roles', 'view'))
    OR auth_user_id = (select auth.uid())
    OR lower(email) = lower(COALESCE(((select auth.jwt()) ->> 'email'), ''))
  );

CREATE POLICY "Staff Create Staff" ON public.staff_members
  FOR INSERT TO authenticated
  WITH CHECK (
    (select private.has_staff_permission('staff_roles', 'create'))
    AND lower(role) NOT IN ('super admin', 'owner', 'super_admin')
  );

CREATE POLICY "Staff Update Staff" ON public.staff_members
  FOR UPDATE TO authenticated
  USING (
    (select private.has_staff_permission('staff_roles', 'edit'))
    AND lower(role) NOT IN ('super admin', 'owner', 'super_admin')
  )
  WITH CHECK (
    (select private.has_staff_permission('staff_roles', 'edit'))
    AND lower(role) NOT IN ('super admin', 'owner', 'super_admin')
  );

CREATE POLICY "Staff Delete Staff" ON public.staff_members
  FOR DELETE TO authenticated
  USING (
    (select private.has_staff_permission('staff_roles', 'delete'))
    AND lower(role) NOT IN ('super admin', 'owner', 'super_admin')
  );

-- 5. Fix drifted FOR ALL RLS policy on public.activity_logs -> strictly immutable (SELECT + INSERT only)
DROP POLICY IF EXISTS "Admin Manage Activity Logs" ON public.activity_logs;
DROP POLICY IF EXISTS "Staff View Activity Logs" ON public.activity_logs;
DROP POLICY IF EXISTS "Staff Insert Activity Logs" ON public.activity_logs;

CREATE POLICY "Staff View Activity Logs" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (
    (select private.has_staff_permission('staff_roles', 'view'))
    OR (select private.has_staff_permission('site_settings', 'view'))
  );

CREATE POLICY "Staff Insert Activity Logs" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    (select private.has_staff_permission('dashboard', 'view'))
    OR (select private.has_staff_permission('staff_roles', 'view'))
  );

-- 6. Normalize historical activity_logs module label ('Settings' -> 'Site Settings')
UPDATE public.activity_logs
SET module = 'Site Settings'
WHERE module = 'Settings';
