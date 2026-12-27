-- ============================================================================
-- Migration 012: Security & RLS Hardening (Phase 1 Audit Remediation)
-- Fixes:
--   1. [SEC-03] Privilege escalation in public.is_admin() (user_metadata -> app_metadata, SECURITY INVOKER, search_path = '')
--   2. [SEC-04] Wide-open USING (true) policies on store_settings, payment_transactions, courier_consignments,
--               abandoned_checkouts, blocked_customers, newsletter_subscribers, customer_reviews, orders
--   3. [DB-04]  Supabase Advisor warnings: auth_rls_initplan, multiple_permissive_policies,
--               rls_enabled_no_policy (activity_logs, staff_members, stock_movements), duplicate_index (idx_orders_phone)
-- ============================================================================

-- 1. Harden public.is_admin() function
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE(
    ((select auth.jwt()) ->> 'role') = 'service_role'
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin',
    false
  );
$$;

-- 2. Lock down public.store_settings (remove public SELECT USING (true) leak)
DROP POLICY IF EXISTS "Public Read Settings" ON public.store_settings;
DROP POLICY IF EXISTS "Admin Read Settings" ON public.store_settings;
CREATE POLICY "Admin Read Settings"
  ON public.store_settings
  FOR SELECT
  TO public
  USING ((select public.is_admin()));

-- 3. Lock down public.payment_transactions
DROP POLICY IF EXISTS "Allow all access to payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Admin Manage Payment Transactions" ON public.payment_transactions;
CREATE POLICY "Admin Manage Payment Transactions"
  ON public.payment_transactions
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 4. Lock down public.courier_consignments
DROP POLICY IF EXISTS "Allow all access to courier_consignments" ON public.courier_consignments;
DROP POLICY IF EXISTS "Admin Manage Courier Consignments" ON public.courier_consignments;
CREATE POLICY "Admin Manage Courier Consignments"
  ON public.courier_consignments
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 5. Lock down public.abandoned_checkouts (eliminate USING (true) and multiple_permissive_policies)
DROP POLICY IF EXISTS "Admin full access abandoned_checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Public insert abandoned_checkouts" ON public.abandoned_checkouts;
DROP POLICY IF EXISTS "Admin Manage Abandoned Checkouts" ON public.abandoned_checkouts;
CREATE POLICY "Admin Manage Abandoned Checkouts"
  ON public.abandoned_checkouts
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 6. Lock down public.blocked_customers
DROP POLICY IF EXISTS "Admin full access blocked_customers" ON public.blocked_customers;
DROP POLICY IF EXISTS "Admin Manage Blocked Customers" ON public.blocked_customers;
CREATE POLICY "Admin Manage Blocked Customers"
  ON public.blocked_customers
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 7. Lock down public.newsletter_subscribers (eliminate USING (true) and multiple_permissive_policies)
DROP POLICY IF EXISTS "Allow all access to subscribers" ON public.newsletter_subscribers;
DROP POLICY IF EXISTS "Public insert subscribers" ON public.newsletter_subscribers;
DROP POLICY IF EXISTS "Admin Manage Subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Admin Manage Subscribers"
  ON public.newsletter_subscribers
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 8. Lock down public.customer_reviews (allow public SELECT of non-deleted rows, admin-only write)
DROP POLICY IF EXISTS "Allow all on customer_reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Allow public select on customer_reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Public Read Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Insert Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Update Customer Reviews" ON public.customer_reviews;
DROP POLICY IF EXISTS "Admin Delete Customer Reviews" ON public.customer_reviews;

CREATE POLICY "Public Read Customer Reviews"
  ON public.customer_reviews
  FOR SELECT
  TO public
  USING ((is_deleted IS NOT TRUE) OR (select public.is_admin()));

CREATE POLICY "Admin Insert Customer Reviews"
  ON public.customer_reviews
  FOR INSERT
  TO public
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "Admin Update Customer Reviews"
  ON public.customer_reviews
  FOR UPDATE
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "Admin Delete Customer Reviews"
  ON public.customer_reviews
  FOR DELETE
  TO public
  USING ((select public.is_admin()));

-- 9. Add explicit admin RLS policies to tables with RLS enabled but 0 policies
DROP POLICY IF EXISTS "Admin Manage Activity Logs" ON public.activity_logs;
CREATE POLICY "Admin Manage Activity Logs"
  ON public.activity_logs
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Manage Staff Members" ON public.staff_members;
CREATE POLICY "Admin Manage Staff Members"
  ON public.staff_members
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Manage Stock Movements" ON public.stock_movements;
CREATE POLICY "Admin Manage Stock Movements"
  ON public.stock_movements
  FOR ALL
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- 10. Optimize customers & orders RLS policies (wrap auth.uid() and auth.jwt() in scalar subqueries)
DROP POLICY IF EXISTS "Customer Self Read" ON public.customers;
CREATE POLICY "Customer Self Read"
  ON public.customers
  FOR SELECT
  TO public
  USING (
    id = ((select auth.uid()))::text
    OR (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND email = ((select auth.jwt()) ->> 'email')
    )
    OR (select public.is_admin())
  );

DROP POLICY IF EXISTS "Customer Self Register" ON public.customers;
CREATE POLICY "Customer Self Register"
  ON public.customers
  FOR INSERT
  TO public
  WITH CHECK (
    id = ((select auth.uid()))::text
    OR (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND email = ((select auth.jwt()) ->> 'email')
    )
    OR (select public.is_admin())
  );

DROP POLICY IF EXISTS "Customer Self Update" ON public.customers;
CREATE POLICY "Customer Self Update"
  ON public.customers
  FOR UPDATE
  TO public
  USING (
    id = ((select auth.uid()))::text
    OR (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND email = ((select auth.jwt()) ->> 'email')
    )
    OR (select public.is_admin())
  )
  WITH CHECK (
    (select public.is_admin())
    OR (NOT (status IS DISTINCT FROM 'Active'::text))
  );

DROP POLICY IF EXISTS "Customer Read Own Orders" ON public.orders;
CREATE POLICY "Customer Read Own Orders"
  ON public.orders
  FOR SELECT
  TO public
  USING (
    (
      ((select auth.jwt()) ->> 'email') IS NOT NULL
      AND customer_email = ((select auth.jwt()) ->> 'email')
    )
    OR (select public.is_admin())
  );

DROP POLICY IF EXISTS "Public Create Orders" ON public.orders;
CREATE POLICY "Public Create Orders"
  ON public.orders
  FOR INSERT
  TO public
  WITH CHECK (
    (select public.is_admin())
    OR (
      id IS NOT NULL
      AND customer_phone IS NOT NULL
      AND length(trim(customer_phone)) >= 10
      AND total_amount >= 0
    )
  );

DROP POLICY IF EXISTS "Public Submit Review" ON public.reviews;
CREATE POLICY "Public Submit Review"
  ON public.reviews
  FOR INSERT
  TO public
  WITH CHECK (
    (select public.is_admin())
    OR (
      product_id IS NOT NULL
      AND rating >= 1
      AND rating <= 5
    )
  );

-- 11. Drop duplicate index on public.orders
DROP INDEX IF EXISTS public.idx_orders_phone;
