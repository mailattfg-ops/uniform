'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Cookies from 'js-cookie';
import {
  Star,
  Settings,
  Building2,
  ChevronLeft,
  Ruler,
  ChevronDown,
  User,
  Calculator,
  Package,
  LogOut,
  ReceiptText,
  Users,
  History,
  Tag,
  ShoppingBag,
  ShoppingCart,
  Factory,
  Receipt,
  BarChart3
} from 'lucide-react';

interface Subsection {
  label: string;
  href: string;
}

interface ModuleItem {
  icon: any;
  label: string;
  href: string;
  subsections: Subsection[];
}

const modules: ModuleItem[] = [
  {
    icon: Star, label: 'Home', href: '/dashboard',
    subsections: []
  },
  {
    icon: Users, label: 'CRM', href: '/crm',
    subsections: [
      { label: 'Feeds', href: '/customers/feeds' },
      { label: 'Leads', href: '/customers/leads' },
      { label: 'Deals', href: '/customers/deals' },
      { label: 'Quotations', href: '/marketing/quotations' },
      { label: 'Customers', href: '/customers' },
    ]
  },
  {
    icon: Tag, label: 'Items', href: '/items',
    subsections: [
      { label: 'Fabrics', href: '/admin/inventory/fabrics' },
      { label: 'Readymades', href: '/admin/products' },
      { label: 'Accessories', href: '/admin/accessories' },
      { label: 'Trims', href: '/admin/inventory/trims' }
    ]
  },
  {
    icon: Ruler, label: 'Measurements', href: '/measurements',
    subsections: [
      { label: 'Record Measurements', href: '/measurements/entry' },
      { label: 'Measurement History', href: '/measurements/history' },
      { label: 'Industry Templates', href: '/measurements/templates' },
      { label: 'Fitting Tokens', href: '/measurements/tokens' },
      { label: 'Consumption List', href: '/coming-soon?feature=Consumption%20List&module=Measurements' }
    ]
  },
  {
    icon: Calculator, label: 'SAM Engineering', href: '/sam-management',
    subsections: [
      { label: 'SAM Calculator', href: '/sam-management/calculator' },
      { label: 'Configurations', href: '/sam-management/configurations' },
      { label: 'Fabric SAM', href: '/sam-management/fabric' },
    ]
  },
  {
    icon: Package, label: 'Inventory', href: '/inventory',
    subsections: [
      { label: 'Fabric Stock', href: '/admin/inventory/fabric-stock' },
      { label: 'Readymade Stock', href: '/admin/inventory/product-stock' },
      { label: 'Accessories Stock', href: '/admin/inventory/accessories-stock' },
      { label: 'Trims Stock', href: '/admin/inventory/trims-stock' },
      { label: 'Stock Transfers', href: '/branches/transfers' },
      { label: '3-Tier Stock & Transfers', href: '/inventory/transfers' },
      { label: 'Branch Inventory', href: '/branches/inventory' },
      { label: 'GRN Entry', href: '/inventory/grn' },
      { label: 'Move Rack Items', href: '/inventory/move-rack' },
      { label: 'Scan Barcode / QR', href: '/inventory/scan' },
    ]
  },
  {
    icon: ShoppingBag, label: 'Sales', href: '/sales',
    subsections: [
      { label: 'Sales Orders', href: '/marketing/order-placement' },
      { label: 'Operations Review', href: '/marketing/operation-team' },
      { label: 'Delivery Challans (DC)', href: '/billing/delivery-challans' },
      { label: 'Packages', href: '/coming-soon?feature=Packages&module=Sales' },
      { label: 'Alterations & Returns', href: '/coming-soon?feature=Alterations%20%26%20Returns&module=Sales' },
    ]
  },
  {
    icon: ShoppingCart, label: 'Purchase', href: '/purchase',
    subsections: [
      { label: 'Vendors Manager', href: '/admin/vendors' },
      { label: 'Purchase Orders (PO)', href: '/admin/purchase-orders' },
      { label: 'GRN Approval', href: '/purchase/grn-approval' },
      { label: 'Purchase Bills & Receives', href: '/coming-soon?feature=Purchase%20Bills%20%26%20Receives&module=Purchase' },
    ]
  },
  {
    icon: Factory, label: 'Factory Operations', href: '/factory',
    subsections: [
      { label: 'Job Cards & PO Handler', href: '/factory/job-cards' },
      { label: 'Production Queue', href: '/factory/production-queue' }
    ]
  },
  {
    icon: Receipt, label: 'Accounts', href: '/accounts',
    subsections: [
      { label: 'Chart of Accounts', href: '/accounts/chart-of-accounts' },
      { label: 'Financial Reports', href: '/accounts/reports' },
      { label: 'Invoices & Proforma', href: '/billing/invoices' },
      { label: 'Customer Payments', href: '/marketing/initial-payment' },
      { label: 'GRN Verification & Approval', href: '/accounts/grn-approval' },
      { label: 'HSN Management', href: '/accounts/hsn' },
      { label: 'Vendor Payments & Expenses', href: '/coming-soon?feature=Vendor%20Payments%20%26%20Expenses&module=Accounts' },
      { label: 'Company Bank & Profile', href: '/admin/company' },
    ]
  },
  {
    icon: BarChart3, label: 'Reports', href: '/reports',
    subsections: [
      { label: 'SAM & Operations Reports', href: '/sam-management/reports' },
      { label: 'Audit Trail Logs', href: '/admin/audit' },
    ]
  },
  {
    icon: Settings, label: 'Admin Settings', href: '/admin',
    subsections: [
      { label: 'Industry Sectors', href: '/admin/industries' },
      { label: 'Staff Management', href: '/admin/employees' },
      { label: 'User Roles & Permissions', href: '/admin/roles' },
      { label: 'US Size Charts', href: '/admin/size-charts' },
      { label: 'Measurement Config', href: '/admin/measures' },
      { label: 'Measurement Approvals', href: '/admin/approvals/measurements' },
      { label: 'Branches & Outlets', href: '/branches/outlets' }
    ]
  }
];

