-- Migration 028: Eliminate overlapping FOR ALL + FOR SELECT permissive RLS policies on Fake Order Guard tables
-- Separates SELECT, INSERT, UPDATE, DELETE policies cleanly for zero Supabase Advisor warnings.

DROP POLICY IF EXISTS "Admin modify guard_settings" ON public.guard_settings;
CREATE POLICY "Admin insert guard_settings" ON public.guard_settings
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)));
CREATE POLICY "Admin update guard_settings" ON public.guard_settings
  FOR UPDATE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)))
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)));
CREATE POLICY "Admin delete guard_settings" ON public.guard_settings
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)));

DROP POLICY IF EXISTS "Admin modify blocked_ips" ON public.blocked_ips;
CREATE POLICY "Admin insert blocked_ips" ON public.blocked_ips
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)));
CREATE POLICY "Admin update blocked_ips" ON public.blocked_ips
  FOR UPDATE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)))
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)));
CREATE POLICY "Admin delete blocked_ips" ON public.blocked_ips
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)));

DROP POLICY IF EXISTS "Admin modify blocked_devices" ON public.blocked_devices;
CREATE POLICY "Admin insert blocked_devices" ON public.blocked_devices
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)));
CREATE POLICY "Admin update blocked_devices" ON public.blocked_devices
  FOR UPDATE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)))
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)));
CREATE POLICY "Admin delete blocked_devices" ON public.blocked_devices
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)));

DROP POLICY IF EXISTS "Admin modify blocked_phones" ON public.blocked_phones;
CREATE POLICY "Admin insert blocked_phones" ON public.blocked_phones
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('customers'::text, 'edit'::text)));
CREATE POLICY "Admin update blocked_phones" ON public.blocked_phones
  FOR UPDATE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('customers'::text, 'edit'::text)))
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('customers'::text, 'edit'::text)));
CREATE POLICY "Admin delete blocked_phones" ON public.blocked_phones
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('orders'::text, 'edit'::text)) OR (SELECT private.has_staff_permission('customers'::text, 'edit'::text)));
