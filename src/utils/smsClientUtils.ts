/**
 * UniqDrop Client-Side SMS Helpers
 * Browser-safe helpers for BD phone validation, SMS parts calculation,
 * Bangla Unicode detection, and preset provider metadata.
 */

export interface BdPhoneValidationResult {
  isValid: boolean;
  rawInput: string;
  cleanDigits?: string;
  formattedLocal?: string; // 017XXXXXXXX
  formattedInternational?: string; // +88017XXXXXXXX
  formatted880?: string; // 88017XXXXXXXX
  operator?: 'Grameenphone' | 'Banglalink' | 'Robi' | 'Airtel' | 'Teletalk' | 'Unknown';
  errorMessage?: string;
}

export function validateAndFormatBdPhone(phone: string): BdPhoneValidationResult {
  const rawInput = phone || '';
  const digitsOnly = rawInput.replace(/\D/g, '');

  let national10Digits = '';
  if (digitsOnly.length === 11 && digitsOnly.startsWith('01')) {
    national10Digits = digitsOnly.slice(1);
  } else if (digitsOnly.length === 13 && digitsOnly.startsWith('8801')) {
    national10Digits = digitsOnly.slice(3);
  } else if (digitsOnly.length === 10 && digitsOnly.startsWith('1')) {
    national10Digits = digitsOnly;
  }

  if (!national10Digits || !/^1[3-9]\d{8}$/.test(national10Digits)) {
    return {
      isValid: false,
      rawInput,
      errorMessage: 'Invalid Bangladeshi mobile number. Format: 017XXXXXXXX or +88017XXXXXXXX',
    };
  }

  const prefix = national10Digits.slice(0, 2);
  let operator: BdPhoneValidationResult['operator'] = 'Unknown';
  if (prefix === '17' || prefix === '13') {
    operator = 'Grameenphone';
  } else if (prefix === '19' || prefix === '14') {
    operator = 'Banglalink';
  } else if (prefix === '18') {
    operator = 'Robi';
  } else if (prefix === '16') {
    operator = 'Airtel';
  } else if (prefix === '15') {
    operator = 'Teletalk';
  }

  return {
    isValid: true,
    rawInput,
    cleanDigits: `0${national10Digits}`,
    formattedLocal: `0${national10Digits}`,
    formattedInternational: `+880${national10Digits}`,
    formatted880: `880${national10Digits}`,
    operator,
  };
}

export function isUnicodeBangla(text: string): boolean {
  if (!text) return false;
  // Sync with server smsService.ts: Bangla script block or any non-ASCII/non-GSM-7 char (e.g. ৳, emojis)
  return /[\u0980-\u09FF]/.test(text) || /[^\x20-\x7E\r\n]/.test(text);
}

export interface SmsLengthInfo {
  charCount: number;
  parts: number;
  isUnicode: boolean;
  maxPerSinglePart: number;
  maxPerMultiPart: number;
  remainingInPart: number;
}

export function getSmsLengthInfo(text: string): SmsLengthInfo {
  const isUnicode = isUnicodeBangla(text);
  const charCount = text ? text.length : 0;

  if (isUnicode) {
    const maxPerSinglePart = 70;
    const maxPerMultiPart = 67;
    const parts = charCount <= maxPerSinglePart ? 1 : Math.ceil(charCount / maxPerMultiPart);
    const capacity = parts === 1 ? maxPerSinglePart : parts * maxPerMultiPart;
    const remainingInPart = Math.max(0, capacity - charCount);
    return {
      charCount,
      parts,
      isUnicode: true,
      maxPerSinglePart,
      maxPerMultiPart,
      remainingInPart,
    };
  }

  const maxPerSinglePart = 160;
  const maxPerMultiPart = 153;
  const parts = charCount <= maxPerSinglePart ? 1 : Math.ceil(charCount / maxPerMultiPart);
  const capacity = parts === 1 ? maxPerSinglePart : parts * maxPerMultiPart;
  const remainingInPart = Math.max(0, capacity - charCount);
  return {
    charCount,
    parts,
    isUnicode: false,
    maxPerSinglePart,
    maxPerMultiPart,
    remainingInPart,
  };
}

