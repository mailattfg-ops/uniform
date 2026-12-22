'use client';

import { DatePicker } from '@/components/ui/DatePicker';
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import Link from 'next/link';
import {
  CreditCard,
  Plus,
  Scan,
  Trash2,
  Eye,
  FileText,
  Search,
  Building2,
  Calendar,
  DollarSign,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Filter,
  Receipt,
  ShoppingBag,
  ArrowRight,
  ShieldAlert,
  Layers,
  FileCheck,
  UserPlus,
  ArrowRightLeft,
  Phone,
  X
} from 'lucide-react';
import { PhoneStockQuoteModal } from '@/components/documents/PhoneStockQuoteModal';
import toast from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { Select } from '@/components/ui/Select';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { DashboardStatCard } from '@/components/dashboard/DashboardStatCard';
import { CustomerRiskFavBadge } from '@/components/ui/CustomerRiskFavBadge';
import { DashboardCardGroup } from '@/components/dashboard/DashboardCardGroup';
import TaxInvoiceModal from '@/components/documents/TaxInvoiceModal';
import ProFormaInvoiceModal, { ProFormaInvoiceData } from '@/components/documents/ProFormaInvoiceModal';
import { CustomerFormModal } from '@/components/entities/CustomerFormModal';

interface InvoiceItem {
  id?: number;
  item_description: string;
  design_number?: string;
  barcode?: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  total_price?: number;
}

interface Invoice {
  id: number;
  invoice_no: string;
  order_id?: number | null;
  order_no?: string | null;
  quotation_id?: number | null;
  organization_id?: number | null;
  customer_name: string;
  customer_type: string;
  sale_type?: string;
  is_tax_inclusive: boolean;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  paid_amount?: number;
  payment_status: string;
  credit_period_days?: number;
  invoice_date?: string;
  due_date?: string;
  due_status?: string;
  days_overdue?: number;
  status_message?: string;
  created_at: string;
  invoice_items?: InvoiceItem[];
  orders?: { id: number; order_no: string; status?: string };
  customer?: any;
  organizations?: any;
}

interface SalesOrderOption {
  id: number;
  order_no: string;
  status: string;
  quotation_id?: number;
  quotations?: {
    id: number;
    quotation_no: string;
    title?: string;
    final_quote_value: number;
    organization_id: number;
    is_tax_inclusive?: boolean;
    tax_rate?: number;
    organizations?: {
      id: number;
      name: string;
      credit_period_days?: number;
      gst_number?: string;
      city?: string;
      state?: string;
    };
  };
}

