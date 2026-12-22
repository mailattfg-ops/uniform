'use client';

import React, { useMemo } from 'react';
import { Plus, Trash2, Scissors, Layers } from 'lucide-react';
import type { ManualItem } from '../../page';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { formatProductDisplayName, parseQty, resolveDeptGenderEntityCount } from '../../_lib/itemLines';
import { useArtGenders } from '@/lib/artGenders';

export interface SetFabricAttachment {
  fabric_id: string;
  fabric_name: string;
  meters_per_piece: number;
  rate_per_meter: number;
}

export interface SetFabricComponent {
  id: string;
  product_id: string;
  art_number: string;
  product_name: string;
  pieces_per_set: number;
  fabric_id: string;
  fabric_name: string;
  meters_per_piece: number;
  rate_per_meter: number;
  include_attachments: boolean;
  attachments: SetFabricAttachment[];
}

export interface SetFabricData {
  set_qty: number;
  department_name?: string;
  gender?: string;
  manual_set_price?: string;
  meters_per_set: number;
  total_meters: number;
  components: SetFabricComponent[];
  fabric_totals: Array<{
    fabric_id: string;
    fabric_name: string;
    meters_per_set: number;
    total_meters: number;
  }>;
}

interface SetFabricFormProps {
  item: ManualItem;
  index: number;
  allProducts: any[];
  fabricsList: any[];
  masterItems: any[];
  orgDepartments: any[];
  orgEntities?: any[];
  calculateFabricCost?: (fabricId: string, metersStr: string, fabricSamStr: string, productTypeId: string, itemBrandTier?: string) => number;
  onPatch: (index: number, changes: Partial<ManualItem>) => void;
}

function getFabricRate(fab: any): number {
  if (!fab) return 0;
  return Number(
    fab.selling_price ??
      fab.rate ??
      fab.price_per_meter ??
      fab.unit_price ??
      fab.average_rate ??
      fab.cost_per_meter ??
      0
  ) || 0;
}

function resolveProductConsumption(prod: any, deptName?: string) {
  if (!prod) return { main: 1.25, att1: 0, att2: 0 };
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
  const main = parseFloat(String(row?.main_fabric ?? prod.main_fabric ?? prod.main_fabric_meters ?? 1.25)) || 1.25;
  const att1 = parseFloat(String(row?.attachment_fabric1 ?? prod.attachment_fabric1 ?? 0)) || 0;
  const att2 = parseFloat(String(row?.attachment_fabric2 ?? prod.attachment_fabric2 ?? 0)) || 0;
  return { main, att1, att2 };
}

function computeSetSummary(
  components: SetFabricComponent[],
  setQty: number,
  departmentName: string,
  manualSetPrice?: string,
  gender?: string
) {
  const fabricMap = new Map<string, { fabric_id: string; fabric_name: string; meters_per_set: number }>();
  let metersPerSet = 0;
  let calculatedSetPrice = 0;

  for (const comp of components) {
    const pcs = Math.max(1, Number(comp.pieces_per_set) || 1);
    const mPerPc = Math.max(0, Number(comp.meters_per_piece) || 0);
    const mForComp = pcs * mPerPc;
    metersPerSet += mForComp;
    calculatedSetPrice += mForComp * (Number(comp.rate_per_meter) || 0);

    if (comp.fabric_id && mForComp > 0) {
      const existing = fabricMap.get(String(comp.fabric_id));
      if (existing) {
        existing.meters_per_set += mForComp;
      } else {
        fabricMap.set(String(comp.fabric_id), {
          fabric_id: String(comp.fabric_id),
          fabric_name: comp.fabric_name || 'Fabric',
          meters_per_set: mForComp,
        });
      }
    }

    if (comp.include_attachments && Array.isArray(comp.attachments)) {
      for (const att of comp.attachments) {
        const attM = pcs * (Number(att.meters_per_piece) || 0);
        if (att.fabric_id && attM > 0) {
          metersPerSet += attM;
          calculatedSetPrice += attM * (Number(att.rate_per_meter) || 0);
          const existingAtt = fabricMap.get(String(att.fabric_id));
          if (existingAtt) {
            existingAtt.meters_per_set += attM;
          } else {
            fabricMap.set(String(att.fabric_id), {
              fabric_id: String(att.fabric_id),
              fabric_name: att.fabric_name || 'Attachment Fabric',
              meters_per_set: attM,
            });
          }
        }
      }
    }
  }

  const safeQty = Math.max(0, setQty || 0);
  const fabric_totals = Array.from(fabricMap.values()).map((f) => ({
    ...f,
    meters_per_set: Math.round(f.meters_per_set * 100) / 100,
    total_meters: Math.round(f.meters_per_set * safeQty * 100) / 100,
  }));

  const roundedMetersPerSet = Math.round(metersPerSet * 100) / 100;
  const total_meters = Math.round(roundedMetersPerSet * safeQty * 100) / 100;
  const roundedCalcPrice = Math.round(calculatedSetPrice * 100) / 100;
  const hasManual = manualSetPrice !== undefined && manualSetPrice !== '' && !isNaN(Number(manualSetPrice));
  const effectivePrice = hasManual ? Number(manualSetPrice) : roundedCalcPrice;

  const set_fabric: SetFabricData = {
    set_qty: safeQty,
    department_name: departmentName || '',
    gender: gender || '',
    manual_set_price: hasManual ? String(manualSetPrice) : '',
    meters_per_set: roundedMetersPerSet,
    total_meters,
    components,
    fabric_totals,
  };

  return { set_fabric, calculatedSetPrice: roundedCalcPrice, effectivePrice };
}

