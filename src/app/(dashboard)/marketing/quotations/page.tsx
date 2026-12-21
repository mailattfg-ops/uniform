'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { PageActionsMenu } from '@/components/ui/PageActionsMenu';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { Plus, ArrowLeft, Globe, Building2 } from 'lucide-react';
import { SectorManagementModal } from '@/components/entities/SectorManagementModal';
import { BranchZoneManagementModal } from '@/components/entities/BranchZoneManagementModal';

import QuotationList from './_components/QuotationList';
import QuotationDetails from './_components/QuotationDetails';
import QuotationWizard from './_components/QuotationWizard';
import { RevisionModal } from './_components/RevisionModal';
import { LeadViewModal } from '../../customers/leads/page';
import { MessageModal } from '../operation-team/_components/MessageModal';

export interface Organization {
  id: number;
  name: string;
  customer_code?: string | null;
  gst_number?: string | null;
  pan_number?: string | null;
  legal_name?: string | null;
  delivery_address?: string | null;
  delivery_city?: string | null;
  delivery_state?: string | null;
  delivery_pincode?: string | null;
  delivery_country?: string | null;
  is_b2b?: boolean | null;
  is_risk?: boolean | null;
  is_special?: boolean | null;
  client_tag?: string | null;
  industry_id?: number | null;
  industries?: { id: number; name: string };
  industry?: string | null;
  zones?: { id: number; name: string; code?: string };
  contact_person?: string | null;
  contact_title?: string | null;
  contact_designation?: string | null;
  contact_number?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
  branch_id?: number | null;
}

export interface ProductType {
  id: number;
  name: string;
}

export interface QuotationItem {
  product_type_id: number;
  product_type_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  size_breakdown: Record<string, any>;
  fabric_cost_per_item: number;
  accessories_cost_per_item: number;
  labor_cost_per_item: number;
}

export interface Quotation {
  id: number;
  quotation_no: string;
  quotation_date?: string | null;
  title: string;
  organization_id: number;
  branch_id?: number | null;
  organizations?: Organization;
  estimated_expenses: number;
  total_estimated_time: string;
  production_days_estimate: number;
  expected_delivery_date: string | null;
  profit_margin_percent: number;
  final_quote_value: number;
  paid_amount?: number;
  payment_status?: string;
  status: string;
  items?: any[];
    metrics_summary: {
      total_entities?: number;
      measured?: number;
      pending?: number;
      missing?: number;
      sizes?: Record<string, number>;
      cover_letter?: string;
      gst_percent?: number;
      pre_tax_subtotal?: number;
      departments?: Array<{
        id: number;
        name: string;
        division?: string;
        persons: number;
        sets: number;
      }>;
      sales_type?: string;
      customer_type?: string;
      quotation_type?: string;
      extra_charges?: Array<{ label: string; quantity: string; rate: string }>;
      separate_fabrics?: SeparateFabricItem[];
      project_start_date?: string;
      submitted_to_bm?: boolean;
      submitted_to_bm_at?: string;
      submitted_to_bm_by?: number | string;
      submitted_to_bm_by_name?: string;
      bm_approved?: boolean;
      bm_approved_at?: string;
      bm_approved_by?: number | string;
      bm_approved_by_name?: string;
      bm_notes?: string;
      bm_rejection_reason?: string;
      needs_revision?: boolean;
      submitted_to_ops?: boolean;
      submitted_to_ops_at?: string;
      [key: string]: any;
    };
  created_at: string;
  updated_at?: string;
  pdf_html?: string;
  group_design_number?: { code: string };
}

export interface SeparateFabricItem {
  id: number;
  fabric_id: string;
  meters: string;
  rate: string;
  brand_tier?: string;
  sam?: string;
  initial_sam?: string;
  initial_rate?: string;
  total?: string;
  initial_total?: string;
}

export interface ExtraAttachmentFabric {
  id: string | number;
  role?: string;
  fabric_id: string;
  meters: string;
  base_meters?: string;
  rate?: string;
  sam: string;
  cost?: string;
  initial_sam?: string;
  initial_rate?: string;
  initial_cost?: string;
}

