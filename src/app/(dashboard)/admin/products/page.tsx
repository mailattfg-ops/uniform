'use client';
import { Select } from '@/components/ui/Select';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { DataTable, Column, SortInfo } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { PageActionsMenu } from '@/components/ui/PageActionsMenu';
import { Plus, Edit2, Trash2, Box, Tag, Camera, ChevronDown, ChevronLeft, ChevronRight, Maximize2, Copy, Check, Layers, FolderTree, Bookmark, Sparkles, X, AlertTriangle, CheckCircle2, Info, ExternalLink, Scissors, FileText, MoreHorizontal, Ruler, RotateCcw, QrCode } from 'lucide-react';
import { DisplayQrModal, DisplayQrItem } from '@/components/inventory/DisplayQrModal';
import { DynamicForm, FormField } from '@/components/ui/DynamicForm';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { splitSpecificationLines, formatSpecificationDisplay, formatDate } from '@/lib/formatters';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { ZoomableImageLightbox, parseImageGallery } from '@/components/ui/ZoomableImageLightbox';
import { useItemPermissions } from '@/hooks/useItemPermissions';
import { getGarmentDimensions, normalizeSize } from '@/lib/sizing';
import { HsnInputField } from '@/components/ui/HsnSelectorModal';

interface RemarkEntry {
  title: string;
  text?: string;
  changes: string;
  added: string;
  removed: string;
  images: string[];
}

export interface AttachmentFabricEntry {
  id: string;
  role?: string;
  fabric_id?: string;
  meters: string;
}

export interface TrimEntry {
  id: string;
  category?: string;
  trim_id?: string;
  count: string;
  uom: string;
  name?: string;
}

interface Product {
  id: number;
  name: string;
  art_number: string;
  design_number?: string | null;
  hsn_code?: string;
  gender: string;
  category: string;
  description?: string | null;
  measurements: string[];
  materials: string;
  images?: string[];
  sam_value?: number | null;
  retail_sam_value?: number | null;
  entry_methods?: string[];
  size_chart_id?: string;
  item_id?: number | string | null;
  specification_id?: number | string | null;
  product_type_id?: number | string;
  product_types?: { id: number; name: string };
  main_fabric?: number | null;
  attachment_fabric1?: number | null;
  attachment_fabric2?: number | null;
  main_fabric_id?: string | number | null;
  button_id?: string | null;
  thread_id?: string | null;
  button_count?: number | null;
  thread_count?: number | null;
  attachment_fabrics?: AttachmentFabricEntry[] | null;
  trims?: TrimEntry[] | null;
  created_at: string;
  base_size?: string | null;
  fit?: string | null;
  allowance?: string | number | null;
  other_sizes?: string | null;
  other_fits?: string | null;
  measurement_type?: string | null;
  class_fabric_consumption?: Record<string, Record<string, string>> | null;
  remarks?: RemarkEntry[] | null;
}

export const getProductDisplayName = (
  p: { name?: string; art_number?: string; gender?: string; item_id?: any; specification_id?: any } | null | undefined,
  dressesList?: any[],
  gendersList?: any[]
): string => {
  if (!p) return '';

  // Only in-house manufactured readymades use the [Gender] [Item] [Specification] naming rule
  const rawArt = (p.art_number || '').toUpperCase();
  const accPrefixes = ['TIE-', 'BLT-', 'SCK-', 'BDG-', 'CAP-', 'SCF-', 'EPL-', 'LNY-', 'BOW-', 'PKS-', 'CRST-', 'ACC-'];
  if (
    accPrefixes.some(pref => rawArt.startsWith(pref)) ||
    (p as any).category === 'accessories' ||
    (p as any).category === 'trade_readymade' ||
    (p as any).category === 'readymade_trade'
  ) {
    return p.name || '';
  }

  const art = p.art_number || '';
  if (art && art.includes('-')) {
    const parts = art.split('-');
    if (parts.length >= 2) {
      const rawItem = parts[0];
      const middle = parts[1];

      let itemCode = rawItem;
      let specCode = '';
      const match = rawItem.match(/^([0-9a-zA-Z]+?)([A-Za-z])$/);
      if (match) {
        itemCode = match[1];
        specCode = match[2].toUpperCase();
      }

      const genderCode = middle.length >= 1 ? middle.slice(0, 1) : '';

      const matchedItem = (dressesList || []).find((d: any) => d.code === itemCode || String(d.id) === String(p.item_id));
      const matchedSpec = (matchedItem?.art_item_specifications || []).find((s: any) => s.code === specCode || String(s.id) === String(p.specification_id));
      const matchedGender = (gendersList || []).find((g: any) => g.code === genderCode);

      let itemName = matchedItem?.name || '';
      if (!itemName) {
        if (itemCode === '1') itemName = 'Shirt';
        else if (itemCode === '2') itemName = 'Trouser';
        else if (itemCode === '3') itemName = 'Blazer';
        else if (itemCode === '4') itemName = 'T-Shirt';
        else if (itemCode === '5') itemName = 'Skirt';
      }

      let specName = matchedSpec?.name || '';
      if (!specName) {
        if (specCode === 'A') {
          if (itemCode === '1') specName = 'Half Sleeve';
          else if (itemCode === '2') specName = 'Full Length Pleated';
          else if (itemCode === '3') specName = 'Single Breasted';
        } else if (specCode === 'B') {
          if (itemCode === '1') specName = 'Full Sleeve';
          else if (itemCode === '2') specName = 'Flat Front';
          else if (itemCode === '3') specName = 'Double Breasted';
        } else if (specCode === 'C') {
          if (itemCode === '1') specName = 'Sleeveless';
          else if (itemCode === '2') specName = 'Shorts';
        }
      }

      let genderName = p.gender || '';
      if (!genderName) {
        if (genderCode === '1') genderName = 'Male';
        else if (genderCode === '2') genderName = 'Female';
        else if (genderCode === '3') genderName = 'Boys';
        else if (genderCode === '4') genderName = 'Girls';
      } else {
        genderName = genderName.charAt(0).toUpperCase() + genderName.slice(1).toLowerCase();
      }

      const cleanItem = itemName ? (itemName.charAt(0).toUpperCase() + itemName.slice(1).toLowerCase()) : '';
      const cleanSpec = specName ? specName.trim() : '';
      const cleanGender = genderName ? genderName.trim() : '';

      const composed = [cleanGender, cleanItem, cleanSpec].filter(Boolean).join(' ');
      if (composed) return composed;
    }
  }

  return p.name || '';
};

export const getItemSpecDisplayName = (
  p: { art_number?: string; item_id?: any; specification_id?: any } | null | undefined,
  dressesList?: any[]
): { code: string; name: string } | null => {
  if (!p) return null;
  const art = p.art_number || '';
  if (art && art.includes('-')) {
    const parts = art.split('-');
    if (parts.length >= 2) {
      const rawItem = parts[0];
      let itemCode = rawItem;
      let specCode = '';
      const match = rawItem.match(/^([0-9a-zA-Z]+?)([A-Za-z])$/);
      if (match) {
        itemCode = match[1];
        specCode = match[2].toUpperCase();
      }

      const matchedItem = (dressesList || []).find((d: any) => d.code === itemCode || String(d.id) === String(p.item_id));
      const matchedSpec = (matchedItem?.art_item_specifications || []).find((s: any) => s.code === specCode || String(s.id) === String(p.specification_id));

      let specName = matchedSpec?.name || '';
      if (!specName) {
        if (specCode === 'A') {
          if (itemCode === '1') specName = 'Half Sleeve';
          else if (itemCode === '2') specName = 'Full Length Pleated';
          else if (itemCode === '3') specName = 'Single Breasted';
        } else if (specCode === 'B') {
          if (itemCode === '1') specName = 'Full Sleeve';
          else if (itemCode === '2') specName = 'Flat Front';
          else if (itemCode === '3') specName = 'Double Breasted';
        } else if (specCode === 'C') {
          if (itemCode === '1') specName = 'Sleeveless';
          else if (itemCode === '2') specName = 'Shorts';
        }
      }

      if (specCode || specName) {
        return {
          code: specCode,
          name: specName || `Specification ${specCode}`
        };
      }
    }
  }
  return null;
};


const parseArtNumber = (artNumber: string, dresses: any[] = [], genders: any[] = [], patterns: any[] = []) => {
  if (!artNumber) return { itemCode: '', specCode: '', dressCode: '', genderCode: '', patternCode: '', fitCode: '', allowance: '' };

  const parts = artNumber.split('-');

  // Standard format: [item][specification]-[gender][pattern]-[fit][allowance] (e.g. 1A-3053-R2 or 4J-1012-R2)
  if (parts.length === 3) {
    const [rawItem, middle, lastPart] = parts;
    let fitCode = '';
    let allowance = '';
    const fitMatch = lastPart.match(/^([A-Za-z]+)(.*)$/);
    if (fitMatch && isNaN(Number(lastPart))) {
      fitCode = fitMatch[1].toUpperCase();
      allowance = fitMatch[2] ? fitMatch[2].trim() : '';
    }

    let genderCode = '';
    let patternCode = '';
    if (middle.length >= 2) {
      genderCode = middle.slice(0, 1);
      patternCode = middle.slice(1);
    } else {
      genderCode = middle;
    }

    // Split rawItem into item and specification (e.g. "1A" -> item "1", spec "A")
    let itemCode = rawItem;
    let specCode = '';

    const exactMatch = (dresses || []).find(d => d.code === rawItem);
    if (exactMatch) {
      itemCode = exactMatch.code;
    } else {
      const matchingDress = (dresses || []).filter(d => rawItem.startsWith(d.code)).sort((a, b) => b.code.length - a.code.length)[0];
      if (matchingDress) {
        itemCode = matchingDress.code;
        specCode = rawItem.slice(matchingDress.code.length);
      } else {
        const match = rawItem.match(/^([0-9a-zA-Z]+?)(.+)$/);
        if (match) {
          itemCode = match[1];
          specCode = match[2];
        }
      }
    }

    return { itemCode, specCode, dressCode: itemCode, genderCode, patternCode, fitCode, allowance };
  }

  // Fallback for 2-part legacy format
  if (parts.length === 2) {
    const isFirstDress = dresses.some(d => d.code === parts[0]);
    if (isFirstDress) {
      const dressCode = parts[0];
      const rest = parts[1]; // e.g. "1012"
      for (const g of genders) {
        if (rest.startsWith(g.code)) {
          const remainder = rest.slice(g.code.length);
          return { itemCode: dressCode, specCode: '', dressCode, genderCode: g.code, patternCode: remainder, fitCode: '', allowance: '' };
        }
      }
    }

    const genderCode = parts[0];
    const rest = parts[1]; // e.g. "4J012"
    for (const dress of dresses) {
      if (rest.startsWith(dress.code)) {
        const remainder = rest.slice(dress.code.length);
        return { itemCode: dress.code, specCode: '', dressCode: dress.code, genderCode, patternCode: remainder, fitCode: '', allowance: '' };
      }
    }
  }

  return { itemCode: '', specCode: '', dressCode: '', genderCode: '', patternCode: '', fitCode: '', allowance: '' };
};

export const parseMaterialsField = (rawText: string | undefined | null) => {
  if (!rawText) return { type: '', materials: '', description: '' };
  let text = String(rawText);
  let description = '';
  const descMatch = text.match(/\[Description:\s*([^\]]+)\]/i);
  if (descMatch) {
    description = descMatch[1].trim();
    text = text.replace(/\[Description:\s*([^\]]+)\]/i, '').trim();
  }
  let type = '';
  const typeMatch = text.match(/\[ProductType:\s*([^\]]+)\]/i);
  if (typeMatch) {
    type = typeMatch[1].trim();
    text = text.replace(/\[ProductType:\s*([^\]]+)\]/i, '').trim();
  }
  // Strip any remaining bracket tags
  text = text.replace(/\[[A-Za-z0-9_]+:\s*[^\]]+\]\s*/gi, '').trim();
  return { type, materials: text, description };
};




