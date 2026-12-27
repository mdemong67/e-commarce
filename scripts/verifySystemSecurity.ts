/**
 * Automated Security & Regression Verification Script for UniqDrop
 * Run via: npm run verify:security
 *
 * Prevents regressions across Settings, System & Logs, Fraud Guard, Welcome Popup,
 * Advance Delivery, Flash Sale, and Workspace Rules whenever new features are added.
 */
import fs from 'fs';
import path from 'path';
import { validateBrandIdentityFields } from '../src/utils/brandValidation';
import { validateThemeColorFields } from '../src/utils/themeValidation';
import { validateTopbarSettings } from '../src/utils/topbarValidation';
import { validateSocialMediaLinks } from '../src/utils/socialValidation';
import { validateFlashSaleSettings } from '../src/utils/flashSaleValidation';
import { validateAdvanceDeliverySettings, getNetDueOnDelivery } from '../src/utils/advanceDeliveryValidation';
import { validateAndNormalizeLiveChat } from '../src/utils/liveChatValidation';
import { validateAndNormalizeWelcomePopup } from '../src/utils/welcomePopupValidation';
import { normalizeBdPhone, isValidIpAddress, isBlockablePublicIp, resolveClientIp } from '../src/services/fraudGuardService';
import { EMAIL_FONT_STACK, buildResponsiveHtmlEmail } from '../src/data/emailTemplateDefaults';
import { isTrustedApiRequestUrl } from '../src/utils/api';
import {
  MAX_CUSTOM_SCRIPT_LENGTH,
  validateCustomScriptSlot,
  validateMetaCapiFields,
  validateTrackingTestEventInput,
  validatePublicCapiEventPayload,
  sanitizeMetaBrowserId,
  sanitizeEventSourceUrl,
  stripInvalidXmlChars,
} from '../src/utils/trackingValidation';
import {
  validateCourierBaseUrl,
  resolveCourierBaseUrl,
  mapCourierStatusText,
  canSettleConsignmentCod,
  validateEffectiveCourierSettings,
  formatBdPhoneForWhatsApp,
} from '../src/utils/courierValidation';
import {
  CANONICAL_BD_DISTRICTS,
  normalizeShippingDistrict,
  resolveShippingZone,
  validateShippingZonePayload,
  sanitizeImportedShippingZones,
} from '../src/utils/shippingZoneValidation';
import {
  validateBannerCreateInput,
  validateBannerUpdateInput,
  validateBannerReorderInput,
  validateBannerUploadFile,
  sanitizeBannerObjectPosition,
  sanitizeImportedBanners,
} from '../src/utils/bannerValidation';
import {
  validateExpenseCreateInput,
  validateExpenseUpdateInput,
  sanitizeImportedExpenses,
  sanitizeExpenseCsvCell,
  normalizeExpenseDate,
  compareExpensesByDateDesc,
} from '../src/utils/expenseValidation';
import {
  normalizeBdAbandonedPhone,
  formatAbandonedWhatsAppPhone,
  formatAbandonedTelHref,
  validateAbandonedCaptureInput,
  validateAbandonedUpdateInput,
  sanitizeImportedAbandonedCheckouts,
} from '../src/utils/abandonedCheckoutValidation';
import {
  normalizeCanonicalPaymentMethod,
  sanitizeOrderForCustomer,
  sanitizeOrderForPublicTracking,
  sanitizeOrderCsvCell,
  sanitizePrintLogoUrl,
  formatOrderWhatsAppPhone,
  formatOrderTelHref,
  resolveDivisionForDistrict,
  validateManualOrderPayload,
  sanitizeImportedOrders,
} from '../src/utils/orderValidation';
import {
  sanitizeProductRichHtml,
  safeJsonLdStringify,
  escapeHtmlText,
  isSafeCatalogAssetUrl,
  isSafeCatalogLinkUrl,
  isSafeExternalHttpUrl,
  sanitizeProductForPublic,
  validateProductPayload,
  validateBrandPayload,
  validateAttributePayload,
} from '../src/utils/catalogValidation';
import {
  isSafeReviewImageUrl,
  containsBannedWord,
  escapeReviewCsvCell,
  validateReviewSettingsPayload,
  validateProductReviewPayload,
  validateReviewReplyPayload,
  validateCustomerReviewImagePayload,
  sanitizeImportedReviews,
  sanitizeImportedCustomerReviews,
} from '../src/utils/reviewValidation';
import {
  isSafeCategoryAssetUrl,
  normalizeCategorySlug,
  validateAndSanitizeSubcategories,
  validateCategoryPayload,
  validateCategoryReorderPayload,
} from '../src/utils/categoryValidation';
import {
  isValidContactEmail,
  buildSafeMailtoHref,
  validateContactSubmission,
  validateContactMessagePatch,
  sanitizeImportedContactMessages,
  sortContactMessagesDesc,
} from '../src/utils/contactMessageValidation';
import {
  normalizeBdCustomerPhone,
  isValidBdCustomerPhone,
  validateCustomerCreatePayload,
  validateCustomerUpdatePayload,
  sanitizeImportedCustomers,
  sanitizeImportedBlockedCustomers,
  generateSecureTemporaryPassword,
} from '../src/utils/customerValidation';
import { getCustomerValidOrderCount } from '../src/utils/customerStats';

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf-8');
}

function walkFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

console.log('\n=== UniqDrop Security & Regression Verification ===\n');

// 1. Validator Security Tests
assert(
  !validateBrandIdentityFields({ logoUrl: 'javascript:alert(1)' }).valid,
  'Brand validator blocks javascript: logoUrl'
);
assert(
  !validateBrandIdentityFields({ faviconUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }).valid,
  'Brand validator blocks SVG data: URL'
);
assert(
  !validateThemeColorFields({ primaryColor: 'red; background:url(https://evil)' }).valid,
  'Theme validator blocks CSS injection'
);
assert(
  !validateTopbarSettings({ breakingNoticeLink: 'javascript:alert(1)' }).valid,
  'Topbar validator blocks javascript: notice link'
);
assert(
  !validateTopbarSettings({ breakingNoticeBadgeGradient: 'url(https://evil.com/x.png)' }).valid,
  'Topbar validator blocks CSS url() gradient injection'
);
assert(
  !validateSocialMediaLinks({ facebookUrl: 'javascript:alert(1)' }).valid,
  'Social validator blocks javascript: URL'
);
assert(
  validateSocialMediaLinks({ facebookUrl: 'facebook.com/uniqdrop' }).valid,
  'Social validator accepts and normalizes bare domains'
);
assert(
  !validateFlashSaleSettings({ flashSaleBgGradient: 'linear-gradient(red, url(evil))' }).valid,
  'Flash Sale validator blocks CSS url() gradient injection'
);
assert(
  !validateFlashSaleSettings({ flashSaleActive: true }, { flashSaleEndTime: '' }).valid,
  'Flash Sale validator requires endTime when activating via partial patch'
);
assert(
  getNetDueOnDelivery({ totalAmount: 1000, paymentMethod: 'Cash on Delivery', paymentStatus: 'Pending', orderStatus: 'Pending', advancePayment: { required: true, amount: 120, method: 'bKash', senderNumber: '01700000000', trxId: 'FAKE123', verified: false } } as any) === 1000,
  'Unverified advance payment is NOT deducted from net due on delivery'
);
assert(
  getNetDueOnDelivery({ totalAmount: 1000, paymentMethod: 'Cash on Delivery', paymentStatus: 'Pending', orderStatus: 'Confirmed', advancePayment: { required: true, amount: 120, method: 'bKash', senderNumber: '01700000000', trxId: 'REAL123', verified: true } } as any) === 880,
  'Verified advance payment IS deducted from net due on delivery'
);
assert(
  !validateAdvanceDeliverySettings({ enableAdvanceDeliveryGlobally: true, advanceDeliveryAmount: 0 }).valid,
  'Advance Delivery validator rejects 0 amount when globally enabled'
);
assert(
  !validateAndNormalizeLiveChat({ enabled: true, whatsapp: { enabled: true, phoneNumber: 'abc' } }).valid,
  'Live Chat validator rejects invalid WhatsApp phone'
);
assert(
  !validateAndNormalizeWelcomePopup({ isEnabled: true, popupType: 'banner_image', bannerImage: 'https://cdn.example.com/x.svg' }).valid,
  'Welcome Popup validator blocks .svg bannerImage'
);
assert(
  normalizeBdPhone('+88001712345678') === '01712345678',
  'Fraud Guard normalizes +88001... (14-digit) BD phone numbers accurately'
);
assert(
  !isValidIpAddress('::::') && !isValidIpAddress(':'),
  'Fraud Guard rejects malformed colon-only IPv6 strings'
);
assert(
  !isBlockablePublicIp('10.0.0.1') && !isBlockablePublicIp('192.168.1.5') && !isBlockablePublicIp('172.16.0.9') && isBlockablePublicIp('103.4.145.22'),
  'Fraud Guard blocks RFC1918 private IPs from blocklist while allowing public IPs'
);

// 1b. Production Multi-Hop Proxy (Render / Cloudflare) & Anti-Spoofing IP Resolution Tests
assert(
  resolveClientIp({
    headers: { 'x-forwarded-for': '103.137.73.18, 10.27.241.3' },
    ip: '10.27.241.3',
    socket: { remoteAddress: '::ffff:10.30.53.220' },
  }) === '103.137.73.18',
  'resolveClientIp strips Render 10.x.x.x internal proxy hops and returns real public IP'
);
assert(
  resolveClientIp({
    headers: { 'x-forwarded-for': '1.2.3.4, 103.137.73.18, 10.28.149.15, 10.27.241.3' },
    ip: '10.27.241.3',
    socket: { remoteAddress: '10.30.53.220' },
  }) === '103.137.73.18',
  'resolveClientIp ignores spoofed leftmost X-Forwarded-For and strips multiple Render 10.x hops'
);
{
  const prevRender = process.env.RENDER;
  process.env.RENDER = 'true';
  const resolved = resolveClientIp({
    headers: {
      'cf-connecting-ip': '103.137.73.18',
      'cf-ray': '8f1234567890-DAC',
      'x-forwarded-for': '103.137.73.18, 172.69.10.5, 10.27.241.3',
    },
    ip: '10.27.241.3',
    socket: { remoteAddress: '10.30.53.220' },
  });
  if (prevRender === undefined) delete process.env.RENDER;
  else process.env.RENDER = prevRender;
  assert(
    resolved === '103.137.73.18',
    'resolveClientIp on Render behind Cloudflare returns real visitor IP from cf-connecting-ip'
  );
}
assert(
  resolveClientIp({
    headers: {
      'cf-connecting-ip': '1.2.3.4',
      'cf-ray': 'fake-ray',
      'x-forwarded-for': '5.6.7.8',
    },
    ip: '45.33.12.10',
    socket: { remoteAddress: '45.33.12.10' },
  }) === '45.33.12.10',
  'resolveClientIp ignores spoofed CF/XFF headers on direct non-proxy public connections'
);

