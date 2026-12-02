/**
 * Sizing Utility: Dual-Measurement Composite Sizing for Readymade Products (Frontend)
 *
 * In readymade apparel:
 *   - Shirts, T-Shirts, Blazers: Primary = Chest, Secondary = Length (e.g. '38 × 28')
 *   - Pants, Trousers:           Primary = Waist, Secondary = Length (e.g. '32 × 40')
 *   - Skirts:                    Primary = Waist, Secondary = Length (e.g. '28 × 22')
 *   - Accessories:               Single size or 'Free Size'
 */

export interface DimensionConfig {
  key: string;
  label: string;
  unit: string;
  defaultOptions: string[];
}

export interface GarmentDimensionConfig {
  isDual: boolean;
  category: 'top_wear' | 'bottom_wear' | 'skirt' | 'accessory';
  dim1: DimensionConfig;
  dim2: DimensionConfig | null;
  formatTemplate: string;
  fallback: string;
}

export interface DualSizeInfo {
  dim1: string;
  dim2: string | null;
  isDual: boolean;
  formatted: string;
  canonicalKey: string;
  raw: string;
}

export const DEFAULT_TOP_CHESTS = ['28', '30', '32', '34', '36', '38', '40', '42', '44', '46', '48', '50'];
export const DEFAULT_TOP_LENGTHS = ['24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34'];

export const DEFAULT_PANTS_WAISTS = ['24', '26', '28', '30', '32', '34', '36', '38', '40', '42', '44', '46', '48'];
export const DEFAULT_PANTS_LENGTHS = ['30', '32', '34', '36', '38', '40', '42', '44'];

export const DEFAULT_SKIRT_WAISTS = ['22', '24', '26', '28', '30', '32', '34', '36', '38'];
export const DEFAULT_SKIRT_LENGTHS = ['18', '20', '22', '24', '26', '28'];

/**
 * Determine the dual-measurement configuration for a garment item or product type
 */
export function getGarmentDimensions(itemOrCategory?: string | null): GarmentDimensionConfig {
  const text = String(itemOrCategory || '').toLowerCase().trim();

  // Bottom wear: Pants / Trousers / Shorts
  if (text.includes('pant') || text.includes('trouser') || text.includes('bottom') || text === '11') {
    return {
      isDual: true,
      category: 'bottom_wear',
      dim1: { key: 'waist', label: 'Waist', unit: 'in', defaultOptions: DEFAULT_PANTS_WAISTS },
      dim2: { key: 'length', label: 'Pant Length', unit: 'in', defaultOptions: DEFAULT_PANTS_LENGTHS },
      formatTemplate: '{dim1} × {dim2}',
      fallback: '32 × 40',
    };
  }

  // Bottom wear: Skirt
  if (text.includes('skirt') || text === '5') {
    return {
      isDual: true,
      category: 'skirt',
      dim1: { key: 'waist', label: 'Waist', unit: 'in', defaultOptions: DEFAULT_SKIRT_WAISTS },
      dim2: { key: 'length', label: 'Skirt Length', unit: 'in', defaultOptions: DEFAULT_SKIRT_LENGTHS },
      formatTemplate: '{dim1} × {dim2}',
      fallback: '28 × 22',
    };
  }

  // Top wear: Shirt, T-Shirt, Blazer, Kurta, Coat
  if (
    text.includes('shirt') ||
    text.includes('blazer') ||
    text.includes('top') ||
    text.includes('kurta') ||
    text.includes('coat') ||
    text === '1' ||
    text === '3' ||
    text === '4'
  ) {
    return {
      isDual: true,
      category: 'top_wear',
      dim1: { key: 'chest', label: 'Chest', unit: 'in', defaultOptions: DEFAULT_TOP_CHESTS },
      dim2: { key: 'length', label: 'Shirt / Top Length', unit: 'in', defaultOptions: DEFAULT_TOP_LENGTHS },
      formatTemplate: '{dim1} × {dim2}',
      fallback: '38 × 28',
    };
  }

  // Default / Accessories
  return {
    isDual: false,
    category: 'accessory',
    dim1: { key: 'size', label: 'Size', unit: '', defaultOptions: ['Free Size'] },
    dim2: null,
    formatTemplate: '{dim1}',
    fallback: 'Free Size',
  };
}

/**
 * Format dual dimensions into the canonical human-readable display string
 * e.g. (38, 28) -> "38 L28"
 */
export function formatDualSize(dim1?: string | number | null, dim2?: string | number | null): string {
  if (!dim1 && !dim2) return 'Free Size';
  if (!dim2) return String(dim1).trim();
  const d1 = String(dim1).trim();
  const d2 = String(dim2).trim();
  return `${d1} L${d2}`;
}

/**
 * Parse any size string (e.g. "38 L28", "38 × 28", "38x28", "38-28", "38/28", "Free Size")
 * into normalized components
 */
