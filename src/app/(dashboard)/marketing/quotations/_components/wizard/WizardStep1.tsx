'use client';

import React from 'react';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { CheckCircle2, Truck, ShoppingBag, Users, Calendar } from 'lucide-react';
import { Organization } from '../../page';
import { formatDate } from '@/lib/formatters';

interface WizardStep1Props {
  organizations: Organization[];
  selectedOrgId: string;
  onOrgSelection: (orgId: string) => void;
  quoteTitle: string;
  setQuoteTitle: (title: string) => void;
  quoteNo: string;
  setQuoteNo: (no: string) => void;
  coverLetter: string;
  setCoverLetter: (letter: string) => void;
  salesType: string;
  setSalesType: (type: string) => void;
  customerType: string;
  setCustomerType: (type: string) => void;
  brandTier?: string;
  setBrandTier?: (tier: string) => void;
  isAnalyzing: boolean;
  generateAutoCoverLetter: () => void;
  previousOrders: any[];
  onSelectPreviousOrder: (order: any) => void;
  onOpenPreviousOrdersModal?: () => void;
  fetchedMembersCount?: number;
  projectStartDate?: string;
  setProjectStartDate?: (date: string) => void;
  deliveryDate?: string;
  setDeliveryDate?: (date: string) => void;
  groupDesignCombinations: any[];
  selectedGroupDesignId: string;
  onSelectGroupDesign: (gdnId: string) => void;
}

