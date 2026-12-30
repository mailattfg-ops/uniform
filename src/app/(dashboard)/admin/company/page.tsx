'use client';

import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import {
  Building2,
  Landmark,
  Save,
  Globe,
  Phone,
  Mail,
  FileText,
  CreditCard,
  QrCode
} from 'lucide-react';

interface CompanySettings {
  company_name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  bank_name: string;
  account_no: string;
  branch_name: string;
  ifsc_code: string;
  upi_id: string;
  qr_image?: string | null;
  branch_markup_percent?: string | number;
}

interface TaxMaster {
  id: number;
  name: string;
  rate: number;
  hsn_code?: string;
  is_default?: boolean;
  is_active?: boolean;
}

export default function CompanySettingsPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [taxes, setTaxes] = useState<TaxMaster[]>([]);
  const [showAddTaxModal, setShowAddTaxModal] = useState(false);
  const [newTaxName, setNewTaxName] = useState('');
  const [newTaxRate, setNewTaxRate] = useState('');
  const [newTaxHsn, setNewTaxHsn] = useState('');
  const [newTaxDefault, setNewTaxDefault] = useState(false);
  const [isSavingTax, setIsSavingTax] = useState(false);

  const [settings, setSettings] = useState<CompanySettings>({
    company_name: '',
    address: '',
    phone: '',
    email: '',
    website: '',
    bank_name: '',
    account_no: '',
    branch_name: '',
    ifsc_code: '',
    upi_id: '',
    qr_image: null,
    branch_markup_percent: '12'
  });

  useEffect(() => {
    fetchSettings();
    fetchTaxes();
  }, []);

  const fetchTaxes = async () => {
    try {
      const res = await api.get('/taxes');
      setTaxes(res.data || []);
    } catch (e) {
      console.error('Failed to load taxes:', e);
    }
  };

  const handleAddTax = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaxName || !newTaxRate) return toast.error('Tax Name and Rate are required');
    setIsSavingTax(true);
    try {
      await api.post('/taxes', {
        name: newTaxName,
        rate: parseFloat(newTaxRate),
        hsn_code: newTaxHsn,
        is_default: newTaxDefault
      });
      toast.success('Tax Master slab added successfully!');
      setShowAddTaxModal(false);
      setNewTaxName('');
      setNewTaxRate('');
      setNewTaxHsn('');
      setNewTaxDefault(false);
      fetchTaxes();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add tax slab');
    } finally {
      setIsSavingTax(false);
    }
  };

  const handleDeleteTax = async (id: number) => {
    if (!confirm('Are you sure you want to delete this tax slab?')) return;
    try {
      await api.delete(`/taxes/${id}`);
      toast.success('Tax slab removed');
      fetchTaxes();
    } catch (err: any) {
      toast.error('Failed to delete tax slab');
    }
  };

  const fetchSettings = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/company-settings');
      if (response.data?.success && response.data.data) {
        const d = response.data.data;
        setSettings({
          company_name: d.company_name || '',
          address: d.address || '',
          phone: d.phone || '',
          email: d.email || '',
          website: d.website || '',
          bank_name: d.bank_name || '',
          account_no: d.account_no || '',
          branch_name: d.branch_name || '',
          ifsc_code: d.ifsc_code || '',
          upi_id: d.upi_id || '',
          qr_image: d.qr_image || null,
          branch_markup_percent: d.branch_markup_percent !== undefined && d.branch_markup_percent !== null ? String(d.branch_markup_percent) : '12'
        });
      }
    } catch (err: any) {
      console.error('Failed to load settings:', err);
      toast.error('Failed to load company profile from database.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: keyof CompanySettings, value: string) => {
    setSettings((prev) => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const saveToast = toast.loading('Syncing company configuration...');
    try {
      const response = await api.put('/company-settings', settings);
      if (response.data?.success) {
        toast.success('Company settings synchronized successfully!', { id: saveToast });
        setSettings(response.data.data);
      } else {
        throw new Error('Save operation returned unsuccessful');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save settings: run supabase migrations if table is missing.', { id: saveToast });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#C82A2B] border-t-transparent" />
        <p className="text-xs font-black uppercase tracking-widest text-zinc-400">Loading Configuration...</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 space-y-8 bg-zinc-50/50 min-h-screen">
      {/* Top Title Bar */}
      <div>
        <h1 className="text-3xl font-black italic tracking-tight text-zinc-900">Company Profile Settings</h1>
        <p className="text-xs text-[#C82A2B] font-black uppercase tracking-[0.2em] mt-1">
          Admin Controls &gt; Company &amp; Bank Profile
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-8 max-w-5xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Card 1: Company & Contact Details */}
          <Card className="p-8 border-none shadow-[0_24px_48px_-12px_rgba(0,0,0,0.05)] rounded-[2.5rem] bg-white flex flex-col gap-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-48 h-48 bg-zinc-50 rounded-full translate-x-16 -translate-y-16 blur-2xl pointer-events-none" />
            
            <div className="flex items-center gap-4 border-b border-zinc-100 pb-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFF1F1] flex items-center justify-center text-[#9E1B1D]">
                <Building2 size={20} />
              </div>
              <div>
                <h3 className="text-lg font-black italic tracking-tight text-zinc-900">Address &amp; Contact</h3>
                <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-wider">Public invoice &amp; proposal letterhead</p>
              </div>
            </div>

            <div className="space-y-4">
              <Input
                label="Company Name"
                value={settings.company_name}
                onChange={(e) => handleInputChange('company_name', e.target.value)}
                placeholder="e.g. Forma Apparels"
                required
                icon={<Building2 size={16} />}
              />

              <div className="space-y-1.5">
                <label className="text-[10px] font-black tracking-widest uppercase text-zinc-400">Company Address</label>
                <textarea
                  rows={3}
                  value={settings.address}
                  onChange={(e) => handleInputChange('address', e.target.value)}
                  placeholder="Enter full street address, zip code..."
                  required
                  className="w-full bg-zinc-50 border border-zinc-200 focus:border-[#C82A2B] rounded-2xl p-4 text-xs font-bold text-zinc-700 focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/10 transition-all leading-relaxed"
                />
              </div>

              <Input
                label="Contact Number(s)"
                value={settings.phone}
                onChange={(e) => handleInputChange('phone', e.target.value)}
                placeholder="e.g. +91 9988776655"
                required
                icon={<Phone size={16} />}
              />

              <Input
                label="Contact Email"
                value={settings.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                placeholder="info@company.com"
                type="email"
                required
                icon={<Mail size={16} />}
              />

              <Input
                label="Website URL"
                value={settings.website}
                onChange={(e) => handleInputChange('website', e.target.value)}
                placeholder="www.company.com"
                required
                icon={<Globe size={16} />}
              />
            </div>
          </Card>

          {/* Card 2: Bank Account Details */}
          <Card className="p-8 border-none shadow-[0_24px_48px_-12px_rgba(0,0,0,0.05)] rounded-[2.5rem] bg-white flex flex-col gap-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-50 rounded-full translate-x-16 -translate-y-16 blur-2xl pointer-events-none" />

            <div className="flex items-center gap-4 border-b border-zinc-100 pb-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                <Landmark size={20} />
              </div>
              <div>
                <h3 className="text-lg font-black italic tracking-tight text-zinc-900">Bank Ledger Details</h3>
                <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-wider">Printed client payment instructions</p>
              </div>
            </div>

            <div className="space-y-4">
              <Input
                label="Bank Name"
                value={settings.bank_name}
                onChange={(e) => handleInputChange('bank_name', e.target.value)}
                placeholder="e.g. HDFC BANK"
                required
                icon={<Landmark size={16} />}
              />

              <Input
                label="Account Number"
                value={settings.account_no}
                onChange={(e) => handleInputChange('account_no', e.target.value)}
                placeholder="Enter account number..."
                required
                icon={<CreditCard size={16} />}
              />

              <Input
                label="Branch Name"
                value={settings.branch_name}
                onChange={(e) => handleInputChange('branch_name', e.target.value)}
                placeholder="e.g. MAJESTIC CENTER"
                required
                icon={<Building2 size={16} />}
              />

              <Input
                label="IFSC Code"
                value={settings.ifsc_code}
                onChange={(e) => handleInputChange('ifsc_code', e.target.value)}
                placeholder="e.g. HDFC0001255"
                required
                icon={<FileText size={16} />}
              />

              <Input
                label="UPI Pay Number / ID"
                value={settings.upi_id}
                onChange={(e) => handleInputChange('upi_id', e.target.value)}
                placeholder="e.g. 7902499991@upi"
                required
                icon={<QrCode size={16} />}
              />

              <Input
                label="Branch Transfer Markup (%)"
                type="number"
                value={String(settings.branch_markup_percent ?? '12')}
                onChange={(e) => handleInputChange('branch_markup_percent', e.target.value)}
                placeholder="e.g. 12"
                icon={<Building2 size={16} />}
              />

              {/* QR Code Upload Option */}
              <div className="space-y-2 mt-4 pt-4 border-t border-zinc-100">
                <label className="text-[10px] font-black tracking-widest uppercase text-zinc-400">Payment QR Code Image</label>
                <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-zinc-50 rounded-2xl border-2 border-dashed border-zinc-200 hover:border-[#C82A2B]/50 transition-all">
                  {settings.qr_image ? (
                    <div className="relative w-28 h-28 bg-white border border-zinc-150 rounded-xl flex items-center justify-center p-1.5 shadow-sm group flex-shrink-0">
                      <img 
                        src={settings.qr_image} 
                        alt="Payment QR Code" 
                        className="w-full h-full object-contain rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleInputChange('qr_image', '')}
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-100 hover:bg-red-500 hover:text-white flex items-center justify-center text-red-500 transition-colors shadow-sm cursor-pointer border-none outline-none font-bold text-[10px]"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div className="w-28 h-28 rounded-xl bg-zinc-100 border border-zinc-200 flex flex-col items-center justify-center text-zinc-400 flex-shrink-0">
                      <QrCode size={32} strokeWidth={1.5} />
                      <span className="text-[9px] font-bold mt-1">No QR Code</span>
                    </div>
                  )}

                  <div className="flex-1 text-center sm:text-left space-y-2">
                    <p className="text-[10px] font-bold text-zinc-500 leading-tight">
                      Upload your GPay, PhonePe, UPI, or Bank Account QR code. This will be shown on invoices and payments.
                    </p>
                    <label className="inline-flex items-center justify-center h-10 px-6 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white font-black uppercase tracking-wider text-[9px] cursor-pointer transition-all active:scale-95 shadow-md shadow-[#C82A2B]/20">
                      Choose Image
                      <input 
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            const img = new Image();
                            img.onload = () => {
                              const canvas = document.createElement('canvas');
                              const MAX_WIDTH = 300;
                              const MAX_HEIGHT = 300;
                              let width = img.width;
                              let height = img.height;

                              if (width > height) {
                                if (width > MAX_WIDTH) {
                                  height *= MAX_WIDTH / width;
                                  width = MAX_WIDTH;
                                }
                              } else {
                                if (height > MAX_HEIGHT) {
                                  width *= MAX_HEIGHT / height;
                                  height = MAX_HEIGHT;
                                }
                              }

                              canvas.width = width;
                              canvas.height = height;
                              const ctx = canvas.getContext('2d');
                              if (ctx) {
                                ctx.drawImage(img, 0, 0, width, height);
                                const resizedBase64 = canvas.toDataURL('image/jpeg', 0.85);
                                handleInputChange('qr_image', resizedBase64);
                              }
                            };
                            img.src = reader.result as string;
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* PRD M1.2 Tax Masters Setup Card */}
          <Card className="p-6 md:p-8 bg-white border-zinc-200/80 shadow-sm rounded-3xl space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
                  <Landmark size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900">GST Tax Slabs & Masters (PRD M1.2)</h3>
                  <p className="text-xs text-zinc-400">Configure standard tax rates utilized across quotations, invoices, and counter sales.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTaxModal(true)}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm"
              >
                + Add Tax Slab
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 text-zinc-500 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5 text-center">Slab Name</th>
                    <th className="px-4 py-2.5 text-center">Rate (%)</th>
                    <th className="px-4 py-2.5 text-center">HSN Code</th>
                    <th className="px-4 py-2.5 text-center">Status</th>
                    <th className="px-4 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {taxes.map(t => (
                    <tr key={t.id} className="hover:bg-zinc-50/60">
                      <td className="px-4 py-3 font-semibold text-zinc-800">
                        {t.name}
                        {t.is_default && (
                          <span className="ml-2 text-[9px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full font-bold">
                            Default
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-zinc-900">{t.rate}%</td>
                      <td className="px-4 py-3 font-mono text-zinc-500">{t.hsn_code || '-'}</td>
                      <td className="px-4 py-3">
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                          Active
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteTax(t.id)}
                          className="text-zinc-400 hover:text-red-500 text-xs font-semibold"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Modal: Add Tax Slab */}
        {showAddTaxModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[100]">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-zinc-200 relative overflow-hidden"><div className="h-1.5 w-full bg-gradient-to-r from-[#801416] via-[#C82A2B] to-[#9E1B1D] absolute top-0 left-0 right-0" />
              <h3 className="text-lg font-bold text-zinc-900">Add New GST Tax Slab</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Tax Slab Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. GST 5% - Apparel below ₹1,000"
                    value={newTaxName}
                    onChange={e => setNewTaxName(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 focus:border-[#C82A2B] focus:ring-4 focus:ring-[#C82A2B]/10 outline-none rounded-xl text-zinc-900 font-bold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Percentage Rate (%) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="e.g. 5.00"
                      value={newTaxRate}
                      onChange={e => setNewTaxRate(e.target.value)}
                      className="w-full px-3 py-2 border border-zinc-200 focus:border-[#C82A2B] focus:ring-4 focus:ring-[#C82A2B]/10 outline-none rounded-xl text-zinc-900 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">HSN Code</label>
                    <input
                      type="text"
                      placeholder="e.g. 6203"
                      value={newTaxHsn}
                      onChange={e => setNewTaxHsn(e.target.value)}
                      className="w-full px-3 py-2 border border-zinc-200 focus:border-[#C82A2B] focus:ring-4 focus:ring-[#C82A2B]/10 outline-none rounded-xl text-zinc-900 font-bold"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="isDefTax"
                    checked={newTaxDefault}
                    onChange={e => setNewTaxDefault(e.target.checked)}
                    className="rounded"
                  />
                  <label htmlFor="isDefTax" className="text-xs text-zinc-600 font-semibold cursor-pointer">
                    Set as default tax slab for new items
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowAddTaxModal(false)}
                  className="px-4 py-2 text-zinc-500 hover:bg-zinc-100 rounded-xl font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingTax}
                  onClick={handleAddTax}
                  className="px-5 py-2 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl font-bold text-xs shadow-md shadow-[#C82A2B]/20 cursor-pointer active:scale-95 transition-all"
                >
                  {isSavingTax ? 'Saving...' : 'Save Tax Slab'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Action Button */}
        <div className="flex justify-end gap-4 pt-6 border-t border-zinc-200">
          <Button
            type="submit"
            isLoading={isSaving}
            className="h-14 rounded-2xl px-12 font-black uppercase text-xs tracking-[0.25em] bg-[#C82A2B] hover:bg-[#A81D1E] text-white shadow-xl shadow-[#C82A2B]/25 flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Save size={16} />
            Save Profile
          </Button>
        </div>
      </form>
    </div>
  );
}
