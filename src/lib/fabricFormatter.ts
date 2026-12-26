/**
 * Universal Fabric Display Name Formatter
 *
 * Formats fabric records according to the required standard:
 * "Brand Quality Shade /width"
 * e.g., "Arvind Concord 5111 /36\""
 */

function normalizeWidthSuffix(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  return clean.endsWith('"') ? clean : `${clean}"`;
}

function extractBaseAndWidth(raw: string): { base: string; widthStr: string } {
  const trimmed = raw.trim();
  // Match either legacy "(36")" or new "/36"" at the end
  const parenMatch = trimmed.match(/^(.*?)\s*\(([^)]+)\)$/);
  if (parenMatch) {
    return { base: parenMatch[1].trim(), widthStr: normalizeWidthSuffix(parenMatch[2]) };
  }
  const slashMatch = trimmed.match(/^(.*?)\s*\/(\d+(?:\.\d+)?\s*"?)$/);
  if (slashMatch) {
    return { base: slashMatch[1].trim(), widthStr: normalizeWidthSuffix(slashMatch[2]) };
  }
  return { base: trimmed, widthStr: '' };
}

function stripGarmentPrefix(base: string): string {
  if (base.includes(' - ')) {
    const parts = base.split(' - ').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return parts.slice(1).join(' ');
    }
  }
  return base;
}

export function formatFabricDisplayName(fabric: any): string {
  if (!fabric) return '';

  if (typeof fabric === 'string') {
    const extracted = extractBaseAndWidth(fabric);
    const base = stripGarmentPrefix(extracted.base);
    return extracted.widthStr ? `${base} /${extracted.widthStr}` : base;
  }

  const brand = (fabric.brand_name || fabric.brand || '').toString().trim();
  const quality = (fabric.quality || fabric.quality_name || '').toString().trim();
  const shade = (fabric.shade || fabric.colour || fabric.color || '').toString().trim();

  const brandQualityShade = [brand, quality, shade].filter(Boolean).join(' ');

  let baseText = '';
  if (brandQualityShade) {
    baseText = brandQualityShade;
  } else {
    const rawName = (fabric.name || fabric.item_name || fabric.code || 'Fabric').toString().trim();
    const extracted = extractBaseAndWidth(rawName);
    baseText = stripGarmentPrefix(extracted.base);
    if (extracted.widthStr) {
      return `${baseText} /${extracted.widthStr}`;
    }
  }

  const rawWidth = fabric.width !== null && fabric.width !== undefined ? String(fabric.width).trim() : '';
  if (rawWidth) {
    const cleanWidth = normalizeWidthSuffix(rawWidth);
    return `${baseText} /${cleanWidth}`;
  }

  return baseText;
}
