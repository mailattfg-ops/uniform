'use client';

import React from 'react';
import { Building2 } from 'lucide-react';
import { Select } from '@/components/ui/Select';

export interface BranchOption {
  id: number;
  code: string;
  name: string;
  tier?: string;
}

interface BranchSelectorBarProps {
  branches: BranchOption[];
  selectedBranchId: string;
  onChange: (branchId: string) => void;
  lockedBranchName?: string | null;
  isLocked?: boolean;
  summaryLabel?: string;
}

export const BranchSelectorBar: React.FC<BranchSelectorBarProps> = ({
  branches,
  selectedBranchId,
  onChange,
  lockedBranchName,
  isLocked = false,
  summaryLabel,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200/80 shadow-xs">
      <div className="flex items-center gap-2.5">
        <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100">
          <Building2 className="w-4 h-4" />
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Inventory Branch Scope
          </p>
          {isLocked ? (
            <p className="text-sm font-bold text-slate-900">
              {lockedBranchName || 'Assigned Branch'}
            </p>
          ) : (
            <div className="min-w-[240px] mt-0.5">
              <Select
                value={selectedBranchId}
                onChange={(e) => onChange(e.target.value)}
              >
                <option value="all">All Branches (Consolidated)</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      </div>

      {summaryLabel && (
        <div className="text-xs font-semibold text-slate-600 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200">
          {summaryLabel}
        </div>
      )}
    </div>
  );
};