// 2. Backend Security & Architecture Invariants
const serverCode = readWorkspaceFile('server.ts');
assert(
  !/apiRouter\.use\(\s*\[[^\]]*['"]\/settings['"][^\]]*\],\s*cloudinaryUploadMiddleware/.test(serverCode),
  'cloudinaryUploadMiddleware is NOT mounted pre-RBAC on /settings'
);
assert(
  serverCode.includes('adminProfile: _stripAdminProfile') &&
    serverCode.includes('contactMessages: _ftContactMessages') &&
    serverCode.includes('expenses: _ftExpenses'),
  'buildPublicSanitizedSettings strips adminProfile, contactMessages, and expenses'
);
assert(
  serverCode.includes('isSensitiveSecretKey') &&
    serverCode.includes('DANGEROUS_OBJECT_KEYS') &&
    serverCode.includes('exportPayload.guardSettings = stripSensitiveKeysDeep'),
  'Backup export strips guardSettings secrets & import guards against prototype pollution'
);
assert(
  !serverCode.includes("'/admin/activity-logs'"),
  'Dead/risky /admin/activity-logs routes are removed'
);
assert(
  !/db\.activityLogs\s*=\s*\[[^\]]*\]\.slice\(\s*0\s*,\s*500\s*\)/.test(serverCode),
  'Zero legacy 500-cap direct db.activityLogs mutations remain in server.ts'
);
assert(
  serverCode.includes("app.set('trust proxy', 'loopback, linklocal, uniquelocal')"),
  'Express trust proxy peels loopback/linklocal/uniquelocal hops (Render 10.x.x.x safe)'
);
assert(
  serverCode.includes('activeSystemMaintenanceOp'),
  'System maintenance routes (import-db, sync-supabase, clear-cache) have concurrency lock'
);

// 3. Frontend & Workspace Rules Invariants
const shipModalCode = readWorkspaceFile('src/components/admin/ShipOrderModal.tsx');
assert(
  shipModalCode.includes('getNetDueOnDelivery(order)'),
  'ShipOrderModal uses getNetDueOnDelivery(order) to avoid deducting unverified advance'
);

const srcFiles = walkFiles(path.join(process.cwd(), 'src'), ['.ts', '.tsx', '.css']);
const fontBlackViolations = srcFiles.filter((file) => {
  const content = fs.readFileSync(file, 'utf-8');
  return /\bfont-black\b|font-weight\s*:\s*900/.test(content);
});
assert(
  fontBlackViolations.length === 0,
  'Zero font-black / font-weight: 900 violations across src/',
  fontBlackViolations.join(', ')
);

// ---------------------------------------------------------------------------
// 7. Email Template Typography & Font-Weight Parity Checks
// ---------------------------------------------------------------------------
console.log('\n7. Email Template Font-Weight Parity Checks');
assert(
  EMAIL_FONT_STACK.indexOf("'Inter'") === 0 &&
    EMAIL_FONT_STACK.indexOf("'Roboto'") > 0 &&
    EMAIL_FONT_STACK.indexOf("'Roboto'") < EMAIL_FONT_STACK.indexOf("'Segoe UI'"),
  'EMAIL_FONT_STACK prioritizes Inter then Roboto before Segoe UI (prevents Windows Segoe UI Black fallback)'
);

const sampleOrderEmailHtml = buildResponsiveHtmlEmail({
  templateKey: 'orderConfirmation',
  title: 'Your Order is Confirmed!',
  heading: 'Your Order is Confirmed!',
  greeting: 'Dear Robiul Islam,',
  bodyText: 'Thank you for choosing UniqDrop!',
  orderId: 'UD-48231',
  totalAmount: '1310',
  subtotal: 1190,
  deliveryFee: 120,
  discountAmount: 0,
  items: [{ productName: 'Proposal Rose Ring Box', selectedColor: 'Red', quantity: 1, price: 1190 }],
});

assert(
  !/font-weight:\s*(800|900)\b/i.test(sampleOrderEmailHtml),
  'Order confirmation email HTML contains zero font-weight 800/900 (matches Admin Preview)'
);
assert(
  sampleOrderEmailHtml.includes('fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700'),
  'Email HTML loads Inter 400-700 webfont for supporting mail clients'
);
assert(
  sampleOrderEmailHtml.includes('<!--[if mso]>'),
  'Email HTML includes Outlook MSO fallback font guard'
);

const sampleOtpAndAlertHtml = [
  buildResponsiveHtmlEmail({ templateKey: 'verificationOtp', title: 'OTP', heading: 'Verify', bodyText: 'Code', otpCode: '639 104' }),
  buildResponsiveHtmlEmail({ templateKey: 'adminLowStock', title: 'Low Stock', heading: 'Alert', bodyText: 'Low', productName: 'Test', currentStock: 2, minThreshold: 5 }),
].join('\n');

assert(
  !/font-weight:\s*(800|900)\b/i.test(sampleOtpAndAlertHtml),
  'OTP and Low Stock email HTML contain zero font-weight 800/900'
);

// ---------------------------------------------------------------------------
// 8. Staff & Roles Auth, Token & Storage Security Regression Checks
// ---------------------------------------------------------------------------
console.log('\n8. Staff & Roles Auth, Token & Storage Security Checks');
assert(
  isTrustedApiRequestUrl('/api/admin/staff', '', 'https://uniqdrop.shop') === true &&
    isTrustedApiRequestUrl('https://uniqdrop.shop/api/admin/roles', '', 'https://uniqdrop.shop') === true,
  'isTrustedApiRequestUrl allows same-origin /api/* paths'
);
assert(
  isTrustedApiRequestUrl('https://evil.com/api/collect', '', 'https://uniqdrop.shop') === false &&
    isTrustedApiRequestUrl('//evil.com/api/steal', '', 'https://uniqdrop.shop') === false &&
    isTrustedApiRequestUrl('https://api.cloudinary.com/v1_1/api/upload', '', 'https://uniqdrop.shop') === false,
  'isTrustedApiRequestUrl blocks cross-origin URLs containing /api/ (prevents token leakage)'
);
assert(
  !serverCode.includes('else if (parts.length >= 6)'),
  'Legacy 6-part admin tokens without sessionId/tokenVersion are rejected'
);
assert(
  serverCode.includes('STAFF_DIRECTORY_SORT_ALLOWLIST') && serverCode.includes('MAX_PASSWORD_LENGTH'),
  'Staff directory sortBy allowlist and MAX_PASSWORD_LENGTH scrypt DoS guard are enforced'
);
assert(
  !serverCode.includes("cleanUsername.toLowerCase() === 'admin'"),
  'Hardcoded unconditional "admin" Owner login alias is removed'
);

const localStorageAdminWrites: string[] = [];
function scanAdminLocalStorage(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanAdminLocalStorage(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      if (/localStorage\.setItem\(\s*['"]uniqdrop_admin_(token|user)['"]/.test(text)) {
        localStorageAdminWrites.push(path.relative(process.cwd(), full));
      }
    }
  }
}
scanAdminLocalStorage(path.join(process.cwd(), 'src'));
assert(
  localStorageAdminWrites.length === 0,
  'Zero localStorage.setItem writes for uniqdrop_admin_token or uniqdrop_admin_user across src/',
  localStorageAdminWrites.join(', ')
);

// ---------------------------------------------------------------------------
// 9. Tracking & Pixels Security, Attribution & Integrity Checks (TRK-01..TRK-18)
// ---------------------------------------------------------------------------
console.log('\n9. Tracking & Pixels Security, Attribution & Integrity Checks');

// TRK-01: Custom script size limit, NUL-byte stripping, RBAC & active-admin guard
assert(
  !validateCustomScriptSlot('x'.repeat(MAX_CUSTOM_SCRIPT_LENGTH + 1), 'Header Script').valid,
  'Tracking validator rejects custom script exceeding 16 KB cap (TRK-01)'
);
assert(
  validateCustomScriptSlot('abc\0def', 'Footer Script').sanitized === 'abcdef',
  'Tracking validator strips NUL bytes from custom scripts (TRK-01)'
);
assert(
  serverCode.includes('canEditCustomTrackingScripts') && serverCode.includes("'CUSTOM_SCRIPTS_FORBIDDEN'"),
  'PUT /api/tracking-settings enforces Super Admin / Admin RBAC on customScripts (TRK-01)'
);
const trackingUtilCode = fs.readFileSync(path.join(process.cwd(), 'src', 'utils', 'tracking.ts'), 'utf8');
assert(
  trackingUtilCode.includes('hasActiveAdminSession') &&
    trackingUtilCode.includes('injectCustomHeadNodes') &&
    !trackingUtilCode.includes('} else if (window.__uniqdropActiveGtmId)'),
  'tracking.ts blocks customScripts on active admin sessions, avoids <div> in <head>, and fires GA4+GTM independently (TRK-01, TRK-05, TRK-11)'
);

// TRK-02: No Meta CAPI access_token in URL query string + timeout enforced
assert(
  !/graph\.facebook\.com\/v21\.0\/[^\n]+access_token=/.test(serverCode) &&
    serverCode.includes('Authorization: `Bearer ${decryptedToken}`') &&
    serverCode.includes('AbortSignal.timeout(10000)'),
  'Meta CAPI uses Authorization Bearer header (no URL query token) with 10s timeout (TRK-02)'
);

// TRK-03: Reject client-supplied enc: tokens + fail-closed encryption
assert(
  !validateMetaCapiFields({ enabled: true, pixelId: '123456789012345', accessToken: 'enc:gcm:fake:fake:fake' }).valid,
  'Meta CAPI validator rejects untrusted enc: token blobs from client input (TRK-03)'
);
const smsServiceCode = fs.readFileSync(path.join(process.cwd(), 'src', 'services', 'smsService.ts'), 'utf8');
assert(
  smsServiceCode.includes('Dedicated server encryption key (ENCRYPTION_KEY) is not configured in production.') &&
    smsServiceCode.includes("throw new Error('Failed to encrypt sensitive credential.')"),
  'encryptSensitiveGcm fails closed in production and never returns plaintext on error (TRK-03)'
);

// TRK-04: Targeted partial DB update + skipStoreSettingsSync on PUT /api/tracking-settings
const supabaseServerCode = fs.readFileSync(path.join(process.cwd(), 'src', 'lib', 'supabaseServer.ts'), 'utf8');
assert(
  supabaseServerCode.includes("'trackingSettings'") &&
    serverCode.includes("saveStoreSettingsToSupabase(db.settings, ['trackingSettings'])") &&
    serverCode.includes('saveDb({ skipStoreSettingsSync: true })'),
  'PUT /api/tracking-settings performs targeted tracking_settings UPDATE without duplicate Supabase sync (TRK-04)'
);

// TRK-06: Manual order skip + online gateway deferral + no metaPixel.testEventCode fallback
assert(
  serverCode.includes('isDirectOnlineGatewayOrder') &&
    serverCode.includes('if (!orderData?.isManualOrder)') &&
    !serverCode.includes('capi.testEventCode || tracking.metaPixel?.testEventCode'),
  'Meta CAPI Purchase skips manual orders, defers unpaid direct PGW orders, and removes metaPixel.testEventCode fallback (TRK-06)'
);

// TRK-07 & TRK-08: Rate limit, test-event validation, and import-db tracking validation
assert(
  !validateTrackingTestEventInput('ArbitraryEvilEvent', {}).valid &&
    validateTrackingTestEventInput('PageView', { source: 'Admin Diagnostics' }).valid &&
    !validateTrackingTestEventInput('PageView', { big: 'a'.repeat(5000) }).valid,
  'Tracking test-event validator enforces eventName allowlist and eventData size cap (TRK-07)'
);
assert(
  serverCode.includes('tracking_settings_put:') &&
    serverCode.includes('tracking_test_event:') &&
    serverCode.includes('Invalid backup tracking settings:'),
  'Tracking endpoints have rate limiting and import-db validates trackingSettings (TRK-07, TRK-08)'
);

// TRK-12 & TRK-15: XML control char stripping + trackingContext sanitization + feed cache/rate-limit
assert(
  stripInvalidXmlChars('Hello\x00\x08\x0BWorld\nOK') === 'HelloWorld\nOK',
  'stripInvalidXmlChars strips illegal XML 1.0 control chars while preserving valid whitespace (TRK-12)'
);
assert(
  sanitizeMetaBrowserId('fb.1.1712345678.987654321') === 'fb.1.1712345678.987654321' &&
    sanitizeMetaBrowserId('fb.<script>alert(1)</script>') === '' &&
    sanitizeEventSourceUrl('https://evil.com/phish', 'https://uniqdrop.shop') === 'https://uniqdrop.shop/checkout' &&
    sanitizeEventSourceUrl('https://uniqdrop.shop/checkout?step=2', 'https://uniqdrop.shop') === 'https://uniqdrop.shop/checkout?step=2',
  'trackingContext sanitizers block spoofed external eventSourceUrl and malformed fbp/fbc (TRK-15)'
);
assert(
  serverCode.includes('getCachedFacebookCatalogXml') &&
    serverCode.includes('!isProductOutOfStock(p)') &&
    serverCode.includes("res.removeHeader('Surrogate-Control')"),
  'Meta catalog feeds use isProductOutOfStock, caching, rate limiting, and clean cache headers (TRK-12)'
);

// TRK-09, TRK-10, TRK-14, TRK-16, TRK-18 & Unused Code checks on TrackingPixelsManager
const trackingMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'TrackingPixelsManager.tsx'),
  'utf8'
);
assert(
  trackingMgrCode.includes('isDirtyRef') &&
    trackingMgrCode.includes('savedCapiTokenMask') &&
    !trackingMgrCode.includes('VALID_TRACKING_TABS') &&
    !trackingMgrCode.includes('uniqdrop_tiktok_test_code') &&
    !trackingMgrCode.includes('cookieConsent'),
  'TrackingPixelsManager protects unsaved edits, separates saved token mask, removes dead TikTok/cookieConsent UI & unused code (TRK-09, TRK-10, TRK-14)'
);

// Enterprise Multi-Instance Persistence & Retry Queue Checks
assert(
  supabaseServerCode.includes('claimOrderCapiDispatchInSupabase') &&
    supabaseServerCode.includes("is('capi_dispatched_at', null)") &&
    supabaseServerCode.includes('saveOrderTrackingMetaInSupabase'),
  'Supabase layer provides atomic CAS claim (capi_dispatched_at IS NULL) & persistent order tracking_meta'
);
assert(
  serverCode.includes('claimOrderCapiDispatchInSupabase(order.id') &&
    serverCode.includes('enqueueCapiRetryJob') &&
    serverCode.includes('processCapiRetryQueue') &&
    serverCode.includes('CAPI_RETRY_BACKOFF_MS'),
  'Meta CAPI Purchase uses atomic Postgres CAS deduplication and exponential-backoff background retry queue'
);
assert(
  serverCode.includes('trackingMeta: _stripTrackingMeta') &&
    serverCode.includes('sanitizeOrderForPublicTracking(o)') &&
    serverCode.includes('sanitizeOrderForCustomer(order)'),
  'Public order endpoints strip internal trackingMeta and capiDispatchedAt attribution metadata'
);

// Full-Funnel Dual Tracking (Browser + Server CAPI + Event ID) Checks
assert(
  !validatePublicCapiEventPayload({ eventName: 'Purchase', eventId: 'purchase_fake_12345' }, 'https://uniqdrop.shop').valid,
  'Public CAPI relay strictly rejects forged Purchase events (Purchase remains server-authoritative)'
);
assert(
  validatePublicCapiEventPayload(
    {
      eventName: 'ViewContent',
      eventId: 'vc_1765031880123_abcdef123456',
      eventSourceUrl: 'https://uniqdrop.shop/product/test-item',
      fbp: 'fb.1.1712345678.987654321',
      customData: {
        content_name: 'Test Watch',
        content_ids: ['SKU-1'],
        contents: [{ id: 'SKU-1', quantity: 1, item_price: 1500 }],
        value: 1500,
        currency: 'BDT',
      },
    },
    'https://uniqdrop.shop'
  ).valid,
  'Public CAPI relay accepts valid ViewContent payload with matching eventId and contents'
);
assert(
  trackingUtilCode.includes("window.fbq('track', 'PageView', {}, { eventID: eventId })") &&
    trackingUtilCode.includes("window.fbq('track', 'ViewContent', fbPayload, { eventID: eventId })") &&
    trackingUtilCode.includes("window.fbq('track', 'AddToCart', fbPayload, { eventID: eventId })") &&
    trackingUtilCode.includes("window.fbq('track', 'InitiateCheckout', fbPayload, { eventID: eventId })") &&
    trackingUtilCode.includes("fetch(getApiUrl('/api/tracking/event')") &&
    serverCode.includes("apiRouter.post('/tracking/event'") &&
    serverCode.includes('capi_public_event:'),
  'All 5 funnel events send matching Event IDs with dual Browser + Server CAPI relay and per-IP rate limiting'
);

console.log('\n10. Courier Integration Security, Validation & Integrity Checks');

// COU-03: Strict HTTPS-only + official hostname allowlist + RedX legacy URL normalization
assert(
  !validateCourierBaseUrl('steadfast', 'http://portal.packzy.com/api/v1').valid &&
    !validateCourierBaseUrl('steadfast', 'https://attacker.example.com/api/v1').valid &&
    !validateCourierBaseUrl('pathao', 'https://127.0.0.1/aladdin').valid &&
    validateCourierBaseUrl('steadfast', 'https://portal.packzy.com/api/v1').valid &&
    validateCourierBaseUrl('redx', 'https://openapi.redx.com.bd').normalized === 'https://openapi.redx.com.bd/v1.0.0-beta',
  'Courier baseUrl validator enforces HTTPS-only official host allowlists and normalizes RedX root URL (COU-03, COU-08)'
);

// COU-08: Sandbox mode always resolves sandbox host even when a production baseUrl was previously saved
assert(
  resolveCourierBaseUrl('pathao', { baseUrl: 'https://api-hermes.pathao.com', isSandbox: true }) === 'https://hermes-client-aladdin.pathao.com' &&
    resolveCourierBaseUrl('pathao', { baseUrl: 'https://hermes-client-aladdin.pathao.com', isSandbox: false }) === 'https://api-hermes.pathao.com' &&
    resolveCourierBaseUrl('redx', { baseUrl: 'https://openapi.redx.com.bd', isSandbox: true }) === 'https://sandbox.redx.com.bd/v1.0.0-beta' &&
    resolveCourierBaseUrl('carrybee', { baseUrl: 'https://api.carrybee.com', isSandbox: true }) === 'https://stage-sandbox.carrybee.com',
  'resolveCourierBaseUrl respects isSandbox toggle over stale production/sandbox URLs (COU-08)'
);

// COU-07: Safe courier status text mapping (no false Delivered on undelivered/pending/partial)
assert(
  mapCourierStatusText('delivered') === 'Delivered' &&
    mapCourierStatusText('Order_Delivered') === 'Delivered' &&
    mapCourierStatusText('undelivered') === 'In Transit' &&
    mapCourierStatusText('not_delivered') === 'In Transit' &&
    mapCourierStatusText('delivered_approval_pending') === 'In Transit' &&
    mapCourierStatusText('partial_delivered') === 'In Transit' &&
    mapCourierStatusText('returned') === 'Returned' &&
    mapCourierStatusText('cancelled') === 'Cancelled',
  'mapCourierStatusText blocks false Delivered on undelivered/not_delivered/pending/partial statuses (COU-07)'
);

// COU-10: COD settlement strictly restricted to Delivered consignments with positive COD
assert(
  !canSettleConsignmentCod({ courierStatus: 'Cancelled', settlementStatus: 'Unsettled', codAmount: 1000 }).ok &&
    !canSettleConsignmentCod({ courierStatus: 'Returned', settlementStatus: 'Unsettled', codAmount: 1000 }).ok &&
    !canSettleConsignmentCod({ courierStatus: 'In Transit', settlementStatus: 'Unsettled', codAmount: 1000 }).ok &&
    !canSettleConsignmentCod({ courierStatus: 'Delivered', settlementStatus: 'Unsettled', codAmount: 0 }).ok &&
    !canSettleConsignmentCod({ courierStatus: 'Delivered', settlementStatus: 'Settled', codAmount: 1000 }).ok &&
    canSettleConsignmentCod({ courierStatus: 'Delivered', settlementStatus: 'Unsettled', codAmount: 1000 }).ok,
  'canSettleConsignmentCod enforces Delivered status and positive unsettled COD (COU-10)'
);

// COU-13: Effective courier settings validator catches incomplete Pathao credentials & non-numeric store IDs
assert(
  !validateEffectiveCourierSettings(
    {
      defaultCourier: 'Pathao',
      pickupAddress: { senderName: 'UniqDrop', senderPhone: '01914575749', pickupAddress: 'Dhaka', pickupCity: 'Dhaka' },
      steadfast: { enabled: false, apiKey: '', secretKey: '', baseUrl: 'https://portal.packzy.com/api/v1', isSandbox: false },
      pathao: { enabled: true, apiKey: 'id', clientId: 'id', apiSecret: 'sec', clientSecret: 'sec', username: '', password: '', storeId: 'abc', baseUrl: '', isSandbox: false },
      carrybee: { enabled: false, clientId: '', clientSecret: '', clientContext: '', storeId: '', baseUrl: '', isSandbox: false },
      redx: { enabled: false, apiToken: '', pickupStoreId: 'not-a-num', baseUrl: '', isSandbox: false },
    },
    {
      hasSteadfastApiKey: false,
      hasSteadfastSecretKey: false,
      hasPathaoClientId: true,
      hasPathaoClientSecret: true,
      hasPathaoPassword: false,
      hasCarryBeeClientId: false,
      hasCarryBeeClientSecret: false,
      hasCarryBeeClientContext: false,
      hasRedxApiToken: false,
    }
  ).valid,
  'Courier settings validator rejects incomplete Pathao config and non-numeric Store IDs (COU-13)'
);

