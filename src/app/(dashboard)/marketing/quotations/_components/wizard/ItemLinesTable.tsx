'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Plus, Pencil, Trash2, Shirt, Layers, Package, ChevronDown, Scissors } from 'lucide-react';
import type { ItemKind, ManualItem } from '../../page';
import { ITEM_KIND_LABELS, getItemKind, lineAmount, getLineTaxPercent, lineTaxAmount, EXTRA_CHARGE_OPTIONS, resolveExtraChargeType, splitExtraCharges, allocateProportionalDiscounts, ExtraCharge, ExtraChargeType } from '../../_lib/itemLines';

export interface ItemLineView {
  item: ManualItem;
  index: number; // index in the underlying manualItems array
  title: string;
  subtitle?: string;
  subtitleLines?: string[];
}

interface ItemLinesTableProps {
  lines: ItemLineView[];
  onAdd: (kind: ItemKind) => void;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  onChangeQty: (index: number, value: string) => void;
  onChangeRate: (index: number, value: string) => void;
  onChangeName?: (index: number, value: string) => void;
  onChangeTaxPercent?: (index: number, value: string) => void;
  onAddCustom?: (item: { name: string; quantity: string; price: string; tax_percent?: string }) => void;
  allProducts?: any[];
  fabricsList?: any[];
  hsnList?: any[];
  isTaxInclusive?: boolean;
  setIsTaxInclusive?: (val: boolean) => void;
  gstPercent?: string;
  setGstPercent?: (val: string) => void;
  extraCharges?: ExtraCharge[];
  setExtraCharges?: React.Dispatch<React.SetStateAction<ExtraCharge[]>>;
}

const KIND_OPTIONS: { kind: ItemKind; label: string; hint: string; icon: React.ReactNode }[] = [
  { kind: 'READYMADE', label: 'Readymades', hint: 'In-house garments: fabric, trims & SAM', icon: <Shirt size={14} /> },
  { kind: 'FABRIC', label: 'Fabrics', hint: 'Fabric by the meter (draft Set Fabric in Customer Departments)', icon: <Layers size={14} /> },
  { kind: 'ACCESSORY', label: 'Accessories', hint: 'Accessories & trade readymades', icon: <Package size={14} /> },
];

const KIND_BADGE: Record<ItemKind, string> = {
  CUSTOM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  READYMADE: 'bg-[#FFF1F1] text-[#C82A2B] border-[#C82A2B]/20',
  FABRIC: 'bg-sky-50 text-sky-700 border-sky-200',
  SET_FABRIC: 'bg-violet-50 text-violet-700 border-violet-200',
  ACCESSORY: 'bg-amber-50 text-amber-700 border-amber-200',
};

const cellInput = 'w-full min-w-0 px-2 py-1.5 text-xs font-bold font-mono border border-zinc-200 rounded-lg text-zinc-900 text-right focus:outline-none focus:border-[#C82A2B] focus:ring-1 focus:ring-[#C82A2B]/20 bg-white';

