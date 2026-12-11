'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatCurrency } from '@/lib/formatters';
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
} from 'lucide-react';

function ScanLookupContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any | null>(null);

  const runLookup = useCallback(async (params: { code?: string; type?: string; id?: string }) => {
    setLoading(true);
    try {
      const res = await api.get('/inventory/lookup', { params });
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
    const type = searchParams?.get('type');
    const id = searchParams?.get('id');
    const code = searchParams?.get('code');
    if (type && id) {
      runLookup({ type, id });
    } else if (code) {
      setCodeInput(code);
      runLookup({ code });
    }
  }, [searchParams, runLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    runLookup({ code: codeInput.trim() });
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
              <span className="font-mono text-sm font-black px-3 py-1 rounded-xl bg-indigo-500 text-white">
                Rack Slot: {result.batch.rack_slot}
              </span>
            )}
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase text-slate-400">Company Batch No</p>
                <p className="font-mono font-black text-sm text-indigo-700 mt-0.5">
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
              <div><strong>Category:</strong> <span className="capitalize">{result.batch.item_type}</span> ({result.batch.pack_mode})</div>
              <div><strong>Branch:</strong> {result.batch.branches?.name || `Branch #${result.batch.branch_id}`}</div>
              <div><strong>Catalog Code:</strong> {result.batch.item_code || '—'}</div>
              <div><strong>Invoice Alias:</strong> {result.batch.invoice_alias || '—'}</div>
              <div><strong>GRN #:</strong> {result.batch.grns?.grn_number || '—'}</div>
              <div><strong>Vendor:</strong> {result.batch.grns?.vendor_name || '—'}</div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => router.push('/inventory/move-rack')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <Move className="w-3.5 h-3.5" />
                Move Rack Slot
              </button>
            </div>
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
              {result.item.gender && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Gender</p>
                  <p className="font-bold text-slate-900 mt-0.5">{result.item.gender}</p>
                </div>
              )}
              {(result.item.unit_price || result.item.base_price) && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Rate</p>
                  <p className="font-mono font-black text-slate-900 mt-0.5">
                    {formatCurrency(result.item.unit_price || result.item.base_price || 0)}
                  </p>
                </div>
              )}
            </div>

            {result.item.description && (
              <p className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                {result.item.description}
              </p>
            )}

            {/* Branch Stock */}
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                Live Branch Stock Availability
              </h3>
              {(result.branch_stock || []).length === 0 ? (
                <p className="text-xs text-slate-400 italic">No branch-level stock recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(result.branch_stock || []).map((bs: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                      <span className="font-bold text-slate-800">
                        {bs.branches?.name || `Branch #${bs.branch_id}`}
                        {bs.size ? ` (${bs.size})` : ''}
                      </span>
                      <span className="font-mono font-black text-indigo-700">{bs.quantity}</span>
                    </div>
                  ))}
                </div>
              )}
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
