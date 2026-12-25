import type { ItemKind, ManualItem, SeparateFabricItem } from '../page';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { normalizeSize } from '@/lib/sizing';

export type ExtraChargeType = 'freight' | 'handling' | 'discount';

export interface ExtraCharge {
  charge_type?: ExtraChargeType;
  label: string;
  quantity: string;
  rate: string;
  type?: 'product' | 'service';
}

export const EXTRA_CHARGE_OPTIONS: Array<{ value: ExtraChargeType; label: string; defaultName: string }> = [
  { value: 'freight', label: 'Freight (+)', defaultName: 'Freight' },
  { value: 'handling', label: 'Handling Charges (+)', defaultName: 'Handling Charges' },
  { value: 'discount', label: 'Discount (-)', defaultName: 'Discount' },
];

export const resolveExtraChargeType = (ec: Partial<ExtraCharge>): ExtraChargeType => {
  if (ec.charge_type === 'freight' || ec.charge_type === 'handling' || ec.charge_type === 'discount') {
    return ec.charge_type;
  }
  const lbl = String(ec.label || '').toLowerCase();
  if (lbl.includes('discount')) return 'discount';
  if (lbl.includes('handling')) return 'handling';
  return 'freight';
};

export const splitExtraCharges = (extraCharges: ExtraCharge[] = []) => {
  let positiveTotal = 0;
  let discountTotal = 0;
  for (const ec of extraCharges) {
    const q = Math.abs(parseFloat(ec.quantity || '1') || 0);
    const r = Math.abs(parseFloat(ec.rate || '0') || 0);
    const amt = q * r;
    if (amt <= 0) continue;
    if (resolveExtraChargeType(ec) === 'discount') {
      discountTotal += amt;
    } else {
      positiveTotal += amt;
    }
  }
  return {
    positiveTotal: Math.round(positiveTotal * 100) / 100,
    discountTotal: Math.round(discountTotal * 100) / 100,
  };
};

export const allocateProportionalDiscounts = (
  lineBases: number[],
  totalDiscount: number
): number[] => {
  const totalBase = lineBases.reduce((s, b) => s + Math.max(0, b), 0);
  if (totalBase <= 0 || totalDiscount <= 0) return lineBases.map(() => 0);

  const cappedDiscount = Math.min(totalDiscount, totalBase);
  const discounts = lineBases.map((b) => {
    const safeB = Math.max(0, b);
    return Math.round(((cappedDiscount * safeB) / totalBase) * 100) / 100;
  });

  const sumDisc = Math.round(discounts.reduce((s, d) => s + d, 0) * 100) / 100;
  const diff = Math.round((cappedDiscount - sumDisc) * 100) / 100;
  if (Math.abs(diff) > 0 && lineBases.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < lineBases.length; i++) {
      if (lineBases[i] > lineBases[maxIdx]) maxIdx = i;
    }
    discounts[maxIdx] = Math.max(0, Math.round((discounts[maxIdx] + diff) * 100) / 100);
  }
  return discounts;
};

// Resolve a line's kind. Older quotations have no item_kind, so infer it
// from the saved size_breakdown flags or the legacy quotation type.
type KindSource = {
  item_kind?: ItemKind;
  size_breakdown?: { is_separate_fabric?: boolean; is_set_fabric?: boolean; is_accessory?: boolean; item_kind?: ItemKind; is_custom?: boolean } | null;
} | null | undefined;

// Unique-enough local id for new rows (kept out of components so it is not called during render)
export const newLocalId = () => Date.now() + Math.random();

export const getItemKind = (item: KindSource, legacyQuotationType?: string): ItemKind => {
  if (item?.item_kind) return item.item_kind;
  const sb = item?.size_breakdown || {};
  if (sb.item_kind) return sb.item_kind;
  if ((sb as any).is_set_fabric) return 'SET_FABRIC';
  if ((sb as any).is_custom || (item as any)?.is_custom) return 'CUSTOM';
  if (sb.is_separate_fabric) return 'FABRIC';
  if (sb.is_accessory) return 'ACCESSORY';
  const t = (legacyQuotationType || '').toUpperCase();
  if (t === 'CUSTOM') return 'CUSTOM';
  if (t.startsWith('ACCESSOR')) return 'ACCESSORY';
  // Legacy trade readymades / price-based types are categorised under accessories now
  if (t === 'READYMADE' || t === 'READYMADE_SET' || t === 'MANUAL') return 'ACCESSORY';
  return 'READYMADE';
};

