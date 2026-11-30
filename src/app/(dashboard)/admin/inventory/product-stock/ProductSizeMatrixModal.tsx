'use client';

import React, { useState, useMemo } from 'react';
import {
  X,
  SlidersHorizontal,
  Plus,
  Minus,
  Save,
  CheckCircle2,
  AlertCircle,
  PackageCheck,
  Grid,
  List,
  RefreshCw,
} from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import {
  getGarmentDimensions,
  formatDualSize,
  parseDualSize,
  DEFAULT_TOP_CHESTS,
  DEFAULT_TOP_LENGTHS,
  DEFAULT_PANTS_WAISTS,
  DEFAULT_PANTS_LENGTHS,
} from '@/lib/sizing';

interface StockRecord {
  id?: number;
  product_id?: number;
  size: string;
  quantity: number;
  reserved_quantity?: number;
  low_stock_threshold?: number;
}

interface Product {
  id: number;
  name: string;
  art_number: string;
  gender: string;
  category?: string;
  materials?: string;
  base_size?: string | null;
  other_sizes?: string | null;
  product_types?: { id: number; name: string };
  stocks: StockRecord[];
}

interface ProductSizeMatrixModalProps {
  product: Product;
  onClose: () => void;
  onRefresh: () => void;
}

export default function ProductSizeMatrixModal({
  product,
  onClose,
  onRefresh,
}: ProductSizeMatrixModalProps) {
  const dimConfig = useMemo(() => {
    return getGarmentDimensions(
      product.name || product.product_types?.name || product.category
    );
  }, [product]);

  // Determine active rows (Dim 1) and columns (Dim 2)
  const rows = useMemo(() => {
    if (!dimConfig.isDual) return [];
    return dimConfig.dim1.defaultOptions;
  }, [dimConfig]);

  const cols = useMemo(() => {
    if (!dimConfig.isDual || !dimConfig.dim2) return [];
    return dimConfig.dim2.defaultOptions;
  }, [dimConfig]);

  // Map existing stocks by composite size
  const stockMap = useMemo(() => {
    const map = new Map<string, StockRecord>();
    (product.stocks || []).forEach((st) => {
      const parsed = parseDualSize(st.size);
      map.set(parsed.formatted, st);
    });
    return map;
  }, [product.stocks]);

  // Mode: View Matrix vs Bulk Edit Mode
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // In-flight edits: size -> { quantity, threshold }
  const [matrixDraft, setMatrixDraft] = useState<
    Record<string, { quantity: number; threshold: number; changed: boolean }>
  >({});

  // Initialize draft when entering edit mode
  const handleToggleEditMode = () => {
    if (!isEditMode) {
      const initial: Record<string, { quantity: number; threshold: number; changed: boolean }> = {};
      if (dimConfig.isDual) {
        rows.forEach((r) => {
          cols.forEach((c) => {
            const sz = formatDualSize(r, c);
            const current = stockMap.get(sz);
            initial[sz] = {
              quantity: current?.quantity ?? 0,
              threshold: current?.low_stock_threshold ?? 5,
              changed: false,
            };
          });
        });
      }
      setMatrixDraft(initial);
    }
    setIsEditMode(!isEditMode);
  };

  const handleDraftChange = (size: string, quantity: number, threshold?: number) => {
    setMatrixDraft((prev) => {
      const existing = prev[size] || { quantity: 0, threshold: 5, changed: false };
      return {
        ...prev,
        [size]: {
          quantity: Math.max(0, quantity),
          threshold: threshold !== undefined ? Math.max(0, threshold) : existing.threshold,
          changed: true,
        },
      };
    });
  };

  // Quick single-cell delta adjust
  const handleQuickDelta = async (size: string, delta: number) => {
    const current = stockMap.get(size);
    const currentQty = current?.quantity ?? 0;
    const newQty = Math.max(0, currentQty + delta);
    const loadingToast = toast.loading(`Updating ${size}...`);

    try {
      await api.post('/inventory/stock/adjust', {
        product_id: product.id,
        size,
        quantity_delta: delta,
        low_stock_threshold: current?.low_stock_threshold ?? 5,
      });
      toast.success(`Updated ${size} to ${newQty} pcs`, { id: loadingToast });
      onRefresh();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update stock', {
        id: loadingToast,
      });
    }
  };

  // Save all bulk changes
  const handleSaveBulkChanges = async () => {
    const changedSizes = Object.keys(matrixDraft).filter(
      (sz) => matrixDraft[sz]?.changed
    );

    if (changedSizes.length === 0) {
      setIsEditMode(false);
      return;
    }

    setIsSaving(true);
    const loadingToast = toast.loading(
      `Saving stock updates for ${changedSizes.length} sizes...`
    );

    try {
      for (const sz of changedSizes) {
        const item = matrixDraft[sz];
        const current = stockMap.get(sz);
        const currentQty = current?.quantity ?? 0;
        const delta = item.quantity - currentQty;

        if (delta !== 0 || item.threshold !== (current?.low_stock_threshold ?? 5)) {
          await api.post('/inventory/stock/adjust', {
            product_id: product.id,
            size: sz,
            quantity_delta: delta,
            low_stock_threshold: item.threshold,
          });
        }
      }

      toast.success('Size matrix stock updated successfully!', { id: loadingToast });
      setIsEditMode(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save matrix updates', {
        id: loadingToast,
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Summary statistics
  const totalPhysical = useMemo(() => {
    return (product.stocks || []).reduce((sum, s) => sum + (s.quantity || 0), 0);
  }, [product.stocks]);

  const totalReserved = useMemo(() => {
    return (product.stocks || []).reduce(
      (sum, s) => sum + (s.reserved_quantity || 0),
      0
    );
  }, [product.stocks]);

  const totalAvailable = Math.max(0, totalPhysical - totalReserved);

  // Compute row and column totals for the matrix
  const rowTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    if (!dimConfig.isDual) return totals;
    rows.forEach((r) => {
      let sum = 0;
      cols.forEach((c) => {
        const sz = formatDualSize(r, c);
        const rec = stockMap.get(sz);
        sum += rec?.quantity ?? 0;
      });
      totals[r] = sum;
    });
    return totals;
  }, [rows, cols, stockMap, dimConfig.isDual]);

  const colTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    if (!dimConfig.isDual) return totals;
    cols.forEach((c) => {
      let sum = 0;
      rows.forEach((r) => {
        const sz = formatDualSize(r, c);
        const rec = stockMap.get(sz);
        sum += rec?.quantity ?? 0;
      });
      totals[c] = sum;
    });
    return totals;
  }, [rows, cols, stockMap, dimConfig.isDual]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[90vh] bg-white rounded-3xl border border-zinc-200 shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-6 border-b border-zinc-100 flex items-center justify-between gap-4 bg-zinc-50/50">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 bg-zinc-900 text-white rounded-2xl flex items-center justify-center shadow-md">
              <Grid size={22} className="text-[#C82A2B]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-zinc-900 tracking-tight">
                  {product.name}
                </h3>
                <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-[#C82A2B]/10 text-[#9E1B1D] border border-[#C82A2B]/20">
                  {product.art_number}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-zinc-100 text-zinc-600">
                  {dimConfig.isDual
                    ? `${dimConfig.dim1.label} × ${dimConfig.dim2?.label}`
                    : 'Single Size'}
                </span>
              </div>
              <p className="text-xs text-zinc-500 font-medium mt-0.5">
                Total Physical: <strong className="text-zinc-800">{totalPhysical} pcs</strong> · Available: <strong className="text-emerald-700">{totalAvailable} pcs</strong> · Reserved: <strong className="text-amber-700">{totalReserved} pcs</strong>
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2.5">
            {dimConfig.isDual && (
              <button
                type="button"
                onClick={handleToggleEditMode}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                  isEditMode
                    ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300'
                    : 'bg-white border border-zinc-200 text-zinc-700 hover:border-zinc-300'
                }`}
              >
                <SlidersHorizontal size={14} />
                <span>{isEditMode ? 'Exit Bulk Edit' : 'Bulk Edit Matrix'}</span>
              </button>
            )}

            {isEditMode && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveBulkChanges}
                className="px-4 py-2 rounded-xl text-xs font-black bg-[#C82A2B] hover:bg-[#A81D1E] text-white transition-all flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
              >
                <Save size={14} />
                <span>{isSaving ? 'Saving...' : 'Save Matrix'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Matrix Container */}
        <div className="flex-1 overflow-auto p-6 custom-scrollbar bg-white">
          {dimConfig.isDual ? (
            <div className="space-y-4">
              {/* Sizing Help Note */}
              <div className="flex items-center justify-between text-xs text-zinc-500 bg-zinc-50 px-4 py-2.5 rounded-xl border border-zinc-200/60">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> In Stock (&gt; threshold)
                  <span className="w-2 h-2 rounded-full bg-amber-500 ml-3" /> Low Stock (1 to threshold)
                  <span className="w-2 h-2 rounded-full bg-rose-500 ml-3" /> Out of Stock (0)
                </span>
                <span className="text-[11px] font-mono text-zinc-400">
                  Rows: {dimConfig.dim1.label} (inches) · Columns: {dimConfig.dim2?.label} (inches)
                </span>
              </div>

              {/* 2D Matrix Table */}
              <div className="border border-zinc-200 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-center border-collapse">
                  <thead>
                    <tr className="bg-zinc-100/80 border-b border-zinc-200 text-xs font-black text-zinc-700">
                      <th className="p-3 text-left sticky left-0 bg-zinc-100 z-10 border-r border-zinc-200 min-w-[120px]">
                        <span className="text-zinc-400 text-[10px] uppercase block tracking-wider">
                          {dimConfig.dim1.label} \ {dimConfig.dim2?.label}
                        </span>
                      </th>
                      {cols.map((col) => (
                        <th
                          key={col}
                          className="p-3 min-w-[70px] border-r border-zinc-200 last:border-r-0 font-mono text-zinc-800"
                        >
                          {col}&quot;
                        </th>
                      ))}
                      <th className="p-3 bg-zinc-200/60 font-black text-zinc-900 border-l border-zinc-300 min-w-[80px]">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-xs font-medium">
                    {rows.map((row) => {
                      const rowTotal = rowTotals[row] || 0;
                      return (
                        <tr key={row} className="hover:bg-zinc-50/60 transition-colors">
                          {/* Row Header (Dim 1: Chest / Waist) */}
                          <td className="p-3 text-left font-black text-zinc-900 sticky left-0 bg-white border-r border-zinc-200 z-10 flex items-center justify-between">
                            <span>{row}&quot;</span>
                            <span className="text-[10px] text-zinc-400 font-mono font-normal">
                              {dimConfig.dim1.label}
                            </span>
                          </td>

                          {/* Matrix Cells */}
                          {cols.map((col) => {
                            const size = formatDualSize(row, col);
                            const rec = stockMap.get(size);
                            const draft = matrixDraft[size];

                            const qty = isEditMode
                              ? draft?.quantity ?? rec?.quantity ?? 0
                              : rec?.quantity ?? 0;
                            const res = rec?.reserved_quantity ?? 0;
                            const avail = Math.max(0, qty - res);
                            const threshold = rec?.low_stock_threshold ?? 5;

                            const statusColor =
                              qty <= 0
                                ? 'bg-zinc-50 text-zinc-400 border-zinc-200/60'
                                : avail <= threshold
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold';

                            return (
                              <td
                                key={col}
                                className="p-1.5 border-r border-zinc-100 last:border-r-0 align-middle"
                              >
                                {isEditMode ? (
                                  <div className="flex flex-col items-center gap-1 p-1 bg-zinc-50 rounded-xl border border-zinc-200">
                                    <input
                                      type="number"
                                      min="0"
                                      value={qty}
                                      onChange={(e) =>
                                        handleDraftChange(
                                          size,
                                          parseInt(e.target.value) || 0
                                        )
                                      }
                                      className="w-14 h-7 text-center font-mono font-bold text-xs bg-white border border-zinc-300 rounded-lg outline-none focus:border-[#C82A2B] focus:ring-1 focus:ring-[#C82A2B]"
                                    />
                                    {draft?.changed && (
                                      <span className="text-[9px] text-[#C82A2B] font-bold">
                                        Edited
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div
                                    className={`group relative p-2 rounded-xl border transition-all flex flex-col items-center justify-center ${statusColor} hover:shadow-sm`}
                                  >
                                    <span className="font-mono text-sm font-black">
                                      {qty}
                                    </span>
                                    {res > 0 && (
                                      <span className="text-[9px] text-zinc-400 font-mono">
                                        -{res} res
                                      </span>
                                    )}

                                    {/* Quick delta action on hover */}
                                    <div className="absolute inset-0 bg-white/95 backdrop-blur-xs rounded-xl flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
                                      <button
                                        type="button"
                                        title={`Reduce 1 (${size})`}
                                        onClick={() => handleQuickDelta(size, -1)}
                                        className="w-6 h-6 rounded-md bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center text-xs font-bold"
                                      >
                                        <Minus size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        title={`Add 1 (${size})`}
                                        onClick={() => handleQuickDelta(size, 1)}
                                        className="w-6 h-6 rounded-md bg-[#C82A2B] hover:bg-[#A81D1E] text-white flex items-center justify-center text-xs font-bold"
                                      >
                                        <Plus size={11} />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </td>
                            );
                          })}

                          {/* Row Total */}
                          <td className="p-3 font-mono font-black text-xs text-zinc-900 bg-zinc-50/70 border-l border-zinc-200">
                            {rowTotal}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Column Totals Row */}
                    <tr className="bg-zinc-100/90 font-mono font-black text-xs text-zinc-900 border-t-2 border-zinc-200">
                      <td className="p-3 text-left sticky left-0 bg-zinc-100 z-10 border-r border-zinc-200">
                        Total / Length
                      </td>
                      {cols.map((col) => (
                        <td key={col} className="p-3 border-r border-zinc-200 last:border-r-0">
                          {colTotals[col] || 0}
                        </td>
                      ))}
                      <td className="p-3 bg-zinc-200 text-[#C82A2B] font-black text-sm border-l border-zinc-300">
                        {totalPhysical}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Single Size / Free Size fallback */
            <div className="py-12 text-center text-zinc-500">
              <PackageCheck size={32} className="mx-auto text-zinc-400 mb-2" />
              <p className="font-bold text-zinc-700">Single Size / Accessory Product</p>
              <p className="text-xs text-zinc-400 mt-1">
                This item does not use dual-dimension sizing. Stock is tracked by single label.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-zinc-50 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-500">
          <span>
            Product: <strong>{product.name}</strong> ({product.art_number})
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-zinc-300 hover:bg-zinc-100 rounded-xl font-bold text-zinc-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
