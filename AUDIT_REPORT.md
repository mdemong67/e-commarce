# UniqDrop (`uniqdrop.shop`) — Complete Read-Only Audit Report

> **Audit Date**: November 16, 2026
> **Scope**: GitHub Repository (`myself-robiul/uniqdrop`), Backend (`server.ts`, `src/lib/*`, `src/services/*`), Live Supabase PostgreSQL Database (`wksoxypwydvoeyiazmiv`), Storefront (`src/components/*`, `src/context/ShopContext.tsx`), Admin Panel (`src/components/admin/*`), and All External Integrations.
> **Constraint Compliance**: Read-only audit. Zero code, database, or configuration changes were made. Zero secret values are printed in this report.

---

## Executive Severity Summary

| Severity | Count | Key Themes |
| :--- | :---: | :--- |
| **CRITICAL** | **14** | 80+ unauthenticated admin/PII API routes, forgeable Base64 admin token, `GET /api/settings` decrypting & leaking SMTP/Courier/Telegram keys, unauthenticated DB export/import & `.env` overwrite, Supabase RLS privilege escalation (`is_admin()`), `USING (true)` policies on sensitive tables, `uniqdrop_db.json` & live secrets committed to Git, plaintext passwords, SSLCommerz validation bypass, infinite stock restoration loop (10,630 rows), 17-endpoint storefront polling leaking all PII, direct URL navigation redirecting 8 storefront routes to `/`. |
| **HIGH** | **16** | Unapplied migrations (`007`, `008`, `009`, `011`), XSS in product descriptions & invoice/label printing, zero staff RBAC enforcement, checkout dropping bKash/Nagad/Rocket `mobileTrxId`, `OrderSuccessPage` leaking other customers' orders, cart multi-variant mutation bug, fake marketing broadcasts, mock courier dispatch for Pathao/RedX/CarryBee, BulkSMSBD preset status code mismatch (`200` vs `202`), storefront not injecting configured Meta Pixel / GTM / CAPI events. |
| **MEDIUM** | **14** | Unreachable dead code in `ProductManager` (~1,500 lines) & `OrderManager` Fraud Radar tab (~280 lines), `OrderDetailPage` cancel/return bypassing stock restoration, settings race conditions (`PaymentsManager`, `SettingsManager`, `AboutUsManager`, `ContentManager`), duplicate `frontend/` & legacy `backend/` directories, Supabase RLS performance initplans & duplicate indexes, missing `brands` table & password reset token persistence. |
| **LOW** | **8** | Hardcoded UI stats & fallback text, unrendered `Newsletter.tsx` component, hardcoded coupon expiry defaults, minor accessibility (`aria-label`) gaps, stale `README.md` documentation. |

---

## 1. Security (RLS, Exposed Keys, Auth, Validation, XSS)