export const ITEM_KIND_LABELS: Record<ItemKind, string> = {
  READYMADE: 'Readymade',
  FABRIC: 'Fabric',
  SET_FABRIC: 'Set Fabric',
  ACCESSORY: 'Accessory',
  CUSTOM: 'Custom',
};

export type NormalizedBrandTier = 'BRANDED' | 'SEMI_BRANDED' | 'NON_BRANDED';

export const BRAND_TIER_LABELS: Record<NormalizedBrandTier, string> = {
  BRANDED: 'Branded',
  SEMI_BRANDED: 'Semi-Brand',
  NON_BRANDED: 'Non-Brand',
};

export const normalizeBrandTier = (raw?: string | null): NormalizedBrandTier => {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'NON_BRANDED';
  if (s.includes('semi')) return 'SEMI_BRANDED';
  if (s.includes('brand') && !s.includes('non')) return 'BRANDED';
  return 'NON_BRANDED';
};

export const KIND_BADGE: Record<ItemKind, string> = {
  CUSTOM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  READYMADE: 'bg-[#FFF1F1] text-[#C82A2B] border-[#C82A2B]/20',
  FABRIC: 'bg-sky-50 text-sky-700 border-sky-200',
  SET_FABRIC: 'bg-violet-50 text-violet-700 border-violet-200',
  ACCESSORY: 'bg-amber-50 text-amber-700 border-amber-200',
};

export interface LineDisplayView {
  title: string;
  subtitle?: string;
  subtitleLines?: string[];
  kind: ItemKind;
}

