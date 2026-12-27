-- ============================================================================
-- Migration 014: Full E-Commerce RBAC (Staff & Roles, Sessions, Audit Logs, Granular RLS)
-- ============================================================================

-- 1. Create private schema (not exposed to PostgREST Data API) for internal RBAC helpers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2. Create public.staff_roles table
CREATE TABLE IF NOT EXISTS public.staff_roles (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT 'neutral',
  hierarchy_level integer NOT NULL DEFAULT 10 CHECK (hierarchy_level >= 0 AND hierarchy_level <= 100),
  is_system boolean NOT NULL DEFAULT false,
  is_protected boolean NOT NULL DEFAULT false,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_roles_slug ON public.staff_roles (slug);
CREATE INDEX IF NOT EXISTS idx_staff_roles_hierarchy ON public.staff_roles (hierarchy_level DESC);

-- Seed 7 default e-commerce RBAC roles (idempotent upsert)
INSERT INTO public.staff_roles (id, name, slug, description, color, hierarchy_level, is_system, is_protected, permissions)
VALUES
  (
    'role-super-admin',
    'Super Admin',
    'super_admin',
    'Unrestricted full access to all store modules, security settings, and staff/role administration. Cannot be deleted or locked out.',
    'purple',
    100,
    true,
    true,
    '{
      "dashboard":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "products":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "categories":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "orders":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "stock":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "customers":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "coupons":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "reviews":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "courier":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "payments":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "marketing":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "site_settings":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "staff_roles":{"view":true,"create":true,"edit":true,"delete":true,"export":true}
    }'::jsonb
  ),
  (
    'role-admin',
    'Admin',
    'admin',
    'Full store operations and management of lower-level staff and roles. Cannot delete Super Admin or modify system-protected roles.',
    'danger',
    80,
    true,
    false,
    '{
      "dashboard":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "products":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "categories":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "orders":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "stock":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "customers":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "coupons":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "reviews":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "courier":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "payments":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "marketing":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "site_settings":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "staff_roles":{"view":true,"create":true,"edit":true,"delete":false,"export":true}
    }'::jsonb
  ),
  (
    'role-manager',
    'Manager',
    'manager',
    'Day-to-day e-commerce operations across catalog, orders, stock, customers, coupons, reviews, courier, and marketing.',
    'info',
    60,
    true,
    false,
    '{
      "dashboard":{"view":true,"create":false,"edit":false,"delete":false,"export":true},
      "products":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "categories":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "orders":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "stock":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "customers":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "coupons":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "reviews":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "courier":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "payments":{"view":true,"create":false,"edit":false,"delete":false,"export":true},
      "marketing":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "site_settings":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "staff_roles":{"view":false,"create":false,"edit":false,"delete":false,"export":false}
    }'::jsonb
  ),
  (
    'role-order-handler',
    'Order Handler',
    'order_handler',
    'Processes orders, updates fulfillment statuses, dispatches courier parcels, and checks payment/customer details.',
    'warning',
    40,
    true,
    false,
    '{
      "dashboard":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "products":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "categories":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "orders":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "stock":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "customers":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "coupons":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "reviews":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "courier":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "payments":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "marketing":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "site_settings":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "staff_roles":{"view":false,"create":false,"edit":false,"delete":false,"export":false}
    }'::jsonb
  ),
  (
    'role-inventory-manager',
    'Inventory Manager',
    'inventory_manager',
    'Manages products, categories, stock adjustments, and inventory replenishment without access to financial or staff settings.',
    'success',
    40,
    true,
    false,
    '{
      "dashboard":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "products":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "categories":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "orders":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "stock":{"view":true,"create":true,"edit":true,"delete":false,"export":true},
      "customers":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "coupons":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "reviews":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "courier":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "payments":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "marketing":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "site_settings":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "staff_roles":{"view":false,"create":false,"edit":false,"delete":false,"export":false}
    }'::jsonb
  ),
  (
    'role-marketing',
    'Marketing',
    'marketing',
    'Creates and manages coupons, marketing campaigns, storefront banners, content pages, pixels, and customer reviews.',
    'info',
    30,
    true,
    false,
    '{
      "dashboard":{"view":true,"create":false,"edit":false,"delete":false,"export":true},
      "products":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "categories":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "orders":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "stock":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "customers":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "coupons":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "reviews":{"view":true,"create":false,"edit":true,"delete":false,"export":true},
      "courier":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "payments":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "marketing":{"view":true,"create":true,"edit":true,"delete":true,"export":true},
      "site_settings":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "staff_roles":{"view":false,"create":false,"edit":false,"delete":false,"export":false}
    }'::jsonb
  ),
  (
    'role-support',
    'Support',
    'support',
    'Assists customers by viewing and annotating orders, answering inbox messages, and moderating reviews.',
    'neutral',
    20,
    true,
    false,
    '{
      "dashboard":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "products":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "categories":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "orders":{"view":true,"create":false,"edit":true,"delete":false,"export":true},
      "stock":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "customers":{"view":true,"create":false,"edit":true,"delete":false,"export":true},
      "coupons":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "reviews":{"view":true,"create":false,"edit":true,"delete":false,"export":false},
      "courier":{"view":true,"create":false,"edit":false,"delete":false,"export":false},
      "payments":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "marketing":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "site_settings":{"view":false,"create":false,"edit":false,"delete":false,"export":false},
      "staff_roles":{"view":false,"create":false,"edit":false,"delete":false,"export":false}
    }'::jsonb
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  color = EXCLUDED.color,
  hierarchy_level = EXCLUDED.hierarchy_level,
  is_system = EXCLUDED.is_system,
  is_protected = EXCLUDED.is_protected,
  updated_at = now();