export default function WizardStep1({
  organizations,
  selectedOrgId,
  onOrgSelection,
  quoteTitle,
  setQuoteTitle,
  coverLetter,
  setCoverLetter,
  salesType,
  setSalesType,
  customerType,
  setCustomerType,
  brandTier,
  setBrandTier,
  isAnalyzing,
  generateAutoCoverLetter,
  previousOrders,
  onSelectPreviousOrder,
  onOpenPreviousOrdersModal,
  fetchedMembersCount = 0,
  projectStartDate = '',
  setProjectStartDate,
  deliveryDate = '',
  setDeliveryDate,
}: WizardStep1Props) {
  const selectedOrg = organizations.find(o => String(o.id) === String(selectedOrgId));

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="border-b border-zinc-100 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h3 className="text-2xl font-black italic text-zinc-900">Select Customer & Proposal Title</h3>
          <p className="text-[10px] font-black uppercase tracking-widest text-[#C82A2B] mt-1 font-bold">
            Define customer association context
          </p>
        </div>
        {setProjectStartDate && (
          <div className="w-full sm:w-64 space-y-1.5 shrink-0">
            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900 block truncate">
              Project / Quotation Date
            </label>
            <Input
              type="date"
              value={projectStartDate}
              onChange={(e) => setProjectStartDate(e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Row 1 Left: Customer Name */}
        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">Customer Name</label>
          <Select
            options={organizations.map(o => ({
              label: `${o.name}${o.gst_number ? ' [B2B / GST]' : ''}`,
              value: String(o.id)
            }))}
            value={selectedOrgId}
            onChange={onOrgSelection}
            placeholder="Select Customer Organization..."
          />
        </div>

        {/* Row 1 Right: Sales Channel & Customer Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900 block truncate">
              Sales Channel
            </label>
            <Select
              options={[
                { label: 'Retail', value: 'RETAIL' },
                { label: 'Wholesale', value: 'WHOLESALE' },
              ]}
              value={salesType || 'RETAIL'}
              onChange={(val) => setSalesType(String(val || 'RETAIL'))}
              placeholder="Select Sales Channel..."
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900 block truncate">
              Customer Category
            </label>
            <Select
              options={[
                { label: 'Direct', value: 'DIRECT' },
                { label: 'Best', value: 'BEST' },
                { label: 'Agent', value: 'AGENT' },
              ]}
              value={customerType || 'DIRECT'}
              onChange={(val) => setCustomerType(String(val || 'DIRECT'))}
              placeholder="Select Customer Category..."
            />
          </div>
        </div>

        {/* Row 2: Quotation Title (wider) & Expected Delivery Date (compact) */}
        <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
          <div className={setDeliveryDate ? 'md:col-span-8 space-y-2' : 'md:col-span-12 space-y-2'}>
            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">Quotation Title</label>
            <Input
              placeholder="e.g. Formal Uniform Proposal"
              value={quoteTitle}
              onChange={(e) => setQuoteTitle(e.target.value)}
            />
          </div>

          {setDeliveryDate && (
            <div className="md:col-span-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900 truncate">
                  Expected Delivery Date
                </label>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent('open-global-side-dock', { detail: { tab: 'tasks' } }))
                  }
                  className="text-[9px] font-bold text-[#C82A2B] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Calendar size={11} /> Check Schedule Registry
                </button>
              </div>
              <Input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
              />
            </div>
          )}
        </div>

        {projectStartDate && deliveryDate && (() => {
          const start = new Date(projectStartDate);
          const end = new Date(deliveryDate);
          const diffDays = Math.max(0, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
          return (
            <div className="md:col-span-2 px-4 py-2.5 rounded-xl bg-[#FFF1F1] border border-[#C82A2B]/15 flex items-center justify-between gap-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                Total Project Duration
              </span>
              <span className="text-xs font-black text-[#C82A2B]">
                {diffDays} Days {diffDays > 0 ? `(${Math.floor(diffDays / 7)} Weeks, ${diffDays % 7} Days)` : ''}
              </span>
            </div>
          );
        })()}

        {/* B2B Verified Commercial Customer Banner */}
        {selectedOrg && Boolean(selectedOrg.gst_number || selectedOrg.is_b2b) && (
          <div className="md:col-span-2 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-sm">
                B2B
              </div>
              <div>
                <p className="text-xs font-black text-emerald-900 flex items-center gap-2 flex-wrap">
                  <span>Verified B2B Commercial Client</span>
                  {selectedOrg.gst_number && (
                    <span className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-300 text-emerald-800 text-[11px] font-bold">
                      GSTIN: {selectedOrg.gst_number}
                    </span>
                  )}
                  {selectedOrg.pan_number && (
                    <span className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200 text-emerald-700 text-[10px]">
                      PAN: {selectedOrg.pan_number}
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                  {selectedOrg.legal_name ? `Legal: ${selectedOrg.legal_name} • ` : ''}
                  {selectedOrg.delivery_city ? (
                    <span>Dispatch: {selectedOrg.delivery_city}, {selectedOrg.delivery_state || ''} ({selectedOrg.delivery_pincode || ''})</span>
                  ) : (
                    <span>Defaulting to registered billing address</span>
                  )}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 bg-emerald-600 text-white text-[10px] font-black uppercase rounded-lg tracking-wider shadow-xs">
              Automatic B2B Active
            </span>
          </div>
        )}



      </div>

      {/* PREVIOUS SALES ORDERS BUTTON */}
      <div className="border-t border-zinc-100 pt-6">
        <div className="p-4 sm:p-5 rounded-2xl border border-zinc-200 bg-zinc-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-[11px] font-black uppercase tracking-widest text-zinc-900">
                Previous Sales Orders &amp; Repeat Measurements
              </h4>
              {fetchedMembersCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                  <Users size={11} />
                  {fetchedMembersCount} Staff Fetched
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500 font-medium">
              {selectedOrgId
                ? 'View confirmed previous sales orders, filter staff or students by Department/Class → Designation/Section → Name, and fetch old measurements.'
                : 'Select a customer above to view their previous sales orders.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!selectedOrgId}
              onClick={() => {
                if (onOpenPreviousOrdersModal) {
                  onOpenPreviousOrdersModal();
                } else if (previousOrders.length > 0) {
                  onSelectPreviousOrder(previousOrders[0]);
                }
              }}
              className="px-5 py-3 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-md shadow-[#C82A2B]/20 disabled:opacity-40 cursor-pointer shrink-0 transition-all"
            >
              <ShoppingBag size={15} />
              <span>View Previous Sales Orders</span>
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-zinc-100 pt-6">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">
            Proposal Cover Letter (100% Customizable)
          </label>
          <button
            type="button"
            disabled={!selectedOrgId}
            onClick={generateAutoCoverLetter}
            className="px-3.5 py-1.5 bg-[#FFF1F1] text-[#C82A2B] hover:bg-[#C82A2B] hover:text-white border border-[#C82A2B]/20 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all disabled:opacity-40"
          >
            ✨ Auto-Generate Cover Letter Template
          </button>
        </div>
        <textarea
          rows={6}
          placeholder="Enter custom cover letter introduction for the client proposal..."
          className="w-full bg-zinc-50 hover:bg-zinc-100 focus:bg-white border border-zinc-200 focus:border-[#C82A2B] rounded-2xl p-4 text-xs font-semibold text-zinc-700 focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 transition-all leading-relaxed"
          value={coverLetter}
          onChange={(e) => setCoverLetter(e.target.value)}
        />
      </div>

    </div>
  );
}
