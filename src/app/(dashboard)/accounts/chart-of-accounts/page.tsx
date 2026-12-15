'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate, formatCurrency } from '@/lib/formatters';
import { Select } from '@/components/ui/Select';
import {
  BookOpen,
  Plus,
  Search,
  RefreshCw,
  Lock,
  Edit2,
  FileSpreadsheet,
  X,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Trash2,
} from 'lucide-react';

interface AccountHead {
  id: number;
  code: string;
  name: string;
  statement_type: 'PL' | 'BS';
  primary_category: 'Income' | 'Expense' | 'Asset' | 'Liability';
  account_group: string;
  zoho_account_type: string;
  normal_balance: 'DEBIT' | 'CREDIT';
  parent_id: number | null;
  is_group: boolean;
  is_system: boolean;
  is_active: boolean;
  opening_balance: number;
  opening_balance_type: 'DEBIT' | 'CREDIT';
  description?: string | null;
  debit_total: number;
  credit_total: number;
  balance: number;
}

export default function ChartOfAccountsPage() {
  const [heads, setHeads] = useState<AccountHead[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [statementFilter, setStatementFilter] = useState<'ALL' | 'PL' | 'BS'>('ALL');
  const [search, setSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<number, boolean>>({});

  // New / Edit Account Head modal
  const [showHeadModal, setShowHeadModal] = useState(false);
  const [editingHead, setEditingHead] = useState<AccountHead | null>(null);
  const [parentId, setParentId] = useState<string>('');
  const [headName, setHeadName] = useState('');
  const [headCode, setHeadCode] = useState('');
  const [openingBal, setOpeningBal] = useState('0');
  const [openingType, setOpeningType] = useState<'DEBIT' | 'CREDIT'>('DEBIT');
  const [headDesc, setHeadDesc] = useState('');
  const [savingHead, setSavingHead] = useState(false);

  // Manual Journal modal
  const [showJournalModal, setShowJournalModal] = useState(false);
  const [jTitle, setJTitle] = useState('');
  const [jDate, setJDate] = useState(new Date().toISOString().slice(0, 10));
  const [jRef, setJRef] = useState('');
  const [jNotes, setJNotes] = useState('');
  const [jLines, setJLines] = useState<
    Array<{ account_head_id: string; description: string; contact: string; debit: string; credit: string }>
  >([
    { account_head_id: '', description: '', contact: '', debit: '', credit: '' },
    { account_head_id: '', description: '', contact: '', debit: '', credit: '' },
  ]);
  const [postingJournal, setPostingJournal] = useState(false);

  // Ledger Drawer
  const [ledgerData, setLedgerData] = useState<any | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);

  useEffect(() => {
    api.get('/branches').then((r) => setBranches(r.data || [])).catch(() => {});
  }, []);

  const fetchHeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/accounts/heads', {
        params: { branch_id: selectedBranchId !== 'all' ? selectedBranchId : undefined },
      });
      setHeads(res.data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load Chart of Accounts');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    fetchHeads();
  }, [fetchHeads]);

  const groupHeads = useMemo(() => heads.filter((h) => h.is_group), [heads]);
  const ledgerSelectableHeads = useMemo(() => heads.filter((h) => !h.is_group && h.is_active), [heads]);

  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groupHeads
      .filter((g) => statementFilter === 'ALL' || g.statement_type === statementFilter)
      .map((g) => {
        const children = heads.filter((h) => h.parent_id === g.id);
        const matchingChildren = q
          ? children.filter(
              (c) =>
                c.name.toLowerCase().includes(q) ||
                c.code.toLowerCase().includes(q) ||
                c.account_group.toLowerCase().includes(q)
            )
          : children;
        const groupMatches =
          !q ||
          g.name.toLowerCase().includes(q) ||
          g.code.toLowerCase().includes(q) ||
          matchingChildren.length > 0;
        const groupBalance =
          Number(g.balance || 0) + children.reduce((s, c) => s + Number(c.balance || 0), 0);
        return {
          group: g,
          children: matchingChildren,
          groupBalance,
          visible: groupMatches,
        };
      })
      .filter((x) => x.visible);
  }, [groupHeads, heads, statementFilter, search]);

  const openNewHeadModal = (presetParentId?: number) => {
    setEditingHead(null);
    const defaultParent = presetParentId
      ? groupHeads.find((g) => g.id === presetParentId)
      : groupHeads[0];
    setParentId(defaultParent ? String(defaultParent.id) : '');
    setHeadName('');
    setHeadCode('');
    setOpeningBal('0');
    setOpeningType(defaultParent?.normal_balance || 'DEBIT');
    setHeadDesc('');
    setShowHeadModal(true);
  };

  const openEditHeadModal = (h: AccountHead) => {
    setEditingHead(h);
    setParentId(h.parent_id ? String(h.parent_id) : '');
    setHeadName(h.name);
    setHeadCode(h.code);
    setOpeningBal(String(h.opening_balance || 0));
    setOpeningType(h.opening_balance_type || h.normal_balance);
    setHeadDesc(h.description || '');
    setShowHeadModal(true);
  };

  const handleSaveHead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headName.trim()) return toast.error('Account Name is required.');
    setSavingHead(true);
    try {
      if (editingHead) {
        await api.put(`/accounts/heads/${editingHead.id}`, {
          name: headName.trim(),
          code: headCode.trim() || undefined,
          opening_balance: parseFloat(openingBal || '0') || 0,
          opening_balance_type: openingType,
          description: headDesc.trim() || null,
        });
        toast.success('Account Head updated');
      } else {
        if (!parentId) return toast.error('Please select a Parent Account Group.');
        await api.post('/accounts/heads', {
          parent_id: Number(parentId),
          name: headName.trim(),
          code: headCode.trim() || undefined,
          opening_balance: parseFloat(openingBal || '0') || 0,
          opening_balance_type: openingType,
          description: headDesc.trim() || null,
        });
        toast.success('Account Head created');
      }
      setShowHeadModal(false);
      fetchHeads();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save Account Head');
    } finally {
      setSavingHead(false);
    }
  };

  const openLedger = async (h: AccountHead) => {
    setLoadingLedger(true);
    setLedgerData({ account: h, entries: [] });
    try {
      const res = await api.get(`/accounts/heads/${h.id}/ledger`, {
        params: { branch_id: selectedBranchId !== 'all' ? selectedBranchId : undefined },
      });
      setLedgerData(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load ledger');
    } finally {
      setLoadingLedger(false);
    }
  };

  const journalDr = jLines.reduce((s, l) => s + (parseFloat(l.debit || '0') || 0), 0);
  const journalCr = jLines.reduce((s, l) => s + (parseFloat(l.credit || '0') || 0), 0);
  const isJournalBalanced = journalDr > 0 && Math.abs(journalDr - journalCr) <= 0.01;

  const handlePostJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jTitle.trim()) return toast.error('Journal title is required.');
    if (!isJournalBalanced) return toast.error('Total Debit must equal Total Credit.');

    const cleanLines = jLines
      .filter((l) => l.account_head_id && ((parseFloat(l.debit || '0') || 0) > 0 || (parseFloat(l.credit || '0') || 0) > 0))
      .map((l) => ({
        account_head_id: Number(l.account_head_id),
        description: l.description.trim() || jTitle.trim(),
        contact: l.contact.trim() || null,
        debit: parseFloat(l.debit || '0') || 0,
        credit: parseFloat(l.credit || '0') || 0,
      }));

    if (cleanLines.length < 2) return toast.error('Enter at least 1 Debit and 1 Credit line.');

    setPostingJournal(true);
    try {
      await api.post('/accounts/journals', {
        branch_id: selectedBranchId !== 'all' ? Number(selectedBranchId) : null,
        date: jDate,
        title: jTitle.trim(),
        reference_no: jRef.trim() || null,
        notes: jNotes.trim() || null,
        lines: cleanLines,
      });
      toast.success('Manual Journal posted!');
      setShowJournalModal(false);
      setJTitle('');
      setJRef('');
      setJNotes('');
      setJLines([
        { account_head_id: '', description: '', contact: '', debit: '', credit: '' },
        { account_head_id: '', description: '', contact: '', debit: '', credit: '' },
      ]);
      fetchHeads();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to post journal');
    } finally {
      setPostingJournal(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Chart of Accounts</h1>
            <p className="text-sm text-slate-500">
              Zoho-style Account Heads structured under Profit &amp; Loss A/c and Balance Sheet groups.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={fetchHeads}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setShowJournalModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Manual Journal
          </button>
          <button
            onClick={() => openNewHeadModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#C82A2B] hover:bg-[#A81D1E] rounded-xl shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Account Head
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'ALL', label: 'All Accounts' },
            { id: 'PL', label: 'Profit & Loss A/c' },
            { id: 'BS', label: 'Balance Sheet' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setStatementFilter(t.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                statementFilter === t.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search account code or name..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="w-48">
            <Select value={selectedBranchId} onChange={(e) => setSelectedBranchId(e.target.value)}>
              <option value="all">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} ({b.code})
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Grouped Tree Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
              <tr>
                <th className="px-4 py-3 text-left">Account Name</th>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-4 py-3 text-left">Zoho Type</th>
                <th className="px-4 py-3 text-left">Statement</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleGroups.map(({ group, children, groupBalance }) => {
                const isCollapsed = Boolean(collapsedGroups[group.id]);
                return (
                  <React.Fragment key={group.id}>
                    <tr className="bg-slate-50/80 font-bold text-slate-900">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedGroups((p) => ({ ...p, [group.id]: !p[group.id] }))
                            }
                            className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                          >
                            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                          <span>{group.name}</span>
                          <Lock className="w-3 h-3 text-slate-400" />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{group.code}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{group.zoho_account_type}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            group.statement_type === 'PL'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          }`}
                        >
                          {group.statement_type === 'PL' ? 'Profit & Loss' : 'Balance Sheet'} · {group.primary_category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-black">
                        {formatCurrency(Math.abs(groupBalance))}{' '}
                        <span className="text-[10px] text-slate-400">
                          {groupBalance >= 0 ? (group.normal_balance === 'CREDIT' ? 'Cr' : 'Dr') : (group.normal_balance === 'CREDIT' ? 'Dr' : 'Cr')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openNewHeadModal(group.id)}
                          className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                        >
                          + Sub-Account
                        </button>
                      </td>
                    </tr>

                    {!isCollapsed &&
                      children.map((ch) => (
                        <tr
                          key={ch.id}
                          onClick={() => openLedger(ch)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="px-4 py-2.5 pl-11">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-slate-800">{ch.name}</span>
                              {ch.is_system && <Lock className="w-3 h-3 text-slate-300" />}
                              {!ch.is_active && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                  Inactive
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{ch.code}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500">{ch.zoho_account_type}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-400">{ch.account_group}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(Math.abs(ch.balance))}{' '}
                            <span className="text-[10px] font-normal text-slate-400">
                              {ch.balance >= 0 ? (ch.normal_balance === 'CREDIT' ? 'Cr' : 'Dr') : (ch.normal_balance === 'CREDIT' ? 'Dr' : 'Cr')}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => openLedger(ch)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                            >
                              Ledger <ArrowUpRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditHeadModal(ch)}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* New / Edit Account Head Modal */}
      {showHeadModal && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingHead ? 'Edit Account Head' : 'New Account Head'}
              </h3>
              <button onClick={() => setShowHeadModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveHead} className="space-y-3.5">
              {!editingHead && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Account Group (Parent) *
                  </label>
                  <Select
                    value={parentId}
                    onChange={(e) => {
                      setParentId(e.target.value);
                      const grp = groupHeads.find((g) => String(g.id) === e.target.value);
                      if (grp) setOpeningType(grp.normal_balance);
                    }}
                  >
                    {groupHeads.map((g) => (
                      <option key={g.id} value={String(g.id)}>
                        {g.statement_type === 'PL' ? 'P&L' : 'BS'} · {g.name} ({g.zoho_account_type})
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Account Name *</label>
                  <input
                    type="text"
                    required
                    value={headName}
                    onChange={(e) => setHeadName(e.target.value)}
                    placeholder="e.g. HDFC Current A/c"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Code (Opt)</label>
                  <input
                    type="text"
                    disabled={editingHead?.is_system}
                    value={headCode}
                    onChange={(e) => setHeadCode(e.target.value)}
                    placeholder="Auto"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Balance</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingBal}
                    onChange={(e) => setOpeningBal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Balance Type</label>
                  <Select value={openingType} onChange={(e) => setOpeningType(e.target.value as any)}>
                    <option value="DEBIT">Debit (Dr)</option>
                    <option value="CREDIT">Credit (Cr)</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                <input
                  type="text"
                  value={headDesc}
                  onChange={(e) => setHeadDesc(e.target.value)}
                  placeholder="Optional notes..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowHeadModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingHead}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#C82A2B] hover:bg-[#A81D1E] rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {savingHead ? 'Saving...' : 'Save Account Head'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Journal Modal */}
      {showJournalModal && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-4 md:p-6">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl space-y-4 my-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">New Manual Journal Entry</h3>
              <button onClick={() => setShowJournalModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePostJournal} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Title / Narration *</label>
                  <input
                    type="text"
                    required
                    value={jTitle}
                    onChange={(e) => setJTitle(e.target.value)}
                    placeholder="e.g. Monthly Showroom Rent"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={jDate}
                    onChange={(e) => setJDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Reference #</label>
                  <input
                    type="text"
                    value={jRef}
                    onChange={(e) => setJRef(e.target.value)}
                    placeholder="Cheque / UTR / Voucher #"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="px-3 py-2 text-left">Account Head *</th>
                      <th className="px-3 py-2 text-left">Description</th>
                      <th className="px-3 py-2 text-right">Debit (₹)</th>
                      <th className="px-3 py-2 text-right">Credit (₹)</th>
                      <th className="px-2 py-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {jLines.map((ln, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 w-64">
                          <Select
                            value={ln.account_head_id}
                            onChange={(e) => {
                              const next = [...jLines];
                              next[idx] = { ...next[idx], account_head_id: e.target.value };
                              setJLines(next);
                            }}
                          >
                            <option value="">-- Select Account Head --</option>
                            {ledgerSelectableHeads.map((h) => (
                              <option key={h.id} value={String(h.id)}>
                                [{h.code}] {h.name} ({h.account_group})
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={ln.description}
                            onChange={(e) => {
                              const next = [...jLines];
                              next[idx] = { ...next[idx], description: e.target.value };
                              setJLines(next);
                            }}
                            placeholder="Line note..."
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="px-3 py-2 w-28">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={ln.debit}
                            onChange={(e) => {
                              const next = [...jLines];
                              next[idx] = { ...next[idx], debit: e.target.value, credit: e.target.value ? '' : next[idx].credit };
                              setJLines(next);
                            }}
                            className="w-full px-2 py-1.5 text-right font-mono border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="px-3 py-2 w-28">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={ln.credit}
                            onChange={(e) => {
                              const next = [...jLines];
                              next[idx] = { ...next[idx], credit: e.target.value, debit: e.target.value ? '' : next[idx].debit };
                              setJLines(next);
                            }}
                            className="w-full px-2 py-1.5 text-right font-mono border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="px-2 py-2 text-center">
                          {jLines.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setJLines(jLines.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setJLines([...jLines, { account_head_id: '', description: '', contact: '', debit: '', credit: '' }])
                  }
                  className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  + Add Line
                </button>
                <div className="text-xs font-mono space-x-4">
                  <span>Debit: <strong>{formatCurrency(journalDr)}</strong></span>
                  <span>Credit: <strong>{formatCurrency(journalCr)}</strong></span>
                  <span className={isJournalBalanced ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                    {isJournalBalanced ? 'Balanced' : `Diff: ${formatCurrency(Math.abs(journalDr - journalCr))}`}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowJournalModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={postingJournal || !isJournalBalanced}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#C82A2B] hover:bg-[#A81D1E] rounded-xl cursor-pointer disabled:opacity-40"
                >
                  {postingJournal ? 'Posting...' : 'Post Journal Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account Ledger Slide-Over Drawer */}
      {ledgerData && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex justify-end" onClick={() => setLedgerData(null)}>
          <div className="bg-white w-full max-w-3xl h-full shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  [{ledgerData.account?.code}] {ledgerData.account?.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {ledgerData.account?.account_group} · Opening:{' '}
                  {formatCurrency(ledgerData.opening_balance || 0)} {ledgerData.opening_balance_type}
                </p>
              </div>
              <button onClick={() => setLedgerData(null)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingLedger ? (
                <p className="text-center text-sm text-slate-400 py-12">Loading ledger transactions...</p>
              ) : (ledgerData.entries || []).length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-12">No transactions posted to this account yet.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Journal / Ref</th>
                      <th className="px-3 py-2 text-left">Description</th>
                      <th className="px-3 py-2 text-right">Debit</th>
                      <th className="px-3 py-2 text-right">Credit</th>
                      <th className="px-3 py-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(ledgerData.entries || []).map((en: any) => (
                      <tr key={en.id}>
                        <td className="px-3 py-2.5 text-slate-500">{formatDate(en.date)}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-bold text-indigo-700">{en.journal_no}</div>
                          <div className="text-[10px] text-slate-400">{en.source_type}{en.reference_no ? ` · ${en.reference_no}` : ''}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          <div>{en.description || en.title}</div>
                          {en.contact && <div className="text-[10px] text-slate-400">{en.contact}</div>}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">{en.debit > 0 ? formatCurrency(en.debit) : '—'}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{en.credit > 0 ? formatCurrency(en.credit) : '—'}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                          {formatCurrency(Math.abs(en.running_balance))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