-- 3. Enhance public.staff_members table
ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS role_id text REFERENCES public.staff_roles(id) ON UPDATE CASCADE ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS custom_permissions jsonb DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS last_active timestamptz,
  ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS invite_status text NOT NULL DEFAULT 'accepted',
  ADD COLUMN IF NOT EXISTS invited_at timestamptz,
  ADD COLUMN IF NOT EXISTS invited_by text,
  ADD COLUMN IF NOT EXISTS auth_user_id uuid;

-- Normalize legacy role & status names
UPDATE public.staff_members SET role = 'Super Admin' WHERE lower(role) IN ('owner', 'super admin', 'super_admin');
UPDATE public.staff_members SET role = 'Inventory Manager' WHERE lower(role) IN ('inventory staff', 'inventory_staff');
UPDATE public.staff_members SET status = 'Inactive' WHERE lower(status) = 'disabled';

-- Backfill role_id for existing staff rows
UPDATE public.staff_members s
SET role_id = r.id
FROM public.staff_roles r
WHERE s.role_id IS NULL
  AND lower(s.role) = lower(r.name);

CREATE INDEX IF NOT EXISTS idx_staff_members_email_lower ON public.staff_members (lower(email));
CREATE INDEX IF NOT EXISTS idx_staff_members_role_id ON public.staff_members (role_id);
CREATE INDEX IF NOT EXISTS idx_staff_members_status ON public.staff_members (status) WHERE is_deleted IS NOT TRUE;
CREATE INDEX IF NOT EXISTS idx_staff_members_auth_user_id ON public.staff_members (auth_user_id) WHERE auth_user_id IS NOT NULL;

-- 4. Create public.staff_sessions table for server-side session tracking & instant revocation
CREATE TABLE IF NOT EXISTS public.staff_sessions (
  id text PRIMARY KEY,
  staff_id text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  token_version integer NOT NULL DEFAULT 1,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason text
);

