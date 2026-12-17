'use client';

import React, { useState, useEffect } from 'react';
import { X, Layers, Scissors, Box, Plus, Trash2 } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { RackSlotPicker, RackSlotValue, formatRackSlot } from '@/components/inventory/RackSlotPicker';
import toast from '@/components/ui/toast';

export type GrnItemType = 'fabric' | 'trim' | 'accessory';
export type GrnPackMode = 'lump' | 'packet' | 'roll' | 'unit';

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

const formatBatchLumpNo = (batchNo: string, index: number) => {
  const seq = String(index + 1).padStart(2, '0');
  const cleanBatch = String(batchNo || '').trim();
  return cleanBatch ? `${cleanBatch}/${seq}` : seq;
};

const buildLumpsFromQuickFill = (
  batchNo: string,
  countStr: string,
  perUnitStr: string,
  uom: string,
  defaultRack?: RackSlotValue
): GrnLumpDetail[] => {
  const count = Math.max(0, Math.min(200, parseInt(countStr || '0', 10)));
  const qty = parseFloat(perUnitStr || '0');
  if (!count || count <= 0) return [];
  const slot = formatRackSlot(defaultRack);
  return Array.from({ length: count }, (_, idx) => ({
    lump_no: formatBatchLumpNo(batchNo, idx),
    qty: qty > 0 ? String(qty) : '',
    uom,
    label: '',
    rack_no: defaultRack?.rack_no || '',
    rack_section: defaultRack?.rack_section || '',
    rack_layer: defaultRack?.rack_layer || '',
    rack_slot: slot || '',
  }));
};

interface GrnLineItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLine: GrnLineForm | null;
  isEditing: boolean;
  viewOnly: boolean;
  getItemOptions: (type: GrnItemType) => Array<{ value: string; label: string; code: string; name: string }>;
  onSave: (line: GrnLineForm, addAnother: boolean) => void;
}