// COU-17: WhatsApp phone formatting never doubles 88 prefix
assert(
  formatBdPhoneForWhatsApp('01712345678') === '8801712345678' &&
    formatBdPhoneForWhatsApp('8801712345678') === '8801712345678' &&
    formatBdPhoneForWhatsApp('+8801712345678') === '8801712345678',
  'formatBdPhoneForWhatsApp normalizes 01/880/+880 numbers without duplicating 88 prefix (COU-17)'
);

// COU-01, COU-05, COU-06, COU-07, COU-11, COU-15: Server-side security & integrity contracts
assert(
  !serverCode.includes('function verifyCourierWebhookAuth(req: express.Request, courier: \'steadfast\' | \'pathao\'): boolean {\n  if (isRequestAdminAuthenticated(req)) return true;') &&
    !serverCode.includes('dec.webhookSecret || dec.pathao?.clientSecret || dec.pathao?.apiSecret') &&
    serverCode.includes("saveStoreSettingsToSupabase(db.settings, ['courierSettings'])") &&
    serverCode.includes('ensureCourierSecretsEncryptedAtRest') &&
    serverCode.includes('webhookSecret: remoteCourier.webhookSecret || localCourier.webhookSecret') &&
    serverCode.includes('consignmentId is required when using forceStatus.') &&
    serverCode.includes('courier_settings_put:') &&
    serverCode.includes('courier_wh_sf:') &&
    serverCode.includes('Invalid backup courier settings:'),
  'Server enforces webhook auth isolation, targeted courier_settings save, webhookSecret sync, forceStatus scoping, and rate limits (COU-01..COU-15)'
);

const courierMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'CourierManager.tsx'),
  'utf8'
);
const shopCtxCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'context', 'ShopContext.tsx'),
  'utf8'
);
assert(
  courierMgrCode.includes('isDirtyRef') &&
    courierMgrCode.includes('getAbsoluteWebhookUrl') &&
    courierMgrCode.includes("selectedCourier !== 'Steadfast'") &&
    shopCtxCode.includes("localStorage.removeItem('uniqdrop_courier_consignments')"),
  'CourierManager protects unsaved edits, generates absolute webhook URLs, hides Steadfast sandbox toggle, and ShopContext clears consignment PII on logout (COU-08, COU-09, COU-14, COU-16)'
);

console.log('\n11. Stock & Inventory Security, Integrity & Concurrency Checks');

const inventoryMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'InventoryManager.tsx'),
  'utf8'
);
const supaServerCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'lib', 'supabaseServer.ts'),
  'utf8'
);
const stockMigrationCode = fs.readFileSync(
  path.join(process.cwd(), 'migrations', '042_stock_inventory_security_and_integrity_hardening.sql'),
  'utf8'
);

// INV-01, INV-10, INV-16: Migration 042 enforces immutable stock_movements RLS, CHECK constraints, atomic RPC, and drops duplicate index
assert(
  stockMigrationCode.includes('REVOKE ALL ON TABLE public.stock_movements FROM authenticated;') &&
    stockMigrationCode.includes('ALTER TABLE public.stock_movements FORCE ROW LEVEL SECURITY;') &&
    stockMigrationCode.includes('CREATE POLICY "Admin select stock_movements"') &&
    stockMigrationCode.includes('DROP INDEX IF EXISTS public.idx_stock_movements_prod;') &&
    stockMigrationCode.includes('CREATE OR REPLACE FUNCTION public.adjust_product_stock_atomic') &&
    stockMigrationCode.includes('FOR UPDATE;') &&
    stockMigrationCode.includes('products_stock_quantity_nonnegative') &&
    stockMigrationCode.includes('stock_movements_change_qty_nonzero'),
  'Migration 042 enforces immutable stock_movements RLS, atomic FOR UPDATE RPC, CHECK constraints, and drops redundant index (INV-01, INV-10, INV-16)'
);

// INV-02, INV-04, INV-05, INV-06, INV-07, INV-08, INV-09, INV-13: Server-side stock security & integrity contracts
assert(
  serverCode.includes('function withProductStockLock') &&
    serverCode.includes("requireAnyPermission([['stock', 'edit'], ['stock', 'create']])") &&
    serverCode.includes('stock_adjust:') &&
    serverCode.includes('Number.isInteger(delta)') &&
    serverCode.includes('MANUAL_STOCK_ADJUSTMENT_REASONS.has(rawReason)') &&
    serverCode.includes('This product tracks stock at the base product level, not per variant.') &&
    serverCode.includes('adjustProductStockAtomicInSupabase') &&
    serverCode.includes('fetchStockLedgerFromSupabase') &&
    serverCode.includes("apiRouter.get('/admin/stock-summary', requirePermission('stock', 'view')") &&
    serverCode.includes("actionType: 'access_denied'") &&
    !serverCode.includes('prod.variants.forEach((v) => {\n          const isMatch'),
  'Server enforces per-product stock lock, atomic RPC, strict validation, rate limiting, RBAC audit logging, paginated ledger, and single-variant order delta (INV-02..INV-09)'
);

// INV-02, INV-03, INV-11, INV-12, INV-14, INV-15, INV-17: Frontend Stock & Inventory contracts
assert(
  !inventoryMgrCode.includes('via.placeholder.com') &&
    !inventoryMgrCode.includes('as any') &&
    !inventoryMgrCode.includes('Math.max(0, qty - reserved)') &&
    inventoryMgrCode.includes('/api/admin/stock-summary') &&
    inventoryMgrCode.includes('paginated: \'true\'') &&
    inventoryMgrCode.includes('isLoading={loadingLedger}') &&
    inventoryMgrCode.includes('handleExportOverviewCsv') &&
    inventoryMgrCode.includes('handleExportLedgerCsv') &&
    inventoryMgrCode.includes("can('stock', 'edit') || can('stock', 'create')") &&
    shopCtxCode.includes('rollbackOptimisticState') &&
    supaServerCode.includes('export async function adjustProductStockAtomicInSupabase') &&
    supaServerCode.includes('export async function fetchStockLedgerFromSupabase'),
  'InventoryManager & ShopContext fix double-deduction, variant protection, paginated ledger, CSV exports, error propagation, and clean fallback icons (INV-02, INV-03, INV-11..INV-17)'
);

console.log('\n12. Shipping Zones Security, Integrity & Resolution Checks');

const shippingMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'ShippingZonesManager.tsx'),
  'utf8'
);
const shippingMigrationCode = fs.readFileSync(
  path.join(process.cwd(), 'migrations', '043_shipping_zones_security_and_integrity_hardening.sql'),
  'utf8'
);

// SHP-04: Canonical 64 districts & spelling alias normalization
assert(
  CANONICAL_BD_DISTRICTS.length === 64 &&
    new Set(CANONICAL_BD_DISTRICTS).size === 64 &&
    CANONICAL_BD_DISTRICTS.includes('Chapainawabganj') &&
    normalizeShippingDistrict('Chapai Nawabganj') === 'Chapainawabganj' &&
    normalizeShippingDistrict('Dhaka City') === 'Dhaka' &&
    normalizeShippingDistrict('Chittagong') === 'Chattogram',
  'Canonical 64 BD districts list and alias normalization resolve Chapai Nawabganj, Dhaka City, and Chittagong accurately (SHP-04)'
);

// SHP-03: Zone resolution respects displayOrder ASC and evaluates catch-all zones before inside/outside fallback
const testZones: any[] = [
  { id: 'z-out', name: 'Outside Dhaka', code: 'outside_dhaka', rate: 120, districts: ['Sylhet'], isActive: true, displayOrder: 3 },
  { id: 'z-catch', name: 'Rest of Bangladesh', code: 'rest_bd', rate: 150, districts: [], isActive: true, displayOrder: 2 },
  { id: 'z-prio', name: 'Priority Sylhet', code: 'prio_sylhet', rate: 90, districts: ['Sylhet'], isActive: true, displayOrder: 1 },
  { id: 'z-in', name: 'Inside Dhaka', code: 'inside_dhaka', rate: 80, districts: ['Dhaka'], isActive: true, displayOrder: 4 },
];
assert(
  resolveShippingZone(testZones, 'Sylhet')?.id === 'z-prio' &&
    resolveShippingZone(testZones, 'Rajshahi', 'Outside Dhaka')?.id === 'z-catch' &&
    resolveShippingZone(testZones, 'Dhaka', 'Inside Dhaka')?.id === 'z-in' &&
    resolveShippingZone(testZones, undefined, 'Outside Dhaka')?.id === 'z-out',
  'resolveShippingZone respects displayOrder ASC, honors catch-all zones for unmatched districts, and resolves pill hints cleanly (SHP-03)'
);

// SHP-05: Shipping zone payload validation blocks duplicate codes (409), Infinity/negative rates, and sanitizes districts
const dupCheck = validateShippingZonePayload(
  { name: 'Another Inside', code: 'inside_dhaka', rate: 70 },
  { existingZones: testZones }
);
const infCheck = validateShippingZonePayload(
  { name: 'Bad Rate', code: 'bad_rate', rate: Infinity },
  { existingZones: testZones }
);
const validCheck = validateShippingZonePayload(
  { name: 'North Express', code: 'North Express!!', rate: 110, districts: ['Chapai Nawabganj', 'Dhaka City', 'Dhaka', 123 as any] },
  { existingZones: testZones }
);
const importedClean = sanitizeImportedShippingZones([
  { id: 'z1', name: 'Zone A', code: 'zone_a', rate: -50, districts: ['Chapai Nawabganj'] },
  { id: 'z1', name: 'Zone B', code: 'zone_a', rate: 99, districts: ['Dhaka'] },
]);
assert(
  !dupCheck.valid &&
    dupCheck.status === 409 &&
    !infCheck.valid &&
    infCheck.status === 400 &&
    validCheck.valid &&
    validCheck.data?.code === 'north_express' &&
    validCheck.data?.districts.includes('Chapainawabganj') &&
    validCheck.data?.districts.filter((d) => d === 'Dhaka').length === 1 &&
    importedClean.length === 2 &&
    importedClean[0].rate === 0 &&
    importedClean[0].id !== importedClean[1].id &&
    importedClean[0].code !== importedClean[1].code,
  'Shipping zone validator blocks duplicate codes (409), Infinity/negative rates, and sanitizes districts & imported zones (SHP-05)'
);

// SHP-02, SHP-14: Migration 043 enforces FORCE RLS, revokes anon writes/TRUNCATE, adds CHECK constraints, drops duplicate index
assert(
  shippingMigrationCode.includes('DROP INDEX IF EXISTS public.idx_shipping_zones_code;') &&
    shippingMigrationCode.includes('REVOKE ALL ON TABLE public.shipping_zones FROM anon;') &&
    shippingMigrationCode.includes('ALTER TABLE public.shipping_zones FORCE ROW LEVEL SECURITY;') &&
    shippingMigrationCode.includes('shipping_zones_rate_nonnegative') &&
    shippingMigrationCode.includes('shipping_zones_code_format_valid'),
  'Migration 043 hardens shipping_zones grants, FORCE RLS, CHECK constraints, and drops redundant index (SHP-02, SHP-14)'
);

// SHP-01, SHP-05, SHP-06, SHP-11: Server enforces server-generated POST id, lock, rate limit, exact canonical settings sync, and delete guards
assert(
  !serverCode.includes('id: req.body.id || `zone-${Date.now()}`') &&
    serverCode.includes('function withShippingZoneLock') &&
    serverCode.includes('shipping_zone_mut:') &&
    serverCode.includes("saveShippingZoneToSupabaseDetailed(newZone, { mode: 'create' })") &&
    serverCode.includes("saveShippingZoneToSupabaseDetailed(updatedZone, { mode: 'update' })") &&
    serverCode.includes('syncDeliveryChargeSettingInSupabase') &&
    serverCode.includes('Cannot delete the last active shipping zone.') &&
    serverCode.includes('sanitizeImportedShippingZones(importedData.shippingZones)'),
  'Server prevents POST id overwrite bypass, enforces concurrency lock, rate limiting, canonical settings sync, and delete guards (SHP-01, SHP-05, SHP-06, SHP-11)'
);

// SHP-07..SHP-15 & Unused Code: ShippingZonesManager UI & ShopContext contracts
assert(
  !shippingMgrCode.includes('BD_DIVISIONS') &&
    !shippingMgrCode.includes('Chapai Nawabganj') &&
    !shippingMgrCode.includes('updateSettings(') &&
    shippingMgrCode.includes("searchableFields={['name', 'code', 'estimatedDeliveryDays', 'districts']}") &&
    shippingMgrCode.includes("canExport={can('site_settings', 'export')}") &&
    shippingMgrCode.includes('isLoading={loading && zones.length === 0}') &&
    shippingMgrCode.includes('onExportCsv={handleExportCsv}') &&
    shippingMgrCode.includes('togglingId') &&
    shippingMgrCode.includes('overlappingDistricts') &&
    shopCtxCode.includes("localStorage.removeItem('uniqdrop_admin_shipping_zones')"),
  'ShippingZonesManager & ShopContext fix district search, RBAC export gating, loading/error states, overlap warnings, CSV export, and unused code (SHP-07..SHP-15)'
);

console.log('\n13. Categories Security, Integrity, Validation & Cleanup Checks');

const categoryMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'CategoryManager.tsx'),
  'utf8'
);
const categoryMigrationCode = fs.readFileSync(
  path.join(process.cwd(), 'migrations', '044_categories_security_and_integrity_hardening.sql'),
  'utf8'
);
const adminLayoutCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'AdminLayout.tsx'),
  'utf8'
);
const typesIndexCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'types', 'index.ts'),
  'utf8'
);
const imageUploadCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'utils', 'imageUpload.ts'),
  'utf8'
);

// CAT-04: Category asset URL & subcategory & payload & reorder validation
assert(
  isSafeCategoryAssetUrl('') &&
    isSafeCategoryAssetUrl('/images/cat.png') &&
    isSafeCategoryAssetUrl('https://res.cloudinary.com/demo/image/upload/cat.webp') &&
    !isSafeCategoryAssetUrl('//evil.com/x.png') &&
    !isSafeCategoryAssetUrl('javascript:alert(1)') &&
    !isSafeCategoryAssetUrl('data:image/svg+xml;base64,PHN2Zz4='),
  'isSafeCategoryAssetUrl allows safe https/relative URLs and blocks javascript:, data:, and protocol-relative URLs (CAT-04)'
);

const sampleCats: any[] = [
  { id: 'cat-1', name: 'Smart Gadgets', slug: 'smart-gadgets', displayOrder: 1, isFeatured: true, isDeleted: false },
  { id: 'cat-2', name: 'Home Decor', slug: 'home-decor', displayOrder: 2, isFeatured: true, isDeleted: false },
];

const reservedSlugRes = validateCategoryPayload(
  { name: 'All Items', slug: 'all' },
  { existingCategories: sampleCats }
);
const reorderSlugRes = validateCategoryPayload(
  { name: 'Reorder', slug: 'reorder' },
  { existingCategories: sampleCats }
);
const badSubRes = validateCategoryPayload(
  { name: 'Audio', slug: 'audio', subcategories: ['Headphones', 123 as any] },
  { existingCategories: sampleCats }
);
const base64ImgRes = validateCategoryPayload(
  { name: 'Audio', slug: 'audio', image: 'data:image/png;base64,AAAA' },
  { existingCategories: sampleCats }
);
const dupCatRes = validateCategoryPayload(
  { name: 'smart gadgets', slug: 'different-slug' },
  { existingCategories: sampleCats }
);
const nonAsciiNoSlugRes = validateCategoryPayload(
  { name: 'ইলেকট্রনিক্স' },
  { existingCategories: sampleCats }
);
const validCatRes = validateCategoryPayload(
  {
    name: '  Gaming   Gear ',
    slug: 'Gaming Gear!!',
    description: 'Keyboards & mice',
    image: 'https://res.cloudinary.com/demo/image/upload/gaming.png',
    subcategories: [' Mice ', 'mice', 'Keyboards'],
    displayOrder: 3,
  },
  { existingCategories: sampleCats }
);
const badReorderRes = validateCategoryReorderPayload({ categories: [] }, sampleCats);
const nanReorderRes = validateCategoryReorderPayload(
  { categories: [{ id: 'cat-1', displayOrder: 'abc' }] },
  sampleCats
);
const okReorderRes = validateCategoryReorderPayload(
  { categories: [{ id: 'cat-2', displayOrder: 1 }, { id: 'cat-1', displayOrder: 2 }] },
  sampleCats
);

