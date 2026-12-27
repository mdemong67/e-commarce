# UniqDrop (`uniqdrop.shop`) — Project Context & Architecture Reference

> **Purpose**: Single source of truth for the UniqDrop codebase, database schema, routing architecture, admin modules, integrations, environment variables, design rules, and known issues.
> **Maintenance Rule**: Read this file before starting any task, make the smallest safe change without breaking existing features, and update this file whenever folder structure, database schema, routes, or integrations change.
> **Security Notice**: This document contains **zero secret values**. Never commit or write raw API keys, passwords, or tokens here.

---

## 1. Tech Stack

| Layer | Technology | Version / Details |
| :--- | :--- | :--- |
| **Frontend Framework** | React + TypeScript | React `^19.0.0`, TypeScript `~5.8.2`, SPA with custom URL/History state machine |
| **Build Tool** | Vite | `^6.2.0` (`@vitejs/plugin-react`, `@tailwindcss/vite`) |
| **Styling & UI** | Tailwind CSS v4 + Lucide Icons + Motion | `tailwindcss ^4.1.14`, `lucide-react ^0.546.0`, `motion ^12.23.24`, `recharts ^3.8.0` |
| **Backend Runtime** | Node.js + Express (Monolith) | `express ^4.21.2`, executed via `tsx server.ts` (`server.ts` serves both `/api/*` and Vite SPA / `dist/`) |
| **Primary Database** | Supabase PostgreSQL | PostgreSQL `17.6` (`ap-northeast-1`, project ref `wksoxypwydvoeyiazmiv`) via `@supabase/supabase-js ^2.99.3` |
| **Local Fallback / Cache** | JSON File Store | `uniqdrop_db.json` (in-memory `db` object in `server.ts` mirrored to disk and synced with Supabase) |
| **Media & Image Hosting** | Cloudinary + Multer | `cloudinary ^2.9.0`, `multer ^2.1.1` (server upload `/api/upload` + client unsigned upload utility) |
| **Email Delivery** | Nodemailer / Brevo / Resend | `nodemailer ^8.0.3` (Direct SMTP, Brevo REST API `v3/smtp/email`, or Resend REST API) |
| **SMS Gateway** | Custom HTTP Dispatcher | `src/services/smsService.ts` (AES-256-GCM encrypted credentials, supports BulkSMSBD, GreenWeb, SSL Wireless, MimSMS, Alpha SMS, Muthofun, Twilio, Custom HTTP) |
| **Deployment Target** | Render (Web Service) | Configured via `render.yaml` (`npm install && npm run build` -> `npm start` running `tsx server.ts`) |

---

## 2. Repository & Folder Structure

