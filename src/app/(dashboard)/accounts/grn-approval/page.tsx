'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate, formatCurrency } from '@/lib/formatters';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  FileCheck2,
  Building2,
  X,
  Save,
  AlertTriangle,
  Eye,
} from 'lucide-react';

interface VerifyItem {
  id?: number;
  item_type: string;
  item_id: string;
  item_code?: string;
  item_name: string;
  invoice_alias?: string;
  batch_no: string;
  size?: string;
  pack_mode: string;
  uom: string;
  unit_count: number;
  default_unit_qty: number;
  total_qty: number;
  unit_price: string;
  hsn_code: string;
  gst_percent: string;
  lump_details: Array<{ lump_no: string; qty: number; uom: string; label?: string }>;
}

const STATUS_BADGE: Record<string, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  'Pending Purchase Approval': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'GRN Approved': 'bg-amber-50 text-amber-700 border-amber-200',
  'Pending Accounts Approval': 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function AccountsGrnApprovalPage() {
  const [grns, setGrns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('GRN Approved');
  const [search, setSearch] = useState('');

  // Verification modal state
  const [activeGrn, setActiveGrn] = useState<any | null>(null);
  const [verifyInvoiceNo, setVerifyInvoiceNo] = useState('');
  const [verifyInvoiceDate, setVerifyInvoiceDate] = useState('');
  const [freightCharges, setFreightCharges] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [vendorBillAmount, setVendorBillAmount] = useState('');
  const [accountsRemarks, setAccountsRemarks] = useState('');
  const [verifyItems, setVerifyItems] = useState<VerifyItem[]>([]);
  const [processing, setProcessing] = useState(false);

  const fetchGrns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/grns', {
        params: {
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          search: search.trim() || undefined,
        },
      });
      setGrns(res.data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load GRNs for approval');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchGrns();
  }, [fetchGrns]);

  const openVerification = async (id: number) => {
    try {
      const res = await api.get(`/grns/${id}`);
      const g = res.data;
      setActiveGrn(g);
      setVerifyInvoiceNo(g.vendor_invoice_no || '');
      setVerifyInvoiceDate(g.vendor_invoice_date || '');
      setFreightCharges(String(g.freight_charges ?? 0));
      setOtherCharges(String(g.other_charges ?? 0));
      setVendorBillAmount(Number(g.vendor_bill_amount) > 0 ? String(g.vendor_bill_amount) : '');
      setAccountsRemarks(g.accounts_remarks || '');
      setVerifyItems(
        (g.items || []).map((it: any) => ({
          id: it.id,
          item_type: it.item_type,
          item_id: String(it.item_id),
          item_code: it.item_code || '',
          item_name: it.item_name,
          invoice_alias: it.invoice_alias || '',
          batch_no: it.batch_no || g.vendor_invoice_no || '',
          size: it.size || '',
          pack_mode: it.pack_mode || 'lump',
          uom: it.uom || 'Meters',
          unit_count: it.unit_count || 1,
          default_unit_qty: it.default_unit_qty || 0,
          total_qty: parseFloat(it.total_qty || 0),
          unit_price: it.unit_price ? String(it.unit_price) : '0',
          hsn_code: it.hsn_code || '',
          gst_percent: it.gst_percent ? String(it.gst_percent) : '0',
          lump_details: Array.isArray(it.lump_details) ? it.lump_details : [],
        }))
      );
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load GRN details');
    }
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let totalTax = 0;
    for (const it of verifyItems) {
      const base = (parseFloat(String(it.total_qty)) || 0) * (parseFloat(it.unit_price || '0') || 0);
      const tax = (base * (parseFloat(it.gst_percent || '0') || 0)) / 100;
      subtotal += base;
      totalTax += tax;
    }
    const freight = parseFloat(freightCharges || '0') || 0;
    const other = parseFloat(otherCharges || '0') || 0;
    const computedGrand = subtotal + totalTax + freight + other;
    const enteredBill = parseFloat(vendorBillAmount || '0') || 0;
    const variance = enteredBill > 0 ? enteredBill - computedGrand : 0;
    return { subtotal, totalTax, freight, other, computedGrand, enteredBill, variance };
  }, [verifyItems, freightCharges, otherCharges, vendorBillAmount]);

  const buildPayload = () => ({
    vendor_invoice_no: verifyInvoiceNo.trim(),
    vendor_invoice_date: verifyInvoiceDate || null,
    freight_charges: parseFloat(freightCharges || '0') || 0,
    other_charges: parseFloat(otherCharges || '0') || 0,
    vendor_bill_amount:
      vendorBillAmount !== ''
        ? parseFloat(vendorBillAmount)
        : Math.round(totals.computedGrand * 100) / 100,
    accounts_remarks: accountsRemarks.trim() || null,
    items: verifyItems.map((it) => {
      const base = (parseFloat(String(it.total_qty)) || 0) * (parseFloat(it.unit_price || '0') || 0);
      const gst = parseFloat(it.gst_percent || '0') || 0;
      const tax = Math.round(((base * gst) / 100) * 100) / 100;
      return {
        item_type: it.item_type,
        item_id: it.item_id,
        item_code: it.item_code,
        item_name: it.item_name,
        invoice_alias: it.invoice_alias || null,
        batch_no: it.batch_no,
        size: it.size || null,
        pack_mode: it.pack_mode,
        uom: it.uom,
        unit_count: it.unit_count,
        default_unit_qty: it.default_unit_qty,
        total_qty: it.total_qty,
        unit_price: parseFloat(it.unit_price || '0') || 0,
        hsn_code: it.hsn_code.trim() || null,
        gst_percent: gst,
        tax_amount: tax,
        lump_details: it.lump_details,
      };
    }),
  });

  const handleSaveVerification = async () => {
    if (!activeGrn) return;
    setProcessing(true);
    try {
      await api.put(`/grns/${activeGrn.id}`, buildPayload());
      toast.success('Verification details saved.');
      fetchGrns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save verification');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!activeGrn) return;
    if (!accountsRemarks.trim()) {
      return toast.error('Please enter Accounts Remarks explaining the reason for rejection.');
    }
    setProcessing(true);
    try {
      await api.post(`/grns/${activeGrn.id}/reject`, {
        accounts_remarks: accountsRemarks.trim(),
      });
      toast.success('GRN returned to Purchase for correction.');
      setActiveGrn(null);
      fetchGrns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to reject GRN');
    } finally {
      setProcessing(false);
    }
  };

  const handleApproveAndPostStock = async () => {
    if (!activeGrn) return;
    if (!verifyInvoiceNo.trim()) {
      return toast.error('Vendor Invoice No (Batch No) is required.');
    }
    const missingPrice = verifyItems.some((it) => (parseFloat(it.unit_price || '0') || 0) <= 0);
    if (missingPrice) {
      return toast.error('Please fill unit price for all items from the vendor bill before approving.');
    }
    if (vendorBillAmount.trim() === '' || (parseFloat(vendorBillAmount) || 0) <= 0) {
      return toast.error('Please enter the Actual Vendor Bill Total from the vendor invoice before approving.');
    }

    setProcessing(true);
    try {
      const res = await api.post(`/grns/${activeGrn.id}/approve`, buildPayload());
      toast.success(
        `GRN approved! ${res.data?.batches_created || 0} lump/batch unit(s) credited to branch stock.`
      );
      setActiveGrn(null);
      fetchGrns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to approve GRN');
    } finally {
      setProcessing(false);
    }
  };

  const isLocked = activeGrn?.status === 'Approved' || activeGrn?.stock_posted;

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#C82A2B] text-white shadow-xs">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Purchase Bill & GRN Verification
            </h1>
            <p className="text-sm text-slate-500">
              Add Purchase Bills for Purchase-approved GRNs, enter pricing & GST, and post stock to unlock warehouse barcodes.
            </p>
          </div>
        </div>
        <button
          onClick={fetchGrns}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'Pending Purchase Approval', 'GRN Approved', 'Approved', 'Rejected'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                statusFilter === st
                  ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {st === 'ALL' ? 'All GRNs' : st === 'GRN Approved' ? 'Purchase Approved GRNs' : st === 'Approved' ? 'Accounts Approved' : st}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search GRN #, Vendor, Invoice / Batch #..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
              <tr>
                <th className="px-4 py-3 text-left">GRN #</th>
                <th className="px-4 py-3 text-left">Branch</th>
                <th className="px-4 py-3 text-left">Vendor</th>
                <th className="px-4 py-3 text-left">Vendor Invoice / Batch</th>
                <th className="px-4 py-3 text-left">Entered By</th>
                <th className="px-4 py-3 text-right">Bill Amount</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    Loading GRNs...
                  </td>
                </tr>
              ) : grns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    No GRNs matching this filter.
                  </td>
                </tr>
              ) : (
                grns.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <div>{g.grn_number}</div>
                      <div className="text-xs font-normal text-slate-400">
                        {formatDate(g.received_date || g.created_at)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-xs font-medium bg-slate-100 px-2 py-0.5 rounded-md">
                        <Building2 className="w-3 h-3 text-slate-500" />
                        {g.branches?.name || `Branch #${g.branch_id}`}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{g.vendor_name || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-100">
                        {g.purchase_bill_no || g.vendor_invoice_no || 'Pending Bill'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{g.created_by_name || 'Purchase'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(g.vendor_bill_amount || g.subtotal_amount || 0)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_BADGE[g.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {g.status === 'Approved' && <CheckCircle2 className="w-3 h-3" />}
                        {g.status === 'Pending Accounts Approval' && <Clock className="w-3 h-3" />}
                        {g.status === 'Rejected' && <AlertTriangle className="w-3 h-3" />}
                        {g.status === 'Approved' ? 'Accounts Approved' : g.status === 'GRN Approved' ? 'Purchase Approved' : g.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openVerification(g.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                          g.status === 'GRN Approved' || g.status === 'Pending Accounts Approval'
                            ? 'bg-[#C82A2B] text-white border-[#C82A2B] hover:bg-[#A81D1E]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {g.status === 'GRN Approved' || g.status === 'Pending Accounts Approval' ? 'Add Purchase Bill' : 'View'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Verification Modal */}
      {activeGrn && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-4 md:p-6">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl my-4 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {activeGrn.grn_number} — Vendor Bill Cross-Check
                </h2>
                <p className="text-xs text-slate-500">
                  Vendor: <strong>{activeGrn.vendor_name}</strong> · Branch:{' '}
                  <strong>{activeGrn.branches?.name || `#${activeGrn.branch_id}`}</strong> · Entered by:{' '}
                  <strong>{activeGrn.created_by_name || 'Purchase'}</strong>
                </p>
              </div>
              <button
                onClick={() => setActiveGrn(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
              {/* Bill Header Cross-Check */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-amber-50/40 p-4 rounded-xl border border-amber-200/70">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor Invoice No (Batch No) *
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={verifyInvoiceNo}
                    onChange={(e) => setVerifyInvoiceNo(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor Invoice Date
                  </label>
                  <input
                    type="date"
                    disabled={isLocked}
                    value={verifyInvoiceDate}
                    onChange={(e) => setVerifyInvoiceDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Freight Charges (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={isLocked}
                    value={freightCharges}
                    onKeyDown={(e) => {
                      if (['-', 'e', 'E'].includes(e.key)) e.preventDefault();
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') { setFreightCharges(''); return; }
                      const n = parseFloat(val);
                      if (Number.isNaN(n) || n < 0) return;
                      setFreightCharges(val);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Other Charges (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={isLocked}
                    value={otherCharges}
                    onKeyDown={(e) => {
                      if (['-', 'e', 'E'].includes(e.key)) e.preventDefault();
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') { setOtherCharges(''); return; }
                      const n = parseFloat(val);
                      if (Number.isNaN(n) || n < 0) return;
                      setOtherCharges(val);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  />
                </div>
              </div>

              {/* Line Items Financial Verification */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
                    <tr>
                      <th className="px-3 py-2.5 text-left">Item & Invoice Alias</th>
                      <th className="px-3 py-2.5 text-left">Lumps / Packs / Rolls</th>
                      <th className="px-3 py-2.5 text-right">Total Qty</th>
                      <th className="px-3 py-2.5 text-left">HSN Code</th>
                      <th className="px-3 py-2.5 text-right">Unit Price (₹)</th>
                      <th className="px-3 py-2.5 text-right">GST %</th>
                      <th className="px-3 py-2.5 text-right">Line Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {verifyItems.map((it, idx) => {
                      const base = (parseFloat(String(it.total_qty)) || 0) * (parseFloat(it.unit_price || '0') || 0);
                      const gst = parseFloat(it.gst_percent || '0') || 0;
                      const lineTotal = base + (base * gst) / 100;
                      return (
                        <tr key={it.id || idx}>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-slate-900">{it.item_name}</div>
                            <div className="text-xs text-slate-500">
                              <span className="uppercase font-semibold">{it.item_type}</span>
                              {it.invoice_alias ? ` · Alias: "${it.invoice_alias}"` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-600 max-w-[220px]">
                            <div className="font-medium capitalize">
                              {it.lump_details.length} {it.pack_mode}(s)
                            </div>
                            <div className="text-slate-400 truncate">
                              {it.lump_details.map((l) => `${l.lump_no}:${l.qty}`).join(', ')}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-slate-900">
                            {Number(it.total_qty).toFixed(2)} {it.uom}
                          </td>
                          <td className="px-3 py-3 w-28">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={it.hsn_code}
                              onChange={(e) => {
                                const next = [...verifyItems];
                                next[idx] = { ...next[idx], hsn_code: e.target.value };
                                setVerifyItems(next);
                              }}
                              placeholder="HSN"
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-3 w-32">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={isLocked}
                              value={it.unit_price}
                              onKeyDown={(e) => {
                                if (['-', 'e', 'E'].includes(e.key)) e.preventDefault();
                              }}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val !== '') {
                                  const n = parseFloat(val);
                                  if (Number.isNaN(n) || n < 0) return;
                                }
                                const next = [...verifyItems];
                                next[idx] = { ...next[idx], unit_price: val };
                                setVerifyItems(next);
                              }}
                              className="w-full px-2 py-1 text-xs text-right font-semibold border border-slate-200 rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-3 w-24">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={isLocked}
                              value={it.gst_percent}
                              onKeyDown={(e) => {
                                if (['-', 'e', 'E'].includes(e.key)) e.preventDefault();
                              }}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val !== '') {
                                  const n = parseFloat(val);
                                  if (Number.isNaN(n) || n < 0) return;
                                }
                                const next = [...verifyItems];
                                next[idx] = { ...next[idx], gst_percent: val };
                                setVerifyItems(next);
                              }}
                              className="w-full px-2 py-1 text-xs text-right border border-slate-200 rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-slate-900">
                            {formatCurrency(lineTotal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Totals & Bill Variance */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Accounts Verification Remarks (Required if Rejecting)
                  </label>
                  <textarea
                    rows={3}
                    disabled={isLocked}
                    value={accountsRemarks}
                    onChange={(e) => setAccountsRemarks(e.target.value)}
                    placeholder="Bill matching notes, discrepancy remarks, or approval note..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Items Subtotal:</span>
                    <span className="font-medium">{formatCurrency(totals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>GST / Tax:</span>
                    <span className="font-medium">{formatCurrency(totals.totalTax)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Freight + Other:</span>
                    <span className="font-medium">{formatCurrency(totals.freight + totals.other)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
                    <span>Computed Grand Total:</span>
                    <span>{formatCurrency(totals.computedGrand)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs font-semibold text-slate-700">
                      Actual Vendor Bill Total (₹):
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={isLocked}
                      value={vendorBillAmount}
                      onKeyDown={(e) => {
                        if (['-', 'e', 'E'].includes(e.key)) e.preventDefault();
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '') { setVendorBillAmount(''); return; }
                        const n = parseFloat(val);
                        if (Number.isNaN(n) || n < 0) return;
                        setVendorBillAmount(val);
                      }}
                      placeholder="Enter bill total *"
                      className="w-40 px-2.5 py-1 text-sm text-right font-bold border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  {totals.enteredBill > 0 && Math.abs(totals.variance) > 0.01 && (
                    <div className="text-xs font-semibold text-amber-700 text-right">
                      Variance vs Computed: {formatCurrency(totals.variance)}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {isLocked
                  ? `Approved by ${activeGrn.approved_by_name || 'Accounts'} on ${formatDate(activeGrn.approved_at)}`
                  : 'Approving will immediately create branch lump/packet/roll batches and credit branch + global stock.'}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setActiveGrn(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100"
                >
                  Close
                </button>
                {!isLocked && (activeGrn.status === 'GRN Approved' || activeGrn.status === 'Pending Accounts Approval') && (
                  <>
                    <button
                      disabled={processing}
                      onClick={handleSaveVerification}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      Save Draft
                    </button>
                    <button
                      disabled={processing}
                      onClick={handleReject}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject to Purchase
                    </button>
                    <button
                      disabled={processing}
                      onClick={handleApproveAndPostStock}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 shadow-sm disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Add Purchase Bill & Post Stock
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