assert(
  !reservedSlugRes.valid &&
    !reorderSlugRes.valid &&
    !badSubRes.valid &&
    !base64ImgRes.valid &&
    !dupCatRes.valid &&
    dupCatRes.status === 409 &&
    !nonAsciiNoSlugRes.valid &&
    validCatRes.valid &&
    validCatRes.data?.name === 'Gaming Gear' &&
    validCatRes.data?.slug === 'gaming-gear' &&
    validCatRes.data?.subcategories.length === 2 &&
    !badReorderRes.valid &&
    !nanReorderRes.valid &&
    okReorderRes.valid &&
    okReorderRes.items?.length === 2 &&
    normalizeCategorySlug('Smart & Watch') === 'smart-watch' &&
    validateAndSanitizeSubcategories(['A', 'a', ' B ']).subcategories.length === 2,
  'Category payload & reorder validators block reserved slugs, non-string subcategories, base64 images, duplicates (409), non-ASCII empty slugs, and invalid reorders (CAT-04)'
);

// CAT-01, CAT-02, CAT-05, CAT-07, CAT-08, CAT-09, CAT-10, CAT-11: Backend security & integrity contracts
assert(
  !serverCode.includes("['/products', '/categories', '/banners']") &&
    !serverCode.includes("['/products', '/banners']") &&
    !serverCode.includes("['/banners']") &&
    !serverCode.includes('cloudinaryUploadMiddleware') &&
    serverCode.includes("targetFolder === 'uniqdrop_categories'") &&
    !serverCode.includes('id: req.body.id || `cat-${Date.now()}`') &&
    serverCode.includes('category_mut:') &&
    serverCode.includes("saveCategoryToSupabaseDetailed(createdCat, { mode: 'insert' })") &&
    serverCode.includes("saveCategoryToSupabaseDetailed(updatedCat, { mode: 'upsert' })") &&
    serverCode.includes('bulkUpdateCategoryFeaturedInSupabase') &&
    serverCode.includes("code: 'CATEGORY_IN_USE'") &&
    serverCode.includes("apiRouter.patch('/categories/bulk-featured', requirePermission('categories', 'edit')") &&
    !serverCode.includes('data.categories.length > 0') &&
    !supaServerCode.includes('payload.slug = `${c.slug}-${Date.now().toString(36)}`') &&
    supaServerCode.includes('export async function saveCategoryToSupabaseDetailed') &&
    supaServerCode.includes('export async function bulkUpdateCategoryFeaturedInSupabase') &&
    supaServerCode.includes('export async function deleteCategoryFromSupabase'),
  'Server removes /categories from pre-RBAC cloudinaryUploadMiddleware, enforces server-side POST ID, rate limits, delete dependency check, bulk featured endpoint, and no silent slug mutation (CAT-01..CAT-11)'
);

// CAT-03 & Unused Index: Migration 044 enforces FORCE RLS, revokes anon writes/TRUNCATE, adds CHECK constraints, drops idx_categories_parent_id
assert(
  categoryMigrationCode.includes('DROP INDEX IF EXISTS public.idx_categories_parent_id;') &&
    categoryMigrationCode.includes('REVOKE ALL ON TABLE public.categories FROM anon;') &&
    categoryMigrationCode.includes('ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;') &&
    categoryMigrationCode.includes('categories_slug_format_valid') &&
    categoryMigrationCode.includes('categories_image_url_safe') &&
    categoryMigrationCode.includes('categories_subcategories_is_array') &&
    categoryMigrationCode.includes('idx_categories_slug_lower_unique') &&
    categoryMigrationCode.includes('idx_categories_name_lower_unique') &&
    categoryMigrationCode.includes('trg_categories_set_updated_at'),
  'Migration 044 hardens public.categories grants, FORCE RLS, CHECK constraints, case-insensitive unique indexes, updated_at trigger, and drops unused index (CAT-03)'
);

// CAT-04, CAT-05, CAT-06, CAT-10, CAT-12, CAT-13 & Unused Code: Frontend & cleanup contracts
assert(
  categoryMgrCode.includes('strictCdn: true') &&
    categoryMgrCode.includes('bulkUpdateCategoryFeatured') &&
    categoryMgrCode.includes('isReordering') &&
    categoryMgrCode.includes('Reassign Products Before Deleting') &&
    !categoryMgrCode.includes('handleAddEditSubcategory') &&
    !categoryMgrCode.includes('handleAddModalSubcategory') &&
    categoryMgrCode.includes('handleCommitRenameSubcategory') &&
    categoryMgrCode.includes('handleMoveSubcategory') &&
    categoryMgrCode.includes('handleSaveSubcategory') &&
    categoryMgrCode.includes("can('categories', 'edit') && activeCategories.length > 0") &&
    categoryMgrCode.includes('font-black') === false &&
    imageUploadCode.includes("folder === 'uniqdrop_categories'") &&
    !shopCtxCode.includes('if (!Array.isArray(cRes) || cRes.length === 0) return;') &&
    shopCtxCode.includes('bulkUpdateCategoryFeatured') &&
    !fs.existsSync(path.join(process.cwd(), 'src', 'components', 'home', 'CategoryGrid.tsx')) &&
    !adminLayoutCode.includes('export type CatalogSubTab') &&
    !adminLayoutCode.includes("sub.id === 'categories' && activeAdminSubTab === 'categories'") &&
    !typesIndexCode.includes('seoKeywords?: string[];\n  isDeleted?: boolean;\n  deletedAt?: string;\n}\n\nexport interface CartItem'),
  'CategoryManager, ShopContext, imageUpload, AdminLayout & unused code cleanup satisfy all security, RBAC, UX, and typography rules (CAT-04..CAT-13)'
);

console.log('\n14. Product Catalog Security, XSS, RBAC, Integrity & Cleanup Checks');

const productMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'ProductManager.tsx'),
  'utf8'
);
const productFormCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'ProductFormPage.tsx'),
  'utf8'
);
const brandMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'BrandManager.tsx'),
  'utf8'
);
const attrMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'AttributeManager.tsx'),
  'utf8'
);
const productDescCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'utils', 'productDescription.tsx'),
  'utf8'
);
const catalogMigrationCode = fs.readFileSync(
  path.join(process.cwd(), 'migrations', '045_product_catalog_security_and_integrity_hardening.sql'),
  'utf8'
);

// CATLG-01 & CATLG-02: Strict rich HTML sanitizer & JSON-LD escape
const xssSvg = sanitizeProductRichHtml('<svg/onload=alert(1)><p>Hello</p>');
const xssImg = sanitizeProductRichHtml('<img src=x/onerror=alert(1) alt="pic">');
const xssDetails = sanitizeProductRichHtml('<details open ontoggle="alert(1)">Trap</details>');
const xssEntityJs = sanitizeProductRichHtml('<a href="java&#x09;script:alert(1)">Click</a>');
const xssNestedScript = sanitizeProductRichHtml('<scr<script>ipt>alert(1)</scr</script>ipt><p>Safe</p>');
const xssBadIframe = sanitizeProductRichHtml('<iframe src="https://evil.example/phish"></iframe>');
const safeYoutube = sanitizeProductRichHtml(
  '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" allowfullscreen></iframe><p style="font-weight: 900; color: #111">Bold</p>'
);
const jsonLdSafe = safeJsonLdStringify({ name: '</script><script>alert(1)</script>' });

assert(
  !xssSvg.toLowerCase().includes('<svg') &&
    !xssSvg.toLowerCase().includes('onload') &&
    xssSvg.includes('<p>Hello</p>') &&
    !xssImg.toLowerCase().includes('onerror') &&
    !xssDetails.toLowerCase().includes('ontoggle') &&
    !xssEntityJs.toLowerCase().includes('javascript:') &&
    !xssNestedScript.toLowerCase().includes('<script') &&
    xssNestedScript.includes('<p>Safe</p>') &&
    !xssBadIframe.toLowerCase().includes('evil.example') &&
    safeYoutube.includes('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ') &&
    !safeYoutube.includes('font-weight: 900') &&
    !jsonLdSafe.includes('</script>') &&
    jsonLdSafe.includes('\\u003c/script\\u003e') &&
    escapeHtmlText('" onclick="alert(1)') === '&quot; onclick=&quot;alert(1)' &&
    productDescCode.includes('sanitizeProductRichHtml'),
  'sanitizeProductRichHtml & safeJsonLdStringify neutralize SVG/img/details/entity-JS/nested-script/untrusted-iframe/JSON-LD XSS while preserving safe content & YouTube embeds (CATLG-01, CATLG-02)'
);

// CATLG-04: Public product sanitizer strips costPrice on product & variants
const publicProd = sanitizeProductForPublic({
  id: 'p1',
  name: 'Smart Watch',
  salePrice: 1200,
  costPrice: 650,
  variants: [{ id: 'v1', name: 'Black', price: 1200, costPrice: 600 } as any],
} as any);
assert(
  !('costPrice' in publicProd) &&
    Array.isArray(publicProd.variants) &&
    !('costPrice' in (publicProd.variants[0] as any)),
  'sanitizeProductForPublic strips costPrice from both product and variant objects (CATLG-04)'
);

// CATLG-02, CATLG-07, CATLG-12, CATLG-13: Product, Brand, Attribute payload validators
const badBrandJs = validateBrandPayload(
  { name: 'EvilBrand', website: 'javascript:alert(1)' },
  { existingBrands: [] }
);
const okBrand = validateBrandPayload(
  { name: '  Apple  ', origin: 'USA', website: 'https://apple.com', logoUrl: 'https://res.cloudinary.com/demo/image/upload/apple.png' },
  { existingBrands: [] }
);
const dupBrand = validateBrandPayload(
  { name: 'apple' },
  { existingBrands: [{ id: 'b1', name: 'Apple' }] }
);
const badAttrType = validateAttributePayload(
  { name: 'Color', type: 'script' as any, values: [{ label: 'Red', value: '#ff0000' }] },
  { existingAttributes: [] }
);
const badAttrHex = validateAttributePayload(
  { name: 'Color', type: 'color', values: [{ label: 'Red', value: 'red', colorCode: 'not-a-hex' }] },
  { existingAttributes: [] }
);
const okAttr = validateAttributePayload(
  { name: 'Color', type: 'color', values: [{ label: 'Crimson', value: 'crimson', colorCode: '#DC2626' }] },
  { existingAttributes: [] }
);
const badProdPrice = validateProductPayload(
  { name: 'Gadget', category: 'Smart Gadgets', regularPrice: 1000, salePrice: -10 },
  { existingProducts: [], mode: 'create' }
);
const badProdImg = validateProductPayload(
  { name: 'Gadget', category: 'Smart Gadgets', regularPrice: 1000, salePrice: 900, images: ['javascript:alert(1)'] },
  { existingProducts: [], mode: 'create' }
);
const okProd = validateProductPayload(
  {
    name: 'Pro Lamp',
    category: 'Smart Gadgets',
    regularPrice: 2000,
    salePrice: 1500,
    fullDescription: '<p>Great lamp</p><script>alert(1)</script>',
    images: ['https://res.cloudinary.com/demo/image/upload/lamp.webp'],
  },
  { existingProducts: [], mode: 'create' }
);

assert(
  !badBrandJs.valid &&
    okBrand.valid &&
    okBrand.data?.name === 'Apple' &&
    !dupBrand.valid &&
    dupBrand.status === 409 &&
    !badAttrType.valid &&
    !badAttrHex.valid &&
    okAttr.valid &&
    okAttr.data?.slug === 'color' &&
    !badProdPrice.valid &&
    !badProdImg.valid &&
    okProd.valid &&
    !String(okProd.data?.fullDescription || '').includes('<script') &&
    isSafeCatalogAssetUrl('https://res.cloudinary.com/demo/image/upload/a.png') &&
    !isSafeCatalogAssetUrl('data:image/svg+xml;base64,PHN2Zz4=') &&
    isSafeCatalogLinkUrl('mailto:support@uniqdrop.shop') &&
    !isSafeCatalogLinkUrl('javascript:alert(1)') &&
    isSafeExternalHttpUrl('https://uniqdrop.shop') &&
    !isSafeExternalHttpUrl('javascript:void(0)'),
  'Product, Brand & Attribute payload validators reject XSS URLs, invalid types/hex/prices, and duplicate names/slugs (CATLG-02, CATLG-07, CATLG-12, CATLG-13)'
);

// CATLG-01..CATLG-15: Backend API & persistence security contracts
assert(
  !serverCode.includes("['/products', '/banners']") &&
    !serverCode.includes("req.path === '/admin/attributes'") &&
    !serverCode.includes("req.path === '/admin/brands'") &&
    !serverCode.includes('id: req.body.id || `prod-${Date.now()}`') &&
    !serverCode.includes('id: req.body.id || `brand-${Date.now()}`') &&
    !serverCode.includes('id: req.body.id || `attr-${Date.now()}`') &&
    serverCode.includes('sanitizeProductForPublic') &&
    serverCode.includes('safeJsonLdStringify(productSchema)') &&
    serverCode.includes("saveProductToSupabaseDetailed(createdProd, { mode: 'insert' })") &&
    serverCode.includes("saveBrandToSupabaseDetailed(brandItem, { mode: 'insert' })") &&
    serverCode.includes("saveAttributeToSupabaseDetailed(newAttr, { mode: 'insert' })") &&
    serverCode.includes('product_mut:') &&
    serverCode.includes('brand_mut:') &&
    serverCode.includes('attr_mut:') &&
    serverCode.includes('withProductStockLock') &&
    !serverCode.includes('buildUniqueAttributeSlug') &&
    !supaServerCode.includes('export async function hardDeleteFromSupabase') &&
    !supaServerCode.includes('export async function updateProductDisplayOrderInSupabase') &&
    supaServerCode.includes('export async function saveProductToSupabaseDetailed') &&
    supaServerCode.includes('export async function saveBrandToSupabaseDetailed') &&
    supaServerCode.includes('export async function saveAttributeToSupabaseDetailed'),
  'Server & supabaseServer enforce server-side IDs, admin RBAC on /admin/brands & /admin/attributes, stock-edit lock/RBAC, rate limits, public costPrice stripping, SSR JSON-LD safety, and unused helper removal (CATLG-01..CATLG-15)'
);

// CATLG-04 & CATLG-06 & Unused Indexes: Migration 045 DB hardening checks
const anonProductsGrantBlock =
  catalogMigrationCode.match(/GRANT SELECT \([\s\S]*?\) ON TABLE public\.products TO anon;/)?.[0] || '';
assert(
  catalogMigrationCode.includes('DROP INDEX IF EXISTS public.idx_products_sku;') &&
    catalogMigrationCode.includes('DROP INDEX IF EXISTS public.idx_products_slug;') &&
    catalogMigrationCode.includes('DROP INDEX IF EXISTS public.idx_attributes_slug;') &&
    catalogMigrationCode.includes('REVOKE ALL ON TABLE public.products FROM anon;') &&
    anonProductsGrantBlock.length > 0 &&
    !anonProductsGrantBlock.includes('cost_price') &&
    catalogMigrationCode.includes("COALESCE(product_status, 'active') = 'active'") &&
    catalogMigrationCode.includes('ALTER TABLE public.brands FORCE ROW LEVEL SECURITY;') &&
    catalogMigrationCode.includes('ALTER TABLE public.product_attributes FORCE ROW LEVEL SECURITY;') &&
    catalogMigrationCode.includes('trg_products_set_updated_at') &&
    catalogMigrationCode.includes('trg_brands_set_updated_at') &&
    catalogMigrationCode.includes('trg_product_attributes_set_updated_at'),
  'Migration 045 hardens products/brands/product_attributes RLS, revokes anon cost_price read & write/TRUNCATE grants, adds CHECK constraints & updated_at triggers, and drops duplicate indexes (CATLG-04, CATLG-06)'
);

