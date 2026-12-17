import { formatDate } from '@/lib/formatters';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { PROPOSAL_PRINT_CSS, proposalDraftMarkup, proposalDraftNote, isDraftProposal } from '@/lib/proposalPrint';

export interface Organization {
  id: number;
  name: string;
}

export interface ProductType {
  id: number;
  name: string;
}

export interface Fabric {
  id: string;
  brand_name: string;
  name?: string;
  shade?: string;
  width?: string;
}

export interface QuotationItem {
  id?: number;
  product_type_id: number;
  product_name?: string;
  manual_item_name?: string;
  product_type_name?: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  fabric_cost_per_item: number;
  accessories_cost_per_item: number;
  labor_cost_per_item: number;
  size_breakdown?: {
    product_name?: string | null;
    fabric_id?: string | null;
    sam_value?: number | null;
    design_number?: string | null;
    product_design_number?: string | null;
    selected_size?: string | null;
    class_name?: string | null;
    main_fabric_meters?: number | string | null;
    is_manual?: boolean;
    is_separate_fabric?: boolean;
    department_id?: string | null;
    department_name?: string | null;
    attachment_fabric1_id?: string | null;
    attachment_fabric2_id?: string | null;
    [key: string]: any;
  };
  product_types?: {
    id: number;
    name: string;
  };
  [key: string]: any;
}

export interface Quotation {
  id: number;
  quotation_no: string;
  title: string;
  organization_id: number;
  organizations?: {
    name: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gst_number?: string;
    pan_number?: string;
    legal_name?: string;
    delivery_address?: string;
    delivery_city?: string;
    delivery_state?: string;
    delivery_pincode?: string;
    delivery_country?: string;
    is_b2b?: boolean;
    phone?: string;
    email?: string;
  };
  group_design_number?: { code: string };
  group_design_number_id?: number | null;
  estimated_expenses: number;
  total_estimated_time: string;
  production_days_estimate: number;
  expected_delivery_date: string | null;
  profit_margin_percent: number;
  final_quote_value: number;
  status: string;
  items?: QuotationItem[];
  metrics_summary: {
    total_entities?: number;
    measured?: number;
    pending?: number;
    missing?: number;
    sizes?: Record<string, number>;
    cover_letter?: string;
    gst_percent?: number;
    pre_tax_subtotal?: number;
    departments?: any[];
    separate_fabrics?: any[];
    quotation_type?: string;
    brand_tier?: string;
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
  pdf_html?: string;
}

export const getSelectedQuotePricing = (quote: Quotation) => {
  let finalValue = Number(quote.final_quote_value) || 0;
  const gstRate = quote.metrics_summary?.gst_percent != null
    ? Number(quote.metrics_summary.gst_percent)
    : 0;
  const subtotal = quote.metrics_summary?.pre_tax_subtotal != null
    ? Number(quote.metrics_summary.pre_tax_subtotal)
    : (gstRate > 0 && finalValue > 0 ? (finalValue / (1 + gstRate / 100)) : finalValue);

  let gstValue = 0;
  if (finalValue > 0 && finalValue >= subtotal) {
    gstValue = finalValue - subtotal;
  } else {
    gstValue = quote.metrics_summary?.tax_amount != null
      ? Number(quote.metrics_summary.tax_amount)
      : (subtotal * gstRate / 100);
    finalValue = subtotal + gstValue;
  }

  return {
    finalValue,
    gstRate,
    subtotal,
    gstValue: Math.max(0, gstValue)
  };
};

// Helper to compile full HTML layout for PDF printing/saving
export const compileQuotationHTML = (quote: Quotation, fabricsList: Fabric[], companySettings: any) => {
  const pricing = getSelectedQuotePricing(quote);
  const orgName = quote.organizations?.name || 'Customer';
  const dateStr = formatDate(quote.created_at);
  const deliveryDateStr = formatDate(quote.expected_delivery_date);

  // Helpers for department and division cleanup
  const getCleanDeptName = (name: string) => {
    if (!name) return 'General Items';
    return name.replace(/\s*\([^)]*\)\s*/g, '').trim();
  };