export const getLineDisplayView = (
  item: ManualItem,
  allProducts: any[] = [],
  fabricsList: any[] = [],
  masterItems: any[] = []
): LineDisplayView => {
  const kind = getItemKind(item);
  const bits: string[] = [];
  if (kind === 'CUSTOM') {
    const title = item.name || item.product_name || 'Custom Item';
    if (item.department_name) bits.push(item.department_name);
    return { title, subtitle: bits.length > 0 ? bits.join(' · ') : undefined, kind };
  }
  if (kind === 'FABRIC') {
    const fabric = fabricsList.find((f: any) => String(f.id) === String(item.fabric_id));
    bits.push('Rate per meter');
    if (item.department_name) bits.push(item.department_name);
    return { title: formatFabricDisplayName(fabric) || 'Fabric', subtitle: bits.join(' · '), kind };
  }
  if (kind === 'SET_FABRIC') {
    const sf = item.size_breakdown?.set_fabric || {};
    const comps: any[] = Array.isArray(sf.components) ? sf.components : [];
    const title = item.name || item.product_name || 'Set Fabric';
    if (comps.length > 0) {
      const compSummary = comps
        .map((c) => `${c.pieces_per_set || 1}× ${c.product_name || c.art_number || 'Item'}`)
        .join(' + ');
      bits.push(compSummary);
    }
    const perSetM = Number(sf.meters_per_set || 0);
    const totalM = Number(sf.total_meters || 0);
    if (perSetM > 0) bits.push(`${perSetM.toFixed(2)}m/set`);
    if (totalM > 0) bits.push(`${totalM.toFixed(2)}m total`);
    if (item.department_name) bits.push(item.department_name);
    return { title, subtitle: bits.length > 0 ? bits.join(' · ') : 'Unstitched fabric set', kind };
  }
  const prod = (allProducts || []).find((p: any) => String(p.id) === String(item.product_id));
  const lineProduct = prod ? { ...prod, ...item, gender: item.gender || prod.gender } : item;
  const title = formatProductDisplayName(lineProduct, masterItems)
    || item.product_name || item.name || item.size_breakdown?.product_name
    || (kind === 'ACCESSORY' ? 'Accessory' : 'Readymade item');
  if (kind === 'READYMADE') {
    const mainFabric = fabricsList.find((f: any) => String(f.id) === String(item.fabric_id));
    const mainFabricLabel = mainFabric ? formatFabricDisplayName(mainFabric) : '';

    const attList: string[] = [];
    if (item.attachment_fabric1_id) {
      const f1 = fabricsList.find((f: any) => String(f.id) === String(item.attachment_fabric1_id));
      const n1 = f1 ? formatFabricDisplayName(f1) : '';
      if (n1) attList.push(n1);
    }
    if (item.attachment_fabric2_id) {
      const f2 = fabricsList.find((f: any) => String(f.id) === String(item.attachment_fabric2_id));
      const n2 = f2 ? formatFabricDisplayName(f2) : '';
      if (n2) attList.push(n2);
    }
    if (Array.isArray(item.extra_attachment_fabrics)) {
      item.extra_attachment_fabrics.forEach((ef: any) => {
        if (!ef?.fabric_id) return;
        const fx = fabricsList.find((f: any) => String(f.id) === String(ef.fabric_id));
        const nx = fx ? formatFabricDisplayName(fx) : '';
        if (nx) attList.push(nx);
      });
    }
    const descriptionLabel = String(
      item.description || item.size_breakdown?.description || prod?.description || ''
    ).replace(/\s*[\r\n]+\s*/g, ' ').trim();

    const subtitleLines: string[] = [];
    if (mainFabricLabel) subtitleLines.push(`Fabric (M): ${mainFabricLabel}`);
    attList.forEach((attName, aIdx) => {
      subtitleLines.push(`Fabric (A${aIdx + 1}): ${attName}`);
    });
    if (descriptionLabel) subtitleLines.push(descriptionLabel);

    if (subtitleLines.length > 0) {
      return {
        title,
        subtitle: subtitleLines.join(' · '),
        subtitleLines,
        kind,
      };
    }
  }
  const art = item.art_number || prod?.art_number;
  if (art) bits.push(`ART ${art}`);
  if (item.size_breakdown?.selected_size) bits.push(`Size ${normalizeSize(item.size_breakdown.selected_size)}`);
  if (item.gender && !title.toLowerCase().includes(item.gender.toLowerCase())) {
    bits.push(item.gender);
  }
  if (item.department_name) bits.push(item.department_name);
  return { title, subtitle: bits.length > 0 ? bits.join(' · ') : undefined, kind };
};

export const parseQty = (item: Partial<ManualItem>) =>
  getItemKind(item) === 'FABRIC' ? (parseFloat(item.quantity || '') || 0) : (parseInt(item.quantity || '') || 0);

export const lineAmount = (item: Partial<ManualItem>) => parseQty(item) * (parseFloat(item.price || '') || 0);

export const getLineTaxPercent = (
  item: Partial<ManualItem>,
  allProducts: any[] = [],
  fabricsList: any[] = [],
  hsnList: any[] = []
): number => {
  if (item.tax_percent !== undefined && item.tax_percent !== '') {
    const p = parseFloat(item.tax_percent);
    if (!isNaN(p)) return p;
  }
  const kind = getItemKind(item);
  let hsn = item.hsn_code;
  if (!hsn) {
    if (kind === 'READYMADE' || kind === 'ACCESSORY') {
      const prod = allProducts.find((p: any) => String(p.id) === String(item.product_id));
      if (prod?.hsn_code) hsn = prod.hsn_code;
    } else if (kind === 'FABRIC') {
      const fab = fabricsList.find((f: any) => String(f.id) === String(item.fabric_id));
      if (fab?.hsn_code) hsn = fab.hsn_code;
    } else if (kind === 'SET_FABRIC') {
      const firstCompFabId = item.size_breakdown?.set_fabric?.components?.[0]?.fabric_id || item.fabric_id;
      const fab = fabricsList.find((f: any) => String(f.id) === String(firstCompFabId));
      if (fab?.hsn_code) hsn = fab.hsn_code;
    }
  }
  if (hsn && hsnList && hsnList.length > 0) {
    const matched = hsnList.find((h: any) => String(h.hsn_code).trim() === String(hsn).trim());
    if (matched && matched.tax_percentage !== undefined) {
      return parseFloat(matched.tax_percentage) || 0;
    }
  }
  return 5;
};