// CATLG-01..CATLG-16 & Unused Code & Typography: Frontend Product Catalog components & ShopContext
assert(
  !productMgrCode.includes('window.confirm') &&
    !productMgrCode.includes("confirm('Are you sure") &&
    !productMgrCode.includes('initialOpenAdd') &&
    !productMgrCode.includes('requireAdvanceDelivery') &&
    productMgrCode.includes('AdminConfirmDialog') &&
    productMgrCode.includes('getAdminAuthHeaders') &&
    productMgrCode.includes("can('products', 'export')") &&
    productMgrCode.includes('PAGE_SIZE') &&
    !productMgrCode.includes('font-black') &&
    !productFormCode.includes('window.confirm') &&
    !productFormCode.includes('80 * 1024 * 1024') &&
    !productFormCode.includes('photo-1526170375885-4d8ecf77b99f') &&
    !productFormCode.includes('insertShortHtmlAtCaret') &&
    productFormCode.includes('sanitizeProductRichHtml') &&
    productFormCode.includes('escapeHtmlText') &&
    productFormCode.includes('strictCdn: true') &&
    productFormCode.includes('canSubmitProduct') &&
    productFormCode.includes('canEditStock') &&
    !productFormCode.includes('font-black') &&
    brandMgrCode.includes('getAdminAuthHeaders') &&
    brandMgrCode.includes('isSafeExternalHttpUrl') &&
    brandMgrCode.includes('validateBrandPayload') &&
    !brandMgrCode.includes('font-black') &&
    attrMgrCode.includes('getAdminAuthHeaders') &&
    attrMgrCode.includes("canExport={can('products', 'export')}") &&
    attrMgrCode.includes('validateAttributePayload') &&
    !attrMgrCode.includes('font-black') &&
    !shopCtxCode.includes('reorderProducts') &&
    imageUploadCode.includes("folder === 'uniqdrop_products'") &&
    imageUploadCode.includes("folder === 'uniqdrop_variants'"),
  'ProductManager, ProductFormPage, BrandManager, AttributeManager, ShopContext & imageUpload satisfy all Product Catalog security, RBAC, UX, cleanup, and typography rules (CATLG-01..CATLG-16)'
);

console.log('\n15. Reviews (Product Page & Homepage) Security, RLS, RBAC, Integrity & Cleanup Checks');

const reviewMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'ReviewImageManager.tsx'),
  'utf8'
);
const customerMgrCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'admin', 'CustomerManager.tsx'),
  'utf8'
);
const productDetailCode = fs.readFileSync(
  path.join(process.cwd(), 'src', 'components', 'product', 'ProductDetailPage.tsx'),
  'utf8'
);
const reviewsMigrationCode = fs.readFileSync(
  path.join(process.cwd(), 'migrations', '046_reviews_security_and_integrity_hardening.sql'),
  'utf8'
);

// REV-03, REV-07, REV-08, REV-11, REV-14: Review validators, word-boundary profanity, CSV formula escape & import sanitization
const badReviewPhoto = validateProductReviewPayload(
  { productId: 'p1', userName: 'User', rating: 5, comment: 'Nice', photos: ['javascript:alert(1)'] },
  { mode: 'create', isAdmin: false }
);
const badReviewEmptyComment = validateProductReviewPayload(
  { productId: 'p1', userName: 'User', rating: 5, comment: '   ' },
  { mode: 'update', isAdmin: true }
);
const badCustRevBase64 = validateCustomerReviewImagePayload(
  { image: 'data:image/svg+xml;base64,PHN2Zz4=', title: 'Test', displayOrder: 1 },
  { mode: 'create' }
);
const okCustRev = validateCustomerReviewImagePayload(
  { image: 'https://res.cloudinary.com/demo/image/upload/rev.webp', title: 'Great unboxing', displayOrder: 2 },
  { mode: 'create' }
);
const badReplyLen = validateReviewReplyPayload({ reply: 'a'.repeat(2500) });
const okReply = validateReviewReplyPayload({ reply: 'Thank you for shopping with UniqDrop!' });
const badBannedCap = validateReviewSettingsPayload({
  bannedWords: Array.from({ length: 205 }, (_, i) => `word${i}`),
});
const importedRevs = sanitizeImportedReviews([
  { id: 'r1', productId: 'p1', userName: 'Valid', rating: 9, comment: 'Great', photos: ['javascript:alert(1)', 'https://res.cloudinary.com/demo/image/upload/a.png'] },
  { id: 'r2', productId: '', userName: 'Bad', rating: 5, comment: 'No product' },
]);
const importedCustRevs = sanitizeImportedCustomerReviews([
  { id: 'cr1', image: 'javascript:alert(1)', title: 'Bad' },
  { id: 'cr2', image: 'https://res.cloudinary.com/demo/image/upload/cr.webp', title: 'Good', displayOrder: 1 },
]);

assert(
  isSafeReviewImageUrl('https://res.cloudinary.com/demo/image/upload/a.webp') &&
    isSafeReviewImageUrl('/uploads/rev.png') &&
    !isSafeReviewImageUrl('javascript:alert(1)') &&
    !isSafeReviewImageUrl('data:image/png;base64,AAAA') &&
    !isSafeReviewImageUrl('//evil.com/x.png') &&
    containsBannedWord('This is a total scam!', ['scam', 'ass']) &&
    !containsBannedWord('Classic glass design!', ['scam', 'ass']) &&
    escapeReviewCsvCell('=CMD("calc")') === `"'=CMD(""calc"")"` &&
    !badReviewPhoto.valid &&
    !badReviewEmptyComment.valid &&
    !badCustRevBase64.valid &&
    okCustRev.valid &&
    !badReplyLen.valid &&
    okReply.valid &&
    !badBannedCap.valid &&
    importedRevs.length === 1 &&
    importedRevs[0].rating === 5 &&
    importedRevs[0].photos?.length === 1 &&
    importedCustRevs.length === 1,
  'Review validators block unsafe photo/image URLs, base64/SVG data URLs, oversized replies/bannedWords, substring profanity false positives, and CSV formula injection (REV-03, REV-07, REV-08, REV-11, REV-14)'
);

// REV-01: Migration 046 hardens live DB RLS, revokes TRUNCATE/anon writes & anon PII columns, adds FORCE RLS, CHECK constraints, indexes & triggers
const anonReviewsGrantBlock =
  reviewsMigrationCode.match(/GRANT SELECT \([\s\S]*?\) ON TABLE public\.reviews TO anon;/)?.[0] || '';
assert(
  reviewsMigrationCode.includes('REVOKE ALL ON TABLE public.reviews FROM anon;') &&
    reviewsMigrationCode.includes('REVOKE ALL ON TABLE public.customer_reviews FROM anon;') &&
    anonReviewsGrantBlock.length > 0 &&
    !anonReviewsGrantBlock.includes('user_phone') &&
    !anonReviewsGrantBlock.includes('user_email') &&
    reviewsMigrationCode.includes('DROP POLICY IF EXISTS "Allow all on customer_reviews" ON public.customer_reviews;') &&
    reviewsMigrationCode.includes('DROP POLICY IF EXISTS "Public Submit Review" ON public.reviews;') &&
    reviewsMigrationCode.includes('ALTER TABLE public.reviews FORCE ROW LEVEL SECURITY;') &&
    reviewsMigrationCode.includes('ALTER TABLE public.customer_reviews FORCE ROW LEVEL SECURITY;') &&
    reviewsMigrationCode.includes('customer_reviews_image_url_safe') &&
    reviewsMigrationCode.includes('reviews_rating_range') &&
    reviewsMigrationCode.includes('idx_reviews_product_approved') &&
    reviewsMigrationCode.includes('trg_reviews_set_updated_at') &&
    reviewsMigrationCode.includes('trg_customer_reviews_set_updated_at'),
  'Migration 046 hardens public.reviews & public.customer_reviews RLS, revokes TRUNCATE/anon PII/writes, adds FORCE RLS, CHECK constraints, partial indexes & updated_at triggers (REV-01)'
);

// REV-02..REV-14: Server & supabaseServer RBAC, rate limits, persistence rollback, audit logging, ghost fix & settings isolation
assert(
  !serverCode.includes("reqPath === '/admin/customer-reviews'") &&
    !serverCode.includes("reqPath === '/reviews/settings'") &&
    serverCode.includes("reqPath === '/customer-reviews'") &&
    serverCode.includes("reqPath.startsWith('/reviews/product/')") &&
    serverCode.includes('reviewSettings: _stripReviewSettings') &&
    serverCode.includes("apiRouter.get('/reviews/settings', requirePermission('reviews', 'view')") &&
    serverCode.includes("const canAdminCreate = Boolean(actor && hasPermission(actor, 'reviews', 'create'))") &&
    serverCode.includes('public_review_ip:') &&
    serverCode.includes('cust_review_mut:') &&
    serverCode.includes('review_settings_mut:') &&
    serverCode.includes('review_tg_alert:global') &&
    serverCode.includes("saveReviewToSupabaseDetailed(review, { mode: 'insert' })") &&
    serverCode.includes("saveCustomerReviewToSupabaseDetailed(newRev, { mode: 'insert' })") &&
    serverCode.includes('saveReviewSettingsToSupabase(validation.data)') &&
    serverCode.includes('sanitizeImportedReviews(importedData.reviews)') &&
    serverCode.includes('sanitizeImportedCustomerReviews(importedData.customerReviews)') &&
    !serverCode.includes('function getNextCustomerReviewId') &&
    !serverCode.includes('data.customerReviews.length > 0 ? data.customerReviews') &&
    supaServerCode.includes('export async function saveReviewToSupabaseDetailed') &&
    supaServerCode.includes('export async function saveCustomerReviewToSupabaseDetailed') &&
    supaServerCode.includes('export async function saveReviewSettingsToSupabase'),
  'Server & supabaseServer enforce Reviews RBAC, hide bannedWords from public settings, fix isPublicGet, add rate limits/audit logs/rollbacks, fix ghost resurrection, and sanitize imports (REV-02..REV-14)'
);

// REV-02, REV-07, REV-08, REV-12, REV-13, REV-15 & Unused Code: Frontend Reviews & CustomerManager & ShopContext
assert(
  reviewMgrCode.includes("can('reviews', 'export')") &&
    reviewMgrCode.includes('escapeReviewCsvCell') &&
    reviewMgrCode.includes('getAdminAuthHeaders') &&
    reviewMgrCode.includes('strictCdn: true') &&
    reviewMgrCode.includes('onClearInitialReviewId?.()') &&
    reviewMgrCode.includes('REVIEWS_PAGE_SIZE') &&
    reviewMgrCode.includes('updatingStatusId') &&
    reviewMgrCode.includes('failedCardImages') &&
    !reviewMgrCode.includes('onSectionChange') &&
    !reviewMgrCode.includes('Sparkles') &&
    !reviewMgrCode.includes('font-black') &&
    !adminLayoutCode.includes('onSectionChange=') &&
    adminLayoutCode.includes("!r.isDeleted && r.status === 'Pending'") &&
    customerMgrCode.includes("can('reviews', 'edit')") &&
    customerMgrCode.includes("can('reviews', 'delete')") &&
    customerMgrCode.includes('confirmDeleteReview') &&
    productDetailCode.includes('isSafeReviewImageUrl') &&
    shopCtxCode.includes("localStorage.removeItem('uniqdrop_customer_reviews')") &&
    imageUploadCode.includes("folder === 'uniqdrop_reviews'"),
  'ReviewImageManager, CustomerManager, ProductDetailPage, AdminLayout, ShopContext & imageUpload satisfy all Reviews RBAC, CSV, CDN, logout cleanup, UX & unused code checks (REV-02..REV-15)'
);

// 17. Inbox (Contact Messages) Security, Validation, RBAC, Persistence & UI Invariants (INB-01..INB-14)
assert(
  isValidContactEmail('customer@example.com') &&
    !isValidContactEmail('victim@example.com?bcc=attacker@evil.com') &&
    !isValidContactEmail('victim@example.com\r\nBcc: evil@evil.com') &&
    !isValidContactEmail('@') &&
    !isValidContactEmail(12345 as any),
  'isValidContactEmail accepts valid addresses and blocks mailto injection, CRLF injection & non-strings (INB-03/INB-13)'
);

assert(
  buildSafeMailtoHref('customer@example.com', 'Bulk Order?') ===
    'mailto:customer@example.com?subject=Re%3A%20Bulk%20Order%3F' &&
    buildSafeMailtoHref('victim@example.com?bcc=evil@evil.com', 'Test') === null,
  'buildSafeMailtoHref encodes subjects cleanly and blocks injected email addresses (INB-13)'
);

{
  const okSub = validateContactSubmission({
    name: '  Rahim Ahmed  ',
    email: '  RAHIM@Example.COM  ',
    subject: '  Order Inquiry  ',
    message: 'Hello\r\nthere!',
  });
  assert(
    okSub.valid &&
      okSub.data.name === 'Rahim Ahmed' &&
      okSub.data.email === 'rahim@example.com' &&
      okSub.data.subject === 'Order Inquiry' &&
      okSub.data.message === 'Hello\nthere!',
    'validateContactSubmission normalizes valid storefront contact submissions (INB-03)'
  );

  const nonStringSub = validateContactSubmission({
    name: { bad: true },
    email: 'a@b.com',
    message: 'Hi',
  });
  const tooLongSub = validateContactSubmission({
    name: 'Rahim',
    email: 'rahim@example.com',
    message: 'x'.repeat(3001),
  });
  const badEmailSub = validateContactSubmission({
    name: 'Rahim',
    email: 'a@b?bcc=evil@evil.com',
    message: 'Hello',
  });
  assert(
    !nonStringSub.valid && !tooLongSub.valid && !badEmailSub.valid,
    'validateContactSubmission rejects non-strings, oversized messages & invalid emails (INB-03)'
  );

  const emptyPatch = validateContactMessagePatch({});
  const badStatusPatch = validateContactMessagePatch({ status: 'archived' });
  const badNotesPatch = validateContactMessagePatch({ adminNotes: { obj: true } });
  const tooLongNotesPatch = validateContactMessagePatch({ adminNotes: 'a'.repeat(2001) });
  const okPatch = validateContactMessagePatch({ status: 'replied', adminNotes: '  Called customer  ' });
  assert(
    !emptyPatch.valid &&
      !badStatusPatch.valid &&
      !badNotesPatch.valid &&
      !tooLongNotesPatch.valid &&
      okPatch.valid &&
      okPatch.data.status === 'replied' &&
      okPatch.data.adminNotes === 'Called customer',
    'validateContactMessagePatch enforces valid status, notes type/length & non-empty payload (INB-08)'
  );

  const importedClean = sanitizeImportedContactMessages([
    { id: 'm1', name: 'Old', email: 'old@example.com', message: 'First', status: 'invalid', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'm2', name: 'New', email: 'new@example.com', message: 'Second', status: 'replied', createdAt: '2026-06-01T00:00:00Z', repliedAt: '2026-06-02T00:00:00Z' },
    { id: 'bad', name: 'Bad', email: 'not-an-email', message: 'Drop me' },
  ]);
  assert(
    importedClean.length === 2 &&
      importedClean[0].id === 'm2' &&
      importedClean[1].status === 'unread' &&
      sortContactMessagesDesc(importedClean)[0].id === 'm2',
    'sanitizeImportedContactMessages filters malformed records, normalizes status & sorts newest first (INB-08)'
  );
}

const inboxMigrationCode = readWorkspaceFile('migrations/047_contact_messages_security_and_integrity_hardening.sql');
const contactMgrCode = readWorkspaceFile('src/components/admin/ContactMessagesManager.tsx');
const contactPageCode = readWorkspaceFile('src/components/common/ContactPage.tsx');

