'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Building2, MapPin, Plus, Edit2, Trash2, Search, X, Check, Loader2, GripVertical } from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

interface BranchItem {
  id: number;
  code: string;
  name: string;
  tier?: string;
  address?: string;
  contact_number?: string;
  email?: string;
}

interface ZoneItem {
  id: number;
  name: string;
  branch_id: number | null;
  description?: string;
  branches?: { id: number; name: string; code: string };
}

interface BranchZoneManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
  initialTab?: 'branches' | 'zones';
}

export const BranchZoneManagementModal: React.FC<BranchZoneManagementModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  initialTab = 'branches',
}) => {
  const [activeTab, setActiveTab] = useState<'branches' | 'zones'>(initialTab);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [zones, setZones] = useState<ZoneItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Branch form state
  const [editingBranch, setEditingBranch] = useState<BranchItem | null>(null);
  const [bName, setBName] = useState('');
  const [bCode, setBCode] = useState('');
  const [bTier, setBTier] = useState('Branch');
  const [bPhone, setBPhone] = useState('');
  const [bAddress, setBAddress] = useState('');

  // Zone form state
  const [editingZone, setEditingZone] = useState<ZoneItem | null>(null);
  const [zName, setZName] = useState('');
  const [zBranchId, setZBranchId] = useState('');
  const [zDesc, setZDesc] = useState('');
  const [deleteZoneCandidate, setDeleteZoneCandidate] = useState<ZoneItem | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [resB, resZ] = await Promise.all([
        api.get('/branches'),
        api.get('/zones').catch(() => ({ data: [] })),
      ]);
      const bList = Array.isArray(resB.data) ? resB.data : [];
      setBranches(bList);
      setZones(Array.isArray(resZ.data) ? resZ.data : []);
      if (!zBranchId && bList.length > 0) {
        setZBranchId(String(bList[0].id));
      }
    } catch {
      toast.error('Failed to load branches & zones');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setSearchQuery('');
      resetBranchForm();
      resetZoneForm();
      fetchData();
    }
  }, [isOpen, initialTab]);

  const resetBranchForm = () => {
    setEditingBranch(null);
    setBName('');
    setBCode('');
    setBTier('Branch');
    setBPhone('');
    setBAddress('');
  };

  const resetZoneForm = () => {
    setEditingZone(null);
    setZName('');
    setZDesc('');
  };

  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter(
      (b) =>
        (b.name || '').toLowerCase().includes(q) ||
        (b.code || '').toLowerCase().includes(q) ||
        (b.tier || '').toLowerCase().includes(q) ||
        (b.address || '').toLowerCase().includes(q)
    );
  }, [branches, searchQuery]);

  const filteredZones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return zones;
    return zones.filter(
      (z) =>
        (z.name || '').toLowerCase().includes(q) ||
        (z.description || '').toLowerCase().includes(q) ||
        (z.branches?.name || '').toLowerCase().includes(q)
    );
  }, [zones, searchQuery]);

  const notifyDropdowns = () => {
    onSaved?.();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('branches-zones-updated'));
    }
  };

  const handleDropBranch = async (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx || searchQuery.trim()) {
      setDragIdx(null);
      setDragOverIdx(null);
      return;
    }
    const prev = branches;
    const next = [...branches];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setBranches(next);
    setDragIdx(null);
    setDragOverIdx(null);
    try {
      await api.put('/branches/reorder', { ordered_ids: next.map((b) => b.id) });
      notifyDropdowns();
    } catch (err: any) {
      setBranches(prev);
      toast.error(err.response?.data?.error || 'Failed to save branch order');
    }
  };

  const handleDropZone = async (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx || searchQuery.trim()) {
      setDragIdx(null);
      setDragOverIdx(null);
      return;
    }
    const prev = zones;
    const next = [...zones];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setZones(next);
    setDragIdx(null);
    setDragOverIdx(null);
    try {
      await api.put('/zones/reorder', { ordered_ids: next.map((z) => z.id) });
      notifyDropdowns();
    } catch (err: any) {
      setZones(prev);
      toast.error(err.response?.data?.error || 'Failed to save zone order');
    }
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim()) {
      toast.error('Branch name is required');
      return;
    }
    setIsSaving(true);
    const loadingToast = toast.loading(editingBranch ? 'Updating branch...' : 'Creating branch...');
    try {
      const payload = {
        name: bName.trim(),
        code: bCode.trim() || undefined,
        tier: bTier,
        contact_number: bPhone.trim() || undefined,
        address: bAddress.trim() || undefined,
      };
      if (editingBranch) {
        await api.put(`/branches/${editingBranch.id}`, payload);
        toast.success('Branch updated!', { id: loadingToast });
      } else {
        await api.post('/branches', payload);
        toast.success('Branch created!', { id: loadingToast });
      }
      resetBranchForm();
      await fetchData();
      notifyDropdowns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save branch', { id: loadingToast });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zName.trim()) {
      toast.error('Zone name is required');
      return;
    }
    if (!zBranchId) {
      toast.error('Please select a branch for this zone');
      return;
    }
    setIsSaving(true);
    const loadingToast = toast.loading(editingZone ? 'Updating zone...' : 'Creating zone...');
    try {
      const payload = {
        name: zName.trim(),
        branch_id: Number(zBranchId),
        description: zDesc.trim() || undefined,
      };
      if (editingZone) {
        await api.put(`/zones/${editingZone.id}`, payload);
        toast.success('Zone updated!', { id: loadingToast });
      } else {
        await api.post('/zones', payload);
        toast.success('Zone created!', { id: loadingToast });
      }
      resetZoneForm();
      await fetchData();
      notifyDropdowns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save zone', { id: loadingToast });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteZone = async () => {
    if (!deleteZoneCandidate) return;
    const loadingToast = toast.loading('Deleting zone...');
    try {
      await api.delete(`/zones/${deleteZoneCandidate.id}`);
      toast.success('Zone removed', { id: loadingToast });
      setDeleteZoneCandidate(null);
      if (editingZone?.id === deleteZoneCandidate.id) resetZoneForm();
      await fetchData();
      notifyDropdowns();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete zone', { id: loadingToast });
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm animate-in fade-in duration-150">
        <div
          className="bg-white rounded-[2rem] border border-zinc-200 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/60 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FFF1F1] border border-[#C82A2B]/20 text-[#C82A2B] flex items-center justify-center">
                <Building2 size={18} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="text-base font-black text-zinc-900 tracking-tight">
                  Branch &amp; Zone Management
                </h2>
                <p className="text-[11px] font-semibold text-zinc-500">
                  Manage branches and regional sales zones without leaving this page
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>

          {/* Tabs */}
          <div className="px-6 pt-3 pb-2 border-b border-zinc-100 flex items-center gap-2 shrink-0 bg-white">
            <button
              type="button"
              onClick={() => {
                setActiveTab('branches');
                setSearchQuery('');
              }}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'branches'
                  ? 'bg-[#C82A2B] text-white shadow-sm'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70'
              }`}
            >
              <Building2 size={13} />
              Branches ({branches.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('zones');
                setSearchQuery('');
              }}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'zones'
                  ? 'bg-[#C82A2B] text-white shadow-sm'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70'
              }`}
            >
              <MapPin size={13} />
              Zones ({zones.length})
            </button>
          </div>

          {/* Add / Edit Form */}
          {activeTab === 'branches' ? (
            <form
              onSubmit={handleSaveBranch}
              className="px-6 py-4 border-b border-zinc-100 bg-white shrink-0 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  {editingBranch ? `Editing Branch: ${editingBranch.name}` : 'Add New Branch'}
                </span>
                {editingBranch && (
                  <button
                    type="button"
                    onClick={resetBranchForm}
                    className="text-[11px] font-bold text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <Input
                    label="Branch Name *"
                    placeholder="e.g. Calicut Showroom"
                    value={bName}
                    onChange={(e) => setBName(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Code"
                    placeholder="BR-02"
                    value={bCode}
                    onChange={(e) => setBCode(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Select
                    label="Tier"
                    value={bTier}
                    onChange={(val) => setBTier(String(val))}
                    options={[
                      { label: 'Branch', value: 'Branch' },
                      { label: 'Corporate', value: 'Corporate' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Contact Phone"
                    placeholder="+91..."
                    value={bPhone}
                    onChange={(e) => setBPhone(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-9">
                  <Input
                    label="Address"
                    placeholder="Street, City, State..."
                    value={bAddress}
                    onChange={(e) => setBAddress(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button
                    type="submit"
                    disabled={isSaving}
                    className="w-full h-11 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl font-black text-xs uppercase tracking-wider gap-1.5 cursor-pointer"
                  >
                    {isSaving ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : editingBranch ? (
                      <Check size={14} />
                    ) : (
                      <Plus size={14} />
                    )}
                    {editingBranch ? 'Update' : 'Add Branch'}
                  </Button>
                </div>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleSaveZone}
              className="px-6 py-4 border-b border-zinc-100 bg-white shrink-0 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  {editingZone ? `Editing Zone: ${editingZone.name}` : 'Add New Zone'}
                </span>
                {editingZone && (
                  <button
                    type="button"
                    onClick={resetZoneForm}
                    className="text-[11px] font-bold text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <Input
                    label="Zone Name *"
                    placeholder="e.g. Kozhikode North"
                    value={zName}
                    onChange={(e) => setZName(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Select
                    label="Branch *"
                    value={zBranchId}
                    onChange={(val) => setZBranchId(String(val))}
                    options={branches.map((b) => ({
                      label: `${b.name}${b.code ? ` (${b.code})` : ''}`,
                      value: String(b.id),
                    }))}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    label="Description"
                    placeholder="Optional coverage notes"
                    value={zDesc}
                    onChange={(e) => setZDesc(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-12 flex justify-end">
                  <Button
                    type="submit"
                    disabled={isSaving}
                    className="h-10 px-6 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl font-black text-xs uppercase tracking-wider gap-1.5 cursor-pointer"
                  >
                    {isSaving ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : editingZone ? (
                      <Check size={14} />
                    ) : (
                      <Plus size={14} />
                    )}
                    {editingZone ? 'Update Zone' : 'Add Zone'}
                  </Button>
                </div>
              </div>
            </form>
          )}

          {/* Search */}
          <div className="px-6 pt-3 pb-2 shrink-0">
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'branches'
                    ? 'Search branches by name, code, tier, or address...'
                    : 'Search zones by name, branch, or description...'
                }
                className="w-full h-9 pl-9 pr-8 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 placeholder:text-zinc-400 outline-none focus:border-[#C82A2B] focus:bg-white transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* List */}
          <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-4 space-y-2">
            {isLoading ? (
              <div className="py-10 flex items-center justify-center text-zinc-400 gap-2 text-xs font-bold">
                <Loader2 size={16} className="animate-spin" /> Loading...
              </div>
            ) : activeTab === 'branches' ? (
              filteredBranches.length === 0 ? (
                <div className="py-10 text-center text-xs font-semibold text-zinc-400">
                  No matching branches found.
                </div>
              ) : (
                filteredBranches.map((b, idx) => {
                  const canDrag = !searchQuery.trim() && !isSaving;
                  return (
                  <div
                    key={b.id}
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) return;
                      setDragIdx(idx);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (!canDrag || dragIdx === null) return;
                      e.preventDefault();
                      if (dragOverIdx !== idx) setDragOverIdx(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverIdx === idx) setDragOverIdx(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropBranch(idx);
                    }}
                    onDragEnd={() => {
                      setDragIdx(null);
                      setDragOverIdx(null);
                    }}
                    className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border transition-all ${
                      dragOverIdx === idx && dragIdx !== idx
                        ? 'border-[#C82A2B] bg-rose-50/70 ring-2 ring-[#C82A2B]/20'
                        : dragIdx === idx
                          ? 'opacity-50 border-dashed border-zinc-300 bg-zinc-100'
                          : editingBranch?.id === b.id
                            ? 'border-[#C82A2B]/40 bg-[#FFF1F1]/50'
                            : 'border-zinc-100 bg-zinc-50/50 hover:bg-white hover:border-zinc-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {canDrag && (
                        <span
                          className="text-zinc-300 hover:text-zinc-600 cursor-grab active:cursor-grabbing shrink-0"
                          title="Drag to reorder"
                        >
                          <GripVertical size={15} />
                        </span>
                      )}
                      <span className="w-6 h-6 rounded-lg bg-zinc-100 border border-zinc-200 text-[10px] font-black text-zinc-600 flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-zinc-900 truncate">{b.name}</span>
                          {b.code && (
                            <span className="text-[10px] font-mono font-bold text-zinc-500 bg-zinc-100 px-1.5 py-0.5 rounded">
                              {b.code}
                            </span>
                          )}
                          {b.tier && (
                            <span className="text-[10px] font-bold uppercase text-[#9E1B1D] bg-[#FFF1F1] px-1.5 py-0.5 rounded">
                              {b.tier}
                            </span>
                          )}
                        </div>
                        {(b.address || b.contact_number) && (
                          <p className="text-[11px] font-semibold text-zinc-500 truncate mt-0.5">
                            {[b.address, b.contact_number].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBranch(b);
                          setBName(b.name || '');
                          setBCode(b.code || '');
                          setBTier(b.tier || 'Branch');
                          setBPhone(b.contact_number || '');
                          setBAddress(b.address || '');
                        }}
                        className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900 transition-colors cursor-pointer shrink-0"
                        title="Edit branch"
                      >
                        <Edit2 size={13} />
                      </button>
                    </div>
                  </div>
                  );
                })
              )
            ) : filteredZones.length === 0 ? (
              <div className="py-10 text-center text-xs font-semibold text-zinc-400">
                No matching zones found.
              </div>
            ) : (
              filteredZones.map((z, idx) => {
                const canDrag = !searchQuery.trim() && !isSaving;
                const branchName =
                  z.branches?.name ||
                  branches.find((b) => Number(b.id) === Number(z.branch_id))?.name ||
                  'Unassigned Branch';
                return (
                  <div
                    key={z.id}
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) return;
                      setDragIdx(idx);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (!canDrag || dragIdx === null) return;
                      e.preventDefault();
                      if (dragOverIdx !== idx) setDragOverIdx(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverIdx === idx) setDragOverIdx(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropZone(idx);
                    }}
                    onDragEnd={() => {
                      setDragIdx(null);
                      setDragOverIdx(null);
                    }}
                    className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border transition-all ${
                      dragOverIdx === idx && dragIdx !== idx
                        ? 'border-[#C82A2B] bg-rose-50/70 ring-2 ring-[#C82A2B]/20'
                        : dragIdx === idx
                          ? 'opacity-50 border-dashed border-zinc-300 bg-zinc-100'
                          : editingZone?.id === z.id
                            ? 'border-[#C82A2B]/40 bg-[#FFF1F1]/50'
                            : 'border-zinc-100 bg-zinc-50/50 hover:bg-white hover:border-zinc-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {canDrag && (
                        <span
                          className="text-zinc-300 hover:text-zinc-600 cursor-grab active:cursor-grabbing shrink-0"
                          title="Drag to reorder"
                        >
                          <GripVertical size={15} />
                        </span>
                      )}
                      <span className="w-6 h-6 rounded-lg bg-zinc-100 border border-zinc-200 text-[10px] font-black text-zinc-600 flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-zinc-900 truncate">{z.name}</span>
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                            {branchName}
                          </span>
                        </div>
                        {z.description && (
                          <p className="text-[11px] font-semibold text-zinc-500 truncate mt-0.5">
                            {z.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingZone(z);
                          setZName(z.name || '');
                          setZBranchId(z.branch_id ? String(z.branch_id) : '');
                          setZDesc(z.description || '');
                        }}
                        className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900 transition-colors cursor-pointer"
                        title="Edit zone"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteZoneCandidate(z)}
                        className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-red-50 hover:border-red-200 text-zinc-500 hover:text-red-600 transition-colors cursor-pointer"
                        title="Delete zone"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-3.5 border-t border-zinc-100 bg-zinc-50/70 flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-9 px-5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Close
            </Button>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteZoneCandidate)}
        onCancel={() => setDeleteZoneCandidate(null)}
        onConfirm={handleDeleteZone}
        title="Delete Zone"
        message={`Are you sure you want to delete zone "${deleteZoneCandidate?.name}"?`}
        confirmLabel="Delete"
        variant="danger"
      />
    </>
  );
};
