'use client';

import React, { useState, useEffect } from 'react';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Plus, Trash2, Edit2, Tags, ArrowRight, GripVertical, Search } from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatDate } from '@/lib/formatters';

interface ProductType {
  id: number;
  name: string;
  created_at?: string;
}

export default function ProductTypeManagementPage() {
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [editingType, setEditingType] = useState<ProductType | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<ProductType | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  const handleDropReorder = async (targetId: number) => {
    if (draggedId === null || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const fromIndex = productTypes.findIndex((p) => p.id === draggedId);
    const toIndex = productTypes.findIndex((p) => p.id === targetId);
    if (fromIndex === -1 || toIndex === -1) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const reordered = [...productTypes];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    const prev = productTypes;
    setProductTypes(reordered);
    setDraggedId(null);
    setDragOverId(null);
    setIsReordering(true);

    try {
      await api.put('/product-types/reorder', {
        orderedIds: reordered.map((p) => p.id),
      });
      toast.success('Category order updated');
    } catch (err: any) {
      setProductTypes(prev);
      toast.error(err?.response?.data?.error || 'Failed to save category order');
    } finally {
      setIsReordering(false);
    }
  };

  const fetchProductTypes = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/product-types');
      const enriched = res.data.map((pt: any) => ({
        ...pt,
        search_uid: `TYP-${pt.id}`,
        search_string: `${pt.name} TYP-${pt.id}`.toLowerCase()
      }));
      setProductTypes(enriched);
    } catch (err) {
      toast.error('Failed to load product types');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProductTypes();
  }, []);

  const handleSubmit = async () => {
    const trimmedName = name.trim();

    if (!trimmedName) {
      toast.error('Product type name is required');
      return;
    }

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      toast.error('Product Type name must be between 2 and 80 characters');
      return;
    }

    const payload = { name: trimmedName };
    const loadingToast = toast.loading(editingType ? 'Updating product type...' : 'Registering new product type...');

    try {
      if (editingType) {
        await api.put(`/product-types/${editingType.id}`, payload);
        toast.success('Product type updated successfully!', { id: loadingToast });
      } else {
        await api.post('/product-types', payload);
        toast.success('New product type registered!', { id: loadingToast });
      }
      setIsAdding(false);
      setEditingType(null);
      setName('');
      fetchProductTypes();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Action failed', { id: loadingToast });
    }
  };

  const startEdit = (pt: ProductType) => {
    setEditingType(pt);
    setName(pt.name);
    setIsAdding(true);
  };

  const columns: Column<ProductType>[] = [
    {
      header: 'Creation Date',
      className: 'w-[140px] whitespace-nowrap text-center',
      accessor: (pt) => (
        <p className="text-xs font-bold text-zinc-500 text-center">
          {formatDate(pt.created_at)}
        </p>
      )
    },
    {
      header: 'Product Type',
      accessor: (pt) => (
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-[#C82A2B]/5 rounded-2xl flex items-center justify-center text-[#9E1B1D] border border-[#C82A2B]/10 shadow-sm">
            <Tags size={20} />
          </div>
          <div>
            <p className="font-black text-sm tracking-tight text-zinc-900">{pt.name}</p>
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mt-0.5">UID: TYP-{pt.id}</p>
          </div>
        </div>
      )
    },
    {
      header: 'Actions',
      accessor: (pt) => (
        <div className="flex items-center gap-3">
          <Button
            onClick={() => startEdit(pt)}
            variant="none"
            className="w-10 h-10 rounded-xl bg-[#C82A2B]/10 text-[#9E1B1D] hover:bg-[#C82A2B] hover:text-white transition-all flex items-center justify-center border border-[#C82A2B]/20 p-0"
            title="Edit Product Type"
          >
            <Edit2 size={16} className="text-[#9E1B1D] shrink-0" />
          </Button>
          <Button
            onClick={() => setDeleteCandidate(pt)}
            variant="none"
            className="w-10 h-10 rounded-xl bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center border border-red-200 p-0"
            title="Delete Product Type"
          >
            <Trash2 size={16} className="text-red-500 shrink-0" />
          </Button>
        </div>
      )
    }
  ];

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    try {
      await api.delete(`/product-types/${deleteCandidate.id}`);
      toast.success('Product type removed');
      fetchProductTypes();
    } catch (err) {
      toast.error('Unable to delete: Product type may be linked to existing products');
    } finally {
      setDeleteCandidate(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative">
          <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">Product Types</h1>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#9E1B1D] mt-1 opacity-70">Master definitions for specification catalog</p>
        </div>

        {!isAdding ? (
          <Button
            onClick={() => setIsAdding(true)}
            className="h-14 px-8 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-[1.25rem] font-black uppercase tracking-[0.15em] text-[11px] shadow-xl shadow-[#C82A2B]/25 gap-2 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus size={18} strokeWidth={3} />
            Add New Type
          </Button>
        ) : (
          <Button
            variant="secondary"
            onClick={() => { setIsAdding(false); setEditingType(null); setName(''); }}
            className="h-14 px-8 rounded-[1.25rem] font-black uppercase tracking-[0.15em] text-[11px] cursor-pointer"
          >
            Cancel Entry
          </Button>
        )}
      </div>

      {isAdding ? (
        <Card className="max-w-3xl mx-auto p-10 border border-zinc-200 shadow-2xl shadow-zinc-900/5 rounded-[3rem] animate-in slide-in-from-top-10 duration-500">
          <div className="space-y-8">
            <div className="flex items-center gap-4 border-b border-zinc-100 pb-6">
              <div className="w-14 h-14 bg-zinc-900 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-zinc-900/20">
                <Tags size={24} />
              </div>
              <div>
                <h3 className="text-2xl font-black italic text-zinc-900 tracking-tight">
                  {editingType ? 'Modify Product Type' : 'Define New Product Type'}
                </h3>
                <p className="text-[10px] font-black uppercase tracking-widest text-[#9E1B1D] opacity-60">Specification Categories Definition</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">Product Type Name</label>
                <Input
                  placeholder="e.g. Shirt, Blazer, Trousers, Skirt"
                  value={name}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.length <= 80) {
                      setName(val);
                    }
                  }}
                  maxLength={50}
                  className="h-14 rounded-2xl border-zinc-200 focus:border-[#C82A2B] focus:ring-4 focus:ring-[#C82A2B]/10 transition-all"
                />
              </div>
            </div>

            <Button
              onClick={handleSubmit}
              className="w-full h-20 rounded-[2rem] bg-[#C82A2B] hover:bg-[#A81D1E] text-white font-black italic text-xl shadow-2xl shadow-[#C82A2B]/25 flex items-center justify-center gap-4 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {editingType ? 'Commit Changes' : 'Initialize Product Type'}
              <ArrowRight />
            </Button>
          </div>
        </Card>
      ) : (
        <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm p-6 animate-in fade-in duration-500">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search categories..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 transition-all"
              />
            </div>
            <div className="flex items-center gap-3 text-xs text-gray-500">
              {searchQuery.trim() ? (
                <span>Clear search to drag and reorder categories</span>
              ) : (
                <span>Drag rows by the handle to set dropdown &amp; filter order</span>
              )}
              {isReordering && (
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-medium border border-amber-200">
                  Saving order...
                </span>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-gray-400">Loading product categories...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    <th className="py-3 px-3 w-16">#</th>
                    <th className="py-3 px-4">Category / Fabric Type</th>
                    <th className="py-3 px-4 text-center">Creation Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {productTypes
                    .filter((pt) => {
                      const q = searchQuery.trim().toLowerCase();
                      if (!q) return true;
                      return pt.name.toLowerCase().includes(q);
                    })
                    .map((pt, idx) => {
                      const canDrag = !searchQuery.trim() && !isReordering;
                      const isDragging = draggedId === pt.id;
                      const isDragOver = dragOverId === pt.id && draggedId !== pt.id;
                      return (
                        <tr
                          key={pt.id}
                          draggable={canDrag}
                          onDragStart={() => {
                            if (!canDrag) return;
                            setDraggedId(pt.id);
                          }}
                          onDragOver={(e) => {
                            if (!canDrag) return;
                            e.preventDefault();
                            if (dragOverId !== pt.id) setDragOverId(pt.id);
                          }}
                          onDragLeave={() => {
                            if (dragOverId === pt.id) setDragOverId(null);
                          }}
                          onDrop={(e) => {
                            if (!canDrag) return;
                            e.preventDefault();
                            handleDropReorder(pt.id);
                          }}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setDragOverId(null);
                          }}
                          className={`transition-colors ${
                            isDragging
                              ? 'opacity-50 bg-gray-50'
                              : isDragOver
                                ? 'bg-blue-50/70 ring-2 ring-inset ring-blue-300'
                                : 'hover:bg-gray-50/80'
                          }`}
                        >
                          <td className="py-3.5 px-3">
                            <div
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 ${
                                canDrag ? 'cursor-grab active:cursor-grabbing hover:text-gray-700' : 'opacity-50 cursor-default'
                              }`}
                              title={canDrag ? 'Drag to reorder' : 'Clear search to reorder'}
                            >
                              <GripVertical className="w-4 h-4" />
                              <span>{idx + 1}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-[#C82A2B]/5 rounded-xl flex items-center justify-center text-[#9E1B1D] border border-[#C82A2B]/10 shrink-0">
                                <Tags size={18} />
                              </div>
                              <span className="font-black text-sm tracking-tight text-zinc-900">{pt.name}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center text-xs font-bold text-zinc-500">
                            {formatDate(pt.created_at)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => startEdit(pt)}
                                className="w-9 h-9 rounded-xl bg-[#C82A2B]/10 text-[#9E1B1D] hover:bg-[#C82A2B] hover:text-white transition-all inline-flex items-center justify-center border border-[#C82A2B]/20 cursor-pointer"
                                title="Edit Product Type"
                              >
                                <Edit2 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteCandidate(pt)}
                                className="w-9 h-9 rounded-xl bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-all inline-flex items-center justify-center border border-red-200 cursor-pointer"
                                title="Delete Product Type"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteCandidate}
        title="Remove Product Type"
        message="Permanently remove this product type? This may affect linked products if they are using this type."
        onConfirm={handleDelete}
        onCancel={() => setDeleteCandidate(null)}
        confirmLabel="Yes, Remove It"
        variant="danger"
      />
    </div>
  );
}