// ── Static Permission Mapping Rules ──────────────────────────────────────────
const MODULE_PERMISSION_MAP: Record<string, string[]> = {
  'CRM': ['view_schools', 'manage_schools', 'view_organizations', 'manage_quotations', 'view_quotations', 'branch_sales', 'view_leads', 'manage_leads', 'view_all_leads'],
  'Items': ['manage_inventory', 'view_inventory', 'manage_products', 'view_products', 'manage_art_numbers', 'manage_design_numbers', 'manage_group_designs'],
  'Measurements': ['manage_measurements', 'view_measurements', 'view_own_measurements', 'manage_templates', 'manage_tokens', 'approve_measurements', 'manage_measurement_config'],
  'SAM Engineering': ['manage_system', 'manage_sam'],
  'Inventory': ['manage_inventory', 'view_inventory', 'branch_transfers', 'branch_inventory', 'move_inventory'],
  // Sales & Accounts use their own permissions, not the general quoting ones (salespeople have those)
  'Sales': ['view_orders', 'manage_orders', 'manage_delivery_challans', 'corporate_approver', 'submit_quotations_ops', 'approve_quotations_ops', 'approve_hq_deals', 'manage_system'],
  'Purchase': ['manage_system', 'manage_inventory', 'view_inventory', 'view_vendors', 'manage_vendors', 'manage_purchase_orders', 'manage_purchase_bills'],
  'Factory Operations': ['manage_system', 'factory_po_handler', 'factory_floor'],
  'Accounts': ['manage_invoices', 'view_invoices', 'manage_payments', 'manage_expenses', 'manage_company_bank', 'manage_system'],
  'Reports': ['manage_system', 'manage_sam', 'view_audit_logs', 'view_sam_reports'],
  'Admin Settings': ['manage_system', 'view_audit_logs', 'manage_employees', 'manage_industries', 'manage_size_charts', 'manage_roles', 'manage_branches', 'approve_measurements', 'manage_measurement_config'],
  // Legacy aliases
  'Customer & Lead Management': ['view_schools', 'manage_schools', 'view_organizations'],
  'Product Management': ['manage_inventory', 'view_inventory', 'manage_products', 'view_products'],
  'Admin Controls': ['manage_system', 'view_audit_logs'],
  'Marketing': ['manage_quotations', 'view_quotations', 'branch_sales', 'corporate_approver', 'submit_quotations_ops'],
  'SAM Management': ['manage_system', 'manage_sam'],
  'Multi-Branch Hub': ['branch_sales', 'manage_system', 'branch_transfers'],
  'Billing & Invoicing': ['manage_quotations', 'manage_system', 'branch_sales', 'manage_invoices', 'view_invoices']
};