export default function SetFabricForm({
  item,
  index,
  allProducts,
  fabricsList,
  masterItems,
  orgDepartments,
  orgEntities = [],
  calculateFabricCost,
  onPatch,
}: SetFabricFormProps) {
  const { genders: artGenders } = useArtGenders();
  const resolveFabricRate = (fab: any): number => {
    if (!fab) return 0;
    if (calculateFabricCost) {
      const samVal = Number(fab.latest_sam) > 0 ? String(fab.latest_sam) : '6.777';
      const calc = calculateFabricCost(String(fab.id), '1', samVal, '', undefined);
      if (calc > 0) return Number(calc.toFixed(2));
    }
    return getFabricRate(fab);
  };
  const readymadeProducts = useMemo(() => {
    return (allProducts || []).filter((p: any) => {
      const cat = String(p.category || '').toLowerCase();
      const pType = String(p.product_type || '').toLowerCase();
      return (
        cat !== 'accessories' &&
        cat !== 'trade_readymade' &&
        cat !== 'readymade_trade' &&
        pType !== 'accessories'
      );
    });
  }, [allProducts]);

  const sf: SetFabricData = item.size_breakdown?.set_fabric || {
    set_qty: parseQty(item) || 1,
    department_name: item.department_name || '',
    manual_set_price: '',
    meters_per_set: 0,
    total_meters: 0,
    components: [],
    fabric_totals: [],
  };

  const components: SetFabricComponent[] = Array.isArray(sf.components) ? sf.components : [];
  const setQty = parseQty(item) || sf.set_qty || 1;
  const deptName = item.department_name || sf.department_name || '';
  const selectedGender = item.gender || sf.gender || '';

  const commitUpdate = (
    nextComps: SetFabricComponent[],
    nextQty: number,
    nextDept: string,
    nextManualPrice?: string,
    explicitName?: string,
    nextGender?: string
  ) => {
    const resolvedGender = nextGender !== undefined ? nextGender : selectedGender;
    const { set_fabric, effectivePrice } = computeSetSummary(
      nextComps,
      nextQty,
      nextDept,
      nextManualPrice !== undefined ? nextManualPrice : sf.manual_set_price,
      resolvedGender
    );

    const autoName =
      nextComps.length > 0
        ? `${nextComps.map((c) => `${c.pieces_per_set || 1} ${c.product_name || c.art_number || 'Item'}`).join(' + ')} Fabric Set`
        : 'Set Fabric';

    const currentName = explicitName !== undefined ? explicitName : item.name || '';
    const shouldAutoName = !currentName || currentName.endsWith('Fabric Set') || currentName === 'Set Fabric';
    const nextName = explicitName !== undefined ? explicitName : shouldAutoName ? autoName : currentName;

    onPatch(index, {
      item_kind: 'SET_FABRIC',
      name: nextName,
      product_name: nextName,
      quantity: String(nextQty),
      price: String(effectivePrice),
      department_name: nextDept,
      gender: resolvedGender,
      fabric_id: nextComps[0]?.fabric_id || '',
      size_breakdown: {
        ...(item.size_breakdown || {}),
        item_kind: 'SET_FABRIC',
        is_set_fabric: true,
        set_fabric,
      },
    });
  };

  const buildAttachmentsForProduct = (prod: any, dept: string): SetFabricAttachment[] => {
    const cons = resolveProductConsumption(prod, dept);
    const list: SetFabricAttachment[] = [];
    if (prod.attachment_fabric1_id && cons.att1 > 0) {
      const f1 = fabricsList.find((f: any) => String(f.id) === String(prod.attachment_fabric1_id));
      list.push({
        fabric_id: String(prod.attachment_fabric1_id),
        fabric_name: formatFabricDisplayName(f1) || 'Attachment Fabric 1',
        meters_per_piece: cons.att1,
        rate_per_meter: resolveFabricRate(f1),
      });
    }
    if (prod.attachment_fabric2_id && cons.att2 > 0) {
      const f2 = fabricsList.find((f: any) => String(f.id) === String(prod.attachment_fabric2_id));
      list.push({
        fabric_id: String(prod.attachment_fabric2_id),
        fabric_name: formatFabricDisplayName(f2) || 'Attachment Fabric 2',
        meters_per_piece: cons.att2,
        rate_per_meter: resolveFabricRate(f2),
      });
    }
    return list;
  };

  const handleAddComponent = () => {
    const newComp: SetFabricComponent = {
      id: `sf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      product_id: '',
      art_number: '',
      product_name: '',
      pieces_per_set: 1,
      fabric_id: '',
      fabric_name: '',
      meters_per_piece: 0,
      rate_per_meter: 0,
      include_attachments: false,
      attachments: [],
    };
    commitUpdate([...components, newComp], setQty, deptName);
  };

  const handleSelectProduct = (compIdx: number, productId: string) => {
    const prod = readymadeProducts.find((p: any) => String(p.id) === String(productId));
    const next = [...components];
    if (!prod) {
      next[compIdx] = { ...next[compIdx], product_id: '', art_number: '', product_name: '' };
      commitUpdate(next, setQty, deptName);
      return;
    }

    const cons = resolveProductConsumption(prod, deptName);
    const mainFabId = prod.main_fabric_id ? String(prod.main_fabric_id) : '';
    const mainFab = fabricsList.find((f: any) => String(f.id) === mainFabId);
    const prodName = formatProductDisplayName(prod, masterItems) || prod.name || prod.art_number || 'Garment';

    next[compIdx] = {
      ...next[compIdx],
      product_id: String(prod.id),
      art_number: prod.art_number || '',
      product_name: prodName,
      fabric_id: mainFabId,
      fabric_name: formatFabricDisplayName(mainFab) || '',
      meters_per_piece: cons.main,
      rate_per_meter: resolveFabricRate(mainFab),
      attachments: buildAttachmentsForProduct(prod, deptName),
    };
    commitUpdate(next, setQty, deptName);
  };

  const resolveSetQtyForDeptGender = (targetDeptLabel: string, targetGender: string): number | null => {
    if (!targetDeptLabel) return null;
    const matchedD = (orgDepartments || []).find((d: any) => {
      const label = d.division ? `${d.name} (${d.division})` : d.name;
      return label === targetDeptLabel || d.name === targetDeptLabel;
    });
    if (!matchedD) return null;
    const cnt = resolveDeptGenderEntityCount(matchedD.id, targetGender, orgDepartments, orgEntities);
    return cnt > 0 ? cnt : null;
  };

  const handleDepartmentChange = (nextDept: string) => {
    const next = components.map((comp) => {
      if (!comp.product_id) return comp;
      const prod = readymadeProducts.find((p: any) => String(p.id) === String(comp.product_id));
      if (!prod) return comp;
      const cons = resolveProductConsumption(prod, nextDept);
      return {
        ...comp,
        meters_per_piece: cons.main,
        attachments: buildAttachmentsForProduct(prod, nextDept),
      };
    });
    const autoQty = resolveSetQtyForDeptGender(nextDept, selectedGender);
    commitUpdate(next, autoQty ?? setQty, nextDept, undefined, undefined, selectedGender);
  };

  const handleGenderChange = (nextGender: string) => {
    const autoQty = resolveSetQtyForDeptGender(deptName, nextGender);
    commitUpdate(components, autoQty ?? setQty, deptName, undefined, undefined, nextGender);
  };

  const updateComponent = (compIdx: number, patch: Partial<SetFabricComponent>) => {
    const next = components.map((c, idx) => (idx === compIdx ? { ...c, ...patch } : c));
    commitUpdate(next, setQty, deptName);
  };

  const removeComponent = (compIdx: number) => {
    const next = components.filter((_, idx) => idx !== compIdx);
    commitUpdate(next, setQty, deptName);
  };

  const { calculatedSetPrice } = computeSetSummary(components, setQty, deptName, sf.manual_set_price);

  return (
    <div className="space-y-4">
      {/* Top Row: Set Title, Department/Class, Gender, Number of Sets */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3.5 bg-zinc-50 rounded-2xl border border-zinc-200/80">
        <div className="sm:col-span-4">
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
            Set / Kit Title
          </label>
          <input
            type="text"
            value={item.name || ''}
            onChange={(e) => commitUpdate(components, setQty, deptName, sf.manual_set_price, e.target.value)}
            placeholder="e.g. 2 Pant + 3 Shirt + 1 Blazer Fabric Set"
            className="w-full px-3 py-2 text-xs font-bold bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
            Department / Class
          </label>
          <select
            value={deptName}
            onChange={(e) => handleDepartmentChange(e.target.value)}
            className="w-full px-3 py-2 text-xs font-bold bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
          >
            <option value="">Base Readymade Consumption</option>
            {(orgDepartments || []).map((d: any) => {
              const label = d.division ? `${d.name} (${d.division})` : d.name;
              return (
                <option key={d.id || label} value={label}>
                  {label}
                </option>
              );
            })}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
            Gender
          </label>
          <select
            value={selectedGender}
            onChange={(e) => handleGenderChange(e.target.value)}
            className="w-full px-3 py-2 text-xs font-bold bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
          >
            <option value="">All / Unisex</option>
            {artGenders.map((g) => (
              <option key={g.id || g.name} value={g.name}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
            No. of Sets / Persons *
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={item.quantity || '1'}
            onChange={(e) => commitUpdate(components, Math.max(0, parseInt(e.target.value || '0', 10) || 0), deptName)}
            className="w-full px-3 py-2 text-xs font-black font-mono text-right bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
          />
        </div>
      </div>

      {/* Component Garment Items */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
            <Scissors size={12} className="text-[#C82A2B]" />
            Garment Components in Set ({components.length})
          </span>
          <button
            type="button"
            onClick={handleAddComponent}
            className="px-3 py-1.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer"
          >
            <Plus size={12} strokeWidth={3} />
            Add Garment (Art No)
          </button>
        </div>

        {components.length === 0 ? (
          <div className="p-6 text-center rounded-2xl border-2 border-dashed border-zinc-200 bg-zinc-50/50">
            <Layers size={24} className="mx-auto text-zinc-300 mb-1.5" />
            <p className="text-xs font-bold text-zinc-600">No garment components added yet</p>
            <p className="text-[10px] text-zinc-400 mt-0.5">
              Click &quot;Add Garment (Art No)&quot; to add 1 or more garments (e.g., 2 Pants, 3 Shirts, 1 Blazer).
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
            {components.map((comp, idx) => {
              const pcs = Math.max(1, Number(comp.pieces_per_set) || 1);
              const perSetMeters = pcs * (Number(comp.meters_per_piece) || 0);
              const totalCompMeters = perSetMeters * setQty;

              return (
                <div
                  key={comp.id}
                  className="p-3 rounded-2xl border border-zinc-200 bg-white space-y-2.5 shadow-2xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-5">
                      <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block mb-1">
                        Readymade / Art No *
                      </label>
                      <select
                        value={comp.product_id}
                        onChange={(e) => handleSelectProduct(idx, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      >
                        <option value="">Select Art No...</option>
                        {readymadeProducts.map((p: any) => {
                          const label = `${p.art_number ? `${p.art_number} · ` : ''}${formatProductDisplayName(p, masterItems) || p.name}`;
                          return (
                            <option key={p.id} value={String(p.id)}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block mb-1">
                        Qty / Set
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={comp.pieces_per_set}
                        onChange={(e) =>
                          updateComponent(idx, { pieces_per_set: Math.max(1, parseInt(e.target.value || '1', 10) || 1) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-black font-mono text-right bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block mb-1">
                        Meters / Pc
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.05"
                        value={comp.meters_per_piece}
                        onChange={(e) =>
                          updateComponent(idx, { meters_per_piece: Math.max(0, parseFloat(e.target.value || '0') || 0) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-black font-mono text-right bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block mb-1">
                        Rate / m
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={comp.rate_per_meter}
                        onChange={(e) =>
                          updateComponent(idx, { rate_per_meter: Math.max(0, parseFloat(e.target.value || '0') || 0) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-black font-mono text-right bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeComponent(idx)}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title="Remove component"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Fabric Selection & Attachment Toggle */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-1.5 border-t border-zinc-100">
                    <div className="sm:col-span-6">
                      <select
                        value={comp.fabric_id}
                        onChange={(e) => {
                          const fab = fabricsList.find((f: any) => String(f.id) === String(e.target.value));
                          updateComponent(idx, {
                            fabric_id: String(e.target.value),
                            fabric_name: formatFabricDisplayName(fab) || '',
                            rate_per_meter: fab ? resolveFabricRate(fab) : comp.rate_per_meter,
                          });
                        }}
                        className="w-full px-2.5 py-1 text-[11px] font-semibold bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-[#C82A2B]"
                      >
                        <option value="">Select Main Fabric...</option>
                        {(fabricsList || []).map((f: any) => (
                          <option key={f.id} value={String(f.id)}>
                            {formatFabricDisplayName(f)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      {comp.attachments && comp.attachments.length > 0 && (
                        <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-zinc-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={comp.include_attachments}
                            onChange={(e) => updateComponent(idx, { include_attachments: e.target.checked })}
                            className="rounded border-zinc-300 text-[#C82A2B] focus:ring-[#C82A2B]"
                          />
                          <span>+ Attachment Fabrics ({comp.attachments.length})</span>
                        </label>
                      )}
                    </div>

                    <div className="sm:col-span-3 text-right">
                      <span className="text-[10px] font-mono font-bold text-zinc-600">
                        {perSetMeters.toFixed(2)}m/set · <strong className="text-[#C82A2B]">{totalCompMeters.toFixed(2)}m</strong> total
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Totals & Optional Set Price Override */}
      <div className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-200/80 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-7 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block">
            Fabric Totals ({setQty} Set{setQty === 1 ? '' : 's'})
          </span>
          {sf.fabric_totals && sf.fabric_totals.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {sf.fabric_totals.map((ft) => (
                <span
                  key={ft.fabric_id}
                  className="px-2 py-0.5 rounded-lg bg-white border border-zinc-200 text-[10px] font-bold text-zinc-800"
                >
                  {ft.fabric_name}: <strong className="font-mono text-[#C82A2B]">{ft.total_meters.toFixed(2)}m</strong>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-400 italic">No fabric calculated yet</p>
          )}
        </div>

        <div className="sm:col-span-5">
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
            Manual Set Price Override (Auto: {calculatedSetPrice.toFixed(2)})
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={sf.manual_set_price || ''}
            onChange={(e) => commitUpdate(components, setQty, deptName, e.target.value)}
            placeholder={`Auto (${calculatedSetPrice.toFixed(2)})`}
            className="w-full px-3 py-2 text-xs font-black font-mono text-right bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
          />
        </div>
      </div>
    </div>
  );
}
