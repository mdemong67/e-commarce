UniqDrop Admin Panel Redesign: Full Spec for the AI Agent
Project: uniqdrop.shop (small Bangladeshi e-commerce store) Purpose: This is the build spec for the AI agent. It describes what to build, in what order, and how to check it is done.

1. Goal and ground rules
Redesign the admin panel into a clean, fast, mobile-friendly dashboard that a non-technical shop owner and small staff can use daily. Add the missing features that a Bangladeshi online shop really needs.
Rules for the agent:
•	First read the existing code. Keep the current tech stack, database and frontend. Do not rewrite the whole project.
•	Do not break the customer-facing store. The admin redesign must not change how customers shop unless asked.
•	Before changing the database, write migrations (never edit the database by hand) and keep old data safe.
•	Every admin page must work on mobile, because many owners manage orders from a phone.
•	Every setting must be saved in the database, not hard-coded.
•	Never store secret keys (bKash, SSLCommerz, courier, Telegram) in plain text in the frontend. Keep them on the server, preferably encrypted, and show them masked (like ****1234) in the admin UI.
•	Add loading states, empty states, error messages and success messages everywhere.
•	Use BDT (৳) as the default currency, with correct formatting, for example ৳1,250.

2. Design system (look and feel)
•	Layout: left sidebar (collapsible on mobile into a drawer), top bar with search, notifications bell, dark/light toggle and profile menu.
•	Style: clean, lots of white space, rounded cards, one primary brand color (taken from Site Settings), clear status badges (green = done, yellow = pending, red = problem).
•	Components to reuse everywhere: data table (search, filter, sort, pagination, bulk select, export CSV), form fields, modal, drawer, toast notifications, confirm dialog, stat card, chart card, image uploader, tabs.
•	Language: admin UI in English by default, with an option to switch to Bangla later (keep all text in a translation file so this is easy).
•	Speed: tables must paginate on the server. Images must be compressed and lazy loaded.
Sidebar menu order:
1.	Dashboard
2.	Orders
3.	Catalog (Products, Categories, Brands, Attributes, Shipping Zones)
4.	Stock / Inventory
5.	Customers
6.	Coupons and Offers
7.	Reviews
8.	Courier
9.	Payments
10.	Marketing
11.	Tracking and Pixels
12.	Content (Pages, Banners, Blog)
13.	Staff and Roles
14.	Reports
15.	Site Settings
16.	System (Activity log, Backups, Notifications)

3. Dashboard (home page)
Show the most important numbers at a glance.
•	Top stat cards: Today's sales, Today's orders, Pending orders, Orders to ship today, Low stock items, New customers, Cancelled/returned today.
•	Date filter: Today, Yesterday, Last 7 days, This month, Custom range.
•	Charts: sales over time (line), orders by status (donut), top selling products (bar), sales by district (bar), payment methods used (donut).
•	Quick lists: latest 10 orders (with quick status change), low-stock products, latest reviews waiting for approval, failed payments.
•	Alerts box: unpaid online payments, courier failures, products out of stock, suspicious orders (see fraud section).
•	Quick actions: Add product, Create order, Add coupon, Open site.
•	Profit view (optional, owner only): revenue minus product cost minus courier cost minus discounts.

4. Site Settings (control the website from admin)
Organize as tabs. Every change should apply to the live site without editing code.
4.1 General
•	Store name, tagline, logo (light and dark), favicon, contact phone/WhatsApp, email, address, business hours.
•	Currency symbol and format, time zone (default Asia/Dhaka), default language.
•	Maintenance mode (shows a Coming Soon page, but admin can still log in).
4.2 Appearance / Theme
•	Primary, secondary and accent colors, button style (rounded or square), font choice, header style, footer style.
•	Live preview before saving. A Reset to default button.
•	Homepage sections: turn on/off and reorder (hero banner, categories, featured products, new arrivals, offers, reviews, newsletter).
•	Banners and sliders: image, link, start and end date, order.
4.3 Feature toggles (on/off switches)
•	Guest checkout, customer registration, wishlist, product reviews, coupons, Cash on Delivery, online payment, order tracking page, live chat button, WhatsApp order button, "Buy Now" button, low stock label, product compare.
4.4 Checkout settings
•	Required fields (name, phone, address, email optional), phone number rule (11 digits starting with 01), order notes on/off, minimum order amount, maximum quantity per product, terms checkbox.
•	Order success message and thank-you page content.
4.5 SEO
•	Default meta title and description, social share image, sitemap and robots settings, per-product and per-category SEO fields.
4.6 Legal pages and policies
•	Privacy policy, terms, return and refund policy, shipping policy (editable text editor).
4.7 Notifications settings
•	Which events send email, SMS and Telegram (see Marketing section).

