'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Scissors,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  FileText,
  X,
  Users,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';

interface ComponentRow {
  product_id?: number | string | null;
  art_number?: string;
  product_name: string;
  pieces_per_set: number;
  meters_per_piece: number;
}

interface SetFabricDraft {
  id: number;
  organization_id: number;
  department_id: number | null;
  department_name: string;
  gender: 'All' | 'Male' | 'Female';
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

function getStaticFabricRate(fab: any): number {
  if (!fab) return 0;
  return (
    Number(
      fab.selling_price ??
        fab.rate ??
        fab.price_per_meter ??
        fab.unit_price ??
        fab.average_rate ??
        fab.cost_per_meter ??
        0
    ) || 0
  );
}

function computeFabricRateFromSam(fab: any, inwardRates: any[], fabricMargins: any[]): number {
  if (!fab) return 0;
  const hasLatestSam = Number(fab.latest_sam) > 0;
  const staticRate = getStaticFabricRate(fab);
  if (!hasLatestSam && staticRate > 0) {
    return Number(staticRate.toFixed(2));
  }

  const sam = hasLatestSam ? Number(fab.latest_sam) : 6.777;
  const purchaseCost = sam * 24;

  const cat = String(fab.garment_category || '').toUpperCase();
  const nameUpper = String(fab.name || '').toUpperCase();
  let matchedCat = 'SHIRTING';
  if (cat.includes('SUIT') || cat.includes('BLAZER') || cat.includes('COAT') || (!cat && nameUpper.includes('SUIT'))) {
    matchedCat = 'SUITING';
  } else if (cat.includes('BOTTOM') || cat.includes('PANT') || cat.includes('TROUSER') || (!cat && (nameUpper.includes('BOTTOM') || nameUpper.includes('PANT') || nameUpper.includes('TROUSER')))) {
    matchedCat = 'BOTTOM';
  }

  const widthClean = String(fab.width || '').replace(/[^0-9]/g, '');
  const matchedTransport = (inwardRates || []).find(
    (r) => String(r.item || '').toUpperCase() === matchedCat && String(r.width || '').replace(/[^0-9]/g, '') === widthClean
  );
  const transportCost = matchedTransport ? Number(matchedTransport.rate) : (matchedCat === 'SUITING' ? 4 : 2.5);

  const retailDirect = (fabricMargins || []).find(
    (m) => String(m.sales_type || '').toUpperCase() === 'RETAIL' && String(m.customer_type || '').toUpperCase() === 'DIRECT'
  );
  const brandTier = String(fab.brand_type || '').toUpperCase();
  let marginPct = 100;
  if (retailDirect) {
    if (brandTier.includes('SEMI') && retailDirect.semi_branded != null) marginPct = Number(retailDirect.semi_branded);
    else if (brandTier.includes('BRAND') && !brandTier.includes('NON') && retailDirect.branded != null) marginPct = Number(retailDirect.branded);
    else if (retailDirect.non_branded != null) marginPct = Number(retailDirect.non_branded);
  }

  const computed = (purchaseCost + transportCost) * (1 + marginPct / 100) * 1.05;
  return Number(computed.toFixed(2));
}

function resolveProductConsumption(prod: any, deptName?: string): number {
  if (!prod) return 1.25;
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
  return parseFloat(String(row?.main_fabric ?? prod.main_fabric ?? prod.main_fabric_meters ?? 1.25)) || 1.25;
}

function matchesProductGender(prodGender: string | null | undefined, targetGender: 'All' | 'Male' | 'Female'): boolean {
  if (targetGender === 'All') return true;
  const g = String(prodGender || '').trim().toLowerCase();
  if (!g || g === 'unisex' || g === 'all' || g === 'common') return true;
  if (targetGender === 'Male') return g === 'male' || g === 'm' || g === 'boy' || g === 'boys' || g === 'men';
  if (targetGender === 'Female') return g === 'female' || g === 'f' || g === 'girl' || g === 'girls' || g === 'women';
  return true;
}

function matchesGender(entityGender: string | null | undefined, targetGender: 'All' | 'Male' | 'Female'): boolean {
  if (targetGender === 'All') return true;
  const g = String(entityGender || '').trim().toLowerCase();
  if (targetGender === 'Male') return g === 'male' || g === 'm' || g === 'boy' || g === 'boys' || g === 'men';
  if (targetGender === 'Female') return g === 'female' || g === 'f' || g === 'girl' || g === 'girls' || g === 'women';
  return true;
}

export const DepartmentSetFabricSection: React.FC<DepartmentSetFabricSectionProps> = ({
  organizationId,
  departments,
  entities,
  isClientUser,
  onQuotationCreated,
  presetDeptTrigger,
}) => {
  const [drafts, setDrafts] = useState<SetFabricDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [inwardRates, setInwardRates] = useState<any[]>([]);
  const [fabricMargins, setFabricMargins] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isConverting, setIsConverting] = useState(false);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<SetFabricDraft | null>(null);
  const [deptId, setDeptId] = useState<string>('');
  const [gender, setGender] = useState<'All' | 'Male' | 'Female'>('All');
  const [draftName, setDraftName] = useState('');
  const [fabricId, setFabricId] = useState('');
  const [membersCount, setMembersCount] = useState<number>(1);
  const [setsPerMember, setSetsPerMember] = useState<number>(1);
  const [ratePerMeter, setRatePerMeter] = useState<number>(0);
  const [components, setComponents] = useState<ComponentRow[]>([
    { product_name: 'Shirt', pieces_per_set: 1, meters_per_piece: 1.5 },
  ]);
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [draftRes, fabRes, prodRes, inwardRes, marginRes] = await Promise.allSettled([
        api.get(`/set-fabric-drafts?organization_id=${organizationId}`),
        api.get('/inventory/fabrics'),
        api.get('/products'),
        api.get('/sam-management/fabric/inward-transportation'),
        api.get('/sam-management/fabric/margins'),
      ]);
      if (draftRes.status === 'fulfilled') setDrafts(draftRes.value.data || []);
      if (fabRes.status === 'fulfilled') setFabrics(fabRes.value.data || []);
      if (prodRes.status === 'fulfilled') setProducts(prodRes.value.data || []);
      if (inwardRes.status === 'fulfilled') setInwardRates(inwardRes.value.data || []);
      if (marginRes.status === 'fulfilled') setFabricMargins(marginRes.value.data || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const getFabricRate = useCallback(
    (fab: any) => computeFabricRateFromSam(fab, inwardRates, fabricMargins),
    [inwardRates, fabricMargins]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const computeMatchingMembers = useCallback(
    (targetDeptId: string, targetGender: 'All' | 'Male' | 'Female') => {
      const matching = (entities || []).filter((e) => {
        const deptObj = departments.find((d) => String(d.id) === String(targetDeptId));
        const isMain = (deptObj?.name || '').trim().toLowerCase() === 'main';
        const deptMatches =
          String(e.department_id || '') === String(targetDeptId) || (isMain && !e.department_id);
        return deptMatches && matchesGender(e.gender, targetGender);
      });
      return Math.max(1, matching.length);
    },
    [entities, departments]
  );

  const openCreateModal = useCallback((presetDeptId?: string) => {
    const initialDept = presetDeptId || (departments[0] ? String(departments[0].id) : '');
    const deptObj = departments.find((d) => String(d.id) === initialDept);
    setEditingDraft(null);
    setDeptId(initialDept);
    setGender('All');
    setDraftName(deptObj ? `${deptObj.name} — Set Fabric Kit` : 'Set Fabric Kit');
    const defaultFab = fabrics[0];
    setFabricId(defaultFab ? String(defaultFab.id) : '');
    setRatePerMeter(getFabricRate(defaultFab));
    setMembersCount(computeMatchingMembers(initialDept, 'All'));
    setSetsPerMember(1);
    setComponents([{ product_name: 'Shirt', pieces_per_set: 1, meters_per_piece: 1.5 }]);
    setIsModalOpen(true);
  }, [departments, fabrics, computeMatchingMembers, getFabricRate]);

  useEffect(() => {
    if (presetDeptTrigger && presetDeptTrigger.nonce > 0) {
      openCreateModal(presetDeptTrigger.deptId);
    }
  }, [presetDeptTrigger, openCreateModal]);

  const openEditModal = (d: SetFabricDraft) => {
    setEditingDraft(d);
    setDeptId(d.department_id ? String(d.department_id) : 'main');
    setGender(d.gender || 'All');
    setDraftName(d.draft_name);
    setFabricId(String(d.fabric_id));
    setMembersCount(d.members_count);
    setSetsPerMember(d.sets_per_member);
    setRatePerMeter(Number(d.rate_per_meter || 0));
    setComponents(
      Array.isArray(d.components) && d.components.length > 0
        ? d.components
        : [{ product_name: 'Shirt', pieces_per_set: 1, meters_per_piece: 1.5 }]
    );
    setIsModalOpen(true);
  };

  const handleDeptOrGenderChange = (nextDeptId: string, nextGender: 'All' | 'Male' | 'Female') => {
    setDeptId(nextDeptId);
    setGender(nextGender);
    const deptObj = departments.find((d) => String(d.id) === String(nextDeptId));
    const nextDeptName = deptObj?.name || '';
    if (!editingDraft) {
      setMembersCount(computeMatchingMembers(nextDeptId, nextGender));
      if (deptObj) {
        setDraftName(
          nextGender === 'All'
            ? `${deptObj.name} — Set Fabric Kit`
            : `${deptObj.name} (${nextGender}) — Set Fabric Kit`
        );
      }
    }
    // Re-resolve matrix fabric lengths for selected products when department changes
    setComponents((prev) =>
      prev.map((row) => {
        if (!row.product_id) return row;
        const prod = products.find((p) => String(p.id) === String(row.product_id));
        if (!prod) return row;
        return { ...row, meters_per_piece: resolveProductConsumption(prod, nextDeptName) };
      })
    );
  };

  const genderFilteredProducts = useMemo(
    () => products.filter((p) => matchesProductGender(p.gender, gender)),
    [products, gender]
  );

  const metersPerSet = useMemo(
    () =>
      components.reduce(
        (sum, c) => sum + Math.max(1, Number(c.pieces_per_set) || 1) * (Number(c.meters_per_piece) || 0),
        0
      ),
    [components]
  );

  const totalMeters = useMemo(
    () => Number((Math.max(1, membersCount) * Math.max(1, setsPerMember) * metersPerSet).toFixed(2)),
    [membersCount, setsPerMember, metersPerSet]
  );

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fabricId) {
      toast.error('Please select a fabric');
      return;
    }
    if (metersPerSet <= 0) {
      toast.error('Please enter meters per piece > 0');
      return;
    }

    const deptObj = departments.find((d) => String(d.id) === String(deptId));
    setIsSaving(true);
    try {
      const payload = {
        organization_id: Number(organizationId),
        department_id: deptId && deptId !== 'main' ? Number(deptId) : null,
        department_name: deptObj?.name || 'Main',
        gender,
        draft_name: draftName.trim() || 'Set Fabric Kit',
        fabric_id: fabricId,
        members_count: membersCount,
        sets_per_member: setsPerMember,
        rate_per_meter: ratePerMeter,
        components,
      };

      if (editingDraft) {
        await api.put(`/set-fabric-drafts/${editingDraft.id}`, payload);
        toast.success('Set Fabric Draft updated');
      } else {
        await api.post('/set-fabric-drafts', payload);
        toast.success('Set Fabric Draft saved');
      }
      setIsModalOpen(false);
      await loadData();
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
      const res = await api.post('/set-fabric-drafts/convert-to-quotation', {
        organization_id: Number(organizationId),
        draft_ids: selectedIds,
      });
      toast.success(`Converted to Quotation ${res.data?.quotation_no || ''} (Total Fabric Qty Only)`);
      setSelectedIds([]);
      await loadData();
      if (res.data?.quotation_id && onQuotationCreated) {
        onQuotationCreated(res.data.quotation_id);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to convert drafts to quotation');
    } finally {
      setIsConverting(false);
    }
  };

  const unconvertedDrafts = drafts.filter((d) => d.status === 'Draft');

  return (
    <div className="bg-white p-6 rounded-[2rem] border border-zinc-100 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-zinc-900 flex items-center gap-2">
            <Scissors size={16} className="text-[#C82A2B]" />
            Department Set Fabric Drafts (Gender-Wise Calculation)
          </h4>
          <p className="text-xs text-zinc-500 mt-0.5">
            Draft set fabric calculations per department &amp; gender, then convert to a Fabric-Only Quotation. Cutting &amp; packing will automatically split per person.
          </p>
        </div>

        {!isClientUser && (
          <div className="flex items-center gap-2 shrink-0">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleConvertToQuotation}
                disabled={isConverting}
                className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isConverting ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
                Convert Selected ({selectedIds.length}) to Quotation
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

      {loading ? (
        <div className="py-6 text-center text-xs text-zinc-400 font-bold">Loading set fabric drafts...</div>
      ) : drafts.length === 0 ? (
        <div className="py-8 text-center bg-zinc-50/70 rounded-2xl border border-dashed border-zinc-200 text-xs text-zinc-500">
          No set fabric drafts created yet. Click <strong>New Set Fabric Draft</strong> to calculate fabric by department &amp; gender.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-zinc-100 text-[10px] font-black uppercase tracking-wider text-zinc-400">
                <th className="py-2.5 px-2 w-8">
                  {unconvertedDrafts.length > 0 && (
                    <input
                      type="checkbox"
                      checked={
                        unconvertedDrafts.length > 0 &&
                        unconvertedDrafts.every((d) => selectedIds.includes(d.id))
                      }
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? unconvertedDrafts.map((d) => d.id) : [])
                      }
                      className="accent-[#C82A2B]"
                    />
                  )}
                </th>
                <th className="py-2.5 px-2">Draft / Kit</th>
                <th className="py-2.5 px-2">Department</th>
                <th className="py-2.5 px-2">Gender</th>
                <th className="py-2.5 px-2">Fabric</th>
                <th className="py-2.5 px-2 text-right">People × Sets</th>
                <th className="py-2.5 px-2 text-right">Total Fabric</th>
                <th className="py-2.5 px-2 text-center">Status</th>
                <th className="py-2.5 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {drafts.map((d) => {
                const isConverted = d.status === 'Converted';
                const checked = selectedIds.includes(d.id);
                return (
                  <tr key={d.id} className="hover:bg-zinc-50/70">
                    <td className="py-2.5 px-2">
                      {!isConverted && (
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              checked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                            )
                          }
                          className="accent-[#C82A2B]"
                        />
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      <p className="font-bold text-zinc-900">{d.draft_name}</p>
                      <p className="text-[10px] text-zinc-400">
                        {(d.components || [])
                          .map((c) => `${c.pieces_per_set}× ${c.product_name} (${c.meters_per_piece}m)`)
                          .join(' + ')}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 font-semibold text-zinc-700">{d.department_name}</td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          d.gender === 'Male'
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : d.gender === 'Female'
                              ? 'bg-pink-50 text-pink-700 border border-pink-200'
                              : 'bg-zinc-100 text-zinc-700 border border-zinc-200'
                        }`}
                      >
                        {d.gender}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-semibold text-zinc-800">
                      {d.fabrics ? formatFabricDisplayName(d.fabrics) : 'Fabric'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-zinc-700">
                      {d.members_count} × {d.sets_per_member}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-black text-[#C82A2B]">
                      <div>{Number(d.total_meters).toFixed(2)} m</div>
                      <div className="text-[10px] font-bold text-zinc-500">
                        ₹{(Number(d.total_meters || 0) * Number(d.rate_per_meter || getFabricRate(d.fabrics))).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      {isConverted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={10} />
                          {d.quotations?.quotation_no || 'Converted'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-50 text-amber-700 border border-amber-200">
                          Draft
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {!isConverted && !isClientUser ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(d)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                            title="Edit Draft"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDraft(d.id)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete Draft"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ) : d.quotation_id && onQuotationCreated ? (
                        <button
                          type="button"
                          onClick={() => onQuotationCreated(d.quotation_id!)}
                          className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-[#C82A2B] hover:underline cursor-pointer"
                        >
                          <FileText size={11} /> View Quote
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Set Fabric Draft Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 bg-[#fdfbf7] border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center">
                  <Scissors size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-zinc-900">
                    {editingDraft ? 'Edit Set Fabric Draft' : 'New Set Fabric Calculation Draft'}
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Configure kit by Department &amp; Gender; quotation will show Total Fabric Qty only.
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

            <form onSubmit={handleSaveDraft} className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                    Department *
                  </label>
                  <select
                    value={deptId}
                    onChange={(e) => handleDeptOrGenderChange(e.target.value, gender)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                    Gender Separation *
                  </label>
                  <select
                    value={gender}
                    onChange={(e) =>
                      handleDeptOrGenderChange(deptId, e.target.value as 'All' | 'Male' | 'Female')
                    }
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold"
                  >
                    <option value="All">All / Unisex</option>
                    <option value="Male">Male / Boys</option>
                    <option value="Female">Female / Girls</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                    Draft / Kit Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                    Fabric *
                  </label>
                  <select
                    required
                    value={fabricId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFabricId(val);
                      const fab = fabrics.find((f) => String(f.id) === val);
                      setRatePerMeter(getFabricRate(fab));
                    }}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold"
                  >
                    <option value="">Select Fabric...</option>
                    {fabrics.map((f) => {
                      const fRate = getFabricRate(f);
                      return (
                        <option key={f.id} value={String(f.id)}>
                          {formatFabricDisplayName(f)} ({f.code}){fRate > 0 ? ` — ₹${fRate.toFixed(2)}/m` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Users size={11} /> People / Members Count *
                      </span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={membersCount}
                      onChange={(e) => setMembersCount(Math.max(1, parseInt(e.target.value || '1', 10) || 1))}
                      className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                      Rate / Meter (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={ratePerMeter}
                      onChange={(e) => setRatePerMeter(Math.max(0, parseFloat(e.target.value || '0') || 0))}
                      className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Kit Components */}
              <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-600">
                    Garment Components per Person (Hidden on Quotation; Used in Cutting &amp; Packing)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setComponents((prev) => [
                        ...prev,
                        { product_name: 'Pant', pieces_per_set: 1, meters_per_piece: 1.2 },
                      ])
                    }
                    className="text-[10px] font-black uppercase text-[#C82A2B] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} /> Add Garment
                  </button>
                </div>

                <div className="grid grid-cols-12 gap-2 px-2 text-[9px] font-black uppercase tracking-wider text-zinc-400">
                  <div className="col-span-5">Art Number / Garment</div>
                  <div className="col-span-3 text-center">Pcs / Person</div>
                  <div className="col-span-3 text-center">Meters / Pc</div>
                  <div className="col-span-1" />
                </div>

                {components.map((comp, idx) => {
                  const deptObj = departments.find((d) => String(d.id) === String(deptId));
                  return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-zinc-200">
                    <div className="col-span-5">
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
                          const resolvedMeters = resolveProductConsumption(matched, deptObj?.name);
                          if (!fabricId && matched.fabric_id) {
                            setFabricId(String(matched.fabric_id));
                            const fab = fabrics.find((f) => String(f.id) === String(matched.fabric_id));
                            if (fab) setRatePerMeter(getFabricRate(fab));
                          }
                          setComponents((prev) =>
                            prev.map((row, rIdx) =>
                              rIdx === idx
                                ? {
                                    ...row,
                                    product_id: matched.id,
                                    art_number: matched.art_number || '',
                                    product_name: matched.name || 'Garment',
                                    meters_per_piece: resolvedMeters,
                                  }
                                : row
                            )
                          );
                        }}
                        className="w-full px-2.5 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg font-bold text-xs"
                      >
                        <option value="">Select Art No. ({gender})...</option>
                        {genderFilteredProducts.map((p) => (
                          <option key={p.id} value={String(p.id)}>
                            {p.art_number} — {p.name} ({p.gender || 'Unisex'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-3">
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
                        placeholder="Pcs/Set"
                        className="w-full px-2 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg font-bold text-center"
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={comp.meters_per_piece}
                        onChange={(e) =>
                          setComponents((prev) =>
                            prev.map((row, rIdx) =>
                              rIdx === idx
                                ? { ...row, meters_per_piece: Math.max(0, parseFloat(e.target.value || '0') || 0) }
                                : row
                            )
                          )
                        }
                        placeholder="Mtrs/Pc"
                        className="w-full px-2 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg font-bold text-center"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      {components.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setComponents((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                          }
                          className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Summary Strip */}
              <div className="p-4 rounded-2xl bg-[#FFF1F1] border border-[#C82A2B]/20 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase text-[#9E1B1D]">Calculated Summary</p>
                  <p className="text-xs font-bold text-zinc-700">
                    {metersPerSet.toFixed(2)} m/person × {membersCount} people
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
                    Fabric Rate: ₹{Number(ratePerMeter || 0).toFixed(2)}/m
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-black font-mono text-[#C82A2B]">{totalMeters.toFixed(2)} m</p>
                  <p className="text-xs font-black font-mono text-zinc-900">
                    Total: ₹{(totalMeters * Number(ratePerMeter || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
