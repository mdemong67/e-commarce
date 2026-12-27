-- Migration 022: Brands & Attributes Persistence Alignment
-- Adds website and description columns to public.brands and seeds initial brands if absent.

ALTER TABLE public.brands
  ADD COLUMN IF NOT EXISTS website TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT;

INSERT INTO public.brands (id, name, origin, is_official, is_deleted)
VALUES
  ('b-apple', 'Apple', 'USA', true, false),
  ('b-samsung', 'Samsung', 'South Korea', true, false),
  ('b-xiaomi', 'Xiaomi', 'China', true, false),
  ('b-anker', 'Anker', 'USA', true, false),
  ('b-baseus', 'Baseus', 'China', true, false),
  ('b-sony', 'Sony', 'Japan', true, false),
  ('b-uniqdrop', 'UniqDrop Original', 'Bangladesh', true, false)
ON CONFLICT (id) DO NOTHING;
