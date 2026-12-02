'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate } from '@/lib/formatters';
import {
  X,
  Search,
  ArrowLeft,
  Check,
  Users,
  Ruler,
  ShoppingBag,
  Copy,
  CheckSquare,
  Square,
  Building2,
  Briefcase,
} from 'lucide-react';

export interface PreviousSalesOrderSummary {
  order_id: number | string | null;
  order_no: string;
  quotation_id: number | string | null;
  quotation_no?: string | null;
  title: string;
  status: string;
  final_quote_value: number | string;
  items_count: number;
  created_at?: string;
}

export interface OrderMember {
  id: number | string;
  full_name: string;
  admission_no?: string | null;
  gender?: string | null;
  department_id?: number | string | null;
  department_name: string;
  designation?: string | null;
  suggested_size?: string | null;
  dynamic_data?: Record<string, any> | null;
  measurement_status?: string | null;
  recorded_at?: string | null;
  in_previous_order_subset?: boolean;
}

interface PreviousOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  orgId: string;
  orgName?: string;
  industryName?: string;
  industryId?: number | string | null;
  onCopyFullOrder: (quotationId: number | string) => Promise<void> | void;
  onFetchSelectedMembers: (payload: {
    quotation: any;
    order: any;
    selectedMembers: OrderMember[];
    selectedItemIndices: number[];
  }) => void;
}

