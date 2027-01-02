'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Scissors,
  Plus,
  Trash2,
  X,
  Users,
  Info,
  Layers,
  Tag,
  ChevronDown,
  Check,
} from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { useArtGenders, matchesHubGender } from '@/lib/artGenders';
import { convertFabricMetersByWidth } from '@/app/(dashboard)/marketing/quotations/_lib/fabricWidthConverter';
import { formatSpecificationDisplayName, formatProductDisplayName } from '../../_lib/itemLines';

export interface AdditionalFabricRow {
  fabric_id: string;
  fabric_name?: string;
  base_meters_58?: number;
  meters_per_piece: number;
  rate_per_meter: number;
  length_source?: 'matrix' | 'default' | 'manual';
}

export interface TrimRow {
  trim_id: string;
  trim_name: string;
  category?: string;
  uom: string;
  qty_per_piece: number;
  unit_price: number;
}

export interface ComponentRow {
  product_id?: number | string | null;
  selected_item_key?: string;
  art_number?: string;
  product_name: string;
  pieces_per_set: number;
  meters_per_piece: number;
  base_meters_58?: number;
  length_source?: 'matrix' | 'default' | 'manual';
  fabric_id?: string;
  fabric_name?: string;
  rate_per_meter?: number;
  additional_fabrics?: AdditionalFabricRow[];
  trims?: TrimRow[];
}

export interface SetFabricDraftEditable {
  id: number;
  organization_id: number;
  department_id: number | null;
  department_name: string;
  gender: string;
  draft_name: string;
  fabric_id: string;
  members_count: number;
  sets_per_member: number;
  components: ComponentRow[];
  meters_per_set: number;
  total_meters: number;
  rate_per_meter: number;
  status: 'Draft' | 'Converted';
}

interface SetFabricCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: number | string;
  departments: Array<{
    id: number | string;
    name: string;
    department_group?: string | null;
    expected_count?: number;
    expected_gender_counts?: Record<string, number>;
  }>;
  entities: Array<{ id: number | string; department_id?: number | string | null; gender?: string | null }>;
  salesType?: string;
  customerType?: string;
  editingDraft?: SetFabricDraftEditable | null;
  simplifiedMode?: boolean;
  onSaved: (savedDraft?: any) => void;
}

function computeFabricRateFromSam(
  fab: any,
  inwardRates: any[],
  fabricMargins: any[],
  salesType = 'RETAIL',
  customerType = 'DIRECT'
): number {
  if (!fab) return 0;
  const hasLatestSam = Number(fab.latest_sam) > 0;
  const sam = hasLatestSam ? Number(fab.latest_sam) : 6.777;
  const purchaseCost = sam * 24;

  const cat = String(fab.garment_category || '').toUpperCase();
  const nameUpper = String(fab.name || '').toUpperCase();
  let matchedCat = 'SHIRTING';
  if (cat.includes('SUIT') || cat.includes('BLAZER') || cat.includes('COAT') || (!cat && nameUpper.includes('SUIT'))) {
    matchedCat = 'SUITING';
  } else if (
    cat.includes('BOTTOM') ||
    cat.includes('PANT') ||
    cat.includes('TROUSER') ||
    (!cat && (nameUpper.includes('BOTTOM') || nameUpper.includes('PANT') || nameUpper.includes('TROUSER')))
  ) {
    matchedCat = 'BOTTOM';
  }

  const widthClean = String(fab.width || '').replace(/[^0-9]/g, '');
  const matchedTransport = (inwardRates || []).find(
    (r) => String(r.item || '').toUpperCase() === matchedCat && String(r.width || '').replace(/[^0-9]/g, '') === widthClean
  );
  const transportCost = matchedTransport ? Number(matchedTransport.rate) : matchedCat === 'SUITING' ? 4 : 2.5;

  const matchedMargin =
    (fabricMargins || []).find(
      (m) =>
        String(m.sales_type || '').toUpperCase() === String(salesType || 'RETAIL').toUpperCase() &&
        String(m.customer_type || '').toUpperCase() === String(customerType || 'DIRECT').toUpperCase()
    ) ||
    (fabricMargins || []).find(
      (m) => String(m.sales_type || '').toUpperCase() === 'RETAIL' && String(m.customer_type || '').toUpperCase() === 'DIRECT'
    );
  const brandTier = String(fab.brand_type || '').toUpperCase();
  let marginPct = 100;
  if (matchedMargin) {
    if (brandTier.includes('SEMI') && matchedMargin.semi_branded != null) marginPct = Number(matchedMargin.semi_branded);
    else if (brandTier.includes('BRAND') && !brandTier.includes('NON') && matchedMargin.branded != null)
      marginPct = Number(matchedMargin.branded);
    else if (matchedMargin.non_branded != null) marginPct = Number(matchedMargin.non_branded);
  }

  const computed = (purchaseCost + transportCost) * (1 + marginPct / 100) * 1.05;
  return Number(computed.toFixed(2));
}

function convertForWidth(base58: number, fabricWidth?: string | number | null): number {
  const converted = parseFloat(convertFabricMetersByWidth(base58, fabricWidth));
  return isNaN(converted) || converted <= 0 ? base58 : converted;
}

function resolveProductConsumption(
  prod: any,
  deptName?: string
): { meters: number; att1: number; att2: number; source: 'matrix' | 'default' } {
  if (!prod) return { meters: 1.25, att1: 0, att2: 0, source: 'default' };
  const matrix = prod.class_fabric_consumption;
  let row: any = null;
  if (matrix && typeof matrix === 'object') {
    const cleanDept = (deptName || '').trim().toLowerCase().replace(/[\s_]+/g, '');
    if (cleanDept) {
      const matchedKey = Object.keys(matrix).find(
        (k) => !k.startsWith('_') && k.toLowerCase().replace(/[\s_]+/g, '') === cleanDept
      );
      if (matchedKey) row = matrix[matchedKey];
    }
  }
  const att1 = parseFloat(String(row?.attachment_fabric1 ?? prod.attachment_fabric1 ?? 0)) || 0;
  const att2 = parseFloat(String(row?.attachment_fabric2 ?? prod.attachment_fabric2 ?? 0)) || 0;
  if (row?.main_fabric && parseFloat(String(row.main_fabric)) > 0) {
    return { meters: parseFloat(String(row.main_fabric)), att1, att2, source: 'matrix' };
  }
  const fallback = parseFloat(String(prod.main_fabric ?? prod.main_fabric_meters ?? 1.25)) || 1.25;
  return { meters: fallback, att1, att2, source: 'default' };
}

function isAccessoryOrTrade(p: any): boolean {
  const cat = String(p?.category || '').toLowerCase();
  const pType = String(p?.product_type_id || p?.product_type || p?.productType || '').toLowerCase();
  const mat = String(p?.materials || '').toLowerCase();
  return (
    cat === 'accessories' ||
    cat === 'trade_readymade' ||
    cat === 'readymade_trade' ||
    pType === 'accessories' ||
    pType === 'trade_readymade' ||
    pType === 'readymade_trade' ||
    mat.includes('[producttype: accessories]') ||
    mat.includes('[producttype: trade_readymade]') ||
    mat.includes('[producttype: readymade_trade]')
  );
}

function genderLabel(g: string): string {
  return g || 'Select Gender';
}

