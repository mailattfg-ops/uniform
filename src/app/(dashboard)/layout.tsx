'use client';

import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { GlobalSideDock } from "@/components/layout/GlobalSideDock";
import { UnauthorizedAccess } from "@/components/ui/UnauthorizedAccess";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Cookies from "js-cookie";

// Route-to-Permission Mapping for Dashboard Protection
const ROUTE_PERMISSIONS: { prefix: string; permissions: string[] }[] = [
  // Specific Product & Design Catalogs (Accessible to users with product permissions)
  { prefix: '/admin/products', permissions: ['manage_system', 'manage_products', 'view_products'] },
  { prefix: '/admin/product-types', permissions: ['manage_system', 'manage_products', 'view_products'] },
  { prefix: '/admin/measures', permissions: ['manage_system', 'manage_measurements', 'view_measurements'] },
  { prefix: '/admin/designs', permissions: ['manage_system', 'manage_products', 'view_products'] },
  { prefix: '/admin/design-numbers', permissions: ['manage_system', 'manage_products', 'view_products'] },
  { prefix: '/admin/accessories', permissions: ['manage_system', 'manage_inventory', 'view_inventory', 'manage_products', 'view_products'] },
  { prefix: '/admin/inventory', permissions: ['manage_system', 'manage_inventory', 'view_inventory'] },
  { prefix: '/admin/audit', permissions: ['manage_system', 'view_audit_logs'] },

  // Super Admin Controls & Master Settings
  { prefix: '/admin', permissions: ['manage_system'] },
  { prefix: '/settings/branches', permissions: ['manage_system'] },
  { prefix: '/employees', permissions: ['manage_employees', 'view_employees', 'manage_system'] },

  // SAM Industrial Engineering
  { prefix: '/sam-management', permissions: ['manage_system', 'manage_sam'] },

  // Factory Floor & PO Review Gate
  { prefix: '/factory/job-cards', permissions: ['manage_system', 'factory_po_handler'] },
  { prefix: '/factory', permissions: ['manage_system', 'factory_po_handler', 'factory_floor'] },

  // Marketing, Quotes & Order Placement
  { prefix: '/marketing/operation-team', permissions: ['approve_quotations_ops', 'approve_hq_deals', 'manage_system'] },
  { prefix: '/marketing/order-placement', permissions: ['view_orders', 'manage_orders', 'corporate_approver', 'submit_quotations_ops', 'approve_hq_deals', 'manage_system'] },
  { prefix: '/marketing/quotations', permissions: ['manage_quotations', 'branch_sales', 'view_quotations'] },
  { prefix: '/marketing/initial-payment', permissions: ['manage_payments', 'manage_invoices', 'manage_system'] },
  { prefix: '/marketing', permissions: ['manage_quotations', 'branch_sales', 'view_quotations'] },

  // Multi-Branch Hub & Transfers
  { prefix: '/branches/transfers', permissions: ['branch_transfers', 'manage_system'] },
  { prefix: '/branches/outlets', permissions: ['manage_system', 'branch_transfers'] },
  { prefix: '/branches/inventory', permissions: ['branch_inventory', 'manage_system'] },
  { prefix: '/branches', permissions: ['branch_inventory', 'manage_system', 'branch_sales'] },

  // Invoicing & Dispatch
  { prefix: '/billing', permissions: ['manage_system', 'manage_invoices', 'view_invoices', 'manage_delivery_challans'] },

  // Registry & Client CRM
  { prefix: '/crm', permissions: ['view_schools', 'manage_schools', 'view_organizations', 'view_leads', 'manage_leads', 'view_all_leads', 'manage_quotations', 'view_quotations'] },
  { prefix: '/customers/feeds', permissions: ['view_schools', 'manage_schools', 'view_organizations', 'view_leads', 'manage_leads', 'view_all_leads', 'manage_lead_stage_feeds'] },
  { prefix: '/customers/leads', permissions: ['view_schools', 'manage_schools', 'view_organizations', 'view_leads', 'manage_leads', 'view_all_leads'] },
  { prefix: '/customers/deals', permissions: ['view_schools', 'manage_schools', 'view_organizations', 'view_leads', 'manage_leads', 'view_all_leads', 'manage_quotations'] },
  { prefix: '/customers', permissions: ['view_schools', 'manage_schools', 'view_organizations', 'view_own_students', 'view_leads', 'manage_leads', 'view_all_leads'] },
  { prefix: '/organizations', permissions: ['view_schools', 'manage_schools', 'view_organizations', 'view_own_students'] },
  { prefix: '/entities', permissions: ['view_students', 'register_students', 'view_own_students'] },
  { prefix: '/measurements', permissions: ['manage_measurements', 'view_measurements', 'view_own_measurements'] },

  // Items Hub
  { prefix: '/items', permissions: ['manage_inventory', 'view_inventory', 'manage_products', 'view_products', 'manage_art_numbers', 'manage_design_numbers'] },

  // Accounts & Billing Hub
  { prefix: '/accounts', permissions: ['manage_invoices', 'view_invoices', 'manage_payments', 'manage_expenses', 'manage_company_bank', 'manage_system'] },

  // Inventory Hub
  { prefix: '/inventory', permissions: ['manage_inventory', 'view_inventory', 'branch_transfers', 'branch_inventory', 'move_inventory'] },

  // Sales Hub
  { prefix: '/sales', permissions: ['view_orders', 'manage_orders', 'manage_delivery_challans', 'corporate_approver', 'submit_quotations_ops', 'approve_hq_deals', 'manage_system'] },

  // Purchase Hub
  { prefix: '/purchase', permissions: ['manage_system', 'manage_inventory', 'view_inventory', 'view_vendors', 'manage_vendors', 'manage_purchase_orders', 'manage_purchase_bills'] },

  // Reports Hub
  { prefix: '/reports', permissions: ['manage_system', 'manage_sam', 'view_audit_logs', 'view_sam_reports'] }
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const token = Cookies.get('auth_token');
    if (!token) {
      router.push('/login');
      return;
    }

    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {}
    }
    setIsAuthChecking(false);
  }, [router]);

  if (isAuthChecking) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#09090B]">
        <div className="flex flex-col items-center gap-6">
          <div className="w-16 h-16 border-4 border-[#C82A2B]/30 border-t-[#C82A2B] rounded-full animate-spin shadow-2xl" />
          <p className="text-[10px] font-black uppercase tracking-[0.4em] text-[#C82A2B] opacity-70">Checking Authorization</p>
        </div>
      </div>
    );
  }

  // Permission & Role Guard Check
  const userRole = user?.role || '';
  const userPermissions: string[] = user?.permissions || [];
  const isAdmin = userRole === 'Admin' || userRole === 'Super Admin' || userRole === 'SuperAdmin' || userPermissions.includes('all');

  let isAuthorized = true;
  let requiredPerms: string[] = [];

  if (!isAdmin && pathname) {
    const roleLower = userRole.toLowerCase();
    const isClientEntity = Boolean(user?.memberId || ['entity', 'student', 'member'].includes(roleLower));
    const isClientOrg = !isClientEntity && Boolean(user?.organizationId || ['organisation', 'organization', 'school'].includes(roleLower));

    // Universal routes accessible to any authenticated user
    if (pathname === '/dashboard' || pathname === '/settings/profile') {
      isAuthorized = true;
    } else if (isClientEntity) {
      // Client Entity accounts can access their own entity profile, measurements and fitting tokens
      if (
        pathname.startsWith('/entities') ||
        pathname.startsWith('/measurements')
      ) {
        isAuthorized = true;
      } else {
        isAuthorized = false;
        requiredPerms = ['view_students', 'view_own_measurements'];
      }
    } else if (isClientOrg) {
      // Client Organization accounts can access their own organization registry, details, ledger, entities, and measurements
      if (
        pathname.startsWith('/customers') ||
        pathname.startsWith('/organizations') ||
        pathname.startsWith('/entities') ||
        pathname.startsWith('/measurements')
      ) {
        isAuthorized = true;
      } else {
        isAuthorized = false;
        requiredPerms = ['view_schools', 'view_own_students'];
      }
    } else {
      // Internal operational staff: Dynamic permission check against database-assigned rules
      const matchedRule = ROUTE_PERMISSIONS.find(r => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
      if (matchedRule) {
        requiredPerms = matchedRule.permissions;
        isAuthorized = matchedRule.permissions.some(p => userPermissions.includes(p));
      } else {
        isAuthorized = true;
      }
    }
  }

  return (
    <div className="flex h-screen bg-[#030303] text-white overflow-hidden relative w-full py-3 pr-3 md:py-4 md:pr-4 pl-0 gap-3 md:gap-4 font-sans">
      <Sidebar />
      <div className="flex flex-col flex-1 min-w-0 bg-[#F5F4F2] text-[#030303] rounded-[2.5rem] shadow-2xl border border-white/5 overflow-hidden relative z-10">
        <Header />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-8 custom-scrollbar">
          <div className="w-full mx-auto">
            {isAuthorized ? (
              children
            ) : (
              <UnauthorizedAccess 
                userRole={userRole}
                userEmail={user?.email}
                pathname={pathname}
                requiredPermissions={requiredPerms}
              />
            )}
          </div>
        </main>
        <GlobalSideDock />
      </div>
    </div>
  );
}

