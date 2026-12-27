-- Migration 019: Live Database Audit Fixes
-- Idempotent migration capturing the audit fixes + remaining DDL cleanups
-- (Run in Supabase Dashboard SQL Editor if MCP confirmation prompts cancelled DROP statements)

-- 1. Ensure newly created categories default to featured=true (also synced in live DB)
ALTER TABLE public.categories
  ALTER COLUMN is_featured SET DEFAULT true;

-- 2. Remove duplicate phone index on public.orders (keep idx_orders_customer_phone)
DROP INDEX IF EXISTS public.idx_orders_phone;

-- 3. Eliminate multiple permissive SELECT policy warning on public.welcome_popups
DROP POLICY IF EXISTS "Public Read Active Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Manage Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Public Read Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Insert Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Update Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Delete Welcome Popup" ON public.welcome_popups;

CREATE POLICY "Public Read Welcome Popup"
  ON public.welcome_popups
  FOR SELECT
  TO public
  USING (is_enabled = true OR (select public.is_admin()));

CREATE POLICY "Admin Insert Welcome Popup"
  ON public.welcome_popups
  FOR INSERT
  TO public
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "Admin Update Welcome Popup"
  ON public.welcome_popups
  FOR UPDATE
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "Admin Delete Welcome Popup"
  ON public.welcome_popups
  FOR DELETE
  TO public
  USING ((select public.is_admin()));
