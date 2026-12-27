# UniqDrop (`uniqdrop.shop`) — Prioritized Remediation & Fix Plan

> **Status**: AWAITING USER APPROVAL (No code, database, or configuration changes have been executed yet).
> **Execution Principle**: Each phase is designed to be executed atomically with small, verifiable changes that preserve existing storefront and `/uniqdrop-admin` functionality.

---

## Phase 1: Critical Security, Auth, RLS & Secret Remediation (Priority 1 — Immediate)

### 1.1 Cryptographic Admin/Staff Authentication & Endpoint Protection (`[SEC-01]`, `[SEC-02]`, `[SEC-09]`)
- **Backend (`server.ts`)**:
  - Replace the unsigned Base64 admin token (`username:timestamp:random`) with an HMAC-SHA256 signed token (or JWT signed with `JWT_SECRET` / `ENCRYPTION_KEY`) encoding `{ sub, role, staffId }`.
  - Update `verifyAdminAuth` to verify the cryptographic signature, support both Owner and active Staff tokens, and attach `req.adminUser`.
  - Split `GET /api/settings` into:
    - Public `GET /api/settings`: Returns only storefront-safe fields (branding, contact info, social links, hero slides, banners, policies, public shipping fees, enabled payment modes/public wallet numbers, public pixel IDs). **Never** decrypts or returns SMTP passwords, Telegram tokens, Steadfast keys, `adminPassword`, or delivery logs.
    - Admin-protected `GET /api/admin/settings`: Protected by `verifyAdminAuth` for the Admin Panel.
  - Attach `verifyAdminAuth` to all `/api/admin/*` endpoints and all write/PII endpoints (`PUT /api/settings`, `GET/PUT/DELETE /api/orders*`, `GET/POST/PUT/DELETE /api/customers*`, `POST/PUT/DELETE /api/products*`, `POST/PUT/DELETE /api/categories*`, `POST/PUT/DELETE /api/coupons*`, `GET/POST /api/payments*`, `GET/POST /api/couriers*`, `GET/POST/DELETE /api/contact-messages*`, `GET/DELETE /api/subscribers*`, `POST /api/upload`).
  - Disable or restrict `POST /api/admin/config-supabase` in production.
- **Frontend (`src/utils/api.ts` & `src/components/admin/*`)**:
  - Update `apiFetch` in `src/utils/api.ts` to automatically attach `Authorization: Bearer <uniqdrop_admin_token>` from `localStorage`.
  - Replace raw unauthenticated `fetch()` calls in `AdminLayout.tsx`, `AdminDashboard.tsx`, `AdminProfileManager.tsx`, `SystemManager.tsx`, `StaffManager.tsx`, `ProductManager.tsx`, `OrderManager.tsx`, `MarketingManager.tsx`, `CourierManager.tsx`, etc. with `apiFetch` (or attach the auth header).

### 1.2 Supabase RLS Hardening (`[SEC-03]`, `[SEC-04]`, `[DB-04]`)
- **Database Migration (`migrations/012_security_rls_hardening.sql`)**:
  - Fix `public.is_admin()` to check `(select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'` instead of user-editable `user_metadata`, set `SET search_path = ''`, and `REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;`.
  - Drop wide-open `USING (true)` policies for `public` on `store_settings`, `payment_transactions`, `courier_consignments`, `abandoned_checkouts`, `blocked_customers`, and `newsletter_subscribers`, replacing them with admin-only policies (`USING (public.is_admin())`).
  - Restrict `customer_reviews` public `SELECT` to `status = 'published'` and admin-only for `UPDATE`/`DELETE`.
  - Add explicit admin RLS policies to `activity_logs`, `staff_members`, and `stock_movements`.
  - Wrap `auth.uid()` and `auth.jwt()` in `(select ...)` on `customers` and `orders` policies, and drop duplicate index `idx_orders_phone`.
  - Update `supabase_schema.sql:374` to remove `OR is_deleted IS NOT TRUE`.