```text
d:\uniqdrop\
├── .agents/
│   └── AGENTS.md                  # Mandatory workspace rules (Admin URL, Typography, Auto Git Push)
├── migrations/                    # SQL migration scripts (001 through 011)
│   ├── 001_initial_schema.sql
│   ├── 002_payment_transactions.sql
│   ├── 003_courier_consignments.sql
│   ├── 004_product_variants_and_stock_movements.sql
│   ├── 005_staff_and_activity_logs.sql
│   ├── 006_abandoned_checkouts_and_fraud_blacklist.sql
│   ├── 007_add_about_page_to_store_settings.sql   # [APPLIED in Phase 2]
│   ├── 008_contact_messages.sql                   # [APPLIED in Phase 2]
│   ├── 009_expenses.sql                           # [APPLIED in Phase 2]
│   ├── 010_add_payment_trx_fields_to_orders.sql
│   ├── 011_sms_gateway_and_logs.sql               # [APPLIED in Phase 2]
│   ├── 012_security_rls_hardening.sql             # [APPLIED in Phase 1 — RLS & is_admin() hardened]
│   └── 013_schema_alignment_and_brands.sql        # [APPLIED in Phase 2 — Missing tables, columns & brands]
├── public/                        # Static assets (robots.txt, favicon.svg, payment/courier logos)
├── scripts/                       # One-off migration/test scripts (migrate-to-supabase.ts, test-supabase.ts)
├── src/                           # ACTIVE FRONTEND & SHARED SERVER LIBRARIES
│   ├── App.tsx                    # Root SPA router switching on activeTab + global floating widgets
│   ├── main.tsx                   # React 19 entry point wrapping App in ShopProvider & HelmetProvider
│   ├── index.css                  # Tailwind v4 theme tokens, fonts (Plus Jakarta Sans, Outfit), utilities
│   ├── components/
│   │   ├── about/                 # AboutUsPage.tsx
│   │   ├── account/               # AccountPage.tsx, AuthModal.tsx, ResetPasswordPage.tsx
│   │   ├── admin/                 # 28 Admin Panel modules, modals, and layout (see Section 5)
│   │   ├── cart/                  # SlideOverCart.tsx, FloatingCartBar.tsx
│   │   ├── checkout/              # CheckoutPage.tsx, OrderSuccessPage.tsx
│   │   ├── common/                # PolicyPage.tsx, QuickViewModal.tsx, Toast.tsx, ConfirmationModal.tsx, etc.
│   │   ├── contact/               # ContactPage.tsx
│   │   ├── home/                  # HeroCarousel, FlashSaleSection, CategoryGrid, TrustBar, etc.
│   │   ├── layout/                # Header, Footer, MobileBottomNav, AnnouncementBar, SearchSuggestions
│   │   ├── product/               # ProductCard, ProductDetailPage, ProductGallery, ProductReviews
│   │   ├── shop/                  # ShopPage.tsx
│   │   ├── tracking/              # OrderTrackingPage.tsx
│   │   └── wishlist/              # WishlistPage.tsx
│   ├── context/
│   │   └── ShopContext.tsx        # Central state store (~6,888 lines: products, cart, orders, auth, admin CRUD)
│   ├── data/                      # Default seed data, policy defaults, email template defaults, BD locations
│   ├── lib/
│   │   ├── supabase.ts            # Browser Supabase client (anon key, realtime subscriptions)
│   │   └── supabaseServer.ts      # Server-side Supabase data mapper & sync layer (~2,619 lines)
│   ├── services/
│   │   └── smsService.ts          # AES-256-GCM encryption + multi-provider SMS dispatcher & queue
│   ├── types/
│   │   └── index.ts               # Shared TypeScript interfaces (~1,038 lines)
│   └── utils/                     # api.ts, cloudinary.ts, imageUpload.ts, printInvoice.ts, printLabel.ts, etc.
├── server.ts                      # ACTIVE BACKEND MONOLITH (~10,841 lines: Express API, cron/queues,feeds, SPA host)
├── supabase_schema.sql            # Master consolidated SQL schema reference
├── uniqdrop_db.json               # Local JSON database cache/fallback (currently tracked in git - see Known Issues)
├── render.yaml                    # Render deployment blueprint
├── frontend/                      # [STALE DUPLICATE] 99-file older copy of src/ (not used by root build)
└── backend/                       # [LEGACY UNUSED] Old Express + Prisma + MySQL skeleton (not used in production)
```

---

## 3. Database Schema (Supabase PostgreSQL `wksoxypwydvoeyiazmiv`)

### 3.1 Live Tables in `public` Schema (19 Active Tables)

