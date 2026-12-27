import type { ShippingZone } from '../types';

export const CANONICAL_BD_DISTRICTS: readonly string[] = [
  'Bagerhat',
  'Bandarban',
  'Barguna',
  'Barishal',
  'Bhola',
  'Bogura',
  'Brahmanbaria',
  'Chandpur',
  'Chapainawabganj',
  'Chattogram',
  'Chuadanga',
  "Cox's Bazar",
  'Cumilla',
  'Dhaka',
  'Dinajpur',
  'Faridpur',
  'Feni',
  'Gaibandha',
  'Gazipur',
  'Gopalganj',
  'Habiganj',
  'Jamalpur',
  'Jashore',
  'Jhalokati',
  'Jhenaidah',
  'Joypurhat',
  'Khagrachhari',
  'Khulna',
  'Kishoreganj',
  'Kurigram',
  'Kushtia',
  'Lakshmipur',
  'Lalmonirhat',
  'Madaripur',
  'Magura',
  'Manikganj',
  'Meherpur',
  'Moulvibazar',
  'Munshiganj',
  'Mymensingh',
  'Naogaon',
  'Narail',
  'Narayanganj',
  'Narsingdi',
  'Natore',
  'Netrokona',
  'Nilphamari',
  'Noakhali',
  'Pabna',
  'Panchagarh',
  'Patuakhali',
  'Pirojpur',
  'Rajbari',
  'Rajshahi',
  'Rangamati',
  'Rangpur',
  'Satkhira',
  'Shariatpur',
  'Sherpur',
  'Sirajganj',
  'Sunamganj',
  'Sylhet',
  'Tangail',
  'Thakurgaon',
] as const;

const DISTRICT_ALIAS_MAP: Record<string, string> = {
  chapainawabganj: 'Chapainawabganj',
  nawabganj: 'Chapainawabganj',
  chittagong: 'Chattogram',
  comilla: 'Cumilla',
  bogra: 'Bogura',
  jessore: 'Jashore',
  barisal: 'Barishal',
  coxsbazar: "Cox's Bazar",
  dacca: 'Dhaka',
  dhakacity: 'Dhaka',
  jhalokathi: 'Jhalokati',
  netrakona: 'Netrokona',
  khagrachari: 'Khagrachhari',
  brahmanbaria: 'Brahmanbaria',
};

const CANONICAL_DISTRICT_LOWER_MAP = new Map<string, string>(
  CANONICAL_BD_DISTRICTS.map((d) => [d.toLowerCase(), d])
);

export function normalizeShippingDistrict(rawDistrict?: string | null): string {
  const trimmed = String(rawDistrict || '').trim();
  if (!trimmed) return '';
  const exact = CANONICAL_DISTRICT_LOWER_MAP.get(trimmed.toLowerCase());
  if (exact) return exact;

  const alphaKey = trimmed.toLowerCase().replace(/[^a-z]/g, '');
  if (DISTRICT_ALIAS_MAP[alphaKey]) {
    return DISTRICT_ALIAS_MAP[alphaKey];
  }
  return trimmed;
}

export function isCanonicalBdDistrict(district: string): boolean {
  return CANONICAL_DISTRICT_LOWER_MAP.has(String(district || '').trim().toLowerCase());
}

export function normalizeShippingZoneCode(rawCode?: string | null, fallbackName?: string | null): string {
  const source = String(rawCode || '').trim() || String(fallbackName || '').trim();
  const normalized = source
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 64);
  if (!normalized || !/^[a-z0-9]/.test(normalized)) {
    return '';
  }
  return normalized;
}

export function sortShippingZones(zones: ShippingZone[] | undefined | null): ShippingZone[] {
  if (!Array.isArray(zones)) return [];
  return [...zones].sort((a, b) => {
    const orderA = Number.isFinite(Number(a?.displayOrder)) ? Number(a.displayOrder) : 9999;
    const orderB = Number.isFinite(Number(b?.displayOrder)) ? Number(b.displayOrder) : 9999;
    if (orderA !== orderB) return orderA - orderB;
    const createdA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const createdB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (createdA !== createdB) return createdA - createdB;
    return String(a?.name || '').localeCompare(String(b?.name || ''));
  });
}

/**
 * Resolves the authoritative active shipping zone for checkout & server order verification.
 * Always evaluates active zones in deterministic `displayOrder ASC` order:
 * - When a district is provided:
 *   1. Exact district match (normalized for spelling aliases like Chapai Nawabganj / Chittagong)
 *   2. Catch-all zone (`districts.length === 0`)
 *   3. Canonical inside_dhaka / outside_dhaka fallback
 *   4. First active zone
 * - When only a locationHint is provided (e.g. Inside/Outside Dhaka pill rate lookup):
 *   1. Canonical inside_dhaka / outside_dhaka match
 *   2. Catch-all zone (`districts.length === 0`)
 *   3. First active zone
 */
