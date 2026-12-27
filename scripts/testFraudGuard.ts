import { 
  normalizeBdPhone, 
  detectFakeBdNumber, 
  evaluateFraudGuard 
} from '../src/services/fraudGuardService';
import { GuardSettings, BlockedIp, BlockedDevice, BlockedPhone, Order } from '../src/types';

async function runTests() {
  console.log('🧪 Starting Fake Order Guard Test Suite...\n');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}${detail ? ` - ${detail}` : ''}`);
      failed++;
    }
  }

  // 1. Phone Normalization Tests
  console.log('--- 1. Phone Normalization ---');
  assert(normalizeBdPhone('01719874523') === '01719874523', 'Standard 11-digit format (017...)');
  assert(normalizeBdPhone('+8801819874523') === '01819874523', 'Leading +880 format (+88018...)');
  assert(normalizeBdPhone('8801919874523') === '01919874523', 'Leading 880 format (88019...)');
  assert(normalizeBdPhone('008801319874523') === '01319874523', 'Leading 00880 format (0088013...)');
  assert(normalizeBdPhone('1719-874 523') === '01719874523', 'Spaces and hyphens stripped with missing 0 prefix');
  assert(normalizeBdPhone('০১৭১৯৮৭৪৫২৩') === '01719874523', 'Bengali digits normalized to English');

  // 2. Fake BD Number Detection Tests
  console.log('\n--- 2. Fake BD Number Detection ---');
  assert(!detectFakeBdNumber('01719874523').isFake, 'Valid GP 017 number is accepted');
  assert(detectFakeBdNumber('01300000000').isFake, '01300000000 rejected (dummy consecutive zeros)');
  assert(detectFakeBdNumber('01112345678').isFake, 'Invalid prefix 011 (defunct Citycell) is rejected');
  assert(detectFakeBdNumber('01212345678').isFake, 'Invalid prefix 012 is rejected');
  assert(detectFakeBdNumber('01777777777').isFake, 'Repeated digit pattern 01777777777 is rejected');
  assert(detectFakeBdNumber('01888888888').isFake, 'Repeated digit pattern 01888888888 is rejected');
  assert(detectFakeBdNumber('0171987452').isFake, 'Short number (10 digits) is rejected');
  assert(detectFakeBdNumber('017198745239').isFake, 'Long number (12 digits) is rejected');
  assert(detectFakeBdNumber('01712345678').isFake, 'Dummy sequential pattern 12345678 is rejected');
  assert(detectFakeBdNumber('01711111111').isFake, 'Consecutive repeated sequence 01711111111 rejected');
  assert(!detectFakeBdNumber('01834918274').isFake, 'Valid Robi 018 number is accepted');
  assert(!detectFakeBdNumber('01955123984').isFake, 'Valid Banglalink 019 number is accepted');

  // Settings
  const testSettings: GuardSettings = {
    isEnabled: true,
    ipBlockEnabled: true,
    autoBlockIpOnCancel: false,
    phoneBlacklistEnabled: true,
    fakeNumberDetectionEnabled: true,
    deviceFingerprintBlockEnabled: true,
    velocityLimitEnabled: true,
    velocityMaxOrders: 3,
    velocityWindowMinutes: 15,
    duplicateOrderDetectionEnabled: true,
    duplicateWindowHours: 24
  };

  // 3. Blacklist Checks (IP, Phone, Device)
  console.log('\n--- 3. Blacklist Checks ---');
  const blockedIps: BlockedIp[] = [{ id: '1', ipAddress: '192.168.1.100', createdAt: new Date().toISOString() }];
  const blockedPhones: BlockedPhone[] = [{ id: '1', phone: '01899999999', createdAt: new Date().toISOString() }];
  const blockedDevices: BlockedDevice[] = [{ id: '1', fingerprintHash: 'bad_device_abc123', createdAt: new Date().toISOString() }];

  const baseOrderContext = {
    customerPhone: '01719874523',
    clientIp: '203.112.50.2',
    deviceFingerprint: 'clean_device_hash_xyz',
    items: [{ productId: 'item-101', quantity: 1, price: 1200 }],
    totalAmount: 1200
  };

  // Blocked IP test
  const ipResult = await evaluateFraudGuard({
    context: { ...baseOrderContext, clientIp: '192.168.1.100' },
    guardSettings: testSettings,
    blockedIps,
    blockedPhones: [],
    blockedDevices: [],
    existingOrders: []
  });
  assert(ipResult.isBlocked && ipResult.reason?.includes('IP'), 'Blocked IP is blocked');

  // Blocked Phone test
  const phoneResult = await evaluateFraudGuard({
    context: { ...baseOrderContext, customerPhone: '+8801899999999' },
    guardSettings: testSettings,
    blockedIps: [],
    blockedPhones,
    blockedDevices: [],
    existingOrders: []
  });
  assert(phoneResult.isBlocked && phoneResult.reason?.includes('Phone'), 'Blocked phone (+880 normalized) is blocked');

  // Blocked Device test
  const deviceResult = await evaluateFraudGuard({
    context: { ...baseOrderContext, deviceFingerprint: 'bad_device_abc123' },
    guardSettings: testSettings,
    blockedIps: [],
    blockedPhones: [],
    blockedDevices,
    existingOrders: []
  });
  assert(deviceResult.isBlocked && deviceResult.reason?.includes('Device'), 'Blocked device fingerprint is blocked');

  // 4. Velocity Rate Limiting Tests
  console.log('\n--- 4. Velocity Rate Limiting ---');
  const existingOrders: Order[] = [
    {
      id: 'ord-1',
      orderNumber: 'ORD-101',
      createdAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
      customerPhone: '01719874523',
      items: [{ productId: 'prod-A', quantity: 1, price: 500 }],
      totalAmount: 560,
      orderStatus: 'Pending',
      paymentMethod: 'COD',
      paymentStatus: 'Pending',
      ipAddress: '203.112.50.2',
      deviceFingerprint: 'device_velocity_test'
    } as any,
    {
      id: 'ord-2',
      orderNumber: 'ORD-102',
      createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      customerPhone: '01719874523',
      items: [{ productId: 'prod-B', quantity: 1, price: 800 }],
      totalAmount: 860,
      orderStatus: 'Pending',
      paymentMethod: 'COD',
      paymentStatus: 'Pending',
      ipAddress: '203.112.50.2',
      deviceFingerprint: 'device_velocity_test'
    } as any,
    {
      id: 'ord-3',
      orderNumber: 'ORD-103',
      createdAt: new Date(Date.now() - 7 * 60 * 1000).toISOString(),
      customerPhone: '01719874523',
      items: [{ productId: 'prod-C', quantity: 1, price: 350 }],
      totalAmount: 410,
      orderStatus: 'Pending',
      paymentMethod: 'COD',
      paymentStatus: 'Pending',
      ipAddress: '203.112.50.2',
      deviceFingerprint: 'device_velocity_test'
    } as any
  ];

  // 3 orders placed in last 7 mins. velocityMaxOrders is 3. 4th order should trigger velocity block!
  const velocityResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01719874523',
      clientIp: '203.112.50.2',
      deviceFingerprint: 'device_velocity_test',
      items: [{ productId: 'prod-D', quantity: 1, price: 400 }],
      totalAmount: 460
    },
    guardSettings: testSettings,
    blockedIps: [],
    blockedPhones: [],
    blockedDevices: [],
    existingOrders
  });
  assert(velocityResult.isBlocked && velocityResult.guardType === 'velocity_limit', 'Velocity limit enforced (max 3 orders in 15 mins reached)');

  // 5. Duplicate Order Detection Tests
  console.log('\n--- 5. Duplicate Order Detection ---');
  // 1 recent order exists with prod-A
  const singleOrder: Order[] = [
    {
      id: 'ord-dup-1',
      orderNumber: 'ORD-DUP-1',
      createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(), // 30 mins ago
      customerPhone: '01719874523',
      items: [{ productId: 'prod-special', quantity: 1, price: 1500 }],
      totalAmount: 1560,
      orderStatus: 'Pending',
      paymentMethod: 'COD',
      paymentStatus: 'Pending'
    } as any
  ];

  const duplicateResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01719874523',
      clientIp: '10.0.0.99', // Different IP
      deviceFingerprint: 'other_device_fp', // Different Device
      items: [{ productId: 'prod-special', quantity: 1, price: 1500 }], // SAME product
      totalAmount: 1560
    },
    guardSettings: { ...testSettings, velocityLimitEnabled: false }, // focus on duplicate detection
    blockedIps: [],
    blockedPhones: [],
    blockedDevices: [],
    existingOrders: singleOrder
  });
  assert(duplicateResult.isBlocked && duplicateResult.guardType === 'duplicate_order', 'Duplicate product + same phone within 24h is blocked');

  // 6. Master Switch OFF Bypass Test
  console.log('\n--- 6. Master Switch OFF ---');
  const disabledGuardResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01777777777', // Fake number
      clientIp: '192.168.1.100', // Blocked IP
      deviceFingerprint: 'bad_device_abc123' // Blocked Device
    },
    guardSettings: { ...testSettings, isEnabled: false }, // Master switch OFF
    blockedIps,
    blockedPhones,
    blockedDevices,
    existingOrders
  });
  assert(!disabledGuardResult.isBlocked && !disabledGuardResult.needsReview, 'When Master Guard is OFF, all checks are bypassed and order is allowed');

  // 7. Fail-safe Review Handling
  console.log('\n--- 7. Fail-safe Handling ---');
  // Simulate an unexpected internal error during evaluation by throwing in custom context
  const faultyGuardSettings = {
    ...testSettings,
    get ipBlockEnabled(): boolean {
      throw new Error('Database connection dropped unexpectedly during IP lookup');
    }
  };

  const failSafeResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01719874523',
      clientIp: '203.112.50.2'
    },
    guardSettings: faultyGuardSettings,
    blockedIps: [],
    blockedPhones: [],
    blockedDevices: [],
    existingOrders: []
  });
  assert(
    !failSafeResult.isBlocked && failSafeResult.needsReview && failSafeResult.guardType === 'system_failsafe',
    'Fail-safe handles unexpected exceptions safely, routes order to "Needs Review" instead of crashing or hard blocking customer'
  );

  // 8. Customer History Check Tests
  console.log('\n--- 8. Customer History Check ---');
  const pastHistoryOrders: Order[] = [
    {
      id: 'ord-hist-1',
      customerPhone: '01712001122',
      orderStatus: 'Cancelled',
      totalAmount: 1200,
      createdAt: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString()
    } as any,
    {
      id: 'ord-hist-2',
      customerPhone: '01712001122',
      orderStatus: 'Returned',
      totalAmount: 1800,
      createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString()
    } as any,
  ];

  const historyTriggerResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01712001122',
      clientIp: '203.112.50.2',
      totalAmount: 1500,
    },
    guardSettings: {
      ...testSettings,
      customerHistoryCheckEnabled: true,
      customerHistoryThreshold: 2,
      customerHistoryAction: 'needs_review'
    },
    existingOrders: pastHistoryOrders
  });
  assert(
    !historyTriggerResult.isBlocked && historyTriggerResult.needsReview && historyTriggerResult.guardType === 'customer_history',
    'Customer with 2 past cancelled/returned orders triggers Needs Review'
  );

  const historyBelowThresholdResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01712001122',
      clientIp: '203.112.50.2',
      totalAmount: 1500,
    },
    guardSettings: {
      ...testSettings,
      customerHistoryCheckEnabled: true,
      customerHistoryThreshold: 3, // Higher threshold
    },
    existingOrders: pastHistoryOrders
  });
  assert(
    !historyBelowThresholdResult.isBlocked && !historyBelowThresholdResult.needsReview,
    'Customer below history threshold (2 < 3) passes cleanly'
  );

  // 9. COD Limit for New Customers Tests
  console.log('\n--- 9. COD Limit for New Customers ---');
  const newCustomerCodExceededResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01713998877',
      paymentMethod: 'Cash on Delivery',
      totalAmount: 2500, // Exceeds default 2000
    },
    guardSettings: {
      ...testSettings,
      codLimitForNewCustomersEnabled: true,
      maxCodAmountForNewCustomers: 2000,
      codLimitAction: 'needs_review'
    },
    existingOrders: [] // 0 delivered orders = new customer
  });
  assert(
    !newCustomerCodExceededResult.isBlocked && newCustomerCodExceededResult.needsReview && newCustomerCodExceededResult.guardType === 'cod_limit_new_customer',
    'New customer (0 delivered) with COD amount > ৳2,000 routes to Needs Review'
  );

  const newCustomerUnderLimitResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01713998877',
      paymentMethod: 'Cash on Delivery',
      totalAmount: 1500, // Under 2000 limit
    },
    guardSettings: {
      ...testSettings,
      codLimitForNewCustomersEnabled: true,
      maxCodAmountForNewCustomers: 2000,
    },
    existingOrders: []
  });
  assert(
    !newCustomerUnderLimitResult.isBlocked && !newCustomerUnderLimitResult.needsReview,
    'New customer with COD amount <= ৳2,000 passes cleanly'
  );

  const returningCustomerOrders: Order[] = [
    {
      id: 'ord-ret-1',
      customerPhone: '01713998877',
      orderStatus: 'Delivered', // Has 1 delivered order!
      totalAmount: 3200,
      createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
    } as any
  ];

  const returningCustomerExemptResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01713998877',
      paymentMethod: 'Cash on Delivery',
      totalAmount: 5000, // High COD amount!
    },
    guardSettings: {
      ...testSettings,
      codLimitForNewCustomersEnabled: true,
      maxCodAmountForNewCustomers: 2000,
    },
    existingOrders: returningCustomerOrders
  });
  assert(
    !returningCustomerExemptResult.isBlocked && !returningCustomerExemptResult.needsReview,
    'Returning customer (1+ delivered order) is exempt from COD limit'
  );

  const newCustomerPrepaidExemptResult = await evaluateFraudGuard({
    context: {
      customerPhone: '01713998877',
      paymentMethod: 'bKash', // Prepaid method
      totalAmount: 5000,
    },
    guardSettings: {
      ...testSettings,
      codLimitForNewCustomersEnabled: true,
      maxCodAmountForNewCustomers: 2000,
    },
    existingOrders: []
  });
  assert(
    !newCustomerPrepaidExemptResult.isBlocked && !newCustomerPrepaidExemptResult.needsReview,
    'Non-COD payment method (bKash/prepaid) is exempt from new customer COD limit'
  );

  console.log(`\n================================`);
  console.log(`Summary: Passed: ${passed}, Failed: ${failed}`);
  console.log(`================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
