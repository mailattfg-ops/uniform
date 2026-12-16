'use client';

import React, { useState, useEffect, useCallback } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatCurrency } from '@/lib/formatters';
import { getCurrentUserMeta } from '@/lib/branchPricing';
import { Select } from '@/components/ui/Select';
import { BarChart3, RefreshCw, Printer, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function FinancialReportsPage() {
  const [tab, setTab] = useState<'pnl' | 'bs' | 'tb'>('pnl');
  const userMeta = React.useMemo(() => getCurrentUserMeta(), []);
  const isHqUser = Boolean(userMeta.isHq);
  const [branches, setBranches] = useState<any[]>([]);
  const [branchId, setBranchId] = useState<string>(() =>
    userMeta.isHq || !userMeta.branchId ? 'all' : String(userMeta.branchId)
  );
  const [fromDate, setFromDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-04-01`;
  });
  const [toDate, setToDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);

  const [pnl, setPnl] = useState<any>(null);
  const [bs, setBs] = useState<any>(null);
  const [tb, setTb] = useState<any>(null);

  useEffect(() => {
    api.get('/branches').then((r) => setBranches(r.data || [])).catch(() => {});
  }, []);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        branch_id: branchId !== 'all' ? branchId : undefined,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      };
      const [pRes, bRes, tRes] = await Promise.all([
        api.get('/accounts/reports/pnl', { params }),
        api.get('/accounts/reports/balance-sheet', { params: { branch_id: params.branch_id, to_date: params.to_date } }),
        api.get('/accounts/reports/trial-balance', { params }),
      ]);
      setPnl(pRes.data);
      setBs(bRes.data);
      setTb(tRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load financial reports');
    } finally {
      setLoading(false);
    }
  }, [branchId, fromDate, toDate]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Financial Reports</h1>
            <p className="text-sm text-slate-500">
              Profit &amp; Loss A/c, Balance Sheet, and Trial Balance powered by Chart of Accounts.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchReports}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Filters & Tabs */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'pnl', label: 'Profit & Loss A/c' },
            { id: 'bs', label: 'Balance Sheet' },
            { id: 'tb', label: 'Trial Balance' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                tab === t.id
                  ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-xl"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-xl"
          />
          <div className="w-44">
            <Select
              value={branchId}
              disabled={!isHqUser && Boolean(userMeta.branchId)}
              onChange={(e) => setBranchId(e.target.value)}
            >
              {isHqUser && <option value="all">HQ Consolidated (All)</option>}
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}{b.is_hq ? ' [HQ]' : ''}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* 1. Profit & Loss A/c */}
      {tab === 'pnl' && pnl && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Expenses */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
            <h2 className="text-base font-black text-slate-900 border-b border-slate-100 pb-2">
              Expenses (Debit)
            </h2>
            {(pnl.expenses || []).map((grp: any) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="flex justify-between font-bold text-sm text-slate-800">
                  <span>{grp.group}</span>
                  <span className="font-mono">{formatCurrency(grp.total)}</span>
                </div>
                {(grp.accounts || []).map((acc: any) => (
                  <div key={acc.id} className="flex justify-between text-xs text-slate-500 pl-4">
                    <span>{acc.name}</span>
                    <span className="font-mono">{formatCurrency(acc.balance)}</span>
                  </div>
                ))}
              </div>
            ))}
            <div className="border-t border-slate-200 pt-3 flex justify-between font-black text-sm text-slate-900">
              <span>Total Expenses</span>
              <span className="font-mono">{formatCurrency(pnl.total_expenses)}</span>
            </div>
          </div>

          {/* Income */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs flex flex-col justify-between">
            <div className="space-y-4">
              <h2 className="text-base font-black text-slate-900 border-b border-slate-100 pb-2">
                Income (Credit)
              </h2>
              {(pnl.income || []).map((grp: any) => (
                <div key={grp.group} className="space-y-1.5">
                  <div className="flex justify-between font-bold text-sm text-slate-800">
                    <span>{grp.group}</span>
                    <span className="font-mono">{formatCurrency(grp.total)}</span>
                  </div>
                  {(grp.accounts || []).map((acc: any) => (
                    <div key={acc.id} className="flex justify-between text-xs text-slate-500 pl-4">
                      <span>{acc.name}</span>
                      <span className="font-mono">{formatCurrency(acc.balance)}</span>
                    </div>
                  ))}
                </div>
              ))}
              <div className="border-t border-slate-200 pt-3 flex justify-between font-black text-sm text-slate-900">
                <span>Total Income</span>
                <span className="font-mono">{formatCurrency(pnl.total_income)}</span>
              </div>
            </div>

            <div
              className={`p-4 rounded-xl border flex justify-between items-center ${
                pnl.net_profit >= 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <span className="font-black text-sm">
                {pnl.net_profit >= 0 ? 'Net Profit' : 'Net Loss'}
              </span>
              <span className="font-mono font-black text-lg">
                {formatCurrency(Math.abs(pnl.net_profit))}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 2. Balance Sheet */}
      {tab === 'bs' && bs && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Liabilities & Capital */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
            <h2 className="text-base font-black text-slate-900 border-b border-slate-100 pb-2">
              Liabilities &amp; Capital
            </h2>
            {(bs.liabilities || []).map((grp: any) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="flex justify-between font-bold text-sm text-slate-800">
                  <span>{grp.group}</span>
                  <span className="font-mono">{formatCurrency(grp.total)}</span>
                </div>
                {(grp.accounts || []).map((acc: any) => (
                  <div key={acc.id} className="flex justify-between text-xs text-slate-500 pl-4">
                    <span>{acc.name}</span>
                    <span className="font-mono">{formatCurrency(acc.balance)}</span>
                  </div>
                ))}
              </div>
            ))}
            <div className="flex justify-between font-bold text-sm text-emerald-700 pt-2 border-t border-slate-100">
              <span>Current Period Net Profit / (Loss)</span>
              <span className="font-mono">{formatCurrency(bs.net_profit)}</span>
            </div>
            <div className="border-t border-slate-200 pt-3 flex justify-between font-black text-sm text-slate-900">
              <span>Total Liabilities &amp; Capital</span>
              <span className="font-mono">{formatCurrency(bs.total_liabilities)}</span>
            </div>
          </div>

          {/* Assets */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
            <h2 className="text-base font-black text-slate-900 border-b border-slate-100 pb-2">
              Assets
            </h2>
            {(bs.assets || []).map((grp: any) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="flex justify-between font-bold text-sm text-slate-800">
                  <span>{grp.group}</span>
                  <span className="font-mono">{formatCurrency(grp.total)}</span>
                </div>
                {(grp.accounts || []).map((acc: any) => (
                  <div key={acc.id} className="flex justify-between text-xs text-slate-500 pl-4">
                    <span>{acc.name}</span>
                    <span className="font-mono">{formatCurrency(acc.balance)}</span>
                  </div>
                ))}
              </div>
            ))}
            <div className="border-t border-slate-200 pt-3 flex justify-between font-black text-sm text-slate-900">
              <span>Total Assets</span>
              <span className="font-mono">{formatCurrency(bs.total_assets)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Trial Balance */}
      {tab === 'tb' && tb && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Trial Balance</h2>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                tb.is_balanced
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-rose-100 text-rose-800'
              }`}
            >
              {tb.is_balanced ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              {tb.is_balanced ? 'Balanced (Dr = Cr)' : 'Out of Balance'}
            </span>
          </div>
          <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3 text-left">Code</th>
                  <th className="px-4 py-3 text-left">Account Head</th>
                  <th className="px-4 py-3 text-left">Group</th>
                  <th className="px-4 py-3 text-right">Debit (₹)</th>
                  <th className="px-4 py-3 text-right">Credit (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(tb.rows || []).map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{r.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.name}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{r.account_group}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{r.debit > 0 ? formatCurrency(r.debit) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{r.credit > 0 ? formatCurrency(r.credit) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-black">
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-right">Total</td>
                  <td className="px-4 py-3 text-right font-mono">{formatCurrency(tb.total_debit)}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatCurrency(tb.total_credit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
