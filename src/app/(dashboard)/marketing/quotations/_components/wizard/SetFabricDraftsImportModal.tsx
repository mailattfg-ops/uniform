'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { createBlankLine } from '../../_lib/itemLines';
import { ManualItem } from '../../page';
import {
  X,
  Scissors,
  Check,
  CheckSquare,
  Square,
  Layers,
  Loader2,
  Users,
  Plus,
  Edit2,
  Trash2,
} from 'lucide-react';
import { SetFabricCalculatorModal, SetFabricDraftEditable } from './SetFabricCalculatorModal';

export interface SetFabricDraftRow {
  id: number;
  organization_id: number;
  department_id: number | null;
  department_name: string;
  gender: string;
  draft_name: string;
  fabric_id: string;
  members_count: number;
  sets_per_member: number;
  components: any[];
  meters_per_set: number;
  total_meters: number;
  rate_per_meter: number;
  status: 'Draft' | 'Converted';
  fabrics?: any;
}

export function consolidateSetFabricDraftsToLines(
  selectedDrafts: SetFabricDraftRow[],
  fabricsList: any[]
): ManualItem[] {
  const fabricById = new Map((fabricsList || []).map((f) => [String(f.id), f]));
  const groupsMap = new Map<
    string,
    {
      fabric_id: string;
      fabric: any;
      rate_per_meter: number;
      total_meters: number;
      draft_ids: number[];
      blueprints: any[];
    }
  >();

  const addToGroup = (
    fabId: string,
    rateVal: number,
    metersVal: number,
    draftRow: SetFabricDraftRow,
    blueprintObj: any
  ) => {
    if (!fabId || metersVal <= 0) return;
    const fabObj = fabricById.get(String(fabId)) || draftRow.fabrics || {};
    const rate = Number(rateVal || fabObj.unit_price || 0);
    const key = `${fabId}::${rate.toFixed(2)}`;
    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        fabric_id: String(fabId),
        fabric: fabObj,
        rate_per_meter: rate,
        total_meters: 0,
        draft_ids: [],
        blueprints: [],
      });
    }
    const g = groupsMap.get(key)!;
    g.total_meters = Number((g.total_meters + metersVal).toFixed(2));
    if (!g.draft_ids.includes(draftRow.id)) g.draft_ids.push(draftRow.id);
    if (!g.blueprints.some((b) => b.draft_id === blueprintObj.draft_id)) {
      g.blueprints.push(blueprintObj);
    }
  };

  for (const d of selectedDrafts) {
    const comps = Array.isArray(d.components) ? d.components : [];
    const blueprint = {
      draft_id: d.id,
      draft_name: d.draft_name,
      department_id: d.department_id,
      department_name: d.department_name,
      gender: d.gender || 'All',
      members_count: Number(d.members_count || 1),
      sets_per_member: Number(d.sets_per_member || 1),
      meters_per_set: Number(d.meters_per_set || 0),
      total_meters: Number(d.total_meters || 0),
      fabric_id: d.fabric_id,
      fabric_name: d.fabrics?.name || 'Fabric',
      components: comps,
    };

    const multiplier =
      Math.max(1, Number(d.members_count || 1)) * Math.max(1, Number(d.sets_per_member || 1));
    const hasComponentFabrics = comps.some(
      (c) => c.fabric_id || (c.additional_fabrics && c.additional_fabrics.length > 0)
    );

    if (!hasComponentFabrics) {
      addToGroup(d.fabric_id, Number(d.rate_per_meter || 0), Number(d.total_meters || 0), d, blueprint);
    } else {
      for (const c of comps) {
        const pcs = Math.max(1, Number(c.pieces_per_set || 1));
        const compFabId = c.fabric_id || d.fabric_id;
        const compRate = Number(c.rate_per_meter ?? d.rate_per_meter ?? 0);
        const mainMeters = multiplier * pcs * Number(c.meters_per_piece || 0);
        addToGroup(compFabId, compRate, mainMeters, d, blueprint);

        for (const af of Array.isArray(c.additional_fabrics) ? c.additional_fabrics : []) {
          const afFabId = af.fabric_id || compFabId;
          const afRate = Number(af.rate_per_meter ?? compRate ?? 0);
          const afMeters = multiplier * pcs * Number(af.meters_per_piece || 0);
          addToGroup(afFabId, afRate, afMeters, d, blueprint);
        }
      }
    }
  }

  return Array.from(groupsMap.values()).map((g) => {
    const fabName = g.fabric ? formatFabricDisplayName(g.fabric) || g.fabric.name : 'Fabric';
    const baseLine = createBlankLine('FABRIC');
    return {
      ...baseLine,
      id: Date.now() + Math.random(),
      fabric_id: g.fabric_id,
      name: fabName,
      product_name: fabName,
      quantity: String(g.total_meters),
      main_fabric_meters: String(g.total_meters),
      price: String(g.rate_per_meter),
      rate_manual: true,
      hsn_code: g.fabric?.hsn_code || '',
      size_breakdown: {
        item_kind: 'FABRIC',
        is_separate_fabric: true,
        is_fabric_only_display: true,
        fabric_id: g.fabric_id,
        fabric_name: fabName,
        fabric_code: g.fabric?.code || null,
        hsn_code: g.fabric?.hsn_code || null,
        product_name: fabName,
        main_fabric_meters: g.total_meters,
        exact_quantity: g.total_meters,
        set_fabric_draft_ids: g.draft_ids,
        set_fabric_blueprints: g.blueprints,
      },
    } as ManualItem;
  });
}

