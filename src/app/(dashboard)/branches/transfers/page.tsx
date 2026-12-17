'use client';
import { Select } from '@/components/ui/Select';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { isFactoryBranch } from '@/lib/branchPricing';
import { ArrowLeftRight, Plus, RefreshCw, Truck, Layers, CheckSquare, Square } from 'lucide-react';
import toast from '@/components/ui/toast';

interface Branch {
  id: number;
  code: string;
  name: string;
}

interface StockTransfer {
  id: number;
  transfer_no: string;
  from_branch_id: number;
  to_branch_id: number;
  item_type: string;
  item_id?: string | null;
  item_name: string;
  size?: string | null;
  uom?: string | null;
  quantity: number;
  batch_details?: Array<{ batch_id?: number; batch_no?: string; lump_no?: string; qty: number; uom?: string }>;
  status: 'Pending' | 'Dispatched' | 'Received' | 'Cancelled';
  notes: string;
  created_at: string;
  from_branch?: { name: string; code: string };
  to_branch?: { name: string; code: string };
}

export default function BranchTransfersPage() {
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);

  // Source branch stock & batches
  const [sourceStockData, setSourceStockData] = useState<any>({ fabrics: [], trims: [], products: [] });
  const [sourceBatches, setSourceBatches] = useState<any[]>([]);
  const [loadingSource, setLoadingSource] = useState(false);

  // Form State
  const [fromBranchId, setFromBranchId] = useState<string>('');
  const [toBranchId, setToBranchId] = useState<string>('');
  const [itemType, setItemType] = useState<'fabric' | 'trim' | 'accessory' | 'product'>('fabric');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedBatchQtys, setSelectedBatchQtys] = useState<Record<number, string>>({});
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const u = JSON.parse(storedUser);
        setCurrentUser(u);
        if (u.branchId) {
          setFromBranchId(String(u.branchId));
        }
      } catch (e) {}
    }
  }, []);

  const isAdmin = !currentUser?.branchId || currentUser?.role === 'Admin' || currentUser?.role === 'Super Admin' || currentUser?.role === 'SuperAdmin';

  const fetchData = async () => {
    try {
      setLoading(true);
      const [resTransfers, resBranches] = await Promise.all([
        api.get('/branches/transfers'),
        api.get('/branches')
      ]);
      const whBranches = (resBranches.data || []).filter((b: any) => !isFactoryBranch(b));
      setTransfers(resTransfers.data || []);
      setBranches(whBranches);

      if (whBranches.length >= 2 && !currentUser?.branchId) {
        setFromBranchId((prev) => prev || String(whBranches[0].id));
        setToBranchId((prev) => prev || String(whBranches[1].id));
      } else if (whBranches.length > 0) {
        const otherBranch = whBranches.find((b: any) => String(b.id) !== String(currentUser?.branchId));
        if (otherBranch) setToBranchId((prev) => prev || String(otherBranch.id));
      }
    } catch (err: any) {
      toast.error('Failed to load transfer records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Load source branch stock & batches whenever fromBranchId changes
  useEffect(() => {
    const effFrom = !isAdmin && currentUser?.branchId ? String(currentUser.branchId) : fromBranchId;
    if (!effFrom) return;
    setLoadingSource(true);
    Promise.allSettled([
      api.get('/inventory/stock', { params: { branch_id: effFrom } }),
      api.get('/grns/branch-batches', { params: { branch_id: effFrom } }),
    ])
      .then(([stRes, batRes]) => {
        if (stRes.status === 'fulfilled') setSourceStockData(stRes.value.data || { fabrics: [], trims: [], products: [] });
        if (batRes.status === 'fulfilled') {
          setSourceBatches((batRes.value.data || []).filter((b: any) => Number(b.remaining_qty || 0) > 0));
        }
      })
      .finally(() => setLoadingSource(false));
  }, [fromBranchId, currentUser, isAdmin]);

  const availableItems = useMemo(() => {
    if (itemType === 'fabric') {
      return (sourceStockData.fabrics || [])
        .filter((f: any) => Number(f.quantity || 0) > 0)
        .map((f: any) => ({
          id: String(f.id),
          name: formatFabricDisplayName(f) || f.name,
          code: f.code,
          qty: Number(f.quantity || 0),
          uom: 'Meters',
          sizes: [],
        }));
    }
    if (itemType === 'trim') {
      return (sourceStockData.trims || [])
        .filter((t: any) => Number(t.quantity || 0) > 0)
        .map((t: any) => ({
          id: String(t.id),
          name: t.name,
          code: t.code,
          qty: Number(t.quantity || 0),
          uom: t.uom || 'Pcs',
          sizes: [],
        }));
    }
    const wantAcc = itemType === 'accessory';
    return (sourceStockData.products || [])
      .filter((p: any) => {
        const pt = String(p.product_type || '').toLowerCase();
        const cat = String(p.category || '').toLowerCase();
        const mat = String(p.materials || '').toLowerCase();
        const isAcc = pt === 'accessory' || pt === 'accessories' || cat === 'accessories' || mat.includes('[producttype: accessories]');
        const total = (p.stocks || []).reduce((s: number, st: any) => s + Number(st.quantity || 0), 0);
        return (wantAcc ? isAcc : !isAcc) && total > 0;
      })
      .map((p: any) => ({
        id: String(p.id),
        name: p.name,
        code: p.art_number,
        qty: (p.stocks || []).reduce((s: number, st: any) => s + Number(st.quantity || 0), 0),
        uom: 'Pcs',
        sizes: (p.stocks || []).filter((st: any) => Number(st.quantity || 0) > 0),
      }));
  }, [itemType, sourceStockData]);

  const selectedItemObj = useMemo(
    () => availableItems.find((it: any) => it.id === selectedItemId) || null,
    [availableItems, selectedItemId]
  );

  const itemBatches = useMemo(() => {
    if (!selectedItemId) return [];
    return sourceBatches.filter(
      (b) => b.item_type === itemType && String(b.item_id) === String(selectedItemId)
    );
  }, [sourceBatches, itemType, selectedItemId]);

  const batchTransferTotal = useMemo(() => {
    return Object.entries(selectedBatchQtys).reduce((s, [, q]) => s + (parseFloat(q || '0') || 0), 0);
  }, [selectedBatchQtys]);

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const sourceId = !isAdmin && currentUser?.branchId ? String(currentUser.branchId) : fromBranchId;

    if (sourceId === toBranchId) {
      toast.error('Source branch and destination branch must be different.');
      return;
    }
    if (!selectedItemObj) {
      toast.error('Please select an item available in the source branch.');
      return;
    }

    const batchDetailsPayload = Object.entries(selectedBatchQtys)
      .map(([bId, qtyStr]) => {
        const b = itemBatches.find((x) => String(x.id) === String(bId));
        const q = parseFloat(qtyStr || '0') || 0;
        if (!b || q <= 0) return null;
        return {
          batch_id: b.id,
          batch_no: b.batch_no,
          lump_no: b.lump_no,
          qty: q,
          uom: b.uom || selectedItemObj.uom,
        };
      })
      .filter(Boolean);

    const finalQty = batchDetailsPayload.length > 0 ? batchTransferTotal : parseFloat(quantity || '0') || 0;
    if (!(finalQty > 0)) {
      toast.error('Select at least one lump/unit or enter a valid transfer quantity.');
      return;
    }

    try {
      await api.post('/branches/transfers', {
        from_branch_id: Number(sourceId),
        to_branch_id: Number(toBranchId),
        item_type: itemType,
        item_id: selectedItemObj.id,
        item_name: selectedItemObj.name,
        size: selectedSize || null,
        uom: selectedItemObj.uom,
        quantity: finalQty,
        batch_details: batchDetailsPayload,
        notes,
      });
      toast.success('Inter-branch transfer dispatched successfully!');
      setShowCreateModal(false);
      setSelectedItemId('');
      setSelectedSize('');
      setSelectedBatchQtys({});
      setQuantity('');
      setNotes('');
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to dispatch stock transfer');
    }
  };

  const handleUpdateStatus = async (id: number, status: 'Received' | 'Cancelled') => {
    try {
      await api.put(`/branches/transfers/${id}/status`, { status });
      toast.success(`Transfer marked as ${status} — branch & batch stock updated!`);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update status');
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 text-white p-6 rounded-2xl shadow-xl border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-8 h-8 text-indigo-400" />
            <h1 className="text-2xl font-bold">
              {isAdmin ? 'Inter-Branch Stock Transfers' : `${currentUser?.branchName || 'Branch'} Stock Transfer Hub`}
            </h1>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Dispatch, track, and receive branch-wise &amp; lump-wise stock movements between branches and factory hubs.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchData}
            className="w-14 h-14 bg-slate-800 hover:bg-slate-700 rounded-[1.25rem] text-slate-300 flex items-center justify-center transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 h-14 px-8 bg-[#C82A2B] hover:bg-[#A81D1E] rounded-[1.25rem] text-[11px] font-black uppercase tracking-[0.15em] text-white transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xl shadow-[#C82A2B]/25 cursor-pointer"
          >
            <Plus size={18} strokeWidth={3} />
            New Stock Transfer Dispatch
          </button>
        </div>
      </div>

      {/* Transfers Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h2 className="font-bold text-slate-800 text-base">
            {isAdmin ? 'Transfer History & Transit Ledger' : `${currentUser?.branchName || 'Branch'} Transfers`}
          </h2>
        </div>

        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-600 font-semibold uppercase text-xs">
              <tr>
                <th className="px-6 py-3">Transfer No</th>
                <th className="px-6 py-3">Source Branch</th>
                <th className="px-6 py-3">Destination Branch</th>
                <th className="px-6 py-3">Item &amp; Batches</th>
                <th className="px-6 py-3 text-right">Quantity</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {transfers.map(trf => (
                <tr key={trf.id} className="hover:bg-slate-50/80 transition">
                  <td className="px-6 py-4 font-mono font-bold text-indigo-600">{trf.transfer_no}</td>
                  <td className="px-6 py-4">
                    <span className="font-semibold text-slate-800">{trf.from_branch?.name || `Branch #${trf.from_branch_id}`}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-semibold text-slate-800">{trf.to_branch?.name || `Branch #${trf.to_branch_id}`}</span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-900">
                      {trf.item_name}
                      {trf.size ? <span className="ml-1.5 text-xs text-[#C82A2B]">({trf.size})</span> : null}
                    </p>
                    <span className="text-[11px] font-semibold text-slate-400 capitalize">{trf.item_type}</span>
                    {Array.isArray(trf.batch_details) && trf.batch_details.length > 0 && (
                      <div className="text-[11px] font-mono text-indigo-600 mt-0.5">
                        {trf.batch_details.map((b) => `${b.lump_no}: ${b.qty}${b.uom || ''}`).join(', ')}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right font-mono font-bold text-base text-slate-900">
                    {trf.quantity} <span className="text-xs font-normal text-slate-500">{trf.uom || ''}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      trf.status === 'Received' ? 'bg-emerald-100 text-emerald-700' :
                      trf.status === 'Dispatched' ? 'bg-amber-100 text-amber-700' :
                      'bg-slate-100 text-slate-600'
                    }`}>
                      {trf.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    {trf.status === 'Dispatched' && (
                      <>
                        <button
                          onClick={() => handleUpdateStatus(trf.id, 'Received')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg shadow-sm transition cursor-pointer"
                        >
                          Acknowledge &amp; Receive
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(trf.id, 'Cancelled')}
                          className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg border border-rose-200 transition cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}

              {transfers.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                    No stock transfers recorded yet. Click &ldquo;New Stock Transfer Dispatch&rdquo; to dispatch items.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Transfer Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[120] overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 my-4">
            <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Truck className="w-6 h-6 text-indigo-600" />
              Dispatch Inter-Branch Stock Transfer
            </h3>

            <form onSubmit={handleCreateTransfer} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Source Branch (From)</label>
                  {isAdmin ? (
                    <Select
                      value={fromBranchId}
                      onChange={e => {
                        setFromBranchId(e.target.value);
                        setSelectedItemId('');
                        setSelectedSize('');
                        setSelectedBatchQtys({});
                      }}
                      className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                    >
                      {branches.map(b => (
                        <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                      ))}
                    </Select>
                  ) : (
                    <input
                      type="text"
                      disabled
                      value={currentUser?.branchName || 'My Branch'}
                      className="w-full px-3 py-2 border rounded-xl text-sm bg-slate-100 text-slate-700 font-semibold"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Destination Branch (To)</label>
                  <Select
                    value={toBranchId}
                    onChange={e => setToBranchId(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                  >
                    {branches.filter(b => isAdmin || String(b.id) !== String(currentUser?.branchId)).map(b => (
                      <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Item Category</label>
                  <Select
                    value={itemType}
                    onChange={e => {
                      setItemType(e.target.value as any);
                      setSelectedItemId('');
                      setSelectedSize('');
                      setSelectedBatchQtys({});
                      setQuantity('');
                    }}
                    className="w-full px-3 py-2 border rounded-xl text-sm bg-white capitalize"
                  >
                    <option value="fabric">Fabric</option>
                    <option value="trim">Trim</option>
                    <option value="accessory">Accessory</option>
                    <option value="product">Readymade</option>
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Select Item in Source Branch {loadingSource ? '(Loading...)' : ''}
                  </label>
                  <Select
                    value={selectedItemId}
                    onChange={e => {
                      const val = e.target.value;
                      setSelectedItemId(val);
                      setSelectedBatchQtys({});
                      const found = availableItems.find((it: any) => it.id === val);
                      setSelectedSize(found?.sizes?.[0]?.size || '');
                    }}
                    className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                  >
                    <option value="">-- Select Available Item --</option>
                    {availableItems.map((it: any) => (
                      <option key={it.id} value={it.id}>
                        {it.code ? `[${it.code}] ` : ''}{it.name} ({it.qty} {it.uom})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {selectedItemObj && selectedItemObj.sizes.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Size</label>
                  <Select
                    value={selectedSize}
                    onChange={e => setSelectedSize(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                  >
                    {selectedItemObj.sizes.map((st: any) => (
                      <option key={st.size} value={st.size}>
                        {st.size} (Available: {st.quantity} Pcs)
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {/* Lump / Batch Picker when source branch has batch_stock_batches */}
              {selectedItemObj && itemBatches.length > 0 ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      Select Lumps / Packs / Rolls to Transfer ({itemBatches.length} available)
                    </span>
                    <span className="text-xs font-mono font-black text-indigo-700">
                      Total: {batchTransferTotal.toFixed(2)} {selectedItemObj.uom}
                    </span>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1.5">
                    {itemBatches.map((b) => {
                      const isChecked = selectedBatchQtys[b.id] !== undefined;
                      return (
                        <div
                          key={b.id}
                          className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-xs ${
                            isChecked ? 'bg-indigo-50/70 border-indigo-200' : 'bg-white border-slate-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBatchQtys((prev) => {
                                const next = { ...prev };
                                if (next[b.id] !== undefined) delete next[b.id];
                                else next[b.id] = String(b.remaining_qty);
                                return next;
                              });
                            }}
                            className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="font-mono font-bold text-slate-900">{b.lump_no}</span>
                            {b.rack_slot && (
                              <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                {b.rack_slot}
                              </span>
                            )}
                            <span className="text-slate-500">
                              (Avail: {b.remaining_qty} {b.uom})
                            </span>
                          </button>
                          {isChecked && (
                            <input
                              type="number"
                              min="0.01"
                              max={b.remaining_qty}
                              step="0.01"
                              value={selectedBatchQtys[b.id]}
                              onChange={(e) =>
                                setSelectedBatchQtys((prev) => ({
                                  ...prev,
                                  [b.id]: e.target.value,
                                }))
                              }
                              className="w-24 px-2 py-1 text-right font-mono font-bold border border-indigo-300 rounded bg-white"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Quantity {selectedItemObj ? `(${selectedItemObj.uom})` : ''}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="e.g. 25"
                    value={quantity}
                    onChange={e => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Transfer Notes / Vehicle Details</label>
                <input
                  type="text"
                  placeholder="e.g. Handover via Van #KL-11-AX-9901"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl text-sm font-semibold shadow-md shadow-[#C82A2B]/25 cursor-pointer"
                >
                  Dispatch Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