const MultiLineDescriptionEditor: React.FC<{
  lines: string[];
  onChange: (lines: string[]) => void;
}> = ({ lines, onChange }) => {
  const effectiveLines = lines && lines.length > 0 ? lines : [''];

  const handleLineChange = (index: number, val: string) => {
    // If text containing newlines was pasted, auto-split
    if (val.includes('\n')) {
      const parts = val.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      if (parts.length > 1) {
        const next = [...effectiveLines];
        next.splice(index, 1, ...parts);
        onChange(next);
        return;
      }
    }
    const next = [...effectiveLines];
    next[index] = val;
    onChange(next);
  };

  const handleAddLine = () => {
    onChange([...effectiveLines, '']);
  };

  const handleRemoveLine = (index: number) => {
    if (effectiveLines.length <= 1) {
      onChange(['']);
      return;
    }
    const next = effectiveLines.filter((_, i) => i !== index);
    onChange(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const next = [...effectiveLines];
      next.splice(index + 1, 0, '');
      onChange(next);
    }
  };

  return (
    <div className="space-y-3 p-5 bg-zinc-50/70 rounded-3xl border border-zinc-200">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-[0.2em] text-zinc-700">
            Description (Multi-Line)
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-zinc-200/60 text-zinc-600">
            {effectiveLines.filter(Boolean).length} {effectiveLines.filter(Boolean).length === 1 ? 'Line' : 'Lines'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleAddLine}
          className="h-8 px-3.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-sm shadow-[#C82A2B]/20 active:scale-95 cursor-pointer"
        >
          <Plus size={14} strokeWidth={3} />
          Add Line
        </button>
      </div>

      <p className="text-[10px] text-zinc-500 font-medium">
        Enter each product description detail, styling feature, or care instruction on a separate line.
      </p>

      <div className="space-y-2">
        {effectiveLines.map((line, idx) => (
          <div key={idx} className="flex items-center gap-2 group">
            <span className="w-6 text-center text-[10px] font-mono font-bold text-zinc-400">
              {idx + 1}.
            </span>
            <input
              type="text"
              value={line}
              onChange={(e) => handleLineChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              placeholder={
                idx === 0
                  ? "Line 1 (e.g. Regular fit styling with spread collar)"
                  : idx === 1
                  ? "Line 2 (e.g. Double-needle stitched hems for durability)"
                  : idx === 2
                  ? "Line 3 (e.g. Breathable all-day comfort wash)"
                  : `Line ${idx + 1} (e.g. Machine washable)`
              }
              className="flex-1 h-11 bg-white border border-zinc-200 rounded-xl px-3.5 text-xs font-semibold text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/20 focus:border-[#C82A2B] transition-all"
            />
            <button
              type="button"
              onClick={() => handleRemoveLine(idx)}
              className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              title="Remove Line"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>

      <div className="pt-1 flex items-center justify-between">
        <button
          type="button"
          onClick={handleAddLine}
          className="text-xs font-bold text-[#C82A2B] hover:text-[#9E1B1D] inline-flex items-center gap-1.5 py-1 px-2 rounded-lg hover:bg-[#C82A2B]/5 transition cursor-pointer"
        >
          <Plus size={14} strokeWidth={2.5} />
          <span>Add another description line</span>
        </button>
        {effectiveLines.some(l => l.trim()) && (
          <div className="text-[10px] font-mono text-zinc-500 truncate max-w-md">
            <span className="font-bold text-zinc-400">Preview: </span>
            {effectiveLines.filter(l => l.trim()).join(' / ')}
          </div>
        )}
      </div>
    </div>
  );
};

const DualSizeCombinationEditor: React.FC<{
  value: string;
  onChange: (val: string) => void;
  dim1Label: string;
  dim2Label: string;
  unit?: string;
  dim1Presets?: string[];
  dim2Presets?: string[];
}> = ({
  value,
  onChange,
  dim1Label,
  dim2Label,
  unit = 'in',
  dim1Presets = [],
  dim2Presets = [],
}) => {
  const [dim1Input, setDim1Input] = useState('');
  const [dim2Input, setDim2Input] = useState('');

  const parsedCombinations = useMemo(
    () => (value ? value.split(',').map((s) => s.trim()).filter(Boolean) : []),
    [value]
  );

  const [dim1List, setDim1List] = useState<string[]>([]);
  const [dim2List, setDim2List] = useState<string[]>([]);
  const hasManualRemovalRef = useRef(false);

  const emitCombinations = (nextD1: string[], nextD2: string[]) => {
    if (nextD1.length === 0 || nextD2.length === 0) {
      onChange('');
      return;
    }
    const combos: string[] = [];
    nextD1.forEach((a) => {
      nextD2.forEach((b) => {
        combos.push(`${a} L${b}`);
      });
    });
    onChange(combos.join(', '));
  };

  useEffect(() => {
    const d1Set: string[] = [];
    const d2Set: string[] = [];
    parsedCombinations.forEach((combo) => {
      const parts = combo.split(/\s*(?:[×xL])\s*/i).map((p) => p.trim()).filter(Boolean);
      if (parts[0] && !d1Set.includes(parts[0])) d1Set.push(parts[0]);
      if (parts[1] && !d2Set.includes(parts[1])) d2Set.push(parts[1]);
    });
    if (d1Set.length > 0) setDim1List(d1Set);
    if (d2Set.length > 0) setDim2List(d2Set);

    if (
      !hasManualRemovalRef.current &&
      d1Set.length > 0 &&
      d2Set.length > 0 &&
      parsedCombinations.length < d1Set.length * d2Set.length
    ) {
      emitCombinations(d1Set, d2Set);
    }
  }, [value]);

  const addDim1 = () => {
    const raw = dim1Input.trim();
    if (!raw) return;
    hasManualRemovalRef.current = false;
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    const nextD1 = [...dim1List];
    parts.forEach((p) => {
      if (!nextD1.includes(p)) nextD1.push(p);
    });
    setDim1List(nextD1);
    setDim1Input('');
    emitCombinations(nextD1, dim2List);
  };

  const addDim2 = () => {
    const raw = dim2Input.trim();
    if (!raw) return;
    hasManualRemovalRef.current = false;
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    const nextD2 = [...dim2List];
    parts.forEach((p) => {
      if (!nextD2.includes(p)) nextD2.push(p);
    });
    setDim2List(nextD2);
    setDim2Input('');
    emitCombinations(dim1List, nextD2);
  };

  const removeDim1 = (val: string) => {
    hasManualRemovalRef.current = false;
    const nextD1 = dim1List.filter((v) => v !== val);
    setDim1List(nextD1);
    emitCombinations(nextD1, dim2List);
  };

  const removeDim2 = (val: string) => {
    hasManualRemovalRef.current = false;
    const nextD2 = dim2List.filter((v) => v !== val);
    setDim2List(nextD2);
    emitCombinations(dim1List, nextD2);
  };

  const handleLoadStandard = () => {
    hasManualRemovalRef.current = false;
    const d1 = dim1Presets.length > 0 ? dim1Presets : ['28', '30', '32', '34', '36'];
    const d2 = dim2Presets.length > 0 ? dim2Presets : ['38', '40', '42'];
    setDim1List(d1);
    setDim2List(d2);
    emitCombinations(d1, d2);
    toast.success(`Generated ${d1.length * d2.length} size combinations`);
  };

  const removeSingleCombo = (combo: string) => {
    hasManualRemovalRef.current = true;
    const updated = parsedCombinations.filter((c) => c !== combo);
    onChange(updated.join(', '));
  };

  return (
    <div className="space-y-4 bg-zinc-50/70 p-4 rounded-2xl border border-zinc-200">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">
          Format: {dim1Label} L{dim2Label} ({unit}) — All combinations auto-generated
        </span>
        <button
          type="button"
          onClick={handleLoadStandard}
          className="text-[11px] font-bold text-[#C82A2B] hover:text-[#9E1B1D] flex items-center gap-1.5 transition-colors cursor-pointer py-1 px-2.5 bg-red-50 hover:bg-red-100/70 rounded-lg border border-red-200/60"
        >
          <Sparkles size={12} /> Load Standard {dim1Label} &amp; {dim2Label}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Dimension 1 Input */}
        <div className="bg-white p-3.5 rounded-xl border border-zinc-200 space-y-2.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-800 block">
            1. {dim1Label} ({unit})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={dim1Input}
              onChange={(e) => setDim1Input(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDim1();
                }
              }}
              placeholder={`e.g. 28, 30, 32`}
              className="flex-1 min-w-0 px-3 py-2 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
            />
            <button
              type="button"
              onClick={addDim1}
              className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-[#C82A2B] text-white text-[10px] font-black uppercase cursor-pointer"
            >
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 min-h-[24px]">
            {dim1List.length === 0 ? (
              <span className="text-[10px] text-zinc-400 italic">No {dim1Label.toLowerCase()} values added</span>
            ) : (
              dim1List.map((v) => (
                <span
                  key={v}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-800"
                >
                  {v}
                  <button
                    type="button"
                    onClick={() => removeDim1(v)}
                    className="text-zinc-400 hover:text-red-500 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        {/* Dimension 2 Input */}
        <div className="bg-white p-3.5 rounded-xl border border-zinc-200 space-y-2.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-800 block">
            2. {dim2Label} ({unit})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={dim2Input}
              onChange={(e) => setDim2Input(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDim2();
                }
              }}
              placeholder={`e.g. 38, 40, 42`}
              className="flex-1 min-w-0 px-3 py-2 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
            />
            <button
              type="button"
              onClick={addDim2}
              className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-[#C82A2B] text-white text-[10px] font-black uppercase cursor-pointer"
            >
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 min-h-[24px]">
            {dim2List.length === 0 ? (
              <span className="text-[10px] text-zinc-400 italic">No {dim2Label.toLowerCase()} values added</span>
            ) : (
              dim2List.map((v) => (
                <span
                  key={v}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-800"
                >
                  {v}
                  <button
                    type="button"
                    onClick={() => removeDim2(v)}
                    className="text-zinc-400 hover:text-red-500 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Generated Combinations Preview */}
      <div className="bg-white p-3.5 rounded-xl border border-zinc-200 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-700">
            Generated Combinations ({parsedCombinations.length})
          </span>
          <div className="flex items-center gap-3">
            {dim1List.length > 0 &&
              dim2List.length > 0 &&
              parsedCombinations.length < dim1List.length * dim2List.length && (
                <button
                  type="button"
                  onClick={() => {
                    hasManualRemovalRef.current = false;
                    emitCombinations(dim1List, dim2List);
                  }}
                  className="text-[10px] font-black uppercase tracking-wider text-[#C82A2B] hover:underline cursor-pointer"
                >
                  Generate All ({dim1List.length * dim2List.length})
                </button>
              )}
            {parsedCombinations.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  hasManualRemovalRef.current = false;
                  setDim1List([]);
                  setDim2List([]);
                  onChange('');
                }}
                className="text-[10px] font-bold text-red-500 hover:underline cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>
        </div>
        {parsedCombinations.length === 0 ? (
          <p className="text-[11px] text-zinc-400 italic">
            Add values in both {dim1Label} and {dim2Label} above to generate all size combinations.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto custom-scrollbar">
            {parsedCombinations.map((combo) => (
              <span
                key={combo}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF1F1] border border-[#C82A2B]/20 text-[#9E1B1D] font-mono text-xs font-bold"
              >
                {combo}
                <button
                  type="button"
                  onClick={() => removeSingleCombo(combo)}
                  className="text-[#C82A2B]/60 hover:text-[#9E1B1D] cursor-pointer"
                  title="Remove combination"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const MultiEntryInput: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  buttonText?: string;
  canonicalize?: (val: string) => string;
  presetAction?: {
    label: string;
    getPresets: () => string[];
  };
}> = ({ value, onChange, placeholder = "Type a value and press Enter", buttonText = "Add", canonicalize, presetAction }) => {
  const [inputVal, setInputVal] = useState('');
  const items = value ? value.split(',').map(s => s.trim()).filter(Boolean) : [];

  const handleAdd = () => {
    let trimmed = inputVal.trim();
    if (!trimmed) return;
    if (canonicalize) {
      trimmed = canonicalize(trimmed);
    }
    if (items.includes(trimmed)) {
      toast.error('Value already added.');
      return;
    }
    const updated = [...items, trimmed];
    onChange(updated.join(', '));
    setInputVal('');
  };

  const handleAddPresets = () => {
    if (!presetAction) return;
    const presets = presetAction.getPresets();
    const newItems = [...items];
    let addedCount = 0;
    presets.forEach(p => {
      const c = canonicalize ? canonicalize(p) : p;
      if (!newItems.includes(c)) {
        newItems.push(c);
        addedCount++;
      }
    });
    onChange(newItems.join(', '));
    if (addedCount > 0) {
      toast.success(`Added ${addedCount} standard sizes`);
    } else {
      toast.info('Standard sizes are already added.');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  const handleRemove = (index: number) => {
    const updated = items.filter((_, i) => i !== index);
    onChange(updated.join(', '));
  };

  return (
    <div className="space-y-3">
      {presetAction && (
        <div className="flex justify-between items-center">
          <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Sizing Grid</span>
          <button
            type="button"
            onClick={handleAddPresets}
            className="text-[11px] font-bold text-[#C82A2B] hover:text-[#9E1B1D] flex items-center gap-1.5 transition-colors cursor-pointer py-0.5 px-2 bg-red-50 hover:bg-red-100/70 rounded-lg border border-red-200/60"
          >
            <Sparkles size={12} /> {presetAction.label}
          </button>
        </div>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="flex-1 h-12 bg-white border border-[#C82A2B]/15 rounded-xl px-4 text-xs font-bold outline-none focus:ring-2 focus:ring-[#C82A2B]/20 text-zinc-900"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="h-12 px-6 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center shadow-md shadow-[#C82A2B]/20 active:scale-95 cursor-pointer"
        >
          {buttonText}
        </button>
      </div>

      {items.length > 0 ? (
        <div className="flex flex-wrap gap-2 p-4 bg-zinc-50/50 rounded-2xl border border-zinc-150/50">
          {items.map((item, idx) => (
            <span
              key={idx}
              className="flex items-center gap-1.5 px-3 py-1 bg-[#C82A2B]/10 border border-[#C82A2B]/20 text-[#C82A2B] text-xs font-black uppercase rounded-lg hover:bg-red-50 hover:text-red-650 hover:border-red-200 transition-all cursor-pointer group"
              onClick={() => handleRemove(idx)}
              title="Click to remove"
            >
              {item}
              <span className="text-[10px] text-[#C82A2B] group-hover:text-red-500 font-normal">×</span>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-zinc-400 font-bold italic ml-1">No entries added yet.</p>
      )}
    </div>
  );
};

const CLASSES_LIST = [
  'KG',
  'CLASS_1', 'CLASS_2', 'CLASS_3', 'CLASS_4', 'CLASS_5', 'CLASS_6',
  'CLASS_7', 'CLASS_8', 'CLASS_9', 'CLASS_10', 'CLASS_11', 'CLASS_12',
  'COLLEGE_1', 'COLLEGE_2', 'CORPORATE'
];



const ATTACHMENT_ROLE_PRESETS = [
  'Contrast Collar & Cuffs',
  'Pocketing Fabric',
  'Inner Lining',
  'Yoke / Contrast Patch',
  'Piping / Contrast Trim',
  'Waistband Lining',
  'Placket Trim',
  'Sleeve Hem Trim',
  'Other Secondary Fabric'
];

const AttachmentFabricsEditor: React.FC<{
  value: AttachmentFabricEntry[] | null | undefined;
  onChange: (val: AttachmentFabricEntry[]) => void;
  fabrics?: any[];
}> = ({ value, onChange, fabrics = [] }) => {
  const currentList = Array.isArray(value) ? value : [];

  const handleAdd = () => {
    const newItem: AttachmentFabricEntry = {
      id: Date.now().toString(),
      role: ATTACHMENT_ROLE_PRESETS[currentList.length % ATTACHMENT_ROLE_PRESETS.length],
      meters: '0.25'
    };
    onChange([...currentList, newItem]);
  };

  const handleUpdate = (index: number, updates: Partial<AttachmentFabricEntry>) => {
    const updated = currentList.map((item, idx) => {
      if (idx !== index) return item;
      return { ...item, ...updates };
    });
    onChange(updated);
  };

  const handleRemove = (index: number) => {
    onChange(currentList.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-4 bg-zinc-50/70 p-5 rounded-3xl border border-zinc-200">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center font-black">
            <Layers size={16} />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900">
              Attachment Fabrics (Optional)
            </h4>
            <p className="text-[10px] text-zinc-400 font-bold">
              Role & consumption for contrast collar/cuffs, pocketing, or lining fabrics (Add fabric length based on standard 58" width)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="px-3.5 py-1.5 bg-[#A81D1E] hover:bg-[#8F1618] text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-sm shadow-[#A81D1E]/20 active:scale-95 cursor-pointer"
        >
          <Plus size={14} /> Add Attachment Fabric
        </button>
      </div>

      {currentList.length === 0 ? (
        <div className="text-center py-6 border-2 border-dashed border-zinc-200 rounded-2xl bg-white/50">
          <p className="text-xs text-zinc-400 font-bold italic">
            No attachment fabrics added. Click &quot;+ Add Attachment Fabric&quot; if this product uses contrast or secondary fabrics.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {currentList.map((item, index) => (
            <div key={item.id || index} className="flex items-center gap-3 bg-white p-3.5 rounded-2xl border border-zinc-200 shadow-sm flex-wrap sm:flex-nowrap">
              <span className="text-[10px] font-black text-zinc-400 uppercase w-12 shrink-0">
                Att #{index + 1}
              </span>

              {/* Role / Placement */}
              <div className="flex-1 min-w-[180px]">
                <label className="text-[9px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  Fabric Role / Placement
                </label>
                <div className="flex gap-1.5">
                  <Select
                    value={ATTACHMENT_ROLE_PRESETS.includes(item.role || '') ? item.role : 'Custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'Custom') {
                        handleUpdate(index, { role: e.target.value });
                      }
                    }}
                    className="px-2.5 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                  >
                    {ATTACHMENT_ROLE_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>{preset}</option>
                    ))}
                    <option value="Custom">Custom...</option>
                  </Select>
                  <input
                    type="text"
                    placeholder="e.g. Contrast Collar"
                    value={item.role || ''}
                    onChange={(e) => handleUpdate(index, { role: e.target.value })}
                    className="flex-1 px-2.5 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
              </div>
              <div className="w-32 shrink-0">
                <label className="text-[9px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  Meters (58" width)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="e.g. 0.25 (58&quot;)"
                  value={item.meters}
                  onChange={(e) => handleUpdate(index, { meters: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                />
              </div>
              <div className="pt-5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRemove(index)}
                  className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all cursor-pointer"
                  title="Remove attachment fabric"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const TRIM_CATEGORY_PRESETS = [
  { category: 'Buttons', uom: 'Pcs', defaultCount: '6' },
  { category: 'Sewing Thread', uom: 'Cones', defaultCount: '1' },
  { category: 'Zipper', uom: 'Pcs', defaultCount: '1' },
  { category: 'Elastic', uom: 'Meters', defaultCount: '0.75' },
  { category: 'Brand Label / Tag', uom: 'Pcs', defaultCount: '1' },
  { category: 'Care / Size Label', uom: 'Pcs', defaultCount: '1' },
  { category: 'Interlining / Fusing', uom: 'Meters', defaultCount: '0.15' },
  { category: 'Velcro / Fastener', uom: 'Meters', defaultCount: '0.10' },
  { category: 'Drawcord / Cord', uom: 'Meters', defaultCount: '1.0' },
  { category: 'Eyelet / Rivet', uom: 'Pcs', defaultCount: '2' },
  { category: 'Badge / School Crest', uom: 'Pcs', defaultCount: '1' },
  { category: 'Other Trim', uom: 'Pcs', defaultCount: '1' }
];

const TrimsEditor: React.FC<{
  value: TrimEntry[] | null | undefined;
  onChange: (val: TrimEntry[]) => void;
  trimsList?: any[];
}> = ({ value, onChange, trimsList = [] }) => {
  const currentList = Array.isArray(value) ? value : [];

  const handleAdd = () => {
    const firstCat = TRIM_CATEGORY_PRESETS[currentList.length % TRIM_CATEGORY_PRESETS.length];
    const newItem: TrimEntry = {
      id: Date.now().toString(),
      category: firstCat.category,
      count: firstCat.defaultCount,
      uom: firstCat.uom,
      name: ''
    };
    onChange([...currentList, newItem]);
  };

  const handleUpdate = (index: number, updates: Partial<TrimEntry>) => {
    const updated = currentList.map((item, idx) => {
      if (idx !== index) return item;
      const merged = { ...item, ...updates };
      if (updates.category !== undefined) {
        const found = TRIM_CATEGORY_PRESETS.find(p => p.category === updates.category);
        if (found) {
          merged.uom = found.uom;
          if (!merged.count || merged.count === '0' || merged.count === '1') {
            merged.count = found.defaultCount;
          }
        }
      }
      return merged;
    });
    onChange(updated);
  };

  const handleRemove = (index: number) => {
    onChange(currentList.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-4 bg-zinc-50/70 p-5 rounded-3xl border border-zinc-200">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-black">
            <Tag size={16} />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900">
              Trims & Accessories Specification (Optional)
            </h4>
            <p className="text-[10px] text-zinc-400 font-bold">
              Select trim category and quantity per garment. (Inventory SKU selection happens in Quotation / Production)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="px-3.5 py-1.5 bg-[#A81D1E] hover:bg-[#8F1618] text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-sm shadow-[#A81D1E]/20 active:scale-95 cursor-pointer"
        >
          <Plus size={14} /> Add Trim
        </button>
      </div>

      {currentList.length === 0 ? (
        <div className="text-center py-6 border-2 border-dashed border-zinc-200 rounded-2xl bg-white/50">
          <p className="text-xs text-zinc-400 font-bold italic">
            No trims configured. Click &quot;+ Add Trim&quot; to specify required buttons, threads, zippers, elastics, or labels.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {currentList.map((item, index) => (
            <div key={item.id || index} className="flex items-center gap-3 bg-white p-3.5 rounded-2xl border border-zinc-200 shadow-sm flex-wrap sm:flex-nowrap">
              <span className="text-[10px] font-black text-zinc-400 uppercase w-12 shrink-0">
                Trim #{index + 1}
              </span>
              {/* Trim Type Selection */}
              <div className="flex-1 min-w-[200px]">
                <label className="text-[9px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  Trim Type
                </label>
                <Select
                  value={item.category || ''}
                  onChange={(e) => {
                    handleUpdate(index, { category: e.target.value, trim_id: undefined });
                  }}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                >
                  <option value="">Select Trim Type...</option>
                  {TRIM_CATEGORY_PRESETS.map((preset) => (
                    <option key={preset.category} value={preset.category}>
                      {preset.category} ({preset.uom})
                    </option>
                  ))}
                  {item.category && !TRIM_CATEGORY_PRESETS.some(p => p.category === item.category) && (
                    <option value={item.category}>{item.category}</option>
                  )}
                </Select>
              </div>
              <div className="w-24 shrink-0">
                <label className="text-[9px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  Qty / Count
                </label>
                {(() => {
                  const isPcsUom = ['pcs', 'pc', 'piece', 'pieces', 'no', 'nos'].includes((item.uom || 'Pcs').toLowerCase().trim());
                  return (
                    <input
                      type="number"
                      step={isPcsUom ? '1' : 'any'}
                      min={isPcsUom ? '1' : '0'}
                      inputMode={isPcsUom ? 'numeric' : 'decimal'}
                      placeholder={isPcsUom ? 'e.g. 6' : 'e.g. 1.5'}
                      value={item.count}
                      onKeyDown={isPcsUom ? (e) => {
                        if (['.', ',', 'e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
                      } : undefined}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const nextVal = isPcsUom ? raw.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '') : raw;
                        handleUpdate(index, { count: nextVal });
                      }}
                      onBlur={isPcsUom ? () => {
                        const n = parseInt(String(item.count || ''), 10);
                        if (!n || n < 1) handleUpdate(index, { count: '1' });
                      } : undefined}
                      className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                    />
                  );
                })()}
              </div>
              <div className="w-24 shrink-0">
                <label className="text-[9px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  UOM
                </label>
                <Select
                  value={item.uom || 'Pcs'}
                  onChange={(e) => {
                    const nextUom = e.target.value;
                    const isPcsUom = ['pcs', 'pc', 'piece', 'pieces', 'no', 'nos'].includes(nextUom.toLowerCase().trim());
                    const updates: Partial<TrimEntry> = { uom: nextUom };
                    if (isPcsUom && item.count) {
                      const n = Math.max(1, Math.round(parseFloat(String(item.count)) || 1));
                      updates.count = String(n);
                    }
                    handleUpdate(index, updates);
                  }}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                >
                  <option value="Pcs">Pcs</option>
                  <option value="Cones">Cones</option>
                  <option value="Meters">Meters</option>
                  <option value="Gross">Gross</option>
                  <option value="Sets">Sets</option>
                </Select>
              </div>
              <div className="flex-1 min-w-[140px]">
                <label className="text-[9px] font-black uppercase tracking-wider text-zinc-900 block mb-1">
                  Specification (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 18L 4-hole / 40/2 Poly"
                  value={item.name || ''}
                  onChange={(e) => handleUpdate(index, { name: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                />
              </div>
              <div className="pt-5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRemove(index)}
                  className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all cursor-pointer"
                  title="Remove trim"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ClassConsumptionMatrixEditor: React.FC<{
  value: Record<string, Record<string, string>> | null | undefined;
  onChange: (val: Record<string, Record<string, string>>) => void;
  classesList: string[];
  attachmentFabrics?: AttachmentFabricEntry[];
  selectedTrims?: TrimEntry[];
}> = ({ value, onChange, classesList, attachmentFabrics = [], selectedTrims = [] }) => {
  const currentObj = value || {};
  const filledCount = Object.keys(currentObj).filter(k => {
    const row = currentObj[k] || {};
    return Object.values(row).some(v => v !== '' && v !== null && v !== undefined);
  }).length;

  const [isOpen, setIsOpen] = useState(filledCount > 0);

  useEffect(() => {
    if (filledCount > 0) setIsOpen(true);
  }, [filledCount]);

  const matrixColumns = useMemo(() => {
    const cols: {
      key: string;
      label: string;
      placeholder: string;
      isPcs: boolean;
      getBaseValue: () => string;
    }[] = [
      {
        key: 'main_fabric',
        label: 'Main Fabric - 58" width (m)',
        placeholder: 'e.g. 1.25',
        isPcs: false,
        getBaseValue: () =>
          (document.querySelector('input[name="main_fabric"]') as HTMLInputElement)?.value || '1.25',
      },
    ];

    (attachmentFabrics || []).forEach((att, idx) => {
      const key =
        idx === 0
          ? 'attachment_fabric1'
          : idx === 1
            ? 'attachment_fabric2'
            : `attachment_fabric_${idx + 1}`;
      cols.push({
        key,
        label: `${att.role || `Attachment ${idx + 1}`} - 58" (m)`,
        placeholder: 'e.g. 0.25',
        isPcs: false,
        getBaseValue: () => att.meters || '',
      });
    });

    let usedButtonKey = false;
    let usedThreadKey = false;

    (selectedTrims || []).forEach((trim, idx) => {
      const labelBase = trim.category || trim.name || `Trim ${idx + 1}`;
      const uom = trim.uom || 'Pcs';
      const uomLower = uom.toLowerCase().trim();
      const catLower = labelBase.toLowerCase();
      const isPcs = ['pcs', 'pc', 'piece', 'pieces', 'no', 'nos'].includes(uomLower);

      let key = `trim_${trim.id || idx}`;
      if (!usedButtonKey && (catLower.includes('button') || String(trim.trim_id || '').includes('btn'))) {
        key = 'button_count';
        usedButtonKey = true;
      } else if (!usedThreadKey && (catLower.includes('thread') || uomLower === 'cones' || String(trim.trim_id || '').includes('thr'))) {
        key = 'thread_count';
        usedThreadKey = true;
      }

      cols.push({
        key,
        label: `${labelBase} (${uom})`,
        placeholder: isPcs ? 'e.g. 6' : 'e.g. 1',
        isPcs,
        getBaseValue: () => trim.count || '',
      });
    });

    return cols;
  }, [attachmentFabrics, selectedTrims]);

  const handleCellChange = (cls: string, field: string, val: string) => {
    const updatedCls = { ...(currentObj[cls] || {}), [field]: val };
    const updatedObj = { ...currentObj, [cls]: updatedCls };
    onChange(updatedObj);
  };

  const handlePopulateAll = () => {
    const newObj: Record<string, Record<string, string>> = {};
    classesList.forEach(cls => {
      const row: Record<string, string> = {};
      matrixColumns.forEach(col => {
        row[col.key] = col.getBaseValue();
      });
      newObj[cls] = row;
    });
    onChange(newObj);
    setIsOpen(true);
    toast.success('Populated all classes with base product values!');
  };

  const handleClearAll = () => {
    onChange({});
    toast.success('Class consumption matrix cleared.');
  };

  return (
    <div className="border border-zinc-200 rounded-3xl bg-white shadow-sm overflow-hidden transition-all">
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="p-5 bg-zinc-50/70 hover:bg-zinc-100/60 cursor-pointer flex items-center justify-between transition-colors border-b border-zinc-100"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#C82A2B]/10 text-[#C82A2B] flex items-center justify-center font-black text-xs">
            BOM
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900">
                Class / Corporate Consumption Details (Optional)
              </h4>
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${filledCount > 0 ? 'bg-[#FFF1F1] text-[#C82A2B] border border-[#C82A2B]/25' : 'bg-zinc-200/60 text-zinc-500'}`}>
                {filledCount > 0 ? `${filledCount} Classes Configured` : 'Optional / Using Base'}
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 font-bold mt-0.5">
              Only required if fabric or trim consumption varies by student grade (e.g. Class 1 vs Class 12). Add fabric length assuming 58" width. If empty, quotations use base values.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#C82A2B] font-black underline">
            {isOpen ? 'Collapse' : 'Configure Matrix'}
          </span>
          <ChevronDown size={18} className={`text-zinc-400 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className="p-5 space-y-4 animate-in fade-in duration-300">
          <div className="flex items-center justify-between flex-wrap gap-3 pb-2 border-b border-zinc-100">
            <p className="text-[11px] font-bold text-zinc-500">
              Customize consumption per student grade or corporate department (all fabric lengths should be entered based on 58" width):
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePopulateAll}
                className="px-3 py-1.5 bg-[#C82A2B]/10 hover:bg-[#C82A2B] text-[#C82A2B] hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                ⚡ Copy Base Values To All Rows
              </button>
              {filledCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3 py-1.5 bg-red-50 hover:bg-red-500 text-red-500 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all shadow-sm active:scale-95"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[400px] overflow-y-auto overflow-x-auto custom-scrollbar rounded-2xl border border-zinc-100">
            <table className="w-full table-auto text-xs font-bold text-zinc-700">
              <thead className="sticky top-0 bg-zinc-100/90 backdrop-blur z-10">
                <tr className="border-b border-zinc-200 text-left">
                  <th className="px-2.5 py-2.5 uppercase tracking-wider text-[10px] text-zinc-900 text-left whitespace-nowrap">Grade / Division</th>
                  {matrixColumns.map((col) => (
                    <th key={col.key} className="px-2 py-2.5 uppercase tracking-wider text-[10px] text-zinc-900 text-center leading-tight">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 bg-white">
                {classesList.map((cls) => {
                  const rowData = currentObj[cls] 
                    || currentObj[cls.toLowerCase()]
                    || currentObj[cls.replace('CLASS_', 'Class')]
                    || currentObj[cls.replace('CLASS_', 'Class ')]
                    || currentObj[cls.replace('COLLEGE_', 'C')]
                    || currentObj[cls.replace('COLLEGE_', 'College ')]
                    || (cls === 'CORPORATE' ? (currentObj['Corporate'] || currentObj['corporate']) : undefined)
                    || {};
                  return (
                    <tr key={cls} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="px-2.5 py-2 text-zinc-900 font-black text-xs whitespace-nowrap">{cls}</td>
                      {matrixColumns.map((col) => (
                        <td key={col.key} className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            step={col.isPcs ? '1' : 'any'}
                            min={col.isPcs ? '1' : '0'}
                            inputMode={col.isPcs ? 'numeric' : 'decimal'}
                            value={rowData[col.key] || ''}
                            onKeyDown={col.isPcs ? (e) => {
                              if (['.', ',', 'e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
                            } : undefined}
                            onChange={(e) => {
                              const nextVal = col.isPcs
                                ? e.target.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '')
                                : e.target.value;
                              handleCellChange(cls, col.key, nextVal);
                            }}
                            placeholder={col.placeholder}
                            className="w-full min-w-[64px] max-w-[110px] mx-auto px-2 py-1.5 border border-zinc-200 rounded-lg text-xs font-bold text-center focus:outline-none focus:border-[#C82A2B] bg-zinc-50/50 focus:bg-white"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default function ProductManagement() {
  const { canEdit, canViewDetails } = useItemPermissions('readymades');
  const [products, setProducts] = useState<Product[]>([]);
  const [measureConfig, setMeasureConfig] = useState<any[]>([]);
  const [sizeCharts, setSizeCharts] = useState<any[]>([]);
  const [productTypes, setProductTypes] = useState<any[]>([]);
  const [dresses, setDresses] = useState<any[]>([]);
  const [genders, setGenders] = useState<any[]>([]);
  const [patterns, setPatterns] = useState<any[]>([]);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const prevIsAddingRef = useRef(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id: number | null }>({
    isOpen: false,
    id: null
  });

  // Product Details Modal & Action Dropdown states
  const [selectedProductForDetails, setSelectedProductForDetails] = useState<Product | null>(null);
  const [qrItem, setQrItem] = useState<DisplayQrItem | null>(null);
  const [activeDetailImageIndex, setActiveDetailImageIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [lightboxData, setLightboxData] = useState<{ images: string[]; title: string } | null>(null);
  const [isCopiedArtNo, setIsCopiedArtNo] = useState(false);
  const [isDetailsActionsOpen, setIsDetailsActionsOpen] = useState(false);
  const detailsActionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveDetailImageIndex(0);
    setIsLightboxOpen(false);
    setIsCopiedArtNo(false);
  }, [selectedProductForDetails]);

  // Top header More Options dropdown state
  const [isMoreHubsOpen, setIsMoreHubsOpen] = useState(false);
  const moreHubsRef = useRef<HTMLDivElement>(null);

  // Double verification states
  const [editVerificationProduct, setEditVerificationProduct] = useState<Product | null>(null);
  const [deleteVerification, setDeleteVerification] = useState<{ step: 1 | 2; product: Product | null }>({
    step: 1,
    product: null
  });

  // Variant design number states


  // Local state for dynamic form reactivity
  const [selectedMethods, setSelectedMethods] = useState<string[]>(['manual']);
  const [descLines, setDescLines] = useState<string[]>(['']);
  const [selectedDress, setSelectedDress] = useState('');
  const [selectedSpec, setSelectedSpec] = useState('');
  const [selectedGender, setSelectedGender] = useState('');
  const [selectedPattern, setSelectedPattern] = useState('');
  const [selectedProductTypeId, setSelectedProductTypeId] = useState('');
  const [selectedFabricId, setSelectedFabricId] = useState('');
  const [selectedButtonId, setSelectedButtonId] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState('');
  const [baseSize, setBaseSize] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [fit, setFit] = useState('Regular Fit');
  const [allowance, setAllowance] = useState('');
  const [nextPatternCode, setNextPatternCode] = useState('');
  const [productType, setProductType] = useState('');

  // Design Catalog tab states
  const [activeTab, setActiveTab] = useState<'products' | 'designs'>('products');
  const [groupDesigns, setGroupDesigns] = useState<any[]>([]);
  const [editingCombination, setEditingCombination] = useState<any | null>(null);
  const [buttonsList, setButtonsList] = useState<any[]>([]);
  const [threadsList, setThreadsList] = useState<any[]>([]);
  const [trimsList, setTrimsList] = useState<any[]>([]);
  const [attachmentFabrics, setAttachmentFabrics] = useState<AttachmentFabricEntry[]>([]);
  const [selectedTrims, setSelectedTrims] = useState<TrimEntry[]>([]);
  const [fitsList, setFitsList] = useState<any[]>([]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [prodRes, configRes, chartRes, typeRes, masterHubRes, nextPatternRes, fabricRes, gdRes, buttonsRes, threadsRes, trimsRes] = await Promise.all([
        api.get('/products'),
        api.get('/measurements/config'),
        api.get('/size-charts'),
        api.get('/product-types').catch(() => ({ data: [] })),
        api.get('/art-number-hub/master-data').catch(() => ({ data: { dresses: [], genders: [], patterns: [], fits: [] } })),
        api.get('/art-number-hub/patterns/next').catch(() => ({ data: { nextCode: '001' } })),
        api.get('/inventory/fabrics').catch(() => ({ data: [] })),
        api.get('/quotations/group-designs').catch(() => ({ data: [] })),
        api.get('/inventory/buttons').catch(() => ({ data: [] })),
        api.get('/inventory/threads').catch(() => ({ data: [] })),
        api.get('/inventory/trims').catch(() => ({ data: [] }))
      ]);
      const allProds: Product[] = prodRes.data || [];
      // Accessories and Readymade (Trade) are managed exclusively in the Accessories Hub
      const isAccessoryOrTrade = (p: Product) => {
        const cat = (p.category || '').toLowerCase();
        const pType = (p.product_type_id || (p as any).product_type || (p as any).productType || '').toString().toLowerCase();
        const mat = (p.materials || '').toLowerCase();
        return (
          cat === 'accessories' ||
          cat === 'trade_readymade' ||
          cat === 'readymade_trade' ||
          pType === 'accessories' ||
          pType === 'trade_readymade' ||
          pType === 'readymade_trade' ||
          mat.includes('[producttype: accessories]') ||
          mat.includes('[producttype: trade_readymade]') ||
          mat.includes('[producttype: readymade_trade]')
        );
      };
      setProducts(allProds.filter(p => !isAccessoryOrTrade(p)));
      setMeasureConfig(configRes.data || []);
      setSizeCharts(chartRes.data || []);
      setProductTypes(typeRes.data || []);
      setDresses(masterHubRes.data?.items || masterHubRes.data?.dresses || []);
      setGenders(masterHubRes.data?.genders || []);
      setPatterns(masterHubRes.data?.patterns || []);
      setFitsList(masterHubRes.data?.fits || []);
      setNextPatternCode(nextPatternRes.data?.nextCode || '001');
      setFabrics(fabricRes.data || []);
      setGroupDesigns(gdRes.data || []);
      setButtonsList(buttonsRes.data || []);
      setThreadsList(threadsRes.data || []);

      let combinedTrims: any[] = (trimsRes.data && Array.isArray(trimsRes.data)) ? [...trimsRes.data] : [];
      if (buttonsRes.data && Array.isArray(buttonsRes.data)) {
        buttonsRes.data.forEach((b: any) => {
          if (!combinedTrims.some((t: any) => String(t.id) === String(b.id))) {
            combinedTrims.push({
              id: b.id,
              code: b.code || `BTN-${b.id}`,
              name: b.name || b.item_name || 'Button',
              category: { name: 'Button' },
              default_uom: 'Pcs',
              uom: 'Pcs'
            });
          }
        });
      }
      if (threadsRes.data && Array.isArray(threadsRes.data)) {
        threadsRes.data.forEach((th: any) => {
          if (!combinedTrims.some((t: any) => String(t.id) === String(th.id))) {
            combinedTrims.push({
              id: th.id,
              code: th.code || `THR-${th.id}`,
              name: th.name || th.item_name || 'Thread',
              category: { name: 'Thread' },
              default_uom: 'Cones',
              uom: 'Cones'
            });
          }
        });
      }
      setTrimsList(combinedTrims);
    } catch (err) {
      toast.error('Failed to load catalog data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (detailsActionsRef.current && !detailsActionsRef.current.contains(e.target as Node)) {
        setIsDetailsActionsOpen(false);
      }
      if (moreHubsRef.current && !moreHubsRef.current.contains(e.target as Node)) {
        setIsMoreHubsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-open product details modal if requested via URL query param (?product=ID or ?id=ID)
  useEffect(() => {
    if (!canViewDetails) return;
    if (typeof window !== 'undefined' && products.length > 0) {
      const urlParams = new URLSearchParams(window.location.search);
      const prodId = urlParams.get('product') || urlParams.get('id');
      if (prodId) {
        const found = products.find(p => String(p.id) === String(prodId));
        if (found) {
          setSelectedProductForDetails(found);
        }
      }
    }
  }, [products, canViewDetails]);

  // Additional states for new fields
  const [otherSizes, setOtherSizes] = useState('');
  const [otherFits, setOtherFits] = useState('');
  const [measurementType, setMeasurementType] = useState('both');
  const [classFabricConsumption, setClassFabricConsumption] = useState<Record<string, Record<string, string>>>({});
  const [remarks, setRemarks] = useState<RemarkEntry[]>([]);

  useEffect(() => {
    const activeDresses = dresses;
    const activeGenders = genders;
    const activePatterns = patterns;

    if (editingProduct) {
      setSelectedMethods(editingProduct.entry_methods || ['manual']);
      const parsed = parseArtNumber(editingProduct.art_number, activeDresses, activeGenders, activePatterns);
      setSelectedDress(parsed.itemCode || parsed.dressCode);
      setSelectedSpec(parsed.specCode || '');
      setSelectedGender(parsed.genderCode);
      setSelectedPattern(parsed.patternCode);
      setSelectedProductTypeId(editingProduct.product_type_id?.toString() || (editingProduct as any).product_types?.id?.toString() || '');
      setSelectedFabricId(editingProduct.main_fabric_id?.toString() || '');
      setSelectedButtonId(editingProduct.button_id?.toString() || '');
      setSelectedThreadId(editingProduct.thread_id?.toString() || '');
      setBaseSize(editingProduct.base_size || '');
      setHsnCode(editingProduct.hsn_code || '');
      setFit(editingProduct.fit || 'Regular Fit');
      setAllowance(editingProduct.allowance ? String(editingProduct.allowance) : (parsed.allowance || ''));
      setOtherSizes(editingProduct.other_sizes || '');
      setOtherFits(editingProduct.other_fits || '');
      setMeasurementType(editingProduct.measurement_type || 'both');
      setClassFabricConsumption(editingProduct.class_fabric_consumption || {});
      setRemarks(editingProduct.remarks || []);

      // Initialize dynamic attachment fabrics
      const existingAtts = editingProduct.attachment_fabrics || (editingProduct.class_fabric_consumption as any)?._base_attachment_fabrics;
      if (Array.isArray(existingAtts) && existingAtts.length > 0) {
        setAttachmentFabrics(existingAtts);
      } else {
        const initialAtts: AttachmentFabricEntry[] = [];
        if (editingProduct.attachment_fabric1) {
          initialAtts.push({
            id: 'att_1',
            fabric_id: (editingProduct as any).attachment_fabric1_id?.toString() || '',
            meters: String(editingProduct.attachment_fabric1)
          });
        }
        if (editingProduct.attachment_fabric2) {
          initialAtts.push({
            id: 'att_2',
            fabric_id: (editingProduct as any).attachment_fabric2_id?.toString() || '',
            meters: String(editingProduct.attachment_fabric2)
          });
        }
        setAttachmentFabrics(initialAtts);
      }

      // Initialize dynamic trims
      const existingTrims = editingProduct.trims || (editingProduct.class_fabric_consumption as any)?._base_trims;
      if (Array.isArray(existingTrims) && existingTrims.length > 0) {
        setSelectedTrims(existingTrims);
      } else {
        const initialTrims: TrimEntry[] = [];
        if (editingProduct.button_count || editingProduct.button_id) {
          initialTrims.push({
            id: 'trim_btn',
            trim_id: editingProduct.button_id?.toString() || 'btn_default',
            count: String(editingProduct.button_count || '6'),
            uom: 'Pcs'
          });
        }
        if (editingProduct.thread_count || editingProduct.thread_id) {
          initialTrims.push({
            id: 'trim_thr',
            trim_id: editingProduct.thread_id?.toString() || 'thr_default',
            count: String(editingProduct.thread_count || '1'),
            uom: 'Cones'
          });
        }
        setSelectedTrims(initialTrims);
      }

      const parsedMat = parseMaterialsField(editingProduct.materials);
      setProductType(parsedMat.type || '');
      const parsedDescLines = splitSpecificationLines(editingProduct.description || parsedMat.description || '');
      setDescLines(parsedDescLines.length > 0 ? parsedDescLines : ['']);
    } else if (isAdding && !prevIsAddingRef.current) {
      setDescLines(['']);
      setSelectedMethods(['manual']);
      setSelectedDress('');
      setSelectedSpec('');
      setSelectedGender('');
      setSelectedPattern('');
      setSelectedProductTypeId('');
      setSelectedFabricId('');
      setSelectedButtonId('');
      setSelectedThreadId('');
      setBaseSize('');
      setHsnCode('');
      setFit('Regular Fit');
      setAllowance('');
      setOtherSizes('');
      setOtherFits('');
      setMeasurementType('both');
      setClassFabricConsumption({});
      setRemarks([]);
      setProductType('');
      setAttachmentFabrics([]);
      setSelectedTrims([]);
      // Initialize default next pattern code on form open
      setNextPatternCode('001');
      setSelectedPattern('001');
    }
    prevIsAddingRef.current = isAdding;
  }, [editingProduct, isAdding]);

  // Dynamically resolve pattern code in series scoped to (Gender, Item, Specification)
  useEffect(() => {
    // Only auto-resolve pattern code when creating a new product
    if (editingProduct) return;
    if (!isAdding) return;

    if (!selectedGender || !selectedDress) {
      setNextPatternCode('001');
      setSelectedPattern('001');
      return;
    }

    const cleanGender = selectedGender.trim().toUpperCase();
    const cleanItem = selectedDress.trim().toUpperCase();
    const cleanSpec = (selectedSpec || '').trim().toUpperCase();
    const targetItemPart = `${cleanItem}${cleanSpec}`;

    // 1. Instant local computation from loaded products
    let localMax = 0;
    (products || []).forEach(p => {
      if (!p.art_number) return;
      if (p.art_number.startsWith('ACC-') || p.art_number.startsWith('TRIM-') || p.art_number.startsWith('FAB-')) return;
      const parts = p.art_number.split('-');
      if (parts.length >= 2) {
        const itemPart = parts[0].toUpperCase();
        const middle = parts[1].toUpperCase();
        if (itemPart === targetItemPart && middle.startsWith(cleanGender)) {
          const patStr = middle.slice(cleanGender.length);
          if (/^\d+$/.test(patStr)) {
            const num = parseInt(patStr, 10);
            if (!isNaN(num) && num > localMax) localMax = num;
          }
        }
      }
    });

    const localNext = String(localMax + 1).padStart(3, '0');
    setNextPatternCode(localNext);
    setSelectedPattern(localNext);

    // 2. Concurrently query backend for absolute DB consistency
    api.get('/art-number-hub/patterns/next', {
      params: {
        gender_code: cleanGender,
        item_code: cleanItem,
        spec_code: cleanSpec
      }
    }).then(res => {
      if (res.data?.nextCode) {
        setNextPatternCode(res.data.nextCode);
        setSelectedPattern(res.data.nextCode);
      }
    }).catch(() => { });
  }, [selectedGender, selectedDress, selectedSpec, editingProduct, isAdding, products]);

  const availableDresses = dresses;
  const availableGenders = genders;
  const availablePatterns = patterns;

  // Manufacturing classification and product type are not asked for an item:
  // the product type comes from the selected Item (Garment Family), and the
  // classification defaults to in-house readymade when the product is saved.
  const getCleanVal = (v: any) => (v && typeof v === 'object' && 'target' in v && v.target ? v.target.value : v);

  const matchedDressItem = availableDresses.find(d => String(d.code) === String(selectedDress));
  const activeItemSpecs = matchedDressItem?.art_item_specifications || [];
  const currentGarmentDim = getGarmentDimensions(matchedDressItem?.name || selectedDress);

  const productFields: FormField[] = [
    {
      name: 'gender_code',
      label: 'Gender *',
      type: 'select',
      options: [
        { label: 'Select Gender', value: '' },
        ...availableGenders.map(g => ({
          label: g.name ? `${g.name} [${g.code}]` : `[${g.code}]`,
          value: String(g.code)
        }))
      ],
      required: true,
      value: selectedGender ? String(selectedGender) : '',
      onChange: (rawVal) => {
        const val = String(getCleanVal(rawVal) || '');
        setSelectedGender(val);
      }
    },
    {
      name: 'dress_prefix',
      label: 'Item *',
      type: 'select',
      options: [
        { label: 'Select Item from Catalog', value: '' },
        ...availableDresses.map(d => ({
          label: d.name ? `${d.name} [${d.code}]` : String(d.code),
          value: String(d.code)
        }))
      ],
      required: true,
      value: selectedDress ? String(selectedDress) : '',
      onChange: (rawVal) => {
        const val = String(getCleanVal(rawVal) || '');
        setSelectedDress(val);
        setSelectedSpec('');
        const matched = availableDresses.find(d => String(d.code) === val);
        if (matched?.product_type_id) {
          setSelectedProductTypeId(String(matched.product_type_id));
        }
        const dim = getGarmentDimensions(matched?.name || val);
        if (dim.isDual && !baseSize) {
          setBaseSize(dim.fallback);
        }
        if (!hsnCode) {
          if (dim.category === 'bottom_wear') setHsnCode('6203');
          else if (dim.category === 'skirt') setHsnCode('6204');
          else if (dim.category === 'top_wear') setHsnCode('6205');
          else if (dim.category === 'accessory') setHsnCode('6217');
        }
      }
    },
    {
      name: 'item_specification',
      label: 'Specification',
      type: 'select',
      options: [
        { label: selectedDress ? 'None / Base Style' : 'Select Item First', value: '' },
        ...activeItemSpecs.map((s: any) => ({
          label: s.name ? `${s.name} [${s.code}]` : String(s.code),
          value: String(s.code)
        }))
      ],
      value: selectedSpec ? String(selectedSpec) : '',
      onChange: (rawVal) => {
        const val = String(getCleanVal(rawVal) || '');
        setSelectedSpec(val);
      },
      required: false,
      disabled: !selectedDress
    },
    {
      name: 'allowance',
      label: 'Allowance (inches)',
      type: 'text',
      placeholder: 'e.g. 2 or 1.5',
      required: false,
      value: allowance,
      onChange: (val) => setAllowance(val),
      hidden: productType === 'accessories'
    },
    {
      name: 'pattern_code',
      label: 'Pattern Code (Autogenerated)',
      type: 'text',
      value: selectedPattern || nextPatternCode || '001',
      readOnly: true,
      disabled: true,
      required: true
    },
    {
      name: 'art_number',
      label: 'Generated Art Number',
      type: 'text',
      value: (() => {
        if (!selectedDress || !selectedGender) return '';
        const patRaw = (selectedPattern || nextPatternCode || '001').trim();
        const pat = /^\d+$/.test(patRaw) && patRaw.length < 3 ? patRaw.padStart(3, '0') : patRaw;
        const fitCode = 'R';
        const cleanAllowance = allowance && allowance.trim() ? allowance.trim() : '';
        return `${selectedDress}${selectedSpec}-${selectedGender}${pat}-${fitCode}${cleanAllowance}`;
      })(),
      readOnly: true,
      placeholder: 'Format: [item][spec]-[gender][pattern]-[fit][allowance] (e.g. 1A-3053-R2)...',
      required: true
    },
    {
      name: 'hsn_code',
      label: 'HSN / SAC Code',
      type: 'custom',
      render: () => (
        <HsnInputField
          value={hsnCode}
          onChange={(val) => setHsnCode(val)}
          onSelectHsn={(item) => setHsnCode(item.hsn_code)}
          placeholder="e.g. 6205"
        />
      ),
      defaultValue: hsnCode,
      required: false
    },
    {
      name: 'base_size',
      label: currentGarmentDim.isDual
        ? `Base Size (${currentGarmentDim.dim1.label} L ${currentGarmentDim.dim2?.label})`
        : 'Base Size',
      type: currentGarmentDim.isDual ? 'custom' : 'text',
      placeholder: currentGarmentDim.isDual ? `e.g. ${currentGarmentDim.fallback}` : 'e.g. Free Size',
      required: false,
      value: baseSize,
      onChange: (val) => setBaseSize(val),
      render: currentGarmentDim.isDual
        ? () => {
            const parts = String(baseSize || '').split(/\s*(?:[×x]|L)\s*/i).map((s) => s.trim());
            const d1 = parts[0] || '';
            const d2 = parts[1] || '';
            const fbParts = currentGarmentDim.fallback.split(/\s*(?:[×x]|L)\s*/i);
            return (
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <span className="text-[9px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                    {currentGarmentDim.dim1.label} ({currentGarmentDim.dim1.unit || 'in'})
                  </span>
                  <input
                    type="text"
                    value={d1}
                    onChange={(e) => {
                      const next1 = e.target.value;
                      setBaseSize(next1 || d2 ? `${next1}${d2 ? ` L${d2}` : ''}` : '');
                    }}
                    placeholder={`e.g. ${fbParts[0]?.trim() || '38'}`}
                    className="w-full px-3 py-2.5 bg-white border-2 border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
                <span className="pt-5 text-sm font-black text-zinc-400">L</span>
                <div className="flex-1">
                  <span className="text-[9px] font-black uppercase tracking-wider text-zinc-500 block mb-1">
                    {currentGarmentDim.dim2?.label} ({currentGarmentDim.dim2?.unit || 'in'})
                  </span>
                  <input
                    type="text"
                    value={d2}
                    onChange={(e) => {
                      const next2 = e.target.value;
                      setBaseSize(d1 || next2 ? `${d1} L${next2}` : '');
                    }}
                    placeholder={`e.g. ${fbParts[1]?.trim() || '40'}`}
                    className="w-full px-3 py-2.5 bg-white border-2 border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#C82A2B]"
                  />
                </div>
              </div>
            );
          }
        : undefined
    },
    {
      name: 'sam_value',
      label: 'SAM Value',
      type: 'number',
      placeholder: 'e.g. 1.25',
      step: 'any',
      defaultValue: editingProduct?.sam_value !== null && editingProduct?.sam_value !== undefined ? String(editingProduct.sam_value) : ''
    },
    {
      name: 'measurement_type',
      label: 'Measurement Types (Size, custom, or both)',
      type: 'select',
      options: [
        { label: 'Standard Size Chart only', value: 'size' },
        { label: 'Custom Measurements only', value: 'custom' },
        { label: 'Both Size & Custom', value: 'both' }
      ],
      value: measurementType,
      onChange: (val) => setMeasurementType(val),
      required: true
    },
    {
      name: 'other_sizes',
      label: currentGarmentDim.isDual
        ? `Available Sizes (${currentGarmentDim.dim1.label} L ${currentGarmentDim.dim2?.label})`
        : 'Other Sizes',
      type: 'custom',
      className: 'md:col-span-2',
      render: () =>
        currentGarmentDim.isDual && currentGarmentDim.dim2 ? (
          <DualSizeCombinationEditor
            value={otherSizes}
            onChange={(newVal) => setOtherSizes(newVal)}
            dim1Label={currentGarmentDim.dim1.label}
            dim2Label={currentGarmentDim.dim2.label}
            unit={currentGarmentDim.dim1.unit || 'in'}
            dim1Presets={currentGarmentDim.dim1.defaultOptions}
            dim2Presets={currentGarmentDim.dim2.defaultOptions}
          />
        ) : (
          <MultiEntryInput
            value={otherSizes}
            onChange={(newVal) => setOtherSizes(newVal)}
            placeholder="Type a size (e.g. S, L, XL) and press Enter"
            buttonText="Add Size"
          />
        ),
      defaultValue: otherSizes,
      required: false
    },
    ...(productType === 'accessories' ? [
      {
        name: 'name',
        label: 'Accessory Name',
        type: 'text' as const,
        placeholder: 'e.g. Formal Tie',
        required: true,
        defaultValue: editingProduct?.name
      }
    ] : [
      {
        name: 'formatted_product_title',
        label: 'Product Title [Item Specification Gender]',
        type: 'custom' as const,
        className: 'md:col-span-2',
        render: () => {
          const itemObj = (dresses || []).find(d => d.code === selectedDress);
          const specObj = selectedSpec && itemObj?.art_item_specifications?.find((s: any) => s.code === selectedSpec);
          const genderObj = (genders || []).find(g => g.code === selectedGender);
          const itemTitle = itemObj?.name ? (itemObj.name.charAt(0).toUpperCase() + itemObj.name.slice(1).toLowerCase()) : '';
          const specTitle = specObj?.name || '';
          const genderTitle = genderObj?.name || '';
          const fullTitle = [itemTitle, specTitle, genderTitle].filter(Boolean).join(' ');

          return (
            <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-[#C82A2B]">Product Title (Auto-Derived from Art Number)</p>
                <p className="text-sm font-black text-zinc-900 mt-0.5">
                  {fullTitle || <span className="text-zinc-400 font-semibold italic text-xs">Select Item, Specification &amp; Gender to generate title</span>}
                </p>
              </div>
              <span className="text-[9px] font-mono px-2.5 py-1 bg-white border border-zinc-200 rounded-lg text-zinc-600 font-bold uppercase tracking-wider">
                Format: Item Specification Gender
              </span>
            </div>
          );
        }
      }
    ]),

    {
      name: 'description',
      label: 'Description (Multi-Line)',
      type: 'custom',
      className: 'md:col-span-2',
      defaultValue: descLines,
      render: () => (
        <MultiLineDescriptionEditor
          lines={descLines}
          onChange={(newLines) => setDescLines(newLines)}
        />
      )
    },
    {
      name: 'images',
      label: 'Product Images',
      type: 'image-upload',
      maxImages: 5,
      uploadLabel: 'Upload Product Images (up to 5)',
      defaultValue: editingProduct?.images || [],
      className: 'md:col-span-2'
    },
    {
      name: 'main_fabric',
      label: 'Main Fabric Consumption (meters) — Default 58" Width',
      type: 'number',
      placeholder: 'e.g. 1.25',
      defaultValue: editingProduct?.main_fabric !== null && editingProduct?.main_fabric !== undefined ? String(editingProduct.main_fabric) : '',
      required: true,
      step: 'any',
      className: 'md:col-span-2',
      helperText: '⚠️ Standard 58" width length.'
    },
    {
      name: 'attachment_fabrics',
      label: 'Attachment Fabrics',
      type: 'custom',
      className: 'md:col-span-2',
      defaultValue: attachmentFabrics,
      required: false,
      render: (val, onChange) => (
        <AttachmentFabricsEditor
          value={attachmentFabrics}
          onChange={(newAtts) => {
            setAttachmentFabrics(newAtts);
            onChange(newAtts);
          }}
          fabrics={fabrics}
        />
      )
    },
    {
      name: 'trims',
      label: 'Trims & Accessories',
      type: 'custom',
      className: 'md:col-span-2',
      defaultValue: selectedTrims,
      required: false,
      render: (val, onChange) => (
        <TrimsEditor
          value={selectedTrims}
          onChange={(newTrims) => {
            setSelectedTrims(newTrims);
            onChange(newTrims);
          }}
          trimsList={trimsList}
        />
      )
    },
    {
      name: 'class_fabric_consumption',
      label: 'Fabric Consumption details for Classes & Corporate (Optional)',
      type: 'custom',
      className: 'md:col-span-2',
      defaultValue: classFabricConsumption,
      required: false,
      onChange: (val) => setClassFabricConsumption(val),
      render: (val, onChange) => (
        <ClassConsumptionMatrixEditor
          value={val}
          onChange={onChange}
          classesList={CLASSES_LIST}
          attachmentFabrics={attachmentFabrics}
          selectedTrims={selectedTrims}
        />
      )
    },
    {
      name: 'entry_methods',
      label: 'Measurement Entry Logic',
      type: 'checkbox-group',
      options: [
        { label: 'Manual Measurements', value: 'manual' },
        { label: 'US Size Chart Scaling', value: 'us_size_chart' }
      ],
      defaultValue: selectedMethods,
      className: 'md:col-span-2',
      onChange: (val: string[]) => setSelectedMethods(val)
    },
    {
      name: 'size_chart_id',
      label: 'Linked US Size Chart',
      type: 'select',
      options: [
        { label: 'Select Preferred Chart', value: '' },
        ...sizeCharts.map(c => ({
          label: `${c.name}${c.category ? ` (${c.category.replace('_', ' ')})` : (c.gender ? ` (${c.gender})` : '')}`,
          value: c.id
        }))
      ],
      defaultValue: editingProduct?.size_chart_id || '',
      className: 'md:col-span-1',
      disabled: !selectedMethods.includes('us_size_chart')
    },
    {
      name: 'measurements',
      label: 'Required Manual Metrics',
      type: 'checkbox-group',
      options: (
        selectedProductTypeId 
          ? measureConfig.filter(m => !m.product_type_id || String(m.product_type_id) === String(selectedProductTypeId))
          : measureConfig
      ).map(m => {
        const typeObj = m.product_types || productTypes.find(pt => pt.id === m.product_type_id);
        return {
          label: `${m.label}${typeObj ? ` • [${typeObj.name}]` : ''}`,
          value: m.label
        };
      }),
      defaultValue: editingProduct?.measurements || [],
      className: 'md:col-span-2',
      disabled: !selectedMethods.includes('manual')
    },
    {
      name: 'remarks',
      label: 'Remarks & Variant History (Multi-entry record list)',
      type: 'custom',
      className: 'md:col-span-2',
      defaultValue: remarks,
      required: false,
      onChange: (val) => setRemarks(val),
      render: (val, onChange) => {
        let currentRemarksList: RemarkEntry[] = [];
        if (Array.isArray(val)) {
          currentRemarksList = val;
        } else if (val && typeof val === 'object') {
          currentRemarksList = [{
            title: `Remark #1 (${(val as any).type || 'Notes'})`,
            changes: (val as any).type === 'changes' ? ((val as any).text || '') : '',
            added: (val as any).type === 'add' ? ((val as any).text || '') : '',
            removed: (val as any).type === 'remove' ? ((val as any).text || '') : '',
            images: (val as any).images || []
          }];
        }

        const handleAddRemark = () => {
          const newRemark: RemarkEntry = {
            title: `Remark #${currentRemarksList.length + 1}`,
            changes: '',
            added: '',
            removed: '',
            images: []
          };
          onChange([...currentRemarksList, newRemark]);
        };

        const handleUpdateRemark = (index: number, updatedFields: Partial<RemarkEntry>) => {
          const updatedList = currentRemarksList.map((item, idx) => {
            if (idx === index) {
              return { ...item, ...updatedFields };
            }
            return item;
          });
          onChange(updatedList);
        };

        const handleRemoveRemark = (index: number) => {
          const updatedList = currentRemarksList.filter((_, idx) => idx !== index);
          onChange(updatedList);
        };

        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center bg-[#FFF1F1]/10 p-4 rounded-2xl border border-[#C82A2B]/10">
              <div>
                <span className="text-xs font-black text-zinc-900 uppercase tracking-wider block font-sans">Product Remarks History</span>
                <span className="text-[10px] text-zinc-400 font-bold block mt-0.5 font-sans">Manage separate log entries for variant changes, additions, and removals</span>
              </div>
              <button
                type="button"
                onClick={handleAddRemark}
                className="py-2.5 px-5 bg-[#A81D1E] text-white hover:bg-[#8F1618] rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shadow-sm shadow-[#A81D1E]/20 active:scale-95 cursor-pointer"
              >
                <Plus size={14} /> Add Remark Entry
              </button>
            </div>

            {currentRemarksList.length === 0 ? (
              <div className="text-center py-8 bg-zinc-50/50 rounded-2xl border border-dashed border-zinc-200">
                <p className="text-xs text-zinc-400 font-bold italic font-sans">No remarks recorded yet. Click 'Add Remark Entry' to create one.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {currentRemarksList.map((item, index) => (
                  <div key={index} className="p-6 bg-white border border-zinc-150 rounded-3xl shadow-sm hover:shadow-md transition-shadow relative space-y-4">
                    <div className="flex justify-between items-center border-b border-zinc-100 pb-3">
                      <div className="flex-1 max-w-md">
                        <input
                          type="text"
                          value={item.title || ''}
                          onChange={(e) => handleUpdateRemark(index, { title: e.target.value })}
                          placeholder="e.g. Design Variant v2"
                          className="w-full bg-transparent border-b border-dashed border-zinc-200 focus:border-[#C82A2B] focus:outline-none text-xs font-black uppercase tracking-wider text-zinc-900 py-1 font-sans"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveRemark(index)}
                        className="p-2 text-zinc-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-all cursor-pointer"
                        title="Remove this remark"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wider block font-sans">Changes Made</label>
                        <textarea
                          value={item.changes || ''}
                          onChange={(e) => handleUpdateRemark(index, { changes: e.target.value })}
                          placeholder="Dimensions, style updates..."
                          rows={3}
                          className="w-full px-3 py-2 bg-zinc-50 border-2 border-zinc-100 hover:border-[#C82A2B]/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/10 focus:border-[#C82A2B] transition-all text-xs font-bold text-zinc-900 placeholder:text-zinc-400"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wider block font-sans">Items Added</label>
                        <textarea
                          value={item.added || ''}
                          onChange={(e) => handleUpdateRemark(index, { added: e.target.value })}
                          placeholder="New pockets, packaging specs..."
                          rows={3}
                          className="w-full px-3 py-2 bg-zinc-50 border-2 border-zinc-100 hover:border-[#C82A2B]/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/10 focus:border-[#C82A2B] transition-all text-xs font-bold text-zinc-900 placeholder:text-zinc-400"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wider block font-sans">Items Removed</label>
                        <textarea
                          value={item.removed || ''}
                          onChange={(e) => handleUpdateRemark(index, { removed: e.target.value })}
                          placeholder="Old materials, accessory references..."
                          rows={3}
                          className="w-full px-3 py-2 bg-zinc-50 border-2 border-zinc-100 hover:border-[#C82A2B]/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/10 focus:border-[#C82A2B] transition-all text-xs font-bold text-zinc-900 placeholder:text-zinc-400"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-zinc-100 pt-3">
                      <div className="flex justify-between items-center">
                        <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wider block font-sans">
                          Photos / Attachments (Max 4 images)
                        </label>
                        <span className="text-[9px] font-bold text-zinc-400">
                          {(item.images || []).length} of 4 uploaded
                        </span>
                      </div>

                      <div className="flex flex-col gap-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={(item.images || []).length >= 4}
                            onChange={(e) => {
                              const files = Array.from(e.target.files || []);
                              if (files.length === 0) return;

                              const existingImages = item.images || [];
                              if (existingImages.length + files.length > 4) {
                                toast.error('You can upload a maximum of 4 images for this remark entry.');
                                return;
                              }

                              const updatedImages = [...existingImages];
                              let filesProcessed = 0;

                              files.forEach((file) => {
                                const reader = new FileReader();
                                reader.onloadend = () => {
                                  const base64 = reader.result as string;
                                  if (updatedImages.length < 4) {
                                    updatedImages.push(base64);
                                  }
                                  filesProcessed++;
                                  if (filesProcessed === files.length) {
                                    handleUpdateRemark(index, { images: updatedImages });
                                  }
                                };
                                reader.readAsDataURL(file);
                              });
                            }}
                            className="hidden"
                            id={`remarks-file-input-${index}`}
                          />
                          <label
                            htmlFor={`remarks-file-input-${index}`}
                            className={`h-9 px-4 bg-white border-2 border-zinc-200 text-zinc-900 hover:bg-zinc-50 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-sm ${(item.images || []).length >= 4 ? 'opacity-50 cursor-not-allowed' : ''
                              }`}
                          >
                            <Camera size={12} />
                            <span>Upload Remark Images</span>
                          </label>
                        </div>

                        {(item.images || []).length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {(item.images || []).map((img: string, imgIdx: number) => (
                              <div
                                key={imgIdx}
                                className="relative w-14 h-14 rounded-lg overflow-hidden border border-zinc-200 bg-white group shadow-sm"
                              >
                                <img src={img} alt="preview" className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = (item.images || []).filter((_: any, i: number) => i !== imgIdx);
                                    handleUpdateRemark(index, { images: updated });
                                  }}
                                  className="absolute inset-0 bg-red-500/85 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all font-black text-[8px] uppercase cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }
    }
  ];

  const handleAddOrUpdate = async (data: any) => {
    data.product_type = 'readymade';
    const loadingToast = toast.loading(editingProduct ? 'Updating product...' : 'Creating product...');

    // Normalize arrays
    const normalize = (val: any) => {
      if (!val) return [];
      return Array.isArray(val) ? val : [val];
    };

    data.measurements = normalize(data.measurements);
    data.entry_methods = normalize(data.entry_methods);

    if (!data.size_chart_id) data.size_chart_id = null;
    if (!data.main_fabric_id || data.main_fabric_id === '') data.main_fabric_id = null;
    if (!data.button_id || data.button_id === '') data.button_id = null;
    if (!data.thread_id || data.thread_id === '') data.thread_id = null;

    // Process fabric meters as float numbers to support decimals
    data.main_fabric = data.main_fabric !== '' && data.main_fabric !== null && data.main_fabric !== undefined ? parseFloat(data.main_fabric) : 0;
    
    // Dynamic attachment fabrics and trims
    data.attachment_fabrics = attachmentFabrics;
    data.trims = selectedTrims;

    // Map first two attachment fabrics to legacy fields for backward compatibility
    data.attachment_fabric1 = attachmentFabrics[0]?.meters ? parseFloat(attachmentFabrics[0].meters) : null;
    data.attachment_fabric2 = attachmentFabrics[1]?.meters ? parseFloat(attachmentFabrics[1].meters) : null;
    data.attachment_fabric1_id = attachmentFabrics[0]?.fabric_id || null;
    data.attachment_fabric2_id = attachmentFabrics[1]?.fabric_id || null;

    // Map first button and thread trims to legacy fields
    const btnTrim = selectedTrims.find(t => (t.uom || '').toLowerCase() === 'pcs' || (t.name || '').toLowerCase().includes('button') || String(t.trim_id).includes('btn'));
    const thrTrim = selectedTrims.find(t => (t.uom || '').toLowerCase() === 'cones' || (t.name || '').toLowerCase().includes('thread') || String(t.trim_id).includes('thr'));

    data.button_count = btnTrim ? parseInt(btnTrim.count, 10) : 0;
    data.button_id = selectedButtonId || null;
    data.thread_count = thrTrim ? (parseFloat(thrTrim.count) || 0) : 0;
    data.thread_id = selectedThreadId || null;

    if (!data.product_type_id || data.product_type_id === '') data.product_type_id = null;
    else data.product_type_id = parseInt(data.product_type_id);

    // SAM value: send as number or null
    if (!data.sam_value || data.sam_value === '') data.sam_value = null;
    else data.sam_value = parseFloat(data.sam_value);

    data.retail_sam_value = null;
    data.images = data.images || [];

    // Map new fields
    data.other_sizes = otherSizes.trim() || null;
    data.other_fits = null;
    data.measurement_type = measurementType || 'both';
    data.class_fabric_consumption = data.class_fabric_consumption || {};
    data.remarks = remarks && remarks.length > 0 ? remarks : null;

    // Pass selected controlled dropdown IDs
    data.product_type_id = selectedProductTypeId || data.product_type_id || null;
    data.main_fabric_id = selectedFabricId || data.main_fabric_id || null;
    data.button_id = selectedButtonId || data.button_id || null;
    data.thread_id = selectedThreadId || data.thread_id || null;

    // Generate dynamic art_number: [item][specification]-[gender][pattern]-[fit][allowance] (e.g. 1A-3053-R2)
    const effectivePattern = selectedPattern || nextPatternCode || '001';
    const fitCode = 'R';
    data.pattern_code = effectivePattern;
    const cleanAllowance = allowance ? allowance.trim() : '';
    data.allowance = cleanAllowance || null;
    data.art_number = (selectedDress && selectedGender && effectivePattern)
      ? `${selectedDress}${selectedSpec}-${selectedGender}${effectivePattern}-${fitCode}${cleanAllowance || ''}`
      : '';
    const matchedItem = (dresses || []).find(d => d.code === selectedDress);
    if (matchedItem) data.item_id = matchedItem.id;
    let specName = '';
    if (selectedSpec && matchedItem?.art_item_specifications) {
      const matchedSpec = matchedItem.art_item_specifications.find((s: any) => s.code === selectedSpec);
      if (matchedSpec) {
        data.specification_id = matchedSpec.id;
        specName = matchedSpec.name;
      }
    }
    const activeGenders = genders;
    const genderObj = activeGenders.find(g => g.code === selectedGender);
    data.gender = genderObj ? genderObj.name : 'Unisex';

    // Auto-generate product name for Art Number in format: [Gender] [Item] [Specification]
    if (matchedItem || data.art_number) {
      const cleanItemName = matchedItem?.name
        ? (matchedItem.name.charAt(0).toUpperCase() + matchedItem.name.slice(1).toLowerCase())
        : '';
      const cleanSpecName = specName ? specName.trim() : '';
      const cleanGender = data.gender ? data.gender.trim() : '';
      const autoTitle = [cleanGender, cleanItemName, cleanSpecName].filter(Boolean).join(' ');
      if (autoTitle) {
        data.name = autoTitle;
      }
    }

    // Auto-infer category if not present
    if (!data.category) {
      const activeTypes = productTypes;
      const ptName = activeTypes.find(p => p.id?.toString() === selectedProductTypeId)?.name?.toLowerCase() || '';
      if (ptName.includes('pant') || ptName.includes('trouser') || ptName.includes('skirt') || ptName.includes('bottom')) {
        data.category = 'bottom_wear';
      } else if (ptName.includes('tie') || ptName.includes('belt') || ptName.includes('accessory') || productType === 'accessories') {
        data.category = 'accessories';
      } else {
        data.category = 'top_wear';
      }
    }

    // Set base size and fit
    data.base_size = baseSize.trim() || null;
    data.hsn_code = hsnCode.trim() || null;
    data.fit = productType === 'accessories' ? null : 'Regular Fit';
    data.design_number = null;

    // Clean description (multi-line) and specification (single line)
    const pType = data.product_type || productType || 'readymade';
    data.product_type = pType;

    const rawDescList = (descLines && descLines.length > 0 && descLines.some(l => l.trim()))
      ? descLines
      : (Array.isArray(data.description) ? data.description : splitSpecificationLines(data.description));
    const cleanDesc = rawDescList.map((s: any) => (s || '').toString().trim()).filter(Boolean);
    data.description = cleanDesc.length > 0 ? cleanDesc.join('\n') : null;

    // Single-line specification input has been removed
    let existingTags = '';
    if (editingProduct?.materials) {
      const tags = editingProduct.materials.match(/\[[A-Za-z0-9_]+:\s*[^\]]+\]/g);
      if (tags) {
        existingTags = tags.filter((t: string) => !t.startsWith('[ProductType:')).join(' ');
      }
    }
    const ptTag = (pType && pType !== 'readymade') ? `[ProductType: ${pType}]` : '';
    const combinedMat = [ptTag, existingTags].filter(Boolean).join(' ').trim();
    data.materials = combinedMat || null;

    try {
      if (editingProduct) {
        const res = await api.put(`/products/${editingProduct.id}`, data);
        if (res.data?.variant_created) {
          toast.success('Product updated! A new Design Number was auto-created for the changed button/thread combination.', { id: loadingToast, duration: 5000 });
        } else {
          toast.success('Product updated!', { id: loadingToast });
        }
      } else {
        await api.post('/products', data);
        toast.success('Product created!', { id: loadingToast });
      }
      setIsAdding(false);
      setEditingProduct(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Operation failed', { id: loadingToast });
    }
  };

  const handleConfirmedDelete = async () => {
    if (!deleteConfirm.id) return;
    executeConfirmedDelete(deleteConfirm.id);
  };

  const executeConfirmedDelete = async (productId?: number | null) => {
    if (!productId) return;
    const loadingToast = toast.loading('Deleting product...');
    try {
      await api.delete(`/products/${productId}`);
      toast.success('Product permanently removed', { id: loadingToast });
      setSelectedProductForDetails(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete product', { id: loadingToast });
    } finally {
      setDeleteVerification({ step: 1, product: null });
      setDeleteConfirm({ isOpen: false, id: null });
    }
  };

  const getFabricDetails = (fabricId?: string | number | null) => {
    if (!fabricId) return null;
    return fabrics.find(f => String(f.id) === String(fabricId));
  };

  const getResolvedProductTypeName = (product: Product) => {
    if (product.product_types?.name) return product.product_types.name;
    if (product.product_type_id) {
      const pt = productTypes.find(t => String(t.id) === String(product.product_type_id));
      if (pt) return pt.name;
    }
    const parsed = parseMaterialsField(product.materials);
    if (parsed.type) return parsed.type;
    return product.category ? product.category.replace(/_/g, ' ') : '—';
  };

  // Readymades table filters: Gender, Item, Specification
  const [filterGender, setFilterGender] = useState<string>('ALL');
  const [filterDress, setFilterDress] = useState<string>('ALL');
  const [filterSpecification, setFilterSpecification] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const uniqueGenders = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    // Preserve Art No Hub gender order first
    (genders || []).forEach(g => {
      if (g.name && !seen.has(g.name)) {
        seen.add(g.name);
        list.push(g.name);
      }
    });
    // Append any extra genders from existing products
    (products || []).forEach(p => {
      if (p.gender && !seen.has(p.gender)) {
        seen.add(p.gender);
        list.push(p.gender);
      }
    });
    return list;
  }, [genders, products]);

  const doesProductMatchGender = (p: Product, targetGenderVal: string): boolean => {
    if (!targetGenderVal || targetGenderVal === 'ALL') return true;
    const targetGender = targetGenderVal.toLowerCase().trim();
    const pGender = (p.gender || '').toLowerCase().trim();
    const matchedGenderObj = (genders || []).find(g =>
      (g.name && g.name.toLowerCase().trim() === targetGender) ||
      (g.code && g.code.toLowerCase().trim() === targetGender)
    );
    const matchCode = matchedGenderObj?.code?.toLowerCase().trim();
    const matchName = matchedGenderObj?.name?.toLowerCase().trim();
    return (
      pGender === targetGender ||
      Boolean(matchCode && pGender === matchCode) ||
      Boolean(matchName && pGender === matchName)
    );
  };

  const doesProductMatchItem = (p: Product, targetItemVal: string): boolean => {
    if (!targetItemVal || targetItemVal === 'ALL') return true;
    const target = targetItemVal.toLowerCase().trim();
    const parsed = parseArtNumber(p.art_number || '', dresses, genders, patterns);
    const pItemCode = (parsed.itemCode || parsed.dressCode || '').toLowerCase().trim();
    const matchedItem = (dresses || []).find(d =>
      String(d.code).toLowerCase().trim() === pItemCode ||
      String(d.id) === String(p.item_id)
    );
    const itemName = (matchedItem?.name || '').toLowerCase().trim();
    return (
      pItemCode === target ||
      itemName === target ||
      String(p.item_id).toLowerCase().trim() === target
    );
  };

  // Item options for the filter: when a Gender is selected, strictly show items available for that Gender
  const uniqueItemOptions = useMemo(() => {
    const formatItemTitle = (name: string) => {
      if (!name) return '';
      const trimmed = name.trim();
      if (trimmed.toUpperCase() === 'T-SHIRT') return 'T-Shirt';
      return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
    };

    const map = new Map<string, { code: string; name: string }>(); // code -> { code, name }

    if (filterGender === 'ALL') {
      // 1. From master garment items (art_items / dresses)
      (dresses || []).forEach(d => {
        const code = String(d.code || '').trim();
        if (!code) return;
        const rawName = d.name || code;
        map.set(code, {
          code,
          name: formatItemTitle(rawName)
        });
      });

      // 2. Resolve item codes from any existing products' art numbers if not already in master
      (products || []).forEach(p => {
        if (p.art_number) {
          const parsed = parseArtNumber(p.art_number, dresses, genders, patterns);
          const itemCode = parsed.itemCode || parsed.dressCode;
          if (itemCode && !map.has(itemCode)) {
            let fallbackName = itemCode;
            if (itemCode === '1') fallbackName = 'Shirt';
            else if (itemCode === '2') fallbackName = 'Trouser';
            else if (itemCode === '3') fallbackName = 'Blazer';
            else if (itemCode === '4') fallbackName = 'T-Shirt';
            else if (itemCode === '5') fallbackName = 'Skirt';
            map.set(itemCode, {
              code: itemCode,
              name: formatItemTitle(fallbackName)
            });
          }
        }
      });
    } else {
      // Gender selected: strictly list items that have products for the selected gender
      (products || []).forEach(p => {
        if (!doesProductMatchGender(p, filterGender)) return;
        const parsed = parseArtNumber(p.art_number || '', dresses, genders, patterns);
        const pItemCode = String(parsed.itemCode || parsed.dressCode || '').trim();
        const matchedItem = (dresses || []).find(d =>
          (pItemCode && String(d.code).toLowerCase().trim() === pItemCode.toLowerCase()) ||
          String(d.id) === String(p.item_id)
        );
        const code = String(matchedItem?.code || pItemCode || p.item_id || '').trim();
        if (!code || map.has(code)) return;

        let rawName = matchedItem?.name || code;
        if (!matchedItem) {
          if (code === '1') rawName = 'Shirt';
          else if (code === '2') rawName = 'Trouser';
          else if (code === '3') rawName = 'Blazer';
          else if (code === '4') rawName = 'T-Shirt';
          else if (code === '5') rawName = 'Skirt';
        }
        map.set(code, {
          code,
          name: formatItemTitle(rawName)
        });
      });
    }

    const hubIndexMap = new Map<string, number>();
    (dresses || []).forEach((d: any, idx: number) => {
      if (d.code) hubIndexMap.set(String(d.code).toLowerCase().trim(), idx);
    });

    return Array.from(map.values())
      .map(item => ({
        label: item.name,
        value: item.code
      }))
      .sort((a, b) => {
        const idxA = hubIndexMap.get(String(a.value).toLowerCase().trim()) ?? Number.MAX_SAFE_INTEGER;
        const idxB = hubIndexMap.get(String(b.value).toLowerCase().trim()) ?? Number.MAX_SAFE_INTEGER;
        if (idxA !== idxB) return idxA - idxB;
        return a.label.localeCompare(b.label);
      });
  }, [filterGender, dresses, products, genders, patterns]);

  // Reset item filter if selected item is not available for the newly selected gender
  useEffect(() => {
    if (filterDress !== 'ALL' && !uniqueItemOptions.some(opt => opt.value === filterDress)) {
      setFilterDress('ALL');
    }
  }, [filterGender, uniqueItemOptions, filterDress]);

  // Specification options for filter: strictly scoped to the selected Item (and Gender if selected)
  const uniqueSpecifications = useMemo(() => {
    if (filterDress === 'ALL') return [];

    const set = new Set<string>();
    const target = filterDress.toLowerCase().trim();

    const matchedItem = (dresses || []).find((d: any) =>
      String(d.code).toLowerCase().trim() === target ||
      String(d.id).toLowerCase().trim() === target ||
      (d.name && d.name.toLowerCase().trim() === target)
    );

    if (filterGender === 'ALL' && matchedItem && Array.isArray(matchedItem.art_item_specifications)) {
      matchedItem.art_item_specifications.forEach((s: any) => {
        if (s.name && String(s.name).trim()) {
          set.add(String(s.name).trim());
        }
      });
    }

    // Add specifications from products matching the selected Item (and selected Gender when set)
    (products || []).forEach((p) => {
      if (!doesProductMatchGender(p, filterGender)) return;
      if (!doesProductMatchItem(p, filterDress)) return;

      const specObj = getItemSpecDisplayName(p, dresses);
      const specName = specObj?.name || (p as any).specification;
      if (specName && String(specName).trim()) {
        set.add(String(specName).trim());
      }
    });

    const specOrderMap = new Map<string, number>();
    if (matchedItem && Array.isArray(matchedItem.art_item_specifications)) {
      matchedItem.art_item_specifications.forEach((s: any, idx: number) => {
        if (s.name && String(s.name).trim()) {
          specOrderMap.set(String(s.name).toLowerCase().trim(), idx);
        }
      });
    }

    return Array.from(set).sort((a, b) => {
      const idxA = specOrderMap.get(a.toLowerCase().trim()) ?? Number.MAX_SAFE_INTEGER;
      const idxB = specOrderMap.get(b.toLowerCase().trim()) ?? Number.MAX_SAFE_INTEGER;
      if (idxA !== idxB) return idxA - idxB;
      return a.localeCompare(b);
    });
  }, [filterGender, filterDress, dresses, products, genders, patterns]);

  // Reset specification filter when item changes or if the selected specification is invalid for the new item/gender
  useEffect(() => {
    if (filterDress === 'ALL') {
      if (filterSpecification !== 'ALL') {
        setFilterSpecification('ALL');
      }
    } else {
      if (filterSpecification !== 'ALL' && !uniqueSpecifications.includes(filterSpecification)) {
        setFilterSpecification('ALL');
      }
    }
  }, [filterDress, uniqueSpecifications, filterSpecification]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // 1. Gender Filter
      if (!doesProductMatchGender(p, filterGender)) return false;

      // 2. Item Filter (filters by distinct master garment item)
      if (!doesProductMatchItem(p, filterDress)) return false;

      // 3. Specification Filter
      if (filterSpecification !== 'ALL') {
        const targetSpec = filterSpecification.toLowerCase().trim();
        const specObj = getItemSpecDisplayName(p, dresses);
        const specName = (specObj?.name || (p as any).specification || '').toLowerCase().trim();
        const specCode = (specObj?.code || '').toLowerCase().trim();

        const matches = specName === targetSpec || (specCode && specCode === targetSpec);
        if (!matches) return false;
      }

      // Search term filter
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matches =
          (p.name || '').toLowerCase().includes(term) ||
          (p.art_number || '').toLowerCase().includes(term) ||
          (p.description || '').toLowerCase().includes(term) ||
          (p.materials || '').toLowerCase().includes(term) ||
          (p.base_size || '').toLowerCase().includes(term) ||
          (p.gender || '').toLowerCase().includes(term) ||
          getResolvedProductTypeName(p).toLowerCase().includes(term);
        if (!matches) return false;
      }
      return true;
    });
  }, [products, genders, dresses, patterns, filterGender, filterDress, filterSpecification, searchTerm]);

  const printTriggerRef = useRef<(() => void) | null>(null);
  const userReportTriggerRef = useRef<(() => void) | null>(null);
  const handlePrintReadymades = (sortedData?: Product[], sortInfo?: SortInfo<Product>) => {
    const dataToPrint = sortedData && sortedData.length > 0 ? sortedData : filteredProducts;
    const rowsHtml = dataToPrint.map((p, idx) => `
      <tr>
        <td style="border: 1px solid #ddd; padding: 8px; font-weight: bold; text-align: center;">${idx + 1}</td>
        <td style="border: 1px solid #ddd; padding: 8px; font-weight: 700;">${getProductDisplayName(p, dresses, genders) || '—'}</td>
        <td style="border: 1px solid #ddd; padding: 8px; font-family: monospace; font-weight: 800; color: #9E1B1D;">${p.art_number || '—'}</td>
        <td style="border: 1px solid #ddd; padding: 8px;">${p.description || '—'}</td>
        <td style="border: 1px solid #ddd; padding: 8px; font-weight: 700; text-align: center;">${p.base_size ? normalizeSize(p.base_size) : '—'}</td>
      </tr>
    `).join('');

    const html = `<!DOCTYPE html>
<html>
<head>
  <title>Readymades Catalog</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #1e293b; }
    h1 { margin: 0 0 6px 0; color: #9E1B1D; font-size: 22px; font-style: italic; }
    p { margin: 0 0 16px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #64748b; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 10px; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #475569; }
    td { border: 1px solid #e2e8f0; padding: 8px 10px; }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <h1>Readymades Catalog</h1>
  <p>Generated on ${formatDate(new Date())} | Total Items: ${dataToPrint.length}${sortInfo?.headerLabel && sortInfo.headerLabel !== 'Default' ? ` | Sorted by: ${sortInfo.headerLabel} (${sortInfo.direction === 'asc' ? 'Ascending' : 'Descending'})` : ''}</p>
  <table>
    <thead>
      <tr>
        <th style="width: 40px; text-align: center;">#</th>
        <th>Item Name</th>
        <th>Art No.</th>
        <th>Description</th>
        <th style="text-align: center;">Base Size</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="5" style="text-align:center; padding: 20px;">No readymades found</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;

    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.write(html);
      printWin.document.close();
      setTimeout(() => {
        printWin.focus();
        printWin.print();
      }, 250);
    }
  };

  const columns: Column<Product>[] = [
    {
      header: 'Art No.',
      className: 'whitespace-nowrap px-5 min-w-[140px] w-[150px] text-center align-middle',
      accessor: (p) => (
        <div className="flex items-center justify-center">
          <span className="font-normal text-[#9E1B1D] whitespace-nowrap">
            {p.art_number || '—'}
          </span>
        </div>
      ),
      sortValue: (p) => p.art_number
    },
    {
      header: 'Item Name',
      className: 'text-left align-middle',
      accessor: (p) => {
        const fullName = getProductDisplayName(p, dresses, genders);
        const itemImgs = parseImageGallery(p.images);
        const hasImg = itemImgs.length > 0;
        return (
          <div className="flex items-center justify-start gap-3">
            <div
              className={`w-12 h-12 rounded-xl bg-zinc-50 border border-zinc-200 overflow-hidden shrink-0 flex items-center justify-center transition-all ${
                hasImg ? 'cursor-zoom-in hover:border-[#9E1B1D]/40 hover:shadow-sm' : ''
              }`}
              onClick={
                hasImg
                  ? (e) => {
                      e.stopPropagation();
                      setActiveDetailImageIndex(0);
                      setLightboxData({
                        images: itemImgs,
                        title: fullName || p.name || ''
                      });
                      setIsLightboxOpen(true);
                    }
                  : undefined
              }
              title={hasImg ? 'Click to enlarge image' : undefined}
            >
              {hasImg ? (
                <img
                  src={itemImgs[0]}
                  alt={fullName || p.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Box size={18} className="text-zinc-400" />
              )}
            </div>
            <div>
              <p className="font-black text-sm tracking-tight text-zinc-900">{fullName}</p>
            </div>
          </div>
        );
      },
      sortValue: (p) => getProductDisplayName(p, dresses, genders)
    },
    {
      header: 'Description',
      className: 'text-left align-middle',
      accessor: (p) => {
        const descText = formatSpecificationDisplay(p.description, '—');
        return (
          <div className="max-w-xs text-left">
            <p className="text-xs font-medium text-zinc-600 line-clamp-2" title={descText}>
              {descText}
            </p>
          </div>
        );
      },
      sortValue: (p) => p.description || ''
    },
    {
      header: 'Base Size',
      className: 'text-center align-middle',
      accessor: (p) => (
        <div className="flex items-center justify-center">
          {p.base_size ? (
            <span className="px-3 py-1 bg-zinc-100 border border-zinc-200 rounded-xl text-xs font-black text-zinc-900">
              {normalizeSize(p.base_size)}
            </span>
          ) : (
            <span className="text-xs text-zinc-350 italic">—</span>
          )}
        </div>
      ),
      sortValue: (p) => p.base_size || ''
    }
  ];

  if (isAdding) {
    return (
      <div className="py-6 px-2 sm:px-4 animate-in zoom-in duration-500">
        <DynamicForm
          title={editingProduct ? "Edit Product Details" : "New Product Specification"}
          subtitle={editingProduct ? `Refining ${getProductDisplayName(editingProduct, dresses, genders)}` : "Define a new article for the catalog"}
          fields={productFields}
          onSubmit={handleAddOrUpdate}
          onCancel={() => {
            setIsAdding(false);
            setEditingProduct(null);
          }}
          submitLabel={editingProduct ? "Save Updates" : "Register Product"}
          columns={2}
          maxWidthClass="max-w-7xl 2xl:max-w-[1440px] w-full"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">Readymades</h1>
          </div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#9E1B1D] mt-1 opacity-80">Readymades Specification Hub</p>
        </div>
        
        {/* Catalog Navigation & Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {canEdit && (
            <Button
              onClick={() => {
                setEditingProduct(null);
                setIsAdding(true);
                fetchData();
              }}
              className="h-14 px-8 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-[1.25rem] font-black uppercase tracking-[0.15em] text-[11px] shadow-xl shadow-[#C82A2B]/25 gap-2 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Plus size={18} strokeWidth={3} />
              New Readymade
            </Button>
          )}

          <PageActionsMenu
            onPrint={() => {
              if (printTriggerRef.current) {
                printTriggerRef.current();
              } else {
                handlePrintReadymades(filteredProducts);
              }
            }}
            printLabel="Print Readymades"
            onUserReport={() => userReportTriggerRef.current?.()}
            userReportLabel="My Report"
            extraActions={[
              {
                label: 'ART Number Hub',
                description: 'Prefixes, Patterns & Fits',
                href: '/admin/art-number-hub',
                icon: <Bookmark size={16} className="text-[#9E1B1D]" />
              },
              {
                label: 'Design Numbers',
                description: 'DNS & DNG Configs',
                href: '/admin/design-numbers',
                icon: <Sparkles size={16} className="text-[#9E1B1D]" />
              }
            ]}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredProducts}
        isLoading={isLoading}
        searchPlaceholder="Search"
        onSearch={setSearchTerm}
        onPrint={handlePrintReadymades}
        hideTablePrint={true}
        printTriggerRef={printTriggerRef}
        userReportTriggerRef={userReportTriggerRef}
        onRowClick={canViewDetails ? (product) => setSelectedProductForDetails(product) : undefined}
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            {/* 1. Gender Filter */}
            <FilterDropdown
              label="Gender"
              allLabel="All Genders"
              value={filterGender}
              onChange={setFilterGender}
              options={uniqueGenders}
            />

            {/* 2. Item Filter */}
            <FilterDropdown
              label="Item"
              allLabel="All Items"
              value={filterDress}
              onChange={setFilterDress}
              options={uniqueItemOptions}
              maxWidth="max-w-[220px]"
              searchable={true}
            />

            {/* 3. Specification Filter */}
            <FilterDropdown
              label="Specification"
              allLabel={
                filterDress === 'ALL'
                  ? 'Select Item First'
                  : uniqueSpecifications.length === 0
                  ? 'No Specifications'
                  : 'All Specifications'
              }
              disabled={filterDress === 'ALL' || uniqueSpecifications.length === 0}
              value={filterSpecification}
              onChange={setFilterSpecification}
              options={uniqueSpecifications}
              maxWidth="max-w-[220px]"
              searchable={true}
            />

            {(filterGender !== 'ALL' || filterDress !== 'ALL' || filterSpecification !== 'ALL') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilterGender('ALL');
                  setFilterDress('ALL');
                  setFilterSpecification('ALL');
                }}
                className="h-10 px-3 rounded-xl border border-dashed border-zinc-300 text-zinc-500 hover:text-zinc-900 hover:border-zinc-400 text-xs font-semibold gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Product Details Modal */}
      {canViewDetails && selectedProductForDetails && (() => {
        const productImages = parseImageGallery(selectedProductForDetails.images);
        const currentActiveImg = productImages[activeDetailImageIndex] || productImages[0] || null;
        const mainFabricDetails = getFabricDetails(selectedProductForDetails.main_fabric || selectedProductForDetails.main_fabric_id);
        const resolvedTypeName = getResolvedProductTypeName(selectedProductForDetails);
        const parsedSpec = parseMaterialsField(selectedProductForDetails.materials).materials || selectedProductForDetails.materials || '';

        return (
          <div 
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
            onClick={() => {
              setSelectedProductForDetails(null);
              setIsDetailsActionsOpen(false);
            }}
          >
            <div 
              className="bg-white w-full max-w-5xl max-h-[92vh] rounded-[2rem] shadow-2xl border border-zinc-200/90 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="p-5 sm:p-6 border-b border-zinc-150 flex items-start justify-between gap-4 bg-gradient-to-r from-zinc-50/90 to-white">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 bg-[#C82A2B]/10 border border-[#C82A2B]/20 rounded-xl text-xs font-mono font-black text-[#9E1B1D] tracking-wider inline-flex items-center gap-1.5">
                      {selectedProductForDetails.art_number || 'NO ART NUMBER'}
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedProductForDetails.art_number) {
                            navigator.clipboard.writeText(selectedProductForDetails.art_number);
                            setIsCopiedArtNo(true);
                            setTimeout(() => setIsCopiedArtNo(false), 2000);
                            toast.success('Art number copied to clipboard');
                          }
                        }}
                        className="text-[#9E1B1D]/60 hover:text-[#9E1B1D] p-0.5 rounded transition cursor-pointer"
                        title="Copy Art Number"
                      >
                        {isCopiedArtNo ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                      </button>
                    </span>

                    <span className="px-2.5 py-0.5 bg-zinc-100 border border-zinc-200 text-zinc-700 rounded-lg text-[10px] font-black uppercase tracking-wider">
                      {selectedProductForDetails.gender || 'Universal'}
                    </span>

                    <span className="px-2.5 py-0.5 bg-zinc-100 border border-zinc-200 text-zinc-700 rounded-lg text-[10px] font-black uppercase tracking-wider">
                      {resolvedTypeName}
                    </span>

                    {selectedProductForDetails.base_size && (
                      <span className="px-2.5 py-0.5 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg text-[10px] font-black uppercase tracking-wider">
                        Base Size: {normalizeSize(selectedProductForDetails.base_size)}
                      </span>
                    )}

                    {selectedProductForDetails.fit && (
                      <span className="px-2.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-700 rounded-lg text-[10px] font-black uppercase tracking-wider">
                        Fit: {selectedProductForDetails.fit}
                      </span>
                    )}
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-900 truncate">
                    {getProductDisplayName(selectedProductForDetails, dresses, genders)}
                  </h2>
                </div>

                {/* Header Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setQrItem({
                        itemType: 'readymade',
                        id: selectedProductForDetails.id,
                        name: selectedProductForDetails.name,
                        code: selectedProductForDetails.art_number,
                        subtitle: selectedProductForDetails.gender || undefined,
                        category: (selectedProductForDetails as any).product_types?.name || selectedProductForDetails.category || undefined,
                        size: selectedProductForDetails.base_size || undefined,
                        hsn_code: (selectedProductForDetails as any).hsn_code || undefined,
                        rate: (selectedProductForDetails as any).selling_price || (selectedProductForDetails as any).cost_price || (selectedProductForDetails as any).base_price || undefined,
                        uom: 'Pcs',
                        description: selectedProductForDetails.description || undefined,
                      })
                    }
                    className="h-10 px-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black uppercase tracking-wider text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <QrCode size={13} />
                    <span>Display QR</span>
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditVerificationProduct(selectedProductForDetails);
                        setIsDetailsActionsOpen(false);
                      }}
                      className="h-10 px-4 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-xl font-black uppercase tracking-wider text-xs shadow-md shadow-[#C82A2B]/20 flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <Edit2 size={13} />
                      <span>Edit Article</span>
                    </button>
                  )}

                  {canEdit && (
                    <div className="relative" ref={detailsActionsRef}>
                      <button
                        type="button"
                        onClick={() => setIsDetailsActionsOpen(prev => !prev)}
                        className="h-10 w-10 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl text-zinc-600 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                        title="More Options"
                      >
                        <MoreHorizontal size={16} />
                      </button>

                      {isDetailsActionsOpen && (
                        <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-2xl shadow-xl border border-zinc-200 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                          <button
                            type="button"
                            onClick={() => {
                              setIsDetailsActionsOpen(false);
                              setDeleteVerification({ step: 1, product: selectedProductForDetails });
                            }}
                            className="w-full px-4 py-2.5 text-left text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                            <span>Delete Article</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductForDetails(null);
                      setIsDetailsActionsOpen(false);
                    }}
                    className="w-10 h-10 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-500 hover:text-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
                    title="Close Details"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-6">
                {/* 1. HERO SHOWCASE: Images on Left, Core Specs & Overview on Right */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left Column: Visual Photos Gallery */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="relative aspect-4/3 sm:aspect-square w-full rounded-2xl bg-zinc-50 border border-zinc-200/90 overflow-hidden flex items-center justify-center group shadow-inner">
                      {currentActiveImg ? (
                        <>
                          <img
                            src={currentActiveImg}
                            alt={selectedProductForDetails.name}
                            className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setLightboxData({
                                images: productImages,
                                title: getProductDisplayName(selectedProductForDetails, dresses, genders)
                              });
                              setIsLightboxOpen(true);
                            }}
                            className="absolute bottom-3 right-3 px-3 py-1.5 bg-black/70 hover:bg-black/90 text-white rounded-xl backdrop-blur-xs text-xs font-bold flex items-center gap-1.5 shadow-md transition cursor-pointer"
                            title="Click to Enlarge Fullscreen"
                          >
                            <Maximize2 size={13} />
                            <span className="text-[10px] font-black uppercase tracking-wider">Enlarge</span>
                          </button>
                          {productImages.length > 1 && (
                            <span className="absolute top-3 left-3 px-2.5 py-1 bg-black/60 text-white text-[10px] font-black uppercase tracking-wider rounded-lg backdrop-blur-xs">
                              {activeDetailImageIndex + 1} / {productImages.length}
                            </span>
                          )}
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center p-6 text-zinc-400">
                          <div className="w-16 h-16 rounded-2xl bg-zinc-100 flex items-center justify-center text-zinc-400 mb-2">
                            <Box size={32} />
                          </div>
                          <p className="text-xs font-bold text-zinc-600">No Product Photos</p>
                          <p className="text-[10px] text-zinc-400 mt-0.5">Click "Edit Article" to upload garment photos</p>
                        </div>
                      )}
                    </div>

                    {/* Thumbnail Strip */}
                    {productImages.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                        {productImages.map((imgUrl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setActiveDetailImageIndex(idx)}
                            className={`w-16 h-16 rounded-xl border-2 overflow-hidden shrink-0 transition-all cursor-pointer ${
                              activeDetailImageIndex === idx
                                ? 'border-[#C82A2B] ring-2 ring-[#C82A2B]/20 shadow-sm scale-105'
                                : 'border-zinc-200 opacity-60 hover:opacity-100'
                            }`}
                          >
                            <img src={imgUrl} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Key Identity, Description & Quick Metrics */}
                  <div className="lg:col-span-7 space-y-4">
                    {/* Item Specification Card */}
                    {(() => {
                      const spec = getItemSpecDisplayName(selectedProductForDetails, dresses);
                      if (!spec) return null;
                      return (
                        <div className="p-4 bg-amber-50/70 rounded-2xl border border-amber-200/70 space-y-1">
                          <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-900 flex items-center gap-1.5">
                            <Scissors size={13} className="text-amber-700" />
                            Item Specification
                          </h4>
                          <p className="text-xs text-amber-950 font-black flex items-center gap-2">
                            {spec.code && (
                              <span className="font-mono bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded text-[10px]">[{spec.code}]</span>
                            )}
                            <span>{spec.name}</span>
                          </p>
                        </div>
                      );
                    })()}

                    {/* Description Card (Multi-Line) */}
                    <div className="p-4 bg-zinc-50/80 rounded-2xl border border-zinc-200/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-[#9E1B1D] flex items-center gap-1.5">
                          <FileText size={13} className="text-[#C82A2B]" />
                          Product Description
                        </h4>
                        {(() => {
                          const lines = splitSpecificationLines(selectedProductForDetails.description);
                          if (lines.length <= 0) return null;
                          return (
                            <span className="text-[10px] font-mono font-bold text-zinc-400">
                              {lines.length} {lines.length === 1 ? 'Line' : 'Lines'}
                            </span>
                          );
                        })()}
                      </div>
                      {(() => {
                        const lines = splitSpecificationLines(selectedProductForDetails.description);
                        if (lines.length > 0) {
                          return (
                            <div className="space-y-1.5 pt-0.5">
                              {lines.map((line, idx) => (
                                <div key={idx} className="flex items-start gap-2 text-xs font-semibold text-zinc-800">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#C82A2B] mt-1.5 shrink-0" />
                                  <span className="leading-snug">{line}</span>
                                </div>
                              ))}
                            </div>
                          );
                        }
                        return (
                          <p className="text-xs text-zinc-400 italic">No description entered for this article.</p>
                        );
                      })()}
                    </div>

                    {/* Quick Metric Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div className="p-3 bg-white rounded-xl border border-zinc-200 shadow-2xs">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Art Number</p>
                        <p className="text-xs font-mono font-black text-zinc-900 mt-0.5 truncate">{selectedProductForDetails.art_number || '—'}</p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-zinc-200 shadow-2xs">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Design Number</p>
                        <p className="text-xs font-black text-zinc-800 mt-0.5 truncate">{selectedProductForDetails.design_number || 'Standard'}</p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-zinc-200 shadow-2xs">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Base Size</p>
                        <p className="text-xs font-black text-zinc-800 mt-0.5">{selectedProductForDetails.base_size ? normalizeSize(selectedProductForDetails.base_size) : '—'}</p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-zinc-200 shadow-2xs">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">HSN Code</p>
                        <p className="text-xs font-black font-mono text-[#C82A2B] mt-0.5">{selectedProductForDetails.hsn_code || '—'}</p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-zinc-200 shadow-2xs">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Fit & Allowance</p>
                        <p className="text-xs font-black text-zinc-800 mt-0.5 truncate">
                          {selectedProductForDetails.fit || 'Standard'}{selectedProductForDetails.allowance !== null && selectedProductForDetails.allowance !== undefined && selectedProductForDetails.allowance !== '' ? ` (${selectedProductForDetails.allowance}")` : ''}
                        </p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-zinc-200 shadow-2xs">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Standard SAM</p>
                        <p className="text-xs font-black text-[#9E1B1D] mt-0.5">
                          {selectedProductForDetails.sam_value ? `${selectedProductForDetails.sam_value} mins` : '—'}
                        </p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-zinc-200 shadow-2xs">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Retail SAM</p>
                        <p className="text-xs font-black text-[#9E1B1D] mt-0.5">
                          {selectedProductForDetails.retail_sam_value ? `${selectedProductForDetails.retail_sam_value} mins` : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. GARMENT MEASUREMENTS & GRADE SPECS SECTION */}
                {((selectedProductForDetails.measurements && selectedProductForDetails.measurements.length > 0) ||
                  (selectedProductForDetails.remarks && selectedProductForDetails.remarks.some((r: any) => (r.title || '').toLowerCase().includes('measurement')))) && (() => {
                  const measureRemark = selectedProductForDetails.remarks?.find((r: any) => 
                    (r.title || '').toLowerCase().includes('measurement') || (r.text || '').toLowerCase().includes('measurement')
                  );
                  
                  const realMetricPairs: { label: string; value: string }[] = [];
                  if (measureRemark?.text) {
                    const lines = measureRemark.text.split('\n');
                    lines.forEach((l: string) => {
                      const match = l.match(/[•\-*]?\s*([^:]+):\s*(.+)/);
                      if (match && !match[1].toLowerCase().includes('real garment')) {
                        realMetricPairs.push({ label: match[1].trim(), value: match[2].trim() });
                      }
                    });
                  }

                  return (
                    <div className="space-y-3 pt-2 border-t border-zinc-150">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-[#9E1B1D] flex items-center gap-1.5">
                          <Ruler size={13} className="text-[#C82A2B]" />
                          Garment Real Measurements & Grade Specs
                        </h4>
                        {selectedProductForDetails.base_size && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#C82A2B]/10 text-[#9E1B1D]">
                            Base Size: {normalizeSize(selectedProductForDetails.base_size)} {selectedProductForDetails.allowance !== null && selectedProductForDetails.allowance !== undefined && selectedProductForDetails.allowance !== '' ? `(Allowance +${selectedProductForDetails.allowance}")` : ''}
                          </span>
                        )}
                      </div>

                      {/* Real Garment Measurement Spec Grid */}
                      {realMetricPairs.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {realMetricPairs.map((pair, idx) => (
                            <div key={idx} className="p-2.5 bg-zinc-50 rounded-xl border border-zinc-200 shadow-2xs">
                              <p className="text-[9px] font-black uppercase tracking-wider text-zinc-400 truncate">{pair.label}</p>
                              <p className="text-xs font-mono font-black text-zinc-900 mt-0.5">{pair.value}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Required Tailor Metric Labels */}
                      {selectedProductForDetails.measurements && selectedProductForDetails.measurements.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider">Required Tailor Metrics:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedProductForDetails.measurements.map((metric: string, idx: number) => (
                              <span key={idx} className="px-2 py-0.5 bg-white border border-zinc-200 rounded-lg text-[10px] font-mono font-bold text-zinc-700 shadow-2xs">
                                {metric}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 3. FABRICS & BOM SECTION */}
                <div className="space-y-3 pt-2 border-t border-zinc-150">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-[#9E1B1D]">
                    Fabrics & BOM Consumption
                  </h4>
                  
                  {/* Primary Shell Fabric */}
                  <div className="p-4 bg-zinc-50/70 rounded-2xl border border-zinc-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="px-2 py-0.5 bg-[#C82A2B]/10 text-[#9E1B1D] rounded-md text-[9px] font-black uppercase tracking-wider">
                        Primary Shell Fabric
                      </span>
                      <h5 className="text-xs font-black text-zinc-900 mt-1">
                        {mainFabricDetails?.item_name || mainFabricDetails?.name || 'Primary Fabric Assigned'}
                      </h5>
                      <p className="text-[10px] text-zinc-400 font-medium">
                        {[
                          mainFabricDetails?.fabric_type && `Type: ${mainFabricDetails.fabric_type}`,
                          mainFabricDetails?.brand && `Brand: ${mainFabricDetails.brand}`,
                          mainFabricDetails?.quality_name && `Quality: ${mainFabricDetails.quality_name}`,
                          mainFabricDetails?.shade && `Shade: ${mainFabricDetails.shade}`,
                          mainFabricDetails?.width && `Width: ${mainFabricDetails.width}"`
                        ].filter(Boolean).join(' • ') || 'No extra fabric specs'}
                      </p>
                    </div>
                    {mainFabricDetails?.colour && (
                      <span className="px-2.5 py-1 bg-white rounded-xl text-xs font-bold text-zinc-700 border border-zinc-200 shadow-2xs">
                        Colour: {mainFabricDetails.colour}
                      </span>
                    )}
                  </div>

                  {/* Attachment Fabrics List */}
                  {selectedProductForDetails.attachment_fabrics && selectedProductForDetails.attachment_fabrics.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                        Attachment & Contrast Fabrics
                      </p>
                      <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-2xl overflow-hidden bg-white">
                        {selectedProductForDetails.attachment_fabrics.map((att, idx) => {
                          const attFab = getFabricDetails(att.fabric_id);
                          return (
                            <div key={att.id || idx} className="p-3 flex items-center justify-between gap-4 text-xs">
                              <div>
                                <p className="font-bold text-zinc-800">{att.role || `Attachment #${idx + 1}`}</p>
                                <p className="text-[10px] text-zinc-400">{attFab?.item_name || attFab?.name || 'Assigned Fabric'}</p>
                              </div>
                              <span className="px-3 py-1 bg-zinc-50 rounded-xl text-xs font-black text-[#9E1B1D] border border-zinc-200">
                                {att.meters} meters
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Class-wise Fabric Consumption Breakdown */}
                  {selectedProductForDetails.class_fabric_consumption && typeof selectedProductForDetails.class_fabric_consumption === 'object' && Object.keys(selectedProductForDetails.class_fabric_consumption).length > 0 && (
                    <div className="space-y-2 mt-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                        Class-wise Fabric Consumption Breakdown
                      </p>
                      <div className="border border-zinc-200 rounded-2xl overflow-x-auto bg-white">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-black uppercase text-zinc-400">
                            <tr>
                              <th className="p-2.5 text-center">Class</th>
                              <th className="p-2.5 text-center">Main Fabric</th>
                              <th className="p-2.5 text-center">Attachment 1</th>
                              <th className="p-2.5 text-center">Attachment 2</th>
                              <th className="p-2.5 text-center">Button Count</th>
                              <th className="p-2.5 text-center">Thread Count</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 font-medium">
                            {Object.entries(selectedProductForDetails.class_fabric_consumption)
                              .filter(([cls]) => !cls.startsWith('_base_'))
                              .sort(([a], [b]) => {
                                const order = [
                                  'KG',
                                  'CLASS_1', 'Class1', 'Class 1',
                                  'CLASS_2', 'Class2', 'Class 2',
                                  'CLASS_3', 'Class3', 'Class 3',
                                  'CLASS_4', 'Class4', 'Class 4',
                                  'CLASS_5', 'Class5', 'Class 5',
                                  'CLASS_6', 'Class6', 'Class 6',
                                  'CLASS_7', 'Class7', 'Class 7',
                                  'CLASS_8', 'Class8', 'Class 8',
                                  'CLASS_9', 'Class9', 'Class 9',
                                  'CLASS_10', 'Class10', 'Class 10',
                                  'CLASS_11', 'Class11', 'Class 11',
                                  'CLASS_12', 'Class12', 'Class 12',
                                  'COLLEGE_1', 'C1', 'College 1',
                                  'COLLEGE_2', 'C2', 'College 2',
                                  'CORPORATE', 'Corporate'
                                ];
                                const idxA = order.indexOf(a);
                                const idxB = order.indexOf(b);
                                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                                if (idxA !== -1) return -1;
                                if (idxB !== -1) return 1;
                                return a.localeCompare(b);
                              })
                              .map(([cls, rawValues]: [string, any]) => {
                                const values = rawValues && typeof rawValues === 'object' ? rawValues : {};
                                return (
                                  <tr key={cls} className="hover:bg-zinc-50/60">
                                    <td className="p-2.5 font-bold text-zinc-900">{cls}</td>
                                    <td className="p-2.5">{values.main_fabric ? `${values.main_fabric}m` : '—'}</td>
                                    <td className="p-2.5">{values.attachment_fabric1 ? `${values.attachment_fabric1}m` : '—'}</td>
                                    <td className="p-2.5">{values.attachment_fabric2 ? `${values.attachment_fabric2}m` : '—'}</td>
                                    <td className="p-2.5">{values.button_count || '—'}</td>
                                    <td className="p-2.5">{values.thread_count || '—'}</td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Readymade size-wise trims (size_matrix) */}
                  {Array.isArray((selectedProductForDetails as any).size_matrix) && (selectedProductForDetails as any).size_matrix.length > 0 && (
                    <div className="space-y-2 mt-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                        Size-wise Trims (Readymade)
                      </p>
                      <div className="border border-zinc-200 rounded-2xl overflow-x-auto bg-white">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-black uppercase text-zinc-400">
                            <tr>
                              <th className="p-2.5 text-center">Size</th>
                              <th className="p-2.5 text-center">Button Count</th>
                              <th className="p-2.5 text-center">Thread (Cones)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 font-medium">
                            {(selectedProductForDetails as any).size_matrix.map((row: any) => (
                              <tr key={row.size} className="hover:bg-zinc-50/60">
                                <td className="p-2.5 font-bold text-zinc-900">
                                  {row.size}
                                  {row.size === selectedProductForDetails.base_size && (
                                    <span className="ml-1.5 text-[9px] font-black uppercase text-[#C82A2B]">Base</span>
                                  )}
                                </td>
                                <td className="p-2.5">{row.button_count ?? '—'}</td>
                                <td className="p-2.5">{row.thread_count ?? '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. TRIMS & ACCESSORIES SPECIFICATION */}
                <div className="space-y-3 pt-2 border-t border-zinc-150">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-[#9E1B1D]">
                    Trims & Accessories Specification
                  </h4>
                  {selectedProductForDetails.trims && selectedProductForDetails.trims.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {selectedProductForDetails.trims.map((trim, idx) => (
                        <div key={trim.id || idx} className="p-3 bg-zinc-50 rounded-2xl border border-zinc-200 flex items-center justify-between">
                          <div>
                            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">{trim.category || 'Trim'}</p>
                            <p className="text-xs font-bold text-zinc-800 mt-0.5">{trim.name || `${trim.category} spec`}</p>
                          </div>
                          <span className="px-2.5 py-1 bg-white border border-zinc-200 rounded-xl text-xs font-black text-zinc-900 shadow-2xs">
                            {trim.count} {trim.uom}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 text-center">
                      <p className="text-xs text-zinc-400 italic">No specific trims or accessories configured for this article.</p>
                    </div>
                  )}
                </div>

                {/* 5. REVISION HISTORY & REMARKS */}
                {selectedProductForDetails.remarks && selectedProductForDetails.remarks.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-zinc-150">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-[#9E1B1D]">
                      Revision History & Remarks
                    </h4>
                    <div className="space-y-2">
                      {selectedProductForDetails.remarks.map((r, idx) => (
                        <div key={idx} className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-200 text-xs">
                          <p className="font-bold text-zinc-900">{r.title || `Revision #${idx + 1}`}</p>
                          {r.changes && <p className="text-zinc-600 mt-1"><span className="font-bold">Changes:</span> {r.changes}</p>}
                          {r.added && <p className="text-zinc-600"><span className="font-bold">Added:</span> {r.added}</p>}
                          {r.removed && <p className="text-zinc-600"><span className="font-bold">Removed:</span> {r.removed}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 px-6 border-t border-zinc-150 bg-zinc-50/70 flex items-center justify-between">
                <span className="text-[10px] font-bold text-zinc-400">
                  Registered on: {selectedProductForDetails.created_at ? formatDate(selectedProductForDetails.created_at) : '—'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProductForDetails(null);
                    setIsDetailsActionsOpen(false);
                  }}
                  className="px-6 py-2 rounded-xl bg-zinc-900 hover:bg-black text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Zoomable Image Lightbox Modal */}
      <ZoomableImageLightbox
        isOpen={isLightboxOpen}
        onClose={() => {
          setIsLightboxOpen(false);
          setLightboxData(null);
        }}
        images={lightboxData?.images || []}
        initialIndex={activeDetailImageIndex}
        title={lightboxData?.title || ''}
      />

      {/* Double verify: Edit Confirmation */}
      <ConfirmModal
        isOpen={!!editVerificationProduct}
        title="Edit Product Specification?"
        message={`Are you sure you want to edit "${getProductDisplayName(editVerificationProduct, dresses, genders)}" (${editVerificationProduct?.art_number})? Any changes will update the catalog specification and standard BOM parameters.`}
        confirmLabel="Yes, Proceed to Edit"
        cancelLabel="Cancel"
        variant="warning"
        onConfirm={() => {
          if (editVerificationProduct) {
            setEditingProduct(editVerificationProduct);
            setIsAdding(true);
            setEditVerificationProduct(null);
            setSelectedProductForDetails(null);
          }
        }}
        onCancel={() => setEditVerificationProduct(null)}
      />

      {/* Double verify: Delete Confirmation Step 1 */}
      <ConfirmModal
        isOpen={deleteVerification.step === 1 && !!deleteVerification.product}
        title="Verify Deletion (1 of 2)"
        message={`Are you sure you want to delete "${deleteVerification.product?.name}" (${deleteVerification.product?.art_number})? Please confirm to proceed to final verification.`}
        confirmLabel="Continue to Final Confirmation"
        cancelLabel="Cancel"
        variant="warning"
        onConfirm={() => {
          setDeleteVerification(prev => ({ ...prev, step: 2 }));
        }}
        onCancel={() => {
          setDeleteVerification({ step: 1, product: null });
        }}
      />

      {/* Double verify: Delete Confirmation Step 2 */}
      <ConfirmModal
        isOpen={deleteVerification.step === 2 && !!deleteVerification.product}
        title="Final Confirmation (2 of 2)"
        message={`FINAL WARNING: This action cannot be undone. Product "${deleteVerification.product?.name}" (${deleteVerification.product?.art_number}) and all linked specifications will be permanently deleted from the database.`}
        confirmLabel="Permanently Delete Product"
        cancelLabel="Cancel & Keep Product"
        variant="danger"
        onConfirm={() => {
          if (deleteVerification.product) {
            executeConfirmedDelete(deleteVerification.product.id);
          }
        }}
        onCancel={() => {
          setDeleteVerification({ step: 1, product: null });
        }}
      />

      <DisplayQrModal
        isOpen={Boolean(qrItem)}
        onClose={() => setQrItem(null)}
        item={qrItem}
      />
    </div>
  );
}