  const getCleanDivision = (name: string, fallbackDiv?: string) => {
    if (fallbackDiv) return fallbackDiv;
    if (!name) return '';
    const match = name.match(/\(([^)]+)\)/);
    return match ? match[1].trim() : '';
  };

  // Construct items HTML
  let itemsHtml = '';
  if (quote.items && quote.items.length > 0) {
    const standardItems = quote.items.filter((item: any) => !item.size_breakdown?.is_separate_fabric);
    const hasDeptItems = standardItems.some((item: any) => item.size_breakdown?.department_name);

    let itemIndex = 1;
    if (hasDeptItems) {
      const groups: Record<string, any[]> = {};
      standardItems.forEach((item: any) => {
        const deptName = item.size_breakdown?.department_name || 'General Items';
        const cleanDept = getCleanDeptName(deptName);
        if (!groups[cleanDept]) {
          groups[cleanDept] = [];
        }
        groups[cleanDept].push(item);
      });

      Object.entries(groups).forEach(([cleanDeptName, groupItems]) => {
        itemsHtml += `
          <tr class="bg-gray-50/80 border-t border-b border-gray-150 text-[10px] font-black uppercase text-[#801416] tracking-wider">
            <td colspan="5" class="py-2.5 px-4 font-black">DEPARTMENT: ${cleanDeptName}</td>
          </tr>
        `;

        groupItems.forEach((item: any) => {
          const pTypeName = item.product_name || item.size_breakdown?.product_name || item.manual_item_name || item.product_types?.name || item.product_type_name || 'Uniform Item';
          const deptId = item.size_breakdown?.department_id;
          const qty = Number(item.quantity) || 0;
          
          let firstCellHtml = '';
          
          const deptMeta = quote.metrics_summary?.departments?.find((d: any) => String(d.id) === String(deptId));
          let divisionName = '';
          if (deptMeta && deptMeta.division) {
            divisionName = deptMeta.division;
          } else if (String(deptId).includes('_')) {
            divisionName = String(deptId).split('_')[1];
          }
          if (!divisionName && item.size_breakdown?.department_name) {
            divisionName = getCleanDivision(item.size_breakdown.department_name);
          }

          const persons = deptMeta ? Number(deptMeta.persons || 0) : 0;
          const sets = deptMeta ? Number(deptMeta.sets || 0) : 0;
          const isDuplicateDivision =
            !divisionName ||
            divisionName.trim().toLowerCase() === cleanDeptName.trim().toLowerCase() ||
            divisionName.trim().toLowerCase() === 'main';
          const divisionLabel = !isDuplicateDivision ? `Division: ${divisionName}` : '';
          const deptHeader =
            persons > 0
              ? [divisionLabel, `(${persons} Persons × ${sets} Sets)`].filter(Boolean).join(' ')
              : divisionLabel;
          
          const productLine = `${pTypeName}`;
          
          const fabricId = item.fabric_id || item.size_breakdown?.fabric_id;
          const fabric = fabricsList.find((f: any) => String(f.id) === String(fabricId));
          const fabricBrand = formatFabricDisplayName(fabric) || 'Custom Fabric';
          const mainFabricLine = fabricId ? `Fabric (M): ${fabricBrand}` : '';
          
          const att1Id = item.size_breakdown?.attachment_fabric1_id;
          const att1Fabric = fabricsList.find((f: any) => String(f.id) === String(att1Id));
          const att1Brand = formatFabricDisplayName(att1Fabric);
          const att1Line = att1Id ? `Fabric (A1): ${att1Brand}` : '';
          
          const att2Id = item.size_breakdown?.attachment_fabric2_id;
          const att2Fabric = fabricsList.find((f: any) => String(f.id) === String(att2Id));
          const att2Brand = formatFabricDisplayName(att2Fabric);
          const att2Line = att2Id ? `Fabric (A2): ${att2Brand}` : '';
          
          const selectedSize = item.size_breakdown?.selected_size || item.selected_size;
          const sizeLine = selectedSize ? `<div class="text-gray-500 text-[10px] font-semibold mt-0.5">Size: <span class="font-bold text-gray-800">${selectedSize}</span></div>` : '';

          firstCellHtml = `
            <div class="py-0.5 text-left">
              ${deptHeader ? `<div class="font-bold text-gray-500 uppercase text-[9px] tracking-wider">${deptHeader}</div>` : ''}
              <div class="font-bold text-gray-800 text-xs">${productLine}</div>
              ${mainFabricLine ? `<div class="text-gray-500 text-[10px] font-medium mt-0.5">${mainFabricLine}</div>` : ''}
              ${att1Line ? `<div class="text-gray-500 text-[10px] font-medium">${att1Line}</div>` : ''}
              ${att2Line ? `<div class="text-gray-500 text-[10px] font-medium">${att2Line}</div>` : ''}
              ${sizeLine}
            </div>
          `;

          const price = Number(item.unit_price) || 0;
          const total = Number(item.total_price) || 0;

          itemsHtml += `
            <tr class="border-b border-gray-100 hover:bg-gray-50 transition-colors">
              <td class="py-3 px-4 text-center text-xs font-bold text-gray-600 align-top">${itemIndex++}</td>
              <td class="py-3 px-4 align-top">${firstCellHtml}</td>
              <td class="py-3 px-4 text-gray-800 text-xs text-right font-bold font-mono whitespace-nowrap align-top">${qty} pcs</td>
              <td class="py-3 px-4 text-gray-700 text-xs text-right font-mono whitespace-nowrap align-top">₹ ${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="py-3 px-4 text-[#C82A2B] text-xs text-right font-black font-mono whitespace-nowrap align-top">₹ ${total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
          `;
        });
      });
    } else {
      standardItems.forEach((item: any) => {
        const pTypeName = item.product_name || item.size_breakdown?.product_name || item.manual_item_name || item.product_types?.name || item.product_type_name || 'Uniform Item';
        
        const className = item.size_breakdown?.class_name;
        const classPrefix = className ? `[${className}] ` : '';
        
        const price = Number(item.unit_price) || 0;
        const total = Number(item.total_price) || 0;
        const qty = Number(item.quantity) || 0;

        const selectedSize = item.size_breakdown?.selected_size || item.selected_size;
        const sizeLine = selectedSize ? `<div class="text-gray-500 text-[10px] font-semibold mt-0.5">Size: <span class="font-bold text-gray-800">${selectedSize}</span></div>` : '';

        const firstCellHtml = `
          <div class="py-0.5 text-left">
            <span class="font-bold text-gray-800 text-xs">${classPrefix}${pTypeName}</span>
            ${sizeLine}
          </div>
        `;

        itemsHtml += `
          <tr class="border-b border-gray-100 hover:bg-gray-50 transition-colors">
            <td class="py-3 px-4 text-center text-xs font-bold text-gray-600 align-top">${itemIndex++}</td>
            <td class="py-3 px-4 align-top">${firstCellHtml}</td>
            <td class="py-3 px-4 text-gray-800 text-xs text-right font-bold font-mono whitespace-nowrap align-top">${qty} pcs</td>
            <td class="py-3 px-4 text-gray-700 text-xs text-right font-mono whitespace-nowrap align-top">₹ ${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td class="py-3 px-4 text-[#C82A2B] text-xs text-right font-black font-mono whitespace-nowrap align-top">₹ ${total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        `;
      });
    }
  }

  const customerGstin = quote.metrics_summary?.customer_gstin || quote.organizations?.gst_number || '';
  const customerPan = quote.metrics_summary?.customer_pan || quote.organizations?.pan_number || '';
  const customerLegalName = quote.metrics_summary?.customer_legal_name || quote.organizations?.legal_name || '';
  const isB2B = Boolean(customerGstin || quote.metrics_summary?.is_b2b || quote.organizations?.is_b2b || quote.metrics_summary?.sales_type === 'B2B');

  const deliveryAddress = quote.metrics_summary?.delivery_address || quote.organizations?.delivery_address || quote.organizations?.address || '';
  const deliveryCity = quote.metrics_summary?.delivery_city || quote.organizations?.delivery_city || quote.organizations?.city || '';
  const deliveryState = quote.metrics_summary?.delivery_state || quote.organizations?.delivery_state || quote.organizations?.state || '';
  const deliveryPincode = quote.metrics_summary?.delivery_pincode || quote.organizations?.delivery_pincode || quote.organizations?.pincode || '';
  const fullDeliveryAddress = [deliveryAddress, deliveryCity, deliveryState, deliveryPincode].filter(Boolean).join(', ');

  const halfGstRate = (pricing.gstRate / 2);
  const halfGstVal = (pricing.gstValue / 2);

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Proposal_${quote.quotation_no}</title>
      <!-- Load premium fonts -->
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@600;700;800&display=swap" rel="stylesheet">
      <!-- Load Tailwind for layout rendering -->
      <script src="https://cdn.tailwindcss.com"></script>
      <script>
        tailwind.config = {
          theme: {
            extend: {
              fontFamily: {
                sans: ['Inter', 'sans-serif'],
                outfit: ['Outfit', 'sans-serif'],
              }
            }
          }
        }
      </script>
      <style>
        ${PROPOSAL_PRINT_CSS}
        body {
          font-family: 'Inter', sans-serif;
        }
        h1, h2, h3 {
          font-family: 'Outfit', sans-serif;
        }
      </style>
    </head>
    <body class="bg-white p-12 text-gray-800">
        ${proposalDraftMarkup(quote.status)}
      
      <!-- PRINT TOOLBAR (NO-PRINT) -->
      <div class="no-print mb-8 p-4 bg-gray-50 border border-gray-200 rounded-2xl flex justify-between items-center">
        <div class="flex items-center gap-3">
          <div class="w-2.5 h-2.5 rounded-full bg-green-500 animate-ping"></div>
          <p class="text-xs font-bold text-gray-600">Quotation Proposal PDF ready for printing/saving.</p>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="window.print()" class="px-5 py-2 bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider rounded-xl shadow shadow-[#C82A2B]/20 transition-all">
            Print / Save as PDF
          </button>
          <button onclick="window.close()" class="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-600 text-xs font-bold rounded-xl transition-all">
            Close Preview
          </button>
        </div>
      </div>

      <!-- COMPOSER FRAME -->
      <div class="max-w-4xl mx-auto border border-gray-150 p-10 rounded-[2.5rem] shadow-sm relative bg-white print-container">
          ${proposalDraftNote(quote.status)}
        
        <!-- LETTERHEAD BRANDING -->
        <div class="flex justify-between items-start border-b-2 border-gray-100 pb-8 flex-wrap gap-4">
          <div>
            <div class="flex items-center gap-2.5">
              <img src="${typeof window !== 'undefined' ? window.location.origin : ''}/images/logimg.jpeg" alt="${companySettings.company_name}" style="height: 44px; width: auto; object-fit: contain; border-radius: 8px;" />
               <span class="text-xl font-black italic tracking-tighter text-zinc-900 font-outfit">${companySettings.company_name.toUpperCase()}</span>
            </div>
            <p class="text-[9px] font-black uppercase tracking-[0.2em] text-[#C82A2B] mt-1.5 pl-0.5">Corporate Apparel & Sizing Specialists</p>
            <p class="text-[10px] text-gray-400 mt-2 font-medium">${companySettings.address}<br/>${companySettings.phone} | ${companySettings.email}</p>
          </div>

          <div class="text-right">
            <div class="flex items-center justify-end gap-1.5 flex-wrap">
              ${quote.metrics_summary?.brand_tier ? `
                <span class="px-2 py-0.5 bg-[#FFF1F1] text-[#9E1B1D] font-black text-[9px] uppercase tracking-wider rounded border border-[#C82A2B]/20 inline-block">
                  ${quote.metrics_summary.brand_tier === 'SEMI_BRANDED' ? 'Semi-Brand' : quote.metrics_summary.brand_tier === 'NON_BRANDED' ? 'Non-Brand' : 'Branded'}
                </span>
              ` : ''}
              <span class="px-3 py-1 bg-[#FFF1F1] text-[#C82A2B] font-black text-[9px] uppercase tracking-widest rounded-lg border border-[#C82A2B]/15 inline-block">
                ${isDraftProposal(quote.status) ? 'Draft ' : ''}${isB2B ? 'B2B Tax Proposal' : 'Proposal'}
              </span>
            </div>
            <h1 class="text-xl font-black text-gray-800 mt-2 font-outfit">${quote.quotation_no}</h1>
            <p class="text-xs text-gray-500 font-bold mt-1">Date: ${dateStr}</p>
          </div>
        </div>

        <!-- CLIENT & TARGET INFO -->
        <div class="grid grid-cols-2 gap-6 py-6 border-b border-gray-100 text-xs">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest">Prepared For</p>
              ${isB2B ? `
                <span class="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                  B2B Commercial Tax Invoice
                </span>
              ` : ''}
            </div>
            <p class="text-sm font-black text-gray-800">${orgName}</p>
            ${customerLegalName && customerLegalName !== orgName ? `
              <p class="text-[11px] font-bold text-gray-700 mt-0.5">Legal: ${customerLegalName}</p>
            ` : ''}
            ${customerGstin ? `
              <div class="mt-1.5 flex flex-wrap items-center gap-2">
                <span class="font-mono text-[10px] font-black text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  GSTIN: ${customerGstin}
                </span>
                ${customerPan ? `
                  <span class="font-mono text-[10px] font-bold text-gray-700 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded">
                    PAN: ${customerPan}
                  </span>
                ` : ''}
              </div>
            ` : ''}
            ${quote.organizations?.address ? `
              <p class="text-gray-500 mt-1.5 font-medium leading-relaxed">
                Billing Address: ${quote.organizations.address}${quote.organizations.city ? `, ${quote.organizations.city}` : ''}${quote.organizations.pincode ? ` - ${quote.organizations.pincode}` : ''}
              </p>
            ` : ''}
          </div>

          <div class="text-right space-y-3">
            <div>
              <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest">Expected Delivery Target</p>
              <p class="text-sm font-black text-[#C82A2B] mt-0.5">${deliveryDateStr}</p>
              <p class="text-gray-500 text-[10px] font-medium">Est. Days: ${quote.production_days_estimate} Production Days</p>
            </div>
            ${fullDeliveryAddress ? `
              <div class="pt-2 border-t border-gray-50">
                <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest">Delivery / Dispatch Destination</p>
                <p class="text-gray-700 font-bold text-xs mt-0.5 leading-snug">${fullDeliveryAddress}</p>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- CUSTOM COVER LETTER SECTION -->
        ${quote.metrics_summary?.cover_letter ? `
          <div class="py-8 border-b border-gray-100">
            <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-4">Letter of Proposal</p>
            <div class="text-xs text-gray-600 leading-relaxed font-medium whitespace-pre-line bg-gray-50/50 px-6 py-5 rounded-2xl border border-gray-150">
              ${quote.metrics_summary.cover_letter}
            </div>
          </div>
        ` : ''}

        <!-- SPECIFICATIONS TABLE -->
        <div class="page-break-before py-8" style="page-break-before: always; break-before: page;">
          <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-4">Quotation Product Specifications</p>
          <div class="border border-gray-150 rounded-2xl overflow-hidden shadow-sm">
            <table class="w-full text-left border-collapse" style="width: 100%;">
              <thead>
                <tr class="bg-gray-50 border-b border-gray-150 text-[9px] font-black uppercase tracking-widest text-gray-500">
                  <th class="py-3 px-4 text-center w-14 whitespace-nowrap">Sl. No.</th>
                  <th class="py-3 px-4">Item Name</th>
                  <th class="py-3 px-4 text-right whitespace-nowrap w-24">Qty</th>
                  <th class="py-3 px-4 text-right whitespace-nowrap w-32">Rate</th>
                  <th class="py-3 px-4 text-right whitespace-nowrap w-36">Total Price</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 font-semibold">
                ${itemsHtml}
              </tbody>
            </table>
          </div>
        </div>

        <!-- PRICING & GST COMPILATION -->
        <div class="avoid-break py-6 border-t border-gray-100 flex justify-end">
          <table style="width: 320px; border-collapse: collapse;" class="text-xs font-bold text-gray-500">
            <tbody>
              <tr>
                <td style="padding: 4px 0; text-align: left;">Taxable Value (Pre-Tax):</td>
                <td style="padding: 4px 0; text-align: right;" class="font-mono text-gray-800 font-black">₹ ${pricing.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
              ${isB2B && pricing.gstRate > 0 ? `
                <tr>
                  <td style="padding: 2px 0; text-align: left;" class="text-[11px] text-gray-600">CGST (${halfGstRate}%):</td>
                  <td style="padding: 2px 0; text-align: right;" class="font-mono font-bold text-[11px] text-gray-600">₹ ${halfGstVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                <tr>
                  <td style="padding: 2px 0; text-align: left;" class="text-[11px] text-gray-600">SGST (${halfGstRate}%):</td>
                  <td style="padding: 2px 0; text-align: right;" class="font-mono font-bold text-[11px] text-gray-600">₹ ${halfGstVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 4px 0 8px 0; text-align: left;">Total GST Tax (${pricing.gstRate}%):</td>
                  <td style="padding: 4px 0 8px 0; text-align: right;" class="font-mono text-red-500 font-black">₹ ${pricing.gstValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
              ` : `
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 4px 0 8px 0; text-align: left;">GST Tax (${pricing.gstRate}%):</td>
                  <td style="padding: 4px 0 8px 0; text-align: right;" class="font-mono text-red-500 font-black">₹ ${pricing.gstValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
              `}
              <tr>
                <td colspan="2" style="padding-top: 10px; text-align: right;">
                  <p class="text-[9px] font-black uppercase text-gray-400 tracking-wider">
                    ${isB2B ? 'Total Commercial Contract Value' : 'Total Contract Value'}
                  </p>
                  <p class="text-2xl font-black font-outfit text-[#C82A2B] mt-0.5">₹ ${pricing.finalValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- BANK PAYMENT DETAILS -->
        <div class="mt-8 p-6 bg-gray-50/50 border border-gray-150 rounded-2xl text-[10px] text-gray-600 font-semibold grid grid-cols-2 gap-4">
          <div>
            <p class="text-[8px] font-black text-gray-450 uppercase tracking-widest mb-2">Bank Transfer Details</p>
            <p><span class="text-gray-400">Bank Name:</span> ${companySettings.bank_name}</p>
            <p class="mt-1"><span class="text-gray-400">Account No:</span> <span class="font-mono text-gray-800 font-black">${companySettings.account_no}</span></p>
            <p class="mt-1"><span class="text-gray-400">Branch Name:</span> ${companySettings.branch_name}</p>
          </div>
          <div>
            <p class="text-[8px] font-black text-gray-450 uppercase tracking-widest mb-2">Alternative/UPI Payment</p>
            <p><span class="text-gray-400">IFSC Code:</span> <span class="font-mono text-gray-800 font-black">${companySettings.ifsc_code}</span></p>
            <p class="mt-1"><span class="text-gray-400">UPI Pay No:</span> <span class="font-mono text-[#C82A2B] font-black">${companySettings.upi_id}</span></p>
          </div>
        </div>

        <!-- PAYMENT QR CODE -->
        ${companySettings.qr_image ? `
        <div class="mt-4 p-4 bg-white border border-gray-150 rounded-2xl flex flex-col items-center justify-center text-center">
          <p class="text-[8px] font-black text-gray-450 uppercase tracking-widest mb-2">Scan QR Code to Pay</p>
          <img src="${companySettings.qr_image}" alt="Payment QR Code" style="width: 120px; height: 120px; object-fit: contain;" />
        </div>
        ` : ''}

        <!-- SIGNATURES BLOCK -->
        <div class="grid grid-cols-2 gap-12 mt-16 pt-8 border-t border-gray-100 text-xs">
          <div class="space-y-12">
            <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest">Authorized By</p>
            <div class="border-t border-gray-200 pt-3">
              <p class="font-black text-gray-800">Forma Apparels Representative</p>
              <p class="text-gray-400 text-[10px] font-medium mt-0.5">Title: Operations Desk Manager</p>
            </div>
          </div>
          <div class="space-y-12 text-right">
            <p class="text-[9px] font-black text-gray-450 uppercase tracking-widest">Accepted By</p>
            <div class="border-t border-gray-200 pt-3">
              <p class="font-black text-gray-800">Client Signatory Authority</p>
              <p class="text-gray-400 text-[10px] font-medium mt-0.5">Organization: ${orgName}</p>
            </div>
          </div>
        </div>

      </div>
    </body>
    </html>
  `;
};
