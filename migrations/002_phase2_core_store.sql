-- ==========================================================
-- MIGRATION 002: Phase 2 Core Store
-- Attributes, Shipping Zones, Stock Ledger, Variant Matrix & Category Tree
-- ==========================================================

-- 1. Create Product Attributes Table
CREATE TABLE IF NOT EXISTS product_attributes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL DEFAULT 'button', -- 'button' | 'color' | 'select' | 'radio'
  values JSONB DEFAULT '[]'::jsonb, -- array of { id, label, value, colorCode }
  is_active BOOLEAN DEFAULT true,
  display_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attributes_slug ON product_attributes(slug);

-- 2. Create Shipping Zones Table (Bangladesh Localized)
CREATE TABLE IF NOT EXISTS shipping_zones (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  rate NUMERIC(10, 2) NOT NULL DEFAULT 60,
  free_shipping_threshold NUMERIC(10, 2) DEFAULT 0,
  estimated_delivery_days TEXT DEFAULT '1-2 Days',
  cod_available BOOLEAN DEFAULT true,
  extra_kg_rate NUMERIC(10, 2) DEFAULT 20,
  districts JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT true,
  display_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shipping_zones_code ON shipping_zones(code);

-- 3. Create Stock Movements Ledger Table
CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  variant_id TEXT,
  variant_title TEXT,
  change_qty INT NOT NULL,
  balance_qty INT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  staff_name TEXT DEFAULT 'System',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_prod ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON stock_movements(created_at DESC);

-- 4. Extend Categories Table with Hierarchy & Banner
ALTER TABLE categories ADD COLUMN IF NOT EXISTS parent_id TEXT;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS banner_url TEXT;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS seo_title TEXT;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS seo_description TEXT;
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories(parent_id);

-- 5. Extend Products Table with Advanced Catalog Fields
ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(6, 3) DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS dimensions JSONB DEFAULT '{"length":0,"width":0,"height":0}'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS track_stock BOOLEAN DEFAULT true;
ALTER TABLE products ADD COLUMN IF NOT EXISTS allow_backorder BOOLEAN DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS variants JSONB DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS attributes JSONB DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS related_product_ids JSONB DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS upsell_product_ids JSONB DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS product_status TEXT DEFAULT 'active';

-- Enable Row Level Security (RLS)
ALTER TABLE product_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;

-- Allow public read access for active attributes and shipping zones
CREATE POLICY "Public read active product_attributes" ON product_attributes FOR SELECT USING (is_active = true);
CREATE POLICY "Public read active shipping_zones" ON shipping_zones FOR SELECT USING (is_active = true);