5. Catalog
5.1 Products
•	List page: image, name, SKU, category, price, sale price, stock, status (active, draft, archived), quick edit for price and stock, bulk actions (activate, deactivate, delete, change category, export, import).
•	Add/Edit product page (tabs or sections):
o	Basic: name, slug, short description, full description (rich text), brand, category (multiple), tags.
o	Images: multiple images with drag to reorder, set main image, alt text, video link.
o	Pricing: regular price, sale price, sale start/end date, cost price (private, for profit reports).
o	Inventory: SKU, barcode, track stock yes/no, quantity, low-stock alert level, allow backorder yes/no.
o	Variants: size, color and other options, each variant with its own SKU, price, stock and image.
o	Shipping: weight, dimensions, free shipping toggle.
o	SEO: meta title, description, URL.
o	Extras: related products, upsell products, size guide, product badges (New, Hot, Sale).
o	Status: draft, active, scheduled publish date.
•	Duplicate product button (saves lots of time).
•	Bulk import and export using CSV or Excel, with a downloadable sample file and a clear error report for bad rows.
5.2 Categories and Brands
•	Parent and child categories (at least 2 levels), image, banner, description, SEO fields, sort order, show/hide on homepage.
•	Drag and drop ordering. Block deleting a category that still has products (or offer to move them).
5.3 Attributes
•	Create reusable attributes (Size, Color, Material) with values, used for variants and filters on the shop.
5.4 Shipping Zones and Rates
•	Zones such as Inside Dhaka, Dhaka Sub-area (Savar, Gazipur, Narayanganj etc.), Outside Dhaka. Allow custom zones by division, district and upazila.
•	For each zone: delivery charge, free shipping above X amount, estimated delivery time (for example 1-2 days), COD available yes/no.
•	Optional weight-based extra charge (for example extra ৳ per extra kg).
•	Use a built-in Bangladesh location list (division, district, upazila) so the checkout address is clean.

6. Order Management
•	Order list: order number, date, customer name and phone, total, payment status, order status, courier, tracking code. Filters by status, date, payment method, district, courier. Search by order number, phone or name. Bulk actions: change status, print invoices, print labels, send to courier, export.
•	Order statuses: Pending, Confirmed, Shipped (Handed to courier), Delivered, Cancelled, Returned. Admin can add custom statuses. Every status change is recorded with time and staff name.
•	Order detail page: customer info, shipping address, items with images, price breakdown (subtotal, discount, delivery, total), payment info, courier info, timeline of everything that happened, internal notes (staff only), customer note.
•	Actions: edit items and address before shipping, change delivery charge, add discount, mark paid or unpaid, cancel with reason, create return or refund, resend confirmation SMS/email, print invoice, print shipping label.
•	Create order manually (for Facebook, WhatsApp and phone orders): search or add customer, add products, choose payment and courier. This is very important for Bangladesh sellers.
•	Incomplete / abandoned orders: capture name and phone when someone starts checkout but does not finish, so the owner can call them. Show a list with a Call/WhatsApp button and a Converted tag.
•	Fraud and duplicate protection: warn when the same phone or address orders many times, show a customer's past delivered/returned/cancelled count, and allow blocking a phone number or IP.
•	Invoice and label: clean printable invoice with logo and an A4 and small-label (thermal) version. Include barcode or QR with order number.

7. Stock / Inventory
•	Stock overview table: product, variant, SKU, in stock, reserved (in pending orders), available, low-stock level.
•	Stock reduces automatically when an order is confirmed and goes back when an order is cancelled or returned (make this configurable).
•	Manual stock adjustment with a reason (damaged, restock, correction) and full stock history log.
•	Low-stock and out-of-stock alerts to dashboard and Telegram.
•	Purchase / restock entry (optional): supplier name, quantity, cost price.
•	Option to automatically hide or mark products Out of Stock.
•	Export stock report.

