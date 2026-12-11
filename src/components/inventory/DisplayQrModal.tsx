'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Printer, QrCode } from 'lucide-react';

export interface DisplayQrItem {
  itemType: 'fabric' | 'readymade' | 'accessory' | 'trim';
  id: string | number;
  name: string;
  code?: string | null;
  subtitle?: string | null;
}

interface DisplayQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: DisplayQrItem | null;
}

export const DisplayQrModal: React.FC<DisplayQrModalProps> = ({ isOpen, onClose, item }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const scanPath = item ? `/inventory/scan?type=${item.itemType}&id=${item.id}` : '';
  const fullUrl =
    typeof window !== 'undefined' && scanPath ? `${window.location.origin}${scanPath}` : scanPath;

  useEffect(() => {
    if (!isOpen || !fullUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(fullUrl, { width: 260, margin: 2 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [isOpen, fullUrl]);

  if (!isOpen || !item) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#C82A2B]" />
            <h3 className="text-base font-bold text-slate-900">Display Item QR Code</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-white w-full flex flex-col items-center space-y-3 print:border-slate-900">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700">
              Display {item.itemType} {item.code ? `· ${item.code}` : ''}
            </span>
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={item.name} className="w-48 h-48 object-contain" />
            ) : (
              <div className="w-48 h-48 bg-slate-100 rounded-xl flex items-center justify-center text-xs text-slate-400">
                Generating QR...
              </div>
            )}
            <div className="space-y-0.5">
              <p className="text-base font-black text-slate-900">{item.name}</p>
              {item.subtitle && <p className="text-xs text-slate-500">{item.subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full print:hidden">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Display QR
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
