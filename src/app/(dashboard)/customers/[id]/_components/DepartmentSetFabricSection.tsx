'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Scissors,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  X,
  Users,
  ArrowRight,
  Loader2,
  Info,
  Layers,
  Tag,
} from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { useArtGenders, matchesGenderValue, matchesHubGender } from '@/lib/artGenders';
import { convertFabricMetersByWidth } from '@/app/(dashboard)/marketing/quotations/_lib/fabricWidthConverter';

interface AdditionalFabricRow {
  fabric_id: string;
  fabric_name?: string;
  base_meters_58?: number;
  meters_per_piece: number;
  rate_per_meter: number;
  length_source?: 'matrix' | 'default' | 'manual';
}

interface TrimRow {
  trim_id: string;
  trim_name: string;
  category?: string;
  uom: string;
  qty_per_piece: number;
  unit_price: number;
}

interface ComponentRow {
  product_id?: number | string | null;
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

interface SetFabricDraft {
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
  quotation_id?: number | null;
  fabrics?: any;
  quotations?: { id: number; quotation_no: string; status: string } | null;
}

interface DepartmentSetFabricSectionProps {
  organizationId: number | string;
  departments: Array<{ id: number | string; name: string }>;
  entities: Array<{ id: number | string; department_id?: number | string | null; gender?: string | null }>;
  isClientUser: boolean;
  onQuotationCreated?: (quotationId: number) => void;
  presetDeptTrigger?: { deptId: string; nonce: number } | null;
}

function computeFabricRateFromSam(fab: any, inwardRates: any[], fabricMargins: any[]): number {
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

  const retailDirect = (fabricMargins || []).find(
    (m) => String(m.sales_type || '').toUpperCase() === 'RETAIL' && String(m.customer_type || '').toUpperCase() === 'DIRECT'
  );
  const brandTier = String(fab.brand_type || '').toUpperCase();
  let marginPct = 100;
  if (retailDirect) {
    if (brandTier.includes('SEMI') && retailDirect.semi_branded != null) marginPct = Number(retailDirect.semi_branded);
    else if (brandTier.includes('BRAND') && !brandTier.includes('NON') && retailDirect.branded != null)
      marginPct = Number(retailDirect.branded);
    else if (retailDirect.non_branded != null) marginPct = Number(retailDirect.non_branded);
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

function matchesProductGender(prodGender: string | null | undefined, targetGender: string): boolean {
  return matchesGenderValue(prodGender, targetGender, true);
}

function matchesGender(entityGender: string | null | undefined, targetGender: string): boolean {
  return matchesGenderValue(entityGender, targetGender, false);
}

function genderLabel(g: string): string {
  if (!g || g.toLowerCase() === 'all') return 'All / Unisex';
  return g;
}

export const DepartmentSetFabricSection: React.FC<DepartmentSetFabricSectionProps> = ({
  organizationId,
  departments,
  entities,
  isClientUser,
  onQuotationCreated,
  presetDeptTrigger,
}) => {
  const router = useRouter();
  const { genders: artGenders } = useArtGenders();
  const [drafts, setDrafts] = useState<SetFabricDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [trimsCatalog, setTrimsCatalog] = useState<any[]>([]);
  const [inwardRates, setInwardRates] = useState<any[]>([]);
  const [fabricMargins, setFabricMargins] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isConverting, setIsConverting] = useState(false);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<SetFabricDraft | null>(null);
  const [deptId, setDeptId] = useState<string>('');
  const [gender, setGender] = useState<string>('All');
  const [membersCount, setMembersCount] = useState<number>(1);
  const [hoveredInfoIdx, setHoveredInfoIdx] = useState<number | null>(null);
  const [activeCompIdx, setActiveCompIdx] = useState<number>(0);
  const [components, setComponents] = useState<ComponentRow[]>([
    {
      product_name: 'Shirt',
      pieces_per_set: 1,
      meters_per_piece: 1.25,
      length_source: 'default',
      fabric_id: '',
      rate_per_meter: 0,
      additional_fabrics: [],
      trims: [],
    },
  ]);
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [draftRes, fabRes, prodRes, trimRes, inwardRes, marginRes] = await Promise.allSettled([
        api.get(`/set-fabric-drafts?organization_id=${organizationId}`),
        api.get('/inventory/fabrics'),
        api.get('/products'),
        api.get('/inventory/trims'),
        api.get('/sam-management/fabric/inward-transportation'),
        api.get('/sam-management/fabric/margins'),
      ]);
      if (draftRes.status === 'fulfilled') setDrafts(draftRes.value.data || []);
      if (fabRes.status === 'fulfilled') setFabrics(fabRes.value.data || []);
      if (prodRes.status === 'fulfilled') {
        const allProds = prodRes.value.data || [];
        setProducts(allProds.filter((p: any) => !isAccessoryOrTrade(p)));
      }
      if (trimRes.status === 'fulfilled') setTrimsCatalog(trimRes.value.data || []);
      if (inwardRes.status === 'fulfilled') setInwardRates(inwardRes.value.data || []);
      if (marginRes.status === 'fulfilled') setFabricMargins(marginRes.value.data || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getFabricRate = useCallback(
    (fab: any) => computeFabricRateFromSam(fab, inwardRates, fabricMargins),
    [inwardRates, fabricMargins]
  );

  const countMembersForDeptAndGender = useCallback(
    (targetDeptId: string, targetGender: string) => {
      const deptObj = departments.find((d) => String(d.id) === String(targetDeptId));
      const isMain = (deptObj?.name || '').trim().toLowerCase() === 'main';
      return (entities || []).filter((e) => {
        const deptMatches =
          String(e.department_id || '') === String(targetDeptId) || (isMain && !e.department_id);
        return deptMatches && matchesGender(e.gender, targetGender);
      }).length;
    },
    [entities, departments]
  );

  const hubGenderNames = useMemo(() => artGenders.map((ag) => ag.name), [artGenders]);

  const getAvailableGenders = useCallback(
    (_targetDeptId?: string): string[] => {
      const list = artGenders.map((ag) => ag.name);
      if (!list.some((g) => g.toLowerCase() === 'all')) list.push('All');
      return list;
    },
    [artGenders]
  );

  const openCreateModal = useCallback(
    (presetDeptId?: string, presetGender?: string) => {
      const initialDept = presetDeptId || (departments[0] ? String(departments[0].id) : 'main');
      const avail = getAvailableGenders(initialDept);
      const resolvedGender = presetGender && avail.includes(presetGender) ? presetGender : avail[0] || 'All';
      const defaultFab = fabrics[0];
      const defaultFabId = defaultFab ? String(defaultFab.id) : '';
      const defaultFabRate = getFabricRate(defaultFab);
      const detectedCount = countMembersForDeptAndGender(initialDept, resolvedGender);
      setEditingDraft(null);
      setDeptId(initialDept);
      setGender(resolvedGender);
      setHoveredInfoIdx(null);
      setActiveCompIdx(0);
      setMembersCount(Math.max(1, detectedCount));
      setComponents([
        {
          product_name: 'Shirt',
          pieces_per_set: 1,
          meters_per_piece: convertForWidth(1.25, defaultFab?.width),
          base_meters_58: 1.25,
          length_source: 'default',
          fabric_id: defaultFabId,
          fabric_name: defaultFab ? formatFabricDisplayName(defaultFab) : '',
          rate_per_meter: defaultFabRate,
          additional_fabrics: [],
          trims: [],
        },
      ]);
      setIsModalOpen(true);
    },
    [departments, fabrics, countMembersForDeptAndGender, getAvailableGenders, getFabricRate]
  );

  useEffect(() => {
    if (presetDeptTrigger && presetDeptTrigger.nonce > 0) {
      openCreateModal(presetDeptTrigger.deptId);
    }
  }, [presetDeptTrigger, openCreateModal]);

  const openEditModal = (d: SetFabricDraft) => {
    setEditingDraft(d);
    setDeptId(d.department_id ? String(d.department_id) : 'main');
    setGender(d.gender || 'All');
    setMembersCount(d.members_count);
    setHoveredInfoIdx(null);
    setActiveCompIdx(0);
    const fallbackFab = fabrics.find((f) => String(f.id) === String(d.fabric_id));
    setComponents(
      Array.isArray(d.components) && d.components.length > 0
        ? d.components.map((c) => {
            const compFab = fabrics.find((f) => String(f.id) === String(c.fabric_id || d.fabric_id));
            const resolvedRate =
              Number(c.rate_per_meter) > 0
                ? Number(c.rate_per_meter)
                : getFabricRate(compFab) || Number(d.rate_per_meter || 0);
            return {
              ...c,
              fabric_id: c.fabric_id || String(d.fabric_id || ''),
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
              fabric_id: String(d.fabric_id || ''),
              rate_per_meter: Number(d.rate_per_meter || 0),
              additional_fabrics: [],
              trims: [],
            },
          ]
    );
    setIsModalOpen(true);
  };

  const handleDeptOrGenderChange = (nextDeptId: string, nextGender: string) => {
    const avail = getAvailableGenders(nextDeptId);
    const resolvedGender = avail.includes(nextGender) ? nextGender : avail[0];
    setDeptId(nextDeptId);
    setGender(resolvedGender);
    if (!editingDraft) {
      setMembersCount(Math.max(1, countMembersForDeptAndGender(nextDeptId, resolvedGender)));
    }
    const deptObj = departments.find((d) => String(d.id) === String(nextDeptId));
    const nextDeptName = deptObj?.name || '';
    setComponents((prev) =>
      prev.map((row) => {
        if (!row.product_id) return row;
        const prod = products.find((p) => String(p.id) === String(row.product_id));
        if (!prod) return row;
        // Clear product if it does not match the newly selected gender
        if (!matchesHubGender(prod.gender, resolvedGender, hubGenderNames)) {
          return { ...row, product_id: null, art_number: '' };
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

  const genderFilteredProducts = useMemo(
    () => products.filter((p) => matchesHubGender(p.gender, gender, hubGenderNames)),
    [products, gender, hubGenderNames]
  );

  // Compute totals across all garments (main fabric + additional fabrics + trims)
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
    const deptObj = departments.find((d) => String(d.id) === String(deptId));
    const deptName = deptObj?.name || 'Main';
    const autoTitle = gender === 'All' ? `${deptName} — Uniform Kit` : `${deptName} — ${genderLabel(gender)}`;

    setIsSaving(true);
    try {
      const payload = {
        organization_id: Number(organizationId),
        department_id: deptId && deptId !== 'main' ? Number(deptId) : null,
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

      if (editingDraft) {
        await api.put(`/set-fabric-drafts/${editingDraft.id}`, payload);
        toast.success('Set Fabric Draft updated');
      } else {
        await api.post('/set-fabric-drafts', payload);
        toast.success(`Saved ${autoTitle}`);
      }
      await loadData();

      if (addAnotherGender && !editingDraft) {
        const nonAll = getAvailableGenders(deptId).filter((g) => g !== 'All');
        const curIdx = nonAll.indexOf(gender);
        const nextGender = nonAll[(curIdx + 1) % Math.max(1, nonAll.length)] || nonAll[0] || 'All';
        handleDeptOrGenderChange(deptId, nextGender);
      } else {
        setIsModalOpen(false);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save draft');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDraft = async (id: number) => {
    try {
      await api.delete(`/set-fabric-drafts/${id}`);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      toast.success('Draft deleted');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to delete draft');
    }
  };

  const handleConvertToQuotation = async () => {
    if (selectedIds.length === 0) return;
    setIsConverting(true);
    try {
      const idsParam = selectedIds.join(',');
      router.push(`/marketing/quotations?action=create&orgId=${organizationId}&importDraftIds=${idsParam}`);
    } finally {
      setIsConverting(false);
    }
  };

  const unconvertedDrafts = drafts.filter((d) => d.status === 'Draft');
  const currentDeptName = departments.find((d) => String(d.id) === String(deptId))?.name || 'Department';

  const groupedDrafts = useMemo(() => {
    const map = new Map<string, SetFabricDraft[]>();
    for (const d of drafts) {
      const key = d.department_name || 'Main';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(d);
    }
    return Array.from(map.entries());
  }, [drafts]);

  return (
    <div className="bg-white p-6 rounded-[2rem] border border-zinc-100 shadow-sm space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-zinc-900 flex items-center gap-2">
            <Scissors size={16} className="text-[#C82A2B]" />
            Set Fabric Drafts
          </h4>
          <p className="text-xs text-zinc-500 mt-0.5">
            Calculate fabric per department &amp; gender, then convert selected drafts into a Fabric-Only Quotation.
          </p>
        </div>

        {!isClientUser && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {unconvertedDrafts.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    unconvertedDrafts.every((d) => selectedIds.includes(d.id))
                      ? []
                      : unconvertedDrafts.map((d) => d.id)
                  )
                }
                className="h-9 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-[10px] font-black uppercase tracking-wider cursor-pointer"
              >
                {unconvertedDrafts.every((d) => selectedIds.includes(d.id))
                  ? 'Deselect All'
                  : `Select All (${unconvertedDrafts.length})`}
              </button>
            )}
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleConvertToQuotation}
                disabled={isConverting}
                className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isConverting ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
                Add to Quotation ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="h-9 px-3.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus size={13} />
              New Set Fabric Draft
            </button>
          </div>
        )}
      </div>

      {/* Scannable Department Cards */}
      {loading ? (
        <div className="py-6 text-center text-xs text-zinc-400 font-bold">Loading set fabric drafts...</div>
      ) : groupedDrafts.length === 0 ? (
        <div className="py-8 text-center bg-zinc-50/70 rounded-2xl border border-dashed border-zinc-200 text-xs text-zinc-500">
          No set fabric drafts yet. Click <strong>Set Fabric</strong> on any department row above to start.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groupedDrafts.map(([deptName, deptDrafts]) => {
            const deptTotalMeters = deptDrafts.reduce((s, d) => s + Number(d.total_meters || 0), 0);
            return (
              <div key={deptName} className="rounded-2xl border border-zinc-200 bg-zinc-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-200/70 pb-2">
                  <span className="text-xs font-black text-zinc-900">{deptName}</span>
                  <span className="text-xs font-mono font-black text-[#C82A2B]">Total: {deptTotalMeters.toFixed(2)} m</span>
                </div>

                <div className="space-y-2">
                  {deptDrafts.map((d) => {
                    const isConverted = d.status === 'Converted';
                    const checked = selectedIds.includes(d.id);
                    const draftMultiplier = Math.max(1, Number(d.members_count || 1)) * Math.max(1, Number(d.sets_per_member || 1));
                    const fallbackRate = Number(d.rate_per_meter || getFabricRate(d.fabrics) || 0);
                    const estValue = (d.components || []).length > 0
                      ? (d.components || []).reduce((sum, c) => {
                          const pcs = Math.max(1, Number(c.pieces_per_set) || 1);
                          const mainRate = Number(c.rate_per_meter ?? fallbackRate);
                          const mainCost = draftMultiplier * pcs * (Number(c.meters_per_piece) || 0) * mainRate;
                          const addCost = (c.additional_fabrics || []).reduce(
                            (s, af) => s + draftMultiplier * pcs * (Number(af.meters_per_piece) || 0) * Number(af.rate_per_meter ?? mainRate),
                            0
                          );
                          const trimCost = (c.trims || []).reduce(
                            (s, tr) => s + draftMultiplier * pcs * (Number(tr.qty_per_piece) || 0) * (Number(tr.unit_price) || 0),
                            0
                          );
                          return sum + mainCost + addCost + trimCost;
                        }, 0)
                      : Number(d.total_meters || 0) * fallbackRate;
                    return (
                      <div
                        key={d.id}
                        className={`p-3 rounded-xl border bg-white flex items-start gap-2.5 transition-all ${
                          checked ? 'border-[#C82A2B] ring-2 ring-[#C82A2B]/10' : 'border-zinc-200'
                        }`}
                      >
                        {!isConverted && !isClientUser && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                checked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                              )
                            }
                            className="mt-1 accent-[#C82A2B] cursor-pointer"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                  matchesGenderValue(d.gender, 'Male')
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : matchesGenderValue(d.gender, 'Female')
                                      ? 'bg-pink-50 text-pink-700 border border-pink-200'
                                      : 'bg-zinc-100 text-zinc-700 border border-zinc-200'
                                }`}
                              >
                                {genderLabel(d.gender)}
                              </span>
                              <span className="text-[11px] font-bold text-zinc-600">{d.members_count} people</span>
                            </div>
                            <span className="font-mono font-black text-xs text-zinc-900">
                              {Number(d.total_meters).toFixed(2)} m
                            </span>
                          </div>

                          <p className="text-[11px] font-bold text-zinc-800 mt-1 truncate">
                            {d.fabrics ? formatFabricDisplayName(d.fabrics) : 'Fabric'}
                          </p>
                          <p className="text-[10px] text-zinc-500 mt-0.5">
                            {(d.components || [])
                              .map((c) => {
                                const addSum = (c.additional_fabrics || []).reduce((s, af) => s + (Number(af.meters_per_piece) || 0), 0);
                                return addSum > 0
                                  ? `${c.pieces_per_set}× ${c.product_name} (${c.meters_per_piece}m + ${addSum.toFixed(2)}m addl)`
                                  : `${c.pieces_per_set}× ${c.product_name} (${c.meters_per_piece}m)`;
                              })
                              .join(' + ')}
                          </p>

                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-100">
                            <span className="text-[10px] font-mono font-bold text-zinc-500">
                              Est. ₹{estValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </span>

                            <div className="flex items-center gap-1.5">
                              {isConverted ? (
                                <button
                                  type="button"
                                  onClick={() => d.quotation_id && onQuotationCreated && onQuotationCreated(d.quotation_id)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                                >
                                  <CheckCircle2 size={10} />
                                  {d.quotations?.quotation_no || 'View Quote'}
                                </button>
                              ) : !isClientUser ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(d)}
                                    className="p-1 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                                    title="Edit"
                                  >
                                    <Edit2 size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDraft(d.id)}
                                    className="p-1 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    title="Delete"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Set Fabric Calculator Modal (Per-Garment Fabric, Additional Fabrics, Trims & Info Hover) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[92vh]">
            {/* Header */}
            <div className="px-6 py-4 bg-[#fdfbf7] border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center">
                  <Scissors size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-zinc-900">
                    {editingDraft ? 'Edit Set Fabric Draft' : 'Set Fabric Calculator'}
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Assign fabrics &amp; trims per garment · Quote shows Total Fabric Meters only
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar text-xs">
              {/* Step 1: Department, Entities Count & Gender */}
              <div className="space-y-4 p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/80">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-7">
                    <label className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block mb-1.5">
                      Department *
                    </label>
                    <select
                      value={deptId}
                      onChange={(e) => handleDeptOrGenderChange(e.target.value, gender)}
                      className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl font-bold text-xs"
                    >
                      {departments.length === 0 ? (
                        <option value="main">Main (No Departments Added)</option>
                      ) : (
                        departments.map((d) => (
                          <option key={d.id} value={String(d.id)}>
                            {d.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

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
                    <p className="text-[10px] text-zinc-400 font-medium mt-1">
                      {countMembersForDeptAndGender(deptId, gender) > 0
                        ? `Auto-filled from ${countMembersForDeptAndGender(deptId, gender)} registered ${genderLabel(gender)}`
                        : `No ${genderLabel(gender)} entities added — manual count`}
                    </p>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block mb-1.5">
                    1. Select Gender ({currentDeptName})
                  </span>
                  <div className="inline-flex flex-wrap bg-zinc-200/60 p-1 rounded-xl gap-1">
                    {getAvailableGenders(deptId).map((g) => {
                      const count = countMembersForDeptAndGender(deptId, g);
                      const active = gender === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => handleDeptOrGenderChange(deptId, g)}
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
                        {/* Garment Selector + Info Hover Popover + Remove */}
                        <div className="flex items-center gap-2 relative">
                          <select
                            value={comp.product_id ? String(comp.product_id) : ''}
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
                            className="flex-1 px-3 py-2 bg-white border border-zinc-200 rounded-xl font-bold text-xs"
                          >
                            <option value="">Select Garment by Art No. ({genderLabel(gender)})...</option>
                            {genderFilteredProducts.map((p) => (
                              <option key={p.id} value={String(p.id)}>
                                {p.name} ({p.art_number})
                              </option>
                            ))}
                          </select>

                          {/* Info Hover / Click Button */}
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

                        {/* Assigned Main Fabric + Rate */}
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                          <div className="sm:col-span-3">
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
                        </div>

                        {/* Qty / Person, Length / Pc, Per Person */}
                        <div className="grid grid-cols-3 gap-2 items-center">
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
                          </div>

                          {/* Additional Fabrics Rows */}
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
                                className="col-span-6 px-2 py-1 bg-zinc-50 border border-zinc-200 rounded-lg text-[10px] font-bold"
                              >
                                <option value="">Select Additional Fabric...</option>
                                {fabrics.map((f) => (
                                  <option key={f.id} value={String(f.id)}>
                                    {formatFabricDisplayName(f)} ({f.code})
                                  </option>
                                ))}
                              </select>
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

                          {/* Trims Rows */}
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
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:bg-zinc-200/60 cursor-pointer"
              >
                Cancel
              </button>
              {!editingDraft && getAvailableGenders(deptId).filter((g) => g !== 'All').length > 1 && (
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
      )}
    </div>
  );
};
