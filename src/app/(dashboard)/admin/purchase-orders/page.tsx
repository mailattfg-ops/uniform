'use client';
import { Select } from '@/components/ui/Select';

import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { formatFabricDisplayName } from '@/lib/fabricFormatter';
import { HsnInputField } from '@/components/ui/HsnSelectorModal';
import { 
  Layers, 
  Clock, 
  Sparkles, 
  CheckCircle2, 
  Plus, 
  Search, 
  Truck, 
  Calendar, 
  XCircle, 
  PlusCircle, 
  Trash2, 
  Loader2, 
  ChevronRight, 
  ClipboardList, 
  AlertTriangle,
CornerDownRight,
  FileText,
  Scissors,
  Package,
  Box,
  Tag
} from 'lucide-react';

interface POItemFabric {
  id: string;
  name: string;
  code: string;
  brand_name: string | null;
  shade: string | null;
  width: string | null;
}

interface POItem {
  id: number;
  purchase_order_id: number;
  item_type?: string;
  fabric_id?: string;
  trim_id?: string;
  quantity: number;
  hsn_code?: string;
  unit?: string;
  unit_price?: number;
  status: string;
  created_at: string;
  updated_at: string;
  fabrics?: POItemFabric;
  trims?: {
    id: string;
    name: string;
    code: string;
    uom?: string;
  };
  products?: {
    id: number | string;
    name: string;
    art_number: string;
    size: string;
    category?: string;
  };
}

interface PurchaseOrder {
  id: number;
  po_number: string;
  status: 'Draft' | 'Ordered' | 'Received' | 'Cancelled';
  supplier_name: string;
  notes: string;
  is_auto_triggered: boolean;
  created_at: string;
  updated_at: string;
  items?: POItem[];
}

interface Fabric {
  id: string;
  code: string;
  name: string;
  brand_name: string | null;
  shade: string | null;
  width: string | null;
}

interface TrimItem {
  id: string;
  code: string;
  name: string;
  uom?: string;
}

interface ProductItem {
  id: number | string;
  name: string;
  art_number: string;
  base_size?: string | null;
  category?: string;
}

interface FormPOItem {
  item_type: 'fabric' | 'trim' | 'product';
  fabric_id?: string;
  trim_id?: string;
  product_id?: string | number;
  size?: string;
  name?: string;
  art_number?: string;
  quantity: number;
  hsn_code?: string;
}

