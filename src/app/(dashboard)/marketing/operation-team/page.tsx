'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate } from '@/lib/formatters';
import {
  Layers,
  Trash2,
  Check,
  Clock,
  Percent,
  Mail,
  Building2,
  Scale
} from 'lucide-react';

import { 
  Quotation, 
  Organization, 
  ProductType, 
  Fabric,
  compileQuotationHTML
} from './_lib/compileQuotationHTML';

import { MessageModal } from './_components/MessageModal';
import { QuotationDetailsView } from './_components/QuotationDetailsView';

export default function OperationTeamPage() {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [fabricsList, setFabricsList] = useState<Fabric[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'list' | 'details'>('list');
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);

  const [deleteCandidate, setDeleteCandidate] = useState<Quotation | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('Pending Ops Approval');
  const [messageCandidate, setMessageCandidate] = useState<Quotation | null>(null);

  const [companySettings, setCompanySettings] = useState<any>({
    company_name: 'Forma Apparels',
    address: '63/3608, CD Tower, Arayidathupalam, Kozhikode, Kerala - 673 004, India',
    phone: '(+91) 7902 499 990 | 0495 2 922 992',
    email: 'info@formaapparels.com',
    website: 'www.formaapparels.com',
    bank_name: 'HDFC BANK',
    account_no: '50200076116064',
    branch_name: 'MAJESTIC CENTER',
    ifsc_code: 'HDFC0001255',
    upi_id: '7902 499 991',
    qr_image: null
  });

  const fetchCompanySettings = async () => {
    try {
      const res = await api.get('/company-settings');
      if (res.data?.success && res.data.data) {
        setCompanySettings(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load company settings', err);
    }
  };

  // Load baseline data
  useEffect(() => {
    fetchQuotations();
    fetchOrganizations();
    fetchProductTypes();
    fetchFabrics();
    fetchCompanySettings();
  }, []);

  const fetchQuotations = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/quotations');
      setQuotations(res.data);
    } catch (err) {
      toast.error('Failed to load quotations registry');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchOrganizations = async () => {
    try {
      const res = await api.get('/organizations');
      setOrganizations(res.data || []);
    } catch (err) {
      console.error('Failed to load organizations', err);
    }
  };

  const fetchProductTypes = async () => {
    try {
      const res = await api.get('/product-types');
      setProductTypes(res.data || []);
    } catch (err) {
      console.error('Failed to load product types', err);
    }
  };

  const fetchFabrics = async () => {
    try {
      const res = await api.get('/inventory/fabrics?lite=1');
      setFabricsList(res.data || []);
    } catch (err) {
      console.error('Failed to load fabrics list', err);
    }
  };

  // Trigger details view
  const handleViewDetails = async (quote: Quotation) => {
    setIsLoading(true);
    try {
      const res = await api.get(`/quotations/${quote.id}`);
      setSelectedQuotation(res.data);
      setActiveTab('details');
    } catch (err) {
      toast.error('Failed to load quotation details');
    } finally {
      setIsLoading(false);
    }
  };

  // Deletion logic
  const handleDeleteQuotation = async () => {
    if (!deleteCandidate) return;
    try {
      await api.delete(`/quotations/${deleteCandidate.id}`);
      toast.success('Quotation deleted successfully!');
      fetchQuotations();
      if (selectedQuotation && selectedQuotation.id === deleteCandidate.id) {
        setSelectedQuotation(null);
        setActiveTab('list');
      }
    } catch (err) {
      toast.error('Failed to delete quotation');
    } finally {
      setDeleteCandidate(null);
    }
  };

  // Ops approval: Pending Ops Approval -> Ops Approved (proposal PDF saved); the salesperson then sends it
  const handleApproveQuotation = async (quote: Quotation) => {
    const loadingToast = toast.loading('Approving quotation & compiling proposal...');
    try {
      const res = await api.get(`/quotations/${quote.id}`);
      const compiledHtml = compileQuotationHTML(res.data, fabricsList, companySettings);
      await api.put(`/quotations/${quote.id}/ops-approve`, { pdf_html: compiledHtml });
      toast.success('Ops approved. The salesperson can now send it to the customer.', { id: loadingToast });
      fetchQuotations();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to approve quotation', { id: loadingToast });
    }
  };

  // Ops return: back to the salesperson as Draft (Returned by Ops) with a reason
  const handleReturnQuotation = async (quote: Quotation) => {
    const reason = window.prompt(`Return ${quote.quotation_no} to the salesperson. What needs to change?`);
    if (reason === null) return;
    if (!reason.trim()) { toast.error('A reason is required'); return; }
    const loadingToast = toast.loading('Returning quotation...');
    try {
      await api.put(`/quotations/${quote.id}/ops-return`, { reason: reason.trim() });
      toast.success('Returned to the salesperson for revision', { id: loadingToast });
      fetchQuotations();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to return quotation', { id: loadingToast });
    }
  };

  // Filtered quotations list (Only displays quotations that have passed Branch Manager approval)
  const OPS_STATUSES = ['Pending Ops Approval', 'Ops Approved', 'Pending Customer Approval', 'Approved', 'Revision Requested', 'Rejected'];
  const isEligibleForOps = (q: Quotation) => OPS_STATUSES.includes(q.status || '') && (q.status !== 'Approved' || Boolean(q.metrics_summary?.ops_approved));

  const filteredQuotations = useMemo(() => {
    if (filterStatus === 'All') {
      // Operations desk default: show quotations that have been endorsed to ops
      return quotations.filter(isEligibleForOps);
    }
    return quotations.filter(q => q.status === filterStatus && isEligibleForOps(q));
  }, [quotations, filterStatus]);

  // Statistics summaries
  const stats = useMemo(() => {
    const submittedQuotes = quotations.filter(isEligibleForOps);
    const total = submittedQuotes.length;
    const pending = quotations.filter(q => q.status === 'Pending Ops Approval').length;
    const approvedVal = quotations
      .filter(q => q.status === 'Approved')
      .reduce((acc, q) => acc + Number(q.final_quote_value), 0);
    const avgMargin = total > 0
      ? Math.round(submittedQuotes.reduce((acc, q) => acc + (q.profit_margin_percent || 0), 0) / total)
      : 0;

    return { total, pending, approvedVal, avgMargin };
  }, [quotations]);

  // Columns for List View
  const listColumns: Column<Quotation>[] = [
    {
      header: 'Quote No',
      className: 'whitespace-nowrap text-center align-middle',
      accessor: (q) => (
        <div className="text-center">
          <button
            type="button"
            onClick={() => handleViewDetails(q)}
            className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase bg-[#C82A2B]/5 hover:bg-[#C82A2B]/15 text-[#C82A2B] border border-[#C82A2B]/10 tracking-widest font-mono whitespace-nowrap inline-block cursor-pointer transition-all"
            title="Click to review quotation"
          >
            {q.quotation_no}
          </button>
        </div>
      )
    },
    {
      header: 'Quotation Title',
      className: 'min-w-[170px] max-w-[230px]',
      accessor: (q) => (
        <div className="flex flex-col min-w-0">
          <span
            className="font-bold text-zinc-900 text-xs md:text-sm leading-tight truncate block max-w-full"
            title={q.title}
          >
            {q.title}
          </span>
          <span className="text-[9px] text-zinc-400 font-semibold mt-0.5">
            {formatDate(q.created_at)}
          </span>
        </div>
      )
    },
    {
      header: 'Customer',
      className: 'max-w-[160px]',
      accessor: (q) => {
        const fullOrg = organizations?.find(o => o.id === q.organization_id) || (q.organizations as any);
        const sector = fullOrg?.industries?.name || fullOrg?.industry || '';
        return (
          <div className="flex flex-col items-start min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 max-w-full">
              <Building2 size={12} className="text-[#C82A2B] opacity-60 shrink-0" />
              <span className="font-bold text-xs text-zinc-700 truncate" title={q.organizations?.name || 'Customer'}>
                {q.organizations?.name || 'Customer'}
              </span>
            </div>
            {sector && (
              <p className="text-[10px] font-bold text-[#9E1B1D] uppercase tracking-wider truncate mt-0.5">
                {sector}
              </p>
            )}
          </div>
        );
      }
    },
    {
      header: 'Margin',
      className: 'whitespace-nowrap',
      accessor: (q) => <span className="font-mono text-xs font-bold text-green-600 whitespace-nowrap">+{q.profit_margin_percent}%</span>
    },
    {
      header: 'Delivery',
      className: 'whitespace-nowrap text-center align-middle',
      accessor: (q) => (
        <span className="font-bold text-xs text-zinc-500 whitespace-nowrap block text-center">
          {formatDate(q.expected_delivery_date)}
        </span>
      )
    },
    {
      header: 'Quote Value',
      className: 'whitespace-nowrap',
      accessor: (q) => (
        <span className="text-sm md:text-base font-mono font-medium tracking-tight tabular-nums text-[#C82A2B] whitespace-nowrap">
          {Number(q.final_quote_value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      )
    },
    {
      header: 'Quote Status',
      className: 'whitespace-nowrap',
      accessor: (q) => {
        const styles: Record<string, string> = {
          Approved: 'bg-emerald-50 text-emerald-600 border-emerald-200/50',
          'Pending Ops Approval': 'bg-orange-50 text-orange-700 border-orange-200/60',
          'Ops Approved': 'bg-sky-50 text-sky-700 border-sky-200/60',
          'Pending Customer Approval': 'bg-violet-50 text-violet-700 border-violet-200/60',
          Held: 'bg-amber-50 text-amber-600 border-amber-200/50',
          Pending: 'bg-amber-50 text-amber-600 border-amber-200/50',
          Draft: 'bg-zinc-100 text-zinc-500 border-zinc-200',
          Rejected: 'bg-rose-50 text-rose-600 border-rose-200/50'
        };
        const st = q.status || 'Draft';
        return (
          <span className={`px-2.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wider ${styles[st] || styles.Draft}`}>
            {st}
          </span>
        );
      }
    },
    {
      header: 'Actions',
      className: 'whitespace-nowrap text-right',
      accessor: (q) => (
        <div className="flex items-center justify-end gap-1.5">

          {q.status === 'Pending Ops Approval' ? (
            <>
              <Button
                variant="outline"
                size="h-auto"
                onClick={() => handleApproveQuotation(q)}
                className="text-emerald-600 hover:bg-emerald-50 rounded-lg h-7 px-2 flex items-center justify-center gap-1 border border-emerald-200/60 shadow-sm text-[10px] font-black uppercase"
                title="Approve (Ops). The salesperson then sends it to the customer"
              >
                <Check size={13} /> Approve
              </Button>
              <Button
                variant="outline"
                size="h-auto"
                onClick={() => handleReturnQuotation(q)}
                className="text-[#C82A2B] hover:bg-[#FFF1F1] rounded-lg h-7 px-2 flex items-center justify-center gap-1 border border-[#C82A2B]/30 shadow-sm text-[10px] font-black uppercase"
                title="Return to the salesperson with a note"
              >
                Return
              </Button>
            </>
          ) : (
            <span className="text-[10px] font-bold text-zinc-400 italic">{q.status === 'Ops Approved' ? 'With salesperson' : '—'}</span>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-700">

      {/* 1. HEADER SECTION */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 overflow-hidden">
        <div className="relative">
          <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">
            Operations Quotation Registry
          </h1>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#C82A2B] mt-1 opacity-70">
            Deep-audit, modify, review, and verify quotation entries prior to contract finalization
          </p>
        </div>
      </div>

      {activeTab === 'list' ? (
        <>
          {/* 2. KPI METRIC SUMMARY CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="p-6 rounded-3xl border border-zinc-100 bg-white flex items-center justify-between shadow-sm">
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Total Quotations</p>
                <p className="text-3xl font-black tracking-tighter text-zinc-900">{stats.total}</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-zinc-100 flex items-center justify-center text-zinc-400">
                <Layers size={20} />
              </div>
            </Card>

            <Card className="p-6 rounded-3xl border border-zinc-100 bg-white flex items-center justify-between shadow-sm">
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Pending Operations Review</p>
                <p className="text-3xl font-black tracking-tighter text-amber-500">{stats.pending}</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-500 border border-amber-100">
                <Clock size={20} />
              </div>
            </Card>

            <Card className="p-6 rounded-3xl border border-zinc-100 bg-white flex items-center justify-between shadow-sm">
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-[#C82A2B] opacity-75">Approved Contract Value</p>
                <p className="text-2xl font-black tracking-tighter text-[#C82A2B] font-mono">
                  ₹{stats.approvedVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-[#C82A2B]/10 flex items-center justify-center text-[#C82A2B]">
                <Scale size={20} />
              </div>
            </Card>

            <Card className="p-6 rounded-3xl border border-zinc-100 bg-white flex items-center justify-between shadow-sm">
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Average Profit Margin</p>
                <p className="text-3xl font-black tracking-tighter text-emerald-500">+{stats.avgMargin}%</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-500 border border-emerald-100">
                <Percent size={20} />
              </div>
            </Card>
          </div>

          {/* 3. FILTER TABS WITH SLEEK PILL DESIGN */}
          <div className="flex bg-zinc-100/80 p-1.5 rounded-2xl border border-zinc-200/50 flex-wrap gap-1 w-fit">
            {['Pending Ops Approval', 'Ops Approved', 'Pending Customer Approval', 'Approved', 'All'].map(st => {
              const isActive = filterStatus === st;
              return (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                    isActive
                      ? 'bg-[#9E1B1D] text-white shadow-md'
                      : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          {/* 4. MAIN REGISTRY DATA TABLE */}
          <DataTable
            columns={listColumns}
            data={filteredQuotations}
            title="Quotation Submissions"
            subtitle="Verified client contracts processed by operations team"
            searchPlaceholder="Search"
            onRowClick={(q) => { setSelectedQuotation(q); setActiveTab('details'); }}
            isLoading={isLoading}
          />
        </>
      ) : (
        /* 5. DEEP ANALYSIS & DETAILED EDIT WORKSPACE VIEW */
        selectedQuotation && (
          <QuotationDetailsView 
            selectedQuotation={selectedQuotation}
            onClose={() => { setActiveTab('list'); setSelectedQuotation(null); }}
            organizations={organizations}
            productTypes={productTypes}
            fabricsList={fabricsList}
            companySettings={companySettings}
            fetchQuotations={fetchQuotations}
            setSelectedQuotation={setSelectedQuotation}
          />
        )
      )}

      {/* 6. CONFIRM DELETE MODAL */}
      {deleteCandidate && (
        <ConfirmModal
          isOpen={true}
          onCancel={() => setDeleteCandidate(null)}
          onConfirm={handleDeleteQuotation}
          title="Delete Quotation"
          message={`Are you absolutely sure you want to delete quotation "${deleteCandidate.title}" (${deleteCandidate.quotation_no})? This action is permanent and cannot be undone.`}
          confirmLabel="Yes, delete it"
          cancelLabel="Keep quotation"
          variant="danger"
        />
      )}

      {/* 7. PREMIUM SEND MESSAGE MODAL */}
      {messageCandidate && (
        <MessageModal 
          quote={messageCandidate}
          isOpen={true}
          onClose={() => setMessageCandidate(null)}
          organizations={organizations}
          companySettings={companySettings}
        />
      )}

    </div>
  );
}
