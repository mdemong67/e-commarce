-- Migration 025: Store Settings Security Hardening (BI-03)
-- Revoke direct table privileges from anon/authenticated/public on public.store_settings
-- so PostgREST clients cannot TRUNCATE (which bypasses RLS) or read secret columns directly.
-- All backend access uses service_role via Express APIs.

REVOKE ALL ON TABLE public.store_settings FROM PUBLIC;
REVOKE ALL ON TABLE public.store_settings FROM anon;
REVOKE ALL ON TABLE public.store_settings FROM authenticated;

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings FORCE ROW LEVEL SECURITY;