8. Users
8.1 Customers
•	List with name, phone, email, total orders, total spent, last order date, status (active/blocked).
•	Customer detail: address book, order history, notes, tags (VIP, Risky), delivered vs returned rate.
•	Block or unblock, export customers, send a message.
8.2 Staff accounts
•	Create staff with name, phone/email, password, role. Enable/disable, force password reset, see last login.
•	Strong password rules, optional two-step login (2FA) for owner and admins, and login attempt limit.
8.3 Roles and Permissions
•	Default roles: Owner (everything), Admin, Manager, Order Handler (orders only), Inventory Staff (stock and products), Marketing, Support (view orders, customers, reviews).
•	Permission matrix: for every module choose View, Create, Edit, Delete, Export.
•	Hide menu items the staff member cannot use, and also enforce the rule on the server (not only in the UI).
•	Sensitive data (cost price, profit, API keys, customer phone export) only for Owner or chosen roles.
•	Activity log: who did what and when (login, price change, order status change, deleted items). Cannot be edited.

9. Coupons and Offers
•	Create coupon: code, type (percentage, fixed amount, free shipping), value, minimum order amount, maximum discount cap, start and end date.
•	Limits: total uses, uses per customer, first-order only, specific products, categories or customers, exclude sale items.
•	Auto-apply offers (no code needed): for example 10% off above ৳2000, Buy 2 Get 1, free delivery above ৳1500.
•	Flash sale: select products, set a sale price and a time window with countdown on the website.
•	Usage report per coupon (times used, revenue, discount given).

10. Reviews
•	List with product, customer, rating, text, photos, date, status (pending, approved, rejected).
•	Approve, reject, delete, reply as the shop, mark as verified purchase.
•	Setting: auto-approve or require approval. Profanity and spam filter.
•	Add review manually (for imported reviews) and export.
•	Send an automatic review request message a few days after delivery.