export const GrnLineItemModal: React.FC<GrnLineItemModalProps> = ({
  isOpen,
  onClose,
  initialLine,
  isEditing,
  viewOnly,
  getItemOptions,
  onSave,
}) => {
  const [draft, setDraft] = useState<GrnLineForm | null>(initialLine);

  useEffect(() => {
    if (isOpen && initialLine) {
      setDraft(JSON.parse(JSON.stringify(initialLine)));
    }
  }, [isOpen, initialLine]);

  if (!isOpen || !draft) return null;

  const totalQty = draft.lump_details.reduce(
    (s, l) => s + (parseFloat(l.qty || '0') || 0),
    0
  );

  const handleCategoryChange = (nextType: GrnItemType) => {
    const defaultPack: GrnPackMode =
      nextType === 'fabric' ? 'lump' : nextType === 'trim' ? 'packet' : 'unit';
    const defaultUom = nextType === 'fabric' ? 'Meters' : 'Pcs';
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            item_type: nextType,
            item_id: '',
            item_code: '',
            item_name: '',
            pack_mode: defaultPack,
            uom: defaultUom,
            lump_details: prev.lump_details.map((l) => ({ ...l, uom: defaultUom })),
          }
        : prev
    );
  };

  const handlePackModeChange = (nextMode: GrnPackMode) => {
    let nextUom = draft.uom;
    if (nextMode === 'lump' || nextMode === 'roll') nextUom = 'Meters';
    if (nextMode === 'packet' || nextMode === 'unit') nextUom = 'Pcs';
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
      toast.error('Select a company item or enter a package / invoice description.');
      return;
    }
    if (draft.lump_details.length === 0 || totalQty <= 0) {
      toast.error('Add at least one unit/lump with a positive quantity.');
      return;
    }
    onSave(draft, addAnother);
  };

  const opts = getItemOptions(draft.item_type);

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[2rem] max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] font-mono font-bold">
                Batch: {draft.batch_no}
              </span>
              <span className="text-xs font-bold text-slate-500">
                {viewOnly ? 'Inspect Received Item Line' : isEditing ? 'Edit Received Item Line' : 'Add Received Item Line'}
              </span>
            </div>
            <h3 className="text-lg font-black text-slate-900 mt-0.5">
              {draft.item_name || draft.invoice_alias || `New ${draft.item_type.toUpperCase()} Line`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Category, Pack Mode, UOM */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Category *
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { v: 'fabric', label: 'Fabric', icon: Layers },
                    { v: 'trim', label: 'Trim', icon: Scissors },
                    { v: 'accessory', label: 'Acc.', icon: Box },
                  ] as const
                ).map(({ v, label, icon: Icon }) => (
                  <button
                    key={v}
                    type="button"
                    disabled={viewOnly}
                    onClick={() => handleCategoryChange(v)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      draft.item_type === v
                        ? 'bg-[#C82A2B] text-white border-[#C82A2B] shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Pack Mode
              </label>
              <select
                value={draft.pack_mode}
                onChange={(e) => handlePackModeChange(e.target.value as GrnPackMode)}
                disabled={viewOnly}
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="lump">Lumps</option>
                <option value="roll">Rolls</option>
                <option value="packet">Packets</option>
                <option value="unit">Direct Pcs</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                UOM
              </label>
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
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="Meters">Meters</option>
                <option value="Pcs">Pcs</option>
                <option value="Kg">Kg</option>
                <option value="Cones">Cones</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Size / Spec
              </label>
              <input
                type="text"
                value={draft.size}
                disabled={viewOnly}
                onChange={(e) => setDraft((p) => (p ? { ...p, size: e.target.value } : p))}
                placeholder="Standard"
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              />
            </div>

            <div className="md:col-span-6">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Item Name (Company Catalog){' '}
                <span className="font-normal normal-case text-slate-400">(Optional)</span>
              </label>
              <Select
                value={draft.item_id}
                disabled={viewOnly}
                onChange={(v) => {
                  const match = opts.find((o) => o.value === v);
                  setDraft((p) =>
                    p
                      ? {
                          ...p,
                          item_id: v,
                          item_code: match?.code || '',
                          item_name: match?.name || '',
                        }
                      : p
                  );
                }}
                options={opts.map((o) => ({ value: o.value, label: o.label }))}
                placeholder={`Select ${draft.item_type}...`}
              />
            </div>

            <div className="md:col-span-6">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Package / Invoice Description (Alias) *
              </label>
              <input
                type="text"
                value={draft.invoice_alias}
                onChange={(e) => setDraft((p) => (p ? { ...p, invoice_alias: e.target.value } : p))}
                disabled={viewOnly}
                placeholder='e.g. Navy Suiting 58" Roll / 4-Hole Button Box'
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#C82A2B] disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Quick Fill & Default Rack */}
          {!viewOnly && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              <div className="md:col-span-2">
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  No. of Units
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={draft.unit_count}
                  onChange={(e) => setDraft((p) => (p ? { ...p, unit_count: e.target.value } : p))}
                  className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Qty / Unit ({draft.uom})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.default_unit_qty}
                  onChange={(e) =>
                    setDraft((p) => (p ? { ...p, default_unit_qty: e.target.value } : p))
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Default Rack Slot (Optional)
                </label>
                <RackSlotPicker
                  value={draft.default_rack || EMPTY_RACK}
                  onChange={handleApplyRackToAll}
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={handleQuickGenerate}
                  className="w-full px-3 py-2 text-xs font-black uppercase tracking-wider text-[#C82A2B] bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 cursor-pointer"
                >
                  + Add {draft.unit_count || 0} Units
                </button>
              </div>
            </div>
          )}

          {/* Unit / Lump Breakdown */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                Unit / Lump Breakdown ({draft.lump_details.length} units · {totalQty.toFixed(2)} {draft.uom})
              </span>
              {!viewOnly && (
                <div className="flex items-center gap-3">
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
              {draft.lump_details.map((l, lIdx) => (
                <div
                  key={lIdx}
                  className="flex flex-wrap items-center gap-2 bg-slate-50/70 p-2 rounded-xl border border-slate-200"
                >
                  <span className="text-[11px] font-mono font-bold text-slate-700 px-2 py-1 bg-white border border-slate-200 rounded-lg">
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
                    className="w-20 px-2 py-1 text-xs font-bold border border-slate-200 rounded-lg bg-white"
                  />
                  <span className="text-[11px] text-slate-500 font-semibold">{l.uom || draft.uom}</span>
                  <div className="flex-1 min-w-[130px]">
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
                                  .map((x, xi) => ({ ...x, lump_no: formatBatchLumpNo(p.batch_no, xi) })),
                              }
                            : p
                        )
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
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
          <div className="flex items-center gap-2">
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
