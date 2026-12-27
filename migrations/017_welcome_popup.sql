-- ============================================================================
-- Migration 017: Welcome Popup & Promotional Modal Engine
-- Features:
--   1. public.welcome_popups table (stores active popup configuration, rules, and versions)
--   2. Strict Row-Level Security:
--      - Public/anon users can ONLY read the active popup if enabled (is_enabled = true)
--      - Admin has full CRUD privileges to configure, disable, preview, and update versions
--   3. Supabase Storage bucket 'welcome-popups' with 5MB limit and strict image mime-type validation
--   4. Seed default 'offer_card' popup matching UniqDrop's clean, modern aesthetic
-- ============================================================================

-- 1. Create public.welcome_popups table
CREATE TABLE IF NOT EXISTS public.welcome_popups (
  id TEXT PRIMARY KEY DEFAULT 'default',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  popup_type TEXT NOT NULL DEFAULT 'offer_card' CHECK (popup_type IN ('offer_card', 'banner_image', 'notice_image', 'custom')),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for instant lookup of active popup
CREATE INDEX IF NOT EXISTS idx_welcome_popups_is_enabled ON public.welcome_popups(is_enabled);

-- 2. Row Level Security
ALTER TABLE public.welcome_popups ENABLE ROW LEVEL SECURITY;

-- Allow public / anon read when popup is enabled, and admin read in all states
DROP POLICY IF EXISTS "Public Read Active Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Public Read Welcome Popup" ON public.welcome_popups;
CREATE POLICY "Public Read Welcome Popup"
  ON public.welcome_popups
  FOR SELECT
  TO public
  USING (is_enabled = true OR (select public.is_admin()));

-- Allow authenticated admin write access without overlapping SELECT evaluation
DROP POLICY IF EXISTS "Admin Manage Welcome Popup" ON public.welcome_popups;
DROP POLICY IF EXISTS "Admin Insert Welcome Popup" ON public.welcome_popups;
CREATE POLICY "Admin Insert Welcome Popup"
  ON public.welcome_popups
  FOR INSERT
  TO public
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Update Welcome Popup" ON public.welcome_popups;
CREATE POLICY "Admin Update Welcome Popup"
  ON public.welcome_popups
  FOR UPDATE
  TO public
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "Admin Delete Welcome Popup" ON public.welcome_popups;
CREATE POLICY "Admin Delete Welcome Popup"
  ON public.welcome_popups
  FOR DELETE
  TO public
  USING ((select public.is_admin()));

-- 3. Storage bucket for welcome popup assets (5MB limit, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'welcome-popups',
  'welcome-popups',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];

-- Storage bucket access policies
DROP POLICY IF EXISTS "Public Read Welcome Popup Images" ON storage.objects;
CREATE POLICY "Public Read Welcome Popup Images"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'welcome-popups');

DROP POLICY IF EXISTS "Admin Upload Welcome Popup Images" ON storage.objects;
CREATE POLICY "Admin Upload Welcome Popup Images"
  ON storage.objects
  FOR INSERT
  TO public
  WITH CHECK (bucket_id = 'welcome-popups' AND (select public.is_admin()));

DROP POLICY IF EXISTS "Admin Update Welcome Popup Images" ON storage.objects;
CREATE POLICY "Admin Update Welcome Popup Images"
  ON storage.objects
  FOR UPDATE
  TO public
  USING (bucket_id = 'welcome-popups' AND (select public.is_admin()))
  WITH CHECK (bucket_id = 'welcome-popups' AND (select public.is_admin()));

DROP POLICY IF EXISTS "Admin Delete Welcome Popup Images" ON storage.objects;
CREATE POLICY "Admin Delete Welcome Popup Images"
  ON storage.objects
  FOR DELETE
  TO public
  USING (bucket_id = 'welcome-popups' AND (select public.is_admin()));

-- 4. Seed default sample Offer Card popup
INSERT INTO public.welcome_popups (
  id,
  is_enabled,
  popup_type,
  version,
  settings
) VALUES (
  'default',
  true,
  'offer_card',
  1,
  '{
    "icon": "gift",
    "badge": "✨ কম্বো অফার",
    "headline": "নিজের কম্বো বানান",
    "highlightText": "৳৫০০ ছাড়",
    "subtext": "যেকোনো ৫টি পণ্য একসাথে নিলেই",
    "footerNote": "পছন্দের পণ্যগুলো একসাথে নিন, বাড়তি ছাড় পান",
    "ctaText": "পণ্য বেছে নিন",
    "ctaLink": "/shop",
    "showDontShowAgain": true,
    "dontShowAgainText": "Don'\''t show again",
    "bannerImage": "",
    "bannerAlt": "Special Store Offer",
    "bannerFit": "cover",
    "bannerLink": "",
    "productGrid": [
      {
        "id": "prod-item-1",
        "image": "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=360&q=80",
        "title": "Smart Watch Ultra",
        "link": "/shop"
      },
      {
        "id": "prod-item-2",
        "image": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=360&q=80",
        "title": "Wireless Headphone",
        "link": "/shop"
      },
      {
        "id": "prod-item-3",
        "image": "https://images.unsplash.com/photo-1572569511254-d8f925fe2cbb?auto=format&fit=crop&w=360&q=80",
        "title": "Type-C Fast Cable",
        "link": "/shop"
      },
      {
        "id": "prod-item-4",
        "image": "https://images.unsplash.com/photo-1609081219090-a6d8173087ec?auto=format&fit=crop&w=360&q=80",
        "title": "Fast Charger 35W",
        "link": "/shop"
      },
      {
        "id": "prod-item-5",
        "image": "https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=360&q=80",
        "title": "Mobile Gaming Trigger",
        "link": "/shop"
      },
      {
        "id": "prod-item-6",
        "image": "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=360&q=80",
        "title": "Phone Cooler Fan",
        "link": "/shop"
      }
    ],
    "styling": {
      "accentColor": "#0160FD",
      "buttonStyle": "solid",
      "borderRadius": "2xl",
      "overlayOpacity": 60,
      "animationType": "scale-up",
      "size": "md"
    },
    "timer": {
      "durationSeconds": 8,
      "delaySeconds": 1.5,
      "showProgressBar": true
    },
    "rules": {
      "frequency": "first_visit_only",
      "hoursInterval": 24,
      "targetPages": "home_only",
      "targetDevices": "all",
      "startDate": null,
      "endDate": null
    }
  }'::jsonb
)
ON CONFLICT (id) DO UPDATE SET
  updated_at = now();
