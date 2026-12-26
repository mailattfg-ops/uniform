'use client';

import React, { useEffect, useState, useMemo } from 'react';
import QRCode from 'qrcode';
import { X, Printer, QrCode } from 'lucide-react';
import { formatDate } from '@/lib/formatters';

export interface InventoryBatchQrUnit {
  id?: number | string;
  branch_id?: number;
  branch_name?: string;
  branch_code?: string;
  branches?: { name?: string; code?: string } | null;
  item_type?: string;
  item_code?: string | null;
  item_name: string;
  invoice_alias?: string | null;
  size?: string | null;
  batch_no: string;
  lump_no: string;
  pack_mode?: string | null;
  uom?: string | null;
  rack_slot?: string | null;
  remaining_qty?: number | string;
  initial_qty?: number | string;
  unit_price?: number | string | null;
  unit_batch_code?: string | null;
  status?: string | null;
  grn_number?: string | null;
  vendor_name?: string | null;
  grns?: { grn_number?: string; vendor_name?: string; vendor_invoice_no?: string } | null;
  received_date?: string | null;
}

interface InventoryBatchQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  unit: InventoryBatchQrUnit | null;
}

export const InventoryBatchQrModal: React.FC<InventoryBatchQrModalProps> = ({
  isOpen,
  onClose,
  unit,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const packLabel = useMemo(() => {
    const mode = String(unit?.pack_mode || 'Unit').trim();
    return mode.charAt(0).toUpperCase() + mode.slice(1);
  }, [unit?.pack_mode]);

  const branchLabel = useMemo(() => {
    if (!unit) return '';
    const name = unit.branch_name || unit.branches?.name || (unit.branch_id ? `Branch #${unit.branch_id}` : '');
    const code = unit.branch_code || unit.branches?.code || '';
    return code ? `${name} (${code})` : name;
  }, [unit]);

  const grnNo = unit?.grn_number || unit?.grns?.grn_number || '';
  const vendorName = unit?.vendor_name || unit?.grns?.vendor_name || '';

  const qrPayload = useMemo(() => {
    if (!unit) return '';
    const scanPath = unit.id
      ? `/inventory/scan?batch_id=${encodeURIComponent(String(unit.id))}`
      : `/inventory/scan?code=${encodeURIComponent(unit.unit_batch_code || unit.lump_no)}`;
    const envBase = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/+$/, '');
    const base = envBase || (typeof window !== 'undefined' ? window.location.origin : '');
    return base ? `${base}${scanPath}` : scanPath;
  }, [unit]);

  useEffect(() => {
    if (!isOpen || !qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, { width: 260, margin: 2 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [isOpen, qrPayload]);

  if (!isOpen || !unit) return null;

  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#C82A2B]" />
            <h3 className="text-base font-bold text-slate-900">Inventory Stock QR Label</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-white w-full flex flex-col items-center space-y-3 print:border-slate-900">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white">
              {unit.item_type || 'Stock'} · {packLabel} Label
            </span>

            {qrDataUrl ? (
              <img src={qrDataUrl} alt={unit.lump_no} className="w-48 h-48 object-contain" />
            ) : (
              <div className="w-48 h-48 bg-slate-100 rounded-xl flex items-center justify-center text-xs text-slate-400">
                Generating QR...
              </div>
            )}

            <div className="space-y-0.5">
              <p className="text-base font-black text-slate-900">{unit.item_name}</p>
              {unit.invoice_alias && (
                <p className="text-xs text-slate-500">Alias: {unit.invoice_alias}</p>
              )}
            </div>

            <div className="w-full grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 text-left text-[11px]">
              <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Batch No</span>
                <span className="font-mono font-black text-[#C82A2B]">{unit.batch_no}</span>
              </div>
              <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] font-bold uppercase text-slate-400 block">{packLabel} No</span>
                <span className="font-mono font-black text-slate-900">{unit.lump_no}</span>
              </div>
              <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Qty (Rem / Init)</span>
                <span className="font-mono font-bold text-emerald-700">
                  {Number(unit.remaining_qty ?? 0).toFixed(2)} / {Number(unit.initial_qty ?? 0).toFixed(2)} {unit.uom || 'units'}
                </span>
              </div>
              <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Rack Slot</span>
                <span className="font-mono font-bold text-slate-800">{unit.rack_slot || '—'}</span>
              </div>
              {branchLabel && (
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5 col-span-2">
                  <span className="text-[9px] font-bold uppercase text-slate-400 block">Branch</span>
                  <span className="font-bold text-slate-800">{branchLabel}</span>
                </div>
              )}
              {(grnNo || vendorName) && (
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5 col-span-2">
                  <span className="text-[9px] font-bold uppercase text-slate-400 block">GRN / Vendor</span>
                  <span className="font-semibold text-slate-700">
                    {[grnNo, vendorName, unit.received_date ? formatDate(unit.received_date) : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full print:hidden">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Stock QR
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