CREATE INDEX IF NOT EXISTS idx_staff_sessions_staff_id ON public.staff_sessions (staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_sessions_active ON public.staff_sessions (staff_id, expires_at) WHERE revoked_at IS NULL;

-- 5. Enhance public.activity_logs table for rich audit trail
ALTER TABLE public.activity_logs
  ADD COLUMN IF NOT EXISTS role text,
  ADD COLUMN IF NOT EXISTS action_type text,
  ADD COLUMN IF NOT EXISTS target_type text,
  ADD COLUMN IF NOT EXISTS target_id text,
  ADD COLUMN IF NOT EXISTS user_agent text;

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_module ON public.activity_logs (module);
CREATE INDEX IF NOT EXISTS idx_activity_logs_staff_id ON public.activity_logs (staff_id);

-- 6. Database-level protection trigger: Super Admin role cannot be deleted or locked out
CREATE OR REPLACE FUNCTION private.protect_super_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_protected = true OR OLD.slug = 'super_admin' THEN
      RAISE EXCEPTION 'Super Admin role is system-protected and cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_protected = true OR OLD.slug = 'super_admin' THEN
      IF NEW.is_protected IS DISTINCT FROM true OR NEW.slug IS DISTINCT FROM 'super_admin' OR NEW.hierarchy_level < 100 THEN
        RAISE EXCEPTION 'Super Admin role protection attributes cannot be downgraded.';
      END IF;
      IF COALESCE((NEW.permissions -> 'staff_roles' ->> 'view')::boolean, false) IS NOT TRUE
         OR COALESCE((NEW.permissions -> 'staff_roles' ->> 'edit')::boolean, false) IS NOT TRUE THEN
        RAISE EXCEPTION 'Super Admin cannot be locked out of Staff & Roles permissions.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_super_admin_role ON public.staff_roles;
CREATE TRIGGER trg_protect_super_admin_role
  BEFORE UPDATE OR DELETE ON public.staff_roles
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_super_admin_role();

-- 7. Internal RBAC permission checker for Supabase RLS policies (in private schema, not exposed via Data API)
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

  -- Service role or app_metadata super_admin/admin bypass
  IF (v_jwt ->> 'role') = 'service_role' THEN
    RETURN true;
  END IF;

  IF (v_jwt -> 'app_metadata' ->> 'role') IN ('admin', 'super_admin') THEN
    RETURN true;
  END IF;

  -- Authenticated Supabase user must exist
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
  LEFT JOIN public.staff_roles r ON (s.role_id = r.id OR lower(s.role) = lower(r.name))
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
  ELSIF v_staff_perms IS NOT NULL AND v_staff_perms <> '{}'::jsonb THEN
    v_allowed := COALESCE((v_staff_perms -> p_module ->> p_action)::boolean, false);
  ELSE
    v_allowed := COALESCE((v_role_perms -> p_module ->> p_action)::boolean, false);
  END IF;

  RETURN COALESCE(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION private.has_staff_permission(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_staff_permission(text, text) TO authenticated, service_role;

-- Update public.is_admin() to recognize active Super Admin / Admin staff as well
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE(
    ((select auth.jwt()) ->> 'role') = 'service_role'
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') IN ('admin', 'super_admin')
    OR (select private.has_staff_permission('site_settings', 'view')),
    false
  );
$$;

-- 8. Enable RLS on new tables
ALTER TABLE public.staff_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_sessions ENABLE ROW LEVEL SECURITY;

-- Grant table privileges to authenticated (RLS enforces row & action rules)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_sessions TO authenticated;

-- 9. Granular Module + Action RLS Policies across all tables (zero multiple_permissive_policies)

-- 9.1 staff_roles
DROP POLICY IF EXISTS "Staff View Roles" ON public.staff_roles;
DROP POLICY IF EXISTS "Staff Create Roles" ON public.staff_roles;
DROP POLICY IF EXISTS "Staff Update Roles" ON public.staff_roles;
DROP POLICY IF EXISTS "Staff Delete Roles" ON public.staff_roles;

CREATE POLICY "Staff View Roles" ON public.staff_roles
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'view')));

CREATE POLICY "Staff Create Roles" ON public.staff_roles
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('staff_roles', 'create')) AND is_protected = false);

CREATE POLICY "Staff Update Roles" ON public.staff_roles
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'edit')) AND is_protected = false)
  WITH CHECK ((select private.has_staff_permission('staff_roles', 'edit')) AND is_protected = false);

CREATE POLICY "Staff Delete Roles" ON public.staff_roles
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'delete')) AND is_protected = false AND is_system = false);

-- 9.2 staff_members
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
  WITH CHECK ((select private.has_staff_permission('staff_roles', 'create')));

CREATE POLICY "Staff Update Staff" ON public.staff_members
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'edit')))
  WITH CHECK ((select private.has_staff_permission('staff_roles', 'edit')));

CREATE POLICY "Staff Delete Staff" ON public.staff_members
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'delete')) AND lower(role) NOT IN ('super admin', 'owner'));

-- 9.3 staff_sessions
DROP POLICY IF EXISTS "Staff Manage Sessions" ON public.staff_sessions;
DROP POLICY IF EXISTS "Staff View Sessions" ON public.staff_sessions;
DROP POLICY IF EXISTS "Staff Update Sessions" ON public.staff_sessions;
DROP POLICY IF EXISTS "Staff Delete Sessions" ON public.staff_sessions;

CREATE POLICY "Staff View Sessions" ON public.staff_sessions
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'view')));

