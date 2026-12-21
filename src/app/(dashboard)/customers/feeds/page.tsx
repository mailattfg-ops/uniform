'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { DataTable, Column, SortInfo } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { PageActionsMenu } from '@/components/ui/PageActionsMenu';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { 
  Plus, Compass, MapPin, Phone, Mail, User, ShieldCheck, 
  ExternalLink, Building2, ArrowRight, Clock, Snowflake, Globe
} from 'lucide-react';
import { SectorManagementModal } from '@/components/entities/SectorManagementModal';
import { BranchZoneManagementModal } from '@/components/entities/BranchZoneManagementModal';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatDate, formatContactPerson, formatPhoneNumber } from '@/lib/formatters';
import { ContactPhoneLink } from '@/components/ui/ContactPhoneLink';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { 
  Lead, 
  Industry, 
  Employee, 
  Branch, 
  Zone,
  NewFeedModal, 
  FeedOutcomeModal, 
  LeadFormModal, 
  LeadViewModal,
  AssignStaffModal,
  CustomerActivityBadge,
  getProformaGap
} from '../leads/page';

export default function FeedsRegistryPage() {
  const searchParams = useSearchParams();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [selectedFeedStatus, setSelectedFeedStatus] = useState<string>('ALL');
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [selectedIndustry, setSelectedIndustry] = useState<string>('ALL');

  // Modal States
  const [isAddingFeed, setIsAddingFeed] = useState(false);
  const [isSectorModalOpen, setIsSectorModalOpen] = useState(false);
  const [isBranchZoneModalOpen, setIsBranchZoneModalOpen] = useState(false);
  const [editingFeed, setEditingFeed] = useState<Lead | null>(null);
  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [feedOutcomeLead, setFeedOutcomeLead] = useState<Lead | null>(null);
  const [convertingFeed, setConvertingFeed] = useState<Lead | null>(null);
  const [assigningStaffLead, setAssigningStaffLead] = useState<Lead | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id: number | null }>({
    isOpen: false,
    id: null
  });

  const [currentUser, setCurrentUser] = useState<any>(null);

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

  // Fetch all leads and metadata
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [leadsRes, indRes, empRes, brRes, zonesRes] = await Promise.all([
        api.get('/leads'),
        api.get('/industries').catch(() => ({ data: [] })),
        api.get('/employees').catch(() => ({ data: [] })),
        api.get('/branches').catch(() => ({ data: [] })),
        api.get('/zones').catch(() => ({ data: [] }))
      ]);

      setLeads(leadsRes.data || []);
      setIndustries(indRes.data || []);
      setEmployees(empRes.data || []);
      setBranches(brRes.data || []);
      setZones(zonesRes.data || []);
    } catch (err: any) {
      console.error('Failed to load feeds telemetry:', err);
      toast.error('Failed to load feeds directory');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Deep-link auto opening via ?id=...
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
  const isSuperAdmin = userRole === 'admin' || userRole === 'super admin' || userRole === 'superadmin' || userRole === 'corporate' || userPermissions.includes('all');

  const canManageLeads = isSuperAdmin || userPermissions.includes('manage_leads');
  const canManageFeeds = canManageLeads || userPermissions.includes('manage_lead_stage_feeds');

  const authorName = currentUser?.fullName || currentUser?.full_name || currentUser?.username || 'Executive Agent';
  const authorDesignation = currentUser?.designation || currentUser?.role || 'Field Scouting Agent';
  const authorDepartment = currentUser?.department || 'Commercial Sales';

  // Feeds list: raw field prospect scouting feeds
  const feedsList = useMemo(() => {
    let list = leads.filter(l => l.status === 'Feeds' || l.status === 'Open Feeds' || l.status === 'Contacted Leads');
    if (!isSuperAdmin && currentUser?.branchId) {
      list = list.filter(l => String(l.branch_id || l.employees?.branch_id || '') === String(currentUser.branchId));
    }
    return list;
  }, [leads, isSuperAdmin, currentUser?.branchId]);

  // Helper to determine if an activity is initial feed creation / intake note
  const isFeedIntakeActivity = (act: any) => {
    if (!act) return false;
    const type = String(act.activity_type || act.activityType || '').toLowerCase();
    return (
      type === 'feed_note' ||
      type === 'initial_feed_note' ||
      type === 'feed_intake_note' ||
      type === 'raw feed intake' ||
      type === 'feed_creation' ||
      type === 'intake'
    );
  };

  // Helper to check if a feed has been contacted
  const isFeedContacted = useCallback((lead: Lead) => {
    if (lead.status === 'Contacted Leads' || lead.status === 'Contacted Feeds') return true;
    if (Array.isArray(lead.remarks) && lead.remarks.some((r: any) => {
      if (isFeedIntakeActivity(r)) return false;
      const actType = r.activity_type || r.activityType;
      if (actType === 'Feed Contact Outcome') return true;
      const isFeedStage = r.stage === 'Feeds' || r.stage === 'Open Feeds' || r.stage === 'Contacted Leads';
      const resp = String(r.response_type || r.responseType || r.outcome || '').toLowerCase();
      const hasValidOutcome = resp === 'positive' || resp === 'negative' || (resp && resp !== 'hold' && resp !== 'intake' && resp !== 'none');
      return isFeedStage && hasValidOutcome;
    })) {
      return true;
    }
    return false;
  }, []);

  // Feeds with no follow-up: open feeds that have not been contacted yet
  const isNoFollowupFeed = useCallback((lead: Lead) => {
    return !isFeedContacted(lead);
  }, [isFeedContacted]);

  const getRowClassName = useCallback((_l: Lead) => {
    return undefined;
  }, []);

  // Compute feed counts by status
  const feedCounts = useMemo(() => {
    let open = 0;
    let contacted = 0;
    let active = 0;
    let inactive = 0;
    feedsList.forEach(l => {
      // Returning customers are tracked only as Active/Inactive, never Open/Contacted
      if (!l.is_returning_customer) {
        if (isFeedContacted(l)) contacted++;
        else open++;
      }
      if (l.customer_activity === 'Active') active++;
      if (l.customer_activity === 'Inactive') inactive++;
    });
    return { all: feedsList.length, open, contacted, active, inactive };
  }, [feedsList, isFeedContacted]);

  // Available zones filtered by selected branch
  const availableFilterZones = useMemo(() => {
    const effectiveBranch = (!isSuperAdmin && currentUser?.branchId) ? String(currentUser.branchId) : selectedBranch;
    if (effectiveBranch === 'ALL') return zones;
    if (effectiveBranch === 'HQ') {
      const hqZones = zones.filter(z => !z.branch_id);
      return hqZones.length > 0 ? hqZones : zones;
    }
    return zones.filter(z => String(z.branch_id) === effectiveBranch);
  }, [zones, selectedBranch, isSuperAdmin, currentUser?.branchId]);

  // Filtered Feeds
  const filteredFeeds = useMemo(() => {
    return feedsList.filter(l => {
      // 1. Feed Status filter (All Feeds, Open Feeds, Contacted Feeds)
      if (selectedFeedStatus === 'OPEN' && (l.is_returning_customer || isFeedContacted(l))) return false;
      if (selectedFeedStatus === 'CONTACTED' && (l.is_returning_customer || !isFeedContacted(l))) return false;
      if (selectedFeedStatus === 'ACTIVE' && l.customer_activity !== 'Active') return false;
      if (selectedFeedStatus === 'INACTIVE' && l.customer_activity !== 'Inactive') return false;

      // 2. Branch filter & branch staff isolation
      if (!isSuperAdmin && currentUser?.branchId) {
        const bId = String(l.branch_id || l.employees?.branch_id || '');
        if (bId !== String(currentUser.branchId)) return false;
      } else if (selectedBranch !== 'ALL') {
        const selBranchObj = branches.find(b => String(b.id) === selectedBranch);
        const isSelHq = selBranchObj && ((selBranchObj as any).is_hq || String((selBranchObj as any).tier || '').toLowerCase() === 'corporate' || String(selBranchObj.name || '').toLowerCase().includes('headquarters'));
        const bId = String(l.branch_id || l.employees?.branch_id || '');
        if (isSelHq) {
          if (bId !== selectedBranch && l.branch_id && l.origin !== 'HQ') return false;
        } else if (bId !== selectedBranch) {
          return false;
        }
      }
      // 3. Zone filter
      if (selectedZone !== 'ALL') {
        const zId = String(l.zone_id || '');
        if (zId !== selectedZone) return false;
      }
      // 4. Sector / Industry filter
      if (selectedIndustry !== 'ALL') {
        const indId = String(l.industry_id || '');
        if (indId !== selectedIndustry) return false;
      }
      return true;
    });
  }, [feedsList, selectedFeedStatus, isFeedContacted, selectedBranch, selectedZone, selectedIndustry]);

  // Handle Quick Feed Creation
  const handleCreateFeed = async (feedData: any) => {
    const loadingToast = toast.loading('Logging raw field feed...');
    try {
      const res = await api.post('/leads/feed', feedData);
      toast.success('Field feed prospect recorded successfully', { id: loadingToast });
      setIsAddingFeed(false);
      fetchData();
      if (res.data?.lead) {
        setViewingLead(res.data.lead);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to submit field feed', { id: loadingToast });
      throw err;
    }
  };

  // Handle Edit Feed Profile
  const handleUpdateFeed = async (feedData: any) => {
    if (!editingFeed) return;
    const loadingToast = toast.loading('Updating feed profile...');
    try {
      const res = await api.put(`/leads/${editingFeed.id}`, {
        ...feedData,
        status: 'Feeds'
      });
      toast.success('Feed profile updated successfully!', { id: loadingToast });
      setEditingFeed(null);
      if (viewingLead && viewingLead.id === editingFeed.id) {
        setViewingLead(res.data || { ...viewingLead, ...feedData });
      }
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update feed profile', { id: loadingToast });
      throw err;
    }
  };

  // Convert Feed to Full Active Lead
  const handleConvertFeedToLead = (targetFeed: Lead) => {
    if (targetFeed.is_returning_customer) setFeedOutcomeLead(targetFeed); // convert via outcome modal, not the full lead form
    else setConvertingFeed(targetFeed);
  };

  const handleCompleteFeedConversion = async (formData: any) => {
    const loadingToast = toast.loading('Converting field feed to active lead...');
    try {
      if (convertingFeed) {
        const targetBranchId = formData.branch_id || convertingFeed.branch_id;
        await api.put(`/leads/${convertingFeed.id}`, {
          ...formData,
          status: targetBranchId ? 'New Leads' : 'Open Leads'
        });
      }
      toast.success('Feed graduated to active commercial pipeline!', { id: loadingToast });
      setConvertingFeed(null);
      if (viewingLead && viewingLead.id === convertingFeed?.id) {
        setViewingLead(null);
      }
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to convert feed', { id: loadingToast });
    }
  };

  // Delete Feed
  const handleDeleteFeed = async () => {
    if (!deleteConfirm.id) return;
    const loadingToast = toast.loading('Deleting feed prospect...');
    const id = deleteConfirm.id;
    setDeleteConfirm({ isOpen: false, id: null });
    try {
      await api.delete(`/leads/${id}`);
      toast.success('Feed removed successfully', { id: loadingToast });
      if (viewingLead && viewingLead.id === id) {
        setViewingLead(null);
      }
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete feed', { id: loadingToast });
    }
  };

  // Print & User Activity Report Handlers
  const printTriggerRef = useRef<(() => void) | null>(null);
  const userReportTriggerRef = useRef<(() => void) | null>(null);
  const handlePrintFeeds = (sortedData?: Lead[], currentSort?: SortInfo<Lead> | null) => {
    const dataToPrint = (sortedData && sortedData.length > 0) ? sortedData : filteredFeeds;
    const printedAt = formatDate(new Date(), true);

    const activeBranchName = selectedBranch === 'ALL'
      ? 'All Branches'
      : branches.find(b => String(b.id) === selectedBranch)?.name || `Branch #${selectedBranch}`;

    const rowsHtml = dataToPrint.map((l, idx) => {
      const zoneName = l.zones?.name || zones.find(z => z.id === l.zone_id)?.name;
      const locality = [l.city, l.state].filter(Boolean).join(', ') || l.city || l.state || '—';
      const contacted = l.is_returning_customer ? l.customer_activity === 'Active' : isFeedContacted(l);
      const statusLabel = l.is_returning_customer ? (l.customer_activity || 'Returning') : contacted ? 'Contacted' : 'Open';
      return `
      <tr>
        <td style="text-align: center; color: #718096; font-size: 10px;">${idx + 1}</td>
        <td style="font-weight: 800; color: #1a202c; font-size: 11px;">
          <div>${l.name}</div>
        </td>
        <td style="font-size: 10px; color: #4a5568; text-align: left;">${locality}</td>
        <td style="font-size: 10px; color: #4a5568; text-align: center;">${zoneName || '—'}</td>
        <td style="font-size: 10px; color: #4a5568; text-align: left;">
          <div style="font-weight: 600; color: #1a202c;">${formatContactPerson(l.contact_person, l.contact_title)}</div>
          ${l.contact_designation ? `<div style="color: #a0aec0; font-size: 8px;">${l.contact_designation}</div>` : ''}
          ${l.phone ? `<div style="color: #C82A2B; font-family: monospace; font-size: 9px; font-weight: bold; margin-top: 2px;">${formatPhoneNumber(l.phone, l.country || 'India')}</div>` : ''}
        </td>
        <td style="text-align: center; font-size: 10px;">
          <span style="display: inline-block; padding: 2px 8px; border-radius: 9999px; font-size: 9px; font-weight: bold; text-transform: uppercase; background: ${contacted ? '#ecfdf5' : '#fff1f1'}; color: ${contacted ? '#047857' : '#9e1b1d'}; border: 1px solid ${contacted ? '#a7f3d0' : '#fecaca'};">
            ${statusLabel}
          </span>
        </td>
        <td style="font-size: 10px; color: #4a5568;">${l.employees?.full_name || 'Scouting Agent'}</td>
      </tr>
    `;
    }).join('');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Field Feeds Intake Report - Forma Apparels</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&family=Inter:wght@400;600;700;800&display=swap');
    @page { size: landscape; margin: 12mm 10mm; }
    body { font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif; color: #1a202c; background: #fff; margin: 0; padding: 15px; font-size: 11px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 12px; border-bottom: 2px solid #C82A2B; margin-bottom: 15px; }
    .brand-title { font-size: 20px; font-weight: 800; color: #1a202c; text-transform: uppercase; letter-spacing: -0.5px; }
    .report-title { font-size: 14px; font-weight: 800; color: #C82A2B; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #FFF1F1; color: #9E1B1D; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; padding: 7px 6px; border: 1px solid #F3D4D4; text-align: left; }
    td { padding: 6px; border: 1px solid #fed7aa; vertical-align: top; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand-title">Forma Apparels ERP</div>
      <div class="report-title">Field Feeds Intake Registry</div>
      <div style="font-size: 9px; color: #718096; margin-top: 4px;">Branch: <strong>${activeBranchName}</strong> • Records: <strong>${dataToPrint.length}</strong>${currentSort?.headerLabel && currentSort.headerLabel !== 'Default' ? ` • Sorted by: <strong>${currentSort.headerLabel} (${currentSort.direction === 'asc' ? 'Ascending' : 'Descending'})</strong>` : ''}</div>
    </div>
    <div style="text-align: right; font-size: 9px; color: #718096;">Printed on: <strong>${printedAt}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width: 25px; text-align: center;">#</th>
        <th>Prospect / Organization</th>
        <th style="text-align: left;">Area/Locality</th>
        <th style="text-align: center;">Zone</th>
        <th style="text-align: left;">Contact</th>
        <th style="text-align: center;">Feed Status</th>
        <th>Scouted By</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="6" style="text-align: center; padding: 20px; color: #718096;">No field feed records matching the selected filter criteria.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;

    const printWin = window.open('', '_blank');
    if (!printWin) {
      toast.error('Pop-up blocked. Please allow pop-ups to print feeds.');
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

  // Table Columns Definition (Customer Name, Contact Person, Contact Phone, Follow-up)
  const columns: Column<Lead>[] = useMemo(() => [
    {
      header: 'Customer Name',
      className: 'min-w-[200px] max-w-[320px]',
      sortValue: (l) => l.name,
      accessor: (l) => {
        const proformaGap = l.is_returning_customer ? getProformaGap(l) : null;
        const proformaDate = l.last_proforma_date || l.dormant_since || l.last_invoice_date;
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 max-w-full">
              <p className="font-bold text-xs md:text-sm tracking-tight text-zinc-900 truncate" title={l.name}>
                {l.name}
              </p>
            </div>
            {(() => {
              const industryName = l.industries?.name || industries.find(ind => ind.id === l.industry_id)?.name;
              if (!industryName && !l.is_cold && !proformaGap) return null;
              return (
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  {industryName && (
                    <span className="text-[10px] font-bold text-[#9E1B1D] uppercase tracking-wider truncate">
                      {industryName}
                    </span>
                  )}
                  {l.is_returning_customer && proformaGap && (
                    <span
                      title={proformaDate ? `Returning customer · Last proforma: ${formatDate(proformaDate)} (${proformaGap} ago)` : 'Returning customer'}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md text-[8px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs"
                    >
                      <span>{proformaGap}</span>
                    </span>
                  )}
                  {l.is_cold && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md text-[8px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
                      <Snowflake size={8} className="text-rose-500 shrink-0" />
                      <span>Cold</span>
                    </span>
                  )}
                </div>
              );
            })()}
            {l.requirements && (
              <p className="text-[10px] text-zinc-400 font-medium truncate mt-0.5 max-w-[240px]">
                {l.requirements}
              </p>
            )}
          </div>
        );
      }
    },
    {
      header: 'Area/Locality',
      className: 'w-[160px] min-w-[140px] whitespace-nowrap text-left',
      sortValue: (l) => [l.city, l.state].filter(Boolean).join(', ') || l.city || l.state || '',
      accessor: (l) => {
        const locality = [l.city, l.state].filter(Boolean).join(', ') || l.city || l.state || '';
        const fullTooltip = [l.address, l.city, l.state, l.pincode].filter(Boolean).join(', ') || locality;
        return locality ? (
          <div className="flex items-center justify-start gap-1.5 text-xs font-bold text-zinc-800 truncate" title={fullTooltip}>
            <MapPin size={12} className="text-[#9E1B1D] shrink-0" />
            <span className="truncate">{locality}</span>
          </div>
        ) : (
          <div className="text-left">
            <span className="text-zinc-400 text-xs italic font-medium">—</span>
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
      header: 'Feed Status',
      className: 'w-[130px] min-w-[120px] whitespace-nowrap text-center',
      sortValue: (l) => l.is_returning_customer ? (l.customer_activity || 'Returning') : isFeedContacted(l) ? 'Contacted' : 'Open',
      accessor: (l) => {
        if (l.is_returning_customer) {
          const inactive = l.customer_activity === 'Inactive';
          const proformaDate = l.last_proforma_date || l.dormant_since || l.last_invoice_date;
          const gap = getProformaGap(l);
          return (
            <span
              title={proformaDate ? `Returning customer · Last proforma: ${formatDate(proformaDate)}${gap ? ` (${gap})` : ''}` : 'Returning customer'}
              className={`text-[11px] font-black uppercase tracking-wider ${inactive ? 'text-rose-700' : 'text-emerald-700'}`}
            >
              {l.customer_activity || 'Returning'}
            </span>
          );
        }
        const contacted = isFeedContacted(l);
        return (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setViewingLead(l);
            }}
            className="inline-block cursor-pointer group"
            title="Click to view feed pipeline & contact log"
          >
            {contacted ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs transition-transform group-hover:scale-105">
                Contacted
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#FFF1F1] text-[#9E1B1D] border border-[#C82A2B]/20 shadow-2xs transition-transform group-hover:scale-105">
                Open
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Follow-up',
      className: 'w-[110px] min-w-[105px] whitespace-nowrap text-center',
      accessor: (l) => (
        <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
          {/* Feed Follow-up Outcome */}
          <button
            type="button"
            onClick={() => setFeedOutcomeLead(l)}
            className="px-3.5 py-1.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98]"
            title={l.is_returning_customer ? 'Log response and convert returning customer to lead' : 'Record follow-up outcome for feed'}
          >
            <span>{l.is_returning_customer ? 'Convert' : 'Update'}</span>
          </button>
        </div>
      )
    }
  ], [zones, industries, isFeedContacted]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Top Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">Feeds</h1>
          </div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#9E1B1D] mt-1 opacity-80">
            Pre-Pipeline Field Prospect Scouting &amp; Commercial Feeds
          </p>
        </div>

        <div className="flex items-center gap-3">
          {canManageFeeds && (
            <Button
              onClick={() => setIsAddingFeed(true)}
              className="h-14 px-8 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-[1.25rem] font-black uppercase tracking-[0.15em] text-[11px] shadow-xl shadow-[#C82A2B]/25 gap-2 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Plus size={18} strokeWidth={2.5} />
              New Feed
            </Button>
          )}
          <PageActionsMenu
            onPrint={() => {
              if (printTriggerRef.current) {
                printTriggerRef.current();
              } else {
                handlePrintFeeds(filteredFeeds);
              }
            }}
            printLabel="Print Feeds"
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

      {/* Main DataTable */}
      <DataTable
        columns={columns}
        data={filteredFeeds}
        isLoading={isLoading}
        searchPlaceholder="Search"
        onRowClick={(feed) => setViewingLead(feed)}
        pinRowTop={isNoFollowupFeed}
        rowClassName={getRowClassName}
        onPrint={handlePrintFeeds}
        hideTablePrint={true}
        hidePageSizeDropdown={true}
        printTriggerRef={printTriggerRef}
        userReportTriggerRef={userReportTriggerRef}
        headerAction={
          <div className="flex items-center gap-2 flex-wrap">
            {/* 1. Feed Status Filter (All Feeds, Open Feeds, Contacted Feeds) */}
            <FilterDropdown
              label="Feed Status"
              allLabel="All Feeds"
              allBadge={feedCounts.all}
              allValue="ALL"
              value={selectedFeedStatus}
              onChange={(val) => setSelectedFeedStatus(val)}
              options={[
                { label: 'Open Feeds', value: 'OPEN', badge: feedCounts.open },
                { label: 'Contacted Feeds', value: 'CONTACTED', badge: feedCounts.contacted },
                { label: 'Active Customers', value: 'ACTIVE', badge: feedCounts.active },
                { label: 'Inactive Customers', value: 'INACTIVE', badge: feedCounts.inactive }
              ]}
            />

            {/* 2. Branch Filter - Only for Global Admins */}
            {isSuperAdmin && (
              <FilterDropdown
                label="Branch"
                allLabel="All Branches"
                allBadge={feedsList.length}
                value={selectedBranch}
                onChange={(val) => {
                  setSelectedBranch(val);
                  setSelectedZone('ALL');
                }}
                options={branches.map((b) => {
                  const isHqB = (b as any).is_hq || String((b as any).tier || '').toLowerCase() === 'corporate' || String(b.name || '').toLowerCase().includes('headquarters');
                  return {
                    label: b.name,
                    value: String(b.id),
                    badge: feedsList.filter(l => {
                      const bId = String(l.branch_id || l.employees?.branch_id || '');
                      return isHqB ? (bId === String(b.id) || !l.branch_id || l.origin === 'HQ') : bId === String(b.id);
                    }).length
                  };
                })}
              />
            )}

            {/* 3. Zone Filter */}
            <FilterDropdown
              label="Zone"
              allLabel="All Zones"
              allBadge={availableFilterZones.length}
              value={selectedZone}
              onChange={(val) => setSelectedZone(val)}
              options={availableFilterZones.map((z) => ({
                label: z.name,
                value: String(z.id),
                badge: feedsList.filter(l => String(l.zone_id) === String(z.id)).length
              }))}
            />

            {/* 4. Sector / Industry Filter */}
            <FilterDropdown
              label="Sector"
              allLabel="All Sectors"
              allBadge={feedsList.length}
              value={selectedIndustry}
              onChange={(val) => setSelectedIndustry(val)}
              options={industries.map(ind => ({
                label: ind.name,
                value: String(ind.id),
                badge: feedsList.filter(l => String(l.industry_id) === String(ind.id)).length
              }))}
            />
          </div>
        }
      />

      {/* Modals */}
      <NewFeedModal
        isOpen={isAddingFeed}
        onClose={() => setIsAddingFeed(false)}
        onSubmit={handleCreateFeed}
        branches={branches}
        zones={zones}
        industries={industries}
        authorName={authorName}
        authorDesignation={authorDesignation}
        authorDepartment={authorDepartment}
        userBranchId={currentUser?.branchId}
        userBranchName={currentUser?.branchName}
      />

      {/* Edit Feed Profile Modal */}
      {editingFeed && (
        <NewFeedModal
          isOpen={Boolean(editingFeed)}
          onClose={() => setEditingFeed(null)}
          onSubmit={handleUpdateFeed}
          editingFeed={editingFeed}
          branches={branches}
          zones={zones}
          industries={industries}
          authorName={authorName}
          authorDesignation={authorDesignation}
          authorDepartment={authorDepartment}
          userBranchId={currentUser?.branchId}
          userBranchName={currentUser?.branchName}
        />
      )}

      {feedOutcomeLead && (
        <FeedOutcomeModal
          lead={feedOutcomeLead}
          branches={branches}
          onClose={() => setFeedOutcomeLead(null)}
          onSuccess={(updatedLead) => {
            const target = updatedLead || feedOutcomeLead;
            const wasReturning = feedOutcomeLead.is_returning_customer;
            setFeedOutcomeLead(null);
            fetchData();
            if (wasReturning) {
              setAssigningStaffLead(target);
            }
          }}
          // Returning customers: details already exist, but prompt sales person assignment on positive conversion
          onConvertToLead={feedOutcomeLead.is_returning_customer ? undefined : () => {
            const target = feedOutcomeLead;
            setFeedOutcomeLead(null);
            handleConvertFeedToLead(target);
          }}
        />
      )}

      {assigningStaffLead && (
        <AssignStaffModal
          lead={assigningStaffLead}
          employees={employees}
          onClose={() => setAssigningStaffLead(null)}
          onSuccess={() => {
            setAssigningStaffLead(null);
            fetchData();
          }}
        />
      )}

      {convertingFeed && (
        <LeadFormModal
          isOpen={true}
          onClose={() => setConvertingFeed(null)}
          onSubmit={handleCompleteFeedConversion}
          editingLead={convertingFeed}
          prefillData={convertingFeed}
          industries={industries}
          branches={branches}
          zones={zones}
          employees={employees}
          currentUser={currentUser}
          userBranchId={currentUser?.branchId}
          userBranchName={currentUser?.branchName}
        />
      )}

      {viewingLead && (
        <LeadViewModal
          isOpen={true}
          lead={viewingLead}
          onClose={() => setViewingLead(null)}
          permissions={{
            canManageLeads,
            canManageFeeds,
            canAssignBranch: canManageLeads,
            canAssignStaff: canManageLeads,
            canSalesContact: canManageLeads,
            canManageFollowups: canManageLeads,
            canManageMeetings: canManageLeads,
            canManageHotLeads: canManageLeads
          }}
          onEdit={() => {
            if (viewingLead) {
              setEditingFeed(viewingLead);
            }
          }}
          onDelete={() => {
            setDeleteConfirm({ isOpen: true, id: viewingLead.id });
          }}
          onFeedOutcome={() => setFeedOutcomeLead(viewingLead)}
          onAssignBranch={() => {}}
          onAssignStaff={() => {}}
          onFollowUp={() => {}}
          onMeetingOutcome={() => {}}
          onConvertFeed={() => handleConvertFeedToLead(viewingLead)}
          onReload={fetchData}
        />
      )}

      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        title="Remove Field Feed Prospect?"
        message="Are you sure you want to delete this field feed? This action cannot be undone."
        onConfirm={handleDeleteFeed}
        onCancel={() => setDeleteConfirm({ isOpen: false, id: null })}
        variant="danger"
      />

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
    </div>
  );
}