### [SEC-01] CRITICAL — 80+ Admin, Write, and PII API Endpoints Have Zero Authentication (`server.ts`)
- **Location**: `d:\uniqdrop\server.ts` (lines `2959–10800`) & `d:\uniqdrop\src\utils\api.ts` (lines `1–11`)
- **Finding**: Out of ~90 API routes in `server.ts`, only 7 SMS/marketing routes attach the `verifyAdminAuth` middleware. Furthermore, `apiFetch` in `src/utils/api.ts` never sends an `Authorization` or `x-admin-token` header. Critical unauthenticated endpoints include:
  - `GET /api/settings` (`server.ts:2959–2981`): **Explicitly decrypts** AES-256-GCM `smtp.pass` and `smtp.apiKey` (`lines 2963, 2965`) and returns the full `db.settings` object — including plaintext `telegram.botToken`, `steadfast.apiKey`, `steadfast.secretKey`, `adminProfile`, `adminPassword`, and 200 `emailLogs`/`smsLogs` — to any anonymous caller.
  - `PUT /api/settings` (`server.ts:2983–3009`): Allows any anonymous caller to overwrite store settings, payment wallet numbers, and `adminPassword`.
  - `GET /api/admin/export-db` (`server.ts:6913`) & `POST /api/admin/import-db` (`server.ts:6919`): Allows any anonymous user to download or overwrite the entire database JSON.
  - `POST /api/admin/config-supabase` (`server.ts:7033–7075`): Allows any anonymous user to overwrite `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the server's `.env` file and point the server to an attacker-controlled database.
  - `GET /api/customers` (`server.ts:5889`), `POST /api/customers` (`server.ts:5893`), `PUT /api/customers/:id` (`server.ts:6024`): Leaks all customer profiles with plaintext `password` and allows unauthenticated password overwrite (`server.ts:5920`).
  - `GET/POST/PUT/DELETE /api/admin/staff` (`server.ts:6353–6450`), `PUT /api/admin/profile` (`server.ts:6490`), `POST /api/admin/change-password` (`server.ts:6564`): Completely unauthenticated staff and admin account takeover.
  - `GET/PUT/DELETE /api/orders*`, `POST/PUT/DELETE /api/products*`, `POST/PUT/DELETE /api/categories*`, `POST/PUT/DELETE /api/coupons*`, `POST /api/payments/:id/verify`, `POST /api/couriers/send-parcel`, `POST /api/upload`: All unauthenticated.
- **Exact Fix**:
  1. Split `GET /api/settings` into a public sanitized endpoint (returning only public store branding, public policies, active payment method toggles/wallet numbers, shipping fees, and public pixel IDs) and an admin-only `GET /api/admin/settings` endpoint (which still masks secrets rather than returning raw decrypted keys).
  2. Attach `verifyAdminAuth` to every `/api/admin/*` route and all write/PII endpoints (`orders`, `customers`, `products`, `categories`, `coupons`, `payments`, `couriers`, `expenses`, `contact-messages`, `upload`, etc.).
  3. Update `apiFetch` in `src/utils/api.ts` (and any raw `fetch` calls in `src/components/admin/*`) to automatically attach `Authorization: Bearer ${localStorage.getItem('uniqdrop_admin_token')}`.
  4. Remove `POST /api/admin/config-supabase` in production or restrict it strictly to authenticated Owner sessions in development.

### [SEC-02] CRITICAL — Admin Authentication Token Has No Cryptographic Signature (`server.ts`)
- **Location**: `d:\uniqdrop\server.ts` (lines `1306–1371`, `6273`, `6318`)
- **Finding**: Admin login generates a token using `Buffer.from("${username}:${Date.now()}:${Math.random()}").toString('base64')`. `verifyAdminAuth` (`server.ts:1331–1359`) merely Base64-decodes the token, splits by `:`, checks `parts.length >= 3`, checks `userIdentifier === 'admin'` (or `'uniqdrop'`), and verifies `Date.now() - tokenTime <= 7 days`. Because there is no HMAC or JWT signature, any attacker can forge a valid admin token offline via `btoa("admin:" + Date.now() + ":1")`.
- **Exact Fix**: Sign admin and staff tokens using HMAC-SHA256 (`crypto.createHmac('sha256', process.env.JWT_SECRET)`) or `jsonwebtoken` (`jwt.sign({ sub, role, staffId }, process.env.JWT_SECRET, { expiresIn: '7d' })`), and verify the cryptographic signature inside `verifyAdminAuth`.

### [SEC-03] CRITICAL — Supabase RLS Privilege Escalation via `public.is_admin()` (`supabase_schema.sql` & Live DB)
- **Location**: Live Supabase DB function `public.is_admin()` & `d:\uniqdrop\supabase_schema.sql` (lines `235–256`)
- **Finding**:
  1. `public.is_admin()` returns `TRUE` when `(auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'`. In Supabase Auth, `user_metadata` is modifiable by any end user via `supabase.auth.signUp({ options: { data: { role: 'admin' } } })` or `supabase.auth.updateUser()` using the public `VITE_SUPABASE_ANON_KEY`. Any user can grant themselves full admin RLS privileges across the entire database.
  2. It also checks `EXISTS (SELECT 1 FROM public.customers WHERE email = (auth.jwt() ->> 'email') AND status = 'Admin')`.
  3. Flagged by Supabase Security Advisor for `function_search_path_mutable` (missing `SET search_path = ''`) and `anon_security_definer_function_executable` (`PUBLIC`/`anon` can execute it).
- **Exact Fix**:
  1. Replace `user_metadata` with `app_metadata` (`(select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'`), which can only be set by the `service_role` key.
  2. Add `SET search_path = ''` to `public.is_admin()` and `REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;`.

### [SEC-04] CRITICAL — Wide-Open `USING (true)` RLS Policies on Sensitive Tables in Live Supabase DB
- **Location**: Live Supabase DB (`pg_policies`) & `d:\uniqdrop\migrations\002_payment_transactions.sql`, `003_courier_consignments.sql`, `006_abandoned_checkouts_and_fraud_blacklist.sql`, `supabase_schema.sql`
- **Finding**: Using the public `VITE_SUPABASE_ANON_KEY`, any anonymous client querying Supabase PostgREST directly has:
  - **Full `SELECT` access to `public.store_settings`** via policy `"Public Read Settings"` (`USING (true)`), exposing `marketing_settings` (Telegram bot token, SMTP credentials, SMS/email logs), `courier_settings` (Steadfast API & Secret keys), `payment_settings`, and `admin_password`.
  - **Full `ALL` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) access** to:
    - `public.payment_transactions` (`"Allow all access to payment_transactions"`, `USING (true) WITH CHECK (true)`)
    - `public.courier_consignments` (`"Allow all access to courier_consignments"`, `USING (true) WITH CHECK (true)`)
    - `public.abandoned_checkouts` (`"Admin full access abandoned_checkouts"`, `USING (true)`)
    - `public.blocked_customers` (`"Admin full access blocked_customers"`, `USING (true)`)
    - `public.newsletter_subscribers` (`"Allow all access to subscribers"`, `USING (true)`)
    - `public.customer_reviews` (`"Allow all on customer_reviews"`, `USING (true) WITH CHECK (true)`)
  - Additionally, `supabase_schema.sql:374` contains `OR is_deleted IS NOT TRUE` on `orders` `"Customer Read Own Orders"`, which if executed would expose all customer orders publicly.
- **Exact Fix**:
  1. Drop all `USING (true)` policies on `store_settings`, `payment_transactions`, `courier_consignments`, `abandoned_checkouts`, `blocked_customers`, and `newsletter_subscribers`. Since the Express backend (`server.ts`) uses `SUPABASE_SERVICE_ROLE_KEY` (which bypasses RLS), restrict these tables to `public.is_admin()` (with fixed `app_metadata`).
  2. For `customer_reviews`, allow `SELECT` for `public` only where `status = 'published'`, and restrict `INSERT`/`UPDATE`/`DELETE` to admin/server.
  3. Remove `OR is_deleted IS NOT TRUE` from `supabase_schema.sql:374`.

### [SEC-05] CRITICAL — Live Secrets, Admin Credentials, and 560 KB Customer/Order Database Committed to Git
- **Location**:
  - `d:\uniqdrop\uniqdrop_db.json` (tracked in Git)
  - `d:\uniqdrop\render.yaml` (lines `32–36`)
  - `d:\uniqdrop\server.ts` (lines `139–140`, `6232–6233`, `6598`)
  - `d:\uniqdrop\DEPLOYMENT.md` (line `40`)
  - `d:\uniqdrop\src\lib\supabase.ts` (lines `6, 10`)
  - `d:\uniqdrop\src\services\smsService.ts` (line `12`)
- **Finding**:
  1. `uniqdrop_db.json` is tracked in Git and pushed to GitHub. It contains 58 real customer orders (names, phones, addresses), 9 customer records, and live integration keys (Telegram bot token, Steadfast API/Secret keys, encrypted SMTP pass).
  2. `render.yaml:32–36` hardcodes live `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
  3. `server.ts:139–140, 6232–6233, 6598` and `DEPLOYMENT.md:40` hardcode the live production `ADMIN_USERNAME` and `ADMIN_PASSWORD` as fallback literals.
  4. `src/services/smsService.ts:12` falls back to a hardcoded encryption key `'uniqdrop-sms-encryption-key-32b-secret!'`.
- **Exact Fix**:
  1. Add `uniqdrop_db.json` to `.gitignore` and remove it from Git tracking (`git rm --cached uniqdrop_db.json`).
  2. Replace hardcoded Cloudinary credentials in `render.yaml` with `sync: false` (configured in Render Dashboard Environment).
  3. Remove hardcoded production admin credentials from `server.ts` and `DEPLOYMENT.md`; require `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ENCRYPTION_KEY`, and `JWT_SECRET` from environment variables.
  4. Rotate all exposed credentials (Cloudinary API Secret, Steadfast API/Secret keys, Telegram Bot Token, SMTP password, Admin password).

### [SEC-06] CRITICAL — Plaintext Passwords for Customers, Staff, and Admin (Plus Browser `localStorage` Caching)
- **Location**: `d:\uniqdrop\server.ts` (lines `5920`, `6270`, `6304`, `6579`, `6601`), `d:\uniqdrop\src\lib\supabaseServer.ts` (line `601`), `d:\uniqdrop\src\context\ShopContext.tsx` (lines `4147`, `4192`, `4415`), `d:\uniqdrop\src\components\admin\CustomerManager.tsx` (lines `131, 163, 193, 258`)
- **Finding**:
  - Despite the DB column being named `password_hash` in `customers` and `staff_members`, passwords are stored and compared in **plaintext**.
  - `supabaseServer.ts:601` maps `row.password_hash` onto `customer.password` and sends it to the frontend, where `ShopContext.tsx` stores it in `localStorage` (`uniqdrop_customers` and `uniqdrop_registered_users`).
- **Exact Fix**:
  1. Hash all customer, staff, and admin passwords on the server using `crypto.scrypt` or `bcryptjs` before storing in `password_hash` / `admin_password`.
  2. Never return `password` or `password_hash` in any API response (`mapCustomerFromSupabase` should strip `password` before sending to clients, keeping a server-only helper for login verification).
  3. Remove client-side password comparisons in `ShopContext.tsx:4147, 4192, 4415` and authenticate strictly via server endpoints (`POST /api/auth/login`, `POST /api/auth/register`).

### [SEC-07] CRITICAL — SSLCommerz Payment Verification Bypass & Unverified IPN (`server.ts`)
- **Location**: `d:\uniqdrop\server.ts` (lines `7910–8035`)
- **Finding**:
  1. In `POST /api/payments/sslcommerz/success` (`lines 7932–7938`), if `val_id` is omitted from the POST body (`else { isValid = true; }`) or if the `fetch` call to `validationserverAPI.php` throws an error (`catch { isValid = true; }`), `isValid` defaults to `true` and marks the order as `'Paid'`!
  2. In `POST /api/payments/sslcommerz/ipn` (`lines 7995–8032`), the endpoint checks `if (status === 'VALID' || status === 'VALIDATED')` directly from `req.body` without calling SSLCommerz's `validationserverAPI.php` at all. Any attacker can mark any order as `'Paid'` by sending `POST /api/payments/sslcommerz/ipn` with `{ "tran_id": "UD-12345", "status": "VALID" }`.
- **Exact Fix**:
  1. In both `/api/payments/sslcommerz/success` and `/api/payments/sslcommerz/ipn`, require a non-empty `val_id` and verify it against SSLCommerz's `validationserverAPI.php` using the configured `storeId` and `storePassword`.
  2. Default `isValid = false` when `val_id` is missing or when the validation request fails, and verify that the validated `amount` and `currency_amount` match the order's expected amount.

### [SEC-08] HIGH — Stored & DOM XSS in Product Descriptions and Invoice/Label Printing
- **Location**:
  - `d:\uniqdrop\src\utils\productDescription.tsx` (lines `17–26`)
  - `d:\uniqdrop\src\utils\printInvoice.ts` (lines `11–170`, `405–434`)
  - `d:\uniqdrop\src\utils\printLabel.ts` (lines `57–204`, `548–577`)
- **Finding**:
  1. `productDescription.tsx` renders raw HTML via `dangerouslySetInnerHTML={{ __html: str }}` without sanitization.
  2. `printInvoice.ts` and `printLabel.ts` interpolate customer-controlled strings (`order.customerName`, `order.shippingAddress.address`, `order.customerNotes`, `order.advancePayment.trxId`) directly into raw HTML strings written via `document.write(html)`. An attacker placing an order with `<script>...</script>` or `<img src=x onerror=...>` in their address or notes executes arbitrary JavaScript in the admin's browser when the admin prints an invoice or shipping label.
- **Exact Fix**:
  1. Add an HTML-escaping helper (`escapeHtml`) in `printInvoice.ts` and `printLabel.ts` and escape all dynamic order/customer/item fields before interpolating into HTML templates.
  2. Sanitize rich HTML in `productDescription.tsx` (strip `<script>`, `<iframe>`, `<object>`, and inline `on*` event attributes, or use `dompurify`).

### [SEC-09] HIGH — Zero Staff RBAC Enforcement in Admin UI & Backend (`AdminLayout.tsx`, `StaffManager.tsx`, `server.ts`)
- **Location**: `d:\uniqdrop\src\components\admin\AdminLayout.tsx` (lines `532–576`, `1141–1342`, `2383–2541`), `d:\uniqdrop\src\components\admin\StaffManager.tsx` (lines `26–43`), `d:\uniqdrop\server.ts` (lines `1331–1359`)
- **Finding**:
  1. `StaffManager.tsx` lets the owner configure a 16-module × 5-action (`view`, `create`, `edit`, `delete`, `export`) permission matrix for staff members.
  2. However, `AdminLayout.tsx` never filters `navSections` or sub-routes by `adminUser.permissions` or `adminUser.role`. Even worse, on mount (`AdminLayout.tsx:557–575`), it fetches `/api/admin/profile` and overwrites `adminUser` in state and `localStorage` with the global Owner profile!
  3. On the backend, `verifyAdminAuth` (`server.ts:1352`) only checks if `userIdentifier === 'admin' || userIdentifier === 'uniqdrop'`, which actually **rejects** staff tokens (`staffId:timestamp:random`) on the 7 routes that use `verifyAdminAuth`, while leaving all other routes completely open.
- **Exact Fix**:
  1. Include `staffId`, `role`, and `permissions` in the signed admin JWT token.
  2. In `AdminLayout.tsx`, only fetch `/api/admin/profile` when `adminUser.role === 'Owner'`, and filter sidebar navigation items and module routes using `adminUser.permissions[module]?.view`.
  3. Add a `requirePermission(module, action)` middleware in `server.ts` to enforce staff permissions server-side.

### [SEC-10] HIGH — Unauthenticated Courier Webhooks (`server.ts`)
- **Location**: `d:\uniqdrop\server.ts` (lines `8978–9063`)
- **Finding**: `POST /api/couriers/webhook/steadfast` and `POST /api/couriers/webhook/pathao` accept status updates (`Delivered`, `Cancelled`, `Returned`) and automatically mark COD orders as `'Paid'` without verifying any `Authorization` header, webhook token, or signature.
- **Exact Fix**: Validate the `Authorization: Bearer <webhook_token>` or `X-Pathao-Signature` header against the configured courier webhook secret before processing status updates.

---

## 2. Database Design & Schema Drift (`wksoxypwydvoeyiazmiv`)

### [DB-01] CRITICAL — Infinite Stock Restoration Loop on Server Boot/Sync (10,630 Fake `order_cancelled` Rows in `stock_movements`)
- **Location**: `d:\uniqdrop\server.ts` (lines `489–500` in `initSupabaseDb` & lines `3124–3134` in `syncSupabaseToDb`), `d:\uniqdrop\uniqdrop_db.json`, Live Supabase table `public.stock_movements`
- **Finding**:
  - Live `public.stock_movements` contains **10,796 rows**, of which **10,630** are duplicate `order_cancelled` restorations (e.g., `Order UD-79014 cancelled / restored` repeated 1,170 times, `UD-10263` repeated 1,169 times).
  - **Root Cause**: `uniqdrop_db.json` (committed in Git) contains older snapshots of orders (`UD-79014`, `UD-10263`, `UD-85225`, `UD-97881`, etc.) with `isDeleted: false`. In Supabase `public.orders`, those orders have `is_deleted = true`. Every time the server starts (`initSupabaseDb`) or runs a background sync (`syncSupabaseToDb`) from the local baseline, it sees `prevOrder.isDeleted === false` and `remoteOrder.isDeleted === true`, assumes the order was "just deleted", and calls `applyOrderStockDelta(remoteOrder, 'restore')`. This increments product stock in Supabase and inserts new `order_cancelled` rows into `stock_movements` on every server restart!
- **Exact Fix**:
  1. Remove `applyOrderStockDelta` from `initSupabaseDb` (`server.ts:489–500`) and `syncSupabaseToDb` (`server.ts:3124–3134`)! Initial database loading and read-syncing from Supabase should **never** trigger stock mutations; stock mutations should only happen inside explicit order creation, cancellation, return, or deletion handlers (`POST /api/orders`, `PUT /api/orders/:id/status`, `DELETE /api/orders/:id`), with an idempotency check against `stock_movements` (`WHERE reference_id = order.id AND reason = 'order_cancelled'`).
  2. Clean up the duplicate `order_cancelled` rows in `public.stock_movements` and reconcile `products.stock_quantity`.

### [DB-02] HIGH — 4 Unapplied SQL Migrations (`007`, `008`, `009`, `011`) & Missing Columns in Live Supabase DB
- **Location**: `d:\uniqdrop\migrations\007_*.sql`, `008_*.sql`, `009_*.sql`, `011_*.sql`, `d:\uniqdrop\src\lib\supabaseServer.ts` (lines `2071–2078`, `2348–2533`)
- **Finding**:
  1. **Missing Tables in Live DB**:
     - `public.contact_messages` (`migrations/008_contact_messages.sql`)
     - `public.expenses` (`migrations/009_expenses.sql`)
     - `public.sms_logs` (`migrations/011_sms_gateway_and_logs.sql`)
     - Because these tables are missing, `supabaseServer.ts` stuffs all contact messages and expenses into `store_settings.feature_toggles` JSONB, and SMS logs into `store_settings.marketing_settings` JSONB, bloating the singleton `store_settings` row.
  2. **Missing Columns in Live DB**:
     - `public.store_settings.about_page` (`migrations/007_add_about_page_to_store_settings.sql`): Missing in DB. Every call to `saveStoreSettingsToSupabase` (`supabaseServer.ts:2071–2078`) first fails with a Postgres error (`column "about_page" of relation "store_settings" does not exist`) and then runs a second retry query without `about_page`, doubling DB write latency on every settings save.
     - `public.orders.updated_at` and `public.orders.customer_notes`: Referenced in code/migrations (`010_add_payment_trx_fields_to_orders.sql:23`), but missing on `public.orders` in live DB.
- **Exact Fix**: Apply migrations `007`, `008`, `009`, and `011` (plus `updated_at` and `customer_notes` on `public.orders`) to the live Supabase database via `apply_migration`, and migrate existing JSONB fallback records (`contactMessages`, `expenses`, `smsLogs`) into their dedicated tables.

### [DB-03] MEDIUM — Missing Persistence for `brands` and Customer Password Reset Tokens in Supabase
- **Location**: `d:\uniqdrop\server.ts` (lines `3936–3984`, `6762–6766`), `d:\uniqdrop\src\lib\supabaseServer.ts` (lines `1858–1886`)
- **Finding**:
  1. `db.brands` (`BrandManager.tsx` / `/api/admin/brands`) has no Supabase table or JSONB column mapping; brands are only saved to local `uniqdrop_db.json` and vanish on Render container redeploys.
  2. Customer password reset tokens (`customer.resetPasswordToken` and `customer.resetPasswordExpires` set in `POST /api/auth/forgot-password` at `server.ts:6762–6766`) have no columns in `public.customers` and are dropped by `saveCustomerToSupabase`, breaking password reset links whenever the server restarts or syncs from Supabase.
- **Exact Fix**:
  1. Create a `public.brands` table in Supabase (or add `reset_password_token` and `reset_password_expires` columns to `public.customers`) and map them in `supabaseServer.ts`.

### [DB-04] MEDIUM — Supabase Advisor Warnings: RLS InitPlan Re-evaluation, Overlapping Permissive Policies, Duplicate Index, and Missing Policies
- **Location**: Live Supabase DB (`public.customers`, `public.orders`, `public.abandoned_checkouts`, `public.customer_reviews`, `public.newsletter_subscribers`, `public.activity_logs`, `public.staff_members`, `public.stock_movements`)
- **Finding**:
  1. **`auth_rls_initplan` (4 policies)**: Policies on `public.customers` (`Customer Self Read`, `Customer Self Register`, `Customer Self Update`) and `public.orders` (`Customer Read Own Orders`) call `auth.uid()` and `auth.jwt()` directly instead of `(select auth.uid())` and `(select auth.jwt())`, causing PostgreSQL to re-evaluate the function on every row scan.
  2. **`multiple_permissive_policies` (15 warnings)**: `abandoned_checkouts`, `customer_reviews`, and `newsletter_subscribers` have multiple overlapping permissive policies for the same role/action.
  3. **`duplicate_index` (1 warning)**: `public.orders` has two identical indexes on `(customer_phone)`: `idx_orders_customer_phone` and `idx_orders_phone`.
  4. **`rls_enabled_no_policy` (3 notices)**: `activity_logs`, `staff_members`, and `stock_movements` have RLS enabled with 0 policies in the live DB.
- **Exact Fix**: Wrap `auth.uid()` and `auth.jwt()` in `(select ...)`, consolidate overlapping policies into single well-scoped policies per operation, drop duplicate index `idx_orders_phone`, and add explicit `public.is_admin()` policies to `activity_logs`, `staff_members`, and `stock_movements`.

---

## 3. Bugs & Broken Flows

### [BUG-01] CRITICAL — Direct URL Visits & Browser Back/Forward to 8 Storefront Routes Force-Redirect to Home (`ShopContext.tsx`)
- **Location**: `d:\uniqdrop\src\context\ShopContext.tsx` (lines `1806–1938` & `1595–1777`)
- **Finding**:
  - When a user directly opens `/contact`, `/wishlist`, `/reset-password`, `/replacement-policy`, `/shipping-delivery`, `/privacy-policy`, `/terms-conditions`, or `/refund-policy` in a browser tab (or clicks a password reset link from their email!), `activeTab` initially sets to the right tab (`lines 433–450`).
  - However, milliseconds later when `products` finishes loading (`products.length > 0`), the URL parsing `useEffect` at `ShopContext.tsx:1782–1938` runs (`if (!initialUrlParsed.current && products.length > 0)`).
  - Because its `if / else if` chain (`lines 1820–1914`) only checks `/uniqdrop-admin`, `/product/`, `/category/`, `/shop`, `/checkout`, `/order-success`, `/track-order`, `/account`, and `/about`, `tabParam` defaults to `'home'` (`line 1815`) and executes `setActiveTab('home')` (`line 1933`), kicking the user back to the homepage!
  - The exact same 8 routes are also missing from `handlePopState` (`lines 1595–1777`), breaking browser Back/Forward buttons.
- **Exact Fix**: Add `/contact`, `/wishlist`, `/reset-password`, `/replacement-policy`, `/shipping-delivery`, `/privacy-policy`, `/terms-conditions`, and `/refund-policy` to both the initial URL parser (`ShopContext.tsx:1820–1914`) and `handlePopState` (`ShopContext.tsx:1613–1775`).

### [BUG-02] HIGH — Checkout Full Mobile Wallet Payment (`bKash` / `Nagad` / `Rocket`) Discards Customer's Sender Number & TrxID (`CheckoutPage.tsx`)
- **Location**: `d:\uniqdrop\src\components\checkout\CheckoutPage.tsx` (lines `347–348`, `557–577`, `1053–1106`)
- **Finding**: When a customer selects `bKash`, `Nagad`, or `Rocket` as their primary payment method at checkout (rather than `COD` with advance), `CheckoutPage.tsx` renders input fields for `mobileWalletNumber` and `mobileTrxId` (`lines 1085–1104`). However:
  1. `handleSubmit` (`lines 557–563`) only validates `advanceTrxId` when `isAdvanceRequired && paymentMethod === 'COD'`, never validating `mobileWalletNumber` or `mobileTrxId` for full mobile wallet payments.
  2. `placeOrder(formData, paymentMethod, advanceInfo)` (`line 572`) is called without passing `mobileWalletNumber` or `mobileTrxId`! Both values entered by the customer are completely lost and never saved to the order or `payment_transactions`.
- **Exact Fix**: Validate `mobileWalletNumber` and `mobileTrxId` in `CheckoutPage.tsx` when `['bKash', 'Nagad', 'Rocket'].includes(paymentMethod)`, and pass `{ mobileWalletNumber, mobileTrxId }` into `placeOrder` so `ShopContext.tsx` includes them in the `POST /api/orders` payload.

### [BUG-03] HIGH — `OrderSuccessPage.tsx` Displays Another Customer's Order When `orderId` Is Not Found
- **Location**: `d:\uniqdrop\src\components\checkout\OrderSuccessPage.tsx` (lines `47–65`) & `d:\uniqdrop\src\App.tsx` (line `565`)
- **Finding**: `OrderSuccessPage.tsx` looks up the completed order via `orders.find(o => o.id === orderId)`. If `orderId` is missing or hasn't synced into `orders` yet, line `64` falls back to `orders[0]` — which is the **most recent order placed by any customer across the entire store** (including their full name, phone number, address, and items) — or a hardcoded fake order `UD-89231`.
- **Exact Fix**: Never fall back to `orders[0]` or hardcoded fake order `UD-89231`. Fetch the specific order via `GET /api/orders/track/:orderId` (or pass the newly created `Order` object from `placeOrder` in state), and show an "Order not found" state if no matching `orderId` exists.

### [BUG-04] HIGH — Cart Item Deletion & Quantity Update Mutate All Variants of the Same Product (`ShopContext.tsx`)
- **Location**: `d:\uniqdrop\src\context\ShopContext.tsx` (lines `3742–3815`), `d:\uniqdrop\src\components\cart\SlideOverCart.tsx` (lines `123, 146, 155`), `d:\uniqdrop\src\components\checkout\CheckoutPage.tsx` (line `721`)
- **Finding**: `addToCart` (`ShopContext.tsx:3755–3760`) distinguishes cart items by composite key (`product.id + selectedVariant?.id + selectedColor + selectedSize`). However, `removeFromCart(productId)` (`line 3801`) and `updateCartQuantity(productId, quantity)` (`line 3805`) filter/map solely by `item.product.id === productId`! If a customer adds Size M and Size L of the same shirt to their cart, changing the quantity or clicking delete on Size M modifies or deletes **both** Size M and Size L simultaneously.
- **Exact Fix**: Update `removeFromCart` and `updateCartQuantity` to accept an optional variant/item key (or `(productId, variantId, selectedColor, selectedSize)`) and match the exact cart line item.

### [BUG-05] MEDIUM — `OrderDetailPage.tsx` Cancel & Return Modals Bypass Stock Restoration & Payment Status Updates
- **Location**: `d:\uniqdrop\src\components\admin\OrderDetailPage.tsx` (lines `222`, `667–718`)
- **Finding**: In `OrderDetailPage.tsx`, `handleConfirmCancel` (`lines 667–691`) and `handleConfirmReturn` (`lines 694–718`) call generic `updateOrder(order.id, { orderStatus: 'Cancelled', cancelReason })` instead of `cancelOrderWithReason` / `returnOrderWithReason`, and ignore the unused `restoreStockOnReturn` state (`line 222`). They also fail to update `paymentStatus` to `'Refunded'` / `'Failed'` (unlike `handleAdvanceStatus` at `lines 308–316`).
- **Exact Fix**: Wire `handleConfirmCancel` and `handleConfirmReturn` in `OrderDetailPage.tsx` to `cancelOrderWithReason` and `returnOrderWithReason` (and render the `restoreStockOnReturn` checkbox in the Return modal).

### [BUG-06] MEDIUM — Admin Settings Forms Overwrite Unsaved Edits or Save Stale Defaults (`PaymentsManager`, `SettingsManager`, `AboutUsManager`, `ContentManager`)
- **Location**:
  - `d:\uniqdrop\src\components\admin\PaymentsManager.tsx` (lines `113–170`)
  - `d:\uniqdrop\src\components\admin\SettingsManager.tsx` (lines `578, 627, 679`)
  - `d:\uniqdrop\src\components\admin\AboutUsManager.tsx` (lines `62–73`)
  - `d:\uniqdrop\src\components\admin\ContentManager.tsx` (lines `124–145`)
- **Finding**:
  1. `PaymentsManager.tsx` initializes `formData` once in `useState` and lacks a `useEffect` to sync when `settings.paymentSettings` loads from the server, risking overwriting saved payment settings with defaults if opened before `/api/init` completes.
  2. `SettingsManager.tsx` "Remove" buttons for Header Logo (`line 578`), Favicon (`line 627`), and Footer Logo (`line 679`) do not set `isDirtyRef.current = true`, so background context refreshes restore the removed logo before the user clicks Save.
  3. `AboutUsManager.tsx` and `ContentManager.tsx` sync `settings` in `useEffect` without an `isDirty` guard, wiping out unsaved typing whenever background polling runs.
- **Exact Fix**: Add a `useEffect` with an `isDirtyRef` guard to `PaymentsManager`, `AboutUsManager`, and `ContentManager`, and set `isDirtyRef.current = true` on logo removal in `SettingsManager.tsx`.

---

## 4. Performance

### [PERF-01] CRITICAL — Storefront Polls 17 Endpoints Every 15 Seconds & Downloads Entire Database into Every Visitor's Browser (`ShopContext.tsx`)
- **Location**: `d:\uniqdrop\src\context\ShopContext.tsx` (lines `2406–2703`, `2762–2893`)
- **Finding**:
  - For **every anonymous storefront visitor**, `ShopContext.tsx` runs `refreshData()`:
    1. On initial mount (`line 2701`)
    2. Every **15 seconds** via `setInterval` (`line 2864`)
    3. On every window `focus` and `visibilitychange` event (`lines 2870–2878`)
    4. On every wildcard Supabase Realtime event (`event: '*', schema: 'public'` at `line 2776`)
  - Each `refreshData()` execution fires **17 concurrent HTTP requests** (`/api/init`, `/api/products`, `/api/categories`, `/api/orders`, `/api/customers`, `/api/coupons`, `/api/settings`, `/api/reviews`, `/api/shipping-zones`, `/api/payments`, `/api/couriers/consignments`, `/api/contact-messages`, `/api/subscribers`, `/api/admin/abandoned-carts`, `/api/admin/blocked-customers`, `/api/admin/attributes`, `/api/admin/expenses`) — and `/api/init` already returns all of those collections in a single payload!
  - This causes massive redundant bandwidth, CPU spikes on Render/Supabase, and caches the entire store's private orders, customers, and expenses in every visitor's `localStorage`.
- **Exact Fix**:
  1. Split data loading by role: Storefront visitors (`activeTab !== 'admin'`) should only fetch a single lightweight public bootstrap endpoint (`GET /api/storefront/init` returning active `products`, `categories`, public `settings`, published `reviews`, `shippingZones`, and `attributes`).
  2. Only load admin collections (`orders`, `customers`, `coupons`, `payments`, `consignments`, `abandonedCarts`, `blockedCustomers`, `expenses`, `contactMessages`, `subscribers`) when `activeTab === 'admin'` and `isAdminAuthenticated === true`.
  3. Replace the 15-second full-database polling loop with targeted updates or a 60-second poll scoped only to active admin views.

### [PERF-02] HIGH — Unindexed & Unpaginated Full-Table Overwrites on Product/Category Sync (`server.ts` & `supabaseServer.ts`)
- **Location**: `d:\uniqdrop\server.ts` (lines `2983–3009`), `d:\uniqdrop\src\lib\supabaseServer.ts` (lines `2040–2085`)
- **Finding**: Every time `saveStoreSettingsToSupabase` runs, it fails on the missing `about_page` column and performs a second full-row upsert of the giant `store_settings` JSONB columns (`hero_slides`, `policies`, `marketing_settings` with 200 email/SMS logs, `feature_toggles` with all expenses and contact messages).
- **Exact Fix**: Apply migrations `007`–`011` so logs, expenses, and contact messages live in their own tables rather than rewriting a single massive JSONB row in `store_settings`.

### [PERF-03] MEDIUM — Single 6,888-Line `ShopContext` Re-renders Entire App Tree on Any State Change
- **Location**: `d:\uniqdrop\src\context\ShopContext.tsx`
- **Finding**: `ShopContext` holds over 80 state variables and action functions in one single `ShopContext.Provider` value object without `useMemo`, causing every consumer component across the storefront and admin panel to re-render whenever cart, search query, toast, or background polling updates.
- **Exact Fix**: Memoize the context value with `useMemo` or split frequently changing state (like `cart`, `searchQuery`, `toasts`) from catalog/admin data.

---

## 5. Integrations Health

### [INT-01] HIGH — Marketing Campaign Broadcast Endpoint Is a Fake Stub (`server.ts`)
- **Location**: `d:\uniqdrop\server.ts` (lines `10426–10456`)
- **Finding**: `POST /api/marketing/broadcast` calculates `recipientCount` from `db.customers` and `db.subscribers` and immediately returns `{ success: true, message: "Campaign broadcast dispatched successfully to X recipients!", recipientCount }` **without ever calling `queueEmail()` or `queueSms()`**! Admins believe their email/SMS broadcasts were sent when zero messages were dispatched.
- **Exact Fix**: Implement the actual recipient loop in `POST /api/marketing/broadcast` to enqueue emails via `queueEmail()` (when `channel === 'email'`) or SMS via `queueSms()` (when `channel === 'sms'`) for each target recipient.

### [INT-02] HIGH — Pathao, RedX, and CarryBee Parcel Dispatch Are Mocked (`server.ts`)
- **Location**: `d:\uniqdrop\server.ts` (lines `8518–8860`)
- **Finding**: Although `POST /api/courier/test-connection` (`lines 8228–8498`) makes real OAuth/API requests to Steadfast, Pathao, RedX, and CarryBee, the actual parcel booking routes (`POST /api/couriers/send-parcel` at `line 8518` and `POST /api/couriers/bulk-send` at `line 8711`) **only call the live API for Steadfast**. When an admin ships an order via Pathao, RedX, or CarryBee, `server.ts` silently generates a random mock consignment ID (`PTH-2026-...`, `RDX-2026-...`, `CB-2026-...`) and marks the parcel as booked without ever contacting Pathao, RedX, or CarryBee!
- **Exact Fix**: Implement live parcel creation API calls in `send-parcel` and `bulk-send` for Pathao (`/aladdin/api/v1/orders`), RedX (`/v1.0.0-beta/parcel`), and CarryBee (`/api/v2/orders`), matching their authentication flows already implemented in `/api/courier/test-connection`.

### [INT-03] HIGH — BulkSMSBD Preset `response_code` Mismatch Causes Successful SMS Dispatches to Log as `Failed`
- **Location**: `d:\uniqdrop\src\utils\smsClientUtils.ts` (lines `151–155`) vs `d:\uniqdrop\src\services\smsService.ts` (lines `621–650`)
- **Finding**: In `smsClientUtils.ts:151–155`, the `BulkSMSBD` preset sets `successCondition: { type: 'json_field', jsonField: 'response_code', expectedValue: '200' }`. However, BulkSMSBD's API returns `response_code: 202` ("SMS Submitted Successfully"). Because `config.successCondition` is saved on the settings object, `smsService.ts:621` evaluates `actualVal ('202') === '200'` (`false`) and skips the `else if (provider === 'BulkSMSBD')` branch at `line 638`, marking every delivered BulkSMSBD SMS as **Failed** and triggering unnecessary retry attempts!
- **Exact Fix**: Change `expectedValue: '200'` to `expectedValue: '202'` in `d:\uniqdrop\src\utils\smsClientUtils.ts:154`, and allow `202` or `200` when `provider === 'BulkSMSBD'` in `smsService.ts:625`.

### [INT-04] HIGH — Configured Meta Pixel, Meta CAPI, Google Tag Manager, and Custom Scripts Never Fire on Storefront
- **Location**: `d:\uniqdrop\src\components\admin\TrackingPixelsManager.tsx`, `d:\uniqdrop\src\App.tsx` (lines `227–238`), `d:\uniqdrop\index.html` (lines `91–98`), `d:\uniqdrop\server.ts` (lines `9089–9214`)
- **Finding**:
  1. Admins can configure `metaPixel` (`pixelId`, `accessToken`, `enableCapi`), `googleAnalytics` (`measurementId`), `googleTagManager` (`containerId`), `customScripts` (`headerScript`, `footerScript`), and `cookieConsent` in `TrackingPixelsManager.tsx`.
  2. However, the storefront **never reads `settings.trackingPixels`** to inject Meta Pixel (`fbq`), Google Tag Manager (`GTM-XXXX`), Custom Scripts, or Cookie Consent!
  3. Only a hardcoded Google Analytics ID (`G-LR9305B3KH`) in `index.html:93` is loaded, and `server.ts` never dispatches live Meta CAPI events on `ViewContent`, `AddToCart`, `InitiateCheckout`, or `Purchase` (only `/api/tracking/test-event` exists).
- **Exact Fix**:
  1. Create a `<TrackingScripts />` component rendered in `App.tsx` that dynamically loads the configured Meta Pixel (`pixelId`), GA4 (`measurementId`), GTM (`containerId`), and custom scripts from `settings.trackingPixels`.
  2. Trigger browser `fbq('track', ...)` and `gtag('event', ...)` events on product view (`ViewContent`), add to cart (`AddToCart`), checkout (`InitiateCheckout`), and purchase (`Purchase`), and fire server-side Meta CAPI `Purchase` events inside `POST /api/orders` when `metaPixel.enableCapi` is enabled.

### [INT-05] MEDIUM — Missing Rocket Configuration Tab in `PaymentsManager.tsx` & Uneditable Courier Pickup Address in `CourierManager.tsx`
- **Location**: `d:\uniqdrop\src\components\admin\PaymentsManager.tsx` (line `85`), `d:\uniqdrop\src\components\admin\CourierManager.tsx` (lines `148–153`), `d:\uniqdrop\src\components\admin\MarketingManager.tsx` (lines `4679–4707`)
- **Finding**:
  1. `PaymentsManager.tsx` defines `formData.rocket` (`lines 153–159`), and checkout/manual orders support Rocket, but `PAYMENT_KEYS` (`line 85`) omits `'rocket'`, so admins have no UI to enable Rocket or edit the Rocket wallet number.
  2. `CourierManager.tsx` maintains `pickupAddress` in state (`lines 148–153`) but renders no input fields to edit it.
  3. `MarketingManager.tsx` (`lines 4679–4707`) forces `telegram.enabled = true` whenever the user types in the Bot Token or Chat ID input, overriding the master toggle.
- **Exact Fix**: Add `'rocket'` to `PAYMENT_KEYS` in `PaymentsManager.tsx`, add Pickup Address inputs in `CourierManager.tsx`, and preserve `prev.telegram.enabled` when editing Bot Token/Chat ID in `MarketingManager.tsx`.

---

## 6. Code Quality & Repository Structure

### [CODE-01] MEDIUM — Stale Duplicate `frontend/` (99 Files) and Legacy Unused `backend/` (21 Files) Directories in Repo
- **Location**: `d:\uniqdrop\frontend\` & `d:\uniqdrop\backend\`
- **Finding**:
  - `d:\uniqdrop\frontend\src` is an older, diverging duplicate of `d:\uniqdrop\src` (missing `PolicyPage.tsx` and `defaultPolicies.ts`, and out of sync on 8 files including `App.tsx` and `ContentManager.tsx`).
  - `d:\uniqdrop\backend` is an unused Express + Prisma + MySQL skeleton that is completely disconnected from `server.ts` and Supabase.
- **Exact Fix**: Remove `frontend/` and `backend/` from the repository so `src/` and `server.ts` remain the single unambiguous codebase.

### [CODE-02] MEDIUM — ~1,500 Lines of Unreachable Dead Modal Code in `ProductManager.tsx`
- **Location**: `d:\uniqdrop\src\components\admin\ProductManager.tsx` (lines `100–968`, `1014–1026`, `1337–2717`)
- **Finding**: Because `if (modalOpen || editingProduct) return <ProductFormPage ... />` returns early at line `1014`, the entire legacy Add/Edit Product modal JSX (`lines 1337–2717`) and its ~800 lines of state/handlers (`lines 100–968`) are 100% unreachable dead code.
- **Exact Fix**: Remove the dead modal JSX and unused handlers from `ProductManager.tsx`.

### [CODE-03] MEDIUM — Unreachable "Fraud Radar & Blacklist" Tab in `OrderManager.tsx` (~280 Lines)
- **Location**: `d:\uniqdrop\src\components\admin\OrderManager.tsx` (lines `153`, `881–996`, `1550–1829`)
- **Finding**: `OrderManager.tsx` implements a complete Fraud Radar & Blacklist management UI (`activeTab === 'fraud'` at `lines 1550–1633` and Block Phone modal at `lines 1791–1829`), but no button or tab switcher in `OrderManager.tsx` ever calls `setActiveTab('fraud')`! Admins cannot access the phone blacklist UI.
- **Exact Fix**: Add a tab switcher bar (`All Orders` | `Fraud Radar & Blacklist`) in the `OrderManager.tsx` header so admins can access `setActiveTab('fraud')`.

---

## 7. Hardcoded vs Dynamic Data

### [HARD-01] MEDIUM — Hardcoded Fallback Data & Misleading Metrics Across Storefront & Admin
- **Location**:
  - `d:\uniqdrop\src\components\admin\CheckCourierRatioModal.tsx` (lines `132–136`): Falls back to `deliveredPercentage ?? 98`, `totalParcels ?? 59`, `deliveredParcels ?? 58`, `cancelledParcels ?? 1` when courier ratio fields are undefined.
  - `d:\uniqdrop\src\components\admin\AdminProfileManager.tsx` (lines `67–118`): Falls back to hardcoded personal name (`Md Ripon`) and phone (`01601424748`).
  - `d:\uniqdrop\src\components\product\ProductDetailPage.tsx` (lines `357, 813, 837`): Hardcodes `"12 people are viewing this right now"`, `"4.8 out of 5"`, and `[70, 20, 5, 3, 2]` rating distribution bars when a product has 0 reviews.
  - `d:\uniqdrop\src\components\home\FlashSaleSection.tsx` (lines `28–37`): Resets a fake 5-hour countdown timer on every page reload instead of reading active campaign `endDate` from `campaigns`.
  - `d:\uniqdrop\src\components\admin\CouponManager.tsx` (lines `45, 87`): Hardcodes default coupon expiry date to `'2026-12-31'`.
- **Exact Fix**: Replace fake fallback numbers in `CheckCourierRatioModal.tsx` with `0`, compute actual review averages/distributions in `ProductDetailPage.tsx`, bind `FlashSaleSection.tsx` countdown to the active campaign's `endDate` (when available), and generate dynamic default coupon expiry dates (e.g., +30 days from today).

---

## 8. UI/UX & Mobile Experience

### [UX-01] MEDIUM — Missing Category Scope Option in `CouponManager.tsx` & Unwired Courier Sync Button in `OrderDetailPage.tsx`
- **Location**:
  - `d:\uniqdrop\src\components\admin\CouponManager.tsx` (lines `50, 153, 705–720`)
  - `d:\uniqdrop\src\components\admin\OrderDetailPage.tsx` (lines `226, 418–439, 1579–1795`)
- **Finding**:
  1. `CouponManager.tsx` supports `applicableCategoryIds` in state and backend validation, but the "Applies to" `<select>` (`lines 705–720`) only renders `'all'` and `'specific_products'`, omitting `'specific_categories'`.
  2. `OrderDetailPage.tsx` defines `handleSyncCourier` (`lines 418–439`) to refresh live courier tracking status, but no button in the "Courier & Tracking" card calls it.
  3. `PaymentsManager.tsx` (`line 871`) uses a `<textarea>` for the Nagad Private Key, so clicking the Show/Hide eye icon does not mask the key.
- **Exact Fix**: Add the `'specific_categories'` option and category picker in `CouponManager.tsx`, add a "Sync Live Status" button wired to `handleSyncCourier` in `OrderDetailPage.tsx`, and apply CSS masking (`-webkit-text-security: disc`) when `showSecrets['nagad_private']` is false in `PaymentsManager.tsx`.

### [UX-02] LOW — Unused `Newsletter.tsx` Component & Accessibility (`aria-label`) Gaps
- **Location**: `d:\uniqdrop\src\components\home\Newsletter.tsx` (lines `10–18`), `d:\uniqdrop\src\components\layout\Header.tsx`, `d:\uniqdrop\src\components\product\ProductCard.tsx`
- **Finding**: `Newsletter.tsx` is never rendered in `App.tsx` and its `handleSubmit` never calls `addSubscriber()` (though `Footer.tsx` has its own working newsletter form). Several icon-only buttons in `Header.tsx` and `ProductCard.tsx` lack `aria-label` attributes.
- **Exact Fix**: Wire or remove unused `Newsletter.tsx`, and add descriptive `aria-label` attributes to icon-only interactive buttons.

---

## 9. SEO & Meta Tags

### [SEO-01] MEDIUM — SPA Routes Serve Static Homepage HTML to Social & Search Crawlers (`index.html` & `server.ts`)
- **Location**: `d:\uniqdrop\index.html`, `d:\uniqdrop\server.ts` (lines `10750–10815`), `d:\uniqdrop\src\App.tsx` (lines `175–225`)
- **Finding**:
  1. While `App.tsx` updates `document.title` and meta tags client-side via DOM manipulation (`updateMetaTag`), `server.ts` serves the raw static `index.html` for all routes (`/product/:slug`, `/category/:slug`, `/about`, etc.). Social media crawlers (Facebook, WhatsApp, Telegram) that do not execute JavaScript see the generic homepage OpenGraph title, description, and image when sharing product links.
  2. `index.html:93` hardcodes Google Analytics ID `G-LR9305B3KH` instead of using the store's configured `settings.trackingPixels.googleAnalytics.measurementId`.
- **Exact Fix**: In `server.ts`'s SPA catch-all handler, inject dynamic `<title>`, `<meta name="description">`, and OpenGraph (`og:title`, `og:description`, `og:image`, `og:url`) tags into `index.html` for `/product/:slug` and `/category/:slug` before sending the HTML response.

---

## 10. Production Readiness

### [PROD-01] CRITICAL — Ephemeral File Writes on Render & Dual-Database Sync Conflicts (`server.ts` + `uniqdrop_db.json`)
- **Location**: `d:\uniqdrop\server.ts` (`saveDb`, `initSupabaseDb`, `syncSupabaseToDb`), `d:\uniqdrop\render.yaml`
- **Finding**:
  1. Render web services have an ephemeral filesystem that resets to the Git commit state on every deploy or container restart.
  2. Because `uniqdrop_db.json` is tracked in Git and loaded on startup before Supabase sync (`server.ts:489`), stale local JSON state conflicts with live Supabase state on every deploy (which directly caused the 10,630 duplicate `stock_movements` rows in `[DB-01]`), and any data only persisted to `uniqdrop_db.json` (like `brands` or local image fallbacks) is wiped on every redeploy.
- **Exact Fix**: Make Supabase PostgreSQL the authoritative source of truth on startup when `isSupabaseConfigured()` is true, stop tracking `uniqdrop_db.json` in Git, and ensure all entities (`brands`, `contact_messages`, `expenses`, `sms_logs`, `about_page`) persist directly to Supabase tables.

### [PROD-02] LOW — Outdated Documentation (`README.md` & `.env.example`)
- **Location**: `d:\uniqdrop\README.md`, `d:\uniqdrop\.env.example`
- **Finding**: `README.md` describes the legacy `backend/` MySQL + Prisma architecture on port 5000 instead of the actual `server.ts` + Supabase PostgreSQL architecture on port 3000/10000. `.env.example` only lists `GEMINI_API_KEY` and `APP_URL`, omitting all Supabase, Cloudinary, Admin, and Encryption environment variables.
- **Exact Fix**: Update `README.md` and `.env.example` to match the actual production stack and required environment variables listed in `PROJECT_CONTEXT.md`.