export function parseDualSize(sizeStr?: string | null): DualSizeInfo {
  if (!sizeStr || typeof sizeStr !== 'string') {
    return { dim1: 'Free Size', dim2: null, isDual: false, formatted: 'Free Size', canonicalKey: 'FREE_SIZE', raw: '' };
  }

  const raw = sizeStr.trim();
  // Match dual size patterns: "38 L28", "38 × 28", "38x28", "38*28", "38/28", "38 - 28"
  const dualMatch = raw.match(/^([0-9]+(?:\.[0-9]+)?)\s*(?:[×xX*\/\-]|by|L)\s*([0-9]+(?:\.[0-9]+)?)$/i);
  if (dualMatch) {
    const dim1 = dualMatch[1];
    const dim2 = dualMatch[2];
    return {
      dim1,
      dim2,
      isDual: true,
      formatted: `${dim1} L${dim2}`,
      canonicalKey: `${dim1}x${dim2}`,
      raw,
    };
  }

  // Handle standard label prefixes e.g. "Chest 38 / Length 28"
  const verboseMatch = raw.match(/(?:chest|waist)\s*:\s*([0-9]+).*?(?:length|len)\s*:\s*([0-9]+)/i);
  if (verboseMatch) {
    const dim1 = verboseMatch[1];
    const dim2 = verboseMatch[2];
    return {
      dim1,
      dim2,
      isDual: true,
      formatted: `${dim1} L${dim2}`,
      canonicalKey: `${dim1}x${dim2}`,
      raw,
    };
  }

  // Single scalar size (e.g. "38", "M", "Free Size")
  return {
    dim1: raw,
    dim2: null,
    isDual: false,
    formatted: raw,
    canonicalKey: raw.toUpperCase().replace(/\s+/g, '_'),
    raw,
  };
}

/**
 * Normalize any size representation to standard "38 × 28" display
 */
export function normalizeSize(sizeStr?: string | null): string {
  const parsed = parseDualSize(sizeStr);
  return parsed.formatted;
}

/**
 * Check if a product or item type uses dual measurements
 */
export function isDualMeasurementItem(itemOrCategory?: string | null): boolean {
  return getGarmentDimensions(itemOrCategory).isDual;
}

/**
 * Suggest a dual-measurement size given measured dynamic data and garment type
 */
export function suggestDualSize(
  arg1: any,
  arg2?: any,
  options?: { allowance?: number }
): string {
  let garmentType: string | undefined;
  let measurements: Record<string, any> = {};

  if (typeof arg1 === 'string' || arg1 === null || arg1 === undefined) {
    garmentType = arg1;
    measurements = arg2 || {};
  } else {
    measurements = arg1 || {};
    garmentType = arg2;
  }

  const config = getGarmentDimensions(garmentType);
  if (!config.isDual || !config.dim2) return config.fallback;

  const lookup: Record<string, number> = {};
  Object.keys(measurements || {}).forEach((k) => {
    lookup[k.toLowerCase().trim()] = parseFloat(measurements[k]);
  });

  const d1Key = config.dim1.key;
  const d2Key = config.dim2.key;

  const rawD1 = lookup[d1Key] || lookup[config.dim1.label.toLowerCase()] || null;
  const rawD2 = lookup[d2Key] || lookup['length'] || lookup['garment length'] || lookup['pant length'] || null;

  if (!rawD1 && !rawD2) return config.fallback;

  const allowance = parseFloat(String(options?.allowance || 0)) || (d1Key === 'chest' ? 2 : 1);
  const targetD1 = rawD1 ? rawD1 + allowance : null;
  const targetD2 = rawD2 ? rawD2 : null;

  const snapNearest = (target: number | null, availableOptions: string[]) => {
    if (!target) return availableOptions[Math.floor(availableOptions.length / 2)];
    let best = availableOptions[0];
    let minDiff = Math.abs(parseFloat(best) - target);
    for (const opt of availableOptions) {
      const diff = Math.abs(parseFloat(opt) - target);
      if (diff < minDiff) {
        minDiff = diff;
        best = opt;
      }
    }
    return best;
  };

  const bestD1 = targetD1 ? snapNearest(targetD1, config.dim1.defaultOptions) : config.dim1.defaultOptions[4];
  const bestD2 = targetD2 ? snapNearest(targetD2, config.dim2.defaultOptions) : config.dim2.defaultOptions[4];

  return formatDualSize(bestD1, bestD2);
}

/**
 * Generate standard size matrix grid for a product or category
 */
export function generateDefaultSizeMatrix(garmentType?: string | null): { size: string; dim1: string; dim2: string | null }[] {
  const config = getGarmentDimensions(garmentType);
  if (!config.isDual || !config.dim2) {
    return [{ size: 'Free Size', dim1: 'Free Size', dim2: null }];
  }

  const combinations: { size: string; dim1: string; dim2: string }[] = [];
  config.dim1.defaultOptions.forEach((d1) => {
    config.dim2?.defaultOptions.forEach((d2) => {
      combinations.push({
        size: formatDualSize(d1, d2),
        dim1: d1,
        dim2: d2,
      });
    });
  });
  return combinations;
}
