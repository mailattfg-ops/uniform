'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { getCurrentUserMeta, computeBranchPrice } from '@/lib/branchPricing';
import {
  Package,
  Lock,
  CheckCircle2,
  ArrowRightLeft,
  Plus,
  RefreshCw,
  ShieldAlert,
  Building2,
  X,
  RotateCcw,
} from 'lucide-react';

export default function ThreeTierStockAndTransfersPage() {
  const userMeta = useMemo(() => getCurrentUserMeta(), []);
  const [activeTab, setActiveTab] = useState<'open' | 'reserved' | 'committed' | 'transfers'>('open');
  const [loading, setLoading] = useState(true);
  const [isHq, setIsHq] = useState<boolean>(Boolean(userMeta.isHq));
  const [branches, setBranches] = useState<any[]>([]);
  const [branchFilter, setBranchFilter] = useState<string>('all');

  const [openStock, setOpenStock] = useState<any[]>([]);
  const [reservedStock, setReservedStock] = useState<any[]>([]);
  const [committedStock, setCommittedStock] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);

  // Add Open Stock Modal
  const [showAddOpenModal, setShowAddOpenModal] = useState(false);
  const [openForm, setOpenForm] = useState({
    branch_id: '',
    item_type: 'product',
    item_name: '',
    size: '',
    qty: '10',
    unit_price: '500',
  });

  // Create Transfer Modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferFromBranchId, setTransferFromBranchId] = useState('');
  const [transferToBranchId, setTransferToBranchId] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [selectedBalanceId, setSelectedBalanceId] = useState('');
  const [transferQty, setTransferQty] = useState('1');
  const [transferRate, setTransferRate] = useState('0');
  const [transferTaxRate, setTransferTaxRate] = useState('5');
  const [submittingTransfer, setSubmittingTransfer] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, trRes, brRes] = await Promise.all([
        api.get('/stock-tiers/summary', {
          params: { branch_id: branchFilter !== 'all' ? branchFilter : undefined },
        }),
        api.get('/stock-transfers'),
        api.get('/branches'),
      ]);
      setIsHq(Boolean(sumRes.data?.is_hq));
      setOpenStock(sumRes.data?.open_stock || []);
      setReservedStock(sumRes.data?.reserved_stock || []);
      setCommittedStock(sumRes.data?.committed_stock || []);
      setMigrationPending(Boolean(sumRes.data?.migration_pending));
      setTransfers(Array.isArray(trRes.data) ? trRes.data : []);
      const brList = Array.isArray(brRes.data) ? brRes.data : [];
      setBranches(brList);
      if (!transferFromBranchId && brList.length > 0) {
        const hqBr = brList.find((b: any) => b.is_hq) || brList[0];
        setTransferFromBranchId(String(hqBr.id));
        setOpenForm((p) => ({ ...p, branch_id: String(hqBr.id) }));
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load stock & transfers');
    } finally {
      setLoading(false);
    }
  }, [branchFilter, transferFromBranchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddOpenStock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/stock-tiers/adjust-open', {
        branch_id: openForm.branch_id ? Number(openForm.branch_id) : undefined,
        item_type: openForm.item_type,
        item_name: openForm.item_name.trim(),
        size: openForm.size.trim(),
        qty: Number(openForm.qty),
        unit_price: Number(openForm.unit_price),
      });
      toast.success('Open stock updated');
      setShowAddOpenModal(false);
      setOpenForm((p) => ({ ...p, item_name: '', size: '' }));
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update open stock');
    }
  };

  const handleReleaseAllocation = async (allocId: number) => {
    if (!confirm('Release this allocation back to Open Stock?')) return;
    try {
      await api.post(`/stock-tiers/release-allocation/${allocId}`);
      toast.success('Stock released to Open Stock');
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to release allocation');
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const bal = openStock.find((o) => String(o.id) === String(selectedBalanceId));
    if (!bal) {
      toast.error('Please select an Open Stock item to transfer');
      return;
    }
    setSubmittingTransfer(true);
    try {
      const hqBase = Number(bal.hq_base_price ?? bal.unit_price ?? 0);
      await api.post('/stock-transfers', {
        from_branch_id: Number(transferFromBranchId || bal.branch_id),
        to_branch_id: Number(transferToBranchId),
        notes: transferNotes,
        items: [
          {
            inventory_balance_id: bal.id,
            item_type: bal.item_type,
            product_id: bal.product_id,
            fabric_id: bal.fabric_id,
            trim_id: bal.trim_id,
            item_name: bal.item_name,
            size: bal.size || '',
            quantity: Number(transferQty),
            hq_base_rate: hqBase,
            unit_rate: Number(transferRate) || computeBranchPrice(hqBase),
            tax_rate: Number(transferTaxRate || 5),
          },
        ],
      });
      toast.success('Stock Transfer dispatched & Invoice generated!');
      setShowTransferModal(false);
      setSelectedBalanceId('');
      setTransferNotes('');
      setActiveTab('transfers');
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create stock transfer');
    } finally {
      setSubmittingTransfer(false);
    }
  };

  const handleReceiveTransfer = async (transferId: number) => {
    try {
      await api.post(`/stock-transfers/${transferId}/receive`);
      toast.success('Stock received into Open Stock & Purchase journal posted!');
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to receive transfer');
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-[#C82A2B] border border-rose-200">
              {isHq ? 'HQ / Admin Full Visibility' : 'Franchise Branch View (+12% Pricing)'}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            3-Tier Stock &amp; Branch Transfers
          </h1>
          <p className="text-xs font-semibold text-slate-500 mt-0.5">
            Global Open Stock, Deal Reserved Stock, Order-Converted Proforma Committed Stock, and Stock Transfer Invoicing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isHq && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
            >
              <option value="all">All Locations (HQ + Branches)</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} {b.is_hq ? '(HQ)' : ''}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={loadAll}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowAddOpenModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            <Plus size={14} /> Add Open Stock
          </button>
          <button
            type="button"
            onClick={() => setShowTransferModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            <ArrowRightLeft size={14} /> Transfer &amp; Invoice
          </button>
        </div>
      </div>

      {migrationPending && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-center gap-3 text-xs font-semibold text-amber-900">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            Run SQL migration <code>backend/migrations/20261216_franchise_accounts_3tier_stock_transfers.sql</code> in Supabase to enable 3-tier stock &amp; transfer tables.
          </span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'open', label: `Open Stock (${openStock.length})`, icon: Package },
          { id: 'reserved', label: `Reserved — Deal (${reservedStock.length})`, icon: Lock },
          { id: 'committed', label: `Committed — Order PI (${committedStock.length})`, icon: CheckCircle2 },
          { id: 'transfers', label: `Stock Transfers & Invoices (${transfers.length})`, icon: ArrowRightLeft },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Open Stock (Global) */}
      {activeTab === 'open' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900">Open Stock (Visible Across All Branches &amp; HQ)</h3>
              <p className="text-xs text-slate-500">
                {isHq
                  ? 'HQ / Admin view shows both HQ Base Price and Branch (+12%) Price.'
                  : 'Franchise Branch view shows +12% Branch Pricing.'}
              </p>
            </div>
          </div>
          <div className="max-h-[calc(100vh-18rem)] overflow-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3 text-right">Open Qty</th>
                  {isHq && <th className="px-4 py-3 text-right">HQ Base Price</th>}
                  <th className="px-4 py-3 text-right">Branch Price (+12%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {openStock.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-800 flex items-center gap-1.5">
                      <Building2 size={13} className="text-slate-400" />
                      <span>{row.branch_name}</span>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{row.item_name}</td>
                    <td className="px-4 py-3 text-slate-600">{row.size || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono font-black text-emerald-700">{row.open_qty}</td>
                    {isHq && (
                      <td className="px-4 py-3 text-right font-mono text-slate-700">
                        {formatCurrency(row.hq_base_price ?? row.unit_price, false)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right font-mono font-black text-[#C82A2B]">
                      {formatCurrency(row.branch_price ?? row.unit_price, false)}
                    </td>
                  </tr>
                ))}
                {openStock.length === 0 && (
                  <tr>
                    <td colSpan={isHq ? 6 : 5} className="px-6 py-10 text-center text-slate-400">
                      No open stock records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Reserved Stock (Deal) */}
      {activeTab === 'reserved' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">
              Reserved Stock (Locked Against Deals)
            </h3>
            <p className="text-xs text-slate-500">
              {isHq
                ? 'HQ View: Showing reserved stock across HQ and all franchise branches.'
                : 'Branch-Private View: Showing reserved stock for your branch only.'}
            </p>
          </div>
          <div className="max-h-[calc(100vh-18rem)] overflow-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Deal Ref</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Reserved Qty</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservedStock.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold">{r.branch_name}</td>
                    <td className="px-4 py-3 font-mono font-bold text-indigo-700">{r.source_no}</td>
                    <td className="px-4 py-3 font-semibold">{r.customer_name || '—'}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{r.item_name}</td>
                    <td className="px-4 py-3 text-right font-mono font-black text-amber-700">{r.qty}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleReleaseAllocation(r.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase cursor-pointer"
                      >
                        <RotateCcw size={11} /> Release
                      </button>
                    </td>
                  </tr>
                ))}
                {reservedStock.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                      No active deal reservations.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Committed Stock (Order -> Proforma) */}
      {activeTab === 'committed' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">
              Committed Stock (Locked Against Sales-Order Proforma Invoices Only)
            </h3>
            <p className="text-xs text-slate-500">
              Manually created proforma invoices do not lock committed stock.
            </p>
          </div>
          <div className="max-h-[calc(100vh-18rem)] overflow-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Proforma / Order Ref</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Committed Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {committedStock.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold">{c.branch_name}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#C82A2B]">{c.source_no}</td>
                    <td className="px-4 py-3 font-semibold">{c.customer_name || '—'}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{c.item_name}</td>
                    <td className="px-4 py-3 text-right font-mono font-black text-rose-700">{c.qty}</td>
                  </tr>
                ))}
                {committedStock.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                      No committed stock records.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Stock Transfers & Invoicing */}
      {activeTab === 'transfers' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">Stock Transfers &amp; Inter-Branch Invoicing</h3>
            <p className="text-xs text-slate-500">
              Transfers automatically generate an invoice at +12% branch rate and post separate entries to each branch&apos;s books.
            </p>
          </div>
          <div className="max-h-[calc(100vh-18rem)] overflow-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Transfer No</th>
                  <th className="px-4 py-3">From</th>
                  <th className="px-4 py-3">To (Franchise)</th>
                  <th className="px-4 py-3 text-right">Total Amount</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold">{formatDate(tr.created_at)}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#C82A2B]">{tr.transfer_no}</td>
                    <td className="px-4 py-3 font-semibold">{tr.from_branch?.name || tr.from_branch_id}</td>
                    <td className="px-4 py-3 font-semibold">{tr.to_branch?.name || tr.to_branch_id}</td>
                    <td className="px-4 py-3 text-right font-mono font-black">{formatCurrency(tr.total_amount, false)}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        tr.status === 'Received' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {tr.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {tr.status === 'Dispatched' && (
                        <button
                          type="button"
                          onClick={() => handleReceiveTransfer(tr.id)}
                          className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase cursor-pointer"
                        >
                          Receive Stock
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {transfers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-slate-400">
                      No stock transfers recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Open Stock Modal */}
      {showAddOpenModal && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">Add Open Stock</h3>
              <button onClick={() => setShowAddOpenModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddOpenStock} className="space-y-3 text-xs">
              {isHq && (
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Location</label>
                  <select
                    value={openForm.branch_id}
                    onChange={(e) => setOpenForm((p) => ({ ...p, branch_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>{b.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-600 mb-1">Item Name *</label>
                <input
                  type="text"
                  required
                  value={openForm.item_name}
                  onChange={(e) => setOpenForm((p) => ({ ...p, item_name: e.target.value }))}
                  placeholder="e.g., Boys Shirt Full Sleeve"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Size</label>
                  <input
                    type="text"
                    value={openForm.size}
                    onChange={(e) => setOpenForm((p) => ({ ...p, size: e.target.value }))}
                    placeholder="32 L40"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Qty *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={openForm.qty}
                    onChange={(e) => setOpenForm((p) => ({ ...p, qty: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">HQ Base ₹</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={openForm.unit_price}
                    onChange={(e) => setOpenForm((p) => ({ ...p, unit_price: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddOpenModal(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#C82A2B] text-white font-black uppercase">
                  Save Open Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Transfer & Invoice Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">Create Stock Transfer &amp; Invoice</h3>
              <button onClick={() => setShowTransferModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateTransfer} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">From Branch (Source)</label>
                  <select
                    value={transferFromBranchId}
                    disabled={!isHq}
                    onChange={(e) => setTransferFromBranchId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">To Franchise Branch *</label>
                  <select
                    required
                    value={transferToBranchId}
                    onChange={(e) => setTransferToBranchId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="">-- Select Destination --</option>
                    {branches
                      .filter((b) => String(b.id) !== String(transferFromBranchId))
                      .map((b) => (
                        <option key={b.id} value={String(b.id)}>{b.name}</option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">Open Stock Item *</label>
                <select
                  required
                  value={selectedBalanceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedBalanceId(id);
                    const bal = openStock.find((o) => String(o.id) === id);
                    if (bal) {
                      setTransferRate(String(bal.branch_price ?? computeBranchPrice(bal.unit_price)));
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                >
                  <option value="">-- Select Open Stock Item --</option>
                  {openStock
                    .filter((o) => String(o.branch_id) === String(transferFromBranchId))
                    .map((o) => (
                      <option key={o.id} value={String(o.id)}>
                        {o.item_name} {o.size ? `(${o.size})` : ''} — Avail: {o.open_qty}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Transfer Qty *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={transferQty}
                    onChange={(e) => setTransferQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Branch Rate (+12%) ₹</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={transferRate}
                    onChange={(e) => setTransferRate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">GST %</label>
                  <input
                    type="number"
                    min="0"
                    value={transferTaxRate}
                    onChange={(e) => setTransferTaxRate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">Notes</label>
                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Dispatch / courier notes"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTransferModal(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTransfer}
                  className="px-5 py-2 rounded-xl bg-[#C82A2B] text-white font-black uppercase disabled:opacity-50"
                >
                  {submittingTransfer ? 'Dispatching...' : 'Dispatch & Generate Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