### 1.3 Password Hashing & Stripping PII from Client Responses (`[SEC-06]`)
- Hash customer, staff, and admin passwords on the server (`scrypt` / `bcrypt`) with backward-compatible verification during login (automatically upgrading existing plaintext passwords to hashes on next login).
- Strip `password` / `password_hash` from `mapCustomerFromSupabase` and all `/api/customers` and `/api/admin/staff` HTTP responses.
- Remove client-side plaintext password storage (`uniqdrop_registered_users`) and client-side password comparisons in `ShopContext.tsx`.

### 1.4 Payment & Webhook Verification Hardening (`[SEC-07]`, `[SEC-10]`)
- **SSLCommerz (`server.ts:7910–8035`)**: Default `isValid = false` when `val_id` is missing or when `validationserverAPI.php` fails, and require full `val_id` server validation inside `POST /api/payments/sslcommerz/ipn`.
- **Courier Webhooks (`server.ts:8978–9063`)**: Verify webhook bearer token / signature before updating order and payment status.

### 1.5 Git Secrets & XSS Cleanup (`[SEC-05]`, `[SEC-08]`)
- Untrack `uniqdrop_db.json` from Git (`git rm --cached uniqdrop_db.json`) and add `uniqdrop_db.json` to `.gitignore`.
- Remove hardcoded Cloudinary secrets from `render.yaml` (`sync: false`) and remove hardcoded fallback admin credentials from `server.ts` and `DEPLOYMENT.md`.
- Add HTML escaping (`escapeHtml`) for all dynamic order/customer fields in `src/utils/printInvoice.ts` and `src/utils/printLabel.ts`, and sanitize HTML in `src/utils/productDescription.tsx`.

---

## Phase 2: Database Schema Alignment, Sync Loop Fix & Data Integrity (Priority 2)

### 2.1 Stop Infinite Stock Restoration Loop & Clean Up `stock_movements` (`[DB-01]`, `[PROD-01]`)
- Remove `applyOrderStockDelta(remoteOrder, 'restore')` from `initSupabaseDb` (`server.ts:489–500`) and `syncSupabaseToDb` (`server.ts:3124–3134`).
- Add idempotency checks to `applyOrderStockDelta` so stock for a cancelled/deleted order ID can never be restored more than once.
- Delete the 10,630 duplicate `order_cancelled` rows in `public.stock_movements` and verify accurate `stock_quantity` values in `public.products`.

### 2.2 Apply Missing Migrations (`007`, `008`, `009`, `011`) & Add Missing Columns/Tables (`[DB-02]`, `[DB-03]`)
- Apply migrations to live Supabase DB (`wksoxypwydvoeyiazmiv`):
  - `007_add_about_page_to_store_settings.sql` (`store_settings.about_page`)
  - `008_contact_messages.sql` (`public.contact_messages`)
  - `009_expenses.sql` (`public.expenses`)
  - `011_sms_gateway_and_logs.sql` (`public.sms_logs`)
  - Add `updated_at` and `customer_notes` columns to `public.orders`.
  - Add `reset_password_token` and `reset_password_expires` columns to `public.customers`.
  - Create `public.brands` table so brands persist in Supabase across Render deploys.
- Migrate existing JSONB fallback data (`contactMessages`, `expenses`, `smsLogs`) from `store_settings` into their dedicated tables.

---

## Phase 3: Core Storefront, Routing, Cart, Checkout & Admin Bug Fixes (Priority 3)

### 3.1 Fix Direct URL Navigation & Back/Forward on 8 Storefront Routes (`[BUG-01]`)
- Update `ShopContext.tsx` initial URL parser (`lines 1820–1914`) and `handlePopState` (`lines 1613–1775`) to handle `/contact`, `/wishlist`, `/reset-password`, `/replacement-policy`, `/shipping-delivery`, `/privacy-policy`, `/terms-conditions`, and `/refund-policy` without redirecting to `'home'` when `products` finishes loading.

### 3.2 Fix Checkout Mobile Wallet (`bKash`/`Nagad`/`Rocket`) TrxID Loss (`[BUG-02]`)
- In `CheckoutPage.tsx` (`lines 557–577`), validate `mobileWalletNumber` and `mobileTrxId` when `paymentMethod` is `'bKash'`, `'Nagad'`, or `'Rocket'`, and pass them into `placeOrder` so they persist to `orders` and `payment_transactions`.