| Table Name | Primary Key | RLS Enabled | Purpose & Key Relationships |
| :--- | :--- | :---: | :--- |
| `categories` | `id` (text) | Yes | Product categories (`name`, `slug`, `image`, `icon`, `product_count`, `featured`, `parent_id`, `status`) |
| `products` | `id` (text) | Yes | Master product catalog (`name`, `slug`, `sku`, `price`, `original_price`, `cost_price`, `stock_quantity`, `category_id`, `images` JSONB, `variants` JSONB, `specifications` JSONB, `seo` JSONB, `is_flash_sale`, `status`) |
| `product_variants` | `id` (text) | Yes | Normalized variant rows (`product_id` FK -> `products.id` ON DELETE CASCADE, `sku`, `title`, `options` JSONB, `price`, `stock`, `image_url`, `status`) |
| `stock_movements` | `id` (text) | Yes (0 policies) | Inventory audit ledger (`product_id`, `variant_id`, `change_amount`, `previous_stock`, `new_stock`, `reason`, `reference_id`, `notes`) |
| `customers` | `id` (text) | Yes | Registered & guest customer profiles (`name`, `email`, `phone`, `password_hash`, `address`, `district`, `thana`, `total_orders`, `total_spent`, `status`, `notes`, `tags` JSONB, `saved_addresses` JSONB) |
| `orders` | `id` (text) | Yes | Customer orders (`customer_id` FK -> `customers.id`, `customer_name`, `customer_phone`, `customer_email`, `shipping_address` JSONB, `items` JSONB, `subtotal`, `shipping_fee`, `discount_amount`, `total_amount`, `advance_amount`, `due_amount`, `payment_method`, `payment_status`, `order_status`, `advance_payment` JSONB, `mobile_wallet_number`, `mobile_trx_id`, `tracking_id`, `courier_name`, `timeline` JSONB, `notes`, `cancel_reason`, `return_reason`, `is_deleted`) |
| `order_items` | `id` (uuid) | Yes | Normalized order line items (`order_id` FK -> `orders.id` ON DELETE CASCADE, `product_id`, `product_name`, `variant`, `quantity`, `price`, `cost_price`, `image`) |
| `payment_transactions` | `id` (text) | Yes | Payment verification & gateway ledger (`order_id` FK -> `orders.id` ON DELETE CASCADE, `customer_name`, `customer_phone`, `payment_method`, `transaction_id`, `sender_number`, `amount`, `payment_type`, `status`, `gateway_response` JSONB) |
| `courier_consignments` | `id` (text) | Yes | Courier booking & tracking records (`order_id` FK -> `orders.id` ON DELETE CASCADE, `courier_name`, `consignment_id`, `tracking_code`, `tracking_url`, `cod_amount`, `delivery_charge`, `parcel_weight`, `booking_status`, `status_history` JSONB) |
| `coupons` | `id` (text) | Yes | Discount codes (`code` UNIQUE, `discount_type`, `discount_value`, `min_order_amount`, `max_discount_amount`, `expiry_date`, `usage_limit`, `used_count`, `applicable_to`, `applicable_product_ids` JSONB, `applicable_category_ids` JSONB, `is_active`) |
| `shipping_zones` | `id` (text) | Yes | Delivery fee matrix (`name`, `region`, `districts` JSONB, `thanas` JSONB, `base_fee`, `free_shipping_min`, `estimated_days`, `cod_available`, `advance_required`, `status`) |
| `attributes` | `id` (text) | Yes | Global product attributes (`name`, `slug`, `type`, `values` JSONB, `status`) |
| `customer_reviews` | `id` (text) | Yes | Customer review gallery & ratings (`product_id`, `customer_name`, `rating`, `comment`, `image_url`, `status`, `is_featured`, `display_order`) |
| `newsletter_subscribers` | `id` (text) | Yes | Footer/popup email subscribers (`email` UNIQUE, `status`, `source`) |
| `abandoned_checkouts` | `id` (text) | Yes | Draft checkouts captured before order completion (`customer_name`, `customer_phone`, `customer_email`, `shipping_address`, `district`, `thana`, `items` JSONB, `total_amount`, `status`, `recovered_order_id`) |
| `blocked_customers` | `id` (text) | Yes | Fraud blacklist (`phone`, `email`, `ip_address`, `reason`, `blocked_by`, `is_active`) |
| `staff_members` | `id` (text) | Yes | Admin staff accounts (`name`, `email` UNIQUE, `phone`, `role`, `password_hash`, `permissions` JSONB, `status`) |
| `activity_logs` | `id` (text) | Yes | Admin audit log (`staff_id`, `staff_name`, `staff_role`, `action`, `module`, `target_id`, `details`, `ip_address`) |
| `contact_messages` | `id` (text) | Yes | Customer inquiries from `/contact` (`name`, `email`, `subject`, `message`, `status`, `replied_at`, `admin_notes`, `is_deleted`) |
| `expenses` | `id` (text) | Yes | Business operational expenses (`date`, `category`, `amount`, `note`, `payment_method`, `recorded_by`, `receipt_url`, `is_deleted`) |
| `sms_logs` | `id` (text) | Yes | SMS gateway delivery audit trail (`order_id`, `phone`, `template_key`, `message`, `status`, `provider`, `provider_response`, `http_status`, `attempts`, `metadata`) |
| `brands` | `id` (text) | Yes | Persistent brand directory (`name`, `origin`, `is_official`, `logo_url`, `is_deleted`) |
| `store_settings` | `id` (int, `1`) | Yes | Singleton store configuration row (`store_name`, `logo`, `favicon`, `contact_email`, `contact_phone`, `address`, `shipping_fee_inside_dhaka`, `shipping_fee_outside_dhaka`, `free_shipping_threshold`, `social_links` JSONB, `seo_defaults` JSONB, `hero_slides` JSONB, `promotional_banners` JSONB, `trust_badges` JSONB, `policies` JSONB, `about_page` JSONB, `payment_settings` JSONB, `courier_settings` JSONB, `marketing_settings` JSONB, `tracking_pixels` JSONB, `chat_widget` JSONB, `feature_toggles` JSONB, `admin_profile` JSONB, `admin_password`) |

