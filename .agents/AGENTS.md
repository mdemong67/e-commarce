# UniqDrop Workspace Rules & Behavioral Guidelines

## Admin Routing & Secret URL Protection Rule
1. **Single Official Admin URL**:
   - `uniqdrop.shop/uniqdrop-admin` (Path: `/uniqdrop-admin`)
   - This is the sole, exclusive entry URL for the Admin Panel. No query parameter aliases (such as `?admin=true`) are used.

2. **Strict Protection & No Force Redirects**:
   - Accessing the official admin URL (`/uniqdrop-admin`) MUST always set and preserve `activeTab` as `'admin'`.
   - Security and authentication are strictly handled inside `<AdminLayout />` via `<AdminLoginModal />`.
   - Never add startup `useEffect` hooks or route guards in `ShopContext` or `App` that force-redirect unauthenticated users visiting admin URLs back to the homepage (`/`).

3. **Preserve Navigation & Feature Contracts**:
   - Ensure all storefront navigation tabs (`home`, `shop`, `product-detail`, `checkout`, `order-success`, `tracking`, `account`, `about`, `admin`) retain their expected state behavior.
   - Do not alter stored user sessions or admin tokens during URL parsing.

## Typography & Font Weight Rule
1. **Strict Prohibition of Font Weight 900**:
   - NEVER use font-weight `900` or Tailwind class `font-black` anywhere in the application unless the user explicitly requests it.
   - Use `font-bold` (700) or `font-extrabold` (800) for strong emphasis, and `font-medium` (500) / `font-semibold` (600) for standard UI elements.

## Admin Settings Architecture & Save Button Rule
1. **Single Unified Top Save Button**:
   - The top header of the Settings view (`SettingsManager`) contains the unified "Save Changes" button for all settings tabs/sections.
   - NEVER add a separate or redundant "Save" button at the bottom of any settings feature or manager component (such as `LiveChatManager`, `FraudGuardManager`, or any newly added section).
   - All sub-managers must synchronize with the global save action via event listeners (e.g. `uniqdrop_save_guard_settings`) or shared form state.

## Automatic GitHub Push Rule
1. **Auto Push After Changes**:
   - Whenever any task or modification is completed, automatically stage, commit with a descriptive message, and push to `origin main` on GitHub without needing separate confirmation.

## Strict Live Data & Non-Overwrite Protection Rule
1. **Never Overwrite Updated Live Data With Old/Stale Data**:
   - NEVER allow updated live website/database data (such as `store_settings`, `about_page`, `appearance_settings`, `breakingNoticeText`, `legal_policies`, products, orders, etc.) to be replaced or overwritten by old/stale data, local JSON caches (`uniqdrop_db.json`), default templates, or full-row upserts without the user's explicit permission.
2. **Targeted Column Updates Only**:
   - Always use targeted column-level updates (`changedKeys` / single-column `UPDATE`) when persisting `store_settings` changes to Supabase — never trigger unrequested full 54-column `store_settings` upserts from unrelated endpoints (`saveDb()`, logins, logouts, activity logs, email/SMS log deletions, etc.).
3. **Production Database Safety**:
   - NEVER start or run a local test server connected to the live production Supabase `.env` that can write or sync stale local files (`uniqdrop_db.json`) into the production database.
   - Always ask for explicit user approval before modifying, restoring, or replacing any live database content.
