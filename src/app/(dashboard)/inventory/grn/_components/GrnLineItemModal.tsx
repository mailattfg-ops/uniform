'use client';

import React, { useState, useEffect } from 'react';
import { X, Layers, Scissors, Box, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { RackSlotPicker, RackSlotValue, formatRackSlot } from '@/components/inventory/RackSlotPicker';
import toast from '@/components/ui/toast';

export type GrnItemType = 'fabric' | 'trim' | 'accessory';
export type GrnPackMode = 'lump' | 'packet' | 'roll' | 'box' | 'unit';

export interface GrnLumpDetail {
  lump_no: string;
  qty: string;
  uom: string;
  label?: string;
  rack_no?: string;
  rack_section?: string;
  rack_layer?: string;
  rack_slot?: string;
}

export interface GrnLineForm {
  key: string;
  item_type: GrnItemType;
  item_id: string;
  item_code: string;
  item_name: string;
  invoice_alias: string;
  batch_no: string;
  size: string;
  pack_mode: GrnPackMode;
  uom: string;
  unit_count: string;
  default_unit_qty: string;
  default_rack?: RackSlotValue;
  lump_details: GrnLumpDetail[];
}

const EMPTY_RACK: RackSlotValue = { rack_no: '', rack_section: '', rack_layer: '' };

const CATEGORY_META: Record<
  GrnItemType,
  { label: string; titleLabel: string; badgeClass: string; placeholder: string; icon: React.ComponentType<{ className?: string }> }
> = {
  fabric: {
    label: 'FABRIC',
    titleLabel: 'Fabric',
    badgeClass: 'bg-rose-50 text-[#C82A2B] border-rose-200',
    placeholder: 'e.g. Navy Suiting 58" Roll / Raymond Poly-Viscose',
    icon: Layers,
  },
  trim: {
    label: 'TRIM',
    titleLabel: 'Trim',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    placeholder: 'e.g. 4-Hole Shirt Button Box / White Interlining Roll',
    icon: Scissors,
  },
  accessory: {
    label: 'ACCESSORY',
    titleLabel: 'Accessory',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    placeholder: 'e.g. School Belt Buckle / Embroidered Tie Pack',
    icon: Box,
  },
};

const PACK_MODES_BY_TYPE: Record<GrnItemType, Array<{ value: GrnPackMode; label: string }>> = {
  fabric: [{ value: 'lump', label: 'Lumps' }],
  trim: [
    { value: 'roll', label: 'Rolls' },
    { value: 'packet', label: 'Packets' },
    { value: 'box', label: 'Boxes' },
  ],
  accessory: [
    { value: 'packet', label: 'Packets' },
    { value: 'unit', label: 'Direct Pcs' },
  ],
};

const getAllowedUoms = (itemType: GrnItemType, packMode: GrnPackMode): string[] => {
  if (itemType === 'fabric') return ['Meters'];
  if (itemType === 'trim') {
    if (packMode === 'roll') return ['Meters'];
    if (packMode === 'box') return ['Pcs', 'Cones'];
    return ['Pcs', 'Kg']; // packet
  }
  return ['Pcs', 'Pairs', 'Sets', 'Kg']; // accessory
};

const formatBatchLumpNo = (batchNo: string, index: number) => {
  const seq = String(index + 1).padStart(2, '0');
  const cleanBatch = String(batchNo || '').trim();
  return cleanBatch ? `${cleanBatch}/${seq}` : seq;
};

interface GrnLineItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLine: GrnLineForm | null;
  isEditing: boolean;
  viewOnly: boolean;
  onSave: (line: GrnLineForm, addAnother: boolean) => void;
}