### 3.2 Schema Alignment Status (Phase 2 Completed)
- All migrations (`001` through `013`) are applied in the live Supabase PostgreSQL database (`wksoxypwydvoeyiazmiv`).
- Dedicated tables `contact_messages`, `expenses`, `sms_logs`, and `brands` are active with RLS enabled.
- `store_settings.about_page`, `orders.updated_at`, `orders.customer_notes`, `customers.reset_password_token`, and `customers.reset_password_expires` are active and mapped in `supabaseServer.ts`.

### 3.3 Database Functions, Storage & Auth State
- **Database Function**: `public.is_admin()` (`SECURITY INVOKER`, `STABLE`, `sql`, `SET search_path = ''`). Checks `service_role` or `app_metadata.role = 'admin'`.
- **Supabase Storage**: `0` buckets configured (all media uploads use Cloudinary or base64 fallback).
- **Supabase Auth (`auth.users`)**: `0` users (both customer and admin authentication are handled via custom endpoints in `server.ts` (`/api/auth/admin-login`, `/api/auth/customer-login`) using `scrypt` password hashing and HMAC-SHA256 signed admin tokens).

---

## 4. Application Routes

### 4.1 Storefront Routes (`src/App.tsx` & `src/context/ShopContext.tsx`)

| URL Path | `activeTab` Value | Component Rendered | Notes |
| :--- | :--- | :--- | :--- |
| `/` | `'home'` | `HeroCarousel`, `CategoryGrid`, `FlashSaleSection`, `ProductGrid`, `CustomerReviewGallery`, `TrustBar` | Main storefront landing page |
| `/shop`, `/category/:slug` | `'shop'` | `ShopPage.tsx` | Supports `?category=`, `?search=`, `?filter=flash-sale`, `?sort=` |
| `/product/:slug` | `'product-detail'` | `ProductDetailPage.tsx` | Supports product slug or ID (`?product=` legacy query supported) |
| `/checkout` | `'checkout'` | `CheckoutPage.tsx` | Single-page BD checkout with COD, advance payment, and coupons |
| `/order-success` | `'order-success'` | `OrderSuccessPage.tsx` | Post-checkout confirmation & invoice download (`?orderId=`) |
| `/track-order` (`/tracking`) | `'tracking'` | `OrderTrackingPage.tsx` | Public order lookup by Order ID (`?id=`) and/or phone |
| `/account` | `'account'` | `AccountPage.tsx` | Customer dashboard, order history, profile & saved addresses |
| `/reset-password` | `'reset-password'` | `ResetPasswordPage.tsx` | Token-based customer password reset (`?token=&email=`) |
| `/wishlist` | `'wishlist'` | `WishlistPage.tsx` | Saved favorite products |
| `/about` | `'about'` | `AboutUsPage.tsx` | Dynamic About Us page |
| `/contact` | `'contact'` | `ContactPage.tsx` | Contact form & store support info |
| `/replacement-policy` | `'replacement-policy'` | `PolicyPage.tsx` | Replacement policy |
| `/shipping-delivery` | `'shipping-delivery'` | `PolicyPage.tsx` | Shipping & delivery policy |
| `/privacy-policy` | `'privacy-policy'` | `PolicyPage.tsx` | Privacy policy |
| `/terms-conditions` | `'terms-conditions'` | `PolicyPage.tsx` | Terms & conditions |
| `/refund-policy` | `'refund-policy'` | `PolicyPage.tsx` | Refund & return policy |
| `/uniqdrop-admin` (`/uniqdrop-admin/:subTab`) | `'admin'` | `AdminLayout.tsx` | **Exclusive Admin URL** (protected by `<AdminLoginModal />`) |