assert(
  inboxMigrationCode.includes('REVOKE ALL ON TABLE public.contact_messages FROM PUBLIC') &&
    inboxMigrationCode.includes('REVOKE ALL ON TABLE public.contact_messages FROM anon') &&
    inboxMigrationCode.includes('REVOKE ALL ON TABLE public.contact_messages FROM authenticated') &&
    inboxMigrationCode.includes('GRANT SELECT, UPDATE, DELETE ON TABLE public.contact_messages TO authenticated') &&
    inboxMigrationCode.includes('FORCE ROW LEVEL SECURITY') &&
    inboxMigrationCode.includes('DROP POLICY IF EXISTS "Admin Manage Contact Messages"') &&
    inboxMigrationCode.includes('CREATE POLICY "Staff View Contact Messages"') &&
    inboxMigrationCode.includes('CREATE POLICY "Staff Update Contact Messages"') &&
    inboxMigrationCode.includes('CREATE POLICY "Staff Delete Contact Messages"') &&
    inboxMigrationCode.includes('contact_messages_status_valid') &&
    inboxMigrationCode.includes('trg_contact_messages_set_updated_at') &&
    inboxMigrationCode.includes("feature_toggles - 'contactMessages'"),
  'Migration 047 hardens public.contact_messages privileges/RLS/FORCE RLS, adds CHECK constraints/trigger & cleans store_settings.feature_toggles (INB-01/INB-02/INB-04/INB-08)'
);

assert(
  !serverCode.includes("app.post('/api/contact'") &&
    !serverCode.includes("reqPath === '/contact-messages'") &&
    serverCode.includes("apiRouter.post('/contact', handleContactFormSubmission)") &&
    serverCode.includes('public_contact_ip:') &&
    serverCode.includes('contact_msg_patch:') &&
    serverCode.includes('contact_msg_delete:') &&
    serverCode.includes('validateContactSubmission(req.body)') &&
    serverCode.includes('validateContactMessagePatch(req.body)') &&
    serverCode.includes('sanitizeImportedContactMessages(importedData.contactMessages)') &&
    serverCode.includes('delete (db.settings.featureToggles as any).contactMessages') &&
    !serverCode.includes('(db.settings.featureToggles as any).contactMessages = db.contactMessages') &&
    !serverCode.includes('...(includeCustomers && _ftContactMessages') &&
    !supaServerCode.includes('toggles.contactMessages =') &&
    supaServerCode.includes('delete featureTogglesPayload.contactMessages'),
  'Server & supabaseServer enforce Inbox rate limits, validation, single-source persistence, audit logs & route hygiene (INB-03/INB-04/INB-08/INB-09/INB-10)'
);

assert(
  contactMgrCode.includes("can('customers', 'edit')") &&
    contactMgrCode.includes("can('customers', 'delete')") &&
    contactMgrCode.includes('handledInitialIdRef') &&
    contactMgrCode.includes('buildSafeMailtoHref') &&
    contactMgrCode.includes('document.hidden') &&
    contactMgrCode.includes('PAGE_SIZE') &&
    contactMgrCode.includes('role="dialog"') &&
    !contactMgrCode.includes('font-black') &&
    !contactMgrCode.includes('ArrowUpDown') &&
    contactPageCode.includes('isValidContactEmail') &&
    contactPageCode.includes('CONTACT_MESSAGE_MAX_LEN') &&
    !shopCtxCode.includes("localStorage.setItem('uniqdrop_contact_messages'") &&
    shopCtxCode.includes("localStorage.removeItem('uniqdrop_contact_messages')") &&
    shopCtxCode.includes('encodeURIComponent(id)') &&
    !shopCtxCode.includes("'contact_messages',"),
  'ContactMessagesManager, ContactPage & ShopContext enforce RBAC UI guards, safe mailto, no localStorage PII cache, polling & unused code cleanup (INB-05..INB-14)'
);

// 18. Customers & Blocked Customers Security, RBAC, Token Revocation, Validation & UI Invariants (CUST-01..CUST-14)
assert(
  normalizeBdCustomerPhone('+8801712345678') === '01712345678' &&
    normalizeBdCustomerPhone('88001812345678') === '01812345678' &&
    isValidBdCustomerPhone('01712345678') &&
    !isValidBdCustomerPhone('01112345678') &&
    !isValidBdCustomerPhone('12345'),
  'normalizeBdCustomerPhone & isValidBdCustomerPhone normalize +880/88001 numbers and reject invalid BD phones (CUST-04/CUST-11)'
);

{
  const okAdminCreate = validateCustomerCreatePayload(
    { name: 'Rahim', phone: '+8801712345678', status: 'Active', password: 'StrongPassword!1' },
    { isAdmin: true }
  );
  const badStatusCreate = validateCustomerCreatePayload(
    { name: 'Rahim', email: 'r@example.com', status: 'SuperAdmin', password: 'StrongPassword!1' },
    { isAdmin: true }
  );
  const pubMissingEmail = validateCustomerCreatePayload(
    { name: 'Rahim', phone: '01712345678', password: 'StrongPassword!1' },
    { isAdmin: false }
  );
  const oversizedPass = validateCustomerCreatePayload(
    { name: 'Rahim', email: 'r@example.com', password: 'a'.repeat(129) },
    { isAdmin: false }
  );
  assert(
    okAdminCreate.valid &&
      okAdminCreate.data.phone === '01712345678' &&
      !badStatusCreate.valid &&
      !pubMissingEmail.valid &&
      !oversizedPass.valid,
    'validateCustomerCreatePayload enforces BD phone, status allowlist, required fields & password length cap (CUST-04/CUST-06)'
  );

  const nonAdminStatusUpdate = validateCustomerUpdatePayload(
    { name: 'Rahim', status: 'Active', internalNotes: 'hacked', totalSpent: 99999 },
    { isAdmin: false }
  );
  const badAdminStatusUpdate = validateCustomerUpdatePayload(
    { status: 'Owner' },
    { isAdmin: true }
  );
  const emptyUpdate = validateCustomerUpdatePayload({}, { isAdmin: true });
  assert(
    nonAdminStatusUpdate.valid &&
      nonAdminStatusUpdate.data.status === undefined &&
      nonAdminStatusUpdate.data.internalNotes === undefined &&
      !badAdminStatusUpdate.valid &&
      !emptyUpdate.valid,
    'validateCustomerUpdatePayload strips admin-only fields for customers and rejects invalid status/empty payloads (CUST-07)'
  );

  const tempPass = generateSecureTemporaryPassword(12);
  assert(
    tempPass.length === 12 && tempPass !== 'User1234!',
    'generateSecureTemporaryPassword produces strong non-hardcoded passwords (CUST-10)'
  );

  const importedCusts = sanitizeImportedCustomers(
    [
      { id: 'c1', name: 'A', email: 'a@example.com', phone: '+8801712345678', status: 'Invalid' },
      { id: 'c1', name: 'Dup', email: 'dup@example.com' },
    ],
    new Map([['c1', { password: 'scrypt$preserved', tokenVersion: 3 }]])
  );
  const importedBlks = sanitizeImportedBlockedCustomers([
    { id: 'b1', phone: '+8801712345678', reason: 'Fake order' },
    { id: 'b2', phone: '01712345678', reason: 'Duplicate phone' },
    { id: 'b3', phone: 'bad-phone', reason: 'Invalid' },
  ]);
  assert(
    importedCusts.length === 1 &&
      importedCusts[0].status === 'Active' &&
      importedCusts[0].password === 'scrypt$preserved' &&
      importedCusts[0].tokenVersion === 3 &&
      importedBlks.length === 1 &&
      importedBlks[0].phone === '01712345678',
    'sanitizeImportedCustomers & sanitizeImportedBlockedCustomers deduplicate, normalize & preserve password hashes (CUST-07)'
  );

  const validRankCount = getCustomerValidOrderCount([
    { id: 'o1', orderStatus: 'Delivered' } as any,
    { id: 'o2', orderStatus: 'Pending' } as any,
    { id: 'o3', orderStatus: 'Cancelled' } as any,
    { id: 'o4', orderStatus: 'Returned' } as any,
  ]);
  assert(
    validRankCount === 2,
    'getCustomerValidOrderCount excludes Cancelled and Returned orders from rank calculation (CUST-12)'
  );
}

const custMigrationCode = readWorkspaceFile('migrations/048_customers_security_and_integrity_hardening.sql');
assert(
  custMigrationCode.includes('REVOKE ALL ON TABLE public.customers FROM PUBLIC') &&
    custMigrationCode.includes('REVOKE ALL ON TABLE public.customers FROM anon') &&
    custMigrationCode.includes('REVOKE ALL ON TABLE public.customers FROM authenticated') &&
    custMigrationCode.includes('REVOKE ALL ON TABLE public.blocked_customers FROM authenticated') &&
    custMigrationCode.includes('ALTER TABLE public.customers FORCE ROW LEVEL SECURITY') &&
    custMigrationCode.includes('ALTER TABLE public.blocked_customers FORCE ROW LEVEL SECURITY') &&
    custMigrationCode.includes('DROP POLICY IF EXISTS "Customer Self Update" ON public.customers') &&
    custMigrationCode.includes('DROP POLICY IF EXISTS "Admin full access blocked_customers" ON public.blocked_customers') &&
    custMigrationCode.includes('token_version INTEGER NOT NULL DEFAULT 1') &&
    custMigrationCode.includes('DROP INDEX IF EXISTS public.idx_blocked_phone') &&
    custMigrationCode.includes('trg_customers_set_updated_at'),
  'Migration 048 revokes all client grants on customers/blocked_customers, enables FORCE RLS, replaces vulnerable policies, adds token_version/CHECKs/trigger & drops duplicate index (CUST-01/CUST-02/CUST-06/CUST-11)'
);

assert(
  !/const isPublicGet =[\s\S]*?reqPath === '\/customers'[\s\S]*?if \(isPublicGet\)/.test(serverCode) &&
    serverCode.includes('x-admin-context') &&
    serverCode.includes('function resolveCustomerRouteActor') &&
    serverCode.includes('cust_create_admin:') &&
    serverCode.includes('public_cust_reg_ip:') &&
    serverCode.includes('cust_update_admin:') &&
    serverCode.includes('cust_delete_admin:') &&
    serverCode.includes('cust_login_ip:') &&
    serverCode.includes('blocked_cust_post:') &&
    serverCode.includes('blocked_cust_del:') &&
    serverCode.includes('validateCustomerCreatePayload(req.body') &&
    serverCode.includes('validateCustomerUpdatePayload(req.body') &&
    serverCode.includes('sanitizeImportedCustomers(importedData.customers') &&
    serverCode.includes('sanitizeImportedBlockedCustomers(importedData.blockedCustomers)') &&
    serverCode.includes("reason: 'SESSION_REVOKED'") &&
    serverCode.includes('blockedBy: actor?.name || \'Admin\'') &&
    supaServerCode.includes("client.from('customers').select('*').neq('is_deleted', true)") &&
    supaServerCode.includes('token_version: Math.max(1, Number(c.tokenVersion) || 1)'),
  'Server & supabaseServer enforce Customer RBAC on :id/:wishlist, token precedence, tokenVersion revocation, rate limits, allowlist updates, audit logs & normalized blacklist deletes (CUST-03..CUST-14)'
);

assert(
  customerMgrCode.includes("can('customers', 'create')") &&
    customerMgrCode.includes("can('customers', 'edit')") &&
    customerMgrCode.includes("can('customers', 'delete')") &&
    customerMgrCode.includes('CUSTOMERS_PAGE_SIZE') &&
    customerMgrCode.includes('buildSafeMailtoHref') &&
    customerMgrCode.includes('getCustomerValidOrderCount') &&
    customerMgrCode.includes('generateSecureTemporaryPassword') &&
    customerMgrCode.includes('togglingCustomerId') &&
    customerMgrCode.includes('deleteConfirmCustomer') &&
    !customerMgrCode.includes('User1234!') &&
    !customerMgrCode.includes('font-black') &&
    !customerMgrCode.includes('Sparkles') &&
    !shopCtxCode.includes("localStorage.setItem('uniqdrop_customers'") &&
    shopCtxCode.includes("localStorage.removeItem('uniqdrop_customers')") &&
    shopCtxCode.includes("'x-admin-context': '1'") &&
    !shopCtxCode.includes("'blocked_customers',"),
  'CustomerManager & ShopContext enforce Customers RBAC UI guards, no hardcoded default password, pagination, safe mailto, no localStorage PII cache & unused code cleanup (CUST-05..CUST-14)'
);

// ============================================================================
// BANNERS & SLIDERS SECURITY, RBAC, VALIDATION & INTEGRITY CHECKS (BAN-01..BAN-18)
// ============================================================================
{
  const badDataImg = validateBannerCreateInput({
    title: 'Bad Base64',
    image: 'data:image/svg+xml;base64,PHN2Zz4=',
    buttonLink: '/shop',
  });
  const badSvgUrl = validateBannerCreateInput({
    title: 'Bad SVG',
    image: 'https://cdn.example.com/evil.svg',
    buttonLink: '/shop',
  });
  const badJsLink = validateBannerCreateInput({
    title: 'Bad JS Link',
    image: 'https://res.cloudinary.com/demo/image/upload/a.webp',
    buttonLink: 'javascript:alert(1)',
  });
  const badProtoRel = validateBannerCreateInput({
    title: 'Bad Proto Rel',
    image: 'https://res.cloudinary.com/demo/image/upload/a.webp',
    buttonLink: '//evil.com/phish',
  });
  const badPos = validateBannerCreateInput({
    title: 'Bad Pos',
    image: 'https://res.cloudinary.com/demo/image/upload/a.webp',
    objectPosition: 'center; background:url(javascript:alert(1))',
  });
  const okBanner = validateBannerCreateInput(
    {
      title: '  Eid Mega Sale  ',
      badge: '  30% OFF  ',
      image: 'https://res.cloudinary.com/demo/image/upload/banner1.webp',
      mobileImageUrl: 'https://res.cloudinary.com/demo/image/upload/banner1-mob.webp',
      buttonLink: '/shop?flashSale=true',
      objectPosition: 'center 35%',
      displayOrder: 0,
      isActive: true,
    },
    5
  );
  assert(
    !badDataImg.valid &&
      !badSvgUrl.valid &&
      !badJsLink.valid &&
      !badProtoRel.valid &&
      !badPos.valid &&
      okBanner.valid &&
      okBanner.data?.title === 'Eid Mega Sale' &&
      okBanner.data?.badge === '30% OFF' &&
      okBanner.data?.displayOrder === 0 &&
      okBanner.data?.objectPosition === 'center 35%' &&
      sanitizeBannerObjectPosition('home_hero', { allowLegacyHomeHero: true }) === 'center 50%' &&
      sanitizeBannerObjectPosition('center 150%') === null,
    'Banner create validator blocks base64/SVG/XSS/protocol-relative URLs and CSS injection while preserving order 0 (BAN-05)'
  );

  const existingBanner: any = {
    id: 'ban-1',
    title: 'Old',
    subtitle: '',
    description: '',
    badge: 'Tag',
    image: 'https://res.cloudinary.com/demo/image/upload/a.webp',
    mobileImageUrl: 'https://res.cloudinary.com/demo/image/upload/a-mob.webp',
    buttonText: 'Shop Now',
    buttonLink: '/shop',
    objectPosition: 'center 50%',
    position: 'center 50%',
    displayOrder: 1,
    isActive: true,
    isDeleted: false,
  };
  const blockedDeleteEscalation = validateBannerUpdateInput({ isDeleted: true }, existingBanner);
  const clearMobileUpdate = validateBannerUpdateInput({ mobileImageUrl: '', badge: '' }, existingBanner);
  assert(
    !blockedDeleteEscalation.valid &&
      clearMobileUpdate.valid &&
      clearMobileUpdate.data?.mobileImageUrl === undefined &&
      clearMobileUpdate.data?.badge === undefined,
    'Banner update validator blocks isDeleted privilege escalation and supports clearing mobileImageUrl/badge (BAN-02/BAN-09)'
  );

  const badReorderDup = validateBannerReorderInput({
    items: [
      { id: 'ban-1', displayOrder: 1 },
      { id: 'ban-1', displayOrder: 2 },
    ],
  });
  const badReorderNeg = validateBannerReorderInput({
    items: [{ id: 'ban-1', displayOrder: -1 }],
  });
  const okReorder = validateBannerReorderInput({
    items: [
      { id: 'ban-2', displayOrder: 1 },
      { id: 'ban-1', displayOrder: 2 },
    ],
  });
  const badUploadSvg = validateBannerUploadFile({ type: 'image/svg+xml', size: 1024, name: 'x.svg' });
  const badUploadBig = validateBannerUploadFile({ type: 'image/png', size: 9 * 1024 * 1024, name: 'big.png' });
  const okUploadWebp = validateBannerUploadFile({ type: 'image/webp', size: 500 * 1024, name: 'hero.webp' });
  const importedBanners = sanitizeImportedBanners([
    { id: 'b1', image: 'https://res.cloudinary.com/demo/image/upload/1.webp', buttonLink: '/shop', displayOrder: 2 },
    { id: 'b2', image: 'data:image/png;base64,AAAA', buttonLink: '/shop', displayOrder: 1 },
    { id: 'b3', image: 'https://res.cloudinary.com/demo/image/upload/3.webp', buttonLink: 'javascript:alert(1)' },
    { id: 'b4', image: 'https://res.cloudinary.com/demo/image/upload/4.webp', isDeleted: true },
  ]);
  assert(
    !badReorderDup.valid &&
      !badReorderNeg.valid &&
      okReorder.valid &&
      okReorder.items?.length === 2 &&
      !badUploadSvg.valid &&
      !badUploadBig.valid &&
      okUploadWebp.valid &&
      importedBanners.length === 1 &&
      importedBanners[0].id === 'b1',
    'Banner reorder, upload file & import sanitizers block duplicates, SVG, >8MB files, base64, and XSS links (BAN-05/BAN-10/BAN-16)'
  );
}