CREATE POLICY "Staff Update Sessions" ON public.staff_sessions
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'edit')))
  WITH CHECK ((select private.has_staff_permission('staff_roles', 'edit')));

CREATE POLICY "Staff Delete Sessions" ON public.staff_sessions
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('staff_roles', 'delete')));

-- 9.4 activity_logs (immutable audit log: view by staff_roles:view or site_settings:view, insert by any permitted staff, delete only Super Admin via service_role)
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

-- 9.5 products
DROP POLICY IF EXISTS "Public Read Products" ON public.products;
DROP POLICY IF EXISTS "Admin Insert Products" ON public.products;
DROP POLICY IF EXISTS "Admin Update Products" ON public.products;
DROP POLICY IF EXISTS "Admin Delete Products" ON public.products;
DROP POLICY IF EXISTS "Anon Read Products" ON public.products;
DROP POLICY IF EXISTS "Authenticated Read Products" ON public.products;

CREATE POLICY "Anon Read Products" ON public.products
  FOR SELECT TO anon
  USING (is_deleted IS NOT TRUE);

CREATE POLICY "Authenticated Read Products" ON public.products
  FOR SELECT TO authenticated
  USING ((is_deleted IS NOT TRUE) OR (select private.has_staff_permission('products', 'view')));

CREATE POLICY "Admin Insert Products" ON public.products
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('products', 'create')));

CREATE POLICY "Admin Update Products" ON public.products
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('products', 'edit')) OR (select private.has_staff_permission('stock', 'edit')))
  WITH CHECK ((select private.has_staff_permission('products', 'edit')) OR (select private.has_staff_permission('stock', 'edit')));

CREATE POLICY "Admin Delete Products" ON public.products
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('products', 'delete')));

-- 9.6 categories
DROP POLICY IF EXISTS "Public Read Categories" ON public.categories;
DROP POLICY IF EXISTS "Admin Insert Categories" ON public.categories;
DROP POLICY IF EXISTS "Admin Update Categories" ON public.categories;
DROP POLICY IF EXISTS "Admin Delete Categories" ON public.categories;
DROP POLICY IF EXISTS "Anon Read Categories" ON public.categories;
DROP POLICY IF EXISTS "Authenticated Read Categories" ON public.categories;

CREATE POLICY "Anon Read Categories" ON public.categories
  FOR SELECT TO anon
  USING (is_deleted IS NOT TRUE);

CREATE POLICY "Authenticated Read Categories" ON public.categories
  FOR SELECT TO authenticated
  USING ((is_deleted IS NOT TRUE) OR (select private.has_staff_permission('categories', 'view')));

CREATE POLICY "Admin Insert Categories" ON public.categories
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('categories', 'create')));

CREATE POLICY "Admin Update Categories" ON public.categories
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('categories', 'edit')))
  WITH CHECK ((select private.has_staff_permission('categories', 'edit')));

CREATE POLICY "Admin Delete Categories" ON public.categories
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('categories', 'delete')));

-- 9.7 brands & product_attributes (mapped to products module)
DROP POLICY IF EXISTS "Public Read Brands" ON public.brands;
DROP POLICY IF EXISTS "Admin Insert Brands" ON public.brands;
DROP POLICY IF EXISTS "Admin Update Brands" ON public.brands;
DROP POLICY IF EXISTS "Admin Delete Brands" ON public.brands;
DROP POLICY IF EXISTS "Anon Read Brands" ON public.brands;
DROP POLICY IF EXISTS "Authenticated Read Brands" ON public.brands;

CREATE POLICY "Anon Read Brands" ON public.brands
  FOR SELECT TO anon
  USING (is_deleted IS NOT TRUE);

CREATE POLICY "Authenticated Read Brands" ON public.brands
  FOR SELECT TO authenticated
  USING ((is_deleted IS NOT TRUE) OR (select private.has_staff_permission('products', 'view')));

CREATE POLICY "Admin Insert Brands" ON public.brands
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('products', 'create')));

CREATE POLICY "Admin Update Brands" ON public.brands
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('products', 'edit')))
  WITH CHECK ((select private.has_staff_permission('products', 'edit')));

CREATE POLICY "Admin Delete Brands" ON public.brands
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('products', 'delete')));

