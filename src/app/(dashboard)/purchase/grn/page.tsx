'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate, formatCurrency } from '@/lib/formatters';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { Select } from '@/components/ui/Select';
import { RackSlotPicker, RackSlotValue, formatRackSlot } from '@/components/inventory/RackSlotPicker';
import {
  FileText,
  Plus,
  Search,
  RefreshCw,
  Trash2,
  Send,
  Save,
  Eye,
  Edit2,
  X,
  Layers,
  Scissors,
  Box,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  PackageCheck,
} from 'lucide-react';

type ItemType = 'fabric' | 'trim' | 'accessory';
type PackMode = 'lump' | 'packet' | 'roll' | 'unit';

interface LumpDetail {
  lump_no: string;
  qty: string;
  uom: string;
  label?: string;
  rack_no?: string;
  rack_section?: string;
  rack_layer?: string;
  rack_slot?: string;
}

interface GrnLineForm {
  key: string;
  item_type: ItemType;
  item_id: string;
  item_code: string;
  item_name: string;
  invoice_alias: string;
  batch_no: string;
  size: string;
  pack_mode: PackMode;
  uom: string;
  unit_count: string;
  default_unit_qty: string;
  unit_price: string;
  default_rack?: RackSlotValue;
  lump_details: LumpDetail[];
}

const STATUS_BADGE: Record<string, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  'Pending Accounts Approval': 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

const formatBatchLumpNo = (batchNo: string, index: number) => {
  const seq = String(index + 1).padStart(2, '0');
  const cleanBatch = String(batchNo || '').trim();
  return cleanBatch ? `${cleanBatch}/${seq}` : seq;
};

const buildLumpsFromQuickFill = (
  batchNo: string,
  countStr: string,
  perUnitStr: string,
  uom: string,
  defaultRack?: RackSlotValue
): LumpDetail[] => {
  const count = Math.max(0, Math.min(200, parseInt(countStr || '0', 10)));
  const qty = parseFloat(perUnitStr || '0');
  if (!count || count <= 0) return [];
  const slot = formatRackSlot(defaultRack);
  return Array.from({ length: count }, (_, idx) => ({
    lump_no: formatBatchLumpNo(batchNo, idx),
    qty: qty > 0 ? String(qty) : '',
    uom,
    label: '',
    rack_no: defaultRack?.rack_no || '',
    rack_section: defaultRack?.rack_section || '',
    rack_layer: defaultRack?.rack_layer || '',
    rack_slot: slot || '',
  }));
};

const createEmptyLine = (defaultBatchNo = ''): GrnLineForm => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  item_type: 'fabric',
  item_id: '',
  item_code: '',
  item_name: '',
  invoice_alias: '',
  batch_no: defaultBatchNo,
  size: '',
  pack_mode: 'lump',
  uom: 'Meters',
  unit_count: '1',
  default_unit_qty: '',
  unit_price: '',
  lump_details: [{ lump_no: formatBatchLumpNo(defaultBatchNo, 0), qty: '', uom: 'Meters', label: '' }],
});