const bannerMigrationCode = readWorkspaceFile('migrations/049_banners_security_and_integrity_hardening.sql');
const bannerMgrCode = readWorkspaceFile('src/components/admin/BannerManager.tsx');
const heroCarouselCode = readWorkspaceFile('src/components/home/HeroCarousel.tsx');
const cloudinaryCode = readWorkspaceFile('src/utils/cloudinary.ts');

assert(
  bannerMigrationCode.includes('REVOKE ALL ON TABLE public.banners FROM PUBLIC;') &&
    bannerMigrationCode.includes('REVOKE ALL ON TABLE public.banners FROM anon;') &&
    bannerMigrationCode.includes('REVOKE ALL ON TABLE public.banners FROM authenticated;') &&
    bannerMigrationCode.includes('GRANT SELECT ON TABLE public.banners TO anon;') &&
    bannerMigrationCode.includes('ALTER TABLE public.banners FORCE ROW LEVEL SECURITY;') &&
    bannerMigrationCode.includes('banners_image_url_safe') &&
    bannerMigrationCode.includes('banners_mobile_image_url_safe') &&
    bannerMigrationCode.includes('banners_link_url_safe') &&
    bannerMigrationCode.includes('banners_position_valid') &&
    bannerMigrationCode.includes('trg_banners_updated_at') &&
    bannerMigrationCode.includes('idx_banners_active_order'),
  'Migration 049 revokes anon writes/TRUNCATE, enforces FORCE RLS, CHECK constraints, updated_at trigger & partial index on public.banners (BAN-03/BAN-17)'
);

assert(
  !serverCode.includes('cloudinaryUploadMiddleware') &&
    !cloudinaryCode.includes('cloudinaryUploadMiddleware') &&
    !cloudinaryCode.includes('processBase64InObject') &&
    !serverCode.includes("reqPath.startsWith('/banners/')") &&
    !serverCode.includes('initialBanners,') &&
    serverCode.includes("targetFolder === 'uniqdrop_banners'") &&
    imageUploadCode.includes("folder === 'uniqdrop_banners'") &&
    serverCode.includes("apiRouter.patch('/banners/reorder', requirePermission('marketing', 'edit')") &&
    serverCode.includes('banner_mut:create:') &&
    serverCode.includes('banner_mut:edit:') &&
    serverCode.includes('banner_mut:reorder:') &&
    serverCode.includes('banner_mut:delete:') &&
    serverCode.includes("actionType: 'banner_create'") &&
    serverCode.includes("actionType: 'banner_update'") &&
    serverCode.includes("actionType: 'banner_reorder'") &&
    serverCode.includes("actionType: 'banner_delete'") &&
    serverCode.includes('validateBannerCreateInput(req.body') &&
    serverCode.includes('validateBannerUpdateInput(req.body') &&
    serverCode.includes('validateBannerReorderInput(req.body)') &&
    serverCode.includes('sanitizeImportedBanners(importedData.banners)') &&
    serverCode.includes("saveBannerToSupabaseDetailed(banner, { mode: 'insert' })") &&
    serverCode.includes('reorderBannersInSupabaseDetailed(validated.items)') &&
    serverCode.includes('deleteBannerFromSupabaseDetailed(id)') &&
    supaServerCode.includes("client.from('banners').select('*').neq('is_deleted', true)") &&
    supaServerCode.includes('export async function saveBannerToSupabaseDetailed') &&
    supaServerCode.includes('export async function reorderBannersInSupabaseDetailed') &&
    supaServerCode.includes('export async function deleteBannerFromSupabaseDetailed'),
  'Server, cloudinary, imageUpload & supabaseServer remove pre-RBAC upload middleware, enforce strictCdn, atomic reorder, rate limits, audit logs, 404s & persistence checks (BAN-01..BAN-14)'
);

assert(
  bannerMgrCode.includes("can('marketing', 'create')") &&
    bannerMgrCode.includes("can('marketing', 'edit')") &&
    bannerMgrCode.includes("can('marketing', 'delete')") &&
    bannerMgrCode.includes('AdminConfirmDialog') &&
    !bannerMgrCode.includes('window.confirm') &&
    bannerMgrCode.includes('onDragEnd={handleBannerDragEnd}') &&
    bannerMgrCode.includes('reorderBanners(') &&
    bannerMgrCode.includes('validateBannerUploadFile') &&
    bannerMgrCode.includes('strictCdn: true') &&
    bannerMgrCode.includes('role="dialog"') &&
    !bannerMgrCode.includes('font-black') &&
    !/\bMove,\b/.test(bannerMgrCode) &&
    heroCarouselCode.includes('visibilitychange') &&
    heroCarouselCode.includes('handleBannerKeyDown') &&
    heroCarouselCode.includes('failedBannerIds') &&
    shopCtxCode.includes("localStorage.removeItem('uniqdrop_banners')") &&
    shopCtxCode.includes('/api/banners/reorder') &&
    shopCtxCode.includes('encodeURIComponent(id)') &&
    !shopCtxCode.includes('initialBanners,'),
  'BannerManager, HeroCarousel & ShopContext enforce RBAC UI guards, AdminConfirmDialog, atomic reorder, keyboard/error resilience, logout cache cleanup & dead code removal (BAN-04..BAN-18)'
);

// ============================================================================
// RENDER STARTUP & SUPABASE POOL RELIABILITY CHECKS
// ============================================================================
{
  const sitemapScriptCode = readWorkspaceFile('scripts/generateSitemap.ts');
  const startServerIdx = serverCode.indexOf('async function startServer()');
  const startServerBlock = startServerIdx !== -1 ? serverCode.slice(startServerIdx) : '';
  const listenIdx = startServerBlock.indexOf('app.listen(PORT');
  const initInStartIdx = startServerBlock.indexOf('await initSupabaseDb()');
  assert(
    supaServerCode.includes('export async function runWithConcurrencyLimit') &&
      supaServerCode.includes('export async function loadSitemapDataFromSupabase') &&
      supaServerCode.includes('isPoolOrTimeoutError') &&
      supaServerCode.includes('hadCoreErrors') &&
      !supaServerCode.includes("client.from('store_settings').select('*').limit(1).single()") &&
      sitemapScriptCode.includes('loadSitemapDataFromSupabase') &&
      !sitemapScriptCode.includes('loadDataFromSupabase') &&
      serverCode.includes('let activeInitSupabasePromise: Promise<boolean> | null = null;') &&
      serverCode.includes('if (!data || hadCoreErrors)') &&
      listenIdx !== -1 &&
      initInStartIdx > listenIdx &&
      startServerBlock.includes('isDbInitialized = true;') &&
      supaServerCode.includes('onCoreLoaded') &&
      serverCode.includes('applyCoreStorefrontSnapshotToDb') &&
      serverCode.includes('waitForCoreStorefrontHydration') &&
      serverCode.includes('hydrating: isSupabaseConfigured() && !isCoreStorefrontHydrated') &&
      shopCtxCode.includes('storefrontInit?.hydrating === true'),
    'Render startup binds PORT before Supabase sync, uses Two-Stage core storefront hydration gate + frontend retry, batches queries with concurrency limit, prevents timeout seeding, and uses lightweight 2-table sitemap loader'
  );
}

// ============================================================================
// EXPENSES MODULE SECURITY, RBAC, VALIDATION, INTEGRITY & CLEANUP CHECKS (EXP-01..EXP-18)
// ============================================================================
{
  const badAmtZero = validateExpenseCreateInput({ amount: 0, category: 'Courier' }, 'Admin');
  const badAmtInf = validateExpenseCreateInput({ amount: Infinity, category: 'Courier' }, 'Admin');
  const badAmtHuge = validateExpenseCreateInput({ amount: 999999999999, category: 'Courier' }, 'Admin');
  const badDate = validateExpenseCreateInput({ amount: 100, category: 'Courier', date: '2026-02-30' }, 'Admin');
  const badReceiptJs = validateExpenseCreateInput(
    { amount: 100, category: 'Courier', receiptUrl: 'javascript:alert(1)' },
    'Admin'
  );
  const badReceiptSvg = validateExpenseCreateInput(
    { amount: 100, category: 'Courier', receiptUrl: 'https://cdn.example.com/r.svg' },
    'Admin'
  );
  const okCreate = validateExpenseCreateInput(
    {
      amount: 125.556,
      category: '  FB Marketing ',
      date: '2026-12-13',
      note: '  Boost campaign ',
      paymentMethod: 'bKash',
      recordedBy: 'Spoofed Super Admin',
      receiptUrl: 'https://res.cloudinary.com/demo/image/upload/receipt.webp',
    },
    'Real Staff'
  );
  assert(
    !badAmtZero.valid &&
      !badAmtInf.valid &&
      !badAmtHuge.valid &&
      !badDate.valid &&
      !badReceiptJs.valid &&
      !badReceiptSvg.valid &&
      okCreate.valid &&
      okCreate.data.amount === 125.56 &&
      okCreate.data.category === 'FB Marketing' &&
      okCreate.data.recordedBy === 'Real Staff' &&
      normalizeExpenseDate('2026-02-30') === null &&
      normalizeExpenseDate('2026-12-13T10:20:00Z') === '2026-12-13',
    'Expense create validator rejects invalid amounts/dates/XSS receipt URLs and derives recordedBy strictly from server actor (EXP-03)'
  );

  const badUpdateEmptyCat = validateExpenseUpdateInput({ category: '   ' });
  const badUpdateNoFields = validateExpenseUpdateInput({});
  const okClearNote = validateExpenseUpdateInput({ note: '' });
  assert(
    !badUpdateEmptyCat.valid &&
      !badUpdateNoFields.valid &&
      okClearNote.valid &&
      okClearNote.patch.hasNoteUpdate === true &&
      okClearNote.patch.note === undefined,
    'Expense update validator blocks empty categories/empty payloads and supports explicitly clearing note (EXP-03/EXP-09)'
  );

  const imported = sanitizeImportedExpenses([
    { id: 'e1', date: '2026-12-10', category: 'Courier', amount: 500, receiptUrl: 'javascript:alert(1)' },
    { id: 'e1', date: '2026-12-10', category: 'Duplicate', amount: 999 },
    { id: 'e2', date: '2026-12-11', category: 'Salary', amount: -50 },
    { id: 'e3', date: '2026-12-12', category: 'Rent', amount: 2000, isDeleted: true },
  ]);
  const sortedPair = [
    { id: 'exp-a', date: '2026-12-13', createdAt: '2026-12-13T08:00:00.000Z' },
    { id: 'exp-b', date: '2026-12-13', createdAt: '2026-12-13T10:00:00.000Z' },
  ].sort(compareExpensesByDateDesc);
  assert(
    imported.length === 1 &&
      imported[0].id === 'e1' &&
      imported[0].receiptUrl === undefined &&
      sanitizeExpenseCsvCell('=HYPERLINK("http://evil.com","click")').startsWith(`"'=`) &&
      sanitizeExpenseCsvCell('+SUM(A1:A2)').startsWith(`"'+`) &&
      sortedPair[0].id === 'exp-b',
    'Expense import sanitizer, CSV formula neutralization (CWE-1236) and deterministic date+createdAt sort work cleanly (EXP-03/EXP-06/EXP-12)'
  );

  const expenseMgrCode = readWorkspaceFile('src/components/admin/ExpenseManager.tsx');
  const expenseMigCode = readWorkspaceFile('migrations/051_expenses_security_and_integrity_hardening.sql');
  const adminLayoutCode = readWorkspaceFile('src/components/admin/AdminLayout.tsx');
  const adminDashCode = readWorkspaceFile('src/components/admin/AdminDashboard.tsx');

  assert(
    !serverCode.includes('...(includeOrders && _ftExpenses ? { expenses: _ftExpenses } : {})') &&
      !serverCode.includes('(db.settings.featureToggles as any).expenses =') &&
      !serverCode.includes('saveAllExpensesToSupabase') &&
      !supaServerCode.includes('export async function saveAllExpensesToSupabase') &&
      !supaServerCode.includes('toggles.expenses =') &&
      serverCode.includes('delete (db.settings.featureToggles as any).expenses;') &&
      serverCode.includes('expense_create:') &&
      serverCode.includes('expense_update:') &&
      serverCode.includes('expense_delete:') &&
      serverCode.includes("actionType: 'expense_update'") &&
      serverCode.includes("actionType: 'expense_delete'") &&
      serverCode.includes('validateExpenseCreateInput(req.body') &&
      serverCode.includes('validateExpenseUpdateInput(req.body)') &&
      serverCode.includes('sanitizeImportedExpenses(importedData.expenses)') &&
      expenseMigCode.includes('trg_expenses_set_updated_at') &&
      expenseMigCode.includes('idx_expenses_active_date_created') &&
      expenseMigCode.includes("feature_toggles - 'expenses'") &&
      expenseMgrCode.includes("can('orders', 'create')") &&
      expenseMgrCode.includes("can('orders', 'edit')") &&
      expenseMgrCode.includes("can('orders', 'delete')") &&
      expenseMgrCode.includes("can('orders', 'export')") &&
      expenseMgrCode.includes('sanitizeExpenseCsvCell') &&
      expenseMgrCode.includes('AdminConfirmDialog') &&
      expenseMgrCode.includes('EXPENSES_PAGE_SIZE') &&
      !expenseMgrCode.includes('DollarSign') &&
      !expenseMgrCode.includes('FileSpreadsheet') &&
      !expenseMgrCode.includes('font-black') &&
      !shopCtxCode.includes("localStorage.setItem('uniqdrop_expenses'") &&
      shopCtxCode.includes("localStorage.removeItem('uniqdrop_expenses')") &&
      shopCtxCode.includes('/api/expenses/${encodeURIComponent(id)}') &&
      adminLayoutCode.includes("'add-expense'") &&
      adminDashCode.includes('expMaxUpdated'),
    'Expenses module enforces single-table authority, RBAC isolation, rollback-safe persistence, rate limits, audit logs, CSV/UI guards, no localStorage leak & dead code removal (EXP-01..EXP-18)'
  );
}