DROP POLICY IF EXISTS "Public read active product_attributes" ON public.product_attributes;
DROP POLICY IF EXISTS "Anon Read Attributes" ON public.product_attributes;
DROP POLICY IF EXISTS "Authenticated Read Attributes" ON public.product_attributes;
DROP POLICY IF EXISTS "Admin Insert Attributes" ON public.product_attributes;
DROP POLICY IF EXISTS "Admin Update Attributes" ON public.product_attributes;
DROP POLICY IF EXISTS "Admin Delete Attributes" ON public.product_attributes;

CREATE POLICY "Anon Read Attributes" ON public.product_attributes
  FOR SELECT TO anon
  USING (is_active = true);

CREATE POLICY "Authenticated Read Attributes" ON public.product_attributes
  FOR SELECT TO authenticated
  USING ((is_active = true) OR (select private.has_staff_permission('products', 'view')));

CREATE POLICY "Admin Insert Attributes" ON public.product_attributes
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('products', 'create')));

CREATE POLICY "Admin Update Attributes" ON public.product_attributes
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('products', 'edit')))
  WITH CHECK ((select private.has_staff_permission('products', 'edit')));

CREATE POLICY "Admin Delete Attributes" ON public.product_attributes
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('products', 'delete')));

-- 9.8 orders
DROP POLICY IF EXISTS "Customer Read Own Orders" ON public.orders;
DROP POLICY IF EXISTS "Public Create Orders" ON public.orders;
DROP POLICY IF EXISTS "Admin Update Orders" ON public.orders;
DROP POLICY IF EXISTS "Admin Delete Orders" ON public.orders;
DROP POLICY IF EXISTS "Anon Create Orders" ON public.orders;
DROP POLICY IF EXISTS "Authenticated Create Orders" ON public.orders;

CREATE POLICY "Customer Read Own Orders" ON public.orders
  FOR SELECT TO authenticated
  USING (
    (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND lower(customer_email) = lower((select auth.jwt()) ->> 'email')
    )
    OR (select private.has_staff_permission('orders', 'view'))
  );

CREATE POLICY "Anon Create Orders" ON public.orders
  FOR INSERT TO anon
  WITH CHECK (
    id IS NOT NULL
    AND customer_phone IS NOT NULL
    AND length(trim(customer_phone)) >= 10
    AND total_amount >= 0
  );

CREATE POLICY "Authenticated Create Orders" ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (
    (select private.has_staff_permission('orders', 'create'))
    OR (
      id IS NOT NULL
      AND customer_phone IS NOT NULL
      AND length(trim(customer_phone)) >= 10
      AND total_amount >= 0
    )
  );

CREATE POLICY "Admin Update Orders" ON public.orders
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('orders', 'edit')))
  WITH CHECK ((select private.has_staff_permission('orders', 'edit')));

CREATE POLICY "Admin Delete Orders" ON public.orders
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('orders', 'delete')));

-- 9.9 stock_movements
DROP POLICY IF EXISTS "Admin Manage Stock Movements" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff View Stock" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff Create Stock" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff Update Stock" ON public.stock_movements;
DROP POLICY IF EXISTS "Staff Delete Stock" ON public.stock_movements;

CREATE POLICY "Staff View Stock" ON public.stock_movements
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('stock', 'view')));

CREATE POLICY "Staff Create Stock" ON public.stock_movements
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('stock', 'create')) OR (select private.has_staff_permission('stock', 'edit')));

CREATE POLICY "Staff Update Stock" ON public.stock_movements
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('stock', 'edit')))
  WITH CHECK ((select private.has_staff_permission('stock', 'edit')));

CREATE POLICY "Staff Delete Stock" ON public.stock_movements
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('stock', 'delete')));

-- 9.10 customers, blocked_customers, contact_messages
DROP POLICY IF EXISTS "Customer Self Read" ON public.customers;
DROP POLICY IF EXISTS "Customer Self Register" ON public.customers;
DROP POLICY IF EXISTS "Customer Self Update" ON public.customers;
DROP POLICY IF EXISTS "Admin Delete Customers" ON public.customers;

CREATE POLICY "Customer Self Read" ON public.customers
  FOR SELECT TO authenticated
  USING (
    id = ((select auth.uid()))::text
    OR (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND lower(email) = lower((select auth.jwt()) ->> 'email')
    )
    OR (select private.has_staff_permission('customers', 'view'))
  );