export const lineTaxAmount = (
  item: Partial<ManualItem>,
  taxPercent?: number
): number => {
  const base = lineAmount(item);
  const pct = taxPercent !== undefined ? taxPercent : (parseFloat(item.tax_percent || '5') || 0);
  return Math.round(base * (pct / 100) * 100) / 100;
};

export const createBlankLine = (kind: ItemKind): ManualItem => ({
  id: newLocalId(),
  item_kind: kind,
  product_type_id: '', product_id: '',
  product_name: '', name: '',
  fabric_id: '', main_fabric_meters: '', main_fabric_rate: '', main_fabric_sam: '',
  attachment_fabric1_id: '', attachment_fabric1_meters: '', attachment_fabric1_rate: '', attachment_fabric1_sam: '',
  attachment_fabric2_id: '', attachment_fabric2_meters: '', attachment_fabric2_rate: '', attachment_fabric2_sam: '',
  show_att_fabric1: false,
  show_att_fabric2: false,
  extra_attachment_fabrics: [],
  button_id: '', button_count: '', thread_id: '', thread_count: '',
  trims: [],
  sam_value: '', design_number: '',
  quantity: '1',
  price: '',
  tax_percent: '5',
  qty_mode: 'direct_products', // all kinds start on "No. of Products"; Members & Sets is opt-in
  no_of_members: '1',
  no_of_sets: '2',
  gender: '',
  size_breakdown: kind === 'ACCESSORY' ? { is_accessory: true } : (kind === 'CUSTOM' ? { is_custom: true, is_manual: true } : {}),
});

// Fabric lines expressed in the legacy "separate fabric" shape used by steps 3/5 and the payload.
export const toSeparateFabrics = (lines: ManualItem[]): SeparateFabricItem[] =>
  lines
    .filter(l => getItemKind(l) === 'FABRIC')
    .map(l => {
      const m = parseFloat(String(l.quantity || '0')) || 0;
      const r = parseFloat(String(l.price || '0')) || 0;
      const initR = parseFloat(String(l.initial_main_fabric_rate ?? l.main_fabric_rate ?? l.price ?? '0')) || r;
      const finalTotal = l.main_fabric_cost !== undefined && l.main_fabric_cost !== ''
        ? parseFloat(String(l.main_fabric_cost))
        : (m * r);
      const initTotal = m * initR;
      return {
        id: l.id,
        fabric_id: l.fabric_id,
        meters: l.quantity,
        rate: l.price,
        brand_tier: l.brand_tier,
        sam: l.main_fabric_sam || '',
        initial_sam: l.initial_main_fabric_sam || l.main_fabric_sam || '',
        initial_rate: String(initR),
        total: finalTotal.toFixed(2),
        initial_total: initTotal.toFixed(2),
      };
    });

export const fabricLineFromSeparate = (sf: SeparateFabricItem): ManualItem => ({
  ...createBlankLine('FABRIC'),
  id: sf.id || Date.now() + Math.random(),
  fabric_id: String(sf.fabric_id || ''),
  quantity: String(sf.meters || ''),
  price: String(sf.rate || ''),
  brand_tier: sf.brand_tier || '',
  main_fabric_sam: String(sf.sam || ''),
  initial_main_fabric_sam: String(sf.initial_sam || sf.sam || ''),
  main_fabric_rate: String(sf.rate || ''),
  initial_main_fabric_rate: String(sf.initial_rate || sf.rate || ''),
  main_fabric_cost: sf.total !== undefined ? String(sf.total) : undefined,
  initial_main_fabric_cost: sf.initial_total !== undefined ? String(sf.initial_total) : undefined,
  rate_manual: true,
  size_breakdown: {
    is_separate_fabric: true,
    brand_tier: sf.brand_tier || '',
    main_fabric_sam: sf.sam ? Number(sf.sam) : null,
    initial_main_fabric_sam: sf.initial_sam ? Number(sf.initial_sam) : (sf.sam ? Number(sf.sam) : null),
    initial_main_fabric_rate: sf.initial_rate ? Number(sf.initial_rate) : (sf.rate ? Number(sf.rate) : null),
    initial_main_fabric_cost: sf.initial_total ? Number(sf.initial_total) : null,
  },
});