export default function InvoicesPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  useEffect(() => {
    try {
      const stored = localStorage.getItem('user');
      if (stored) setCurrentUser(JSON.parse(stored));
    } catch {}
  }, []);

  const isGlobalOrHq =
    currentUser?.role === 'Admin' ||
    currentUser?.role === 'Super Admin' ||
    currentUser?.role === 'SuperAdmin' ||
    currentUser?.permissions?.includes('all') ||
    !currentUser?.branchId;

  const canConvertProforma =
    isGlobalOrHq ||
    currentUser?.role === 'Branch Manager' ||
    Boolean(currentUser?.permissions?.includes('manage_invoices')) ||
    Boolean(currentUser?.permissions?.includes('manage_system'));

  const canActOnBranch = (branchId?: number | null) =>
    isGlobalOrHq || !branchId || Number(branchId) === Number(currentUser?.branchId);

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<SalesOrderOption[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Tabs & Modals state
  const [activeTab, setActiveTab] = useState<'tax' | 'proforma'>('tax');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createMode, setCreateMode] = useState<'order' | 'retail'>('order');
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<any | null>(null);
  const [showTaxInvoiceModal, setShowTaxInvoiceModal] = useState(false);

  // Proforma & Customer creation state
  const [quotations, setQuotations] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [industries, setIndustries] = useState<{ id: number; name: string }[]>([]);
  const [branches, setBranches] = useState<{ id: number; name: string; code?: string }[]>([]);
  const [zones, setZones] = useState<{ id: number; name: string; code?: string; branch_id: number }[]>([]);
  const [showCreateProformaModal, setShowCreateProformaModal] = useState(false);
  const [piOrgId, setPiOrgId] = useState<string>('');
  const [piCustomerName, setPiCustomerName] = useState('');
  const [piCustomerPhone, setPiCustomerPhone] = useState('');
  const [piCustomerAddress, setPiCustomerAddress] = useState('');
  const [piCustomerGstin, setPiCustomerGstin] = useState('');
  const [piDate, setPiDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [piValidityDays, setPiValidityDays] = useState<number>(30);
  const [piIsTaxInclusive, setPiIsTaxInclusive] = useState<boolean>(false);
  const [piNotes, setPiNotes] = useState<string>('');
  const [piItems, setPiItems] = useState<InvoiceItem[]>([
    { item_description: '', quantity: 1, unit_price: 0, tax_rate: 5 }
  ]);
  const [isSubmittingProforma, setIsSubmittingProforma] = useState(false);
  const [showProformaDocModal, setShowProformaDocModal] = useState(false);
  const [selectedProformaData, setSelectedProformaData] = useState<ProFormaInvoiceData | null>(null);

  // Direct "Add Customer" from manual invoice/proforma
  const [customerModalInvoiceTarget, setCustomerModalInvoiceTarget] = useState<{
    id: number;
    name: string;
    phone?: string;
    address?: string;
    branch_id?: number | string | null;
  } | null>(null);

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [proformaSourceFilter, setProformaSourceFilter] = useState('ALL');

  // Against Sales Order Form State
  const [selectedOrderId, setSelectedOrderId] = useState<number | ''>('');
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [creditPeriodDays, setCreditPeriodDays] = useState<number>(30);
  const [invoiceDate, setInvoiceDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [orderInvoiceNotes, setOrderInvoiceNotes] = useState<string>('');
  const [isSubmittingOrderInvoice, setIsSubmittingOrderInvoice] = useState(false);

  // Counter Retail Form State
  const [customerName, setCustomerName] = useState('');
  const [customerType, setCustomerType] = useState('Business');
  const [isTaxInclusive, setIsTaxInclusive] = useState(true);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [retailItems, setRetailItems] = useState<InvoiceItem[]>([
    { item_description: 'Standard Uniform Set', design_number: 'DNS-001', barcode: 'BRC-1001', quantity: 1, unit_price: 1500, tax_rate: 5 }
  ]);
  const [taxMasters, setTaxMasters] = useState<any[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isSubmittingRetail, setIsSubmittingRetail] = useState(false);
  const [showPhoneQuoteModal, setShowPhoneQuoteModal] = useState(false);

  // Fetch all invoices
  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const res = await api.get('/invoices');
      setInvoices(res.data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to fetch invoices');
    } finally {
      setLoading(false);
    }
  };

  // Fetch sales orders for order-based invoicing
  const fetchSalesOrders = async () => {
    try {
      setLoadingOrders(true);
      const res = await api.get('/orders');
      const orderList = Array.isArray(res.data) ? res.data : [];
      setOrders(orderList);
    } catch (err: any) {
      console.warn('Could not load sales orders:', err.message);
    } finally {
      setLoadingOrders(false);
    }
  };

  // Fetch tax masters
  const fetchTaxMasters = async () => {
    try {
      const res = await api.get('/taxes');
      setTaxMasters(res.data || []);
    } catch (err) {
      setTaxMasters([
        { id: 1, name: 'GST 5%', rate: 5 },
        { id: 2, name: 'GST 12%', rate: 12 },
        { id: 3, name: 'GST 18%', rate: 18 },
        { id: 4, name: '0% Exempt', rate: 0 }
      ]);
    }
  };

  useEffect(() => {
    fetchInvoices();
    fetchSalesOrders();
    fetchTaxMasters();
    api.get('/quotations').then(r => setQuotations(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    api.get('/customers').then(r => setCustomers(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    api.get('/industries').then(r => setIndustries(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    api.get('/branches').then(r => setBranches(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    api.get('/zones').then(r => setZones(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, []);

  // Selected order details
  const selectedOrder = useMemo(() => {
    if (!selectedOrderId) return null;
    return orders.find(o => o.id === Number(selectedOrderId)) || null;
  }, [selectedOrderId, orders]);

  // When selected order changes, auto-populate credit period
  useEffect(() => {
    if (selectedOrder) {
      const orgCreditPeriod = selectedOrder.quotations?.organizations?.credit_period_days;
      if (orgCreditPeriod) {
        setCreditPeriodDays(Number(orgCreditPeriod));
      } else {
        setCreditPeriodDays(30);
      }
      setOrderInvoiceNotes(`Tax invoice for Sales Order ${selectedOrder.order_no}`);
    }
  }, [selectedOrder]);

  // Filtered orders for selector
  const filteredOrders = useMemo(() => {
    if (!orderSearchTerm.trim()) return orders;
    const term = orderSearchTerm.toLowerCase();
    return orders.filter(o => {
      const orderNo = (o.order_no || '').toLowerCase();
      const orgName = (o.quotations?.organizations?.name || '').toLowerCase();
      const qNo = (o.quotations?.quotation_no || '').toLowerCase();
      return orderNo.includes(term) || orgName.includes(term) || qNo.includes(term);
    });
  }, [orders, orderSearchTerm]);

  // Separate Tax Invoices vs Manual Proforma Invoices
  const taxInvoices = useMemo(() => invoices.filter(i => i.sale_type !== 'proforma'), [invoices]);
  const manualProformas = useMemo(() => invoices.filter(i => i.sale_type === 'proforma'), [invoices]);

  // Unified Proforma Invoices list (Manual Proformas + Quotation-derived Proformas)
  const proformaRows = useMemo(() => {
    const manualRows = manualProformas.map((inv: any) => {
      const cust = inv.organizations || inv.customer || null;
      return {
        id: `manual-${inv.id}`,
        rawId: inv.id,
        isManual: true,
        pi_no: inv.invoice_no,
        date: inv.invoice_date || inv.created_at,
        valid_until: inv.due_date,
        validity_days: inv.credit_period_days || 30,
        customer_name: cust?.name || inv.customer_name || 'Walk-in Customer',
        organization_id: inv.organization_id || cust?.id || null,
        customer: cust,
        source: 'Manual',
        branch_id: inv.branch_id || null,
        subtotal: Number(inv.subtotal ?? (Number(inv.total_amount || 0) - Number(inv.tax_amount || 0))),
        tax_amount: Number(inv.tax_amount || 0),
        total_amount: Number(inv.total_amount || 0),
        is_tax_inclusive: Boolean(inv.is_tax_inclusive),
        status: (inv.status || inv.payment_status || 'Proforma') === 'Converted' ? 'Converted' : 'Active PI',
        notes: inv.notes || '',
        items: (inv.invoice_items || inv.items || []).map((it: any) => ({
          id: it.id,
          item_description: it.description || it.item_description || 'Item',
          quantity: Number(it.quantity || 1),
          unit_price: Number(it.unit_price || 0),
          total_price: Number(it.total_price ?? Number(it.quantity || 1) * Number(it.unit_price || 0))
        }))
      };
    });

    const quoteRows = (quotations || [])
      .filter((q: any) => q.quotation_no && !['Draft', 'Rejected', 'Cancelled', 'Replaced'].includes(q.status))
      .map((q: any) => {
        const piNo = String(q.quotation_no || '').replace(/^QT/i, 'PR');
        const cust = q.organizations || null;
        return {
          id: `quote-${q.id}`,
          rawId: q.id,
          isManual: false,
          pi_no: piNo,
          date: q.created_at,
          valid_until: q.valid_until || null,
          validity_days: 30,
          customer_name: cust?.name || q.customer_name || 'Client',
          organization_id: q.organization_id || cust?.id || null,
          customer: cust,
          source: q.quotation_no,
          branch_id: q.branch_id || null,
          subtotal: Number(q.subtotal_amount || q.final_quote_value || 0),
          tax_amount: Number(q.tax_amount || 0),
          total_amount: Number(q.final_quote_value || 0),
          is_tax_inclusive: Boolean(q.is_tax_inclusive),
          status: q.status === 'Converted' || q.status === 'Confirmed' ? 'Converted' : 'Active PI',
          notes: q.notes || '',
          items: Array.isArray(q.quotation_items)
            ? q.quotation_items.map((it: any) => ({
                id: it.id,
                item_description: it.item_name || it.description || 'Garment Item',
                art_number: it.art_number || undefined,
                quantity: Number(it.quantity || 1),
                unit_price: Number(it.unit_price || 0),
                total_price: Number(it.total_price ?? Number(it.quantity || 1) * Number(it.unit_price || 0))
              }))
            : []
        };
      });

    return [...manualRows, ...quoteRows].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [manualProformas, quotations]);

  const filteredProformas = useMemo(() => {
    const s = searchTerm.toLowerCase().trim();
    return proformaRows.filter(p => {
      if (proformaSourceFilter === 'MANUAL' && !p.isManual) return false;
      if (proformaSourceFilter === 'QUOTATION' && p.isManual) return false;
      if (!s) return true;
      return (
        (p.pi_no || '').toLowerCase().includes(s) ||
        (p.customer_name || '').toLowerCase().includes(s) ||
        (p.source || '').toLowerCase().includes(s)
      );
    });
  }, [proformaRows, searchTerm, proformaSourceFilter]);

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    return taxInvoices.filter(inv => {
      // Search
      const search = searchTerm.toLowerCase();
      const matchSearch =
        !search ||
        (inv.invoice_no || '').toLowerCase().includes(search) ||
        (inv.customer_name || '').toLowerCase().includes(search) ||
        (inv.order_no || inv.orders?.order_no || '').toLowerCase().includes(search);

      // Status
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'OVERDUE' && inv.due_status === 'Overdue') ||
        (statusFilter === 'PAID' && (inv.payment_status === 'Fully Paid' || inv.payment_status === 'Paid')) ||
        (statusFilter === 'UNPAID' && inv.payment_status === 'Unpaid') ||
        (statusFilter === 'PARTIAL' && inv.payment_status === 'Partially Paid');

      // Type
      const matchType =
        typeFilter === 'ALL' ||
        (typeFilter === 'BULK' && (inv.sale_type === 'bulk' || inv.order_id || inv.orders?.order_no)) ||
        (typeFilter === 'RETAIL' && (inv.sale_type === 'retail' || (!inv.order_id && !inv.orders?.order_no)));

      return matchSearch && matchStatus && matchType;
    });
  }, [taxInvoices, searchTerm, statusFilter, typeFilter]);

  // Dashboard Summary Metrics
  const stats = useMemo(() => {
    const totalInvoices = taxInvoices.length;
    const bulkInvoices = taxInvoices.filter(i => i.sale_type === 'bulk' || i.order_id || i.orders?.order_no).length;
    const retailInvoices = taxInvoices.filter(i => i.sale_type === 'retail' || (!i.order_id && !i.orders?.order_no)).length;
    const totalValue = taxInvoices.reduce((s, i) => s + parseFloat(String(i.total_amount || 0)), 0);
    const totalPaid = taxInvoices.reduce((s, i) => s + parseFloat(String(i.paid_amount || (i.payment_status === 'Fully Paid' ? i.total_amount : 0))), 0);
    const overdueInvoices = taxInvoices.filter(i => i.due_status === 'Overdue');
    const overdueCount = overdueInvoices.length;
    const overdueAmount = overdueInvoices.reduce((s, i) => {
      const bal = Math.max(0, parseFloat(String(i.total_amount || 0)) - parseFloat(String(i.paid_amount || 0)));
      return s + bal;
    }, 0);
    const receivables = Math.max(0, totalValue - totalPaid);

    return {
      totalInvoices,
      bulkInvoices,
      retailInvoices,
      totalValue,
      totalPaid,
      receivables,
      overdueCount,
      overdueAmount
    };
  }, [invoices]);

  // Handle barcode item add
  const handleAddItemByBarcode = async () => {
    if (!barcodeInput.trim()) return;
    const code = barcodeInput.trim();
    setIsScanning(true);
    try {
      const res = await api.get('/inventory/lookup', { params: { code } });
      const info = res.data;
      const defaultRate = taxMasters.find(t => t.is_default)?.rate ?? 5;

      setRetailItems([
        ...retailItems,
        {
          item_description: info.item_description || `Scanned Item (${code})`,
          design_number: info.design_number || code,
          barcode: info.barcode || code,
          quantity: 1,
          unit_price: info.unit_price || 850,
          tax_rate: info.tax_rate !== undefined ? info.tax_rate : defaultRate
        }
      ]);
      toast.success(info.found ? `Added: ${info.item_description}` : `Added barcode item: ${code}`);
      setBarcodeInput('');
    } catch {
      setRetailItems([
        ...retailItems,
        {
          item_description: `Scanned Item (${code})`,
          design_number: code,
          barcode: code,
          quantity: 1,
          unit_price: 850,
          tax_rate: 5
        }
      ]);
      setBarcodeInput('');
    } finally {
      setIsScanning(false);
    }
  };

  // Submit Invoice Against Sales Order
  const handleCreateOrderInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) {
      toast.error('Please select a confirmed Sales Order.');
      return;
    }

    setIsSubmittingOrderInvoice(true);
    const loadingToast = toast.loading('Generating official GST Tax Invoice from Sales Order...');
    try {
      const res = await api.post('/invoices/from-order', {
        order_id: Number(selectedOrderId),
        credit_period_days: creditPeriodDays,
        invoice_date: invoiceDate,
        notes: orderInvoiceNotes
      });

      toast.success('Official GST Tax Invoice generated successfully!', { id: loadingToast });
      setShowCreateModal(false);
      setSelectedOrderId('');
      setOrderInvoiceNotes('');
      fetchInvoices();

      // Immediately open the generated GST Tax Invoice for preview & printing
      if (res.data) {
        setSelectedInvoiceForModal(res.data);
        setShowTaxInvoiceModal(true);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create invoice from sales order', { id: loadingToast });
    } finally {
      setIsSubmittingOrderInvoice(false);
    }
  };

  // Submit Retail Counter Sale
  const handleCreateRetailInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      toast.error('Please enter customer name');
      return;
    }
    if (retailItems.length === 0) {
      toast.error('Please add at least one line item');
      return;
    }

    setIsSubmittingRetail(true);
    const loadingToast = toast.loading('Creating retail counter invoice...');
    try {
      const res = await api.post('/invoices', {
        customer_name: customerName,
        customer_type: customerType,
        sale_type: 'retail',
        deduct_open_stock: true,
        is_tax_inclusive: isTaxInclusive,
        items: retailItems
      });

      toast.success('Retail invoice created successfully!', { id: loadingToast });
      setShowCreateModal(false);
      setCustomerName('');
      setRetailItems([
        { item_description: 'Standard Uniform Set', design_number: 'DNS-001', barcode: 'BRC-1001', quantity: 1, unit_price: 1500, tax_rate: 5 }
      ]);
      fetchInvoices();

      if (res.data) {
        setSelectedInvoiceForModal(res.data);
        setShowTaxInvoiceModal(true);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create invoice', { id: loadingToast });
    } finally {
      setIsSubmittingRetail(false);
    }
  };

  // Delete invoice
  const handleDeleteInvoice = async (id: number) => {
    if (!confirm('Are you sure you want to delete this invoice? This action is restricted to Branch Managers.')) return;
    try {
      await api.delete(`/invoices/${id}`);
      toast.success('Invoice deleted successfully');
      fetchInvoices();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete restricted to Branch Manager');
    }
  };

  // Open invoice in Tax Invoice Modal
  const openTaxInvoice = (inv: Invoice) => {
    setSelectedInvoiceForModal(inv);
    setShowTaxInvoiceModal(true);
  };

  // Open Proforma Invoice Modal
  const openProformaModal = (row: any) => {
    setSelectedProformaData({
      id: row.rawId,
      pi_no: row.pi_no,
      quote_no: row.isManual ? undefined : row.source,
      date: row.date,
      valid_until: row.valid_until,
      validity_days: row.validity_days || 30,
      customer: row.customer || { name: row.customer_name },
      items: row.items || [],
      subtotal: row.subtotal,
      tax_amount: row.tax_amount,
      grand_total: row.total_amount,
      notes: row.notes || undefined
    });
    setShowProformaDocModal(true);
  };

  // Create Manual Proforma Invoice
  const handleCreateProformaInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenOrg = piOrgId ? customers.find(c => String(c.id) === String(piOrgId)) : null;
    const finalName = chosenOrg?.name || piCustomerName.trim();
    if (!finalName) {
      toast.error('Please select an existing customer or enter a customer name');
      return;
    }
    const validItems = piItems.filter(it => (it.item_description || '').trim() && Number(it.quantity) > 0);
    if (validItems.length === 0) {
      toast.error('Please add at least one line item with description and quantity');
      return;
    }

    setIsSubmittingProforma(true);
    const loadingToast = toast.loading('Creating proforma invoice...');
    try {
      const noteParts = [
        piCustomerPhone.trim() ? `Phone: ${piCustomerPhone.trim()}` : '',
        piCustomerAddress.trim() ? `Address: ${piCustomerAddress.trim()}` : '',
        piCustomerGstin.trim() ? `GSTIN: ${piCustomerGstin.trim()}` : '',
        piNotes.trim()
      ].filter(Boolean);

      const res = await api.post('/invoices', {
        organization_id: chosenOrg ? chosenOrg.id : null,
        customer_name: finalName,
        customer_phone: piCustomerPhone.trim() || null,
        customer_address: piCustomerAddress.trim() || null,
        customer_gstin: piCustomerGstin.trim() || null,
        sale_type: 'proforma',
        document_type: 'proforma',
        invoice_date: piDate,
        credit_period_days: piValidityDays,
        is_tax_inclusive: piIsTaxInclusive,
        notes: noteParts.join(' | '),
        items: validItems
      });

      toast.success('Proforma Invoice created successfully!', { id: loadingToast });
      setShowCreateProformaModal(false);
      setPiOrgId('');
      setPiCustomerName('');
      setPiCustomerPhone('');
      setPiCustomerAddress('');
      setPiCustomerGstin('');
      setPiNotes('');
      setPiItems([{ item_description: '', quantity: 1, unit_price: 0, tax_rate: 5 }]);
      setActiveTab('proforma');
      await fetchInvoices();

      if (res.data) {
        openProformaModal({
          rawId: res.data.id,
          isManual: true,
          pi_no: res.data.invoice_no || res.data.invoice_number,
          date: res.data.invoice_date || res.data.created_at,
          valid_until: res.data.due_date,
          validity_days: res.data.credit_period_days || piValidityDays,
          customer: res.data.customer || { name: finalName, phone: piCustomerPhone, address: piCustomerAddress, gst_number: piCustomerGstin },
          customer_name: finalName,
          items: validItems.map(it => ({
            item_description: it.item_description,
            quantity: it.quantity,
            unit_price: it.unit_price,
            total_price: it.quantity * it.unit_price
          })),
          subtotal: res.data.subtotal,
          tax_amount: res.data.tax_amount,
          total_amount: res.data.total_amount,
          notes: res.data.notes
        });
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create proforma invoice', { id: loadingToast });
    } finally {
      setIsSubmittingProforma(false);
    }
  };

  // Convert Manual Proforma -> Tax Invoice
  const handleConvertProformaToTax = async (rawId: number) => {
    if (!confirm('Convert this Proforma Invoice into an official GST Tax Invoice?')) return;
    const loadingToast = toast.loading('Converting to Tax Invoice...');
    try {
      const res = await api.post(`/invoices/${rawId}/convert-to-tax`);
      toast.success(`Converted to Tax Invoice ${res.data?.invoice_no || ''}`, { id: loadingToast });
      await fetchInvoices();
      setActiveTab('tax');
      if (res.data) {
        setSelectedInvoiceForModal(res.data);
        setShowTaxInvoiceModal(true);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to convert proforma', { id: loadingToast });
    }
  };

  // Create Customer from Manual Invoice/Proforma and link organization_id
  const handleCreateAndLinkCustomer = async (formData: any) => {
    if (!customerModalInvoiceTarget) return;
    try {
      const custRes = await api.post('/customers', formData);
      const created = custRes.data?.data || custRes.data?.customer || custRes.data;
      if (created?.id) {
        await api.put(`/invoices/${customerModalInvoiceTarget.id}`, {
          organization_id: created.id,
          customer_name: created.name || formData.name
        });
        setInvoices(prev =>
          prev.map(inv =>
            inv.id === customerModalInvoiceTarget.id
              ? { ...inv, organization_id: created.id, customer_name: created.name || formData.name, organizations: created, customer: created }
              : inv
          )
        );
      }
      toast.success(`Customer "${created?.name || formData.name}" created and linked!`);
      setCustomerModalInvoiceTarget(null);
      api.get('/customers').then(r => setCustomers(Array.isArray(r.data) ? r.data : [])).catch(() => {});
      await fetchInvoices();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create customer');
      throw err;
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      {/* ── 1. HEADER ──────────────────────────────────────────────────────── */}
      <DashboardHeader
        title="Invoices & Proforma"
        subtitle="Official GST tax invoices, standalone manual proforma invoices, and commercial receivables."
        icon={Receipt}
        badge="BILLING & INVOICING"
        category={null}
        onRefresh={fetchInvoices}
        isRefreshing={loading}
      />

      {/* ── TABS SWITCHER: TAX INVOICES / PROFORMA INVOICES ────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1.5 rounded-2xl bg-white border border-zinc-200 shadow-xs gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('tax')}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'tax'
                ? 'bg-[#C82A2B] text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <Receipt size={14} />
            <span>Tax Invoices ({taxInvoices.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('proforma')}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'proforma'
                ? 'bg-[#C82A2B] text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <FileText size={14} />
            <span>Proforma Invoices ({proformaRows.length})</span>
          </button>
        </div>
      </div>

      {/* ── 2. OVERDUE RECEIVABLES ALERT BANNER (IF APPLICABLE) ─────────────── */}
      {stats.overdueCount > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-[2rem] p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in duration-300">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-500/20">
              <AlertTriangle size={22} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-rose-600 text-white">
                  Payment Overdue
                </span>
                <h3 className="text-base font-black text-rose-950">
                  {stats.overdueCount} Invoice{stats.overdueCount > 1 ? 's' : ''} Past Due Date
                </h3>
              </div>
              <p className="text-xs font-semibold text-rose-800 mt-1">
                Outstanding overdue amount:{' '}
                <span className="font-mono font-black text-rose-950">
                  {formatCurrency(stats.overdueAmount)}
                </span>{' '}
                requires commercial follow-up.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setStatusFilter('OVERDUE');
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition shrink-0"
          >
            Filter Overdue
          </button>
        </div>
      )}

      {/* ── 4. INVOICES / PROFORMA REGISTER TABLE (WITH INTEGRATED TOOLBAR) ─── */}
      {activeTab === 'tax' ? (
      <div className="bg-white rounded-[2rem] border border-[#C82A2B]/15 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-zinc-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-zinc-900 tracking-tight">Invoices Register</h3>
              <p className="text-xs font-semibold text-zinc-500 mt-0.5">
                Showing {filteredInvoices.length} of {taxInvoices.length} invoices. Click an invoice number to view & print the official GST Tax Invoice.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => setShowPhoneQuoteModal(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-black uppercase tracking-wider shadow-2xs transition cursor-pointer"
              >
                <Phone size={14} />
                <span>Phone Stock Quote</span>
              </button>
              <button
                onClick={() => {
                  setCreateMode('retail');
                  setShowCreateModal(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-300 text-zinc-800 text-xs font-black uppercase tracking-wider shadow-2xs transition cursor-pointer"
              >
                <Plus size={15} />
                <span>Counter Sale</span>
              </button>
              <button
                onClick={() => {
                  setCreateMode('order');
                  setShowCreateModal(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] shadow-sm text-white text-xs font-black uppercase tracking-wider transition cursor-pointer"
              >
                <FileCheck size={15} />
                <span>Invoice Against Sales Order</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <FilterDropdown
              label="Status"
              allLabel="All Statuses"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { label: '🚨 Payment Overdue', value: 'OVERDUE' },
                { label: 'Unpaid Balance', value: 'UNPAID' },
                { label: 'Partially Paid', value: 'PARTIAL' },
                { label: 'Fully Settled', value: 'PAID' }
              ]}
            />
            <FilterDropdown
              label="Sale Type"
              allLabel="All Sale Types"
              value={typeFilter}
              onChange={(val) => setTypeFilter(val)}
              options={[
                { label: 'Against Sales Order (Bulk)', value: 'BULK' },
                { label: 'Counter / OTC Sale', value: 'RETAIL' }
              ]}
            />
            <div className="relative min-w-[240px] flex-1 max-w-md ml-auto">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
              <input
                type="text"
                placeholder="Search invoice no, customer, sales order..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B] bg-zinc-50/50"
              />
            </div>
          </div>
        </div>

        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-zinc-50 text-zinc-900 font-black uppercase text-[10px] tracking-wider border-b border-zinc-200">
              <tr>
                <th className="px-5 py-3.5 text-center align-middle">Invoice Date</th>
                <th className="px-5 py-3.5 text-center">Invoice No</th>
                <th className="px-5 py-3.5 text-center">Sales Order</th>
                <th className="px-5 py-3.5 text-center">Customer / Organization</th>
                <th className="px-5 py-3.5 text-center">Type</th>
                <th className="px-5 py-3.5 text-center align-middle">Due Date</th>
                <th className="px-5 py-3.5 text-center">Total Amount</th>
                <th className="px-5 py-3.5 text-center align-middle">Status</th>
                <th className="px-5 py-3.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/50 text-zinc-700">
              {filteredInvoices.map(inv => {
                const linkedOrderNo = inv.order_no || inv.orders?.order_no;
                const isOverdue = inv.due_status === 'Overdue';

                return (
                  <tr 
                    key={inv.id} 
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('button, a, input, select, textarea, [data-prevent-row-click]')) {
                        return;
                      }
                      openTaxInvoice(inv);
                    }}
                    className="hover:bg-red-50/45 cursor-pointer transition-colors group border-b border-zinc-200/50"
                  >
                    {/* Invoice Date */}
                    <td className="px-5 py-4 text-zinc-800 font-bold whitespace-nowrap text-center align-middle">
                      {formatDate(inv.invoice_date || inv.created_at)}
                    </td>

                    {/* Invoice No */}
                    <td className="px-5 py-4">
                      <div className="font-mono font-bold text-[#991b1b] text-xs flex items-center gap-1.5">
                        <FileText size={14} />
                        <span>{inv.invoice_no}</span>
                      </div>
                    </td>

                    {/* Sales Order Reference */}
                    <td className="px-5 py-4">
                      {linkedOrderNo ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-mono text-[11px] font-bold">
                          <ShoppingBag size={12} className="text-indigo-600" />
                          {linkedOrderNo}
                        </span>
                      ) : (
                        <span className="text-zinc-400 font-mono text-[11px]">— Retail</span>
                      )}
                    </td>

                    {/* Customer */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {inv.organization_id ? (
                          <Link
                            href={`/customers/${inv.organization_id}`}
                            className="font-bold text-zinc-900 hover:text-[#C82A2B] text-xs underline-offset-2 hover:underline"
                          >
                            {inv.customer_name}
                          </Link>
                        ) : (
                          <p className="font-bold text-zinc-900 text-xs">{inv.customer_name}</p>
                        )}
                        <CustomerRiskFavBadge 
                          isRisk={Boolean(inv.organizations?.is_risk)} 
                          isSpecial={Boolean(inv.organizations?.is_special)} 
                          size={18} 
                        />
                        {!inv.organization_id && !linkedOrderNo && (
                          <button
                            type="button"
                            onClick={() =>
                              setCustomerModalInvoiceTarget({
                                id: inv.id,
                                name: inv.customer_name || '',
                                branch_id: (inv as any).branch_id || null
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[#C82A2B] text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                            title="Create official Customer record prefilled with this invoice's details"
                          >
                            <UserPlus size={11} />
                            <span>Add Customer</span>
                          </button>
                        )}
                      </div>
                      {(() => {
                        const sector = inv.organizations?.industries?.name || inv.organizations?.industry;
                        return sector ? (
                          <p className="text-[10px] font-bold text-[#9E1B1D] uppercase tracking-wider truncate mt-0.5">
                            {sector}
                          </p>
                        ) : null;
                      })()}
                      {inv.organizations?.gst_number && (
                        <p className="text-[10px] font-mono text-zinc-400 mt-0.5">
                          GST: {inv.organizations.gst_number}
                        </p>
                      )}
                    </td>

                    {/* Sale Type */}
                    <td className="px-5 py-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          inv.sale_type === 'bulk' || linkedOrderNo
                            ? 'bg-purple-100 text-purple-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {inv.sale_type === 'bulk' || linkedOrderNo ? 'Bulk Order' : 'Counter Sale'}
                      </span>
                    </td>

                    {/* Due Date & Overdue Tag */}
                    <td className="px-5 py-4 text-center align-middle">
                      {inv.due_date ? (
                        <div className="text-center">
                          <p className={`font-mono text-xs text-center font-bold ${isOverdue ? 'font-black text-rose-600' : inv.due_status === 'Due' ? 'font-black text-amber-600' : 'text-zinc-800'}`}>
                            {formatDate(inv.due_date)}
                          </p>
                          {isOverdue && (
                            <span className="inline-block mt-0.5 px-2 py-0.2 rounded text-[9px] font-black uppercase tracking-wide bg-rose-600 text-white">
                              {inv.days_overdue}d Overdue
                            </span>
                          )}
                          {inv.due_status === 'Due' && inv.payment_status !== 'Fully Paid' && inv.payment_status !== 'Paid' && (
                            <span className="inline-block mt-0.5 px-2 py-0.2 rounded text-[9px] font-black uppercase tracking-wide bg-amber-500 text-white">
                              Due Today
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>

                    {/* Total Amount */}
                    <td className="px-5 py-4 text-right">
                      <p className="text-sm md:text-base font-mono font-medium tracking-tight tabular-nums text-zinc-900">
                        {formatCurrency(inv.total_amount, false)}
                      </p>
                      <span className="text-[10px] text-zinc-400">
                        {inv.is_tax_inclusive ? 'Tax Inclusive' : '+ GST Tax'}
                      </span>
                    </td>

                    {/* Payment Status */}
                    <td className="px-5 py-4 text-center align-middle">
                      <StatusBadge status={isOverdue ? 'Overdue' : inv.payment_status} size="sm" />
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openTaxInvoice(inv)}
                          className="p-2 text-[#991b1b] hover:text-[#7f1d1d] hover:bg-rose-50 rounded-xl transition cursor-pointer"
                          title="View & Print Official GST Tax Invoice"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          onClick={() => handleDeleteInvoice(inv.id)}
                          className="p-2 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                          title="Delete Invoice (Branch Manager Only)"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredInvoices.length === 0 && !loading && (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-zinc-400">
                    <Receipt size={32} className="mx-auto mb-2 text-zinc-300" />
                    <p className="font-semibold text-sm">No invoices found matching your criteria.</p>
                    <p className="text-xs text-zinc-400 mt-1">Generate an invoice against a sales order or perform a counter sale.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
      <div className="bg-white rounded-[2rem] border border-[#C82A2B]/15 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-zinc-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-zinc-900 tracking-tight">Proforma Invoices Register</h3>
              <p className="text-xs font-semibold text-zinc-500 mt-0.5">
                Showing {filteredProformas.length} of {proformaRows.length} proforma invoices (manual standalone & quotation-derived).
              </p>
            </div>
            <button
              onClick={() => setShowCreateProformaModal(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider shadow-sm transition cursor-pointer shrink-0"
            >
              <Plus size={15} />
              <span>Create Proforma Invoice</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <FilterDropdown
              label="Source"
              allLabel="All Sources"
              value={proformaSourceFilter}
              onChange={(val) => setProformaSourceFilter(val)}
              options={[
                { label: 'Manual Proforma', value: 'MANUAL' },
                { label: 'From Quotation', value: 'QUOTATION' }
              ]}
            />
            <div className="relative min-w-[240px] flex-1 max-w-md ml-auto">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
              <input
                type="text"
                placeholder="Search proforma no, customer, quotation..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B] bg-zinc-50/50"
              />
            </div>
          </div>
        </div>

        <div className="max-h-[calc(100vh-15rem)] min-h-[300px] overflow-auto custom-scrollbar">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-zinc-50 text-zinc-900 font-black uppercase text-[10px] tracking-wider border-b border-zinc-200">
              <tr>
                <th className="px-5 py-3.5 text-center">Date</th>
                <th className="px-5 py-3.5 text-center">Proforma No</th>
                <th className="px-5 py-3.5 text-center">Source</th>
                <th className="px-5 py-3.5 text-center">Customer</th>
                <th className="px-5 py-3.5 text-center">Valid Until</th>
                <th className="px-5 py-3.5 text-center">Total Amount</th>
                <th className="px-5 py-3.5 text-center">Status</th>
                <th className="px-5 py-3.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/50 text-zinc-700">
              {filteredProformas.map(row => (
                <tr
                  key={row.id}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('button, a, input, select, textarea')) return;
                    openProformaModal(row);
                  }}
                  className="hover:bg-red-50/45 cursor-pointer transition-colors border-b border-zinc-200/50"
                >
                  <td className="px-5 py-4 text-zinc-800 font-bold whitespace-nowrap text-center">
                    {formatDate(row.date)}
                  </td>
                  <td className="px-5 py-4">
                    <div className="font-mono font-bold text-[#991b1b] text-xs flex items-center gap-1.5">
                      <FileText size={14} />
                      <span>{row.pi_no}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-center">
                    {row.isManual ? (
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900">
                        Manual
                      </span>
                    ) : (
                      <span className="inline-block px-2.5 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-mono text-[11px] font-bold">
                        {row.source}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      {row.organization_id ? (
                        <Link
                          href={`/customers/${row.organization_id}`}
                          className="font-bold text-zinc-900 hover:text-[#C82A2B] text-xs underline-offset-2 hover:underline"
                        >
                          {row.customer_name}
                        </Link>
                      ) : (
                        <span className="font-bold text-zinc-900 text-xs">{row.customer_name}</span>
                      )}
                      {row.isManual && !row.organization_id && (
                        <button
                          type="button"
                          onClick={() => {
                            const phoneMatch = (row.notes || '').match(/Phone:\s*([^|]+)/i);
                            const addrMatch = (row.notes || '').match(/Address:\s*([^|]+)/i);
                            setCustomerModalInvoiceTarget({
                              id: row.rawId,
                              name: row.customer_name || '',
                              phone: row.customer?.phone || row.customer?.contact_number || (phoneMatch ? phoneMatch[1].trim() : ''),
                              address: row.customer?.address || (addrMatch ? addrMatch[1].trim() : ''),
                              branch_id: row.branch_id || null
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[#C82A2B] text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                          title="Add as official customer with prefilled details"
                        >
                          <UserPlus size={11} />
                          <span>Add Customer</span>
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-center font-mono text-xs font-bold text-zinc-700">
                    {row.valid_until ? formatDate(row.valid_until) : `${row.validity_days}d`}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <p className="text-sm md:text-base font-mono font-medium tracking-tight tabular-nums text-zinc-900">
                      {formatCurrency(row.total_amount, false)}
                    </p>
                    <span className="text-[10px] text-zinc-400">
                      {row.is_tax_inclusive ? 'Tax Inclusive' : '+ GST Tax'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <StatusBadge status={row.status} size="sm" />
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openProformaModal(row)}
                        className="p-2 text-[#991b1b] hover:text-[#7f1d1d] hover:bg-rose-50 rounded-xl transition cursor-pointer"
                        title="View & Print Proforma Invoice"
                      >
                        <Eye size={16} />
                      </button>
                      {row.isManual && row.status !== 'Converted' && canConvertProforma && canActOnBranch(row.branch_id) && (
                        <button
                          type="button"
                          onClick={() => handleConvertProformaToTax(row.rawId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                          title="Convert to Official Tax Invoice"
                        >
                          <ArrowRightLeft size={12} />
                          <span>To Tax Inv</span>
                        </button>
                      )}
                      {row.isManual && row.status !== 'Converted' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteInvoice(row.rawId)}
                          className="p-2 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                          title="Delete Proforma Invoice"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredProformas.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-zinc-400">
                    <FileText size={32} className="mx-auto mb-2 text-zinc-300" />
                    <p className="font-semibold text-sm">No proforma invoices found.</p>
                    <p className="text-xs text-zinc-400 mt-1">Click &quot;Create Proforma Invoice&quot; to issue a standalone proforma.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* ── 6. CREATE INVOICE MODAL (DUAL MODE) ─────────────────────────────── */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-[2.5rem] max-w-3xl w-full p-6 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto border border-zinc-200 relative overflow-x-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#801416] via-[#C82A2B] to-[#9E1B1D] absolute top-0 left-0" />
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
              <div>
                <h3 className="text-xl font-black text-zinc-900 tracking-tight flex items-center gap-2">
                  <FileText className="text-[#C82A2B]" size={22} />
                  <span>Generate Customer Invoice</span>
                </h3>
                <p className="text-xs font-semibold text-zinc-500 mt-0.5">
                  Select an existing sales order for an official GST Tax Invoice, or bill a counter OTC retail customer.
                </p>
              </div>

              {/* Mode Tabs */}
              <div className="flex bg-zinc-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setCreateMode('order')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                    createMode === 'order'
                      ? 'bg-[#C82A2B] text-white shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Against Sales Order
                </button>
                <button
                  type="button"
                  onClick={() => setCreateMode('retail')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                    createMode === 'retail'
                      ? 'bg-zinc-900 text-white shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Counter Sale
                </button>
              </div>
            </div>

            {/* TAB 1: AGAINST SALES ORDER */}
            {createMode === 'order' && (
              <form onSubmit={handleCreateOrderInvoice} className="space-y-5">
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                  <ShoppingBag size={18} className="text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-black">Sales Order Tax Invoice:</strong> This will create an official GST Tax Invoice directly against the selected sales order, pulling confirmed order quantities, agreed quotation rates, and institutional credit terms.
                  </div>
                </div>

                {/* Sales Order Selection */}
                <div className="space-y-2">
                  <label className="block text-xs font-black uppercase tracking-wider text-zinc-700">
                    Select Confirmed Sales Order *
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
                    <input
                      type="text"
                      placeholder="Type to filter sales orders by # or customer..."
                      value={orderSearchTerm}
                      onChange={e => setOrderSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 rounded-xl border border-zinc-200 text-xs font-medium mb-2 bg-zinc-50"
                    />
                  </div>

                  <Select
                    required
                    placeholder="-- Select Confirmed Sales Order --"
                    value={selectedOrderId ? String(selectedOrderId) : ''}
                    onChange={val => setSelectedOrderId(val ? Number(val) : '')}
                    options={filteredOrders.map(o => {
                      const orgName = o.quotations?.organizations?.name || 'Client';
                      const val = o.quotations?.final_quote_value || 0;
                      return {
                        value: String(o.id),
                        label: `${o.order_no} · ${orgName} (${formatCurrency(val)}) — [${o.status}]`
                      };
                    })}
                  />
                </div>

                {/* Selected Order Summary Card */}
                {selectedOrder && (
                  <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-2xl space-y-3 animate-in fade-in duration-200 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-indigo-950 uppercase tracking-wider text-[11px]">
                        Order Profile: {selectedOrder.order_no}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-600 text-white">
                        {selectedOrder.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-zinc-700">
                      <div>
                        <span className="text-[10px] font-bold text-zinc-400 block uppercase">Client Organization</span>
                        <span className="font-bold text-zinc-900">
                          {selectedOrder.quotations?.organizations?.name || 'Bulk Client'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-zinc-400 block uppercase">Quoted Value</span>
                        <span className="font-mono font-black text-zinc-900">
                          {formatCurrency(selectedOrder.quotations?.final_quote_value || 0)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-zinc-400 block uppercase">GST Mode</span>
                        <span className="font-bold text-zinc-900">
                          {selectedOrder.quotations?.is_tax_inclusive ? 'Tax Inclusive' : `Tax Exclusive (${selectedOrder.quotations?.tax_rate || 5}%)`}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Invoice Date & Credit Period */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-zinc-700 mb-1.5">
                      Invoice Issue Date
                    </label>
                    <DatePicker
                      required
                      value={invoiceDate}
                      onChange={setInvoiceDate}
                      placeholder="Invoice Date"
                      className="w-full bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-zinc-700 mb-1.5">
                      Credit Period (Days)
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      max="365"
                      value={creditPeriodDays}
                      onChange={e => setCreditPeriodDays(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 border border-zinc-200 rounded-xl text-xs font-semibold bg-white"
                      placeholder="e.g. 30"
                    />
                    <p className="text-[10px] font-medium text-zinc-400 mt-1">
                      Due date will be automatically set to {creditPeriodDays} days from the invoice issue date.
                    </p>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-zinc-700 mb-1.5">
                    Invoice Notes / Commercial Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={orderInvoiceNotes}
                    onChange={e => setOrderInvoiceNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-zinc-200 rounded-xl text-xs font-medium bg-white"
                    placeholder="Enter any billing remarks or terms..."
                  />
                </div>

                {/* Modal Footer Actions */}
                <div className="flex justify-end gap-3 pt-3 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-5 py-2.5 text-zinc-600 hover:bg-zinc-100 rounded-xl text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingOrderInvoice || !selectedOrderId}
                    className="px-6 py-2.5 bg-[#991b1b] hover:bg-[#7f1d1d] text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    <FileCheck size={16} />
                    <span>{isSubmittingOrderInvoice ? 'Generating GST Invoice...' : 'Generate GST Tax Invoice'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: COUNTER / RETAIL SALE */}
            {createMode === 'retail' && (
              <form onSubmit={handleCreateRetailInvoice} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-zinc-700 mb-1">
                      Customer Name / Walk-In *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Individual / Student Counter Sale"
                      value={customerName}
                      onChange={e => setCustomerName(e.target.value)}
                      className="w-full px-3.5 py-2 border rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-zinc-700 mb-1">
                      Customer Category
                    </label>
                    <Select
                      value={customerType}
                      onChange={setCustomerType}
                      options={[
                        { value: 'Individual', label: 'Individual Counter Customer' },
                        { value: 'Business', label: 'Institution / Organization' }
                      ]}
                    />
                  </div>
                </div>

                {/* Tax Inclusive Toggle */}
                <div className="flex items-center gap-3 p-3 bg-zinc-50 border rounded-xl">
                  <input
                    type="checkbox"
                    id="taxToggle"
                    checked={isTaxInclusive}
                    onChange={e => setIsTaxInclusive(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                  />
                  <label htmlFor="taxToggle" className="text-xs font-bold text-zinc-700 cursor-pointer">
                    Tax Inclusive Billing (Tax already included in line unit prices)
                  </label>
                </div>

                {/* Barcode Scanner Entry */}
                <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl space-y-2">
                  <label className="block text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                    <Scan className="w-4 h-4 text-indigo-600" />
                    Instant Barcode Entry (Scan or Type Barcode)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Scan or type barcode string (e.g. BRC-1001)..."
                      value={barcodeInput}
                      onChange={e => setBarcodeInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddItemByBarcode();
                        }
                      }}
                      className="flex-1 px-3 py-1.5 bg-white border rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddItemByBarcode}
                      disabled={isScanning}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      Add Barcode
                    </button>
                  </div>
                </div>

                {/* Line Items List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-black uppercase tracking-wider text-zinc-700">
                      Line Items
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setRetailItems([
                          ...retailItems,
                          {
                            item_description: 'Custom Apparel Item',
                            design_number: 'CUSTOM',
                            barcode: '',
                            quantity: 1,
                            unit_price: 500,
                            tax_rate: 5
                          }
                        ])
                      }
                      className="text-xs text-emerald-600 hover:text-emerald-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      + Add Item
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-2 text-[10px] font-black uppercase text-zinc-500 px-2">
                    <span className="col-span-5">Description</span>
                    <span className="col-span-2">Qty</span>
                    <span className="col-span-2">Price (₹)</span>
                    <span className="col-span-2">Tax Slab</span>
                    <span className="col-span-1 text-right">Total</span>
                  </div>

                  {retailItems.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-zinc-50 p-2 rounded-xl text-xs">
                      <input
                        type="text"
                        placeholder="Item description"
                        value={it.item_description}
                        onChange={e => {
                          const n = [...retailItems];
                          n[idx].item_description = e.target.value;
                          setRetailItems(n);
                        }}
                        className="col-span-5 px-2 py-1 border rounded bg-white text-xs"
                      />
                      <input
                        type="number"
                        min="1"
                        value={it.quantity}
                        onChange={e => {
                          const n = [...retailItems];
                          n[idx].quantity = Math.max(1, Number(e.target.value));
                          setRetailItems(n);
                        }}
                        className="col-span-2 px-2 py-1 border rounded bg-white text-center text-xs"
                      />
                      <input
                        type="number"
                        min="0"
                        value={it.unit_price}
                        onChange={e => {
                          const n = [...retailItems];
                          n[idx].unit_price = Number(e.target.value);
                          setRetailItems(n);
                        }}
                        className="col-span-2 px-2 py-1 border rounded bg-white text-right text-xs"
                      />
                      <div className="col-span-2">
                        <Select
                          value={String(it.tax_rate)}
                          onChange={val => {
                            const n = [...retailItems];
                            n[idx].tax_rate = Number(val);
                            setRetailItems(n);
                          }}
                          className="!py-1 !text-xs"
                          options={taxMasters.map(t => ({
                            value: String(t.rate),
                            label: `${t.rate}% ${t.name?.split('-')[0]}`
                          }))}
                        />
                      </div>
                      <div className="col-span-1 flex items-center justify-end">
                        {retailItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRetailItems(retailItems.filter((_, i) => i !== idx))}
                            className="text-zinc-400 hover:text-red-500 font-bold px-1"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Estimated Total */}
                  <div className="p-3 bg-zinc-100 rounded-xl space-y-1 text-xs text-zinc-700">
                    <div className="flex justify-between font-bold text-sm text-zinc-900">
                      <span>Total Amount:</span>
                      <span className="font-mono text-emerald-700 font-black">
                        ₹
                        {Math.round(
                          isTaxInclusive
                            ? retailItems.reduce((s, it) => s + it.quantity * it.unit_price, 0)
                            : retailItems.reduce(
                                (s, it) => s + it.quantity * it.unit_price + it.quantity * it.unit_price * (it.tax_rate / 100),
                                0
                              )
                        ).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex justify-end gap-3 pt-3 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-5 py-2.5 text-zinc-600 hover:bg-zinc-100 rounded-xl text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingRetail}
                    className="px-6 py-2.5 bg-[#C82A2B] hover:bg-[#A81D1E] shadow-lg shadow-[#C82A2B]/20 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmittingRetail ? 'Generating...' : 'Generate Retail Invoice'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Phone / Direct In-Stock Quote & Dispatch Modal */}
      <PhoneStockQuoteModal
        isOpen={showPhoneQuoteModal}
        onClose={() => setShowPhoneQuoteModal(false)}
        onCreated={(doc, mode) => {
          fetchInvoices();
          if (mode === 'tax_invoice' && doc) {
            setSelectedInvoiceForModal(doc);
            setShowTaxInvoiceModal(true);
          } else {
            setActiveTab('proforma');
          }
        }}
      />

      {/* ── 7. OFFICIAL GST TAX INVOICE MODAL (SAME STYLE AS PRO FORMA) ───── */}
      <TaxInvoiceModal
        isOpen={showTaxInvoiceModal}
        onClose={() => setShowTaxInvoiceModal(false)}
        data={selectedInvoiceForModal}
      />

      {/* ── 8. CREATE MANUAL PROFORMA INVOICE MODAL ─────────────────────────── */}
      {showCreateProformaModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-[2rem] w-full max-w-3xl shadow-2xl border border-zinc-200 overflow-hidden my-6">
            <div className="p-6 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/70">
              <div>
                <h3 className="text-lg font-black text-zinc-900 tracking-tight">Create Manual Proforma Invoice</h3>
                <p className="text-xs font-semibold text-zinc-500 mt-0.5">
                  Issue a standalone Proforma Invoice (PR-...) for an existing or walk-in customer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateProformaModal(false)}
                className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateProformaInvoice} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                    Existing Customer (Optional)
                  </label>
                  <select
                    value={piOrgId}
                    onChange={e => {
                      const val = e.target.value;
                      setPiOrgId(val);
                      const org = customers.find(c => String(c.id) === val);
                      if (org) {
                        setPiCustomerName(org.name || '');
                        setPiCustomerPhone(org.contact_number || org.phone || '');
                        setPiCustomerAddress(org.address || '');
                        setPiCustomerGstin(org.gst_number || '');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-[#C82A2B]"
                  >
                    <option value="">-- Walk-in / New Customer --</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                    Customer / Institution Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={piCustomerName}
                    onChange={e => setPiCustomerName(e.target.value)}
                    placeholder="Enter customer or school/company name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={piCustomerPhone}
                    onChange={e => setPiCustomerPhone(e.target.value)}
                    placeholder="Optional contact number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={piCustomerGstin}
                    onChange={e => setPiCustomerGstin(e.target.value)}
                    placeholder="e.g., 32ABCDE1234F1Z5"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                    Proforma Date
                  </label>
                  <DatePicker value={piDate} onChange={setPiDate} />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                    Validity (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={piValidityDays}
                    onChange={e => setPiValidityDays(Math.max(1, Number(e.target.value) || 30))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                    Tax Mode
                  </label>
                  <select
                    value={piIsTaxInclusive ? 'inclusive' : 'exclusive'}
                    onChange={e => setPiIsTaxInclusive(e.target.value === 'inclusive')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-[#C82A2B]"
                  >
                    <option value="exclusive">Tax Exclusive (+GST)</option>
                    <option value="inclusive">Tax Inclusive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                  Address
                </label>
                <input
                  type="text"
                  value={piCustomerAddress}
                  onChange={e => setPiCustomerAddress(e.target.value)}
                  placeholder="Optional billing/delivery address"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B]"
                />
              </div>

              {/* Line Items */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Line Items</span>
                  <button
                    type="button"
                    onClick={() => setPiItems(prev => [...prev, { item_description: '', quantity: 1, unit_price: 0, tax_rate: 5 }])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[11px] font-black uppercase cursor-pointer"
                  >
                    <Plus size={12} /> Add Line
                  </button>
                </div>

                {piItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/70">
                    <input
                      type="text"
                      placeholder="Item description *"
                      value={it.item_description}
                      onChange={e => {
                        const val = e.target.value;
                        setPiItems(prev => prev.map((row, i) => i === idx ? { ...row, item_description: val } : row));
                      }}
                      className="col-span-5 px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Qty"
                      value={it.quantity}
                      onChange={e => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setPiItems(prev => prev.map((row, i) => i === idx ? { ...row, quantity: val } : row));
                      }}
                      className="col-span-2 px-2.5 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white text-center"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Rate ₹"
                      value={it.unit_price}
                      onChange={e => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setPiItems(prev => prev.map((row, i) => i === idx ? { ...row, unit_price: val } : row));
                      }}
                      className="col-span-2 px-2.5 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white text-right"
                    />
                    <select
                      value={it.tax_rate}
                      onChange={e => {
                        const val = Number(e.target.value) || 0;
                        setPiItems(prev => prev.map((row, i) => i === idx ? { ...row, tax_rate: val } : row));
                      }}
                      className="col-span-2 px-2 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white"
                    >
                      <option value={0}>0% GST</option>
                      <option value={5}>5% GST</option>
                      <option value={12}>12% GST</option>
                      <option value={18}>18% GST</option>
                    </select>
                    <button
                      type="button"
                      disabled={piItems.length <= 1}
                      onClick={() => setPiItems(prev => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 p-1.5 text-zinc-400 hover:text-rose-600 disabled:opacity-30 flex justify-center cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-wider mb-1.5">
                  Notes / Terms
                </label>
                <textarea
                  rows={2}
                  value={piNotes}
                  onChange={e => setPiNotes(e.target.value)}
                  placeholder="Advance payment instructions, delivery terms, etc."
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-[#C82A2B]"
                />
              </div>

              <div className="p-3 bg-zinc-100 rounded-xl flex justify-between items-center text-xs">
                <span className="font-bold text-zinc-700">Estimated Grand Total:</span>
                <span className="font-mono text-base font-black text-[#C82A2B]">
                  {formatCurrency(
                    piIsTaxInclusive
                      ? piItems.reduce((s, it) => s + it.quantity * it.unit_price, 0)
                      : piItems.reduce((s, it) => s + it.quantity * it.unit_price * (1 + (it.tax_rate || 0) / 100), 0),
                    false
                  )}
                </span>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setShowCreateProformaModal(false)}
                  className="px-5 py-2.5 text-zinc-600 hover:bg-zinc-100 rounded-xl text-xs font-bold uppercase cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProforma}
                  className="px-6 py-2.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingProforma ? 'Creating...' : 'Create Proforma Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 9. PROFORMA INVOICE DOCUMENT MODAL ──────────────────────────────── */}
      <ProFormaInvoiceModal
        isOpen={showProformaDocModal}
        onClose={() => setShowProformaDocModal(false)}
        data={selectedProformaData}
      />

      {/* ── 10. ADD CUSTOMER FROM MANUAL INVOICE/PROFORMA MODAL ─────────────── */}
      <CustomerFormModal
        isOpen={Boolean(customerModalInvoiceTarget)}
        onClose={() => setCustomerModalInvoiceTarget(null)}
        onSubmit={handleCreateAndLinkCustomer}
        initialValues={customerModalInvoiceTarget}
        industries={industries}
        branches={branches}
        zones={zones}
      />
    </div>
  );
}