CREATE POLICY "Customer Self Register" ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (
    id = ((select auth.uid()))::text
    OR (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND lower(email) = lower((select auth.jwt()) ->> 'email')
    )
    OR (select private.has_staff_permission('customers', 'create'))
  );

CREATE POLICY "Customer Self Update" ON public.customers
  FOR UPDATE TO authenticated
  USING (
    id = ((select auth.uid()))::text
    OR (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND lower(email) = lower((select auth.jwt()) ->> 'email')
    )
    OR (select private.has_staff_permission('customers', 'edit'))
  )
  WITH CHECK (
    (select private.has_staff_permission('customers', 'edit'))
    OR (NOT (status IS DISTINCT FROM 'Active'::text))
  );

CREATE POLICY "Admin Delete Customers" ON public.customers
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('customers', 'delete')));

DROP POLICY IF EXISTS "Admin full access blocked_customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Admin Manage Blocked Customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Staff View Blocked Customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Staff Create Blocked Customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Staff Delete Blocked Customers" ON public.blocked_customers;

CREATE POLICY "Staff View Blocked Customers" ON public.blocked_customers
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('customers', 'view')));

CREATE POLICY "Staff Create Blocked Customers" ON public.blocked_customers
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('customers', 'edit')) OR (select private.has_staff_permission('customers', 'create')));

CREATE POLICY "Staff Delete Blocked Customers" ON public.blocked_customers
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('customers', 'delete')) OR (select private.has_staff_permission('customers', 'edit')));

DROP POLICY IF EXISTS "Admin Manage Contact Messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Staff View Contact Messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Staff Update Contact Messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Staff Delete Contact Messages" ON public.contact_messages;

CREATE POLICY "Staff View Contact Messages" ON public.contact_messages
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('customers', 'view')));

CREATE POLICY "Staff Update Contact Messages" ON public.contact_messages
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('customers', 'edit')))
  WITH CHECK ((select private.has_staff_permission('customers', 'edit')));

CREATE POLICY "Staff Delete Contact Messages" ON public.contact_messages
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('customers', 'delete')));

-- 9.11 coupons
DROP POLICY IF EXISTS "Public Read Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Insert Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Update Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin Delete Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Anon Read Coupons" ON public.coupons;
DROP POLICY IF EXISTS "Authenticated Read Coupons" ON public.coupons;

CREATE POLICY "Anon Read Coupons" ON public.coupons
  FOR SELECT TO anon
  USING (is_active = true AND is_deleted IS NOT TRUE);

CREATE POLICY "Authenticated Read Coupons" ON public.coupons
  FOR SELECT TO authenticated
  USING ((is_active = true AND is_deleted IS NOT TRUE) OR (select private.has_staff_permission('coupons', 'view')));

CREATE POLICY "Admin Insert Coupons" ON public.coupons
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('coupons', 'create')));

CREATE POLICY "Admin Update Coupons" ON public.coupons
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('coupons', 'edit')))
  WITH CHECK ((select private.has_staff_permission('coupons', 'edit')));

CREATE POLICY "Admin Delete Coupons" ON public.coupons
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('coupons', 'delete')));

-- 9.12 reviews & customer_reviews
DROP POLICY IF EXISTS "Public Read Approved Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Public Submit Review" ON public.reviews;
DROP POLICY IF EXISTS "Admin Moderate Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Admin Delete Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Anon Read Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Authenticated Read Reviews" ON public.reviews;
DROP POLICY IF EXISTS "Anon Submit Review" ON public.reviews;
DROP POLICY IF EXISTS "Authenticated Submit Review" ON public.reviews;

CREATE POLICY "Anon Read Reviews" ON public.reviews
  FOR SELECT TO anon
  USING (status = 'Approved' AND is_deleted IS NOT TRUE);

CREATE POLICY "Authenticated Read Reviews" ON public.reviews
  FOR SELECT TO authenticated
  USING ((status = 'Approved' AND is_deleted IS NOT TRUE) OR (select private.has_staff_permission('reviews', 'view')));

CREATE POLICY "Anon Submit Review" ON public.reviews
  FOR INSERT TO anon
  WITH CHECK (product_id IS NOT NULL AND rating >= 1 AND rating <= 5);

CREATE POLICY "Authenticated Submit Review" ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('reviews', 'create')) OR (product_id IS NOT NULL AND rating >= 1 AND rating <= 5));

CREATE POLICY "Admin Moderate Reviews" ON public.reviews
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('reviews', 'edit')))
  WITH CHECK ((select private.has_staff_permission('reviews', 'edit')));

