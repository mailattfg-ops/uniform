'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import { formatDate, formatCurrency } from '@/lib/formatters';
import {
  X,
  Layers,
  Building2,
  Package,
  Scissors,
  Tag,
  SlidersHorizontal,
  Grid3X3,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

export type StockDetailItemType = 'fabric' | 'trim' | 'accessory' | 'readymade';

interface BatchUnit {
  id: number;
  branch_id: number;
  item_type: string;
  item_id: string;
  item_name: string;
  invoice_alias?: string | null;
  batch_no: string;
  lump_no: string;
  pack_mode: string;
  uom: string;
  initial_qty: number;
  remaining_qty: number;
  unit_price: number;
  rack_slot?: string | null;
  status: string;
  received_date?: string;
  branches?: { id: number; code: string; name: string };
  grns?: { grn_number: string; vendor_name: string; vendor_invoice_no: string };
}

interface StockDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemType: StockDetailItemType;
  item: any | null;
  selectedBranchId: string;
  selectedSize?: string;
  onOpenAdjust?: () => void;
  onOpenSizeMatrix?: () => void;
}

export const StockDetailsModal: React.FC<StockDetailsModalProps> = ({
  isOpen,
  onClose,
  itemType,
  item,
  selectedBranchId,
  selectedSize,
  onOpenAdjust,
  onOpenSizeMatrix,
}) => {
  const [batches, setBatches] = useState<BatchUnit[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);

  const apiItemType = itemType === 'readymade' ? 'product' : itemType;
  const itemId = item?.id ? String(item.id) : '';

  useEffect(() => {
    if (!isOpen || !itemId) {
      setBatches([]);
      return;
    }
    setLoadingBatches(true);
    api
      .get('/grns/branch-batches', {
        params: {
          item_type: apiItemType,
          item_id: itemId,
          branch_id: selectedBranchId && selectedBranchId !== 'all' ? selectedBranchId : undefined,
        },
      })
      .then((res) => setBatches(res.data || []))
      .catch(() => setBatches([]))
      .finally(() => setLoadingBatches(false));
  }, [isOpen, apiItemType, itemId, selectedBranchId]);

  // Group batches by (batch_no, branch_id) so varying lump lengths/counts stay clearly separated per batch
  const batchGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        batch_no: string;
        branch_id: number;
        branch_name: string;
        branch_code: string;
        grn_number?: string;
        vendor_name?: string;
        invoice_alias?: string;
        pack_mode: string;
        uom: string;
        unit_price: number;
        received_date?: string;
        units: BatchUnit[];
        totalRemaining: number;
        totalInitial: number;
        hasVaryingQty: boolean;
      }
    >();

    for (const b of batches) {
      const key = `${b.batch_no}::${b.branch_id}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          batch_no: b.batch_no,
          branch_id: b.branch_id,
          branch_name: b.branches?.name || `Branch #${b.branch_id}`,
          branch_code: b.branches?.code || '',
          grn_number: b.grns?.grn_number,
          vendor_name: b.grns?.vendor_name,
          invoice_alias: b.invoice_alias || undefined,
          pack_mode: b.pack_mode || 'lump',
          uom: b.uom || 'Meters',
          unit_price: Number(b.unit_price || 0),
          received_date: b.received_date,
          units: [],
          totalRemaining: 0,
          totalInitial: 0,
          hasVaryingQty: false,
        });
      }
      const grp = map.get(key)!;
      grp.units.push(b);
      grp.totalRemaining += Number(b.remaining_qty || 0);
      grp.totalInitial += Number(b.initial_qty || 0);
    }

    for (const grp of map.values()) {
      const distinctQtys = new Set(grp.units.map((u) => Number(u.remaining_qty || 0).toFixed(3)));
      grp.hasVaryingQty = distinctQtys.size > 1;
    }

    return Array.from(map.values());
  }, [batches]);

  // Length / Unit distribution summary (e.g., 40.00m × 2 lumps = 80.00m, 38.50m × 1 lump = 38.50m)
  const lengthDistribution = useMemo(() => {
    const dist = new Map<string, { qty: number; uom: string; count: number; total: number }>();
    for (const b of batches) {
      const rem = Number(b.remaining_qty || 0);
      if (rem <= 0) continue;
      const uom = b.uom || 'Meters';
      const key = `${rem.toFixed(2)}::${uom}`;
      const cur = dist.get(key) || { qty: rem, uom, count: 0, total: 0 };
      cur.count += 1;
      cur.total += rem;
      dist.set(key, cur);
    }
    return Array.from(dist.values()).sort((a, b) => b.qty - a.qty);
  }, [batches]);

  if (!isOpen || !item) return null;

  const branchBreakdown: Array<{
    branch_id: number;
    branch_name: string;
    branch_code: string;
    quantity: number;
    sizes?: Array<{ size: string; quantity: number; reserved_quantity: number }>;
  }> = item.branch_breakdown || [];

  const uom =
    itemType === 'fabric'
      ? 'Meters'
      : itemType === 'trim'
        ? item.uom || 'Pcs'
        : 'Pcs';

  const stocksList: any[] = Array.isArray(item.stocks) ? item.stocks : [];
  const totalQty =
    itemType === 'fabric' || itemType === 'trim'
      ? Number(item.quantity || 0)
      : stocksList.reduce((s, st) => s + Number(st.quantity || 0), 0);
  const totalReserved = stocksList.reduce((s, st) => s + Number(st.reserved_quantity || 0), 0);
  const totalBatchesRemaining = batches.reduce((s, b) => s + Number(b.remaining_qty || 0), 0);

  const titleIcon =
    itemType === 'fabric' ? (
      <Scissors className="w-5 h-5" />
    ) : itemType === 'trim' ? (
      <Tag className="w-5 h-5" />
    ) : (
      <Package className="w-5 h-5" />
    );

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-900/55 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-4 md:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 my-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#FFF1F1] text-[#C82A2B] border border-[#C82A2B]/20">
              {titleIcon}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900">
                  {item.name || 'Item Stock Details'}
                </h2>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-slate-200/70 text-slate-700">
                  {item.code || item.art_number || `#${item.id}`}
                </span>
                {selectedSize && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-[#FFF1F1] text-[#9E1B1D]">
                    Size: {selectedSize}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 capitalize">
                {itemType} Inventory ·{' '}
                {selectedBranchId === 'all' ? 'All Branches (Consolidated)' : `Filtered Branch`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenSizeMatrix && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSizeMatrix();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                Size Matrix
              </button>
            )}
            {onOpenAdjust && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdjust();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider bg-[#C82A2B] hover:bg-[#A81D1E] text-white cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Adjust Stock
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Total Stock ({uom})
              </p>
              <p className="text-xl font-black font-mono text-slate-900 mt-1">
                {totalQty.toLocaleString('en-IN', { maximumFractionDigits: 2 })} {uom}
              </p>
            </div>

            {itemType === 'readymade' || itemType === 'accessory' ? (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Net Available / Reserved
                </p>
                <p className="text-xl font-black font-mono text-emerald-700 mt-1">
                  {(totalQty - totalReserved).toLocaleString('en-IN')} /{' '}
                  <span className="text-sm text-amber-700">{totalReserved}</span>
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Tracked {itemType === 'fabric' ? 'Lumps' : 'Packs / Rolls'}
                </p>
                <p className="text-xl font-black font-mono text-teal-700 mt-1">
                  {batches.length}{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    ({totalBatchesRemaining.toFixed(2)} {uom})
                  </span>
                </p>
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Active Batches
              </p>
              <p className="text-xl font-black font-mono text-indigo-700 mt-1">
                {batchGroups.length}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Branches With Stock
              </p>
              <p className="text-xl font-black font-mono text-slate-900 mt-1">
                {branchBreakdown.filter((b) => b.quantity > 0).length}
              </p>
            </div>
          </div>

          {/* Branch-Wise Breakdown */}
          <div className="space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-indigo-600" />
              Branch-Wise Stock Breakdown
            </h3>
            {branchBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-slate-200">
                No branch-specific stock records yet (existing legacy stock is in global pool).
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {branchBreakdown.map((b) => (
                  <div
                    key={b.branch_id}
                    className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {b.branch_name} ({b.branch_code})
                      </span>
                      <span className="font-mono font-black text-xs text-indigo-700">
                        {b.quantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })} {uom}
                      </span>
                    </div>
                    {b.sizes && b.sizes.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                        {b.sizes.map((sz, i) => (
                          <span
                            key={i}
                            className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700"
                          >
                            {sz.size}: {sz.quantity}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Size-Wise Matrix (Readymades & Accessories) */}
          {(itemType === 'readymade' || itemType === 'accessory') && stocksList.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Grid3X3 className="w-3.5 h-3.5 text-[#C82A2B]" />
                Size-Wise Stock ({selectedBranchId === 'all' ? 'Global' : 'Selected Branch'})
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="px-3 py-2 text-left">Size</th>
                      <th className="px-3 py-2 text-right">Physical</th>
                      <th className="px-3 py-2 text-right">Reserved</th>
                      <th className="px-3 py-2 text-right">Available</th>
                      <th className="px-3 py-2 text-right">Threshold</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stocksList.map((st: any, idx: number) => {
                      const avail = Math.max(0, Number(st.quantity || 0) - Number(st.reserved_quantity || 0));
                      return (
                        <tr key={st.id || idx}>
                          <td className="px-3 py-2 font-black text-slate-900">{st.size}</td>
                          <td className="px-3 py-2 text-right font-mono">{st.quantity || 0}</td>
                          <td className="px-3 py-2 text-right font-mono text-amber-700">
                            {st.reserved_quantity || 0}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                            {avail}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-500">
                            {st.low_stock_threshold ?? 5}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Length / Unit Distribution Summary (for Fabrics & Trims with batches) */}
          {lengthDistribution.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-teal-600" />
                Available {itemType === 'fabric' ? 'Lump Length' : 'Pack / Roll Size'} Distribution
              </h3>
              <div className="flex flex-wrap gap-2">
                {lengthDistribution.map((d, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 font-semibold"
                  >
                    <span className="font-mono font-black">
                      {d.qty.toFixed(2)} {d.uom}
                    </span>{' '}
                    × {d.count} ={' '}
                    <span className="font-mono font-bold">
                      {d.total.toFixed(2)} {d.uom}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Batch-Grouped & Individual Lump / Packet / Roll Breakdown */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              Batch &amp; Individual {itemType === 'fabric' ? 'Lump' : 'Unit / Packet / Roll'} Details
            </h3>

            {loadingBatches ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading batch &amp; lump records...
              </div>
            ) : batchGroups.length === 0 ? (
              <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl border border-slate-200">
                No GRN batch / lump records found for this selection. Approved GRNs will appear here with exact{' '}
                <span className="font-mono">batch_no/01</span> lump tracking.
              </p>
            ) : (
              <div className="space-y-3">
                {batchGroups.map((grp) => (
                  <div
                    key={grp.key}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                  >
                    {/* Batch Group Header */}
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-black bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-md">
                            Batch: {grp.batch_no}
                          </span>
                          <span className="text-xs font-bold text-slate-700">
                            {grp.branch_name} {grp.branch_code ? `(${grp.branch_code})` : ''}
                          </span>
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                              grp.hasVaryingQty
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {grp.hasVaryingQty
                              ? 'Varying Lengths / Counts'
                              : `Uniform (${Number(grp.units[0]?.remaining_qty || 0).toFixed(2)} ${grp.uom} each)`}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {grp.grn_number ? `${grp.grn_number} · ` : ''}
                          {grp.vendor_name ? `Vendor: ${grp.vendor_name} · ` : ''}
                          {grp.invoice_alias ? `Invoice Alias: "${grp.invoice_alias}" · ` : ''}
                          {grp.received_date ? `Received: ${formatDate(grp.received_date)}` : ''}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-sm font-black text-slate-900">
                          {grp.totalRemaining.toFixed(2)} / {grp.totalInitial.toFixed(2)} {grp.uom}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {grp.units.length} {grp.pack_mode}(s) · {formatCurrency(grp.unit_price)}/{grp.uom}
                        </div>
                      </div>
                    </div>

                    {/* Individual Lumps / Packets / Rolls inside this Batch */}
                    <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {grp.units.map((u) => (
                        <div
                          key={u.id}
                          className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-1"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-xs font-black text-slate-900 truncate">
                              {u.lump_no}
                            </span>
                            {u.rack_slot && (
                              <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200 shrink-0">
                                {u.rack_slot}
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-0.5 text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                u.status === 'Available'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : u.status === 'Partial'
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {u.status === 'Available' ? (
                                <CheckCircle2 className="w-2.5 h-2.5" />
                              ) : (
                                <AlertTriangle className="w-2.5 h-2.5" />
                              )}
                              {u.status}
                            </span>
                          </div>
                          <div className="font-mono text-xs font-bold text-teal-700">
                            {Number(u.remaining_qty).toFixed(2)} / {Number(u.initial_qty).toFixed(2)}{' '}
                            <span className="text-[10px] font-normal text-slate-500">{u.uom}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
