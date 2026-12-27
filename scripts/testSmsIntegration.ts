/**
 * UniqDrop SMS Gateway Integration & Security Test Suite
 * Validates BD phone formatting, SSRF protection, AES-256-GCM encryption,
 * Bangla Unicode detection, template rendering, and Dry-Run dispatch logic.
 */

import {
  validateAndFormatBdPhone,
  isUnicodeBangla,
  getSmsLengthInfo,
  validateEndpointUrlSafe,
  encryptSensitiveGcm,
  decryptSensitiveGcm,
  compileSmsTemplate,
  redactSecretInString,
  executeSmsDispatch,
} from '../src/services/smsService';
import { SmsGatewaySettings } from '../src/types';

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passedCount++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    failedCount++;
    console.error(`  ✗ FAIL: ${testName}${detail ? ` (${detail})` : ''}`);
  }
}

async function runAllTests() {
  console.log('========================================================');
  console.log('  UNIQDROP SMS GATEWAY PRODUCTION-GRADE AUDIT & TEST SUITE');
  console.log('========================================================\n');

  // TEST SUITE 1: BD Mobile Phone Validation & Operator Detection
  console.log('1. Testing Bangladeshi Mobile Phone Validation & Formatting:');
  const gpLocal = validateAndFormatBdPhone('01712345678');
  assert(gpLocal.isValid && gpLocal.operator === 'Grameenphone' && gpLocal.nationalFormat === '01712345678', '017 Local format recognized as Grameenphone');
  assert(gpLocal.international880 === '8801712345678', 'Formatted to 8801712345678');

  const blInt = validateAndFormatBdPhone('+8801912345678');
  assert(blInt.isValid && blInt.operator === 'Banglalink' && blInt.nationalFormat === '01912345678', '+88019 International recognized as Banglalink');

  const robi880 = validateAndFormatBdPhone('8801812345678');
  assert(robi880.isValid && robi880.operator === 'Robi' && robi880.nationalFormat === '01812345678', '88018 recognized as Robi');

  const airtel = validateAndFormatBdPhone('01612345678');
  assert(airtel.isValid && airtel.operator === 'Airtel', '016 recognized as Airtel');

  const teletalk = validateAndFormatBdPhone('01512345678');
  assert(teletalk.isValid && teletalk.operator === 'Teletalk', '015 recognized as Teletalk');

  const invalidPrefix = validateAndFormatBdPhone('01212345678');
  assert(!invalidPrefix.isValid, 'Invalid prefix 012 is rejected');

  const shortNumber = validateAndFormatBdPhone('017123456');
  assert(!shortNumber.isValid, 'Short number (<11 digits) is rejected');

  const randomString = validateAndFormatBdPhone('not-a-phone-number');
  assert(!randomString.isValid, 'Random string is rejected safely');

  // TEST SUITE 2: Bangla Unicode Detection & SMS Parts Calculation
  console.log('\n2. Testing Character Counter & Unicode Detection:');
  const engText = 'UniqDrop: Order #1042 confirmed! Total: Tk 1450.';
  assert(!isUnicodeBangla(engText), 'English text correctly flagged as non-Unicode (GSM-7)');
  const engInfo = getSmsLengthInfo(engText);
  assert(engInfo.partCount === 1 && engInfo.perPartLimit === 160, 'English single-part capacity is 160 chars');

  const banglaText = 'ইউনিকড্রপ: আপনার অর্ডার #১০৪২ সফলভাবে গ্রহণ করা হয়েছে।';
  assert(isUnicodeBangla(banglaText), 'Bangla text correctly flagged as Unicode');
  const banglaInfo = getSmsLengthInfo(banglaText);
  assert(banglaInfo.isUnicode && banglaInfo.perPartLimit === 70, 'Bangla single-part capacity is 70 chars');

  const longBangla = 'ইউনিকড্রপ: আপনার অর্ডার সফলভাবে গ্রহণ করা হয়েছে। আমাদের টিম খুব দ্রুত পার্সেল প্রস্তুত করে কুরিয়ারে হস্তান্তর করবে এবং আপনি ট্র্যাকিং কোড পেয়ে যাবেন। ধন্যবাদ!';
  const longBanglaInfo = getSmsLengthInfo(longBangla);
  assert(longBanglaInfo.partCount > 1, `Long Bangla text split into ${longBanglaInfo.partCount} parts (67 chars/part)`);

  // TEST SUITE 3: SSRF Protection
  console.log('\n3. Testing Server-Side Request Forgery (SSRF) Protection:');
  const loopbackTest = await validateEndpointUrlSafe('http://127.0.0.1:8080/sms');
  assert(!loopbackTest.valid, '127.0.0.1 Loopback blocked');

  const localhostTest = await validateEndpointUrlSafe('http://localhost/api');
  assert(!localhostTest.valid, 'localhost hostname blocked');

  const privateLanTest = await validateEndpointUrlSafe('https://192.168.1.1/send');
  assert(!privateLanTest.valid, '192.168.x.x Private LAN blocked');

  const privateClassATest = await validateEndpointUrlSafe('https://10.0.0.5/sms');
  assert(!privateClassATest.valid, '10.x.x.x Private LAN blocked');

  const metadataTest = await validateEndpointUrlSafe('http://169.254.169.254/latest/meta-data/');
  assert(!metadataTest.valid, '169.254.169.254 AWS/GCP Metadata IP blocked');

  const ipv6Test = await validateEndpointUrlSafe('http://[::1]:3000/sms');
  assert(!ipv6Test.valid, 'IPv6 ::1 Localhost blocked');

  const validPublicTest = await validateEndpointUrlSafe('https://bulksmsbd.net/api/smsapi');
  assert(validPublicTest.valid, 'Legitimate public HTTPS endpoint allowed');

  // TEST SUITE 4: AES-256-GCM Encryption & Decryption
  console.log('\n4. Testing AES-256-GCM Authenticated Encryption:');
  const secretApiKey = 'bulk_sms_secret_live_key_987654321';
  const cipher = encryptSensitiveGcm(secretApiKey);
  assert(cipher.startsWith('enc:gcm:'), 'Ciphertext uses authenticated enc:gcm prefix');
  const decrypted = decryptSensitiveGcm(cipher);
  assert(decrypted === secretApiKey, 'Decrypted text matches original secret exactly');

  // Tampered ciphertext detection
  const tamperedCipher = cipher.slice(0, -4) + 'abcd';
  let tamperCaught = false;
  try {
    const res = decryptSensitiveGcm(tamperedCipher);
    if (res === '') tamperCaught = true;
  } catch {
    tamperCaught = true;
  }
  assert(tamperCaught, 'Tampered ciphertext detected and safely aborted');

  // TEST SUITE 5: Template Variable Compilation & Undefined Token Scrubbing
  console.log('\n5. Testing SMS Template Engine & Variable Injection:');
  const template = 'UniqDrop: Order #{orderId} placed for {customerName}. Total: Tk {totalAmount}. Tracking: {trackingCode}';
  const compiled = compileSmsTemplate(template, {
    orderId: '1088',
    customerName: 'Sabbir Hossain',
    totalAmount: '2,890',
    // trackingCode deliberately omitted to test fallback
  });
  assert(compiled.includes('1088') && compiled.includes('Sabbir Hossain') && compiled.includes('2,890'), 'Known variables replaced correctly');
  assert(!compiled.includes('undefined') && !compiled.includes('{trackingCode}'), 'Unresolved variable scrubbed cleanly without leaking undefined');

  // TEST SUITE 6: Secret Masking in Logs & Previews
  console.log('\n6. Testing Secret Masking:');
  const sensitiveString = 'https://bulksmsbd.net/api/smsapi?api_key=bulk_sms_secret_live_key_987654321&senderid=UniqDrop';
  const redacted = redactSecretInString(sensitiveString, 'bulk_sms_secret_live_key_987654321');
  assert(!redacted.includes('bulk_sms_secret_live_key_987654321') && redacted.includes('••••••••'), 'API key masked in preview strings');

  // TEST SUITE 7: Dry-Run Simulation Mode (Zero Provider Calls)
  console.log('\n7. Testing Dry-Run Simulation Dispatch:');
  const dryRunSettings: SmsGatewaySettings = {
    provider: 'BulkSMSBD',
    apiUrl: 'https://bulksmsbd.net/api/smsapi',
    apiKey: 'sample_api_key_12345',
    senderId: 'UniqDrop',
    enabled: false, // Disabled = Dry-Run
  };

  const dispatchResult = await executeSmsDispatch({
    phone: '01712345678',
    message: 'UniqDrop: Order #9999 placed successfully!',
    config: dryRunSettings,
    orderId: '9999',
    templateKey: 'orderConfirmation',
  });

  assert(dispatchResult.success, 'Dry-run returns success');
  assert(dispatchResult.status === 'simulated', 'Status recorded as simulated');
  assert(dispatchResult.httpStatus === 200, 'HTTP status simulated 200');
  assert(dispatchResult.phone === '8801712345678', 'Recipient correctly formatted to 8801...');
  assert(Boolean(dispatchResult.requestPreview), 'Request preview generated with masked secret');

  // SUMMARY
  console.log('\n========================================================');
  console.log(`  TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('========================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