### 4.2 Public Feeds & SEO Routes (`server.ts`)
- `GET /sitemap.xml` — Dynamic XML sitemap generated from active products and categories.
- `GET /robots.txt` — Static robots file blocking `/uniqdrop-admin` and `/api/`.
- `GET /api/catalog/facebook-feed.xml` & `/feed/facebook.xml` — Meta Commerce Manager RSS/XML product feed.
- `GET /api/catalog/facebook-feed.csv` — Meta Commerce Manager CSV product feed.
- `GET /api/catalog/google-feed.xml` — Google Merchant Center XML feed.

---

## 5. Admin Panel Modules (`/uniqdrop-admin`)

Managed inside `src/components/admin/AdminLayout.tsx` (with authentication gate via `AdminLoginModal.tsx`):

| Admin Sub-Route (`subTab`) | Component | Module Responsibility |
| :--- | :--- | :--- |
| `dashboard` | `AdminDashboard.tsx` | KPIs, revenue charts, order funnel, recent orders, low stock alerts, DB sync status |
| `orders` | `OrderManager.tsx` + `OrderDetailPage.tsx` | Order processing, status pipeline, bulk actions, invoice/label printing, manual orders (`CreateManualOrderModal`), courier dispatch (`ShipOrderModal`), fraud ratio check (`CheckCourierRatioModal`) |
| `abandoned-carts` | `AbandonedCartsManager.tsx` | Real-time abandoned checkout recovery via WhatsApp/Phone call and 1-click conversion to order |
| `products` | `ProductManager.tsx` + `ProductFormPage.tsx` | Product catalog CRUD, variants, wholesale pricing, rich descriptions, SEO, CSV import/export |
| `inventory` | `InventoryManager.tsx` | Stock quantities, low-stock thresholds, manual stock adjustments, and stock movement ledger |
| `categories` | `CategoryManager.tsx` | Category hierarchy, slugs, icons, banners, featured toggles |
| `attributes` | `AttributeManager.tsx` | Global variant attributes (Color, Size, Material, Weight, etc.) |
| `brands` | `BrandManager.tsx` | Brand directory management |
| `customers` | `CustomerManager.tsx` | Customer CRM, order history, lifetime value, VIP/Blocked status, CSV import/export |
| `coupons` | `CouponManager.tsx` | Promo codes (percentage, fixed, free shipping), usage limits, product restrictions |
| `campaigns` | `CampaignManager.tsx` | Flash sale & seasonal campaign scheduler, countdown timer, product discounts |
| `Banners` (`banners`) | `BannerManager.tsx` | Homepage hero carousel slides & promotional grid banners |
| `reviews` | `ReviewImageManager.tsx` | Customer review moderation, screenshot gallery uploads, display ordering |
| `messages` | `ContactMessagesManager.tsx` | Customer inquiries from `/contact` form |
| `about` | `AboutUsManager.tsx` | CMS for `/about` page (hero, story, stats, values, team, CTA) |
| `content` | `ContentManager.tsx` | CMS for all 5 legal/policy pages, trust badges, announcement bar, social links, chat widget |
| `marketing` | `MarketingManager.tsx` | Email (SMTP/Brevo/Resend), SMS gateway configuration & templates, Telegram bot alerts, broadcast campaigns |
| `pixels` | `TrackingPixelsManager.tsx` | Meta Pixel & CAPI, Google Analytics 4, Google Tag Manager, Product Catalog feeds, Custom scripts |
| `payments` | `PaymentsManager.tsx` | COD, bKash, Nagad, SSLCommerz configuration & payment transaction verification ledger |
| `shipping` | `CourierManager.tsx` | Steadfast, Pathao, RedX, CarryBee credentials & consignment tracking ledger |
| `shipping-zones` | `ShippingZonesManager.tsx` | Bangladesh division/district/thana delivery fee rules & COD/advance rules |
| `analytics` | `AnalyticsManager.tsx` | Sales trends, product performance, geographic breakdown, profit/margin reporting |
| `expenses` | `ExpenseManager.tsx` | Operational expense tracking (Ads, Packaging, Courier, Salary, Server, etc.) |
| `staff` | `StaffManager.tsx` + `ActivityLogViewer.tsx` | Staff accounts, role/permission matrix, and admin activity audit logs |
| `settings` | `SettingsManager.tsx` | Store identity, logos, contact details, currency, maintenance mode, global defaults |
| `profile` | `AdminProfileManager.tsx` | Admin profile details, avatar, username & password management |
| `system` | `SystemManager.tsx` | Database health diagnostics, manual Supabase sync, cache clear, JSON DB export/import |
| `setup-guide` | `AdminSetupGuide.tsx` | Interactive onboarding & store setup checklist |