// ============================================================================
// ABANDONED CARTS SECURITY, PII, RLS, RBAC, VALIDATION & CLEANUP CHECKS (ABN-01..ABN-18)
// ============================================================================
{
  const badPhone = validateAbandonedCaptureInput({ customerPhone: '12345', items: [{ productName: 'A', price: 100, quantity: 1 }] });
  const badEmptyItems = validateAbandonedCaptureInput({ customerPhone: '01711223344', items: [] });
  const okCapture = validateAbandonedCaptureInput({
    customerPhone: '+88001711223344',
    customerName: '  Rahim  ',
    customerEmail: 'RAHIM@EXAMPLE.COM',
    items: [{ productId: 'p1', productName: 'Smart Watch', price: 1200, quantity: 2, image: 'javascript:alert(1)' }],
    subtotal: 2400,
    discountAmount: 200,
    totalAmount: 2280,
    notes: 'Spoofed admin note',
    status: 'Converted',
  });
  assert(
    !badPhone.valid &&
      !badEmptyItems.valid &&
      okCapture.valid &&
      okCapture.data?.customerPhone === '01711223344' &&
      okCapture.data?.customerEmail === 'rahim@example.com' &&
      okCapture.data?.items[0].image === '' &&
      normalizeBdAbandonedPhone('+88001711223344') === '01711223344' &&
      formatAbandonedWhatsAppPhone('+88001711223344') === '8801711223344' &&
      formatAbandonedTelHref('01711-223344;ext=1') === 'tel:01711223344',
    'Abandoned capture validator enforces BD phone, non-empty items, strips SVG/XSS images & safely formats WhatsApp/tel URIs (ABN-01/ABN-04/ABN-08)'
  );

  const badStatus = validateAbandonedUpdateInput({ status: 'HackedStatus' });
  const badNotesLen = validateAbandonedUpdateInput({ notes: 'a'.repeat(1200) });
  const okUpdate = validateAbandonedUpdateInput({ status: 'Contacted', notes: 'Called customer' });
  const sanitizedImp = sanitizeImportedAbandonedCheckouts([
    { id: 'AB-1', customerPhone: '01711223344', status: 'InvalidStatus', subtotal: -50, totalAmount: 500, items: [{ productName: 'Lamp', price: 500, quantity: 1 }] },
    { id: 'AB-1', customerPhone: '01711223344', status: 'Contacted', totalAmount: 999 },
    { id: 'AB-BAD', customerPhone: '123' },
  ]);
  assert(
    !badStatus.valid &&
      !badNotesLen.valid &&
      okUpdate.valid &&
      okUpdate.patch?.status === 'Contacted' &&
      sanitizedImp.length === 1 &&
      sanitizedImp[0].status === 'Abandoned' &&
      sanitizedImp[0].subtotal === 0,
    'Abandoned update validator & import sanitizer enforce status allowlist, notes cap, non-negative money & deduplication (ABN-04)'
  );

  const abnMgrCode = readWorkspaceFile('src/components/admin/AbandonedCartsManager.tsx');
  const abnMigCode = readWorkspaceFile('migrations/052_abandoned_checkouts_security_and_integrity_hardening.sql');
  const checkoutCode = readWorkspaceFile('src/components/checkout/CheckoutPage.tsx');
  const orderMgrCode = readWorkspaceFile('src/components/admin/OrderManager.tsx');
  const adminLayoutCode = readWorkspaceFile('src/components/admin/AdminLayout.tsx');

  assert(
    serverCode.includes('abandoned_capture_ip:') &&
      serverCode.includes('abandoned_capture_phone:') &&
      serverCode.includes('abandoned_update:') &&
      serverCode.includes('abandoned_email:') &&
      serverCode.includes('abandoned_delete:') &&
      serverCode.includes("actionType: 'abandoned_update'") &&
      serverCode.includes("actionType: 'abandoned_recovery_email'") &&
      serverCode.includes("actionType: 'abandoned_delete'") &&
      serverCode.includes('validateAbandonedCaptureInput(req.body)') &&
      serverCode.includes('validateAbandonedUpdateInput(req.body)') &&
      serverCode.includes('sanitizeImportedAbandonedCheckouts(importedData.abandonedCheckouts)') &&
      serverCode.includes('db.abandonedCheckouts = (data as any).abandonedCheckouts;') &&
      !serverCode.includes('return res.json(existing);') &&
      abnMigCode.includes('REVOKE ALL ON TABLE public.abandoned_checkouts FROM anon;') &&
      abnMigCode.includes('ALTER TABLE public.abandoned_checkouts FORCE ROW LEVEL SECURITY;') &&
      abnMigCode.includes('DROP POLICY IF EXISTS "Public insert abandoned_checkouts"') &&
      abnMigCode.includes('trg_abandoned_checkouts_set_updated_at') &&
      abnMgrCode.includes("can('orders', 'create')") &&
      abnMgrCode.includes("can('orders', 'edit')") &&
      abnMgrCode.includes("can('orders', 'delete')") &&
      abnMgrCode.includes('formatAbandonedWhatsAppPhone') &&
      abnMgrCode.includes('formatAbandonedTelHref') &&
      abnMgrCode.includes('AdminConfirmDialog') &&
      abnMgrCode.includes('ABANDONED_PAGE_SIZE') &&
      !abnMgrCode.includes('Eye,') &&
      !abnMgrCode.includes('AlertCircle') &&
      !abnMgrCode.includes('font-black') &&
      !shopCtxCode.includes("localStorage.setItem('uniqdrop_abandoned_checkouts'") &&
      shopCtxCode.includes("localStorage.removeItem('uniqdrop_abandoned_checkouts')") &&
      shopCtxCode.includes('/api/abandoned-checkouts/${encodeURIComponent(id)}') &&
      !adminLayoutCode.includes("localStorage.getItem('uniqdrop_abandoned_checkouts')") &&
      adminLayoutCode.includes("section === 'abandoned-checkouts'") &&
      checkoutCode.includes('formData.email,') &&
      !orderMgrCode.includes('updateAbandonedCheckout') &&
      !orderMgrCode.includes('deleteAbandonedCheckout'),
    'Abandoned Carts module blocks public PII leak, hardens live DB RLS/grants, enforces RBAC/rate-limits/audit logs, fixes sync/capture & cleans unused code (ABN-01..ABN-18)'
  );

  // =========================================================================
  // 29. Orders Admin Module Security, Data Integrity & Hardening (ORD-01..ORD-28)
  // =========================================================================
  assert(
    normalizeCanonicalPaymentMethod('cod') === 'Cash on Delivery' &&
      normalizeCanonicalPaymentMethod('cash on delivery') === 'Cash on Delivery' &&
      normalizeCanonicalPaymentMethod('bkash') === 'bKash' &&
      normalizeCanonicalPaymentMethod('Bank Transfer', false) === null &&
      normalizeCanonicalPaymentMethod('Bank Transfer', true) === 'Bank Transfer' &&
      normalizeCanonicalPaymentMethod('FreeBypass') === null,
    'Order payment method canonicalizer enforces strict allowlist and prevents COD/advance guard bypass (ORD-02)'
  );

  const sampleRawOrder: any = {
    id: 'UD-123456',
    createdAt: '2026-12-13T10:00:00Z',
    customerName: 'Test Buyer',
    customerPhone: '01711223344',
    customerEmail: 'buyer@example.com',
    shippingAddress: {
      fullName: 'Test Buyer',
      phone: '01711223344',
      email: 'buyer@example.com',
      address: 'House 12, Road 5',
      thana: 'Dhanmondi',
      district: 'Dhaka',
      division: 'Dhaka',
      advancePayment: { required: true, amount: 120, trxId: 'SECRETTRX' },
    },
    items: [{ productId: 'p1', productName: 'Lamp', price: 500, quantity: 1 }],
    subtotal: 500,
    deliveryFee: 60,
    discountAmount: 0,
    totalAmount: 560,
    paymentMethod: 'Cash on Delivery',
    paymentStatus: 'Pending',
    orderStatus: 'Confirmed',
    internalNotes: 'Staff private fraud comment',
    ipAddress: '203.0.113.5',
    deviceFingerprint: 'fp-secret-12345',
    fraudRisk: { level: 'high', flags: ['Velocity'] },
    isFlaggedFraud: true,
    trackingMeta: { fbp: 'fb.1.123' },
    capiDispatchedAt: '2026-12-13T10:01:00Z',
    advancePayment: {
      required: true,
      amount: 120,
      method: 'bKash',
      senderNumber: '01711223344',
      trxId: 'TRX999888',
      verified: false,
    },
    trackingHistory: [{ status: 'Confirmed', timestamp: '2026-12-13T10:00:00Z', note: 'Approved by Admin Secret TrxID: TRX999888' }],
  };

  const custSafeOrder: any = sanitizeOrderForCustomer(sampleRawOrder);
  const trackSafeOrder: any = sanitizeOrderForPublicTracking(sampleRawOrder);
  assert(
    custSafeOrder.internalNotes === undefined &&
      custSafeOrder.ipAddress === undefined &&
      custSafeOrder.deviceFingerprint === undefined &&
      custSafeOrder.fraudRisk === undefined &&
      custSafeOrder.isFlaggedFraud === undefined &&
      custSafeOrder.trackingMeta === undefined &&
      custSafeOrder.shippingAddress?.advancePayment === undefined &&
      trackSafeOrder.customerPhone === '017****3344' &&
      trackSafeOrder.customerEmail === undefined &&
      trackSafeOrder.shippingAddress?.address === undefined &&
      trackSafeOrder.advancePayment?.trxId === undefined &&
      trackSafeOrder.advancePayment?.senderNumber === undefined &&
      !String(trackSafeOrder.trackingHistory?.[0]?.note || '').includes('TRX999888'),
    'Customer & Public Tracking order sanitizers strip internal notes, telemetry, fraud risk, street PII, and advance TrxIDs (ORD-01, ORD-06, ORD-16)'
  );

  assert(
    sanitizeOrderCsvCell('=CMD()') === `"'=CMD()"` &&
      sanitizeOrderCsvCell('+SUM(A1)') === `"'+SUM(A1)"` &&
      sanitizeOrderCsvCell('House #12 "A"') === `"House #12 ""A"""` &&
      sanitizePrintLogoUrl('javascript:alert(1)') === '' &&
      sanitizePrintLogoUrl('data:image/svg+xml;base64,PHN2Zz4=') === '' &&
      sanitizePrintLogoUrl('https://cdn.uniqdrop.shop/logo.png') === 'https://cdn.uniqdrop.shop/logo.png' &&
      formatOrderWhatsAppPhone('+8801711223344') === '8801711223344' &&
      formatOrderTelHref('01711223344;ext=999') === 'tel:01711223344' &&
      resolveDivisionForDistrict('Sylhet') === 'Sylhet' &&
      resolveDivisionForDistrict('Chattogram') === 'Chattogram',
    'Order CSV formula guard, print logo URL sanitizer, WhatsApp/tel formatters & BD division resolver pass (ORD-04, ORD-14, ORD-20, ORD-25)'
  );

  const manualNoPaymentPerm = validateManualOrderPayload(
    {
      customerName: 'Rahim',
      customerPhone: '01711223344',
      shippingAddress: { address: 'Mirpur 10', district: 'Dhaka' },
      items: [{ productId: 'p1', productName: 'Item', price: 1000, quantity: 1 }],
      paymentMethod: 'Cash on Delivery',
      paymentStatus: 'Paid',
      advancePayment: { required: true, amount: 120, method: 'bKash', verified: true },
    },
    false
  );
  const manualBadAmount = validateManualOrderPayload(
    {
      customerName: 'Rahim',
      customerPhone: '01711223344',
      shippingAddress: { address: 'Mirpur 10', district: 'Dhaka' },
      items: [{ productId: 'p1', productName: 'Item', price: 100, quantity: 1 }],
      advancePayment: { required: true, amount: 500, method: 'bKash' },
    },
    true
  );
  const impOrders = sanitizeImportedOrders([
    { id: 'UD-1', customerName: 'A', customerPhone: '01711223344', orderStatus: 'Invalid', totalAmount: -10, items: [{ productId: 'p1', productName: 'X', price: 100, quantity: 2 }] },
    { id: 'UD-1', customerName: 'Duplicate', customerPhone: '01711223344', items: [] },
    { id: '', customerName: 'Missing ID' },
  ]);
  assert(
    manualNoPaymentPerm.valid &&
      manualNoPaymentPerm.data?.paymentStatus === 'Pending' &&
      manualNoPaymentPerm.data?.advancePayment?.verified === false &&
      !manualBadAmount.valid &&
      impOrders.length === 1 &&
      impOrders[0].orderStatus === 'Pending' &&
      impOrders[0].totalAmount === 200,
    'Manual order validator enforces payments:edit RBAC & amount bounds, and import sanitizer cleans/deduplicates orders (ORD-11, ORD-20)'
  );

  const supaSrvCode = readWorkspaceFile('src/lib/supabaseServer.ts');
  const orderDetailCode = readWorkspaceFile('src/components/admin/OrderDetailPage.tsx');
  const manualModalCode = readWorkspaceFile('src/components/admin/CreateManualOrderModal.tsx');
  const shipModalCode = readWorkspaceFile('src/components/admin/ShipOrderModal.tsx');
  const printInvCode = readWorkspaceFile('src/utils/printInvoice.ts');
  const printLblCode = readWorkspaceFile('src/utils/printLabel.ts');
  const ordMigCode = readWorkspaceFile('migrations/053_orders_security_and_integrity_hardening.sql');

  assert(
    serverCode.includes('sanitizeOrderForCustomer(o)') &&
      serverCode.includes('sanitizeOrderForPublicTracking(o)') &&
      serverCode.includes('order_track_ip:') &&
      serverCode.includes('normalizeCanonicalPaymentMethod(') &&
      serverCode.includes('validateManualOrderPayload(') &&
      serverCode.includes('sanitizeImportedOrders(importedData.orders)') &&
      serverCode.includes('mapSupabaseOrderRow(supaOrder)') &&
      !serverCode.includes("apiRouter.delete('/orders/bulk'") &&
      !serverCode.includes("apiRouter.post('/orders/:id/resend-payment-confirmation'") &&
      !serverCode.includes("apiRouter.post('/orders/:id/restore'") &&
      !serverCode.includes("apiRouter.put('/orders/:id/restore'") &&
      supaSrvCode.includes('export function mapSupabaseOrderRow(') &&
      supaSrvCode.includes('customer_notes: o.customerNotes || null') &&
      supaSrvCode.includes('const CHUNK_SIZE = 200;') &&
      !supaSrvCode.includes('const localDeletedOrders = new Set') &&
      ordMigCode.includes('trg_orders_set_updated_at') &&
      ordMigCode.includes('orders_items_is_array') &&
      ordMigCode.includes('DROP INDEX IF EXISTS public.idx_orders_customer_phone;') &&
      ordMigCode.includes('idx_orders_active_created_at') &&
      shopCtxCode.includes("headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() }") &&
      !shopCtxCode.includes("localStorage.setItem('uniqdrop_orders'") &&
      !shopCtxCode.includes("localStorage.setItem('uniqdrop_admin_orders'") &&
      !adminLayoutCode.includes("localStorage.getItem('uniqdrop_orders')") &&
      orderMgrCode.includes('AdminConfirmDialog') &&
      orderMgrCode.includes('ORDERS_PER_PAGE') &&
      orderMgrCode.includes('sanitizeOrderCsvCell') &&
      !orderMgrCode.includes('isCancelModalOpen') &&
      !orderMgrCode.includes('isReturnModalOpen') &&
      orderDetailCode.includes('<option value="Needs Review">Needs Review</option>') &&
      orderDetailCode.includes('AdminConfirmDialog') &&
      orderDetailCode.includes('formatOrderTelHref') &&
      manualModalCode.includes('resolveDivisionForDistrict') &&
      !manualModalCode.includes('COURIER_BRAND_LOGOS') &&
      shipModalCode.includes('[isOpen, order?.id]') &&
      printInvCode.includes('<title>${escapeHtml(title)}</title>') &&
      printInvCode.includes('printWindow.opener = null') &&
      printLblCode.includes('<title>${escapeHtml(title)}</title>') &&
      printLblCode.includes('flex-shrink: 0;') &&
      !printLblCode.includes('printSingleShippingLabel') &&
      !printLblCode.includes("localStorage.getItem('uniqdrop_courier_consignments')"),
    'Orders end-to-end hardening (RBAC, IDOR, XSS, CSV, courier JSON headers, DB migration 053, PII cleanup & dead code removal) verified (ORD-01..ORD-28)'
  );
}

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.exit(1);
}