export default function PurchaseOrdersPage() {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [fabricList, setFabricList] = useState<Fabric[]>([]);
  const [trimsList, setTrimsList] = useState<TrimItem[]>([]);
  const [productsList, setProductsList] = useState<ProductItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Draft' | 'Ordered' | 'Received' | 'Cancelled'>('ALL');
  const [filterType, setFilterType] = useState<'ALL' | 'AUTO' | 'MANUAL'>('ALL');

  // Modals
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [notes, setNotes] = useState('');
  const [newItems, setNewItems] = useState<FormPOItem[]>([
    { item_type: 'fabric', fabric_id: '', quantity: 50.00 }
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Summary Metrics
  const [stats, setStats] = useState({
    totalPOs: 0,
    pendingPOs: 0,
    autoPOs: 0,
    receivedPOs: 0
  });

  const fetchPurchaseOrders = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/inventory/purchase-orders');
      setPurchaseOrders(res.data || []);
      calculateStats(res.data || []);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load purchase orders registry.');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchInventoryData = async () => {
    try {
      const res = await api.get('/inventory/stock');
      setFabricList(res.data?.fabrics || []);
      setTrimsList(res.data?.trims || []);
      setProductsList(res.data?.products || []);
    } catch (err) {
      console.error('Failed to fetch inventory stock records for selector:', err);
    }
  };

  const calculateStats = (poList: PurchaseOrder[]) => {
    let pending = 0;
    let auto = 0;
    let received = 0;

    poList.forEach(po => {
      if (po.status === 'Draft' || po.status === 'Ordered') pending++;
      if (po.is_auto_triggered) auto++;
      if (po.status === 'Received') received++;
    });

    setStats({
      totalPOs: poList.length,
      pendingPOs: pending,
      autoPOs: auto,
      receivedPOs: received
    });
  };

  useEffect(() => {
    fetchPurchaseOrders();
    fetchInventoryData();
  }, []);

  const handleOpenDetails = async (poId: number) => {
    setIsDetailsLoading(true);
    setIsDetailsOpen(true);
    try {
      const res = await api.get(`/inventory/purchase-orders/${poId}`);
      setSelectedPO(res.data);
    } catch (err) {
      toast.error('Failed to fetch purchase order items.');
      setIsDetailsOpen(false);
    } finally {
      setIsDetailsLoading(false);
    }
  };

  const handleUpdateStatus = async (poId: number, targetStatus: 'Ordered' | 'Received' | 'Cancelled') => {
    const loadingToast = toast.loading(`Transitioning PO state to ${targetStatus}...`);
    try {
      const res = await api.put(`/inventory/purchase-orders/${poId}/status`, { status: targetStatus });
      toast.success(
        targetStatus === 'Received' 
          ? 'Shipment received! Respective product, fabric, or trim inventory has been automatically credited.' 
          : `Purchase order successfully marked as ${targetStatus}!`,
        { id: loadingToast }
      );
      setSelectedPO(res.data); // Update modal contents
      fetchPurchaseOrders(); // Sync list
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Authorization failed. Make sure you possess manager permissions.';
      toast.error(errorMsg, { id: loadingToast });
    }
  };

  // Manual PO Form Actions
  const handleAddItemRow = () => {
    setNewItems(prev => [...prev, { item_type: 'fabric', fabric_id: '', quantity: 50.00 }]);
  };

  const handleRemoveItemRow = (idx: number) => {
    if (newItems.length === 1) return;
    setNewItems(prev => prev.filter((_, i) => i !== idx));
  };

  const handleItemTypeChange = (idx: number, newType: 'fabric' | 'trim' | 'product') => {
    setNewItems(prev => prev.map((item, i) => {
      if (i !== idx) return item;
      if (newType === 'fabric') {
        return { item_type: 'fabric', fabric_id: '', quantity: 50.00 };
      } else if (newType === 'trim') {
        return { item_type: 'trim', trim_id: '', quantity: 100 };
      } else {
        return { item_type: 'product', product_id: '', size: 'M', quantity: 10 };
      }
    }));
  };

  const handleItemFieldChange = (idx: number, field: keyof FormPOItem, value: any) => {
    setNewItems(prev => prev.map((item, i) => {
      if (i !== idx) return item;
      const updated = { ...item, [field]: value };
      if (field === 'product_id') {
        const prod = productsList.find(p => String(p.id) === String(value));
        if (prod) {
          updated.name = prod.name;
          updated.art_number = prod.art_number;
          if (prod.base_size && !item.size) {
            updated.size = prod.base_size;
          }
          if ((prod as any).hsn_code && !item.hsn_code) {
            updated.hsn_code = (prod as any).hsn_code;
          }
        }
      }
      if (field === 'fabric_id') {
        const fab = fabricList.find(f => String(f.id) === String(value));
        if (fab && (fab as any).hsn_code && !item.hsn_code) {
          updated.hsn_code = (fab as any).hsn_code;
        }
      }
      return updated;
    }));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation
    const invalidItem = newItems.some(i => {
      if (!i.quantity || i.quantity <= 0) return true;
      if (i.item_type === 'fabric' && !i.fabric_id) return true;
      if (i.item_type === 'trim' && !i.trim_id) return true;
      if (i.item_type === 'product' && !i.product_id) return true;
      return false;
    });

    if (invalidItem) {
      toast.error('Please ensure all items have a valid material/product selected and quantity > 0');
      return;
    }

    setIsSubmitting(true);
    const loadingToast = toast.loading('Constructing purchase order...');
    
    try {
      const sanitizedItems = newItems.map(item => {
        if (item.item_type === 'fabric') {
          return {
            item_type: 'fabric',
            fabric_id: item.fabric_id,
            hsn_code: item.hsn_code || undefined,
            quantity: Number(item.quantity)
          };
        } else if (item.item_type === 'trim') {
          return {
            item_type: 'trim',
            trim_id: item.trim_id,
            hsn_code: item.hsn_code || undefined,
            quantity: Number(item.quantity)
          };
        } else {
          return {
            item_type: 'product',
            product_id: item.product_id,
            size: item.size || 'M',
            name: item.name,
            art_number: item.art_number,
            hsn_code: item.hsn_code || undefined,
            quantity: Number(item.quantity)
          };
        }
      });

      await api.post('/inventory/purchase-orders', {
        supplier_name: supplierName,
        notes,
        items: sanitizedItems
      });

      toast.success('Purchase Order initialized as Draft!', { id: loadingToast });
      setIsCreateOpen(false);
      // Reset form
      setSupplierName('');
      setNotes('');
      setNewItems([{ item_type: 'fabric', fabric_id: '', quantity: 50.00 }]);
      fetchPurchaseOrders();
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to create purchase order. Verify administrator permissions.';
      toast.error(errorMsg, { id: loadingToast });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Search & Filtered results
  const filteredPOs = React.useMemo(() => {
    return purchaseOrders.filter(po => {
      const matchesSearch = 
        po.po_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
        po.supplier_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (po.notes || '').toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;

      if (filterStatus !== 'ALL' && po.status !== filterStatus) return false;

      if (filterType === 'AUTO' && !po.is_auto_triggered) return false;
      if (filterType === 'MANUAL' && po.is_auto_triggered) return false;

      return true;
    });
  }, [purchaseOrders, searchTerm, filterStatus, filterType]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C82A2B]/10 flex items-center justify-center text-[#C82A2B] border border-[#C82A2B]/20">
              <Truck size={20} />
            </div>
            <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">Purchase Orders</h1>
          </div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#C82A2B] mt-2 opacity-80">
            Track external raw fabric acquisitions, auto-replenish Drafts, and credit stock
          </p>
        </div>

        <div className="flex items-center gap-3">
          
          <button 
            onClick={() => setIsCreateOpen(true)}
            className="h-14 px-8 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-[1.25rem] font-black uppercase tracking-[0.15em] text-[11px] shadow-xl shadow-[#C82A2B]/25 flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Plus size={18} strokeWidth={3} />
            Create Purchase Order
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        
        {/* Total POs */}
        <div className="bg-white rounded-[2rem] border border-zinc-200 p-6 shadow-sm flex items-center gap-5 hover:border-[#C82A2B]/30 transition-all duration-300 relative overflow-hidden group">
          <div className="w-14 h-14 rounded-2xl bg-[#9E1B1D]/5 flex items-center justify-center text-zinc-900 border border-[#9E1B1D]/10">
            <ClipboardList size={24} />
          </div>
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-900/60">Total Orders</p>
            <h3 className="text-3xl font-black italic tracking-tight text-zinc-900 mt-0.5">{stats.totalPOs}</h3>
          </div>
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-5 text-zinc-800 scale-150 group-hover:scale-[1.8] transition-transform duration-500">
            <ClipboardList size={72} />
          </div>
        </div>

        {/* Draft/Pending */}
        <div className="bg-white rounded-[2rem] border border-zinc-200 p-6 shadow-sm flex items-center gap-5 hover:border-amber-200 transition-all duration-300 relative overflow-hidden group">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-500 border border-amber-100">
            <Clock size={24} />
          </div>
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-amber-600/70">Pending / Active</p>
            <h3 className="text-3xl font-black italic tracking-tight text-amber-600 mt-0.5">{stats.pendingPOs}</h3>
          </div>
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-5 text-amber-500 scale-150 group-hover:scale-[1.8] transition-transform duration-500">
            <Clock size={72} />
          </div>
        </div>

        {/* Auto Triggered */}
        <div className="bg-white rounded-[2rem] border border-zinc-200 p-6 shadow-sm flex items-center gap-5 hover:border-[#C82A2B]/25 transition-all duration-300 relative overflow-hidden group">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF1F1] flex items-center justify-center text-[#C82A2B] border border-[#C82A2B]/15">
            <Sparkles size={24} />
          </div>
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-[#C82A2B]/70">Auto-Replenished</p>
            <h3 className="text-3xl font-black italic tracking-tight text-[#C82A2B] mt-0.5">{stats.autoPOs}</h3>
          </div>
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-5 text-[#C82A2B] scale-150 group-hover:scale-[1.8] transition-transform duration-500">
            <Sparkles size={72} />
          </div>
        </div>

        {/* Fully Received */}
        <div className="bg-white rounded-[2rem] border border-zinc-200 p-6 shadow-sm flex items-center gap-5 hover:border-emerald-200 transition-all duration-300 relative overflow-hidden group">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600 border border-emerald-100">
            <CheckCircle2 size={24} />
          </div>
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-emerald-600/70">Completed (Received)</p>
            <h3 className="text-3xl font-black italic tracking-tight text-emerald-600 mt-0.5">{stats.receivedPOs}</h3>
          </div>
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-5 text-emerald-500 scale-150 group-hover:scale-[1.8] transition-transform duration-500">
            <CheckCircle2 size={72} />
          </div>
        </div>

      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-zinc-200 rounded-[2rem] p-4 flex flex-col xl:flex-row gap-4 items-center justify-between shadow-sm">
        
        {/* Filters Wrapper */}
        <div className="flex flex-col sm:flex-row gap-3 w-full xl:w-auto">
          
          {/* Trigger filter */}
          <div className="flex gap-1.5 bg-zinc-50 border border-zinc-100 p-1.5 rounded-2xl">
            {(['ALL', 'AUTO', 'MANUAL'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                  filterType === t 
                    ? 'bg-[#C82A2B] text-white shadow-sm' 
                    : 'text-zinc-900/70 hover:bg-zinc-100'
                }`}
              >
                {t === 'ALL' ? 'All Origins' : t === 'AUTO' ? 'Auto-Triggered' : 'Manual'}
              </button>
            ))}
          </div>

          {/* Status filters */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            {(['ALL', 'Draft', 'Ordered', 'Received', 'Cancelled'] as const).map((st) => {
              const colors = {
                ALL: 'border-zinc-200 text-zinc-900 hover:bg-zinc-50',
                Draft: 'border-slate-100 text-slate-600 hover:bg-slate-50',
                Ordered: 'border-indigo-100 text-indigo-600 hover:bg-indigo-50',
                Received: 'border-emerald-100 text-emerald-600 hover:bg-emerald-50',
                Cancelled: 'border-red-100 text-red-600 hover:bg-red-50'
              };

              const activeColors = {
                ALL: '!bg-[#9E1B1D] !text-white !border-[#9E1B1D]',
                Draft: '!bg-slate-500 !text-white !border-slate-500',
                Ordered: '!bg-indigo-500 !text-white !border-indigo-500',
                Received: '!bg-emerald-500 !text-white !border-emerald-500',
                Cancelled: '!bg-red-500 !text-white !border-red-500'
              };

              return (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`px-4 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                    filterStatus === st ? activeColors[st] : colors[st]
                  }`}
                >
                  {st === 'ALL' ? 'All Status' : st}
                </button>
              );
            })}
          </div>

        </div>

        {/* Search */}
        <div className="relative group w-full xl:w-96 xl:ml-auto">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#C82A2B]/50 group-focus-within:text-[#C82A2B] transition-colors" size={16} />
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search"
            className="w-full bg-white border border-zinc-200 rounded-2xl py-3 pl-12 pr-10 text-xs font-bold outline-none focus:ring-4 focus:ring-[#C82A2B]/20 transition-all text-zinc-900 shadow-sm"
          />
        </div>

      </div>

      {/* Main PO Table */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-24 bg-white border border-zinc-200 rounded-[3rem] gap-4">
          <Loader2 className="animate-spin text-[#C82A2B]" size={40} />
          <p className="text-sm font-bold text-zinc-900">Reconstructing purchase orders ledger...</p>
        </div>
      ) : filteredPOs.length > 0 ? (
        <div className="bg-white rounded-[2.5rem] border border-zinc-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-[#FFF1F1]/10 border-b border-[#C82A2B]/15">
                  <th className="p-6 text-[10px] font-black tracking-[0.2em] uppercase text-zinc-500 text-center align-middle">Date Created</th>
                  <th className="p-6 text-[10px] font-black tracking-[0.2em] uppercase text-zinc-500 text-center">Order Details</th>
                  <th className="p-6 text-[10px] font-black tracking-[0.2em] uppercase text-zinc-500 text-center">Supplier</th>
                  <th className="p-6 text-[10px] font-black tracking-[0.2em] uppercase text-zinc-500 text-center">Origin Type</th>
                  <th className="p-6 text-[10px] font-black tracking-[0.2em] uppercase text-zinc-500 text-center align-middle">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-50">
                {filteredPOs.map((po) => {
                  const statusColors = {
                    Draft: 'bg-slate-50 text-slate-600 border-slate-200',
                    Ordered: 'bg-indigo-50 text-indigo-600 border-indigo-200/50',
                    Received: 'bg-emerald-50 text-emerald-600 border-emerald-200/40',
                    Cancelled: 'bg-red-50 text-red-600 border-red-200/30'
                  };

                  return (
                    <tr key={po.id} className="hover:bg-zinc-50/50 transition-colors group">
                      
                      {/* Date */}
                      <td className="p-6 text-xs text-zinc-500 font-bold whitespace-nowrap text-center align-middle">
                        <div className="flex items-center justify-center gap-1.5">
                          <Calendar size={12} className="text-zinc-400" />
                          {new Date(po.created_at).toLocaleString()}
                        </div>
                      </td>

                      {/* PO Number & notes */}
                      <td className="p-6">
                        <div className="flex items-center gap-3">
                          <div 
                            onClick={() => handleOpenDetails(po.id)}
                            className="w-10 h-10 rounded-xl bg-zinc-50 hover:bg-[#C82A2B]/15 border border-zinc-100 flex items-center justify-center text-zinc-900 hover:text-[#C82A2B] transition-all cursor-pointer"
                            title="Click to view details"
                          >
                            <FileText size={18} />
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => handleOpenDetails(po.id)}
                              className="font-black text-sm text-zinc-900 hover:text-[#C82A2B] hover:underline tracking-tight text-left border-none bg-transparent p-0 outline-none cursor-pointer block"
                              title="Click to view details"
                            >
                              {po.po_number}
                            </button>
                            {po.notes ? (
                              <p className="text-[10px] text-zinc-400 font-bold truncate max-w-xs mt-0.5">{po.notes}</p>
                            ) : (
                              <p className="text-[10px] text-zinc-300 font-bold italic mt-0.5">No comments</p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Supplier */}
                      <td className="p-6 font-extrabold text-sm text-zinc-900">
                        {po.supplier_name}
                      </td>

                      {/* Origin Type */}
                      <td className="p-6">
                        {po.is_auto_triggered ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-[#C82A2B] bg-[#FFF1F1] border border-[#C82A2B]/15 px-2 py-0.5 rounded-md">
                            <Sparkles size={10} />
                            Auto-Replenished
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-zinc-500 bg-zinc-50 border border-zinc-200/50 px-2 py-0.5 rounded-md">
                            Manual Setup
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="p-6 text-center align-middle">
                        <span className={`inline-block px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest ${statusColors[po.status]}`}>
                          {po.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-zinc-200 rounded-[3rem] p-24 text-center">
          <div className="flex flex-col items-center gap-4 opacity-30">
            <Truck size={48} className="text-[#C82A2B]" />
            <p className="text-xl font-black italic text-zinc-900">No matching purchase orders logged</p>
            <p className="text-xs font-bold max-w-sm text-zinc-500">Modify your filters or key in a different PO number to locate records.</p>
          </div>
        </div>
      )}

      {/* PO Details & Fulfillment Modal */}
      {isDetailsOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div 
            className="w-full max-w-3xl bg-white rounded-[3rem] p-8 border border-zinc-200/80 shadow-2xl relative overflow-hidden animate-in slide-in-from-bottom-8 duration-500"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header decor */}
            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-[#801416] via-[#C82A2B] to-[#9E1B1D]" />
            
            {/* Close button */}
            <button 
              onClick={() => setIsDetailsOpen(false)}
              className="absolute right-6 top-6 w-8 h-8 rounded-full bg-zinc-50 hover:bg-zinc-100 flex items-center justify-center text-zinc-400 hover:text-zinc-600 transition-all border border-zinc-200/40"
            >
              ×
            </button>

            {isDetailsLoading || !selectedPO ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 className="animate-spin text-[#C82A2B]" size={36} />
                <p className="text-xs font-bold text-zinc-400">Loading acquisition details...</p>
              </div>
            ) : (
              <div className="space-y-6">
                
                {/* Header details */}
                <div className="border-b border-zinc-100 pb-5 mt-2 flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] font-black uppercase tracking-widest bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded">
                        Fabric PO Registry
                      </span>
                      {selectedPO.is_auto_triggered && (
                        <span className="text-[9px] font-black uppercase tracking-widest bg-[#FFF1F1] text-[#C82A2B] px-2 py-0.5 rounded border border-[#C82A2B]/15 flex items-center gap-1">
                          <Sparkles size={10} /> Auto-Triggered
                        </span>
                      )}
                    </div>
                    <h3 className="text-2xl font-black italic text-zinc-900 tracking-tight mt-1.5">
                      {selectedPO.po_number}
                    </h3>
                    <p className="text-[10px] font-bold text-zinc-400 mt-0.5">
                      Supplier: <span className="font-extrabold text-zinc-600">{selectedPO.supplier_name}</span> | Opened: {new Date(selectedPO.created_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[8px] font-black uppercase tracking-widest text-zinc-400">Status</p>
                    <span className={`inline-block px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest mt-1 ${
                      selectedPO.status === 'Draft' ? 'bg-slate-50 text-slate-600 border-slate-200' :
                      selectedPO.status === 'Ordered' ? 'bg-indigo-50 text-indigo-600 border-indigo-200/50' :
                      selectedPO.status === 'Received' ? 'bg-emerald-50 text-emerald-600 border-emerald-200/40' :
                      'bg-red-50 text-red-600 border-red-200/30'
                    }`}>
                      {selectedPO.status}
                    </span>
                  </div>
                </div>

                {/* Notes box */}
                {selectedPO.notes && (
                  <div className="bg-[#FFF1F1]/10 rounded-2xl p-4 border border-zinc-200/30 text-xs font-bold text-zinc-500">
                    <span className="font-black block uppercase text-[9px] tracking-wider text-zinc-900 mb-1">Fulfillment instructions / Notes:</span>
                    {selectedPO.notes}
                  </div>
                )}

                {/* Items Catalog List */}
                <div className="space-y-3">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-900">Ordered Items (Products, Fabrics &amp; Trims)</h4>
                  
                  <div className="border border-zinc-100 rounded-2xl overflow-hidden max-h-60 overflow-y-auto no-scrollbar">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-zinc-50 border-b border-zinc-100">
                          <th className="p-4 font-black uppercase tracking-wider text-zinc-400 text-center">Item</th>
                          <th className="p-4 font-black uppercase tracking-wider text-zinc-400 text-center">Type</th>
                          <th className="p-4 font-black uppercase tracking-wider text-zinc-400 text-center">Code / Art #</th>
                          <th className="p-4 font-black uppercase tracking-wider text-zinc-400 text-center">Details / Spec</th>
                          <th className="p-4 font-black uppercase tracking-wider text-zinc-400 text-center">Ordered Qty</th>
                          <th className="p-4 font-black uppercase tracking-wider text-zinc-400 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-50">
                        {selectedPO.items && selectedPO.items.length > 0 ? (
                          selectedPO.items.map((item) => {
                            const isProduct = item.item_type === 'product' || Boolean(item.products);
                            const isTrim = !isProduct && (item.item_type === 'trim' || Boolean(item.trim_id));

                            const name = isProduct 
                              ? (item.products?.name || 'Finished Product')
                              : (item.fabrics?.name || item.trims?.name || (isTrim ? `Trim #${item.trim_id}` : `Fabric #${item.fabric_id}`));

                            const code = isProduct 
                              ? (item.products?.art_number || 'N/A')
                              : (item.fabrics?.code || item.trims?.code || 'N/A');

                            const uom = isProduct ? 'pcs' : (isTrim ? (item.trims?.uom || 'pcs') : 'meters');

                            const spec = isProduct
                              ? `Size: ${item.products?.size || 'M'} • Ready-to-wear Stock`
                              : item.fabrics 
                                ? [item.fabrics.brand_name, item.fabrics.shade ? `Shade: ${item.fabrics.shade}` : null, item.fabrics.width ? `Width: ${item.fabrics.width}` : null].filter(Boolean).join(' • ') || 'Roll Spec'
                                : `UOM: ${uom}`;

                            return (
                              <tr key={item.id} className="hover:bg-zinc-50/50">
                                <td className="p-4 font-extrabold text-zinc-900">
                                  {name}
                                </td>
                                <td className="p-4">
                                  <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                                    isProduct 
                                      ? 'bg-purple-50 text-purple-700 border border-purple-200' 
                                      : isTrim 
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                                  }`}>
                                    {isProduct ? 'Product' : isTrim ? 'Trim' : 'Fabric'}
                                  </span>
                                </td>
                                <td className="p-4 text-zinc-500 font-bold font-mono">
                                  {code}
                                  {item.hsn_code && (
                                    <span className="block text-[10px] text-zinc-400 font-normal">HSN: {item.hsn_code}</span>
                                  )}
                                </td>
                                <td className="p-4 font-medium text-zinc-600">
                                  {spec}
                                </td>
                                <td className="p-4 font-black text-[#C82A2B] text-center text-sm">
                                  {Math.ceil(Number(item.quantity))} {uom}
                                </td>
                                <td className="p-4 text-right">
                                  <span className={`inline-block px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                                    item.status === 'Received' 
                                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' 
                                      : 'bg-amber-50 text-amber-600 border border-amber-100'
                                  }`}>
                                    {item.status}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-zinc-400 italic font-bold">
                              No items compiled inside this Purchase Order.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Active transition prompts */}
                {selectedPO.status === 'Draft' && (
                  <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex gap-3 text-xs font-bold text-amber-700">
                    <AlertTriangle size={18} className="shrink-0" />
                    <div>
                      <p className="font-black">Draft Order Status</p>
                      <p className="opacity-90 mt-0.5">This PO is currently a draft. Ready to coordinate placement? Advancing status to "Ordered" alerts suppliers. No inventory will be credited yet.</p>
                    </div>
                  </div>
                )}

                {selectedPO.status === 'Ordered' && (
                  <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 flex gap-3 text-xs font-bold text-indigo-700">
                    <AlertTriangle size={18} className="shrink-0" />
                    <div>
                      <p className="font-black">Shipment Pending Fulfillment</p>
                      <p className="opacity-90 mt-0.5">Supplier is currently fulfilling this order. Ready to credit inventory? Clicking "Receive Shipment" will automatically add the itemized product, fabric, or trim quantities into active inventory.</p>
                    </div>
                  </div>
                )}

                {/* Modal Footer Controls */}
                <div className="flex gap-4 pt-4 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setIsDetailsOpen(false)}
                    className="flex-1 h-14 bg-zinc-50 hover:bg-zinc-100 text-zinc-900 rounded-2xl font-black uppercase tracking-widest text-xs transition-all border border-zinc-200/50"
                  >
                    Close Panel
                  </button>

                  {/* Cancel PO action */}
                  {(selectedPO.status === 'Draft' || selectedPO.status === 'Ordered') && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(selectedPO.id, 'Cancelled')}
                      className="px-6 h-14 border border-red-200 hover:bg-red-50 text-red-500 rounded-2xl font-black uppercase tracking-widest text-xs transition-all"
                    >
                      Cancel Order
                    </button>
                  )}

                  {/* Transition Draft -> Ordered */}
                  {selectedPO.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(selectedPO.id, 'Ordered')}
                      className="flex-1 h-14 bg-[#9E1B1D] hover:bg-[#7F1D1D] text-white rounded-2xl font-black uppercase tracking-widest text-xs transition-all shadow-lg shadow-[#9E1B1D]/20 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <Truck size={14} />
                      Mark as Ordered
                    </button>
                  )}

                  {/* Transition Ordered -> Received */}
                  {selectedPO.status === 'Ordered' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(selectedPO.id, 'Received')}
                      className="flex-1 h-14 bg-zinc-900 hover:bg-zinc-800 text-white rounded-2xl font-black uppercase tracking-widest text-xs transition-all shadow-lg shadow-zinc-900/15 flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 size={14} />
                      Receive Shipment
                    </button>
                  )}
                </div>

              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual PO Generation Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div 
            className="w-full max-w-2xl bg-white rounded-[3rem] p-8 border border-zinc-200 shadow-2xl relative overflow-hidden animate-in slide-in-from-bottom-8 duration-500 max-h-[90vh] overflow-y-auto no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header decor */}
            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-[#801416] via-[#C82A2B] to-[#9E1B1D]" />
            
            {/* Close button */}
            <button 
              onClick={() => setIsCreateOpen(false)}
              className="absolute right-6 top-6 w-8 h-8 rounded-full bg-zinc-50 hover:bg-zinc-100 flex items-center justify-center text-zinc-400 hover:text-zinc-600 transition-all border border-zinc-200/40"
            >
              ×
            </button>

            <div className="flex items-center gap-3 border-b border-zinc-100 pb-5 mt-2">
              <div className="w-12 h-12 bg-zinc-900 rounded-2xl flex items-center justify-center text-white border border-zinc-800">
                <PlusCircle size={20} />
              </div>
              <div>
                <h3 className="text-xl font-black italic text-zinc-900 tracking-tight">Create Purchase Order</h3>
                <p className="text-[10px] font-black uppercase tracking-widest text-[#9E1B1D] mt-0.5">
                  Procure Finished Products, Fabrics, or Trims &amp; Accessories
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-6 space-y-6">
              
              {/* Supplier Info & Notes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">Supplier Name</label>
                  <input
                    type="text"
                    required
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="e.g. Acme Garment Makers, Main Textiles"
                    className="w-full h-12 bg-white border border-zinc-200 rounded-xl px-4 text-xs font-bold outline-none focus:border-[#C82A2B] focus:ring-4 focus:ring-[#C82A2B]/10"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">Fulfillment Notes / Instructions</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Standard delivery window, handle with care"
                    className="w-full h-12 bg-white border border-zinc-200 rounded-xl px-4 text-xs font-bold outline-none focus:border-[#C82A2B] focus:ring-4 focus:ring-[#C82A2B]/10"
                  />
                </div>
              </div>

              {/* Dynamic PO items list */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">Procurement Items</label>
                  
                  <button
                    type="button"
                    onClick={handleAddItemRow}
                    className="text-[10px] font-black uppercase tracking-widest text-[#9E1B1D] hover:text-[#C82A2B] flex items-center gap-1 transition-colors"
                  >
                    <Plus size={12} /> Add Item Row
                  </button>
                </div>

                <div className="space-y-3 max-h-72 overflow-y-auto no-scrollbar pr-1">
                  {newItems.map((item, idx) => (
                    <div 
                      key={idx}
                      className="flex flex-col md:flex-row gap-3 items-start md:items-center bg-zinc-50 border border-zinc-100 p-4 rounded-2xl relative group"
                    >
                      {/* Item Type Selector */}
                      <div className="w-full md:w-36 space-y-1">
                        <span className="text-[8px] font-black text-zinc-400 uppercase tracking-wider block">Type</span>
                        <Select
                          value={item.item_type}
                          onChange={(e) => handleItemTypeChange(idx, e.target.value as any)}
                          className="w-full h-10 bg-white border border-zinc-200 rounded-xl px-2.5 text-xs font-bold outline-none"
                        >
                          <option value="fabric">Fabric</option>
                          <option value="trim">Trim / Acc</option>
                          <option value="product">Product</option>
                        </Select>
                      </div>

                      {/* Main Item Selector based on item_type */}
                      <div className="flex-1 w-full space-y-1">
                        <span className="text-[8px] font-black text-zinc-400 uppercase tracking-wider block">
                          {item.item_type === 'fabric' ? 'Fabric Selection' : item.item_type === 'trim' ? 'Trim / Accessory Selection' : 'Finished Product Selection'}
                        </span>

                        {item.item_type === 'fabric' && (
                          <Select
                            required
                            value={item.fabric_id || ''}
                            onChange={(e) => handleItemFieldChange(idx, 'fabric_id', e.target.value)}
                            className="w-full h-10 bg-white border border-zinc-200 rounded-xl px-3 text-xs font-bold outline-none"
                          >
                            <option value="">Select a Fabric...</option>
                            {fabricList.map(f => (
                              <option key={f.id} value={f.id}>
                                {formatFabricDisplayName(f)} ({f.code})
                              </option>
                            ))}
                          </Select>
                        )}

                        {item.item_type === 'trim' && (
                          <Select
                            required
                            value={item.trim_id || ''}
                            onChange={(e) => handleItemFieldChange(idx, 'trim_id', e.target.value)}
                            className="w-full h-10 bg-white border border-zinc-200 rounded-xl px-3 text-xs font-bold outline-none"
                          >
                            <option value="">Select a Trim / Accessory...</option>
                            {trimsList.map(t => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.code}) - {t.uom || 'pcs'}
                              </option>
                            ))}
                          </Select>
                        )}

                        {item.item_type === 'product' && (
                          <Select
                            required
                            value={item.product_id || ''}
                            onChange={(e) => handleItemFieldChange(idx, 'product_id', e.target.value)}
                            className="w-full h-10 bg-white border border-zinc-200 rounded-xl px-3 text-xs font-bold outline-none"
                          >
                            <option value="">Select a Product...</option>
                            {productsList.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.art_number})
                              </option>
                            ))}
                          </Select>
                        )}
                      </div>

                      {/* Size picker for Products */}
                      {item.item_type === 'product' && (
                        <div className="w-full md:w-28 space-y-1">
                          <span className="text-[8px] font-black text-zinc-400 uppercase tracking-wider block">Size</span>
                          <Select
                            value={item.size || 'M'}
                            onChange={(e) => handleItemFieldChange(idx, 'size', e.target.value)}
                            className="w-full h-10 bg-white border border-zinc-200 rounded-xl px-2.5 text-xs font-bold outline-none"
                          >
                            {['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '28', '30', '32', '34', '36', '38', '40', '42'].map(sz => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                          </Select>
                        </div>
                      )}

                      {/* HSN Code Selector */}
                      <div className="w-full md:w-36 space-y-1">
                        <span className="text-[8px] font-black text-zinc-400 uppercase tracking-wider block">HSN Code</span>
                        <HsnInputField
                          value={item.hsn_code || ''}
                          onChange={(val) => handleItemFieldChange(idx, 'hsn_code', val)}
                          onSelectHsn={(hsn) => handleItemFieldChange(idx, 'hsn_code', hsn.hsn_code)}
                          placeholder="e.g. 6205"
                          inputClassName="h-10 text-xs font-mono font-bold"
                        />
                      </div>

                      {/* Quantity input */}
                      <div className="w-full md:w-32 space-y-1">
                        <span className="text-[8px] font-black text-zinc-400 uppercase tracking-wider block">
                          Qty ({item.item_type === 'fabric' ? 'meters' : 'pcs'})
                        </span>
                        <input
                          type="number"
                          step={item.item_type === 'fabric' ? '0.01' : '1'}
                          required
                          min={1}
                          value={item.quantity}
                          onChange={(e) => handleItemFieldChange(idx, 'quantity', Math.max(1, parseFloat(e.target.value) || 0))}
                          className="w-full h-10 bg-white border border-zinc-200 rounded-xl px-3 text-xs font-black outline-none"
                        />
                      </div>

                      {/* Delete item row */}
                      {newItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(idx)}
                          className="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-500 text-red-500 hover:text-white transition-all flex items-center justify-center border border-red-100 p-0 self-end md:self-center mt-2 md:mt-4 shrink-0"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}

                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-4 pt-4 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="flex-1 h-14 bg-zinc-50 hover:bg-zinc-100 text-zinc-900 rounded-2xl font-black uppercase tracking-widest text-xs transition-all border border-zinc-200/50"
                >
                  Cancel
                </button>
                
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 h-14 bg-[#C82A2B] hover:bg-[#A81D1E] text-white rounded-2xl font-black uppercase tracking-widest text-xs transition-all shadow-lg shadow-[#C82A2B]/25 flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                >
                  {isSubmitting ? (
                    <Loader2 className="animate-spin text-white" size={16} />
                  ) : (
                    'Save'
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
