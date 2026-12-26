'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatCurrency } from '@/lib/formatters';
import { getCurrentUserMeta } from '@/lib/branchPricing';
import {
  ScanBarcode,
  QrCode,
  Search,
  Building2,
  Layers,
  Package,
  Move,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { StockDetailsModal, StockDetailItemType } from '@/components/inventory/StockDetailsModal';

function ScanLookupContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [detailsItem, setDetailsItem] = useState<any | null>(null);
  const [detailsItemType, setDetailsItemType] = useState<StockDetailItemType>('fabric');
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [showStockSplit, setShowStockSplit] = useState(false);
  const [loadingStockSplit, setLoadingStockSplit] = useState(false);
  const [stockSplitData, setStockSplitData] = useState<{
    itemName: string;
    uom: string;
    scanningBranchId: number | null;
    scanningBranchName: string;
    branches: Array<{
      branch_id: number;
      branch_name: string;
      branch_code: string;
      open_qty: number;
      reserved_qty: number;
    }>;
  } | null>(null);
  const userBranchId = React.useMemo(() => {
    const meta = getCurrentUserMeta();
    return meta?.branchId ? Number(meta.branchId) : null;
  }, []);

  const handleToggleOpenAndReservedStock = async (batch: any) => {
    if (showStockSplit) {
      setShowStockSplit(false);
      return;
    }
    setLoadingStockSplit(true);
    try {
      const rawType = String(batch.item_type || 'fabric').toLowerCase();
      const modalType: StockDetailItemType =
        rawType === 'fabric'
          ? 'fabric'
          : rawType === 'trim'
            ? 'trim'
            : rawType === 'accessory'
              ? 'accessory'
              : 'readymade';

      const res = await api.get('/inventory/stock');
      const data = res.data || {};
      const list =
        modalType === 'fabric'
          ? data.fabrics || []
          : modalType === 'trim'
            ? data.trims || []
            : data.products || [];

      const matched =
        list.find((it: any) => batch.item_id != null && String(it.id) === String(batch.item_id)) ||
        list.find(
          (it: any) =>
            (batch.item_code &&
              (String(it.code || '').toLowerCase() === String(batch.item_code).toLowerCase() ||
                String(it.art_number || '').toLowerCase() === String(batch.item_code).toLowerCase())) ||
            (batch.item_name && String(it.name || '').trim().toLowerCase() === String(batch.item_name).trim().toLowerCase())
        );

      const breakdown: any[] = Array.isArray(matched?.branch_breakdown) ? matched.branch_breakdown : [];
      const allBranches: any[] = Array.isArray(data.branches) ? data.branches : [];
      const scanningBranchId = userBranchId ?? (batch.branch_id ? Number(batch.branch_id) : null);
      const branchMeta =
        allBranches.find((b) => Number(b.id) === Number(scanningBranchId)) ||
        (batch.branches ? { name: batch.branches.name, code: batch.branches.code } : null);

      const normalizedBranches = breakdown.map((b) => ({
        branch_id: Number(b.branch_id),
        branch_name: b.branch_name || `Branch #${b.branch_id}`,
        branch_code: b.branch_code || '',
        open_qty: b.open_qty !== undefined ? Number(b.open_qty) : Number(b.quantity || 0),
        reserved_qty: Number(b.reserved_qty || 0),
      }));

      setStockSplitData({
        itemName: matched?.name || batch.item_name || 'Inventory Item',
        uom: batch.uom || matched?.uom || (modalType === 'fabric' ? 'Meters' : 'Pcs'),
        scanningBranchId,
        scanningBranchName: branchMeta?.name
          ? `${branchMeta.name}${branchMeta.code ? ` (${branchMeta.code})` : ''}`
          : scanningBranchId
            ? `Branch #${scanningBranchId}`
            : 'Current Branch',
        branches: normalizedBranches,
      });
      setShowStockSplit(true);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load open & reserved stock');
    } finally {
      setLoadingStockSplit(false);
    }
  };

  const handleOpenCompleteStockDetails = async (source: {
    item_type?: string;
    item_id?: string | number;
    item_name?: string;
    item_code?: string;
    uom?: string;
  }) => {
    setLoadingDetails(true);
    try {
      const rawType = String(source.item_type || 'fabric').toLowerCase();
      const modalType: StockDetailItemType =
        rawType === 'fabric'
          ? 'fabric'
          : rawType === 'trim'
            ? 'trim'
            : rawType === 'accessory'
              ? 'accessory'
              : 'readymade';

      const res = await api.get('/inventory/stock');
      const data = res.data || {};
      const list =
        modalType === 'fabric'
          ? data.fabrics || []
          : modalType === 'trim'
            ? data.trims || []
            : data.products || [];

      const matched =
        list.find((it: any) => source.item_id != null && String(it.id) === String(source.item_id)) ||
        list.find(
          (it: any) =>
            (source.item_code &&
              (String(it.code || '').toLowerCase() === String(source.item_code).toLowerCase() ||
                String(it.art_number || '').toLowerCase() === String(source.item_code).toLowerCase())) ||
            (source.item_name && String(it.name || '').trim().toLowerCase() === String(source.item_name).trim().toLowerCase())
        );

      setDetailsItemType(modalType);
      setDetailsItem(
        matched || {
          id: source.item_id || 0,
          name: source.item_name || 'Inventory Item',
          code: source.item_code || '',
          uom: source.uom || 'Pcs',
          quantity: 0,
          branch_breakdown: [],
        }
      );
      setDetailsModalOpen(true);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load complete stock details');
    } finally {
      setLoadingDetails(false);
    }
  };

  const runLookup = useCallback(async (params: { code?: string; type?: string; id?: string; batch_id?: string }) => {
    setLoading(true);
    setShowStockSplit(false);
    setStockSplitData(null);
    try {
      const res = await api.get('/inventory/lookup', {
        params: {
          ...params,
          ...(userBranchId ? { viewer_branch_id: userBranchId } : {}),
        },
      });
      setResult(res.data);
      if (!res.data?.found) {
        toast.error('No matching stock barcode or display item found.');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Lookup failed');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const batchId = searchParams?.get('batch_id');
    const type = searchParams?.get('type');
    const id = searchParams?.get('id');
    const code = searchParams?.get('code');
    if (batchId) {
      runLookup({ batch_id: batchId });
    } else if (type && id) {
      runLookup({ type, id });
    } else if (code) {
      setCodeInput(code);
      runLookup({ code });
    }
  }, [searchParams, runLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = codeInput.trim();
    if (!raw) return;

    // Parse URL format: /inventory/scan?batch_id=...
    const batchUrlMatch = raw.match(/[?&]batch_id=([^&\s]+)/i);
    if (batchUrlMatch) {
      runLookup({ batch_id: decodeURIComponent(batchUrlMatch[1]) });
      return;
    }

    // Parse URL format: /inventory/scan?type=...&id=...
    const urlMatch = raw.match(/[?&]type=([^&\s]+)&id=([^&\s]+)/i);
    if (urlMatch) {
      runLookup({ type: decodeURIComponent(urlMatch[1]), id: decodeURIComponent(urlMatch[2]) });
      return;
    }

    // Parse URL format: /inventory/scan?code=...
    const codeUrlMatch = raw.match(/[?&]code=([^&\s]+)/i);
    if (codeUrlMatch) {
      runLookup({ code: decodeURIComponent(codeUrlMatch[1]) });
      return;
    }

    // Parse structured Display QR payload: REF: ITEM:<type>:<id>
    const itemRefMatch = raw.match(/REF:\s*ITEM:([a-zA-Z]+):([^\s\n]+)/i);
    if (itemRefMatch) {
      runLookup({ type: itemRefMatch[1].toLowerCase(), id: itemRefMatch[2] });
      return;
    }

    // Parse structured Inventory Batch QR payload: UNIT_CODE: <code>
    const unitCodeMatch = raw.match(/UNIT_CODE:\s*([^\s\n]+)/i);
    if (unitCodeMatch) {
      runLookup({ code: unitCodeMatch[1] });
      return;
    }

    runLookup({ code: raw });
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-slate-900 text-white">
            <ScanBarcode className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Scan Stock Barcode / Display QR
            </h1>
            <p className="text-sm text-slate-500">
              Scan or enter any warehouse 1D stock barcode or showroom Display QR code to view live details.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Scan barcode (e.g. INV-101-INV-101/01...) or enter item / batch / lump code..."
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !codeInput.trim()}
            className="px-5 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lookup'}
          </button>
        </form>
      </div>

      {/* Result: 1D Stock Barcode */}
      {result?.found && result.scan_kind === 'stock_barcode' && result.batch && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ScanBarcode className="w-5 h-5 text-emerald-400" />
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Warehouse Stock Barcode
                </span>
                <h2 className="text-lg font-black">{result.batch.item_name}</h2>
              </div>
            </div>
            {result.batch.rack_slot && (
              <span className="font-mono text-sm font-black px-3 py-1 rounded-xl bg-[#C82A2B] text-white">
                Rack Slot: {result.batch.rack_slot}
              </span>
            )}
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase text-slate-400">Company Batch No</p>
                <p className="font-mono font-black text-sm text-[#C82A2B] mt-0.5">
                  {result.batch.batch_no}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase text-slate-400">Lump / Unit No</p>
                <p className="font-mono font-black text-sm text-slate-900 mt-0.5">
                  {result.batch.lump_no}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase text-slate-400">Remaining / Initial</p>
                <p className="font-mono font-black text-sm text-emerald-700 mt-0.5">
                  {result.batch.remaining_qty} / {result.batch.initial_qty} {result.batch.uom}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase text-slate-400">Status</p>
                <p className="font-bold text-sm text-slate-900 mt-0.5 flex items-center gap-1">
                  {result.batch.status === 'Available' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  )}
                  {result.batch.status}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 bg-slate-50/70 p-4 rounded-xl border border-slate-200">
              <div><strong>Category / Pack:</strong> <span className="capitalize">{result.batch.item_type}</span> ({result.batch.pack_mode || 'Unit'})</div>
              <div><strong>Branch:</strong> {result.batch.branches?.name || `Branch #${result.batch.branch_id}`}{result.batch.branches?.code ? ` (${result.batch.branches.code})` : ''}</div>
              <div><strong>Catalog Code:</strong> {result.batch.item_code || '—'}</div>
              <div><strong>Size:</strong> {result.batch.size || '—'}</div>
              <div><strong>Invoice Alias:</strong> {result.batch.invoice_alias || '—'}</div>
              <div><strong>Unit Rate:</strong> {Number(result.batch.unit_price || 0) > 0 ? formatCurrency(result.batch.unit_price) : '—'}</div>
              <div><strong>GRN #:</strong> {result.batch.grns?.grn_number || '—'}</div>
              <div><strong>Vendor:</strong> {result.batch.grns?.vendor_name || '—'}</div>
              <div><strong>Vendor Invoice #:</strong> {result.batch.grns?.vendor_invoice_no || '—'}</div>
              <div><strong>Unit Batch Code:</strong> <span className="font-mono">{result.batch.unit_batch_code || '—'}</span></div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={loadingStockSplit}
                onClick={() => handleToggleOpenAndReservedStock(result.batch)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {loadingStockSplit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Building2 className="w-3.5 h-3.5 text-emerald-700" />}
                {showStockSplit ? 'Hide Open & Reserved Stock' : 'View Open & Reserved Stock'}
              </button>
              <button
                type="button"
                disabled={loadingDetails}
                onClick={() =>
                  handleOpenCompleteStockDetails({
                    item_type: result.batch.item_type,
                    item_id: result.batch.item_id,
                    item_name: result.batch.item_name,
                    item_code: result.batch.item_code,
                    uom: result.batch.uom,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {loadingDetails ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5 text-[#C82A2B]" />}
                View Complete Stock Details
              </button>
              <button
                type="button"
                onClick={() => router.push('/inventory/move-rack')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-bold cursor-pointer"
              >
                <Move className="w-3.5 h-3.5" />
                Move Rack Slot
              </button>
            </div>

            {/* Separate Sections: Complete Open Stock (Branch-Wise) & Scanning Branch Reserved Stock */}
            {showStockSplit && stockSplitData && (() => {
              const totalOpen = stockSplitData.branches.reduce((s, b) => s + Number(b.open_qty || 0), 0);
              const ownBranchRow = stockSplitData.branches.find(
                (b) => stockSplitData.scanningBranchId && Number(b.branch_id) === Number(stockSplitData.scanningBranchId)
              );
              const ownReservedQty = ownBranchRow ? Number(ownBranchRow.reserved_qty || 0) : 0;

              return (
                <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* 1. Complete Open Stock (Branch-Wise) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#C82A2B]" />
                        Complete Open Stock (Branch-Wise)
                      </span>
                      <span className="font-mono text-xs font-black text-emerald-700">
                        Total: {totalOpen.toLocaleString('en-IN', { maximumFractionDigits: 2 })} {stockSplitData.uom}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-200/70 bg-white">
                      {stockSplitData.branches.length === 0 ? (
                        <p className="px-4 py-4 text-xs text-slate-400 italic">No branch-wise open stock recorded.</p>
                      ) : (
                        stockSplitData.branches.map((b) => (
                          <div key={b.branch_id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800">
                              {b.branch_name} {b.branch_code ? `(${b.branch_code})` : ''}
                            </span>
                            <span className="font-mono font-black text-slate-900">
                              {Number(b.open_qty || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} {stockSplitData.uom}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 2. Reserved Stock of Scanning Branch Only */}
                  <div className="rounded-xl border border-amber-200 bg-amber-50/40 overflow-hidden h-fit">
                    <div className="px-4 py-2.5 bg-amber-100/70 border-b border-amber-200 flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-700" />
                        Reserved Stock (Scanning Branch)
                      </span>
                    </div>
                    <div className="p-4 bg-white flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-slate-800">{stockSplitData.scanningBranchName}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Deal-reserved stock in this branch
                        </p>
                      </div>
                      <span className="font-mono text-lg font-black text-amber-700">
                        {ownReservedQty.toLocaleString('en-IN', { maximumFractionDigits: 2 })} {stockSplitData.uom}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Result: 2D Display QR Code */}
      {result?.found && result.scan_kind === 'display_qr' && result.item && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#fdfbf7] border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-[#FFF1F1] text-[#C82A2B]">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Display {result.item_type}
                </span>
                <h2 className="text-xl font-black text-slate-900">{result.item.name}</h2>
              </div>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
              {result.item.code || result.item.art_number || `#${result.item.id}`}
            </span>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {(result.item.category?.name || result.item.product_types?.name || result.item.category || result.item.fabric_type) && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Category</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {result.item.category?.name || result.item.product_types?.name || result.item.category || result.item.fabric_type}
                  </p>
                </div>
              )}
              {result.item.brand_name && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Brand</p>
                  <p className="font-bold text-slate-900 mt-0.5">{result.item.brand_name}</p>
                </div>
              )}
              {result.item.shade && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Shade</p>
                  <p className="font-bold text-slate-900 mt-0.5">{result.item.shade}</p>
                </div>
              )}
              {result.item.width && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Width</p>
                  <p className="font-bold text-slate-900 mt-0.5">{result.item.width}</p>
                </div>
              )}
              {(result.item.base_size || result.item.size) && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Sizes</p>
                  <p className="font-bold text-slate-900 mt-0.5">{result.item.base_size || result.item.size}</p>
                </div>
              )}
              {result.item.hsn_code && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">HSN Code</p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5">{result.item.hsn_code}</p>
                </div>
              )}
              {result.item.gender && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Gender</p>
                  <p className="font-bold text-slate-900 mt-0.5">{result.item.gender}</p>
                </div>
              )}
              {(result.item.unit_price || result.item.cost_per_meter || result.item.selling_price || result.item.base_price) && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Rate</p>
                  <p className="font-mono font-black text-slate-900 mt-0.5">
                    {formatCurrency(result.item.unit_price || result.item.cost_per_meter || result.item.selling_price || result.item.base_price || 0)}
                  </p>
                </div>
              )}
            </div>

            {result.item.description && (
              <p className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                {result.item.description}
              </p>
            )}

            {/* Size-Wise Stock (Readymades & Accessories) */}
            {Array.isArray(result.stocks) && result.stocks.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#C82A2B]" />
                  Size-Wise Stock
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {result.stocks.map((st: any, idx: number) => (
                    <div key={st.id || idx} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs">
                      <span className="font-black text-slate-800">{st.size}</span>
                      <span className="font-mono font-bold text-slate-900">{st.quantity ?? 0}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Branch Stock */}
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#C82A2B]" />
                Live Branch Stock Availability
              </h3>
              {(result.branch_stock || []).length === 0 ? (
                <p className="text-xs text-slate-400 italic">No branch-level stock recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(result.branch_stock || []).map((bs: any, idx: number) => {
                    const showOwnReserved = Boolean(
                      userBranchId && Number(bs.branch_id) === Number(userBranchId) && Number(bs.reserved_qty || 0) > 0
                    );
                    return (
                      <div key={idx} className="p-3 rounded-xl border border-slate-200 space-y-1 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-800">
                            {bs.branches?.name || `Branch #${bs.branch_id}`}
                            {bs.size ? ` (${bs.size})` : ''}
                          </span>
                          <span className="font-mono font-black text-[#C82A2B]">{bs.open_qty ?? bs.quantity ?? 0}</span>
                        </div>
                        {showOwnReserved && (
                          <div className="flex items-center gap-2 text-[10px] font-semibold">
                            <span className="text-amber-700">Reserved: {bs.reserved_qty}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={loadingDetails}
                onClick={() =>
                  handleOpenCompleteStockDetails({
                    item_type: result.item_type,
                    item_id: result.item.id,
                    item_name: result.item.name,
                    item_code: result.item.code || result.item.art_number,
                    uom: result.item.uom,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {loadingDetails ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                View Complete Stock Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fallback Generic Lookup */}
      {result?.found && !result.scan_kind && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Package className="w-4 h-4 text-[#C82A2B]" />
            {result.item_description}
          </div>
          <p className="text-xs text-slate-600">
            Code: <span className="font-mono font-bold">{result.barcode}</span> · Available:{' '}
            <strong>{result.available_stock} {result.unit}</strong>
          </p>
        </div>
      )}

      <StockDetailsModal
        isOpen={detailsModalOpen}
        onClose={() => setDetailsModalOpen(false)}
        itemType={detailsItemType}
        item={detailsItem}
        selectedBranchId="all"
        hideCommitted={true}
        reservedBranchId={userBranchId}
      />
    </div>
  );
}

export default function ScanLookupPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Loading scanner...</div>}>
      <ScanLookupContent />
    </Suspense>
  );
}
