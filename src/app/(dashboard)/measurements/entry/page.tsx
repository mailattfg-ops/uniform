'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Ruler, User, ShieldCheck, CheckCircle2, Save, History, Scale, Building2, Library, Clock, Plus, Package, Info, AlertCircle } from 'lucide-react';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import { extractGarmentDisplayMetrics, formatDate } from '@/lib/formatters';
import { LabelConfigModal } from '../_components/LabelConfigModal';
import { matchesGenderValue } from '@/lib/artGenders';
import { AdHocFieldModal } from '../_components/AdHocFieldModal';
import { useRouter, useSearchParams } from 'next/navigation';

function MeasurementEntryContent() {
  const router = useRouter();
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);

  const [currentUser, setCurrentUser] = useState<any>(null);

  // Redirect client users to history (staff-only capture) & capture logged-in profile
  useEffect(() => {
    try {
      const stored = localStorage.getItem('user');
      if (stored) {
        const u = JSON.parse(stored);
        setCurrentUser(u);
        const roleLower = (u?.role || '').toLowerCase();
        const isClient = Boolean(u?.organizationId || u?.memberId || ['organisation', 'organization', 'school', 'entity', 'student', 'member'].includes(roleLower));
        if (isClient) {
          router.replace('/measurements/history');
        }
      }
    } catch (e) {
      // ignore
    }
  }, [router]);
  const [members, setMembers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [measurementFields, setMeasurementFields] = useState<any[]>([]);
  
  const [selectedOrg, setSelectedOrg] = useState<string>('');
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [sizeCharts, setSizeCharts] = useState<any[]>([]);
  const [availableTemplates, setAvailableTemplates] = useState<any[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<{[key: string]: string}>({});
  const [productSizingModes, setProductSizingModes] = useState<Record<number, 'us_size_chart' | 'manual'>>({});
  const [productAssignedChart, setProductAssignedChart] = useState<Record<number, string>>({});
  const [lastMeasurement, setLastMeasurement] = useState<any>(null);
  const [isEditingMeasurement, setIsEditingMeasurement] = useState(false);

  const getResolvedChart = (prod: any) => {
    if (!prod) return null;
    const selectedChartId = productAssignedChart[prod.id];
    if (selectedChartId) {
      const found = sizeCharts.find(c => c.id === selectedChartId);
      if (found) return found;
    }
    if (prod.size_chart_id) {
      const found = sizeCharts.find(c => c.id === prod.size_chart_id);
      if (found) return found;
    }
    const prodName = (prod.name || '').toLowerCase();
    const byName = sizeCharts.find(c => {
      const cName = (c.name || '').toLowerCase();
      return cName === prodName || prodName.includes(cName) || cName.includes(prodName);
    });
    if (byName) return byName;
    return sizeCharts.length > 0 ? sizeCharts[0] : null;
  };
  
  const [isLoading, setIsLoading] = useState(false);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [isAdHocModalOpen, setIsAdHocModalOpen] = useState(false);
  const [extraFields, setExtraFields] = useState<{label: string, unit: string}[]>([]);

  // 1. Fetch Config & Schools on load
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [orgsRes, configRes, productsRes, sizeChartsRes] = await Promise.all([
          api.get('/organizations'),
          api.get('/measurements/config').catch(() => ({ data: [] })),
          api.get('/products?lite=1'),
          api.get('/size-charts'),
        ]);
        setOrganizations(orgsRes.data.map((o: any) => ({ label: o.name, value: o.id.toString() })));
        setMeasurementFields(configRes.data);
        setProducts(productsRes.data);
        setSizeCharts(sizeChartsRes.data);
      } catch (err) {
        toast.error('Failed to initialize settings');
      }
    };
    fetchData();
  }, []);

  // 2. Fetch Departments
  useEffect(() => {
    const fetchDepartments = async () => {
      if (!selectedOrg) {
        setDepartments([]);
        setSelectedDept('');
        return;
      }
      try {
        const response = await api.get(`/departments?orgId=${selectedOrg}`);
        setDepartments(response.data.map((d: any) => ({ label: d.name, value: d.id.toString() })));
      } catch (err) {
        toast.error('Failed to load departments');
      }
    };
    fetchDepartments();
  }, [selectedOrg]);

  const handleReset = () => {
    setSelectedOrg('');
    setSelectedDept('');
    setSelectedMember(null);
    setSelectedTemplate(null);
    setMembers([]);
    setDepartments([]);
    setAvailableTemplates([]);
    setSelectedSizes({});
    setProductSizingModes({});
    setLastMeasurement(null);
    setIsEditingMeasurement(false);
  };

  const searchParams = useSearchParams();
  const studentIdParam = searchParams.get('studentId');

  // 3. Fetch Members & Templates on Department selection
  useEffect(() => {
    const fetchDeptData = async () => {
      if (studentIdParam && !selectedMember) {
        setIsDataLoading(true);
        try {
          const response = await api.get(`/members`); 
          const member = response.data.find((m: any) => m.id.toString() === studentIdParam);
          if (member) {
            setSelectedMember(member);
            if (member.organization_id) setSelectedOrg(member.organization_id.toString());
            if (member.department_id) setSelectedDept(member.department_id.toString());
          }
        } catch (err) {
          toast.error('Failed to load member');
        } finally {
          setIsDataLoading(false);
        }
        return;
      }

      if (!selectedDept) {
        setMembers([]);
        setAvailableTemplates([]);
        setSelectedTemplate(null);
        return;
      }
      setIsDataLoading(true);
      try {
        const queryParams = new URLSearchParams();
        queryParams.append('deptId', selectedDept);
        if (selectedOrg) queryParams.append('orgId', selectedOrg);

        const [membersRes, templatesRes] = await Promise.all([
          api.get(`/members?classId=${selectedDept}`),
          api.get(`/templates?${queryParams.toString()}`)
        ]);
        setMembers(membersRes.data || []);
        setAvailableTemplates(templatesRes.data || []);
        if (templatesRes.data && templatesRes.data.length > 0) {
            // Automatically select and bind the assigned department bundle
            setSelectedTemplate(templatesRes.data[0]);
        } else {
            setSelectedTemplate(null);
        }
      } catch (err) {
        toast.error('Failed to load department members or templates');
      } finally {
        setIsDataLoading(false);
      }
    };
    fetchDeptData();
  }, [selectedDept, selectedOrg, studentIdParam]);

  // 4. Fetch Member Context (History & Template)
  useEffect(() => {
    const fetchMemberContext = async () => {
      if (!selectedMember) return;
      try {
        let historyRes: any;
        try {
          historyRes = await api.get(`/measurements/history/${selectedMember.id}`);
        } catch {
          historyRes = await api.get(`/measurements/member/${selectedMember.id}`);
        }
        
        if (historyRes?.data && historyRes.data.length > 0) {
            const latest = historyRes.data[0];
            setLastMeasurement(latest);
            setIsEditingMeasurement(false); // Display existing measurement banner by default

            // Populate initial sizing modes & selected sizes based on latest recorded fitting
            if (latest.dynamic_data) {
              const initialModes: Record<number, 'us_size_chart' | 'manual'> = {};
              const initialSizes: Record<string, string> = {};

              Object.entries(latest.dynamic_data).forEach(([prodName, data]: [string, any]) => {
                const prod = products.find(p => p.name === prodName);
                if (prod) {
                  initialModes[prod.id] = data?.strategy === 'us_size_chart' ? 'us_size_chart' : 'manual';
                  if (data?.selected_size && typeof data.selected_size === 'object') {
                    Object.entries(data.selected_size).forEach(([grpLabel, szVal]) => {
                      initialSizes[`${prod.id}-${grpLabel}`] = String(szVal);
                    });
                  }
                }
              });
              setProductSizingModes(prev => ({ ...initialModes, ...prev }));
              setSelectedSizes(prev => ({ ...initialSizes, ...prev }));
            }
        } else {
            setLastMeasurement(null);
            setIsEditingMeasurement(true); // Direct entry for new member without measurements
        }
      } catch (err) {
        console.error('History or Template fetch failed:', err);
        setLastMeasurement(null);
        setIsEditingMeasurement(true);
      }
    };
    fetchMemberContext();
  }, [selectedMember, products]);

  const handleAddExtraField = (field: { label: string, unit: string }) => {
    setExtraFields([...extraFields, field]);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedMember || !selectedTemplate) return;
    
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const suggested_size = formData.get('suggested_size');
    const notes = formData.get('notes');
    const recorded_by = currentUser?.id || undefined;
    
    // Group measurements product-wise
    const config = matchesGenderValue(selectedMember.gender, 'Female') ? selectedTemplate.girls_config : selectedTemplate.boys_config;
    const dynamic_data: any = {};
    
    config?.forEach((item: any) => {
      const prod = products.find(p => p.id === item.product_id);
      if (prod) {
        // Enforce strict mutual exclusivity: standard US size OR custom measurement, never both
        const currentMode = productSizingModes[prod.id] || (item.entry_methods?.includes('us_size_chart') ? 'us_size_chart' : 'manual');
        
        if (currentMode === 'us_size_chart') {
          const chart = getResolvedChart(prod);
          const selections: {[key: string]: string} = {};
          const assignedDims: {[key: string]: string} = {};
          
          chart?.metric_groups?.forEach((group: any) => {
            const val = formData.get(`${prod.id}-${group.label}`) || selectedSizes[`${prod.id}-${group.label}`];
            if (val) {
              const valStr = val.toString();
              selections[group.label] = valStr;
              const foundData = group.data?.find((d: any) => String(d.size).toLowerCase() === valStr.toLowerCase());
              if (foundData?.value) {
                assignedDims[group.label] = `${foundData.value}${chart.unit ? ' ' + chart.unit : ''}`;
              }
            }
          });

          dynamic_data[prod.name] = {
            selected_size: selections,
            assigned_dimensions: assignedDims,
            strategy: 'us_size_chart',
            chart_id: chart?.id || prod.size_chart_id,
            chart_name: chart?.name || prod.name,
            chart_unit: chart?.unit || 'in'
          };
        } else {
          dynamic_data[prod.name] = {
            strategy: 'manual'
          };
          (prod.measurements || []).forEach((label: string) => {
            const val = formData.get(`${prod.id}-${label}`);
            if (val !== null && val !== undefined && val !== '') {
              dynamic_data[prod.name][label] = val;
            }
          });
        }
      }
    });

    try {
      const saveRes = await api.post('/measurements/record', {
        member_id: selectedMember.id,
        suggested_size,
        notes,
        dynamic_data,
        recorded_by,
        status: 'Pending',
        force_new: Boolean(lastMeasurement)
      });

      toast.success(
        lastMeasurement 
          ? 'Measurement updated — submitted to Admin Approval Queue!' 
          : 'Measurement recorded — submitted to Admin Approval Queue!'
      );

      // Update members list state to Pending review
      setMembers(prev => {
        const updated = prev.map(m => {
          if (String(m.id) === String(selectedMember.id)) {
            return { ...m, measurement_status: 'Pending' };
          }
          return m;
        });
        return updated;
      });

      if (saveRes?.data?.measurement) {
        setLastMeasurement(saveRes.data.measurement);
        setIsEditingMeasurement(false);
      }

      // Wait 300ms for DB index to catch up before re-fetch
      setTimeout(async () => {
        const response = await api.get(`/members?classId=${selectedDept}`);
        setMembers(response.data);
      }, 300);
    } catch (err) {
      toast.error('Failed to update sizing');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header & Advanced Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div>
           <h1 className="text-4xl font-black italic tracking-tighter text-zinc-900">Record Measurements</h1>
           <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#C82A2B] mt-1 opacity-70">Tailoring Intelligence</p>
        </div>

        {!selectedMember && (
          <div className="flex flex-col sm:flex-row gap-4 flex-1 max-w-2xl bg-white p-4 rounded-[2rem] border border-[#C82A2B]/15 shadow-sm">
            <div className="flex-1">
               <label className="text-[9px] font-black uppercase tracking-widest text-zinc-900 mb-2 px-2 flex items-center gap-2">
                 <Building2 size={10} /> Organization
               </label>
               <Select 
                 name="filter_org" 
                 options={organizations} 
                 defaultValue={selectedOrg}
                 onChange={(val) => setSelectedOrg(val)}
               />
            </div>
            <div className="flex-1">
               <label className="text-[9px] font-black uppercase tracking-widest text-zinc-900 mb-2 px-2 flex items-center gap-2">
                 <Library size={10} /> Department
               </label>
               <Select 
                 name="filter_dept" 
                 options={departments.length > 0 ? departments : [{ label: 'Select Organization...', value: '' }]} 
                 defaultValue={selectedDept}
                 onChange={(val) => setSelectedDept(val)}
                 disabled={!selectedOrg}
               />
            </div>
            <div className="flex items-end pb-1">
               <Button 
                variant="secondary" 
                onClick={handleReset}
                className="h-10 px-4 rounded-xl text-[9px] font-black uppercase border-none bg-zinc-50 hover:bg-zinc-100 text-zinc-400 gap-2"
               >
                  Reset
               </Button>
            </div>
          </div>
        )}
      </div>

      {/* Alert banner with direct button if selected department has no industry template */}
      {!selectedMember && selectedDept && !isDataLoading && availableTemplates.length === 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 rounded-3xl shadow-sm animate-in fade-in duration-300">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-700 shrink-0">
              <AlertCircle size={20} />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-amber-900">
                No Industry Template Created for this Department
              </p>
              <p className="text-[11px] text-amber-700/90 font-bold">
                Garment sizing bundle templates have not been configured for this department or customer yet.
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={() => router.push('/measurements/templates')}
            className="h-10 px-5 rounded-2xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-wider gap-2 shrink-0 shadow-md shadow-[#C82A2B]/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus size={14} strokeWidth={3} />
            Configure Industry Template
          </Button>
        </div>
      )}

      {!selectedMember ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {members.map((m) => (
            <Card 
              key={m.id} 
              className="p-6 cursor-pointer hover:border-[#C82A2B] hover:shadow-2xl transition-all group border-2 border-transparent"
              onClick={() => setSelectedMember(m)}
            >
               <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-zinc-100 rounded-2xl flex items-center justify-center text-zinc-900 font-black italic group-hover:bg-[#C82A2B] group-hover:text-white transition-all">
                    {m.full_name.charAt(0)}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-sm ${
                      matchesGenderValue(m.gender, 'Female') ? 'bg-pink-100 text-pink-600' : 'bg-blue-100 text-blue-600'
                    }`}>
                      {m.gender || 'Not Set'}
                    </div>
                    {m.measurement_status === 'Approved' ? (
                      <div className="flex items-center gap-1.5 px-3 py-1 bg-green-50 text-green-700 rounded-full text-[9px] font-black uppercase tracking-widest border border-green-100 animate-in zoom-in duration-500 shadow-sm">
                        <ShieldCheck size={10} strokeWidth={3} />
                        Measured
                      </div>
                    ) : m.measurement_status === 'Pending' ? (
                      <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 rounded-full text-[9px] font-black uppercase tracking-widest border border-amber-100 animate-pulse shadow-sm">
                        <Clock size={10} strokeWidth={3} />
                        Reviewing
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 px-3 py-1 bg-zinc-50 text-zinc-400 rounded-full text-[9px] font-black uppercase tracking-widest border border-zinc-100 opacity-60">
                        <Info size={10} strokeWidth={3} />
                        Not Measured
                      </div>
                    )}
                  </div>
               </div>
               <h3 className="font-bold text-zinc-900 text-base leading-tight">{m.full_name}</h3>
               <p className="text-[9px] font-black text-[#C82A2B] tracking-widest mt-1 opacity-60 uppercase">ID: {m.admission_no}</p>
            </Card>
          ))}
          
          {!selectedDept && (
            <div className="col-span-full py-20 text-center opacity-20">
               <Scale size={64} className="mx-auto mb-4" />
               <p className="text-xl font-black italic tracking-tighter">Choose Organization & Department to begin</p>
            </div>
          )}

          {isDataLoading && (
             <div className="col-span-full py-20 flex justify-center">
                <div className="w-12 h-12 border-4 border-[#C82A2B]/10 border-t-[#C82A2B] rounded-full animate-spin" />
             </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-20 animate-in zoom-in duration-500">
            {/* Member Profile & HISTORY */}
            <div className="lg:col-span-1 space-y-6">
                <Card className="p-8 border-none bg-gradient-to-br from-[#9E1B1D] to-[#C82A2B] text-white shadow-2xl relative overflow-hidden">
                   <div className="relative z-10">
                      <Button 
                        variant="secondary" 
                        onClick={() => setSelectedMember(null)}
                        className="h-10 px-6 rounded-xl bg-white/20 hover:bg-white/30 border-none text-white text-[10px] font-black uppercase tracking-widest mb-8 gap-2"
                      >
                         &larr; Back to Measurements
                      </Button>
                      <h2 className="text-3xl font-black italic tracking-tighter mb-4">{selectedMember.full_name}</h2>
                      <div className="space-y-2 opacity-70">
                         <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest">
                            <ShieldCheck size={14} /> ID: {selectedMember.admission_no}
                         </div>
                         <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest">
                            <User size={14} /> Gender: {selectedMember.gender || 'Not Set'}
                         </div>
                      </div>
                   </div>
                </Card>

                {/* DEPARTMENT BUNDLE: Auto-linked if 1, Selection presented if > 1 */}
                {availableTemplates.length === 0 ? (
                  <Card className="p-6 border border-amber-200/80 bg-amber-50/40 shadow-xl rounded-[2rem] space-y-4">
                     <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2">
                           <Library size={14} className="text-amber-600" />
                           Department Bundle
                        </h3>
                        <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 text-[8px] font-black uppercase tracking-wider rounded-full border border-amber-200">
                           Template Missing
                        </span>
                     </div>
                     <p className="text-xs text-amber-800 font-bold">
                        No uniform bundle templates defined for this department or customer.
                     </p>
                     <Button
                        type="button"
                        onClick={() => router.push('/measurements/templates')}
                        className="w-full h-11 rounded-2xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-wider gap-2 shadow-lg shadow-[#C82A2B]/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
                     >
                        <Plus size={14} strokeWidth={3} />
                        Configure Industry Template
                     </Button>
                  </Card>
                ) : availableTemplates.length === 1 ? (
                  <Card className="p-6 border border-zinc-150 bg-white shadow-lg rounded-[2rem]">
                     <div className="flex items-center justify-between mb-3">
                        <h3 className="text-[11px] font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2">
                           <Library size={14} className="text-[#C82A2B]" />
                           Department Bundle
                        </h3>
                        <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 text-[8px] font-black uppercase tracking-wider rounded-full border border-emerald-100 flex items-center gap-1">
                           <CheckCircle2 size={10} /> Auto-Linked
                        </span>
                     </div>
                     <div className="p-4 rounded-2xl bg-[#C82A2B]/5 border border-[#C82A2B]/20 flex items-center justify-between">
                        <div>
                           <p className="font-black text-xs text-[#C82A2B]">{selectedTemplate?.name}</p>
                           <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest mt-1">
                              {matchesGenderValue(selectedMember.gender, 'Female') ? selectedTemplate?.girls_config?.length : selectedTemplate?.boys_config?.length} Products Assigned
                           </p>
                        </div>
                        <div className="w-6 h-6 rounded-full bg-[#C82A2B] flex items-center justify-center text-white">
                           <CheckCircle2 size={14} />
                        </div>
                     </div>
                  </Card>
                ) : (
                  <Card className="p-6 border-2 border-[#C82A2B]/30 bg-white shadow-xl rounded-[2rem]">
                     <div className="flex items-center justify-between mb-3">
                        <div>
                           <h3 className="text-xs font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2">
                              <Library size={15} className="text-[#C82A2B]" />
                              Select Bundle Template
                           </h3>
                           <p className="text-[9px] text-zinc-400 font-bold mt-0.5">
                             {availableTemplates.length} bundles available for this department
                           </p>
                        </div>
                        <span className="px-2.5 py-1 bg-amber-50 text-amber-700 text-[9px] font-black uppercase tracking-wider rounded-xl border border-amber-200">
                           Choose Set
                        </span>
                     </div>

                     <div className="space-y-2.5 pt-1">
                        {availableTemplates.map(t => {
                           const isSelected = selectedTemplate?.id === t.id;
                           const prodCount = matchesGenderValue(selectedMember.gender, 'Female') ? t.girls_config?.length : t.boys_config?.length;
                           return (
                              <button 
                                 key={t.id}
                                 type="button"
                                 onClick={() => setSelectedTemplate(t)}
                                 className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between text-left cursor-pointer ${
                                    isSelected 
                                    ? 'border-[#C82A2B] bg-[#C82A2B]/10 shadow-md ring-2 ring-[#C82A2B]/20' 
                                    : 'border-zinc-200 bg-zinc-50/60 hover:border-[#C82A2B]/40 hover:bg-white'
                                 }`}
                              >
                                 <div>
                                    <p className={`font-black text-xs ${isSelected ? 'text-[#C82A2B]' : 'text-zinc-900'}`}>
                                       {t.name}
                                    </p>
                                    <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest mt-1">
                                       {prodCount || 0} Products Linked
                                    </p>
                                 </div>
                                 <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${
                                    isSelected ? 'border-[#C82A2B] bg-[#C82A2B] text-white shadow-sm' : 'border-zinc-300 bg-white'
                                 }`}>
                                    {isSelected ? <CheckCircle2 size={14} /> : <div className="w-2 h-2 rounded-full bg-zinc-200" />}
                                 </div>
                              </button>
                           );
                        })}
                     </div>
                  </Card>
                )}

                {/* HISTORICAL PREVIEW CARD */}
                {lastMeasurement && (
                  <Card className="p-6 border-none shadow-xl bg-orange-50/80 border border-orange-100 animate-in fade-in duration-300">
                     <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-orange-100 text-orange-600">
                           <History size={20} />
                        </div>
                        <div>
                           <h4 className="text-[11px] font-black uppercase tracking-widest text-zinc-900">Active Measurement Record</h4>
                           <p className="text-[9px] font-bold text-zinc-400">
                             Recorded on {formatDate(lastMeasurement.recorded_at)}
                           </p>
                        </div>
                     </div>

                     <div className="space-y-6">
                        {lastMeasurement && Object.entries(lastMeasurement.dynamic_data || {}).map(([prodName, prodData]: [string, any]) => {
                          const display = extractGarmentDisplayMetrics(prodName, prodData, sizeCharts);
                          return (
                            <div key={prodName} className="space-y-3 pb-4 border-b border-orange-100 last:border-0">
                               <div className="flex items-center justify-between">
                                  <h5 className="text-[10px] font-black text-orange-600 uppercase tracking-widest">{prodName}</h5>
                                  <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded border ${
                                     display.strategy === 'us_size_chart'
                                       ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                       : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}>
                                     {display.strategy === 'us_size_chart' ? 'US Standard Size' : 'Custom Bespoke'}
                                  </span>
                               </div>
                               <div className="grid grid-cols-2 gap-x-8 gap-y-3">
                                  {display.metrics.map((m) => {
                                     const fieldConfig = measurementFields.find(f => f.label === m.label);
                                     const unit = m.isStandardSize ? '' : (fieldConfig?.unit || 'In');
                                     return (
                                        <div key={m.label} className="flex justify-between items-end border-b border-orange-50/50 pb-1 group">
                                           <span className="text-[9px] font-black uppercase tracking-widest text-zinc-900 opacity-50 truncate max-w-[110px]" title={m.label}>
                                              {m.label}
                                           </span>
                                           <div className="flex items-baseline gap-1 text-right">
                                              <span className="text-xs font-black italic tracking-tight text-zinc-900">{m.value}</span>
                                              {unit && <span className="text-[7px] font-black uppercase text-zinc-300">{unit}</span>}
                                           </div>
                                        </div>
                                     );
                                  })}
                               </div>
                            </div>
                          );
                        })}
                        
                        {lastMeasurement && (
                          <div className="space-y-4">
                            <div className="pt-3 flex justify-between items-center border-t border-orange-100/50 mt-4">
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-black text-orange-600 uppercase">Captured By</span>
                                    <span className="text-[9px] font-bold text-zinc-900 opacity-60">{lastMeasurement.user_profiles?.full_name || 'System'}</span>
                                </div>
                                {/* <div className="flex flex-col items-end">
                                    <span className="text-[10px] font-black text-orange-600 uppercase">Suggested Size</span>
                                    <span className="px-3 py-1 bg-white rounded-lg font-black text-zinc-900 shadow-sm">{lastMeasurement.suggested_size}</span>
                                </div> */}
                            </div>
                            <div className="flex items-center gap-2 px-3 py-2 bg-green-50 text-green-700 rounded-xl border border-green-100 shadow-sm animate-in zoom-in duration-500">
                                <ShieldCheck size={14} strokeWidth={3} />
                                <span className="text-[10px] font-black uppercase tracking-wider">Measured</span>
                            </div>
                          </div>
                        )}
                     </div>
                  </Card>
                )}
            </div>

            {/* Active Measurement Profile & Sizing Entry Form */}
            <div className="lg:col-span-2 space-y-8">
                {lastMeasurement && (
                  <Card className="p-8 md:p-10 border-2 border-emerald-500/25 bg-gradient-to-br from-emerald-50/40 via-white to-emerald-50/20 rounded-[3rem] shadow-xl animate-in fade-in slide-in-from-top-4 duration-500">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-emerald-500/15">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
                          <ShieldCheck size={30} strokeWidth={2.5} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-2xl font-black italic tracking-tighter text-zinc-900">Active Measurement on File</h3>
                            <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border shadow-xs ${
                              lastMeasurement.status === 'Approved'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-amber-100 text-amber-800 border-amber-200'
                            }`}>
                              {lastMeasurement.status === 'Approved' ? 'Verified for Commercial Orders' : 'Pending Admin Approval'}
                            </span>
                          </div>
                          <p className="text-[10px] text-zinc-500 font-bold mt-1.5 flex items-center gap-2">
                            <span>Recorded {formatDate(lastMeasurement.recorded_at)}</span>
                            <span>•</span>
                            <span>By: {lastMeasurement.user_profiles?.full_name || 'Staff'}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 self-start md:self-auto">
                        <div className="px-5 py-2.5 bg-white rounded-2xl border border-emerald-200/80 shadow-sm text-right">
                          <p className="text-[8px] font-black uppercase tracking-widest text-zinc-400">Active Size</p>
                          <p className="text-2xl font-black italic text-zinc-900 leading-none mt-0.5">{lastMeasurement.suggested_size}</p>
                        </div>
                      </div>
                    </div>

                    <div className="py-6 space-y-4">
                      {lastMeasurement.status === 'Approved' ? (
                        <p className="text-xs text-zinc-900 leading-relaxed font-medium">
                          <strong className="text-emerald-800 font-bold">Reusable for Subsequent Orders: </strong>
                          This member already has verified measurements in the ERP. These metrics are <strong>automatically reused</strong> whenever new dress orders, annual batches, or quotation allocations are created for {selectedMember.full_name}. No re-entry is necessary unless their physical fitting has changed.
                        </p>
                      ) : (
                        <p className="text-xs text-zinc-900 leading-relaxed font-medium">
                          <strong className="text-amber-800 font-bold">Awaiting Admin Approval: </strong>
                          These metrics have been recorded and are currently in the <strong>Admin Approvals Queue</strong>. Once approved by an Admin or Head Tailor at <code>Admin &gt; Approvals &gt; Measurements</code>, they will be released for repeat commercial orders and job cards.
                        </p>
                      )}

                      {/* Snapshot of recorded product sizes / metrics */}
                      {lastMeasurement.dynamic_data && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
                          {Object.entries(lastMeasurement.dynamic_data).map(([prodName, prodData]: [string, any]) => {
                            const display = extractGarmentDisplayMetrics(prodName, prodData, sizeCharts);
                            return (
                              <div key={prodName} className="p-3.5 bg-white rounded-2xl border border-emerald-100 shadow-xs">
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <p className="text-[9px] font-black uppercase tracking-widest text-[#C82A2B] truncate">{prodName}</p>
                                  <span className={`text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded ${
                                    display.strategy === 'us_size_chart' ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'
                                  }`}>
                                    {display.strategy === 'us_size_chart' ? 'US Size' : 'Bespoke'}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-zinc-900 leading-snug">{display.summaryText}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="pt-6 border-t border-emerald-500/15 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-2 text-emerald-800">
                        <CheckCircle2 size={16} className="text-emerald-600" />
                        <span className="text-[11px] font-black uppercase tracking-wide">
                          Active in Commercial Quotations & Factory Job Cards
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setSelectedMember(null)}
                          className="h-11 px-5 rounded-2xl bg-white hover:bg-zinc-100 text-zinc-900 font-black uppercase text-[10px] tracking-wider border border-zinc-200"
                        >
                          Select Next Member
                        </Button>
                        <Button
                          type="button"
                          onClick={() => setIsEditingMeasurement(!isEditingMeasurement)}
                          className="h-11 px-6 rounded-2xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white font-black uppercase text-[10px] tracking-widest flex items-center gap-2 shadow-md shadow-[#C82A2B]/25 transition-all hover:scale-[1.02] active:scale-[0.98]"
                        >
                          <Ruler size={14} />
                          {isEditingMeasurement ? 'Hide Update Form' : 'Update Sizing / Log New Fitting'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}

                {/* Sizing Entry / Edit Form */}
                {(!lastMeasurement || isEditingMeasurement) && (
                <Card className="p-10 border-none shadow-2xl rounded-[3rem] animate-in fade-in slide-in-from-bottom-4 duration-500">
                   <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-10">
                      <div className="flex items-center gap-3">
                         <div className="w-10 h-10 rounded-xl bg-[#C82A2B]/10 flex items-center justify-center text-[#C82A2B]">
                            {lastMeasurement ? <Ruler size={20} /> : <Clock size={20} />}
                         </div>
                         <div>
                            <h3 className="text-xl font-black italic tracking-tighter text-zinc-900">
                              {lastMeasurement ? 'Update Sizing / Log New Fitting' : 'New Sizing Entry'}
                            </h3>
                            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#C82A2B] opacity-60">
                              {lastMeasurement ? 'Pre-populated with previous metrics — only edit fields that changed' : 'Record initial metrics for this member'}
                            </p>
                         </div>
                      </div>
                      
                      {selectedTemplate && (
                        <div className="flex flex-wrap gap-2 md:justify-end max-w-md">
                           {(matchesGenderValue(selectedMember.gender, 'Female') ? selectedTemplate.girls_config : selectedTemplate.boys_config)?.map((item: any) => {
                              const prod = products.find(p => p.id === item.product_id);
                              return (
                                 <div key={item.product_id} className="px-3 py-1.5 bg-[#C82A2B]/5 border border-[#C82A2B]/10 rounded-xl flex items-center gap-2">
                                    <Package size={10} className="text-[#C82A2B]" />
                                    <span className="text-[10px] font-black uppercase text-zinc-900">{prod?.name} ({prod?.art_number})</span>
                                    <span className="text-[9px] font-bold text-[#C82A2B] bg-white px-2 rounded-lg ml-1">x{item.quantity}</span>
                                 </div>
                              );
                           })}
                        </div>
                      )}

                      {availableTemplates.length > 1 && (
                        <div className="flex items-center gap-2 px-3.5 py-1.5 bg-amber-50 rounded-xl border border-amber-200 shrink-0">
                          <Library size={13} className="text-amber-800" />
                          <span className="text-[9px] font-black uppercase tracking-wider text-amber-800">Switch Bundle:</span>
                          <Select
                            value={selectedTemplate?.id || ''}
                            onChange={(e) => {
                              const found = availableTemplates.find(t => String(t.id) === e.target.value);
                              if (found) setSelectedTemplate(found);
                            }}
                            className="text-xs font-bold text-zinc-900 bg-white border border-amber-200 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-[#C82A2B]"
                          >
                            {availableTemplates.map(t => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({matchesGenderValue(selectedMember.gender, 'Female') ? t.girls_config?.length : t.boys_config?.length} items)
                              </option>
                            ))}
                          </Select>
                        </div>
                      )}
                   </div>

                  <form 
                    key={selectedMember.id + (lastMeasurement?.recorded_at || '') + (selectedTemplate?.id || '')}
                    onSubmit={handleSave} 
                    className="space-y-10"
                  >
                    {!selectedTemplate ? (
                       <div className="py-16 text-center space-y-4 bg-zinc-50/60 rounded-[2.5rem] border border-dashed border-zinc-200 p-8">
                          <div className="w-16 h-16 rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto shadow-inner">
                             <Library size={30} />
                          </div>
                          <div className="space-y-1">
                             <h4 className="text-sm font-black uppercase tracking-widest text-zinc-900">
                                No Industry Template Assigned
                             </h4>
                             <p className="text-xs text-zinc-400 font-bold max-w-md mx-auto">
                                Uniform garment bundles have not been configured for this department or customer.
                             </p>
                          </div>
                          <Button
                             type="button"
                             onClick={() => router.push('/measurements/templates')}
                             className="h-11 px-6 rounded-2xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-wider gap-2 shadow-lg shadow-[#C82A2B]/20 mx-auto transition-all hover:scale-[1.02] active:scale-[0.98]"
                          >
                             <Plus size={15} strokeWidth={3} />
                             Open Industry Templates
                          </Button>
                       </div>
                    ) : (
                       <div className="space-y-12">
                          {(matchesGenderValue(selectedMember.gender, 'Female') ? selectedTemplate.girls_config : selectedTemplate.boys_config)?.map((item: any) => {
                             const prod = products.find(p => p.id === item.product_id);
                             if (!prod) return null;

                             return (
                               <div key={prod.id} className="p-8 bg-zinc-50/50 rounded-[2.5rem] border border-zinc-100/50">
                                  <div className="flex items-center gap-3 mb-8">
                                     <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-[#C82A2B]">
                                        <Package size={24} />
                                     </div>
                                     <div>
                                        <div className="flex items-center gap-2">
                                           <h4 className="text-lg font-black italic tracking-tighter text-zinc-900">{prod.name} ({prod.art_number})</h4>
                                           <span className="px-2 py-0.5 bg-[#C82A2B] text-white text-[10px] font-black rounded-lg">x{item.quantity}</span>
                                        </div>
                                        <p className="text-[9px] font-black uppercase tracking-widest text-[#C82A2B] opacity-60">Sizing requirements</p>
                                     </div>
                                  </div>

                                  {/* Sizing Mode Switcher: Strictly Mutually Exclusive */}
                                   <div className="flex items-center gap-2 mb-8 p-1.5 bg-zinc-100/80 rounded-2xl w-fit border border-zinc-200/60">
                                     <button
                                       type="button"
                                       disabled={sizeCharts.length === 0}
                                       onClick={() => setProductSizingModes(prev => ({ ...prev, [prod.id]: 'us_size_chart' }))}
                                       className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                         (productSizingModes[prod.id] || (item.entry_methods?.includes('us_size_chart') ? 'us_size_chart' : 'manual')) === 'us_size_chart'
                                           ? 'bg-white text-zinc-900 shadow-sm'
                                           : 'text-zinc-400 hover:text-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed'
                                       }`}
                                     >
                                       <Ruler size={13} />
                                       <span>Standard US Size</span>
                                     </button>
                                     <button
                                       type="button"
                                       onClick={() => setProductSizingModes(prev => ({ ...prev, [prod.id]: 'manual' }))}
                                       className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                         (productSizingModes[prod.id] || (item.entry_methods?.includes('us_size_chart') ? 'us_size_chart' : 'manual')) === 'manual'
                                           ? 'bg-white text-zinc-900 shadow-sm'
                                           : 'text-zinc-400 hover:text-zinc-700'
                                       }`}
                                     >
                                       <User size={13} />
                                       <span>Custom Measurement</span>
                                     </button>
                                   </div>

                                   {/* Dynamic Strategy UI: Strictly Either Standard US Size OR Custom Measurement */}
                                   {(productSizingModes[prod.id] || (item.entry_methods?.includes('us_size_chart') ? 'us_size_chart' : 'manual')) === 'us_size_chart' ? (
                                     <div className="space-y-12">
                                        {(() => {
                                           const chart = getResolvedChart(prod);
                                           
                                           return (
                                             <>
                                               {/* Size Chart Switcher / Indicator Bar */}
                                               <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-zinc-100/70 rounded-2xl border border-zinc-200/60">
                                                 <div className="flex items-center gap-2">
                                                   <Ruler size={16} className="text-[#C82A2B]" />
                                                   <span className="text-xs font-black uppercase tracking-wider text-zinc-900">Active Size Chart:</span>
                                                   <span className="text-xs font-bold text-[#C82A2B]">{chart?.name || 'Standard Chart'}</span>
                                                   {chart?.unit && <span className="text-[10px] text-zinc-400 font-bold">({chart.unit})</span>}
                                                 </div>
                                                 {sizeCharts.length > 1 && (
                                                   <div className="flex items-center gap-2">
                                                     <span className="text-[10px] font-black uppercase text-zinc-400">Switch Chart:</span>
                                                     <Select
                                                       value={chart?.id || ''}
                                                       onChange={(e) => setProductAssignedChart(prev => ({ ...prev, [prod.id]: e.target.value }))}
                                                       className="text-xs font-bold bg-white border border-zinc-200 rounded-xl px-3 py-1.5 text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#C82A2B]"
                                                     >
                                                       {sizeCharts.map((c: any) => (
                                                         <option key={c.id} value={c.id}>
                                                           {c.name} {c.unit ? `(${c.unit})` : ''}
                                                         </option>
                                                       ))}
                                                     </Select>
                                                   </div>
                                                 )}
                                               </div>

                                               {chart?.metric_groups?.map((group: any) => {
                                                 const groupSizes = group.data?.map((d: any) => d.size) || [];
                                                 const selectionKey = `${prod.id}-${group.label}`;
                                                 
                                                 // Resolve current selection: state first, then history
                                                 const historyVal = lastMeasurement?.dynamic_data?.[prod.name]?.selected_size?.[group.label];
                                                 const currentSize = selectedSizes[selectionKey] || historyVal;

                                                 return (
                                                    <div key={group.label} className="space-y-6">
                                                       <div className="flex items-center justify-between">
                                                          <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900">
                                                             Select {group.label}
                                                          </label>
                                                          <div className="flex items-center gap-2 text-[#C82A2B]">
                                                             <Ruler size={12} />
                                                             <span className="text-[9px] font-black uppercase tracking-widest">{chart?.name || 'Standard Chart'}</span>
                                                          </div>
                                                       </div>

                                                       <input type="hidden" name={selectionKey} value={currentSize || ''} />
                                                       
                                                       <div className="flex flex-wrap gap-4">
                                                          {groupSizes.map((size: string) => {
                                                             const isSelected = currentSize === size;
                                                             const dimVal = group.data?.find((d: any) => d.size === size)?.value;
                                                             return (
                                                                <button
                                                                   key={size}
                                                                   type="button"
                                                                   onClick={() => setSelectedSizes(prev => ({...prev, [selectionKey]: size}))}
                                                                   className={`min-w-[84px] h-[72px] px-3 py-2 flex flex-col items-center justify-center border-2 rounded-2xl transition-all font-black relative group cursor-pointer ${
                                                                      isSelected 
                                                                      ? 'bg-[#C82A2B] border-[#C82A2B] text-white shadow-xl scale-105 z-10' 
                                                                      : 'bg-white border-zinc-100 text-zinc-900 hover:border-[#C82A2B]/30'
                                                                   }`}
                                                                >
                                                                   <span className="text-sm font-black">{size}</span>
                                                                   {dimVal && (
                                                                      <span className={`text-[8.5px] font-bold tracking-tight mt-0.5 ${isSelected ? 'text-white/80' : 'text-zinc-400 group-hover:text-[#C82A2B]'}`}>
                                                                         {dimVal}{chart.unit ? ` ${chart.unit}` : ''}
                                                                      </span>
                                                                   )}
                                                                   {isSelected && (
                                                                      <div className="absolute -top-1 -right-1 w-5 h-5 bg-white rounded-full flex items-center justify-center shadow-md animate-in zoom-in duration-300">
                                                                         <ShieldCheck size={12} className="text-[#C82A2B]" />
                                                                      </div>
                                                                   )}
                                                                </button>
                                                             );
                                                          })}
                                                       </div>
                                                    </div>
                                                 );
                                               })}

                                              {/* Live Reference Card */}
                                              <div className="bg-[#fcf8f5] p-8 rounded-[2.5rem] border border-[#C82A2B]/10 shadow-inner">
                                                 <div className="flex items-center gap-3 mb-6">
                                                    <div className="w-1.5 h-6 bg-[#C82A2B] rounded-full" />
                                                    <h5 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-900">
                                                       Live Chart Reference
                                                    </h5>
                                                 </div>
                                                 
                                                 <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 gap-8">
                                                    {chart?.metric_groups?.map((group: any) => {
                                                       const selectionKey = `${prod.id}-${group.label}`;
                                                       const currentVal = selectedSizes[selectionKey] || lastMeasurement?.dynamic_data?.[prod.name]?.selected_size?.[group.label];
                                                       const metricValue = group.data.find((d: any) => d.size === currentVal)?.value || '--';
                                                       
                                                       return (
                                                          <div key={group.label} className="bg-white p-6 rounded-3xl shadow-sm border border-[#C82A2B]/10 flex flex-col items-center group hover:bg-[#C82A2B] transition-all">
                                                             <span className="text-[8px] font-black text-zinc-400 uppercase tracking-widest group-hover:text-white/60">{group.label}</span>
                                                             {currentVal && <span className="text-[7px] font-bold text-[#C82A2B] mb-1 group-hover:text-white/80">SIZE: {currentVal}</span>}
                                                             <div className="flex items-baseline gap-1 mt-2">
                                                                <span className="text-xl font-black italic tracking-tighter text-zinc-900 group-hover:text-white">{metricValue}</span>
                                                                <span className="text-[8px] font-black uppercase text-zinc-300 group-hover:text-white/40">{chart.unit}</span>
                                                             </div>
                                                          </div>
                                                       );
                                                    })}
                                                 </div>
                                              </div>
                                            </>
                                          );
                                       })()}
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-8">
                                      {(prod.measurements || []).map((label: string) => {
                                          const field = measurementFields.find((f: any) => f.label === label && f.product_type_id === prod.product_type_id)
                                            || measurementFields.find((f: any) => f.label === label && !f.product_type_id)
                                            || measurementFields.find((f: any) => f.label === label);
                                          const historyVal = lastMeasurement?.dynamic_data?.[prod.name]?.[label] || '';
                                          
                                          return (
                                            <div key={`${prod.id}-${label}`} className="space-y-1.5">
                                              <div className="flex items-center justify-between">
                                                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-900 flex items-center gap-1.5">
                                                  <span>{label}</span>
                                                  {field?.description && (
                                                    <span 
                                                      title={field.description}
                                                      className="cursor-help inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#C82A2B]/10 text-[#C82A2B] hover:bg-[#C82A2B] hover:text-white transition-all text-[9px]"
                                                    >
                                                      <Info size={10} strokeWidth={2.5} />
                                                    </span>
                                                  )}
                                                </label>
                                                {field?.is_required && (
                                                  <span className="text-[8px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                                                    Required
                                                  </span>
                                                )}
                                              </div>
                                              <Input 
                                                name={`${prod.id}-${label}`} 
                                                suffix={field?.unit || 'In'}
                                                defaultValue={historyVal} 
                                                type="number" 
                                                step="0.1" 
                                                required={field?.is_required}
                                                className={historyVal ? 'border-[#C82A2B]/20 bg-white shadow-sm' : 'bg-white shadow-sm border-zinc-100'}
                                              />
                                              {field?.description && (
                                                <p className="text-[10px] text-zinc-400 font-medium italic leading-tight pl-0.5">
                                                  {field.description}
                                                </p>
                                              )}
                                            </div>
                                          );
                                      })}
                                    </div>
                                  )}
                               </div>
                             );
                          })}
                       </div>
                    )}

                    <div className="md:col-span-2 pt-6 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-50/80 p-4 rounded-2xl border border-zinc-200/60">
                       <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#C82A2B]/10 border border-[#C82A2B]/20 flex items-center justify-center text-[#C82A2B] font-black text-sm shrink-0">
                             {currentUser?.fullName?.charAt(0) || <User size={18} />}
                          </div>
                          <div>
                             <div className="flex items-center gap-2">
                                <span className="text-[12px] font-black uppercase text-zinc-900 tracking-wide">
                                   {currentUser?.fullName || currentUser?.email || 'Active Staff'}
                                </span>
                                <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#C82A2B]/15 text-[#C82A2B]">
                                   {currentUser?.role || 'Staff'}
                                </span>
                             </div>
                             <p className="text-[10px] text-zinc-500 font-medium mt-0.5">
                                Recording Officer &bull; Automatically attributed to your logged-in profile
                             </p>
                          </div>
                       </div>
                       <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-100/60 shrink-0 self-start sm:self-auto">
                          <CheckCircle2 size={13} className="text-emerald-500" />
                          <span>Auto-Attributed</span>
                       </div>
                    </div>
                    <div className="md:col-span-2 pt-8 border-t border-zinc-50 grid grid-cols-1 gap-8">
                       <Input 
                          name="notes" 
                          label="Special Tailoring Instructions" 
                          defaultValue={lastMeasurement?.notes}
                          placeholder="e.g. Loose fit on sleeves" 
                       />
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-between gap-6 pt-8 border-t border-zinc-100">
                       <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shrink-0">
                             <Clock size={16} />
                          </div>
                          <div className="flex flex-col">
                             <span className="text-xs font-black uppercase text-zinc-900 tracking-wide">
                                Submits to Admin Approval Queue
                             </span>
                             <span className="text-[10px] text-zinc-400 font-medium">
                                Sizing enters as Pending and will be audited at Admin &gt; Approvals before release
                             </span>
                          </div>
                       </div>

                       <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                          {lastMeasurement && isEditingMeasurement && (
                             <Button 
                                type="button" 
                                variant="secondary"
                                onClick={() => setIsEditingMeasurement(false)}
                                className="h-16 px-8 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-black uppercase text-[10px] tracking-wider"
                             >
                                Cancel
                             </Button>
                          )}
                          <Button 
                            type="submit" 
                            isLoading={isLoading}
                            className="h-16 px-14 rounded-2xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white font-black uppercase text-[11px] tracking-[0.2em] shadow-xl shadow-[#C82A2B]/25 flex gap-3 transition-opacity"
                          >
                            <Save size={20} />
                            {lastMeasurement ? 'Submit Updated Fitting' : 'Submit Sizing for Approval'}
                          </Button>
                       </div>
                    </div>
                  </form>
               </Card>
               )}
            </div>
        </div>
      )}

      <LabelConfigModal 
        isOpen={isLabelModalOpen} 
        onClose={async () => {
          setIsLabelModalOpen(false);
          // Re-fetch config to show new labels immediately
          const configRes = await api.get('/measurements/config');
          setMeasurementFields(configRes.data);
        }} 
      />

      <AdHocFieldModal 
        isOpen={isAdHocModalOpen}
        onClose={() => setIsAdHocModalOpen(false)}
        onAdd={handleAddExtraField}
      />
    </div>
  );
}

export default function MeasurementEntryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8 bg-zinc-50/50">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-[#C82A2B] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-black uppercase tracking-widest text-zinc-400">Loading Measurement Workspace...</p>
          </div>
        </div>
      }
    >
      <MeasurementEntryContent />
    </Suspense>
  );
}