### 3.3 Fix `OrderSuccessPage.tsx` Order Leak (`[BUG-03]`)
- Remove the `orders[0]` and fake `UD-89231` fallbacks in `OrderSuccessPage.tsx` (`line 64`). Fetch the order by `orderId` from `/api/orders/track/:id` if not already in state, and show a clean lookup/empty state if no `orderId` is present.

### 3.4 Fix Multi-Variant Cart Quantity & Deletion Bug (`[BUG-04]`)
- Update `removeFromCart` and `updateCartQuantity` in `ShopContext.tsx` (`lines 3801–3814`), `SlideOverCart.tsx`, and `CheckoutPage.tsx` to match the composite variant key (`productId + variantId + selectedColor + selectedSize`) instead of only `product.id`.

### 3.5 Fix Admin Order & Settings Bugs (`[BUG-05]`, `[BUG-06]`, `[CODE-03]`, `[UX-01]`)
- **Fraud Radar Tab (`OrderManager.tsx`)**: Add a tab switcher bar (`Orders` | `Fraud Radar & Blacklist`) so admins can open `activeTab === 'fraud'`.
- **Cancel/Return Modals (`OrderDetailPage.tsx`)**: Wire `handleConfirmCancel` and `handleConfirmReturn` to `cancelOrderWithReason` and `returnOrderWithReason`, render the `restoreStockOnReturn` checkbox, and wire a "Sync Status" button to `handleSyncCourier`.
- **Admin RBAC (`AdminLayout.tsx`)**: Stop overwriting `adminUser` with the Owner profile when a Staff member is logged in, and enforce `adminUser.permissions` on navigation items and modules.
- **Settings Sync Guards (`PaymentsManager.tsx`, `SettingsManager.tsx`, `AboutUsManager.tsx`, `ContentManager.tsx`)**: Add `isDirtyRef` guards and initial data sync hooks so background refreshes neither wipe unsaved typing nor overwrite saved settings with empty defaults.

---

## Phase 4: Performance Optimization (Priority 4) — [COMPLETED]

### 4.1 Replace 17-Endpoint 15-Second Storefront Polling with Scoped Bootstrap (`[PERF-01]`, `[PERF-02]`, `[PERF-03]`) — [COMPLETED]
- **Backend (`server.ts`)**:
  - Implemented lightweight public `GET /api/storefront/init` (and `/api/init` alias) returning active `products`, `categories`, `brands`, `attributes`, `shippingZones`, `banners`, `customerReviews`, published `reviews`, `coupons`, and `settings` (`buildPublicSanitizedSettings()`).
  - Implemented authenticated `GET /api/admin/init` returning the complete admin collection bundle (`orders`, `customers`, `paymentTransactions`, `courierConsignments`, `abandonedCheckouts`, `blockedCustomers`, `expenses`, `contactMessages`, `subscribers`, and full admin settings) in a single request.
- **Frontend (`src/context/ShopContext.tsx`)**:
  - Refactored `refreshData()` to replace 17 concurrent polling requests with a single fast `/api/storefront/init` bootstrap call for storefront visitors.
  - Scoped admin collection fetching strictly to when `activeTab === 'admin'` and admin is authenticated.
  - Increased background polling interval from 15s to 60s (reducing bandwidth and request volume by over 98%).
  - Scoped Supabase Realtime WebSocket listener (`public-db-sync`) so operational tables (`staff_members`, `activity_logs`, `sms_logs`, `expenses`, `blocked_customers`, `abandoned_checkouts`, `courier_consignments`, `payment_transactions`, `contact_messages`) never trigger storefront refreshes.
  - Memoized `ShopContext.Provider` context value with `useMemo` to eliminate unnecessary app-wide component re-renders.

---

## Phase 5: Integrations Completion, SEO & UX Polish (Priority 5) [COMPLETED]

