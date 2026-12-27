// ============================================================================
// Supabase Edge Function: Fake Order Guard & Secure Order Validator
// ============================================================================
// Validates client IP, BD phone blacklist, fake BD prefixes/repeated digits,
// device hardware fingerprints, order velocity rate-limits, and duplicate orders.
// Failsafe: Routes unexpected errors to "Needs Review" status.
// ============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || 'https://uniqdrop.shop,https://www.uniqdrop.shop')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get('origin') || '').trim();
  const allowedOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] || 'https://uniqdrop.shop';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-fingerprint',
    'Vary': 'Origin',
  };
}

function isPrivateIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (ip.startsWith('169.254.') || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  return false;
}

function resolveSafeClientIp(req: Request): string {
  const trustCf = Deno.env.get('TRUST_CLOUDFLARE') === 'true';
  if (trustCf) {
    const cfIp = (req.headers.get('cf-connecting-ip') || '').replace(/^::ffff:/, '').trim();
    if (cfIp && !isPrivateIp(cfIp)) return cfIp;
  }
  const xff = req.headers.get('x-forwarded-for') || '';
  if (xff.trim()) {
    const hops = xff.split(',').map((h) => h.replace(/^::ffff:/, '').trim()).filter(Boolean);
    for (let i = hops.length - 1; i >= 0; i--) {
      if (!isPrivateIp(hops[i])) return hops[i];
    }
  }
  return '127.0.0.1';
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  if (ha.length !== hb.length) return false;
  let diff = 0;
  for (let i = 0; i < ha.length; i++) {
    diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  }
  return diff === 0;
}

const GENERIC_BLOCKED_MESSAGE = 'We could not place this order. Please contact support.';
const VALID_BD_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

function normalizeBdPhone(phoneInput?: string | null): string {
  if (!phoneInput || typeof phoneInput !== 'string') return '';
  let digits = phoneInput.trim().replace(/\D/g, '');
  if (digits.startsWith('008801') && digits.length === 15) digits = digits.slice(4);
  else if (digits.startsWith('8801') && digits.length === 13) digits = digits.slice(2);
  else if (digits.startsWith('880') && digits.length === 14) digits = '0' + digits.slice(3);
  else if (digits.length === 10 && digits.startsWith('1')) digits = '0' + digits;
  return digits;
}

function maskPhone(phone?: string | null): string {
  if (!phone) return '01*********';
  const clean = normalizeBdPhone(phone);
  if (clean.length === 11) return `${clean.slice(0, 3)}****${clean.slice(7)}`;
  return '****';
}

