'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Phone, Plus, Trash2, Truck, CreditCard, PackageCheck, X, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';

interface OpenStockBalance {
  id: number;
  branch_id: number;
  item_type: string;
  product_id?: number | null;
  fabric_id?: number | null;
  trim_id?: number | null;
  item_name: string;
  size?: string;
  open_qty: number;
  unit_price: number;
  branch_price?: number;
}

interface PhoneQuoteLine {
  inventory_balance_id: number;
  item_description: string;
  available_qty: number;
  quantity: number;
  unit_price: number;
  tax_rate: number;
}

interface PhoneStockQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (doc: any, mode: 'quote_proforma' | 'tax_invoice') => void;
}

export const PhoneStockQuoteModal: React.FC<PhoneStockQuoteModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const [openBalances, setOpenBalances] = useState<OpenStockBalance[]>([]);
  const [loadingStock, setLoadingStock] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Customer & Contact Details
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');

  // Payment & Transport
  const [paymentTiming, setPaymentTiming] = useState<'PREPAY' | 'POSTPAY'>('PREPAY');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [paymentRef, setPaymentRef] = useState('');
  const [transportDetails, setTransportDetails] = useState('');
  const [freightCharge, setFreightCharge] = useState(0);

  // In-stock item lines
  const [lines, setLines] = useState<PhoneQuoteLine[]>([]);
  const [selectedBalanceId, setSelectedBalanceId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setLoadingStock(true);
    api
      .get('/stock-tiers/summary', { params: { tier: 'open' } })
      .then((res) => {
        const rows = Array.isArray(res.data?.open_stock)
          ? res.data.open_stock
          : Array.isArray(res.data?.balances)
            ? res.data.balances
            : Array.isArray(res.data)
              ? res.data
              : [];
        setOpenBalances(rows.filter((r: OpenStockBalance) => Number(r.open_qty || 0) > 0));
      })
      .catch(() => toast.error('Failed to load live Open Stock'))
      .finally(() => setLoadingStock(false));
  }, [isOpen]);

  const handleAddStockItem = () => {
    const bal = openBalances.find((b) => String(b.id) === String(selectedBalanceId));
    if (!bal) return;
    if (lines.some((l) => l.inventory_balance_id === bal.id)) {
      toast.error('Item already added to this quote');
      return;
    }
    const price = Number(bal.branch_price || bal.unit_price || 0);
    setLines((prev) => [
      ...prev,
      {
        inventory_balance_id: bal.id,
        item_description: `${bal.item_name}${bal.size ? ` (${bal.size})` : ''}`,
        available_qty: Number(bal.open_qty || 0),
        quantity: 1,
        unit_price: price,
        tax_rate: 5,
      },
    ]);
    setSelectedBalanceId('');
  };

  const totals = useMemo(() => {
    const sub = lines.reduce((s, l) => s + l.quantity * l.unit_price, 0) + Number(freightCharge || 0);
    const tax = lines.reduce((s, l) => s + l.quantity * l.unit_price * (l.tax_rate / 100), 0);
    return { subtotal: sub, tax, grandTotal: sub + tax };
  }, [lines, freightCharge]);

  const submitPhoneFlow = async (mode: 'quote_proforma' | 'tax_invoice') => {
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error('Customer name and contact phone are required');
      return;
    }
    if (lines.length === 0) {
      toast.error('Please add at least one in-stock item');
      return;
    }
    const overQty = lines.find((l) => l.quantity > l.available_qty || l.quantity <= 0);
    if (overQty) {
      toast.error(`Quantity for "${overQty.item_description}" must be between 1 and ${overQty.available_qty}`);
      return;
    }
    if (mode === 'tax_invoice' && paymentTiming === 'PREPAY' && !paymentMode) {
      toast.error('Select payment mode for Prepay invoice');
      return;
    }

    setSubmitting(true);
    const loadingToast = toast.loading(
      mode === 'quote_proforma'
        ? 'Creating In-Stock Phone Quote...'
        : 'Generating Transport & Tax Invoice (deducting Open Stock)...'
    );
    try {
      const invoiceItems = [
        ...lines.map((l) => ({
          inventory_balance_id: l.inventory_balance_id,
          item_description: l.item_description,
          quantity: l.quantity,
          unit_price: l.unit_price,
          tax_rate: l.tax_rate,
        })),
        ...(Number(freightCharge) > 0
          ? [
              {
                item_description: `Transport / Freight (${transportDetails || 'Dispatch'})`,
                quantity: 1,
                unit_price: Number(freightCharge),
                tax_rate: 5,
              },
            ]
          : []),
      ];

      const notesParts = [
        `Phone In-Stock Order (${paymentTiming === 'PREPAY' ? `Prepay via ${paymentMode}${paymentRef ? ` Ref: ${paymentRef}` : ''}` : 'Postpay / Credit'})`,
        transportDetails ? `Transport: ${transportDetails}` : '',
      ].filter(Boolean);

      const res = await api.post('/invoices', {
        document_type: mode === 'quote_proforma' ? 'proforma' : 'invoice',
        sale_type: mode === 'quote_proforma' ? 'proforma' : 'retail',
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim() || undefined,
        customer_address: customerAddress.trim() || undefined,
        customer_gstin: customerGstin.trim() || undefined,
        payment_status:
          mode === 'tax_invoice'
            ? paymentTiming === 'PREPAY'
              ? 'Fully Paid'
              : 'Unpaid'
            : 'Proforma',
        paid_amount: mode === 'tax_invoice' && paymentTiming === 'PREPAY' ? totals.grandTotal : 0,
        deduct_open_stock: mode === 'tax_invoice',
        is_tax_inclusive: false,
        notes: notesParts.join(' · '),
        items: invoiceItems,
      });

      toast.success(
        mode === 'quote_proforma'
          ? 'Phone In-Stock Quote saved!'
          : 'Tax Invoice created & Open Stock deducted!',
        { id: loadingToast }
      );
      onCreated(res.data, mode);
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Action failed', { id: loadingToast });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm">
      <div
        className="bg-white rounded-[2rem] border border-zinc-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/70 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF1F1] border border-[#C82A2B]/20 text-[#C82A2B] flex items-center justify-center">
              <Phone size={18} strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-base font-black text-zinc-900 tracking-tight">
                Phone / Direct In-Stock Quote &amp; Dispatch
              </h2>
              <p className="text-[11px] font-semibold text-zinc-500">
                Strictly for available Open Stock · Direct Customer Details · Prepay / Postpay &amp; Transport
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-500 flex items-center justify-center cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {/* 1. Customer & Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Customer Name *"
              placeholder="e.g. St. Xavier's / Walk-in"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
            <Input
              label="Contact Phone *"
              placeholder="+91 98..."
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
            <Input
              label="GSTIN / Email (Optional)"
              placeholder="GSTIN or email"
              value={customerGstin || customerEmail}
              onChange={(e) => {
                const v = e.target.value;
                if (v.includes('@')) {
                  setCustomerEmail(v);
                  setCustomerGstin('');
                } else {
                  setCustomerGstin(v);
                  setCustomerEmail('');
                }
              }}
            />
          </div>

          <Input
            label="Delivery / Transport Address"
            placeholder="Full dispatch address, city, pincode"
            value={customerAddress}
            onChange={(e) => setCustomerAddress(e.target.value)}
          />

          {/* 2. Live Open Stock Picker */}
          <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-600 flex items-center gap-1.5">
                <PackageCheck size={13} className="text-[#C82A2B]" />
                Select In-Stock Items (Open Stock Only)
              </span>
              {loadingStock && <Loader2 size={14} className="animate-spin text-zinc-400" />}
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Select
                  value={selectedBalanceId}
                  onChange={(val) => setSelectedBalanceId(String(val))}
                  placeholder="-- Search & select available Open Stock --"
                  options={openBalances.map((b) => {
                    const p = Number(b.branch_price || b.unit_price || 0);
                    return {
                      value: String(b.id),
                      label: `${b.item_name}${b.size ? ` (${b.size})` : ''} — Avail: ${b.open_qty}${p > 0 ? ` · ₹${p.toLocaleString('en-IN')}` : ''}`,
                    };
                  })}
                />
              </div>
              <Button
                type="button"
                onClick={handleAddStockItem}
                disabled={!selectedBalanceId}
                className="h-11 px-4 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl text-xs font-black uppercase tracking-wider gap-1 cursor-pointer shrink-0"
              >
                <Plus size={14} /> Add
              </Button>
            </div>

            {lines.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="grid grid-cols-12 gap-2 px-2.5 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <div className="col-span-5">Item</div>
                  <div className="col-span-2 text-center">Qty</div>
                  <div className="col-span-2 text-right">Rate (₹)</div>
                  <div className="col-span-2 text-right">Amount</div>
                  <div className="col-span-1"></div>
                </div>
                {lines.map((ln, idx) => (
                  <div
                    key={ln.inventory_balance_id}
                    className="grid grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-zinc-200 text-xs"
                  >
                    <div className="col-span-5 min-w-0">
                      <p className="font-bold text-zinc-900 truncate">{ln.item_description}</p>
                      <p className="text-[10px] font-semibold text-emerald-700">In Stock: {ln.available_qty}</p>
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min={1}
                        max={ln.available_qty}
                        value={ln.quantity}
                        onChange={(e) => {
                          const q = Math.max(1, Math.min(ln.available_qty, Number(e.target.value) || 1));
                          setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: q } : x)));
                        }}
                        className="w-full px-2 py-1.5 border border-zinc-200 rounded-lg text-center font-mono font-bold"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min={0}
                        value={ln.unit_price}
                        onChange={(e) => {
                          const p = Math.max(0, Number(e.target.value) || 0);
                          setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, unit_price: p } : x)));
                        }}
                        className="w-full px-2 py-1.5 border border-zinc-200 rounded-lg text-right font-mono font-bold"
                      />
                    </div>
                    <div className="col-span-2 text-right font-mono font-black text-zinc-900">
                      ₹{(ln.quantity * ln.unit_price).toLocaleString('en-IN')}
                    </div>
                    <div className="col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-zinc-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Payment (Prepay / Postpay) & Transport */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl border border-zinc-200 space-y-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-600 flex items-center gap-1.5">
                <CreditCard size={13} className="text-[#C82A2B]" />
                Payment Terms
              </span>
              <div className="flex gap-2">
                {(['PREPAY', 'POSTPAY'] as const).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setPaymentTiming(pt)}
                    className={`flex-1 py-2 rounded-xl text-xs font-black uppercase tracking-wider border cursor-pointer ${
                      paymentTiming === pt
                        ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200'
                    }`}
                  >
                    {pt === 'PREPAY' ? 'Prepay (Paid Now)' : 'Postpay (On Delivery)'}
                  </button>
                ))}
              </div>
              {paymentTiming === 'PREPAY' && (
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={paymentMode}
                    onChange={(v) => setPaymentMode(String(v))}
                    options={['UPI', 'Cash', 'Bank Transfer', 'Card']}
                  />
                  <Input
                    placeholder="UTR / Ref #"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl border border-zinc-200 space-y-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-600 flex items-center gap-1.5">
                <Truck size={13} className="text-[#C82A2B]" />
                Transport &amp; Freight
              </span>
              <Input
                placeholder="Courier / Vehicle / LR No."
                value={transportDetails}
                onChange={(e) => setTransportDetails(e.target.value)}
              />
              <Input
                type="number"
                min={0}
                label="Freight / Transport Charge (₹)"
                value={freightCharge}
                onChange={(e) => setFreightCharge(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>

          <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#FFF1F1] border border-[#C82A2B]/20">
            <span className="text-xs font-black uppercase text-[#9E1B1D]">Grand Total (incl. GST)</span>
            <span className="text-lg font-mono font-black text-[#C82A2B]">
              ₹{totals.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-100 bg-zinc-50/70 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-xs font-bold cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={() => submitPhoneFlow('quote_proforma')}
            className="h-10 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            Save Phone Quote
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={() => submitPhoneFlow('tax_invoice')}
            className="h-10 px-5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            Dispatch &amp; Create Tax Invoice
          </Button>
        </div>
      </div>
    </div>
  );
};
