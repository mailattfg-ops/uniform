'use client';

import React, { useState, useMemo } from 'react';
import { X, Mail, MessageCircle, HandHeart, Send, AlertTriangle } from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { Button } from '@/components/ui/Button';

export interface MessageModalProps {
  quote: any;
  /** final: BM-approved proposal (moves the quote to Pending Customer Approval); draft: watermarked NOT APPROVED copy */
  mode?: 'final' | 'draft';
  isOpen: boolean;
  onClose: () => void;
  onSent?: () => void;
  organizations?: any[];
  companySettings?: any;
}

export const MessageModal: React.FC<MessageModalProps> = ({
  quote,
  mode = 'final',
  isOpen,
  onClose,
  onSent,
  organizations = [],
}) => {
  const isDraft = mode === 'draft';
  const org = useMemo(() => {
    if (quote?.organizations) return quote.organizations;
    if (quote?.organization_id && Array.isArray(organizations)) {
      return organizations.find((o) => Number(o.id) === Number(quote.organization_id)) || null;
    }
    return null;
  }, [quote, organizations]);

  const [channel, setChannel] = useState<'email' | 'whatsapp' | 'manual'>('email');
  const [recipientEmail, setRecipientEmail] = useState<string>(org?.contact_email || org?.email || '');
  const [recipientPhone, setRecipientPhone] = useState<string>(org?.contact_phone || org?.phone || '');
  const [subject, setSubject] = useState<string>(
    isDraft
      ? `DRAFT (not approved) - Quotation #${quote?.quotation_no || ''}`
      : `Quotation Proposal #${quote?.quotation_no || ''}`
  );
  const [message, setMessage] = useState<string>(
    isDraft
      ? `Dear ${org?.name || 'Customer'},\n\nPlease find attached our draft quotation #${quote?.quotation_no || ''} (${quote?.title || ''}) for your review.\n\nBest regards,\nForma Apparels`
      : `Dear ${org?.name || 'Customer'},\n\nPlease find our official quotation proposal #${quote?.quotation_no || ''} (${quote?.title || ''}).\n\nBest regards,\nForma Apparels`
  );
  const [handoverNote, setHandoverNote] = useState<string>('');
  const [sending, setSending] = useState(false);

  if (!isOpen || !quote) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    const toastId = toast.loading(isDraft ? 'Sending draft proposal...' : 'Sending proposal...');
    try {
      if (channel === 'email') {
        if (!recipientEmail.trim()) {
          toast.error('Recipient email is required', { id: toastId });
          setSending(false);
          return;
        }
        await api.post(`/quotations/${quote.id}/send-proposal`, {
          to: recipientEmail.trim(),
          subject: subject.trim(),
          message: message.trim(),
          draft: isDraft,
        });
        toast.success(isDraft ? 'Draft proposal emailed' : 'Proposal emailed to customer', { id: toastId });
      } else {
        if (channel === 'whatsapp') {
          const cleanPhone = recipientPhone.replace(/[^0-9]/g, '');
          const waText = encodeURIComponent(message.trim());
          const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${waText}` : `https://wa.me/?text=${waText}`;
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }
        await api.put(`/quotations/${quote.id}/mark-sent`, {
          channel,
          draft: isDraft,
          note: handoverNote.trim() || undefined,
        });
        toast.success(
          channel === 'manual' ? 'Marked as handed to customer' : 'Marked as sent via WhatsApp',
          { id: toastId }
        );
      }
      onSent?.();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to send proposal', { id: toastId });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden">
        <div className="px-6 py-4 bg-zinc-950 text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider">
              {isDraft ? 'Send Draft Copy' : 'Send Official Proposal'} · {quote.quotation_no}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">{org?.name || quote.title || 'Customer'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSend} className="p-6 space-y-4">
          {isDraft && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
              <span>
                This quote is not yet approved by the BM ({quote.status || 'Draft'}). The customer&apos;s copy will carry a <strong>NOT APPROVED</strong> watermark, and the status will not change.
              </span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'email', label: 'Email', icon: Mail },
              { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
              { id: 'manual', label: 'Hand Over', icon: HandHeart },
            ].map((c) => {
              const Icon = c.icon;
              const active = channel === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChannel(c.id as any)}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  <Icon size={14} />
                  {c.label}
                </button>
              );
            })}
          </div>

          {channel === 'email' && (
            <>
              <div>
                <label className="block text-xs font-bold text-zinc-600 mb-1">Recipient Email</label>
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm focus:outline-hidden focus:border-[#C82A2B]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-600 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm focus:outline-hidden focus:border-[#C82A2B]"
                />
              </div>
            </>
          )}

          {channel === 'whatsapp' && (
            <div>
              <label className="block text-xs font-bold text-zinc-600 mb-1">WhatsApp Number</label>
              <input
                type="text"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm focus:outline-hidden focus:border-[#C82A2B]"
              />
            </div>
          )}

          {channel !== 'manual' ? (
            <div>
              <label className="block text-xs font-bold text-zinc-600 mb-1">Message</label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm focus:outline-hidden focus:border-[#C82A2B]"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-zinc-600 mb-1">Handover Note (Optional)</label>
              <textarea
                rows={3}
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                placeholder="e.g., Printed & handed over in person"
                className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm focus:outline-hidden focus:border-[#C82A2B]"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={sending}
              className="rounded-xl text-xs bg-[#C82A2B] hover:bg-[#A81D1E] text-white flex items-center gap-1.5"
            >
              <Send size={14} />
              {sending ? 'Sending...' : channel === 'manual' ? 'Mark as Handed Over' : 'Send Proposal'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default MessageModal;
