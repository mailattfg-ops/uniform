'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { DataTable, Column, SortInfo } from '@/components/ui/DataTable';
import { PageActionsMenu } from '@/components/ui/PageActionsMenu';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { DateRangeFilter, DateFilterValue, matchesDateFilter } from '@/components/ui/DateRangeFilter';
import { formatDate, formatContactPerson, formatPhoneNumber } from '@/lib/formatters';
import { 
  Phone, User, ExternalLink, Eye, Sparkles, Clock, CheckCircle2, FileText, Calendar,
  MoreVertical, Send, Check, ShieldCheck, Lock, Edit3, MessageSquare, AlertCircle, X, ChevronRight, Loader2, Snowflake, Globe, Building2
} from 'lucide-react';
import { SectorManagementModal } from '@/components/entities/SectorManagementModal';
import { BranchZoneManagementModal } from '@/components/entities/BranchZoneManagementModal';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { ContactPhoneLink } from '@/components/ui/ContactPhoneLink';
import { CustomerRiskFavBadge } from '@/components/ui/CustomerRiskFavBadge';
import { 
  Lead, 
  Industry, 
  Employee, 
  Branch, 
  Zone,
  LeadViewModal,
  LeadFormModal
} from '../leads/page';

export default function DealsRegistryPage() {
  const searchParams = useSearchParams();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [stageFilter, setStageFilter] = useState<'ALL' | 'NEW_DEALS' | 'SO_DRAFT' | 'PENDING_BM_APPROVAL' | 'SO_APPROVED' | 'PENDING_CORP_APPROVAL'>('ALL');
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [selectedIndustry, setSelectedIndustry] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ preset: 'ALL' });

  // Modal States
  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);

  // SO Deal Workflow Modals
  const [remarksModalDeal, setRemarksModalDeal] = useState<Lead | null>(null);
  const [remarksModalQuotation, setRemarksModalQuotation] = useState<any | null>(null);
  const [isRemarksReadOnly, setIsRemarksReadOnly] = useState<boolean>(false);

  const [bmApprovalDeal, setBmApprovalDeal] = useState<Lead | null>(null);
  const [bmApprovalQuotation, setBmApprovalQuotation] = useState<any | null>(null);

  const [corpApprovalDeal, setCorpApprovalDeal] = useState<Lead | null>(null);
  const [corpApprovalQuotation, setCorpApprovalQuotation] = useState<any | null>(null);

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isSectorModalOpen, setIsSectorModalOpen] = useState(false);
  const [isBranchZoneModalOpen, setIsBranchZoneModalOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('user');
      if (stored) {
        const u = JSON.parse(stored);
        setCurrentUser(u);
        const r = (u.role || '').toLowerCase();
        const perms = Array.isArray(u.permissions) ? u.permissions : [];
        const isAdmin = r === 'admin' || r === 'super admin' || r === 'superadmin' || r === 'corporate' || perms.includes('all');
        if (!isAdmin && u.branchId) {
          setSelectedBranch(String(u.branchId));
        }
      }
    } catch (e) {
      console.error('Failed to parse current user from localStorage:', e);
    }
  }, []);

  // Fetch master data, leads, quotations, and payments
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [leadsRes, indRes, empRes, brRes, zonesRes, quotesRes, paymentsRes, custRes] = await Promise.all([
        api.get('/leads'),
        api.get('/industries').catch(() => ({ data: [] })),
        api.get('/employees').catch(() => ({ data: [] })),
        api.get('/branches').catch(() => ({ data: [] })),
        api.get('/zones').catch(() => ({ data: [] })),
        api.get('/quotations').catch(() => ({ data: [] })),
        api.get('/payments').catch(() => ({ data: [] })),
        api.get('/organizations').catch(() => ({ data: [] }))
      ]);

      setLeads(leadsRes.data || []);
      setIndustries(indRes.data || []);
      setEmployees(empRes.data || []);
      setBranches(brRes.data || []);
      setZones(zonesRes.data || []);
      setQuotations(quotesRes.data || []);
      setPayments(paymentsRes.data || []);
      setCustomers(custRes.data || []);
    } catch (err: any) {
      console.error('Failed to load deals data:', err);
      toast.error('Failed to load deals registry');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Deep link auto open via ?id=...
  useEffect(() => {
    if (searchParams && leads.length > 0) {
      const idParam = searchParams.get('id');
      if (idParam) {
        const id = parseInt(idParam, 10);
        const match = leads.find(l => l.id === id);
        if (match) {
          setViewingLead(match);
        }
      }
    }
  }, [searchParams, leads]);

  const userRole = (currentUser?.role || '').toLowerCase();
  const userPermissions: string[] = Array.isArray(currentUser?.permissions) ? currentUser.permissions : [];
  const isSuperAdmin = userRole === 'admin' || userRole === 'super admin' || userRole === 'superadmin' || userPermissions.includes('all');
  // HQ approval: only designated HQ staff (approve_hq_deals), not Branch Managers
  const isCorporate = isSuperAdmin || userPermissions.includes('approve_hq_deals');
  // HQ approval staff (not Admin, no branch): their Deals list is only what was sent to HQ
  const isHqApproverOnly = !isSuperAdmin && userPermissions.includes('approve_hq_deals') && !currentUser?.branchId;
  const isBranchManager = isSuperAdmin || (!isHqApproverOnly && (userRole.includes('branch manager') || userRole.includes('manager') || userPermissions.includes('manage_branch') || userPermissions.includes('submit_quotations_ops')));
  const canManageLeads = isSuperAdmin || userPermissions.includes('manage_leads');

  // Available zones filtered by selected branch
  const availableFilterZones = useMemo(() => {
    const effectiveBranch = (!isSuperAdmin && currentUser?.branchId) ? String(currentUser.branchId) : selectedBranch;
    if (effectiveBranch === 'ALL') return zones;
    return zones.filter(z => String(z.branch_id) === effectiveBranch);
  }, [zones, selectedBranch, isSuperAdmin, currentUser?.branchId]);

  // Helper to calculate financials and the exact Sales Order deal lifecycle stage
  const getDealFinancials = useCallback((l: Lead) => {
    const matchedQuotes = l.id < 0
      ? quotations.filter(q => q.id === -l.id)
      : quotations.filter(q =>
          (l.organization_id && q.organization_id === l.organization_id) ||
          (q.lead_id && q.lead_id === l.id) ||
          ((q.organizations as any)?.name && (q.organizations as any)?.name.toLowerCase() === l.name.toLowerCase())
        );

    const quoteAmount = matchedQuotes.reduce((sum, q) => sum + (parseFloat(q.final_quote_value) || 0), 0);
    const quoteIds = matchedQuotes.map(q => q.id);
    const matchedPayments = payments.filter(p => quoteIds.includes(p.quotation_id));
    const paymentAdvance = matchedPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);

    // Prefer an active (non-CORP_APPROVED) Approved quotation so repeat orders are never shadowed by an older converted quote
    const activeApprovedQuote = matchedQuotes.find(
      q => q.status === 'Approved' && q.metrics_summary?.so_deal_stage !== 'CORP_APPROVED'
    );
    const approvedQuote = activeApprovedQuote || matchedQuotes.find(q => q.status === 'Approved') || matchedQuotes[0];
    const hasApprovedQuote = matchedQuotes.some(q => q.status === 'Approved');
    const quotePaid = parseFloat(approvedQuote?.paid_amount || '0');
    const advanceAmount = quotePaid > 0 ? quotePaid : paymentAdvance;
    const hasAdvance = advanceAmount > 0;

    // Retrieve SO deal stage from quotation metrics_summary
    const stageFromMeta = approvedQuote?.metrics_summary?.so_deal_stage;
    let dealStage: 'NEW_DEALS' | 'SO_DRAFT' | 'PENDING_BM_APPROVAL' | 'SO_APPROVED' | 'PENDING_CORP_APPROVAL' | 'CORP_APPROVED';

    if (stageFromMeta) {
      dealStage = stageFromMeta;
    } else if (hasApprovedQuote && hasAdvance) {
      dealStage = 'NEW_DEALS';
    } else {
      dealStage = 'NEW_DEALS';
    }

    const isCorporateApproved =
      dealStage === 'CORP_APPROVED' ||
      (l.status === 'SO Converted Deals' && !activeApprovedQuote);

    return {
      quoteAmount,
      advanceAmount,
      quoteCount: matchedQuotes.length,
      matchedQuotes,
      approvedQuote,
      hasApprovedQuote,
      hasAdvance,
      dealStage,
      isCorporateApproved
    };
  }, [quotations, payments]);

  // All Deals: includes active leads & quotes with payment.
  // Rule: When corporate approves, the deal disappears from the Deals registry table!
  const allDeals = useMemo(() => {
    const dealsFromLeads = leads.filter(l => {
      if (l.status === 'SO Converted Deals') return false;
      if (l.status === 'Deals') return true;
      const hasActiveApprovedQuote = quotations.some(q => 
        q.status === 'Approved' &&
        q.metrics_summary?.so_deal_stage !== 'CORP_APPROVED' && (
          (l.organization_id && q.organization_id === l.organization_id) ||
          (q.lead_id && q.lead_id === l.id) ||
          ((q.organizations as any)?.name && (q.organizations as any)?.name.toLowerCase() === l.name.toLowerCase())
        )
      );
      return hasActiveApprovedQuote;
    });

    const representedQuoteIds = new Set<number>();
    for (const l of dealsFromLeads) {
      const fin = getDealFinancials(l);
      if (fin.approvedQuote?.id) representedQuoteIds.add(fin.approvedQuote.id);
    }

    const approvedQuotesWithoutLead = quotations.filter(q => {
      if (q.status !== 'Approved') return false;
      if (q.metrics_summary?.so_deal_stage === 'CORP_APPROVED') return false;
      return !representedQuoteIds.has(q.id);
    });

    const synthesizedDeals: Lead[] = approvedQuotesWithoutLead.map(q => {
      const org = q.organizations as any;
      return {
        id: -q.id,
        name: org?.name || `Customer #${q.organization_id}`,
        phone: org?.phone || org?.contact_number || '',
        contact_person: org?.contact_person || '',
        status: 'Deals',
        organization_id: q.organization_id,
        organizations: org,
        is_risk: org?.is_risk,
        is_special: org?.is_special,
        client_tag: org?.client_tag,
        branch_id: q.branch_id || org?.branch_id || null,
        zone_id: (q as any).zone_id || org?.zone_id || null,
        industry_id: org?.industry_id || null,
        created_at: q.created_at,
        updated_at: q.updated_at || q.created_at,
        remarks: [{
          date: formatDate(q.created_at),
          time: '',
          text: `Quotation #${q.quotation_no} approved.`,
          stage: 'Deals',
          response_type: 'positive'
        }],
        is_cold: false
      } as any;
    });

    const rawList = [...dealsFromLeads, ...synthesizedDeals];

    // Filter out deals that have already been Corporate Approved (they disappear from Deals table)
    let activeList = rawList.filter(d => {
      const fin = getDealFinancials(d);
      return !fin.isCorporateApproved;
    });

    // Each branch staff should see only their branch deals
    if (!isSuperAdmin && currentUser?.branchId) {
      activeList = activeList.filter(d => {
        const bId = String(d.branch_id || d.employees?.branch_id || '');
        return bId === String(currentUser.branchId);
      });
    }

    // HQ approval staff see a deal only once it has been sent for HQ approval
    if (isHqApproverOnly) {
      activeList = activeList.filter(d => getDealFinancials(d).dealStage === 'PENDING_CORP_APPROVAL');
    }

    return activeList;
  }, [leads, quotations, getDealFinancials, isSuperAdmin, currentUser?.branchId, isHqApproverOnly]);

  // Stage counts for filter options
  const stageCounts = useMemo(() => {
    let all = allDeals.length;
    let newDeals = 0;
    let soDraft = 0;
    let pendingBm = 0;
    let soApproved = 0;
    let pendingCorp = 0;

    for (const l of allDeals) {
      const { dealStage } = getDealFinancials(l);
      if (dealStage === 'NEW_DEALS') newDeals++;
      else if (dealStage === 'SO_DRAFT') soDraft++;
      else if (dealStage === 'PENDING_BM_APPROVAL') pendingBm++;
      else if (dealStage === 'SO_APPROVED') soApproved++;
      else if (dealStage === 'PENDING_CORP_APPROVAL') pendingCorp++;
    }
    return { all, newDeals, soDraft, pendingBm, soApproved, pendingCorp };
  }, [allDeals, getDealFinancials]);

  // Filtered Deals
  const filteredDeals = useMemo(() => {
    return allDeals.filter(l => {
      // 0. Stage / Deal Type filter
      if (stageFilter !== 'ALL') {
        const { dealStage } = getDealFinancials(l);
        if (dealStage !== stageFilter) return false;
      }
      // 1. Branch filter
      if (selectedBranch !== 'ALL') {
        const bId = String(l.branch_id || l.employees?.branch_id || '');
        if (bId !== selectedBranch) return false;
      }
      // 2. Zone filter
      if (selectedZone !== 'ALL') {
        const zId = String(l.zone_id || '');
        if (zId !== selectedZone) return false;
      }
      // 3. Sector / Industry filter
      if (selectedIndustry !== 'ALL') {
        const indId = String(l.industry_id || '');
        if (indId !== selectedIndustry) return false;
      }
      // 4. Date filter
      if (!matchesDateFilter(l.created_at, dateFilter)) {
        return false;
      }
      return true;
    });
  }, [allDeals, stageFilter, selectedBranch, selectedZone, selectedIndustry, dateFilter, getDealFinancials]);

  // Send for BM Approval Handler
  const handleSendToBm = async (deal: Lead, quote: any) => {
    if (!quote?.id) {
      toast.error('No approved quotation found for this deal');
      return;
    }
    if (!window.confirm(`Submit Quotation #${quote.quotation_no} to Branch Manager for SO approval?\n\nOnce submitted, item remarks cannot be edited.`)) {
      return;
    }
    const loadingToast = toast.loading('Submitting deal to Branch Manager...');
    try {
      await api.put(`/quotations/${quote.id}/submit-so-draft`);
      toast.success('Deal submitted to Branch Manager! It is now locked from branch editing.', { id: loadingToast });
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to submit deal to Branch Manager', { id: loadingToast });
    }
  };

  // Send for HQ Approval Handler
  const handleSendToCorporate = async (deal: Lead, quote: any) => {
    if (!quote?.id) {
      toast.error('No approved quotation found for this deal');
      return;
    }
    if (!window.confirm(`Submit BM Approved Deal for Quotation #${quote.quotation_no} to HQ for final approval?`)) {
      return;
    }
    const loadingToast = toast.loading('Submitting deal to HQ...');
    try {
      await api.put(`/quotations/${quote.id}/submit-so-corporate`);
      toast.success('Deal submitted to HQ for final approval!', { id: loadingToast });
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to submit deal to HQ', { id: loadingToast });
    }
  };

  // Print Handlers
  const printTriggerRef = useRef<(() => void) | null>(null);
  const userReportTriggerRef = useRef<(() => void) | null>(null);
  const handlePrintDeals = (sortedData?: Lead[], currentSort?: SortInfo<Lead> | null) => {
    const dataToPrint = (sortedData && sortedData.length > 0) ? sortedData : filteredDeals;
    const printedAt = formatDate(new Date(), true);

    const activeBranchName = selectedBranch === 'ALL'
      ? 'All Branches'
      : branches.find(b => String(b.id) === selectedBranch)?.name || `Branch #${selectedBranch}`;

    const rowsHtml = dataToPrint.map((l, idx) => {
      const fin = getDealFinancials(l);
      let stageLabel = 'New Deals';
      let badgeBg = '#f0fdfa';
      let badgeColor = '#0d9488';

      if (fin.dealStage === 'SO_DRAFT') {
        stageLabel = 'Draft';
        badgeBg = '#fef3c7';
        badgeColor = '#92400e';
      } else if (fin.dealStage === 'PENDING_BM_APPROVAL') {
        stageLabel = 'Pending BM Approval';
        badgeBg = '#fff7ed';
        badgeColor = '#c2410c';
      } else if (fin.dealStage === 'SO_APPROVED') {
        stageLabel = 'BM Approved Deals';
        badgeBg = '#e0e7ff';
        badgeColor = '#3730a3';
      } else if (fin.dealStage === 'PENDING_CORP_APPROVAL') {
        stageLabel = 'Pending HQ Approval';
        badgeBg = '#f3e8ff';
        badgeColor = '#6b21a8';
      }

      return `
      <tr>
        <td style="text-align: center; color: #718096; font-size: 10px;">${idx + 1}</td>
        <td style="font-size: 10px; color: #4a5568; text-align: center; vertical-align: middle;">${formatDate(l.created_at)}</td>
        <td style="font-weight: 800; color: #1a202c; font-size: 11px;">
          <div>${l.name}</div>
          ${(() => {
            const indName = l.industries?.name || (zones && industries.find(ind => ind.id === l.industry_id)?.name);
            return indName ? `<div style="font-size: 8px; color: #9E1B1D; font-weight: bold; text-transform: uppercase;">${indName}</div>` : '';
          })()}
        </td>
        <td style="font-size: 10px; color: #4a5568; text-align: center;">${l.zones?.name || (zones.find(z => z.id === l.zone_id)?.name) || '—'}</td>
        <td style="font-size: 10px; color: #4a5568;">
          <div style="font-weight: 700; color: #1a202c;">${formatContactPerson(l.contact_person, l.contact_title)}</div>
          ${l.contact_designation ? `<div style="color: #a0aec0; font-size: 8px;">${l.contact_designation}</div>` : ''}
          ${l.phone ? `<div style="color: #C82A2B; font-family: monospace; font-size: 9px; font-weight: bold; margin-top: 2px;">${formatPhoneNumber(l.phone, l.country || 'India')}</div>` : ''}
        </td>
        <td style="font-size: 10px; color: #4a5568;">${l.employees?.full_name || 'Unassigned'}</td>
        <td style="text-align: center;">
          <span style="display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 9px; font-weight: bold; text-transform: uppercase; background: ${badgeBg}; color: ${badgeColor};">${stageLabel}</span>
        </td>
        <td style="font-size: 10px; font-family: monospace; font-weight: bold; text-align: right; color: #1a202c;">
          ₹${fin.quoteAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </td>
        <td style="font-size: 10px; font-family: monospace; font-weight: bold; text-align: right; color: #047857;">
          ₹${fin.advanceAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </td>
      </tr>
    `;}).join('');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Deals Commercial Registry - Forma Apparels</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fff; color: #1a202c; padding: 24px; font-size: 11px; }
    @page { size: landscape; margin: 8mm; }
    .report-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #9E1B1D; padding-bottom: 14px; margin-bottom: 14px; }
    .brand-title { font-size: 22px; font-weight: 900; color: #9E1B1D; }
    .brand-subtitle { font-size: 9px; text-transform: uppercase; letter-spacing: 2px; color: #C82A2B; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th { background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px; font-size: 9px; text-transform: uppercase; font-weight: 800; color: #9E1B1D; }
    td { border: 1px solid #e2e8f0; padding: 6px 10px; }
    tr:nth-child(even) { background: #f8fafc; }
  </style>
</head>
<body>
  <div class="report-header">
    <div>
      <div class="brand-title">FORMA APPARELS</div>
      <div class="brand-subtitle">Commercial Operations &amp; Deals Registry</div>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 12px; font-weight: bold; color: #9E1B1D;">Branch: ${activeBranchName}</div>
      <div style="font-size: 9px; color: #718096; margin-top: 2px;">Printed: ${printedAt}</div>
      <div style="font-size: 9px; font-weight: bold; color: #047857;">Total Deals: ${dataToPrint.length}</div>
      ${currentSort?.headerLabel && currentSort.headerLabel !== 'Default' ? `<div style="font-size: 9px; color: #C82A2B; font-weight: bold; margin-top: 2px;">Sorted by: ${currentSort.headerLabel} (${currentSort.direction === 'asc' ? 'Ascending' : 'Descending'})</div>` : ''}
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width: 30px;">#</th>
        <th style="text-align: center; vertical-align: middle;">Date</th>
        <th style="text-align: left;">Customer Name</th>
        <th style="text-align: center;">Zone</th>
        <th style="text-align: left;">Contact</th>
        <th>Sales Person</th>
        <th style="text-align: center;">Status</th>
        <th style="text-align: right;">Amount</th>
        <th style="text-align: right;">Adv.Received</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="9" style="text-align: center; padding: 24px; color: #a0aec0;">No deals found matching filter criteria</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;

    const printWin = window.open('', '_blank');
    if (!printWin) {
      toast.error('Pop-up blocked. Please allow pop-ups to print deals.');
      return;
    }
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 400);
  };

  // Table Columns
  const columns: Column<Lead>[] = useMemo(() => [
    {
      header: 'Date',
      className: 'w-[110px] whitespace-nowrap text-center',
      sortValue: (l) => l.created_at || '',
      accessor: (l) => (
        <span className="text-xs font-bold text-zinc-800 whitespace-nowrap block text-center">
          {formatDate(l.created_at)}
        </span>
      )
    },
    {
      header: 'Customer Name',
      className: 'min-w-[170px] max-w-[260px] text-left',
      sortValue: (l) => l.name,
      accessor: (l) => {
        const fin = getDealFinancials(l);
        const quote = fin.approvedQuote;
        const linkedCust = customers.find(c => 
          (l.organization_id && String(c.id) === String(l.organization_id)) ||
          (quote?.organization_id && String(c.id) === String(quote.organization_id)) ||
          (quote?.organizations?.id && String(c.id) === String(quote.organizations.id)) ||
          (c.name && l.name && c.name.toLowerCase().trim() === l.name.toLowerCase().trim()) ||
          (c.name && quote?.organizations?.name && c.name.toLowerCase().trim() === quote.organizations.name.toLowerCase().trim())
        ) || (quote?.organizations as any) || (l as any).organizations;

        const isRisk = Boolean(
          (linkedCust as any)?.is_risk === true || (linkedCust as any)?.is_risk === 'true' || (linkedCust as any)?.is_risk === 1 ||
          (linkedCust as any)?.client_tag === 'risk' ||
          (quote?.organizations as any)?.is_risk === true || (quote?.organizations as any)?.is_risk === 'true' || (quote?.organizations as any)?.is_risk === 1 ||
          (quote?.organizations as any)?.client_tag === 'risk' ||
          (l as any).organizations?.is_risk === true || (l as any).organizations?.is_risk === 'true' || (l as any).organizations?.is_risk === 1 ||
          (l as any).organizations?.client_tag === 'risk' ||
          (l as any).is_risk === true || (l as any).is_risk === 'true' || (l as any).is_risk === 1 ||
          (l as any).client_tag === 'risk'
        );

        const isSpecial = Boolean(
          (linkedCust as any)?.is_special === true || (linkedCust as any)?.is_special === 'true' || (linkedCust as any)?.is_special === 1 ||
          (linkedCust as any)?.client_tag === 'special' ||
          (quote?.organizations as any)?.is_special === true || (quote?.organizations as any)?.is_special === 'true' || (quote?.organizations as any)?.is_special === 1 ||
          (quote?.organizations as any)?.client_tag === 'special' ||
          (l as any).organizations?.is_special === true || (l as any).organizations?.is_special === 'true' || (l as any).organizations?.is_special === 1 ||
          (l as any).organizations?.client_tag === 'special' ||
          (l as any).is_special === true || (l as any).is_special === 'true' || (l as any).is_special === 1 ||
          (l as any).client_tag === 'special'
        );

        const industryName = l.industries?.name || industries.find(ind => ind.id === l.industry_id)?.name;
        return (
          <div className="min-w-0 text-left flex flex-col items-start">
            <div className="flex items-center gap-1.5 max-w-full">
              <p className="font-bold text-xs md:text-sm tracking-tight text-zinc-900 truncate" title={l.name}>
                {l.name}
              </p>
              <CustomerRiskFavBadge 
                isRisk={isRisk} 
                isSpecial={isSpecial} 
                clientTag={linkedCust?.client_tag}
                customer={linkedCust} 
                size={18} 
              />
            </div>
            {(industryName || l.is_cold) && (
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap w-full">
                {industryName && (
                  <span className="text-[10px] font-bold text-[#9E1B1D] uppercase tracking-wider truncate">
                    {industryName}
                  </span>
                )}
                {l.is_cold && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md text-[8px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
                    <Snowflake size={8} className="text-rose-500 shrink-0" />
                    <span>Cold</span>
                  </span>
                )}
              </div>
            )}
          </div>
        );
      }
    },
    {
      header: 'Zone',
      className: 'w-[110px] whitespace-nowrap text-center',
      sortValue: (l) => l.zones?.name || (zones.find(z => z.id === l.zone_id)?.name) || '',
      accessor: (l) => {
        const zoneName = l.zones?.name || zones.find(z => z.id === l.zone_id)?.name;
        return zoneName ? (
          <div className="text-xs font-medium text-zinc-700 truncate text-center" title={zoneName}>
            <span className="truncate">{zoneName}</span>
          </div>
        ) : (
          <div className="text-center">
            <span className="text-zinc-400 text-xs italic font-medium">—</span>
          </div>
        );
      }
    },
    {
      header: 'Contact',
      className: 'w-[175px] min-w-[160px] max-w-[185px] whitespace-nowrap text-left',
      sortValue: (l) => l.contact_person || l.phone || '',
      accessor: (l) => {
        if (!l.contact_person && !l.phone && !l.contact_designation) {
          return (
            <div className="text-left">
              <span className="text-zinc-400 text-xs italic font-medium">—</span>
            </div>
          );
        }

        const contactText = `${l.contact_person ? formatContactPerson(l.contact_person, l.contact_title) : ''}${l.contact_designation ? ` (${l.contact_designation})` : ''}`;
        const fullTooltip = [contactText, l.phone].filter(Boolean).join(' • ');

        return (
          <div 
            className="flex flex-col items-start justify-center text-left min-w-0 w-[175px] max-w-[175px] overflow-hidden"
            title={fullTooltip}
          >
            {(l.contact_person || l.contact_designation) && (
              <span 
                className="text-xs font-bold text-zinc-900 truncate block w-full cursor-default" 
                title={contactText}
              >
                {l.contact_person ? formatContactPerson(l.contact_person, l.contact_title) : ''}
                {l.contact_designation && (
                  <span className="text-[10px] text-zinc-500 font-normal ml-1">({l.contact_designation})</span>
                )}
              </span>
            )}
            {l.phone && (
              <div className="mt-0.5 truncate w-full" title={l.phone}>
                <ContactPhoneLink phone={l.phone} country={l.country || 'India'} name={l.contact_person || l.name} />
              </div>
            )}
          </div>
        );
      }
    },
    {
      header: 'Sales Person',
      className: 'min-w-[140px] whitespace-nowrap text-center',
      sortValue: (l) => l.employees?.full_name || '',
      accessor: (l) => (
        l.employees ? (
          <div className="min-w-0 max-w-[180px] text-center flex flex-col items-center mx-auto">
            <p className="text-xs font-bold text-zinc-800 truncate block" title={l.employees.full_name}>{l.employees.full_name}</p>
            {l.employees.employee_id && (
              <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider truncate block">
                {l.employees.employee_id}
              </p>
            )}
          </div>
        ) : (
          <div className="text-center">
            <span className="text-zinc-400 text-xs italic font-medium">Unassigned</span>
          </div>
        )
      )
    },
    {
      header: 'Deal Status',
      className: 'w-[180px] whitespace-nowrap text-center',
      sortValue: (l) => getDealFinancials(l).dealStage,
      accessor: (l) => {
        const { dealStage } = getDealFinancials(l);

        return (
          <div 
            onClick={(e) => {
              e.stopPropagation();
              setViewingLead(l);
            }}
            className="flex items-center justify-center cursor-pointer group"
            title="Click to view deal stage pipeline log"
          >
            {dealStage === 'NEW_DEALS' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border bg-[#FFF1F1] text-[#801416] border-[#C82A2B]/25 shadow-2xs transition-transform group-hover:scale-105">
                <Sparkles size={12} className="text-[#C82A2B] shrink-0" />
                <span>New Deals</span>
              </span>
            )}

            {dealStage === 'SO_DRAFT' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border bg-amber-50 text-amber-800 border-amber-300 shadow-2xs transition-transform group-hover:scale-105">
                <FileText size={12} className="text-amber-600 shrink-0" />
                <span>Draft</span>
              </span>
            )}

            {dealStage === 'PENDING_BM_APPROVAL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border bg-orange-50 text-orange-800 border-orange-300 shadow-2xs transition-transform group-hover:scale-105">
                <Lock size={10} />
                <span>Pending BM Approval</span>
              </span>
            )}

            {dealStage === 'SO_APPROVED' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border bg-indigo-50 text-indigo-800 border-indigo-200 shadow-2xs transition-transform group-hover:scale-105">
                <CheckCircle2 size={12} className="text-indigo-600 shrink-0" />
                <span>BM Approved Deals</span>
              </span>
            )}

            {dealStage === 'PENDING_CORP_APPROVAL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border bg-purple-50 text-purple-800 border-purple-200 shadow-2xs transition-transform group-hover:scale-105">
                <ShieldCheck size={10} />
                <span>Pending HQ Approval</span>
              </span>
            )}

            {dealStage === 'CORP_APPROVED' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border bg-emerald-50 text-emerald-800 border-emerald-200 shadow-2xs transition-transform group-hover:scale-105">
                <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                <span>Corporate Approved</span>
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Amount',
      className: 'w-[140px] whitespace-nowrap text-right',
      sortValue: (l) => getDealFinancials(l).quoteAmount,
      accessor: (l) => {
        const { quoteAmount } = getDealFinancials(l);
        return (
          <div className="text-right">
            <span className="text-sm md:text-base font-mono font-medium text-zinc-900 tracking-tight tabular-nums">
              {quoteAmount > 0 ? quoteAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
            </span>
          </div>
        );
      }
    },
    {
      header: 'Adv.Received',
      className: 'w-[140px] whitespace-nowrap text-right',
      sortValue: (l) => getDealFinancials(l).advanceAmount,
      accessor: (l) => {
        const { advanceAmount } = getDealFinancials(l);
        return (
          <div className="text-right">
            <span className="text-sm md:text-base font-mono font-medium text-emerald-700 tracking-tight tabular-nums">
              {advanceAmount > 0 ? advanceAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
            </span>
          </div>
        );
      }
    },
    {
      header: 'Next Step',
      className: 'min-w-[190px] whitespace-nowrap text-center',
      sortable: false,
      accessor: (l) => {
        const fin = getDealFinancials(l);
        const quote = fin.approvedQuote;
        const stage = fin.dealStage;

        return (
          <div className="flex items-center justify-center gap-2" onClick={(e) => e.stopPropagation()}>
            {/* Primary Action Button based on Stage */}
            {stage === 'NEW_DEALS' && (
              <button
                type="button"
                onClick={() => {
                  setRemarksModalDeal(l);
                  setRemarksModalQuotation(quote);
                  setIsRemarksReadOnly(false);
                }}
                className="px-3 py-1.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer"
                title="Add remarks against each quotation item"
              >
                <span>Add Remarks</span>
              </button>
            )}

            {stage === 'SO_DRAFT' && (
              <button
                type="button"
                onClick={() => handleSendToBm(l, quote)}
                className="px-3 py-1.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer"
                title="Send Draft to Branch Manager for approval"
              >
                <span>Send for Approval</span>
              </button>
            )}

            {stage === 'PENDING_BM_APPROVAL' && (
              isBranchManager ? (
                <button
                  type="button"
                  onClick={() => {
                    setBmApprovalDeal(l);
                    setBmApprovalQuotation(quote);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer"
                  title="Check and approve Sales Order draft in Deals table"
                >
                  <span>Check & Approve</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-orange-700 bg-orange-50 border border-orange-200">
                  <Lock size={10} /> With BM
                </span>
              )
            )}

            {stage === 'SO_APPROVED' && (
              <button
                type="button"
                onClick={() => handleSendToCorporate(l, quote)}
                className="px-3 py-1.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer"
                title="BM approved. Send to HQ for final approval"
              >
                <span>Send to HQ</span>
              </button>
            )}

            {stage === 'PENDING_CORP_APPROVAL' && (
              isCorporate ? (
                <button
                  type="button"
                  onClick={() => {
                    setCorpApprovalDeal(l);
                    setCorpApprovalQuotation(quote);
                  }}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer"
                  title="HQ approve deal and release to production"
                >
                  <span>HQ Approve</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-purple-700 bg-purple-50 border border-purple-200">
                  <ShieldCheck size={10} /> With HQ
                </span>
              )
            )}
          </div>
        );
      }
    }
  ], [getDealFinancials, zones, isBranchManager, isCorporate, customers, industries]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Top Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">Deals</h1>
          </div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#9E1B1D] mt-1 font-bold">
            Commercial Deals • Initial Payments • Sales Order Conversions
          </p>
        </div>

        <div className="flex items-center gap-3">
          <PageActionsMenu
            onPrint={() => {
              if (printTriggerRef.current) {
                printTriggerRef.current();
              } else {
                handlePrintDeals(filteredDeals);
              }
            }}
            printLabel="Print Deals"
            onUserReport={() => userReportTriggerRef.current?.()}
            userReportLabel="My Report"
            extraActions={[
              {
                label: 'Sector Management',
                icon: <Globe size={15} className="text-[#9E1B1D] shrink-0" />,
                onClick: () => setIsSectorModalOpen(true),
              },
              {
                label: 'Branch & Zone Management',
                icon: <Building2 size={15} className="text-[#9E1B1D] shrink-0" />,
                onClick: () => setIsBranchZoneModalOpen(true),
              },
            ]}
          />
        </div>
      </div>

      {/* Main DataTable with standardized filters */}
      <DataTable
        columns={columns}
        data={filteredDeals}
        isLoading={isLoading}
        searchPlaceholder="Search"
        onRowClick={(deal) => {
          const fin = getDealFinancials(deal);
          setRemarksModalDeal(deal);
          setRemarksModalQuotation(fin.approvedQuote);
          setIsRemarksReadOnly(fin.dealStage !== 'NEW_DEALS' && fin.dealStage !== 'SO_DRAFT');
        }}
        onPrint={handlePrintDeals}
        hideTablePrint={true}
        printTriggerRef={printTriggerRef}
        userReportTriggerRef={userReportTriggerRef}
        headerAction={
          <div className="flex items-center gap-2 flex-wrap">
            {/* Deals Stage Filter */}
            <FilterDropdown
              label="Stage"
              allLabel="All Active Deals"
              allBadge={stageCounts.all}
              value={stageFilter}
              onChange={(val) => setStageFilter(val as any)}
              options={[
                { label: 'New Deals', value: 'NEW_DEALS', badge: stageCounts.newDeals },
                { label: 'Draft', value: 'SO_DRAFT', badge: stageCounts.soDraft },
                { label: 'Pending BM Approval', value: 'PENDING_BM_APPROVAL', badge: stageCounts.pendingBm },
                { label: 'BM Approved Deals', value: 'SO_APPROVED', badge: stageCounts.soApproved },
                { label: 'Pending HQ Approval', value: 'PENDING_CORP_APPROVAL', badge: stageCounts.pendingCorp }
              ]}
            />

            {/* 1. Branch Filter - only available to Global Admin / Corporate */}
            {isSuperAdmin && (
              <FilterDropdown
                label="Branch"
                allLabel="All Branches"
                allBadge={allDeals.length}
                value={selectedBranch}
                onChange={(val) => setSelectedBranch(val)}
                options={branches.map((b) => ({
                  label: b.name,
                  value: String(b.id),
                  badge: allDeals.filter(l => String(l.branch_id || l.employees?.branch_id || '') === String(b.id)).length
                }))}
              />
            )}

            {/* 2. Zone Filter */}
            <FilterDropdown
              label="Zone"
              allLabel="All Zones"
              allBadge={allDeals.length}
              value={selectedZone}
              onChange={(val) => setSelectedZone(val)}
              options={availableFilterZones.map(z => ({
                label: z.name,
                value: String(z.id),
                badge: allDeals.filter(l => String(l.zone_id) === String(z.id)).length
              }))}
            />

            {/* 3. Sector / Industry Filter */}
            <FilterDropdown
              label="Sector"
              allLabel={`All Sectors (${allDeals.length})`}
              value={selectedIndustry}
              onChange={(val) => setSelectedIndustry(val)}
              options={industries.map(ind => ({
                label: ind.name,
                value: String(ind.id),
                badge: allDeals.filter(l => String(l.industry_id) === String(ind.id)).length
              }))}
            />

            {/* 4. Date Filter */}
            <DateRangeFilter
              label="Date"
              value={dateFilter}
              onChange={setDateFilter}
            />
          </div>
        }
      />

      {/* Modals */}
      {viewingLead && (
        <LeadViewModal
          isOpen={true}
          lead={viewingLead}
          onClose={() => setViewingLead(null)}
          permissions={{
            canManageLeads,
            canManageFeeds: true,
            canAssignBranch: canManageLeads,
            canAssignStaff: canManageLeads,
            canSalesContact: canManageLeads,
            canManageFollowups: false,
            canManageMeetings: canManageLeads,
            canManageHotLeads: canManageLeads
          }}
          onEdit={() => {
            setEditingLead(viewingLead);
          }}
          onDelete={() => {}}
          onFeedOutcome={() => {}}
          onAssignBranch={() => {}}
          onAssignStaff={() => {}}
          onFollowUp={() => {}}
          onMeetingOutcome={() => {}}
          onConvertFeed={() => {}}
          onReload={fetchData}
        />
      )}

      {editingLead && (
        <LeadFormModal
          isOpen={true}
          onClose={() => setEditingLead(null)}
          onSubmit={async (formData) => {
            const loadingToast = toast.loading('Updating deal record...');
            try {
              await api.put(`/leads/${editingLead.id}`, formData);
              toast.success('Deal details updated successfully', { id: loadingToast });
              setEditingLead(null);
              fetchData();
            } catch (err: any) {
              toast.error(err.response?.data?.error || 'Failed to update deal', { id: loadingToast });
            }
          }}
          editingLead={editingLead}
          prefillData={null}
          industries={industries}
          branches={branches}
          zones={zones}
          employees={employees}
          currentUser={currentUser}
          userBranchId={currentUser?.branchId}
          userBranchName={currentUser?.branchName}
        />
      )}

      {/* Sales Order Item Remarks Modal (Editable or Read-Only) */}
      <SectorManagementModal
        isOpen={isSectorModalOpen}
        onClose={() => setIsSectorModalOpen(false)}
        onSaved={fetchData}
      />

      <BranchZoneManagementModal
        isOpen={isBranchZoneModalOpen}
        onClose={() => setIsBranchZoneModalOpen(false)}
        onSaved={fetchData}
      />
      {remarksModalDeal && (
        <DealItemRemarksModal
          isOpen={true}
          deal={remarksModalDeal}
          quotation={remarksModalQuotation}
          isReadOnly={isRemarksReadOnly}
          onClose={() => {
            setRemarksModalDeal(null);
            setRemarksModalQuotation(null);
          }}
          onSuccess={fetchData}
        />
      )}

      {/* Branch Manager SO Review & Approval Modal (Directly in Deals Table) */}
      {bmApprovalDeal && (
        <BmApprovalModal
          isOpen={true}
          deal={bmApprovalDeal}
          quotation={bmApprovalQuotation}
          onClose={() => {
            setBmApprovalDeal(null);
            setBmApprovalQuotation(null);
          }}
          onSuccess={fetchData}
        />
      )}

      {/* Corporate Final Approval Modal */}
      {corpApprovalDeal && (
        <CorporateApprovalModal
          isOpen={true}
          deal={corpApprovalDeal}
          quotation={corpApprovalQuotation}
          onClose={() => {
            setCorpApprovalDeal(null);
            setCorpApprovalQuotation(null);
          }}
          onSuccess={fetchData}
        />
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// SALES ORDER ITEM REMARKS MODAL
// ----------------------------------------------------------------------
function DealItemRemarksModal({
  isOpen,
  deal,
  quotation,
  isReadOnly,
  onClose,
  onSuccess
}: {
  isOpen: boolean;
  deal: Lead | null;
  quotation: any | null;
  isReadOnly: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [remarks, setRemarks] = useState<{ [key: string]: string }>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !quotation?.id) return;
    setIsLoading(true);
    api.get(`/quotations/${quotation.id}`)
      .then(res => {
        const qData = res.data?.quotation || res.data;
        const qItems = res.data?.quotation_items || qData?.quotation_items || [];
        setItems(qItems);

        // Prepopulate remarks
        const existingRemarks = qData?.metrics_summary?.item_remarks || {};
        const initialMap: { [key: string]: string } = {};
        for (const item of qItems) {
          initialMap[item.id] = existingRemarks[item.id] || '';
          if (!initialMap[item.id] && item.notes && typeof item.notes === 'string') {
            if (item.notes.startsWith('{')) {
              try {
                const parsed = JSON.parse(item.notes);
                initialMap[item.id] = parsed.branch_remarks || '';
              } catch (e) {}
            } else {
              initialMap[item.id] = item.notes;
            }
          }
        }
        setRemarks(initialMap);
      })
      .catch(err => {
        console.error('Failed to load quotation items:', err);
        toast.error('Failed to load quotation items');
      })
      .finally(() => setIsLoading(false));
  }, [isOpen, quotation?.id]);

  if (!isOpen || !deal) return null;

  const handleSave = async () => {
    setIsSaving(true);
    const loadingToast = toast.loading('Saving remarks...');
    try {
      await api.put(`/quotations/${quotation.id}/deal-item-remarks`, {
        item_remarks: remarks || {}
      });
      toast.success('Remarks saved! Deal is now in Draft status.', { id: loadingToast });
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save remarks', { id: loadingToast });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-zinc-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50/50">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-[#C82A2B]/10 text-[#C82A2B] rounded-lg">
                <FileText size={18} />
              </span>
              <h2 className="text-lg font-black text-zinc-900">
                {isReadOnly ? 'Quotation Item Remarks' : 'Add / Edit Item Remarks'}
              </h2>
              {isReadOnly && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 border border-orange-200">
                  <Lock size={10} /> Locked / Submitted
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Customer: <span className="font-bold text-zinc-800">{deal.name}</span> • Quote: <span className="font-bold text-[#C82A2B]">#{quotation?.quotation_no || '—'}</span>
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-zinc-100 rounded-xl text-zinc-400 hover:text-zinc-600 transition-colors cursor-pointer">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {isLoading ? (
            <div className="py-16 text-center">
              <Loader2 size={32} className="animate-spin text-[#C82A2B] mx-auto" />
              <p className="text-xs font-bold text-zinc-500 mt-2">Loading items...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 text-xs">
              No line items found for this quotation.
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-zinc-500">
                {isReadOnly 
                  ? 'Review the remarks recorded by the branch for each line item below.' 
                  : 'Add specific branch remarks, fabric specifications, or custom tailoring instructions against each item before submitting to the Branch Manager.'}
              </p>

              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                {items.map((it, idx) => {
                  const sb = it.size_breakdown && typeof it.size_breakdown === 'object' ? it.size_breakdown : null;
                  const notesObj = typeof it.notes === 'string' && it.notes.startsWith('{')
                    ? (() => { try { return JSON.parse(it.notes); } catch { return null; } })()
                    : null;
                  const itemName = it.manual_item_name || sb?.product_name || it.product_types?.name || it.products?.name || it.product_name || `Item #${idx + 1}`;
                  const artNumber = it.art_number || it.art_no || it.product_code || sb?.art_number || it.products?.art_number || it.product?.art_number || notesObj?.art_number || null;

                  return (
                    <div key={it.id || idx} className="p-4 hover:bg-zinc-50/50 transition-colors grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 items-start">
                      {/* Item details (left) */}
                      <div className="min-w-0">
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-zinc-100 text-zinc-700 flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-zinc-900 truncate" title={itemName}>{itemName}</h4>
                            <div className="flex items-center gap-2 flex-wrap mt-1">
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 bg-rose-50 text-[#9E1B1D] border border-rose-200 rounded">
                                Art No: {artNumber || '—'}
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                                Qty: <strong className="text-zinc-800">{it.quantity || 1}</strong>
                              </span>
                              {it.design_number && (
                                <span className="inline-block text-[10px] font-mono font-bold px-1.5 py-0.5 bg-zinc-100 text-zinc-600 rounded">
                                  Design: {it.design_number}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Remarks Input (right) */}
                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 mb-1">
                          Branch Remark / Instructions
                        </label>
                        {isReadOnly ? (
                          <div className="p-3 bg-zinc-50 rounded-xl text-xs text-zinc-800 font-medium border border-zinc-200 min-h-[48px]">
                            {remarks[it.id] || <span className="text-zinc-400 italic">No remarks entered for this item</span>}
                          </div>
                        ) : (
                          <textarea
                            value={remarks[it.id] || ''}
                            onChange={(e) => setRemarks({ ...remarks, [it.id]: e.target.value })}
                            rows={3}
                            placeholder="Enter remarks for this item (e.g. customized fit, fabric shade, pocket style, embroidery details)..."
                            className="w-full resize-y text-xs p-3 rounded-xl border border-zinc-300 focus:outline-hidden focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B] placeholder:text-zinc-400"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-zinc-100 bg-zinc-50/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-zinc-600 hover:text-zinc-800 hover:bg-zinc-100 rounded-xl transition-colors cursor-pointer"
          >
            {isReadOnly ? 'Close' : 'Cancel'}
          </button>
          {!isReadOnly && (
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || isLoading}
              className="px-5 py-2 text-xs font-black uppercase tracking-wider text-white bg-[#C82A2B] hover:bg-[#A81D1E] disabled:opacity-50 rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              <span>Save Remarks</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// BRANCH MANAGER SO REVIEW & APPROVAL MODAL (IN DEALS TABLE)
// ----------------------------------------------------------------------
function BmApprovalModal({
  isOpen,
  deal,
  quotation,
  onClose,
  onSuccess
}: {
  isOpen: boolean;
  deal: Lead | null;
  quotation: any | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [remarksMap, setRemarksMap] = useState<{ [key: string]: string }>({});
  const [bmNotes, setBmNotes] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isApproving, setIsApproving] = useState(false);

  useEffect(() => {
    if (!isOpen || !quotation?.id) return;
    setIsLoading(true);
    api.get(`/quotations/${quotation.id}`)
      .then(res => {
        const qData = res.data?.quotation || res.data;
        const qItems = res.data?.quotation_items || qData?.quotation_items || [];
        setItems(qItems);
        setRemarksMap(qData?.metrics_summary?.item_remarks || {});
      })
      .catch(err => {
        console.error('Failed to load quotation for BM review:', err);
        toast.error('Failed to load quotation items');
      })
      .finally(() => setIsLoading(false));
  }, [isOpen, quotation?.id]);

  if (!isOpen || !deal) return null;

  const handleApprove = async () => {
    setIsApproving(true);
    const loadingToast = toast.loading('Branch Manager approving SO...');
    try {
      await api.put(`/quotations/${quotation.id}/bm-approve-so`, { bm_notes: bmNotes });
      toast.success('Deal approved by Branch Manager! Returned to marketing staff to submit to HQ for final approval.', { id: loadingToast });
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to approve deal', { id: loadingToast });
    } finally {
      setIsApproving(false);
    }
  };

  const quoteTotal = parseFloat(quotation?.final_quote_value || '0');
  const advancePaid = parseFloat(quotation?.paid_amount || '0');

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-zinc-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-emerald-50/50">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-emerald-600 text-white rounded-lg">
                <CheckCircle2 size={18} />
              </span>
              <h2 className="text-lg font-black text-zinc-900">
                Branch Manager SO Review & Approval
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 border border-orange-200">
                <Lock size={10} /> Pending BM Approval
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Review line item remarks and advance payment before approving this deal.
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-zinc-100 rounded-xl text-zinc-400 hover:text-zinc-600 transition-colors cursor-pointer">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Stats Banner */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Customer</span>
              <span className="text-xs font-black text-zinc-900 block truncate mt-0.5">{deal.name}</span>
            </div>
            <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Quotation No</span>
              <span className="text-xs font-black text-[#C82A2B] font-mono block mt-0.5">#{quotation?.quotation_no}</span>
            </div>
            <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Total Quote Value</span>
              <span className="text-xs font-black text-zinc-900 font-mono block mt-0.5">₹{quoteTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block flex items-center gap-1">
                <CheckCircle2 size={10} /> Advance Paid
              </span>
              <span className="text-xs font-black text-emerald-800 font-mono block mt-0.5">₹{advancePaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>
          </div>

          {/* Items & Remarks */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-zinc-700">
              Quotation Line Items & Branch Remarks
            </h3>

            {isLoading ? (
              <div className="py-12 text-center">
                <Loader2 size={28} className="animate-spin text-emerald-600 mx-auto" />
                <p className="text-xs font-bold text-zinc-500 mt-2">Loading items...</p>
              </div>
            ) : items.length === 0 ? (
              <div className="py-8 text-center text-zinc-400 text-xs">No items found</div>
            ) : (
              <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl overflow-hidden bg-white">
                {items.map((it, idx) => {
                  const itemName = it.manual_item_name || it.product_types?.name || it.products?.name || `Item #${idx + 1}`;
                  const remark = remarksMap[it.id] || it.notes;
                  return (
                    <div key={it.id || idx} className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-zinc-100 text-zinc-700 flex items-center justify-center text-[10px] font-black">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-zinc-900">{itemName}</span>
                          <span className="text-xs text-zinc-400">({it.quantity} Pcs @ ₹{parseFloat(it.unit_price || 0).toLocaleString('en-IN')})</span>
                        </div>
                        <span className="text-xs font-black font-mono text-zinc-900">
                          ₹{parseFloat(it.total_price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="p-2.5 bg-amber-50/70 border border-amber-200/70 rounded-lg">
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block mb-0.5">
                          Branch Remark:
                        </span>
                        <p className="text-xs text-zinc-800">
                          {remark && !remark.startsWith('{') ? remark : <span className="text-zinc-400 italic">No remarks entered</span>}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* BM Notes */}
          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              Branch Manager Notes (Optional)
            </label>
            <textarea
              value={bmNotes}
              onChange={(e) => setBmNotes(e.target.value)}
              rows={2}
              placeholder="Add any instructions or remarks for HQ..."
              className="w-full text-xs p-3 rounded-xl border border-zinc-300 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 placeholder:text-zinc-400"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-zinc-100 bg-zinc-50/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-zinc-600 hover:text-zinc-800 hover:bg-zinc-100 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApprove}
            disabled={isApproving || isLoading}
            className="px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            {isApproving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            <span>Approve SO</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// CORPORATE FINAL SO APPROVAL MODAL
// ----------------------------------------------------------------------
function CorporateApprovalModal({
  isOpen,
  deal,
  quotation,
  onClose,
  onSuccess
}: {
  isOpen: boolean;
  deal: Lead | null;
  quotation: any | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [approvalNotes, setApprovalNotes] = useState('');
  const [isApproving, setIsApproving] = useState(false);

  if (!isOpen || !deal) return null;

  const handleApprove = async () => {
    setIsApproving(true);
    const loadingToast = toast.loading('HQ approving Sales Order...');
    try {
      await api.put(`/quotations/${quotation.id}/corporate-approve-so`, { approval_notes: approvalNotes });
      toast.success('Deal approved by HQ and released to Production! Deal converted and removed from Deals registry.', { id: loadingToast });
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to approve deal', { id: loadingToast });
    } finally {
      setIsApproving(false);
    }
  };

  const handleCorpReview = async (action: 'Hold' | 'Reject') => {
    if (!approvalNotes.trim()) {
      toast.error(`Please enter a reason before selecting ${action}`);
      return;
    }
    setIsApproving(true);
    const loadingToast = toast.loading(`HQ ${action === 'Hold' ? 'holding' : 'rejecting'} deal...`);
    try {
      await api.put(`/quotations/${quotation.id}/corporate-review-so`, {
        action,
        reason: approvalNotes.trim(),
      });
      toast.success(
        action === 'Hold' ? 'Deal placed on Hold by HQ.' : 'Deal rejected by HQ and returned to SO Draft.',
        { id: loadingToast }
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.error || `Failed to ${action.toLowerCase()} deal`, { id: loadingToast });
    } finally {
      setIsApproving(false);
    }
  };

  const quoteTotal = parseFloat(quotation?.final_quote_value || '0');
  const advancePaid = parseFloat(quotation?.paid_amount || '0');

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-zinc-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-purple-50/50">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-purple-600 text-white rounded-lg">
              <ShieldCheck size={18} />
            </span>
            <div>
              <h2 className="text-base font-black text-zinc-900">HQ Final SO Approval</h2>
              <p className="text-[11px] text-zinc-500">Release deal to active Production & Factory execution</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-zinc-100 rounded-xl text-zinc-400 hover:text-zinc-600 transition-colors cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-500">Customer:</span>
              <span className="font-bold text-zinc-900">{deal.name}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-zinc-500">Quotation No:</span>
              <span className="font-bold text-[#C82A2B] font-mono">#{quotation?.quotation_no}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-zinc-500">Total Value:</span>
              <span className="font-bold text-zinc-900 font-mono">₹{quoteTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-zinc-500">Advance Paid:</span>
              <span className="font-bold text-emerald-700 font-mono">₹{advancePaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>
          </div>

          <p className="text-xs text-zinc-600 leading-relaxed">
            By approving this deal, the quotation is converted into an active <strong>Production Sales Order (SO)</strong> for manufacturing, and this deal will automatically complete and disappear from the Deals registry table.
          </p>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              HQ Approval Instructions / Notes (Optional)
            </label>
            <textarea
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              rows={2}
              placeholder="Enter notes for production planning / accounts..."
              className="w-full text-xs p-3 rounded-xl border border-zinc-300 focus:outline-hidden focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 placeholder:text-zinc-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-6 py-4 border-t border-zinc-100 bg-zinc-50/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-zinc-600 hover:text-zinc-800 hover:bg-zinc-100 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleCorpReview('Hold')}
            disabled={isApproving}
            className="px-4 py-2 text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
          >
            Put on Hold
          </button>
          <button
            type="button"
            onClick={() => handleCorpReview('Reject')}
            disabled={isApproving}
            className="px-4 py-2 text-xs font-bold text-rose-700 bg-rose-100 hover:bg-rose-200 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
          >
            Reject to Draft
          </button>
          <button
            type="button"
            onClick={handleApprove}
            disabled={isApproving}
            className="px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            {isApproving ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            <span>HQ Approve & Release</span>
          </button>
        </div>
      </div>
    </div>
  );
}