---

## 6. External Integrations & Implementation Status

| Integration | Files Involved | Current Status |
| :--- | :--- | :--- |
| **Supabase (DB & Realtime)** | `src/lib/supabase.ts`, `src/lib/supabaseServer.ts`, `server.ts` | **Active** — Server uses `SUPABASE_SERVICE_ROLE_KEY` for bidirectional sync; browser uses `VITE_SUPABASE_ANON_KEY` for realtime table change notifications. |
| **Cloudinary (Media CDN)** | `server.ts` (`/api/upload`), `src/utils/imageUpload.ts`, `src/utils/cloudinary.ts` | **Active** — Server-side signed uploads via `/api/upload` (fallback to client unsigned preset or base64 data URI). |
| **Steadfast Courier** | `server.ts` (`/api/couriers/*`), `CourierManager.tsx`, `ShipOrderModal.tsx` | **Active** — Live API integration for connection test, parcel creation (`create_order`), status check (`status_by_cid`), and fraud check (`fraud_check/:phone`). |
| **Pathao / RedX / CarryBee** | `server.ts` (`lines 8518-8860`), `CourierManager.tsx` | **Partial (Mock Dispatch)** — `/api/courier/test-connection` performs live credential validation, **but `/api/couriers/send-parcel` and `bulk-send` only call Steadfast API**; for Pathao, RedX, and CarryBee, `server.ts` generates mock tracking codes (`PTH-...`, `RDX-...`, `CB-...`) without calling their parcel creation APIs. |
| **SSLCommerz Payment Gateway** | `server.ts` (`/api/payments/sslcommerz/*`), `PaymentsManager.tsx` | **Partial / Vulnerable** — Initiation (`/init`) and callbacks (`/success`, `/fail`, `/cancel`, `/ipn`) exist, but `/success` defaults `isValid = true` on validation error and `/ipn` does not call SSLCommerz validation API. |
| **bKash / Nagad / Rocket** | `PaymentsManager.tsx`, `CheckoutPage.tsx`, `server.ts` | **Manual TrxID Mode Active / Direct API Unimplemented** — Advance payment TrxID submission works for COD advance; full wallet payment on checkout drops `mobileWalletNumber`/`mobileTrxId` (`CheckoutPage.tsx:572`); direct tokenized API mode (`mode: 'api'`) has config fields in UI but no backend checkout routes. Rocket has no config tab in `PaymentsManager.tsx`. |
| **Email (SMTP / Brevo / Resend)** | `server.ts` (`dispatchEmailViaProvider`, `queueEmail`), `MarketingManager.tsx` | **Active** — Supports Direct SMTP (`nodemailer`), Brevo REST API, and Resend REST API with 9 transactional templates, queue retries, and AES-256-GCM encrypted credentials. |
| **SMS Gateway (BulkSMSBD & Custom)** | `src/services/smsService.ts`, `src/utils/smsClientUtils.ts`, `MarketingManager.tsx` | **Active (with Preset Bug)** — Supports multi-provider HTTP GET/POST, AES-256-GCM key encryption, rate limiting, and retry queues. Note: `smsClientUtils.ts` sets BulkSMSBD `expectedValue: '200'` instead of `'202'`, causing false failure statuses. |
| **Telegram Bot Alerts** | `server.ts` (`sendTelegramOrderAlert`), `MarketingManager.tsx` | **Active** — Sends rich HTML order notifications and daily summary reports via `api.telegram.org`. |
| **Meta Pixel, CAPI & GA4/GTM** | `TrackingPixelsManager.tsx`, `src/App.tsx`, `index.html`, `server.ts` | **Incomplete** — `index.html` hardcodes GA4 (`G-LR9305B3KH`); `App.tsx` only fires `window.gtag(' page_view')`. Storefront never injects configured `metaPixel`, `googleTagManager`, `customScripts`, or `cookieConsent` from `settings.trackingPixels`, and checkout never fires live Meta Pixel or CAPI `Purchase` events (only `/api/tracking/test-event` exists). |

