'use client';

import React from 'react';
import { X, Layers, Scissors, Tag, Calculator, Receipt, Package } from 'lucide-react';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';

interface ItemLineAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: any | null;
  fabricsList?: any[];
}

const fmtCurrency = (val: any) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  return `₹ ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const ItemLineAuditModal: React.FC<ItemLineAuditModalProps> = ({
  isOpen,
  onClose,
  item,
  fabricsList = [],
}) => {
  if (!isOpen || !item) return null;

  const sb = item.size_breakdown || {};
  const itemName =
    item.product_name ||
    sb.product_name ||
    item.manual_item_name ||
    item.product_types?.name ||
    item.product_type_name ||
    'Uniform Item';

  const artNumber = item.art_number || sb.art_number || '—';
  const designNumber = item.design_number || sb.product_design_number || sb.design_number || '—';
  const deptName = sb.department_name || '—';
  const sizeVal = sb.selected_size || item.selected_size || '—';
  const brandTier = sb.brand_tier || '—';
  const qty = Number(item.quantity || 0);
  const description = item.description || sb.description || '';

  // Product SAM
  const rawSamMin = sb.sam_value ?? item.sam_value ?? null;
  const initialSamPrice = sb.initial_sam_price !== undefined && sb.initial_sam_price !== null ? Number(sb.initial_sam_price) : null;
  const finalSamPrice = sb.final_sam_price !== undefined && sb.final_sam_price !== null
    ? Number(sb.final_sam_price)
    : (item.labor_cost_per_item !== undefined && item.labor_cost_per_item !== null ? Number(item.labor_cost_per_item) : null);

  // Fabrics
  const resolveFabricName = (id: any) => {
    if (!id) return null;
    const f = fabricsList.find((fab: any) => String(fab.id) === String(id));
    return formatFabricDisplayName(f) || `Fabric #${id}`;
  };

  const fabricRows: Array<{
    role: string;
    name: string;
    sam?: any;
    initialSam?: any;
    meters?: any;
    rate?: any;
    initialRate?: any;
    cost?: any;
    initialCost?: any;
  }> = [];

  const mainFabId = item.fabric_id || sb.fabric_id;
  if (mainFabId) {
    fabricRows.push({
      role: 'Main Fabric (M)',
      name: resolveFabricName(mainFabId) || 'Custom Fabric',
      sam: sb.main_fabric_sam,
      initialSam: sb.initial_main_fabric_sam,
      meters: sb.main_fabric_meters,
      rate: sb.main_fabric_rate,
      initialRate: sb.initial_main_fabric_rate,
      cost: sb.main_fabric_cost,
      initialCost: sb.initial_main_fabric_cost,
    });
  }

  const att1Id = item.attachment_fabric1_id || sb.attachment_fabric1_id;
  if (att1Id) {
    fabricRows.push({
      role: sb.att_fabric1_role || 'Attachment Fabric (A1)',
      name: resolveFabricName(att1Id) || 'Attachment Fabric 1',
      sam: sb.attachment_fabric1_sam,
      initialSam: sb.initial_attachment_fabric1_sam,
      meters: sb.attachment_fabric1_meters,
      rate: sb.attachment_fabric1_rate,
      initialRate: sb.initial_attachment_fabric1_rate,
      cost: sb.attachment_fabric1_cost,
      initialCost: sb.initial_attachment_fabric1_cost,
    });
  }

  const att2Id = item.attachment_fabric2_id || sb.attachment_fabric2_id;
  if (att2Id) {
    fabricRows.push({
      role: sb.att_fabric2_role || 'Attachment Fabric (A2)',
      name: resolveFabricName(att2Id) || 'Attachment Fabric 2',
      sam: sb.attachment_fabric2_sam,
      initialSam: sb.initial_attachment_fabric2_sam,
      meters: sb.attachment_fabric2_meters,
      rate: sb.attachment_fabric2_rate,
      initialRate: sb.initial_attachment_fabric2_rate,
      cost: sb.attachment_fabric2_cost,
      initialCost: sb.initial_attachment_fabric2_cost,
    });
  }

  const extraAtts = Array.isArray(sb.extra_attachment_fabrics) ? sb.extra_attachment_fabrics : [];
  extraAtts.forEach((ef: any, idx: number) => {
    if (!ef?.fabric_id) return;
    fabricRows.push({
      role: ef.role || `Attachment Fabric (A${idx + 3})`,
      name: resolveFabricName(ef.fabric_id) || `Attachment #${ef.fabric_id}`,
      sam: ef.sam,
      initialSam: ef.initial_sam,
      meters: ef.meters,
      rate: ef.rate,
      initialRate: ef.initial_rate,
      cost: ef.cost,
      initialCost: ef.initial_cost,
    });
  });

  const fabricCostPerItem = item.fabric_cost_per_item !== undefined && item.fabric_cost_per_item !== null
    ? Number(item.fabric_cost_per_item)
    : null;

  // Set Fabric components
  const setFabricComponents = Array.isArray(sb.set_fabric?.components) ? sb.set_fabric.components : [];

  // Pricing & Tax
  const initialUnitPrice = sb.initial_price !== undefined && sb.initial_price !== null ? Number(sb.initial_price) : null;
  const computedUnitCost = sb.computed_unit_cost !== undefined && sb.computed_unit_cost !== null ? Number(sb.computed_unit_cost) : null;
  const finalUnitPrice = Number(item.unit_price || 0);
  const totalLinePrice = Number(item.total_price || finalUnitPrice * qty);
  const hsnCode = item.hsn_code || sb.hsn_code || '—';
  const taxPercent = item.tax_percent ?? sb.tax_percent ?? null;
  const taxAmount = item.tax_amount ?? sb.tax_amount ?? null;

  // Trims
  const trimsList = Array.isArray(sb.trims) ? sb.trims : (Array.isArray(item.trims) ? item.trims : []);
  const buttonCount = sb.button_count ?? item.button_count;
  const threadCount = sb.thread_count ?? item.thread_count;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[2rem] w-full max-w-3xl shadow-2xl border border-zinc-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-zinc-100 bg-zinc-50/80 flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[#C82A2B] text-[10px] font-black uppercase tracking-wider">
              <Calculator size={11} />
              BM / HQ Line Item Cost & SAM Audit
            </span>
            <h3 className="text-lg font-black text-zinc-900 mt-1.5 leading-snug">{itemName}</h3>
            <p className="text-xs font-semibold text-zinc-500 mt-0.5">
              Dept: <span className="text-zinc-800">{deptName}</span> · Qty:{' '}
              <span className="text-zinc-800 font-bold">{qty} pcs</span>
              {sizeVal !== '—' && (
                <>
                  {' '}
                  · Size: <span className="text-zinc-800 font-bold">{sizeVal}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto custom-scrollbar text-xs">
          {/* 1. Identity & Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50/80 p-4 rounded-2xl border border-zinc-200/70">
            <div>
              <p className="text-[10px] font-black uppercase text-zinc-400">Art Number</p>
              <p className="font-mono font-bold text-zinc-900 mt-0.5">{artNumber}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-zinc-400">Internal Design No</p>
              <p className="font-mono font-bold text-[#C82A2B] mt-0.5">{designNumber}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-zinc-400">Brand Tier</p>
              <p className="font-bold text-zinc-900 mt-0.5">{brandTier}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-zinc-400">HSN / GST</p>
              <p className="font-mono font-bold text-zinc-900 mt-0.5">
                {hsnCode} {taxPercent !== null ? `(${taxPercent}%)` : ''}
              </p>
            </div>
          </div>

          {description && (
            <div className="bg-amber-50/50 border border-amber-200/70 rounded-xl px-4 py-3">
              <p className="text-[10px] font-black uppercase text-amber-800 mb-1">Item Description</p>
              <p className="text-xs font-medium text-zinc-800 whitespace-pre-line">{description}</p>
            </div>
          )}

          {/* 2. Product SAM & Unit Price Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-zinc-200 rounded-2xl p-4 space-y-2.5 bg-white">
              <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                <Scissors size={13} className="text-[#C82A2B]" />
                <span>Product SAM Details</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-500 font-semibold">Product SAM (Minutes)</span>
                <span className="font-mono font-bold text-zinc-900">
                  {rawSamMin !== null ? `${Number(rawSamMin).toFixed(2)} min` : '—'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-500 font-semibold">Initial SAM Price</span>
                <span className="font-mono font-bold text-zinc-700">{fmtCurrency(initialSamPrice)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-zinc-800 font-black">Final SAM Price</span>
                <span className="font-mono font-black text-[#C82A2B]">{fmtCurrency(finalSamPrice)}</span>
              </div>
            </div>

            <div className="border border-zinc-200 rounded-2xl p-4 space-y-2.5 bg-white">
              <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                <Receipt size={13} className="text-[#C82A2B]" />
                <span>Pricing & Tax Summary</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-500 font-semibold">Initial Calculated Price</span>
                <span className="font-mono font-bold text-zinc-700">
                  {fmtCurrency(initialUnitPrice ?? computedUnitCost)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-800 font-black">Final Unit Price</span>
                <span className="font-mono font-black text-zinc-900">{fmtCurrency(finalUnitPrice)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-500 font-semibold">Line Total ({qty} × {fmtCurrency(finalUnitPrice)})</span>
                <span className="font-mono font-black text-[#C82A2B]">{fmtCurrency(totalLinePrice)}</span>
              </div>
              {taxAmount !== null && (
                <div className="flex justify-between py-0.5">
                  <span className="text-zinc-500 font-semibold">Line GST ({taxPercent ?? 0}%)</span>
                  <span className="font-mono font-bold text-zinc-700">{fmtCurrency(taxAmount)}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3. Fabric SAM & Cost Breakdown */}
          <div className="border border-zinc-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-zinc-700">
                <Layers size={13} className="text-[#C82A2B]" />
                <span>Fabric SAM & Material Cost</span>
              </div>
              {fabricCostPerItem !== null && (
                <span className="text-xs font-black text-zinc-900 font-mono">
                  Fabric Cost / Unit: {fmtCurrency(fabricCostPerItem)}
                </span>
              )}
            </div>

            {fabricRows.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50/60 border-b border-zinc-100 text-[10px] font-black uppercase text-zinc-500">
                    <th className="px-4 py-2">Slot</th>
                    <th className="px-4 py-2">Fabric Name</th>
                    <th className="px-4 py-2 text-right">Fabric SAM</th>
                    <th className="px-4 py-2 text-right">Meters</th>
                    <th className="px-4 py-2 text-right">Rate / m</th>
                    <th className="px-4 py-2 text-right">Fabric Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {fabricRows.map((fr, i) => {
                    const showInitSam = fr.initialSam != null && fr.sam != null && Math.abs(Number(fr.initialSam) - Number(fr.sam)) > 0.005;
                    const showInitRate = fr.initialRate != null && fr.rate != null && Math.abs(Number(fr.initialRate) - Number(fr.rate)) > 0.005;
                    const showInitCost = fr.initialCost != null && fr.cost != null && Math.abs(Number(fr.initialCost) - Number(fr.cost)) > 0.005;
                    return (
                      <tr key={i} className="hover:bg-zinc-50/50">
                        <td className="px-4 py-2.5 font-bold text-zinc-700 whitespace-nowrap">{fr.role}</td>
                        <td className="px-4 py-2.5 font-semibold text-zinc-900">{fr.name}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-zinc-800">
                          {showInitSam && (
                            <div className="text-[10px] text-zinc-400 font-normal">Initial: {Number(fr.initialSam).toFixed(2)}</div>
                          )}
                          <div>{fr.sam !== undefined && fr.sam !== null ? Number(fr.sam).toFixed(2) : '—'}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-zinc-800">
                          {fr.meters !== undefined && fr.meters !== null ? `${Number(fr.meters).toFixed(2)} m` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-zinc-800">
                          {showInitRate && (
                            <div className="text-[10px] text-zinc-400 font-normal">Initial: {fmtCurrency(fr.initialRate)}</div>
                          )}
                          <div>{fr.rate !== undefined && fr.rate !== null ? fmtCurrency(fr.rate) : '—'}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-black text-[#C82A2B]">
                          {showInitCost && (
                            <div className="text-[10px] text-zinc-400 font-normal">Initial: {fmtCurrency(fr.initialCost)}</div>
                          )}
                          <div>{fr.cost !== undefined && fr.cost !== null ? fmtCurrency(fr.cost) : '—'}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="px-4 py-4 text-xs text-zinc-400 font-semibold">
                No fabric slots recorded on this item line.
              </div>
            )}
          </div>

          {/* 4. Set Fabric Components (if applicable) */}
          {setFabricComponents.length > 0 && (
            <div className="border border-violet-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-violet-50 border-b border-violet-200 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-violet-900">
                <Package size={13} />
                <span>Set Fabric Components</span>
              </div>
              <div className="p-4 space-y-1.5 bg-white">
                {setFabricComponents.map((c: any, idx: number) => (
                  <div key={idx} className="flex justify-between text-xs font-semibold text-zinc-700">
                    <span>
                      {c.pieces_per_set || 1}× {c.product_name || c.art_number || 'Garment'}
                    </span>
                    <span className="font-mono text-zinc-900">
                      {Number(c.meters_per_piece || 0).toFixed(2)} m/pc
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. Trims & Accessories (if any) */}
          {(buttonCount || threadCount || trimsList.length > 0) && (
            <div className="border border-zinc-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                <Tag size={13} className="text-[#C82A2B]" />
                <span>Trims & Accessories</span>
              </div>
              <div className="flex flex-wrap gap-3 text-xs font-semibold text-zinc-700">
                {buttonCount ? <span>Buttons: <strong className="text-zinc-900">{buttonCount}</strong></span> : null}
                {threadCount ? <span>Threads: <strong className="text-zinc-900">{threadCount}</strong></span> : null}
                {trimsList.map((t: any, i: number) => (
                  <span key={i} className="px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-800">
                    {t.name || t.trim_name || `Trim #${t.trim_id || i + 1}`}
                    {t.quantity ? ` × ${t.quantity}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-100 bg-zinc-50/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