export const GrnLineItemModal: React.FC<GrnLineItemModalProps> = ({
  isOpen,
  onClose,
  initialLine,
  isEditing,
  viewOnly,
  onSave,
}) => {
  const [draft, setDraft] = useState<GrnLineForm | null>(initialLine);

  useEffect(() => {
    if (isOpen && initialLine) {
      const cloned: GrnLineForm = JSON.parse(JSON.stringify(initialLine));
      const allowedModes = PACK_MODES_BY_TYPE[cloned.item_type] || PACK_MODES_BY_TYPE.fabric;
      if (!allowedModes.some((m) => m.value === cloned.pack_mode)) {
        cloned.pack_mode = allowedModes[0].value;
      }
      const allowedUoms = getAllowedUoms(cloned.item_type, cloned.pack_mode);
      if (!allowedUoms.includes(cloned.uom)) {
        cloned.uom = allowedUoms[0];
      }
      if (cloned.item_type === 'fabric') {
        cloned.size = '';
      }
      setDraft(cloned);
    }
  }, [isOpen, initialLine]);

  if (!isOpen || !draft) return null;

  const meta = CATEGORY_META[draft.item_type] || CATEGORY_META.fabric;
  const CategoryIcon = meta.icon;
  const allowedPackModes = PACK_MODES_BY_TYPE[draft.item_type] || PACK_MODES_BY_TYPE.fabric;
  const allowedUoms = getAllowedUoms(draft.item_type, draft.pack_mode);
  const isFabric = draft.item_type === 'fabric';

  const totalQty = draft.lump_details.reduce(
    (s, l) => s + (parseFloat(l.qty || '0') || 0),
    0
  );

  const handlePackModeChange = (nextMode: GrnPackMode) => {
    const nextAllowedUoms = getAllowedUoms(draft.item_type, nextMode);
    let nextUom = draft.uom;
    if (nextMode === 'lump' || nextMode === 'roll') nextUom = 'Meters';
    else if (nextMode === 'packet' || nextMode === 'box' || nextMode === 'unit') nextUom = 'Pcs';
    if (!nextAllowedUoms.includes(nextUom)) nextUom = nextAllowedUoms[0];

    setDraft((prev) =>
      prev
        ? {
            ...prev,
            pack_mode: nextMode,
            uom: nextUom,
            lump_details: prev.lump_details.map((l) => ({ ...l, uom: nextUom })),
          }
        : prev
    );
  };

  const handleApplyRackToAll = (rack: RackSlotValue) => {
    const slot = formatRackSlot(rack);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            default_rack: rack,
            lump_details: prev.lump_details.map((l) => ({
              ...l,
              rack_no: rack.rack_no || '',
              rack_section: rack.rack_section || '',
              rack_layer: rack.rack_layer || '',
              rack_slot: slot || '',
            })),
          }
        : prev
    );
  };

  const handleQuickGenerate = () => {
    const count = Math.max(0, Math.min(200, parseInt(draft.unit_count || '0', 10)));
    const qty = parseFloat(draft.default_unit_qty || '0');
    if (!count || count <= 0 || !qty || qty <= 0) {
      toast.error('Enter No. of Units and Qty / Unit before adding.');
      return;
    }
    const startIdx = draft.lump_details.length;
    const slot = formatRackSlot(draft.default_rack);
    const appended: GrnLumpDetail[] = Array.from({ length: count }, (_, idx) => ({
      lump_no: formatBatchLumpNo(draft.batch_no, startIdx + idx),
      qty: String(qty),
      uom: draft.uom,
      label: '',
      rack_no: draft.default_rack?.rack_no || '',
      rack_section: draft.default_rack?.rack_section || '',
      rack_layer: draft.default_rack?.rack_layer || '',
      rack_slot: slot || '',
    }));
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            unit_count: '',
            default_unit_qty: '',
            lump_details: [...prev.lump_details, ...appended],
          }
        : prev
    );
  };

  const handleSave = (addAnother: boolean) => {
    if (!draft.invoice_alias.trim() && !draft.item_name.trim()) {
      toast.error('Enter a package / invoice description.');
      return;
    }
    if (draft.lump_details.length === 0 || totalQty <= 0) {
      toast.error('Add at least one unit/lump with a positive quantity.');
      return;
    }
    const sanitized: GrnLineForm = isFabric ? { ...draft, size: '' } : draft;
    onSave(sanitized, addAnother);
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[2rem] max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[10px] font-black tracking-wider ${meta.badgeClass}`}
              >
                <CategoryIcon className="w-3 h-3" />
                {meta.label}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] font-mono font-bold">
                Batch: {draft.batch_no}
              </span>
              <span className="text-xs font-bold text-slate-500">
                {viewOnly
                  ? 'Inspect Received Line'
                  : isEditing
                    ? 'Edit Received Line'
                    : 'Add Received Line'}
              </span>
            </div>
            <h3 className="text-lg font-black text-slate-900 mt-1 truncate">
              {draft.invoice_alias || draft.item_name || `New ${meta.titleLabel} Line`}
            </h3>
            {draft.item_name && (
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Purchase Catalog Matched: {draft.item_name}
                {draft.item_code ? ` (${draft.item_code})` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* 1. Package Description, Size (Trim/Acc only), Pack Mode & UOM */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className={isFabric ? 'md:col-span-12' : 'md:col-span-8'}>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Package / Invoice Description (Alias) *
              </label>
              <input
                type="text"
                value={draft.invoice_alias}
                onChange={(e) => setDraft((p) => (p ? { ...p, invoice_alias: e.target.value } : p))}
                disabled={viewOnly}
                placeholder={meta.placeholder}
                className="w-full px-3.5 py-2.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#C82A2B] disabled:bg-slate-100"
              />
            </div>

            {!isFabric && (
              <div className="md:col-span-4">
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Size / Spec
                </label>
                <input
                  type="text"
                  value={draft.size}
                  disabled={viewOnly}
                  onChange={(e) => setDraft((p) => (p ? { ...p, size: e.target.value } : p))}
                  placeholder="e.g. Standard / 20mm / L"
                  className="w-full px-3.5 py-2.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#C82A2B] disabled:bg-slate-100"
                />
              </div>
            )}

            <div className="md:col-span-6">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Pack Mode
              </label>
              {allowedPackModes.length === 1 ? (
                <div className="w-full px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-slate-100/80 border border-slate-200 rounded-xl flex items-center justify-between">
                  <span>{allowedPackModes[0].label}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Fixed for {meta.titleLabel}
                  </span>
                </div>
              ) : (
                <select
                  value={draft.pack_mode}
                  onChange={(e) => handlePackModeChange(e.target.value as GrnPackMode)}
                  disabled={viewOnly}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#C82A2B] disabled:bg-slate-100"
                >
                  {allowedPackModes.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="md:col-span-6">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Unit of Measure (UOM)
              </label>
              {allowedUoms.length === 1 ? (
                <div className="w-full px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-slate-100/80 border border-slate-200 rounded-xl flex items-center justify-between">
                  <span>{allowedUoms[0]}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Fixed for {allowedPackModes.find((m) => m.value === draft.pack_mode)?.label || draft.pack_mode}
                  </span>
                </div>
              ) : (
                <select
                  value={draft.uom}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            uom: e.target.value,
                            lump_details: prev.lump_details.map((l) => ({ ...l, uom: e.target.value })),
                          }
                        : prev
                    )
                  }
                  disabled={viewOnly}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#C82A2B] disabled:bg-slate-100"
                >
                  {allowedUoms.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* 2. Quick Add Units & Default Rack (2-row spacious layout) */}
          {!viewOnly && (
            <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
                <div className="md:col-span-4">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    No. of Units
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    placeholder="e.g. 5"
                    value={draft.unit_count}
                    onChange={(e) => setDraft((p) => (p ? { ...p, unit_count: e.target.value } : p))}
                    className="w-full px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Qty / Unit ({draft.uom})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="e.g. 40"
                    value={draft.default_unit_qty}
                    onChange={(e) =>
                      setDraft((p) => (p ? { ...p, default_unit_qty: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
                <div className="md:col-span-4">
                  <button
                    type="button"
                    onClick={handleQuickGenerate}
                    className="w-full px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#C82A2B] bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition cursor-pointer"
                  >
                    + Add {draft.unit_count || 0} Units
                  </button>
                </div>
              </div>

              <div className="pt-1 border-t border-slate-200/70">
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Default Rack Slot (Optional — applies to generated &amp; existing units)
                </label>
                <RackSlotPicker
                  value={draft.default_rack || EMPTY_RACK}
                  onChange={handleApplyRackToAll}
                />
              </div>
            </div>
          )}

          {/* 3. Unit / Lump Breakdown */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                {isFabric ? 'Lump Breakdown' : 'Unit Breakdown'} ({draft.lump_details.length} units ·{' '}
                {totalQty.toFixed(2)} {draft.uom})
              </span>
              {!viewOnly && (
                <div className="flex items-center gap-4">
                  {draft.lump_details.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => (p ? { ...p, lump_details: [] } : p))}
                      className="text-xs font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) =>
                        p
                          ? {
                              ...p,
                              lump_details: [
                                ...p.lump_details,
                                {
                                  lump_no: formatBatchLumpNo(p.batch_no, p.lump_details.length),
                                  qty: p.default_unit_qty || '',
                                  uom: p.uom,
                                  rack_no: p.default_rack?.rack_no || '',
                                  rack_section: p.default_rack?.rack_section || '',
                                  rack_layer: p.default_rack?.rack_layer || '',
                                  rack_slot: formatRackSlot(p.default_rack) || '',
                                },
                              ],
                            }
                          : p
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#C82A2B] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Unit
                  </button>
                </div>
              )}
            </div>

            {draft.lump_details.length === 0 ? (
              <div className="py-6 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-400 font-medium">
                Use the Quick Add box above or click &ldquo;+ Add Unit&rdquo; to record received{' '}
                {isFabric ? 'lumps' : 'units'}.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                {draft.lump_details.map((l, lIdx) => (
                  <div
                    key={lIdx}
                    className="flex flex-wrap items-center gap-2.5 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200"
                  >
                    <span className="text-[11px] font-mono font-bold text-slate-700 px-2.5 py-1 bg-white border border-slate-200 rounded-lg">
                      {l.lump_no}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={l.qty}
                      disabled={viewOnly}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((p) =>
                          p
                            ? {
                                ...p,
                                lump_details: p.lump_details.map((x, xi) =>
                                  xi === lIdx ? { ...x, qty: val } : x
                                ),
                              }
                            : p
                        );
                      }}
                      placeholder="Qty"
                      className="w-20 px-2.5 py-1.5 text-xs font-bold border border-slate-200 rounded-lg bg-white"
                    />
                    <span className="text-[11px] text-slate-500 font-semibold">
                      {l.uom || draft.uom}
                    </span>
                    <div className="flex-1 min-w-[150px]">
                      <RackSlotPicker
                        value={{
                          rack_no: l.rack_no || '',
                          rack_section: l.rack_section || '',
                          rack_layer: l.rack_layer || '',
                        }}
                        disabled={viewOnly}
                        onChange={(r) => {
                          const slot = formatRackSlot(r);
                          setDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  lump_details: p.lump_details.map((x, xi) =>
                                    xi === lIdx
                                      ? {
                                          ...x,
                                          rack_no: r.rack_no || '',
                                          rack_section: r.rack_section || '',
                                          rack_layer: r.rack_layer || '',
                                          rack_slot: slot || '',
                                        }
                                      : x
                                  ),
                                }
                              : p
                          );
                        }}
                      />
                    </div>
                    {!viewOnly && draft.lump_details.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  lump_details: p.lump_details
                                    .filter((_, xi) => xi !== lIdx)
                                    .map((x, xi) => ({
                                      ...x,
                                      lump_no: formatBatchLumpNo(p.batch_no, xi),
                                    })),
                                }
                              : p
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold text-slate-600">
            Total: <span className="text-slate-900 font-black">{draft.lump_details.length} units</span> ·{' '}
            <span className="text-[#C82A2B] font-mono font-black">
              {totalQty.toFixed(2)} {draft.uom}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
            >
              {viewOnly ? 'Close' : 'Cancel'}
            </button>
            {!viewOnly && !isEditing && (
              <button
                type="button"
                onClick={() => handleSave(true)}
                className="px-4 py-2 text-xs font-black uppercase tracking-wider text-[#C82A2B] bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer"
              >
                Save &amp; Add Another
              </button>
            )}
            {!viewOnly && (
              <button
                type="button"
                onClick={() => handleSave(false)}
                className="px-5 py-2 text-xs font-black uppercase tracking-wider text-white bg-[#C82A2B] hover:bg-[#A81D1E] rounded-xl shadow-xs cursor-pointer"
              >
                {isEditing ? 'Update Line' : 'Save Line'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
