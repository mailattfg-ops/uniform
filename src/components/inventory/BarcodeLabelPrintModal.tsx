'use client';

import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { X, Printer, Barcode } from 'lucide-react';

export interface BarcodeUnitLabel {
  id?: number | string;
  barcode_value: string;
  lump_no: string;
  batch_no: string;
  item_name: string;
  item_code?: string | null;
  item_type?: string;
  qty: number;
  uom: string;
  rack_slot?: string | null;
  branch_name?: string | null;
}

interface BarcodeLabelPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  labels: BarcodeUnitLabel[];
}

const SingleBarcodeSvg: React.FC<{ value: string }> = ({ value }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        width: 1.5,
        height: 42,
        displayValue: true,
        fontSize: 11,
        margin: 4,
      });
    } catch {
      /* ignore invalid char */
    }
  }, [value]);

  return <svg ref={svgRef} className="w-full max-w-[240px] h-auto mx-auto" />;
};

export const BarcodeLabelPrintModal: React.FC<BarcodeLabelPrintModalProps> = ({
  isOpen,
  onClose,
  title = 'Warehouse Stock Barcodes',
  labels,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-4 md:p-6 print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 my-4 overflow-hidden print:shadow-none print:border-none print:my-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-slate-900 text-white">
              <Barcode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500">
                {labels.length} unit sticker(s) ready to print &amp; stick on rolls, packets, or boxes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Labels
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible">
          {labels.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-10">No barcode labels to display.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-3 print:gap-3">
              {labels.map((lbl, idx) => (
                <div
                  key={`${lbl.barcode_value}-${idx}`}
                  className="p-3.5 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col justify-between gap-2 break-inside-avoid print:border-slate-800"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        {lbl.item_type || 'Stock'} {lbl.item_code ? `· ${lbl.item_code}` : ''}
                      </span>
                      {lbl.rack_slot && (
                        <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-red-50 text-[#C82A2B] border border-red-200">
                          {lbl.rack_slot}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-black text-slate-900 leading-snug line-clamp-2">
                      {lbl.item_name}
                    </p>
                  </div>

                  <SingleBarcodeSvg value={lbl.barcode_value || lbl.lump_no} />

                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 border-t border-slate-100 pt-1.5">
                    <span>
                      Unit: <strong className="text-slate-900">{lbl.lump_no}</strong>
                    </span>
                    <span>
                      Qty: <strong className="text-slate-900">{lbl.qty} {lbl.uom}</strong>
                    </span>
                  </div>
                  {lbl.branch_name && (
                    <div className="text-[9px] text-slate-400 truncate">
                      Branch: {lbl.branch_name}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