const SUB_PERMISSION_MAP: Record<string, string[]> = {
  // CRM
  'Feeds': ['view_leads', 'manage_leads', 'view_all_leads', 'manage_lead_stage_feeds', 'branch_sales', 'manage_system'],
  'Leads': ['view_leads', 'manage_leads', 'view_all_leads', 'view_schools', 'manage_schools', 'view_organizations', 'branch_sales', 'manage_system'],
  'New Deals': ['view_leads', 'manage_leads', 'view_all_leads', 'manage_quotations', 'branch_sales', 'manage_system'],
  'Deals': ['view_leads', 'manage_leads', 'view_all_leads', 'manage_quotations', 'branch_sales', 'manage_system'],
  'Quotations': ['manage_quotations', 'view_quotations', 'branch_sales', 'submit_quotations_bm', 'submit_quotations_ops', 'corporate_approver', 'manage_system'],
  'Customers': ['view_schools', 'manage_schools', 'view_organizations'],
  'Customer Portal': ['view_schools', 'manage_schools', 'view_organizations'],
  'Organizations CRM': ['view_schools', 'manage_schools', 'view_organizations'],
  'Customer Directory': ['view_schools', 'manage_schools', 'view_organizations'],
  'Customer Departments': ['view_schools', 'manage_schools', 'view_organizations', 'manage_departments'],
  'Leads Registry': ['view_leads', 'manage_leads', 'view_all_leads', 'view_schools', 'manage_schools', 'view_organizations', 'branch_sales'],
  'Organization': ['view_schools', 'manage_schools', 'view_organizations'],

  // Items
  'Readymades': ['manage_products', 'view_products'],
  'Products': ['manage_products', 'view_products'],
  'Product Types': ['manage_products', 'view_products'],
  'Group Designs': ['manage_products', 'view_products', 'manage_group_designs'],
  'Group Design Catalog': ['manage_products', 'view_products', 'manage_group_designs'],
  'Design Numbers (DNS/DMG)': ['manage_products', 'view_products', 'manage_design_numbers'],
  'Design Numbers (DNS/DNG)': ['manage_products', 'view_products', 'manage_design_numbers'],
  'Design Number Catalog': ['manage_products', 'view_products', 'manage_design_numbers'],
  'ART Number Hub': ['manage_art_numbers', 'manage_system', 'manage_products'],
  'Fabrics': ['manage_inventory', 'view_inventory'],
  'Trims': ['manage_inventory', 'view_inventory'],
  'Fabric Catalog': ['manage_inventory', 'view_inventory'],
  'Trims Catalog': ['manage_inventory', 'view_inventory'],
  'Accessories': ['manage_products', 'view_products', 'manage_inventory', 'view_inventory'],
  'Accessories Catalog': ['manage_products', 'view_products', 'manage_inventory', 'view_inventory'],
  'Button Catalog': ['manage_inventory', 'view_inventory'],
  'Thread Catalog': ['manage_inventory', 'view_inventory'],

  // Measurements
  'Record Measurements': ['manage_measurements', 'view_measurements'],
  'Record Entry': ['manage_measurements', 'view_measurements'],
  'Measurement History': ['view_measurements', 'manage_measurements'],
  'History': ['view_measurements', 'manage_measurements'],
  'Industry Templates': ['manage_templates', 'manage_measurements', 'view_measurements'],
  'Measurement Config': ['manage_measurement_config', 'manage_measurements', 'view_measurements', 'manage_system'],
  'Measurement Configurations': ['manage_measurement_config', 'manage_measurements', 'view_measurements', 'manage_system'],
  'Measures Architect': ['manage_measurement_config', 'manage_measurements', 'view_measurements', 'manage_system'],
  'Measures': ['manage_measurement_config', 'manage_measurements', 'view_measurements', 'manage_system'],
  'Fitting Tokens': ['manage_tokens', 'manage_measurements', 'view_measurements'],
  'Consumption List': ['manage_measurements', 'view_measurements'],

  // SAM Engineering
  'SAM Calculator': ['manage_sam', 'manage_system'],
  'Configurations': ['manage_sam', 'manage_system'],
  'SAM Configurations': ['manage_sam', 'manage_system'],
  'Fabric SAM': ['manage_sam', 'manage_system'],
  'SAM & Operations Reports': ['view_sam_reports', 'manage_sam', 'manage_system'],
  'Reports': ['view_sam_reports', 'manage_sam', 'manage_system'],

  // Inventory
  'Stock Transfers': ['branch_transfers', 'manage_system'],
  'Inter-Branch Stock Transfer': ['branch_transfers', 'manage_system'],
  'Fabric Stock': ['manage_inventory', 'view_inventory'],
  'Trims Stock': ['manage_inventory', 'view_inventory'],
  'Button Stock': ['manage_inventory', 'view_inventory'],
  'Thread Stock': ['manage_inventory', 'view_inventory'],
  'Product Stock': ['manage_inventory', 'view_inventory'],
  'Readymade Stock': ['manage_inventory', 'view_inventory'],
  'Accessories Stock': ['manage_inventory', 'view_inventory'],
  'Branch Inventory': ['branch_inventory', 'manage_system'],
  'Branch Stock & Inventory': ['branch_inventory', 'manage_system'],
  'Move Rack Items': ['move_inventory', 'manage_inventory', 'view_inventory', 'branch_transfers'],
  'Scan Barcode / QR': ['view_inventory', 'manage_inventory', 'branch_inventory', 'manage_system'],
  'Move Rack': ['move_inventory', 'manage_inventory', 'view_inventory', 'branch_transfers'],
  'Move Items': ['move_inventory', 'manage_inventory', 'view_inventory', 'branch_transfers'],

  // Sales
  'Sales Orders': ['view_orders', 'manage_orders', 'corporate_approver', 'submit_quotations_ops', 'approve_hq_deals', 'manage_system'],
  'Order Placement': ['view_orders', 'manage_orders', 'corporate_approver', 'submit_quotations_ops', 'approve_hq_deals', 'manage_system'],
  'Operations Review': ['approve_quotations_ops', 'approve_hq_deals', 'manage_system'],
  'Operation Team': ['approve_quotations_ops', 'approve_hq_deals', 'manage_system'],
  'Delivery Challans (DC)': ['manage_delivery_challans', 'manage_system', 'manage_invoices', 'view_invoices'],
  'Packages': ['manage_orders', 'manage_delivery_challans', 'manage_system'],
  'Alterations & Returns': ['manage_orders', 'manage_system'],

  // Purchase
  'Vendors Manager': ['manage_vendors', 'view_vendors', 'manage_system', 'manage_inventory'],
  'Purchase Orders (PO)': ['manage_purchase_orders', 'manage_system', 'manage_inventory'],
  'Purchase Orders': ['manage_purchase_orders', 'manage_system', 'manage_inventory'],
  'GRN Entry': ['manage_inventory', 'manage_purchase_orders', 'manage_purchase_bills', 'manage_system'],
  'GRN Approval': ['manage_purchase_orders', 'manage_purchase_bills', 'manage_inventory', 'manage_system'],
  'Purchase Bills & Receives': ['manage_purchase_bills', 'manage_system', 'manage_inventory'],

  // Factory
  'Job Cards & PO Handler': ['manage_system', 'factory_po_handler'],
  'Production Queue': ['manage_system', 'factory_po_handler', 'factory_floor'],
  'Production Queue & Fabric': ['manage_system', 'factory_po_handler', 'factory_floor'],

  // Accounts
  'Chart of Accounts': ['manage_invoices', 'manage_payments', 'manage_expenses', 'manage_system'],
  'Financial Reports': ['manage_invoices', 'view_invoices', 'manage_payments', 'manage_expenses', 'manage_system'],
  'Customer Invoices': ['manage_invoices', 'view_invoices', 'manage_system'],
  'Customer Payments': ['manage_payments', 'manage_invoices', 'manage_system'],
  'Initial Payment': ['manage_payments', 'manage_invoices', 'manage_system'],
  'GRN Verification & Approval': ['manage_invoices', 'manage_payments', 'manage_expenses', 'manage_system'],
  'Vendor Payments & Expenses': ['manage_expenses', 'manage_system'],
  'Company Bank & Profile': ['manage_company_bank', 'manage_system'],
  'Company Profile & Bank': ['manage_company_bank', 'manage_system'],

  // Admin Settings
  'Industry Sectors': ['manage_system', 'manage_industries'],
  'Staff Management': ['manage_employees', 'view_employees', 'manage_system'],
  'User Roles & Permissions': ['manage_roles', 'manage_employees', 'manage_system'],
  'User Roles': ['manage_roles', 'manage_employees', 'manage_system'],
  'US Size Charts': ['manage_size_charts', 'view_size_charts', 'manage_system'],
  'Measurement Approvals': ['approve_measurements', 'manage_measurements', 'manage_system'],
  'Measurements Approvals': ['approve_measurements', 'manage_measurements', 'manage_system'],
  'Measurement Setup': ['manage_measurement_config', 'manage_system', 'manage_measurements'],
  'Dress Prefixes': ['manage_system'],
  'Branches & Outlets': ['manage_branches', 'manage_system'],
  'Outlets & Credentials': ['manage_branches', 'manage_system'],
  'Audit Trail Logs': ['view_audit_logs', 'manage_system'],
  'Audit Logs': ['view_audit_logs', 'manage_system']
};

