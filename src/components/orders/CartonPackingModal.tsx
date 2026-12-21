'use client';

import React, { useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { Package, Printer, Users, CheckCircle2, X, RefreshCw } from 'lucide-react';

export interface PackingPacket {
  packet_no: number;
  recipient_name: string;
  department?: string;
  set_summary: string;
}

export interface PackingCarton {
  carton_no: number;
  box_label: string;
  packets: PackingPacket[];
}

export interface PackingManifest {
  packets_per_carton: number;
  total_packets: number;
  total_cartons: number;
  set_summary: string;
  cartons: PackingCarton[];
}

interface CartonPackingModalProps {
  orderId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (manifest: PackingManifest) => void;
}

function buildBlueprintSummary(bp: any): string {
  const comps: any[] = Array.isArray(bp?.components) ? bp.components : [];
  const setsPerMember = Math.max(1, Number(bp?.sets_per_member) || 1);
  if (comps.length === 0) return bp?.draft_name || 'Set Fabric Kit';
  const parts = comps.map((c: any) => {
    const pcs = Math.max(1, Number(c.pieces_per_set) || 1) * setsPerMember;
    const totalM = (pcs * (Number(c.meters_per_piece) || 0)).toFixed(2);
    return `${pcs}× ${c.product_name || c.art_number || 'Item'} (${totalM}m)`;
  });
  const prefix = bp?.gender && bp.gender !== 'All' ? `[${bp.gender}] ` : '';
  return `${prefix}${parts.join(' + ')}`;
}

function extractBlueprintsFromItems(items: any[]): any[] {
  const list: any[] = [];
  for (const it of items || []) {
    if (Array.isArray(it.size_breakdown?.set_fabric_blueprints)) {
      list.push(...it.size_breakdown.set_fabric_blueprints);
    }
  }
  return list;
}

function matchBlueprintForMember(member: any, blueprints: any[]): any | null {
  if (!member || blueprints.length === 0) return blueprints[0] || null;
  const memGender = String(member.gender || '').trim().toLowerCase();
  const normalizedGender =
    memGender === 'male' || memGender === 'm' || memGender === 'boy' || memGender === 'boys'
      ? 'male'
      : memGender === 'female' || memGender === 'f' || memGender === 'girl' || memGender === 'girls'
        ? 'female'
        : 'all';

  const deptMatches = blueprints.filter(
    (bp) => !bp.department_id || String(bp.department_id) === String(member.department_id || '')
  );
  const pool = deptMatches.length > 0 ? deptMatches : blueprints;
  const exactGender = pool.find((bp) => String(bp.gender || 'All').toLowerCase() === normalizedGender);
  return exactGender || pool.find((bp) => String(bp.gender || 'All').toLowerCase() === 'all') || pool[0];
}

function buildSetSummaryFromItems(items: any[]): { totalSets: number; summary: string; blueprints: any[] } {
  const blueprints = extractBlueprintsFromItems(items);
  if (blueprints.length > 0) {
    const totalPeople = blueprints.reduce((sum, bp) => sum + Math.max(1, parseInt(bp.members_count || 1, 10) || 1), 0);
    const summary = blueprints.map((bp) => buildBlueprintSummary(bp)).join(' | ');
    return { totalSets: Math.max(1, totalPeople), summary, blueprints };
  }

  const setFabricItems = (items || []).filter(
    (it) => it.size_breakdown?.is_set_fabric || it.size_breakdown?.item_kind === 'SET_FABRIC'
  );

  if (setFabricItems.length > 0) {
    let totalSets = 0;
    const parts: string[] = [];
    for (const it of setFabricItems) {
      const qty = Math.max(1, parseInt(it.quantity || 1, 10) || 1);
      totalSets += qty;
      const sf = it.size_breakdown?.set_fabric;
      const comps: any[] = Array.isArray(sf?.components) ? sf.components : [];
      if (comps.length > 0) {
        const compDesc = comps
          .map((c: any) => {
            const pcs = Math.max(1, Number(c.pieces_per_set) || 1);
            const perSetM = (pcs * (Number(c.meters_per_piece) || 0)).toFixed(2);
            return `${pcs}× ${c.product_name || c.art_number || 'Item'} (${perSetM}m)`;
          })
          .join(' + ');
        parts.push(compDesc);
      } else {
        parts.push(it.size_breakdown?.product_name || it.manual_item_name || 'Set Fabric');
      }
    }
    return { totalSets: Math.max(1, totalSets), summary: parts.join(' | '), blueprints: [] };
  }

  // Fallback for general uniform orders
  const totalQty = (items || []).reduce((sum, it) => sum + (parseInt(it.quantity || 1, 10) || 1), 0);
  const summary = (items || [])
    .map((it) => it.product_name || it.size_breakdown?.product_name || it.manual_item_name || 'Item')
    .slice(0, 4)
    .join(' + ');
  return { totalSets: Math.max(1, totalQty || 1), summary: summary || 'Uniform Set', blueprints: [] };
}

function generateCartonsList(
  totalPackets: number,
  packetsPerCarton: number,
  setSummary: string,
  members: any[] = [],
  useMembers: boolean = false,
  blueprints: any[] = []
): PackingCarton[] {
  const safeTotal = Math.max(1, totalPackets);
  const safePerBox = Math.max(1, packetsPerCarton);
  const cartons: PackingCarton[] = [];

  for (let start = 0; start < safeTotal; start += safePerBox) {
    const cartonNo = cartons.length + 1;
    const end = Math.min(safeTotal, start + safePerBox);
    const packets: PackingPacket[] = [];
    for (let p = start; p < end; p++) {
      const member = useMembers ? members[p] : null;
      const matchedBp = member && blueprints.length > 0 ? matchBlueprintForMember(member, blueprints) : null;
      packets.push({
        packet_no: p + 1,
        recipient_name: member?.full_name || `Person #${p + 1}`,
        department: member?.department || matchedBp?.department_name || undefined,
        set_summary: matchedBp ? buildBlueprintSummary(matchedBp) : setSummary,
      });
    }
    cartons.push({
      carton_no: cartonNo,
      box_label: `Carton #${cartonNo} (Packets ${start + 1}–${end})`,
      packets,
    });
  }
  return cartons;
}

export default function CartonPackingModal({
  orderId,
  isOpen,
  onClose,
  onSaved,
}: CartonPackingModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [orderInfo, setOrderInfo] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [packetsPerCarton, setPacketsPerCarton] = useState(20);
  const [totalPackets, setTotalPackets] = useState(1);
  const [setSummary, setSetSummary] = useState('');
  const [cartons, setCartons] = useState<PackingCarton[]>([]);
  const [useMemberNames, setUseMemberNames] = useState(true);

  useEffect(() => {
    if (!isOpen || !orderId) return;
    setLoading(true);
    api
      .get(`/orders/${orderId}/packing-manifest`)
      .then((res) => {
        const d = res.data;
        setOrderInfo(d);
        const mems = Array.isArray(d.members) ? d.members : [];
        setMembers(mems);

        const derived = buildSetSummaryFromItems(d.items || []);
        if (d.packing_manifest && Array.isArray(d.packing_manifest.cartons) && d.packing_manifest.cartons.length > 0) {
          setPacketsPerCarton(d.packing_manifest.packets_per_carton || 20);
          setTotalPackets(d.packing_manifest.total_packets || derived.totalSets);
          setSetSummary(d.packing_manifest.set_summary || derived.summary);
          setCartons(d.packing_manifest.cartons);
        } else {
          const defaultPerBox = Math.min(20, Math.max(1, derived.totalSets));
          setPacketsPerCarton(defaultPerBox);
          setTotalPackets(derived.totalSets);
          setSetSummary(derived.summary);
          setCartons(
            generateCartonsList(derived.totalSets, defaultPerBox, derived.summary, mems, mems.length > 0, derived.blueprints)
          );
        }
      })
      .catch((err) => {
        toast.error(err?.response?.data?.error || 'Failed to load packing manifest');
      })
      .finally(() => setLoading(false));
  }, [isOpen, orderId]);

  const totalCartons = cartons.length;

  const isSetFabricOnly = useMemo(() => {
    const items = orderInfo?.items || [];
    return (
      items.length > 0 &&
      items.every(
        (it: any) =>
          it.size_breakdown?.is_set_fabric ||
          it.size_breakdown?.item_kind === 'SET_FABRIC' ||
          (Array.isArray(it.size_breakdown?.set_fabric_blueprints) && it.size_breakdown.set_fabric_blueprints.length > 0)
      )
    );
  }, [orderInfo]);

  if (!isOpen || !orderId) return null;

  const handleRegenerate = (withMembers = useMemberNames) => {
    const blueprints = extractBlueprintsFromItems(orderInfo?.items || []);
    setCartons(generateCartonsList(totalPackets, packetsPerCarton, setSummary, members, withMembers, blueprints));
  };

  const handlePacketNameChange = (cIdx: number, pIdx: number, val: string) => {
    setCartons((prev) =>
      prev.map((c, ci) =>
        ci === cIdx
          ? {
              ...c,
              packets: c.packets.map((p, pi) => (pi === pIdx ? { ...p, recipient_name: val } : p)),
            }
          : c
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    const loadingToast = toast.loading('Saving carton & per-person packet manifest...');
    try {
      const manifest: PackingManifest = {
        packets_per_carton: packetsPerCarton,
        total_packets: cartons.reduce((sum, c) => sum + c.packets.length, 0),
        total_cartons: cartons.length,
        set_summary: setSummary,
        cartons,
      };
      await api.put(`/orders/${orderId}/packing-manifest`, {
        packing_manifest: manifest,
        packing_status: 'Packed',
        mark_ready_for_dispatch: isSetFabricOnly,
      });
      toast.success('Carton & packet packing manifest saved!', { id: loadingToast });
      onSaved?.(manifest);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save packing manifest', { id: loadingToast });
    } finally {
      setSaving(false);
    }
  };

  const handlePrintSlip = () => {
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) return;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Carton & Packet Packing Slip — ${orderInfo?.order_no || ''}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #111827; font-size: 12px; }
            h1 { margin: 0 0 4px; font-size: 18px; }
            .meta { color: #4b5563; margin-bottom: 16px; font-size: 11px; }
            .carton { border: 1px solid #d1d5db; border-radius: 10px; margin-bottom: 16px; page-break-inside: avoid; overflow: hidden; }
            .carton-hd { background: #f3f4f6; padding: 8px 12px; font-weight: bold; display: flex; justify-content: space-between; border-bottom: 1px solid #d1d5db; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border-bottom: 1px solid #e5e7eb; padding: 6px 10px; text-align: left; font-size: 11px; }
            th { background: #fafafa; font-size: 10px; text-transform: uppercase; color: #6b7280; }
          </style>
        </head>
        <body>
          <h1>Carton &amp; Per-Person Packet Packing Slip</h1>
          <div class="meta">
            <strong>Sales Order:</strong> ${orderInfo?.order_no || ''} &nbsp;|&nbsp;
            <strong>Customer:</strong> ${orderInfo?.organization_name || '—'} &nbsp;|&nbsp;
            <strong>Total Cartons:</strong> ${cartons.length} &nbsp;|&nbsp;
            <strong>Total Packets:</strong> ${cartons.reduce((s, c) => s + c.packets.length, 0)}
          </div>
          ${cartons
            .map(
              (c) => `
            <div class="carton">
              <div class="carton-hd">
                <span>${c.box_label}</span>
                <span>${c.packets.length} Packet(s)</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th style="width: 70px;">Packet #</th>
                    <th style="width: 190px;">Person / Recipient</th>
                    <th style="width: 140px;">Department</th>
                    <th>Packet Contents (1 Uniform Set)</th>
                  </tr>
                </thead>
                <tbody>
                  ${c.packets
                    .map(
                      (p) => `
                    <tr>
                      <td><strong>#${p.packet_no}</strong></td>
                      <td>${p.recipient_name}</td>
                      <td>${p.department || '—'}</td>
                      <td>${p.set_summary}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
            )
            .join('')}
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `;
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-zinc-200 overflow-hidden">
        <div className="p-5 px-6 border-b border-zinc-100 bg-[#fdfbf7] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C82A2B]/15 text-[#C82A2B] flex items-center justify-center">
              <Package size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-zinc-900">
                Carton &amp; Per-Person Packet Packing — {orderInfo?.order_no || `Order #${orderId}`}
              </h3>
              <p className="text-[11px] font-semibold text-zinc-500">
                {orderInfo?.organization_name || 'Customer'} · 1 uniform set per person packet, grouped into carton boxes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border border-zinc-200 text-zinc-400 hover:text-zinc-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs font-bold text-zinc-400">
            Loading packing manifest...
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Controls */}
            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                  Total Person Packets
                </label>
                <input
                  type="number"
                  min="1"
                  value={totalPackets}
                  onChange={(e) => setTotalPackets(Math.max(1, parseInt(e.target.value || '1', 10) || 1))}
                  className="w-full px-3 py-2 text-xs font-black font-mono bg-white border border-zinc-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                  Packets per Carton Box
                </label>
                <input
                  type="number"
                  min="1"
                  value={packetsPerCarton}
                  onChange={(e) => setPacketsPerCarton(Math.max(1, parseInt(e.target.value || '1', 10) || 1))}
                  className="w-full px-3 py-2 text-xs font-black font-mono bg-white border border-zinc-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-6 flex items-center justify-end gap-2 flex-wrap">
                {members.length > 0 && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-700 cursor-pointer mr-2">
                    <input
                      type="checkbox"
                      checked={useMemberNames}
                      onChange={(e) => setUseMemberNames(e.target.checked)}
                      className="rounded border-zinc-300 text-[#C82A2B]"
                    />
                    <Users size={13} className="text-[#C82A2B]" />
                    <span>Use Member Names ({members.length})</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => handleRegenerate(useMemberNames)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={12} />
                  Generate {Math.ceil(totalPackets / Math.max(1, packetsPerCarton))} Carton(s)
                </button>
              </div>
              <div className="sm:col-span-12 pt-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Per-Person Packet Kit: </span>
                <span className="text-xs font-bold text-zinc-800">{setSummary}</span>
              </div>
            </div>

            {/* Carton List */}
            <div className="space-y-3">
              {cartons.map((carton, cIdx) => (
                <div key={carton.carton_no} className="rounded-2xl border border-zinc-200 overflow-hidden bg-white">
                  <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
                    <span className="text-xs font-black text-zinc-900">{carton.box_label}</span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {carton.packets.length} Packet{carton.packets.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="divide-y divide-zinc-100 max-h-52 overflow-y-auto">
                    {carton.packets.map((pkt, pIdx) => (
                      <div key={pkt.packet_no} className="px-4 py-2 flex items-center gap-3 text-xs">
                        <span className="font-mono font-black text-[#C82A2B] w-14 shrink-0">
                          PKT #{pkt.packet_no}
                        </span>
                        <input
                          type="text"
                          value={pkt.recipient_name}
                          onChange={(e) => handlePacketNameChange(cIdx, pIdx, e.target.value)}
                          className="w-44 px-2 py-1 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-[#C82A2B]"
                        />
                        {pkt.department && (
                          <span className="text-[10px] font-bold text-zinc-500 px-2 py-0.5 bg-zinc-100 rounded-md shrink-0">
                            {pkt.department}
                          </span>
                        )}
                        <span className="text-[11px] text-zinc-600 truncate flex-1">{pkt.set_summary}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-4 px-6 border-t border-zinc-100 bg-zinc-50 flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-zinc-500">
            Summary: <strong className="text-zinc-900">{totalCartons} Carton Box(es)</strong> ·{' '}
            <strong className="text-zinc-900">{cartons.reduce((s, c) => s + c.packets.length, 0)} Person Packet(s)</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handlePrintSlip}
              disabled={loading || cartons.length === 0}
              className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-200 text-xs font-black uppercase tracking-wider text-zinc-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={13} />
              Print Packing Slip
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading || saving || cartons.length === 0}
              className="px-5 py-2 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 size={13} />
              {saving ? 'Saving...' : 'Save Packing'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