export const SetFabricCalculatorModal: React.FC<SetFabricCalculatorModalProps> = ({
  isOpen,
  onClose,
  organizationId,
  departments,
  entities,
  salesType = 'RETAIL',
  customerType = 'DIRECT',
  editingDraft,
  simplifiedMode = false,
  onSaved,
}) => {
  const { genders: artGenders } = useArtGenders();
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [masterItems, setMasterItems] = useState<any[]>([]);
  const [trimsCatalog, setTrimsCatalog] = useState<any[]>([]);
  const [inwardRates, setInwardRates] = useState<any[]>([]);
  const [fabricMargins, setFabricMargins] = useState<any[]>([]);

  const [localDepartments, setLocalDepartments] = useState<
    Array<{
      id: number | string;
      name: string;
      department_group?: string | null;
      expected_count?: number;
      expected_gender_counts?: Record<string, number>;
    }>
  >(departments);
  const [localEntities, setLocalEntities] = useState<Array<{ id: number | string; department_id?: number | string | null; gender?: string | null }>>(entities);
  const [isDeptPickerOpen, setIsDeptPickerOpen] = useState(false);

  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([]);
  const [gender, setGender] = useState<string>('');
  const [membersCount, setMembersCount] = useState<number>(1);
  const lastAutoSyncRef = React.useRef<string>('');
  const [hoveredInfoIdx, setHoveredInfoIdx] = useState<number | null>(null);
  const [activeCompIdx, setActiveCompIdx] = useState<number>(0);
  const [components, setComponents] = useState<ComponentRow[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const effectiveDepartments = useMemo(
    () => (localDepartments.length > 0 ? localDepartments : departments),
    [localDepartments, departments]
  );

  const departmentGroups = useMemo(() => {
    const groups = new Map<string, string[]>();
    effectiveDepartments.forEach((d) => {
      const grp = String(d.department_group || '').trim();
      if (!grp) return;
      const list = groups.get(grp) || [];
      list.push(String(d.id));
      groups.set(grp, list);
    });
    return Array.from(groups.entries()).map(([name, deptIds]) => ({ name, deptIds }));
  }, [effectiveDepartments]);
  const effectiveEntities = useMemo(
    () => (localEntities.length > 0 ? localEntities : entities),
    [localEntities, entities]
  );

  // Load catalogs & customer's real departments/entities when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.allSettled([
      api.get('/inventory/fabrics'),
      api.get('/products'),
      api.get('/inventory/trims'),
      api.get('/sam-management/fabric/inward-transportation'),
      api.get('/sam-management/fabric/margins'),
      api.get('/art-number-hub/master-data'),
      organizationId ? api.get(`/organizations/${organizationId}/details`) : Promise.resolve({ data: null }),
    ]).then(([fabRes, prodRes, trimRes, inwardRes, marginRes, masterRes, orgRes]) => {
      if (!active) return;
      if (fabRes.status === 'fulfilled') setFabrics(fabRes.value.data || []);
      if (prodRes.status === 'fulfilled') {
        const allProds = prodRes.value.data || [];
        setProducts(allProds.filter((p: any) => !isAccessoryOrTrade(p)));
      }
      if (trimRes.status === 'fulfilled') setTrimsCatalog(trimRes.value.data || []);
      if (inwardRes.status === 'fulfilled') setInwardRates(inwardRes.value.data || []);
      if (marginRes.status === 'fulfilled') setFabricMargins(marginRes.value.data || []);
      if (masterRes.status === 'fulfilled') {
        setMasterItems(masterRes.value?.data?.items || masterRes.value?.data?.dresses || []);
      }
      if (orgRes.status === 'fulfilled' && orgRes.value?.data) {
        const dList = Array.isArray(orgRes.value.data.departments) ? orgRes.value.data.departments : [];
        const eList = Array.isArray(orgRes.value.data.entities) ? orgRes.value.data.entities : [];
        setLocalDepartments(dList);
        setLocalEntities(eList);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, organizationId]);

  const getFabricRate = useCallback(
    (fab: any) => computeFabricRateFromSam(fab, inwardRates, fabricMargins, salesType, customerType),
    [inwardRates, fabricMargins, salesType, customerType]
  );

  const hubGenderNames = useMemo(() => artGenders.map((ag) => ag.name), [artGenders]);

  const countMembersForDeptsAndGender = useCallback(
    (targetDeptIds: string[], targetGender: string) => {
      if (!targetGender) return 0;
      const idSet = new Set(targetDeptIds.map(String));
      const baseIdSet = new Set(targetDeptIds.map((id) => String(id).split('_')[0]));
      const hasMain = targetDeptIds.some((id) => {
        if (id === 'main') return true;
        const deptObj = effectiveDepartments.find((d) => String(d.id) === String(id));
        return (deptObj?.name || '').trim().toLowerCase() === 'main';
      });
      return (effectiveEntities || []).filter((e) => {
        const eDept = e.department_id != null ? String(e.department_id) : '';
        const deptMatches =
          (eDept && (idSet.has(eDept) || baseIdSet.has(eDept.split('_')[0]))) ||
          (hasMain && !e.department_id);
        return deptMatches && matchesHubGender(e.gender, targetGender, hubGenderNames);
      }).length;
    },
    [effectiveEntities, effectiveDepartments, hubGenderNames]
  );

  const countTotalMembersForDept = useCallback(
    (targetDeptId: string) => {
      const deptObj = effectiveDepartments.find((d) => String(d.id) === String(targetDeptId));
      const isMain = targetDeptId === 'main' || (deptObj?.name || '').trim().toLowerCase() === 'main';
      const baseId = String(targetDeptId).split('_')[0];
      return (effectiveEntities || []).filter(
        (e) =>
          String(e.department_id || '') === String(targetDeptId) ||
          String(e.department_id || '').split('_')[0] === baseId ||
          (isMain && !e.department_id)
      ).length;
    },
    [effectiveEntities, effectiveDepartments]
  );

  const countSpecifiedForDeptsAndGender = useCallback(
    (targetDeptIds: string[], targetGender: string) => {
      if (!targetGender) return 0;
      const idSet = new Set(targetDeptIds.map(String));
      const baseIdSet = new Set(targetDeptIds.map((id) => String(id).split('_')[0]));
      const targetLower = targetGender.trim().toLowerCase();
      const isUnisexOrAll = targetLower === 'unisex' || targetLower === 'all' || targetLower === '3';

      return effectiveDepartments
        .filter((d) => idSet.has(String(d.id)) || baseIdSet.has(String(d.id).split('_')[0]))
        .reduce((sum, d) => {
          const gMap = d.expected_gender_counts;
          if (gMap && typeof gMap === 'object' && Object.keys(gMap).length > 0) {
            if (isUnisexOrAll) {
              const gSum = Object.values(gMap).reduce((s, v) => s + Math.max(0, Number(v || 0)), 0);
              return sum + (Number(d.expected_count || 0) > 0 ? Number(d.expected_count || 0) : gSum);
            }
            const matchedSum = Object.entries(gMap)
              .filter(([k]) => matchesHubGender(k, targetGender, hubGenderNames) || k.trim().toLowerCase() === targetLower)
              .reduce((s, [, v]) => s + Math.max(0, Number(v || 0)), 0);
            return sum + matchedSum;
          }
          return sum + Math.max(0, Number(d.expected_count || 0));
        }, 0);
    },
    [effectiveDepartments, hubGenderNames]
  );

  const getDefaultCountForDeptsAndGender = useCallback(
    (targetDeptIds: string[], targetGender: string) => {
      if (!targetGender || targetDeptIds.length === 0) return 0;
      return targetDeptIds.reduce((total, dId) => {
        const spec = countSpecifiedForDeptsAndGender([dId], targetGender);
        const added = countMembersForDeptsAndGender([dId], targetGender);
        return total + (spec > 0 ? spec : added);
      }, 0);
    },
    [countSpecifiedForDeptsAndGender, countMembersForDeptsAndGender]
  );

  const pickBestGenderForDepts = useCallback(
    (targetDeptIds: string[], preferredGender?: string): string => {
      const avail = artGenders.map((ag) => ag.name);
      if (avail.length === 0) return '';
      if (preferredGender && avail.includes(preferredGender)) {
        if (getDefaultCountForDeptsAndGender(targetDeptIds, preferredGender) > 0) {
          return preferredGender;
        }
      }
      const firstNonZero = avail.find((g) => getDefaultCountForDeptsAndGender(targetDeptIds, g) > 0);
      return firstNonZero || (preferredGender && avail.includes(preferredGender) ? preferredGender : avail[0]);
    },
    [artGenders, getDefaultCountForDeptsAndGender]
  );

  const getAvailableGenders = useCallback(
    (): string[] => artGenders.map((ag) => ag.name),
    [artGenders]
  );

  // Initialize form whenever modal opens or editingDraft changes
  useEffect(() => {
    if (!isOpen) return;
    setHoveredInfoIdx(null);
    setActiveCompIdx(0);

    setIsDeptPickerOpen(false);

    if (editingDraft) {
      const parsedNames = String(editingDraft.department_name || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const matchedIds = effectiveDepartments
        .filter((d) => parsedNames.includes(d.name.trim().toLowerCase()))
        .map((d) => String(d.id));
      const resolvedDeptIds =
        matchedIds.length > 0
          ? matchedIds
          : [editingDraft.department_id ? String(editingDraft.department_id) : 'main'];
      setSelectedDeptIds(resolvedDeptIds);
      setGender(editingDraft.gender || getAvailableGenders()[0] || '');
      setMembersCount(editingDraft.members_count);
      setComponents(
        Array.isArray(editingDraft.components) && editingDraft.components.length > 0
          ? editingDraft.components.map((c) => {
              const compFab = fabrics.find((f) => String(f.id) === String(c.fabric_id || editingDraft.fabric_id));
              const resolvedRate =
                Number(c.rate_per_meter) > 0
                  ? Number(c.rate_per_meter)
                  : getFabricRate(compFab) || Number(editingDraft.rate_per_meter || 0);
              return {
                ...c,
                fabric_id: c.fabric_id || String(editingDraft.fabric_id || ''),
                rate_per_meter: resolvedRate,
                additional_fabrics: Array.isArray(c.additional_fabrics) ? c.additional_fabrics : [],
                trims: Array.isArray(c.trims) ? c.trims : [],
              };
            })
          : [
              {
                product_name: 'Shirt',
                pieces_per_set: 1,
                meters_per_piece: 1.25,
                length_source: 'default',
                fabric_id: String(editingDraft.fabric_id || ''),
                rate_per_meter: Number(editingDraft.rate_per_meter || 0),
                additional_fabrics: [],
                trims: [],
              },
            ]
      );
    } else {
      lastAutoSyncRef.current = '';
      const initialDepts = effectiveDepartments[0] ? [String(effectiveDepartments[0].id)] : [];
      const resolvedGender = pickBestGenderForDepts(initialDepts);
      const defaultFab = fabrics[0];
      const detectedCount =
        initialDepts.length > 0 && resolvedGender
          ? getDefaultCountForDeptsAndGender(initialDepts, resolvedGender)
          : 0;
      setSelectedDeptIds(initialDepts);
      setGender(resolvedGender);
      setMembersCount(Math.max(1, detectedCount));
      setComponents([
        {
          product_name: 'Shirt',
          pieces_per_set: 1,
          meters_per_piece: convertForWidth(1.25, defaultFab?.width),
          base_meters_58: 1.25,
          length_source: 'default',
          fabric_id: defaultFab ? String(defaultFab.id) : '',
          fabric_name: defaultFab ? formatFabricDisplayName(defaultFab) : '',
          rate_per_meter: getFabricRate(defaultFab),
          additional_fabrics: [],
          trims: [],
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingDraft]);

  // Sync initial department/gender when async org details or Art Hub genders finish loading
  useEffect(() => {
    if (!isOpen || editingDraft) return;
    const avail = getAvailableGenders();
    const nextDepts =
      selectedDeptIds.length > 0
        ? selectedDeptIds
        : effectiveDepartments[0]
          ? [String(effectiveDepartments[0].id)]
          : [];
    const currentCount = gender ? getDefaultCountForDeptsAndGender(nextDepts, gender) : 0;
    const nextGender =
      gender && avail.includes(gender) && currentCount > 0
        ? gender
        : pickBestGenderForDepts(nextDepts, gender);
    if (nextDepts.length !== selectedDeptIds.length) {
      setSelectedDeptIds(nextDepts);
    }
    if (nextGender !== gender) {
      setGender(nextGender);
    }
    if (nextDepts.length > 0 && nextGender) {
      const detected = getDefaultCountForDeptsAndGender(nextDepts, nextGender);
      const syncKey = `${nextDepts.join(',')}|${nextGender}|${detected}`;
      if (detected > 0 && lastAutoSyncRef.current !== syncKey) {
        lastAutoSyncRef.current = syncKey;
        setMembersCount(detected);
      }
    }
  }, [isOpen, editingDraft, effectiveDepartments, effectiveEntities, artGenders, gender, selectedDeptIds, getAvailableGenders, getDefaultCountForDeptsAndGender, pickBestGenderForDepts]);

  // Backfill default fabric once fabrics load if still empty
  useEffect(() => {
    if (!isOpen || editingDraft || fabrics.length === 0) return;
    setComponents((prev) =>
      prev.map((c, i) => {
        if (i !== 0 || c.fabric_id) return c;
        const defFab = fabrics[0];
        return {
          ...c,
          fabric_id: String(defFab.id),
          fabric_name: formatFabricDisplayName(defFab),
          rate_per_meter: getFabricRate(defFab),
          meters_per_piece: convertForWidth(c.base_meters_58 ?? 1.25, defFab.width),
        };
      })
    );
  }, [isOpen, editingDraft, fabrics, getFabricRate]);

  const handleDeptsOrGenderChange = (nextDeptIds: string[], nextGender: string) => {
    const safeDeptIds =
      nextDeptIds.length > 0
        ? nextDeptIds
        : effectiveDepartments[0]
          ? [String(effectiveDepartments[0].id)]
          : ['main'];
    const avail = getAvailableGenders();
    const resolvedGender = avail.includes(nextGender) ? nextGender : avail[0] || '';
    setSelectedDeptIds(safeDeptIds);
    setGender(resolvedGender);
    if (!editingDraft) {
      setMembersCount(Math.max(1, getDefaultCountForDeptsAndGender(safeDeptIds, resolvedGender)));
    }
    const primaryDeptObj = effectiveDepartments.find((d) => String(d.id) === String(safeDeptIds[0]));
    const nextDeptName = primaryDeptObj?.name || '';
    setComponents((prev) =>
      prev.map((row) => {
        if (!row.product_id) return row;
        const prod = products.find((p) => String(p.id) === String(row.product_id));
        if (!prod) return row;
        if (!matchesHubGender(prod.gender, resolvedGender, hubGenderNames)) {
          return { ...row, product_id: null, selected_item_key: '', art_number: '' };
        }
        if (row.length_source === 'manual') return row;
        const resolved = resolveProductConsumption(prod, nextDeptName);
        const fab = fabrics.find((f) => String(f.id) === String(row.fabric_id));
        return {
          ...row,
          base_meters_58: resolved.meters,
          meters_per_piece: convertForWidth(resolved.meters, fab?.width),
          length_source: resolved.source,
        };
      })
    );
  };

  const toggleDepartment = (targetId: string) => {
    const exists = selectedDeptIds.includes(targetId);
    if (exists && selectedDeptIds.length === 1) return; // keep at least 1 selected
    const next = exists
      ? selectedDeptIds.filter((id) => id !== targetId)
      : [...selectedDeptIds, targetId];
    handleDeptsOrGenderChange(next, gender);
  };

  const resolveProductMasterItem = useCallback(
    (prod: any) => {
      if (!prod) return null;
      const formatTitle = (n: string) => {
        const t = (n || '').trim();
        if (!t) return '';
        if (t.toUpperCase() === 'T-SHIRT') return 'T-Shirt';
        return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
      };

      let itemCode = '';
      const art = String(prod.art_number || '').trim();
      if (art.includes('-')) {
        const rawItem = art.split('-')[0] || '';
        const matchedMasterByPrefix = (masterItems || [])
          .filter((d: any) => d.code && rawItem.toUpperCase().startsWith(String(d.code).toUpperCase()))
          .sort((a: any, b: any) => String(b.code).length - String(a.code).length)[0];
        if (matchedMasterByPrefix) {
          itemCode = String(matchedMasterByPrefix.code);
        } else {
          const m = rawItem.match(/^([0-9a-zA-Z]+?)([A-Za-z])$/);
          itemCode = m ? m[1] : rawItem;
        }
      }

      const matchedItem = (masterItems || []).find(
        (d: any) =>
          (prod.item_id !== null && prod.item_id !== undefined && String(d.id) === String(prod.item_id)) ||
          (itemCode && String(d.code).toUpperCase() === itemCode.toUpperCase())
      );

      if (matchedItem) {
        return {
          itemKey: `item:${matchedItem.id}`,
          itemId: String(matchedItem.id),
          itemCode: String(matchedItem.code || itemCode),
          itemName: formatTitle(matchedItem.name || matchedItem.code),
        };
      }

      if (itemCode) {
        let fallbackName = itemCode;
        if (itemCode === '1') fallbackName = 'Shirt';
        else if (itemCode === '2') fallbackName = 'Trouser';
        else if (itemCode === '3') fallbackName = 'Blazer';
        else if (itemCode === '4') fallbackName = 'T-Shirt';
        else if (itemCode === '5') fallbackName = 'Skirt';
        return {
          itemKey: `code:${itemCode.toUpperCase()}`,
          itemId: '',
          itemCode: itemCode.toUpperCase(),
          itemName: formatTitle(fallbackName),
        };
      }

      return null;
    },
    [masterItems]
  );

  const genderFilteredProducts = useMemo(
    () => products.filter((p) => matchesHubGender(p.gender, gender, hubGenderNames)),
    [products, gender, hubGenderNames]
  );

  const itemsForSelectedGender = useMemo(() => {
    if (!gender) return [];
    const map = new Map<string, { itemKey: string; itemCode: string; itemName: string; hubOrder: number }>();
    genderFilteredProducts.forEach((p: any) => {
      const meta = resolveProductMasterItem(p);
      if (!meta) return;
      if (!map.has(meta.itemKey)) {
        const hubIdx = (masterItems || []).findIndex(
          (mi: any) =>
            (meta.itemId && String(mi.id) === String(meta.itemId)) ||
            (meta.itemCode && String(mi.code).toUpperCase() === String(meta.itemCode).toUpperCase())
        );
        map.set(meta.itemKey, {
          itemKey: meta.itemKey,
          itemCode: meta.itemCode || '',
          itemName: meta.itemName,
          hubOrder: hubIdx >= 0 ? hubIdx : Number.MAX_SAFE_INTEGER,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.hubOrder !== b.hubOrder) return a.hubOrder - b.hubOrder;
      return a.itemName.localeCompare(b.itemName);
    });
  }, [gender, genderFilteredProducts, resolveProductMasterItem, masterItems]);

  const summaryStats = useMemo(() => {
    let metersPerPerson = 0;
    let fabricCostPerPerson = 0;
    let trimCostPerPerson = 0;

    for (const c of components) {
      const pcs = Math.max(1, Number(c.pieces_per_set) || 1);
      const mainM = pcs * (Number(c.meters_per_piece) || 0);
      metersPerPerson += mainM;
      fabricCostPerPerson += mainM * (Number(c.rate_per_meter) || 0);

      for (const af of c.additional_fabrics || []) {
        const afM = pcs * (Number(af.meters_per_piece) || 0);
        metersPerPerson += afM;
        fabricCostPerPerson += afM * (Number(af.rate_per_meter) || 0);
      }

      for (const tr of c.trims || []) {
        trimCostPerPerson += pcs * (Number(tr.qty_per_piece) || 0) * (Number(tr.unit_price) || 0);
      }
    }

    const safeMembers = Math.max(1, membersCount);
    const safeSets = editingDraft ? Math.max(1, Number(editingDraft.sets_per_member || 1)) : 1;
    const multiplier = safeMembers * safeSets;
    const totalMeters = Number((multiplier * metersPerPerson).toFixed(2));
    const totalValue = Number((multiplier * (fabricCostPerPerson + trimCostPerPerson)).toFixed(2));
    return {
      metersPerPerson,
      totalMeters,
      totalValue,
      trimCostPerPerson: Number((multiplier * trimCostPerPerson).toFixed(2)),
    };
  }, [components, membersCount, editingDraft]);

  const saveDraftInternal = async (addAnotherGender: boolean) => {
    const primaryFabId = components.find((c) => c.fabric_id)?.fabric_id || fabrics[0]?.id;
    if (!primaryFabId) {
      toast.error('Please assign a fabric to at least one garment');
      return;
    }
    if (summaryStats.metersPerPerson <= 0) {
      toast.error('Please select at least one garment with length > 0');
      return;
    }

    const primaryComp = components.find((c) => c.fabric_id) || components[0];
    const selectedDeptObjects = effectiveDepartments.filter((d) => selectedDeptIds.includes(String(d.id)));
    const primaryDeptId = selectedDeptObjects[0]?.id ?? (selectedDeptIds[0] !== 'main' ? selectedDeptIds[0] : null);
    const deptName =
      selectedDeptObjects.length > 0
        ? selectedDeptObjects.map((d) => d.name).join(', ')
        : 'Main';
    const autoTitle = gender ? `${deptName} — ${genderLabel(gender)}` : `${deptName} — Uniform Kit`;

    setIsSaving(true);
    try {
      const payload = {
        organization_id: Number(organizationId),
        department_id: primaryDeptId && String(primaryDeptId) !== 'main' ? Number(primaryDeptId) : null,
        department_name: deptName,
        gender,
        draft_name: autoTitle,
        fabric_id: primaryFabId,
        members_count: membersCount,
        sets_per_member: editingDraft ? Math.max(1, Number(editingDraft.sets_per_member || 1)) : 1,
        rate_per_meter: Number(primaryComp?.rate_per_meter || 0),
        components: components.map((comp) => ({
          ...comp,
          additional_fabrics: comp.additional_fabrics || [],
        })),
      };

      let savedRes: any = null;
      if (editingDraft) {
        const res = await api.put(`/set-fabric-drafts/${editingDraft.id}`, payload);
        savedRes = res.data;
        toast.success('Set Fabric Draft updated');
      } else {
        const res = await api.post('/set-fabric-drafts', payload);
        savedRes = res.data;
        toast.success(`Saved ${autoTitle}`);
      }
      onSaved(savedRes);

      if (addAnotherGender && !editingDraft) {
        const hubList = getAvailableGenders();
        const curIdx = hubList.indexOf(gender);
        const nextGender = hubList[(curIdx + 1) % Math.max(1, hubList.length)] || hubList[0] || '';
        handleDeptsOrGenderChange(selectedDeptIds, nextGender);
      } else {
        onClose();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save draft');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const selectedDeptNames = effectiveDepartments
    .filter((d) => selectedDeptIds.includes(String(d.id)))
    .map((d) => d.name);
  const currentDeptName =
    selectedDeptNames.length > 0 ? selectedDeptNames.join(', ') : 'Department';

  return createPortal(
    <>
    <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#fdfbf7] border-b border-zinc-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center">
              <Scissors size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-zinc-900">
                {editingDraft ? 'Edit Set Fabric Draft' : 'Add New Draft'}
              </h3>
              <p className="text-[11px] text-zinc-500">
                {simplifiedMode
                  ? 'Assign departments, gender, art numbers, qty per person & fabrics'
                  : 'Assign fabrics & trims per garment · Quote shows Total Fabric Meters only'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar text-xs">
          {/* Step 1: Department, Entities Count & Gender */}
          <div className="space-y-4 p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/80">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              <div className={`${simplifiedMode ? 'sm:col-span-12' : 'sm:col-span-7'} relative`}>
                <label className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block mb-1.5">
                  1. Departments * ({selectedDeptIds.length} selected)
                </label>
                {effectiveDepartments.length === 0 ? (
                  <div className="px-3 py-2 bg-white border border-zinc-200 rounded-xl font-bold text-xs text-zinc-600">
                    Main (No Departments Found for Customer)
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsDeptPickerOpen(true)}
                      className="w-full px-3.5 py-2 bg-white border border-zinc-200 hover:border-[#C82A2B]/50 rounded-xl font-bold text-xs text-zinc-800 flex items-center justify-between gap-2 cursor-pointer transition"
                    >
                      <span className="truncate text-left">
                        {selectedDeptNames.length > 0
                          ? `Select Departments (${selectedDeptNames.length} selected)`
                          : 'Select Departments...'}
                      </span>
                      <ChevronDown size={15} className="text-zinc-400 shrink-0" />
                    </button>

                    {selectedDeptNames.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {effectiveDepartments
                          .filter((d) => selectedDeptIds.includes(String(d.id)))
                          .map((d) => (
                            <span
                              key={String(d.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#C82A2B]/10 text-[#C82A2B] text-[10px] font-black"
                            >
                              {d.name}
                              {selectedDeptIds.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => toggleDepartment(String(d.id))}
                                  className="hover:text-[#9E1B1D] cursor-pointer"
                                  title={`Remove ${d.name}`}
                                >
                                  <X size={10} />
                                </button>
                              )}
                            </span>
                          ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {!simplifiedMode && (
                <div className="sm:col-span-5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block mb-1.5">
                    No. of Entities (Students / Employees)
                  </span>
                  <div className="flex items-center gap-2 bg-white border border-zinc-200 rounded-xl px-3 py-1.5">
                    <Users size={14} className="text-[#C82A2B] shrink-0" />
                    <input
                      type="number"
                      min={1}
                      value={membersCount}
                      onChange={(e) => setMembersCount(Math.max(1, parseInt(e.target.value || '1', 10) || 1))}
                      className="w-full bg-transparent font-mono font-black text-zinc-900 text-sm focus:outline-none"
                    />
                  </div>
                  {(() => {
                    const spec = countSpecifiedForDeptsAndGender(selectedDeptIds, gender);
                    const added = countMembersForDeptsAndGender(selectedDeptIds, gender);
                    if (spec > 0) {
                      return (
                        <p className="text-[10px] text-zinc-500 font-medium mt-1 flex flex-wrap items-center gap-1.5">
                          <span>
                            Default from specified: <strong>{spec}</strong> · Added: <strong>{added}</strong>
                          </span>
                          {added > 0 && added !== spec && (
                            <button
                              type="button"
                              onClick={() => setMembersCount(added)}
                              className="text-[#C82A2B] font-black hover:underline cursor-pointer"
                            >
                              Use Added ({added})
                            </button>
                          )}
                        </p>
                      );
                    }
                    return (
                      <p className="text-[10px] text-zinc-400 font-medium mt-1">
                        {added > 0
                          ? `Auto-filled from ${added} registered ${genderLabel(gender)}`
                          : `No ${genderLabel(gender)} entities specified or added — manual count`}
                      </p>
                    );
                  })()}
                </div>
              )}
            </div>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block mb-1.5">
                1. Select Gender ({currentDeptName})
              </span>
              <div className="inline-flex flex-wrap bg-zinc-200/60 p-1 rounded-xl gap-1">
                {getAvailableGenders().map((g) => {
                  const count = getDefaultCountForDeptsAndGender(selectedDeptIds, g);
                  const active = gender === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => handleDeptsOrGenderChange(selectedDeptIds, g)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                        active ? 'bg-[#C82A2B] text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {genderLabel(g)} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Step 2: Garment / Art Number Toggle + Active Garment Editor */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block mb-1.5">
                  2. Select Garment / Art Number ({components.length})
                </span>
                <div className="inline-flex flex-wrap bg-zinc-100 p-1 rounded-xl gap-1">
                  {components.map((c, cIdx) => {
                    const isActive = cIdx === Math.min(activeCompIdx, components.length - 1);
                    const cPcs = Math.max(1, Number(c.pieces_per_set) || 1);
                    const cMainM = cPcs * (Number(c.meters_per_piece) || 0);
                    const cAddM = (c.additional_fabrics || []).reduce(
                      (s, af) => s + cPcs * (Number(af.meters_per_piece) || 0),
                      0
                    );
                    const tabLabel = c.art_number
                      ? `${c.product_name || 'Garment'} (${c.art_number})`
                      : c.product_name || `Garment ${cIdx + 1}`;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        onClick={() => {
                          setHoveredInfoIdx(null);
                          setActiveCompIdx(cIdx);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer inline-flex items-center gap-1.5 ${
                          isActive ? 'bg-[#C82A2B] text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        <span>{tabLabel}</span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                            isActive ? 'bg-white/20 text-white' : 'bg-zinc-200/80 text-zinc-600'
                          }`}
                        >
                          {(cMainM + cAddM).toFixed(2)}m
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const defFab = fabrics[0];
                  const nextIdx = components.length;
                  setComponents((prev) => [
                    ...prev,
                    {
                      product_name: `Garment ${nextIdx + 1}`,
                      pieces_per_set: 1,
                      meters_per_piece: convertForWidth(1.2, defFab?.width),
                      base_meters_58: 1.2,
                      length_source: 'default',
                      fabric_id: defFab ? String(defFab.id) : '',
                      fabric_name: defFab ? formatFabricDisplayName(defFab) : '',
                      rate_per_meter: getFabricRate(defFab),
                      additional_fabrics: [],
                      trims: [],
                    },
                  ]);
                  setHoveredInfoIdx(null);
                  setActiveCompIdx(nextIdx);
                }}
                className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#C82A2B] border border-red-200 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer self-end"
              >
                <Plus size={12} /> Add Art No
              </button>
            </div>

            <div className="space-y-3">
              {(() => {
                const idx = Math.min(activeCompIdx, Math.max(0, components.length - 1));
                const comp = components[idx];
                if (!comp) return null;
                const matchedProd = comp.product_id
                  ? products.find((p) => String(p.id) === String(comp.product_id))
                  : null;
                const compFab = fabrics.find((f) => String(f.id) === String(comp.fabric_id));
                const pcs = Math.max(1, Number(comp.pieces_per_set) || 1);
                const rowMainM = pcs * (Number(comp.meters_per_piece) || 0);
                const rowAddM = (comp.additional_fabrics || []).reduce(
                  (s, af) => s + pcs * (Number(af.meters_per_piece) || 0),
                  0
                );
                const rowTotalM = (rowMainM + rowAddM).toFixed(2);
                const prodCons = matchedProd ? resolveProductConsumption(matchedProd, currentDeptName) : null;

                return (
                  <div key={idx} className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3.5">
                    {/* Item (by Gender) -> Specification Selector + Info Hover Popover + Remove */}
                    {(() => {
                      const effectiveItemKey =
                        comp.selected_item_key ||
                        (matchedProd ? resolveProductMasterItem(matchedProd)?.itemKey : '') ||
                        '';
                      const specFilteredProducts = effectiveItemKey
                        ? genderFilteredProducts.filter(
                            (p) => resolveProductMasterItem(p)?.itemKey === effectiveItemKey
                          )
                        : [];

                      return (
                        <div className="flex items-end gap-2 relative">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                            <div>
                              <span className="text-[9px] font-bold uppercase text-zinc-400 block mb-0.5">
                                Item ({genderLabel(gender)})
                              </span>
                              <select
                                value={effectiveItemKey}
                                disabled={!gender}
                                onChange={(e) => {
                                  const nextItemKey = e.target.value;
                                  const pickedItem = itemsForSelectedGender.find((it) => it.itemKey === nextItemKey);
                                  setComponents((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...row,
                                            selected_item_key: nextItemKey,
                                            product_id: null,
                                            art_number: '',
                                            product_name: pickedItem?.itemName || `Garment ${idx + 1}`,
                                          }
                                        : row
                                    )
                                  );
                                }}
                                className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl font-bold text-xs disabled:opacity-50"
                              >
                                <option value="">
                                  {!gender
                                    ? 'Select gender first'
                                    : itemsForSelectedGender.length === 0
                                    ? 'No items for this gender'
                                    : 'Select item...'}
                                </option>
                                {itemsForSelectedGender.map((it) => (
                                  <option key={it.itemKey} value={it.itemKey}>
                                    {it.itemCode ? `${it.itemCode} - ` : ''}
                                    {it.itemName}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <span className="text-[9px] font-bold uppercase text-zinc-400 block mb-0.5">
                                Specification
                              </span>
                              <select
                                value={comp.product_id ? String(comp.product_id) : ''}
                                disabled={!gender || !effectiveItemKey}
                                onChange={(e) => {
                                  const pid = e.target.value;
                                  const matched = products.find((p) => String(p.id) === pid);
                                  if (!matched) {
                                    setComponents((prev) =>
                                      prev.map((row, rIdx) =>
                                        rIdx === idx ? { ...row, product_id: null, art_number: '' } : row
                                      )
                                    );
                                    return;
                                  }
                                  const resolved = resolveProductConsumption(matched, currentDeptName);
                                  const targetFab =
                                    fabrics.find((f) => String(f.id) === String(matched.fabric_id)) ||
                                    fabrics.find((f) => String(f.id) === String(comp.fabric_id)) ||
                                    fabrics[0];

                                  setComponents((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...row,
                                            selected_item_key: effectiveItemKey,
                                            product_id: matched.id,
                                            art_number: matched.art_number || '',
                                            product_name: matched.name || 'Garment',
                                            fabric_id: targetFab ? String(targetFab.id) : row.fabric_id,
                                            fabric_name: targetFab ? formatFabricDisplayName(targetFab) : row.fabric_name,
                                            rate_per_meter: targetFab ? getFabricRate(targetFab) : row.rate_per_meter,
                                            base_meters_58: resolved.meters,
                                            meters_per_piece: convertForWidth(resolved.meters, targetFab?.width),
                                            length_source: resolved.source,
                                            additional_fabrics: [],
                                            trims: [],
                                          }
                                        : row
                                    )
                                  );
                                }}
                                className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl font-bold text-xs disabled:opacity-50"
                              >
                                <option value="">
                                  {!effectiveItemKey
                                    ? 'Select item first'
                                    : specFilteredProducts.length === 0
                                    ? 'No specifications available'
                                    : 'Select specification...'}
                                </option>
                                {specFilteredProducts.map((p) => {
                                  const specLabel =
                                    formatSpecificationDisplayName(p, masterItems) ||
                                    formatProductDisplayName(p, masterItems) ||
                                    p.name;
                                  const prodMeta = resolveProductMasterItem(p);
                                  const matchedMaster = (masterItems || []).find(
                                    (mi: any) =>
                                      (prodMeta?.itemId && String(mi.id) === String(prodMeta.itemId)) ||
                                      (prodMeta?.itemCode && String(mi.code).toUpperCase() === String(prodMeta.itemCode).toUpperCase())
                                  );
                                  const specs = Array.isArray(matchedMaster?.art_item_specifications)
                                    ? matchedMaster.art_item_specifications
                                    : [];
                                  const specId = p.specification_id || p.item_specification_id;
                                  const specNameLower = specLabel.toLowerCase().trim();
                                  const matchedSpec = specs.find(
                                    (s: any) =>
                                      (specId && String(s.id) === String(specId)) ||
                                      (s.name && String(s.name).toLowerCase().trim() === specNameLower)
                                  );
                                  let specCode = matchedSpec?.code ? String(matchedSpec.code).trim() : '';
                                  if (!specCode && p.art_number && String(p.art_number).includes('-')) {
                                    const rawFirst = String(p.art_number).split('-')[0] || '';
                                    const itemCodeStr = prodMeta?.itemCode || '';
                                    if (itemCodeStr && rawFirst.toUpperCase().startsWith(itemCodeStr.toUpperCase())) {
                                      specCode = rawFirst.slice(itemCodeStr.length);
                                    }
                                  }
                                  const cleanSpecLabel = specCode
                                    ? specLabel
                                        .replace(
                                          new RegExp(
                                            `\\s*\\[${specCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]$`,
                                            'i'
                                          ),
                                          ''
                                        )
                                        .trim()
                                    : specLabel;
                                  return (
                                    <option key={p.id} value={String(p.id)}>
                                      {specCode ? `${specCode} - ` : ''}
                                      {cleanSpecLabel} ({p.art_number})
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          </div>

                      {matchedProd && (
                        <div
                          className="relative"
                          onMouseEnter={() => setHoveredInfoIdx(idx)}
                          onMouseLeave={() => setHoveredInfoIdx((cur) => (cur === idx ? null : cur))}
                        >
                          <button
                            type="button"
                            onClick={() => setHoveredInfoIdx((cur) => (cur === idx ? null : idx))}
                            className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 flex items-center justify-center cursor-pointer"
                            title="View garment description, fabric lengths & trims"
                          >
                            <Info size={14} />
                          </button>

                          {hoveredInfoIdx === idx && (
                            <div className="absolute right-0 top-full mt-1.5 w-80 bg-white rounded-2xl shadow-2xl border border-zinc-200 p-3.5 z-[120] space-y-2 text-[11px]">
                              <div className="border-b border-zinc-100 pb-1.5">
                                <p className="font-black text-zinc-900">
                                  {matchedProd.name} ({matchedProd.art_number})
                                </p>
                                <p className="text-[10px] text-zinc-500 mt-0.5 leading-snug">
                                  {matchedProd.description || 'No description available.'}
                                </p>
                              </div>

                              <div className="space-y-1">
                                <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">
                                  Fabric Consumption ({currentDeptName})
                                </p>
                                <p className="font-semibold text-zinc-800">
                                  Main Fabric (58&quot;): <strong>{prodCons?.meters} m</strong>
                                  {compFab?.width && String(compFab.width).replace(/[^0-9]/g, '') !== '58' && (
                                    <span className="text-sky-700 ml-1">
                                      → {convertForWidth(prodCons?.meters || 0, compFab.width)} m ({compFab.width})
                                    </span>
                                  )}
                                </p>
                                {prodCons && prodCons.att1 > 0 && (
                                  <p className="text-zinc-600">Additional Fabric 1: <strong>{prodCons.att1} m</strong></p>
                                )}
                                {prodCons && prodCons.att2 > 0 && (
                                  <p className="text-zinc-600">Additional Fabric 2: <strong>{prodCons.att2} m</strong></p>
                                )}
                              </div>

                              <div className="space-y-1 pt-1 border-t border-zinc-100">
                                <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">
                                  Configured Trims &amp; Qty
                                </p>
                                {Array.isArray(matchedProd.trims) && matchedProd.trims.length > 0 ? (
                                  <ul className="space-y-0.5">
                                    {matchedProd.trims.map((tr: any, tIdx: number) => (
                                      <li key={tIdx} className="flex justify-between text-zinc-700">
                                        <span>{tr.name || tr.category}</span>
                                        <span className="font-mono font-bold">
                                          {tr.count} {tr.uom}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-zinc-400 italic">No default trims configured.</p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {components.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setComponents((prev) => prev.filter((_, rIdx) => rIdx !== idx));
                            setActiveCompIdx((cur) => Math.max(0, Math.min(cur, components.length - 2)));
                          }}
                          className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                          title="Remove Garment"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                        </div>
                      );
                    })()}

                    {/* Assigned Main Fabric + Rate */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                      <div className={simplifiedMode ? 'sm:col-span-4' : 'sm:col-span-3'}>
                        <span className="text-[9px] font-bold uppercase text-zinc-400 block mb-0.5">
                          Assigned Main Fabric
                        </span>
                        <select
                          value={comp.fabric_id || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const fab = fabrics.find((f) => String(f.id) === val);
                            setComponents((prev) =>
                              prev.map((row, rIdx) => {
                                if (rIdx !== idx) return row;
                                const base58 =
                                  row.base_meters_58 ??
                                  (matchedProd
                                    ? resolveProductConsumption(matchedProd, currentDeptName).meters
                                    : row.meters_per_piece);
                                return {
                                  ...row,
                                  fabric_id: val,
                                  fabric_name: fab ? formatFabricDisplayName(fab) : '',
                                  rate_per_meter: getFabricRate(fab),
                                  base_meters_58: base58,
                                  meters_per_piece:
                                    row.length_source === 'manual'
                                      ? row.meters_per_piece
                                      : convertForWidth(base58, fab?.width),
                                };
                              })
                            );
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-zinc-200 rounded-lg font-bold text-[11px]"
                        >
                          <option value="">Select Main Fabric...</option>
                          {fabrics.map((f) => (
                            <option key={f.id} value={String(f.id)}>
                              {formatFabricDisplayName(f)} ({f.code})
                            </option>
                          ))}
                        </select>
                      </div>

                      {!simplifiedMode && (
                        <div>
                          <span className="text-[9px] font-bold uppercase text-zinc-400 block mb-0.5">Rate / m</span>
                          <div className="flex items-center bg-white border border-zinc-200 rounded-lg px-2 py-1.5">
                            <span className="text-[10px] text-zinc-400 mr-1">₹</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={comp.rate_per_meter ?? 0}
                              onChange={(e) =>
                                setComponents((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? { ...row, rate_per_meter: Math.max(0, parseFloat(e.target.value || '0') || 0) }
                                      : row
                                  )
                                )
                              }
                              className="w-full font-mono font-bold text-right focus:outline-none text-[11px]"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Qty / Person, Length / Pc, Per Person */}
                    <div className={`grid ${simplifiedMode ? 'grid-cols-1 max-w-[180px]' : 'grid-cols-3'} gap-2 items-center`}>
                      <div>
                        <span className="text-[9px] font-bold uppercase text-zinc-400 block mb-0.5">Qty / Person</span>
                        <div className="flex items-center bg-white border border-zinc-200 rounded-lg px-2 py-1">
                          <input
                            type="number"
                            min={1}
                            value={comp.pieces_per_set}
                            onChange={(e) =>
                              setComponents((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? { ...row, pieces_per_set: Math.max(1, parseInt(e.target.value || '1', 10) || 1) }
                                    : row
                                )
                              )
                            }
                            className="w-full font-mono font-bold text-center focus:outline-none"
                          />
                          <span className="text-[10px] text-zinc-400 ml-1">pcs</span>
                        </div>
                      </div>

                      {!simplifiedMode && (
                        <>
                          <div>
                            <span className="text-[9px] font-bold uppercase text-zinc-400 flex items-center justify-between mb-0.5">
                              <span>Length / Pc</span>
                              <span className="flex items-center gap-1">
                                {compFab?.width && String(compFab.width).replace(/[^0-9]/g, '') !== '58' && (
                                  <span className="text-[8px] px-1 rounded bg-sky-50 text-sky-700 font-black">
                                    58&quot;→{String(compFab.width).replace(/[^0-9]/g, '')}&quot;
                                  </span>
                                )}
                                {comp.length_source && comp.product_id && comp.length_source !== 'manual' && (
                                  <span className="text-[8px] px-1 rounded bg-emerald-50 text-emerald-700 font-black">
                                    {comp.length_source === 'matrix' ? 'Matrix' : 'Default'}
                                  </span>
                                )}
                              </span>
                            </span>
                            <div className="flex items-center bg-white border border-zinc-200 rounded-lg px-2 py-1">
                              <input
                                type="number"
                                min={0.01}
                                step="0.01"
                                value={comp.meters_per_piece}
                                onChange={(e) =>
                                  setComponents((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...row,
                                            meters_per_piece: Math.max(0, parseFloat(e.target.value || '0') || 0),
                                            length_source: 'manual',
                                          }
                                        : row
                                    )
                                  )
                                }
                                className="w-full font-mono font-bold text-center focus:outline-none"
                              />
                              <span className="text-[10px] text-zinc-400 ml-1">m</span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[9px] font-bold uppercase text-zinc-400 block mb-0.5">Per Person</span>
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-mono font-black text-zinc-800">
                              {rowTotalM} m
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Additional Fabrics & Trims Buttons + Lists */}
                    <div className="pt-2 border-t border-zinc-200/70 space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            const defFab = fabrics[0];
                            setComponents((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? {
                                      ...row,
                                      additional_fabrics: [
                                        ...(row.additional_fabrics || []),
                                        {
                                          fabric_id: defFab ? String(defFab.id) : '',
                                          fabric_name: defFab ? formatFabricDisplayName(defFab) : '',
                                          base_meters_58: 0.25,
                                          meters_per_piece: convertForWidth(0.25, defFab?.width),
                                          rate_per_meter: getFabricRate(defFab),
                                          length_source: 'default',
                                        },
                                      ],
                                    }
                                  : row
                              )
                            );
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-sky-700 hover:underline cursor-pointer"
                        >
                          <Layers size={11} /> + Add Additional Fabric
                        </button>

                        {!simplifiedMode && (
                          <button
                            type="button"
                            onClick={() => {
                              const defTrim = trimsCatalog[0];
                              setComponents((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? {
                                        ...row,
                                        trims: [
                                          ...(row.trims || []),
                                          {
                                            trim_id: defTrim ? String(defTrim.id) : '',
                                            trim_name: defTrim?.name || 'Trim',
                                            category: defTrim?.category?.name,
                                            uom: defTrim?.uom || 'Pcs',
                                            qty_per_piece: 1,
                                            unit_price: Number(defTrim?.unit_price || 0),
                                          },
                                        ],
                                      }
                                    : row
                                )
                              );
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-amber-700 hover:underline cursor-pointer"
                          >
                            <Tag size={11} /> + Add Trim
                          </button>
                        )}
                      </div>

                      {(comp.additional_fabrics || []).map((af, afIdx) => (
                        <div key={afIdx} className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-xl border border-sky-100">
                          <select
                            value={af.fabric_id}
                            onChange={(e) => {
                              const fId = e.target.value;
                              const fab = fabrics.find((f) => String(f.id) === fId);
                              setComponents((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? {
                                        ...row,
                                        additional_fabrics: (row.additional_fabrics || []).map((item, i) =>
                                          i === afIdx
                                            ? {
                                                ...item,
                                                fabric_id: fId,
                                                fabric_name: fab ? formatFabricDisplayName(fab) : '',
                                                rate_per_meter: getFabricRate(fab),
                                                meters_per_piece:
                                                  item.length_source === 'manual'
                                                    ? item.meters_per_piece
                                                    : convertForWidth(item.base_meters_58 ?? item.meters_per_piece, fab?.width),
                                              }
                                            : item
                                        ),
                                      }
                                    : row
                                )
                              );
                            }}
                            className={`${simplifiedMode ? 'col-span-11' : 'col-span-6'} px-2 py-1 bg-zinc-50 border border-zinc-200 rounded-lg text-[10px] font-bold`}
                          >
                            <option value="">Select Additional Fabric...</option>
                            {fabrics.map((f) => (
                              <option key={f.id} value={String(f.id)}>
                                {formatFabricDisplayName(f)} ({f.code})
                              </option>
                            ))}
                          </select>
                          {!simplifiedMode && (
                            <>
                              <div className="col-span-3 flex items-center bg-zinc-50 border border-zinc-200 rounded-lg px-1.5 py-1">
                                <input
                                  type="number"
                                  min={0.01}
                                  step="0.01"
                                  value={af.meters_per_piece}
                                  onChange={(e) =>
                                    setComponents((prev) =>
                                      prev.map((row, rIdx) =>
                                        rIdx === idx
                                          ? {
                                              ...row,
                                              additional_fabrics: (row.additional_fabrics || []).map((item, i) =>
                                                i === afIdx
                                                  ? {
                                                      ...item,
                                                      meters_per_piece: Math.max(0, parseFloat(e.target.value || '0') || 0),
                                                      length_source: 'manual',
                                                    }
                                                  : item
                                              ),
                                            }
                                          : row
                                      )
                                    )
                                  }
                                  className="w-full font-mono font-bold text-center text-[10px] bg-transparent focus:outline-none"
                                />
                                <span className="text-[9px] text-zinc-400">m</span>
                              </div>
                              <div className="col-span-2 text-right font-mono text-[10px] font-bold text-zinc-600">
                                ₹{Number(af.rate_per_meter || 0).toFixed(0)}/m
                              </div>
                            </>
                          )}
                          <div className="col-span-1 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setComponents((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? {
                                          ...row,
                                          additional_fabrics: (row.additional_fabrics || []).filter((_, i) => i !== afIdx),
                                        }
                                      : row
                                  )
                                )
                              }
                              className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        </div>
                      ))}

                      {(comp.trims || []).map((tr, trIdx) => (
                        <div key={trIdx} className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-xl border border-amber-100">
                          <select
                            value={tr.trim_id}
                            onChange={(e) => {
                              const tId = e.target.value;
                              const found = trimsCatalog.find((tc) => String(tc.id) === tId);
                              setComponents((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? {
                                        ...row,
                                        trims: (row.trims || []).map((item, i) =>
                                          i === trIdx
                                            ? {
                                                ...item,
                                                trim_id: tId,
                                                trim_name: found?.name || 'Trim',
                                                category: found?.category?.name,
                                                uom: found?.uom || 'Pcs',
                                                unit_price: Number(found?.unit_price || 0),
                                              }
                                            : item
                                        ),
                                      }
                                    : row
                                )
                              );
                            }}
                            className="col-span-6 px-2 py-1 bg-zinc-50 border border-zinc-200 rounded-lg text-[10px] font-bold"
                          >
                            <option value="">Select Trim...</option>
                            {trimsCatalog.map((tc) => (
                              <option key={tc.id} value={String(tc.id)}>
                                {tc.name} ({tc.uom})
                              </option>
                            ))}
                          </select>
                          <div className="col-span-3 flex items-center bg-zinc-50 border border-zinc-200 rounded-lg px-1.5 py-1">
                            <input
                              type="number"
                              min={0.1}
                              step="0.1"
                              value={tr.qty_per_piece}
                              onChange={(e) =>
                                setComponents((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? {
                                          ...row,
                                          trims: (row.trims || []).map((item, i) =>
                                            i === trIdx
                                              ? { ...item, qty_per_piece: Math.max(0, parseFloat(e.target.value || '0') || 0) }
                                              : item
                                          ),
                                        }
                                      : row
                                  )
                                )
                              }
                              className="w-full font-mono font-bold text-center text-[10px] bg-transparent focus:outline-none"
                            />
                            <span className="text-[9px] text-zinc-400 ml-0.5">{tr.uom}</span>
                          </div>
                          <div className="col-span-2 text-right font-mono text-[10px] font-bold text-zinc-600">
                            ₹{Number(tr.unit_price || 0).toFixed(0)}
                          </div>
                          <div className="col-span-1 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setComponents((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? { ...row, trims: (row.trims || []).filter((_, i) => i !== trIdx) }
                                      : row
                                  )
                                )
                              }
                              className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Live Plain-English Summary */}
          {!simplifiedMode && (
            <div className="p-4 rounded-2xl bg-[#FFF1F1] border border-[#C82A2B]/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase text-[#9E1B1D]">Total Calculation</p>
                <p className="text-xs font-bold text-zinc-800 mt-0.5">
                  {membersCount} {gender} × {summaryStats.metersPerPerson.toFixed(2)} m/person ={' '}
                  <strong>{summaryStats.totalMeters.toFixed(2)} m</strong>
                </p>
                {summaryStats.trimCostPerPerson > 0 && (
                  <p className="text-[10px] font-semibold text-zinc-500 mt-0.5">
                    Includes ₹{summaryStats.trimCostPerPerson.toLocaleString('en-IN', { maximumFractionDigits: 2 })} trims
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-lg font-black font-mono text-[#C82A2B]">{summaryStats.totalMeters.toFixed(2)} m</p>
                <p className="text-xs font-black font-mono text-zinc-900">
                  ₹{summaryStats.totalValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:bg-zinc-200/60 cursor-pointer"
          >
            Cancel
          </button>
          {!editingDraft && getAvailableGenders().length > 1 && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => saveDraftInternal(true)}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              Save &amp; Switch Gender
            </button>
          )}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => saveDraftInternal(false)}
            className="px-5 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Draft'}
          </button>
        </div>
      </div>
    </div>

    {isDeptPickerOpen && (
      <div
        className="fixed inset-0 z-[270] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        onClick={() => setIsDeptPickerOpen(false)}
      >
        <div
          className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[80vh]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 bg-[#fdfbf7] border-b border-zinc-100 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-black text-zinc-900">Select Departments</h4>
              <p className="text-[11px] text-zinc-500">
                {selectedDeptIds.length} of {effectiveDepartments.length} selected for this draft
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsDeptPickerOpen(false)}
              className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4 space-y-3 flex-1 overflow-y-auto custom-scrollbar">
            {departmentGroups.length > 0 && (
              <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 block">
                  Select by Department Group
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {departmentGroups.map((grp) => {
                    const isGroupSelected =
                      grp.deptIds.length > 0 &&
                      grp.deptIds.every((id) => selectedDeptIds.includes(id)) &&
                      selectedDeptIds.length === grp.deptIds.length;
                    return (
                      <button
                        key={grp.name}
                        type="button"
                        onClick={() => {
                          handleDeptsOrGenderChange(grp.deptIds, gender);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition ${
                          isGroupSelected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        {grp.name} ({grp.deptIds.length})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                Customer Departments ({effectiveDepartments.length})
              </span>
              {effectiveDepartments.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = effectiveDepartments.every((d) =>
                      selectedDeptIds.includes(String(d.id))
                    );
                    handleDeptsOrGenderChange(
                      allSelected
                        ? [String(effectiveDepartments[0].id)]
                        : effectiveDepartments.map((d) => String(d.id)),
                      gender
                    );
                  }}
                  className="text-xs font-black text-[#C82A2B] hover:underline cursor-pointer"
                >
                  {effectiveDepartments.every((d) => selectedDeptIds.includes(String(d.id)))
                    ? 'Reset to 1'
                    : 'Select All'}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {effectiveDepartments.map((d) => {
                const dId = String(d.id);
                const active = selectedDeptIds.includes(dId);
                const deptCount = countTotalMembersForDept(dId);
                return (
                  <button
                    key={dId}
                    type="button"
                    onClick={() => toggleDepartment(dId)}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition ${
                      active
                        ? 'bg-[#FFF1F1] border-[#C82A2B] text-[#9E1B1D]'
                        : 'bg-white border-zinc-200 hover:bg-zinc-50 text-zinc-700'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          active
                            ? 'bg-[#C82A2B] border-[#C82A2B] text-white'
                            : 'border-zinc-300 bg-white'
                        }`}
                      >
                        {active && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span className="truncate">{d.name}</span>
                      {d.department_group && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[9px] font-black uppercase shrink-0">
                          {d.department_group}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                      {Number(d.expected_count || 0) > 0
                        ? `${deptCount} / ${Number(d.expected_count)} entities`
                        : `${deptCount} entities`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-5 py-3.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end">
            <button
              type="button"
              onClick={() => setIsDeptPickerOpen(false)}
              className="px-5 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              Done ({selectedDeptIds.length})
            </button>
          </div>
        </div>
      </div>
    )}
    </>,
    document.body
  );
};
