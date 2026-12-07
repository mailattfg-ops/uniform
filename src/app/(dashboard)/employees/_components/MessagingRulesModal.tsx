'use client';

import React, { useState, useEffect } from 'react';
import { X, MessageSquare, Shield, Check, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';

export type MessagingScope =
  | 'all'
  | 'own_branch'
  | 'own_branch_and_admins'
  | 'own_branch_and_seniors'
  | 'seniors_and_admins'
  | 'custom'
  | 'none';

export const MESSAGING_SCOPE_OPTIONS: Array<{
  value: MessagingScope;
  label: string;
  description: string;
}> = [
  {
    value: 'all',
    label: 'All Internal Staff',
    description: 'Can message HQ, Factory, and all Branch staff.',
  },
  {
    value: 'own_branch',
    label: 'Own Branch Only',
    description: 'Restricted to staff assigned to their own branch.',
  },
  {
    value: 'own_branch_and_admins',
    label: 'Own Branch + Admins Only',
    description: 'Can message their own branch staff and Admins / Super Admins.',
  },
  {
    value: 'own_branch_and_seniors',
    label: 'Own Branch + Senior Managers & Admins',
    description: 'Can message own branch staff plus Senior Managers, Dept Heads & Admins.',
  },
  {
    value: 'seniors_and_admins',
    label: 'Senior Managers & Admins Only',
    description: 'Can message only Senior Managers, Corporate Heads & Admins.',
  },
  {
    value: 'custom',
    label: 'Custom Allowlist',
    description: 'Allow specific Branches, Roles, or individual Staff members.',
  },
  {
    value: 'none',
    label: 'No Outgoing Messages',
    description: 'Receive-only; cannot initiate direct messages.',
  },
];

const DEFAULT_STAFF_ROLES = [
  'Admin',
  'Branch Manager',
  'Branch Staff',
  'Factory PO Handler',
  'Factory Production Staff',
  'Marketing Executive',
  'Inventory Manager',
  'Corporate Approver',
];

export interface MessagingRuleTarget {
  id: number | string;
  name?: string;
  full_name?: string;
  role?: string;
  designation?: string;
  messaging_scope?: string;
  messaging_allowed_roles?: string[];
  messaging_allowed_branches?: Array<string | number>;
  messaging_allowed_users?: string[];
}

interface MessagingRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  targetType: 'employee' | 'branch_user';
  target: MessagingRuleTarget | null;
  branches: Array<{ id: number | string; name: string; code?: string }>;
}

export const MessagingRulesModal: React.FC<MessagingRulesModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  targetType,
  target,
  branches,
}) => {
  const [scope, setScope] = useState<MessagingScope>('all');
  const [allowedRoles, setAllowedRoles] = useState<string[]>([]);
  const [allowedBranches, setAllowedBranches] = useState<string[]>([]);
  const [allowedUsers, setAllowedUsers] = useState<string[]>([]);
  const [staffOptions, setStaffOptions] = useState<Array<{ id: string; name: string; designation: string; branch_name?: string | null }>>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !target) return;
    setScope((target.messaging_scope as MessagingScope) || 'all');
    setAllowedRoles(Array.isArray(target.messaging_allowed_roles) ? target.messaging_allowed_roles : []);
    setAllowedBranches(
      Array.isArray(target.messaging_allowed_branches)
        ? target.messaging_allowed_branches.map(String)
        : []
    );
    setAllowedUsers(Array.isArray(target.messaging_allowed_users) ? target.messaging_allowed_users.map(String) : []);
  }, [isOpen, target]);

  useEffect(() => {
    if (!isOpen || scope !== 'custom' || staffOptions.length > 0) return;
    api
      .get('/notifications/recipients')
      .then((res) => {
        setStaffOptions(res.data?.recipients || []);
      })
      .catch(() => {});
  }, [isOpen, scope, staffOptions.length]);

  if (!isOpen || !target) return null;

  const displayName = target.full_name || target.name || 'Staff Member';
  const displayRole = target.designation || target.role || 'Staff';

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, val: string) => {
    setList((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const endpoint =
        targetType === 'branch_user'
          ? `/branches/users/${target.id}/messaging-rules`
          : `/employees/${target.id}/messaging-rules`;

      await api.put(endpoint, {
        messaging_scope: scope,
        messaging_allowed_roles: scope === 'custom' ? allowedRoles : [],
        messaging_allowed_branches: scope === 'custom' ? allowedBranches : [],
        messaging_allowed_users: scope === 'custom' ? allowedUsers : [],
      });
      toast.success(`Messaging rules updated for ${displayName}`);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save messaging rules');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#fdfbf7] border-b border-zinc-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center">
              <MessageSquare size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-zinc-900">Messaging Rules</h3>
              <p className="text-xs font-semibold text-zinc-500">
                {displayName} • <span className="text-[#9E1B1D]">{displayRole}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
              <Shield size={13} className="text-[#C82A2B]" />
              Who can this staff member message?
            </label>
            <div className="space-y-2">
              {MESSAGING_SCOPE_OPTIONS.map((opt) => {
                const selected = scope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setScope(opt.value)}
                    className={`w-full text-left p-3 rounded-2xl border transition-all flex items-start gap-3 cursor-pointer ${
                      selected
                        ? 'bg-[#FFF1F1]/70 border-[#C82A2B] shadow-xs'
                        : 'bg-white border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        selected ? 'bg-[#C82A2B] border-[#C82A2B] text-white' : 'border-zinc-300 bg-white'
                      }`}
                    >
                      {selected && <Check size={10} strokeWidth={3} />}
                    </div>
                    <div>
                      <p className="text-xs font-black text-zinc-900">{opt.label}</p>
                      <p className="text-[11px] font-medium text-zinc-500 mt-0.5">{opt.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {scope === 'custom' && (
            <div className="space-y-4 p-4 rounded-2xl bg-zinc-50 border border-zinc-200">
              {/* Allowed Branches */}
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-2">
                  Allowed Branches
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {branches.map((b) => {
                    const active = allowedBranches.includes(String(b.id));
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => toggleItem(allowedBranches, setAllowedBranches, String(b.id))}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                            : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300'
                        }`}
                      >
                        {b.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Allowed Roles */}
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-2">
                  Allowed Roles
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_STAFF_ROLES.map((r) => {
                    const active = allowedRoles.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleItem(allowedRoles, setAllowedRoles, r)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300'
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Allowed Specific Staff */}
              {staffOptions.length > 0 && (
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-2">
                    Specific Staff Members
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1 bg-white p-2 rounded-xl border border-zinc-200">
                    {staffOptions.map((s) => {
                      const active = allowedUsers.includes(String(s.id));
                      return (
                        <label
                          key={s.id}
                          className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-zinc-50 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleItem(allowedUsers, setAllowedUsers, String(s.id))}
                            className="accent-[#C82A2B]"
                          />
                          <span className="font-bold text-zinc-800">{s.name}</span>
                          <span className="text-[10px] text-zinc-400">
                            {s.designation}
                            {s.branch_name ? ` (${s.branch_name})` : ''}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSaving && <Loader2 size={14} className="animate-spin" />}
              Save Rules
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