export interface ManualItem {
  id: number;
  product_type_id: string;
  product_id?: string;
  product_name?: string;
  name?: string;
  description?: string;
  // Main Fabric — mandatory
  fabric_id: string;
  main_fabric_meters: string;
  base_main_fabric_meters?: string; // 58" width baseline measurement
  main_fabric_rate: string;
  main_fabric_sam: string; // Fabric SAM (minutes)
  // Attachment Fabric 1 — optional
  attachment_fabric1_id: string;
  attachment_fabric1_meters: string;
  base_attachment_fabric1_meters?: string; // 58" width baseline measurement
  attachment_fabric1_rate: string;
  attachment_fabric1_sam: string; // Fabric SAM (minutes)
  // Attachment Fabric 2 — optional
  attachment_fabric2_id: string;
  attachment_fabric2_meters: string;
  base_attachment_fabric2_meters?: string; // 58" width baseline measurement
  attachment_fabric2_rate: string;
  attachment_fabric2_sam: string; // Fabric SAM (minutes)
  // Dynamic fabric slot visibility, configured roles & 3rd+ attachment fabrics
  show_att_fabric1?: boolean;
  show_att_fabric2?: boolean;
  att_fabric1_role?: string;
  att_fabric2_role?: string;
  extra_attachment_fabrics?: ExtraAttachmentFabric[];
  // Trims & Accessories
  trims?: Array<{
    id?: string | number;
    trim_id: string;
    category?: string;
    name?: string;
    count: string;
    uom?: string;
    unit_price?: number;
  }>;
  button_id: string;
  button_count: string;
  thread_id: string;
  thread_count: string;
  // SAM & meta
  sam_value: string;
  final_sam_price?: string;
  main_fabric_cost?: string;
  attachment_fabric1_cost?: string;
  attachment_fabric2_cost?: string;
  initial_main_fabric_sam?: string;
  initial_main_fabric_rate?: string;
  initial_main_fabric_cost?: string;
  initial_attachment_fabric1_sam?: string;
  initial_attachment_fabric1_rate?: string;
  initial_attachment_fabric1_cost?: string;
  initial_attachment_fabric2_sam?: string;
  initial_attachment_fabric2_rate?: string;
  initial_attachment_fabric2_cost?: string;
  materials?: string | null;
  design_number: string;
  art_number?: string;
  quantity: string;
  price: string; // computed unit cost
  brand_tier?: string; // Optional per-item Brand Tier: BRANDED | SEMI_BRANDED | NON_BRANDED
  size_breakdown?: any;
  // Department, Gender & Manual Quantity selection
  department_id?: string;
  department_name?: string;
  gender?: string;
  selected_item_key?: string;
  qty_mode?: 'members_sets' | 'direct_products';
  no_of_members?: string;
  no_of_sets?: string;
  // Per-line kind: a quotation can mix readymades, fabrics and accessories.
  // For FABRIC lines, quantity = meters and price = rate per meter.
  item_kind?: ItemKind;
  hsn_code?: string;
  tax_percent?: string;
  tax_amount?: string;
  // True when the user typed the rate by hand (stops auto-recalculation for readymades)
  rate_manual?: boolean;
}

export type ItemKind = 'READYMADE' | 'FABRIC' | 'SET_FABRIC' | 'ACCESSORY' | 'CUSTOM';

export interface TemplateLineItem {
  product_id: number;
  art_number: string;
  product_name: string;
  gender: string;
  sam_value: number | null;
  materials: string | null;
  product_type: string | null;
  design_id: string | null;
  design_code: string | null;
  design_number_override: string;
  price_override: string;
  template_quantity: number | null;
  department_id?: string;
  department_name?: string;
  quantity_override?: string;
  id?: string | number;
}