interface SetFabricDraftsImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  orgId: string;
  orgName?: string;
  departments?: Array<{ id: number | string; name: string }>;
  entities?: Array<{ id: number | string; department_id?: number | string | null; gender?: string | null }>;
  fabricsList: any[];
  salesType?: string;
  customerType?: string;
  onImportDrafts: (lines: ManualItem[], importedDraftIds: number[]) => void;
  onDraftsChanged?: () => void;
}

export const SetFabricDraftsImportModal: React.FC<SetFabricDraftsImportModalProps> = ({
  isOpen,
  onClose,
  orgId,
  orgName,
  departments = [],
  entities = [],
  fabricsList,
  salesType = 'RETAIL',
  customerType = 'DIRECT',
  onImportDrafts,
  onDraftsChanged,
}) => {
  const [drafts, setDrafts] = useState<SetFabricDraftRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<SetFabricDraftEditable | null>(null);

  const fetchDrafts = useCallback(
    (selectId?: number) => {
      if (!orgId) return;
      setLoading(true);
      api
        .get(`/set-fabric-drafts?organization_id=${orgId}`)
        .then((res) => {
          const rows: SetFabricDraftRow[] = (res.data || []).filter(
            (d: SetFabricDraftRow) => d.status === 'Draft'
          );
          setDrafts(rows);
          if (selectId) {
            setSelectedIds((prev) => (prev.includes(selectId) ? prev : [...prev, selectId]));
          } else {
            setSelectedIds(rows.map((r) => r.id));
          }
        })
        .catch(() => {
          toast.error('Failed to load set fabric drafts for this customer.');
        })
        .finally(() => setLoading(false));
    },
    [orgId]
  );

  useEffect(() => {
    if (!isOpen || !orgId) return;
    fetchDrafts();
  }, [isOpen, orgId, fetchDrafts]);

  const handleDeleteDraft = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    try {
      await api.delete(`/set-fabric-drafts/${id}`);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      toast.success('Draft deleted');
      fetchDrafts();
      onDraftsChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to delete draft');
    }
  };

  const selectedDrafts = useMemo(
    () => drafts.filter((d) => selectedIds.includes(d.id)),
    [drafts, selectedIds]
  );

  const previewLines = useMemo(
    () => consolidateSetFabricDraftsToLines(selectedDrafts, fabricsList),
    [selectedDrafts, fabricsList]
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleId = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleConfirm = () => {
    if (previewLines.length === 0) {
      toast.error('Select at least one Set Fabric Draft to import.');
      return;
    }
    onImportDrafts(previewLines, selectedIds);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#fdfbf7] border-b border-zinc-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center">
              <Scissors size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-zinc-900">
                Set Fabric Drafts
              </h3>
              <p className="text-[11px] text-zinc-500">
                {orgName || 'Customer'} · Create or import calculated fabric requirements as Fabric Item Lines
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingDraft(null);
                setIsCalculatorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[11px] font-black uppercase tracking-wider cursor-pointer"
            >
              <Plus size={13} />
              Create Set Fabric Draft
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-zinc-400">
              <Loader2 size={16} className="animate-spin" />
              Loading calculated set fabric drafts...
            </div>
          ) : drafts.length === 0 ? (
            <div className="py-12 text-center bg-zinc-50 rounded-2xl border border-dashed border-zinc-200 space-y-3">
              <p className="text-xs text-zinc-500">
                No unconverted Set Fabric Drafts found for this customer.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingDraft(null);
                  setIsCalculatorOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                <Plus size={14} />
                Create Set Fabric Draft
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-700">
                  Select drafts to import ({selectedIds.length} of {drafts.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.length === drafts.length ? [] : drafts.map((d) => d.id)
                    )
                  }
                  className="text-xs font-black text-[#C82A2B] hover:underline cursor-pointer"
                >
                  {selectedIds.length === drafts.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>

              <div className="space-y-2.5">
                {drafts.map((d) => {
                  const isChecked = selectedIds.includes(d.id);
                  return (
                    <div
                      key={d.id}
                      onClick={() => toggleId(d.id)}
                      className={`p-3.5 rounded-2xl border cursor-pointer transition flex items-start gap-3 ${
                        isChecked
                          ? 'border-[#C82A2B] bg-[#FFF1F1]/40'
                          : 'border-zinc-200 bg-white hover:bg-zinc-50'
                      }`}
                    >
                      <div className="mt-0.5 text-[#C82A2B]">
                        {isChecked ? <CheckSquare size={16} /> : <Square size={16} className="text-zinc-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-zinc-900">{d.department_name}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-zinc-100 text-zinc-700">
                              {d.gender || 'All'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-500">
                              <Users size={11} /> {d.members_count}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-black text-xs text-zinc-900">
                              {Number(d.total_meters || 0).toFixed(2)} m
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingDraft(d as unknown as SetFabricDraftEditable);
                                setIsCalculatorOpen(true);
                              }}
                              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                              title="Edit Draft"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteDraft(e, d.id)}
                              className="p-1 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete Draft"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-zinc-600 mt-1">
                          {(d.components || [])
                            .map((c) => `${c.pieces_per_set}× ${c.product_name} (${c.meters_per_piece}m)`)
                            .join(' + ')}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Consolidated Preview */}
              {previewLines.length > 0 && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-800">
                    <Layers size={13} />
                    Consolidated Fabric Lines to Add ({previewLines.length})
                  </div>
                  <div className="space-y-1">
                    {previewLines.map((ln, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs text-emerald-900">
                        <span className="font-bold truncate pr-3">{ln.name}</span>
                        <span className="font-mono font-black shrink-0">
                          {Number(ln.quantity).toFixed(2)} m @ ₹{Number(ln.price || 0).toFixed(2)}/m
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:bg-zinc-200/60 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={previewLines.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
          >
            <Check size={14} />
            Add {previewLines.length} Fabric Line{previewLines.length === 1 ? '' : 's'} to Quotation
          </button>
        </div>
      </div>

      <SetFabricCalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => {
          setIsCalculatorOpen(false);
          setEditingDraft(null);
        }}
        organizationId={orgId}
        departments={departments}
        entities={entities}
        salesType={salesType}
        customerType={customerType}
        editingDraft={editingDraft}
        onSaved={(saved) => {
          fetchDrafts(saved?.id ? Number(saved.id) : undefined);
          onDraftsChanged?.();
        }}
      />
    </div>,
    document.body
  );
};