// Validation used both by the item modal (Save button) and the wizard (Next button)
export const getLineError = (item: ManualItem): string | null => {
  const kind = getItemKind(item);
  const qty = parseQty(item);
  if (kind === 'CUSTOM') {
    if (!item.name?.trim() && !item.product_name?.trim()) return 'Enter item name';
    if (!(qty > 0)) return 'Enter quantity';
  } else if (kind === 'FABRIC') {
    if (!item.fabric_id) return 'Select a fabric';
    if (!(qty > 0)) return 'Enter meters';
  } else if (kind === 'SET_FABRIC') {
    const comps: any[] = item.size_breakdown?.set_fabric?.components || [];
    if (comps.length === 0) return 'Add at least one Readymade / Art No component';
    const invalidComp = comps.find((c) => !c.product_id || !c.fabric_id || !(parseFloat(String(c.meters_per_piece || 0)) > 0));
    if (invalidComp) return 'Select Art No, fabric & meters for every component';
    if (!(qty > 0)) return 'Enter number of sets / persons';
  } else if (kind === 'ACCESSORY') {
    if (!item.product_id) return 'Select an accessory';
    if (!(qty > 0)) return 'Enter quantity';
  } else {
    if (!item.product_type_id && !item.selected_item_key && !item.product_id) return 'Select an item';
    if (!item.product_id) return 'Select a specification';
    // Fabrics and trims are only selected when the user chooses; if selected, validate meters
    if (item.fabric_id && !(parseFloat(item.main_fabric_meters) > 0)) return 'Enter main fabric meters';
    if (!(qty > 0)) return 'Enter quantity';
  }
  if (item.price === '' || isNaN(parseFloat(item.price)) || parseFloat(item.price) < 0) return 'Enter a valid rate';
  return null;
};

/**
 * Format product name according to the rule:
 * Format: [Item] [Specification] [Gender] (e.g. "Shirt Half Sleeve Male", "Trouser Flat Front Boys")
 * There is no arbitrary product name for an art number.
 */