CREATE POLICY "Admin Delete Reviews" ON public.reviews
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('reviews', 'delete')));

DROP POLICY IF EXISTS "Allow all on customer_reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Allow public select on customer_reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Public Read Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Insert Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Update Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Delete Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Anon Read Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Authenticated Read Customer Reviews" ON public.customer_reviews;

CREATE POLICY "Anon Read Customer Reviews" ON public.customer_reviews
  FOR SELECT TO anon
  USING (is_deleted IS NOT TRUE);

CREATE POLICY "Authenticated Read Customer Reviews" ON public.customer_reviews
  FOR SELECT TO authenticated
  USING ((is_deleted IS NOT TRUE) OR (select private.has_staff_permission('reviews', 'view')));

CREATE POLICY "Admin Insert Customer Reviews" ON public.customer_reviews
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('reviews', 'create')));

CREATE POLICY "Admin Update Customer Reviews" ON public.customer_reviews
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('reviews', 'edit')))
  WITH CHECK ((select private.has_staff_permission('reviews', 'edit')));

CREATE POLICY "Admin Delete Customer Reviews" ON public.customer_reviews
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('reviews', 'delete')));

-- 9.13 courier_consignments
DROP POLICY IF EXISTS "Allow all access to courier_consignments" ON public.courier_consignments;
DROP POLICY IF EXISTS "Admin Manage Courier Consignments" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff View Courier" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff Create Courier" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff Update Courier" ON public.courier_consignments;
DROP POLICY IF EXISTS "Staff Delete Courier" ON public.courier_consignments;

CREATE POLICY "Staff View Courier" ON public.courier_consignments
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('courier', 'view')));

CREATE POLICY "Staff Create Courier" ON public.courier_consignments
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('courier', 'create')));

CREATE POLICY "Staff Update Courier" ON public.courier_consignments
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('courier', 'edit')))
  WITH CHECK ((select private.has_staff_permission('courier', 'edit')));

CREATE POLICY "Staff Delete Courier" ON public.courier_consignments
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('courier', 'delete')));

-- 9.14 payment_transactions
DROP POLICY IF EXISTS "Allow all access to payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Admin Manage Payment Transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff View Payments" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff Create Payments" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff Update Payments" ON public.payment_transactions;
DROP POLICY IF EXISTS "Staff Delete Payments" ON public.payment_transactions;

CREATE POLICY "Staff View Payments" ON public.payment_transactions
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('payments', 'view')));

CREATE POLICY "Staff Create Payments" ON public.payment_transactions
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('payments', 'create')));

CREATE POLICY "Staff Update Payments" ON public.payment_transactions
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('payments', 'edit')))
  WITH CHECK ((select private.has_staff_permission('payments', 'edit')));

CREATE POLICY "Staff Delete Payments" ON public.payment_transactions
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('payments', 'delete')));

-- 9.15 marketing tables (banners, sms_logs)
DROP POLICY IF EXISTS "Public Read Banners" ON public.banners;
DROP POLICY IF EXISTS "Admin Insert Banners" ON public.banners;
DROP POLICY IF EXISTS "Admin Update Banners" ON public.banners;
DROP POLICY IF EXISTS "Admin Delete Banners" ON public.banners;
DROP POLICY IF EXISTS "Anon Read Banners" ON public.banners;
DROP POLICY IF EXISTS "Authenticated Read Banners" ON public.banners;

CREATE POLICY "Anon Read Banners" ON public.banners
  FOR SELECT TO anon
  USING (is_active = true AND is_deleted IS NOT TRUE);

CREATE POLICY "Authenticated Read Banners" ON public.banners
  FOR SELECT TO authenticated
  USING ((is_active = true AND is_deleted IS NOT TRUE) OR (select private.has_staff_permission('marketing', 'view')));

CREATE POLICY "Admin Insert Banners" ON public.banners
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('marketing', 'create')));

CREATE POLICY "Admin Update Banners" ON public.banners
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('marketing', 'edit')))
  WITH CHECK ((select private.has_staff_permission('marketing', 'edit')));

CREATE POLICY "Admin Delete Banners" ON public.banners
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('marketing', 'delete')));

