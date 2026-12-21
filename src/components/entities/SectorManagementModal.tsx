'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Globe, Plus, Edit2, Trash2, Search, X, Check, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

interface Industry {
  id: number;
  name: string;
  type?: string;
  created_at?: string;
}

interface SectorManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const SectorManagementModal: React.FC<SectorManagementModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [editingSector, setEditingSector] = useState<Industry | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [deleteCandidate, setDeleteCandidate] = useState<Industry | null>(null);

  const fetchIndustries = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/industries');
      setIndustries(Array.isArray(res.data) ? res.data : []);
    } catch {
      toast.error('Failed to load industry sectors');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchIndustries();
      setSearchQuery('');
      setEditingSector(null);
      setName('');
      setType('');
    }
  }, [isOpen]);

  const filteredIndustries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return industries;
    return industries.filter(
      (ind) =>
        (ind.name || '').toLowerCase().includes(q) ||
        (ind.type || '').toLowerCase().includes(q) ||
        `sec-${ind.id}`.includes(q)
    );
  }, [industries, searchQuery]);

  const resetForm = () => {
    setEditingSector(null);
    setName('');
    setType('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedType = type.trim();

    if (!trimmedName) {
      toast.error('Sector name is required');
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > 50) {
      toast.error('Sector Name must be between 2 and 50 characters');
      return;
    }
    if (trimmedType && trimmedType.length > 50) {
      toast.error('Industry Type must be at most 50 characters');
      return;
    }

    setIsSaving(true);
    const payload = { name: trimmedName, type: trimmedType };
    const loadingToast = toast.loading(
      editingSector ? 'Updating sector...' : 'Registering new sector...'
    );

    try {
      if (editingSector) {
        await api.put(`/industries/${editingSector.id}`, payload);
        toast.success('Sector updated successfully!', { id: loadingToast });
      } else {
        await api.post('/industries', payload);
        toast.success('New sector registered!', { id: loadingToast });
      }
      resetForm();
      await fetchIndustries();
      onSaved?.();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Action failed', { id: loadingToast });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    const loadingToast = toast.loading('Deleting sector...');
    try {
      await api.delete(`/industries/${deleteCandidate.id}`);
      toast.success('Sector removed', { id: loadingToast });
      setDeleteCandidate(null);
      if (editingSector?.id === deleteCandidate.id) {
        resetForm();
      }
      await fetchIndustries();
      onSaved?.();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Cannot delete sector', { id: loadingToast });
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm animate-in fade-in duration-150">
        <div
          className="bg-white rounded-[2rem] border border-zinc-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/60 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FFF1F1] border border-[#C82A2B]/20 text-[#C82A2B] flex items-center justify-center">
                <Globe size={18} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="text-base font-black text-zinc-900 tracking-tight">
                  Sector Management
                </h2>
                <p className="text-[11px] font-semibold text-zinc-500">
                  Add, edit, or remove customer industry sectors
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

          {/* Add / Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="px-6 py-4 border-b border-zinc-100 bg-white shrink-0 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                {editingSector ? `Editing: ${editingSector.name}` : 'Add New Sector'}
              </span>
              {editingSector && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] font-bold text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <Input
                  label="Sector Name *"
                  placeholder="e.g. Education, Healthcare"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={50}
                />
              </div>
              <div className="sm:col-span-4">
                <Input
                  label="Industry Type (Optional)"
                  placeholder="e.g. Institutional, Corporate"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  maxLength={50}
                />
              </div>
              <div className="sm:col-span-3 flex gap-2">
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="w-full h-11 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl font-black text-xs uppercase tracking-wider gap-1.5 cursor-pointer"
                >
                  {isSaving ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : editingSector ? (
                    <Check size={14} />
                  ) : (
                    <Plus size={14} />
                  )}
                  {editingSector ? 'Update' : 'Add'}
                </Button>
              </div>
            </div>
          </form>

          {/* Search & List */}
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
                placeholder="Search sectors by name, type, or ID..."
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

          <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 space-y-2">
            {isLoading ? (
              <div className="py-10 flex items-center justify-center text-zinc-400 gap-2 text-xs font-bold">
                <Loader2 size={16} className="animate-spin" /> Loading sectors...
              </div>
            ) : filteredIndustries.length === 0 ? (
              <div className="py-10 text-center text-xs font-semibold text-zinc-400">
                No matching sectors found.
              </div>
            ) : (
              filteredIndustries.map((ind) => (
                <div
                  key={ind.id}
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border transition-all ${
                    editingSector?.id === ind.id
                      ? 'border-[#C82A2B]/40 bg-[#FFF1F1]/50'
                      : 'border-zinc-100 bg-zinc-50/50 hover:bg-white hover:border-zinc-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-zinc-900 truncate">
                        {ind.name}
                      </span>
                      <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider shrink-0">
                        SEC-{ind.id}
                      </span>
                    </div>
                    {ind.type && (
                      <p className="text-[11px] font-semibold text-zinc-500 truncate mt-0.5">
                        {ind.type}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSector(ind);
                        setName(ind.name || '');
                        setType(ind.type || '');
                      }}
                      className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900 transition-colors cursor-pointer"
                      title="Edit sector"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteCandidate(ind)}
                      className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-red-50 hover:border-red-200 text-zinc-500 hover:text-red-600 transition-colors cursor-pointer"
                      title="Delete sector"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-6 py-3.5 border-t border-zinc-100 bg-zinc-50/70 flex items-center justify-end shrink-0">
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
        isOpen={Boolean(deleteCandidate)}
        onCancel={() => setDeleteCandidate(null)}
        onConfirm={handleDelete}
        title="Delete Sector"
        message={`Are you sure you want to delete "${deleteCandidate?.name}"? Customers or leads linked to this sector may be affected.`}
        confirmLabel="Delete"
        variant="danger"
      />
    </>
  );
};
