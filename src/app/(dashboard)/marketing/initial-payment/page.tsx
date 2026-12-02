'use client';

import React, { useState, useEffect } from 'react';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { showReceiptEmailResult } from '@/lib/receiptToast';
import { formatDate } from '@/lib/formatters';
import { CustomerRiskFavBadge } from '@/components/ui/CustomerRiskFavBadge';
import {
  CreditCard,
  History,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Clock,
  X,
  FileText,
  Trash2,
  TrendingUp,
  Calendar,
  IndianRupee
} from 'lucide-react';

interface Quotation {
  id: number;
  quotation_no: string;
  title: string;
  organization_id: number;
  organizations?: { name: string; is_risk?: boolean | null; is_special?: boolean | null };
  final_quote_value: number;
  paid_amount: number;
  payment_status: string; // Pending, Partially Paid, Paid
  status: string; // Approved, Draft, Sent, etc.
  created_at: string;
}

interface Payment {
  id: number;
  quotation_id: number;
  amount: number;
  payment_method: string;
  reference_no: string;
  notes: string;
  paid_at: string;
  created_at: string;
}

export default function InitialPaymentPage() {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'awaiting' | 'completed' | 'cancelled'>('awaiting');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'Partially Paid' | 'Pending'>('all');

  // Modal / Drawer state for recording payment
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paidAtDate, setPaidAtDate] = useState(new Date().toISOString().split('T')[0]);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  // Modal / Drawer state for viewing payment history
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState<Payment[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  useEffect(() => {
    fetchQuotations();
  }, []);

  const fetchQuotations = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/quotations');
      // Filter for approved or cancelled quotations
      const approvedOrCancelled = response.data.filter((q: Quotation) => q.status === 'Approved' || q.status === 'Cancelled');
      setQuotations(approvedOrCancelled);
    } catch (err: any) {
      toast.error('Failed to load quotations: ' + (err.response?.data?.error || err.message));
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenPaymentModal = (quote: Quotation) => {
    setSelectedQuotation(quote);
    const remaining = quote.final_quote_value - (quote.paid_amount || 0);
    setPaymentAmount(remaining > 0 ? remaining.toFixed(2) : '');
    setPaymentMethod('Cash');
    setReferenceNo('');
    setPaymentNotes('');
    setPaidAtDate(new Date().toISOString().split('T')[0]);
    setIsPaymentModalOpen(true);
  };

  const handleOpenHistoryModal = async (quote: Quotation) => {
    setSelectedQuotation(quote);
    setIsHistoryModalOpen(true);
    setIsLoadingHistory(true);
    try {
      const response = await api.get(`/payments/quotation/${quote.id}`);
      setPaymentHistory(response.data || []);
    } catch (err: any) {
      toast.error('Failed to load payment history: ' + (err.response?.data?.error || err.message));
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuotation) return;

    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error('Please enter a valid payment amount greater than zero.');
      return;
    }

    const remaining = selectedQuotation.final_quote_value - (selectedQuotation.paid_amount || 0);
    if (amount > remaining + 0.01) {
      if (!confirm(`Warning: The entered amount (₹${amount}) exceeds the remaining balance (₹${remaining.toFixed(2)}). Do you wish to proceed?`)) {
        return;
      }
    }

    setIsSubmittingPayment(true);
    try {
      const payRes = await api.post('/payments', {
        quotation_id: selectedQuotation.id,
        amount,
        payment_method: paymentMethod,
        reference_no: referenceNo,
        notes: paymentNotes,
        paid_at: new Date(paidAtDate).toISOString()
      });
      showReceiptEmailResult(payRes.data);

      toast.success('Payment recorded successfully!');
      setIsPaymentModalOpen(false);
      fetchQuotations();
    } catch (err: any) {
      toast.error('Failed to record payment: ' + (err.response?.data?.error || err.message));
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleCancelPayment = async (paymentId: number) => {
    if (!confirm('Are you sure you want to cancel/delete this payment transaction? This will adjust the quotation\'s paid balance and status.')) {
      return;
    }
    try {
      await api.delete(`/payments/${paymentId}`);
      toast.success('Payment transaction cancelled successfully.');
      
      // Refresh history list
      if (selectedQuotation) {
        setIsLoadingHistory(true);
        const response = await api.get(`/payments/quotation/${selectedQuotation.id}`);
        setPaymentHistory(response.data || []);
        setIsLoadingHistory(false);
      }
      
      // Refresh main quotations list
      fetchQuotations();
    } catch (err: any) {
      toast.error('Failed to cancel payment: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleCancelQuotation = async (id: number) => {
    if (!confirm('Are you sure you want to cancel this quotation order? This will mark its status as Cancelled.')) {
      return;
    }
    const loadingToast = toast.loading('Cancelling quotation...');
    try {
      const res = await api.get(`/quotations/${id}`);
      const fullQuote = res.data;
      
      await api.put(`/quotations/${id}`, {
        ...fullQuote,
        status: 'Cancelled'
      });
      
      toast.success('Quotation order cancelled successfully.', { id: loadingToast });
      fetchQuotations();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to cancel quotation: ' + (err.response?.data?.error || err.message), { id: loadingToast });
    }
  };

  // Math Statistics
  const stats = React.useMemo(() => {
    const totalApprovedVal = quotations.reduce((sum, q) => sum + parseFloat(q.final_quote_value as any || 0), 0);
    const totalCollectedVal = quotations.reduce((sum, q) => sum + parseFloat(q.paid_amount as any || 0), 0);
    const totalOutstandingVal = Math.max(0, totalApprovedVal - totalCollectedVal);
    const fullyPaidQuotes = quotations.filter(q => q.payment_status === 'Paid').length;
    const partialPaidQuotes = quotations.filter(q => q.payment_status === 'Partially Paid').length;

    return {
      totalApprovedVal,
      totalCollectedVal,
      totalOutstandingVal,
      fullyPaidQuotes,
      partialPaidQuotes,
    };
  }, [quotations]);

  const awaitingCount = React.useMemo(() => {
    return quotations.filter(q => q.status === 'Approved' && q.payment_status !== 'Paid').length;
  }, [quotations]);

  const partiallyPaidCount = React.useMemo(() => {
    return quotations.filter(q => q.status === 'Approved' && q.payment_status === 'Partially Paid').length;
  }, [quotations]);

  const pendingCount = React.useMemo(() => {
    return quotations.filter(q => q.status === 'Approved' && (q.payment_status === 'Pending' || !q.payment_status)).length;
  }, [quotations]);

  const completedCount = React.useMemo(() => {
    return quotations.filter(q => q.status === 'Approved' && q.payment_status === 'Paid').length;
  }, [quotations]);

  const cancelledCount = React.useMemo(() => {
    return quotations.filter(q => q.status === 'Cancelled').length;
  }, [quotations]);

  // Filter lists based on tab and payment status filter
  const displayedQuotations = React.useMemo(() => {
    if (activeSubTab === 'awaiting') {
      let list = quotations.filter(q => q.status === 'Approved' && q.payment_status !== 'Paid');
      if (paymentStatusFilter === 'Partially Paid') {
        list = list.filter(q => q.payment_status === 'Partially Paid');
      } else if (paymentStatusFilter === 'Pending') {
        list = list.filter(q => q.payment_status === 'Pending' || !q.payment_status);
      }
      return list;
    } else if (activeSubTab === 'completed') {
      return quotations.filter(q => q.status === 'Approved' && q.payment_status === 'Paid');
    } else {
      return quotations.filter(q => q.status === 'Cancelled');
    }
  }, [quotations, activeSubTab, paymentStatusFilter]);

  const columns: Column<Quotation>[] = [
    {
      header: 'Quote No',
      className: 'whitespace-nowrap text-center align-middle',
      accessor: (item) => (
        <span className="font-mono font-bold text-zinc-900 text-xs block text-center">{item.quotation_no}</span>
      )
    },
    {
      header: 'Title & Client',
      className: 'min-w-[160px] max-w-[220px]',
      accessor: (item) => {
        const isRisk = Boolean(item.organizations?.is_risk);
        const isSpecial = Boolean(item.organizations?.is_special);
        return (
          <div className="flex flex-col min-w-0">
            <span className="font-bold text-zinc-800 text-xs md:text-sm truncate" title={item.title}>{item.title}</span>
            <div className="flex items-center gap-1.5 max-w-full mt-0.5">
              <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider truncate" title={item.organizations?.name || 'Unknown Client'}>
                {item.organizations?.name || 'Unknown Client'}
              </span>
              <CustomerRiskFavBadge isRisk={isRisk} isSpecial={isSpecial} size={18} />
            </div>
          </div>
        );
      }
    },
    {
      header: 'Quote Value',
      className: 'whitespace-nowrap',
      accessor: (item) => (
        <span className="text-sm md:text-base font-mono font-medium tracking-tight tabular-nums text-[#9E1B1D]">
          {parseFloat(item.final_quote_value as any || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      )
    },
    {
      header: 'Collected',
      className: 'whitespace-nowrap',
      accessor: (item) => (
        <span className="text-sm md:text-base font-mono font-medium tracking-tight tabular-nums text-emerald-600">
          {parseFloat(item.paid_amount as any || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      )
    },
    {
      header: 'Remaining',
      className: 'whitespace-nowrap',
      accessor: (item) => {
        const remaining = Math.max(0, item.final_quote_value - (item.paid_amount || 0));
        return (
          <span className={`text-sm md:text-base font-mono font-medium tracking-tight tabular-nums ${remaining > 0 ? 'text-amber-600' : 'text-zinc-400'}`}>
            {remaining.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        );
      }
    },
    {
      header: 'Status',
      className: 'whitespace-nowrap',
      accessor: (item) => {
        const stat = item.payment_status || 'Pending';
        const styles = {
          'Paid': 'bg-emerald-50 text-emerald-700 border-emerald-200/50',
          'Partially Paid': 'bg-amber-50 text-amber-700 border-amber-200/50',
          'Pending': 'bg-rose-50 text-rose-700 border-rose-200/50'
        }[stat] || 'bg-zinc-50 text-zinc-700 border-zinc-200/50';

        const icon = {
          'Paid': <CheckCircle2 className="w-3 h-3 text-emerald-600" />,
          'Partially Paid': <Clock className="w-3 h-3 text-amber-600" />,
          'Pending': <AlertTriangle className="w-3 h-3 text-rose-600" />
        }[stat] || <AlertTriangle className="w-3 h-3 text-zinc-600" />;

        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider ${styles}`}>
            {icon}
            {stat}
          </span>
        );
      }
    },
    {
      header: 'Actions',
      className: 'whitespace-nowrap text-right',
      accessor: (item) => {
        const isPaid = item.payment_status === 'Paid';
        const isCancelled = item.status === 'Cancelled';
        return (
          <div className="flex items-center justify-end gap-1.5">
            {!isPaid && !isCancelled && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenPaymentModal(item)}
                  className="rounded-lg flex items-center gap-1 text-[10px] font-black tracking-wider bg-[#C82A2B] h-7 px-2"
                >
                  <Plus size={11} strokeWidth={3} />
                  Record
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleCancelQuotation(item.id)}
                  className="rounded-lg flex items-center gap-1 text-[10px] font-black tracking-wider bg-red-50 hover:bg-red-500 text-red-650 hover:text-white border border-red-150 h-7 px-2"
                >
                  <X size={11} strokeWidth={3} />
                  Cancel
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleOpenHistoryModal(item)}
              className="rounded-lg flex items-center gap-1 text-[10px] font-black tracking-wider border-zinc-200 h-7 px-2"
            >
              <History size={11} />
              History
            </Button>
          </div>
        );
      }
    }
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      {/* Top Title Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
        <div className="relative">
          <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">
            Initial Payment Collection
          </h1>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#9E1B1D] mt-1 opacity-70">
            Fulfillment Pipeline &gt; Payment Registries
          </p>
        </div>
      </div>

      {/* Stats Cards Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card variant="solid" className="p-6 rounded-3xl border border-zinc-100 flex items-center gap-4 bg-white shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#C82A2B]/10 flex items-center justify-center text-[#9E1B1D]">
            <IndianRupee size={24} />
          </div>
          <div>
            <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Total Contract Value</p>
            <p className="text-xl font-black text-zinc-900 mt-0.5">
              ₹{stats.totalApprovedVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
        </Card>

        <Card variant="solid" className="p-6 rounded-3xl border border-zinc-100 flex items-center gap-4 bg-white shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100/50 flex items-center justify-center text-emerald-600">
            <CheckCircle2 size={24} />
          </div>
          <div>
            <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Collected Revenue</p>
            <p className="text-xl font-black text-emerald-600 mt-0.5">
              ₹{stats.totalCollectedVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
        </Card>

        <Card variant="solid" className="p-6 rounded-3xl border border-zinc-100 flex items-center gap-4 bg-white shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-100/50 flex items-center justify-center text-amber-600">
            <Clock size={24} />
          </div>
          <div>
            <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Outstanding Balance</p>
            <p className="text-xl font-black text-amber-600 mt-0.5">
              ₹{stats.totalOutstandingVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
        </Card>

        <Card variant="solid" className="p-6 rounded-3xl border border-zinc-100 flex items-center gap-4 bg-white shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#C82A2B]/10 flex items-center justify-center text-[#9E1B1D] shrink-0">
            <TrendingUp size={24} />
          </div>
          <div>
            <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Fulfillment Statuses</p>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <button
                type="button"
                onClick={() => setActiveSubTab('completed')}
                className="px-2 py-0.5 rounded-lg text-xs font-black bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/60 transition-colors"
                title="View Paid Quotations"
              >
                {stats.fullyPaidQuotes} Paid
              </button>
              <span className="text-zinc-300">/</span>
              <button
                type="button"
                onClick={() => { setActiveSubTab('awaiting'); setPaymentStatusFilter('Partially Paid'); }}
                className="px-2 py-0.5 rounded-lg text-xs font-black bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200/60 transition-colors"
                title="Filter by Partially Paid"
              >
                {stats.partialPaidQuotes} Partial
              </button>
              <span className="text-zinc-300">/</span>
              <button
                type="button"
                onClick={() => { setActiveSubTab('awaiting'); setPaymentStatusFilter('Pending'); }}
                className="px-2 py-0.5 rounded-lg text-xs font-black bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/60 transition-colors"
                title="Filter by Pending"
              >
                {pendingCount} Pending
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Tab Selectors with Sleek Pill Design */}
      <div className="flex bg-zinc-100/80 p-1.5 rounded-2xl border border-zinc-200/50 flex-wrap gap-1 w-fit">
        <button
          onClick={() => setActiveSubTab('awaiting')}
          className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
            activeSubTab === 'awaiting'
              ? 'bg-[#9E1B1D] text-white shadow-md'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <span>Awaiting Payment</span>
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono ${
            activeSubTab === 'awaiting' ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'
          }`}>
            {awaitingCount}
          </span>
          {partiallyPaidCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black">
              {partiallyPaidCount} Partial
            </span>
          )}
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[9px] font-black">
              {pendingCount} Pending
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveSubTab('completed')}
          className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
            activeSubTab === 'completed'
              ? 'bg-[#9E1B1D] text-white shadow-md'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <span>Paid &amp; Completed</span>
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono ${
            activeSubTab === 'completed' ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'
          }`}>
            {completedCount}
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab('cancelled')}
          className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
            activeSubTab === 'cancelled'
              ? 'bg-[#9E1B1D] text-white shadow-md'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <span>Cancelled</span>
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono ${
            activeSubTab === 'cancelled' ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'
          }`}>
            {cancelledCount}
          </span>
        </button>
      </div>

      {/* Main Table with Status Filter Actions */}
      <DataTable
        columns={columns}
        data={displayedQuotations}
        title={
          activeSubTab === 'awaiting' 
            ? paymentStatusFilter === 'Partially Paid'
              ? 'Partially Paid Quotations' 
              : paymentStatusFilter === 'Pending'
                ? 'Pending Quotations (Unpaid)'
                : 'Quotations Awaiting Payment'
            : activeSubTab === 'completed' 
              ? 'Paid & Settled Quotations' 
              : 'Cancelled Quotation Orders'
        }
        subtitle={
          activeSubTab === 'awaiting'
            ? paymentStatusFilter === 'all'
              ? 'Tracking deposit entries and ledger transitions in real time'
              : `Filtered by ${paymentStatusFilter} status (${displayedQuotations.length} of ${awaitingCount} quotations)`
            : 'Tracking deposit entries and ledger transitions in real time'
        }
        isLoading={isLoading}
        searchPlaceholder="Filter by quotation no, customer, title..."
        headerAction={
          activeSubTab === 'awaiting' ? (
            <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-zinc-200 shadow-xs flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 pl-2 pr-1 hidden sm:inline">
                Status:
              </span>
              <button
                type="button"
                onClick={() => setPaymentStatusFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                  paymentStatusFilter === 'all'
                    ? 'bg-[#C82A2B] text-white shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50'
                }`}
              >
                All ({awaitingCount})
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatusFilter('Partially Paid')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                  paymentStatusFilter === 'Partially Paid'
                    ? 'bg-amber-500 text-white shadow-sm font-black'
                    : 'text-amber-700 bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/50'
                }`}
              >
                <Clock size={12} strokeWidth={2.5} />
                Partially Paid ({partiallyPaidCount})
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatusFilter('Pending')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                  paymentStatusFilter === 'Pending'
                    ? 'bg-rose-500 text-white shadow-sm font-black'
                    : 'text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/50'
                }`}
              >
                <AlertTriangle size={12} strokeWidth={2.5} />
                Pending ({pendingCount})
              </button>
            </div>
          ) : undefined
        }
      />

      {/* 1. Record Payment Modal Dialog */}
      {isPaymentModalOpen && selectedQuotation && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
          <Card variant="solid" className="w-full max-w-lg p-6 md:p-8 animate-in fade-in zoom-in-95 duration-200 rounded-[2.5rem] border border-zinc-200 max-h-[90vh] flex flex-col relative overflow-hidden"><div className="h-1.5 w-full bg-gradient-to-r from-[#801416] via-[#C82A2B] to-[#9E1B1D] absolute top-0 left-0 right-0" />
            <div className="flex items-center justify-between mb-6 border-b border-zinc-100 pb-4 shrink-0">
              <div>
                <h3 className="text-xl font-black italic tracking-tight text-zinc-900">Record Payment</h3>
                <p className="text-[10px] text-[#9E1B1D] font-black uppercase tracking-wider mt-0.5">
                  Quote: {selectedQuotation.quotation_no} - {selectedQuotation.title}
                </p>
              </div>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 transition-colors flex items-center justify-center text-zinc-500 shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto pr-2 space-y-5 py-2 no-scrollbar">
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-400 mb-1.5">
                      Quotation Final Value
                    </label>
                    <div className="bg-zinc-50 rounded-2xl py-3.5 px-4 font-mono font-black text-zinc-900 border border-zinc-100 text-sm">
                      ₹{parseFloat(selectedQuotation.final_quote_value as any || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-400 mb-1.5">
                      Paid Till Date
                    </label>
                    <div className="bg-zinc-50 rounded-2xl py-3.5 px-4 font-mono font-bold text-emerald-600 border border-zinc-100 text-sm">
                      ₹{parseFloat(selectedQuotation.paid_amount as any || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-400 mb-1.5">
                      Remaining Balance
                    </label>
                    <div className="bg-zinc-50 rounded-2xl py-3.5 px-4 font-mono font-bold text-amber-600 border border-zinc-100 text-sm">
                      ₹{Math.max(0, selectedQuotation.final_quote_value - (selectedQuotation.paid_amount || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-700 mb-1.5">
                    Payment Amount (₹) *
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="rounded-2xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-700 mb-1.5">
                      Method *
                    </label>
                    <Select
                      value={paymentMethod}
                      onChange={(val) => setPaymentMethod(val)}
                      options={[
                        { value: 'Cash', label: 'Cash' },
                        { value: 'Bank Transfer', label: 'Bank Transfer' },
                        { value: 'Card', label: 'Credit/Debit Card' },
                        { value: 'Cheque', label: 'Cheque' }
                      ]}
                      className="rounded-2xl"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-700 mb-1.5">
                      Transaction Ref / Cheque No
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. TXN-192847"
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      className="rounded-2xl"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-700 mb-1.5">
                    Payment Date *
                  </label>
                  <div className="relative">
                    <Input
                      type="date"
                      required
                      value={paidAtDate}
                      onChange={(e) => setPaidAtDate(e.target.value)}
                      className="rounded-2xl pl-10"
                    />
                    <Calendar size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black tracking-widest uppercase text-zinc-700 mb-1.5">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Record bank codes, depositor identity, etc."
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    className="w-full bg-white border border-zinc-200 rounded-2xl p-4 text-xs font-bold outline-none focus:ring-4 focus:border-[#C82A2B] focus:ring-4 focus:ring-[#C82A2B]/10 transition-all text-foreground shadow-sm"
                  />
                </div>
              </div>

              <div className="flex gap-4 pt-4 border-t border-zinc-100 mt-4 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="flex-1 rounded-2xl h-12"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSubmittingPayment}
                  className="flex-1 rounded-2xl h-12 bg-[#C82A2B]"
                >
                  Record Payment
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* 2. View Payment History Modal Dialog */}
      {isHistoryModalOpen && selectedQuotation && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
          <Card variant="solid" className="w-full max-w-2xl p-6 md:p-8 animate-in fade-in zoom-in-95 duration-200 rounded-[2.5rem] border border-zinc-200 max-h-[85vh] flex flex-col relative overflow-hidden"><div className="h-1.5 w-full bg-gradient-to-r from-[#801416] via-[#C82A2B] to-[#9E1B1D] absolute top-0 left-0 right-0" />
            <div className="flex items-center justify-between mb-6 border-b border-zinc-100 pb-4 shrink-0">
              <div>
                <h3 className="text-xl font-black italic tracking-tight text-zinc-900">Payment Transactions</h3>
                <p className="text-[10px] text-[#9E1B1D] font-black uppercase tracking-wider mt-0.5">
                  History for {selectedQuotation.quotation_no} - {selectedQuotation.title}
                </p>
              </div>
              <button
                onClick={() => setIsHistoryModalOpen(false)}
                className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 transition-colors flex items-center justify-center text-zinc-500"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 space-y-4 no-scrollbar py-2">
              <div className="grid grid-cols-3 gap-4 bg-zinc-50 rounded-2xl p-4 border border-zinc-200 shrink-0 text-center">
                <div>
                  <span className="block text-[9px] font-black text-zinc-400 uppercase tracking-widest">Quote Value</span>
                  <span className="font-black text-sm text-zinc-900">₹{parseFloat(selectedQuotation.final_quote_value as any || 0).toFixed(2)}</span>
                </div>
                <div>
                  <span className="block text-[9px] font-black text-zinc-400 uppercase tracking-widest font-black">Total Paid</span>
                  <span className="font-black text-sm text-emerald-600">₹{parseFloat(selectedQuotation.paid_amount as any || 0).toFixed(2)}</span>
                </div>
                <div>
                  <span className="block text-[9px] font-black text-zinc-400 uppercase tracking-widest">Balance</span>
                  <span className="font-black text-sm text-amber-600">₹{Math.max(0, selectedQuotation.final_quote_value - (selectedQuotation.paid_amount || 0)).toFixed(2)}</span>
                </div>
              </div>

              <h4 className="text-[10px] font-black tracking-widest uppercase text-zinc-400 mt-6 mb-2">Ledger Logs</h4>

              {isLoadingHistory ? (
                <div className="space-y-3 py-6">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-16 bg-zinc-50 border border-zinc-100 rounded-2xl animate-pulse" />
                  ))}
                </div>
              ) : paymentHistory.length > 0 ? (
                <div className="space-y-3">
                  {paymentHistory.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 border border-zinc-100 rounded-2xl hover:bg-[#FFF1F1]/5 transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <CreditCard size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm text-zinc-800">₹{parseFloat(p.amount as any || 0).toFixed(2)}</span>
                            <span className="text-[9px] font-black uppercase bg-zinc-100 px-2 py-0.5 rounded text-zinc-600 tracking-wider">
                              {p.payment_method}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 font-medium mt-1">
                            {p.notes || 'No notes added'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          {p.reference_no && (
                            <div className="text-[10px] font-mono font-bold text-zinc-400 uppercase">
                              Ref: {p.reference_no}
                            </div>
                          )}
                          <div className="text-[10px] text-zinc-400 font-bold mt-1 flex items-center gap-1 justify-end">
                            <Calendar size={10} />
                            {formatDate(p.paid_at)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCancelPayment(p.id)}
                          className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-500 text-red-600 hover:text-white border border-red-100 transition-all font-black uppercase text-[10px] tracking-wider flex items-center gap-1.5"
                          title="Cancel/Delete Payment"
                        >
                          <Trash2 size={13} strokeWidth={2.5} />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-16 border border-dashed border-zinc-200 rounded-2xl">
                  <FileText className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
                  <p className="text-sm font-black italic text-zinc-900">No payments recorded yet</p>
                  <p className="text-xs text-zinc-400 font-bold mt-1">
                    Click &quot;Record Payment&quot; to register a deposit line.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-zinc-100 mt-6 shrink-0">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsHistoryModalOpen(false)}
                className="w-full rounded-2xl h-12"
              >
                Close History
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
