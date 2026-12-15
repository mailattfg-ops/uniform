'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate } from '@/lib/formatters';
import { Select } from '@/components/ui/Select';
import { RackSlotPicker, RackSlotValue, formatRackSlot } from '@/components/inventory/RackSlotPicker';
import {
  Move,
  Building2,
  Search,
  RefreshCw,
  ArrowRight,
  Layers,
  History,
  Grid3X3,
  CheckSquare,
  Square,
} from 'lucide-react';

interface Branch {
  id: number;
  code: string;
  name: string;
  tier?: string;
}

interface BatchItem {
  id: number;
  branch_id: number;
  item_type: string;
  item_id: string;
  item_name: string;
  batch_no: string;
  lump_no: string;
  pack_mode: string;
  uom: string;
  initial_qty: number;
  remaining_qty: number;
  rack_no?: number | null;
  rack_section?: string | null;
  rack_layer?: number | null;
  rack_slot?: string | null;
  status: string;
}

const LAYER_LABELS: Record<number, string> = {
  1: '1 (Top)',
  2: '2 (Mid)',
  3: '3 (Low)',
};

export default function MoveRackPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [activeTab, setActiveTab] = useState<'move' | 'map' | 'history'>('move');
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [slotFilter, setSlotFilter] = useState('');

  // Selection & Destination Rack
  const [selectedMoveQtys, setSelectedMoveQtys] = useState<Record<number, string>>({});
  const [destRack, setDestRack] = useState<RackSlotValue>({
    rack_no: '1',
    rack_section: 'A',
    rack_layer: '1',
  });
  const [moveNotes, setMoveNotes] = useState('');
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const u = JSON.parse(storedUser);
        setCurrentUser(u);
        if (u.branchId) setSelectedBranchId(String(u.branchId));
      } catch {}
    }
  }, []);

  const isAdmin =
    !currentUser?.branchId ||
    ['admin', 'super admin', 'superadmin'].includes(String(currentUser?.role || '').toLowerCase());

  useEffect(() => {
    api
      .get('/branches')
      .then((res) => {
        const list: Branch[] = res.data || [];
        setBranches(list);
        if (list.length > 0 && !currentUser?.branchId) {
          setSelectedBranchId((prev) => prev || String(list[0].id));
        }
      })
      .catch(() => toast.error('Failed to load branches'));
  }, [currentUser]);

  const fetchData = useCallback(async () => {
    if (!selectedBranchId) return;
    setLoading(true);
    try {
      const [batRes, movRes] = await Promise.allSettled([
        api.get('/grns/branch-batches', { params: { branch_id: selectedBranchId } }),
        api.get('/branches/rack-movements', { params: { branch_id: selectedBranchId } }),
      ]);
      if (batRes.status === 'fulfilled') {
        setBatches((batRes.value.data || []).filter((b: BatchItem) => Number(b.remaining_qty || 0) > 0));
      }
      if (movRes.status === 'fulfilled') setMovements(movRes.value.data || []);
    } catch {
      toast.error('Failed to load rack stock');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const uniqueSlots = useMemo(() => {
    const s = new Set<string>();
    batches.forEach((b) => {
      if (b.rack_slot) s.add(b.rack_slot);
    });
    return Array.from(s).sort();
  }, [batches]);

  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      if (slotFilter === 'UNASSIGNED' && b.rack_slot) return false;
      if (slotFilter && slotFilter !== 'ALL' && slotFilter !== 'UNASSIGNED' && b.rack_slot !== slotFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          (b.item_name || '').toLowerCase().includes(q) ||
          (b.batch_no || '').toLowerCase().includes(q) ||
          (b.lump_no || '').toLowerCase().includes(q) ||
          (b.rack_slot || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [batches, slotFilter, search]);

  // Group for Visual Rack Map: Rack -> Section -> Layer
  const rackMapGroups = useMemo(() => {
    const racks = new Map<number, Map<string, Map<number, BatchItem[]>>>();
    for (const b of batches) {
      if (!b.rack_no || !b.rack_section || !b.rack_layer) continue;
      if (!racks.has(b.rack_no)) racks.set(b.rack_no, new Map());
      const secMap = racks.get(b.rack_no)!;
      if (!secMap.has(b.rack_section)) secMap.set(b.rack_section, new Map());
      const layMap = secMap.get(b.rack_section)!;
      if (!layMap.has(b.rack_layer)) layMap.set(b.rack_layer, []);
      layMap.get(b.rack_layer)!.push(b);
    }
    return Array.from(racks.entries()).sort((a, b) => a[0] - b[0]);
  }, [batches]);

  const selectedIds = Object.keys(selectedMoveQtys).map(Number);
  const destSlotCode = formatRackSlot(destRack);

  const handleMoveSelected = async () => {
    if (selectedIds.length === 0) return toast.error('Select at least one lump/unit to move.');
    if (!destSlotCode) {
      return toast.error('Select valid destination Rack (>0), Section (A-Z), and Layer (1/2/3).');
    }

    const moves = selectedIds
      .map((id) => ({
        batch_id: id,
        move_qty: parseFloat(selectedMoveQtys[id] || '0') || undefined,
        to_rack_no: Number(destRack.rack_no),
        to_rack_section: destRack.rack_section,
        to_rack_layer: Number(destRack.rack_layer),
        notes: moveNotes.trim() || undefined,
      }));

    setMoving(true);
    try {
      const res = await api.post('/branches/rack-move', {
        branch_id: Number(selectedBranchId),
        moves,
      });
      toast.success(`Moved ${res.data?.moved_count || moves.length} unit(s) to Rack Slot ${destSlotCode}`);
      setSelectedMoveQtys({});
      setMoveNotes('');
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to move rack items');
    } finally {
      setMoving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-red-50 text-[#C82A2B] border border-red-200/80">
            <Move className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Move Rack Items</h1>
            <p className="text-sm text-slate-500">
              Manage warehouse storage slots (<strong>Rack &gt; Section &gt; Layer</strong>, e.g. <span className="font-mono">1A1</span>, <span className="font-mono">3B2</span>) across HQ &amp; branches.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin ? (
            <div className="min-w-[220px]">
              <Select
                value={selectedBranchId}
                onChange={(e) => {
                  setSelectedBranchId(e.target.value);
                  setSelectedMoveQtys({});
                }}
              >
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-800">
              <Building2 className="w-4 h-4 text-[#C82A2B]" />
              {currentUser?.branchName || 'My Branch'}
            </div>
          )}

          <button
            onClick={fetchData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs w-fit">
        {[
          { id: 'move', label: 'Move Stock Between Racks', icon: Layers },
          { id: 'map', label: 'Visual Rack Map', icon: Grid3X3 },
          { id: 'history', label: `Movement History (${movements.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'move' && (
        <div className="space-y-4">
          {/* Destination Action Bar */}
          <div className="bg-red-50/60 border border-red-200/80 p-4 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-wider text-[#C82A2B]">
                Destination Slot (Rack &gt; Section &gt; Layer)
              </p>
              <RackSlotPicker value={destRack} onChange={setDestRack} />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={moveNotes}
                onChange={(e) => setMoveNotes(e.target.value)}
                placeholder="Optional move note..."
                className="px-3 py-2 text-xs border border-red-200 rounded-xl bg-white w-56 focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
              />
              <button
                type="button"
                disabled={moving || selectedIds.length === 0 || !destSlotCode}
                onClick={handleMoveSelected}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider shadow-sm disabled:opacity-40 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                Move {selectedIds.length} Item(s) to {destSlotCode || 'Slot'}
              </button>
            </div>
          </div>

          {/* Search & Slot Filter */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by item name, batch #, lump # (e.g. INV-101/01), or slot (e.g. 1A1)..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <Select value={slotFilter} onChange={(e) => setSlotFilter(e.target.value)}>
              <option value="ALL">All Rack Slots</option>
              <option value="UNASSIGNED">Unassigned Only</option>
              {uniqueSlots.map((sl) => (
                <option key={sl} value={sl}>
                  Slot {sl}
                </option>
              ))}
            </Select>
          </div>

          {/* Batches Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left w-10">Pick</th>
                    <th className="px-4 py-3 text-left">Current Slot</th>
                    <th className="px-4 py-3 text-left">Lump / Unit No</th>
                    <th className="px-4 py-3 text-left">Item</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Move Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBatches.map((b) => {
                    const isChecked = selectedMoveQtys[b.id] !== undefined;
                    return (
                      <tr key={b.id} className={isChecked ? 'bg-red-50/40' : 'hover:bg-slate-50/70'}>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedMoveQtys((prev) => {
                                const next = { ...prev };
                                if (next[b.id] !== undefined) delete next[b.id];
                                else next[b.id] = String(b.remaining_qty);
                                return next;
                              })
                            }
                            className="text-[#C82A2B] accent-[#C82A2B] cursor-pointer"
                          >
                            {isChecked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-slate-400" />}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          {b.rack_slot ? (
                            <span className="font-mono text-xs font-black px-2 py-0.5 rounded-md bg-red-50 text-[#C82A2B] border border-red-200">
                              {b.rack_slot}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                          {b.lump_no}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{b.item_name}</div>
                          <div className="text-xs text-slate-500 capitalize">
                            {b.item_type} · Batch: {b.batch_no}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                          {b.remaining_qty} {b.uom}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isChecked ? (
                            <input
                              type="number"
                              min="0.01"
                              max={b.remaining_qty}
                              step="0.01"
                              value={selectedMoveQtys[b.id]}
                              onChange={(e) =>
                                setSelectedMoveQtys((prev) => ({
                                  ...prev,
                                  [b.id]: e.target.value,
                                }))
                              }
                              className="w-24 px-2 py-1 text-right font-mono text-xs font-bold border border-red-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
                            />
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredBatches.length === 0 && !loading && (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                        No active batch units found in this branch.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'map' && (
        <div className="space-y-4">
          {rackMapGroups.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-sm text-slate-400">
              No stock units are assigned to rack slots in this branch yet.
            </div>
          ) : (
            rackMapGroups.map(([rackNo, secMap]) => (
              <div key={rackNo} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
                <h3 className="text-base font-black text-slate-900">Rack {rackNo}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from(secMap.entries())
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(([sec, layMap]) => (
                      <div key={sec} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                        <div className="text-xs font-black uppercase tracking-wider text-slate-600">
                          Section {sec}
                        </div>
                        {[1, 2, 3].map((layer) => {
                          const slotItems = layMap.get(layer) || [];
                          const slotCode = `${rackNo}${sec}${layer}`;
                          return (
                            <div key={layer} className="bg-white rounded-lg border border-slate-200 p-2.5 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-xs font-black text-[#C82A2B]">{slotCode}</span>
                                <span className="text-[10px] font-semibold text-slate-400">
                                  Layer {LAYER_LABELS[layer]}
                                </span>
                              </div>
                              {slotItems.length === 0 ? (
                                <p className="text-[11px] text-slate-400 italic">Empty</p>
                              ) : (
                                <div className="space-y-1">
                                  {slotItems.map((it) => (
                                    <div key={it.id} className="flex justify-between text-[11px] text-slate-700">
                                      <span className="truncate pr-2">
                                        <span className="font-mono font-bold">{it.lump_no}</span> · {it.item_name}
                                      </span>
                                      <span className="font-mono font-bold shrink-0">
                                        {it.remaining_qty} {it.uom}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-left">Item &amp; Lump</th>
                  <th className="px-4 py-3 text-left">From Slot</th>
                  <th className="px-4 py-3 text-left">To Slot</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-left">Moved By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(m.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{m.item_name}</div>
                      <div className="font-mono text-xs text-slate-500">{m.lump_no}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-600">
                      {m.from_slot || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-black text-[#C82A2B]">{m.to_slot}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      {m.quantity} {m.uom}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{m.moved_by_name || 'Staff'}</td>
                  </tr>
                ))}
                {movements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                      No rack movements recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
