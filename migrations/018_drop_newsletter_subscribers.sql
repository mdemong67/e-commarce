-- ============================================================================
-- Migration 018: Remove unused Newsletter Subscribers feature & table
-- ============================================================================
-- Note: DROP TABLE ... CASCADE automatically removes dependent indexes and RLS policies,
-- and IF EXISTS prevents ERROR 42P01 when the table was never created or already dropped.

DROP TABLE IF EXISTS public.newsletter_subscribers CASCADE;