export function resolveShippingZone(
  zones: ShippingZone[] | undefined | null,
  districtName?: string | null,
  locationHint?: string | null
): ShippingZone | null {
  const activeZones = sortShippingZones(zones).filter((z) => z && z.isActive !== false);
  if (activeZones.length === 0) return null;

  const cleanDistrict = normalizeShippingDistrict(districtName);
  const cleanDistrictLower = cleanDistrict.toLowerCase();

  if (cleanDistrictLower) {
    // 1. Exact district match in displayOrder sequence
    const exactMatch = activeZones.find(
      (z) =>
        Array.isArray(z.districts) &&
        z.districts.some((d) => normalizeShippingDistrict(d).toLowerCase() === cleanDistrictLower)
    );
    if (exactMatch) return exactMatch;

    // 2. Catch-all zone (empty districts array) applies to all unmatched districts
    const catchAllZone = activeZones.find(
      (z) => !Array.isArray(z.districts) || z.districts.length === 0
    );
    if (catchAllZone) return catchAllZone;
  }

  const isInsideDhaka =
    cleanDistrictLower === 'dhaka' ||
    String(locationHint || '').trim().toLowerCase().includes('inside');

  if (isInsideDhaka) {
    const insideZone = activeZones.find(
      (z) => z.code === 'inside_dhaka' || z.name.trim().toLowerCase() === 'inside dhaka'
    );
    if (insideZone) return insideZone;
  } else {
    const outsideZone = activeZones.find(
      (z) => z.code === 'outside_dhaka' || z.name.trim().toLowerCase() === 'outside dhaka'
    );
    if (outsideZone) return outsideZone;
  }

  const catchAllFallback = activeZones.find(
    (z) => !Array.isArray(z.districts) || z.districts.length === 0
  );
  if (catchAllFallback) return catchAllFallback;

  return activeZones[0] || null;
}

export interface ValidatedShippingZoneFields {
  name: string;
  code: string;
  rate: number;
  freeShippingThreshold: number;
  estimatedDeliveryDays: string;
  codAvailable: boolean;
  extraKgRate: number;
  districts: string[];
  isActive: boolean;
  displayOrder: number;
}

export interface ShippingZoneValidationResult {
  valid: boolean;
  status?: number;
  error?: string;
  data?: ValidatedShippingZoneFields;
}

export function sanitizeDistrictList(rawDistricts: unknown): string[] {
  if (!Array.isArray(rawDistricts)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawDistricts) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeShippingDistrict(item).slice(0, 80);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(normalized);
    if (cleaned.length >= 100) break;
  }
  return cleaned;
}

export function validateShippingZonePayload(
  rawBody: Record<string, any>,
  options: {
    existingZones: ShippingZone[];
    currentZone?: ShippingZone;
    defaultDisplayOrder?: number;
  }
): ShippingZoneValidationResult {
  const { existingZones, currentZone, defaultDisplayOrder = 1 } = options;

  const rawName = rawBody.name !== undefined ? String(rawBody.name || '').trim() : currentZone?.name || '';
  if (!rawName) {
    return { valid: false, status: 400, error: 'Shipping zone name is required.' };
  }
  if (rawName.length > 120) {
    return { valid: false, status: 400, error: 'Shipping zone name cannot exceed 120 characters.' };
  }

  const rawCodeInput =
    rawBody.code !== undefined
      ? String(rawBody.code || '').trim()
      : currentZone?.code || '';
  const code = normalizeShippingZoneCode(rawCodeInput, rawName);
  if (!code) {
    return {
      valid: false,
      status: 400,
      error: 'Zone code must contain at least one letter or digit (e.g. inside_dhaka).',
    };
  }

  const duplicateCodeZone = (existingZones || []).find(
    (z) =>
      z &&
      z.id !== currentZone?.id &&
      String(z.code || '').trim().toLowerCase() === code.toLowerCase()
  );
  if (duplicateCodeZone) {
    return {
      valid: false,
      status: 409,
      error: `Zone code "${code}" is already used by "${duplicateCodeZone.name}". Please choose a unique code.`,
    };
  }

  const rateVal =
    rawBody.rate !== undefined ? Number(rawBody.rate) : Number(currentZone?.rate ?? 0);
  if (!Number.isFinite(rateVal) || rateVal < 0 || rateVal > 1000000) {
    return {
      valid: false,
      status: 400,
      error: 'Delivery rate must be a valid number between 0 and 1,000,000.',
    };
  }

  const freeThresholdVal =
    rawBody.freeShippingThreshold !== undefined
      ? rawBody.freeShippingThreshold === '' || rawBody.freeShippingThreshold === null
        ? 0
        : Number(rawBody.freeShippingThreshold)
      : Number(currentZone?.freeShippingThreshold ?? 0);
  if (!Number.isFinite(freeThresholdVal) || freeThresholdVal < 0 || freeThresholdVal > 10000000) {
    return {
      valid: false,
      status: 400,
      error: 'Free shipping threshold must be a valid number between 0 and 10,000,000.',
    };
  }

  const extraKgVal =
    rawBody.extraKgRate !== undefined
      ? rawBody.extraKgRate === '' || rawBody.extraKgRate === null
        ? 0
        : Number(rawBody.extraKgRate)
      : Number(currentZone?.extraKgRate ?? 0);
  if (!Number.isFinite(extraKgVal) || extraKgVal < 0 || extraKgVal > 100000) {
    return {
      valid: false,
      status: 400,
      error: 'Extra kg rate must be a valid number between 0 and 100,000.',
    };
  }

  const rawDays =
    rawBody.estimatedDeliveryDays !== undefined
      ? String(rawBody.estimatedDeliveryDays || '').trim()
      : currentZone?.estimatedDeliveryDays || '1-3 Days';
  const estimatedDeliveryDays = (rawDays || '1-3 Days').slice(0, 60);

  const displayOrderVal =
    rawBody.displayOrder !== undefined
      ? Number(rawBody.displayOrder)
      : Number(currentZone?.displayOrder ?? defaultDisplayOrder);
  if (!Number.isFinite(displayOrderVal) || displayOrderVal < 0 || displayOrderVal > 10000) {
    return {
      valid: false,
      status: 400,
      error: 'Sort order must be a valid number between 0 and 10,000.',
    };
  }

  if (rawBody.districts !== undefined && !Array.isArray(rawBody.districts)) {
    return { valid: false, status: 400, error: 'Districts must be an array of district names.' };
  }
  const districts =
    rawBody.districts !== undefined
      ? sanitizeDistrictList(rawBody.districts)
      : sanitizeDistrictList(currentZone?.districts || []);

  const codAvailable =
    rawBody.codAvailable !== undefined
      ? Boolean(rawBody.codAvailable)
      : currentZone?.codAvailable !== false;

  const isActive =
    rawBody.isActive !== undefined
      ? Boolean(rawBody.isActive)
      : currentZone?.isActive !== false;

  return {
    valid: true,
    data: {
      name: rawName,
      code,
      rate: Math.round(rateVal * 100) / 100,
      freeShippingThreshold: Math.round(freeThresholdVal * 100) / 100,
      estimatedDeliveryDays,
      codAvailable,
      extraKgRate: Math.round(extraKgVal * 100) / 100,
      districts,
      isActive,
      displayOrder: Math.max(0, Math.round(displayOrderVal)),
    },
  };
}