export const formatProductDisplayName = (
  prod: { name?: string; product_name?: string; art_number?: string; gender?: string; item_id?: any; specification_id?: any } | null | undefined,
  dressesList?: any[]
): string => {
  if (!prod) return '';

  // Only in-house manufactured readymades use the [Gender] [Item] [Specification] naming rule.
  // Accessories, trade readymades, fabrics, and custom quotation items preserve their assigned names.
  const rawArt = (prod.art_number || '').toUpperCase();
  const accPrefixes = ['TIE-', 'BLT-', 'SCK-', 'BDG-', 'CAP-', 'SCF-', 'EPL-', 'LNY-', 'BOW-', 'PKS-', 'CRST-', 'ACC-'];
  if (
    accPrefixes.some(pref => rawArt.startsWith(pref)) ||
    (prod as any).category === 'accessories' ||
    (prod as any).category === 'trade_readymade' ||
    (prod as any).category === 'readymade_trade' ||
    (prod as any).item_kind === 'ACCESSORY' ||
    (prod as any).item_kind === 'FABRIC' ||
    (prod as any).item_kind === 'CUSTOM' ||
    (prod as any).is_custom ||
    (prod as any).is_accessory ||
    (prod as any).size_breakdown?.is_accessory ||
    (prod as any).size_breakdown?.is_separate_fabric ||
    (prod as any).size_breakdown?.is_custom
  ) {
    return prod.product_name || prod.name || '';
  }

  const art = prod.art_number || '';
  if (art && art.includes('-')) {
    const parts = art.split('-');
    if (parts.length >= 2) {
      const rawItem = parts[0];
      const middle = parts[1];

      let itemCode = rawItem;
      let specCode = '';
      const match = rawItem.match(/^([0-9a-zA-Z]+?)([A-Za-z])$/);
      if (match) {
        itemCode = match[1];
        specCode = match[2].toUpperCase();
      }

      const genderCode = middle.length >= 1 ? middle.slice(0, 1) : '';

      const matchedItem = (dressesList || []).find((d: any) => d.code === itemCode || String(d.id) === String(prod.item_id));
      const matchedSpec = (matchedItem?.art_item_specifications || []).find((s: any) => s.code === specCode || String(s.id) === String(prod.specification_id));

      let itemName = matchedItem?.name || '';
      if (!itemName) {
        if (itemCode === '1') itemName = 'Shirt';
        else if (itemCode === '2') itemName = 'Trouser';
        else if (itemCode === '3') itemName = 'Blazer';
        else if (itemCode === '4') itemName = 'T-Shirt';
        else if (itemCode === '5') itemName = 'Skirt';
      }

      let specName = matchedSpec?.name || '';
      if (!specName) {
        if (specCode === 'A') {
          if (itemCode === '1') specName = 'Half Sleeve';
          else if (itemCode === '2') specName = 'Full Length Pleated';
          else if (itemCode === '3') specName = 'Single Breasted';
        } else if (specCode === 'B') {
          if (itemCode === '1') specName = 'Full Sleeve';
          else if (itemCode === '2') specName = 'Flat Front';
          else if (itemCode === '3') specName = 'Double Breasted';
        } else if (specCode === 'C') {
          if (itemCode === '1') specName = 'Sleeveless';
          else if (itemCode === '2') specName = 'Shorts';
        }
      }

      let genderName = prod.gender || '';
      if (!genderName) {
        if (genderCode === '1') genderName = 'Male';
        else if (genderCode === '2') genderName = 'Female';
        else if (genderCode === '3') genderName = 'Boys';
        else if (genderCode === '4') genderName = 'Girls';
      } else {
        genderName = genderName.charAt(0).toUpperCase() + genderName.slice(1).toLowerCase();
      }

      const cleanItem = itemName ? (itemName.charAt(0).toUpperCase() + itemName.slice(1).toLowerCase()) : '';
      const cleanSpec = specName ? specName.trim() : '';
      const cleanGender = genderName ? genderName.trim() : '';

      const composed = [cleanGender, cleanItem, cleanSpec].filter(Boolean).join(' ');
      if (composed) return composed;
    }
  }

  return prod.product_name || prod.name || '';
};

/**
 * Format item specification name (e.g. "Half Sleeve [A]", "Full Sleeve [B]")
 */
export const formatSpecificationDisplayName = (
  prod: { art_number?: string; item_id?: any; specification_id?: any } | null | undefined,
  dressesList?: any[]
): string => {
  if (!prod) return '';
  const art = prod.art_number || '';
  if (art && art.includes('-')) {
    const parts = art.split('-');
    if (parts.length >= 2) {
      const rawItem = parts[0];
      let itemCode = rawItem;
      let specCode = '';
      const match = rawItem.match(/^([0-9a-zA-Z]+?)([A-Za-z])$/);
      if (match) {
        itemCode = match[1];
        specCode = match[2].toUpperCase();
      }

      const matchedItem = (dressesList || []).find((d: any) => d.code === itemCode || String(d.id) === String(prod.item_id));
      const matchedSpec = (matchedItem?.art_item_specifications || []).find((s: any) => s.code === specCode || String(s.id) === String(prod.specification_id));

      let specName = matchedSpec?.name || '';
      if (!specName) {
        if (specCode === 'A') {
          if (itemCode === '1') specName = 'Half Sleeve';
          else if (itemCode === '2') specName = 'Full Length Pleated';
          else if (itemCode === '3') specName = 'Single Breasted';
        } else if (specCode === 'B') {
          if (itemCode === '1') specName = 'Full Sleeve';
          else if (itemCode === '2') specName = 'Flat Front';
          else if (itemCode === '3') specName = 'Double Breasted';
        } else if (specCode === 'C') {
          if (itemCode === '1') specName = 'Sleeveless';
          else if (itemCode === '2') specName = 'Shorts';
        }
      }

      if (specName) {
        return specCode ? `${specName} [${specCode}]` : specName;
      }
      if (specCode) {
        return `Specification [${specCode}]`;
      }
    }
  }
  return '';
};

