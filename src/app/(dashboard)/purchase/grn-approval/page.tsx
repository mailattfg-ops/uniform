'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate, formatCurrency } from '@/lib/formatters';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { Select } from '@/components/ui/Select';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  ClipboardCheck,
  Building2,
  X,
  Eye,
  AlertTriangle,
  PackageCheck,
} from 'lucide-react';

interface TallyLine {
  id?: number;
  item_type: 'fabric' | 'trim' | 'accessory';
  item_id: string;
  item_code: string;
  item_name: string;
  invoice_alias: string;
  batch_no: string;
  size?: string | null;
  pack_mode: string;
  uom: string;
  unit_count: number;
  default_unit_qty: number;
  total_qty: number;
  unit_price: string;
  gst_percent: string;
  lump_details: any[];
}

const STATUS_BADGE: Record<string, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  'Pending Purchase Approval': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Pending Purchase Tally': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'GRN Approved': 'bg-amber-50 text-amber-700 border-amber-200',
  'Pending Accounts Approval': 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function PurchaseGrnApprovalPage() {
  const [grns, setGrns] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [trims, setTrims] = useState<any[]>([]);
  const [accessories, setAccessories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('Pending Purchase Approval');
  const [search, setSearch] = useState('');

  // Modal state
  const [activeGrn, setActiveGrn] = useState<any | null>(null);
  const [vendorId, setVendorId] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [purchaseOrderId, setPurchaseOrderId] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [lines, setLines] = useState<TallyLine[]>([]);
  const [processing, setProcessing] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [grnRes, vendRes, poRes, fabRes, trimRes, prodRes] = await Promise.all([
        api.get('/grns'),
        api.get('/vendors').catch(() => ({ data: [] })),
        api.get('/purchase-orders').catch(() => ({ data: [] })),
        api.get('/fabrics').catch(() => ({ data: [] })),
        api.get('/trims').catch(() => ({ data: [] })),
        api.get('/products', { params: { limit: 500 } }).catch(() => ({ data: [] })),
      ]);
      setGrns(grnRes.data || []);
      setVendors(vendRes.data || []);
      setPurchaseOrders(poRes.data || []);
      setFabrics(fabRes.data || []);
      setTrims(trimRes.data || []);
      const prods = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data?.products || [];
      const accOnly = prods.filter((p: any) => {
        const cat = String(p.category || p.product_type || p.item_category || '').toLowerCase();
        return cat.includes('accessor') || (!cat.includes('readymade') && !p.is_readymade);
      });
      setAccessories(accOnly.length > 0 ? accOnly : prods);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to load Purchase GRN Approval queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const vendorOptions = useMemo(
    () =>
      vendors.map((v) => ({
        value: String(v.id),
        label: v.company_name || v.name || v.vendor_name || `Vendor #${v.id}`,
      })),
    [vendors]
  );

  const poOptions = useMemo(
    () =>
      purchaseOrders.map((po) => ({
        value: String(po.id),
        label: `${po.po_number || `PO-${po.id}`} — ${po.vendor_name || ''}`,
      })),
    [purchaseOrders]
  );

  const getItemOptions = useCallback(
    (itemType: 'fabric' | 'trim' | 'accessory') => {
      if (itemType === 'fabric') {
        return fabrics.map((f) => ({
          value: String(f.id),
          label: `${f.fabric_code || f.code || `FAB-${f.id}`} — ${formatFabricDisplayName(f)}`,
          code: f.fabric_code || f.code || '',
          name: formatFabricDisplayName(f),
        }));
      }
      if (itemType === 'trim') {
        return trims.map((t) => ({
          value: String(t.id),
          label: `${t.code || t.trim_code || `TRM-${t.id}`} — ${t.name}`,
          code: t.code || t.trim_code || '',
          name: t.name,
        }));
      }
      return accessories.map((a) => ({
        value: String(a.id),
        label: `${a.sku || a.design_number || a.code || `ACC-${a.id}`} — ${a.name || a.title}`,
        code: a.sku || a.design_number || a.code || '',
        name: a.name || a.title,
      }));
    },
    [fabrics, trims, accessories]
  );

  const openReviewModal = async (grnId: number) => {
    try {
      const res = await api.get(`/grns/${grnId}`);
      const g = res.data;
      setActiveGrn(g);
      setVendorId(g.vendor_id ? String(g.vendor_id) : '');
      setVendorName(g.vendor_name || '');
      setPurchaseOrderId(g.purchase_order_id ? String(g.purchase_order_id) : '');
      setPurchaseNotes(g.purchase_notes || '');
      setRejectRemarks('');
      setShowRejectBox(false);
      setLines(
        (g.items || []).map((it: any) => ({
          id: it.id,
          item_type: it.item_type || 'fabric',
          item_id: it.item_id ? String(it.item_id) : '',
          item_code: it.item_code || '',
          item_name: it.item_name || '',
          invoice_alias: it.invoice_alias || it.item_name || '',
          batch_no: it.batch_no || '',
          size: it.size || 'Standard',
          pack_mode: it.pack_mode || 'lump',
          uom: it.uom || 'Meters',
          unit_count: Number(it.unit_count || 1),
          default_unit_qty: Number(it.default_unit_qty || 0),
          total_qty: Number(it.total_qty || 0),
          unit_price: String(it.unit_price ?? '0'),
          gst_percent: String(it.gst_percent ?? '0'),
          lump_details: Array.isArray(it.lump_details) ? it.lump_details : [],
        }))
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to load GRN details');
    }
  };

  const handleSelectCatalogItem = (idx: number, selectedId: string) => {
    setLines((prev) =>
      prev.map((ln, i) => {
        if (i !== idx) return ln;
        const opts = getItemOptions(ln.item_type);
        const match = opts.find((o) => o.value === selectedId);
        return {
          ...ln,
          item_id: selectedId,
          item_code: match?.code || '',
          item_name: match?.name || ln.invoice_alias,
        };
      })
    );
  };

  const handleApproveGrn = async () => {
    if (!activeGrn) return;
    if (!vendorName.trim()) {
      toast.error('Please select or enter the Vendor Name before approving.');
      return;
    }
    const unmapped = lines.find((ln) => !ln.item_id);
    if (unmapped) {
      toast.error(`Please match "${unmapped.invoice_alias || unmapped.batch_no}" to an internal catalog item.`);
      return;
    }

    setProcessing(true);
    try {
      await api.post(`/grns/${activeGrn.id}/purchase-approve`, {
        vendor_id: vendorId ? Number(vendorId) : null,
        vendor_name: vendorName.trim(),
        purchase_order_id: purchaseOrderId ? Number(purchaseOrderId) : null,
        purchase_notes: purchaseNotes.trim() || null,
        items: lines.map((ln) => ({
          item_type: ln.item_type,
          item_id: ln.item_id,
          item_code: ln.item_code || null,
          item_name: ln.item_name,
          invoice_alias: ln.invoice_alias,
          batch_no: ln.batch_no,
          size: ln.size || null,
          pack_mode: ln.pack_mode,
          uom: ln.uom,
          unit_count: ln.unit_count,
          default_unit_qty: ln.default_unit_qty,
          total_qty: ln.total_qty,
          unit_price: Math.max(0, parseFloat(ln.unit_price || '0') || 0),
          gst_percent: Math.max(0, parseFloat(ln.gst_percent || '0') || 0),
          lump_details: ln.lump_details,
        })),
      });
      toast.success(`GRN ${activeGrn.grn_number} approved! Accounts can now add the Purchase Bill.`);
      setActiveGrn(null);
      fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to approve GRN');
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectGrn = async () => {
    if (!activeGrn) return;
    if (!rejectRemarks.trim()) {
      toast.error('Please enter rejection remarks for Warehouse.');
      return;
    }
    setProcessing(true);
    try {
      await api.post(`/grns/${activeGrn.id}/reject`, {
        accounts_remarks: rejectRemarks.trim(),
      });
      toast.success(`GRN ${activeGrn.grn_number} returned to Warehouse.`);
      setActiveGrn(null);
      fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to reject GRN');
    } finally {
      setProcessing(false);
    }
  };

  const filteredGrns = useMemo(() => {
    return grns.filter((g) => {
      if (statusFilter === 'APPROVED_GROUP') {
        if (g.status !== 'GRN Approved' && g.status !== 'Approved') return false;
      } else if (statusFilter !== 'ALL' && g.status !== statusFilter) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        String(g.grn_number || '').toLowerCase().includes(q) ||
        String(g.vendor_name || '').toLowerCase().includes(q) ||
        String(g.branch_name || '').toLowerCase().includes(q)
      );
    });
  }, [grns, statusFilter, search]);

  const isEditable =
    activeGrn &&
    activeGrn.status !== 'Approved' &&
    activeGrn.status !== 'GRN Approved' &&
    !activeGrn.stock_posted;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-[#C82A2B] text-white rounded-xl shadow-xs">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              GRN Approval (Purchase)
            </h1>
            <p className="text-sm text-slate-500">
              Match warehouse GRNs to Vendors, POs & internal catalog items. Approving a GRN unlocks Purchase Bill entry in Accounts.
            </p>
          </div>
        </div>
        <button
          onClick={fetchAll}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'Pending Purchase Approval', 'APPROVED_GROUP', 'Rejected'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-[#C82A2B] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All' : st === 'Pending Purchase Approval' ? 'Pending' : st === 'APPROVED_GROUP' ? 'Approved' : st}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search GRN #, vendor, branch..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-sm text-left">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">GRN No & Date</th>
                <th className="px-4 py-3 font-semibold">Branch</th>
                <th className="px-4 py-3 font-semibold">Vendor</th>
                <th className="px-4 py-3 font-semibold">Lines</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading GRNs...
                  </td>
                </tr>
              ) : filteredGrns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No GRNs in &ldquo;{statusFilter === 'Approved' ? 'Accounts Approved' : statusFilter}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredGrns.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{g.grn_number}</div>
                      <div className="text-xs text-slate-500">
                        {formatDate(g.received_date || g.created_at)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {g.branch_name || `Branch #${g.branch_id}`}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {g.vendor_name ? (
                        <span className="font-medium text-slate-800">{g.vendor_name}</span>
                      ) : (
                        <span className="text-xs text-amber-600 font-semibold">Needs Vendor Mapping</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{g.item_count ?? '—'} line(s)</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_BADGE[g.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {g.status === 'Approved' && <CheckCircle2 className="w-3 h-3" />}
                        {g.status === 'Pending Purchase Approval' && <Clock className="w-3 h-3" />}
                        {g.status === 'Rejected' && <AlertTriangle className="w-3 h-3" />}
                        {g.status === 'Approved' ? 'Accounts Approved' : g.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openReviewModal(g.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                          g.status === 'Pending Purchase Approval' || g.status === 'Pending Purchase Tally'
                            ? 'bg-[#C82A2B] text-white border-[#C82A2B] hover:bg-[#A81D1E]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {g.status === 'Pending Purchase Approval' || g.status === 'Pending Purchase Tally' ? (
                          <>
                            <PackageCheck className="w-3.5 h-3.5" />
                            Review & Approve
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review & Approve Modal */}
      {activeGrn && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-4 md:p-6">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl my-4 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Purchase GRN Approval — {activeGrn.grn_number}
                </h2>
                <p className="text-xs text-slate-500">
                  Received Date: {formatDate(activeGrn.received_date)} · Branch: {activeGrn.branch_name || `#${activeGrn.branch_id}`}
                </p>
              </div>
              <button
                onClick={() => setActiveGrn(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              {/* Vendor + PO + Notes */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Select Vendor (Directory)
                  </label>
                  <Select
                    value={vendorId}
                    disabled={!isEditable}
                    onChange={(v) => {
                      setVendorId(v);
                      const found = vendorOptions.find((o) => o.value === v);
                      if (found) setVendorName(found.label);
                    }}
                    options={vendorOptions}
                    placeholder="Choose registered vendor..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor Name *
                  </label>
                  <input
                    type="text"
                    value={vendorName}
                    disabled={!isEditable}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="Enter or confirm vendor name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B] disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Purchase Order Ref (Optional)
                  </label>
                  <Select
                    value={purchaseOrderId}
                    disabled={!isEditable}
                    onChange={(v) => setPurchaseOrderId(v)}
                    options={poOptions}
                    placeholder="Link PO (optional)..."
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Purchase Notes
                </label>
                <input
                  type="text"
                  value={purchaseNotes}
                  disabled={!isEditable}
                  onChange={(e) => setPurchaseNotes(e.target.value)}
                  placeholder="Rate confirmation, quality remarks, PO match notes..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl disabled:bg-slate-100"
                />
              </div>

              {/* Line Item Matching */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Match Warehouse Lines to Internal Catalog ({lines.length})
                </h3>
                {lines.map((ln, idx) => {
                  const opts = getItemOptions(ln.item_type);
                  return (
                    <div
                      key={ln.id || idx}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-mono font-bold">
                            {ln.batch_no}
                          </span>
                          <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                            {ln.item_type}
                          </span>
                          <span className="text-xs text-slate-600">
                            Warehouse Desc: <strong className="text-slate-900">{ln.invoice_alias || '—'}</strong>
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-700">
                          {ln.total_qty} {ln.uom} ({ln.unit_count} {ln.pack_mode}s)
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-6">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Internal Catalog Product *
                          </label>
                          <Select
                            value={ln.item_id}
                            disabled={!isEditable}
                            onChange={(v) => handleSelectCatalogItem(idx, v)}
                            options={opts.map((o) => ({ value: o.value, label: o.label }))}
                            placeholder={`Select ${ln.item_type} from catalog...`}
                          />
                        </div>
                        <div className="md:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Est. Unit Price (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            disabled={!isEditable}
                            value={ln.unit_price}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLines((prev) =>
                                prev.map((x, xi) => (xi === idx ? { ...x, unit_price: val } : x))
                              );
                            }}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-xl disabled:bg-slate-100"
                          />
                        </div>
                        <div className="md:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Est. Line Value
                          </label>
                          <div className="px-3 py-1.5 text-sm font-semibold text-slate-800 bg-slate-100 rounded-xl">
                            {formatCurrency(
                              (parseFloat(ln.unit_price || '0') || 0) * (ln.total_qty || 0)
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {showRejectBox && isEditable && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                  <label className="block text-xs font-semibold text-rose-800">
                    Rejection Remarks (Required to return to Warehouse)
                  </label>
                  <textarea
                    rows={2}
                    value={rejectRemarks}
                    onChange={(e) => setRejectRemarks(e.target.value)}
                    placeholder="Explain what Warehouse needs to correct..."
                    className="w-full px-3 py-2 text-sm bg-white border border-rose-200 rounded-xl"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRejectBox(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={processing}
                      onClick={handleRejectGrn}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                    >
                      Confirm Return to Warehouse
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <div>
                {isEditable && !showRejectBox && (
                  <button
                    type="button"
                    onClick={() => setShowRejectBox(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject to Warehouse
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveGrn(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
                >
                  Close
                </button>
                {isEditable && (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleApproveGrn}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#C82A2B] rounded-xl hover:bg-[#A81D1E] disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve GRN (Unlock Purchase Bill)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