export function sanitizeImportedShippingZones(rawZones: unknown): ShippingZone[] {
  if (!Array.isArray(rawZones)) return [];
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();
  const sanitized: ShippingZone[] = [];

  for (let i = 0; i < rawZones.length; i++) {
    const raw = rawZones[i] as any;
    if (!raw || typeof raw !== 'object') continue;
    const name = String(raw.name || '').trim().slice(0, 120);
    if (!name) continue;

    let code = normalizeShippingZoneCode(raw.code, name) || `zone_${i + 1}`;
    let suffix = 1;
    while (seenCodes.has(code)) {
      code = `${code.slice(0, 58)}_${suffix++}`;
    }
    seenCodes.add(code);

    let id = String(raw.id || `zone-${code}`).trim().slice(0, 80);
    if (!id || seenIds.has(id)) {
      id = `zone-${code}-${i + 1}`;
    }
    seenIds.add(id);

    const rate = Number(raw.rate);
    const freeShippingThreshold = Number(raw.freeShippingThreshold);
    const extraKgRate = Number(raw.extraKgRate);
    const displayOrder = Number(raw.displayOrder);

    sanitized.push({
      id,
      name,
      code,
      rate: Number.isFinite(rate) && rate >= 0 ? Math.min(1000000, rate) : 0,
      freeShippingThreshold:
        Number.isFinite(freeShippingThreshold) && freeShippingThreshold >= 0
          ? Math.min(10000000, freeShippingThreshold)
          : 0,
      estimatedDeliveryDays: String(raw.estimatedDeliveryDays || '1-3 Days').trim().slice(0, 60) || '1-3 Days',
      codAvailable: raw.codAvailable !== false,
      extraKgRate:
        Number.isFinite(extraKgRate) && extraKgRate >= 0 ? Math.min(100000, extraKgRate) : 0,
      districts: sanitizeDistrictList(raw.districts),
      isActive: raw.isActive !== false,
      displayOrder:
        Number.isFinite(displayOrder) && displayOrder >= 0
          ? Math.min(10000, Math.round(displayOrder))
          : i + 1,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    });
  }

  return sortShippingZones(sanitized);
}

/**
 * Finds districts in `candidateDistricts` that are already assigned to other active zones.
 */
export function findOverlappingActiveDistricts(
  allZones: ShippingZone[],
  candidateDistricts: string[],
  excludeZoneId?: string
): Map<string, string[]> {
  const conflicts = new Map<string, string[]>();
  const candidateSet = new Set(candidateDistricts.map((d) => normalizeShippingDistrict(d).toLowerCase()));
  if (candidateSet.size === 0) return conflicts;

  for (const z of allZones || []) {
    if (!z || z.isActive === false || z.id === excludeZoneId) continue;
    for (const d of z.districts || []) {
      const norm = normalizeShippingDistrict(d);
      const key = norm.toLowerCase();
      if (candidateSet.has(key)) {
        const list = conflicts.get(norm) || [];
        if (!list.includes(z.name)) {
          list.push(z.name);
        }
        conflicts.set(norm, list);
      }
    }
  }
  return conflicts;
}
