'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Receipt, 
  Plus, 
  Search, 
  Edit2, 
  Trash2, 
  CheckCircle2, 
  Percent, 
  FileText, 
  Sparkles, 
  RefreshCw,
  Hash,
  X
} from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { Button } from '@/components/ui/Button';

interface HsnMaster {
  id: number;
  hsn_code: string;
  tax_percentage: number;
  description: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

const COMMON_TAX_SLABS = [0, 5, 12, 18, 28];

export default function HsnManagementPage() {
  const [hsnList, setHsnList] = useState<HsnMaster[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<HsnMaster | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formTax, setFormTax] = useState('5');
  const [formDesc, setFormDesc] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const fetchHsnData = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/hsn-masters');
      setHsnList(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      toast.error('Failed to load HSN codes: ' + (err.response?.data?.error || err.message));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHsnData();
  }, []);

  const openAddModal = () => {
    setEditingItem(null);
    setFormCode('');
    setFormTax('5');
    setFormDesc('');
    setFormActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: HsnMaster) => {
    setEditingItem(item);
    setFormCode(item.hsn_code);
    setFormTax(String(item.tax_percentage));
    setFormDesc(item.description);
    setFormActive(item.is_active !== false);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formCode.trim();
    const taxNum = parseFloat(formTax);
    const cleanDesc = formDesc.trim();

    if (!cleanCode) {
      toast.error('Please enter an HSN code.');
      return;
    }
    if (isNaN(taxNum) || taxNum < 0) {
      toast.error('Please enter a valid tax percentage.');
      return;
    }
    if (!cleanDesc) {
      toast.error('Please enter a description for this HSN code.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingItem) {
        const res = await api.put(`/hsn-masters/${editingItem.id}`, {
          hsn_code: cleanCode,
          tax_percentage: taxNum,
          description: cleanDesc,
          is_active: formActive
        });
        toast.success(`HSN code ${cleanCode} updated successfully.`);
        setHsnList(prev => prev.map(item => item.id === editingItem.id ? res.data : item));
      } else {
        const res = await api.post('/hsn-masters', {
          hsn_code: cleanCode,
          tax_percentage: taxNum,
          description: cleanDesc,
          is_active: formActive
        });
        toast.success(`HSN code ${cleanCode} added successfully.`);
        setHsnList(prev => [res.data, ...prev]);
      }
      closeModal();
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || 'Operation failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: HsnMaster) => {
    if (!confirm(`Are you sure you want to delete HSN Code "${item.hsn_code}"?`)) return;
    try {
      await api.delete(`/hsn-masters/${item.id}`);
      toast.success(`HSN Code ${item.hsn_code} deleted.`);
      setHsnList(prev => prev.filter(h => h.id !== item.id));
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || 'Failed to delete HSN code');
    }
  };