---

## 7. Environment Variable Names (No Secrets)

### 7.1 Server-Side Environment Variables (`server.ts`, `src/lib/supabaseServer.ts`, `src/services/smsService.ts`)
- `NODE_ENV` — Runtime environment (`development` | `production`)
- `PORT` — Express HTTP port (defaults to `3000` locally, `10000` on Render)
- `APP_URL` — Public canonical base URL (e.g., `https://uniqdrop.shop`)
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role secret key (bypasses RLS on server)
- `SUPABASE_ANON_KEY` — Server fallback anon key
- `ADMIN_USERNAME` — Fallback store owner admin username
- `ADMIN_PASSWORD` — Fallback store owner admin password
- `ENCRYPTION_KEY` — 32-byte key for AES-256-GCM encryption of SMTP/SMS credentials
- `SMS_ENCRYPTION_KEY` — Optional dedicated override key for SMS credential encryption
- `JWT_SECRET` — Secret key for signing tokens / fallback encryption key
- `CLOUDINARY_CLOUD_NAME` — Cloudinary cloud name
- `CLOUDINARY_API_KEY` — Cloudinary API key
- `CLOUDINARY_API_SECRET` — Cloudinary API secret
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME` — Optional env fallbacks for SMTP

### 7.2 Client-Side Vite Environment Variables (`import.meta.env.*`)
- `VITE_API_URL` — Optional backend API base URL override (`src/utils/api.ts`)
- `VITE_SUPABASE_URL` — Public Supabase project URL (`src/lib/supabase.ts`)
- `VITE_SUPABASE_ANON_KEY` — Public Supabase anonymous key (`src/lib/supabase.ts`)
- `VITE_CLOUDINARY_CLOUD_NAME` — Optional client-side Cloudinary cloud name (`src/utils/imageUpload.ts`)
- `VITE_CLOUDINARY_UPLOAD_PRESET` — Optional client-side unsigned upload preset (`src/utils/imageUpload.ts`)

---

## 8. Workspace Design & Behavioral Rules (`.agents/AGENTS.md`)

1. **Single Official Admin URL (`/uniqdrop-admin`)**:
   - `/uniqdrop-admin` is the sole, exclusive entry URL for the Admin Panel. No query parameter aliases (`?admin=true`) are permitted.
   - Accessing `/uniqdrop-admin` MUST always set and preserve `activeTab` as `'admin'`.
   - Security and authentication are strictly handled inside `<AdminLayout />` via `<AdminLoginModal />`.
   - Never add startup `useEffect` hooks or route guards in `ShopContext` or `App` that force-redirect unauthenticated users visiting `/uniqdrop-admin` back to `/`.
2. **Typography & Font Weight Rule**:
   - **NEVER use `font-weight: 900` or Tailwind class `font-black`** anywhere in the application unless explicitly requested by the user.
   - Use `font-bold` (700) or `font-extrabold` (800) for strong emphasis, and `font-medium` (500) / `font-semibold` (600) for standard UI elements.
3. **Preserve Navigation & Feature Contracts**:
   - Ensure all storefront navigation tabs (`home`, `shop`, `product-detail`, `checkout`, `order-success`, `tracking`, `account`, `about`, `admin`, etc.) retain their expected state behavior.
   - Do not alter stored user sessions or admin tokens during URL parsing.
4. **Automatic GitHub Push Rule**:
   - Whenever any approved task or modification is completed, automatically stage, commit with a descriptive message, and push to `origin main` on GitHub.

---

## 9. Summary of Known Architectural Issues (Detailed in `AUDIT_REPORT.md`)

1. **80+ Unauthenticated API Endpoints & Forgeable Admin Token**: Almost all `/api/*` and `/api/admin/*` endpoints in `server.ts` lack `verifyAdminAuth`, and `verifyAdminAuth` only checks Base64-decoded string structure (`admin:<timestamp>:<random>`) without an HMAC/JWT signature.
2. **Supabase RLS Privilege Escalation & Public Read/Write Policies**: `public.is_admin()` trusts user-editable `user_metadata.role = 'admin'`, and tables like `store_settings`, `payment_transactions`, `courier_consignments`, `abandoned_checkouts`, and `blocked_customers` have `USING (true)` policies for `public`.
3. **Secrets & Customer PII Tracked in Git**: `uniqdrop_db.json` (containing customer PII, orders, and integration tokens), `render.yaml` (Cloudinary secrets), `server.ts` / `DEPLOYMENT.md` (admin credentials), and `src/lib/supabase.ts` are tracked in Git.
4. **Infinite Stock Restoration Loop on Sync**: Mismatch between stale `uniqdrop_db.json` (`isDeleted: false`) and live Supabase (`is_deleted: true`) causes `initSupabaseDb` and `syncSupabaseToDb` to repeatedly restore stock on every boot/sync (10,630 duplicate `order_cancelled` rows in `stock_movements`).
5. **Unapplied Supabase Migrations (`007`, `008`, `009`, `011`)**: `contact_messages`, `expenses`, `sms_logs`, and `store_settings.about_page` are missing in the live database.
6. **Storefront 15-Second Polling of All 17 Endpoints [RESOLVED in Phase 4]**: Replaced with lightweight single-endpoint public bootstrap (`GET /api/storefront/init`), scoped admin data loading, 60-second polling interval, scoped Realtime events, and `useMemo` context memoization.
7. **Direct URL Navigation Bug on 8 Storefront Routes [RESOLVED in Phase 3]**: Rewrote client router and URL hydration to preserve deep links (`/contact`, `/wishlist`, `/reset-password`, policies) without unwanted home redirect.
8. **Integrations, Tracking & Courier Dispatch [RESOLVED in Phase 5]**:
   - Fixed `BulkSMSBD` HTTP 202/200 status code verification.
   - Built real queue loops in `POST /api/marketing/broadcast` for Email and SMS campaigns.
   - Created centralized `<TrackingScripts />` reading `settings.trackingSettings` with dynamic GA4, GTM, Meta Pixel, and Meta CAPI server-side dispatch with event deduplication.
   - Implemented live parcel booking for Pathao, RedX, CarryBee, and Steadfast with graceful fallback in `server.ts`.
   - Added DBBL Rocket management to `PaymentsManager.tsx`, masked Nagad Private Key, added editable Warehouse Pickup Address in `CourierManager.tsx`, added `'specific_categories'` scope in `CouponManager.tsx`, and eliminated fake metric defaults in `CheckCourierRatioModal.tsx`.
9. **Repository Cleanup & Documentation [RESOLVED in Phase 6]**:
   - Deleted stale duplicate `frontend/` and legacy `backend/` directories.
   - Removed 2,350+ lines of unreachable legacy modal dead code from `src/components/admin/ProductManager.tsx` (reduced from 2,717 to 365 lines).
   - Updated `.env.example` with complete production variables (`ADMIN_SECRET_KEY`, `APP_URL`, encryption keys, Supabase, Cloudinary, SMTP).
   - Rewrote `README.md` to accurately document the unified production architecture.
