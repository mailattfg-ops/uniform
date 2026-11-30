'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Search, X, Hash, Percent, Check, Loader2, Receipt } from 'lucide-react';
import api from '@/lib/api';

export interface HsnItem {
  id?: number;
  hsn_code: string;
  tax_percentage: number;
  description: string;
  is_active?: boolean;
}

interface HsnSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (item: HsnItem) => void;
  currentHsn?: string;
}

export function HsnSelectorModal({
  isOpen,
  onClose,
  onSelect,
  currentHsn = '',
}: HsnSelectorModalProps) {
  const [hsnList, setHsnList] = useState<HsnItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setIsLoading(true);
    api.get('/hsn-masters', { params: { active_only: true } })
      .then((res) => {
        setHsnList(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        console.warn('Failed to load HSN codes in modal:', err.message);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isOpen]);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return hsnList;
    return hsnList.filter(
      (h) => h.hsn_code.toLowerCase().includes(term) || h.description.toLowerCase().includes(term)
    );
  }, [hsnList, searchTerm]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-2xl rounded-3xl p-6 shadow-2xl border border-zinc-200 flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center font-black">
              <Receipt size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-zinc-900">Select HSN Code</h3>
              <p className="text-[11px] font-bold text-zinc-400">
                Choose an HSN classification to apply standard GST tax percentage.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-100 text-zinc-400 hover:text-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search Bar */}
        <div className="py-4">
          <div className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by HSN code or description (e.g. 6205, shirt, cotton)..."
              className="w-full h-11 pl-11 pr-4 bg-zinc-50 border border-zinc-200 rounded-2xl text-xs font-bold outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B] text-zinc-900"
            />
          </div>
        </div>

        {/* Table / List */}
        <div className="flex-1 overflow-y-auto border border-zinc-100 rounded-2xl custom-scrollbar">
          {isLoading ? (
            <div className="p-12 text-center text-zinc-400">
              <Loader2 size={24} className="animate-spin mx-auto mb-2 text-[#C82A2B]" />
              <p className="font-bold text-xs">Loading HSN codes...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-zinc-400">
              <Hash size={32} className="mx-auto mb-2 opacity-30" />
              <p className="font-bold text-sm text-zinc-600">No matching HSN codes</p>
              <p className="text-[11px] font-medium text-zinc-400 mt-1">Try another search keyword.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-zinc-50/90 backdrop-blur z-10 border-b border-zinc-200 text-[10px] font-black uppercase text-zinc-500 tracking-wider">
                <tr>
                  <th className="p-3 w-32">HSN Code</th>
                  <th className="p-3 w-28 text-center">GST Rate</th>
                  <th className="p-3">Description</th>
                  <th className="p-3 w-24 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 font-bold text-zinc-700">
                {filtered.map((item) => {
                  const isSelected = String(item.hsn_code) === String(currentHsn);
                  return (
                    <tr
                      key={item.id || item.hsn_code}
                      onClick={() => {
                        onSelect(item);
                        onClose();
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-red-50/80 hover:bg-red-100/70' : 'hover:bg-zinc-50/80'
                      }`}
                    >
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white border border-red-200 text-[#C82A2B] rounded-lg font-mono font-black text-xs">
                          <Hash size={11} /> {item.hsn_code}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full font-black text-[10px] ${
                          item.tax_percentage <= 5
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : item.tax_percentage <= 12
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {item.tax_percentage}%
                        </span>
                      </td>
                      <td className="p-3 text-zinc-800 font-medium text-xs leading-snug">
                        {item.description}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect(item);
                            onClose();
                          }}
                          className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[#C82A2B] text-white shadow-sm'
                              : 'bg-zinc-100 hover:bg-[#C82A2B] text-zinc-700 hover:text-white'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-zinc-100 mt-4 text-[11px] text-zinc-400 font-bold">
          <span>{filtered.length} HSN codes available</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50 uppercase text-[10px] font-black tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Reusable input with [ 🔍 ] button that opens HSN Selector Modal
 */
export function HsnInputField({
  value = '',
  onChange,
  onSelectHsn,
  placeholder = 'e.g. 6205',
  className = '',
  inputClassName = '',
  disabled = false,
}: {
  value?: string;
  onChange?: (val: string) => void;
  onSelectHsn?: (item: HsnItem) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(false);

  const handleSelect = (item: HsnItem) => {
    if (onChange) onChange(item.hsn_code);
    if (onSelectHsn) onSelectHsn(item);
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        type="text"
        disabled={disabled}
        value={value}
        onChange={(e) => onChange && onChange(e.target.value.replace(/[^0-9]/g, ''))}
        placeholder={placeholder}
        className={`w-full h-11 pl-3 pr-10 bg-white border border-zinc-200 rounded-xl text-xs font-mono font-bold text-zinc-900 outline-none focus:border-[#C82A2B] focus:ring-2 focus:ring-[#C82A2B]/20 ${inputClassName}`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setModalOpen(true)}
        className="absolute right-1.5 w-8 h-8 rounded-lg bg-red-50 hover:bg-[#C82A2B] text-[#C82A2B] hover:text-white flex items-center justify-center transition-all cursor-pointer shadow-sm"
        title="Search & Select HSN Code"
      >
        <Search size={14} />
      </button>

      <HsnSelectorModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSelect={handleSelect}
        currentHsn={value}
      />
    </div>
  );
}
