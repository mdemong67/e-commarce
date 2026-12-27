-- Migration 021: Add seo_keywords column to public.products
-- Aligns public.products schema with Admin Product Form SEO Keywords & Tags field.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS seo_keywords JSONB DEFAULT '[]'::jsonb;