export function PreviousOrdersModal({
  isOpen,
  onClose,
  orgId,
  orgName,
  industryName,
  industryId,
  onCopyFullOrder,
  onFetchSelectedMembers,
}: PreviousOrdersModalProps) {
  const labels = useMemo(() => {
    const indLower = (industryName || '').toLowerCase();
    const isSchool = indLower.includes('school') || String(industryId) === '1';
    const isCollege = !isSchool && (indLower.includes('college') || String(industryId) === '2');

    if (isSchool) {
      return {
        group1: 'Class / Grade',
        group1Plural: 'Classes',
        group2: 'Section / Division',
        group2Plural: 'Sections',
        person: 'Student',
        personPlural: 'Students',
        searchLabel: 'Student Name / Adm. No.',
        searchPlaceholder: 'Type student name or admission no...',
      };
    }
    if (isCollege) {
      return {
        group1: 'Department / Course',
        group1Plural: 'Departments',
        group2: 'Year / Section',
        group2Plural: 'Years / Sections',
        person: 'Student',
        personPlural: 'Students',
        searchLabel: 'Student Name / Roll No.',
        searchPlaceholder: 'Type student name or roll no...',
      };
    }
    return {
      group1: 'Department',
      group1Plural: 'Departments',
      group2: 'Designation',
      group2Plural: 'Designations',
      person: 'Staff',
      personPlural: 'Staff',
      searchLabel: 'Person Name / ID',
      searchPlaceholder: 'Type person name or ID...',
    };
  }, [industryName, industryId]);
  const [step, setStep] = useState<'orders' | 'members'>('orders');
  const [orders, setOrders] = useState<PreviousSalesOrderSummary[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');

  // Selected order -> members state
  const [activeOrderSummary, setActiveOrderSummary] = useState<PreviousSalesOrderSummary | null>(null);
  const [orderData, setOrderData] = useState<any>(null);
  const [quotationData, setQuotationData] = useState<any>(null);
  const [members, setMembers] = useState<OrderMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Cascading filters
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedDesignation, setSelectedDesignation] = useState<string>('ALL');
  const [memberSearch, setMemberSearch] = useState('');

  // Selections
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());
  const [selectedItemIndices, setSelectedItemIndices] = useState<number[]>([]);

  useEffect(() => {
    if (!isOpen || !orgId) return;
    setStep('orders');
    setOrderSearch('');
    setSelectedDept('ALL');
    setSelectedDesignation('ALL');
    setMemberSearch('');
    setSelectedMemberIds(new Set());

    const fetchOrders = async () => {
      setLoadingOrders(true);
      try {
        const res = await api.get(`/quotations/previous-sales-orders?orgId=${orgId}`);
        setOrders(res.data || []);
      } catch (err) {
        console.error('Failed to fetch previous sales orders', err);
        toast.error('Failed to load previous sales orders');
      } finally {
        setLoadingOrders(false);
      }
    };
    fetchOrders();
  }, [isOpen, orgId]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        (o.order_no || '').toLowerCase().includes(q) ||
        (o.quotation_no || '').toLowerCase().includes(q) ||
        (o.title || '').toLowerCase().includes(q)
    );
  }, [orders, orderSearch]);

  const handleOpenMembers = async (ord: PreviousSalesOrderSummary) => {
    setActiveOrderSummary(ord);
    setStep('members');
    setLoadingMembers(true);
    setSelectedDept('ALL');
    setSelectedDesignation('ALL');
    setMemberSearch('');
    setSelectedMemberIds(new Set());

    try {
      const orderKey = ord.order_id || 'quote';
      const res = await api.get(
        `/quotations/previous-sales-orders/${orderKey}/members?quotationId=${ord.quotation_id || ''}`
      );
      setOrderData(res.data?.order || null);
      setQuotationData(res.data?.quotation || null);
      const memList: OrderMember[] = res.data?.members || [];
      setMembers(memList);

      const qItems = Array.isArray(res.data?.quotation?.items) ? res.data.quotation.items : [];
      setSelectedItemIndices(qItems.map((_: any, idx: number) => idx));
    } catch (err) {
      console.error('Failed to load order staff & measurements', err);
      toast.error('Failed to load staff & measurements for this order');
      setStep('orders');
    } finally {
      setLoadingMembers(false);
    }
  };

  // Unique Departments
  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    members.forEach((m) => {
      if (m.department_name) set.add(m.department_name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [members]);

  // Designations scoped to selected Department
  const designationOptions = useMemo(() => {
    const set = new Set<string>();
    members.forEach((m) => {
      if (selectedDept !== 'ALL' && m.department_name !== selectedDept) return;
      if (m.designation && String(m.designation).trim()) {
        set.add(String(m.designation).trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [members, selectedDept]);

  // Reset designation when department changes if no longer valid
  useEffect(() => {
    if (selectedDesignation !== 'ALL' && !designationOptions.includes(selectedDesignation)) {
      setSelectedDesignation('ALL');
    }
  }, [selectedDept, designationOptions, selectedDesignation]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (selectedDept !== 'ALL' && m.department_name !== selectedDept) return false;
      if (selectedDesignation !== 'ALL' && (m.designation || '') !== selectedDesignation) return false;
      if (q) {
        const hay = `${m.full_name || ''} ${m.admission_no || ''} ${m.department_name || ''} ${m.designation || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, selectedDept, selectedDesignation, memberSearch]);

  const toggleMember = (id: string | number) => {
    const key = String(id);
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      filteredMembers.forEach((m) => next.add(String(m.id)));
      return next;
    });
  };

  const handleClearFiltered = () => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      filteredMembers.forEach((m) => next.delete(String(m.id)));
      return next;
    });
  };

  const toggleItemIndex = (idx: number) => {
    setSelectedItemIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleConfirmFetch = () => {
    const chosen = members.filter((m) => selectedMemberIds.has(String(m.id)));
    if (chosen.length === 0) {
      toast.error('Please tick at least one person to fetch measurements.');
      return;
    }
    if (selectedItemIndices.length === 0) {
      toast.error('Please select at least one product line from the sales order.');
      return;
    }
    onFetchSelectedMembers({
      quotation: quotationData,
      order: orderData,
      selectedMembers: chosen,
      selectedItemIndices,
    });
    onClose();
  };

  if (!isOpen) return null;

  const quoteItems = Array.isArray(quotationData?.items) ? quotationData.items : [];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-zinc-950/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-5xl max-h-[90vh] rounded-[2rem] shadow-2xl border border-zinc-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-zinc-50/80 border-b border-zinc-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {step === 'members' && (
              <button
                type="button"
                onClick={() => setStep('orders')}
                className="p-2 rounded-xl bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-900 cursor-pointer"
                title="Back to Previous Sales Orders"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center shrink-0">
              {step === 'orders' ? <ShoppingBag size={18} /> : <Users size={18} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-zinc-900 truncate">
                {step === 'orders'
                  ? `Previous Sales Orders${orgName ? ` — ${orgName}` : ''}`
                  : `Fetch ${labels.personPlural} & Old Measurements — ${activeOrderSummary?.order_no || ''}`}
              </h3>
              <p className="text-[11px] font-semibold text-zinc-500 truncate">
                {step === 'orders'
                  ? `Copy an entire sales order or select specific ${labels.personPlural.toLowerCase()} & their old measurements`
                  : `Filter by ${labels.group1} → ${labels.group2} → Name, tick the required ${labels.personPlural.toLowerCase()}, and fetch only their data`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border border-zinc-200 text-zinc-400 hover:text-zinc-700 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* STEP A: PREVIOUS SALES ORDERS LIST */}
        {step === 'orders' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
            <div className="relative max-w-md">
              <Search size={15} className="text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by Order No. or Title..."
                className="w-full pl-10 pr-4 py-2.5 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
              />
            </div>

            {loadingOrders ? (
              <div className="py-16 text-center text-xs font-bold text-zinc-400">
                Loading previous sales orders...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-16 text-center bg-zinc-50 rounded-2xl border border-dashed border-zinc-200">
                <ShoppingBag size={30} className="mx-auto text-zinc-300 mb-2" />
                <p className="text-xs font-bold text-zinc-700">No previous sales orders found</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Confirmed sales orders and approved quotations for this customer will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredOrders.map((ord, idx) => (
                  <div
                    key={`${ord.order_id || ord.quotation_id || idx}`}
                    className="p-4 rounded-2xl border border-zinc-200 bg-white hover:border-[#C82A2B]/50 hover:shadow-md transition-all flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="px-2.5 py-0.5 rounded-lg bg-zinc-900 text-white font-mono text-[10px] font-black">
                          {ord.order_no}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {ord.status}
                        </span>
                      </div>
                      <p className="text-sm font-black text-zinc-900 truncate">{ord.title}</p>
                      <div className="flex items-center justify-between mt-1.5 text-[11px] text-zinc-500 font-semibold">
                        <span>
                          {ord.created_at ? formatDate(ord.created_at) : '—'} · {ord.items_count} items
                        </span>
                        <span className="text-sm md:text-base font-mono font-medium tracking-tight tabular-nums text-emerald-700">
                          ₹{Number(ord.final_quote_value || 0).toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-zinc-100 flex items-center gap-2">
                      {ord.quotation_id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onCopyFullOrder(ord.quotation_id!);
                            onClose();
                          }}
                          className="flex-1 py-2 px-3 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 text-[10px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Copy size={12} />
                          Copy Full Order
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenMembers(ord)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Users size={12} />
                        Select {labels.personPlural} &amp; Sizes →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP B: DEPARTMENT -> DESIGNATION -> NAME + TICKABLE MEASUREMENTS */}
        {step === 'members' && (
          <>
            <div className="p-5 bg-zinc-50/70 border-b border-zinc-200 space-y-4">
              {/* Product Lines to Repeat */}
              {quoteItems.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block">
                    Products from {activeOrderSummary?.order_no} to include for selected {labels.personPlural.toLowerCase()}:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {quoteItems.map((it: any, idx: number) => {
                      const checked = selectedItemIndices.includes(idx);
                      const label =
                        it.product_name ||
                        it.name ||
                        it.description ||
                        it.item_name ||
                        `Item #${idx + 1}`;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => toggleItemIndex(idx)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                            checked
                              ? 'bg-[#FFF1F1] border-[#C82A2B] text-[#9E1B1D]'
                              : 'bg-white border-zinc-200 text-zinc-400'
                          }`}
                        >
                          {checked ? <CheckSquare size={13} /> : <Square size={13} />}
                          <span className="truncate max-w-[220px]">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Cascading Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[9px] font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1 mb-1">
                    <Building2 size={11} /> 1. {labels.group1}
                  </label>
                  <select
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                  >
                    <option value="ALL">All {labels.group1Plural} ({departmentOptions.length})</option>
                    {departmentOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[9px] font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1 mb-1">
                    <Briefcase size={11} /> 2. {labels.group2}
                  </label>
                  <select
                    value={selectedDesignation}
                    onChange={(e) => setSelectedDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                  >
                    <option value="ALL">All {labels.group2Plural} ({designationOptions.length})</option>
                    {designationOptions.map((des) => (
                      <option key={des} value={des}>
                        {des}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[9px] font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1 mb-1">
                    <Search size={11} /> 3. {labels.searchLabel}
                  </label>
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder={labels.searchPlaceholder}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                <div className="text-[11px] font-bold text-zinc-600">
                  Showing <span className="text-zinc-900 font-black">{filteredMembers.length}</span> {labels.personPlural.toLowerCase()} ·{' '}
                  <span className="text-[#C82A2B] font-black">{selectedMemberIds.size}</span> ticked
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    className="px-3 py-1 rounded-lg bg-white border border-zinc-200 text-[10px] font-black uppercase text-zinc-700 hover:border-[#C82A2B] cursor-pointer"
                  >
                    Tick All Filtered
                  </button>
                  <button
                    type="button"
                    onClick={handleClearFiltered}
                    className="px-3 py-1 rounded-lg bg-white border border-zinc-200 text-[10px] font-black uppercase text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    Untick Filtered
                  </button>
                </div>
              </div>
            </div>

            {/* Tickable Members & Measurements Table */}
            <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
              {loadingMembers ? (
                <div className="py-12 text-center text-xs font-bold text-zinc-400">
                  Loading staff &amp; measurements...
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="py-12 text-center bg-zinc-50 rounded-2xl border border-dashed border-zinc-200">
                  <Users size={28} className="mx-auto text-zinc-300 mb-2" />
                  <p className="text-xs font-bold text-zinc-700">No matching {labels.personPlural.toLowerCase()} found</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Try clearing the {labels.group1}, {labels.group2}, or Name filter.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-zinc-200 rounded-2xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                        <th className="py-3 px-3 w-12 text-center">Pick</th>
                        <th className="py-3 px-3">{labels.searchLabel}</th>
                        <th className="py-3 px-3">{labels.group1}</th>
                        <th className="py-3 px-3">{labels.group2}</th>
                        <th className="py-3 px-3 text-center">Size</th>
                        <th className="py-3 px-3">Old Measurements</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredMembers.map((m) => {
                        const isChecked = selectedMemberIds.has(String(m.id));
                        const measEntries = m.dynamic_data
                          ? Object.entries(m.dynamic_data).filter(
                              ([k, v]) => v !== '' && v !== null && v !== undefined && k !== 'notes'
                            )
                          : [];

                        return (
                          <tr
                            key={m.id}
                            onClick={() => toggleMember(m.id)}
                            className={`cursor-pointer transition-colors ${
                              isChecked ? 'bg-[#FFF1F1]/55' : 'hover:bg-zinc-50'
                            }`}
                          >
                            <td className="py-3 px-3 text-center">
                              <div
                                className={`w-5 h-5 mx-auto rounded-md border-2 flex items-center justify-center transition-colors ${
                                  isChecked
                                    ? 'bg-[#C82A2B] border-[#C82A2B] text-white'
                                    : 'bg-white border-zinc-300'
                                }`}
                              >
                                {isChecked && <Check size={12} strokeWidth={3} />}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-black text-zinc-900">{m.full_name}</p>
                              {m.admission_no && (
                                <span className="text-[10px] font-mono text-zinc-400">
                                  ID: {m.admission_no}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-bold text-zinc-700">
                              {m.department_name}
                            </td>
                            <td className="py-3 px-3">
                              {m.designation ? (
                                <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 font-bold text-[11px]">
                                  {m.designation}
                                </span>
                              ) : (
                                <span className="text-zinc-400 italic">—</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center">
                              {m.suggested_size ? (
                                <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-mono font-black text-[11px]">
                                  {m.suggested_size}
                                </span>
                              ) : (
                                <span className="text-zinc-400 italic">—</span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {measEntries.length > 0 ? (
                                <div className="flex flex-wrap gap-1 max-w-xs">
                                  {measEntries.slice(0, 5).map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-mono"
                                    >
                                      {k}: <strong>{String(v)}</strong>
                                    </span>
                                  ))}
                                  {measEntries.length > 5 && (
                                    <span className="text-[10px] text-zinc-400 font-bold">
                                      +{measEntries.length - 5} more
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-zinc-400 italic inline-flex items-center gap-1">
                                  <Ruler size={11} /> No measurements recorded
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-zinc-50 border-t border-zinc-200 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-zinc-600">
                <strong className="text-[#C82A2B]">{selectedMemberIds.size}</strong> {labels.person.toLowerCase()}(s) selected
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-bold text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedMemberIds.size === 0}
                  onClick={handleConfirmFetch}
                  className="px-5 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider shadow-md shadow-[#C82A2B]/20 disabled:opacity-40 cursor-pointer"
                >
                  Fetch Selected ({selectedMemberIds.size}) into Quotation
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
