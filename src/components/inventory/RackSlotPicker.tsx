'use client';

import React from 'react';

export interface RackSlotValue {
  rack_no: string;
  rack_section: string;
  rack_layer: string;
}

export function formatRackSlot(val?: Partial<RackSlotValue> | null): string {
  const rNo = parseInt(String(val?.rack_no || ''), 10);
  const rSec = String(val?.rack_section || '').trim().toUpperCase();
  const rLay = parseInt(String(val?.rack_layer || ''), 10);
  if (Number.isNaN(rNo) || rNo < 1 || !/^[A-Z]+$/.test(rSec) || ![1, 2, 3].includes(rLay)) {
    return '';
  }
  return `${rNo}${rSec}${rLay}`;
}

const SECTIONS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

interface RackSlotPickerProps {
  value: RackSlotValue;
  onChange: (next: RackSlotValue) => void;
  disabled?: boolean;
  compact?: boolean;
}

export const RackSlotPicker: React.FC<RackSlotPickerProps> = ({
  value,
  onChange,
  disabled = false,
  compact = false,
}) => {
  const slotCode = formatRackSlot(value);

  return (
    <div className="inline-flex items-center gap-1 flex-wrap">
      <input
        type="number"
        min={1}
        disabled={disabled}
        value={value.rack_no || ''}
        onKeyDown={(e) => {
          if (['-', 'e', 'E', '.'].includes(e.key)) e.preventDefault();
        }}
        onChange={(e) => onChange({ ...value, rack_no: e.target.value })}
        placeholder="Rack"
        title="Rack No (1, 2, 3...)"
        className={`${
          compact ? 'w-11 px-1 py-0.5 text-[11px]' : 'w-14 px-2 py-1.5 text-xs'
        } font-mono font-bold text-center border border-slate-200 rounded-lg bg-white`}
      />
      <select
        disabled={disabled}
        value={value.rack_section || ''}
        onChange={(e) => onChange({ ...value, rack_section: e.target.value })}
        title="Section (A, B, C...)"
        className={`${
          compact ? 'px-1 py-0.5 text-[11px]' : 'px-2 py-1.5 text-xs'
        } font-mono font-bold border border-slate-200 rounded-lg bg-white`}
      >
        <option value="">Sec</option>
        {SECTIONS.map((sec) => (
          <option key={sec} value={sec}>
            {sec}
          </option>
        ))}
      </select>
      <select
        disabled={disabled}
        value={value.rack_layer || ''}
        onChange={(e) => onChange({ ...value, rack_layer: e.target.value })}
        title="Layer (1=Top, 2=Mid, 3=Low)"
        className={`${
          compact ? 'px-1 py-0.5 text-[11px]' : 'px-2 py-1.5 text-xs'
        } font-semibold border border-slate-200 rounded-lg bg-white`}
      >
        <option value="">Layer</option>
        <option value="1">1 (Top)</option>
        <option value="2">2 (Mid)</option>
        <option value="3">3 (Low)</option>
      </select>
      {slotCode && (
        <span
          className={`${
            compact ? 'text-[10px] px-1.5 py-0.5' : 'text-xs px-2 py-1'
          } font-mono font-black rounded-md bg-indigo-100 text-indigo-800 border border-indigo-200`}
        >
          {slotCode}
        </span>
      )}
    </div>
  );
};