/**
 * Resolve total entity count for a department (or division) + optional gender.
 * Prioritizes the department's `expected_gender_counts` / `expected_count` entered at dept creation,
 * falling back to registered `entities` matching that department and gender.
 */
export const resolveDeptGenderEntityCount = (
  deptId: string | number | null | undefined,
  gender: string | null | undefined,
  orgDepartments: any[] = [],
  orgEntities: any[] = [],
  genderMatcher?: (entityGender: string | null | undefined, targetGender: string) => boolean
): number => {
  if (!deptId && !gender) return 0;
  const deptIdStr = deptId ? String(deptId) : '';
  const baseDeptId = deptIdStr ? deptIdStr.split('_')[0] : '';
  const targetG = (gender || '').trim().toLowerCase();
  const isUnisexOrAll = !targetG || targetG === 'unisex' || targetG === 'all' || targetG === '3';

  const defaultMatchGender = (egRaw: string | null | undefined, tgRaw: string): boolean => {
    if (genderMatcher) return genderMatcher(egRaw, tgRaw);
    const eg = (egRaw || '').trim().toLowerCase();
    const tg = tgRaw.trim().toLowerCase();
    if (!tg || tg === 'unisex' || tg === 'all' || tg === '3') return true;
    if (eg === tg) return true;
    if ((tg === 'boys' || tg === 'boy' || tg === 'male' || tg === 'm' || tg === 'men' || tg === '1') &&
        (eg === 'boys' || eg === 'boy' || eg === 'male' || eg === 'm' || eg === 'men' || eg === '1')) return true;
    if ((tg === 'girls' || tg === 'girl' || tg === 'female' || tg === 'f' || tg === 'women' || tg === '2') &&
        (eg === 'girls' || eg === 'girl' || eg === 'female' || eg === 'f' || eg === 'women' || eg === '2')) return true;
    return false;
  };

  if (deptIdStr) {
    const matchedDept = (orgDepartments || []).find(
      (d: any) => String(d.id) === deptIdStr || String(d.id).split('_')[0] === baseDeptId
    );
    if (matchedDept) {
      const gMap = matchedDept.expected_gender_counts;
      if (gMap && typeof gMap === 'object' && Object.keys(gMap).length > 0) {
        if (isUnisexOrAll) {
          const gSum = Object.values(gMap).reduce((s: number, v: any) => s + Math.max(0, Number(v || 0)), 0);
          if (gSum > 0) return gSum;
        } else {
          const matchedSum = Object.entries(gMap)
            .filter(([k]) => defaultMatchGender(k, gender || ''))
            .reduce((s: number, [, v]: [string, any]) => s + Math.max(0, Number(v || 0)), 0);
          if (matchedSum > 0) return matchedSum;
        }
      }
      const expTotal = Number(matchedDept.expected_count || 0);
      if (expTotal > 0 && isUnisexOrAll) return expTotal;
    }

    // Fallback to registered entities for this department + gender
    const matchedEntities = (orgEntities || []).filter((e: any) => {
      const eDept = e.department_id != null ? String(e.department_id) : '';
      const deptMatch = eDept === deptIdStr || (baseDeptId && eDept.split('_')[0] === baseDeptId);
      return deptMatch && (isUnisexOrAll || defaultMatchGender(e.gender, gender || ''));
    });
    if (matchedEntities.length > 0) return matchedEntities.length;

    // Last fallback to department's total expected_count if gender-specific wasn't set
    if (matchedDept && Number(matchedDept.expected_count || 0) > 0) {
      return Number(matchedDept.expected_count);
    }
  }

  return 0;
};
