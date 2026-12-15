'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate } from '@/lib/formatters';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { Select } from '@/components/ui/Select';
import { RackSlotPicker, RackSlotValue, formatRackSlot } from '@/components/inventory/RackSlotPicker';
import { BarcodeLabelPrintModal, BarcodeUnitLabel } from '@/components/inventory/BarcodeLabelPrintModal';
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
  Barcode,
  Lock,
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
  default_rack?: RackSlotValue;
  lump_details: LumpDetail[];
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

const EMPTY_RACK: RackSlotValue = { rack_no: '', rack_section: '', rack_layer: '' };

const emptyLine = (grnNumber: string, lineIdx: number): GrnLineForm => {
  const batchNo = grnNumber ? `${grnNumber}/B${lineIdx + 1}` : `B${lineIdx + 1}`;
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    item_type: 'fabric',
    item_id: '',
    item_code: '',
    item_name: '',
    invoice_alias: '',
    batch_no: batchNo,
    size: 'Standard',
    pack_mode: 'lump',
    uom: 'Meters',
    unit_count: '1',
    default_unit_qty: '50',
    default_rack: { ...EMPTY_RACK },
    lump_details: buildLumpsFromQuickFill(batchNo, '1', '50', 'Meters'),
  };
};

export default function InventoryGrnEntryPage() {
  const [grns, setGrns] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [trims, setTrims] = useState<any[]>([]);
  const [accessories, setAccessories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingGrnId, setEditingGrnId] = useState<number | null>(null);
  const [viewOnly, setViewOnly] = useState(false);
  const [saving, setSaving] = useState(false);

  // Non-editable header fields + warehouse fields
  const [grnNumber, setGrnNumber] = useState('');
  const [currentDate, setCurrentDate] = useState(new Date().toISOString().slice(0, 10));
  const [branchId, setBranchId] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [accountsRemarksView, setAccountsRemarksView] = useState<string | null>(null);
  const [vendorNameView, setVendorNameView] = useState<string | null>(null);
  const [billNoView, setBillNoView] = useState<string | null>(null);
  const [lines, setLines] = useState<GrnLineForm[]>([]);

  // Barcode printing modal
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [barcodeModalGrn, setBarcodeModalGrn] = useState('');
  const [barcodeLabels, setBarcodeLabels] = useState<BarcodeUnitLabel[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [grnsRes, branchesRes, fabRes, trimRes, prodRes] = await Promise.all([
        api.get('/grns').catch((err) => {
          toast.error(err?.response?.data?.error || 'Failed to load GRNs');
          return { data: [] };
        }),
        api.get('/branches').catch((err) => {
          toast.error(err?.response?.data?.error || 'Failed to load branches');
          return { data: [] };
        }),
        api.get('/fabrics').catch(() => ({ data: [] })),
        api.get('/trims').catch(() => ({ data: [] })),
        api.get('/products', { params: { limit: 500 } }).catch(() => ({ data: [] })),
      ]);
      setGrns(grnsRes.data || []);
      const rawBranches = Array.isArray(branchesRes.data)
        ? branchesRes.data
        : branchesRes.data?.branches || [];
      const activeBranches = rawBranches.filter(
        (b: any) => b.is_active !== false && String(b.status || 'Active').toLowerCase() !== 'inactive'
      );
      setBranches(activeBranches);
      setFabrics(fabRes.data || []);
      setTrims(trimRes.data || []);
      const prods = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data?.products || [];
      const accOnly = prods.filter((p: any) => {
        const cat = String(p.category || p.product_type || p.item_category || '').toLowerCase();
        return cat.includes('accessor') || (!cat.includes('readymade') && !p.is_readymade);
      });
      setAccessories(accOnly.length > 0 ? accOnly : prods);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const branchOptions = useMemo(
    () =>
      branches.map((b) => {
        const name = b.name || b.branch_name || `Branch #${b.id}`;
        const code = b.code || b.branch_code || '';
        return {
          value: String(b.id),
          label: code ? `${name} (${code})` : name,
        };
      }),
    [branches]
  );

  const getItemOptions = useCallback(
    (itemType: ItemType) => {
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

  const openNewGrn = async () => {
    try {
      const res = await api.get('/grns/next-number');
      const nextNo = res.data?.grn_number || '';
      const today = res.data?.current_date || new Date().toISOString().slice(0, 10);
      setEditingGrnId(null);
      setViewOnly(false);
      setGrnNumber(nextNo);
      setCurrentDate(today);
      const defaultBr = branches.find((b) => b.is_hq) || branches[0];
      setBranchId(defaultBr ? String(defaultBr.id) : '');
      setPurchaseNotes('');
      setAccountsRemarksView(null);
      setVendorNameView(null);
      setBillNoView(null);
      setLines([emptyLine(nextNo, 0)]);
      setShowModal(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to generate next GRN number');
    }
  };

  const openExistingGrn = async (grnId: number, readOnly = false) => {
    try {
      const res = await api.get(`/grns/${grnId}`);
      const g = res.data;
      const num = g.grn_number || '';
      setEditingGrnId(g.id);
      setViewOnly(readOnly || g.status === 'Approved' || g.stock_posted);
      setGrnNumber(num);
      setCurrentDate(g.received_date ? String(g.received_date).slice(0, 10) : new Date().toISOString().slice(0, 10));
      setBranchId(String(g.branch_id || ''));
      setPurchaseNotes(g.purchase_notes || '');
      setAccountsRemarksView(g.accounts_remarks || null);
      setVendorNameView(g.vendor_name || null);
      setBillNoView(g.purchase_bill_no || g.vendor_invoice_no || null);

      const loadedLines: GrnLineForm[] = (g.items || []).map((it: any, idx: number) => {
        const batchNo = `${num}/B${idx + 1}`;
        const rawLumps = Array.isArray(it.lump_details) ? it.lump_details : [];
        return {
          key: `${it.id}-${idx}`,
          item_type: it.item_type || 'fabric',
          item_id: it.item_id ? String(it.item_id) : '',
          item_code: it.item_code || '',
          item_name: it.item_name || '',
          invoice_alias: it.invoice_alias || '',
          batch_no: it.batch_no || batchNo,
          size: it.size || 'Standard',
          pack_mode: it.pack_mode || 'lump',
          uom: it.uom || 'Meters',
          unit_count: String(it.unit_count || rawLumps.length || 1),
          default_unit_qty: String(it.default_unit_qty || ''),
          default_rack: { ...EMPTY_RACK },
          lump_details: rawLumps.map((l: any, lIdx: number) => ({
            lump_no: l.lump_no || formatBatchLumpNo(it.batch_no || batchNo, lIdx),
            qty: String(l.qty ?? ''),
            uom: l.uom || it.uom || 'Meters',
            label: l.label || '',
            rack_no: l.rack_no || '',
            rack_section: l.rack_section || '',
            rack_layer: l.rack_layer || '',
            rack_slot: l.rack_slot || '',
          })),
        };
      });
      setLines(loadedLines.length > 0 ? loadedLines : [emptyLine(num, 0)]);
      setShowModal(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to load GRN details');
    }
  };

  const handleOpenPrintBarcodes = async (grnId: number) => {
    try {
      const res = await api.get(`/grns/${grnId}`);
      const g = res.data;
      const unlocked = Boolean(g.purchase_bill_added || g.status === 'Approved');
      if (!unlocked) {
        toast.error('Barcodes unlock after Purchase approves the GRN and Accounts adds the Purchase Bill.');
        return;
      }
      const br = branches.find((b) => String(b.id) === String(g.branch_id));
      const brName = br ? br.name || br.branch_name : g.branches?.name || g.branch_name || '';
      const brCode = br ? br.code || br.branch_code : g.branches?.code || '';
      const branchLabel = brCode ? `${brName} (${brCode})` : brName;
      const labels: BarcodeUnitLabel[] = [];
      for (const it of g.items || []) {
        const lumps = Array.isArray(it.lump_details) ? it.lump_details : [];
        if (lumps.length === 0) {
          labels.push({
            barcode_value: `${it.batch_no || g.grn_number}-${it.id}`,
            item_name: it.item_name || it.invoice_alias || 'Item',
            item_code: it.item_code || '',
            item_type: it.item_type || 'fabric',
            batch_no: it.batch_no || g.grn_number,
            lump_no: formatBatchLumpNo(it.batch_no || g.grn_number, 0),
            qty: Number(it.total_qty || 0),
            uom: it.uom || 'Meters',
            rack_slot: '',
            branch_name: branchLabel,
          });
        } else {
          lumps.forEach((l: any, idx: number) => {
            const lumpNo = l.lump_no || formatBatchLumpNo(it.batch_no || g.grn_number, idx);
            labels.push({
              barcode_value: `${it.batch_no || g.grn_number}-${lumpNo}-${it.id}-${idx + 1}`,
              item_name: it.item_name || it.invoice_alias || 'Item',
              item_code: it.item_code || '',
              item_type: it.item_type || 'fabric',
              batch_no: it.batch_no || g.grn_number,
              lump_no: lumpNo,
              qty: Number(l.qty || 0),
              uom: l.uom || it.uom || 'Meters',
              rack_slot: l.rack_slot || '',
              branch_name: branchLabel,
            });
          });
        }
      }
      if (labels.length === 0) {
        toast.error('No unit barcodes found on this GRN.');
        return;
      }
      setBarcodeModalGrn(g.grn_number);
      setBarcodeLabels(labels);
      setBarcodeModalOpen(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to load barcode labels');
    }
  };

  const reindexLineBatches = (updatedLines: GrnLineForm[]): GrnLineForm[] =>
    updatedLines.map((ln, idx) => {
      const nextBatch = grnNumber ? `${grnNumber}/B${idx + 1}` : `B${idx + 1}`;
      return {
        ...ln,
        batch_no: nextBatch,
        lump_details: ln.lump_details.map((l, lIdx) => ({
          ...l,
          lump_no: formatBatchLumpNo(nextBatch, lIdx),
        })),
      };
    });

  const updateLine = (key: string, patch: Partial<GrnLineForm>) => {
    setLines((prev) => prev.map((ln) => (ln.key === key ? { ...ln, ...patch } : ln)));
  };

  const handleItemTypeChange = (key: string, nextType: ItemType) => {
    setLines((prev) =>
      prev.map((ln) => {
        if (ln.key !== key) return ln;
        const defaultPack: PackMode =
          nextType === 'fabric' ? 'lump' : nextType === 'trim' ? 'packet' : 'unit';
        const defaultUom = nextType === 'fabric' ? 'Meters' : 'Pcs';
        return {
          ...ln,
          item_type: nextType,
          item_id: '',
          item_code: '',
          item_name: '',
          pack_mode: defaultPack,
          uom: defaultUom,
          lump_details: ln.lump_details.map((l) => ({ ...l, uom: defaultUom })),
        };
      })
    );
  };

  const handlePackModeChange = (key: string, nextMode: PackMode) => {
    setLines((prev) =>
      prev.map((ln) => {
        if (ln.key !== key) return ln;
        let nextUom = ln.uom;
        if (nextMode === 'lump' || nextMode === 'roll') nextUom = 'Meters';
        if (nextMode === 'packet' || nextMode === 'unit') nextUom = 'Pcs';
        return {
          ...ln,
          pack_mode: nextMode,
          uom: nextUom,
          lump_details: ln.lump_details.map((l) => ({ ...l, uom: nextUom })),
        };
      })
    );
  };

  const handleQuickGenerateUnits = (key: string) => {
    setLines((prev) =>
      prev.map((ln) => {
        if (ln.key !== key) return ln;
        const generated = buildLumpsFromQuickFill(
          ln.batch_no,
          ln.unit_count,
          ln.default_unit_qty,
          ln.uom,
          ln.default_rack
        );
        return { ...ln, lump_details: generated };
      })
    );
  };

  const handleApplyRackToAll = (key: string, rack: RackSlotValue) => {
    const slot = formatRackSlot(rack);
    setLines((prev) =>
      prev.map((ln) =>
        ln.key === key
          ? {
              ...ln,
              default_rack: rack,
              lump_details: ln.lump_details.map((l) => ({
                ...l,
                rack_no: rack.rack_no || '',
                rack_section: rack.rack_section || '',
                rack_layer: rack.rack_layer || '',
                rack_slot: slot || '',
              })),
            }
          : ln
      )
    );
  };

  const handleSave = async (submitForApproval: boolean) => {
    if (!branchId) {
      toast.error('Please select a Receiving Branch.');
      return;
    }
    const validLines = lines.filter((ln) => ln.invoice_alias.trim() || ln.item_name.trim());
    if (validLines.length === 0) {
      toast.error('Please add at least one item line with an Invoice Alias / Package Description.');
      return;
    }
    for (const ln of validLines) {
      const total = ln.lump_details.reduce((s, l) => s + (parseFloat(l.qty || '0') || 0), 0);
      if (total <= 0) {
        toast.error(`Please enter received unit quantities for "${ln.invoice_alias || ln.batch_no}".`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        branch_id: Number(branchId),
        purchase_notes: purchaseNotes.trim() || null,
        submit_for_approval: submitForApproval,
        items: validLines.map((ln, idx) => {
          const batchNo = grnNumber ? `${grnNumber}/B${idx + 1}` : ln.batch_no;
          return {
            item_type: ln.item_type,
            item_id: ln.item_id || null,
            item_code: ln.item_code || null,
            item_name: ln.item_name.trim() || ln.invoice_alias.trim(),
            invoice_alias: ln.invoice_alias.trim(),
            batch_no: batchNo,
            size: ln.item_type === 'accessory' ? ln.size || 'Standard' : null,
            pack_mode: ln.pack_mode,
            uom: ln.uom,
            unit_count: ln.lump_details.length,
            default_unit_qty: parseFloat(ln.default_unit_qty || '0') || 0,
            lump_details: ln.lump_details.map((l, lIdx) => ({
              lump_no: l.lump_no || formatBatchLumpNo(batchNo, lIdx),
              qty: parseFloat(l.qty || '0') || 0,
              uom: l.uom || ln.uom,
              label: l.label || '',
              rack_no: l.rack_no || null,
              rack_section: l.rack_section || null,
              rack_layer: l.rack_layer || null,
              rack_slot: l.rack_slot || formatRackSlot(l) || null,
            })),
          };
        }),
      };

      if (editingGrnId) {
        await api.put(`/grns/${editingGrnId}`, payload);
        if (submitForApproval) {
          await api.post(`/grns/${editingGrnId}/submit`, {});
          toast.success('GRN updated and submitted to Purchase for approval.');
        } else {
          toast.success('GRN draft saved.');
        }
      } else {
        await api.post('/grns', payload);
        toast.success(
          submitForApproval
            ? 'GRN submitted to Purchase for approval.'
            : 'GRN saved as Draft.'
        );
      }

      setShowModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save GRN');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSubmit = async (grnId: number) => {
    try {
      await api.post(`/grns/${grnId}/submit`, {});
      toast.success('GRN submitted to Purchase for approval.');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to submit GRN');
    }
  };

  const filteredGrns = useMemo(() => {
    return grns.filter((g) => {
      if (statusFilter !== 'ALL' && g.status !== statusFilter) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        String(g.grn_number || '').toLowerCase().includes(q) ||
        String(g.vendor_name || '').toLowerCase().includes(q) ||
        String(g.vendor_invoice_no || '').toLowerCase().includes(q) ||
        String(g.branch_name || '').toLowerCase().includes(q)
      );
    });
  }, [grns, statusFilter, searchTerm]);

  const statusTabs = [
    'ALL',
    'Draft',
    'Pending Purchase Approval',
    'GRN Approved',
    'Approved',
    'Rejected',
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#C82A2B] text-white rounded-xl shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                GRN Entry (Warehouse Inward)
              </h1>
              <p className="text-sm text-slate-500">
                Receive Fabrics, Trims & Accessories into warehouse racks. Barcodes unlock once Purchase approves and Accounts adds the Purchase Bill.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={openNewGrn}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#C82A2B] rounded-xl hover:bg-[#A81D1E] shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New GRN Entry
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {statusTabs.map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-[#C82A2B] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All GRNs' : st === 'Approved' ? 'Accounts Approved' : st}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search GRN #, branch, vendor..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
          />
        </div>
      </div>

      {/* GRN List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-sm text-left">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">GRN No & Date</th>
                <th className="px-4 py-3 font-semibold">Branch</th>
                <th className="px-4 py-3 font-semibold">Vendor / Purchase Bill</th>
                <th className="px-4 py-3 font-semibold">Items</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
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
                    No GRNs found. Click &ldquo;New GRN Entry&rdquo; to log incoming material.
                  </td>
                </tr>
              ) : (
                filteredGrns.map((g) => {
                  const barcodeUnlocked = Boolean(g.purchase_bill_added || g.status === 'Approved');
                  const canEdit = g.status === 'Draft' || g.status === 'Rejected';
                  return (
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
                          {g.branches?.name || g.branch_name || `Branch #${g.branch_id}`}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {g.vendor_name || <span className="text-slate-400 italic">Pending Purchase</span>}
                        </div>
                        <div className="text-xs text-slate-500">
                          Bill: {g.purchase_bill_no || g.vendor_invoice_no || 'Pending Accounts'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {g.item_count ?? '—'} line(s)
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            STATUS_BADGE[g.status] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {g.status === 'Approved' && <CheckCircle2 className="w-3 h-3" />}
                          {(g.status === 'Pending Purchase Approval' || g.status === 'GRN Approved') && (
                            <Clock className="w-3 h-3" />
                          )}
                          {g.status === 'Rejected' && <AlertTriangle className="w-3 h-3" />}
                          {g.status === 'Approved' ? 'Accounts Approved' : g.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        {canEdit ? (
                          <button
                            onClick={() => openExistingGrn(g.id, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        ) : (
                          <button
                            onClick={() => openExistingGrn(g.id, true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </button>
                        )}
                        {canEdit && (
                          <button
                            onClick={() => handleQuickSubmit(g.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#C82A2B] bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Submit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenPrintBarcodes(g.id)}
                          title={
                            barcodeUnlocked
                              ? 'Print 1D Stock Barcodes'
                              : 'Locked until Purchase approves GRN & Accounts adds Purchase Bill'
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border ${
                            barcodeUnlocked
                              ? 'text-slate-800 bg-slate-100 border-slate-300 hover:bg-slate-200 cursor-pointer'
                              : 'text-slate-400 bg-slate-50 border-slate-200 cursor-not-allowed'
                          }`}
                        >
                          {barcodeUnlocked ? (
                            <Barcode className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3 h-3" />
                          )}
                          Barcodes
                        </button>
                      </td>
                    </tr>
                  );
                })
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
                    ? `GRN Details — ${grnNumber}`
                    : editingGrnId
                      ? `Edit GRN — ${grnNumber}`
                      : 'New Warehouse GRN Entry'}
                </h2>
                <p className="text-xs text-slate-500">
                  Only Fabrics, Trims & Accessories are received via GRN. Purchase fills vendor/catalog matching; Accounts adds the Purchase Bill.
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
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  <span className="font-semibold">Remarks:</span> {accountsRemarksView}
                </div>
              )}

              {/* Non-editable GRN No + Current Date + Branch */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    GRN Number (Auto-generated)
                  </label>
                  <input
                    type="text"
                    value={grnNumber}
                    readOnly
                    disabled
                    className="w-full px-3 py-2 text-sm font-mono font-semibold bg-slate-100 text-slate-800 border border-slate-200 rounded-xl cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Current Date (Non-editable)
                  </label>
                  <input
                    type="date"
                    value={currentDate}
                    readOnly
                    disabled
                    className="w-full px-3 py-2 text-sm font-medium bg-slate-100 text-slate-800 border border-slate-200 rounded-xl cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Receiving Branch *
                  </label>
                  <Select
                    value={branchId}
                    onChange={(v) => setBranchId(v)}
                    options={branchOptions}
                    placeholder="Select receiving branch..."
                    disabled={viewOnly}
                  />
                </div>
              </div>

              {(vendorNameView || billNoView) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <span className="font-semibold text-slate-500">Vendor (by Purchase):</span>{' '}
                    <span className="text-slate-900 font-medium">{vendorNameView || 'Pending'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Purchase Bill No (by Accounts):</span>{' '}
                    <span className="text-slate-900 font-medium">{billNoView || 'Pending'}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Warehouse Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={purchaseNotes}
                  onChange={(e) => setPurchaseNotes(e.target.value)}
                  disabled={viewOnly}
                  placeholder="Condition of packages, transport notes, gate pass ref..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B] disabled:bg-slate-50"
                />
              </div>

              {/* Line items */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Received Line Items ({lines.length})
                  </h3>
                  {!viewOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => reindexLineBatches([...prev, emptyLine(grnNumber, prev.length)]))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#C82A2B] bg-red-50 border border-red-200 rounded-xl hover:bg-red-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Item Line
                    </button>
                  )}
                </div>

                {lines.map((ln, idx) => {
                  const totalQty = ln.lump_details.reduce(
                    (s, l) => s + (parseFloat(l.qty || '0') || 0),
                    0
                  );
                  return (
                    <div
                      key={ln.key}
                      className="border border-slate-200 rounded-2xl p-4 bg-slate-50/50 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-mono font-bold">
                            Batch: {ln.batch_no}
                          </span>
                          <span className="text-xs font-semibold text-slate-600">
                            Line #{idx + 1} · Total: {totalQty.toFixed(2)} {ln.uom} ({ln.lump_details.length} units)
                          </span>
                        </div>
                        {!viewOnly && lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) =>
                                reindexLineBatches(prev.filter((x) => x.key !== ln.key))
                              )
                            }
                            className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Category *
                          </label>
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { v: 'fabric', label: 'Fabric', icon: Layers },
                                { v: 'trim', label: 'Trim', icon: Scissors },
                                { v: 'accessory', label: 'Acc.', icon: Box },
                              ] as const
                            ).map(({ v, label, icon: Icon }) => (
                              <button
                                key={v}
                                type="button"
                                disabled={viewOnly}
                                onClick={() => handleItemTypeChange(ln.key, v)}
                                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-xs font-semibold border ${
                                  ln.item_type === v
                                    ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                <Icon className="w-3 h-3" />
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="md:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Pack Mode
                          </label>
                          <select
                            value={ln.pack_mode}
                            onChange={(e) => handlePackModeChange(ln.key, e.target.value as PackMode)}
                            disabled={viewOnly}
                            className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl"
                          >
                            <option value="lump">Lumps</option>
                            <option value="roll">Rolls</option>
                            <option value="packet">Packets</option>
                            <option value="unit">Direct Pcs</option>
                          </select>
                        </div>

                        <div className="md:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            UOM
                          </label>
                          <select
                            value={ln.uom}
                            onChange={(e) =>
                              updateLine(ln.key, {
                                uom: e.target.value,
                                lump_details: ln.lump_details.map((l) => ({
                                  ...l,
                                  uom: e.target.value,
                                })),
                              })
                            }
                            disabled={viewOnly}
                            className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl"
                          >
                            <option value="Meters">Meters</option>
                            <option value="Pcs">Pcs</option>
                            <option value="Kg">Kg</option>
                            <option value="Cones">Cones</option>
                          </select>
                        </div>

                        <div className="md:col-span-6">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Item Name (in company){' '}
                            <span className="font-normal text-slate-400">(Optional — Purchase can match later)</span>
                          </label>
                          <Select
                            value={ln.item_id}
                            disabled={viewOnly}
                            onChange={(v) => {
                              const opts = getItemOptions(ln.item_type);
                              const match = opts.find((o) => o.value === v);
                              updateLine(ln.key, {
                                item_id: v,
                                item_code: match?.code || '',
                                item_name: match?.name || '',
                              });
                            }}
                            options={getItemOptions(ln.item_type).map((o) => ({
                              value: o.value,
                              label: o.label,
                            }))}
                            placeholder={`Select ${ln.item_type} (optional)...`}
                          />
                        </div>

                        <div className="md:col-span-6">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Package / Invoice Description (Alias) *
                          </label>
                          <input
                            type="text"
                            value={ln.invoice_alias}
                            onChange={(e) => updateLine(ln.key, { invoice_alias: e.target.value })}
                            disabled={viewOnly}
                            placeholder="e.g. Navy Suiting 58&quot; Roll / 4-Hole Button Box"
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B] disabled:bg-slate-100"
                          />
                        </div>
                      </div>

                      {/* Quick Fill & Default Rack */}
                      {!viewOnly && (
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-white p-3 rounded-xl border border-slate-200">
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              No. of Units
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={200}
                              value={ln.unit_count}
                              onChange={(e) => updateLine(ln.key, { unit_count: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Qty / Unit ({ln.uom})
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={ln.default_unit_qty}
                              onChange={(e) =>
                                updateLine(ln.key, { default_unit_qty: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="md:col-span-5">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Default Rack Slot (Optional)
                            </label>
                            <RackSlotPicker
                              value={ln.default_rack || EMPTY_RACK}
                              onChange={(r) => handleApplyRackToAll(ln.key, r)}
                            />
                          </div>
                          <div className="md:col-span-3 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleQuickGenerateUnits(ln.key)}
                              className="w-full px-3 py-1.5 text-xs font-semibold text-[#C82A2B] bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                            >
                              Generate {ln.unit_count || 0} Units
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Unit Breakdown */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-600">
                            Unit / Lump Breakdown
                          </span>
                          {!viewOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                updateLine(ln.key, {
                                  lump_details: [
                                    ...ln.lump_details,
                                    {
                                      lump_no: formatBatchLumpNo(ln.batch_no, ln.lump_details.length),
                                      qty: ln.default_unit_qty || '',
                                      uom: ln.uom,
                                      rack_no: ln.default_rack?.rack_no || '',
                                      rack_section: ln.default_rack?.rack_section || '',
                                      rack_layer: ln.default_rack?.rack_layer || '',
                                      rack_slot: formatRackSlot(ln.default_rack) || '',
                                    },
                                  ],
                                })
                              }
                              className="text-xs font-semibold text-[#C82A2B] hover:underline"
                            >
                              + Add Unit
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {ln.lump_details.map((l, lIdx) => (
                            <div
                              key={lIdx}
                              className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-xl border border-slate-200"
                            >
                              <span className="text-xs font-mono font-semibold text-slate-700 px-2 py-1 bg-slate-100 rounded-lg">
                                {l.lump_no}
                              </span>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={l.qty}
                                disabled={viewOnly}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateLine(ln.key, {
                                    lump_details: ln.lump_details.map((x, xi) =>
                                      xi === lIdx ? { ...x, qty: val } : x
                                    ),
                                  });
                                }}
                                placeholder="Qty"
                                className="w-24 px-2 py-1 text-xs border border-slate-200 rounded-lg"
                              />
                              <span className="text-xs text-slate-500">{l.uom || ln.uom}</span>
                              <div className="flex-1 min-w-[140px]">
                                <RackSlotPicker
                                  value={{
                                    rack_no: l.rack_no || '',
                                    rack_section: l.rack_section || '',
                                    rack_layer: l.rack_layer || '',
                                  }}
                                  disabled={viewOnly}
                                  onChange={(r) => {
                                    const slot = formatRackSlot(r);
                                    updateLine(ln.key, {
                                      lump_details: ln.lump_details.map((x, xi) =>
                                        xi === lIdx
                                          ? {
                                              ...x,
                                              rack_no: r.rack_no || '',
                                              rack_section: r.rack_section || '',
                                              rack_layer: r.rack_layer || '',
                                              rack_slot: slot || '',
                                            }
                                          : x
                                      ),
                                    });
                                  }}
                                />
                              </div>
                              {!viewOnly && ln.lump_details.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const remaining = ln.lump_details.filter((_, xi) => xi !== lIdx);
                                    updateLine(ln.key, {
                                      lump_details: remaining.map((x, xi) => ({
                                        ...x,
                                        lump_no: formatBatchLumpNo(ln.batch_no, xi),
                                      })),
                                    });
                                  }}
                                  className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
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
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                {viewOnly ? 'Close' : 'Cancel'}
              </button>
              {!viewOnly && (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#C82A2B] rounded-xl hover:bg-[#A81D1E] disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    Submit to Purchase
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 1D Barcode Modal */}
      <BarcodeLabelPrintModal
        isOpen={barcodeModalOpen}
        onClose={() => setBarcodeModalOpen(false)}
        title={`1D Stock Barcodes — ${barcodeModalGrn}`}
        labels={barcodeLabels}
      />
    </div>
  );
}