export default function QuotationsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [pipelineLead, setPipelineLead] = useState<any | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [fabricsList, setFabricsList] = useState<any[]>([]);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'list' | 'create' | 'details'>('list');
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [preselectedOrgId, setPreselectedOrgId] = useState<number | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<Quotation | null>(null);
  const [submitCandidate, setSubmitCandidate] = useState<Quotation | null>(null);
  // Proposal popup: final (Ops approved -> customer) or draft (watermarked NOT APPROVED)
  const [sendTarget, setSendTarget] = useState<{ quote: Quotation; mode: 'final' | 'draft' } | null>(null);
  const [submitToBmCandidate, setSubmitToBmCandidate] = useState<Quotation | null>(null);
  const [bmApproveCandidate, setBmApproveCandidate] = useState<Quotation | null>(null);
  const [bmRejectCandidate, setBmRejectCandidate] = useState<Quotation | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [isSectorModalOpen, setIsSectorModalOpen] = useState(false);
  const [isBranchZoneModalOpen, setIsBranchZoneModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [editingQuotationId, setEditingQuotationId] = useState<number | null>(null);
  const [isRevisionMode, setIsRevisionMode] = useState<boolean>(false);
  const [revisedFromQuotationId, setRevisedFromQuotationId] = useState<number | null>(null);
  const printTriggerRef = useRef<(() => void) | null>(null);
  const userReportTriggerRef = useRef<(() => void) | null>(null);
  const [buttonsList, setButtonsList] = useState<any[]>([]);
  const [threadsList, setThreadsList] = useState<any[]>([]);
  const [trimsList, setTrimsList] = useState<any[]>([]);
  const [trimCategories, setTrimCategories] = useState<any[]>([]);
  const [inwardRates, setInwardRates] = useState<any[]>([]);
  const [fabricMargins, setFabricMargins] = useState<any[]>([]);
  const [samConfigurations, setSamConfigurations] = useState<any[]>([]);

  const prevSearchRef = useRef<string | null>(null);
  const appliedLinkRef = useRef<string | null>(null);

  // Back to the list: also drop ?id=..&action=.. so a reload or list refresh doesn't reopen the quote
  const backToList = () => {
    setActiveTab('list');
    if (typeof window !== 'undefined' && window.location.search) {
      router.replace('/marketing/quotations', { scroll: false });
    }
  };

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        setCurrentUser(JSON.parse(storedUser));
      } catch (e) {}
    }
  }, []);

  const userRole = (currentUser?.role || '').toLowerCase();
  const userPermissions: string[] = Array.isArray(currentUser?.permissions) ? currentUser.permissions : [];
  const isSuperAdmin = userRole === 'admin' || userRole === 'super admin' || userRole === 'superadmin' || userRole === 'corporate' || userPermissions.includes('all');

  const visibleQuotations = useMemo(() => {
    if (!isSuperAdmin && currentUser?.branchId) {
      return quotations.filter(q => String(q.branch_id || (q.organizations as any)?.branch_id || '') === String(currentUser.branchId));
    }
    return quotations;
  }, [quotations, isSuperAdmin, currentUser?.branchId]);

  useEffect(() => {
    if (searchParams) {
      const actionParam = searchParams.get('action');
      const quoteIdParam = searchParams.get('id');
      const quoteNoParam = searchParams.get('quote_no') || searchParams.get('quotation_no');
      const orgIdParam = searchParams.get('orgId') || searchParams.get('organization_id');
      const customerNameParam = searchParams.get('customerName') || searchParams.get('customer') || searchParams.get('name') || searchParams.get('leadName');

      if (actionParam === 'create') {
        if (orgIdParam) {
          const parsed = parseInt(orgIdParam, 10);
          if (!isNaN(parsed)) setPreselectedOrgId(parsed);
        } else if (customerNameParam && organizations.length > 0) {
          const match = organizations.find(o => 
            o.name?.toLowerCase().trim() === customerNameParam.toLowerCase().trim()
          );
          if (match) {
            setPreselectedOrgId(match.id);
          }
        }
        setEditingQuotationId(null);
        setActiveTab('create');
        return;
      }

      // URL went from a quote link back to plain /marketing/quotations (e.g. sidebar "Quotations"): show the list.
      // Only on that change, so opening Create / a quote from the list (no URL change) isn't undone on reload.
      const searchKey = searchParams.toString();
      const hadLink = prevSearchRef.current !== null && prevSearchRef.current !== '';
      prevSearchRef.current = searchKey;
      if (!actionParam && !quoteIdParam && !quoteNoParam) {
        appliedLinkRef.current = null; // the same link opened again later works again
        if (hadLink) {
          setActiveTab('list');
          setSelectedQuotation(null);
        }
        return;
      }

      // A quote link opens its quote once; list refreshes afterwards must not reopen it
      if (appliedLinkRef.current === searchKey) return;

      if (quoteIdParam) {
        const id = parseInt(quoteIdParam, 10);
        if (!isNaN(id)) {
          appliedLinkRef.current = searchKey;
          if (quotations.length > 0) {
            const match = quotations.find(q => q.id === id);
            if (match) {
              if (actionParam === 'revise') {
                handleStartRevision(match);
              } else if (actionParam === 'edit') {
                handleStartEdit(match);
              } else {
                handleViewDetails(match);
              }
              return;
            }
          }
          // Direct API fetch for opening in a new tab immediately
          api.get(`/quotations/${id}`).then(res => {
            if (res.data) {
              if (actionParam === 'revise') {
                handleStartRevision(res.data);
              } else if (actionParam === 'edit') {
                handleStartEdit(res.data);
              } else {
                setSelectedQuotation(res.data);
                setActiveTab('details');
              }
            }
          }).catch(() => {});
        }
      } else if (quoteNoParam) {
        appliedLinkRef.current = searchKey;
        if (quotations.length > 0) {
          const match = quotations.find(q => 
            q.quotation_no?.toLowerCase().trim() === quoteNoParam.toLowerCase().trim()
          );
          if (match) {
            handleViewDetails(match);
            return;
          }
        }
        api.get(`/quotations?quote_no=${encodeURIComponent(quoteNoParam)}`).then(res => {
          const found = Array.isArray(res.data) ? res.data[0] : res.data;
          if (found) {
            setSelectedQuotation(found);
            setActiveTab('details');
          }
        }).catch(() => {});
      }
    }
  }, [searchParams, quotations, organizations]);

  // Sync customer pre-selection from search params when organizations list loads
  useEffect(() => {
    if (activeTab === 'create' && !preselectedOrgId && organizations.length > 0 && searchParams) {
      const orgIdParam = searchParams.get('orgId') || searchParams.get('organization_id');
      const customerNameParam = searchParams.get('customerName') || searchParams.get('customer') || searchParams.get('name') || searchParams.get('leadName');
      if (orgIdParam) {
        const parsed = parseInt(orgIdParam, 10);
        if (!isNaN(parsed)) setPreselectedOrgId(parsed);
      } else if (customerNameParam) {
        const match = organizations.find(o => 
          o.name?.toLowerCase().trim() === customerNameParam.toLowerCase().trim()
        );
        if (match) {
          setPreselectedOrgId(match.id);
        }
      }
    }
  }, [activeTab, preselectedOrgId, organizations, searchParams]);

  // Load all baseline data
  const fetchQuotations = async () => {
    try {
      const res = await api.get('/quotations');
      setQuotations(res.data || []);
    } catch (err) {
      toast.error('Failed to retrieve quotations registry');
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

  const fetchProducts = async () => {
    try {
      const res = await api.get('/products?lite=1');
      setAllProducts(res.data || []);
    } catch (err) {
      console.error('Failed to load products list', err);
    }
  };

  const fetchTrimsData = async () => {
    try {
      const [resTrims, resCats] = await Promise.all([
        api.get('/inventory/trims?lite=1'),
        api.get('/inventory/trim-categories')
      ]);
      const trims = resTrims.data || [];
      const cats = resCats.data || [];
      setTrimsList(trims);
      setTrimCategories(cats);

      const btns = trims.filter((t: any) =>
        (t.trim_categories?.name || t.category?.name || '').toLowerCase() === 'button' ||
        (t.name || '').toLowerCase().includes('button') ||
        (t.code || '').toLowerCase().startsWith('btn')
      );
      const thrs = trims.filter((t: any) =>
        (t.trim_categories?.name || t.category?.name || '').toLowerCase() === 'thread' ||
        (t.name || '').toLowerCase().includes('thread') ||
        (t.code || '').toLowerCase().startsWith('thr')
      );
      setButtonsList(btns.length > 0 ? btns : trims);
      setThreadsList(thrs.length > 0 ? thrs : trims);
    } catch (err) {
      console.error('Failed to load trims data', err);
    }
  };

  const fetchButtons = async () => {
    try {
      const res = await api.get('/inventory/buttons');
      if (res.data && res.data.length > 0) {
        setButtonsList(res.data);
      }
    } catch (err) {
      console.error('Failed to load buttons list', err);
    }
  };

  const fetchThreads = async () => {
    try {
      const res = await api.get('/inventory/threads');
      if (res.data && res.data.length > 0) {
        setThreadsList(res.data);
      }
    } catch (err) {
      console.error('Failed to load threads list', err);
    }
  };

  const fetchInwardRates = async () => {
    try {
      const res = await api.get('/sam-management/fabric/inward-transportation');
      setInwardRates(res.data || []);
    } catch (err) {
      console.error('Failed to load inward rates', err);
    }
  };

  const fetchFabricMargins = async () => {
    try {
      const res = await api.get('/sam-management/fabric/margins');
      setFabricMargins(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load fabric margins', err);
      setFabricMargins([]);
    }
  };

  const fetchSamConfigurations = async () => {
    try {
      const res = await api.get('/sam-management/configurations');
      setSamConfigurations(res.data || []);
    } catch (err) {
      console.error('Failed to load SAM configurations', err);
    }
  };

  useEffect(() => {
    const fetchAllData = async () => {
      setIsLoading(true);
      try {
        await Promise.all([
          fetchQuotations(),
          fetchOrganizations(),
          fetchProductTypes(),
          fetchFabrics(),
          fetchProducts(),
          fetchTrimsData(),
          fetchButtons(),
          fetchThreads(),
          fetchInwardRates(),
          fetchFabricMargins(),
          fetchSamConfigurations()
        ]);
      } catch (err) {
        console.error('Error loading baseline data', err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchAllData();
  }, []);

  const handleDeleteQuotation = async () => {
    if (!deleteCandidate) return;
    try {
      await api.delete(`/quotations/${deleteCandidate.id}`);
      toast.success('Quotation removed successfully!');
      fetchQuotations();
      if (selectedQuotation?.id === deleteCandidate.id) {
        setSelectedQuotation(null);
        backToList();
      }
    } catch (err) {
      toast.error('Failed to remove quotation');
    } finally {
      setDeleteCandidate(null);
    }
  };

  const handleViewDetails = async (quote: Quotation) => {
    setSelectedQuotation(quote);
    setActiveTab('details');
    try {
      const res = await api.get(`/quotations/${quote.id}`);
      if (res.data) {
        setSelectedQuotation(res.data);
      }
    } catch (err) {
      console.warn('Could not refresh full quotation details:', err);
    }
  };

  // Status badge click: open the quote's lead in the (read-only) lead pipeline modal on the Quotations tab
  const handleViewPipeline = async (quote: Quotation) => {
    const toastId = toast.loading('Opening lead pipeline...');
    try {
      const res = await api.get('/leads');
      const leads: any[] = Array.isArray(res.data) ? res.data : [];
      const orgName = String((quote as any).organizations?.name || '').toLowerCase().trim();
      const lead =
        leads.find(l => (quote as any).lead_id && l.id === (quote as any).lead_id) ||
        leads.find(l => quote.organization_id && l.organization_id === quote.organization_id) ||
        leads.find(l => orgName && String(l.name || '').toLowerCase().trim() === orgName);
      if (lead) {
        toast.dismiss(toastId);
        setPipelineLead(lead);
        return;
      }
      toast.info('No lead found for this customer. Showing quotation details.', { id: toastId });
    } catch {
      toast.info('Lead pipeline unavailable. Showing quotation details.', { id: toastId });
    }
    handleViewDetails(quote);
  };

  const handleStartEdit = (quote: Quotation) => {
    setIsRevisionMode(false);
    setRevisedFromQuotationId(null);
    setEditingQuotationId(quote.id);
    setActiveTab('create');
  };

  const handleStartRevision = (quote: Quotation) => {
    setEditingQuotationId(null);
    setIsRevisionMode(true);
    setRevisedFromQuotationId(quote.id);
    setActiveTab('create');
  };

  const handleSaveSuccess = () => {
    setEditingQuotationId(null);
    setIsRevisionMode(false);
    setRevisedFromQuotationId(null);
    backToList();
    fetchQuotations();
  };

  const handleSubmitToBm = async () => {
    if (!submitToBmCandidate) return;
    const toastId = toast.loading(`Submitting ${submitToBmCandidate.quotation_no} to Branch Manager...`);
    try {
      await api.put(`/quotations/${submitToBmCandidate.id}/submit-to-bm`);
      toast.success(`Quotation ${submitToBmCandidate.quotation_no} submitted to Branch Manager for approval!`, { id: toastId });
      fetchQuotations();
      if (selectedQuotation && selectedQuotation.id === submitToBmCandidate.id) {
        setSelectedQuotation(prev => prev ? { 
          ...prev, 
          status: 'Pending Branch Approval', 
          metrics_summary: { ...(prev.metrics_summary || {}), submitted_to_bm: true, needs_revision: false } 
        } : null);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to submit quotation to Branch Manager', { id: toastId });
    } finally {
      setSubmitToBmCandidate(null);
    }
  };

  const handleBmApprove = async () => {
    if (!bmApproveCandidate) return;
    const toastId = toast.loading(`Approving ${bmApproveCandidate.quotation_no}...`);
    try {
      await api.put(`/quotations/${bmApproveCandidate.id}/bm-approve`);
      toast.success(`Quotation ${bmApproveCandidate.quotation_no} approved by Branch Manager! Ready for customer proposal.`, { id: toastId });
      fetchQuotations();
      if (selectedQuotation && selectedQuotation.id === bmApproveCandidate.id) {
        setSelectedQuotation(prev => prev ? { 
          ...prev, 
          status: 'BM Approved', 
          metrics_summary: { ...(prev.metrics_summary || {}), bm_approved: true } 
        } : null);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to approve quotation', { id: toastId });
    } finally {
      setBmApproveCandidate(null);
    }
  };

  const handleBmReject = async (reason: string) => {
    if (!bmRejectCandidate) return;
    setIsRejecting(true);
    const toastId = toast.loading(`Returning ${bmRejectCandidate.quotation_no} to Draft for revision...`);
    try {
      await api.put(`/quotations/${bmRejectCandidate.id}/bm-reject`, { reason });
      toast.success(`Quotation ${bmRejectCandidate.quotation_no} returned to Draft with feedback.`, { id: toastId });
      fetchQuotations();
      if (selectedQuotation && selectedQuotation.id === bmRejectCandidate.id) {
        setSelectedQuotation(prev => prev ? { 
          ...prev, 
          status: 'Draft', 
          metrics_summary: { ...(prev.metrics_summary || {}), needs_revision: true, bm_rejection_reason: reason } 
        } : null);
      }
      setBmRejectCandidate(null);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to request revision', { id: toastId });
    } finally {
      setIsRejecting(false);
    }
  };

  const handleSubmitToOps = async () => {
    if (!submitCandidate) return;
    const toastId = toast.loading(`Sending ${submitCandidate.quotation_no} to Ops...`);
    try {
      await api.put(`/quotations/${submitCandidate.id}/submit-to-ops`);
      toast.success(`${submitCandidate.quotation_no} sent to Ops for approval`, { id: toastId });
      fetchQuotations();
      if (selectedQuotation && selectedQuotation.id === submitCandidate.id) {
        setSelectedQuotation(prev => prev ? { 
          ...prev, 
          status: 'Pending', 
          metrics_summary: { ...(prev.metrics_summary || {}), submitted_to_ops: true, bm_approved: true } 
        } : null);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to submit quotation to Operations Team', { id: toastId });
    } finally {
      setSubmitCandidate(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* HEADER CONTROLS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative">
          <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900 flex items-center gap-3">
            Quotations
          </h1>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#C82A2B] mt-1 font-bold">
            {activeTab === 'list' && 'Client Contract proposals & custom sizing estimates'}
            {activeTab === 'create' && (editingQuotationId ? 'Quotation Editor Wizard' : 'Quotation Compiler Wizard')}
            {activeTab === 'details' && 'Detailed Expense Breakdown & Delivery Timelines'}
          </p>
        </div>

        {activeTab === 'list' ? (
          <div className="flex items-center gap-3">
            <Button
              onClick={() => setActiveTab('create')}
              className="h-14 px-8 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-[1.25rem] font-black uppercase tracking-[0.15em] text-[11px] shadow-xl shadow-[#C82A2B]/25 gap-2 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Plus size={18} strokeWidth={3} />
              New Quotation
            </Button>
            <PageActionsMenu
              onPrint={() => {
                if (printTriggerRef.current) {
                  printTriggerRef.current();
                }
              }}
              printLabel="Print Quotations"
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
        ) : (
          <Button
            variant="secondary"
            onClick={() => {
              setEditingQuotationId(null);
              backToList();
              setSelectedQuotation(null);
            }}
            className="h-14 px-8 rounded-[1.25rem] font-black uppercase tracking-[0.15em] text-[11px] flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft size={16} /> Back to Quotations
          </Button>
        )}
      </div>

      {/* 1. LIST REGISTRY TAB */}
      {activeTab === 'list' && (
        <QuotationList
          quotations={visibleQuotations}
          organizations={organizations}
          isLoading={isLoading}
          onCompileQuotation={() => setActiveTab('create')}
          onViewDetails={handleViewDetails}
          onStartEdit={handleStartEdit}
          onStartRevision={handleStartRevision}
          onDeleteCandidate={setDeleteCandidate}
          onSubmitToOps={setSubmitCandidate}
          onSendToCustomer={(q, mode) => setSendTarget({ quote: q, mode })}
          onSubmitToBm={setSubmitToBmCandidate}
          onBmApprove={setBmApproveCandidate}
          onBmReject={setBmRejectCandidate}
          onViewPipeline={handleViewPipeline}
          currentUser={currentUser}
          onRefresh={fetchQuotations}
          onPrintTrigger={(fn) => { printTriggerRef.current = fn; }}
          onUserReportTrigger={(fn) => { userReportTriggerRef.current = fn; }}
        />
      )}

      {pipelineLead && (
        <LeadViewModal
          isOpen={true}
          lead={pipelineLead}
          readOnly
          initialTab="Quotations"
          onClose={() => setPipelineLead(null)}
          onEdit={() => {}}
          onFeedOutcome={() => {}}
          onAssignBranch={() => {}}
          onAssignStaff={() => {}}
          onFollowUp={() => {}}
          onMeetingOutcome={() => {}}
          onConvertFeed={() => {}}
          onReload={() => {}}
        />
      )}

      {/* 2. QUOTATION WIZARD COMPILER TAB */}
      {activeTab === 'create' && (
        <QuotationWizard
          editingQuotationId={editingQuotationId}
          isRevisionMode={isRevisionMode}
          revisedFromQuotationId={revisedFromQuotationId}
          initialOrgId={preselectedOrgId}
          organizations={organizations}
          productTypes={productTypes}
          fabricsList={fabricsList}
          allProducts={allProducts}
          buttonsList={buttonsList}
          threadsList={threadsList}
          trimsList={trimsList}
          trimCategories={trimCategories}
          inwardRates={inwardRates}
          fabricMargins={fabricMargins}
          samConfigurations={samConfigurations}
          onClose={() => {
            setEditingQuotationId(null);
            setIsRevisionMode(false);
            setRevisedFromQuotationId(null);
            setPreselectedOrgId(null);
            backToList();
          }}
          onSaveSuccess={handleSaveSuccess}
        />
      )}

      {/* 3. QUOTATION DETAILED VIEW TAB */}
      {activeTab === 'details' && selectedQuotation && (
        <QuotationDetails
          selectedQuotation={selectedQuotation}
          allQuotations={quotations}
          fabricsList={fabricsList}
          onBack={() => {
            setSelectedQuotation(null);
            backToList();
          }}
          onStartEdit={handleStartEdit}
          onStartRevision={handleStartRevision}
          onSelectQuotation={setSelectedQuotation}
          onSubmitToOps={setSubmitCandidate}
          onSendToCustomer={(q, mode) => setSendTarget({ quote: q, mode })}
          onSubmitToBm={setSubmitToBmCandidate}
          onBmApprove={setBmApproveCandidate}
          onBmReject={setBmRejectCandidate}
          onDeleteCandidate={setDeleteCandidate}
          currentUser={currentUser}
          onRefresh={fetchQuotations}
        />
      )}

      {/* CONFIRMATION FOR DELETION */}
      <ConfirmModal
        isOpen={!!deleteCandidate}
        title="Remove Formal Quotation"
        message="Are you sure you want to permanently delete this quotation proposal? This operation is irreversible."
        onConfirm={handleDeleteQuotation}
        onCancel={() => setDeleteCandidate(null)}
        confirmLabel="Yes, Delete Proposal"
        variant="danger"
      />

      {/* CONFIRMATION FOR SUBMISSION TO BRANCH MANAGER */}
      <ConfirmModal
        isOpen={!!submitToBmCandidate}
        title="Submit to Branch Manager"
        message={`Are you sure you want to submit quotation "${submitToBmCandidate?.quotation_no} - ${submitToBmCandidate?.title}" to your Branch Manager for review and sign-off?`}
        onConfirm={handleSubmitToBm}
        onCancel={() => setSubmitToBmCandidate(null)}
        confirmLabel="Yes, Submit to Branch Manager"
        variant="primary"
      />

      {/* CONFIRMATION FOR BRANCH MANAGER APPROVAL */}
      <ConfirmModal
        isOpen={!!bmApproveCandidate}
        title="Approve Quotation (Branch Manager)"
        message={`As Branch Manager, are you endorsing quotation "${bmApproveCandidate?.quotation_no} - ${bmApproveCandidate?.title}"? Approving will mark this quotation as "BM Approved", making it ready for client presentation and customer decision logging.`}
        onConfirm={handleBmApprove}
        onCancel={() => setBmApproveCandidate(null)}
        confirmLabel="Approve Quotation"
        variant="primary"
      />

      {/* MODAL FOR BRANCH MANAGER REVISION REQUEST */}
      {bmRejectCandidate && (
        <RevisionModal
          isOpen={!!bmRejectCandidate}
          quotationNo={bmRejectCandidate.quotation_no}
          quotationTitle={bmRejectCandidate.title}
          onConfirm={handleBmReject}
          onCancel={() => setBmRejectCandidate(null)}
          isSubmitting={isRejecting}
        />
      )}

      {/* CONFIRMATION: SEND TO OPS (after BM approval) */}
      <ConfirmModal
        isOpen={!!submitCandidate}
        title="Send to Ops for approval"
        message={`Send quotation "${submitCandidate?.quotation_no} - ${submitCandidate?.title}" to the Ops team for approval? After Ops approves, you can send it to the customer.`}
        onConfirm={handleSubmitToOps}
        onCancel={() => setSubmitCandidate(null)}
        confirmLabel="Yes, Send to Ops"
        variant="primary"
      />

      {/* SEND TO CUSTOMER (final) / SEND DRAFT (not approved) */}
      {sendTarget && (
        <MessageModal
          quote={sendTarget.quote as any}
          mode={sendTarget.mode}
          isOpen={true}
          onClose={() => setSendTarget(null)}
          onSent={() => { setSendTarget(null); fetchQuotations(); }}
          organizations={organizations as any}
          companySettings={null}
        />
      )}

      <SectorManagementModal
        isOpen={isSectorModalOpen}
        onClose={() => setIsSectorModalOpen(false)}
        onSaved={fetchQuotations}
      />

      <BranchZoneManagementModal
        isOpen={isBranchZoneModalOpen}
        onClose={() => setIsBranchZoneModalOpen(false)}
        onSaved={fetchQuotations}
      />
    </div>
  );
}