11. Courier
Support the common Bangladeshi couriers, for example Pathao, Steadfast, RedX, Paperfly, eCourier (check each company's latest API documents before building).
•	Courier settings page: API credentials per courier (masked), default courier, pickup address and store details, test connection button.
•	Send to courier from the order page or in bulk. The system should create the parcel, save the tracking code and consignment ID, and fill COD amount automatically (zero if already paid online).
•	Auto status sync: use courier webhooks or scheduled checks to update order status (picked up, in transit, delivered, returned) automatically.
•	Show courier delivery charge and COD collected vs settled, so the owner can match payments from the courier.
•	Courier success-rate check for a phone number (if the courier API supports it) to warn about risky customers.
•	Manual option for couriers without an API: enter tracking code and courier name by hand.
•	Print courier slip or label.
•	Courier report: delivered, returned, pending, average delivery time, COD pending to receive.

12. Payments, Tracking and Marketing
12.1 Payments
•	Cash on Delivery (COD): on/off, allowed zones, optional minimum and maximum order amount, optional small advance payment for risky or high-value orders (a common way to cut fake orders).
•	bKash, Nagad, Rocket: two ways, and the admin can choose per method.
o	Manual mode: show the shop's number, and customer enters the Transaction ID (TrxID) and sender number. Admin verifies and marks paid.
o	API/Gateway mode: use the official merchant API or a gateway so payment is confirmed automatically.
•	SSLCommerz: store ID and password (masked), sandbox/live switch, success, fail and cancel handling, and IPN (server callback) verification so orders are marked paid only after the gateway confirms. Covers cards and mobile banking.
•	For every method: title and logo, instructions text shown at checkout, display order, on/off, extra fee (optional), and a test mode.
•	Payments list: order, method, amount, TrxID, status (pending, paid, failed, refunded), date. Filters, export, and a Verify manually button.
•	Refund record and reason. Handle double payment and expired payment attempts safely.
•	Never mark an order paid only because the browser returned to a success page. Always verify on the server.
12.2 Tracking and Pixels
•	Facebook (Meta) Pixel: Pixel ID field. Track PageView, ViewContent, AddToCart, InitiateCheckout, Purchase (with value and currency BDT).
•	Facebook Conversions API (server-side): Access token and Test Event Code fields, send Purchase events from the server with event ID for de-duplication, hash customer data properly.
•	Google Analytics 4: Measurement ID, e-commerce events (view_item, add_to_cart, begin_checkout, purchase).
•	Google Tag Manager: container ID, plus a custom header/footer script box for other tools (TikTok Pixel, Clarity, Google Ads).
•	Test button or debug mode, and a visible status of Connected or Not set up.
•	Cookie consent banner option.
•	Order tracking page for customers: enter order number and phone to see status and courier link.
12.3 Marketing and Notifications
•	Email templates: order placed, order confirmed, shipped, delivered, cancelled, password reset, abandoned cart, review request. Editor with variables like {customer_name}, {order_number}, {total}, {tracking_link}, preview, and send test email. Email provider settings (SMTP).
•	SMS: SMS gateway settings (a Bangladeshi bulk SMS provider), templates for order confirmed and shipped, OTP for phone verification (optional), and SMS balance warning.
•	Telegram alerts: bot token and chat ID, test message button. Alerts for new order, payment received, low stock, failed courier booking, new review, and suspicious order. Choose which alerts to receive and which chat group.
•	WhatsApp: click-to-chat button and order message template (full WhatsApp API is optional and later).
•	Campaigns: send an email or SMS to a customer group (all, VIP, bought in last 30 days, abandoned checkout).
•	Abandoned cart recovery: automatic reminder after a set time, with optional coupon.
•	Popups and banners: announcement bar, discount popup, newsletter signup. Subscribers list with export and unsubscribe.
•	Product feed: Facebook catalog feed (for Meta shops and ads) generated automatically.

13. Other important features and build order
Extra features worth adding:
•	Reports: sales, orders, products, customers, coupons, payments, courier, stock, profit, district-wise sales. Each with date filter and CSV/PDF export.
•	Content manager: static pages (About, Contact, FAQ), blog, homepage banners.
•	Returns and refunds: return request, approval, restock option, refund record.
•	Backups and system: database backup button and schedule, error log viewer, cache clear, system health check, app version.
•	Security: HTTPS only, CSRF and XSS protection, input validation, rate limiting on login, hashed passwords, secure file uploads, role checks on the server, regular backups.
•	Search: one global search box in the admin for orders, products and customers (by order number, phone, name, SKU).
•	Notification center: bell icon in admin showing new orders and alerts.
•	Help tips: small info icons next to complex settings.
Build phases (do in this order):
1.	Phase 1, Foundation: new layout, sidebar, design system, roles and permissions, activity log, Site Settings basics.
2.	Phase 2, Core store: products, categories, attributes, shipping zones, stock.
3.	Phase 3, Orders: order list and detail, manual order creation, invoices and labels, incomplete orders, fraud checks.
4.	Phase 4, Money and delivery: payments (COD, bKash, Nagad, Rocket, SSLCommerz) and courier integrations.
5.	Phase 5, Growth: coupons, reviews, tracking and pixels, email, SMS and Telegram, abandoned cart.
6.	Phase 6, Polish: dashboard charts, reports, content manager, backups, mobile testing, speed and security review.
Done checklist for every phase:
•	All pages work on mobile and desktop.
•	Permissions work (test with a low-permission staff account).
•	Nothing breaks on the customer website.
•	Settings really change the live site.
•	Errors show friendly messages, and there are no console errors.
•	Test with real sample data (at least 20 products and 20 orders).

14. Information you should prepare for the agent
•	Current tech stack and hosting (the agent can find this by reading the code).
•	Logo, brand colors and shop contact details.
•	Which payment methods you really have: bKash/Nagad/Rocket merchant account or only personal number, and an SSLCommerz account.
•	Which couriers you use, plus their API keys (use test or sandbox keys first).
•	Delivery charges for Inside Dhaka and Outside Dhaka.
•	Facebook Pixel ID, Google Analytics ID, Telegram bot token and chat ID.
•	Staff list and what each person should be allowed to do.