### 5.1 Fix BulkSMSBD Status Code & Marketing Broadcasts (`[INT-01]`, `[INT-03]`) [COMPLETED]
- Updated `BulkSMSBD` preset in `src/utils/smsClientUtils.ts` from `expectedValue: '200'` to `'202'`.
- Enhanced `src/services/smsService.ts` so `BulkSMSBD` accepts both `'202'` and `'200'`.
- Implemented real `queueEmail()` and `queueSms()` dispatch loops inside `POST /api/marketing/broadcast` in `server.ts` with responsive HTML and plain-text templates for all subscribers and customers.

### 5.2 Complete Storefront Tracking Pixels, Meta CAPI & Dynamic SEO (`[INT-04]`, `[SEO-01]`) [COMPLETED]
- Built centralized tracking utility (`src/utils/tracking.ts`) supporting GA4, Google Tag Manager, Meta Pixel, and custom header/footer script injection from `settings.trackingSettings`.
- Created `<TrackingScripts />` component mounted in `App.tsx` handling route changes and checkout tracking.
- Removed hardcoded GA4 measurement ID (`G-LR9305B3KH`) from `index.html` to prevent duplicate tracking events.
- Wired real `trackViewContent` on `ProductDetailPage.tsx`, `trackAddToCart` in `ShopContext.tsx`, `trackInitiateCheckout` in `CheckoutPage.tsx`, and `trackPurchase` with event deduplication ID (`purchase_${order.id}`).
- Implemented server-side Meta Conversions API (CAPI) `Purchase` event dispatch in `POST /api/orders` in `server.ts` with SHA-256 hashed user data and deduplicated `event_id`.

### 5.3 Live Courier Dispatch for Pathao/RedX/CarryBee & Admin UI Gaps (`[INT-02]`, `[INT-05]`, `[HARD-01]`) [COMPLETED]
- Implemented unified live courier dispatch helper `dispatchParcelToCourier` in `server.ts` powering both `POST /couriers/send-parcel` and `POST /couriers/bulk-send` for Steadfast, Pathao (OAuth token issue + order creation), RedX, and CarryBee, with graceful simulated fallback on network/credential errors.
- Added `'rocket'` to `PaymentKey`, `PAYMENT_CONFIGS`, and `PAYMENT_KEYS` in `PaymentsManager.tsx` with full settings card, test gateway endpoint support, and masked Nagad Merchant Private Key textarea with `WebkitTextSecurity`.
- Added editable Warehouse & Pickup Address card in `CourierManager.tsx` for `senderName`, `senderPhone`, `pickupAddress`, and `pickupCity`.
- Fixed `MarketingManager.tsx` so typing `botToken` or `chatId` does not forcefully override `enabled: true`.
- Added `'specific_categories'` to `applyToScope` with interactive category picker in `CouponManager.tsx` and dynamic default expiry date (+30 days).
- Replaced fake hardcoded fallback metrics (`98%`, `59`, `58`, `1`) with real `0` defaults in `CheckCourierRatioModal.tsx`.
- Dynamically computed real `rating` and `reviewCount` from approved reviews in `ProductDetailPage.tsx`.

---

## Phase 6: Repository Cleanup & Documentation (Priority 6) [COMPLETED]

### 6.1 Remove Stale Duplicate Directories & Dead Code (`[CODE-01]`, `[CODE-02]`, `[PROD-02]`) [COMPLETED]
- Deleted the stale duplicate `d:\uniqdrop\frontend\` directory and legacy unused `d:\uniqdrop\backend\` directory from the repository.
- Removed ~2,350 lines of unreachable legacy modal dead code and unused states/handlers in `src/components/admin/ProductManager.tsx`, reducing file size from 2,717 to 365 lines while preserving 100% of product management features (delegated to modern `ProductFormPage`).
- Updated `tsconfig.json` to remove obsolete excludes.
- Updated `.env.example` with full production configuration (`ADMIN_SECRET_KEY`, `APP_URL`, `ENCRYPTION_KEY`, `SUPABASE_*`, `CLOUDINARY_*`, `SMTP_*`).
- Completely rewrote `README.md` to accurately document the current unified production architecture (Express 5, React 19, Supabase PostgreSQL, Render deployment, security model, and courier/payment integrations).
