# UniqDrop — Modern E-Commerce Platform for Bangladesh 🛍️

[![Production Status](https://img.shields.io/badge/status-production--ready-emerald.svg)](https://uniqdrop.shop)
[![Tech Stack](https://img.shields.io/badge/stack-React%2019%20%7C%20Express%205%20%7C%20Supabase%20Postgres-blue.svg)](https://uniqdrop.shop)
[![License](https://img.shields.io/badge/license-MIT-slate.svg)](LICENSE)

**UniqDrop** is a high-performance, full-stack e-commerce web application tailored specifically for the Bangladesh retail market. Built on modern web standards with React 19, Express 5, Vite 6, and Supabase PostgreSQL.

---

## 🏗️ Architecture Overview

The application is architected as a cohesive TypeScript full-stack repository:

```
uniqdrop/
├── migrations/             # Production PostgreSQL database migrations (001 - 013)
├── public/                 # Static brand assets, courier/payment logos, favicon, sitemap.xml, robots.txt
├── scripts/                # Automated tasks (sitemap generator, Supabase database test/migration scripts)
├── src/                    # React 19 Frontend
│   ├── components/
│   │   ├── admin/          # Full admin dashboard & management suites
│   │   ├── auth/           # Login, registration, password recovery
│   │   ├── cart/           # Floating cart drawer & cart page
│   │   ├── checkout/       # Multi-step checkout with instant MFS verification & COD
│   │   ├── common/         # Tracking scripts, rich media player, invoices, toasts
│   │   ├── customer/       # Customer dashboard, order history, profile
│   │   ├── header/         # Top notification bar, navbar, search bar, mobile navigation
│   │   ├── home/           # Hero slider, flash sales, category grid, reviews
│   │   └── product/        # Product detail page, product cards, shop catalog
│   ├── context/            # ShopContext (Single-endpoint bootstrap, memoized state, Realtime sync)
│   ├── services/           # SMS & notification dispatch services
│   ├── types/              # Comprehensive TypeScript interfaces & types
│   ├── utils/              # Tracking (GA4/GTM/Meta Pixel), slug generation, image CDN, discount calculation
│   ├── App.tsx             # Root router with deep link preservation & floating widgets
│   └── main.tsx            # React entry point with HelmetProvider
├── server.ts               # Express 5 REST API & SSR server (bundled to dist/server.cjs via esbuild)
├── index.html              # HTML shell with dynamic SEO tags & mobile viewports
├── package.json            # Root scripts & dependencies
├── vite.config.ts          # Vite 6 configuration with Rollup chunking
└── tsconfig.json           # Modern TypeScript configuration
```

---

## 🚀 Core Features

### 🛒 Storefront & Checkout
- **Instant Checkout Flow**: Streamlined one-page checkout optimized for mobile and desktop conversions.
- **Dynamic Delivery Charges**: Automated rates for Inside Dhaka (৳60), Outside Dhaka (৳120), and Suburbs.
- **Bangladeshi Payment Gateways**:
  - **bKash**: Personal Send Money with TrxID validation and official Tokenized PGW.
  - **Nagad**: Personal Send Money and Direct API Merchant PGW with encrypted key pairs.
  - **DBBL Rocket**: Mobile Banking manual transfer with check-digit support.
  - **SSLCommerz**: Multi-channel gateway for Visa/Mastercard/Amex cards and internet banking.
  - **Cash on Delivery (COD)**: Optional advance delivery fee requirement.
- **Coupon & Discounts Engine**: Percentage, fixed, or free-shipping vouchers applicable storewide, to specific categories, or to specific products.

### 🚚 Courier Logistics Integration
- **Automated Parcel Booking**: Direct API integration with:
  - **Steadfast Courier**: Live parcel booking, consignment generation, and webhook tracking sync.
  - **Pathao Courier (Aladdin API)**: OAuth token issuance and parcel creation.
  - **RedX Logistics**: Real-time parcel booking.
  - **CarryBee**: Automated order dispatch.
- **Graceful Fallback**: Automatic simulated tracking code generation if external courier API credentials are missing or unreachable.
- **Order Tracking Portal**: Real-time tracking history page with timeline visualization.

### 📊 Analytics, Tracking & SEO
- **Unified Analytics**: Configured dynamically via Admin Panel (`settings.trackingSettings`):
  - Google Analytics 4 (GA4) with custom e-commerce events (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`).
  - Google Tag Manager (GTM).
  - Meta Pixel with client-side tracking (`ViewContent`, `AddToCart`, `InitiateCheckout`, `Purchase`).
- **Server-Side Meta Conversions API (CAPI)**: Direct backend dispatch for `Purchase` events with SHA-256 hashed customer data (`em`, `ph`, `ct`) and event deduplication (`event_id: purchase_${order.id}`).
- **Dynamic SEO**: Server-side OpenGraph (`og:title`, `og:image`, `og:description`) and canonical `<title>` tags for products, categories, and policies.
- **Automated Sitemap Generator**: Dynamic XML sitemap generation at build time (`public/sitemap.xml`).

### 🛡️ Admin Panel & Security
- **Official Admin URL**: Strictly accessible at `/uniqdrop-admin`.
- **Cryptographic Security**:
  - PBKDF2 password hashing with per-user cryptographic salts.
  - HMAC-SHA256 signed admin session tokens (`ADMIN_SECRET_KEY`) with timing-safe validation.
  - Centralized API Security Gate protecting all administrative endpoints.
- **Warehouse & Pickup Origin**: Configurable sender name, phone, and pickup address for shipping manifests.
- **Fraud Radar**: Duplicate order detection within 48 hours, blacklisted phone radar, and past cancellation risk warnings.
- **Real-Time Database Sync**: Supabase PostgreSQL database sync with lightweight public storefront bootstrap (`GET /api/storefront/init`).

---

## 🛠️ Getting Started

### Prerequisites
- **Node.js**: v20 or higher
- **npm**: v10 or higher
- **Supabase Account**: Free PostgreSQL database at [supabase.com](https://supabase.com)

### 1. Clone & Install
```bash
git clone https://github.com/myself-robiul/uniqdrop.git
cd uniqdrop
npm install
```

### 2. Environment Configuration
Create a `.env` file from `.env.example`:
```bash
cp .env.example .env
```
Fill in your credentials:
```env
PORT=3000
APP_URL=https://uniqdrop.shop
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
ADMIN_USERNAME=uniqdrop
ADMIN_PASSWORD=your_secure_admin_password
ADMIN_SECRET_KEY=your_64_char_cryptographic_secret
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
```

### 3. Database Migrations
Apply the migrations located in `./migrations` to your Supabase PostgreSQL database:
- `001_initial_schema.sql` through `013_schema_alignment_and_brands.sql`

### 4. Development Server
Run frontend (Vite) and backend (Express) concurrently:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the storefront, or [http://localhost:3000/uniqdrop-admin](http://localhost:3000/uniqdrop-admin) for the admin portal.

### 5. Production Build
```bash
npm run build
```
This runs:
1. `scripts/generateSitemap.ts` — Generates fresh `public/sitemap.xml`
2. `vite build` — Compiles and minifies frontend assets to `dist/`
3. `esbuild server.ts` — Bundles the Node.js server into `dist/server.cjs`

To start the production server:
```bash
npm start
```

---

## 🧪 Testing & Code Quality

```bash
# Type check all TypeScript files (Frontend + Server)
npm run lint

# Build production bundle
npm run build
```

---

## 📄 License
This project is private and proprietary to **UniqDrop Bangladesh**. All rights reserved.
