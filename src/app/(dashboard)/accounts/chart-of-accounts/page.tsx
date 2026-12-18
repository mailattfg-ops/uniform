'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate, formatCurrency } from '@/lib/formatters';
import { getCurrentUserMeta } from '@/lib/branchPricing';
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
  Folder,
  FolderOpen,
  FileText,
  Trash2,
  Minus,
  Printer,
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

function JournalAccountSelector({
  value,
  onChange,
  heads,
}: {
  value: string;
  onChange: (id: string) => void;
  heads: AccountHead[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => searchInputRef.current?.focus(), 0);
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selectedHead = useMemo(
    () => heads.find((h) => String(h.id) === String(value)) || null,
    [heads, value]
  );

  const treeSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = heads.filter((h) => h.is_group);
    const leaves = heads.filter((h) => !h.is_group && h.is_active);

    const getRootGroupId = (head: AccountHead): number | null => {
      let curr: AccountHead | undefined = head;
      const visited = new Set<number>();
      while (curr && curr.parent_id && !visited.has(curr.id)) {
        visited.add(curr.id);
        const parent = heads.find((p) => p.id === curr!.parent_id);
        if (!parent) break;
        if (parent.is_group) return parent.id;
        curr = parent;
      }
      return curr?.parent_id || null;
    };

    const statements: Array<{
      id: 'PL' | 'BS';
      label: string;
      categories: AccountHead['primary_category'][];
    }> = [
      { id: 'PL', label: 'Profit & Loss A/c', categories: ['Income', 'Expense'] },
      { id: 'BS', label: 'Balance Sheet', categories: ['Asset', 'Liability'] },
    ];

    return statements
      .map((stmt) => {
        const categories = stmt.categories
          .map((cat) => {
            const catGroups = groups
              .filter((g) => g.statement_type === stmt.id && g.primary_category === cat)
              .map((grp) => {
                const grpLeaves = leaves.filter(
                  (l) => l.parent_id === grp.id || getRootGroupId(l) === grp.id
                );
                const filtered = q
                  ? grpLeaves.filter(
                      (l) =>
                        l.name.toLowerCase().includes(q) ||
                        grp.name.toLowerCase().includes(q) ||
                        cat.toLowerCase().includes(q) ||
                        stmt.label.toLowerCase().includes(q)
                    )
                  : grpLeaves;
                return { group: grp, items: filtered };
              })
              .filter((g) => g.items.length > 0);
            return { category: cat, key: `jcat:${stmt.id}:${cat}`, groups: catGroups };
          })
          .filter((c) => c.groups.length > 0);

        return { id: stmt.id, key: `jstmt:${stmt.id}`, label: stmt.label, categories };
      })
      .filter((s) => s.categories.length > 0);
  }, [heads, query]);

  const toggleKey = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs border border-slate-200 rounded-lg bg-white hover:border-slate-300 focus:outline-none focus:border-[#C82A2B] cursor-pointer"
      >
        <span className={`truncate ${selectedHead ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
          {selectedHead ? selectedHead.name : '-- Select Account Head --'}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 z-[150] w-80 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type to search account..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#C82A2B]"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
            {treeSections.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                No matching accounts found
              </div>
            ) : (
              treeSections.map((stmt) => {
                const isStmtOpen = Boolean(query.trim()) || Boolean(expandedKeys[stmt.key]);
                return (
                  <div key={stmt.key}>
                    <button
                      type="button"
                      onClick={() => toggleKey(stmt.key)}
                      className="w-full flex items-center gap-1.5 px-3 py-2 text-left text-xs font-black text-slate-900 bg-slate-100/80 hover:bg-slate-200/70 cursor-pointer"
                    >
                      {isStmtOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      )}
                      <span className="truncate">{stmt.label}</span>
                    </button>

                    {isStmtOpen &&
                      stmt.categories.map((cat) => {
                        const isCatOpen = Boolean(query.trim()) || Boolean(expandedKeys[cat.key]);
                        return (
                          <div key={cat.key} className="border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => toggleKey(cat.key)}
                              className="w-full flex items-center gap-1.5 pl-6 pr-3 py-1.5 text-left text-xs font-bold text-slate-700 bg-slate-50/70 hover:bg-slate-100 cursor-pointer"
                            >
                              {isCatOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              )}
                              <span className="truncate">{cat.category}</span>
                            </button>

                            {isCatOpen &&
                              cat.groups.map(({ group, items }) => {
                                const grpKey = `jgrp:${group.id}`;
                                const isGrpOpen = Boolean(query.trim()) || Boolean(expandedKeys[grpKey]);
                                return (
                                  <div key={grpKey} className="border-t border-slate-50">
                                    <button
                                      type="button"
                                      onClick={() => toggleKey(grpKey)}
                                      className="w-full flex items-center justify-between pl-10 pr-3 py-1.5 text-left text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 cursor-pointer"
                                    >
                                      <span className="flex items-center gap-1.5 truncate">
                                        {isGrpOpen ? (
                                          <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                                        ) : (
                                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                                        )}
                                        <span className="truncate">{group.name}</span>
                                      </span>
                                      <span className="text-[10px] text-slate-400 ml-2 shrink-0">
                                        {items.length}
                                      </span>
                                    </button>

                                    {isGrpOpen && (
                                      <div className="bg-white">
                                        {items.map((item) => {
                                          const isSelected = String(item.id) === String(value);
                                          return (
                                            <button
                                              key={item.id}
                                              type="button"
                                              onClick={() => {
                                                onChange(String(item.id));
                                                setOpen(false);
                                                setQuery('');
                                              }}
                                              className={`w-full text-left pl-14 pr-3 py-1.5 text-xs transition cursor-pointer flex items-center ${
                                                isSelected
                                                  ? 'bg-rose-50 text-[#C82A2B] font-bold'
                                                  : 'text-slate-700 hover:bg-slate-50 font-medium'
                                              }`}
                                            >
                                              <span className="truncate">{item.name}</span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        );
                      })}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ChartOfAccountsPage() {
  const [heads, setHeads] = useState<AccountHead[]>([]);
  const userMeta = useMemo(() => getCurrentUserMeta(), []);
  const isHqUser = Boolean(userMeta.isHq);
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() =>
    userMeta.isHq || !userMeta.branchId ? 'all' : String(userMeta.branchId)
  );
  const [loading, setLoading] = useState(true);
  const [statementFilter, setStatementFilter] = useState<'ALL' | 'PL' | 'BS'>('ALL');
  const [search, setSearch] = useState('');
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});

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
  const [ledgerTarget, setLedgerTarget] = useState<
    | { type: 'head'; head: AccountHead }
    | { type: 'node'; label: string; headIds: number[] }
    | null
  >(null);
  const [ledgerFromDate, setLedgerFromDate] = useState('');
  const [ledgerToDate, setLedgerToDate] = useState('');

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

  interface TreeNode {
    key: string;
    label: string;
    kind: 'statement' | 'category' | 'group' | 'account';
    normalBalance: 'DEBIT' | 'CREDIT';
    balance: number;
    head?: AccountHead;
    children: TreeNode[];
  }

  const accountTree = useMemo<TreeNode[]>(() => {
    const q = search.trim().toLowerCase();

    const buildHeadNode = (h: AccountHead): TreeNode | null => {
      const directChildren = heads.filter((c) => c.parent_id === h.id);
      const childNodes = directChildren
        .map(buildHeadNode)
        .filter((x): x is TreeNode => x !== null);

      const selfMatches = !q || h.name.toLowerCase().includes(q);
      if (q && !selfMatches && childNodes.length === 0) return null;

      const rawChildrenTotal = directChildren.reduce((s, c) => s + Number(c.balance || 0), 0);
      const totalBal = h.is_group
        ? Number(h.balance || 0) + childNodes.reduce((s, c) => s + c.balance, 0)
        : Number(h.balance || 0) + rawChildrenTotal;

      return {
        key: `head:${h.id}`,
        label: h.name,
        kind: h.is_group ? 'group' : 'account',
        normalBalance: h.normal_balance,
        balance: q && childNodes.length > 0 ? childNodes.reduce((s, c) => s + c.balance, Number(h.balance || 0)) : totalBal,
        head: h,
        children: childNodes,
      };
    };

    const statements: Array<{ id: 'PL' | 'BS'; label: string; categories: Array<{ cat: AccountHead['primary_category']; normal: 'DEBIT' | 'CREDIT' }> }> = [
      {
        id: 'PL',
        label: 'Profit & Loss A/c',
        categories: [
          { cat: 'Income', normal: 'CREDIT' },
          { cat: 'Expense', normal: 'DEBIT' },
        ],
      },
      {
        id: 'BS',
        label: 'Balance Sheet',
        categories: [
          { cat: 'Asset', normal: 'DEBIT' },
          { cat: 'Liability', normal: 'CREDIT' },
        ],
      },
    ];

    return statements
      .filter((s) => statementFilter === 'ALL' || statementFilter === s.id)
      .map((stmt): TreeNode | null => {
        const catNodes: TreeNode[] = stmt.categories
          .map(({ cat, normal }): TreeNode | null => {
            const topHeads = heads.filter(
              (h) =>
                h.statement_type === stmt.id &&
                h.primary_category === cat &&
                (!h.parent_id || !heads.some((p) => p.id === h.parent_id && p.primary_category === cat))
            );
            const children = topHeads
              .map(buildHeadNode)
              .filter((x): x is TreeNode => x !== null);
            if (children.length === 0) return null;
            const catBalance = children.reduce((s, c) => s + c.balance, 0);
            return {
              key: `cat:${stmt.id}:${cat}`,
              label: cat,
              kind: 'category',
              normalBalance: normal,
              balance: catBalance,
              children,
            };
          })
          .filter((x): x is TreeNode => x !== null);

        if (catNodes.length === 0) return null;
        const stmtNormal: 'DEBIT' | 'CREDIT' = stmt.id === 'PL' ? 'CREDIT' : 'DEBIT';
        const stmtBalance = catNodes.reduce(
          (s, c) => s + (c.normalBalance === stmtNormal ? c.balance : -c.balance),
          0
        );
        return {
          key: `stmt:${stmt.id}`,
          label: stmt.label,
          kind: 'statement',
          normalBalance: stmtNormal,
          balance: stmtBalance,
          children: catNodes,
        };
      })
      .filter((x): x is TreeNode => x !== null);
  }, [heads, statementFilter, search]);

  const toggleNode = (key: string) => {
    setCollapsedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const collapseAllNodes = () => {
    const next: Record<string, boolean> = {};
    const walk = (nodes: TreeNode[]) => {
      nodes.forEach((n) => {
        if (n.children.length > 0) {
          next[n.key] = true;
          walk(n.children);
        }
      });
    };
    walk(accountTree);
    setCollapsedNodes(next);
  };

  const expandAllNodes = () => setCollapsedNodes({});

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

  const fetchLedgerForTarget = async (
    target:
      | { type: 'head'; head: AccountHead }
      | { type: 'node'; label: string; headIds: number[] },
    fromDate: string,
    toDate: string
  ) => {
    setLoadingLedger(true);
    try {
      const params: Record<string, string | undefined> = {
        branch_id: selectedBranchId !== 'all' ? selectedBranchId : undefined,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      };
      if (target.type === 'head') {
        const res = await api.get(`/accounts/heads/${target.head.id}/ledger`, { params });
        setLedgerData(res.data);
      } else {
        const res = await api.get('/accounts/ledger', {
          params: {
            ...params,
            head_ids: target.headIds.join(','),
            label: target.label,
          },
        });
        setLedgerData(res.data);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load ledger');
    } finally {
      setLoadingLedger(false);
    }
  };

  const openLedger = async (h: AccountHead) => {
    const target = { type: 'head' as const, head: h };
    setLedgerTarget(target);
    setLedgerFromDate('');
    setLedgerToDate('');
    setLedgerData({ account: h, entries: [] });
    await fetchLedgerForTarget(target, '', '');
  };

  const collectLeafHeadIds = (node: TreeNode): number[] => {
    if (node.kind === 'account' && node.head) return [node.head.id];
    const ids: number[] = [];
    node.children.forEach((c) => ids.push(...collectLeafHeadIds(c)));
    return Array.from(new Set(ids));
  };

  const openNodeLedger = async (node: TreeNode) => {
    const headIds = collectLeafHeadIds(node);
    const target = { type: 'node' as const, label: node.label, headIds };
    setLedgerTarget(target);
    setLedgerFromDate('');
    setLedgerToDate('');
    setLedgerData({
      account: { name: node.label, code: `${headIds.length} Accounts`, account_group: 'Aggregate Ledger' },
      is_aggregate: true,
      entries: [],
    });
    await fetchLedgerForTarget(target, '', '');
  };

  const handlePrintLedger = () => {
    if (!ledgerData) return;
    const printWin = window.open('', '_blank', 'width=960,height=720');
    if (!printWin) {
      toast.error('Please allow popups to print the ledger.');
      return;
    }

    const branchLabel =
      selectedBranchId === 'all'
        ? 'HQ Consolidated (All Branches)'
        : branches.find((b) => String(b.id) === String(selectedBranchId))?.name || 'Branch';
    const dateRangeLabel =
      ledgerFromDate || ledgerToDate
        ? `${ledgerFromDate ? formatDate(ledgerFromDate) : 'Start'} to ${ledgerToDate ? formatDate(ledgerToDate) : 'Today'}`
        : 'All Dates';

    const openBal = Number(ledgerData.opening_balance || 0);
    const openType = ledgerData.opening_balance_type === 'CREDIT' ? 'Cr' : 'Dr';
    const closeBal = Number(ledgerData.closing_balance ?? openBal);
    const closeType = ledgerData.closing_balance_type === 'CREDIT' ? 'Cr' : 'Dr';
    const totalDr = Number(ledgerData.total_debit || 0);
    const totalCr = Number(ledgerData.total_credit || 0);
    const isAgg = Boolean(ledgerData.is_aggregate);

    const rowsHtml = (ledgerData.entries || [])
      .map(
        (en: any) => `
        <tr>
          <td>${formatDate(en.date)}</td>
          <td><strong>${en.journal_no || ''}</strong><div class="sub">${en.source_type || ''}${en.reference_no ? ` · ${en.reference_no}` : ''}</div></td>
          ${isAgg ? `<td>${en.account_name || ''}</td>` : ''}
          <td>${en.description || en.title || ''}${en.contact ? `<div class="sub">${en.contact}</div>` : ''}</td>
          <td class="num">${en.debit > 0 ? formatCurrency(en.debit) : '—'}</td>
          <td class="num">${en.credit > 0 ? formatCurrency(en.credit) : '—'}</td>
          <td class="num"><strong>${formatCurrency(Math.abs(en.running_balance || 0))} ${en.running_type === 'CREDIT' ? 'Cr' : 'Dr'}</strong></td>
        </tr>
      `
      )
      .join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Ledger - ${ledgerData.account?.name || 'Account'}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
          .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          .brand { font-size: 18px; font-weight: 800; color: #C82A2B; }
          .title { font-size: 16px; font-weight: 700; margin-top: 4px; }
          .meta { font-size: 11px; color: #475569; text-align: right; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 8px; text-align: left; vertical-align: top; }
          th { background: #f8fafc; font-size: 10px; text-transform: uppercase; color: #475569; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; }
          .num { text-align: right; font-family: monospace; white-space: nowrap; }
          .sub { font-size: 10px; color: #64748b; }
          .open-row { background: #f8fafc; font-weight: 700; }
          .close-row { background: #f1f5f9; font-weight: 800; border-top: 2px solid #94a3b8; }
          @media print { body { margin: 12px; } }
        </style>
      </head>
      <body>
        <div class="hdr">
          <div>
            <div class="brand">FORMA APPARELS</div>
            <div class="title">${ledgerData.account?.name || 'Account Ledger'}</div>
            <div class="sub">${ledgerData.account?.account_group || ''} ${ledgerData.account?.code ? `(${ledgerData.account.code})` : ''}</div>
          </div>
          <div class="meta">
            <div><strong>Branch:</strong> ${branchLabel}</div>
            <div><strong>Period:</strong> ${dateRangeLabel}</div>
            <div><strong>Printed:</strong> ${new Date().toLocaleDateString('en-IN')}</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Journal / Ref</th>
              ${isAgg ? '<th>Account</th>' : ''}
              <th>Description</th>
              <th class="num">Debit</th>
              <th class="num">Credit</th>
              <th class="num">Balance</th>
            </tr>
          </thead>
          <tbody>
            <tr class="open-row">
              <td>${ledgerFromDate ? formatDate(ledgerFromDate) : '—'}</td>
              <td colspan="${isAgg ? 3 : 2}">Opening Balance ${ledgerFromDate ? '(Brought Forward)' : ''}</td>
              <td class="num">${openType === 'Dr' ? formatCurrency(openBal) : '—'}</td>
              <td class="num">${openType === 'Cr' ? formatCurrency(openBal) : '—'}</td>
              <td class="num">${formatCurrency(openBal)} ${openType}</td>
            </tr>
            ${rowsHtml || `<tr><td colspan="${isAgg ? 7 : 6}" style="text-align:center;color:#94a3b8;padding:18px;">No transactions in selected period.</td></tr>`}
            <tr class="close-row">
              <td colspan="${isAgg ? 4 : 3}">Period Totals & Closing Balance</td>
              <td class="num">${formatCurrency(totalDr)}</td>
              <td class="num">${formatCurrency(totalCr)}</td>
              <td class="num">${formatCurrency(closeBal)} ${closeType}</td>
            </tr>
          </tbody>
        </table>
      </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 250);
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
              Hierarchical tree of Account Heads structured under Profit &amp; Loss A/c and Balance Sheet.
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
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={expandAllNodes}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={collapseAllNodes}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              Collapse All
            </button>
          </div>
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search account name..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="w-48">
            <Select
              value={selectedBranchId}
              disabled={!isHqUser && Boolean(userMeta.branchId)}
              onChange={(e) => setSelectedBranchId(e.target.value)}
            >
              {isHqUser && <option value="all">HQ Consolidated (All)</option>}
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} ({b.code}){b.is_hq ? ' [HQ]' : ''}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Hierarchical Tree Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
              <tr>
                <th className="px-4 py-3 text-left">Account Hierarchy</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(() => {
                const renderTreeRows = (
                  nodes: TreeNode[],
                  depth: number,
                  ancestorContinues: boolean[] = []
                ): React.ReactNode[] => {
                  const rows: React.ReactNode[] = [];
                  nodes.forEach((node, idx) => {
                    const isLast = idx === nodes.length - 1;
                    const hasChildren = node.children.length > 0;
                    const isCollapsed = Boolean(collapsedNodes[node.key]) && !search.trim();
                    const isExpanded = hasChildren && !isCollapsed;
                    const isAccount = node.kind === 'account';
                    const isStatement = node.kind === 'statement';
                    const isCategory = node.kind === 'category';
                    const isGroup = node.kind === 'group';
                    const drCr =
                      node.balance >= 0
                        ? node.normalBalance === 'CREDIT'
                          ? 'Cr'
                          : 'Dr'
                        : node.normalBalance === 'CREDIT'
                          ? 'Dr'
                          : 'Cr';

                    rows.push(
                      <tr
                        key={node.key}
                        onClick={() => {
                          if (isAccount && node.head) openLedger(node.head);
                          else openNodeLedger(node);
                        }}
                        className={
                          isStatement
                            ? 'bg-slate-100/90 font-black text-slate-900 hover:bg-slate-200/70 cursor-pointer h-10'
                            : isCategory
                              ? 'bg-slate-50/90 font-bold text-slate-800 hover:bg-slate-100 cursor-pointer h-10'
                              : isGroup
                                ? 'bg-white font-semibold text-slate-900 hover:bg-slate-50/70 cursor-pointer h-10'
                                : 'hover:bg-slate-50 cursor-pointer h-10'
                        }
                      >
                        <td className="pl-4 pr-4 py-0 h-10 align-middle">
                          <div className="flex items-stretch h-10">
                            {/* Continuous ancestor trunk lines */}
                            {ancestorContinues.map((cont, colIdx) => (
                              <div key={colIdx} className="relative w-6 shrink-0">
                                {cont && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-[11px] top-0 bottom-0 w-px bg-slate-300"
                                  />
                                )}
                              </div>
                            ))}

                            {/* Current level branch connector (├─ or └─) */}
                            {depth > 0 && (
                              <div className="relative w-6 shrink-0">
                                <span
                                  aria-hidden="true"
                                  className={`absolute left-[11px] top-0 w-px bg-slate-300 ${
                                    isLast ? 'h-1/2' : 'bottom-0'
                                  }`}
                                />
                                <span
                                  aria-hidden="true"
                                  className="absolute left-[11px] top-1/2 w-3.5 h-px bg-slate-300"
                                />
                              </div>
                            )}

                            {/* Node icon + downward trunk stub when expanded + label */}
                            <div className="flex items-center gap-2 py-2 min-w-0">
                              {!isAccount ? (
                                <div className="relative flex items-center gap-1.5 h-full shrink-0">
                                  {hasChildren && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleNode(node.key);
                                      }}
                                      className="w-4 h-4 rounded border border-slate-300 bg-white hover:border-[#C82A2B] hover:text-[#C82A2B] text-slate-600 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                      title={isExpanded ? 'Collapse' : 'Expand'}
                                      aria-label={isExpanded ? 'Collapse' : 'Expand'}
                                    >
                                      {isExpanded ? <Minus className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                                    </button>
                                  )}
                                  <span className="relative flex items-center justify-center w-5 h-full shrink-0">
                                    {isExpanded && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute left-1/2 -translate-x-1/2 top-[calc(50%+8px)] bottom-[-8px] w-px bg-slate-300"
                                      />
                                    )}
                                    {isCollapsed ? (
                                      <Folder className="w-4 h-4 text-slate-500" />
                                    ) : (
                                      <FolderOpen className="w-4 h-4 text-indigo-600" />
                                    )}
                                  </span>
                                </div>
                              ) : null}

                              <span
                                className={`truncate ${
                                  isAccount
                                    ? 'font-medium text-indigo-950'
                                    : isStatement
                                      ? 'font-black text-slate-900 tracking-tight'
                                      : isCategory
                                        ? 'font-bold text-slate-800 uppercase text-xs tracking-wider'
                                        : 'font-semibold text-slate-800'
                                }`}
                              >
                                {node.label}
                              </span>
                              {node.head?.is_system && <Lock className="w-3 h-3 text-slate-300 shrink-0" />}
                              {node.head && !node.head.is_active && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                  Inactive
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2 text-right font-mono whitespace-nowrap">
                          <span className={isStatement || isCategory ? 'font-black text-slate-900' : 'font-bold text-slate-900'}>
                            {formatCurrency(Math.abs(node.balance))}
                          </span>{' '}
                          <span className="text-[10px] font-normal text-slate-400">{drCr}</span>
                        </td>
                        <td className="px-4 py-2 text-right space-x-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {isGroup && node.head && (
                            <button
                              type="button"
                              onClick={() => openNewHeadModal(node.head!.id)}
                              className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                            >
                              + Sub-Account
                            </button>
                          )}
                          {isAccount && node.head && (
                            <>
                              <button
                                type="button"
                                onClick={() => openLedger(node.head!)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                              >
                                Ledger <ArrowUpRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditHeadModal(node.head!)}
                                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );

                    if (isExpanded) {
                      const nextAncestorContinues =
                        depth > 0 ? [...ancestorContinues, !isLast] : ancestorContinues;
                      rows.push(...renderTreeRows(node.children, depth + 1, nextAncestorContinues));
                    }
                  });
                  return rows;
                };

                if (accountTree.length === 0) {
                  return (
                    <tr>
                      <td colSpan={3} className="px-6 py-12 text-center text-slate-400 text-sm">
                        No accounts match your filter.
                      </td>
                    </tr>
                  );
                }
                return renderTreeRows(accountTree, 0);
              })()}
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
                        {g.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div>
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

              <div className="border border-slate-200 rounded-xl overflow-visible">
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
                          <JournalAccountSelector
                            value={ln.account_head_id}
                            onChange={(selectedId) => {
                              const next = [...jLines];
                              next[idx] = { ...next[idx], account_head_id: selectedId };
                              setJLines(next);
                            }}
                            heads={heads}
                          />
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
        <div
          className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex justify-end"
          onClick={() => {
            setLedgerData(null);
            setLedgerTarget(null);
          }}
        >
          <div className="bg-white w-full max-w-4xl h-full shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {ledgerData.account?.code ? `[${ledgerData.account.code}] ` : ''}
                    {ledgerData.account?.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {ledgerData.account?.account_group} · Opening Balance:{' '}
                    <span className="font-mono font-bold text-slate-800">
                      {formatCurrency(ledgerData.opening_balance || 0)}{' '}
                      {ledgerData.opening_balance_type === 'CREDIT' ? 'Cr' : 'Dr'}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrintLedger}
                    disabled={loadingLedger}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#C82A2B]" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerData(null);
                      setLedgerTarget(null);
                    }}
                    className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Date Range Filter */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500">From</span>
                  <input
                    type="date"
                    value={ledgerFromDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLedgerFromDate(val);
                      if (ledgerTarget) fetchLedgerForTarget(ledgerTarget, val, ledgerToDate);
                    }}
                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500">To</span>
                  <input
                    type="date"
                    value={ledgerToDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLedgerToDate(val);
                      if (ledgerTarget) fetchLedgerForTarget(ledgerTarget, ledgerFromDate, val);
                    }}
                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
                  />
                </div>
                {(ledgerFromDate || ledgerToDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerFromDate('');
                      setLedgerToDate('');
                      if (ledgerTarget) fetchLedgerForTarget(ledgerTarget, '', '');
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Clear Dates
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingLedger ? (
                <p className="text-center text-sm text-slate-400 py-12">Loading ledger transactions...</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Journal / Ref</th>
                      {ledgerData.is_aggregate && <th className="px-3 py-2 text-left">Account</th>}
                      <th className="px-3 py-2 text-left">Description</th>
                      <th className="px-3 py-2 text-right">Debit</th>
                      <th className="px-3 py-2 text-right">Credit</th>
                      <th className="px-3 py-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {/* Opening Balance Row */}
                    <tr className="bg-slate-50/80 font-semibold text-slate-800">
                      <td className="px-3 py-2.5 text-slate-500">
                        {ledgerFromDate ? formatDate(ledgerFromDate) : '—'}
                      </td>
                      <td colSpan={ledgerData.is_aggregate ? 3 : 2} className="px-3 py-2.5">
                        Opening Balance {ledgerFromDate ? '(Brought Forward)' : ''}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {ledgerData.opening_balance_type !== 'CREDIT'
                          ? formatCurrency(ledgerData.opening_balance || 0)
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {ledgerData.opening_balance_type === 'CREDIT'
                          ? formatCurrency(ledgerData.opening_balance || 0)
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatCurrency(ledgerData.opening_balance || 0)}{' '}
                        <span className="text-[10px] font-normal text-slate-500">
                          {ledgerData.opening_balance_type === 'CREDIT' ? 'Cr' : 'Dr'}
                        </span>
                      </td>
                    </tr>

                    {(ledgerData.entries || []).length === 0 ? (
                      <tr>
                        <td colSpan={ledgerData.is_aggregate ? 7 : 6} className="text-center text-sm text-slate-400 py-10">
                          No transactions posted in this period.
                        </td>
                      </tr>
                    ) : (
                      (ledgerData.entries || []).map((en: any) => (
                        <tr key={en.id} className="hover:bg-slate-50/60">
                          <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">{formatDate(en.date)}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-bold text-indigo-700">{en.journal_no}</div>
                            <div className="text-[10px] text-slate-400">
                              {en.source_type}
                              {en.reference_no ? ` · ${en.reference_no}` : ''}
                            </div>
                          </td>
                          {ledgerData.is_aggregate && (
                            <td className="px-3 py-2.5 font-medium text-slate-800">{en.account_name || '—'}</td>
                          )}
                          <td className="px-3 py-2.5 text-slate-700">
                            <div>{en.description || en.title}</div>
                            {en.contact && <div className="text-[10px] text-slate-400">{en.contact}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                            {en.debit > 0 ? formatCurrency(en.debit) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                            {en.credit > 0 ? formatCurrency(en.credit) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                            {formatCurrency(Math.abs(en.running_balance || 0))}{' '}
                            <span className="text-[10px] font-normal text-slate-500">
                              {en.running_type === 'CREDIT' ? 'Cr' : 'Dr'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}

                    {/* Closing Balance Footer Row */}
                    <tr className="bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-200">
                      <td colSpan={ledgerData.is_aggregate ? 4 : 3} className="px-3 py-2.5">
                        Period Totals & Closing Balance
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                        {formatCurrency(ledgerData.total_debit || 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                        {formatCurrency(ledgerData.total_credit || 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                        {formatCurrency(ledgerData.closing_balance ?? ledgerData.opening_balance ?? 0)}{' '}
                        <span className="text-[10px] font-normal text-slate-600">
                          {(ledgerData.closing_balance_type ?? ledgerData.opening_balance_type) === 'CREDIT'
                            ? 'Cr'
                            : 'Dr'}
                        </span>
                      </td>
                    </tr>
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