  const filteredList = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return hsnList;
    return hsnList.filter(
      h => h.hsn_code.toLowerCase().includes(term) || h.description.toLowerCase().includes(term)
    );
  }, [hsnList, searchTerm]);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <DashboardHeader
        title="HSN & Tax Management"
        subtitle="Manage Harmonized System of Nomenclature (HSN) codes, GST tax rates, and classifications for readymades, fabrics, and accessories."
        icon={Receipt}
        badge="Accounts & Taxation"
        onRefresh={fetchHsnData}
      />

      {/* Action & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-3xl border border-zinc-200 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by HSN code or description..."
            className="w-full h-11 pl-11 pr-4 bg-zinc-50 border border-zinc-200 rounded-2xl text-xs font-bold outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B] text-zinc-900"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <Button
            onClick={openAddModal}
            className="h-11 px-6 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-md shadow-[#C82A2B]/20 flex items-center gap-2 cursor-pointer"
          >
            <Plus size={16} strokeWidth={3} /> Add HSN Code
          </Button>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-zinc-50">
              <tr className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-black uppercase text-zinc-500 tracking-wider">
                <th className="p-4 w-16 text-center">SL No</th>
                <th className="p-4 w-36">HSN Code</th>
                <th className="p-4 w-32 text-center">GST Tax Rate</th>
                <th className="p-4">Description / Classification</th>
                <th className="p-4 w-28 text-center">Status</th>
                <th className="p-4 w-28 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-bold text-zinc-700">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-zinc-400">
                    <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-[#C82A2B]" />
                    <p className="font-bold text-xs">Loading HSN records...</p>
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-zinc-400">
                    <Hash size={32} className="mx-auto mb-2 opacity-30" />
                    <p className="font-bold text-sm text-zinc-600">No HSN codes found</p>
                    <p className="text-[11px] font-medium text-zinc-400 mt-1">
                      {searchTerm ? 'Try a different search term.' : 'Click "+ Add HSN Code" to configure your first code.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredList.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="p-4 text-center text-zinc-400 font-bold text-xs">{idx + 1}</td>
                    <td className="p-4">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-50 text-[#C82A2B] border border-red-200/80 rounded-xl font-mono font-black text-xs">
                        <Hash size={12} /> {item.hsn_code}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className={`inline-block px-3 py-1 rounded-full font-black text-[10px] uppercase tracking-wider ${
                        item.tax_percentage === 0
                          ? 'bg-zinc-100 text-zinc-600'
                          : item.tax_percentage <= 5
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : item.tax_percentage <= 12
                          ? 'bg-sky-50 text-sky-700 border border-sky-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {item.tax_percentage}% GST
                      </span>
                    </td>
                    <td className="p-4 text-zinc-800 font-semibold text-xs leading-relaxed">
                      {item.description}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                        item.is_active !== false
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-zinc-100 text-zinc-400'
                      }`}>
                        {item.is_active !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="w-8 h-8 rounded-lg bg-zinc-50 text-zinc-600 hover:bg-[#C82A2B] hover:text-white border border-zinc-200 flex items-center justify-center transition-all cursor-pointer"
                          title="Edit HSN"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="w-8 h-8 rounded-lg bg-zinc-50 text-red-500 hover:bg-red-500 hover:text-white border border-zinc-200 flex items-center justify-center transition-all cursor-pointer"
                          title="Delete HSN"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit HSN Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-zinc-200 relative">
            <button
              type="button"
              onClick={closeModal}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-zinc-100 text-zinc-400 hover:text-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-2xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center font-black">
                <Receipt size={20} />
              </div>
              <div>
                <h3 className="text-base font-black text-zinc-900">
                  {editingItem ? 'Edit HSN Code' : 'Add New HSN Code'}
                </h3>
                <p className="text-[11px] font-bold text-zinc-400">
                  Enter the HSN code and its applicable GST tax slab.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  HSN Code *
                </label>
                <input
                  type="text"
                  required
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="e.g. 6205"
                  maxLength={10}
                  className="w-full h-11 px-4 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  Applicable GST Tax Rate (%) *
                </label>
                <div className="flex gap-2 mb-2">
                  {COMMON_TAX_SLABS.map(slab => (
                    <button
                      key={slab}
                      type="button"
                      onClick={() => setFormTax(String(slab))}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        parseFloat(formTax) === slab
                          ? 'bg-[#C82A2B] text-white shadow-sm'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                      }`}
                    >
                      {slab}%
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    required
                    value={formTax}
                    onChange={(e) => setFormTax(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full h-11 px-4 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400">%</span>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  Description / Classification *
                </label>
                <textarea
                  required
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="e.g. Men's or boys' shirts of cotton or blended fabrics"
                  className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="hsn-active"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="rounded text-[#C82A2B] focus:ring-[#C82A2B] h-4 w-4"
                />
                <label htmlFor="hsn-active" className="text-xs font-bold text-zinc-700 cursor-pointer">
                  Active (available for selection in products and quotations)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 rounded-xl border border-zinc-200 text-xs font-black uppercase tracking-wider text-zinc-500 hover:bg-zinc-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md shadow-[#C82A2B]/20 disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add HSN'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
