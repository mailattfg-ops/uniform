'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Printer, CheckCircle2, AlertTriangle, FileText, Loader2 } from 'lucide-react';
import { formatCurrency, formatDateDoc, numberToWordsINR } from '@/lib/formatters';

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  'http://localhost:5005/api'
).replace(/\/+$/, '');

const DOC_LABELS: Record<string, string> = {
  quotation: 'Quotation Proposal',
  order: 'Sales Order',
  proforma: 'Proforma Invoice',
  invoice: 'Tax Invoice',
  challan: 'Delivery Challan',
  jobcard: 'Production Job Card',
};

function PublicDocViewerContent() {
  const searchParams = useSearchParams();
  const docType = searchParams?.get('t') || '';
  const docId = searchParams?.get('i') || '';
  const sig = searchParams?.get('s') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<any | null>(null);

  useEffect(() => {
    if (!docType || !docId || !sig) {
      setError('Invalid or incomplete document QR link.');
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    fetch(
      `${API_BASE}/doc-verify/${encodeURIComponent(docType)}/${encodeURIComponent(docId)}?sig=${encodeURIComponent(sig)}`
    )
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed to verify document');
        if (active) setPayload(data);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Verification failed');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [docType, docId, sig]);

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-zinc-200 p-8 flex items-center gap-3 text-sm font-semibold text-zinc-700 shadow-sm">
          <Loader2 className="w-5 h-5 animate-spin text-[#C82A2B]" />
          Verifying &amp; loading document PDF...
        </div>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="min-h-screen bg-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-black text-zinc-900">Document Verification Failed</h1>
          <p className="text-sm text-zinc-600">{error || 'Unable to load document.'}</p>
        </div>
      </div>
    );
  }

  const { doc_type, doc_no, doc_date, status, company = {}, document: doc = {}, items = [] } = payload;
  const docTitle = DOC_LABELS[doc_type] || 'Official Document';

  const isStockTransfer = Boolean(
    doc.is_stock_transfer || doc.sale_type === 'stock_transfer' || doc.from_branch || doc.to_branch
  );

  const org =
    doc.organizations ||
    doc.orders?.quotations?.organizations ||
    doc.quotations?.organizations ||
    null;

  const partyName = isStockTransfer && doc.to_branch
    ? `${doc.to_branch.name}${doc.to_branch.code ? ` (${doc.to_branch.code})` : ''}`
    : org?.name || doc.customer_name || 'Customer';

  const partyAddress = isStockTransfer && doc.to_branch
    ? doc.to_branch.address || ''
    : [org?.address, org?.city, org?.state, org?.pincode].filter(Boolean).join(', ');

  const partyPhone = isStockTransfer && doc.to_branch
    ? doc.to_branch.contact_number || ''
    : org?.contact_phone || org?.phone || '';

  const subtotal = Number(doc.subtotal ?? doc.subtotal_amount ?? 0);
  const taxAmount = Number(doc.tax_amount ?? 0);
  const totalAmount = Number(doc.total_amount ?? doc.final_quote_value ?? 0);
  const showPricing = doc_type !== 'challan' && doc_type !== 'jobcard';

  return (
    <div className="min-h-screen bg-zinc-200/70 pb-12 print:bg-white print:pb-0">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
          .no-print { display: none !important; }
          body { background: white !important; }
        }
      `}</style>

      {/* Top Verification Toolbar */}
      <div className="no-print sticky top-0 z-20 bg-zinc-950 text-white px-4 sm:px-8 py-3.5 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
                Verified {docTitle}
              </span>
              <span className="text-xs font-mono font-bold text-white/90">· {doc_no}</span>
            </div>
            <p className="text-[11px] text-zinc-400">
              {company.company_name || 'Forma Apparels'} · Status: {status}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Print / Save PDF
        </button>
      </div>

      {/* Printable A4 Sheet */}
      <div className="max-w-[794px] mx-auto mt-6 print:mt-0 bg-white rounded-xl print:rounded-none shadow-xl print:shadow-none border border-zinc-200 print:border-none p-6 sm:p-10 text-xs sm:text-sm text-zinc-800 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-5 border-b border-zinc-200">
          <div className="flex items-center gap-3">
            <img
              src="/images/logimg.jpeg"
              alt={company.company_name || 'Forma Apparels'}
              className="h-14 w-auto object-contain rounded-lg"
            />
            <div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-[#C82A2B] border border-rose-200">
                <FileText className="w-3 h-3" />
                {docTitle}
              </span>
              <h1 className="text-lg font-black text-zinc-900 font-mono mt-1">{doc_no}</h1>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-zinc-600 max-w-xs">
            <h2 className="text-sm font-black text-zinc-900">
              {isStockTransfer && doc.from_branch?.name
                ? `${company.company_name || 'Forma Apparels'} — ${doc.from_branch.name}${doc.from_branch.code ? ` (${doc.from_branch.code})` : ''}`
                : company.company_name || 'Forma Apparels'}
            </h2>
            <p className="whitespace-pre-line">
              {(isStockTransfer && doc.from_branch?.address) ||
                company.address ||
                '63/3608, CD Tower, Arayidathupalam, Kozhikode, Kerala - 673 004, India'}
            </p>
            <p className="font-medium text-zinc-700 mt-0.5">
              {(isStockTransfer && doc.from_branch?.contact_number) ||
                company.phone ||
                '(+91) 7902 499 990'}
            </p>
            {company.gst_number && !isStockTransfer && (
              <p className="font-mono text-[11px] text-zinc-700">GSTIN: {company.gst_number}</p>
            )}
          </div>
        </div>

        {/* Party & Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-[#991b1b]">
              {isStockTransfer ? 'Destination Branch' : doc_type === 'jobcard' ? 'Client / Order' : 'Party / Customer'}
            </p>
            <p className="text-sm font-black text-zinc-900">{partyName}</p>
            {partyAddress && <p className="text-zinc-600">{partyAddress}</p>}
            {partyPhone && <p className="text-zinc-700 font-medium">Phone: {partyPhone}</p>}
            {org?.gst_number && <p className="font-mono text-zinc-700">GSTIN: {org.gst_number}</p>}
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-zinc-500">Document No:</span>
              <span className="font-mono font-bold text-zinc-900">{doc_no}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Date:</span>
              <span className="font-bold text-zinc-900">{doc_date ? formatDateDoc(doc_date) : '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Status:</span>
              <span className="font-bold text-zinc-900">{status}</span>
            </div>
            {doc.order_no && (
              <div className="flex justify-between">
                <span className="text-zinc-500">Sales Order:</span>
                <span className="font-mono font-bold text-[#991b1b]">{doc.order_no}</span>
              </div>
            )}
          </div>
        </div>

        {/* Job Card Specific Summary */}
        {doc_type === 'jobcard' && (
          <div className="p-4 rounded-xl border border-zinc-200 bg-white grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-zinc-400 block">Garment / Product</span>
              <span className="font-bold text-zinc-900">{doc.products?.name || doc.garment_type || '—'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-zinc-400 block">Art No</span>
              <span className="font-mono font-bold text-zinc-800">{doc.products?.art_number || '—'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-zinc-400 block">Quantity</span>
              <span className="font-mono font-black text-[#C82A2B]">{doc.quantity || doc.total_qty || 0} Pcs</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-zinc-400 block">Department / Stage</span>
              <span className="font-bold text-zinc-800">{doc.department || doc.current_stage || doc.status || '—'}</span>
            </div>
          </div>
        )}

        {/* Line Items Table */}
        {Array.isArray(items) && items.length > 0 && (
          <div className="overflow-x-auto border border-zinc-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-100 text-zinc-600 font-bold uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  {showPricing && <th className="px-4 py-2.5 text-right">Rate</th>}
                  {showPricing && <th className="px-4 py-2.5 text-right">Amount</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {items.map((it: any, idx: number) => {
                  const qty = Number(it.quantity || 1);
                  const rate = Number(it.unit_price || 0);
                  const total = Number(it.total_price ?? qty * rate);
                  return (
                    <tr key={it.id || idx}>
                      <td className="px-4 py-2.5 font-mono text-zinc-500">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-semibold text-zinc-900">
                        {it.description || it.item_name || it.item_description || 'Item'}
                        {it.art_number ? <span className="ml-2 text-[10px] font-mono text-zinc-500">({it.art_number})</span> : null}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">{qty}</td>
                      {showPricing && (
                        <td className="px-4 py-2.5 text-right font-mono">{formatCurrency(rate)}</td>
                      )}
                      {showPricing && (
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-zinc-900">
                          {formatCurrency(total)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Totals */}
        {showPricing && totalAmount > 0 && (
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pt-3 border-t border-zinc-200">
            <div className="text-xs text-zinc-600 max-w-md">
              <span className="font-bold text-zinc-700">Amount in Words: </span>
              <span className="italic">{numberToWordsINR(totalAmount)}</span>
            </div>
            <div className="w-full sm:w-64 space-y-1.5 text-xs">
              {subtotal > 0 && (
                <div className="flex justify-between">
                  <span className="text-zinc-500">Subtotal</span>
                  <span className="font-mono font-semibold">{formatCurrency(subtotal)}</span>
                </div>
              )}
              {taxAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-zinc-500">GST Tax</span>
                  <span className="font-mono font-semibold">{formatCurrency(taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-zinc-200 text-sm font-black text-[#991b1b]">
                <span>Total</span>
                <span className="font-mono">{formatCurrency(totalAmount)}</span>
              </div>
            </div>
          </div>
        )}

        {doc.notes && (
          <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-600">
            <strong>Notes:</strong> {doc.notes}
          </div>
        )}
      </div>
    </div>
  );
}

export default function PublicDocViewerPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-zinc-500">Loading document...</div>}>
      <PublicDocViewerContent />
    </Suspense>
  );
}