export default function ItemLinesTable({
  lines,
  onAdd,
  onEdit,
  onDelete,
  onChangeQty,
  onChangeRate,
  onChangeName,
  onChangeTaxPercent,
  onAddCustom,
  allProducts = [],
  fabricsList = [],
  hsnList = [],
  isTaxInclusive = false,
  setIsTaxInclusive,
  gstPercent = '5',
  setGstPercent,
  extraCharges = [],
  setExtraCharges,
}: ItemLinesTableProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Fast entry inputs for custom quotation (Sl No, Item, qty, rate, tax %, amount)
  const [customItem, setCustomItem] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [customRate, setCustomRate] = useState('');
  const [customTax, setCustomTax] = useState('5');
  const itemInputRef = useRef<HTMLInputElement>(null);

  const parsedQty = parseFloat(customQty) || 0;
  const parsedRate = parseFloat(customRate) || 0;
  const parsedTax = parseFloat(customTax) || 0;
  const enteredPreview = parsedQty * parsedRate;
  const computedBase = isTaxInclusive && parsedTax > 0 ? enteredPreview / (1 + parsedTax / 100) : enteredPreview;
  const computedTaxAmount = isTaxInclusive ? enteredPreview - computedBase : computedBase * (parsedTax / 100);
  const computedTotal = isTaxInclusive ? enteredPreview : computedBase + computedTaxAmount;

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const handleAddCustom = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!customItem.trim()) return;
    if (!(parsedQty > 0)) return;
    if (customRate === '' || isNaN(parsedRate) || parsedRate < 0) return;

    if (onAddCustom) {
      onAddCustom({
        name: customItem.trim(),
        quantity: customQty,
        price: customRate,
        tax_percent: customTax
      });
      setCustomItem('');
      setCustomQty('1');
      setCustomRate('');
      setCustomTax('5');
      itemInputRef.current?.focus();
    }
  };

  const computeLine = (enteredAmt: number, pct: number) => {
    if (isTaxInclusive) {
      const base = pct > 0 ? enteredAmt / (1 + pct / 100) : enteredAmt;
      return { base, tax: enteredAmt - base, total: enteredAmt };
    }
    const tax = enteredAmt * (pct / 100);
    return { base: enteredAmt, tax, total: enteredAmt + tax };
  };

  const { discountTotal: totalDiscount } = splitExtraCharges(extraCharges);

  const lineMeta = lines.map((l) => {
    const kind = getItemKind(l.item);
    const pct = kind === 'CUSTOM'
      ? (parseFloat(l.item.tax_percent || '5') || 0)
      : getLineTaxPercent(l.item, allProducts, fabricsList, hsnList);
    const pre = computeLine(lineAmount(l.item), pct);
    return { kind, pct, preBase: pre.base };
  });

  const lineDiscounts = allocateProportionalDiscounts(
    lineMeta.map((m) => m.preBase),
    totalDiscount
  );

  const computedLines = lineMeta.map((m, idx) => {
    const disc = lineDiscounts[idx] || 0;
    const netBase = Math.max(0, Math.round((m.preBase - disc) * 100) / 100);
    const netTax = Math.round(netBase * (m.pct / 100) * 100) / 100;
    const netTotal = Math.round((netBase + netTax) * 100) / 100;
    return { ...m, discount: disc, base: netBase, tax: netTax, total: netTotal };
  });

  const grandTotals = computedLines.reduce(
    (acc, cl) => {
      acc.base += cl.base;
      acc.tax += cl.tax;
      acc.total += cl.total;
      return acc;
    },
    { base: 0, tax: 0, total: 0 }
  );
  const extraGstRate = parseFloat(gstPercent) || 0;
  const extraTotals = extraCharges.reduce(
    (acc, ec) => {
      if (resolveExtraChargeType(ec) === 'discount') return acc;
      const q = Math.abs(parseFloat(ec.quantity || '1') || 0);
      const r = Math.abs(parseFloat(ec.rate || '0') || 0);
      const entered = q * r;
      if (entered <= 0) return acc;
      const { base, tax, total } = computeLine(entered, extraGstRate);
      acc.base += base;
      acc.tax += tax;
      acc.total += total;
      return acc;
    },
    { base: 0, tax: 0, total: 0 }
  );

  const grandBaseTotal = grandTotals.base + extraTotals.base;
  const grandTaxTotal = grandTotals.tax + extraTotals.tax;
  const grandTotalWithTax = grandTotals.total + extraTotals.total;

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto border border-zinc-200 rounded-2xl bg-white shadow-sm">
        <table className="w-full table-fixed text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-black uppercase text-zinc-500 tracking-wider whitespace-nowrap">
              <th className="p-3 w-14 text-center">SL No.</th>
              <th className="p-3">Item</th>
              <th className="p-3 w-32 text-right">Quantity</th>
              <th className="p-3 w-28 text-right">Rate (₹)</th>
              <th className="p-3 w-36 text-right">Taxable Amount (₹)</th>
              <th className="p-3 w-32 text-right">Tax</th>
              <th className="p-3 w-32 text-right">Amount (₹)</th>
              <th className="p-3 w-24 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-10 text-center">
                  <p className="text-xs font-black text-zinc-400">No items yet</p>
                  <p className="text-[10px] font-semibold text-zinc-400 mt-1">Use the input below to quickly add custom quotation items, or "Add Catalog Line" for pre-configured garments.</p>
                </td>
              </tr>
            ) : (
              lines.map((l, i) => {
                const cl = computedLines[i];
                const kind = cl.kind;
                const taxPercent = cl.pct;
                const baseAmt = cl.base;
                const taxAmt = cl.tax;
                const totalAmt = cl.total;
                const lineDisc = cl.discount;

                return (
                  <tr key={l.item.id} className="hover:bg-zinc-50/60">
                    <td className="p-3 text-center text-xs font-black text-zinc-500">{i + 1}</td>
                    <td className="p-3">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className={`mt-0.5 px-1.5 py-0.5 rounded border text-[8px] font-black uppercase tracking-wider shrink-0 ${KIND_BADGE[kind]}`}>
                          {ITEM_KIND_LABELS[kind]}
                        </span>
                        {kind === 'CUSTOM' ? (
                          <div className="flex-1 min-w-0">
                            <input
                              type="text"
                              value={l.item.name || l.item.product_name || ''}
                              onChange={e => onChangeName ? onChangeName(l.index, e.target.value) : undefined}
                              title={l.item.name || l.item.product_name || ''}
                              className="w-full px-2 py-1 text-xs font-bold border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:border-[#C82A2B] bg-white"
                              placeholder="Custom item name..."
                            />
                          </div>
                        ) : (
                          <div className="flex-1 min-w-0" title={[l.title, ...(l.subtitleLines || (l.subtitle ? [l.subtitle] : []))].filter(Boolean).join('\n')}>
                            <p className="text-xs font-black text-zinc-900 truncate">{l.title}</p>
                            {l.subtitleLines && l.subtitleLines.length > 0 ? (
                              <div className="mt-0.5 space-y-0.5 min-w-0">
                                {l.subtitleLines.map((sub, sIdx) => (
                                  <p key={sIdx} title={sub} className="text-[10px] font-semibold text-zinc-500 truncate leading-tight">
                                    {sub}
                                  </p>
                                ))}
                              </div>
                            ) : (
                              l.subtitle && <p className="text-[10px] font-semibold text-zinc-400 truncate">{l.subtitle}</p>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          step={kind === 'FABRIC' ? '0.01' : '1'}
                          value={l.item.quantity}
                          onChange={e => onChangeQty(l.index, e.target.value)}
                          className={`${cellInput} px-2 min-w-0`}
                        />
                        {kind === 'FABRIC' && <span className="text-[10px] font-black text-zinc-400 shrink-0">m</span>}
                      </div>
                    </td>
                    <td className="p-3">
                      {l.item.size_breakdown?.initial_price !== undefined &&
                        Number(l.item.size_breakdown.initial_price) > 0 &&
                        Math.abs(Number(l.item.size_breakdown.initial_price) - (parseFloat(l.item.price) || 0)) > 0.005 && (
                        <div className="text-[10px] font-mono text-zinc-400 text-right mb-0.5">
                          Initial: ₹{Number(l.item.size_breakdown.initial_price).toFixed(2)}
                        </div>
                      )}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={l.item.price}
                        onChange={e => onChangeRate(l.index, e.target.value)}
                        className={cellInput}
                      />
                    </td>
                    <td className="p-3 text-right font-mono text-xs font-bold text-zinc-800">
                      ₹{baseAmt.toFixed(2)}
                    </td>
                    <td className="p-3">
                      {kind === 'CUSTOM' ? (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.5"
                              value={l.item.tax_percent ?? '5'}
                              onChange={e => onChangeTaxPercent ? onChangeTaxPercent(l.index, e.target.value) : undefined}
                              className="w-14 px-1.5 py-1 text-xs font-bold font-mono border border-zinc-200 rounded-lg text-zinc-900 text-right focus:outline-none focus:border-[#C82A2B] bg-white"
                            />
                            <span className="text-[10px] font-bold text-zinc-400">%</span>
                          </div>
                          <span className="text-[10px] font-mono text-zinc-500 font-bold">
                            ₹{taxAmt.toFixed(2)}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-zinc-100 font-mono text-[10px] font-black text-zinc-700">
                            {taxPercent}%
                          </span>
                          <span className="text-[10px] font-mono font-bold text-zinc-500">
                            ₹{taxAmt.toFixed(2)}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <p className="font-mono text-xs font-black text-zinc-900">
                        ₹{totalAmt.toFixed(2)}
                      </p>
                      {lineDisc > 0 && (
                        <p className="text-[9px] font-mono text-emerald-700 font-bold">
                          Disc: -₹{lineDisc.toFixed(2)}
                        </p>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          title="Edit item"
                          onClick={() => onEdit(l.index)}
                          className="w-8 h-8 rounded-lg bg-zinc-50 text-zinc-500 hover:bg-zinc-900 hover:text-white border border-zinc-200 flex items-center justify-center transition-all"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          title="Delete item"
                          onClick={() => onDelete(l.index)}
                          className="w-8 h-8 rounded-lg bg-red-50 text-red-400 hover:bg-red-500 hover:text-white border border-red-100 flex items-center justify-center transition-all"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* EXTRA CHARGES (JUST BEFORE SUBTOTAL) */}
        {setExtraCharges && (
          <div className="border-t border-zinc-200 bg-zinc-50/40 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-700">
                Extra Charges
              </span>
              <button
                type="button"
                onClick={() =>
                  setExtraCharges((prev) => [
                    ...prev,
                    { charge_type: 'freight', label: 'Freight', quantity: '1', rate: '0', type: 'product' },
                  ])
                }
                className="px-2.5 py-1 bg-[#FFF1F1] hover:bg-red-100 text-[#C82A2B] rounded-lg font-black uppercase tracking-widest text-[9px] transition-all cursor-pointer"
              >
                + Add Extra Charge
              </button>
            </div>

            {extraCharges.length > 0 && (
              <div className="space-y-1.5">
                {extraCharges.map((ec, idx) => {
                  const chargeType = resolveExtraChargeType(ec);
                  const isDiscount = chargeType === 'discount';
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-[12.5rem_minmax(0,1fr)_8.5rem_2.25rem] gap-2 items-center"
                    >
                      <select
                        value={chargeType}
                        onChange={(e) => {
                          const nextType = e.target.value as ExtraChargeType;
                          const matched = EXTRA_CHARGE_OPTIONS.find((o) => o.value === nextType);
                          const isDefaultLabel =
                            !ec.label.trim() ||
                            EXTRA_CHARGE_OPTIONS.some(
                              (o) => o.defaultName.toLowerCase() === ec.label.trim().toLowerCase()
                            );
                          setExtraCharges((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    charge_type: nextType,
                                    label: isDefaultLabel ? (matched?.defaultName || row.label) : row.label,
                                  }
                                : row
                            )
                          );
                        }}
                        className={`w-full px-3 py-1.5 text-xs font-bold border rounded-xl focus:outline-none focus:border-[#C82A2B] transition-all ${
                          isDiscount
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                            : 'bg-white border-zinc-200 text-zinc-900'
                        }`}
                      >
                        {EXTRA_CHARGE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder={isDiscount ? 'Discount note (optional)' : 'Description (optional)'}
                        value={ec.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExtraCharges((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, label: val } : row))
                          );
                        }}
                        className="w-full px-3 py-1.5 text-xs font-semibold border border-zinc-200 rounded-xl text-zinc-900 focus:outline-none focus:border-[#C82A2B] bg-white transition-all"
                      />
                      <div className="relative">
                        <span
                          className={`absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold ${
                            isDiscount ? 'text-emerald-700' : 'text-zinc-400'
                          }`}
                        >
                          {isDiscount ? '-₹' : '+₹'}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0"
                          value={ec.rate}
                          onChange={(e) => {
                            const val = e.target.value.replace(/^-/, '');
                            setExtraCharges((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, quantity: '1', rate: val } : row
                              )
                            );
                          }}
                          className={`w-full pl-8 pr-2.5 py-1.5 text-xs font-bold font-mono border rounded-xl text-right focus:outline-none focus:border-[#C82A2B] transition-all ${
                            isDiscount
                              ? 'bg-emerald-50/40 border-emerald-200 text-emerald-900'
                              : 'bg-white border-zinc-200 text-zinc-900'
                          }`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExtraCharges((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Remove this charge"
                        aria-label="Remove this charge"
                        className="w-8 h-8 flex items-center justify-center text-red-400 bg-white hover:text-white hover:bg-red-500 rounded-lg border border-red-100 transition-all cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {(lines.length > 0 || extraTotals.total > 0) && (
          <div className="bg-zinc-50 border-t border-zinc-200 px-4 py-3 flex flex-wrap items-center justify-between gap-4">
            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
              Subtotal
            </span>
            <div className="flex flex-wrap items-center gap-5">
              <div className="text-right">
                <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400 block">Taxable</span>
                <span className="font-mono text-xs font-black text-zinc-800">₹{grandBaseTotal.toFixed(2)}</span>
              </div>
              <div className="text-right">
                <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400 block">Total Tax</span>
                <span className="font-mono text-xs font-black text-zinc-700">₹{grandTaxTotal.toFixed(2)}</span>
              </div>
              <div className="text-right pl-3 border-l border-zinc-200">
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#C82A2B] block">Total</span>
                <span className="font-mono text-sm font-black text-[#C82A2B]">₹{grandTotalWithTax.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* CUSTOM QUOTATION INPUT CARD */}
      <div className="bg-gradient-to-r from-zinc-50 via-white to-zinc-50 border-2 border-zinc-200 hover:border-[#C82A2B]/40 rounded-2xl p-5 shadow-sm space-y-3 transition-colors">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C82A2B] animate-pulse" />
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900">
              Custom Quotation Input
            </h4>
            <span className="text-[10px] font-bold text-zinc-400">
              (Sl No is assigned automatically · Enter Item, Qty, Rate to compute Total Amount)
            </span>
          </div>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen(o => !o)}
              className="h-9 px-3.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-xl font-bold uppercase tracking-wider text-[10px] flex items-center gap-2 border border-zinc-200 transition-all"
            >
              <Plus size={13} strokeWidth={2.5} /> Add Catalog Line <ChevronDown size={12} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-white border border-zinc-200 rounded-2xl shadow-xl z-30 overflow-hidden">
                {KIND_OPTIONS.map(opt => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onAdd(opt.kind);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-[#FFF1F1] flex items-start gap-3 transition-colors border-b border-zinc-100 last:border-b-0"
                  >
                    <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${KIND_BADGE[opt.kind]}`}>{opt.icon}</span>
                    <span>
                      <span className="block text-xs font-black text-zinc-900">{opt.label}</span>
                      <span className="block text-[10px] font-semibold text-zinc-400">{opt.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <form onSubmit={handleAddCustom} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          {/* Sl No (comes automatically) */}
          <div className="sm:col-span-1 space-y-1">
            <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block text-center">
              Sl No
            </label>
            <div className="h-11 flex items-center justify-center font-mono font-black text-xs bg-zinc-100 text-zinc-700 rounded-xl border border-zinc-200 select-none">
              #{lines.length + 1}
            </div>
          </div>

          {/* Item */}
          <div className="sm:col-span-4 space-y-1">
            <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block">
              Item
            </label>
            <input
              ref={itemInputRef}
              type="text"
              placeholder="Enter item name / description (e.g. Formal Blazer, Custom Shirt...)"
              value={customItem}
              onChange={(e) => setCustomItem(e.target.value)}
              className="h-11 w-full px-3.5 text-xs font-bold border border-zinc-200 rounded-xl text-zinc-900 focus:outline-none focus:border-[#C82A2B] focus:ring-2 focus:ring-[#C82A2B]/20 bg-white"
            />
          </div>

          {/* Qty */}
          <div className="sm:col-span-2 space-y-1">
            <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block text-right">
              Qty
            </label>
            <input
              type="number"
              min="1"
              step="1"
              placeholder="Qty"
              value={customQty}
              onChange={(e) => setCustomQty(e.target.value)}
              className="h-11 w-full px-3 text-xs font-mono font-bold border border-zinc-200 rounded-xl text-zinc-900 text-right focus:outline-none focus:border-[#C82A2B] focus:ring-2 focus:ring-[#C82A2B]/20 bg-white"
            />
          </div>

          {/* Rate */}
          <div className="sm:col-span-2 space-y-1">
            <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block text-right">
              Rate (₹)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={customRate}
              onChange={(e) => setCustomRate(e.target.value)}
              className="h-11 w-full px-3 text-xs font-mono font-bold border border-zinc-200 rounded-xl text-zinc-900 text-right focus:outline-none focus:border-[#C82A2B] focus:ring-2 focus:ring-[#C82A2B]/20 bg-white"
            />
          </div>

          {/* Tax (%) */}
          <div className="sm:col-span-1 space-y-1">
            <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block text-right">
              Tax (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              placeholder="5"
              value={customTax}
              onChange={(e) => setCustomTax(e.target.value)}
              className="h-11 w-full px-2 text-xs font-mono font-bold border border-zinc-200 rounded-xl text-zinc-900 text-right focus:outline-none focus:border-[#C82A2B] focus:ring-2 focus:ring-[#C82A2B]/20 bg-white"
            />
          </div>

          {/* Amount (Total) */}
          <div className="sm:col-span-2 space-y-1">
            <label className="text-[9px] font-black uppercase tracking-widest text-[#C82A2B] block text-right">
              Amount (Total)
            </label>
            <div className="h-11 px-3 flex flex-col justify-center items-end bg-[#FFF1F1] rounded-xl border border-[#C82A2B]/20">
              <span className="font-mono font-black text-xs text-[#C82A2B]">
                ₹{computedTotal.toFixed(2)}
              </span>
              <span className="text-[9px] font-mono text-zinc-400 font-medium">
                Tax: ₹{computedTaxAmount.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="sm:col-span-12 flex justify-between items-center pt-1">
            <span className="text-[10px] text-zinc-400 font-semibold">
              Tip: Press Enter in any field or click Add Item to append.
            </span>
            <button
              type="submit"
              disabled={!customItem.trim() || !(parsedQty > 0) || customRate === ''}
              className="h-9 px-5 bg-[#C82A2B] hover:bg-[#A81D1E] disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center gap-1.5 shadow-md shadow-[#C82A2B]/20 transition-all active:scale-95"
            >
              <Plus size={13} strokeWidth={3} /> Add Item
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