DROP POLICY IF EXISTS "Admin Full Access SMS Logs" ON public.sms_logs;
DROP POLICY IF EXISTS "Staff View SMS Logs" ON public.sms_logs;
DROP POLICY IF EXISTS "Staff Create SMS Logs" ON public.sms_logs;
DROP POLICY IF EXISTS "Staff Delete SMS Logs" ON public.sms_logs;

CREATE POLICY "Staff View SMS Logs" ON public.sms_logs
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('marketing', 'view')));

CREATE POLICY "Staff Create SMS Logs" ON public.sms_logs
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('marketing', 'create')));

CREATE POLICY "Staff Delete SMS Logs" ON public.sms_logs
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('marketing', 'delete')));

-- 9.16 abandoned_checkouts & expenses (orders module)
DROP POLICY IF EXISTS "Admin full access abandoned_checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Public insert abandoned_checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Admin Manage Abandoned Checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Staff View Abandoned Checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Staff Update Abandoned Checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Staff Delete Abandoned Checkouts" ON public.abandoned_checkouts;

CREATE POLICY "Staff View Abandoned Checkouts" ON public.abandoned_checkouts
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('orders', 'view')));

CREATE POLICY "Staff Update Abandoned Checkouts" ON public.abandoned_checkouts
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('orders', 'edit')))
  WITH CHECK ((select private.has_staff_permission('orders', 'edit')));

CREATE POLICY "Staff Delete Abandoned Checkouts" ON public.abandoned_checkouts
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('orders', 'delete')));

DROP POLICY IF EXISTS "Admin Manage Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff View Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff Create Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff Update Expenses" ON public.expenses;
DROP POLICY IF EXISTS "Staff Delete Expenses" ON public.expenses;

CREATE POLICY "Staff View Expenses" ON public.expenses
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('orders', 'view')));

CREATE POLICY "Staff Create Expenses" ON public.expenses
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('orders', 'create')));

CREATE POLICY "Staff Update Expenses" ON public.expenses
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('orders', 'edit')))
  WITH CHECK ((select private.has_staff_permission('orders', 'edit')));

CREATE POLICY "Staff Delete Expenses" ON public.expenses
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('orders', 'delete')));

-- 9.17 store_settings & shipping_zones (site_settings module)
DROP POLICY IF EXISTS "Public Read Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Read Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Insert Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Update Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Delete Settings" ON public.store_settings;

CREATE POLICY "Admin Read Settings" ON public.store_settings
  FOR SELECT TO authenticated
  USING ((select private.has_staff_permission('site_settings', 'view')));

CREATE POLICY "Admin Insert Settings" ON public.store_settings
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('site_settings', 'create')));

CREATE POLICY "Admin Update Settings" ON public.store_settings
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('site_settings', 'edit')))
  WITH CHECK ((select private.has_staff_permission('site_settings', 'edit')));

CREATE POLICY "Admin Delete Settings" ON public.store_settings
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('site_settings', 'delete')));

DROP POLICY IF EXISTS "Public read active shipping_zones" ON public.shipping_zones;
DROP POLICY IF EXISTS "Anon Read Shipping Zones" ON public.shipping_zones;
DROP POLICY IF EXISTS "Authenticated Read Shipping Zones" ON public.shipping_zones;
DROP POLICY IF EXISTS "Admin Insert Shipping Zones" ON public.shipping_zones;
DROP POLICY IF EXISTS "Admin Update Shipping Zones" ON public.shipping_zones;
DROP POLICY IF EXISTS "Admin Delete Shipping Zones" ON public.shipping_zones;

CREATE POLICY "Anon Read Shipping Zones" ON public.shipping_zones
  FOR SELECT TO anon
  USING (is_active = true);

CREATE POLICY "Authenticated Read Shipping Zones" ON public.shipping_zones
  FOR SELECT TO authenticated
  USING ((is_active = true) OR (select private.has_staff_permission('site_settings', 'view')));

CREATE POLICY "Admin Insert Shipping Zones" ON public.shipping_zones
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_staff_permission('site_settings', 'create')));

CREATE POLICY "Admin Update Shipping Zones" ON public.shipping_zones
  FOR UPDATE TO authenticated
  USING ((select private.has_staff_permission('site_settings', 'edit')))
  WITH CHECK ((select private.has_staff_permission('site_settings', 'edit')));

CREATE POLICY "Admin Delete Shipping Zones" ON public.shipping_zones
  FOR DELETE TO authenticated
  USING ((select private.has_staff_permission('site_settings', 'delete')));
