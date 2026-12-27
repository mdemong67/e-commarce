-- Migration 029: Welcome Popup Security & RLS Hardening (WP-02, WP-04, WP-15)
-- 1. Revoke direct table privileges from PUBLIC, anon, authenticated on public.welcome_popups (blocks TRUNCATE bypass)
-- 2. Enable + FORCE Row Level Security with modern non-overlapping private.has_staff_permission() policies
-- 3. Remove image/svg+xml from public 'welcome-popups' storage bucket (prevents Stored XSS) and modernize storage policies
-- 4. Remove duplicate welcomePopup copy from store_settings.feature_toggles (public.welcome_popups is authoritative)

REVOKE ALL ON TABLE public.welcome_popups FROM PUBLIC, anon, authenticated;

ALTER TABLE public.welcome_popups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.welcome_popups FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Read Active Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Public Read Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Manage Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Insert Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Update Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Delete Welcome Popup" ON public.welcome_popups;

CREATE POLICY "Admin select welcome_popups" ON public.welcome_popups
  FOR SELECT TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'view'::text)));

CREATE POLICY "Admin insert welcome_popups" ON public.welcome_popups
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)));

CREATE POLICY "Admin update welcome_popups" ON public.welcome_popups
  FOR UPDATE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)))
  WITH CHECK ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)));

CREATE POLICY "Admin delete welcome_popups" ON public.welcome_popups
  FOR DELETE TO authenticated
  USING ((SELECT private.has_staff_permission('site_settings'::text, 'edit'::text)));

-- Remove image/svg+xml from welcome-popups public storage bucket (prevent Stored XSS)
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'welcome-popups';

-- Modernize storage.objects write policies for welcome-popups bucket
DROP POLICY IF EXISTS "Admin Upload Welcome Popup Images" ON storage.objects;
DROP POLICY IF EXISTS "Admin Update Welcome Popup Images" ON storage.objects;
DROP POLICY IF EXISTS "Admin Delete Welcome Popup Images" ON storage.objects;

CREATE POLICY "Admin Upload Welcome Popup Images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'welcome-popups'
    AND (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
  );

CREATE POLICY "Admin Update Welcome Popup Images" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'welcome-popups'
    AND (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
  )
  WITH CHECK (
    bucket_id = 'welcome-popups'
    AND (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
  );

CREATE POLICY "Admin Delete Welcome Popup Images" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'welcome-popups'
    AND (SELECT private.has_staff_permission('site_settings'::text, 'edit'::text))
  );

-- Backfill dontShowAgainHours default on existing row if absent
UPDATE public.welcome_popups
SET settings = settings || jsonb_build_object('dontShowAgainHours', 1)
WHERE id = 'default'
  AND NOT (settings ? 'dontShowAgainHours');

-- Clean duplicate welcomePopup out of store_settings.feature_toggles
UPDATE public.store_settings
SET feature_toggles = feature_toggles - 'welcomePopup'
WHERE id = 1
  AND feature_toggles IS NOT NULL
  AND feature_toggles ? 'welcomePopup';