export interface ProviderPreset {
  id: string;
  name: string;
  defaultEndpoint: string;
  httpMethod: 'GET' | 'POST';
  bodyType: 'form' | 'json' | 'url-params';
  authType: 'param' | 'bearer' | 'basic' | 'header';
  apiKeyParam: string;
  senderIdParam: string;
  phoneParam: string;
  messageParam: string;
  unicodeParam?: string;
  phoneFormat: '8801' | '01' | '+8801';
  successCondition: {
    type: 'http_2xx' | 'text_contains' | 'json_field';
    expectedText?: string;
    jsonField?: string;
    expectedValue?: string;
  };
  notes: string;
}

export const SMS_PROVIDER_PRESETS: Record<string, ProviderPreset> = {
  BulkSMSBD: {
    id: 'BulkSMSBD',
    name: 'BulkSMSBD (Recommended)',
    defaultEndpoint: 'https://bulksmsbd.net/api/smsapi',
    httpMethod: 'POST',
    bodyType: 'form',
    authType: 'param',
    apiKeyParam: 'api_key',
    senderIdParam: 'senderid',
    phoneParam: 'number',
    messageParam: 'message',
    phoneFormat: '8801',
    successCondition: {
      type: 'json_field',
      jsonField: 'response_code',
      expectedValue: '202',
    },
    notes: 'Standard Bangladeshi SMS gateway. Sends across all operators. Supports English (160) and Bangla Unicode (70).',
  },
  Greenweb: {
    id: 'Greenweb',
    name: 'Greenweb BD',
    defaultEndpoint: 'https://api.greenweb.com.bd/api.php',
    httpMethod: 'POST',
    bodyType: 'form',
    authType: 'param',
    apiKeyParam: 'token',
    senderIdParam: 'senderid',
    phoneParam: 'to',
    messageParam: 'message',
    phoneFormat: '01',
    successCondition: {
      type: 'text_contains',
      expectedText: 'Ok',
    },
    notes: 'Greenweb Gateway. Requires token, to, message parameters.',
  },
  AlphaNet: {
    id: 'AlphaNet',
    name: 'Alpha Net SMS',
    defaultEndpoint: 'https://api.smsnet24.com/api/v3/sms/send',
    httpMethod: 'POST',
    bodyType: 'json',
    authType: 'bearer',
    apiKeyParam: 'api_key',
    senderIdParam: 'sender_id',
    phoneParam: 'recipient',
    messageParam: 'message',
    phoneFormat: '8801',
    successCondition: {
      type: 'http_2xx',
    },
    notes: 'Alpha Net V3 JSON API with Bearer token authentication.',
  },
  Onnorokom: {
    id: 'Onnorokom',
    name: 'Onnorokom SMS',
    defaultEndpoint: 'https://api2.onnorokomsms.com/HttpSendSms.ashx',
    httpMethod: 'GET',
    bodyType: 'form',
    authType: 'param',
    apiKeyParam: 'apiKey',
    senderIdParam: 'maskName',
    phoneParam: 'number',
    messageParam: 'smsText',
    phoneFormat: '01',
    successCondition: {
      type: 'text_contains',
      expectedText: '1900',
    },
    notes: 'Onnorokom SMS HTTP GET/POST interface. Pass type=TEXT or type=UCS for Bangla.',
  },
  Custom: {
    id: 'Custom',
    name: 'Custom REST / HTTP Gateway',
    defaultEndpoint: 'https://your-custom-sms-provider.com/api/send',
    httpMethod: 'POST',
    bodyType: 'form',
    authType: 'param',
    apiKeyParam: 'api_key',
    senderIdParam: 'sender_id',
    phoneParam: 'phone',
    messageParam: 'message',
    phoneFormat: '8801',
    successCondition: {
      type: 'http_2xx',
    },
    notes: 'Configure any third-party SMS provider with flexible payload mapping and authentication.',
  },
};