export default function PurchaseGrnEntryPage() {
  const [grns, setGrns] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [trims, setTrims] = useState<any[]>([]);
  const [accessories, setAccessories] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingGrnId, setEditingGrnId] = useState<number | null>(null);
  const [viewOnly, setViewOnly] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form Header
  const [branchId, setBranchId] = useState<string>('');
  const [vendorId, setVendorId] = useState<string>('');
  const [vendorName, setVendorName] = useState<string>('');
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState<string>('');
  const [vendorInvoiceDate, setVendorInvoiceDate] = useState<string>('');
  const [receivedDate, setReceivedDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [purchaseOrderId, setPurchaseOrderId] = useState<string>('');
  const [purchaseNotes, setPurchaseNotes] = useState<string>('');
  const [accountsRemarksView, setAccountsRemarksView] = useState<string>('');
  const [lines, setLines] = useState<GrnLineForm[]>([createEmptyLine()]);

  const loadMasterData = useCallback(async () => {
    try {
      const [brRes, venRes, fabRes, trimRes, prodRes, accCatRes, poRes] = await Promise.allSettled([
        api.get('/branches'),
        api.get('/vendors'),
        api.get('/inventory/fabrics'),
        api.get('/inventory/trims'),
        api.get('/products'),
        api.get('/inventory/accessory-categories'),
        api.get('/inventory/purchase-orders'),
      ]);

      if (brRes.status === 'fulfilled') {
        const brList = brRes.value.data || [];
        setBranches(brList);
        if (brList.length > 0 && !branchId) {
          setBranchId(String(brList[0].id));
        }
      }
      if (venRes.status === 'fulfilled') setVendors(venRes.value.data || []);
      if (fabRes.status === 'fulfilled') setFabrics(fabRes.value.data || []);
      if (trimRes.status === 'fulfilled') setTrims(trimRes.value.data || []);
      if (poRes.status === 'fulfilled') setPurchaseOrders(poRes.value.data || []);

      if (prodRes.status === 'fulfilled') {
        const allProds = prodRes.value.data || [];
        const accCats = new Set(
          (accCatRes.status === 'fulfilled' ? accCatRes.value.data || [] : []).map((c: any) =>
            (c.name || '').toLowerCase()
          )
        );
        const accList = allProds.filter((p: any) => {
          const mat = (p.materials || '').toLowerCase();
          const pt = (p.product_type || '').toLowerCase();
          const cat = (p.category || '').toLowerCase();
          return (
            pt === 'accessory' ||
            pt === 'accessories' ||
            cat === 'accessory' ||
            cat === 'accessories' ||
            mat.includes('[producttype: accessories]') ||
            mat.includes('[producttype: accessory]') ||
            accCats.has(cat)
          );
        });
        setAccessories(accList);
      }
    } catch (err) {
      console.error('Failed loading master data for GRN:', err);
    }
  }, [branchId]);

  const fetchGrns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/grns', {
        params: {
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          branch_id: branchFilter !== 'ALL' ? branchFilter : undefined,
          search: search.trim() || undefined,
        },
      });
      setGrns(res.data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load GRN entries');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, branchFilter, search]);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  useEffect(() => {
    fetchGrns();
  }, [fetchGrns]);

  const openNewModal = () => {
    setEditingGrnId(null);
    setViewOnly(false);
    setBranchId(branches[0]?.id ? String(branches[0].id) : '');
    setVendorId('');
    setVendorName('');
    setVendorInvoiceNo('');
    setVendorInvoiceDate('');
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setPurchaseOrderId('');
    setPurchaseNotes('');
    setAccountsRemarksView('');
    setLines([createEmptyLine('')]);
    setShowModal(true);
  };

  const openExistingGrn = async (id: number, readOnly = false) => {
    try {
      const res = await api.get(`/grns/${id}`);
      const g = res.data;
      setEditingGrnId(g.id);
      setViewOnly(readOnly || g.status === 'Approved' || g.status === 'Pending Accounts Approval');
      setBranchId(g.branch_id ? String(g.branch_id) : '');
      setVendorId(g.vendor_id ? String(g.vendor_id) : '');
      setVendorName(g.vendor_name || '');
      setVendorInvoiceNo(g.vendor_invoice_no || '');
      setVendorInvoiceDate(g.vendor_invoice_date || '');
      setReceivedDate(g.received_date || new Date().toISOString().slice(0, 10));
      setPurchaseOrderId(g.purchase_order_id ? String(g.purchase_order_id) : '');
      setPurchaseNotes(g.purchase_notes || '');
      setAccountsRemarksView(g.accounts_remarks || '');

      const mappedLines: GrnLineForm[] = (g.items || []).map((it: any, idx: number) => ({
        key: `${it.id || idx}-${Date.now()}`,
        item_type: it.item_type || 'fabric',
        item_id: String(it.item_id || ''),
        item_code: it.item_code || '',
        item_name: it.item_name || '',
        invoice_alias: it.invoice_alias || '',
        batch_no: it.batch_no || g.vendor_invoice_no || '',
        size: it.size || '',
        pack_mode: it.pack_mode || 'lump',
        uom: it.uom || 'Meters',
        unit_count: String(it.unit_count || (it.lump_details?.length || 1)),
        default_unit_qty: it.default_unit_qty ? String(it.default_unit_qty) : '',
        unit_price: it.unit_price ? String(it.unit_price) : '',
        lump_details:
          Array.isArray(it.lump_details) && it.lump_details.length > 0
            ? it.lump_details.map((l: any) => ({
                lump_no: l.lump_no || 'L-1',
                qty: String(l.qty || ''),
                uom: l.uom || it.uom || 'Meters',
                label: l.label || '',
                rack_no: l.rack_no ? String(l.rack_no) : '',
                rack_section: l.rack_section || '',
                rack_layer: l.rack_layer ? String(l.rack_layer) : '',
                rack_slot: l.rack_slot || '',
              }))
            : [{ lump_no: 'L-1', qty: String(it.total_qty || ''), uom: it.uom || 'Meters', label: '' }],
      }));

      setLines(mappedLines.length > 0 ? mappedLines : [createEmptyLine(g.vendor_invoice_no || '')]);
      setShowModal(true);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load GRN details');
    }
  };

  const handleVendorSelect = (val: string) => {
    setVendorId(val);
    const v = vendors.find((x) => String(x.id) === val);
    if (v) setVendorName(v.name);
  };

  const handleInvoiceNoChange = (val: string) => {
    const prev = vendorInvoiceNo;
    setVendorInvoiceNo(val);
    setLines((curr) =>
      curr.map((ln) => {
        const nextBatch = !ln.batch_no || ln.batch_no === prev ? val : ln.batch_no;
        return {
          ...ln,
          batch_no: nextBatch,
          lump_details: ln.lump_details.map((l, i) => ({
            ...l,
            lump_no: formatBatchLumpNo(nextBatch, i),
          })),
        };
      })
    );
  };

  const updateLine = (key: string, patch: Partial<GrnLineForm>) => {
    setLines((curr) => curr.map((ln) => (ln.key === key ? { ...ln, ...patch } : ln)));
  };

  const handleItemTypeChange = (key: string, newType: ItemType) => {
    const defaultPack: PackMode = newType === 'fabric' ? 'lump' : newType === 'trim' ? 'packet' : 'unit';
    const defaultUom = newType === 'fabric' ? 'Meters' : 'Pcs';
    const curLine = lines.find((x) => x.key === key);
    const effBatch = curLine?.batch_no || vendorInvoiceNo;
    updateLine(key, {
      item_type: newType,
      item_id: '',
      item_code: '',
      item_name: '',
      pack_mode: defaultPack,
      uom: defaultUom,
      unit_count: '1',
      default_unit_qty: '',
      lump_details: [{ lump_no: formatBatchLumpNo(effBatch, 0), qty: '', uom: defaultUom, label: '' }],
    });
  };

  const handleProductSelect = (key: string, itemType: ItemType, selectedId: string) => {
    const curLine = lines.find((x) => x.key === key);
    const effBatch = curLine?.batch_no || vendorInvoiceNo;
    if (itemType === 'fabric') {
      const f = fabrics.find((x) => String(x.id) === selectedId);
      if (!f) return;
      updateLine(key, {
        item_id: String(f.id),
        item_code: f.code || '',
        item_name: formatFabricDisplayName(f) || f.name,
        uom: 'Meters',
      });
    } else if (itemType === 'trim') {
      const t = trims.find((x) => String(x.id) === selectedId);
      if (!t) return;
      const uom = t.uom || 'Pcs';
      const isRollLike = ['meters', 'yards', 'cones', 'rolls'].includes(uom.toLowerCase());
      const mode: PackMode = isRollLike ? 'roll' : 'packet';
      updateLine(key, {
        item_id: String(t.id),
        item_code: t.code || '',
        item_name: t.name,
        uom,
        pack_mode: mode,
        unit_price: t.unit_price ? String(t.unit_price) : '',
        lump_details: [{ lump_no: formatBatchLumpNo(effBatch, 0), qty: '', uom, label: '' }],
      });
    } else {
      const a = accessories.find((x) => String(x.id) === selectedId);
      if (!a) return;
      updateLine(key, {
        item_id: String(a.id),
        item_code: a.art_number || '',
        item_name: a.name,
        size: a.size || a.base_size || 'Standard',
        uom: 'Pcs',
      });
    }
  };

  const applyQuickFill = (key: string, batchNo: string, countStr: string, perUnitStr: string, uom: string) => {
    const cur = lines.find((x) => x.key === key);
    const generated = buildLumpsFromQuickFill(batchNo, countStr, perUnitStr, uom, cur?.default_rack);
    if (generated.length > 0) {
      updateLine(key, {
        unit_count: countStr,
        default_unit_qty: perUnitStr,
        lump_details: generated,
      });
    }
  };

  const getLineTotalQty = (ln: GrnLineForm) => {
    return ln.lump_details.reduce((s, l) => s + (parseFloat(l.qty || '0') || 0), 0);
  };

  const getLineTotalAmount = (ln: GrnLineForm) => {
    return getLineTotalQty(ln) * (parseFloat(ln.unit_price || '0') || 0);
  };

  const grandSubtotal = useMemo(
    () => lines.reduce((sum, ln) => sum + getLineTotalAmount(ln), 0),
    [lines]
  );

  const handleSaveGrn = async (submitToAccounts: boolean) => {
    if (!branchId) return toast.error('Please select a Receiving Branch.');
    if (!vendorName.trim()) return toast.error('Please select or enter a Vendor.');
    if (!vendorInvoiceNo.trim()) return toast.error('Vendor Invoice No (Company Batch No) is required.');

    const validItems = lines
      .filter((ln) => ln.item_id && ln.item_name && getLineTotalQty(ln) > 0)
      .map((ln) => ({
        item_type: ln.item_type,
        item_id: ln.item_id,
        item_code: ln.item_code,
        item_name: ln.item_name,
        invoice_alias: ln.invoice_alias.trim() || null,
        batch_no: (ln.batch_no || vendorInvoiceNo).trim(),
        size: ln.size || null,
        pack_mode: ln.pack_mode,
        uom: ln.uom,
        unit_count: ln.lump_details.length,
        default_unit_qty: parseFloat(ln.default_unit_qty || '0') || 0,
        total_qty: getLineTotalQty(ln),
        unit_price: parseFloat(ln.unit_price || '0') || 0,
        lump_details: ln.lump_details
          .filter((l) => parseFloat(l.qty || '0') > 0)
          .map((l) => {
            const slot = formatRackSlot({ rack_no: l.rack_no, rack_section: l.rack_section, rack_layer: l.rack_layer });
            return {
              lump_no: l.lump_no,
              qty: parseFloat(l.qty || '0'),
              uom: l.uom || ln.uom,
              label: l.label || '',
              rack_no: l.rack_no ? parseInt(l.rack_no, 10) : null,
              rack_section: l.rack_section || null,
              rack_layer: l.rack_layer ? parseInt(l.rack_layer, 10) : null,
              rack_slot: slot || l.rack_slot || null,
            };
          }),
      }));

    if (validItems.length === 0) {
      return toast.error('Add at least one item with valid lump/packet/roll quantities.');
    }

    setSubmitting(true);
    try {
      const payload = {
        branch_id: Number(branchId),
        vendor_id: vendorId ? Number(vendorId) : null,
        vendor_name: vendorName.trim(),
        vendor_invoice_no: vendorInvoiceNo.trim(),
        vendor_invoice_date: vendorInvoiceDate || null,
        received_date: receivedDate || new Date().toISOString().slice(0, 10),
        purchase_order_id: purchaseOrderId ? Number(purchaseOrderId) : null,
        purchase_notes: purchaseNotes.trim() || null,
        submit_to_accounts: submitToAccounts,
        items: validItems,
      };

      if (editingGrnId) {
        await api.put(`/grns/${editingGrnId}`, payload);
        if (submitToAccounts) {
          await api.post(`/grns/${editingGrnId}/submit`);
        }
        toast.success(
          submitToAccounts
            ? 'GRN submitted to Accounts for verification & stock approval.'
            : 'GRN draft updated.'
        );
      } else {
        await api.post('/grns', payload);
        toast.success(
          submitToAccounts
            ? 'GRN created and sent to Accounts for approval.'
            : 'GRN saved as Draft.'
        );
      }

      setShowModal(false);
      fetchGrns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save GRN');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickSubmit = async (id: number) => {
    try {
      await api.post(`/grns/${id}/submit`);
      toast.success('GRN submitted to Accounts for approval.');
      fetchGrns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to submit GRN');
    }
  };

  const counts = useMemo(() => {
    const all = grns.length;
    const draft = grns.filter((g) => g.status === 'Draft').length;
    const pending = grns.filter((g) => g.status === 'Pending Accounts Approval').length;
    const approved = grns.filter((g) => g.status === 'Approved').length;
    const rejected = grns.filter((g) => g.status === 'Rejected').length;
    return { all, draft, pending, approved, rejected };
  }, [grns]);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-100">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">GRN Entry</h1>
              <p className="text-sm text-slate-500">
                Goods Receipt Note for Fabrics, Trims (Packets/Rolls) & Accessories. Stock updates only after Accounts approval.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchGrns}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={openNewModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-xl hover:bg-teal-700 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New GRN Entry
          </button>
        </div>
      </div>

      {/* Filters & Status Tabs */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'ALL', label: `All (${counts.all})` },
            { key: 'Draft', label: `Draft (${counts.draft})` },
            { key: 'Pending Accounts Approval', label: `Pending Accounts (${counts.pending})` },
            { key: 'Approved', label: `Approved (${counts.approved})` },
            { key: 'Rejected', label: `Rejected (${counts.rejected})` },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setStatusFilter(t.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                statusFilter === t.key
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search GRN #, Vendor, Vendor Invoice / Batch #, Product Name or Alias..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
          </div>
          <Select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
          >
            <option value="ALL">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name} ({b.code})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* GRN List Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
              <tr>
                <th className="px-4 py-3 text-left">GRN #</th>
                <th className="px-4 py-3 text-left">Branch</th>
                <th className="px-4 py-3 text-left">Vendor</th>
                <th className="px-4 py-3 text-left">Invoice / Batch No</th>
                <th className="px-4 py-3 text-left">Items</th>
                <th className="px-4 py-3 text-right">Bill / Est. Value</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    Loading GRN records...
                  </td>
                </tr>
              ) : grns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    No GRN entries found. Click &ldquo;New GRN Entry&rdquo; to start receiving materials.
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
                    <td className="px-4 py-3 text-slate-700">
                      <span className="inline-flex items-center gap-1 text-xs font-medium bg-slate-100 px-2 py-0.5 rounded-md">
                        <Building2 className="w-3 h-3 text-slate-500" />
                        {g.branches?.name || `Branch #${g.branch_id}`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-800 font-medium">{g.vendor_name}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-100">
                        {g.vendor_invoice_no}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {(g.grn_items || []).length} item(s)
                      {g.grn_items?.[0]?.item_name ? (
                        <div className="text-slate-400 truncate max-w-[200px]">
                          {g.grn_items[0].item_name}
                          {g.grn_items.length > 1 ? ` +${g.grn_items.length - 1} more` : ''}
                        </div>
                      ) : null}
                    </td>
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
                        {g.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {(g.status === 'Draft' || g.status === 'Rejected') && (
                        <>
                          <button
                            onClick={() => openExistingGrn(g.id, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => handleQuickSubmit(g.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Submit
                          </button>
                        </>
                      )}
                      {(g.status === 'Pending Accounts Approval' || g.status === 'Approved') && (
                        <button
                          onClick={() => openExistingGrn(g.id, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit / View GRN Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-4 md:p-6">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl my-4 overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {viewOnly
                    ? 'GRN Entry Details'
                    : editingGrnId
                      ? 'Edit GRN Entry'
                      : 'New GRN Entry (Purchase Inward)'}
                </h2>
                <p className="text-xs text-slate-500">
                  Stock will only be credited to the selected branch after Accounts cross-checks the vendor bill and approves.
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
              {accountsRemarksView && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <span className="font-semibold">Accounts Remarks:</span> {accountsRemarksView}
                </div>
              )}

              {/* Header Fields */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Receiving Branch *
                  </label>
                  <Select
                    disabled={viewOnly}
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                  >
                    <option value="">Select Branch</option>
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor (From Directory)
                  </label>
                  <Select
                    disabled={viewOnly}
                    value={vendorId}
                    onChange={(e) => handleVendorSelect(e.target.value)}
                  >
                    <option value="">-- Select Registered Vendor --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={String(v.id)}>
                        {v.name} ({v.code})
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor Name *
                  </label>
                  <input
                    type="text"
                    disabled={viewOnly}
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="Vendor / Supplier Name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor Invoice No (Company Batch No) *
                  </label>
                  <input
                    type="text"
                    disabled={viewOnly}
                    value={vendorInvoiceNo}
                    onChange={(e) => handleInvoiceNoChange(e.target.value)}
                    placeholder="e.g. INV-2026-0912"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor Invoice Date
                  </label>
                  <input
                    type="date"
                    disabled={viewOnly}
                    value={vendorInvoiceDate}
                    onChange={(e) => setVendorInvoiceDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Physical Received Date
                  </label>
                  <input
                    type="date"
                    disabled={viewOnly}
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Purchase Order Ref (Optional)
                  </label>
                  <Select
                    disabled={viewOnly}
                    value={purchaseOrderId}
                    onChange={(e) => setPurchaseOrderId(e.target.value)}
                  >
                    <option value="">-- Direct / No PO --</option>
                    {purchaseOrders.map((po) => (
                      <option key={po.id} value={String(po.id)}>
                        {po.po_number} — {po.supplier_name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Purchase Remarks / Notes
                  </label>
                  <input
                    type="text"
                    disabled={viewOnly}
                    value={purchaseNotes}
                    onChange={(e) => setPurchaseNotes(e.target.value)}
                    placeholder="Challan remarks, lorry receipt, or physical inspection notes..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                    Received Items ({lines.length})
                  </h3>
                  {!viewOnly && (
                    <button
                      type="button"
                      onClick={() => setLines((curr) => [...curr, createEmptyLine(vendorInvoiceNo)])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Item Line
                    </button>
                  )}
                </div>

                {lines.map((ln, idx) => {
                  const totalQty = getLineTotalQty(ln);
                  const lineTotal = getLineTotalAmount(ln);

                  return (
                    <div
                      key={ln.key}
                      className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-4"
                    >
                      {/* Row 1: Category, Product, Invoice Alias, Batch No, Price */}
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-xs font-bold text-slate-500">
                          ITEM #{idx + 1}
                        </span>
                        {!viewOnly && lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setLines((curr) => curr.filter((x) => x.key !== ln.key))}
                            className="text-rose-500 hover:text-rose-700 text-xs inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Category
                          </label>
                          <Select
                            disabled={viewOnly}
                            value={ln.item_type}
                            onChange={(e) => handleItemTypeChange(ln.key, e.target.value as ItemType)}
                          >
                            <option value="fabric">Fabric</option>
                            <option value="trim">Trim</option>
                            <option value="accessory">Accessory</option>
                          </Select>
                        </div>

                        <div className="md:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Product Name (Catalog) *
                          </label>
                          <Select
                            disabled={viewOnly}
                            value={ln.item_id}
                            onChange={(e) => handleProductSelect(ln.key, ln.item_type, e.target.value)}
                          >
                            <option value="">-- Select {ln.item_type} --</option>
                            {ln.item_type === 'fabric' &&
                              fabrics.map((f) => (
                                <option key={f.id} value={String(f.id)}>
                                  {f.code ? `[${f.code}] ` : ''}
                                  {formatFabricDisplayName(f) || f.name}
                                </option>
                              ))}
                            {ln.item_type === 'trim' &&
                              trims.map((t) => (
                                <option key={t.id} value={String(t.id)}>
                                  {t.code ? `[${t.code}] ` : ''}
                                  {t.name} ({t.uom || 'Pcs'})
                                </option>
                              ))}
                            {ln.item_type === 'accessory' &&
                              accessories.map((a) => (
                                <option key={a.id} value={String(a.id)}>
                                  {a.art_number ? `[${a.art_number}] ` : ''}
                                  {a.name}
                                </option>
                              ))}
                          </Select>
                        </div>

                        <div className="md:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Product Name in Invoice (Alias)
                          </label>
                          <input
                            type="text"
                            disabled={viewOnly}
                            value={ln.invoice_alias}
                            onChange={(e) => updateLine(ln.key, { invoice_alias: e.target.value })}
                            placeholder="Vendor bill item description"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                          />
                        </div>

                        <div className="md:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Company Batch No
                          </label>
                          <input
                            type="text"
                            disabled={viewOnly}
                            value={ln.batch_no}
                            onChange={(e) => {
                              const nextBatch = e.target.value;
                              updateLine(ln.key, {
                                batch_no: nextBatch,
                                lump_details: ln.lump_details.map((l, i) => ({
                                  ...l,
                                  lump_no: formatBatchLumpNo(nextBatch || vendorInvoiceNo, i),
                                })),
                              });
                            }}
                            placeholder={vendorInvoiceNo || 'From Vendor Invoice No'}
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl"
                          />
                        </div>
                      </div>

                      {/* Row 2: Packaging Mode, Quick-Fill Lump/Packet/Roll Builder, Price */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Receiving Mode
                          </label>
                          <Select
                            disabled={viewOnly}
                            value={ln.pack_mode}
                            onChange={(e) => {
                              const mode = e.target.value as PackMode;
                              const uom =
                                mode === 'lump' || mode === 'roll'
                                  ? 'Meters'
                                  : ln.uom || 'Pcs';
                              updateLine(ln.key, {
                                pack_mode: mode,
                                uom,
                                lump_details: ln.lump_details.map((l, i) => ({
                                  ...l,
                                  lump_no: formatBatchLumpNo(ln.batch_no || vendorInvoiceNo, i),
                                  uom,
                                })),
                              });
                            }}
                          >
                            {ln.item_type === 'fabric' && <option value="lump">Lumps (Rolls)</option>}
                            {ln.item_type === 'trim' && (
                              <>
                                <option value="packet">Packets (Count varies)</option>
                                <option value="roll">Rolls (Length varies)</option>
                                <option value="unit">Loose Units / Cones</option>
                              </>
                            )}
                            {ln.item_type === 'accessory' && (
                              <>
                                <option value="packet">Packets</option>
                                <option value="unit">Direct Pcs / Pairs</option>
                              </>
                            )}
                          </Select>
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {ln.pack_mode === 'lump'
                              ? 'Lump Length'
                              : ln.pack_mode === 'packet'
                                ? 'Count / Packet'
                                : ln.pack_mode === 'roll'
                                  ? 'Length / Roll'
                                  : 'Qty / Unit'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            disabled={viewOnly}
                            value={ln.default_unit_qty}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateLine(ln.key, { default_unit_qty: val });
                              applyQuickFill(ln.key, ln.batch_no || vendorInvoiceNo, ln.unit_count, val, ln.uom);
                            }}
                            placeholder="e.g. 40"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {ln.pack_mode === 'lump'
                              ? 'No. of Lengths'
                              : ln.pack_mode === 'packet'
                                ? 'No. of Packets'
                                : ln.pack_mode === 'roll'
                                  ? 'No. of Rolls'
                                  : 'No. of Units'}
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="200"
                            disabled={viewOnly}
                            value={ln.unit_count}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateLine(ln.key, { unit_count: val });
                              applyQuickFill(ln.key, ln.batch_no || vendorInvoiceNo, val, ln.default_unit_qty, ln.uom);
                            }}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            UOM
                          </label>
                          <input
                            type="text"
                            disabled={viewOnly}
                            value={ln.uom}
                            onChange={(e) => updateLine(ln.key, { uom: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Price / {ln.uom} (Optional)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={viewOnly}
                            value={ln.unit_price}
                            onKeyDown={(e) => {
                              if (['-', 'e', 'E'].includes(e.key)) e.preventDefault();
                            }}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '') {
                                updateLine(ln.key, { unit_price: '' });
                                return;
                              }
                              const parsed = parseFloat(val);
                              if (Number.isNaN(parsed) || parsed < 0) return;
                              updateLine(ln.key, { unit_price: val });
                            }}
                            placeholder="0.00"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                          />
                        </div>

                        <div className="md:col-span-2 text-right">
                          <div className="text-[11px] font-semibold text-slate-500">
                            Total ({ln.uom})
                          </div>
                          <div className="text-base font-bold text-teal-700">
                            {totalQty.toFixed(2)} {ln.uom}
                          </div>
                          {lineTotal > 0 && (
                            <div className="text-xs text-slate-500">
                              {formatCurrency(lineTotal)}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Individual Lumps / Packets / Rolls Breakdown */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-600">
                            Individual {ln.pack_mode === 'packet' ? 'Packets' : ln.pack_mode === 'roll' ? 'Rolls' : ln.pack_mode === 'lump' ? 'Lumps' : 'Units'} ({ln.lump_details.length}) — assign Rack &gt; Section &gt; Layer (e.g. 1A1):
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {!viewOnly && (
                              <div className="inline-flex items-center gap-1.5 bg-indigo-50/70 border border-indigo-100 px-2.5 py-1 rounded-xl">
                                <span className="text-[10px] font-bold text-indigo-700">Apply Rack to All:</span>
                                <RackSlotPicker
                                  compact
                                  value={ln.default_rack || { rack_no: '', rack_section: '', rack_layer: '' }}
                                  onChange={(nextRack) => {
                                    const slot = formatRackSlot(nextRack);
                                    updateLine(ln.key, {
                                      default_rack: nextRack,
                                      lump_details: ln.lump_details.map((l) => ({
                                        ...l,
                                        rack_no: nextRack.rack_no,
                                        rack_section: nextRack.rack_section,
                                        rack_layer: nextRack.rack_layer,
                                        rack_slot: slot,
                                      })),
                                    });
                                  }}
                                />
                              </div>
                            )}
                            {!viewOnly && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextIdx = ln.lump_details.length + 1;
                                  const dr = ln.default_rack;
                                  updateLine(ln.key, {
                                    unit_count: String(nextIdx),
                                    lump_details: [
                                      ...ln.lump_details,
                                      {
                                        lump_no: formatBatchLumpNo(ln.batch_no || vendorInvoiceNo, nextIdx - 1),
                                        qty: ln.default_unit_qty || '',
                                        uom: ln.uom,
                                        label: '',
                                        rack_no: dr?.rack_no || '',
                                        rack_section: dr?.rack_section || '',
                                        rack_layer: dr?.rack_layer || '',
                                        rack_slot: formatRackSlot(dr),
                                      },
                                    ],
                                  });
                                }}
                                className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                Add {ln.pack_mode === 'packet' ? 'Packet' : ln.pack_mode === 'roll' ? 'Roll' : ln.pack_mode === 'unit' ? 'Unit' : 'Lump'}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {ln.lump_details.map((l, lIdx) => (
                            <div
                              key={`${ln.key}-${lIdx}`}
                              className="flex flex-col gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-mono font-semibold text-slate-600 shrink-0">
                                  {l.lump_no}:
                                </span>
                                <input
                                  type="number"
                                  step="0.01"
                                  disabled={viewOnly}
                                  value={l.qty}
                                  onChange={(e) => {
                                    const next = [...ln.lump_details];
                                    next[lIdx] = { ...next[lIdx], qty: e.target.value };
                                    updateLine(ln.key, { lump_details: next });
                                  }}
                                  placeholder={ln.uom}
                                  className="w-full min-w-0 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded px-1.5 py-0.5"
                                />
                                {!viewOnly && ln.lump_details.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = ln.lump_details.filter((_, i) => i !== lIdx);
                                      updateLine(ln.key, {
                                        unit_count: String(next.length),
                                        lump_details: next,
                                      });
                                    }}
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/70">
                                <span className="text-[10px] font-semibold text-slate-400">Slot:</span>
                                <RackSlotPicker
                                  compact
                                  disabled={viewOnly}
                                  value={{
                                    rack_no: l.rack_no || '',
                                    rack_section: l.rack_section || '',
                                    rack_layer: l.rack_layer || '',
                                  }}
                                  onChange={(nextRack) => {
                                    const next = [...ln.lump_details];
                                    next[lIdx] = {
                                      ...next[lIdx],
                                      rack_no: nextRack.rack_no,
                                      rack_section: nextRack.rack_section,
                                      rack_layer: nextRack.rack_layer,
                                      rack_slot: formatRackSlot(nextRack),
                                    };
                                    updateLine(ln.key, { lump_details: next });
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-slate-600">
                Estimated Subtotal:{' '}
                <span className="font-bold text-slate-900">{formatCurrency(grandSubtotal)}</span>
                <span className="ml-2 text-xs text-slate-400">
                  (Final pricing, GST & freight verified by Accounts)
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100"
                >
                  Close
                </button>
                {!viewOnly && (
                  <>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSaveGrn(false)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSaveGrn(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-xl hover:bg-teal-700 shadow-sm disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      Submit to Accounts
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
