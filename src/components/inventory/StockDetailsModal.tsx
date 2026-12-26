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
  QrCode,
} from 'lucide-react';
import { InventoryBatchQrModal, InventoryBatchQrUnit } from './InventoryBatchQrModal';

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
  hideCommitted?: boolean;
  reservedBranchId?: number | null;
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
  hideCommitted = false,
  reservedBranchId,
}) => {
  const [batches, setBatches] = useState<BatchUnit[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [qrUnit, setQrUnit] = useState<InventoryBatchQrUnit | null>(null);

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
    open_qty?: number;
    reserved_qty?: number;
    committed_qty?: number;
    sizes?: Array<{ size: string; quantity: number; reserved_quantity: number; committed_quantity?: number }>;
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
  const totalReserved =
    reservedBranchId !== undefined
      ? (reservedBranchId
          ? branchBreakdown
              .filter((b) => Number(b.branch_id) === Number(reservedBranchId))
              .reduce((s, b) => s + Number(b.reserved_qty || 0), 0)
          : 0)
      : stocksList.reduce((s, st) => s + Number(st.reserved_quantity || 0), 0);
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
            <div className="p-3.5 rounded-2xl bg-[#FFF8F8] border border-[#C82A2B]/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Stock ({uom})
              </p>
              <p className="text-xl font-black font-mono text-[#C82A2B] mt-1">
                {totalQty.toLocaleString('en-IN', { maximumFractionDigits: 2 })} <span className="text-xs font-bold">{uom}</span>
              </p>
            </div>

            {itemType === 'readymade' || itemType === 'accessory' ? (
              <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Available / Reserved
                </p>
                <p className="text-xl font-black font-mono text-emerald-700 mt-1">
                  {(totalQty - totalReserved).toLocaleString('en-IN')} /{' '}
                  <span className="text-sm text-amber-700">{totalReserved}</span>
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Tracked {itemType === 'fabric' ? 'Lumps' : 'Packs / Rolls'}
                </p>
                <p className="text-xl font-black font-mono text-slate-900 mt-1">
                  {batches.length}{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    ({totalBatchesRemaining.toFixed(2)} {uom})
                  </span>
                </p>
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Active Batches
              </p>
              <p className="text-xl font-black font-mono text-slate-900 mt-1">
                {batchGroups.length}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Locations With Stock
              </p>
              <p className="text-xl font-black font-mono text-slate-900 mt-1">
                {branchBreakdown.filter((b) => b.quantity > 0).length}
              </p>
            </div>
          </div>

          {/* Locations & Length Distribution */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#C82A2B]" />
                Branch-Wise Stock
              </h3>
              {branchBreakdown.length === 0 ? (
                <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-slate-200">
                  No branch-specific stock records yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                  {branchBreakdown.map((b) => {
                    const openVal = b.open_qty !== undefined ? Number(b.open_qty) : Number(b.quantity || 0);
                    const allowReserved =
                      reservedBranchId === undefined
                        ? true
                        : Boolean(reservedBranchId && Number(b.branch_id) === Number(reservedBranchId));
                    const resVal = allowReserved ? Number(b.reserved_qty || 0) : 0;
                    const comVal = hideCommitted ? 0 : Number(b.committed_qty || 0);
                    return (
                      <div key={b.branch_id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-800">
                            {b.branch_name} {b.branch_code ? `(${b.branch_code})` : ''}
                          </span>
                          {(resVal > 0 || comVal > 0) && (
                            <div className="flex items-center gap-2 mt-0.5 text-[10px] font-semibold">
                              {resVal > 0 && <span className="text-amber-700">Reserved: {resVal}</span>}
                              {comVal > 0 && <span className="text-indigo-700">Committed: {comVal}</span>}
                            </div>
                          )}
                        </div>
                        <span className="font-mono font-black text-slate-900">
                          {openVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })} {uom}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {lengthDistribution.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#C82A2B]" />
                  {itemType === 'fabric' ? 'Lump Length' : 'Pack / Roll Size'} Summary
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                  {lengthDistribution.map((d, idx) => (
                    <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-slate-700">
                        {d.qty.toFixed(2)} {d.uom} × {d.count} {itemType === 'fabric' ? 'lumps' : 'units'}
                      </span>
                      <span className="font-mono font-black text-emerald-700">
                        {d.total.toFixed(2)} {d.uom}
                      </span>
                    </div>
                  ))}
                </div>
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

          {/* Batch-Grouped & Individual Lump / Packet / Roll Breakdown */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#C82A2B]" />
              Batch &amp; {itemType === 'fabric' ? 'Lump' : 'Unit / Packet / Roll'} Details
            </h3>

            {loadingBatches ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading batch records...
              </div>
            ) : batchGroups.length === 0 ? (
              <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl border border-slate-200">
                No GRN batch records found for this selection. Approved GRNs will appear here.
              </p>
            ) : (
              <div className="space-y-4">
                {batchGroups.map((grp) => (
                  <div
                    key={grp.key}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                  >
                    {/* Batch Group Header */}
                    <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-black bg-slate-900 text-white px-2 py-0.5 rounded-md">
                            {grp.batch_no}
                          </span>
                          <span className="text-xs font-bold text-slate-800">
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
                              ? 'Varying Lengths'
                              : `${Number(grp.units[0]?.remaining_qty || 0).toFixed(2)} ${grp.uom} each`}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {grp.grn_number ? `${grp.grn_number} · ` : ''}
                          {grp.vendor_name ? `${grp.vendor_name} · ` : ''}
                          {grp.invoice_alias ? `"${grp.invoice_alias}" · ` : ''}
                          {grp.received_date ? formatDate(grp.received_date) : ''}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-sm font-black text-[#C82A2B]">
                          {grp.totalRemaining.toFixed(2)} / {grp.totalInitial.toFixed(2)} {grp.uom}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          {grp.units.length} {grp.pack_mode}(s) · {formatCurrency(grp.unit_price)}/{grp.uom}
                        </div>
                      </div>
                    </div>

                    {/* Clean 4-column table for Individual Lumps */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50/40 border-b border-slate-100 text-[10px] font-black uppercase text-slate-500">
                          <tr>
                            <th className="px-4 py-2">Lump / Unit No</th>
                            <th className="px-4 py-2">Rack Slot</th>
                            <th className="px-4 py-2 text-right">Available / Initial</th>
                            <th className="px-4 py-2 text-right">Status</th>
                            <th className="px-4 py-2 text-right">QR</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {grp.units.map((u) => (
                            <tr key={u.id} className="hover:bg-slate-50/60">
                              <td className="px-4 py-2 font-mono font-bold text-slate-900">{u.lump_no}</td>
                              <td className="px-4 py-2 font-mono text-slate-600">{u.rack_slot || '—'}</td>
                              <td className="px-4 py-2 text-right font-mono font-bold text-slate-900">
                                {Number(u.remaining_qty).toFixed(2)}{' '}
                                <span className="text-slate-400 font-normal">/ {Number(u.initial_qty).toFixed(2)} {u.uom}</span>
                              </td>
                              <td className="px-4 py-2 text-right">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                    u.status === 'Available'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : u.status === 'Partial'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {u.status === 'Available' ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : (
                                    <AlertTriangle className="w-3 h-3" />
                                  )}
                                  {u.status}
                                </span>
                              </td>
                              <td className="px-4 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQrUnit({
                                      ...u,
                                      branch_name: grp.branch_name,
                                      branch_code: grp.branch_code,
                                      grn_number: grp.grn_number || undefined,
                                      vendor_name: grp.vendor_name || undefined,
                                      received_date: grp.received_date || undefined,
                                    })
                                  }
                                  className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#C82A2B] hover:border-[#C82A2B]/40 hover:bg-[#FFF1F1] cursor-pointer"
                                  title="View / Print Inventory Stock QR"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      <InventoryBatchQrModal
        isOpen={Boolean(qrUnit)}
        onClose={() => setQrUnit(null)}
        unit={qrUnit}
      />
    </div>
  );
};