import { useLayout } from '@/hooks/useLayout';

// ── Client Portal Navigation ──────────────────────────────────────────────────
interface ClientNavItem {
  icon: any;
  label: string;
  href: string;
  badge?: string;
}

function buildClientOrgNav(organizationId: number | string): ClientNavItem[] {
  const orgId = String(organizationId);
  return [
    { icon: Star, label: 'Home', href: '/dashboard' },
    { icon: Building2, label: 'My Organization', href: `/customers/${orgId}` },
    { icon: Users, label: 'Members Directory', href: `/customers/${orgId}?tab=entities` },
    { icon: ReceiptText, label: 'Account Statement', href: `/customers/${orgId}?tab=ledger`, badge: 'Finance' },
    { icon: History, label: 'Measurement History', href: '/measurements/history' },
  ];
}

function buildClientEntityNav(memberId: number | string): ClientNavItem[] {
  return [
    { icon: Star, label: 'Home', href: '/dashboard' },
    { icon: Ruler, label: 'My Measurements', href: '/measurements/history' },
  ];
}

// Client Portal Sidebar — simplified, branded nav for org/entity accounts
function ClientPortalSidebar({
  user,
  isExpanded,
  isPinned,
  toggleSidebar,
  handleLogout,
  isSidebarOpen,
  setIsSidebarOpen,
  onMouseEnter,
  onMouseLeave,
}: {
  user: any;
  isExpanded: boolean;
  isPinned?: boolean;
  toggleSidebar: () => void;
  handleLogout: () => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (v: boolean) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) {
  const pathname = usePathname();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const roleLower = (user?.role || '').toLowerCase();
  const isClientEntity = Boolean(user?.memberId || ['entity', 'student', 'member'].includes(roleLower));
  const organizationId = user?.organizationId;

  const navItems = isClientEntity
    ? buildClientEntityNav(user?.memberId)
    : buildClientOrgNav(organizationId);

  const portalLabel = isClientEntity ? 'Member Portal' : 'Client Portal';
  const displayName = isClientEntity
    ? (user?.fullName || 'Student Member')
    : (user?.organizationName || user?.fullName || 'Client');
  const subLabel = isClientEntity
    ? (user?.admissionNo ? `#${user.admissionNo} • ${user?.organizationName || 'Entity'}` : (user?.organizationName || 'Member'))
    : portalLabel;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isItemActive = (href: string) => {
    const hrefPath = href.split('?')[0];
    const hrefQuery = href.includes('?') ? href.split('?')[1] : '';
    if (hrefQuery) {
      // For items with query params (e.g. ?tab=ledger), match both path and query
      return pathname === hrefPath && typeof window !== 'undefined' && window.location.search.includes(hrefQuery.split('=')[1]);
    }
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === hrefPath || pathname.startsWith(hrefPath + '/') || pathname.startsWith(hrefPath + '?');
  };

  return (
    <>
      {/* Mobile Overlay */}
      <div
        className={`fixed inset-0 bg-black/50 z-30 transition-opacity duration-300 md:hidden ${isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsSidebarOpen(false)}
      />

      <aside
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        className={`
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          md:translate-x-0 transition-[width] duration-300 ease-in-out
          fixed md:static inset-y-0 left-0 z-40 md:z-0
          ${isExpanded ? 'w-72' : 'w-20'}
          bg-[#030303] text-white flex flex-col border-r border-white/5 shadow-2xl h-full shrink-0
          overflow-hidden select-none will-change-[width]
        `}
      >
        {/* Brand Header */}
        <div className="w-full justify-between h-24 flex items-center px-5 mb-2 border-b border-white/5 overflow-hidden shrink-0">
          <div className="flex items-center min-w-0">
            <div className="w-8 h-8 rounded-lg border border-white flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 2l4 2-1 8 4 6-5 4-5-4 4-6-1-8zm2 0v10" />
              </svg>
            </div>
            <div className={`flex flex-col overflow-hidden transition-all duration-300 ease-in-out whitespace-nowrap ${isExpanded ? 'opacity-100 max-w-[140px] ml-3' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
              }`}>
              <span className="text-sm font-black tracking-[0.2em] text-white leading-none">FORMA</span>
              <span className="text-[9.5px] font-bold tracking-[0.2em] text-white/50 leading-none mt-1">APPARELS</span>
            </div>
          </div>
          <button
            onClick={toggleSidebar}
            title={isPinned ? "Unpin sidebar" : "Pin sidebar open"}
            className={`w-7 h-7 rounded-full bg-white/5 hover:bg-white/10 items-center justify-center transition-all duration-300 hidden md:flex shrink-0 ${!isExpanded ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
              }`}
          >
            <ChevronLeft size={16} className={`text-white transition-transform duration-300 ${isPinned ? 'rotate-180 text-[#C82A2B]' : ''}`} />
          </button>
        </div>

        {/* Client Portal Badge */}
        <div className={`mx-4 overflow-hidden transition-all duration-300 ease-in-out shrink-0 ${isExpanded ? 'max-h-12 opacity-100 mb-4' : 'max-h-0 opacity-0 mb-0 pointer-events-none'
          }`}>
          <div className="px-3 py-2 rounded-xl bg-[#C82A2B]/10 border border-[#C82A2B]/20 flex items-center gap-2 whitespace-nowrap">
            <div className="w-2 h-2 rounded-full bg-[#C82A2B] animate-pulse shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C82A2B]">{portalLabel}</span>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex-1 w-full relative overflow-hidden flex flex-col px-2">
          <nav className="flex-1 overflow-y-auto no-scrollbar py-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isItemActive(item.href);
              return (
                <div key={item.label} className="transition-all duration-300 px-1.5">
                  <Link
                    href={item.href}
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.innerWidth < 768) {
                        setIsSidebarOpen(false);
                      }
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-2xl transition-all duration-300 w-full overflow-hidden ${isActive
                      ? '!bg-[#C82A2B] text-white shadow-xl font-semibold'
                      : 'hover:bg-white/5 text-white/60 hover:text-white'
                      }`}
                  >
                    <div className="flex items-center min-w-0">
                      <div className="shrink-0 w-7 h-7 flex items-center justify-center">
                        <Icon size={19} strokeWidth={isActive ? 2.5 : 2} />
                      </div>
                      <div className={`overflow-hidden transition-all duration-300 ease-in-out whitespace-nowrap ${isExpanded ? 'opacity-100 max-w-[160px] ml-3' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                        }`}>
                        <span className="text-[13.5px] font-semibold tracking-wide">
                          {item.label}
                        </span>
                      </div>
                    </div>
                    {item.badge && (
                      <div className={`overflow-hidden transition-all duration-300 ease-in-out shrink-0 ${isExpanded ? 'opacity-100 max-w-[60px] ml-1' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                        }`}>
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 whitespace-nowrap">
                          {item.badge}
                        </span>
                      </div>
                    )}
                  </Link>
                </div>
              );
            })}

            {/* Divider & Settings */}
            <div className="px-1.5 mt-2">
              <div className="border-t border-white/5 pt-2">
                <Link
                  href="/settings/profile"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      setIsSidebarOpen(false);
                    }
                  }}
                  className={`flex items-center p-2.5 rounded-2xl transition-all duration-300 w-full overflow-hidden ${pathname === '/settings/profile'
                    ? '!bg-[#C82A2B] text-white shadow-xl font-semibold'
                    : 'hover:bg-white/5 text-white/60 hover:text-white'
                    }`}
                >
                  <div className="flex items-center min-w-0">
                    <div className="shrink-0 w-7 h-7 flex items-center justify-center">
                      <Settings size={19} strokeWidth={2} />
                    </div>
                    <div className={`overflow-hidden transition-all duration-300 ease-in-out whitespace-nowrap ${isExpanded ? 'opacity-100 max-w-[160px] ml-3' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                      }`}>
                      <span className="text-[13.5px] font-semibold tracking-wide">Profile & Settings</span>
                    </div>
                  </div>
                </Link>
              </div>
            </div>
          </nav>
        </div>

        {/* User Footer */}
        <div className="mt-auto p-3 border-t border-white/5 relative shrink-0" ref={dropdownRef}>
          {isDropdownOpen && isExpanded && (
            <div className="absolute bottom-20 z-50 bg-[#121212]/95 backdrop-blur-md border border-white/10 rounded-2xl p-2 shadow-2xl left-3 right-3 animate-in fade-in duration-200">
              <div className="flex flex-col gap-1">
                <Link
                  href="/settings/profile"
                  onClick={() => { setIsDropdownOpen(false); if (typeof window !== 'undefined' && window.innerWidth < 768) setIsSidebarOpen(false); }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-white/80 hover:text-white hover:bg-white/5 transition-all"
                >
                  <User size={16} className="text-[#C82A2B]" />
                  <span>Profile Settings</span>
                </Link>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all text-left w-full"
                >
                  <LogOut size={16} />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}

          <div
            onClick={() => isExpanded && setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center justify-between p-2 rounded-2xl bg-[#C82A2B] text-white shadow-lg cursor-pointer transition-all duration-300 w-full overflow-hidden"
          >
            <div className="flex items-center min-w-0">
              <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 shadow-inner">
                {isClientEntity ? (
                  <User size={16} className="text-[#C82A2B]" strokeWidth={2.5} />
                ) : (
                  <Building2 size={16} className="text-[#C82A2B]" strokeWidth={2.5} />
                )}
              </div>
              <div className={`flex flex-col min-w-0 overflow-hidden transition-all duration-300 ease-in-out whitespace-nowrap ${isExpanded ? 'opacity-100 max-w-[150px] ml-3' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                }`}>
                <p className="text-sm font-bold truncate leading-tight text-white">
                  {displayName}
                </p>
                <p className="text-[10px] font-semibold text-white/70 uppercase tracking-widest mt-0.5 leading-none truncate">
                  {subLabel}
                </p>
              </div>
            </div>
            <div className={`overflow-hidden transition-all duration-300 ease-in-out shrink-0 ${isExpanded ? 'opacity-100 max-w-[20px] ml-1' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
              }`}>
              <svg className={`w-4 h-4 text-white/85 shrink-0 transition-transform duration-300 ${isDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 15L12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9" />
              </svg>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { isSidebarOpen, setIsSidebarOpen, toggleSidebar: toggleMobileSidebar, setIsSidebarExpanded } = useLayout();
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const leaveTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Expands on hover (or when pinned on desktop/tablet, or on mobile when sidebar drawer is open)
  const isExpanded = isPinned || isHovered || (isSidebarOpen && typeof window !== 'undefined' && window.innerWidth < 768);
  const toggleSidebar = () => setIsPinned(!isPinned);

  useEffect(() => {
    setIsSidebarExpanded(isExpanded);
  }, [isExpanded, setIsSidebarExpanded]);

  const handleMouseEnter = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    // 150ms buffer prevents accidental collapse when mouse moves quickly near borders
    leaveTimerRef.current = setTimeout(() => {
      setIsHovered(false);
      setIsDropdownOpen(false);
    }, 150);
  };

  // Load user on mount and sync with identity updates
  const loadUser = () => {
    if (typeof window !== 'undefined') {
      const u = localStorage.getItem('user');
      if (u) setUser(JSON.parse(u));
    }
  };

  useEffect(() => {
    loadUser();
    window.addEventListener('storage', loadUser);
    return () => {
      window.removeEventListener('storage', loadUser);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    Cookies.remove('auth_token');
    localStorage.removeItem('user');
    router.push('/login');
    setTimeout(() => {
      window.location.reload();
    }, 100);
  };

  const handleModuleClick = (item: ModuleItem) => {
    if (item.subsections.length > 0) {
      const isCurrentlyOpen = activeMenu !== null
        ? activeMenu === item.label
        : (
          item.subsections.some(sub => pathname === sub.href || (sub.href !== '/' && (pathname.startsWith(sub.href + '/') || pathname.startsWith(sub.href + '?')))) ||
          (item.href !== '/' && (pathname === item.href || pathname.startsWith(item.href + '/') || pathname.startsWith(item.href + '?')))
        );
      setActiveMenu(isCurrentlyOpen ? '__CLOSED__' : item.label);
      router.push(item.href);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
    } else {
      setActiveMenu(null);
      router.push(item.href);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
    }
  };

  // ── Client Account Detection ─────────────────────────────────────────────────
  const roleLower = (user?.role || '').toLowerCase();
  const isClientEntity = Boolean(
    user?.memberId ||
    ['entity', 'student', 'member'].includes(roleLower)
  );
  const isClientOrg = !isClientEntity && Boolean(
    user?.organizationId ||
    ['organisation', 'organization', 'school'].includes(roleLower)
  );

  // Render dedicated client portal sidebar for org/entity accounts
  if (isClientOrg || isClientEntity) {
    return (
      <ClientPortalSidebar
        user={user}
        isExpanded={isExpanded}
        isPinned={isPinned}
        toggleSidebar={toggleSidebar}
        handleLogout={handleLogout}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      />
    );
  }

  // ── Standard Admin / Staff Sidebar ───────────────────────────────────────────
  return (
    <>
      {/* Mobile Overlay */}
      <div
        className={`fixed inset-0 bg-black/50 z-30 transition-opacity duration-300 md:hidden ${isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        onClick={() => setIsSidebarOpen(false)}
      />

      {/* Sidebar Content */}
      <aside
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          md:translate-x-0 transition-[width] duration-300 ease-in-out
          fixed md:static inset-y-0 left-0 z-40 md:z-0
          ${isExpanded ? 'w-72' : 'w-20'}
          bg-[#030303] text-white flex flex-col border-r border-white/5 shadow-2xl h-full shrink-0
          overflow-hidden select-none will-change-[width]
        `}
      >
        {/* Brand Identity Section */}
        <div className="w-full justify-between h-24 flex items-center px-5 mb-2 border-b border-white/5 overflow-hidden shrink-0">
          <div className="flex items-center min-w-0">
            <div className="w-8 h-8 rounded-lg border border-white flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 2l4 2-1 8 4 6-5 4-5-4 4-6-1-8zm2 0v10" />
              </svg>
            </div>
            <div className={`flex flex-col overflow-hidden transition-all duration-300 ease-in-out whitespace-nowrap ${isExpanded ? 'opacity-100 max-w-[140px] ml-3' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
              }`}>
              <span className="text-sm font-black tracking-[0.2em] text-white leading-none">FORMA</span>
              <span className="text-[9.5px] font-bold tracking-[0.2em] text-white/50 leading-none mt-1">APPARELS</span>
            </div>
          </div>

          <button
            onClick={toggleSidebar}
            title={isPinned ? "Unpin sidebar" : "Pin sidebar open"}
            className={`w-7 h-7 rounded-full bg-white/5 hover:bg-white/10 items-center justify-center transition-all duration-300 hidden md:flex shrink-0 ${!isExpanded ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
              }`}
          >
            <ChevronLeft size={16} className={`text-white transition-transform duration-300 ${isPinned ? 'rotate-180 text-[#C82A2B]' : ''}`} />
          </button>
        </div>

        {/* Navigation Container */}
        <div className="flex-1 w-full relative overflow-hidden flex flex-col px-2">
          <nav className="flex-1 overflow-y-auto no-scrollbar py-2 space-y-1.5">
            {modules.map((item) => {
              // Use the user state loaded in useEffect
              const roleStr = (user?.role || user?.role_name || user?.user_types?.name || '').toLowerCase();
              const userPermissions: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
              const isAdmin = userPermissions.includes('all') ||
                ['admin', 'super admin', 'superadmin', 'administrator'].includes(roleStr);

              // Module visibility: Admin universal bypass, or public module (no reqs), or user has any required permission
              const requiredPermissions = MODULE_PERMISSION_MAP[item.label] || [];
              const hasPermission = isAdmin || requiredPermissions.length === 0 ||
                requiredPermissions.some(rp => userPermissions.includes(rp));

              if (!hasPermission) return null;

              // If a module has subsections, ensure at least one subsection is permitted; otherwise hide the entire module
              if (item.subsections.length > 0 && !isAdmin) {
                const hasAnyVisibleSub = item.subsections.some(sub => {
                  const reqSub = SUB_PERMISSION_MAP[sub.label] || [];
                  return reqSub.length === 0 || reqSub.some(rp => userPermissions.includes(rp));
                });
                if (!hasAnyVisibleSub) return null;
              }

              const isPathActive = item.subsections.some(sub =>
                pathname === sub.href || (sub.href !== '/' && (pathname.startsWith(sub.href + '/') || pathname.startsWith(sub.href + '?')))
              ) ||
                (item.href !== '/' && (pathname === item.href || pathname.startsWith(item.href + '/') || pathname.startsWith(item.href + '?'))) ||
                (item.label === 'Home' && pathname === '/dashboard');
              const Icon = item.icon;
              const isOpen = activeMenu !== null
                ? activeMenu === item.label
                : isPathActive;

              return (
                <div
                  key={item.label}
                  className="transition-all duration-300 px-1.5"
                >
                  <div
                    onClick={() => handleModuleClick(item)}
                    className={`flex items-center justify-between p-2.5 rounded-2xl transition-all duration-300 w-full cursor-pointer overflow-hidden ${isPathActive ? '!bg-[#C82A2B] text-white shadow-xl font-semibold' : 'hover:bg-white/5 text-white/60 hover:text-white'
                      }`}
                  >
                    <div className="flex items-center min-w-0">
                      <div className="shrink-0 w-7 h-7 flex items-center justify-center">
                        <Icon size={19} strokeWidth={isPathActive ? 2.5 : 2} />
                      </div>
                      <div className={`overflow-hidden transition-all duration-300 ease-in-out whitespace-nowrap ${isExpanded ? 'opacity-100 max-w-[160px] ml-3' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                        }`}>
                        <span className="text-[13.5px] font-semibold tracking-wide">
                          {item.label}
                        </span>
                      </div>
                    </div>
                    {item.subsections.length > 0 && (
                      <div className={`overflow-hidden transition-all duration-300 ease-in-out shrink-0 ${isExpanded ? 'opacity-100 max-w-[20px] ml-1' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                        }`}>
                        <ChevronDown size={13} className={`transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                      </div>
                    )}
                  </div>

                  {item.subsections.length > 0 && (
                    <div className={`relative ml-8 pl-4 border-l border-[#C82A2B]/30 space-y-2 overflow-hidden transition-all duration-300 ease-in-out ${isExpanded && isOpen ? 'max-h-96 opacity-100 mt-2 pb-2 pt-1' : 'max-h-0 opacity-0 mt-0 pb-0 pt-0 pointer-events-none'
                      }`}>
                      {item.subsections.map((sub, idx) => {
                        const isSubActive = pathname === sub.href;

                        const requiredSubPerms = SUB_PERMISSION_MAP[sub.label] || [];
                        const hasSubPerm = isAdmin || requiredSubPerms.length === 0 ||
                          requiredSubPerms.some(rp => userPermissions.includes(rp));

                        if (!hasSubPerm) return null;

                        return (
                          <Link
                            key={idx}
                            href={sub.href}
                            onClick={() => {
                              setActiveMenu(item.label);
                              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                                setIsSidebarOpen(false);
                              }
                            }}
                            className={`relative flex items-center gap-2.5 group text-[12.5px] transition-all py-1.5 px-3 rounded-xl whitespace-nowrap ${isSubActive
                              ? 'text-white bg-[#C82A2B]/20 font-bold shadow-inner'
                              : 'text-white/60 hover:text-white hover:bg-white/5 font-medium'
                              }`}
                          >
                            {/* Horizontal line connector */}
                            <div
                              className={`absolute -left-4 transition-all duration-300 ${isSubActive ? 'w-4 h-[2px] bg-[#C82A2B]' : 'w-3.5 h-[1px] bg-[#C82A2B]/30'
                                }`}
                              style={{ top: '50%' }}
                            />
                            {sub.label}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* User Profile Footer */}
        <div className="mt-auto p-3 border-t border-white/5 relative shrink-0" ref={dropdownRef}>
          {isDropdownOpen && isExpanded && (
            <div className="absolute bottom-20 z-50 bg-[#121212]/95 backdrop-blur-md border border-white/10 rounded-2xl p-2 shadow-2xl left-3 right-3 animate-in fade-in duration-200">
              <div className="flex flex-col gap-1">
                <Link
                  href="/settings/profile"
                  onClick={() => {
                    setIsDropdownOpen(false);
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      setIsSidebarOpen(false);
                    }
                  }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-white/80 hover:text-white hover:bg-white/5 transition-all"
                >
                  <User size={16} className="text-[#C82A2B]" />
                  <span>Profile Settings</span>
                </Link>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all text-left w-full"
                >
                  <LogOut size={16} />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}

          <div
            onClick={() => isExpanded && setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center justify-between p-2 rounded-2xl bg-[#C82A2B] text-white shadow-lg cursor-pointer transition-all duration-300 w-full overflow-hidden"
          >
            <div className="flex items-center min-w-0">
              <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 shadow-inner">
                <User size={16} className="text-[#C82A2B]" strokeWidth={2.5} />
              </div>
              <div className={`flex flex-col min-w-0 overflow-hidden transition-all duration-300 ease-in-out whitespace-nowrap ${isExpanded ? 'opacity-100 max-w-[150px] ml-3' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                }`}>
                <p className="text-sm font-bold truncate leading-tight text-white">
                  {user?.fullName || 'John Lee'}
                </p>
                <p className="text-[10px] font-semibold text-white/70 uppercase tracking-widest mt-0.5 leading-none">
                  {user?.role || 'Admin'}
                </p>
              </div>
            </div>
            <div className={`overflow-hidden transition-all duration-300 ease-in-out shrink-0 ${isExpanded ? 'opacity-100 max-w-[20px] ml-1' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
              }`}>
              <svg className={`w-4 h-4 text-white/85 shrink-0 transition-transform duration-300 ${isDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 15L12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9" />
              </svg>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