async function sha256(text: string): Promise<string> {
  if (!text) return '';
  const msgUint8 = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function detectFakeBdNumber(phoneInput?: string | null) {
  if (!phoneInput) return { isFake: true, reason: 'Phone is missing' };
  const normalized = normalizeBdPhone(phoneInput);
  if (normalized.length !== 11) {
    return { isFake: true, reason: `Invalid length (${normalized.length} digits)` };
  }
  const prefix = normalized.substring(0, 3);
  if (!VALID_BD_PREFIXES.includes(prefix)) {
    return { isFake: true, prefix, reason: `Prefix ${prefix} outside 013-019 range` };
  }
  const subscriberPart = normalized.substring(3);
  if (/^(\d)\1{7}$/.test(subscriberPart)) {
    return { isFake: true, prefix, reason: 'Repeated 8-digit pattern' };
  }
  if (/(\d)\1{5,}/.test(normalized)) {
    return { isFake: true, prefix, reason: '6+ identical consecutive digits' };
  }
  const dummySequences = ['12345678', '87654321', '01234567', '76543210', '11223344', '12121212'];
  if (dummySequences.includes(subscriberPart)) {
    return { isFake: true, prefix, reason: 'Sequential test sequence pattern' };
  }
  return { isFake: false, prefix };
}

serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const expectedSecret = Deno.env.get('FRAUD_GUARD_INTERNAL_SECRET') || supabaseServiceKey;
  const authHeader = (req.headers.get('authorization') || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';

  if (!expectedSecret || !(await constantTimeEqual(bearerToken, expectedSecret))) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Extract client IP safely (right-to-left XFF walk; only trust CF when TRUST_CLOUDFLARE=true)
  const clientIp = resolveSafeClientIp(req);

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const customerPhone = body.customerPhone || body.shippingAddress?.phone || '';
  const normalizedPhone = normalizeBdPhone(customerPhone);
  const rawDeviceFp = (req.headers.get('x-device-fingerprint') || body.deviceFingerprint || '').trim();
  const deviceFingerprint = /^[A-Za-z0-9_.-]{8,128}$/.test(rawDeviceFp) ? rawDeviceFp : '';

  try {
    // 1. Fetch Guard Settings
    const { data: settingsRow } = await supabase
      .from('guard_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    const isEnabled = settingsRow ? settingsRow.is_enabled !== false : true;
    if (!isEnabled) {
      return new Response(JSON.stringify({ allowed: true, isBlocked: false }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const ipBlockEnabled = settingsRow?.ip_block_enabled !== false;
    const phoneBlacklistEnabled = settingsRow?.phone_blacklist_enabled !== false;
    const fakeDetectionEnabled = settingsRow?.fake_number_detection_enabled !== false;
    const deviceBlockEnabled = settingsRow?.device_fingerprint_block_enabled !== false;
    const velocityLimitEnabled = settingsRow?.velocity_limit_enabled !== false;
    const maxVelocityOrders = settingsRow?.velocity_max_orders || 3;
    const velocityWindowMinutes = settingsRow?.velocity_window_minutes || 15;
    const duplicateDetectionEnabled = settingsRow?.duplicate_order_detection_enabled !== false;
    const duplicateWindowHours = settingsRow?.duplicate_window_hours || 24;
    const customerHistoryEnabled = settingsRow?.customer_history_check_enabled !== false;
    const customerHistoryThreshold = settingsRow?.customer_history_threshold || 2;
    const customerHistoryAction = settingsRow?.customer_history_action || 'needs_review';
    const codLimitEnabled = settingsRow?.cod_limit_for_new_customers_enabled !== false;
    const maxCodAmount = settingsRow?.max_cod_amount_for_new_customers || 2000;
    const codLimitAction = settingsRow?.cod_limit_action || 'needs_review';

    const phoneHash = await sha256(normalizedPhone);
    const ipHash = await sha256(clientIp);
    const deviceHash = await sha256(deviceFingerprint);
    const masked = maskPhone(normalizedPhone);

    const logFraud = async (guardType: string, reason: string) => {
      await supabase.from('fraud_logs').insert({
        id: `fl-${crypto.randomUUID()}`,
        guard_type: guardType,
        action: 'blocked',
        masked_phone: masked,
        phone_hash: phoneHash,
        ip_hash: ipHash,
        device_hash: deviceHash,
        reason,
        order_id: body.id || body.orderId,
        metadata: { clientIp, totalAmount: body.totalAmount },
      });
    };

    // 2. IP Block Check
    if (ipBlockEnabled && clientIp && clientIp !== '127.0.0.1') {
      const { data: blockedIp } = await supabase
        .from('blocked_ips')
        .select('id')
        .eq('ip_address', clientIp)
        .maybeSingle();
      if (blockedIp) {
        await logFraud('ip_block', `Client IP ${clientIp} is blocklisted.`);
        return new Response(JSON.stringify({ allowed: false, error: GENERIC_BLOCKED_MESSAGE }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // 3. Phone Blacklist Check
    if (phoneBlacklistEnabled && normalizedPhone) {
      const { data: blockedPhone } = await supabase
        .from('blocked_phones')
        .select('id')
        .eq('phone', normalizedPhone)
        .maybeSingle();
      if (blockedPhone) {
        await logFraud('phone_blacklist', `Phone ${masked} is permanently blacklisted.`);
        return new Response(JSON.stringify({ allowed: false, error: GENERIC_BLOCKED_MESSAGE }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // 4. Fake BD Number Check
    if (fakeDetectionEnabled) {
      const fakeResult = detectFakeBdNumber(customerPhone);
      if (fakeResult.isFake) {
        await logFraud('fake_number', `Fake BD number detected: ${fakeResult.reason}`);
        return new Response(JSON.stringify({ allowed: false, error: GENERIC_BLOCKED_MESSAGE }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // 5. Device Fingerprint Block Check (parameterized .in() prevents PostgREST .or() injection)
    if (deviceBlockEnabled && deviceFingerprint) {
      const { data: blockedDev } = await supabase
        .from('blocked_devices')
        .select('id')
        .in('fingerprint_hash', [deviceFingerprint, deviceHash])
        .limit(1)
        .maybeSingle();
      if (blockedDev) {
        await logFraud('device_block', `Device fingerprint is blacklisted.`);
        return new Response(JSON.stringify({ allowed: false, error: GENERIC_BLOCKED_MESSAGE }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // 6. Velocity Limit Check
    if (velocityLimitEnabled) {
      const cutoffIso = new Date(Date.now() - velocityWindowMinutes * 60 * 1000).toISOString();
      const { data: recentOrders } = await supabase
        .from('orders')
        .select('id, customer_phone, ip_address, device_fingerprint')
        .gt('created_at', cutoffIso);

      const count = (recentOrders || []).filter((o: any) => {
        const oPhone = normalizeBdPhone(o.customer_phone);
        const matchPhone = normalizedPhone && oPhone === normalizedPhone;
        const matchIp = clientIp !== '127.0.0.1' && o.ip_address === clientIp;
        const matchDev = deviceFingerprint && o.device_fingerprint === deviceFingerprint;
        return matchPhone || matchIp || matchDev;
      }).length;

      if (count >= maxVelocityOrders) {
        await logFraud('velocity_limit', `Velocity limit reached (${count} orders in ${velocityWindowMinutes}m)`);
        return new Response(JSON.stringify({ allowed: false, error: GENERIC_BLOCKED_MESSAGE }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // 7. Duplicate Order Check
    if (duplicateDetectionEnabled && normalizedPhone && Array.isArray(body.items)) {
      const cutoffIso = new Date(Date.now() - duplicateWindowHours * 60 * 60 * 1000).toISOString();
      const currentIds = new Set(body.items.map((i: any) => i.productId).filter(Boolean));
      const { data: dupOrders } = await supabase
        .from('orders')
        .select('id, items, order_status, customer_phone')
        .gt('created_at', cutoffIso);

      const hasDup = (dupOrders || []).some((o: any) => {
        if (o.order_status === 'Cancelled') return false;
        if (normalizeBdPhone(o.customer_phone) !== normalizedPhone) return false;
        return Array.isArray(o.items) && o.items.some((it: any) => currentIds.has(it.productId));
      });

      if (hasDup) {
        await logFraud('duplicate_order', `Duplicate order detected for same product within ${duplicateWindowHours}h`);
        return new Response(JSON.stringify({ allowed: false, error: GENERIC_BLOCKED_MESSAGE }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // 8. Customer History Check (Cancelled/Returned orders)
    if (customerHistoryEnabled && normalizedPhone) {
      const { data: pastOrders } = await supabase
        .from('orders')
        .select('id, order_status, customer_phone')
        .eq('customer_phone', normalizedPhone);

      const badOrders = (pastOrders || []).filter(
        (o: any) => o.order_status === 'Cancelled' || o.order_status === 'Returned'
      );

      if (badOrders.length >= customerHistoryThreshold) {
        const reason = `Customer history threshold reached (${badOrders.length} past cancelled/returned orders)`;
        await supabase.from('fraud_logs').insert({
          id: `fl-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          guard_type: 'customer_history',
          action: 'needs_review',
          masked_phone: masked,
          phone_hash: phoneHash,
          ip_hash: ipHash,
          device_hash: deviceHash,
          reason,
          order_id: body.id || body.orderId,
          metadata: { pastCount: badOrders.length, threshold: customerHistoryThreshold },
        });

        return new Response(
          JSON.stringify({
            allowed: true,
            needsReview: true,
            orderStatus: 'Needs Review',
            reason,
            riskFlags: [`⚠️ Customer History: ${badOrders.length} past cancelled/returned orders`],
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 9. COD Limit for New Customers
    if (codLimitEnabled && normalizedPhone) {
      const pMethod = (body.paymentMethod || 'Cash on Delivery').toLowerCase();
      const isCod = pMethod.includes('cash') || pMethod === 'cod';
      if (isCod) {
        const { data: deliveredOrders } = await supabase
          .from('orders')
          .select('id')
          .eq('customer_phone', normalizedPhone)
          .eq('order_status', 'Delivered')
          .limit(1);

        const isNewCustomer = !deliveredOrders || deliveredOrders.length === 0;
        const total = Number(body.totalAmount) || 0;
        if (isNewCustomer && total > maxCodAmount) {
          const reason = `COD limit exceeded for new customer (৳${total} > ৳${maxCodAmount})`;
          await supabase.from('fraud_logs').insert({
            id: `fl-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            guard_type: 'cod_limit_new_customer',
            action: 'needs_review',
            masked_phone: masked,
            phone_hash: phoneHash,
            ip_hash: ipHash,
            device_hash: deviceHash,
            reason,
            order_id: body.id || body.orderId,
            metadata: { total, maxCodAmount },
          });

          return new Response(
            JSON.stringify({
              allowed: true,
              needsReview: true,
              orderStatus: 'Needs Review',
              reason,
              riskFlags: [`⚠️ COD Limit: New customer COD ৳${total} > ৳${maxCodAmount}`],
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // Clean pass
    return new Response(
      JSON.stringify({
        allowed: true,
        clientIp,
        deviceFingerprint,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    // Fail-safe handling
    console.error('Edge Function Failsafe:', err);
    await supabase.from('fraud_logs').insert({
      id: `fl-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      guard_type: 'system_failsafe',
      action: 'needs_review',
      masked_phone: maskPhone(customerPhone),
      phone_hash: await sha256(normalizedPhone),
      ip_hash: await sha256(clientIp),
      device_hash: await sha256(deviceFingerprint),
      reason: `Failsafe: ${err.message}`,
      metadata: { error: err.message },
    });

    return new Response(
      JSON.stringify({
        allowed: true,
        needsReview: true,
        orderStatus: 'Needs Review',
        riskFlags: ['⚠️ Fraud Guard Failsafe: Evaluation error - flagged for review'],
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
